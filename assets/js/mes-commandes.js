/* Page privée « Mes commandes » : connexion, liste, suivi et export.
   Les données viennent de la fonction Netlify /.netlify/functions/mes-commandes. */
(function () {
  var API = "/.netlify/functions/mes-commandes";
  var commandes = [], filtre = "atraiter", mdp = "";

  var STATUTS = {
    en_cours: "Enregistrement en cours",
    a_commander: "À commander sur TheBookEdition",
    commandee: "Commandée sur TheBookEdition",
    lulu: "Suivi automatique Lulu",
    lulu_echec: "⚠️ Échec Lulu : à passer à la main",
    gelato: "Affiche vision board : suivi automatique Gelato",
    gelato_echec: "⚠️ Échec Gelato : affiche à commander à la main",
    expediee: "Expédiée",
    livree: "Livrée",
    annulee: "Annulée / remboursée",
  };
  var ZONES = { fr: "France", om1: "Antilles, Guyane, Réunion, Mayotte", om2: "Pacifique", af: "Afrique" };
  var PAPIER = { creme: "Crème (Lulu)", blanc: "Blanc (TheBookEdition)" };

  var $ = function (s) { return document.querySelector(s); };
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function euros(n) { return n.toFixed(2).replace(".", ",") + " €"; }
  function dateFr(iso) { var d = new Date(iso); return d.toLocaleDateString("fr-FR") + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }

  // Mot de passe gardé seulement le temps de l'onglet ouvert.
  try { mdp = sessionStorage.getItem("ak-mdp") || ""; } catch (e) {}

  function appel(methode, corps) {
    return fetch(API, {
      method: methode,
      headers: { "x-mot-de-passe": mdp, "Content-Type": "application/json" },
      body: corps ? JSON.stringify(corps) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.erreur || "Erreur " + r.status); e.code = r.status; throw e; }
        return j;
      });
    });
  }

  function charger() {
    $("#resume").textContent = "Chargement…";
    return appel("GET").then(function (j) {
      commandes = j.commandes || [];
      $("#connexion").hidden = true;
      $("#liste").hidden = false;
      afficher();
    }).catch(function (e) {
      if (e.code === 401) {
        try { sessionStorage.removeItem("ak-mdp"); } catch (x) {}
        $("#connexion").hidden = false; $("#liste").hidden = true;
        $("#msg-connexion").textContent = e.message;
      } else { $("#resume").textContent = "⚠️ " + e.message; }
    });
  }

  // Une commande est « à traiter » tant qu'elle n'est ni expédiée, ni livrée, ni annulée.
  function aTraiter(c) {
    if (["expediee", "livree", "annulee"].indexOf(c.statut) >= 0) return false;
    if (c.statut === "lulu" && c.luluStatut === "SHIPPED") return false;
    return true;
  }
  // Orange foncé = Andy doit agir (commander chez TheBookEdition, régler un souci Lulu).
  // Jaune = en cours, rien à faire (impression Lulu, colis TheBookEdition en route vers l'expédition).
  // Vert = terminé.
  function actionAFaire(c) {
    return c.statut === "a_commander" || c.statut === "lulu_echec" || c.statut === "gelato_echec" || c.statut === "en_cours" ||
      (c.statut === "lulu" && /^(UNPAID|REJECTED|ERROR|CANCELED)$/.test(c.luluStatut));
  }
  // Une commande crème dont l'impression Lulu est annulée, refusée ou en échec peut être renvoyée à Lulu.
  function peutRelancer(c) {
    return c.papier === 'creme' && (c.statut === 'lulu_echec' || /^(CANCELED|REJECTED|ERROR)$/.test(c.luluStatut));
  }
  function classe(c) {
    if (actionAFaire(c)) return "is-action";
    return aTraiter(c) ? "is-todo" : "is-fini";
  }

  function afficher() {
    var liste = commandes.filter(function (c) { return filtre === "toutes" || aTraiter(c); });
    var n = commandes.filter(aTraiter).length, a = commandes.filter(actionAFaire).length;
    $("#resume").textContent = commandes.length + " commande(s) au total · " + n + " en cours" + (a ? " · " + a + " action(s) à faire" : "");
    $("#cartes").innerHTML = liste.length ? liste.map(carte).join("") : "<p>Aucune commande ici.</p>";
  }

  function carte(c) {
    var lulu = c.imprimeur === "lulu" && c.statut !== "lulu_echec";
    var options = Object.keys(STATUTS).filter(function (k) {
      if (k === "en_cours") return c.statut === "en_cours";
      if (k === "lulu" || k === "lulu_echec") return c.imprimeur === "lulu";
      if (k === "gelato" || k === "gelato_echec") return !!c.gelato || c.statut === k;
      return true;
    }).map(function (k) { return '<option value="' + k + '"' + (k === c.statut ? " selected" : "") + ">" + esc(STATUTS[k]) + "</option>"; }).join("");
    var etatLulu = c.luluJob ? esc(c.luluStatutFr || "—") + " <small>(n° Lulu " + esc(c.luluJob) + ")</small>" : "";
    var colis = c.lienSuivi ? '<a href="' + esc(c.lienSuivi) + '" target="_blank" rel="noopener">' + esc(c.suivi || "Suivre le colis") + "</a>" : esc(c.suivi || "—");
    return '<article class="mc__carte ' + classe(c) + '" data-pi="' + esc(c.pi) + '">' +
      '<div class="mc__tete"><span class="mc__num">' + esc(c.numero || "Commande") + '</span><span class="mc__date">' + dateFr(c.date) + "</span></div>" +
      (actionAFaire(c) ? '<span class="mc__action">Action à faire</span> ' : "") +
      '<span class="mc__badge">' + esc(STATUTS[c.statut] || c.statut) + "</span>" +
      "<dl>" +
      "<dt>Client</dt><dd>" + esc(c.nom) + "</dd>" +
      "<dt>Adresse</dt><dd>" + esc(c.adresse) + ' <button class="mc__copier" data-copier="' + esc(c.nom + "\n" + c.adresse) + '">Copier</button></dd>' +
      "<dt>Téléphone</dt><dd>" + esc(c.telephone || "—") + "</dd>" +
      "<dt>E-mail</dt><dd>" + esc(c.email) + "</dd>" +
      ((c.premium || c.standard || c.papier === "creme") ? "<dt>Livre</dt><dd>" + ((c.premium || c.standard) ? [c.premium ? c.premium + " premium" : "", c.standard ? c.standard + " standard" : ""].filter(Boolean).join(" + ") : c.quantite + " × Je Grandis premium") + " · " + esc(PAPIER[c.papier] || c.papier || "Blanc (TheBookEdition)") + "</dd>" : "") +
      (c.visionBoard ? "<dt>Vision board</dt><dd>" + esc(c.visionBoard) + (c.gelato ? " <small>(n° Gelato " + esc(c.gelato) + ")</small>" : "") + "</dd>" : "") +
      "<dt>Destination</dt><dd>" + esc(ZONES[c.zone] || c.zone) + "</dd>" +
      "<dt>Payé</dt><dd>" + euros(c.montant) + "</dd>" +
      (c.luluJob ? "<dt>Lulu</dt><dd>" + etatLulu + "</dd>" : "") +
      "<dt>Colis</dt><dd>" + colis + (c.transporteur ? " · " + esc(c.transporteur) : "") + "</dd>" +
      (c.note ? "<dt>Note</dt><dd>" + esc(c.note) + "</dd>" : "") +
      "</dl>" +
      '<form class="mc__form">' +
      "<label>Statut<select name=\"statut\">" + options + "</select></label>" +
      (lulu ? "" : '<label>N° de suivi du colis<input name="suivi" value="' + esc(c.suivi) + '" placeholder="ex. 6A12345678901"></label>') +
      '<label>Note (privée)<input name="note" value="' + esc(c.note) + '"></label>' +
      '<div class="mc__ligne"><button class="mc__btn">Enregistrer</button><span class="mc__ok" aria-live="polite"></span></div>' +
      (peutRelancer(c) ? '<button type="button" class="mc__btn mc__btn--clair" data-relancer>Relancer l’impression chez Lulu</button>' : '') +
      "</form></article>";
  }

  // Connexion
  $("#connexion").addEventListener("submit", function (e) {
    e.preventDefault();
    mdp = $("#mdp").value;
    try { sessionStorage.setItem("ak-mdp", mdp); } catch (x) {}
    $("#msg-connexion").textContent = "";
    charger();
  });

  // Filtres, actualiser, export
  document.querySelectorAll(".mc__filtre").forEach(function (b) {
    b.addEventListener("click", function () {
      filtre = b.getAttribute("data-filtre");
      document.querySelectorAll(".mc__filtre").forEach(function (x) { x.classList.toggle("is-on", x === b); });
      afficher();
    });
  });
  $("#actualiser").addEventListener("click", charger);
  $("#exporter").addEventListener("click", exporter);

  // Copier l'adresse, enregistrer le suivi
  $("#cartes").addEventListener("click", function (e) {
    var b = e.target.closest("[data-copier]");
    var r = e.target.closest('[data-relancer]');
    if (r) {
      var art = r.closest('.mc__carte'), c = commandes.filter(function (x) { return x.pi === art.getAttribute('data-pi'); })[0];
      if (!c || !confirm('Renvoyer la commande ' + c.numero + ' à Lulu ? Elle sera imprimée et facturée à nouveau.')) return;
      r.disabled = true; r.textContent = 'Envoi…';
      appel('POST', { pi: c.pi, session: c.session, action: 'relancer' }).then(function (j) { r.textContent = 'Renvoyée ✓ (n° Lulu ' + j.luluJob + ')'; setTimeout(charger, 1200); })
        .catch(function (err) { r.disabled = false; r.textContent = '⚠️ ' + err.message; });
      return;
    }
    if (!b) return;
    e.preventDefault();
    navigator.clipboard && navigator.clipboard.writeText(b.getAttribute("data-copier")).then(function () { b.textContent = "Copié ✓"; });
  });
  $("#cartes").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, art = f.closest(".mc__carte"), btn = f.querySelector("button"), ok = f.querySelector(".mc__ok");
    var d = { pi: art.getAttribute("data-pi"), statut: f.statut.value, note: f.note.value };
    if (f.suivi) d.suivi = f.suivi.value;
    btn.disabled = true; ok.textContent = "";
    appel("POST", d).then(function () {
      var c = commandes.filter(function (x) { return x.pi === d.pi; })[0];
      if (c) { c.statut = d.statut; c.note = d.note; if (d.suivi !== undefined) c.suivi = d.suivi; }
      ok.textContent = "Enregistré ✓";
      setTimeout(afficher, 900);
    }).catch(function (err) { ok.textContent = "⚠️ " + err.message; })
      .then(function () { btn.disabled = false; });
  });

  // Export en fichier .csv qui s'ouvre dans Excel (séparateur « ; », accents conservés).
  function exporter() {
    var col = [
      ["N° commande", "numero"], ["Date", function (c) { return dateFr(c.date); }], ["Client", "nom"], ["E-mail", "email"],
      ["Téléphone", "telephone"], ["Adresse", "adresse"], ["Destination", function (c) { return ZONES[c.zone] || c.zone; }],
      ["Papier", function (c) { return PAPIER[c.papier] || c.papier; }], ["Quantité", "quantite"],
      ["Montant payé (€)", function (c) { return c.montant.toFixed(2).replace(".", ","); }],
      ["Statut", function (c) { return STATUTS[c.statut] || c.statut; }], ["Statut Lulu", "luluStatutFr"], ["N° Lulu", "luluJob"],
      ["Transporteur", "transporteur"], ["N° de suivi", "suivi"], ["Lien de suivi", "lienSuivi"], ["Note", "note"],
    ];
    function cellule(v) {
      v = String(v == null ? "" : v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // évite qu'Excel prenne un texte pour une formule
      return '"' + v.replace(/"/g, '""') + '"';
    }
    var lignes = [col.map(function (x) { return cellule(x[0]); }).join(";")].concat(commandes.map(function (c) {
      return col.map(function (x) { return cellule(typeof x[1] === "function" ? x[1](c) : c[x[1]]); }).join(";");
    }));
    var blob = new Blob(["﻿" + lignes.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Commandes_Ankraj_" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
  }

  if (mdp) charger();
})();
