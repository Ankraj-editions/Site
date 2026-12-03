// Règles de vente de l'édition premium : les MÊMES que sur la page commande.html.
// Le serveur recalcule tout : le navigateur n'envoie que zone, papier et quantité.
const ZONES = {
  fr:  { nom: "France métropolitaine", pays: ["FR", "MC"], livraison: [390, 490, 490, 590, 590], // 1 livre / 2-3 / 4-5 (choix d’Andy, 3/12/2026)
         papiers: ["creme", "blanc"], delai: { creme: [8, 14], blanc: [5, 7] } },
  om1: { nom: "Antilles, Guyane, Réunion, Mayotte", pays: ["GP", "MQ", "GF", "RE", "YT"], livraison: 890, papiers: ["creme", "blanc"], delai: { creme: [12, 19], blanc: [6, 13] } },
  om2: { nom: "Polynésie, Nouvelle-Calédonie, Wallis-et-Futuna", pays: ["PF", "NC", "WF"], livraison: 950, papiers: ["creme", "blanc"], delai: { creme: [12, 19], blanc: [6, 13] }, minCreme: 3, lulu: "PRIORITY_MAIL" },
  af:  { nom: "Sénégal, Cameroun, Côte d’Ivoire, Bénin, Congo", pays: ["SN", "CM", "CI", "BJ", "CG", "CD"] /* CG Congo-Brazzaville, CD RD Congo */, livraison: 1290, papiers: ["creme", "blanc"], delai: { creme: [6, 13], blanc: [6, 13] }, minBlanc: 2 },
};
// Frais de livraison en centimes : un prix fixe, ou un prix selon le nombre de livres (tableau, index = quantité - 1).
function fraisLivraison(z, qte) { return Array.isArray(z.livraison) ? z.livraison[Number(qte) - 1] : z.livraison; }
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
module.exports = { ZONES, IMPRIMEUR, valider, fraisLivraison };
