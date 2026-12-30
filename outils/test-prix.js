// Garde-fou prix (demandé par Andy le 17/12/2026) : le prix AFFICHÉ sur le site doit être exactement
// le prix FACTURÉ au paiement. Lancer après toute modification de prix : node outils/test-prix.js
// (Le 17/12/2026, le premium affiché 22,90 € était facturé 24,90 € via un ancien prix Stripe.)
const fs = require("fs"), path = require("path");
const SITE = path.resolve(__dirname, "..");
const { PRIX, VB, ADULTE } = require(SITE + "/netlify/functions/_regles.js");
const lire = (f) => fs.readFileSync(path.join(SITE, f), "utf8");
const eur = (c) => (c / 100).toFixed(2).replace(".", ",") + " €";
let ko = 0;
const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) ko++; };

const config = lire("assets/js/config.js");
ok(config.includes('prixPremium: "' + eur(PRIX.premium) + '"'), "config.js affiche le premium à " + eur(PRIX.premium) + " (prix facturé)");
ok(config.includes('prixStandard: "' + eur(PRIX.standard) + '"'), "config.js affiche le standard à " + eur(PRIX.standard) + " (prix facturé)");

const cmd = lire("commande.html");
const m = cmd.match(/var PRIX=\{premium:([\d.]+), standard:([\d.]+), vbn:([\d.]+)/);
ok(m && Math.round(m[1] * 100) === PRIX.premium && Math.round(m[2] * 100) === PRIX.standard && Math.round(m[3] * 100) === VB.prix.numerique, "panier (commande.html) : mêmes prix que le serveur");

const vb = lire("vision-board.html");
ok(vb.includes(eur(VB.prix.numerique)) && vb.includes('"price":"' + (VB.prix.numerique / 100).toFixed(2) + '"'), "page vision board : " + eur(VB.prix.numerique) + " affiché et dans les données Google");

const ma = lire("methode-ankraj.html"), pa = eur(ADULTE.prix);
ok(ma.includes(pa) && ma.includes('"price":"' + (ADULTE.prix / 100).toFixed(2) + '"'), "page La méthode Ankraj : " + pa + " affiché et dans les données Google");
ok(new RegExp("adu:" + (ADULTE.prix / 100).toFixed(2)).test(cmd) && cmd.includes(pa), "panier : La méthode Ankraj à " + pa);
ok(lire("produits.html").includes(pa) && lire("index.html").replace(/&nbsp;/g, " ").includes(pa), "accueil et Nos produits : La méthode Ankraj à " + pa);

// Le paiement ne doit plus utiliser de prix enregistré dans Stripe (source d'écart) : tout passe par PRIX/VB.
const fn = lire("netlify/functions/commande.js");
ok(!/line_items\[\$\{i\}\]\[price\]`/.test(fn), "commande.js : aucun prix Stripe figé, tout est facturé au prix du site");
process.exitCode = ko ? 1 : 0;
