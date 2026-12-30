// Envoi des PDF de la planche (dossier bonus-fichiers, jamais publié tel quel).
const fs = require("fs");
const path = require("path");
// La planche (A3 / A4) existe par langue (fr, en, cr) ET par version du personnage (fille, garcon) :
// c'est la silhouette de l'enfant au pied de l'arbre qui change. L'exemple reste par langue.
const NOMS = { a3: "A3", a4: "A4_2pages" };
const LANGUES = { fr: "FR", en: "EN", cr: "KR" };
const GENRES = { fille: "fille", garcon: "garcon" };
const FICHIERS = {};
for (const [k, n] of Object.entries(NOMS)) for (const [l, L] of Object.entries(LANGUES)) for (const [g, G] of Object.entries(GENRES)) FICHIERS[k + "-" + l + "-" + g] = [k + "-" + l + "-" + g + ".pdf", "Ankraj_VisionBoard_" + n + "_" + L + "_" + G + ".pdf"];
for (const [l, L] of Object.entries(LANGUES)) FICHIERS["exemple-" + l] = ["exemple-" + l + ".pdf", "Ankraj_VisionBoard_exemple_" + L + ".pdf"];
// Vision board adulte « La méthode Ankraj » : réservé aux acheteurs (telechargement.js), jamais servi par la page bonus.
FICHIERS["adulte-guide"] = ["adulte-guide.pdf", "Ankraj_La_methode_Ankraj_guide.pdf"];
FICHIERS["adulte-claire"] = ["adulte-claire.pdf", "Ankraj_La_methode_Ankraj_affiche_claire_A3.pdf"];
FICHIERS["adulte-fiche-a4"] = ["adulte-fiche-a4.pdf", "Ankraj_La_methode_Ankraj_affiche_2_feuilles_A4.pdf"];
FICHIERS["adulte-claire-a4"] = ["adulte-claire-a4.pdf", "Ankraj_La_methode_Ankraj_affiche_claire_2_feuilles_A4.pdf"];
FICHIERS["adulte-images"] = ["adulte-images.pdf", "Ankraj_La_methode_Ankraj_images_a_decouper.pdf"];
FICHIERS["adulte-fiche"] = ["adulte-fiche.pdf", "Ankraj_La_methode_Ankraj_affiche_A3.pdf"];
const json = (code, obj) => ({ statusCode: code, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(obj) });
function envoyer(cle) {
  const f = FICHIERS[cle];
  if (!f || !fs.existsSync(path.join(__dirname, "bonus-fichiers", f[0]))) return { statusCode: 404, body: "Fichier indisponible" };
  const data = fs.readFileSync(path.join(__dirname, "bonus-fichiers", f[0]));
  return {
    statusCode: 200,
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${f[1]}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
    body: data.toString("base64"),
    isBase64Encoded: true,
  };
}
// Lien temporaire signé (pour Gelato, qui doit télécharger le PDF d'impression lui-même).
// Variable d'environnement Netlify : FICHIER_SECRET (une longue phrase secrète au hasard).
const crypto = require("crypto");
function signer(cle, exp) {
  return crypto.createHmac("sha256", process.env.FICHIER_SECRET || "").update(cle + "." + exp).digest("hex").slice(0, 40);
}
function lienSigne(cle, jours = 14) {
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";
  const exp = Math.floor(Date.now() / 1000) + jours * 86400;
  return site + "/.netlify/functions/fichier?f=" + encodeURIComponent(cle) + "&exp=" + exp + "&sig=" + signer(cle, exp);
}
function verifierLien(cle, exp, sig) {
  if (!process.env.FICHIER_SECRET || !cle || !exp || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  const att = signer(cle, exp);
  return sig.length === att.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(att));
}
module.exports = { envoyer, json, FICHIERS, lienSigne, verifierLien };
