// Crée la page de paiement Stripe pour un panier :
//  - livres « Je Grandis » (premium et/ou standard) pour l'Outre-mer (la France passe par Amazon) ;
//  - « Mon Vision Board » numérique (partout, sans livraison) et/ou affiche Gelato (France hexagonale).
// Variables d'environnement Netlify (jamais dans le code) :
//   STRIPE_SECRET_KEY, SITE_URL (STRIPE_PRICE_BLANC n’est plus utilisé : le premium est facturé au prix du site)
// Le standard et le vision board sont facturés en price_data (pas besoin de Price Stripe dédié).
const { ZONES, PRIX, VB, ADULTE, vbLigne, zoneAffiche, valider, livraisonPanier } = require("./_regles");
const { nouveauNumero } = require("./_suivi");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Méthode non autorisée" };
  let d;
  try { d = JSON.parse(event.body || "{}"); } catch { return rep(400, { erreur: "Requête invalide." }); }
  const err = valider(d);
  if (err) return rep(400, { erreur: err });
  const premium = Number(d.premium) || 0, standard = Number(d.standard) || 0, livres = premium + standard;
  const vbn = vbLigne(d.vbn), vba = vbLigne(d.vba), adu = Number((d.adu && d.adu.q) || 0);
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";

  const p = new URLSearchParams();
  p.set("mode", "payment");
  p.set("locale", "fr");
  let i = 0;
  const ligne = (nom, montant, q) => {
    p.set(`line_items[${i}][price_data][currency]`, "eur");
    p.set(`line_items[${i}][price_data][unit_amount]`, String(montant));
    p.set(`line_items[${i}][price_data][product_data][name]`, nom);
    p.set(`line_items[${i}][quantity]`, String(q));
    i++;
  };
  // Premium facturé au prix du site (PRIX.premium), et non plus au prix enregistré dans Stripe
  // (STRIPE_PRICE_BLANC était resté à 24,90 € alors que le site affiche 22,90 € : corrigé le 17/12/2026).
  if (premium > 0) ligne("« Je Grandis » — édition premium", PRIX.premium, premium);
  if (standard > 0) ligne("« Je Grandis » — édition standard", PRIX.standard, standard);
  const detailVB = (o) => VB.langues[o.l] + ", version " + VB.genres[o.g];
  if (vbn.q > 0) ligne("« Mon Vision Board » — numérique à imprimer (français + anglais, fille + garçon)", VB.prix.numerique, vbn.q);
  if (adu > 0) ligne(ADULTE.nom, ADULTE.prix, adu);
  if (vba.q > 0) ligne("« Mon Vision Board » — affiche A3 imprimée (" + detailVB(vba) + ")", VB.prix.affiche, vba.q);

  // Livraison : livres (Outre-mer) et/ou affiche, à la même adresse mais en deux colis.
  // Les livres prennent l'option de livraison Stripe ; l'affiche ajoute sa propre ligne « colis séparé ».
  // Le numérique seul n'a pas de livraison.
  let livraison = 0, nomLiv = "", pays = [], delai = null, portAff = 0;
  if (vba.q > 0) portAff = VB.portAffiche[d.zone];
  if (livres > 0) {
    const z = ZONES[d.zone];
    // Seuil de 19 € : livres + vision board numérique (choix d'Andy, 17/12/2026).
    livraison = livraisonPanier(d.zone, premium * PRIX.premium + standard * PRIX.standard + vbn.q * VB.prix.numerique + adu * ADULTE.prix);
    nomLiv = "Livraison suivie des livres · " + z.nom; pays = z.pays; delai = z.delai.blanc;
    if (portAff) ligne("Livraison de l’affiche (colis séparé) · " + z.nom, portAff, 1);
  } else if (vba.q > 0) {
    const z = zoneAffiche(d.zone);
    livraison = portAff;
    nomLiv = "Livraison de l’affiche · " + z.nom; pays = z.pays; delai = VB.delaiAffiche[d.zone];
  }
  if (pays.length) {
    pays.forEach((c, k) => p.set(`shipping_address_collection[allowed_countries][${k}]`, c));
    p.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
    p.set("shipping_options[0][shipping_rate_data][display_name]", nomLiv);
    p.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(livraison));
    p.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "eur");
    p.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][unit]", "business_day");
    p.set("shipping_options[0][shipping_rate_data][delivery_estimate][minimum][value]", String(delai[0]));
    p.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][unit]", "business_day");
    p.set("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]", String(delai[1]));
    p.set("phone_number_collection[enabled]", "true"); // le transporteur demande un téléphone
  }
  const sous = premium * PRIX.premium + standard * PRIX.standard + vbn.q * VB.prix.numerique + adu * ADULTE.prix + vba.q * VB.prix.affiche;
  // Klarna (paiement en plusieurs fois) : à partir de 30 € de commande, livraison comprise.
  if (sous + livraison + (livres > 0 ? portAff : 0) < 3000) p.set("excluded_payment_method_types[0]", "klarna");

  const meta = {
    zone: d.zone || "", premium: String(premium), standard: String(standard), imprimeur: livres ? "thebookedition" : "",
    vbn: String(vbn.q), adu: String(adu),
    vba: String(vba.q), vba_l: vba.q ? vba.l : "", vba_g: vba.q ? vba.g : "",
    // Contenu numérique : l'acheteur a demandé l'accès immédiat et renoncé à son droit de rétractation (art. L221-28 13° du Code de la consommation).
    renonciation: vbn.q + adu > 0 ? "oui " + new Date().toISOString() : "",
  };
  for (const [k, v] of Object.entries(meta)) {
    p.set(`metadata[${k}]`, v);
    p.set(`payment_intent_data[metadata][${k}]`, v);
  }
  // N° de commande : sur la session (lu par la page merci et l'avis Stripe) et dans la description du paiement,
  // que Stripe reprend sur le reçu envoyé au client. Pas dans les metadata du paiement : l'avis Stripe s'en sert
  // pour savoir qu'une commande est déjà traitée.
  const numero = nouveauNumero();
  p.set("metadata[numero]", numero);
  p.set("payment_intent_data[description]", "Commande " + numero + " · Ankraj La Maison");
  p.set("success_url", site + "/merci.html?commande={CHECKOUT_SESSION_ID}");
  p.set("cancel_url", site + "/commande.html");

  const r = await fetch((process.env.STRIPE_API_BASE || "https://api.stripe.com") + "/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.STRIPE_SECRET_KEY, "Content-Type": "application/x-www-form-urlencoded" },
    body: p.toString(),
  });
  const s = await r.json();
  if (!r.ok) { console.error("Stripe", s.error && s.error.message); return rep(502, { erreur: "Le paiement est momentanément indisponible. Réessayez dans un instant." }); }
  return rep(200, { url: s.url });
};
function rep(code, obj) { return { statusCode: code, headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) }; }
