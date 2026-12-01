// Règles de vente de l'édition premium : les MÊMES que sur la page commande.html.
// Le serveur recalcule tout : le navigateur n'envoie que zone, papier et quantité.
const ZONES = {
  fr:  { nom: "France métropolitaine", pays: ["FR", "MC"], livraison: 490, papiers: ["creme", "blanc"], delai: { creme: [8, 14], blanc: [5, 7] } },
  om1: { nom: "Antilles, Guyane, Réunion, Mayotte", pays: ["GP", "MQ", "GF", "RE", "YT"], livraison: 890, papiers: ["blanc"], delai: { blanc: [6, 13] } },
  om2: { nom: "Polynésie, Nouvelle-Calédonie, Wallis-et-Futuna", pays: ["PF", "NC", "WF"], livraison: 950, papiers: ["blanc"], delai: { blanc: [6, 13] } },
  af:  { nom: "Sénégal, Cameroun, Côte d’Ivoire, Bénin", pays: ["SN", "CM", "CI", "BJ"], livraison: 1690, papiers: ["creme", "blanc"], delai: { creme: [6, 13], blanc: [6, 13] }, minBlanc: 2 },
};
const IMPRIMEUR = { creme: "lulu", blanc: "thebookedition" };

function valider({ zone, papier, qte }) {
  const z = ZONES[zone];
  if (!z) return "Destination non prise en charge.";
  if (!z.papiers.includes(papier)) return "Ce papier n’est pas disponible vers cette destination.";
  qte = Number(qte);
  if (!Number.isInteger(qte) || qte < 1 || qte > 3) return "Quantité invalide (1 à 3).";
  if (papier === "blanc" && z.minBlanc && qte < z.minBlanc) return "Le papier blanc se commande à partir de 2 exemplaires vers cette destination.";
  return null;
}
module.exports = { ZONES, IMPRIMEUR, valider };
