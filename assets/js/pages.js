/* Bod'Tests : les pages (Accueil, Dossier, Studio, Importer, Compte) et la page d'une activité. */
(function () {
  const { esc, h } = Players;
  const enc = encodeURIComponent;
  const IMPORTED = "__importes__";
  const T = type => Content.TYPES[type] || Content.TYPES.lesson;
  const tile = type => `<span class="type-tile t-${Content.TYPES[type] ? type : "lesson"}">${Icon(T(type).icon)}</span>`;
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const score = n => String(n).replace(".", ",");

  // Le dossier virtuel « Importés » : les créations du Studio que l'élève y a rangées.
  function importedChapter() {
    const s = Store.get();
    const files = s.imported.map(id => Store.artifact(id)).filter(Boolean).map(a => ({
      name: a.id, key: "s:" + a.id, type: a.type, title: a.title || "Sans titre",
      description: a.description || (a.type === "quiz" ? plural((a.questions || []).length, "question", "questions") : plural((a.cards || []).length, "carte", "cartes")),
      studio: true
    }));
    return files.length ? { folder: IMPORTED, title: "Importés", icon: "download", files } : null;
  }
  async function allChapters() {
    const list = await Content.chapters();
    const imp = importedChapter();
    return imp ? [...list, imp] : list;
  }
  const fileHref = (chap, f) => f.studio ? `#/s/${enc(f.name)}` : `#/c/${enc(chap.folder)}/${enc(f.name)}`;
  const chapterIcon = c => (c.icon && Icon.has(c.icon) ? c.icon : null);

  function emptyBox(icon, html) { return `<div class="card empty">${Icon(icon)}${html}</div>`; }

  /* ===================== ACCUEIL : seulement les dossiers ===================== */
  async function home(root) {
    const s = Store.get();
    root.innerHTML = `<section class="hero">
        <div>
          <h1>${s.pseudo ? `Hello ${esc(s.pseudo)} !` : "Welcome !"}</h1>
          <p>Choisis un chapitre pour réviser tes leçons, tes flashcards et tes quiz d'anglais.</p>
          <div data-continue></div>
        </div>
        <div class="hero-stats" data-stats></div>
      </section>
      <h2 class="section-title">${Icon("folder")} Chapitres <span class="count" data-count-ch></span></h2>
      <div class="folders" aria-label="Chapitres"><div class="muted">Chargement des chapitres…</div></div>`;
    const grid = root.querySelector(".folders");
    let chapters;
    try { chapters = await allChapters(); }
    catch { grid.outerHTML = emptyBox("cancel", "Impossible de charger les chapitres. Vérifie ta connexion."); return; }

    // Statistiques et bouton « Continuer ».
    const all = chapters.filter(c => c.folder !== IMPORTED).flatMap(c => c.files.map(f => ({ c, f })));
    const doneCount = all.filter(x => Store.isDone(x.f.key)).length;
    root.querySelector("[data-stats]").innerHTML = `
      <div class="hero-stat">${Icon("folder")}<b>${chapters.filter(c => c.folder !== IMPORTED).length}</b><span>chapitres</span></div>
      <div class="hero-stat">${Icon("check")}<b>${doneCount}/${all.length}</b><span>terminées</span></div>
      <div class="hero-stat">${Icon("zap", "gold")}<b>${s.bolts}</b><span>éclairs</span></div>`;
    const next = all.find(x => !Store.isDone(x.f.key));
    if (next) root.querySelector("[data-continue]").innerHTML = `<a class="btn" href="${fileHref(next.c, next.f)}">${Icon("play")} Continuer : ${esc(next.f.title)}</a>`;
    else if (all.length) root.querySelector("[data-continue]").innerHTML = `<p style="margin-top:16px">${Icon("trophy")} Tu as tout terminé, bravo !</p>`;
    root.querySelector("[data-count-ch]").textContent = chapters.length;

    if (!chapters.length) { grid.outerHTML = emptyBox("folder", "Aucun chapitre pour l'instant. Le professeur n'a encore rien déposé."); return; }
    grid.innerHTML = "";
    chapters.forEach(c => {
      const done = c.files.filter(f => Store.isDone(f.key)).length;
      const n = { lesson: 0, flashcards: 0, quiz: 0 };
      c.files.forEach(f => (n[f.type] = (n[f.type] || 0) + 1));
      const meta = ["lesson", "flashcards", "quiz"].filter(t => n[t]).map(t => `<span title="${T(t).label}">${Icon(T(t).icon)} ${n[t]}</span>`).join("");
      const pct = c.files.length ? Math.round((done / c.files.length) * 100) : 0;
      const ci = chapterIcon(c);
      const el = h(`<a class="folder" href="#/dossier/${enc(c.folder)}">
        <span class="folder-arrow">${Icon("chevron-right")}</span>
        <span class="folder-art">${Icon("folder")}${ci ? `<span class="folder-badge">${Icon(ci)}</span>` : ""}</span>
        <span class="folder-name">${esc(c.title)}</span>
        <span class="folder-meta">${meta || "Vide pour l'instant"}</span>
        <span class="bar-label"><span>Progression</span><b>${done}/${c.files.length}</b></span>
        <span class="bar"><i data-pct="${pct}"></i></span>
      </a>`);
      el.style.opacity = 0;
      // Au clic : petite réaction élastique, puis ouverture du dossier.
      el.addEventListener("click", e => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        Fx.elastic(el);
        setTimeout(() => (location.hash = el.getAttribute("href")), 260);
      });
      grid.appendChild(el);
    });
    Fx.cascade(grid.children).then(() => grid.querySelectorAll(".bar > i").forEach(b => Fx.progress(b, +b.dataset.pct)));
  }

  /* ===================== DOSSIER : ses fichiers, sur une page à part ===================== */
  async function folder(root, name) {
    root.innerHTML = `<div class="muted">Chargement…</div>`;
    let c;
    try { c = (await allChapters()).find(x => x.folder === name); } catch {}
    if (!c) { root.innerHTML = emptyBox("folder", `Ce dossier n'existe pas (ou plus).<div class="btn-row center"><a class="btn" href="#/accueil">${Icon("arrow-left")} Retour aux chapitres</a></div>`); return; }
    const done = c.files.filter(f => Store.isDone(f.key)).length;
    const pct = c.files.length ? Math.round((done / c.files.length) * 100) : 0;
    const counts = { all: c.files.length };
    c.files.forEach(f => (counts[f.type] = (counts[f.type] || 0) + 1));
    root.innerHTML = `
      <nav class="crumbs" aria-label="Fil d'Ariane"><a href="#/accueil">${Icon("home")} Chapitres</a>${Icon("chevron-right")}<span>${esc(c.title)}</span></nav>
      <div class="folder-head">
        <a class="icon-btn" href="#/accueil" aria-label="Retour aux chapitres" title="Retour">${Icon("arrow-left")}</a>
        <span class="art">${Icon(chapterIcon(c) || "folder")}</span>
        <div class="grow">
          <h1>${esc(c.title)}</h1>
          <div class="muted">${c.folder === IMPORTED ? "Tes créations du Studio que tu as importées." : `${plural(c.files.length, "activité", "activités")} · ${done} terminée${done > 1 ? "s" : ""}`}</div>
          <div class="bar"><i data-pct="${pct}"></i></div>
        </div>
      </div>
      <div class="filters" role="tablist" aria-label="Filtrer">
        <button class="chip active" data-filter="all">${Icon("grid-3x3") }Tout <small>${counts.all}</small></button>
        ${["lesson", "flashcards", "quiz"].filter(t => counts[t]).map(t => `<button class="chip" data-filter="${t}">${Icon(T(t).icon)}${T(t).label}${t === "quiz" || t === "flashcards" ? "" : "s"} <small>${counts[t]}</small></button>`).join("")}
      </div>
      <div class="files"></div>`;
    const files = root.querySelector(".files");
    if (!c.files.length) files.outerHTML = emptyBox("folder", "Ce dossier est encore vide.");
    c.files.forEach(f => {
      const info = Store.doneInfo(f.key);
      const status = info
        ? `<span class="status done">${Icon("check")} Terminé${info.best != null ? ` · ${score(info.best)}/20` : ""}</span>`
        : `<span class="status">${Icon("sparkles")} À faire</span>`;
      const el = h(`<a class="file" href="${fileHref(c, f)}" data-type="${f.type}">
        <div class="file-top">${tile(f.type)}<div><div class="file-type">${T(f.type).label}</div><div class="file-title">${esc(f.title)}</div></div></div>
        <p class="file-desc">${esc(f.description || "")}</p>
        <div class="file-foot">${status}<span class="go">${info ? "Refaire" : "Commencer"} ${Icon("arrow-right")}</span></div>
      </a>`);
      el.style.opacity = 0;
      files.appendChild(el);
    });
    Fx.bounceIn(files.children);
    Fx.progress(root.querySelector(".folder-head .bar > i"), pct);
    root.querySelectorAll("[data-filter]").forEach(chip => (chip.onclick = () => {
      root.querySelectorAll("[data-filter]").forEach(x => x.classList.toggle("active", x === chip));
      const shown = [];
      files.querySelectorAll(".file").forEach(el => {
        const on = chip.dataset.filter === "all" || el.dataset.type === chip.dataset.filter;
        el.hidden = !on;
        if (on) { el.style.opacity = 0; shown.push(el); }
      });
      Fx.bounceIn(shown);
    }));
  }

  /* ===================== ACTIVITÉ ===================== */
  async function activity(root, folderName, name) {
    root.innerHTML = `<div class="muted">Chargement…</div>`;
    const back = () => (location.hash = "#/dossier/" + enc(folderName));
    try {
      const chap = await Content.chapter(folderName);
      const f = chap && chap.files.find(x => x.name === name);
      if (!f) throw new Error("introuvable");
      const data = await Content.file(f);
      const type = data.embed ? f.type : data.type;
      Players.play(root, data, { key: f.key, title: data.title || f.title, type, back });
    } catch (e) {
      root.innerHTML = emptyBox("circle-question", `Ce fichier est introuvable ou mal écrit.<div class="btn-row center"><button class="btn">${Icon("arrow-left")} Retour</button></div>`);
      root.querySelector("button").onclick = back;
    }
  }

  function studioActivity(root, id) {
    const a = Store.artifact(id);
    const back = () => (location.hash = Store.isImported(id) ? "#/dossier/" + IMPORTED : "#/studio");
    if (!a) { location.hash = "#/studio"; return; }
    Players.play(root, a, { key: "s:" + a.id, title: a.title || "Sans titre", type: a.type, back });
  }

  /* ===================== STUDIO ===================== */
  const blankQuestion = () => ({ q: "", choices: ["", "", "", ""], answer: 0, explain: "" });
  const blankCard = () => ({ front: "", back: "" });
  let pendingDraft = null;

  function newArtifact(type) {
    const a = { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, title: "", description: "" };
    if (type === "quiz") a.questions = [blankQuestion()]; else a.cards = [blankCard(), blankCard()];
    return a;
  }

  function studio(root, editId) {
    const existing = editId && (Store.artifact(editId) || (pendingDraft && pendingDraft.id === editId ? pendingDraft : null));
    if (!existing) return studioList(root);
    const draft = JSON.parse(JSON.stringify(existing));
    const isQuiz = draft.type === "quiz";
    if (isQuiz) draft.questions = (draft.questions || []).map(q => ({ ...q, choices: [...q.choices, "", "", "", ""].slice(0, Math.max(4, q.choices.length)) }));

    root.innerHTML = `
      <nav class="crumbs"><a href="#/studio">${Icon("magic-edit")} Studio</a>${Icon("chevron-right")}<span>${isQuiz ? "Quiz" : "Flashcards"}</span></nav>
      <div class="page-head"><div><h1>${Icon(T(draft.type).icon)} ${existing.title ? "Modifier" : "Nouveau"} ${isQuiz ? "quiz" : "paquet de flashcards"}</h1>
      <p>Tout est enregistré dans ton navigateur.</p></div></div>
      <div class="card">
        <label class="field" for="a-title">Titre</label>
        <input class="input" id="a-title" maxlength="80" placeholder="${isQuiz ? "Ex. : Irregular verbs" : "Ex. : Animals vocabulary"}" value="${esc(draft.title)}">
        <label class="field" for="a-desc">Description <span class="muted">(facultatif)</span></label>
        <input class="input" id="a-desc" maxlength="140" placeholder="En une phrase, de quoi ça parle ?" value="${esc(draft.description || "")}">
        <div data-items></div>
        <div class="btn-row"><button class="btn secondary" data-add>${Icon("plus")} Ajouter ${isQuiz ? "une question" : "une carte"}</button></div>
      </div>
      <div class="btn-row">
        <button class="btn" data-save>${Icon("save")} Enregistrer</button>
        <button class="btn secondary" data-test>${Icon("play")} Tester</button>
        <a class="btn secondary" href="#/studio">${Icon("arrow-left")} Mes créations</a>
      </div>`;
    const items = root.querySelector("[data-items]");
    const arr = () => (isQuiz ? draft.questions : draft.cards);

    function render() {
      items.innerHTML = "";
      arr().forEach((it, n) => {
        const el = isQuiz
          ? h(`<div class="item">
              <div class="item-head"><span class="num">Question ${n + 1}</span><button class="link-btn" data-del>${Icon("trash")} Supprimer</button></div>
              <input class="input" data-f="q" placeholder="Écris ta question…" value="${esc(it.q)}" style="margin-top:10px">
              ${it.choices.map((c, k) => `<div class="choice-edit">
                <input type="radio" name="ans-${n}" value="${k}" ${it.answer === k ? "checked" : ""} title="Bonne réponse" aria-label="Le choix ${k + 1} est la bonne réponse">
                <input class="input" data-c="${k}" placeholder="Choix ${k + 1}${k < 2 ? "" : " (facultatif)"}" value="${esc(c)}">
              </div>`).join("")}
              <input class="input" data-f="explain" placeholder="Explication affichée après la réponse (facultatif)" value="${esc(it.explain || "")}" style="margin-top:10px">
              <div class="hint-line">${Icon("info-box")} Coche le rond à côté de la bonne réponse.</div>
            </div>`)
          : h(`<div class="item">
              <div class="item-head"><span class="num">Carte ${n + 1}</span><button class="link-btn" data-del>${Icon("trash")} Supprimer</button></div>
              <div class="two-cols" style="margin-top:10px">
                <input class="input" data-f="front" placeholder="Recto (ex. : a dog)" value="${esc(it.front)}">
                <input class="input" data-f="back" placeholder="Verso (ex. : un chien)" value="${esc(it.back)}">
              </div>
            </div>`);
        el.querySelectorAll("[data-f]").forEach(inp => (inp.oninput = () => (it[inp.dataset.f] = inp.value)));
        el.querySelectorAll("[data-c]").forEach(inp => (inp.oninput = () => (it.choices[+inp.dataset.c] = inp.value)));
        el.querySelectorAll("input[type=radio]").forEach(r => (r.onchange = () => (it.answer = +r.value)));
        el.querySelector("[data-del]").onclick = () => { arr().splice(n, 1); if (!arr().length) arr().push(isQuiz ? blankQuestion() : blankCard()); render(); };
        items.appendChild(el);
      });
    }
    render();

    root.querySelector("[data-add]").onclick = () => {
      arr().push(isQuiz ? blankQuestion() : blankCard());
      render();
      const last = items.lastElementChild;
      Fx.bounceIn(last);
      last.querySelector("input").focus();
    };
    root.querySelector("#a-title").oninput = e => (draft.title = e.target.value);
    root.querySelector("#a-desc").oninput = e => (draft.description = e.target.value);

    function clean() {
      const a = { id: draft.id, type: draft.type, title: draft.title.trim(), description: (draft.description || "").trim() };
      if (isQuiz) {
        a.questions = draft.questions.map(q => {
          const kept = q.choices.map((c, k) => [c.trim(), k]).filter(x => x[0]);
          return { q: q.q.trim(), choices: kept.map(x => x[0]), answer: kept.findIndex(x => x[1] === q.answer), explain: (q.explain || "").trim() };
        }).filter(q => q.q || q.choices.length);
      } else {
        a.cards = draft.cards.map(c => ({ front: c.front.trim(), back: c.back.trim() })).filter(c => c.front || c.back);
      }
      return a;
    }
    function check(a) {
      if (!a.title) return "Donne un titre à ta création.";
      if (isQuiz) {
        if (!a.questions.length) return "Ajoute au moins une question.";
        for (const [n, q] of a.questions.entries()) {
          if (!q.q) return `La question ${n + 1} n'a pas de texte.`;
          if (q.choices.length < 2) return `La question ${n + 1} a besoin d'au moins 2 choix.`;
          if (q.answer < 0) return `Question ${n + 1} : la bonne réponse cochée est vide.`;
        }
      } else {
        if (!a.cards.length) return "Ajoute au moins une carte.";
        const bad = a.cards.findIndex(c => !c.front || !c.back);
        if (bad >= 0) return `La carte ${bad + 1} doit avoir un recto et un verso.`;
      }
      return "";
    }
    function save() {
      const a = clean();
      const err = check(a);
      if (err) { Fx.toast(err, "warning-diamond"); return null; }
      Store.saveArtifact(a);
      return a;
    }
    root.querySelector("[data-save]").onclick = e => { const b = e.currentTarget; if (save()) { Fx.toast("Enregistré !", "check"); Fx.elastic(b); } };
    root.querySelector("[data-test]").onclick = () => { const a = save(); if (a) location.hash = "#/s/" + enc(a.id); };
  }

  function studioList(root) {
    const list = Store.get().studio;
    root.innerHTML = `<div class="page-head"><div><h1>${Icon("magic-edit")} Studio</h1><p>Crée tes propres quiz et flashcards pour réviser à ta façon.</p></div></div>
      <div class="create-grid">
        <button class="folder create-card" data-new="quiz">${tile("quiz")}<span class="folder-name">Nouveau quiz</span><span class="muted">Des questions à choix multiples, avec une note sur 20.</span></button>
        <button class="folder create-card" data-new="flashcards">${tile("flashcards")}<span class="folder-name">Nouvelles flashcards</span><span class="muted">Des cartes recto / verso pour apprendre ton vocabulaire.</span></button>
      </div>
      <h2 class="section-title">${Icon("notebook")} Mes créations <span class="count">${list.length}</span></h2>
      <div class="list" data-list></div>`;
    root.querySelectorAll("[data-new]").forEach(b => (b.onclick = () => {
      const a = newArtifact(b.dataset.new);
      pendingDraft = a; // gardé en mémoire jusqu'au premier « Enregistrer »
      Fx.elastic(b);
      setTimeout(() => (location.hash = "#/studio/" + a.id), 260);
    }));
    const box = root.querySelector("[data-list]");
    if (!list.length) box.innerHTML = emptyBox("magic-edit", "Tu n'as encore rien créé. Lance-toi !");
    list.forEach(a => box.appendChild(artifactRow(a, [
      ["play", "Jouer", "#/s/" + enc(a.id)],
      ["pencil", "Modifier", "#/studio/" + enc(a.id)],
      ["download", "Exporter", () => download(a)],
      ["trash", "", e => { if (confirmTwice(e.currentTarget, "Supprimer ?")) { Store.deleteArtifact(a.id); studioList(root); } }]
    ])));
    Fx.cascade(root.querySelectorAll(".create-card, .row"));
  }

  function artifactRow(a, actions, extra = "") {
    const n = a.type === "quiz" ? plural((a.questions || []).length, "question", "questions") : plural((a.cards || []).length, "carte", "cartes");
    const row = h(`<div class="row">${tile(a.type)}
      <div class="grow"><div class="title">${esc(a.title || "Sans titre")} ${extra}</div><div class="sub">${T(a.type).label} · ${n}</div></div>
      <div class="btn-row"></div>
    </div>`);
    const btns = row.querySelector(".btn-row");
    actions.forEach(([icon, label, act]) => {
      const inner = Icon(icon) + (label ? `<span>${esc(label)}</span>` : "");
      const b = typeof act === "string" ? h(`<a class="btn secondary small" href="${act}">${inner}</a>`) : h(`<button class="btn secondary small" ${label ? "" : `aria-label="Supprimer"`}>${inner}</button>`);
      if (typeof act === "function") b.onclick = act;
      btns.appendChild(b);
    });
    return row;
  }

  // Pas de fenêtre de confirmation : il faut cliquer deux fois.
  function confirmTwice(btn, label) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = "1";
    const old = btn.innerHTML;
    btn.innerHTML = Icon("warning-diamond") + `<span>${esc(label)}</span>`;
    btn.classList.add("danger");
    Fx.bad(btn);
    setTimeout(() => { delete btn.dataset.armed; btn.innerHTML = old; btn.classList.remove("danger"); }, 3000);
    return false;
  }

  function download(a) {
    const { id, updated, ...data } = a;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${a.type}-${(a.title || "creation").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  /* ===================== IMPORTER ===================== */
  function validImport(d) {
    const okQuiz = d.type === "quiz" && Array.isArray(d.questions) && d.questions.length && d.questions.every(q =>
      q && typeof q.q === "string" && Array.isArray(q.choices) && q.choices.length >= 2 &&
      q.choices.every(c => typeof c === "string") && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length);
    const okCards = d.type === "flashcards" && Array.isArray(d.cards) && d.cards.length && d.cards.every(c =>
      c && typeof c.front === "string" && typeof c.back === "string");
    return okQuiz || okCards;
  }

  function importer(root) {
    root.innerHTML = `<div class="page-head"><div><h1>${Icon("download")} Importer</h1><p>Range tes créations dans le dossier « Importés » de l'accueil.</p></div></div>
      <h2 class="section-title" style="margin-top:0">${Icon("magic-edit")} Mes créations du Studio</h2>
      <div class="list" data-list></div>
      <h2 class="section-title">${Icon("upload")} Importer un fichier</h2>
      <label class="drop" data-drop>
        ${Icon("upload")}
        <span>Glisse ici un fichier <b>.json</b> reçu d'un ami, ou clique pour le choisir.</span>
        <span class="muted" style="font-weight:600">Il sera ajouté à tes créations et rangé dans « Importés ».</span>
        <input type="file" accept=".json,application/json" data-file>
      </label>`;
    const box = root.querySelector("[data-list]");
    const draw = () => {
      box.innerHTML = "";
      if (!Store.get().studio.length) box.innerHTML = emptyBox("inbox", `Rien à importer pour l'instant. Crée d'abord quelque chose dans le <a href="#/studio">Studio</a>.`);
      Store.get().studio.forEach(a => {
        const on = Store.isImported(a.id);
        box.appendChild(artifactRow(a, [[on ? "close" : "plus", on ? "Retirer" : "Ajouter à « Importés »", () => {
          Store.setImported(a.id, !on);
          Fx.toast(on ? "Retiré du dossier « Importés »" : "Ajouté au dossier « Importés » !", on ? "close" : "check");
          draw();
        }]], on ? `<span class="tag">${Icon("check")} Dans « Importés »</span>` : ""));
      });
    };
    draw();
    Fx.cascade(box.children);

    async function handle(file) {
      if (!file) return;
      try {
        const d = JSON.parse(await file.text());
        if (!validImport(d)) throw new Error();
        const a = { ...newArtifact(d.type), title: String(d.title || file.name.replace(/\.json$/i, "")).slice(0, 80), description: String(d.description || "").slice(0, 140) };
        if (d.type === "quiz") a.questions = d.questions.map(q => ({ q: q.q, choices: q.choices, answer: q.answer, explain: typeof q.explain === "string" ? q.explain : "" }));
        else a.cards = d.cards.map(c => ({ front: c.front, back: c.back }));
        Store.saveArtifact(a);
        Store.setImported(a.id, true);
        Fx.toast(`« ${a.title} » importé !`, "check");
        draw();
        Fx.bounceIn(box.firstElementChild);
      } catch {
        Fx.toast("Ce fichier n'est pas un quiz ou des flashcards Bod'Tests.", "warning-diamond");
      }
    }
    const drop = root.querySelector("[data-drop]");
    root.querySelector("[data-file]").onchange = e => { handle(e.target.files[0]); e.target.value = ""; };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); handle(e.dataTransfer.files[0]); };
  }

  /* ===================== COMPTE ===================== */
  function account(root) {
    const s = Store.get();
    const done = Object.entries(s.done).sort((a, b) => b[1].date.localeCompare(a[1].date));
    const count = t => done.filter(([, d]) => d.type === t).length;
    const stat = (cls, icon, n, label) => `<div class="stat"><span class="type-tile ${cls}">${Icon(icon)}</span><div><b>${n}</b><span>${label}</span></div></div>`;
    root.innerHTML = `<div class="page-head"><div><h1>${Icon("user")} Mon compte</h1><p>Pas besoin de connexion : tout reste sur cet appareil, dans ce navigateur.</p></div></div>
      <div class="stats">
        ${stat("t-bolt", "zap", s.bolts, "éclairs")}
        ${stat("t-glasses", "sunglasses", s.glasses, "lunettes")}
        ${stat("t-lesson", "book-open", count("lesson"), "leçons faites")}
        ${stat("t-quiz", "checkbox-on", count("quiz"), "quiz faits")}
        ${stat("t-flashcards", "card-text", count("flashcards"), "paquets révisés")}
      </div>
      <div class="two-panels">
        <div class="card">
          <h2>${Icon("user")} Mon pseudo</h2>
          <label class="field" for="pseudo">Comment veux-tu qu'on t'appelle ?</label>
          <input class="input" id="pseudo" maxlength="30" placeholder="Ex. : Super Learner" value="${esc(s.pseudo)}">
          <div class="btn-row"><button class="btn" data-pseudo>${Icon("save")} Enregistrer</button></div>
        </div>
        <div class="card">
          <h2>${Icon("refresh")} Réinitialisation</h2>
          <p class="muted">Remet tes éclairs, tes lunettes et ta progression à zéro. Tes créations du Studio sont gardées, sauf si tu coches la case.</p>
          <label class="check-line"><input type="checkbox" data-all> Effacer aussi mes créations du Studio</label>
          <div class="btn-row"><button class="btn danger" data-reset>${Icon("refresh")} Réinitialiser</button></div>
        </div>
      </div>
      <h2 class="section-title">${Icon("trophy")} Ce que j'ai terminé <span class="count">${done.length}</span></h2>
      <div class="list" data-done></div>`;
    const pseudo = root.querySelector("#pseudo");
    const savePseudo = () => { Store.setPseudo(pseudo.value); Fx.toast("Pseudo enregistré", "check"); };
    root.querySelector("[data-pseudo]").onclick = savePseudo;
    pseudo.onkeydown = e => { if (e.key === "Enter") savePseudo(); };
    const list = root.querySelector("[data-done]");
    if (!done.length) list.innerHTML = emptyBox("flag", `Rien pour l'instant… <a href="#/accueil">Va sur l'accueil</a> et lance-toi !`);
    done.slice(0, 50).forEach(([, d]) => {
      list.appendChild(h(`<div class="row">${tile(d.type)}
        <div class="grow"><div class="title">${esc(d.title)}</div>
        <div class="sub">${T(d.type).label} · fait ${d.count} fois${d.best != null ? ` · meilleure note ${score(d.best)}/20` : ""}</div></div>
        <span class="date">${new Date(d.date).toLocaleDateString("fr-FR")}</span></div>`));
    });
    Fx.cascade(root.querySelectorAll(".stat"));
    root.querySelector("[data-reset]").onclick = e => {
      if (!confirmTwice(e.currentTarget, "Sûr ? Clique encore")) return;
      Store.reset(root.querySelector("[data-all]").checked);
      Fx.toast("Tout est remis à zéro. C'est reparti !", "refresh");
      account(root);
    };
  }

  window.Pages = { home, folder, activity, studio, studioList, studioActivity, importer, account, IMPORTED };
})();
