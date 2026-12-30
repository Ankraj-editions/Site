// Test de bout en bout du vision board : faux Stripe + faux Gelato (aucun vrai paiement ni vraie commande).
// Lancer : node outils/test-vision-board.js
const http = require("http"), crypto = require("crypto"), path = require("path");
const SITE = path.resolve(__dirname, "..");
const PI = {}, SESS = {}, GELATO = [], STRIPE_CREES = [], MAILS = [];
let brevoEnPanne = false;
let gelatoEnPanne = false;

const fake = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const u = new URL(req.url, "http://x"), send = (c, o) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  if (u.pathname === "/v1/checkout/sessions" && req.method === "POST") { STRIPE_CREES.push(new URLSearchParams(body)); return send(200, { url: "https://checkout.stripe.test/x" }); }
  if (u.pathname === "/v1/checkout/sessions" && req.method === "GET") {
    const e = u.searchParams.get("customer_details[email]");
    return send(200, { data: Object.values(SESS).filter((s) => s.customer_details && s.customer_details.email === e) });
  }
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
  if (u.pathname === "/v3/smtp/email" && req.method === "POST") {
    if (req.headers["api-key"] !== "brevo_test") return send(401, { message: "bad key" });
    if (brevoEnPanne) return send(500, { message: "panne" });
    MAILS.push(JSON.parse(body)); return send(201, { messageId: "m" + MAILS.length });
  }
  if (u.pathname === "/" && req.method === "POST") return send(200, {});
  send(404, { error: { message: "?" + u.pathname } });
});

fake.listen(4568, async () => {
  Object.assign(process.env, {
    STRIPE_API_BASE: "http://127.0.0.1:4568", GELATO_API_BASE: "http://127.0.0.1:4568", SITE_URL: "http://127.0.0.1:4568",
    STRIPE_SECRET_KEY: "rk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", STRIPE_PRICE_BLANC: "price_premium",
    GELATO_API_KEY: "gelato_test", BREVO_API_KEY: "brevo_test", BREVO_API_BASE: "http://127.0.0.1:4568", GELATO_PRODUCT_UID: "flat_a3_test_uid", FICHIER_SECRET: "une-longue-phrase-secrete-de-test",
  });
  const F = (n) => require(SITE + "/netlify/functions/" + n + ".js");
  const R = F("_regles"); R.VB.afficheEnVente = true; // les tests de l’affiche restent valables si on la rouvre
  const { valider } = F("_regles"), commande = F("commande"), wh = F("stripe-webhook"), dl = F("telechargement"), fichier = F("fichier"), { lienSigne } = F("_fichiers");
  const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) process.exitCode = 1; };
  const post = (d) => commande.handler({ httpMethod: "POST", body: JSON.stringify(d) });

  // 1. Règles du panier
  ok(/Cochez la case/.test(valider({ vbn: { q: 1 } })), "numérique sans la case de rétractation → refusé");
  ok(valider({ vbn: { q: 1 }, renonciation: true }) === null, "numérique seul avec la case → accepté (sans langue ni version à choisir)");
  ok(valider({ zone: "om1", vba: { q: 1, l: "fr", g: "fille" } }) === null, "affiche vers les Antilles → acceptée");
  ok(/destination/.test(valider({ zone: "xx", vba: { q: 1, l: "fr", g: "fille" } })), "affiche vers une destination inconnue → refusée");
  ok(valider({ zone: "fr", vba: { q: 1, l: "en", g: "garcon" } }) === null, "affiche en France hexagonale → acceptée");
  ok(valider({ zone: "om1", premium: 1, vba: { q: 1, l: "fr", g: "fille" } }) === null, "affiche + livres vers les Antilles → accepté (2 colis)");
  ok(/ensemble/.test(valider({ zone: "fr", premium: 1, vba: { q: 1, l: "fr", g: "fille" } })), "affiche + livres en France hexagonale → refusé (livres sur Amazon)");
  ok(/langue/.test(valider({ zone: "fr", vba: { q: 1, l: "de", g: "fille" } })), "affiche : langue inconnue → refusée");
  ok(/langue/.test(valider({ zone: "fr", vba: { q: 1 } })), "affiche sans langue ni version → refusée");
  ok(/vide/.test(valider({ zone: "om1" })), "panier vide → refusé");
  R.VB.afficheEnVente = false;
  ok(/pas disponible/.test(valider({ zone: "fr", vba: { q: 1, l: "fr", g: "fille" } })), "affiche retirée de la vente → refusée");
  R.VB.afficheEnVente = true;
  ok(/un seul exemplaire/.test(valider({ vbn: { q: 2 }, renonciation: true })), "numérique × 2 → refusé (un seul accès suffit)");
  ok(valider({ zone: "om1", premium: 1, vbn: { q: 1, l: "fr", g: "fille" }, renonciation: true }) === null, "livre Outre-mer + vision board numérique → accepté");

  // 2. Page de paiement Stripe
  let r = await post({ vbn: { q: 1 }, renonciation: true });
  let p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && !p.has("shipping_address_collection[allowed_countries][0]"), "numérique seul : pas d'adresse ni de livraison demandées");
  ok(p.get("line_items[0][price_data][unit_amount]") === "590" && /numérique/.test(p.get("line_items[0][price_data][product_data][name]")), "numérique : 5,90 €");
  ok(p.get("metadata[vbn]") === "1" && /fille \+ garçon/.test(p.get("line_items[0][price_data][product_data][name]")) && /^oui /.test(p.get("metadata[renonciation]")), "numérique : toutes les versions + case de rétractation enregistrée");
  ok(p.get("excluded_payment_method_types[0]") === "klarna", "moins de 30 € : pas de Klarna");
  ok(/^AK-\d{6}-[2-9A-HJKMNP-Z]{5}$/.test(p.get("metadata[numero]") || "") && p.get("payment_intent_data[description]") === "Commande " + p.get("metadata[numero]") + " · Ankraj La Maison", "n° de commande court donné au paiement + repris sur le reçu Stripe");
  ok(!p.has("payment_intent_data[metadata][numero]"), "n° pas dans les metadata du paiement (sinon l'avis Stripe croirait la commande déjà traitée)");
  r = await post({ zone: "fr", vba: { q: 2, l: "en", g: "garcon" } }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("line_items[0][price_data][unit_amount]") === "1490" && p.get("line_items[0][quantity]") === "2", "affiche : 2 × 14,90 €");
  ok(p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "690" && p.get("shipping_address_collection[allowed_countries][0]") === "FR", "affiche : livraison 6,90 € en France hexagonale (une seule pour 2 affiches)");
  r = await post({ zone: "om1", premium: 1, vbn: { q: 1 }, renonciation: true }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("line_items[0][price_data][unit_amount]") === "2290" && !p.has("line_items[0][price]") && p.get("line_items[1][price_data][unit_amount]") === "590", "panier mixte : premium à 22,90 € (prix du site) + vision board");
  ok(p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "390" && p.get("shipping_address_collection[allowed_countries][0]") === "GP", "panier mixte : livraison Outre-mer des livres (3,90 €)");
  r = await post({ zone: "om1", standard: 1, vbn: { q: 1 }, renonciation: true }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "390", "standard + vision board numérique (19,80 €) aux Antilles : livraison 3,90 €");
  r = await post({ zone: "om1", standard: 1 }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "590", "standard seul (13,90 €) aux Antilles : livraison 5,90 €");
  r = await post({ zone: "om1", vba: { q: 1, l: "fr", g: "fille" } }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "990" && p.get("shipping_address_collection[allowed_countries][1]") === "MQ", "affiche seule vers les Antilles : 9,90 €");
  r = await post({ zone: "ww", vba: { q: 1, l: "en", g: "fille" } }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("shipping_address_collection[allowed_countries][0]") === "BE" && ![...p.values()].includes("US") && ![...p.values()].includes("GB"), "affiche « autre pays » : Europe, ni États-Unis ni Royaume-Uni");
  r = await post({ zone: "om1", premium: 1, vba: { q: 1, l: "fr", g: "garcon" } }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "390" && /colis séparé/.test(p.get("line_items[2][price_data][product_data][name]") || "") && p.get("line_items[2][price_data][unit_amount]") === "990", "livre + affiche aux Antilles : livraison livres 3,90 € + ligne « livraison de l'affiche (colis séparé) » 9,90 €");

  // 3. Avis de paiement Stripe → Gelato
  const mk = (id, meta, adresse) => { const pi = "pi_" + id; PI[pi] = { id: pi, metadata: {} };
    const s = { id: "cs_test_" + id, payment_status: "paid", payment_intent: pi, amount_total: 1780, metadata: meta,
      customer_details: { email: "client@ex.fr", phone: "+33600000000", name: "Prénom Nom" },
      collected_information: adresse ? { shipping_details: { name: "Prénom Nom", address: { line1: "3 rue des Lilas", postal_code: "94100", city: "Saint-Maur", country: "FR" } } } : undefined };
    SESS[s.id] = s; return s; };
  const sign = (b) => { const t = Math.floor(Date.now() / 1000); return "t=" + t + ",v1=" + crypto.createHmac("sha256", "whsec_test").update(t + "." + b).digest("hex"); };
  const avis = (s) => { const b = JSON.stringify({ type: "checkout.session.completed", data: { object: s } }); return wh.handler({ headers: { "stripe-signature": sign(b) }, body: b }); };

  const num = mk("NUMxxxxxxxx1", { vbn: "1", vba: "0", premium: "0", standard: "0", numero: "AK-261217-7F2QK" });
  r = await avis(num);
  ok(r.statusCode === 200 && PI[num.payment_intent].metadata.suivi_statut === "livree" && GELATO.length === 0, "numérique seul : commande « livrée », rien chez Gelato ni TheBookEdition");
  const ml = MAILS[0] || { to: [{}], sender: {} };
  ok(MAILS.length === 1 && ml.to[0].email === "client@ex.fr" && ml.sender.email === "contact@ankrajlamaison.com", "numérique : e-mail envoyé au client, depuis contact@ankrajlamaison.com");
  ok(ml.htmlContent.includes("/merci.html?commande=" + num.id) && ml.htmlContent.includes("Prénom"), "e-mail : lien vers ses fichiers + prénom");
  ok(PI[num.payment_intent].metadata.numero === "AK-261217-7F2QK" && ml.htmlContent.includes("AK-261217-7F2QK") && ml.htmlContent.includes("/fichiers.html"), "le n° donné au paiement est gardé (suivi + e-mail)");
  delete process.env.BREVO_API_KEY;
  const num3 = mk("NUMxxxxxxx10", { vbn: "1", vba: "0", numero: "AK-261217-ABCDE" });
  const avant = MAILS.length; r = await avis(num3);
  ok(r.statusCode === 200 && MAILS.length === avant && PI[num3.payment_intent].metadata.suivi_statut === "livree" && !/⚠️/.test(PI[num3.payment_intent].metadata.suivi || ""), "sans Brevo : vente OK, pas d'e-mail, pas d'alerte");
  process.env.BREVO_API_KEY = "brevo_test";
  brevoEnPanne = true;
  const num2 = mk("NUMxxxxxxxx9", { vbn: "1", vba: "0" });
  r = await avis(num2);
  ok(r.statusCode === 200 && PI[num2.payment_intent].metadata.suivi_statut === "livree", "Brevo en panne : la commande passe quand même (fichiers sur la page)");
  brevoEnPanne = false;
  const aff = mk("AFFxxxxxxxx2", { zone: "fr", vba: "1", vba_l: "en", vba_g: "garcon", vbn: "0", premium: "0", standard: "0" }, true);
  r = await avis(aff);
  const g = GELATO[0] || { items: [{}], shippingAddress: {} };
  ok(GELATO.length >= 1 && g.items[0].productUid === "flat_a3_test_uid" && g.items[0].quantity === 1, "affiche : commande créée chez Gelato (bon produit, quantité 1)");
  ok(g.shippingAddress.firstName === "Prénom" && g.shippingAddress.lastName === "Nom" && g.shippingAddress.postCode === "94100" && g.shippingAddress.country === "FR", "affiche : adresse transmise à Gelato");
  ok(/fichier\?f=a3-en-garcon&exp=\d+&sig=[0-9a-f]{40}$/.test(g.items[0].files[0].url), "affiche : Gelato reçoit un lien signé vers la planche A3 anglaise garçon");
  ok(PI[aff.payment_intent].metadata.suivi_statut === "gelato" && PI[aff.payment_intent].metadata.gelato === "gel-1", "affiche : suivi Gelato rangé sur le paiement");
  ok(!("retailPriceInclVat" in g.items[0]), "affiche en France : pas de valeur douane envoyée");
  const affOM = mk("AFFxxxxxxx11", { zone: "om1", vba: "2", vba_l: "fr", vba_g: "fille", vbn: "0", premium: "0", standard: "0" }, true);
  affOM.collected_information.shipping_details.address.country = "MQ";
  r = await avis(affOM); const gOM = GELATO.at(-1).items[0];
  ok(gOM.retailPriceInclVat === 29.8 && gOM.quantity === 2, "affiche en Martinique : prix de vente (2 × 14,90 €) transmis à Gelato pour la douane");
  r = await avis(aff);
  ok(r.body === "déjà traitée" && GELATO.length === 2, "avis Stripe en double : pas de 2e affiche imprimée");
  gelatoEnPanne = true;
  const aff2 = mk("AFFxxxxxxxx3", { zone: "fr", vba: "1", vba_l: "fr", vba_g: "fille", vbn: "0" }, true);
  r = await avis(aff2);
  ok(r.statusCode === 200 && PI[aff2.payment_intent].metadata.suivi_statut === "gelato_echec", "Gelato en panne : commande marquée « à commander à la main »");
  gelatoEnPanne = false;

  // 4. Téléchargement après achat
  const get = (h, q) => h.handler({ httpMethod: "GET", queryStringParameters: q });
  r = await get(dl, { commande: num.id }); let j = JSON.parse(r.body);
  ok(j.vb && j.fichiers.length === 10 && j.guides.fr === "/guide-vision-board" && j.guides.en === "/guide-vision-board-en", "page merci : toutes les versions (10 fichiers) + modes d'emploi FR et EN");
  r = await get(dl, { commande: num.id, f: "a3-fr-fille" });
  ok(r.statusCode === 200 && r.isBase64Encoded && r.headers["Content-Type"] === "application/pdf" && Buffer.from(r.body, "base64").slice(0, 4).toString() === "%PDF", "téléchargement de la planche achetée : PDF envoyé");
  r = await get(dl, { commande: num.id, f: "a3-en-garcon" });
  ok(r.statusCode === 200, "numérique : la version anglaise garçon est aussi téléchargeable");
  r = await get(dl, { commande: num.id, f: "a3-cr-fille" });
  ok(r.statusCode === 403, "fichier hors liste (créole, pas encore en vente) : refusé");
  r = await get(dl, { commande: aff.id }); j = JSON.parse(r.body);
  ok(j.vb === false && j.affiche === true, "commande d'affiche seule : pas de fichier à télécharger");
  const impaye = mk("IMPxxxxxxxx4", { vbn: "1" }); impaye.payment_status = "unpaid";
  r = await get(dl, { commande: impaye.id }); j = JSON.parse(r.body);
  ok(j.enAttente === true && !j.fichiers, "paiement non validé : aucun fichier");
  r = await get(dl, { commande: "cs_test_inexistant123" });
  ok(r.statusCode === 404, "n° de commande inconnu : refusé");
  r = await get(dl, { commande: "../../etc" });
  ok(r.statusCode === 400, "n° de commande mal formé : refusé");

  j = JSON.parse((await get(dl, { commande: num.id })).body);
  ok(j.numero === "AK-261217-7F2QK" && j.email === "client@ex.fr", "page merci : n° de commande et e-mail affichés");
  const cherche = (d) => dl.handler({ httpMethod: "POST", body: JSON.stringify(d) });
  r = await cherche({ email: "client@ex.fr", numero: " ak-261217-7f2qk " }); j = JSON.parse(r.body);
  ok(r.statusCode === 200 && j.commande === num.id, "Retrouver mes fichiers : e-mail + n° (minuscules, espaces) → commande retrouvée");
  r = await cherche({ email: "Client@Ex.fr", numero: "AK-261217-7F2QK" });
  ok(r.statusCode === 200, "Retrouver : e-mail tapé avec des majuscules → retrouvé quand même");
  r = await cherche({ email: "client@ex.fr", numero: "AK-261217-7F2QX" });
  ok(r.statusCode === 404 && !JSON.parse(r.body).commande, "Retrouver : bon e-mail, mauvais n° → refusé");
  r = await cherche({ email: "autre@ex.fr", numero: "AK-261217-7F2QK" });
  ok(r.statusCode === 404, "Retrouver : bon n°, autre e-mail → refusé");
  impaye.metadata.numero = "AK-261217-IMPAY"; impaye.payment_status = "unpaid";
  r = await cherche({ email: "client@ex.fr", numero: "AK-261217-IMPAY" });
  ok(r.statusCode === 404, "Retrouver : commande non payée → refusée");
  r = await cherche({ email: "pas-un-mail", numero: "AK-1" });
  ok(r.statusCode === 400, "Retrouver : saisie invalide → message clair");

  // 4 bis. « La méthode Ankraj » (vision board adulte)
  ok(/Cochez la case/.test(valider({ adu: { q: 1 } })) && /un seul exemplaire/.test(valider({ adu: { q: 2 }, renonciation: true })) && valider({ adu: { q: 1 }, renonciation: true }) === null, "adulte : case obligatoire, un seul exemplaire");
  r = await post({ adu: { q: 1 }, renonciation: true }); p = STRIPE_CREES.at(-1);
  ok(r.statusCode === 200 && p.get("line_items[0][price_data][unit_amount]") === "690" && /adulte/.test(p.get("line_items[0][price_data][product_data][name]")) && !p.has("line_items[1][quantity]") && !p.has("shipping_options[0][shipping_rate_data][type]"), "adulte : 6,90 € facturés, sans livraison");
  ok(p.get("metadata[adu]") === "1" && /^oui /.test(p.get("metadata[renonciation]")), "adulte : achat et renonciation enregistrés");
  r = await post({ adu: { q: 1 }, vbn: { q: 1 }, renonciation: true }); p = STRIPE_CREES.at(-1);
  ok(p.get("line_items[0][price_data][unit_amount]") === "590" && p.get("line_items[1][price_data][unit_amount]") === "690", "enfant + adulte : 5,90 € + 6,90 €");
  const ad = mk("ADUxxxxxxx12", { adu: "1", vbn: "0", vba: "0", premium: "0", standard: "0", numero: "AK-261230-ADULT" });
  const nm = MAILS.length; r = await avis(ad);
  ok(PI[ad.payment_intent].metadata.suivi_statut === "livree" && MAILS.length === nm + 1 && /méthode Ankraj/.test(MAILS.at(-1).subject) && !/fille et garçon/.test(MAILS.at(-1).htmlContent), "adulte : commande livrée, e-mail adapté");
  j = JSON.parse((await get(dl, { commande: ad.id })).body);
  ok(j.vb === false && j.adulte.length === 6 && !j.fichiers, "adulte : 6 fichiers, pas ceux de l'enfant");
  for (const f of ["adulte-guide", "adulte-fiche", "adulte-claire", "adulte-fiche-a4", "adulte-claire-a4", "adulte-images"]) { r = await get(dl, { commande: ad.id, f });
    ok(r.statusCode === 200 && Buffer.from(r.body, "base64").slice(0, 4).toString() === "%PDF" && r.body.length < 5.8e6, "adulte : " + f + " téléchargé (sous la limite de 6 Mo de Netlify)"); }
  ok((await get(dl, { commande: ad.id, f: "a3-fr-fille" })).statusCode === 403 && (await get(dl, { commande: num.id, f: "adulte-guide" })).statusCode === 403, "chaque achat n'ouvre que ses propres fichiers");
  process.env.BONUS_CODE = "TEST"; ok((await get(F("bonus"), { code: "test", f: "adulte-guide" })).statusCode === 403 && (await get(F("bonus"), { code: "test", f: "a3-fr-fille" })).statusCode === 200, "le code bonus du livre n'ouvre pas le guide adulte");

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
