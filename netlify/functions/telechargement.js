// Téléchargement du vision board numérique après achat.
// La page merci.html envoie le n° de session Stripe (présent dans l'adresse de retour du paiement) :
// on vérifie chez Stripe que la commande est payée et contient le vision board numérique,
// puis on donne la liste des fichiers (?commande=…) ou on envoie le PDF demandé (?commande=…&f=…).
const { envoyer, json } = require("./_fichiers");
const { stripe } = require("./_suivi");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return { statusCode: 405, body: "Méthode non autorisée" };
  const q = event.queryStringParameters || {};
  const id = String(q.commande || "");
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,}$/.test(id)) return json(400, { ok: false });
  let s;
  try { s = await stripe("/v1/checkout/sessions/" + encodeURIComponent(id)); }
  catch (e) { console.error("Téléchargement", e.message); return json(404, { ok: false }); }
  const m = s.metadata || {};
  if (s.payment_status !== "paid") return json(200, { ok: true, vb: false, enAttente: true });
  if (!(Number(m.vbn) > 0)) return json(200, { ok: true, vb: false, affiche: Number(m.vba) > 0 });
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
  return json(200, { ok: true, vb: true, guides: { fr: "/guide-vision-board", en: "/guide-vision-board-en" }, fichiers });
};
