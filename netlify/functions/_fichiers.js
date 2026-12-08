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
module.exports = { envoyer, json };
