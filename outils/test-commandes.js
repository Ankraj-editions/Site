// Test de bout en bout : faux Stripe + faux Lulu, webhook puis page privée.
const http = require("http"), crypto = require("crypto"), path = require("path"), fs = require("fs");
const SITE = require("path").resolve(__dirname, "..");
const PI = {}, SESS = [], LULU_JOBS = {}, FORMS = [];
let luluCreations = 0;
const fake = http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const u = new URL(req.url, "http://x"); const send = (c, o) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  if (u.pathname.startsWith("/v1/payment_intents/")) {
    const id = u.pathname.split("/")[3]; const p = PI[id]; if (!p) return send(404, { error: { message: "no pi" } });
    if (req.method === "POST") { for (const [k, v] of new URLSearchParams(body)) { const m = k.match(/^metadata\[(.+)\]$/); if (m) p.metadata[m[1]] = v; } }
    return send(200, p);
  }
  if (u.pathname.startsWith("/v1/checkout/sessions/")) { const id = u.pathname.split("/")[4]; const x = SESS.find(q => q.id === id); return x ? send(200, x) : send(404, { error: { message: "no session" } }); }
  if (u.pathname === "/v1/checkout/sessions") return send(200, { data: SESS.map(s => ({ ...s, payment_intent: PI[s.payment_intent] })), has_more: false });
  if (u.pathname.includes("openid-connect/token")) return send(200, { access_token: "tok" });
  if (u.pathname === "/print-jobs/" && req.method === "POST") { luluCreations++; const id = 1000 + luluCreations; const j = JSON.parse(body); LULU_JOBS[id] = { ext: j.external_id, n: 0 }; return send(201, { id }); }
  if (u.pathname.startsWith("/print-jobs/")) { const id = u.pathname.split("/")[2]; const j = LULU_JOBS[id]; j.n++;
    return send(200, j.n < 2 ? { status: { name: "IN_PRODUCTION" }, line_items: [{}] } : { status: { name: "SHIPPED" }, line_items: [{ tracking_id: "LA123FR", tracking_urls: ["https://suivi.example/LA123FR"], carrier_name: "La Poste" }] }); }
  if (u.pathname === "/" && req.method === "POST") { FORMS.push(Object.fromEntries(new URLSearchParams(body))); return send(200, {}); }
  send(404, { error: { message: "?" + u.pathname } });
});
fake.listen(4567, async () => {
  Object.assign(process.env, { STRIPE_API_BASE: "http://127.0.0.1:4567", LULU_API_BASE: "http://127.0.0.1:4567", SITE_URL: "http://127.0.0.1:4567",
    STRIPE_SECRET_KEY: "rk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", LULU_CLIENT_KEY: "k", LULU_CLIENT_SECRET: "s", LULU_POD_PACKAGE_ID: "SKU", CONTACT_EMAIL: "c@x", ADMIN_MOT_DE_PASSE: "motdepasse-test-123" });
  const wh = require(SITE + "/netlify/functions/stripe-webhook.js"), mc = require(SITE + "/netlify/functions/mes-commandes.js");
  const mk = (id, papier, zone, q) => { const pi = "pi_" + id; PI[pi] = { id: pi, metadata: {} };
    const s = { id: "cs_live_" + id, created: Math.floor(Date.now() / 1000), payment_status: "paid", payment_intent: pi, amount_total: 2390 * q + 490,
      metadata: { papier, imprimeur: papier === "creme" ? "lulu" : "thebookedition", quantite: String(q), zone },
      customer_details: { email: "client@ex.fr", phone: "+33600000000", name: "Marie Test" },
      collected_information: { shipping_details: { name: "Marie Test", address: { line1: "1 rue des Fleurs", postal_code: "97200", city: "Fort-de-France", country: "MQ" } } } };
    SESS.push(s); return s; };
  const sign = (b) => { const t = Math.floor(Date.now() / 1000); return "t=" + t + ",v1=" + crypto.createHmac("sha256", "whsec_test").update(t + "." + b).digest("hex"); };
  const send = async (s) => { const b = JSON.stringify({ type: "checkout.session.completed", data: { object: { ...s } } }); return wh.handler({ headers: { "stripe-signature": sign(b) }, body: b }); };
  const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) process.exitCode = 1; };

  const a = mk("AAAA1111wxyz", "creme", "om1", 2), b = mk("BBBB2222abcd", "blanc", "fr", 1);
  let r = await send(a); ok(r.statusCode === 200, "webhook crème 200");
  r = await send(a); ok(r.body === "déjà traitée" && luluCreations === 1, "doublon Stripe ignoré (1 seule impression Lulu)");
  ok(/^AK-\d{6}-WXYZ$/.test(PI.pi_AAAA1111wxyz.metadata.numero), "n° commande " + PI.pi_AAAA1111wxyz.metadata.numero);
  ok(LULU_JOBS[1001].ext === PI.pi_AAAA1111wxyz.metadata.numero, "external_id Lulu = n° AK");
  ok(PI.pi_AAAA1111wxyz.metadata.lulu_job === "1001" && PI.pi_AAAA1111wxyz.metadata.suivi_statut === "lulu", "suivi Lulu rangé sur Stripe");
  r = await send(b); ok(PI.pi_BBBB2222abcd.metadata.suivi_statut === "a_commander", "papier blanc → à commander");
  ok(FORMS.length === 2 && FORMS[0].numero && FORMS[0]["form-name"] === "commandes", "copie dans Netlify Forms avec n°");
  // sans PaymentIntents write : le webhook doit marcher comme avant
  const c = mk("CCCC3333qrst", "blanc", "fr", 1); delete PI.pi_CCCC3333qrst; r = await send({ ...c }); PI.pi_CCCC3333qrst = { id: "pi_CCCC3333qrst", metadata: {} };
  ok(r.statusCode === 200 && FORMS.length === 3, "si Stripe refuse le suivi, la commande passe quand même");

  r = await mc.handler({ httpMethod: "GET", headers: {} }); ok(r.statusCode === 401, "sans mot de passe → refusé");
  r = await mc.handler({ httpMethod: "GET", headers: { "x-mot-de-passe": "faux" } }); ok(r.statusCode === 401, "mauvais mot de passe → refusé");
  const H = { "x-mot-de-passe": "motdepasse-test-123" };
  r = await mc.handler({ httpMethod: "GET", headers: H }); let L = JSON.parse(r.body).commandes;
  ok(L.length === 3, "liste : 3 commandes");
  let la = L.find(x => x.pi === "pi_AAAA1111wxyz"); ok(la.luluStatut === "IN_PRODUCTION" && la.luluStatutFr === "En impression", "statut Lulu à jour : " + la.luluStatutFr);
  r = await mc.handler({ httpMethod: "GET", headers: H }); L = JSON.parse(r.body).commandes; la = L.find(x => x.pi === "pi_AAAA1111wxyz");
  ok(la.luluStatut === "SHIPPED" && la.suivi === "LA123FR" && la.lienSuivi.includes("LA123FR"), "expédiée + n° de suivi Lulu");
  const n = LULU_JOBS[1001].n; await mc.handler({ httpMethod: "GET", headers: H }); ok(LULU_JOBS[1001].n === n, "une fois expédiée, Lulu n'est plus interrogé");
  r = await mc.handler({ httpMethod: "POST", headers: H, body: JSON.stringify({ pi: "pi_BBBB2222abcd", statut: "expediee", suivi: "6A999", note: "envoyé le 5/12" }) });
  ok(r.statusCode === 200 && PI.pi_BBBB2222abcd.metadata.suivi === "6A999" && PI.pi_BBBB2222abcd.metadata.suivi_statut === "expediee", "TheBookEdition : statut + n° de colis enregistrés");
  r = await mc.handler({ httpMethod: "POST", headers: H, body: JSON.stringify({ pi: "pi_BBBB2222abcd", statut: "pirate" }) }); ok(r.statusCode === 500, "statut inconnu refusé");
  // Relance Lulu : refusée tant que l'impression n'est pas annulée, acceptée ensuite
  r = await mc.handler({ httpMethod: "POST", headers: H, body: JSON.stringify({ pi: "pi_AAAA1111wxyz", session: "cs_live_AAAA1111wxyz", action: "relancer" }) });
  ok(r.statusCode === 500 && /annulez/.test(r.body), "relance refusée si l'impression n'est pas annulée");
  PI.pi_AAAA1111wxyz.metadata.lulu_statut = "CANCELED";
  r = await mc.handler({ httpMethod: "POST", headers: H, body: JSON.stringify({ pi: "pi_AAAA1111wxyz", session: "cs_live_AAAA1111wxyz", action: "relancer" }) });
  ok(r.statusCode === 200 && luluCreations === 2 && PI.pi_AAAA1111wxyz.metadata.lulu_job === "1002" && PI.pi_AAAA1111wxyz.metadata.lulu_statut === "", "relance après annulation : nouvelle impression Lulu");
  r = await mc.handler({ httpMethod: "POST", headers: H, body: JSON.stringify({ pi: "pi_BBBB2222abcd", session: "cs_live_BBBB2222abcd", action: "relancer" }) });
  ok(r.statusCode === 500, "relance refusée pour une commande papier blanc");
  process.env.ADMIN_MOT_DE_PASSE = "court"; r = await mc.handler({ httpMethod: "GET", headers: { "x-mot-de-passe": "court" } }); ok(r.statusCode === 401, "mot de passe trop court = page fermée");
  process.env.ADMIN_MOT_DE_PASSE = "motdepasse-test-123";
  if (process.argv[2] === "serve") {
    // petit serveur pour tester la page dans un navigateur
    http.createServer(async (req, res) => {
      if (req.url.startsWith("/.netlify/functions/mes-commandes")) { let body = ""; for await (const c of req) body += c;
        const out = await mc.handler({ httpMethod: req.method, headers: { "x-mot-de-passe": req.headers["x-mot-de-passe"] }, body });
        res.writeHead(out.statusCode, out.headers); return res.end(out.body); }
      let f = path.join(SITE, decodeURIComponent(req.url.split("?")[0])); if (f.endsWith("/")) f += "mes-commandes.html";
      if (!fs.existsSync(f)) f += ".html"; if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      const t = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png" }[path.extname(f)] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": t + "; charset=utf-8" }); fs.createReadStream(f).pipe(res);
    }).listen(4568, () => console.log("page sur http://127.0.0.1:4568/mes-commandes"));
  } else fake.close();
});
