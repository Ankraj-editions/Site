// Page privée « Mes commandes » (mes-commandes.html) : liste et suivi des commandes.
// Protégée par un mot de passe choisi par Andy, saisi dans Netlify (variable ADMIN_MOT_DE_PASSE),
// jamais écrit dans le code.
//  GET  → toutes les commandes (les impressions Lulu en cours sont mises à jour au passage)
//  POST → { pi, statut, suivi, transporteur, note } : enregistre le suivi d'une commande
//  POST → { pi, session, action: "relancer" } : renvoie une commande crème à Lulu (après annulation ou refus)
const crypto = require("crypto");
const { stripe, noterSuivi, luluJeton, luluEtat, LULU_FR, LULU_FINI } = require("./_suivi");

const STATUTS = ["a_commander", "commandee", "expediee", "livree", "annulee", "lulu", "lulu_echec", "en_cours", "gelato", "gelato_echec"];

exports.handler = async (event) => {
  if (!autorise(event.headers["x-mot-de-passe"])) return rep(401, { erreur: "Mot de passe incorrect." });
  try {
    if (event.httpMethod === "GET") return rep(200, { commandes: await lister() });
    if (event.httpMethod === "POST") {
      const d = JSON.parse(event.body || "{}");
      return rep(200, d.action === "relancer" ? await relancer(d) : await modifier(d));
    }
    return rep(405, { erreur: "Méthode non autorisée" });
  } catch (e) {
    console.error(e);
    return rep(500, { erreur: e.message });
  }
};

function autorise(saisi) {
  const vrai = process.env.ADMIN_MOT_DE_PASSE || "";
  if (vrai.length < 10 || !saisi) return false; // pas de mot de passe réglé (ou trop court) = page fermée
  const h = (x) => crypto.createHash("sha256").update(String(x)).digest();
  return crypto.timingSafeEqual(h(saisi), h(vrai));
}

// Les commandes = les paiements Stripe terminés du site. On les reconnaît à leur contenu : livres, vision board,
// ou « papier » pour les anciennes (avant le 11/12/2026). Se fier au seul papier cachait toutes les nouvelles commandes.
const duSite = (m) => !!m && (!!m.papier || ["premium", "standard", "vbn", "vba"].some((k) => Number(m[k]) > 0));
async function lister() {
  const sessions = [];
  let apres = "";
  for (let i = 0; i < 10; i++) { // 10 × 100 commandes max affichées
    const q = "/v1/checkout/sessions?status=complete&limit=100&expand[]=data.payment_intent" + (apres ? "&starting_after=" + apres : "");
    const page = await stripe(q);
    sessions.push(...page.data);
    if (!page.has_more) break;
    apres = page.data[page.data.length - 1].id;
  }
  const commandes = sessions
    .filter((s) => duSite(s.metadata) && s.payment_status === "paid")
    .map(versCommande);

  // Impressions Lulu pas encore terminées : on demande où elles en sont.
  const aJour = commandes.filter((c) => c.luluJob && !LULU_FINI.includes(c.luluStatut));
  if (aJour.length) {
    let jeton;
    try { jeton = await luluJeton(); } catch (e) { console.error(e.message); }
    if (jeton) {
      await Promise.all(aJour.map(async (c) => {
        try {
          const e = await luluEtat(jeton, c.luluJob);
          Object.assign(c, { luluStatut: e.statut, suivi: e.suivi || c.suivi, lienSuivi: e.lienSuivi || c.lienSuivi, transporteur: e.transporteur || c.transporteur });
          // On garde l'état sur Stripe : une fois expédiée, plus besoin de redemander à Lulu.
          await noterSuivi(c.pi, { lulu_statut: e.statut, suivi: c.suivi, lien_suivi: c.lienSuivi, transporteur: c.transporteur });
        } catch (err) { console.error("Lulu", c.luluJob, err.message); }
      }));
    }
  }
  commandes.forEach((c) => { c.luluStatutFr = c.luluStatut ? LULU_FR[c.luluStatut] || c.luluStatut : ""; });
  return commandes.sort((a, b) => b.creee - a.creee);
}

function versCommande(s) {
  const m = s.metadata || {};
  const p = s.payment_intent && typeof s.payment_intent === "object" ? s.payment_intent : { id: s.payment_intent || "", metadata: {} };
  const pm = p.metadata || {};
  const adr = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {};
  const a = adr.address || {};
  const c = s.customer_details || {};
  return {
    pi: p.id, session: s.id, numero: pm.numero || m.numero || "", creee: s.created,
    date: new Date(s.created * 1000).toISOString(),
    papier: m.papier, imprimeur: m.imprimeur, zone: m.zone,
    quantite: Number(m.premium || 0) + Number(m.standard || 0) || Number(m.quantite || 0) || Number(m.vbn || 0) + Number(m.vba || 0) + Number(m.adu || 0),
    montant: (s.amount_total || 0) / 100,
    nom: adr.name || c.name || "", email: c.email || "", telephone: c.phone || "",
    adresse: [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(" "), a.state, a.country].filter(Boolean).join(", "),
    statut: pm.suivi_statut || (m.papier === "creme" ? "lulu" : "a_commander"),
    luluJob: pm.lulu_job || "", luluStatut: pm.lulu_statut || "", gelato: pm.gelato || "",
    premium: Number(m.premium || 0), standard: Number(m.standard || 0),
    visionBoard: [Number(m.vbn) ? m.vbn + " numérique (toutes les versions)" : "", Number(m.adu) ? m.adu + " méthode Ankraj (adulte)" : "", Number(m.vba) ? m.vba + " affiche A3 (" + m.vba_l + ", " + m.vba_g + ")" : ""].filter(Boolean).join(" + "),
    suivi: pm.suivi || "", lienSuivi: pm.lien_suivi || "", transporteur: pm.transporteur || "", note: pm.note || "",
  };
}

async function modifier(d) {
  if (!/^pi_[A-Za-z0-9]+$/.test(d.pi || "")) throw new Error("Commande inconnue.");
  const champs = {};
  if (d.statut !== undefined) { if (!STATUTS.includes(d.statut)) throw new Error("Statut inconnu."); champs.suivi_statut = d.statut; }
  for (const k of ["suivi", "transporteur", "note"]) if (d[k] !== undefined) champs[k] = String(d[k]).trim();
  await noterSuivi(d.pi, champs);
  return { ok: true };
}

// Renvoie la commande à Lulu avec les fichiers actuels du site. Seulement si l'impression précédente
// est annulée, refusée ou en échec : sinon Lulu imprimerait deux fois.
async function relancer(d) {
  if (!/^pi_[A-Za-z0-9]+$/.test(d.pi || "") || !/^cs_[A-Za-z0-9_]+$/.test(d.session || "")) throw new Error("Commande inconnue.");
  const p = await stripe("/v1/payment_intents/" + d.pi), pm = p.metadata || {};
  if (pm.lulu_job && !["CANCELED", "REJECTED", "ERROR"].includes(pm.lulu_statut) && pm.suivi_statut !== "lulu_echec")
    throw new Error("L’impression Lulu en cours n’est pas annulée : annulez-la d’abord chez Lulu, puis actualisez.");
  const s = await stripe("/v1/checkout/sessions/" + d.session), m = s.metadata || {};
  if (m.papier !== "creme" || s.payment_intent !== d.pi) throw new Error("Cette commande n’est pas imprimée chez Lulu.");
  const adr = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {};
  const resume = { numero: pm.numero, quantite: Number(m.quantite || 1), zone: m.zone };
  const job = await require("./stripe-webhook").lulu(resume, adr, s.customer_details || {});
  await noterSuivi(d.pi, { lulu_job: job.id, lulu_statut: "", suivi_statut: "lulu", suivi: "", lien_suivi: "", transporteur: "" });
  return { ok: true, luluJob: job.id };
}

function rep(code, obj) {
  return { statusCode: code, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, body: JSON.stringify(obj) };
}
