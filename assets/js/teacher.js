/* Bod'Tests : espace professeur. Le prof se connecte avec son mot de passe, choisit un chapitre,
   puis dépose des fichiers (ou colle une réponse de Claude). Les fichiers sont envoyés à api/teacher.js,
   qui les range dans le stockage Vercel Blob : ils apparaissent sur le site en quelques secondes.
   Le mot de passe est gardé seulement le temps de l'onglet (sessionStorage). */
(function () {
  const { esc, h } = Players;
  const KEY = "bodtests.teacher";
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
    if (/\.(html?|pdf)$/i.test(name)) return { ok: true, type: Content.guessType(name) };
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
      const r = await call({ action: "login", password: getPw() });
      if (r.status === 200) return dashboard(root, r.data.files || []);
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
      if (r.status === 200) { setPw(input.value); Fx.toast("Welcome, teacher!", "teach"); return dashboard(root, r.data.files || []); }
      const err = form.querySelector(".form-error");
      err.hidden = false;
      err.querySelector("span").textContent = r.data.error || "Something went wrong.";
      Fx.bad(form);
    };
  }

  async function dashboard(root, uploaded) {
    root.innerHTML = `<div class="muted">Loading…</div>`;
    Content.refresh();
    const site = await Content.chapters();
    const chapters = [...new Set([...site.map(c => c.folder), ...uploaded.map(f => f.chapter)])].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const opts = chapters.map(c => `<option value="${esc(c)}">${esc(Content.folderTitle(c))}</option>`).join("");
    root.innerHTML = `<div class="page-head">
        <div><h1>${Icon("teach")} Teacher area</h1><p>Files you send here appear on the site for everyone within a few seconds.</p></div>
        <button class="btn secondary small" data-logout>${Icon("logout")} Log out</button>
      </div>
      <div class="card">
        <h2>${Icon("folder")} 1. Choose a chapter</h2>
        <select class="input" data-chapter>
          ${opts}
          <option value="${NEW}" ${chapters.length ? "" : "selected"}>+ New chapter…</option>
        </select>
        <div data-new-wrap ${chapters.length ? "hidden" : ""}>
          <label class="field" for="t-new">New chapter name</label>
          <input class="input" id="t-new" maxlength="60" placeholder="e.g. Food and drinks">
          <div class="hint-line">${Icon("info-box")} Tip: start with a number (e.g. “04 - Food and drinks”) to choose the order. The number isn't shown.</div>
        </div>
      </div>
      <div class="card" style="margin-top:20px">
        <h2>${Icon("upload")} 2. Add content</h2>
        <div class="filters" role="tablist">
          <button class="chip active" data-tab="files">${Icon("upload")}Upload files</button>
          <button class="chip" data-tab="paste">${Icon("copy")}Paste from Claude</button>
        </div>
        <div data-pane="files">
          <label class="drop" data-drop>
            ${Icon("upload")}
            <span>Drop your files here, or click to choose them.</span>
            <span class="muted" style="font-weight:600">.json (quiz, flashcards, lesson), .md, .txt, .html or .pdf. Several at once is fine.</span>
            <input type="file" multiple accept=".json,.md,.txt,.html,.htm,.pdf" data-file>
          </label>
        </div>
        <div data-pane="paste" hidden>
          <label class="field" for="t-title">Title</label>
          <input class="input" id="t-title" maxlength="80" placeholder="e.g. Irregular verbs quiz">
          <label class="field" for="t-text">Claude's answer</label>
          <textarea class="input" id="t-text" rows="10" placeholder="Paste the whole answer here (the \`\`\`json block is fine)."></textarea>
          <div class="hint-line" data-detect>${Icon("info-box")} JSON becomes a quiz, flashcards or lesson. Plain text becomes a lesson.</div>
          <div class="btn-row"><button class="btn" data-send-paste>${Icon("upload")} Add to the chapter</button></div>
        </div>
      </div>
      <h2 class="section-title">${Icon("check")} Sent this session</h2>
      <div class="list" data-results><div class="muted">Nothing sent yet.</div></div>
      <h2 class="section-title">${Icon("folder")} Your uploaded files</h2>
      <p class="muted">Files you added from this page. The files that came with the site can't be deleted here.</p>
      <div class="list" data-mine></div>`;

    const select = root.querySelector("[data-chapter]");
    const newWrap = root.querySelector("[data-new-wrap]");
    const newInput = root.querySelector("#t-new");
    select.onchange = () => { newWrap.hidden = select.value !== NEW; if (!newWrap.hidden) newInput.focus(); };
    root.querySelector("[data-logout]").onclick = () => { setPw(""); Fx.toast("Logged out", "logout"); login(root); };
    root.querySelectorAll("[data-tab]").forEach(t => (t.onclick = () => {
      root.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("active", x === t));
      root.querySelectorAll("[data-pane]").forEach(p => (p.hidden = p.dataset.pane !== t.dataset.tab));
    }));

    const chapter = () => {
      if (select.value !== NEW) return select.value;
      const n = newInput.value.trim();
      if (!n) { Fx.toast("Give the new chapter a name first.", "warning-diamond"); newInput.focus(); return null; }
      return n;
    };

    const results = root.querySelector("[data-results]");
    function row(name, info) {
      if (results.querySelector(".muted")) results.innerHTML = "";
      const T = Content.TYPES[info.type] || Content.TYPES.lesson;
      const el = h(`<div class="row"><span class="type-tile t-${Content.TYPES[info.type] ? info.type : "lesson"}">${Icon(T.icon)}</span>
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
      const r = await call({ action: "upload", password: getPw(), chapter: chap, filename, content, overwrite: !!overwrite });
      if (r.status === 200) {
        setState(el, true, r.data.updated ? "Replaced · online now" : "Added · online now");
        Content.refresh();
        refreshMine();
        if (![...select.options].some(o => o.value === r.data.chapter)) {
          select.insertBefore(h(`<option value="${esc(r.data.chapter)}">${esc(Content.folderTitle(r.data.chapter))}</option>`), select.lastElementChild);
        }
        select.value = r.data.chapter; newWrap.hidden = true;
        return true;
      }
      if (r.status === 401) { setPw(""); Fx.toast("Please log in again.", "lock"); login(root); return false; }
      if (r.status === 409) { setState(el, false, "Already exists", () => { el.remove(); send(chap, filename, content, info, true); }); return false; }
      setState(el, false, r.data.error || "Something went wrong.");
      return false;
    }

    // Liste des fichiers du prof, avec un bouton pour supprimer.
    const mineEl = root.querySelector("[data-mine]");
    function renderMine(files) {
      if (!files.length) { mineEl.innerHTML = `<div class="muted">No uploaded files yet.</div>`; return; }
      mineEl.innerHTML = "";
      files.slice().sort((a, b) => a.chapter.localeCompare(b.chapter, "en", { numeric: true }) || a.name.localeCompare(b.name))
        .forEach(f => {
          const type = /\.(md|txt)$/i.test(f.name) ? "lesson" : Content.guessType(f.name);
          const el = h(`<div class="row"><span class="type-tile t-${type}">${Icon(Content.TYPES[type].icon)}</span>
            <div class="grow"><div class="title">${esc(f.name)}</div><div class="sub">${esc(Content.folderTitle(f.chapter))}</div></div>
            <button class="btn secondary small" data-del>${Icon("trash")}<span>Delete</span></button></div>`);
          const btn = el.querySelector("[data-del]");
          let armed = false;
          btn.onclick = async () => {
            if (!armed) { armed = true; btn.querySelector("span").textContent = "Sure? Click again"; setTimeout(() => { armed = false; if (btn.isConnected) btn.querySelector("span").textContent = "Delete"; }, 4000); return; }
            btn.disabled = true;
            const r = await call({ action: "delete", password: getPw(), chapter: f.chapter, filename: f.name });
            if (r.status === 200 || r.status === 404) { Fx.toast("File deleted", "trash"); Content.refresh(); refreshMine(); }
            else if (r.status === 401) { setPw(""); login(root); }
            else { btn.disabled = false; Fx.toast(r.data.error || "Something went wrong.", "warning-diamond"); }
          };
          mineEl.appendChild(el);
        });
    }
    async function refreshMine() {
      const r = await call({ action: "list", password: getPw() });
      if (r.status === 200) renderMine(r.data.files || []);
    }
    renderMine(uploaded);

    async function handleFiles(files) {
      const chap = chapter();
      if (!chap || !files.length) return;
      let added = 0;
      for (const file of files) {
        const isText = /\.(json|md|txt|html?)$/i.test(file.name);
        const info = isText ? describe(file.name, await file.text()) : describe(file.name, "");
        if (!info.ok) { const el = row(file.name, { type: "lesson" }); setState(el, false, info.error); continue; }
        if (file.size > 3 * 1024 * 1024) { const el = row(file.name, info); setState(el, false, "Too big (3 MB max)"); continue; }
        if (await send(chap, file.name, await b64FromFile(file), info)) added++;
      }
      if (added) Fx.toast(`${added} file${added > 1 ? "s" : ""} sent!`, "check");
    }
    const drop = root.querySelector("[data-drop]");
    root.querySelector("[data-file]").onchange = e => { handleFiles([...e.target.files]); e.target.value = ""; };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); handleFiles([...e.dataTransfer.files]); };

    // Coller la réponse de Claude : JSON → fichier .json, sinon texte → leçon .md.
    const text = root.querySelector("#t-text"), title = root.querySelector("#t-title"), detect = root.querySelector("[data-detect]");
    const pasted = () => {
      const t = text.value.trim();
      let info = { ok: false };
      try { Normalize.parse(t); info = describe("x.json", t); } catch {}
      return info.ok ? { ext: ".json", info } : { ext: ".md", info: { ok: !!t, type: "lesson" } };
    };
    text.oninput = () => {
      const p = pasted();
      const T = Content.TYPES[p.info.type] || Content.TYPES.lesson;
      detect.innerHTML = text.value.trim()
        ? `${Icon(T.icon)} Detected: <b>${T.label}</b>${p.info.count ? " · " + esc(p.info.count) : ""}${p.info.title && !title.value ? ` · “${esc(p.info.title)}”` : ""}`
        : `${Icon("info-box")} JSON becomes a quiz, flashcards or lesson. Plain text becomes a lesson.`;
    };
    root.querySelector("[data-send-paste]").onclick = async () => {
      const chap = chapter();
      if (!chap) return;
      const t = text.value.trim();
      if (!t) { Fx.toast("Paste Claude's answer first.", "warning-diamond"); text.focus(); return; }
      const p = pasted();
      const name = slug(title.value || p.info.title) || "content-" + Date.now().toString(36);
      let content = t;
      if (p.ext === ".md" && title.value.trim() && !/^#\s/.test(t)) content = `# ${title.value.trim()}\n\n${t}`;
      if (await send(chap, `${p.info.type === "quiz" ? "quiz" : p.info.type === "flashcards" ? "flashcards" : "lesson"}-${name}${p.ext}`, b64FromText(content), { ...p.info, title: title.value || p.info.title })) {
        Fx.toast("Sent! It's on the site now.", "check");
        text.value = ""; title.value = ""; text.oninput();
      }
    };
  }

  Pages.teacher = teacher;
})();
