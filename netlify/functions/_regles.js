// Règles de vente de l'édition premium : les MÊMES que sur la page commande.html.
// Le serveur recalcule tout : le navigateur n'envoie que zone, papier et quantité.
// Papier crème (Lulu) réservé à la France : hors de France, Lulu joint des documents de douane
// avec son coût de fabrication et la marge est quasi nulle (choix d’Andy, 3/12/2026).
const ZONES = {
  fr:  { nom: "France hexagonale", pays: ["FR", "MC"], livraison: [390, 490, 490, 590, 590], // 1 livre / 2-3 / 4-5 (choix d’Andy, 3/12/2026)
         papiers: ["creme", "blanc"], delai: { creme: [8, 14], blanc: [5, 7] } },
  om1: { nom: "Antilles, Guyane, Réunion, Mayotte", pays: ["GP", "MQ", "GF", "RE", "YT"], livraison: 890, papiers: ["blanc"], delai: { blanc: [6, 13] } },
  om2: { nom: "Polynésie, Nouvelle-Calédonie, Wallis-et-Futuna", pays: ["PF", "NC", "WF"], livraison: 950, papiers: ["blanc"], delai: { blanc: [6, 13] }, lulu: "PRIORITY_MAIL" },
  af:  { nom: "Sénégal, Cameroun, Côte d’Ivoire, Bénin, Congo", pays: ["SN", "CM", "CI", "BJ", "CG", "CD"] /* CG Congo-Brazzaville, CD RD Congo */, livraison: 1290, papiers: ["blanc"], delai: { blanc: [6, 13] }, minBlanc: 2 },
};
// Frais de livraison en centimes : un prix fixe, ou un prix selon le nombre de livres (tableau, index = quantité - 1).
// Nouveaux prix de livraison à partir du 7/12/2026 (choix d'Andy, 3/12/2026), sans date de fin.
// Loi Darcos : livres neufs = au moins 3,00 € sous 35 € de commande, et jamais 0 € au-dessus (0,01 € minimum).
// Mêmes valeurs dans commande.html (OFFRE). Prix par papier possibles : { blanc: [...] } (papier absent = prix normal).
const OFFRE = { du: "2026-12-07", au: "9999-12-31", livraison: { fr: [300, 1, 1, 1, 1], om1: { blanc: [500, 500, 500, 500, 500] } } };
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

function valider({ zone, papier, qte }) {
  const z = ZONES[zone];
  if (!z) return "Destination non prise en charge.";
  if (!z.papiers.includes(papier)) return "Ce papier n’est pas disponible vers cette destination.";
  qte = Number(qte);
  if (!Number.isInteger(qte) || qte < 1 || qte > 5) return "Quantité invalide (1 à 5).";
  if (papier === "blanc" && z.minBlanc && qte < z.minBlanc) return "Le papier blanc se commande à partir de 2 exemplaires vers cette destination.";
  if (papier === "creme" && z.minCreme && qte < z.minCreme) return "Le papier crème se commande à partir de 3 exemplaires vers cette destination.";
  return null;
}
module.exports = { ZONES, IMPRIMEUR, valider, fraisLivraison, OFFRE };
