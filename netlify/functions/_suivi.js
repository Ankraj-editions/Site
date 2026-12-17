// Outils communs au suivi des commandes (page privée « Mes commandes »).
// Pas de base de données : chaque commande EST un paiement Stripe.
//  - la liste des commandes = les sessions de paiement Stripe terminées ;
//  - le suivi (statut, n° de colis, note, n° d'impression Lulu) est rangé
//    dans les « metadata » du paiement Stripe (PaymentIntent).
// Clé Stripe (STRIPE_SECRET_KEY, clé restreinte) : il lui faut les droits
//   « Checkout Sessions : écriture » (déjà là) et « PaymentIntents : écriture ».

const STRIPE = process.env.STRIPE_API_BASE || "https://api.stripe.com"; // modifiable seulement pour les tests

async function stripe(chemin, { methode = "GET", donnees } = {}) {
  const r = await fetch(STRIPE + chemin, {
    method: methode,
    headers: {
      Authorization: "Bearer " + process.env.STRIPE_SECRET_KEY,
      ...(donnees ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: donnees ? new URLSearchParams(donnees).toString() : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Stripe " + r.status + " " + ((j.error && j.error.message) || ""));
  return j;
}

// Range des informations de suivi sur le paiement (n'efface rien d'autre).
function noterSuivi(paymentIntentId, champs) {
  const d = {};
  for (const [k, v] of Object.entries(champs)) d["metadata[" + k + "]"] = String(v == null ? "" : v).slice(0, 500);
  return stripe("/v1/payment_intents/" + paymentIntentId, { methode: "POST", donnees: d });
}

// N° de commande donné au client avant le paiement, ex. AK-261217-7F2QK (date + 5 caractères tirés au hasard,
// sans les signes qui se confondent : 0/O, 1/I/L). Il sert, avec l'e-mail, à retrouver ses fichiers.
function nouveauNumero(date = new Date()) {
  const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ", b = require("crypto").randomBytes(5);
  let x = ""; for (const o of b) x += A[o % A.length];
  return "AK-" + date.toISOString().slice(2, 10).replace(/-/g, "") + "-" + x;
}

// Ancien format (commandes créées avant le n° donné au paiement) : date + fin du n° Stripe.
function numeroCommande(sessionId, date = new Date()) {
  const j = date.toISOString().slice(2, 10).replace(/-/g, "");
  return "AK-" + j + "-" + sessionId.replace(/[^A-Za-z0-9]/g, "").slice(-4).toUpperCase();
}

// Connexion à Lulu (même méthode que stripe-webhook.js).
async function luluJeton() {
  const base = process.env.LULU_API_BASE || "https://api.sandbox.lulu.com";
  const basic = Buffer.from(process.env.LULU_CLIENT_KEY + ":" + process.env.LULU_CLIENT_SECRET).toString("base64");
  const t = await fetch(base + "/auth/realms/glasstree/protocol/openid-connect/token", {
    method: "POST", headers: { Authorization: "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!t.ok) throw new Error("Lulu authentification " + t.status);
  return (await t.json()).access_token;
}

// État d'une impression Lulu : statut + suivi du colis.
async function luluEtat(jeton, id) {
  const base = process.env.LULU_API_BASE || "https://api.sandbox.lulu.com";
  const r = await fetch(base + "/print-jobs/" + encodeURIComponent(id) + "/", { headers: { Authorization: "Bearer " + jeton } });
  if (!r.ok) throw new Error("Lulu " + r.status);
  const j = await r.json();
  const li = (j.line_items || [])[0] || {};
  const msg = (li.status && li.status.messages) || {};
  const urls = li.tracking_urls || msg.tracking_urls || [];
  return {
    statut: (j.status && j.status.name) || "",
    suivi: li.tracking_id || msg.tracking_id || "",
    lienSuivi: Array.isArray(urls) ? urls[0] || "" : String(urls || ""),
    transporteur: li.carrier_name || msg.carrier_name || "",
  };
}

// Statuts Lulu traduits pour la page.
const LULU_FR = {
  CREATED: "Reçue par Lulu", UNPAID: "⚠️ Non payée chez Lulu (carte ?)", PAYMENT_IN_PROGRESS: "Paiement Lulu en cours",
  PRODUCTION_READY: "Prête à imprimer", PRODUCTION_DELAYED: "En attente d’impression (délai Lulu)", IN_PRODUCTION: "En impression",
  SHIPPED: "Expédiée", REJECTED: "⚠️ Refusée par Lulu", CANCELED: "Annulée", ERROR: "⚠️ Erreur Lulu",
};
const LULU_FINI = ["SHIPPED", "REJECTED", "CANCELED"];

module.exports = { stripe, noterSuivi, numeroCommande, nouveauNumero, luluJeton, luluEtat, LULU_FR, LULU_FINI };
