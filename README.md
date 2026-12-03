# Site Ankraj Éditions — comment le modifier

Site statique : du HTML, du CSS et du JavaScript, sans outil à installer, sans base de données, sans abonnement.
Pour modifier : un éditeur de texte (Visual Studio Code, gratuit, est le plus confortable).
Pour voir le résultat : double-cliquer sur `index.html`, il s'ouvre dans le navigateur.

---

## 1. Où se trouve quoi

```
index.html              page d'accueil
je-grandis.html         fiche produit « Je Grandis »
notre-mission.html      page mission
contact.html            contact
cgv.html, mentions-legales.html, confidentialite.html   pages légales
merci.html              page après paiement
404.html                page « introuvable »

assets/js/config.js     ⭐ RÉGLAGES : liens de paiement, prix, e-mail, réseaux, formulaires
assets/css/style.css    style commun à toutes les pages (couleurs et polices au début)
assets/css/accueil.css  style de la page d'accueil uniquement
assets/css/livre.css    style de la fiche produit (je-grandis.html) uniquement
assets/js/site.js       comportements communs (menu, panier, formulaires, FAQ)
assets/js/accueil.js    animations de la page d'accueil
assets/js/intro.js      animation du logo à l'ouverture
assets/js/livre.js      fiche produit : feuilleteur des pages, galerie, choix d'édition

commun/haut.html        bandeau d'annonce + en-tête + menu   (partagé par toutes les pages)
commun/bas.html         pied de page + panier + fenêtres     (partagé par toutes les pages)
outils/maj-commun.py    recopie commun/ dans toutes les pages

img/                    images (logo, couverture, pages du livre)
fonts/                  polices (Inter Display Black pour les titres, Work Sans pour les textes)
og-image.jpg            image affichée quand on partage le lien (1200 × 630)
sitemap.xml, robots.txt pour Google
```

---

## 2. Les modifications courantes

### Liens de paiement, prix, e-mail, Instagram, WhatsApp
Tout est dans **`assets/js/config.js`**, un seul fichier commenté.
- Coller le lien de paiement Stripe dans `stripePremium`, la page Amazon dans `amazonStandard`.
- Les prix affichés partout (`prixPremium`, `prixStandard`) se changent ici. Le vrai prix payé est celui réglé dans Stripe et Amazon : changer les deux.
- Laisser `''` (vide) tant qu'un lien n'existe pas : le site affiche « bientôt disponible » au lieu d'un bouton cassé.

### Changer un texte
Ouvrir la page concernée (ex. `index.html`), chercher la phrase (Ctrl+F / Cmd+F), la remplacer entre les balises, enregistrer.
Ne pas toucher à ce qui est entre `<` et `>`.
Les guillemets et apostrophes typographiques (’ « ») sont conseillés.

### Changer une couleur ou une police
Début de **`assets/css/style.css`**, bloc `:root` :

| Variable        | Rôle                          | Valeur     |
|-----------------|-------------------------------|------------|
| `--fond`        | fond crème                    | `#F2E8D5`  |
| `--fond-alt`    | fond sable                    | `#E8D9BF`  |
| `--papier`      | blanc cassé                   | `#FFFBF3`  |
| `--encre`       | texte principal (brun)        | `#3B2A20`  |
| `--encre-douce` | texte secondaire              | `#6E5A4A`  |
| `--terre`       | liens, accents                | `#8A5230`  |
| `--terre-vive`  | mots en couleur des titres    | `#A0643C`  |
| `--soleil`      | doré                          | `#F4B63C`  |
| `--chocolat`    | fonds foncés                  | `#2A1D16`  |

Changer une valeur ici la change sur tout le site, accueil compris.

### Changer le menu, le bandeau d'annonce ou le pied de page
1. Modifier `commun/haut.html` (menu, bandeau) ou `commun/bas.html` (pied de page).
2. Ouvrir un terminal dans le dossier du site et lancer :
   ```
   python3 outils/maj-commun.py
   ```
   Les 9 pages sont mises à jour d’un coup. Sur Mac, si `python3` n’est pas encore installé, le Mac propose de l’installer à la première utilisation (outils de développement Apple, gratuits).

Sans terminal : faire la même modification dans chaque page, entre les commentaires `HAUT COMMUN` / `FIN HAUT COMMUN` (ou `BAS COMMUN`). L'outil « Rechercher et remplacer dans les fichiers » de VS Code le fait en une fois.

### Remplacer une image
Garder le même nom de fichier dans `img/` et remplacer le fichier.
Conseil : JPG, environ 1200 px de large, moins de 300 Ko.
Pour une nouvelle image, mettre aussi un texte `alt="..."` qui la décrit (accessibilité et Google).

### Les pages du livre montrées sur le site
Les dessins viennent de la maquette Canva « Tome 1 Je Grandis ». Ils sont dans `img/` :
`p6` colibri · `p08` garçon sous les palmiers · `p09` enfants qui courent · `p10` foulard wax ·
`p11` respiration · `p12` danse en madras · `p13` tambour · `p14` fille aux tresses.
`cover.jpg` = couverture premium, `p4.jpg` = couverture standard, `kids.jpg` = 4e de couverture,
`savane.jpg` = haut de la 4e de couverture (sans le titre).

Protection : les pages du livre portent un tampon « Ankraj Éditions · Reproduction interdite » directement dans l'image.
Pour une nouvelle page, la tamponner avant de la mettre dans `img/` (demander à Claude, ou poser `img/tampon.png` par-dessus dans un logiciel d'image).
Seuls les deux dessins à colorier en direct (`img/coloriage/p6.jpg`, `img/coloriage/p08.jpg`) sont sans tampon dans l'image : le tampon y est posé par-dessus en CSS.

Règles : seulement des pages qui sont encore dans le livre, jamais de couverture dans un défilement
de pages, pas la même page deux fois dans une même animation.
- Accueil, récit qui défile : 3 pages en éventail (`data-pg`), 1 feuille tournée (`data-leaf`), la page coloriée (`data-main`).
- Accueil, « Une page, un monde » : 3 pages. Pour en ajouter une, copier un bloc `monde` + une `figure` + un point `<i>`, et changer `--n:3`.
- Fiche produit : 5 vignettes dans la galerie et 6 pages dans le feuilleteur (`data-akf-page`).

### Avant la sortie / vente ouverte
Dans `config.js`, `venteOuverte: false` : tous les boutons d'achat deviennent « Me prévenir de la sortie »
et ouvrent le formulaire d'inscription ; le panier est masqué et le bandeau affiche les messages `data-ann-attente`.
Le jour de la sortie : coller les liens Stripe et Amazon, puis passer à `venteOuverte: true`.

### Afficher ou cacher les prix
Dans `config.js`, `afficherPrix: false` : aucun prix n'apparaît sur le site (phase « me prévenir »).
Pour la précommande : écrire les prix dans `prixPremium` / `prixStandard` (vides pour l'instant), puis passer à `afficherPrix: true`.
Penser aussi à remettre le prix dans les données lues par Google : copier le bloc de `outils/offre-google-jsonld.txt`
dans `je-grandis.html` (en remplaçant PRIX-ICI par le prix, au format 00.00), à la fin du premier bloc `application/ld+json`, juste avant `}</script>`, précédé d'une virgule.

### Ajouter un livre
1. Copier `je-grandis.html` en `nom-du-livre.html` et remplacer les textes et images.
2. Ajouter le lien dans `commun/haut.html` (menu) et `commun/bas.html` (pied), puis lancer `outils/maj-commun.py`.
3. Ajouter l'adresse dans `sitemap.xml`.
4. Pour le paiement, ajouter un lien Stripe dans `config.js` (copier une ligne existante) et le relier au bouton (`data-buy`) : c'est la seule étape où un développeur peut être utile.
5. Pour un livre vendu par le paiement en ligne (Stripe + Lulu), il faut aussi un prix Stripe, ses fichiers d'impression et une règle dans `netlify/functions/` : à confier à une IA ou un développeur avec ce fichier.

### Formulaires (contact, newsletter, « me prévenir »)
Ils passent par **Netlify Forms** (`formContact: 'netlify'`, `formNewsletter: 'netlify'` dans `config.js`) :
les réponses arrivent dans Netlify › Forms. Hors du site en ligne (ouvert depuis l'ordinateur), un message d'aperçu s'affiche à la place de l'envoi.

---

## 3. Avant la mise en ligne
- Compléter les mentions `à compléter` : `mentions-legales.html`, `cgv.html` et la fiche technique de `je-grandis.html` (format, nombre de pages, ISBN).
- Remplir `config.js` (Stripe, Amazon, e-mail, Instagram).
- Hébergement : dépôt GitHub `Ankraj-editions/Site` (public : Netlify gratuit ne publie pas les dépôts privés d'organisation), relié à **Netlify** (chaque modification envoyée sur GitHub met le site à jour, 15 crédits sur 300 par mois).
- Adresse officielle (à partir de la V11) : `https://ankrajlamaison.com` (domaine principal dans Netlify, qui renvoie lui-même `www.ankrajlamaison.com` vers elle). Le fichier `_redirects` renvoie vers elle les anciennes adresses `ankrajeditions.com`, `ankrajeditions.fr` et `ankrajlamaison.fr` (avec ou sans www).
  **Ordre le jour de la mise en ligne** : 1) dans Netlify, mettre `ankrajlamaison.com` en domaine principal ; 2) seulement ensuite, envoyer le code sur GitHub. Sinon, les redirections feraient tourner le site en boucle.
  DNS chez OVH : A `@` et A `www` vers 75.2.60.5 pour chaque domaine, sans toucher aux réglages e-mail (MX). Adresse e-mail du site : contact@ankrajlamaison.com (boîte Zimbra Starter, copie vers la Gmail pro) ; l'ancienne contact@ankrajeditions.com reste active.
  Ces hébergeurs servent les adresses sans `.html` (ex. `/je-grandis`), comme prévu dans `sitemap.xml`.
- Statistiques sans cookies : coller le petit script de Cloudflare Web Analytics ou Plausible à l'endroit indiqué en bas de chaque page.

---

## 4. Règles pour garder le code propre
- Une couleur = une variable dans `:root`. Ne pas écrire de code couleur en dur ailleurs.
- Style commun → `style.css`, accueil → `accueil.css`, fiche produit → `livre.css`. Pas de nouveau fichier CSS « correctif », pas de `<style>` ni de `<script>` dans les pages.
- Menu et pied de page : toujours via `commun/` + `outils/maj-commun.py`.
- Tester sur téléphone (ou en réduisant la fenêtre du navigateur) après chaque changement.

---

## 5. Versions
- V3 (22/11/2026) : pages alignées sur le Canva (serpent retiré), plus de couverture dans les défilements, moins de pages qui défilent, doré plus présent (bandeau, boutons, soleil), code mort retiré, styles et scripts de la fiche produit sortis dans `livre.css` / `livre.js`.
- V4 (22/11/2026) : « plus de 20 dessins » (standard Amazon : 20 dessins, premium : 25 dessins + pages d'activités), tuile « Des enfants qui leur ressemblent » rendue lisible.
- V5 (22/11/2026) : prix masqués tant que `afficherPrix: false` (aucun prix écrit en dur dans les pages), prix retiré des données Google.
- V6 (22/11/2026) : tampon de protection sur toutes les pages du livre montrées sur le site.
- V7 (22/11/2026) : site plus fluide sur ordinateur (défilement natif, grain plein écran retiré), nouvelle intro légère (soleil + logo qui s'écrit), pastille « Faites défiler » bien visible sur ordinateur, prix retirés des fichiers, mention « Tous droits réservés » (LICENSE.md).
- V8 (22/11/2026) : retour de l'intro où les morceaux du logo se regroupent en 3D avec le reflet de lumière, allégée (36 morceaux au lieu de 104, sans effets coûteux) et rallongée à environ 3,5 s pour que tout se mette en place.
- V9 (22/11/2026) : adresse officielle en www (https://ankrajeditions.com) dans les liens Google, redirection du .fr et de l'adresse sans www (`_redirects`).
- V10 (22/11/2026) : adresse officielle https://ankrajeditions.com (domaine principal Netlify).
- V11 (26/11/2026, pas encore en ligne) : lien Instagram @ankraj.lamaison ; nouvelle adresse officielle https://ankrajlamaison.com partout (liens Google, plan du site, données structurées) ; anciennes adresses et .fr redirigées vers elle.
- V12 (26/11/2026, pas encore en ligne) : adresse e-mail du site contact@ankrajlamaison.com (contact, mentions, données Google).
- V13 (26/11/2026, pas encore en ligne) : âge « 5 à 10 ans » partout (textes, titres, données Google 5-10) et 26 dessins pour l’édition premium.
- V14 (26/11/2026, pas encore en ligne) : âge « Dès 3 ans, et sans limite d’âge / pour les plus petits et les plus grands » partout (textes, FAQ, données Google 3+), image de partage corrigée (elle affichait encore 5-8 ans).
- V15 (26/11/2026, pas encore en ligne) : nombre de dessins « plus de 30 dessins, dont 20 grandes illustrations » (standard) et « plus de 35 dessins, dont 26 grandes illustrations » (premium), en comptant les petits dessins des pages anecdotes.
- V16 (26/11/2026, pas encore en ligne) : âge minimum passé à 4 ans (« dès 4 ans, et sans limite d’âge »), données Google 4+, image de partage mise à jour.

## Paiement en ligne (V26)

Deux fonctions Netlify, dans `netlify/functions/` :
- `commande` : reçoit zone + papier + quantité, revérifie les règles (`_regles.js`) et crée la page de paiement Stripe.
- `stripe-webhook` : après paiement, papier crème → impression automatique chez Lulu ; papier blanc → commande à passer à la main sur TheBookEdition. Chaque commande arrive dans le formulaire Netlify « commandes » (e-mail de notification).

Variables à saisir dans Netlify (Site configuration → Environment variables), jamais dans le code :
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_CREME`, `STRIPE_PRICE_BLANC`, `SITE_URL`, `CONTACT_EMAIL`,
`LULU_CLIENT_KEY`, `LULU_CLIENT_SECRET`, `LULU_API_BASE` (sandbox : https://api.sandbox.lulu.com, production : https://api.lulu.com),
`LULU_POD_PACKAGE_ID`, `LULU_SHIPPING_LEVEL` (MAIL). `LULU_INTERIOR_URL` / `LULU_COVER_URL` sont facultatives (voir plus bas).

Webhook Stripe à créer vers `https://ankrajlamaison.com/.netlify/functions/stripe-webhook`, événement `checkout.session.completed`.
Activer ensuite `paiementEnLigne: true` dans `assets/js/config.js`.

## Mises à jour V28 (3/12/2026)

**Règles de commande** — toutes dans `netlify/functions/_regles.js` (le serveur revérifie tout) et reprises pour l'affichage dans `commande.html` (`LIV`, `DELAI`) :

| Zone | Livraison | Papier crème (Lulu) | Papier blanc (TheBookEdition) |
|---|---|---|---|
| `fr` France (et Monaco) | 3,90 € (1 livre) · 4,90 € (2-3) · 5,90 € (4-5) | dès 1 livre, 8 à 14 jours ouvrés | dès 1 livre, 5 à 7 jours |
| `om1` Antilles, Guyane, Réunion, Mayotte | 8,90 € (offre Noël : 5,00 € en blanc) | non (crème réservé à la France) | dès 1 livre, 6 à 13 jours |
| `om2` Polynésie, Nouvelle-Calédonie, Wallis-et-Futuna | 9,50 € | non | dès 1 livre |
| `af` Sénégal, Cameroun, Côte d’Ivoire, Bénin, Congo (CG et CD) | 12,90 € | non | dès 2 livres (`minBlanc: 2`), 6 à 13 jours |

- **Papier crème (Lulu) réservé à la France** : hors de France, Lulu joint des documents de douane avec son coût de fabrication (réponse Lulu du 3/12/2026).
- **Offre de Noël** du 7 au 24/12/2026 : `OFFRE` dans `_regles.js` et `commande.html`, s'active et s'arrête seule.
- **1 à 5 livres par commande** (4 et 5 derrière le bouton « + 4 ou 5 livres »). Au-delà : formulaire « commande-groupee ».
- **Klarna** (paiement en plusieurs fois) proposé partout dès **30 €** livraison comprise (`KLARNA_MIN` dans `commande.js`). Andy est payé en une fois par Stripe.
- France : prix selon le nombre de livres (tableau dans `_regles.js`, `LIV.fr` dans `commande.html`).
- Mention temporaire : `<span data-jusqu="AAAA-MM-JJ">` disparaît seule le lendemain de la date (ex. « hors frais éventuels » de l'édition standard, jusqu'au 10/12/2026).
- Changer un prix de livraison : modifier `_regles.js` **et** `LIV` dans `commande.html`, puis `livraison.html`, `cgv.html` et la FAQ de `je-grandis.html`.

**Fichiers d'impression Lulu** : dans `impression/<code secret>/` (intérieur 68 pages + couverture). Le webhook les envoie à Lulu automatiquement (`SITE_URL` + ce chemin) si `LULU_INTERIOR_URL` / `LULU_COVER_URL` sont vides. Le dossier est exclu de Google (`robots.txt`, en-tête `noindex` dans `netlify.toml`). Nouveau fichier = garder le même nom ou changer le chemin dans `stripe-webhook.js`.

**Fiche produit** : section « La version complète. » (`.prm` dans `livre.css`), visuels 4:5 dans `img/fiche/`, page wax ajoutée au feuilleteur. Pied de page : moyens de paiement (`.ft__pay`).

## Page privée « Mes commandes » (V28)

Adresse : `https://ankrajlamaison.com/mes-commandes` (absente du menu, du plan du site et de Google).
- Toutes les commandes payées, les plus récentes en haut, filtre « À traiter / Toutes ».
- **Lulu (papier crème)** : statut et n° de colis mis à jour tout seuls à chaque ouverture de la page.
- **TheBookEdition (papier blanc)** : bouton « Copier » l'adresse, puis choisir le statut (commandée, expédiée, livrée) et coller le n° de colis → « Enregistrer ».
- **Exporter (Excel)** : fichier `.csv` qui s'ouvre dans Excel.

Fonctionnement (pas de base de données) : chaque commande est un paiement Stripe. Le suivi (n° AK-…, statut, n° Lulu, colis, note) est rangé dans les metadata du paiement.
Fichiers : `mes-commandes.html`, `assets/js/mes-commandes.js`, `assets/css/mes-commandes.css`, `netlify/functions/mes-commandes.js`, `netlify/functions/_suivi.js`.

À régler une fois :
1. Netlify › variables : `ADMIN_MOT_DE_PASSE` (secret, au moins 10 caractères). Sans elle, la page reste fermée.
2. Stripe › clé restreinte du site : ajouter le droit **PaymentIntents : écriture**. Sans lui, les commandes passent quand même (copie dans Netlify Forms), mais la page ne peut pas enregistrer le suivi.
3. Lulu › Developer Portal › Packing Slip : cocher « use my Order and Line Item IDs » pour que le bordereau affiche le n° AK-….

Chaque commande a un n° court `AK-AAMMJJ-XXXX` (date + fin du n° Stripe), envoyé à Lulu comme `external_id`. Un avis Stripe reçu deux fois n'imprime pas deux fois.
Test complet sans toucher à rien de réel (faux Stripe, faux Lulu) : `node outils/test-commandes.js` (ajouter `serve` pour voir la page sur http://127.0.0.1:4568/mes-commandes).
