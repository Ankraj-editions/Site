/* V22 : livre en 3D dans la fiche produit.
   Tourne lentement tout seul, se fait tourner à la souris ou au doigt,
   change de couverture selon l'édition choisie (premium mate, standard brillante). */
(function () {
  var root = document.querySelector("[data-b3d]");
  if (!root) return;
  var book = root.querySelector(".b3d__book"),
    F = {};
  ["front", "back", "spine", "pages", "top", "bot"].forEach(function (k) {
    F[k] = root.querySelector(".b3d__" + k);
  });
  var ED = {
    premium: { face: "img/livre3d/premium-face.jpg", dos: "img/livre3d/premium-dos.jpg", tranche: "img/livre3d/premium-tranche.jpg", ep: 64 / 2481, thumb: "img/cover.jpg", alt: "Couverture de Je Grandis, édition premium" },
    standard: { face: "img/livre3d/standard-face.jpg", dos: "img/livre3d/standard-dos.jpg", tranche: "img/livre3d/standard-tranche.jpg", ep: 35 / 2481, thumb: "img/cover-standard.jpg", alt: "Couverture de Je Grandis, édition standard" },
  };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    ang = -28,
    drag = null,
    lastUser = 0,
    t0 = null,
    ep = ED.premium.ep;

  function size() {
    var w = book.offsetWidth,
      h = book.offsetHeight,
      t = Math.max(5, w * ep);
    F.front.style.transform = "translateZ(" + t / 2 + "px)";
    F.back.style.transform = "rotateY(180deg) translateZ(" + t / 2 + "px)";
    [F.spine, F.pages].forEach(function (el) {
      el.style.width = t + "px";
      el.style.marginLeft = -t / 2 + "px";
    });
    F.spine.style.transform = "rotateY(-90deg) translateZ(" + w / 2 + "px)";
    F.pages.style.transform = "rotateY(90deg) translateZ(" + (w / 2 - 1) + "px)";
    [F.top, F.bot].forEach(function (el) {
      el.style.height = t + "px";
      el.style.marginTop = -t / 2 + "px";
    });
    F.top.style.transform = "rotateX(90deg) translateZ(" + (h / 2 - 1) + "px)";
    F.bot.style.transform = "rotateX(-90deg) translateZ(" + (h / 2 - 1) + "px)";
  }
  function light(a) {
    var r = (a * Math.PI) / 180,
      c = Math.cos(r),
      s = Math.sin(r);
    /* plus la face s'éloigne de la lumière (en haut à gauche), plus elle s'assombrit */
    F.front.style.setProperty("--sh", Math.max(0, 0.42 - 0.42 * c - 0.1 * s).toFixed(3));
    F.back.style.setProperty("--sh", Math.max(0, 0.42 + 0.42 * c + 0.1 * s).toFixed(3));
    F.spine.style.setProperty("--sh", Math.max(0.05, 0.3 + 0.3 * s).toFixed(3));
    F.pages.style.setProperty("--sh", Math.max(0.05, 0.3 - 0.3 * s).toFixed(3));
    var gx = 50 + s * 70;
    root.style.setProperty("--gx", gx.toFixed(1) + "%");
    root.style.setProperty("--gl", (0.35 + 0.65 * Math.abs(c)).toFixed(2));
  }
  function draw() {
    book.style.transform = "rotateX(6deg) rotateY(" + ang.toFixed(2) + "deg)";
    light(ang);
  }
  function tick(ts) {
    if (t0 === null) t0 = ts;
    var dt = Math.min(64, ts - t0);
    t0 = ts;
    if (!drag && !reduce && ts - lastUser > 2500 && !document.hidden) {
      /* plus lent quand la couverture est de face, pour qu'on la regarde */
      var n = (((ang % 360) + 360) % 360) - 360 * (ang % 360 > 180 ? 1 : 0),
        slow = 1 - 0.7 * Math.max(0, Math.cos((((ang % 360) + 360) % 360) * Math.PI / 180));
      ang += dt * 0.022 * (0.35 + slow);
    }
    draw();
    requestAnimationFrame(tick);
  }
  root.addEventListener("pointerdown", function (e) {
    drag = { x: e.clientX, a: ang };
    root.setPointerCapture(e.pointerId);
  });
  root.addEventListener("pointermove", function (e) {
    if (!drag) return;
    ang = drag.a + (e.clientX - drag.x) * 0.5;
    lastUser = performance.now();
  });
  ["pointerup", "pointercancel"].forEach(function (ev) {
    root.addEventListener(ev, function () {
      drag = null;
      lastUser = performance.now();
    });
  });
  root.addEventListener("contextmenu", function (e) {
    e.preventDefault();
  });

  function setEd(v) {
    var d = ED[v] || ED.premium;
    root.setAttribute("data-edition", v);
    F.front.querySelector("img").src = d.face;
    F.back.querySelector("img").src = d.dos;
    F.spine.querySelector("img").src = d.tranche;
    book.setAttribute("aria-label", d.alt);
    ep = d.ep;
    size();
    var th = document.querySelector("[data-b3d-thumb]");
    if (th) {
      th.querySelector("img").src = d.thumb;
      th.setAttribute("data-alt", d.alt);
    }
  }
  document.querySelectorAll('input[name="ed"]').forEach(function (r) {
    r.addEventListener("change", function () {
      if (r.checked) {
        setEd(r.value);
        /* revient sur le livre 3D quand on change d'édition */
        var th = document.querySelector("[data-b3d-thumb]");
        if (th) th.click();
        ang = -28;
        lastUser = performance.now();
      }
    });
  });
  var cur = document.querySelector('input[name="ed"]:checked');
  setEd(cur ? cur.value : "premium");
  window.addEventListener("resize", size);
  draw();
  requestAnimationFrame(tick);
})();
