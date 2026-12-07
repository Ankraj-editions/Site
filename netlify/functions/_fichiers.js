// Envoi des PDF de la planche (dossier bonus-fichiers, jamais publié tel quel).
const fs = require("fs");
const path = require("path");
// Une entrée par fichier et par langue (fr, en, cr) : ajouter ici les futures langues.
const NOMS = { a3: "A3", a4: "A4_2pages", exemple: "exemple" };
const LANGUES = { fr: "FR", en: "EN", cr: "KR" };
const FICHIERS = {};
for (const [k, n] of Object.entries(NOMS)) for (const [l, L] of Object.entries(LANGUES)) FICHIERS[k + "-" + l] = [k + "-" + l + ".pdf", "Ankraj_VisionBoard_" + n + "_" + L + ".pdf"];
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
