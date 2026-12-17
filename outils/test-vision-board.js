// Test de bout en bout du vision board : faux Stripe + faux Gelato (aucun vrai paiement ni vraie commande).
// Lancer : node outils/test-vision-board.js
const http = require("http"), crypto = require("crypto"), path = require("path");
const SITE = path.resolve(__dirname, "..");
const PI = {}, SESS = {}, GELATO = [], STRIPE_CREES = [];
let gelatoEnPanne = false;

const fake = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const u = new URL(req.url, "http://x"), send = (c, o) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  if (u.pathname === "/v1/checkout/sessions" && req.method === "POST") { STRIPE_CREES.push(new URLSearchParams(body)); return send(200, { url: "https://checkout.stripe.test/x" }); }
  if (u.pathname.startsWith("/v1/checkout/sessions/")) { const s = SESS[decodeURIComponent(u.pathname.split("/")[4])]; return s ? send(200, s) : send(404, { error: { message: "no session" } }); }
  if (u.pathname.startsWith("/v1/payment_intents/")) {
    const p = PI[u.pathname.split("/")[3]]; if (!p) return send(404, { error: { message: "no pi" } });
    if (req.method === "POST") for (const [k, v] of new URLSearchParams(body)) { const m = k.match(/^metadata\[(.+)\]$/); if (m) p.metadata[m[1]] = v; }
    return send(200, p);
  }
  if (u.pathname === "/v4/orders" && req.method === "POST") {
    if (req.headers["x-api-key"] !== "gelato_test") return send(401, { message: "bad key" });
    if (gelatoEnPanne) return send(500, { message: "panne" });
    GELATO.push(JSON.parse(body)); return send(200, { id: "gel-" + GELATO.length });
  }
  if (u.pathname === "/" && req.method === "POST") return send(200, {});
  send(404, { error: { message: "?" + u.pathname } });
});

fake.listen(4568, async () => {
  Object.assign(process.env, {
    STRIPE_API_BASE: "http://127.0.0.1:4568", GELATO_API_BASE: "http://127.0.0.1:4568", SITE_URL: "http://127.0.0.1:4568",
    STRIPE_SECRET_KEY: "rk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", STRIPE_PRICE_BLANC: "price_premium",
    GELATO_API_KEY: "gelato_test", GELATO_PRODUCT_UID: "flat_a3_test_uid", FICHIER_SECRET: "une-longue-phrase-secrete-de-test",
  });
  const F = (n) => require(SITE + "/netlify/functions/" + n + ".js");
  const { valider } = F("_regles"), commande = F("commande"), wh = F("stripe-webhook"), dl = F("telechargement"), fichier = F("fichier"), { lienSigne } = F("_fichiers");
  const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) process.exitCode = 1; };
  const post = (d) => commande.handler({ httpMethod: "POST", body: JSON.stringify(d) });

  // 1. Règles du panier
  ok(/Cochez la case/.test(valider({ vbn: { q: 1, l: "fr", g: "fille" } })), "numérique sans la case de rétractation → refusé");
  ok(valider({ vbn: { q: 1, l: "fr", g: "fille" }, renonciation: true }) === null, "numérique seul avec la case → accepté (sans destination)");
  ok(/France hexagonale/.test(valider({ zone: "om1", vba: { q: 1, l: "fr", g: "fille" } })), "affiche vers les Antilles → refusée");
  ok(valider({ zone: "fr", vba: { q: 1, l: "en", g: "garcon" } }) === null, "affiche en France hexagonale → acceptée");
  ok(/séparément/.test(valider({ zone: "fr", premium: 1, vba: { q: 1, l: "fr", g: "fille" } })), "affiche + livres → refusé");
  ok(/langue/.test(valider({ vbn: { q: 1, l: "de", g: "fille" }, renonciation: true })), "langue inconnue → refusée");
  ok(/vide/.test(valider({ zone: "om1" })), "panier vide → refusé");
  ok(valider({ zone: "om1", premium: 1, vbn: { q: 1, l: "fr", g: "fille" }, renonciation: true }) === null, "livre Outre-mer + vision board numérique → accepté");

  // 2. Page de paiement Stripe
  let r = await post({ vbn: { q: 1, l: "fr", g: "fille" }, renonciation: true });
  let p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && !p.has("shipping_address_collection[allowed_countries][0]"), "numérique seul : pas d'adresse ni de livraison demandées");
  ok(p.get("line_items[0][price_data][unit_amount]") === "590" && /numérique/.test(p.get("line_items[0][price_data][product_data][name]")), "numérique : 5,90 €");
  ok(p.get("metadata[vbn]") === "1" && p.get("metadata[vbn_l]") === "fr" && /^oui /.test(p.get("metadata[renonciation]")), "numérique : choix + case de rétractation enregistrés");
  ok(p.get("excluded_payment_method_types[0]") === "klarna", "moins de 30 € : pas de Klarna");
  r = await post({ zone: "fr", vba: { q: 2, l: "en", g: "garcon" } }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("line_items[0][price_data][unit_amount]") === "1290" && p.get("line_items[0][quantity]") === "2", "affiche : 2 × 12,90 €");
  ok(p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "490" && p.get("shipping_address_collection[allowed_countries][0]") === "FR", "affiche : livraison 4,90 € en France hexagonale");
  r = await post({ zone: "om1", premium: 1, vbn: { q: 1, l: "en", g: "fille" }, renonciation: true }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("line_items[0][price]") === "price_premium" && p.get("line_items[1][price_data][unit_amount]") === "590", "panier mixte : premium + vision board");
  ok(p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "390" && p.get("shipping_address_collection[allowed_countries][0]") === "GP", "panier mixte : livraison Outre-mer des livres (3,90 €)");
  r = await post({ zone: "om1", vba: { q: 1, l: "fr", g: "fille" } });
  ok(r.statusCode === 400, "affiche hors France refusée aussi par le serveur");

  // 3. Avis de paiement Stripe → Gelato
  const mk = (id, meta, adresse) => { const pi = "pi_" + id; PI[pi] = { id: pi, metadata: {} };
    const s = { id: "cs_test_" + id, payment_status: "paid", payment_intent: pi, amount_total: 1780, metadata: meta,
      customer_details: { email: "client@ex.fr", phone: "+33600000000", name: "Awa Diallo" },
      collected_information: adresse ? { shipping_details: { name: "Awa Diallo", address: { line1: "3 rue des Lilas", postal_code: "94100", city: "Saint-Maur", country: "FR" } } } : undefined };
    SESS[s.id] = s; return s; };
  const sign = (b) => { const t = Math.floor(Date.now() / 1000); return "t=" + t + ",v1=" + crypto.createHmac("sha256", "whsec_test").update(t + "." + b).digest("hex"); };
  const avis = (s) => { const b = JSON.stringify({ type: "checkout.session.completed", data: { object: s } }); return wh.handler({ headers: { "stripe-signature": sign(b) }, body: b }); };

  const num = mk("NUMxxxxxxxx1", { vbn: "1", vbn_l: "fr", vbn_g: "fille", vba: "0", premium: "0", standard: "0" });
  r = await avis(num);
  ok(r.statusCode === 200 && PI[num.payment_intent].metadata.suivi_statut === "livree" && GELATO.length === 0, "numérique seul : commande « livrée », rien chez Gelato ni TheBookEdition");
  const aff = mk("AFFxxxxxxxx2", { zone: "fr", vba: "1", vba_l: "en", vba_g: "garcon", vbn: "0", premium: "0", standard: "0" }, true);
  r = await avis(aff);
  const g = GELATO[0] || { items: [{}], shippingAddress: {} };
  ok(GELATO.length === 1 && g.items[0].productUid === "flat_a3_test_uid" && g.items[0].quantity === 1, "affiche : commande créée chez Gelato (bon produit, quantité 1)");
  ok(g.shippingAddress.firstName === "Awa" && g.shippingAddress.lastName === "Diallo" && g.shippingAddress.postCode === "94100" && g.shippingAddress.country === "FR", "affiche : adresse transmise à Gelato");
  ok(/fichier\?f=a3-en-garcon&exp=\d+&sig=[0-9a-f]{40}$/.test(g.items[0].files[0].url), "affiche : Gelato reçoit un lien signé vers la planche A3 anglaise garçon");
  ok(PI[aff.payment_intent].metadata.suivi_statut === "gelato" && PI[aff.payment_intent].metadata.gelato === "gel-1", "affiche : suivi Gelato rangé sur le paiement");
  r = await avis(aff);
  ok(r.body === "déjà traitée" && GELATO.length === 1, "avis Stripe en double : pas de 2e affiche imprimée");
  gelatoEnPanne = true;
  const aff2 = mk("AFFxxxxxxxx3", { zone: "fr", vba: "1", vba_l: "fr", vba_g: "fille", vbn: "0" }, true);
  r = await avis(aff2);
  ok(r.statusCode === 200 && PI[aff2.payment_intent].metadata.suivi_statut === "gelato_echec", "Gelato en panne : commande marquée « à commander à la main »");
  gelatoEnPanne = false;

  // 4. Téléchargement après achat
  const get = (h, q) => h.handler({ httpMethod: "GET", queryStringParameters: q });
  r = await get(dl, { commande: num.id }); let j = JSON.parse(r.body);
  ok(j.vb && j.fichiers.length === 3 && j.fichiers[0].f === "a3-fr-fille" && j.guide === "/guide-vision-board", "page merci : 3 fichiers + mode d'emploi en français");
  r = await get(dl, { commande: num.id, f: "a3-fr-fille" });
  ok(r.statusCode === 200 && r.isBase64Encoded && r.headers["Content-Type"] === "application/pdf" && Buffer.from(r.body, "base64").slice(0, 4).toString() === "%PDF", "téléchargement de la planche achetée : PDF envoyé");
  r = await get(dl, { commande: num.id, f: "a3-en-garcon" });
  ok(r.statusCode === 403, "planche non achetée (autre langue/version) : refusée");
  r = await get(dl, { commande: aff.id }); j = JSON.parse(r.body);
  ok(j.vb === false && j.affiche === true, "commande d'affiche seule : pas de fichier à télécharger");
  const impaye = mk("IMPxxxxxxxx4", { vbn: "1", vbn_l: "fr", vbn_g: "fille" }); impaye.payment_status = "unpaid";
  r = await get(dl, { commande: impaye.id }); j = JSON.parse(r.body);
  ok(j.enAttente === true && !j.fichiers, "paiement non validé : aucun fichier");
  r = await get(dl, { commande: "cs_test_inexistant123" });
  ok(r.statusCode === 404, "n° de commande inconnu : refusé");
  r = await get(dl, { commande: "../../etc" });
  ok(r.statusCode === 400, "n° de commande mal formé : refusé");

  // 5. Liens signés pour Gelato
  const u = new URL(lienSigne("a3-fr-fille")), qs = Object.fromEntries(u.searchParams);
  r = await get(fichier, qs);
  ok(r.statusCode === 200 && Buffer.from(r.body, "base64").slice(0, 4).toString() === "%PDF", "lien signé valide : PDF envoyé à Gelato");
  r = await get(fichier, { ...qs, sig: qs.sig.replace(/./, (c) => (c === "a" ? "b" : "a")) });
  ok(r.statusCode === 403, "signature modifiée : refusée");
  r = await get(fichier, { ...qs, f: "a3-en-fille" });
  ok(r.statusCode === 403, "autre fichier avec la même signature : refusé");
  const passe = Math.floor(Date.now() / 1000) - 10;
  r = await get(fichier, { f: "a3-fr-fille", exp: String(passe), sig: crypto.createHmac("sha256", process.env.FICHIER_SECRET).update("a3-fr-fille." + passe).digest("hex").slice(0, 40) });
  ok(r.statusCode === 403, "lien expiré : refusé");
  r = await get(fichier, { f: "a4-fr-fille", exp: qs.exp, sig: qs.sig });
  ok(r.statusCode === 403, "lien signé limité aux planches A3");

  fake.close();
});
