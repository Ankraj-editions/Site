// Crée la page de paiement Stripe pour un panier Outre-mer (premium et/ou standard).
// Variables d'environnement Netlify (jamais dans le code) :
//   STRIPE_SECRET_KEY, STRIPE_PRICE_BLANC (édition premium), SITE_URL
// Le standard est facturé en price_data (pas besoin d'un Price Stripe dédié).
const { ZONES, PRIX, valider, livraisonPanier } = require("./_regles");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Méthode non autorisée" };
  let d;
  try { d = JSON.parse(event.body || "{}"); } catch { return rep(400, { erreur: "Requête invalide." }); }
  const err = valider(d);
  if (err) return rep(400, { erreur: err });
  const z = ZONES[d.zone];
  const premium = Number(d.premium) || 0, standard = Number(d.standard) || 0, total = premium + standard;
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";
  const [dmin, dmax] = z.delai.blanc;
  const sous = premium * PRIX.premium + standard * PRIX.standard;
  const livraison = livraisonPanier(d.zone, sous);

  const p = new URLSearchParams();
  p.set("mode", "payment");
  p.set("locale", "fr");
  let i = 0;
  if (premium > 0) {
    p.set(`line_items[${i}][price]`, process.env.STRIPE_PRICE_BLANC);
    p.set(`line_items[${i}][quantity]`, String(premium));
    i++;
  }
  if (standard > 0) {
    p.set(`line_items[${i}][price_data][currency]`, "eur");
    p.set(`line_items[${i}][price_data][unit_amount]`, String(PRIX.standard));
    p.set(`line_items[${i}][price_data][product_data][name]`, "« Je Grandis » — édition standard");
    p.set(`line_items[${i}][quantity]`, String(standard));
    i++;
  }
  z.pays.forEach((c, k) => p.set(`shipping_address_collection[allowed_countries][${k}]`, c));
  p.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
  p.set("shipping_options[0][shipping_rate_data][display_name]", "Livraison suivie · " + z.nom);
  p.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(livraison));
  p.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "eur");
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][unit]", "business_day");
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][value]", String(dmin));
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][unit]", "business_day");
  p.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]", String(dmax));
  // Klarna (paiement en plusieurs fois) : à partir de 30 € de commande, livraison comprise.
  const KLARNA_MIN = 3000;
  if (sous + livraison < KLARNA_MIN) p.set("excluded_payment_method_types[0]", "klarna");
  p.set("phone_number_collection[enabled]", "true"); // le transporteur demande un téléphone
  const meta = { zone: d.zone, premium: String(premium), standard: String(standard), imprimeur: "thebookedition" };
  for (const [k, v] of Object.entries(meta)) {
    p.set(`metadata[${k}]`, v);
    p.set(`payment_intent_data[metadata][${k}]`, v);
  }
  p.set("success_url", site + "/merci.html?commande={CHECKOUT_SESSION_ID}");
  p.set("cancel_url", site + "/commande.html");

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
