// PDF d'impression du vision board pour Gelato, par lien temporaire signé (voir lienSigne dans _fichiers.js).
const { envoyer, verifierLien } = require("./_fichiers");
exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  if (!/^a3-(fr|en)-(fille|garcon)$/.test(q.f || "") || !verifierLien(q.f, q.exp, q.sig)) return { statusCode: 403, body: "Lien invalide ou expiré" };
  return envoyer(q.f);
};
