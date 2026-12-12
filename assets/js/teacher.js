/* Bod'Tests : espace professeur. Le prof se connecte avec son mot de passe, choisit un chapitre,
   puis dépose des fichiers (ou colle une réponse de Claude). Les fichiers sont envoyés à api/teacher.js,
   qui les range dans le stockage Vercel Blob : ils apparaissent sur le site en quelques secondes.
   Onglets : Add files (envoi), Studio (créer un quiz, des cartes ou une leçon), Chapters (nom et icône), History.
   Le mot de passe n'est jamais gardé dans le navigateur : le serveur donne un jeton signé, valable 8 h,
   gardé seulement le temps de l'onglet (sessionStorage). */
(function () {
  const { esc, h } = Players;
  const KEY = "bodtests.teacher.token";
  try { sessionStorage.removeItem("bodtests.teacher"); } catch {} // ancienne version : gardait le mot de passe
  const NEW = "__new__";
  const getPw = () => { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } };
  const setPw = v => { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch {} };

  async function call(payload) {
    const r = await fetch("api/teacher", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    let data = {};
    try { data = await r.json(); } catch {}
    return { status: r.status, data };
  }

  function b64FromText(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64FromFile(file) {
    return new Promise((ok, ko) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1] || "");
      r.onerror = ko;
      r.readAsDataURL(file);
    });
  }
  const slug = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

  // Ce que le site comprendra du fichier (même logique que pour les élèves).
  function describe(name, text) {
    if (/\.(md|txt)$/i.test(name)) return { ok: true, type: "lesson" };
    if (/\.html?$/i.test(name)) return { ok: true, type: "page", title: (String(text).match(/<title[^>]*>([^<]*)</i) || [])[1] };
    if (/\.pdf$/i.test(name)) return { ok: true, type: "pdf" };
    if (!/\.json$/i.test(name)) return { ok: false, error: "Not supported (use .json, .md, .txt, .html or .pdf)" };
    try {
      const d = Normalize.normalize(Normalize.parse(text));
      const n = d.type === "quiz" ? d.questions.length : d.type === "flashcards" ? d.cards.length : (d.sections || []).length || (d.markdown || "").length;
      if (!n) return { ok: false, error: "No questions, cards or lesson content found" };
      const count = d.type === "quiz" ? `${n} question${n > 1 ? "s" : ""}` : d.type === "flashcards" ? `${n} card${n > 1 ? "s" : ""}` : "";
      return { ok: true, type: d.type, title: d.title, count };
    } catch { return { ok: false, error: "This isn't valid JSON" }; }
  }

  async function teacher(root) {
    root.innerHTML = `<div class="muted">Loading…</div>`;
    let status = null;
    try { const r = await fetch("api/teacher", { cache: "no-store" }); status = r.ok ? await r.json() : null; } catch {}
    if (!status) {
      root.innerHTML = `<div class="page-head"><div><h1>${Icon("teach")} Teacher area</h1></div></div>
        <div class="card empty">${Icon("lock")}The teacher area only works on the online site (Vercel).</div>`;
      return;
    }
    if (!status.configured) {
      root.innerHTML = `<div class="page-head"><div><h1>${Icon("teach")} Teacher area</h1></div></div>
        <div class="card empty">${Icon("lock")}The teacher area isn't set up yet.<br>The site owner needs to add the password and connect a Blob store in the Vercel settings.</div>`;
      return;
    }
    if (getPw()) {
      const r = await call({ action: "login", token: getPw() });
      if (r.status === 200) return dashboard(root, r.data);
      setPw("");
    }
    login(root);
  }

  function login(root, error) {
    root.innerHTML = `<div class="page-head"><div><h1>${Icon("teach")} Teacher area</h1><p>Add quizzes, flashcards and lessons to the site, straight from here.</p></div></div>
      <form class="card login-card" autocomplete="on">
        <span class="type-tile t-lesson">${Icon("lock")}</span>
        <label class="field" for="t-pw">Teacher password</label>
        <input class="input" id="t-pw" type="password" autocomplete="current-password" required>
        <p class="form-error" ${error ? "" : "hidden"}>${Icon("warning-diamond")} <span>${esc(error || "")}</span></p>
        <div class="btn-row"><button class="btn" type="submit">${Icon("login")} Log in</button></div>
      </form>`;
    const form = root.querySelector("form");
    const input = root.querySelector("#t-pw");
    input.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      const btn = form.querySelector("button");
      btn.disabled = true;
      const r = await call({ action: "login", password: input.value });
      btn.disabled = false;
      input.value = "";
      if (r.status === 200) { setPw(r.data.token || ""); Fx.toast("Welcome, teacher!", "teach"); return dashboard(root, r.data); }
      const err = form.querySelector(".form-error");
      err.hidden = false;
      err.querySelector("span").textContent = r.data.error || "Something went wrong.";
      Fx.bad(form);
    };
  }

  /* ---------- petits outils d'affichage ---------- */
  const CHAPTER_ICONS = ["folder", "book-open", "notebook", "teach", "lightbulb", "star", "heart", "smile", "message-text", "comment",
    "sun", "moon", "cloud-sun", "tree", "music", "headphone", "globe", "map", "map-pin", "building", "bus", "car", "camera", "video",
    "tv", "gamepad", "trophy", "crown", "fire", "zap", "gift", "cake", "coffee", "apple", "shopping-bag", "briefcase", "calendar",
    "clock", "dog", "bug", "robot", "skull", "users", "mail", "flag", "bookmark", "label", "sparkles", "party-popper"].filter(n => Icon.has(n));
  const KIND = {
    quiz: { icon: "checkbox-on", label: "quiz" }, flashcards: { icon: "card-text", label: "flashcards" },
    lesson: { icon: "book-open", label: "lesson" }, page: { icon: "article", label: "web page" },
    pdf: { icon: "file-text", label: "PDF" }, file: { icon: "file-text", label: "file" }
  };
  const kindOfName = name => /\.(md|txt)$/i.test(name) ? "lesson" : /\.pdf$/i.test(name) ? "pdf" : /\.html?$/i.test(name) ? "page" : Content.guessType(name);
  const size = n => n == null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  const when = iso => {
    const d = new Date(iso);
    const full = d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const s = Math.round((Date.now() - d) / 1000);
    const rel = s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
    return { full, rel };
  };
  const viewHref = (chapter, file) => `#/c/${encodeURIComponent(chapter)}/${encodeURIComponent(file)}`;

  /* ---------- tableau de bord ---------- */
  async function dashboard(root, data) {
    root.innerHTML = `<div class="muted">Loading…</div>`;
    const S = { files: data.files || [], settings: data.settings || {}, site: [], tab: "add" };

    async function reload(withList, initial) {
      if (withList) {
        const r = await call({ action: "list", token: getPw() });
        if (r.status === 401) { setPw(""); login(root); return false; }
        if (r.status === 200) { S.files = r.data.files || []; S.settings = r.data.settings || {}; }
      }
      if (initial) Content.refresh(); else Content.changed();
      S.site = await Content.chapters();
      return true;
    }
    await reload(false, true);

    const isHidden = folder => !!(S.settings[folder] && S.settings[folder].hidden);
    const allChapters = () => {
      const names = new Set([...S.site.map(c => c.folder), ...S.files.map(f => f.chapter), ...Object.keys(S.settings)]);
      return [...names].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    };
    const chapters = () => allChapters().filter(c => !isHidden(c));
    const chapterTitle = folder => (S.settings[folder] && S.settings[folder].title) || (S.site.find(c => c.folder === folder) || {}).title || Content.folderTitle(folder);
    const chapterIcon = folder => (S.settings[folder] && S.settings[folder].icon) || (S.site.find(c => c.folder === folder) || {}).icon || "folder";

    root.innerHTML = `<div class="page-head">
        <div><h1>${Icon("teach")} Teacher area</h1><p>Everything you add here is on the site for your students within a few seconds.</p></div>
        <div class="btn-row"><a class="btn secondary small" href="#/accueil">${Icon("home")}<span>See the site</span></a>
        <button class="btn secondary small" data-logout>${Icon("logout")}<span>Log out</span></button></div>
      </div>
      <div class="t-stats" data-stats></div>
      <div class="t-tabs" role="tablist">
        <button class="t-tab" data-tab="add" role="tab">${Icon("upload")}<span><b>Add files</b><small>Upload or paste from Claude</small></span></button>
        <button class="t-tab" data-tab="studio" role="tab">${Icon("magic-edit")}<span><b>Studio</b><small>Create a quiz, cards or a lesson</small></span></button>
        <button class="t-tab" data-tab="chapters" role="tab">${Icon("folder")}<span><b>Chapters</b><small>Names and icons</small></span></button>
        <button class="t-tab" data-tab="history" role="tab">${Icon("clock")}<span><b>History</b><small>Everything you did</small></span></button>
      </div>
      <div data-pane></div>`;
    root.querySelector("[data-logout]").onclick = () => { setPw(""); Fx.toast("Logged out", "logout"); login(root); };
    const pane = root.querySelector("[data-pane]");

    function stats() {
      const last = S.files.slice().sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)))[0];
      root.querySelector("[data-stats]").innerHTML = `
        <div class="t-stat">${Icon("folder")}<b>${chapters().length}</b><span>chapters</span></div>
        <div class="t-stat">${Icon("upload")}<b>${S.files.length}</b><span>files you added</span></div>
        <div class="t-stat">${Icon("clock")}<b>${last ? when(last.uploadedAt).rel : "never"}</b><span>last upload</span></div>`;
    }
    function show(tab) {
      S.tab = tab;
      root.querySelectorAll("[data-tab]").forEach(t => { t.classList.toggle("active", t.dataset.tab === tab); t.setAttribute("aria-selected", t.dataset.tab === tab); });
      stats();
      ({ add: paneAdd, studio: paneStudio, chapters: paneChapters, history: paneHistory })[tab]();
      Fx.cascade(pane.children);
    }
    root.querySelectorAll("[data-tab]").forEach(t => (t.onclick = () => show(t.dataset.tab)));

    // Choix du chapitre (ou nouveau chapitre), utilisé par « Add files » et « Studio ».
    function picker(box, preset) {
      const list = chapters();
      box.innerHTML = `<label class="field">Chapter</label>
        <select class="input" data-chapter>
          ${list.map(c => `<option value="${esc(c)}">${esc(chapterTitle(c))}</option>`).join("")}
          <option value="${NEW}">+ New chapter…</option>
        </select>
        <div data-new-wrap hidden>
          <label class="field">New chapter name</label>
          <input class="input" data-new maxlength="60" placeholder="e.g. 04 - Food and drinks">
          <div class="hint-line">${Icon("info-box")} Start with a number to choose the order (“04 - …”). The number isn't shown to students.</div>
        </div>`;
      const sel = box.querySelector("[data-chapter]"), wrap = box.querySelector("[data-new-wrap]"), inp = box.querySelector("[data-new]");
      if (preset && list.includes(preset)) sel.value = preset;
      if (!list.length) sel.value = NEW;
      wrap.hidden = sel.value !== NEW;
      sel.onchange = () => { wrap.hidden = sel.value !== NEW; if (!wrap.hidden) inp.focus(); };
      return {
        get() {
          if (sel.value !== NEW) return sel.value;
          const n = inp.value.trim();
          if (!n) { Fx.toast("Give the new chapter a name first.", "warning-diamond"); inp.focus(); return null; }
          return n;
        },
        set(v) { if ([...sel.options].some(o => o.value === v)) { sel.value = v; wrap.hidden = true; } }
      };
    }

    async function upload(chap, filename, content, overwrite, source) {
      const r = await call({ action: "upload", token: getPw(), chapter: chap, filename, content, overwrite: !!overwrite, source });
      if (r.status === 200) { S.files = S.files.filter(f => !(f.chapter === r.data.chapter && f.name === r.data.file)); S.files.push({ chapter: r.data.chapter, name: r.data.file, uploadedAt: new Date().toISOString() }); reload(true); }
      if (r.status === 401) { setPw(""); Fx.toast("Please log in again.", "lock"); login(root); }
      return r;
    }

    /* ===== Onglet « Add files » ===== */
    function paneAdd() {
      pane.innerHTML = `<div class="t-grid">
        <div class="card">
          <h2>${Icon("folder")} 1. Where?</h2>
          <div data-picker></div>
        </div>
        <div class="card">
          <h2>${Icon("upload")} 2. What?</h2>
          <div class="filters" role="tablist">
            <button class="chip active" data-sub="files">${Icon("upload")}Upload files</button>
            <button class="chip" data-sub="paste">${Icon("copy")}Paste from Claude</button>
          </div>
          <div data-subpane="files">
            <label class="drop" data-drop>
              ${Icon("upload")}
              <span>Drop your files here, or click to choose them.</span>
              <span class="muted" style="font-weight:600">Quizzes, flashcards and lessons (.json), lessons (.md, .txt), web pages (.html) and PDF. Several at once is fine (3 MB max each).</span>
              <input type="file" multiple accept=".json,.md,.txt,.html,.htm,.pdf" data-file>
            </label>
          </div>
          <div data-subpane="paste" hidden>
            <label class="field" for="t-title">Title</label>
            <input class="input" id="t-title" maxlength="80" placeholder="e.g. Irregular verbs quiz">
            <label class="field" for="t-text">Claude's answer</label>
            <textarea class="input" id="t-text" rows="9" placeholder="Paste the whole answer here (the \`\`\`json block is fine). An HTML page works too."></textarea>
            <div class="hint-line" data-detect>${Icon("info-box")} JSON becomes a quiz, flashcards or lesson. HTML becomes a web page. Plain text becomes a lesson.</div>
            <div class="btn-row"><button class="btn" data-send-paste>${Icon("upload")} Add to the chapter</button></div>
          </div>
        </div>
      </div>
      <div class="list" data-results></div>
      <h2 class="section-title">${Icon("folder")} Your files <span class="count">${S.files.length}</span></h2>
      <div data-mine></div>`;
      const pick = picker(pane.querySelector("[data-picker]"));
      pane.querySelectorAll("[data-sub]").forEach(t => (t.onclick = () => {
        pane.querySelectorAll("[data-sub]").forEach(x => x.classList.toggle("active", x === t));
        pane.querySelectorAll("[data-subpane]").forEach(p => (p.hidden = p.dataset.subpane !== t.dataset.sub));
      }));

      const results = pane.querySelector("[data-results]");
      function row(name, info) {
        const k = KIND[info.type] || KIND.file;
        const el = h(`<div class="row"><span class="type-tile t-${Content.TYPES[info.type] ? info.type : "lesson"}">${Icon(k.icon)}</span>
          <div class="grow"><div class="title">${esc(info.title || name)}</div><div class="sub">${esc(name)}${info.count ? " · " + esc(info.count) : ""}</div></div>
          <span class="status" data-state>${Icon("loading")} Sending…</span></div>`);
        results.prepend(el);
        Fx.bounceIn(el);
        return el;
      }
      function setState(el, ok, text, retry) {
        const s = el.querySelector("[data-state]");
        s.className = "status" + (ok ? " done" : " error");
        s.innerHTML = Icon(ok ? "check" : "warning-diamond") + `<span>${esc(text)}</span>`;
        if (retry) {
          const b = h(`<button class="btn secondary small">${Icon("refresh")}<span>Replace it</span></button>`);
          b.onclick = () => { b.remove(); retry(); };
          el.appendChild(b);
        }
      }
      async function send(chap, filename, content, info, overwrite) {
        const el = row(filename, info);
        const r = await upload(chap, filename, content, overwrite);
        if (r.status === 200) {
          setState(el, true, `${r.data.updated ? "Replaced" : "Added"} in “${chapterTitle(r.data.chapter)}” · online now`);
          const a = h(`<a class="btn secondary small" href="${viewHref(r.data.chapter, r.data.file)}">${Icon("play")}<span>View</span></a>`);
          el.appendChild(a);
          pick.set(r.data.chapter);
          setTimeout(renderMine, 400);
          return true;
        }
        if (r.status === 409) { setState(el, false, "A file with this name already exists", () => { el.remove(); send(chap, filename, content, info, true); }); return false; }
        if (r.status !== 401) setState(el, false, r.data.error || "Something went wrong.");
        return false;
      }
      async function handleFiles(files) {
        const chap = pick.get();
        if (!chap || !files.length) return;
        let added = 0;
        for (const file of files) {
          const isText = /\.(json|md|txt|html?)$/i.test(file.name);
          const info = isText ? describe(file.name, await file.text()) : describe(file.name, "");
          if (!info.ok) { const el = row(file.name, { type: "lesson" }); setState(el, false, info.error); continue; }
          if (file.size > 3 * 1024 * 1024) { const el = row(file.name, info); setState(el, false, "Too big (3 MB max)"); continue; }
          if (await send(chap, file.name, await b64FromFile(file), info)) added++;
        }
        if (added) Fx.toast(`${added} file${added > 1 ? "s" : ""} added!`, "check");
      }
      const drop = pane.querySelector("[data-drop]");
      pane.querySelector("[data-file]").onchange = e => { handleFiles([...e.target.files]); e.target.value = ""; };
      drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
      drop.ondragleave = () => drop.classList.remove("over");
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); handleFiles([...e.dataTransfer.files]); };

      const text = pane.querySelector("#t-text"), title = pane.querySelector("#t-title"), detect = pane.querySelector("[data-detect]");
      const pasted = () => {
        const t = text.value.trim();
        if (/^(<!doctype html|<html)/i.test(t)) return { ext: ".html", info: { ok: true, type: "page", title: (t.match(/<title[^>]*>([^<]*)</i) || [])[1] } };
        let info = { ok: false };
        try { Normalize.parse(t); info = describe("x.json", t); } catch {}
        return info.ok ? { ext: ".json", info } : { ext: ".md", info: { ok: !!t, type: "lesson" } };
      };
      text.oninput = () => {
        const p = pasted();
        const k = KIND[p.info.type] || KIND.lesson;
        detect.innerHTML = text.value.trim()
          ? `${Icon(k.icon)} Detected: <b>${k.label}</b>${p.info.count ? " · " + esc(p.info.count) : ""}${p.info.title && !title.value ? ` · “${esc(p.info.title)}”` : ""}`
          : `${Icon("info-box")} JSON becomes a quiz, flashcards or lesson. HTML becomes a web page. Plain text becomes a lesson.`;
      };
      pane.querySelector("[data-send-paste]").onclick = async () => {
        const chap = pick.get();
        if (!chap) return;
        const t = text.value.trim();
        if (!t) { Fx.toast("Paste Claude's answer first.", "warning-diamond"); text.focus(); return; }
        const p = pasted();
        const name = slug(title.value || p.info.title) || "content-" + Date.now().toString(36);
        let content = t;
        if (p.ext === ".md" && title.value.trim() && !/^#\s/.test(t)) content = `# ${title.value.trim()}\n\n${t}`;
        const prefix = p.ext === ".html" ? "page" : p.info.type === "quiz" ? "quiz" : p.info.type === "flashcards" ? "flashcards" : "lesson";
        if (await send(chap, `${prefix}-${name}${p.ext}`, b64FromText(content), { ...p.info, title: title.value || p.info.title })) {
          Fx.toast("Added! It's on the site now.", "check");
          text.value = ""; title.value = ""; text.oninput();
        }
      };

      const mine = pane.querySelector("[data-mine]");
      function renderMine() {
        if (!mine.isConnected) return;
        pane.querySelector(".section-title .count").textContent = S.files.length;
        if (!S.files.length) { mine.innerHTML = `<div class="card empty">${Icon("inbox")}No files added from here yet.</div>`; return; }
        const groups = {};
        S.files.forEach(f => (groups[f.chapter] = groups[f.chapter] || []).push(f));
        mine.innerHTML = "";
        Object.keys(groups).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).forEach(ch => {
          const g = h(`<div class="t-group"><h3>${Icon(chapterIcon(ch))} ${esc(chapterTitle(ch))} <span class="count">${groups[ch].length}</span></h3><div class="list"></div></div>`);
          const list = g.querySelector(".list");
          groups[ch].sort((a, b) => a.name.localeCompare(b.name)).forEach(f => {
            const k = kindOfName(f.name), K = KIND[k] || KIND.file;
            const siteFile = (S.site.find(c => c.folder === ch) || { files: [] }).files.find(x => x.name === f.name);
            const editable = /\.json$/i.test(f.name) && siteFile && ["quiz", "flashcards", "lesson"].includes(siteFile.type);
            const el = h(`<div class="row"><span class="type-tile t-${Content.TYPES[k] ? k : "lesson"}">${Icon(K.icon)}</span>
              <div class="grow"><div class="title">${esc((siteFile && siteFile.title) || f.name)}</div>
              <div class="sub">${esc(K.label)} · ${esc(f.name)}${f.size ? " · " + size(f.size) : ""}${f.uploadedAt ? " · " + esc(when(f.uploadedAt).full) : ""}</div></div>
              <div class="btn-row">
                <a class="btn secondary small" href="${viewHref(ch, f.name)}">${Icon("play")}<span>View</span></a>
                ${editable ? `<button class="btn secondary small" data-edit>${Icon("pencil")}<span>Edit</span></button>` : ""}
                <button class="btn secondary small" data-del aria-label="Delete">${Icon("trash")}<span>Delete</span></button>
              </div></div>`);
            const del = el.querySelector("[data-del]");
            let armed = false;
            del.onclick = async () => {
              if (!armed) { armed = true; del.classList.add("danger"); del.querySelector("span").textContent = "Sure? Click again"; setTimeout(() => { armed = false; if (del.isConnected) { del.classList.remove("danger"); del.querySelector("span").textContent = "Delete"; } }, 4000); return; }
              del.disabled = true;
              const r = await call({ action: "delete", token: getPw(), chapter: ch, filename: f.name });
              if (r.status === 200 || r.status === 404) { Fx.toast("File deleted", "trash"); S.files = S.files.filter(x => x !== f); await reload(true); renderMine(); stats(); }
              else if (r.status === 401) { setPw(""); login(root); }
              else { del.disabled = false; Fx.toast(r.data.error || "Something went wrong.", "warning-diamond"); }
            };
            const edit = el.querySelector("[data-edit]");
            if (edit) edit.onclick = async () => {
              try {
                const d = await Content.file(siteFile);
                openStudio({ type: d.type, chapter: ch, filename: f.name, data: d });
              } catch { Fx.toast("Could not open this file.", "warning-diamond"); }
            };
            list.appendChild(el);
          });
          mine.appendChild(g);
        });
      }
      renderMine();
    }

    /* ===== Onglet « Studio » ===== */
    let studioDraft = null;
    function openStudio(d) { studioDraft = d; show("studio"); }

    function blank(type) {
      if (type === "quiz") return { type, title: "", description: "", questions: [{ q: "", choices: ["", "", "", ""], answer: 0, explain: "" }] };
      if (type === "flashcards") return { type, title: "", description: "", cards: [{ front: "", back: "" }, { front: "", back: "" }] };
      return { type: "lesson", title: "", description: "", sections: [{ title: "", text: "", tip: "" }] };
    }
    function fromData(d) {
      const out = blank(d.type);
      out.title = d.title || ""; out.description = d.description || "";
      if (d.type === "quiz") out.questions = (d.questions || []).map(q => ({ q: q.q || "", choices: [...(q.choices || []), "", "", "", ""].slice(0, Math.max(4, (q.choices || []).length)), answer: q.answer || 0, explain: typeof q.explain === "string" ? q.explain : "" }));
      if (d.type === "flashcards") out.cards = (d.cards || []).map(c => ({ front: c.front || "", back: c.back || "" }));
      if (d.type === "lesson") out.sections = (d.sections && d.sections.length ? d.sections : [{ title: "", text: d.markdown || d.text || "" }])
        .map(s => ({ title: s.title || "", text: [s.text, ...(s.list || []).map(x => "- " + x)].filter(Boolean).join("\n"), tip: s.tip || "" }));
      return out;
    }

    function paneStudio() {
      if (!studioDraft) {
        pane.innerHTML = `<div class="card">
          <h2>${Icon("magic-edit")} What do you want to create?</h2>
          <p class="muted">Write it here, then publish it straight into a chapter. No file needed.</p>
          <div class="create-grid">
            <button class="folder create-card" data-new="quiz"><span class="type-tile t-quiz">${Icon("checkbox-on")}</span><span class="folder-name">Quiz</span><span class="muted">Multiple-choice questions, scored out of 20.</span></button>
            <button class="folder create-card" data-new="flashcards"><span class="type-tile t-flashcards">${Icon("card-text")}</span><span class="folder-name">Flashcards</span><span class="muted">Front / back cards for vocabulary.</span></button>
            <button class="folder create-card" data-new="lesson"><span class="type-tile t-lesson">${Icon("book-open")}</span><span class="folder-name">Lesson</span><span class="muted">Sections with a title, text and a tip.</span></button>
          </div></div>`;
        pane.querySelectorAll("[data-new]").forEach(b => (b.onclick = () => { Fx.elastic(b); studioDraft = { type: b.dataset.new }; setTimeout(paneStudio, 200); }));
        return;
      }
      const editing = !!studioDraft.filename;
      const d = studioDraft.data ? fromData(studioDraft.data) : blank(studioDraft.type);
      studioDraft.data = null;
      const isQuiz = d.type === "quiz", isCards = d.type === "flashcards";
      const label = isQuiz ? "quiz" : isCards ? "flashcard deck" : "lesson";
      pane.innerHTML = `<div class="card">
          <div class="item-head"><h2 style="margin:0">${Icon(KIND[d.type].icon)} ${editing ? "Edit" : "New"} ${label}</h2>
          <button class="btn secondary small" data-cancel>${Icon("arrow-left")}<span>${editing ? "Back" : "Start again"}</span></button></div>
          ${editing ? `<p class="muted">Editing <b>${esc(studioDraft.filename)}</b>. Publishing replaces it on the site.</p>` : ""}
          <label class="field" for="s-title">Title</label>
          <input class="input" id="s-title" maxlength="80" value="${esc(d.title)}" placeholder="${isQuiz ? "e.g. Irregular verbs" : isCards ? "e.g. Food vocabulary" : "e.g. The present perfect"}">
          <label class="field" for="s-desc">Short description <span class="muted">(optional)</span></label>
          <input class="input" id="s-desc" maxlength="140" value="${esc(d.description)}" placeholder="One sentence for your students">
          <div data-items></div>
          <div class="btn-row"><button class="btn secondary" data-add>${Icon("plus")} Add ${isQuiz ? "a question" : isCards ? "a card" : "a section"}</button></div>
        </div>
        <div class="card" style="margin-top:20px">
          <h2>${Icon("upload")} Publish</h2>
          <div data-picker></div>
          <div class="btn-row"><button class="btn" data-publish>${Icon("upload")} ${editing ? "Save changes" : "Publish to the chapter"}</button></div>
        </div>`;
      const pick = picker(pane.querySelector("[data-picker]"), studioDraft.chapter);
      const items = pane.querySelector("[data-items]");
      const arr = () => (isQuiz ? d.questions : isCards ? d.cards : d.sections);
      function render() {
        items.innerHTML = "";
        arr().forEach((it, n) => {
          const el = isQuiz
            ? h(`<div class="item"><div class="item-head"><span class="num">Question ${n + 1}</span><button class="link-btn" data-del>${Icon("trash")} Delete</button></div>
                <input class="input" data-f="q" placeholder="The question…" value="${esc(it.q)}" style="margin-top:10px">
                ${it.choices.map((c, k) => `<div class="choice-edit"><input type="radio" name="s-ans-${n}" value="${k}" ${it.answer === k ? "checked" : ""} aria-label="Choice ${k + 1} is the right answer">
                  <input class="input" data-c="${k}" placeholder="Choice ${k + 1}${k < 2 ? "" : " (optional)"}" value="${esc(c)}"></div>`).join("")}
                <input class="input" data-f="explain" placeholder="Explanation shown after answering (optional)" value="${esc(it.explain)}" style="margin-top:10px">
                <div class="hint-line">${Icon("info-box")} Tick the circle next to the right answer.</div></div>`)
            : isCards
            ? h(`<div class="item"><div class="item-head"><span class="num">Card ${n + 1}</span><button class="link-btn" data-del>${Icon("trash")} Delete</button></div>
                <div class="two-cols" style="margin-top:10px"><input class="input" data-f="front" placeholder="Front (e.g. a loaf of bread)" value="${esc(it.front)}">
                <input class="input" data-f="back" placeholder="Back (e.g. une miche de pain)" value="${esc(it.back)}"></div></div>`)
            : h(`<div class="item"><div class="item-head"><span class="num">Section ${n + 1}</span><button class="link-btn" data-del>${Icon("trash")} Delete</button></div>
                <input class="input" data-f="title" placeholder="Section title (e.g. How to form it)" value="${esc(it.title)}" style="margin-top:10px">
                <textarea class="input" data-f="text" rows="5" placeholder="Text. Start a line with “- ” for a bullet point. **bold** works too.">${esc(it.text)}</textarea>
                <input class="input" data-f="tip" placeholder="Tip (optional)" value="${esc(it.tip)}"></div>`);
          el.querySelectorAll("[data-f]").forEach(inp => (inp.oninput = () => (it[inp.dataset.f] = inp.value)));
          el.querySelectorAll("[data-c]").forEach(inp => (inp.oninput = () => (it.choices[+inp.dataset.c] = inp.value)));
          el.querySelectorAll("input[type=radio]").forEach(r => (r.onchange = () => (it.answer = +r.value)));
          el.querySelector("[data-del]").onclick = () => { arr().splice(n, 1); if (!arr().length) arr().push(blank(d.type)[isQuiz ? "questions" : isCards ? "cards" : "sections"][0]); render(); };
          items.appendChild(el);
        });
      }
      render();
      pane.querySelector("#s-title").oninput = e => (d.title = e.target.value);
      pane.querySelector("#s-desc").oninput = e => (d.description = e.target.value);
      pane.querySelector("[data-add]").onclick = () => {
        arr().push(blank(d.type)[isQuiz ? "questions" : isCards ? "cards" : "sections"][0]);
        render();
        Fx.bounceIn(items.lastElementChild);
        items.lastElementChild.querySelector("input, textarea").focus();
      };
      pane.querySelector("[data-cancel]").onclick = () => { studioDraft = null; show(editing ? "add" : "studio"); };

      function build() {
        const out = { type: d.type, title: d.title.trim(), description: d.description.trim() };
        if (!out.title) return { error: "Give it a title first." };
        if (isQuiz) {
          out.questions = d.questions.map(q => {
            const kept = q.choices.map((c, k) => [c.trim(), k]).filter(x => x[0]);
            return { q: q.q.trim(), choices: kept.map(x => x[0]), answer: kept.findIndex(x => x[1] === q.answer), explain: q.explain.trim() };
          }).filter(q => q.q || q.choices.length);
          if (!out.questions.length) return { error: "Add at least one question." };
          for (const [n, q] of out.questions.entries()) {
            if (!q.q) return { error: `Question ${n + 1} has no text.` };
            if (q.choices.length < 2) return { error: `Question ${n + 1} needs at least 2 choices.` };
            if (q.answer < 0) return { error: `Question ${n + 1}: the ticked answer is empty.` };
            if (!q.explain) delete q.explain;
          }
        } else if (isCards) {
          out.cards = d.cards.map(c => ({ front: c.front.trim(), back: c.back.trim() })).filter(c => c.front || c.back);
          if (!out.cards.length) return { error: "Add at least one card." };
          const bad = out.cards.findIndex(c => !c.front || !c.back);
          if (bad >= 0) return { error: `Card ${bad + 1} needs a front and a back.` };
        } else {
          out.sections = d.sections.map(s => {
            const lines = s.text.split("\n").map(x => x.trim()).filter(Boolean);
            const list = lines.filter(x => /^[-*]\s+/.test(x)).map(x => x.replace(/^[-*]\s+/, ""));
            const text = lines.filter(x => !/^[-*]\s+/.test(x)).join(" ");
            return { title: s.title.trim(), ...(text && { text }), ...(list.length && { list }), ...(s.tip.trim() && { tip: s.tip.trim() }) };
          }).filter(s => s.title || s.text || s.list);
          if (!out.sections.length) return { error: "Write at least one section." };
        }
        if (!out.description) delete out.description;
        return { out };
      }
      pane.querySelector("[data-publish]").onclick = async e => {
        const btn = e.currentTarget;
        const { out, error } = build();
        if (error) { Fx.toast(error, "warning-diamond"); Fx.bad(btn); return; }
        const chap = pick.get();
        if (!chap) return;
        const filename = editing && chap === studioDraft.chapter ? studioDraft.filename : `${d.type}-${slug(out.title) || Date.now().toString(36)}.json`;
        btn.disabled = true;
        let r = await upload(chap, filename, b64FromText(JSON.stringify(out, null, 2)), editing && chap === studioDraft.chapter, "studio");
        if (r.status === 409) {
          btn.disabled = false;
          const again = h(`<button class="btn secondary">${Icon("refresh")} A ${label} with this title exists: replace it</button>`);
          again.onclick = async () => { again.remove(); btn.disabled = true; r = await upload(chap, filename, b64FromText(JSON.stringify(out, null, 2)), true, "studio"); done(); };
          btn.parentElement.appendChild(again);
          return;
        }
        done();
        function done() {
          btn.disabled = false;
          if (r.status !== 200) { if (r.status !== 401) Fx.toast(r.data.error || "Something went wrong.", "warning-diamond"); return; }
          Fx.toast(`${editing ? "Saved" : "Published"} in “${chapterTitle(r.data.chapter)}”!`, "check");
          Fx.elastic(btn);
          studioDraft = null;
          pane.innerHTML = `<div class="card empty">${Icon("party-popper")}
            <b>Your ${label} “${esc(out.title)}” is on the site.</b>
            <div class="btn-row center"><a class="btn" href="${viewHref(r.data.chapter, r.data.file)}">${Icon("play")} Try it</a>
            <button class="btn secondary" data-again>${Icon("plus")} Create another</button></div></div>`;
          pane.querySelector("[data-again]").onclick = () => paneStudio();
          Fx.bounceIn(pane.firstElementChild);
        }
      };
    }

    /* ===== Onglet « Chapters » ===== */
    function iconGrid(current) {
      return `<div class="icon-grid" role="radiogroup" aria-label="Icon">${CHAPTER_ICONS.map(n =>
        `<button type="button" class="icon-pick ${n === current ? "active" : ""}" data-icon-pick="${n}" title="${n}" aria-label="${n}">${Icon(n)}</button>`).join("")}</div>`;
    }
    function wireIconGrid(box, onPick) {
      box.querySelectorAll("[data-icon-pick]").forEach(b => (b.onclick = () => {
        box.querySelectorAll("[data-icon-pick]").forEach(x => x.classList.toggle("active", x === b));
        Fx.pop(b);
        onPick(b.dataset.iconPick);
      }));
    }
    async function saveChapter(chapter, title, icon, create, restored) {
      const r = await call({ action: "chapter", token: getPw(), chapter, title, icon, create: !!create, restored: !!restored });
      if (r.status === 200) { S.settings = r.data.settings || S.settings; await reload(false); stats(); return true; }
      if (r.status === 401) { setPw(""); login(root); return false; }
      Fx.toast(r.data.error || "Something went wrong.", "warning-diamond");
      return false;
    }
    function paneChapters() {
      pane.innerHTML = `<div class="card t-new-chapter">
          <h2>${Icon("folder-plus")} New chapter</h2>
          <div class="two-cols">
            <div><label class="field" for="c-name">Folder name</label><input class="input" id="c-name" maxlength="60" placeholder="e.g. 04 - Food and drinks">
            <div class="hint-line">${Icon("info-box")} The number sets the order. It isn't shown.</div></div>
            <div><label class="field" for="c-title">Title shown to students <span class="muted">(optional)</span></label><input class="input" id="c-title" maxlength="60" placeholder="e.g. Food & drinks"></div>
          </div>
          <label class="field">Icon</label>
          <div data-new-icons>${iconGrid("folder")}</div>
          <div class="btn-row"><button class="btn" data-create>${Icon("plus")} Create the chapter</button></div>
        </div>
        <h2 class="section-title">${Icon("folder")} Your chapters <span class="count">${chapters().length}</span></h2>
        <div class="t-chapters" data-list></div>`;
      let newIcon = "folder";
      wireIconGrid(pane.querySelector("[data-new-icons]"), n => (newIcon = n));
      pane.querySelector("[data-create]").onclick = async e => {
        const name = pane.querySelector("#c-name").value.trim();
        if (!name) { Fx.toast("Give the chapter a folder name.", "warning-diamond"); pane.querySelector("#c-name").focus(); return; }
        const btn = e.currentTarget;
        btn.disabled = true;
        const ok = await saveChapter(name, pane.querySelector("#c-title").value.trim(), newIcon, true);
        btn.disabled = false;
        if (ok) { Fx.toast("Chapter created!", "folder-plus"); paneChapters(); }
      };
      const list = pane.querySelector("[data-list]");
      const hidden = allChapters().filter(isHidden);
      chapters().forEach(ch => {
        const site = S.site.find(c => c.folder === ch);
        const n = site ? site.files.length : 0;
        let icon = chapterIcon(ch);
        const el = h(`<details class="card t-chapter">
          <summary><span class="folder-art small">${Icon("folder")}<span class="folder-badge">${Icon(icon)}</span></span>
            <span class="grow"><b>${esc(chapterTitle(ch))}</b><small>${esc(ch)} · ${n} activit${n === 1 ? "y" : "ies"}</small></span>
            <span class="btn secondary small">${Icon("pencil")}<span>Customize</span></span></summary>
          <label class="field">Title shown to students</label>
          <input class="input" data-title maxlength="60" value="${esc(chapterTitle(ch))}">
          <label class="field">Icon</label>
          <div data-icons>${iconGrid(icon)}</div>
          <div class="btn-row"><button class="btn" data-save>${Icon("save")} Save</button>
          <a class="btn secondary" href="#/dossier/${encodeURIComponent(ch)}">${Icon("play")} Open</a>
          <button class="btn secondary t-danger" data-delete>${Icon("trash")}<span>Delete chapter</span></button></div>
          <p class="hint-line" data-delete-info hidden></p>
        </details>`);
        const mineCount = S.files.filter(f => f.chapter === ch).length;
        const builtIn = Math.max(0, n - mineCount);
        const delBtn = el.querySelector("[data-delete]"), info = el.querySelector("[data-delete-info]");
        let armed = false;
        delBtn.onclick = async () => {
          if (!armed) {
            armed = true;
            delBtn.classList.add("danger");
            delBtn.querySelector("span").textContent = "Yes, delete it";
            info.hidden = false;
            info.innerHTML = `${Icon("warning-diamond")} <span>${mineCount ? `Your <b>${mineCount} uploaded file${mineCount > 1 ? "s" : ""}</b> will be erased for good. ` : ""}${builtIn ? `The ${builtIn} file${builtIn > 1 ? "s" : ""} that came with the site will be hidden. ` : ""}Students won't see this chapter any more. Click <b>Yes, delete it</b> to confirm.</span>`;
            Fx.bad(delBtn);
            setTimeout(() => { if (!delBtn.isConnected || delBtn.disabled) return; armed = false; delBtn.classList.remove("danger"); delBtn.querySelector("span").textContent = "Delete chapter"; info.hidden = true; }, 6000);
            return;
          }
          delBtn.disabled = true;
          const r = await call({ action: "deleteChapter", token: getPw(), chapter: ch });
          if (r.status === 401) { setPw(""); login(root); return; }
          if (r.status !== 200) { delBtn.disabled = false; Fx.toast(r.data.error || "Something went wrong.", "warning-diamond"); return; }
          S.settings = r.data.settings || S.settings;
          S.files = S.files.filter(f => f.chapter !== ch);
          await reload(false); stats();
          Fx.toast(`Chapter deleted${r.data.deleted ? ` (${r.data.deleted} file${r.data.deleted > 1 ? "s" : ""} erased)` : ""}`, "trash");
          paneChapters();
        };
        wireIconGrid(el.querySelector("[data-icons]"), v => {
          icon = v;
          el.querySelector(".folder-badge").innerHTML = Icon(v);
        });
        el.querySelector("[data-save]").onclick = async e => {
          const btn = e.currentTarget;
          btn.disabled = true;
          const ok = await saveChapter(ch, el.querySelector("[data-title]").value.trim(), icon);
          btn.disabled = false;
          if (ok) { Fx.toast("Chapter saved!", "check"); Fx.elastic(btn); el.querySelector("summary b").textContent = chapterTitle(ch); }
        };
        list.appendChild(el);
      });
      if (hidden.length) {
        list.appendChild(h(`<h3 class="t-sub">${Icon("trash")} Deleted chapters <span class="count">${hidden.length}</span></h3>`));
        hidden.forEach(ch => {
          const el = h(`<div class="row t-hidden"><span class="folder-art small">${Icon("folder")}<span class="folder-badge">${Icon(chapterIcon(ch))}</span></span>
            <div class="grow"><div class="title">${esc(chapterTitle(ch))}</div><div class="sub">${esc(ch)} · hidden from students</div></div>
            <button class="btn secondary small" data-restore>${Icon("reload")}<span>Show it again</span></button></div>`);
          el.querySelector("[data-restore]").onclick = async e => {
            const btn = e.currentTarget; btn.disabled = true;
            const st = S.settings[ch] || {};
            if (await saveChapter(ch, st.title || "", st.icon || "", false, true)) { Fx.toast("Chapter visible again", "reload"); paneChapters(); }
            else btn.disabled = false;
          };
          list.appendChild(el);
        });
      }
    }

    /* ===== Onglet « History » ===== */
    async function paneHistory() {
      pane.innerHTML = `<div class="filters" data-filters>
          <button class="chip active" data-f="all">${Icon("grid-3x3")}All</button>
          <button class="chip" data-f="added">${Icon("plus")}Added</button>
          <button class="chip" data-f="replaced">${Icon("refresh")}Replaced</button>
          <button class="chip" data-f="deleted">${Icon("trash")}Deleted</button>
          <button class="chip" data-f="chapter">${Icon("folder")}Chapters</button>
        </div>
        <div class="list" data-list><div class="muted">Loading…</div></div>`;
      const r = await call({ action: "history", token: getPw() });
      if (r.status === 401) { setPw(""); login(root); return; }
      const all = (r.data && r.data.history) || [];
      const list = pane.querySelector("[data-list]");
      const exists = (ch, f) => S.files.some(x => x.chapter === ch && x.name === f);
      function sentence(e) {
        const K = KIND[e.kind] || KIND.file;
        const what = `${K.label}${e.title ? ` “${esc(e.title)}”` : ""}`;
        const where = `<b>${esc(chapterTitle(e.chapter))}</b>`;
        if (e.action === "added") return `${e.source === "studio" ? "Created in the Studio" : "Added"} the ${what} in ${where}`;
        if (e.action === "replaced") return `${e.source === "studio" ? "Edited in the Studio" : "Replaced"} the ${what} in ${where}`;
        if (e.action === "deleted") return `Deleted the ${what} from ${where}`;
        if (e.action === "chapter-created") return `Created the chapter ${where}`;
        if (e.action === "chapter-deleted") return `Deleted the chapter ${where}${e.count ? ` and its ${e.count} uploaded file${e.count > 1 ? "s" : ""}` : ""}`;
        if (e.action === "chapter-restored") return `Brought back the chapter ${where}`;
        return `Changed the chapter ${where}${e.icon ? " (name and icon)" : ""}`;
      }
      const ICONS = { added: "plus", replaced: "refresh", deleted: "trash", "chapter-created": "folder-plus", "chapter-updated": "folder", "chapter-deleted": "trash", "chapter-restored": "reload" };
      function render(filter) {
        const items = all.filter(e => filter === "all" || (filter === "chapter" ? /^chapter/.test(e.action) : e.action === filter));
        if (!items.length) { list.innerHTML = `<div class="card empty">${Icon("clock")}${all.length ? "Nothing here with this filter." : "Nothing yet. Everything you add, change or delete will be listed here."}</div>`; return; }
        list.innerHTML = "";
        let day = "";
        items.forEach(e => {
          const d = new Date(e.at);
          const dayLabel = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
          if (dayLabel !== day) { day = dayLabel; list.appendChild(h(`<div class="t-day">${Icon("calendar")}${esc(dayLabel)}</div>`)); }
          const w = when(e.at);
          const details = [d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), w.rel, e.file, e.size ? size(e.size) : "", e.count && e.kind ? `${e.count} ${e.kind === "quiz" ? "question" : e.kind === "flashcards" ? "card" : "section"}${e.count > 1 ? "s" : ""}` : ""].filter(Boolean);
          const el = h(`<div class="row t-hist t-${esc(e.action)}"><span class="type-tile">${Icon(ICONS[e.action] || "info-box")}</span>
            <div class="grow"><div class="title">${sentence(e)}</div><div class="sub" title="${esc(w.full)}">${details.map(esc).join(" · ")}</div></div>
            ${e.file && e.action !== "deleted" && exists(e.chapter, e.file) ? `<a class="btn secondary small" href="${viewHref(e.chapter, e.file)}">${Icon("play")}<span>View</span></a>` : ""}</div>`);
          list.appendChild(el);
        });
        Fx.cascade(list.children);
      }
      render("all");
      pane.querySelectorAll("[data-f]").forEach(c => (c.onclick = () => {
        pane.querySelectorAll("[data-f]").forEach(x => x.classList.toggle("active", x === c));
        render(c.dataset.f);
      }));
    }

    show("add");
  }

  Pages.teacher = teacher;
})();
