// Téléchargement du vision board numérique après achat.
// - GET ?commande=cs_… : la page merci.html (le n° de session Stripe est dans l'adresse de retour du paiement).
//   On vérifie chez Stripe que la commande est payée, puis on donne le n° de commande, l'e-mail
//   et la liste des fichiers (ou le PDF demandé avec &f=…).
// - POST { email, numero } : la page « Retrouver mes fichiers ». On cherche chez Stripe les commandes payées
//   avec cet e-mail et on ne répond que si le n° de commande correspond. Réponse : le n° de session,
//   pour ouvrir merci.html (l'e-mail ne passe jamais dans une adresse de page).
const { envoyer, json } = require("./_fichiers");
const { stripe, numeroCommande } = require("./_suivi");

// N° de commande d'une session : celui donné au paiement, sinon l'ancien format.
const numeroDe = (s) => (s.metadata && s.metadata.numero) || numeroCommande(s.id, s.created ? new Date(s.created * 1000) : new Date());
const norm = (t) => String(t || "").trim().toUpperCase().replace(/\s+/g, "");

async function retrouver(body) {
  let d;
  try { d = JSON.parse(body || "{}"); } catch { return json(400, { ok: false }); }
  const email = String(d.email || "").trim(), numero = norm(d.numero);
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email) || !/^AK-[0-9A-Z-]{6,20}$/.test(numero)) {
    return json(400, { ok: false, erreur: "Vérifiez l'adresse e-mail et le numéro de commande (il commence par AK-)." });
  }
  const vus = new Set();
  for (const e of [...new Set([email, email.toLowerCase()])]) {
    let liste;
    try { liste = await stripe("/v1/checkout/sessions?limit=100&customer_details[email]=" + encodeURIComponent(e)); }
    catch (err) { console.error("Retrouver", err.message); return json(502, { ok: false, erreur: "Service momentanément indisponible. Réessayez dans un instant." }); }
    for (const s of liste.data || []) {
      if (vus.has(s.id)) continue; vus.add(s.id);
      if (s.payment_status === "paid" && norm(numeroDe(s)) === numero) return json(200, { ok: true, commande: s.id });
    }
  }
  return json(404, { ok: false, erreur: "Aucune commande ne correspond. Vérifiez l'adresse utilisée pour payer et le numéro indiqué sur votre reçu." });
}

exports.handler = async (event) => {
  if (event.httpMethod === "POST") return retrouver(event.body);
  if (event.httpMethod !== "GET") return { statusCode: 405, body: "Méthode non autorisée" };
  const q = event.queryStringParameters || {};
  const id = String(q.commande || "");
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,}$/.test(id)) return json(400, { ok: false });
  let s;
  try { s = await stripe("/v1/checkout/sessions/" + encodeURIComponent(id)); }
  catch (e) { console.error("Téléchargement", e.message); return json(404, { ok: false }); }
  const m = s.metadata || {};
  if (s.payment_status !== "paid") return json(200, { ok: true, vb: false, enAttente: true });
  const infos = { numero: numeroDe(s), email: (s.customer_details && s.customer_details.email) || "" };
  // Vision board adulte « La méthode Ankraj » : le guide et la feuille A3.
  const adulte = Number(m.adu) > 0 ? [
    { f: "adulte-guide", k: "guide", nom: "Le guide (PDF, 32 pages)" },
    { f: "adulte-fiche-a4", k: "affiche", v: "couleur", nom: "Sur 2 feuilles A4 à assembler" },
    { f: "adulte-fiche", k: "affiche", v: "couleur", nom: "En A3, sur une seule feuille" },
    { f: "adulte-claire-a4", k: "affiche", v: "claire", nom: "Sur 2 feuilles A4 à assembler" },
    { f: "adulte-claire", k: "affiche", v: "claire", nom: "En A3, sur une seule feuille" },
    { f: "adulte-images", k: "images", nom: "27 images à découper (PDF)" },
  ] : [];
  if (q.f && adulte.some((x) => x.f === q.f)) return envoyer(q.f);
  if (!(Number(m.vbn) > 0)) return q.f ? json(403, { ok: false }) : json(200, { ok: true, vb: false, adulte, affiche: Number(m.vba) > 0, ...infos });
  // Comme le bonus de la premium : toutes les versions (français + anglais, fille + garçon).
  const fichiers = [];
  for (const l of ["fr", "en"]) {
    for (const g of ["fille", "garcon"]) {
      fichiers.push({ f: "a3-" + l + "-" + g, l, g, nom: "Planche A3" });
      fichiers.push({ f: "a4-" + l + "-" + g, l, g, nom: "Planche A4 (2 pages)" });
    }
    fichiers.push({ f: "exemple-" + l, l, g: "", nom: "Exemple rempli" });
  }
  if (q.f) return fichiers.some((x) => x.f === q.f) ? envoyer(q.f) : json(403, { ok: false });
  return json(200, { ok: true, vb: true, adulte, ...infos, guides: { fr: "/guide-vision-board", en: "/guide-vision-board-en" }, fichiers });
};
