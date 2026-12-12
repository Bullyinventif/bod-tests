/* Bod'Tests : toutes les animations, avec anime.js 3.2.2.
   Si anime.js ne se charge pas (hors ligne) ou si l'élève a demandé moins d'animations,
   le site marche quand même : les éléments apparaissent simplement sans mouvement. */
(function () {
  const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ok = () => typeof window.anime === "function" && !reduced;
  const list = t => (t instanceof Element ? [t] : Array.from(t || []));

  // Lance une animation et renvoie une promesse résolue à la fin.
  function A(opts) {
    if (!ok()) {
      // Pas d'animation : on remet les éléments dans leur état normal.
      list(opts.targets).forEach(el => { if (el.style) { el.style.opacity = ""; el.style.transform = ""; } });
      return Promise.resolve();
    }
    return anime(opts).finished;
  }

  const shown = { bolts: null, glasses: null };
  let hold = 0;

  const Fx = {
    ok,
    // Changement de page : fondu + léger glissement vers le haut.
    pageIn: el => A({ targets: el, opacity: [0, 1], translateY: [18, 0], duration: 420, easing: "easeOutCubic" }),
    pageOut: el => A({ targets: el, opacity: [1, 0], translateY: [0, -8], duration: 160, easing: "easeInQuad" }),

    // Dossiers : apparition en cascade.
    cascade: nodes => A({
      targets: list(nodes), opacity: [0, 1], translateY: [24, 0], scale: [.92, 1],
      delay: ok() ? anime.stagger(55) : 0, duration: 520, easing: "easeOutBack"
    }),
    // Petite réaction élastique au clic.
    elastic: el => A({ targets: el, scale: [.9, 1], duration: 700, easing: "easeOutElastic(1, .45)" }),
    // Fichiers : ouverture en rebond.
    bounceIn: nodes => A({
      targets: list(nodes), opacity: [0, 1], scale: [.4, 1], translateY: [20, 0],
      delay: ok() ? anime.stagger(60) : 0, duration: 650, easing: "spring(1, 80, 11, 0)"
    }),
    // Quiz : la question entre en glissant.
    slideIn: el => A({ targets: el, opacity: [0, 1], translateX: [60, 0], duration: 450, easing: "easeOutCubic" }),
    slideOut: el => A({ targets: el, opacity: [1, 0], translateX: [0, -60], duration: 220, easing: "easeInCubic" }),
    // Bonne réponse : léger rebond vert.
    good: el => A({ targets: el, scale: [1, 1.06, 1], duration: 450, easing: "easeOutQuad" }),
    // Mauvaise réponse : secousse rouge.
    bad: el => A({ targets: el, translateX: [0, -10, 10, -8, 8, -4, 4, 0], duration: 480, easing: "easeInOutSine" }),
    pop: el => A({ targets: el, scale: [.6, 1], opacity: [0, 1], duration: 600, easing: "easeOutElastic(1, .6)" }),
    progress: (el, pct) => ok()
      ? A({ targets: el, width: pct + "%", duration: 400, easing: "easeOutCubic" })
      : (el.style.width = pct + "%", Promise.resolve()),

    // Flashcards : retournement 3D.
    flip(card, toBack) {
      if (!ok()) { card.style.transform = toBack ? "rotateY(180deg)" : ""; return Promise.resolve(); }
      return A({ targets: card, rotateY: toBack ? [0, 180] : [180, 360], scale: [1, 1.04, 1], duration: 650, easing: "easeOutBack" })
        .then(() => { if (!toBack) card.style.transform = "rotateY(0deg)"; });
    },

    /* ---------- Compteurs du haut ---------- */
    syncCounters(state, force) {
      if (hold && !force) return;
      shown.bolts = state.bolts; shown.glasses = state.glasses;
      setText("bolts", state.bolts);
      setText("glasses", state.glasses);
    },
    countUp(kind, to) {
      const from = shown[kind] ?? 0;
      shown[kind] = to;
      if (!ok()) { setText(kind, to); return Promise.resolve(); }
      const obj = { v: from };
      A({ targets: document.querySelectorAll(`[data-target="${kind}"]`), scale: [1, 1.18, 1], duration: 600, easing: "easeOutElastic(1, .5)" });
      return A({ targets: obj, v: to, round: 1, duration: 700, easing: "easeOutCubic", update: () => setText(kind, obj.v) });
    },

    /* Récompense : les ⚡ et 👓 explosent depuis "from", puis filent vers le compteur,
       dont le chiffre augmente en animation. La valeur est déjà enregistrée dans Store. */
    async reward(from, bolts, glasses) {
      if (!bolts && !glasses) return;
      hold++;
      const target = { bolts: Store.get().bolts, glasses: Store.get().glasses };
      // Le compteur affiche encore l'ancienne valeur jusqu'à l'arrivée des icônes.
      if (ok()) {
        if (bolts) { shown.bolts = Math.min(shown.bolts ?? 0, target.bolts - bolts); setText("bolts", shown.bolts); }
        if (glasses) { shown.glasses = Math.min(shown.glasses ?? 0, target.glasses - glasses); setText("glasses", shown.glasses); }
      }
      try {
        const r = (from && from.getBoundingClientRect) ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const jobs = [];
        if (bolts) jobs.push(burst("bolts", Math.min(bolts, 10), cx, cy).then(() => Fx.countUp("bolts", target.bolts)));
        if (glasses) jobs.push(burst("glasses", Math.min(glasses * 2, 6), cx, cy, 120).then(() => Fx.countUp("glasses", target.glasses)));
        await Promise.all(jobs);
      } finally {
        hold--;
        if (!hold) Fx.syncCounters(Store.get(), true);
      }
    },

    toast(text, icon) {
      const t = document.getElementById("toast");
      t.innerHTML = (icon ? Icon(icon) : "") + "<span></span>";
      t.lastChild.textContent = text;
      if (!ok()) { t.style.opacity = 1; t.style.transform = "translateX(-50%)"; setTimeout(() => (t.style.opacity = 0), 2400); return; }
      anime.remove(t);
      anime.timeline({ targets: t })
        .add({ opacity: [0, 1], translateX: ["-50%", "-50%"], translateY: [120, 0], duration: 450, easing: "easeOutBack" })
        .add({ opacity: 0, translateY: 40, duration: 300, easing: "easeInQuad", delay: 2200 });
    }
  };

  function setText(kind, v) {
    document.querySelectorAll(`[data-count="${kind}"]`).forEach(el => (el.textContent = v));
  }
  // Le compteur visible (barre latérale sur ordinateur, barre du haut sur mobile).
  function visibleTarget(kind) {
    for (const el of document.querySelectorAll(`[data-target="${kind}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) return r;
    }
    return { left: innerWidth - 60, top: 20, width: 0, height: 0 };
  }

  function burst(kind, n, cx, cy, delay = 0) {
    const layer = document.getElementById("fx-layer");
    const dest = visibleTarget(kind);
    const dx = dest.left + dest.width / 2 - cx, dy = dest.top + dest.height / 2 - cy;
    const icon = kind === "bolt" || kind === "bolts" ? "zap" : "sunglasses";
    if (!ok()) return Promise.resolve();
    const parts = Array.from({ length: n }, () => {
      const s = document.createElement("span");
      s.className = "fx " + (icon === "zap" ? "bolt" : "glasses"); s.innerHTML = Icon(icon);
      s.style.left = cx - 14 + "px"; s.style.top = cy - 14 + "px";
      layer.appendChild(s);
      return s;
    });
    const tl = anime.timeline({ easing: "easeOutCubic" });
    // 1. L'explosion.
    tl.add({
      targets: parts,
      translateX: () => anime.random(-110, 110),
      translateY: () => anime.random(-110, 50),
      scale: [0.2, () => anime.random(10, 16) / 10],
      rotate: () => anime.random(-40, 40),
      duration: 520, delay: anime.stagger(25, { start: delay })
    });
    // 2. Le vol vers le compteur.
    tl.add({
      targets: parts,
      translateX: dx, translateY: dy, scale: 0.6, rotate: 0,
      duration: 650, easing: "easeInCubic", delay: anime.stagger(45)
    });
    return tl.finished.then(() => parts.forEach(p => p.remove()));
  }

  window.Fx = Fx;
})();
