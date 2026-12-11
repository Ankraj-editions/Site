// Règles de vente de l'édition premium : les MÊMES que sur la page commande.html.
// Le serveur recalcule tout : le navigateur n'envoie que zone, papier et quantité.
// Papier crème (Lulu) réservé à la France : hors de France, Lulu joint des documents de douane
// avec son coût de fabrication et la marge est quasi nulle (choix d’Andy, 3/12/2026).
const ZONES = {
  fr:  { nom: "France hexagonale", pays: ["FR", "MC"], livraison: [390, 490, 490, 590, 590, 590], // 1 livre / 2-3 / 4-6 (France = Amazon désormais, gardé par sécurité)
         papiers: ["creme", "blanc"], delai: { creme: [8, 14], blanc: [5, 7] } },
  om1: { nom: "Antilles, Guyane, Réunion, Mayotte", pays: ["GP", "MQ", "GF", "RE", "YT"], livraison: 390, papiers: ["blanc"], delai: { blanc: [6, 13] } }, // 3,90 € fixe (premium ≥ 19 €) — choix d'Andy 11/12/2026
  om2: { nom: "Polynésie, Nouvelle-Calédonie, Wallis-et-Futuna", pays: ["PF", "NC", "WF"], livraison: 950, papiers: ["blanc"], delai: { blanc: [6, 13] }, lulu: "PRIORITY_MAIL" },
  af:  { nom: "Sénégal, Cameroun, Côte d’Ivoire, Bénin, Congo", pays: ["SN", "CM", "CI", "BJ", "CG", "CD"] /* CG Congo-Brazzaville, CD RD Congo */, livraison: 1290, papiers: ["blanc"], delai: { blanc: [6, 13] }, minBlanc: 2 },
};
// Frais de livraison en centimes : un prix fixe, ou un prix selon le nombre de livres (tableau, index = quantité - 1).
// Nouveaux prix de livraison à partir du 3/12/2026 (choix d'Andy, 3/12/2026), sans date de fin.
// Loi Darcos : livres neufs = au moins 3,00 € sous 35 € de commande, et jamais 0 € au-dessus (0,01 € minimum).
// Mêmes valeurs dans commande.html (OFFRE). Prix par papier possibles : { blanc: [...] } (papier absent = prix normal).
const OFFRE = { du: "2026-12-03", au: "9999-12-31", livraison: { fr: [300, 1, 1, 1, 1, 1], om1: { blanc: 390 } } };
const jourParis = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ
// Frais de livraison en centimes pour une zone ("fr", "om1"…) et une quantité.
function fraisLivraison(cle, qte, date, papier) {
  const j = jourParis(date), z = ZONES[cle];
  let o = j >= OFFRE.du && j <= OFFRE.au && OFFRE.livraison[cle];
  if (o && !Array.isArray(o)) o = o[papier]; // offre selon le papier
  const l = o || z.livraison;
  return Array.isArray(l) ? l[Number(qte) - 1] : l;
}
const IMPRIMEUR = { creme: "lulu", blanc: "thebookedition" };

// Panier Outre-mer : prix des deux éditions (centimes).
const PRIX = { premium: 2290, standard: 1390 };
const MAX_TOTAL = 6;      // 6 exemplaires au total maximum
const SEUIL_PORT = 1900;  // ≥ 19 € de livres → livraison réduite (choix d'Andy, 11/12/2026)

// Livraison d'un panier (centimes) selon la zone et le sous-total des livres (centimes).
// Antilles/Guyane/Réunion/Mayotte : 3,90 € dès 19 € de livres, sinon 5,90 €.
function livraisonPanier(zone, sousTotal) {
  if (zone === "om1") return sousTotal >= SEUIL_PORT ? 390 : 590;
  const z = ZONES[zone];
  return z ? (Array.isArray(z.livraison) ? z.livraison[0] : z.livraison) : 390;
}

// Valide un panier { zone, premium, standard } (nombres d'exemplaires de chaque édition).
function valider({ zone, premium, standard }) {
  const z = ZONES[zone];
  if (!z) return "Destination non prise en charge.";
  premium = Number(premium) || 0;
  standard = Number(standard) || 0;
  if (!Number.isInteger(premium) || !Number.isInteger(standard) || premium < 0 || standard < 0) return "Panier invalide.";
  const total = premium + standard;
  if (total < 1) return "Votre panier est vide.";
  if (total > MAX_TOTAL) return "6 exemplaires au maximum par commande.";
  return null;
}
module.exports = { ZONES, IMPRIMEUR, PRIX, MAX_TOTAL, SEUIL_PORT, valider, fraisLivraison, livraisonPanier, OFFRE };
