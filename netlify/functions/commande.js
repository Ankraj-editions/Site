// Crée la page de paiement Stripe pour l'édition premium.
// Variables d'environnement Netlify (jamais dans le code) :
//   STRIPE_SECRET_KEY, STRIPE_PRICE_CREME, STRIPE_PRICE_BLANC, SITE_URL
const { ZONES, IMPRIMEUR, valider, fraisLivraison } = require("./_regles");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Méthode non autorisée" };
  let d;
  try { d = JSON.parse(event.body || "{}"); } catch { return rep(400, { erreur: "Requête invalide." }); }
  const err = valider(d);
  if (err) return rep(400, { erreur: err });
  const z = ZONES[d.zone], qte = Number(d.qte), papier = d.papier;
  const price = papier === "creme" ? process.env.STRIPE_PRICE_CREME : process.env.STRIPE_PRICE_BLANC;
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";
  const [dmin, dmax] = z.delai[papier];
  const livraison = fraisLivraison(d.zone, qte, undefined, papier);

  const p = new URLSearchParams();
  p.set("mode", "payment");
  p.set("locale", "fr");
  p.set("line_items[0][price]", price);
  p.set("line_items[0][quantity]", String(qte));
  z.pays.forEach((c, i) => p.set(`shipping_address_collection[allowed_countries][${i}]`, c));
  p.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
  p.set("shipping_options[0][shipping_rate_data][display_name]", "Livraison suivie · " + z.nom);
  p.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(livraison));
  p.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "eur");
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][unit]", "business_day");
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][value]", String(dmin));
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][unit]", "business_day");
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]", String(dmax));
  // Klarna (paiement en plusieurs fois) : partout, à partir de 30 € de commande, livraison comprise (choix d'Andy, 2/12/2026)
  const PRIX_LIVRE = 2490, KLARNA_MIN = 3000;
  if (PRIX_LIVRE * qte + livraison < KLARNA_MIN) p.set("excluded_payment_method_types[0]", "klarna");
  p.set("phone_number_collection[enabled]", "true"); // le transporteur demande un téléphone
  for (const [k, v] of Object.entries({ zone: d.zone, papier, quantite: String(qte), imprimeur: IMPRIMEUR[papier] })) {
    p.set(`metadata[${k}]`, v);
    p.set(`payment_intent_data[metadata][${k}]`, v);
  }
  p.set("success_url", site + "/merci.html?commande={CHECKOUT_SESSION_ID}");
  p.set("cancel_url", site + "/commande.html?q=" + qte);

  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.STRIPE_SECRET_KEY, "Content-Type": "application/x-www-form-urlencoded" },
    body: p.toString(),
  });
  const s = await r.json();
  if (!r.ok) { console.error("Stripe", s.error && s.error.message); return rep(502, { erreur: "Le paiement est momentanément indisponible. Réessayez dans un instant." }); }
  return rep(200, { url: s.url });
};
function rep(code, obj) { return { statusCode: code, headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) }; }
