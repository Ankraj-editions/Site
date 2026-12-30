// Bonus des lecteurs : vérifie le code d'accès imprimé dans le livre, puis envoie le PDF.
// Variable d'environnement Netlify (jamais dans le code) : BONUS_CODE
const { envoyer, json } = require("./_fichiers");
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "").toUpperCase();

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return { statusCode: 405, body: "Méthode non autorisée" };
  const q = event.queryStringParameters || {};
  const attendu = norm(process.env.BONUS_CODE);
  if (!attendu || norm(q.code) !== attendu) return json(403, { ok: false });
  if (/^adulte/.test(q.f || "")) return json(403, { ok: false }); // vision board adulte : vendu à part
  return q.f ? envoyer(q.f) : json(200, { ok: true });
};
