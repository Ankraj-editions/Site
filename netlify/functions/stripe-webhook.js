// Reçoit la confirmation de paiement de Stripe, puis :
//  - papier crème  → crée automatiquement l'impression chez Lulu (API Print Jobs)
//  - papier blanc  → vous envoie la commande à passer à la main sur TheBookEdition
// Dans les deux cas, la commande est enregistrée dans le formulaire Netlify « commandes »
// (vous recevez l'e-mail de notification de Netlify Forms).
// Variables d'environnement Netlify :
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
//   LULU_CLIENT_KEY, LULU_CLIENT_SECRET, LULU_API_BASE (https://api.sandbox.lulu.com pour les tests),
//   LULU_POD_PACKAGE_ID, LULU_INTERIOR_URL, LULU_COVER_URL, LULU_SHIPPING_LEVEL (MAIL par défaut),
//   CONTACT_EMAIL, SITE_URL
const crypto = require("crypto");

exports.handler = async (event) => {
  const sig = event.headers["stripe-signature"] || "";
  const body = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (!verifier(body, sig, process.env.STRIPE_WEBHOOK_SECRET)) return { statusCode: 400, body: "Signature invalide" };
  const ev = JSON.parse(body);
  if (ev.type !== "checkout.session.completed") return { statusCode: 200, body: "ignoré" };
  const s = ev.data.object;
  if (s.payment_status !== "paid") return { statusCode: 200, body: "non payé" };

  const m = s.metadata || {};
  const adr = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {};
  const a = adr.address || {};
  const c = s.customer_details || {};
  const qte = Number(m.quantite || 1);
  const resume = {
    commande: s.id, date: new Date().toISOString(), papier: m.papier, imprimeur: m.imprimeur, quantite: qte, zone: m.zone,
    montant: (s.amount_total / 100).toFixed(2) + " €",
    nom: adr.name || c.name || "", email: c.email || "", telephone: c.phone || "",
    adresse: [a.line1, a.line2, a.postal_code + " " + a.city, a.state, a.country].filter(Boolean).join(", "),
  };

  let statut = "";
  if (m.papier === "creme") {
    try { const job = await lulu(resume, adr, c); statut = "Lulu : impression créée (n° " + job.id + ")"; }
    catch (e) { statut = "⚠️ Lulu : échec, à passer à la main (" + e.message + ")"; console.error(e); }
  } else {
    statut = "À commander à la main sur TheBookEdition";
  }
  await noter({ ...resume, statut });
  return { statusCode: 200, body: "ok" };
};

function verifier(payload, header, secret) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((x) => x.split("=")));
  const t = parts.t, v1 = parts.v1;
  if (!t || !v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const att = crypto.createHmac("sha256", secret).update(t + "." + payload).digest("hex");
  return v1.length === att.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(att));
}

async function lulu(resume, adr, c) {
  const base = process.env.LULU_API_BASE || "https://api.sandbox.lulu.com";
  const basic = Buffer.from(process.env.LULU_CLIENT_KEY + ":" + process.env.LULU_CLIENT_SECRET).toString("base64");
  const t = await fetch(base + "/auth/realms/glasstree/protocol/openid-connect/token", {
    method: "POST", headers: { Authorization: "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!t.ok) throw new Error("authentification " + t.status);
  const { access_token } = await t.json();
  const a = adr.address || {};
  const r = await fetch(base + "/print-jobs/", {
    method: "POST", headers: { Authorization: "Bearer " + access_token, "Content-Type": "application/json" },
    body: JSON.stringify({
      external_id: resume.commande,
      contact_email: process.env.CONTACT_EMAIL,
      shipping_level: process.env.LULU_SHIPPING_LEVEL || "MAIL",
      line_items: [{
        title: "Je Grandis · édition premium",
        quantity: resume.quantite,
        printable_normalization: {
          pod_package_id: process.env.LULU_POD_PACKAGE_ID,
          interior: { source_url: process.env.LULU_INTERIOR_URL },
          cover: { source_url: process.env.LULU_COVER_URL },
        },
      }],
      shipping_address: {
        name: adr.name || c.name, street1: a.line1, street2: a.line2 || undefined, city: a.city,
        postcode: a.postal_code, state_code: a.state || undefined, country_code: a.country,
        phone_number: c.phone || "", email: c.email,
      },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("création " + r.status + " " + JSON.stringify(j).slice(0, 200));
  return j;
}

// Enregistre la commande dans Netlify Forms (formulaire « commandes ») → e-mail de notification
async function noter(d) {
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";
  const p = new URLSearchParams({ "form-name": "commandes", ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v)])) });
  try { await fetch(site + "/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: p.toString() }); }
  catch (e) { console.error("Netlify Forms", e); }
}
