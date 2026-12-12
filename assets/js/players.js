/* Bod'Tests : les lecteurs d'activités (quiz, flashcards, leçon, fichier HTML/PDF). */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Mini Markdown : **gras**, *italique*, `code`, [lien](url).
  function inline(s) {
    return esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
      .replace(/`(.+?)`/g, "<code>$1</code>")
      .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }
  // Mini Markdown pour les leçons .md : titres, listes, citations, paragraphes.
  function markdown(md) {
    const out = [];
    let list = null, para = [];
    const flush = () => {
      if (para.length) { out.push("<p>" + inline(para.join(" ")) + "</p>"); para = []; }
      if (list) { out.push(`</${list}>`); list = null; }
    };
    for (const raw of md.replace(/\r/g, "").split("\n")) {
      const line = raw.trimEnd();
      let m;
      if (!line.trim()) { flush(); continue; }
      if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { flush(); out.push(`<h${m[1].length + 1}>${inline(m[2])}</h${m[1].length + 1}>`); continue; }
      if ((m = line.match(/^>\s?(.*)$/))) { flush(); out.push(`<blockquote>${Icon("lightbulb")}<span>${inline(m[1])}</span></blockquote>`); continue; }
      if ((m = line.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/))) {
        if (para.length) { out.push("<p>" + inline(para.join(" ")) + "</p>"); para = []; }
        const tag = m[1] ? "ol" : "ul";
        if (list !== tag) { if (list) out.push(`</${list}>`); out.push(`<${tag}>`); list = tag; }
        out.push(`<li>${inline(m[2])}</li>`);
        continue;
      }
      if (list) { out.push(`</${list}>`); list = null; }
      para.push(line.trim());
    }
    flush();
    return out.join("\n");
  }

  // Raccourcis clavier de l'activité en cours (1-4 pour répondre, flèches et Espace pour les cartes).
  let keyHandler = null;
  document.addEventListener("keydown", e => {
    if (keyHandler && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) keyHandler(e);
  });

  function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  function topBar(ctx, extra = "") {
    return `<div class="activity-top">
      <button class="icon-btn" data-back aria-label="Back to the folder" title="Back">${Icon("arrow-left")}</button>
      ${extra}
    </div>`;
  }

  function wireBack(root, ctx) { root.querySelector("[data-back]").onclick = ctx.back; }

  // Fin d'activité : on enregistre, puis les récompenses partent de la carte vers le compteur.
  async function finish(ctx, type, fromEl, score20) {
    const gains = Store.complete(ctx.key, { type, title: ctx.title, score20 });
    return gains;
  }

  /* ===================== QUIZ ===================== */
  function quiz(root, data, ctx) {
    const qs = (data.questions || []).filter(q => q && Array.isArray(q.choices) && q.choices.length);
    let i = 0, correct = 0, streak = 0, locked = false;
    root.innerHTML = `<div class="activity">
      ${topBar(ctx, `<div class="progress" role="progressbar" aria-label="Progression"><div class="progress-bar"></div></div>
      <div class="streak" title="Correct answers in a row">${Icon("fire")}<span data-streak>0</span></div>`)}
      <div data-stage></div>
    </div>`;
    wireBack(root, ctx);
    const stage = root.querySelector("[data-stage]");
    const bar = root.querySelector(".progress-bar");
    const streakEl = root.querySelector("[data-streak]");

    if (!qs.length) { stage.innerHTML = `<div class="card empty">${Icon("checkbox-on")}This quiz has no questions yet.</div>`; return; }

    function show() {
      locked = false;
      const q = qs[i];
      const card = h(`<div class="card">
        <div class="q-count">Question ${i + 1} / ${qs.length}</div>
        <div class="question">${inline(q.q)}</div>
        <div class="choices">${q.choices.map((c, k) => `<button class="choice" data-k="${k}"><span class="key">${k + 1}</span><span>${inline(c)}</span></button>`).join("")}</div>
        <div class="feedback" aria-live="polite"></div>
        <div class="btn-row" hidden><button class="btn" data-next>${i + 1 < qs.length ? "Continue" : "See my result"}</button></div>
      </div>`);
      stage.replaceChildren(card);
      card.querySelectorAll(".choice").forEach(b => (b.onclick = () => answer(+b.dataset.k, card)));
      card.querySelector("[data-next]").onclick = next;
      Fx.slideIn(card);
    }

    function answer(k, card) {
      if (locked) return;
      locked = true;
      const q = qs[i];
      const good = k === q.answer;
      const btns = card.querySelectorAll(".choice");
      btns.forEach(b => (b.disabled = true));
      const fb = card.querySelector(".feedback");
      if (good) {
        correct++; streak++;
        btns[k].classList.add("correct");
        Fx.good(btns[k]);
        fb.className = "feedback ok";
        fb.innerHTML = Icon("check") + "<div><strong>Well done!</strong> " + (q.explain ? inline(q.explain) : "") + "</div>";
        const S = Store.REWARDS;
        if (streak % S.streakSize === 0) {
          Store.add(S.streakBolts, S.streakGlasses);
          Fx.toast(`Perfect streak! +${S.streakBolts} bolts and +${S.streakGlasses} glasses`, "fire");
          Fx.reward(btns[k], S.streakBolts, S.streakGlasses);
        }
      } else {
        streak = 0;
        btns[k].classList.add("wrong");
        if (btns[q.answer]) btns[q.answer].classList.add("correct");
        Fx.bad(btns[k]);
        fb.className = "feedback ko";
        fb.innerHTML = Icon("close") + `<div>The right answer was: <strong>${inline(q.choices[q.answer])}</strong>. ` + (q.explain ? inline(q.explain) : "") + "</div>";
      }
      streakEl.textContent = streak;
      Fx.pop(streakEl.parentElement);
      Fx.progress(bar, ((i + 1) / qs.length) * 100);
      const row = card.querySelector(".btn-row");
      row.hidden = false;
      row.querySelector("button").focus({ preventScroll: true });
    }

    async function next() {
      await Fx.slideOut(stage.firstElementChild);
      i++;
      if (i < qs.length) show(); else end();
    }

    async function end() {
      const score20 = Math.round((correct / qs.length) * 40) / 2; // note sur 20, au demi-point
      const gains = await finish(ctx, "quiz", null, score20);
      const msg = score20 >= 20 ? "Perfect, nothing to add!" : score20 >= 18 ? "Excellent work!" : score20 >= 14 ? "Very good, keep it up!" : score20 >= 10 ? "Good start, try again to improve!" : "Keep going, read the lesson again and retry!";
      const icon = score20 >= 18 ? "trophy" : score20 >= 14 ? "star" : score20 >= 10 ? "thumbs-up" : "book-open";
      const card = h(`<div class="card result">
        <div class="result-icon">${Icon(icon)}</div>
        <div class="muted">${esc(ctx.title)}</div>
        <div class="score">${score20}<small> /20</small></div>
        <div>${correct} correct answer${correct > 1 ? "s" : ""} out of ${qs.length}</div>
        <p class="msg">${msg}</p>
        <div class="gains">
          <span class="gain bolt">${Icon("zap")} +${gains.bolts}</span>
          ${gains.glasses ? `<span class="gain glasses">${Icon("sunglasses")} +${gains.glasses}</span>` : ""}
        </div>
        ${!gains.glasses && score20 >= 18 ? `<p class="muted">You already won the glasses for this quiz.</p>` : ""}
        <div class="btn-row center">
          <button class="btn secondary" data-again>${Icon("reload")} Try again</button>
          <button class="btn" data-done>${Icon("folder")} Back to the folder</button>
        </div>
      </div>`);
      stage.replaceChildren(card);
      card.querySelector("[data-again]").onclick = () => quiz(root, data, ctx);
      card.querySelector("[data-done]").onclick = ctx.back;
      await Fx.pop(card);
      Fx.reward(card.querySelector(".gains"), gains.bolts, gains.glasses);
    }

    keyHandler = e => {
      const card = stage.firstElementChild;
      if (!card) return;
      if (!locked && /^[1-9]$/.test(e.key)) { const b = card.querySelectorAll(".choice")[+e.key - 1]; if (b) b.click(); }
    };
    show();
  }

  /* ===================== FLASHCARDS ===================== */
  function flashcards(root, data, ctx) {
    let cards = (data.cards || []).filter(c => c && (c.front || c.back));
    let i = 0, back = false, busy = false;
    const seen = new Set();
    root.innerHTML = `<div class="activity">
      ${topBar(ctx, `<div class="progress"><div class="progress-bar"></div></div>`)}
      <h1>${esc(ctx.title)}</h1>
      <p class="muted">Click the card (or press Space) to flip it. Use the left / right arrows to change cards.</p>
      <div data-stage></div>
    </div>`;
    wireBack(root, ctx);
    const stage = root.querySelector("[data-stage]");
    const bar = root.querySelector(".progress-bar");
    if (!cards.length) { stage.innerHTML = `<div class="card empty">${Icon("card-text")}This deck has no cards yet.</div>`; return; }

    stage.innerHTML = `
      <div class="flash-stage"><div class="flashcard" tabindex="0" role="button" aria-label="Flip the card">
        <div class="flash-face flash-front"></div><div class="flash-face flash-back"></div>
      </div></div>
      <div class="flash-nav">
        <button class="icon-btn" data-prev aria-label="Previous card">${Icon("arrow-left")}</button>
        <span class="flash-count"></span>
        <button class="icon-btn" data-next aria-label="Next card">${Icon("arrow-right")}</button>
      </div>
      <div class="btn-row center">
        <button class="btn secondary" data-shuffle>${Icon("shuffle")} Shuffle</button>
        <button class="btn success" data-finish disabled>${Icon("check")} I've reviewed them all</button>
      </div>`;
    const card = stage.querySelector(".flashcard");
    const front = stage.querySelector(".flash-front"), backEl = stage.querySelector(".flash-back");
    const finishBtn = stage.querySelector("[data-finish]");

    function render() {
      front.innerHTML = "<small>Front</small>" + inline(cards[i].front) + `<span class="hint">${Icon("refresh")} Click to flip</span>`;
      backEl.innerHTML = "<small>Back</small>" + inline(cards[i].back);
      stage.querySelector(".flash-count").textContent = `${i + 1} / ${cards.length}`;
    }
    async function flip() {
      if (busy) return; busy = true;
      back = !back;
      if (back) seen.add(i);
      Fx.progress(bar, (seen.size / cards.length) * 100);
      if (seen.size === cards.length && finishBtn.disabled) { finishBtn.disabled = false; Fx.elastic(finishBtn); }
      await Fx.flip(card, back);
      busy = false;
    }
    async function go(d) {
      if (busy) return; busy = true;
      if (back) { back = false; card.style.transform = "rotateY(0deg)"; }
      await Fx.slideOut(card);
      i = (i + d + cards.length) % cards.length;
      render();
      await Fx.slideIn(card);
      busy = false;
    }
    card.onclick = flip;
    card.onkeydown = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } };
    keyHandler = e => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === " " && e.target !== card) { e.preventDefault(); flip(); }
    };
    stage.querySelector("[data-prev]").onclick = () => go(-1);
    stage.querySelector("[data-next]").onclick = () => go(1);
    stage.querySelector("[data-shuffle]").onclick = () => {
      cards = cards.map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      seen.clear(); i = 0; back = false; card.style.transform = "rotateY(0deg)";
      finishBtn.disabled = true; Fx.progress(bar, 0); render(); Fx.elastic(card);
    };
    finishBtn.onclick = async () => {
      const gains = await finish(ctx, "flashcards");
      Fx.toast(`Deck reviewed! +${gains.bolts} bolts`, "zap");
      finishBtn.disabled = true;
      await Fx.reward(finishBtn, gains.bolts, gains.glasses);
    };
    render();
    Fx.pop(card);
  }

  /* ===================== LEÇON ===================== */
  /* ===================== PAGE HTML / PDF ===================== */
  // La page du prof s'affiche dans le site (isolée). « Expand » l'agrandit par-dessus le site,
  // fond flouté ; « New tab » l'ouvre à part si elle ne s'affiche pas bien.
  // Les éclairs arrivent dès l'ouverture, une seule fois par fichier.
  const HINT_KEY = "bodtests.pageHint";
  let onLeave = null;
  function page(root, data, ctx) {
    const isPdf = /\.pdf($|[?&])/i.test(data.url) || /\.pdf$/i.test(ctx.key);
    const T = Content.TYPES[ctx.type] || Content.TYPES.lesson;
    let firstTime = false;
    try { firstTime = !localStorage.getItem(HINT_KEY); localStorage.setItem(HINT_KEY, "1"); } catch {}
    root.innerHTML = `<div class="activity page-activity">${topBar(ctx, `<div class="grow activity-title"><span class="type-tile t-${ctx.type}">${Icon(T.icon)}</span>${esc(ctx.title)}</div>
        <button class="btn secondary small" data-expand>${Icon("scale")}<span>Expand</span></button>
        <a class="btn secondary small" href="${esc(data.url)}" target="_blank" rel="noopener">${Icon("external-link")}<span>New tab</span></a>`)}
      ${firstTime ? `<p class="page-hint" data-hint>${Icon("info-box")}<span>Page not showing properly? Click <b>New tab</b> to open it in another browser tab.</span><button class="icon-btn small" data-hint-close aria-label="Close">${Icon("close")}</button></p>` : ""}
      <div class="page-frame" data-frame>
        <div class="page-frame-bar">
          <span class="grow">${esc(ctx.title)}</span>
          <a class="btn secondary small" href="${esc(data.url)}" target="_blank" rel="noopener">${Icon("external-link")}<span>New tab</span></a>
          <button class="btn small" data-shrink>${Icon("close")}<span>Close</span></button>
        </div>
        <iframe class="frame frame-tall" src="${esc(data.url)}" title="${esc(ctx.title)}" allow="fullscreen" ${isPdf ? "" : `sandbox="allow-scripts allow-forms allow-popups allow-modals"`}></iframe>
      </div>
    </div>`;
    wireBack(root, ctx);
    const frame = root.querySelector("[data-frame]");
    const expand = on => {
      // Un parent animé (transform) empêcherait la page de couvrir tout l'écran : on l'annule.
      for (let el = frame.parentElement; el && el !== document.body; el = el.parentElement) {
        if (on) { el.dataset.prevTransform = el.style.transform || ""; el.style.transform = "none"; }
        else if ("prevTransform" in el.dataset) { el.style.transform = el.dataset.prevTransform; delete el.dataset.prevTransform; }
      }
      frame.classList.toggle("expanded", on);
      document.body.classList.toggle("page-expanded", on);
    };
    root.querySelector("[data-expand]").onclick = () => expand(true);
    root.querySelector("[data-shrink]").onclick = () => expand(false);
    const esc_ = e => { if (e.key === "Escape") expand(false); };
    document.addEventListener("keydown", esc_);
    const hint = root.querySelector("[data-hint]");
    if (hint) hint.querySelector("[data-hint-close]").onclick = () => hint.remove();
    onLeave = () => { document.removeEventListener("keydown", esc_); document.body.classList.remove("page-expanded"); };

    if (!Store.isDone(ctx.key)) {
      const gains = Store.complete(ctx.key, { type: ctx.type, title: ctx.title });
      setTimeout(() => {
        Fx.toast(`+${gains.bolts} bolts!`, "zap");
        Fx.reward(root.querySelector(".activity-title"), gains.bolts, gains.glasses);
      }, 500);
    }
  }

  /* ===================== LEÇON ===================== */
  /* ===================== LEÇON ===================== */
  function lesson(root, data, ctx) {
    let body = "";
    if (data.embed) {
      body = data.url.match(/\.pdf$/i)
        ? `<iframe class="frame" src="${esc(data.url)}" title="${esc(ctx.title)}"></iframe>`
        : `<iframe class="frame" src="${esc(data.url)}" title="${esc(ctx.title)}" sandbox="allow-scripts allow-forms allow-popups"></iframe>`;
      body += `<p class="muted">File not showing? <a href="${esc(data.url)}" target="_blank" rel="noopener">Open it in a new tab</a>.</p>`;
    } else if (data.markdown != null) {
      body = `<div class="card lesson">${markdown(data.markdown)}</div>`;
    } else {
      const secs = (data.sections || []).map(s => `<section>
        ${s.title ? `<h2>${inline(s.title)}</h2>` : ""}
        ${s.text ? `<p>${inline(s.text)}</p>` : ""}
        ${s.list ? `<ul>${s.list.map(x => `<li>${inline(x)}</li>`).join("")}</ul>` : ""}
        ${s.examples ? `<ul class="examples">${s.examples.map(x => `<li>${Icon("message-text")}<span>${inline(x)}</span></li>`).join("")}</ul>` : ""}
        ${s.tip ? `<p class="tip">${Icon("lightbulb")}<span>${inline(s.tip)}</span></p>` : ""}
      </section>`).join("");
      body = `<div class="card lesson">
        <h1>${esc(data.title || ctx.title)}</h1>
        ${data.description ? `<p class="muted">${inline(data.description)}</p>` : ""}
        ${secs || (data.text ? `<p>${inline(data.text)}</p>` : "")}
      </div>`;
    }
    const label = Icon("check") + (ctx.type === "lesson" ? " I've finished the lesson" : " I'm done");
    root.innerHTML = `<div class="activity">${topBar(ctx, `<div class="grow activity-title"><span class="type-tile t-${ctx.type}">${Icon(Content.TYPES[ctx.type].icon)}</span>${esc(ctx.title)}</div>`)}
      ${body}
      <div class="btn-row center"><button class="btn" data-finish>${label}</button></div>
    </div>`;
    wireBack(root, ctx);
    root.querySelectorAll("section, .lesson > h1, .lesson > p, .lesson > ul, .lesson > h2").forEach(el => (el.style.opacity = 0));
    Fx.cascade(root.querySelectorAll("section, .lesson > h1, .lesson > p, .lesson > ul, .lesson > h2"));
    const btn = root.querySelector("[data-finish]");
    btn.onclick = async () => {
      btn.disabled = true;
      const gains = await finish(ctx, ctx.type);
      btn.innerHTML = Icon("check") + " Done";
      Fx.toast(`Nice job! +${gains.bolts} bolts`, "zap");
      await Fx.reward(btn, gains.bolts, gains.glasses);
      setTimeout(ctx.back, 600);
    };
  }

  window.Players = {
    esc, inline, markdown, h,
    stop() {
      keyHandler = null;
      const leave = onLeave; onLeave = null;
      if (leave) leave();
    },
    play(root, data, ctx) {
      keyHandler = null;
      // Une page HTML/PDF s'affiche dans le site ; les éclairs arrivent au retour.
      if (data.embed) return page(root, data, ctx);
      if (ctx.type === "quiz") return quiz(root, data, ctx);
      if (ctx.type === "flashcards") return flashcards(root, data, ctx);
      return lesson(root, data, ctx);
    }
  };
})();
