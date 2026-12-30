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
const SEUIL_PORT = 1900;  // ≥ 19 € d'achats (livres + vision board numérique) → livraison réduite (choix d'Andy, 11/12 puis 17/12/2026)

// Livraison d'un panier (centimes) selon la zone et le sous-total des livres (centimes).
// Antilles/Guyane/Réunion/Mayotte : 3,90 € dès 19 € de livres, sinon 5,90 €.
function livraisonPanier(zone, sousTotal) {
  if (zone === "om1") return sousTotal >= SEUIL_PORT ? 390 : 590;
  const z = ZONES[zone];
  return z ? (Array.isArray(z.livraison) ? z.livraison[0] : z.livraison) : 390;
}

// « Mon Vision Board » (choix d'Andy, 17/12/2026) :
//  - numérique : PDF à imprimer soi-même (A3 + A4 + exemple rempli), TOUTES les versions (français + anglais,
//    fille + garçon, comme le bonus de la premium), vendu partout, sans livraison, sans choix à faire ;
//  - affiche : imprimée et expédiée par Gelato (A3, papier semi-brillant), dans un colis à part des livres.
// Prix en centimes (choix d'Andy, 17/12/2026 : ne pas perdre d'argent après cotisations).
// Livraison de l'affiche : un seul prix par commande, quelle que soit la quantité (Gelato : +0,25 € par affiche en plus).
// Pays par zone : ceux où Gelato livre ce poster (pas les États-Unis ni le Royaume-Uni, vérifié par Andy le 17/12/2026).
const VB = {
  // Affiche imprimée retirée de la vente le 17/12/2026 (choix d'Andy : marges trop faibles après cotisations).
  // Le code reste prêt : passer à true pour la rouvrir (et remettre les textes du site).
  afficheEnVente: false,
  prix: { numerique: 590, affiche: 1490 },
  portAffiche: { fr: 690, om1: 990, om2: 990, af: 990, ww: 990 },
  delaiAffiche: { fr: [4, 8], om1: [8, 15], om2: [12, 20], af: [12, 20], ww: [6, 12] },
  zonesAffiche: ["fr", "om1", "om2", "af", "ww"],
  // « Autre pays » pour l'affiche : Europe (hors Royaume-Uni). Les livres, eux, y passent par un devis.
  paysAfficheWW: ["BE", "LU", "CH", "DE", "AT", "NL", "ES", "PT", "IT", "IE"],
  nomAfficheWW: "Europe (hors Royaume-Uni)",
  langues: { fr: "français", en: "anglais" },
  genres: { fille: "fille", garcon: "garçon" },
  maxParType: 3,
};
// Pays et nom d'une zone pour l'affiche.
function zoneAffiche(zone) {
  if (zone === "ww") return { nom: VB.nomAfficheWW, pays: VB.paysAfficheWW };
  const z = ZONES[zone]; return z ? { nom: z.nom, pays: z.pays } : null;
}
// « La méthode Ankraj » (vision board adulte, choix d'Andy, 30/12/2026 : 6,90 €) : guide PDF + feuille A3, numérique seulement.
const ADULTE = { prix: 690, nom: "« La méthode Ankraj » — vision board adulte, guide, affiche A3 et images à découper (PDF à imprimer)" };
const vbLigne = (o) => ({ q: Number((o && o.q) || 0), l: o && o.l, g: o && o.g });
function validerVB(o, nom, avecChoix) {
  const x = vbLigne(o);
  if (!Number.isInteger(x.q) || x.q < 0 || x.q > VB.maxParType) return "Quantité de " + nom + " invalide.";
  // Numérique : un seul achat suffit (toutes les versions, téléchargeables à volonté).
  if (!avecChoix && x.q > 1) return "Le vision board numérique se commande en un seul exemplaire : il comprend toutes les versions.";
  if (avecChoix && x.q > 0 && (!VB.langues[x.l] || !VB.genres[x.g])) return "Choisissez la langue et la version de l’" + nom + ".";
  return null;
}

// Valide un panier { zone, premium, standard, vbn, vba, adu, renonciation }.
//  premium / standard : nombres d'exemplaires de chaque édition (Outre-mer ; la France passe par Amazon)
//  vbn : vision board numérique, { q } (toutes les versions incluses)
//  vba : affiche imprimée, { q, l: "fr"|"en", g: "fille"|"garcon" }
function valider({ zone, premium, standard, vbn, vba, adu, renonciation }) {
  premium = Number(premium) || 0;
  standard = Number(standard) || 0;
  if (!Number.isInteger(premium) || !Number.isInteger(standard) || premium < 0 || standard < 0) return "Panier invalide.";
  const livres = premium + standard;
  const e = validerVB(vbn, "vision board numérique", false) || validerVB(vba, "affiche", true);
  if (e) return e;
  const n = vbLigne(vbn).q, a = vbLigne(vba).q;
  const u = Number((adu && adu.q) || 0);
  if (!Number.isInteger(u) || u < 0 || u > 1) return "La méthode Ankraj se commande en un seul exemplaire.";
  if (livres + n + a + u < 1) return "Votre panier est vide.";
  if (livres > MAX_TOTAL) return "6 exemplaires au maximum par commande.";
  if (livres > 0 && !ZONES[zone]) return "Destination non prise en charge.";
  if (a > 0 && !VB.afficheEnVente) return "L’affiche imprimée n’est pas disponible pour le moment. Choisissez la version numérique.";
  if (a > 0 && !VB.zonesAffiche.includes(zone)) return "Choisissez une destination pour l’affiche.";
  // Livres + affiche : même adresse, deux colis (les livres en Outre-mer seulement, la France passe par Amazon).
  if (a > 0 && livres > 0 && zone !== "om1") return "Les livres et l’affiche ne peuvent pas être livrés ensemble vers cette destination.";
  if (n + u > 0 && renonciation !== true) return "Cochez la case pour recevoir vos fichiers numériques tout de suite.";
  return null;
}
module.exports = { ZONES, IMPRIMEUR, PRIX, MAX_TOTAL, SEUIL_PORT, VB, ADULTE, vbLigne, zoneAffiche, valider, fraisLivraison, livraisonPanier, OFFRE };
