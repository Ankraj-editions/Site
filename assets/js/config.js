/* ============================================================
   RÉGLAGES DU SITE — c'est le seul fichier à modifier.
   Laisser '' (vide) tant qu'un lien n'existe pas encore :
   le site affiche alors « bientôt disponible » au lieu de casser.
   ============================================================ */
window.AK = {
  // MODE DU SITE
  //   false = avant la sortie : tous les boutons d'achat deviennent « Me prévenir de la sortie »
  //           (formulaire d'inscription), le panier est masqué.
  //   true  = vente ouverte : boutons d'achat, panier et liens ci-dessous actifs.
  venteOuverte: true,

  // Lien de paiement Stripe de l'édition premium (ex. 'https://buy.stripe.com/xxxx')
  stripePremium: "",
  // Paiement en ligne de l’édition premium (fonctions Netlify + Stripe). Passer à true le jour du lancement.
  paiementEnLigne: true,
  // Page Amazon de l'édition standard (ex. 'https://www.amazon.fr/dp/XXXXXXXXXX')
  amazonStandard: "https://www.amazon.fr/dp/B0HTDRJSZ7",
  amazonPremium: "https://www.amazon.fr/dp/B0HTWNDMLF",
  /* true = tous les boutons du premium mènent à Amazon (plus de panier ni de Lulu) */
  premiumSurAmazon: true,
  /* true = « Commander » ouvre un choix France (Amazon) / Outre-mer (commande sur le site) */
  zoneChoix: true,
  // PRIX
  //   afficherPrix: false = aucun prix visible sur le site (phase « me prévenir »).
  //   afficherPrix: true  = les prix ci-dessous s'affichent partout (précommande, vente).
  // Le prix payé est calculé dans netlify/functions/_regles.js (PRIX) : il doit être identique à ces prix (node outils/test-prix.js).
  afficherPrix: true,
  // Laissés vides tant que les prix sont masqués (sinon un curieux les verrait dans ce fichier).
  // Pour la précommande : écrire les prix ici, ex. "00,00 €", puis afficherPrix: true.
  prixPremium: "22,90 €",
  prixStandard: "13,90 €",
  // Contact
  email: "contact@ankrajlamaison.com",
  instagram: "https://www.instagram.com/ankraj.lamaison",
  whatsapp: "", // ex. 'https://wa.me/336XXXXXXXX'
  // Formulaires : 'netlify' = Netlify Forms (rien d'autre à créer une fois le site sur Netlify).
  // On peut aussi mettre l'adresse d'un service externe (ex. 'https://formspree.io/f/abcdwxyz').
  formContact: "netlify",
  formNewsletter: "netlify",
};
