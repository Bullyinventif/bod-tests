/* Bod'Tests : les 4 pages (Accueil, Studio, Importer, Compte) et la page d'une activité. */
(function () {
  const { esc, h } = Players;
  const enc = encodeURIComponent;
  const IMPORTED = "__importes__";

  const FOLDER_SVG = `<svg viewBox="0 0 86 66" aria-hidden="true">
    <path d="M6 10a6 6 0 0 1 6-6h20l8 8h34a6 6 0 0 1 6 6v4H6z" fill="#1f3270"/>
    <rect x="3" y="16" width="80" height="47" rx="8" fill="#14224a"/>
    <rect x="3" y="16" width="80" height="8" rx="4" fill="#2a4290" opacity=".55"/>
  </svg>`;

  // Le dossier virtuel « Importés » : les artefacts du Studio que l'élève y a rangés.
  function importedChapter() {
    const s = Store.get();
    const files = s.imported.map(id => Store.artifact(id)).filter(Boolean).map(a => ({
      name: a.id, key: "s:" + a.id, type: a.type, title: a.title || "Sans titre", studio: true
    }));
    return files.length ? { folder: IMPORTED, title: "Importés", icon: "📥", files } : null;
  }

  function fileHref(chap, f) {
    return f.studio ? `#/s/${enc(f.name)}` : `#/c/${enc(chap.folder)}/${enc(f.name)}`;
  }

  /* ===================== ACCUEIL ===================== */
  async function home(root, openFolder) {
    const s = Store.get();
    root.innerHTML = `<div class="page-head">
        <h1>${s.pseudo ? `Hello ${esc(s.pseudo)} ! 👋` : "Welcome ! 👋"}</h1>
        <p>Choisis un chapitre pour voir ses quiz, flashcards et leçons.</p>
      </div>
      <div class="folders" aria-label="Chapitres"><div class="muted">Chargement des chapitres…</div></div>
      <div class="chapter-panel" id="chapter-panel"></div>`;
    const grid = root.querySelector(".folders");
    let chapters = [];
    try { chapters = await Content.chapters(); }
    catch { grid.innerHTML = `<div class="card empty">Impossible de charger les chapitres. Vérifie ta connexion.</div>`; return; }
    const imp = importedChapter();
    if (imp) chapters = [...chapters, imp];
    if (!chapters.length) {
      grid.innerHTML = `<div class="card empty" style="grid-column:1/-1"><span class="big">📂</span>Aucun chapitre pour l'instant. Le professeur n'a encore rien déposé.</div>`;
      return;
    }
    grid.innerHTML = "";
    chapters.forEach(c => {
      const done = c.files.filter(f => Store.isDone(f.key)).length;
      const tile = h(`<button class="folder" data-folder="${esc(c.folder)}" aria-expanded="false">
        ${done ? `<span class="folder-progress" title="Activités terminées">${done}/${c.files.length} ✓</span>` : ""}
        <span class="folder-icon">${FOLDER_SVG}${c.icon ? `<span class="folder-emoji">${esc(c.icon)}</span>` : ""}</span>
        <span class="folder-name">${esc(c.title)}</span>
        <span class="folder-count">${c.files.length} fichier${c.files.length > 1 ? "s" : ""}</span>
      </button>`);
      tile.style.opacity = 0;
      tile.onclick = () => {
        Fx.elastic(tile);
        const isOpen = tile.classList.contains("open");
        // Un seul dossier ouvert à la fois : recliquer le referme.
        location.hash = isOpen ? "#/accueil" : "#/accueil/" + enc(c.folder);
      };
      grid.appendChild(tile);
    });
    Fx.cascade(grid.children);

    function showFolder(c, scroll) {
      grid.querySelectorAll(".folder").forEach(t => {
        const on = c && t.dataset.folder === c.folder;
        t.classList.toggle("open", !!on);
        t.setAttribute("aria-expanded", on ? "true" : "false");
      });
      const panel = root.querySelector("#chapter-panel");
      if (!c) { panel.innerHTML = ""; return; }
      panel.innerHTML = `<h2>${c.icon ? esc(c.icon) + " " : "📂 "}${esc(c.title)}</h2>
        <p class="hint muted">${c.folder === IMPORTED ? "Tes créations du Studio que tu as importées." : "Clique sur un fichier pour commencer."}</p>
        <div class="files"></div>`;
      const files = panel.querySelector(".files");
      if (!c.files.length) files.outerHTML = `<div class="card empty">Ce dossier est encore vide.</div>`;
      c.files.forEach(f => {
        const t = Content.TYPES[f.type] || Content.TYPES.lesson;
        const el = h(`<a class="file" href="${fileHref(c, f)}">
          ${Store.isDone(f.key) ? `<span class="file-done" title="Terminé">✓</span>` : ""}
          <span class="file-icon" aria-hidden="true">${t.icon}</span>
          <span class="file-title">${esc(f.title)}</span>
          <span class="file-type">${t.label}</span>
        </a>`);
        el.style.opacity = 0;
        files.appendChild(el);
      });
      Fx.bounceIn(files.children);
      if (scroll && panel.getBoundingClientRect().top > innerHeight * .6) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (openFolder) showFolder(chapters.find(c => c.folder === openFolder), true);
    return { open: folder => showFolder(folder ? chapters.find(c => c.folder === folder) : null, true) };
  }

  /* ===================== ACTIVITÉ ===================== */
  async function activity(root, folder, name) {
    root.innerHTML = `<div class="muted">Chargement…</div>`;
    const back = () => (location.hash = "#/accueil/" + enc(folder));
    try {
      const chap = await Content.chapter(folder);
      const f = chap && chap.files.find(x => x.name === name);
      if (!f) throw new Error("introuvable");
      const data = await Content.file(f);
      const type = data.embed ? f.type : data.type;
      Players.play(root, data, { key: f.key, title: data.title || f.title, type, back });
    } catch (e) {
      root.innerHTML = `<div class="card empty"><span class="big">🤔</span>Ce fichier est introuvable ou mal écrit.<div class="btn-row" style="justify-content:center"><button class="btn">Retour</button></div></div>`;
      root.querySelector("button").onclick = back;
    }
  }

  function studioActivity(root, id) {
    const a = Store.artifact(id);
    const back = () => (location.hash = Store.isImported(id) ? "#/accueil/" + IMPORTED : "#/studio");
    if (!a) { location.hash = "#/studio"; return; }
    Players.play(root, a, { key: "s:" + a.id, title: a.title || "Sans titre", type: a.type, back });
  }

  /* ===================== STUDIO ===================== */
  const blankQuestion = () => ({ q: "", choices: ["", "", "", ""], answer: 0, explain: "" });
  const blankCard = () => ({ front: "", back: "" });

  function studio(root, editId) {
    const existing = editId && (Store.artifact(editId) || (pendingDraft && pendingDraft.id === editId ? pendingDraft : null));
    let draft = existing ? JSON.parse(JSON.stringify(existing)) : null;

    if (!draft) return studioList(root);

    if (draft.type === "quiz") draft.questions = (draft.questions || []).map(q => ({ ...q, choices: [...q.choices, "", "", "", ""].slice(0, Math.max(4, q.choices.length)) }));

    root.innerHTML = `<div class="page-head"><h1>✏️ Studio</h1><p>${draft.type === "quiz" ? "📝 Ton quiz" : "🃏 Tes flashcards"} · tout est enregistré dans ton navigateur.</p></div>
      <div class="card">
        <label class="field" for="a-title">Titre</label>
        <input class="input" id="a-title" maxlength="80" placeholder="${draft.type === "quiz" ? "Ex. : Irregular verbs" : "Ex. : Animals vocabulary"}" value="${esc(draft.title)}">
        <label class="field" for="a-desc">Description (facultatif)</label>
        <input class="input" id="a-desc" maxlength="140" value="${esc(draft.description || "")}">
        <div data-items></div>
        <div class="btn-row"><button class="btn secondary" data-add>＋ Ajouter ${draft.type === "quiz" ? "une question" : "une carte"}</button></div>
      </div>
      <div class="btn-row">
        <button class="btn" data-save>💾 Enregistrer</button>
        <button class="btn secondary" data-test>▶ Tester</button>
        <button class="btn secondary" data-cancel>Retour à mes créations</button>
      </div>`;
    const items = root.querySelector("[data-items]");

    function render() {
      items.innerHTML = "";
      const arr = draft.type === "quiz" ? draft.questions : draft.cards;
      arr.forEach((it, n) => {
        const el = draft.type === "quiz"
          ? h(`<div class="item">
              <div class="item-head"><span>Question ${n + 1}</span><button class="link-btn" data-del title="Supprimer">🗑️ Supprimer</button></div>
              <input class="input" data-f="q" placeholder="Écris ta question…" value="${esc(it.q)}" style="margin-top:8px">
              ${it.choices.map((c, k) => `<div class="choice-edit">
                <input type="radio" name="ans-${n}" value="${k}" ${it.answer === k ? "checked" : ""} title="Bonne réponse" aria-label="Choix ${k + 1} est la bonne réponse">
                <input class="input" data-c="${k}" placeholder="Choix ${k + 1}${k < 2 ? "" : " (facultatif)"}" value="${esc(c)}">
              </div>`).join("")}
              <input class="input" data-f="explain" placeholder="Explication (facultatif)" value="${esc(it.explain || "")}" style="margin-top:8px">
              <div class="muted" style="font-size:.85rem;margin-top:6px">Coche le rond de la bonne réponse.</div>
            </div>`)
          : h(`<div class="item">
              <div class="item-head"><span>Carte ${n + 1}</span><button class="link-btn" data-del title="Supprimer">🗑️ Supprimer</button></div>
              <div class="two-cols" style="margin-top:8px">
                <input class="input" data-f="front" placeholder="Recto (ex. : a dog)" value="${esc(it.front)}">
                <input class="input" data-f="back" placeholder="Verso (ex. : un chien)" value="${esc(it.back)}">
              </div>
            </div>`);
        el.querySelectorAll("[data-f]").forEach(inp => (inp.oninput = () => (it[inp.dataset.f] = inp.value)));
        el.querySelectorAll("[data-c]").forEach(inp => (inp.oninput = () => (it.choices[+inp.dataset.c] = inp.value)));
        el.querySelectorAll("input[type=radio]").forEach(r => (r.onchange = () => (it.answer = +r.value)));
        el.querySelector("[data-del]").onclick = () => { arr.splice(n, 1); if (!arr.length) arr.push(draft.type === "quiz" ? blankQuestion() : blankCard()); render(); };
        items.appendChild(el);
      });
    }
    render();

    root.querySelector("[data-add]").onclick = () => {
      (draft.type === "quiz" ? draft.questions : draft.cards).push(draft.type === "quiz" ? blankQuestion() : blankCard());
      render();
      const last = items.lastElementChild;
      Fx.bounceIn(last);
      last.querySelector("input").focus();
    };
    root.querySelector("#a-title").oninput = e => (draft.title = e.target.value);
    root.querySelector("#a-desc").oninput = e => (draft.description = e.target.value);

    function clean() {
      const a = { id: draft.id, type: draft.type, title: draft.title.trim(), description: (draft.description || "").trim() };
      if (draft.type === "quiz") {
        a.questions = draft.questions.map(q => {
          const kept = q.choices.map((c, k) => [c.trim(), k]).filter(x => x[0]);
          const answer = kept.findIndex(x => x[1] === q.answer);
          return { q: q.q.trim(), choices: kept.map(x => x[0]), answer, explain: (q.explain || "").trim() };
        }).filter(q => q.q || q.choices.length);
      } else {
        a.cards = draft.cards.map(c => ({ front: c.front.trim(), back: c.back.trim() })).filter(c => c.front || c.back);
      }
      return a;
    }
    function check(a) {
      if (!a.title) return "Donne un titre à ta création.";
      if (a.type === "quiz") {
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
      if (err) { Fx.toast("⚠️ " + err); return null; }
      Store.saveArtifact(a);
      return a;
    }
    root.querySelector("[data-save]").onclick = e => { if (save()) { Fx.toast("✅ Enregistré !"); Fx.elastic(e.currentTarget); } };
    root.querySelector("[data-test]").onclick = () => { const a = save(); if (a) location.hash = "#/s/" + enc(a.id); };
    root.querySelector("[data-cancel]").onclick = () => (location.hash = "#/studio");
  }

  function newArtifact(type) {
    const a = { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, title: "", description: "" };
    if (type === "quiz") a.questions = [blankQuestion()]; else a.cards = [blankCard(), blankCard()];
    return a;
  }

  function studioList(root) {
    const list = Store.get().studio;
    root.innerHTML = `<div class="page-head"><h1>✏️ Studio</h1><p>Crée tes propres quiz et flashcards pour réviser à ta façon.</p></div>
      <div class="folders" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">
        <button class="folder" data-new="quiz"><span class="file-icon">📝</span><span class="folder-name">Nouveau quiz</span><span class="folder-count">Questions à choix multiples</span></button>
        <button class="folder" data-new="flashcards"><span class="file-icon">🃏</span><span class="folder-name">Nouvelles flashcards</span><span class="folder-count">Recto / verso</span></button>
      </div>
      <h2 style="color:var(--navy);margin-top:30px">Mes créations</h2>
      <div class="list" data-list></div>`;
    root.querySelectorAll("[data-new]").forEach(b => (b.onclick = () => {
      Fx.elastic(b);
      const a = newArtifact(b.dataset.new);
      // Brouillon gardé en mémoire le temps de l'édition (enregistré au premier « Enregistrer »).
      pendingDraft = a;
      location.hash = "#/studio/" + a.id;
    }));
    const box = root.querySelector("[data-list]");
    if (!list.length) box.innerHTML = `<div class="card empty"><span class="big">🎨</span>Tu n'as encore rien créé. Lance-toi !</div>`;
    list.forEach(a => box.appendChild(artifactRow(a, [
      ["▶ Jouer", "#/s/" + enc(a.id)],
      ["✏️ Modifier", "#/studio/" + enc(a.id)],
      ["⬇️ Exporter", () => download(a)],
      ["🗑️", e => { if (confirmTwice(e.currentTarget, "Supprimer ?")) { Store.deleteArtifact(a.id); studioList(root); } }]
    ])));
    Fx.cascade(root.querySelectorAll(".folder, .row"));
  }

  let pendingDraft = null;
  function artifactRow(a, actions, extra = "") {
    const t = Content.TYPES[a.type] || Content.TYPES.quiz;
    const n = a.type === "quiz" ? (a.questions || []).length + " question(s)" : (a.cards || []).length + " carte(s)";
    const row = h(`<div class="row">
      <span class="icon" aria-hidden="true">${t.icon}</span>
      <div class="grow"><div class="title">${esc(a.title || "Sans titre")} ${extra}</div><div class="sub">${t.label} · ${n}</div></div>
      <div class="btn-row" style="margin:0"></div>
    </div>`);
    const btns = row.querySelector(".btn-row");
    actions.forEach(([label, act]) => {
      const b = typeof act === "string" ? h(`<a class="btn secondary small" href="${act}">${label}</a>`) : h(`<button class="btn secondary small">${esc(label)}</button>`);
      if (typeof act === "function") b.onclick = act;
      btns.appendChild(b);
    });
    return row;
  }

  // Évite les fenêtres de confirmation : il faut cliquer deux fois.
  function confirmTwice(btn, label) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = "1";
    const old = btn.textContent;
    btn.textContent = label;
    btn.classList.add("danger");
    Fx.bad(btn);
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; btn.classList.remove("danger"); }, 3000);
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
  function importer(root) {
    const list = Store.get().studio;
    root.innerHTML = `<div class="page-head"><h1>📥 Importer</h1><p>Range tes créations du Studio dans le dossier « Importés » de l'accueil.</p></div>
      <div class="list" data-list></div>
      <div class="card" style="margin-top:24px">
        <h2 style="margin-top:0;color:var(--navy)">Importer un fichier</h2>
        <p class="muted">Un ami t'a envoyé un quiz ou des flashcards exportés depuis le Studio ? Ajoute le fichier <code>.json</code> ici.</p>
        <input type="file" accept=".json,application/json" data-file class="input">
      </div>`;
    const box = root.querySelector("[data-list]");
    const draw = () => {
      box.innerHTML = "";
      if (!Store.get().studio.length) box.innerHTML = `<div class="card empty"><span class="big">🗂️</span>Rien à importer pour l'instant. Crée d'abord quelque chose dans le <a href="#/studio">Studio</a>.</div>`;
      Store.get().studio.forEach(a => {
        const on = Store.isImported(a.id);
        const row = artifactRow(a, [[on ? "Retirer" : "＋ Ajouter à « Importés »", e => {
          Store.setImported(a.id, !on);
          Fx.toast(on ? "Retiré du dossier « Importés »" : "📥 Ajouté au dossier « Importés » !");
          draw();
        }]], on ? `<span class="tag">Dans « Importés »</span>` : "");
        box.appendChild(row);
      });
    };
    draw();
    Fx.cascade(box.children);
    root.querySelector("[data-file]").onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const d = JSON.parse(await file.text());
        const okQuiz = d.type === "quiz" && Array.isArray(d.questions) && d.questions.length && d.questions.every(q =>
          q && typeof q.q === "string" && Array.isArray(q.choices) && q.choices.length >= 2 &&
          q.choices.every(c => typeof c === "string") && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length);
        const okCards = d.type === "flashcards" && Array.isArray(d.cards) && d.cards.length && d.cards.every(c =>
          c && typeof c.front === "string" && typeof c.back === "string");
        if (!okQuiz && !okCards) throw new Error();
        const a = { ...newArtifact(d.type), title: d.title || file.name.replace(/\.json$/i, ""), description: d.description || "" };
        if (d.type === "quiz") a.questions = d.questions; else a.cards = d.cards;
        Store.saveArtifact(a);
        Store.setImported(a.id, true);
        Fx.toast("📥 « " + a.title + " » importé !");
        draw();
        Fx.bounceIn(box.firstElementChild);
      } catch {
        Fx.toast("⚠️ Ce fichier n'est pas un quiz ou des flashcards Bod'Tests.");
      }
      e.target.value = "";
    };
  }

  /* ===================== COMPTE ===================== */
  function account(root) {
    const s = Store.get();
    const done = Object.entries(s.done).sort((a, b) => b[1].date.localeCompare(a[1].date));
    const count = t => done.filter(([, d]) => d.type === t).length;
    root.innerHTML = `<div class="page-head"><h1>👤 Mon compte</h1><p>Pas besoin de connexion : tout reste sur cet appareil, dans ce navigateur.</p></div>
      <div class="card">
        <label class="field" for="pseudo">Mon pseudo</label>
        <input class="input" id="pseudo" maxlength="30" placeholder="Ex. : Super Learner" value="${esc(s.pseudo)}">
        <div class="stats">
          <div class="stat"><b>${s.bolts}</b><span>⚡ éclairs</span></div>
          <div class="stat"><b>${s.glasses}</b><span>👓 lunettes</span></div>
          <div class="stat"><b>${count("lesson")}</b><span>📘 leçons faites</span></div>
          <div class="stat"><b>${count("quiz")}</b><span>📝 quiz faits</span></div>
          <div class="stat"><b>${count("flashcards")}</b><span>🃏 paquets révisés</span></div>
        </div>
      </div>
      <h2 style="color:var(--navy);margin-top:28px">Ce que j'ai terminé</h2>
      <div class="list" data-done></div>
      <div class="card" style="margin-top:28px">
        <h2 style="margin-top:0;color:var(--navy)">Réinitialisation</h2>
        <p class="muted">Remet tes éclairs, tes lunettes et ta progression à zéro. Tes créations du Studio sont gardées, sauf si tu coches la case.</p>
        <label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" data-all> Effacer aussi mes créations du Studio</label>
        <div class="btn-row"><button class="btn danger" data-reset>Réinitialiser</button></div>
      </div>`;
    const pseudo = root.querySelector("#pseudo");
    pseudo.onchange = () => { Store.setPseudo(pseudo.value); Fx.toast("✅ Pseudo enregistré"); };
    const list = root.querySelector("[data-done]");
    if (!done.length) list.innerHTML = `<div class="card empty"><span class="big">🚀</span>Rien encore… Va sur l'accueil et lance-toi !</div>`;
    done.slice(0, 50).forEach(([, d]) => {
      const t = Content.TYPES[d.type] || Content.TYPES.lesson;
      list.appendChild(h(`<div class="row"><span class="icon">${t.icon}</span>
        <div class="grow"><div class="title">${esc(d.title)}</div>
        <div class="sub">${t.label} · fait ${d.count} fois${d.best != null ? ` · meilleure note ${String(d.best).replace(".", ",")}/20` : ""}</div></div>
        <span class="muted" style="font-size:.85rem">${new Date(d.date).toLocaleDateString("fr-FR")}</span></div>`));
    });
    Fx.cascade(root.querySelectorAll(".stat"));
    root.querySelector("[data-reset]").onclick = e => {
      if (!confirmTwice(e.currentTarget, "Sûr ? Clique encore")) return;
      Store.reset(root.querySelector("[data-all]").checked);
      Fx.toast("Tout est remis à zéro. C'est reparti ! 💪");
      account(root);
    };
  }

  window.Pages = { home, activity, studio, studioList, studioActivity, importer, account };
})();
