/* Bod'Tests : trouve les chapitres (dossiers) et leurs fichiers, automatiquement.

   Un site statique ne peut pas « lister » un dossier tout seul. On utilise donc :
   1. chapitres/index.json : la liste est recréée automatiquement à chaque mise en ligne
      (action GitHub Pages, action « Liste des chapitres », build Vercel). Le prof n'y touche jamais.
   2. Si cette liste manque, sur *.github.io : l'API publique de GitHub, qui lit le dépôt en direct. */
(function () {
  const BASE = "chapitres/";
  const EXT = /\.(json|md|txt|html?|pdf)$/i;
  const TYPES = {
    quiz: { icon: "checkbox-on", label: "Quiz", plural: "Quizzes" },
    flashcards: { icon: "card-text", label: "Flashcards", plural: "Flashcards" },
    lesson: { icon: "book-open", label: "Lesson", plural: "Lessons" }
  };

  // Dans un dossier : d'abord les leçons, puis les flashcards, puis les quiz.
  const ORDER = { lesson: 0, flashcards: 1, quiz: 2 };

  function guessType(name) {
    const n = name.toLowerCase();
    if (/flash|carte|card/.test(n)) return "flashcards";
    if (/quiz|test|exo|exercice|qcm/.test(n)) return "quiz";
    return "lesson";
  }
  function titleFromName(name) {
    const t = name.replace(EXT, "")
      .replace(/^(quiz|test|qcm|flashcards?|cartes?|le[cç]on|lesson)[-_ ]+/i, "")
      .replace(/[-_]+/g, " ").trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  // « 01 - Summer Review » s'affiche « Summer Review » : le numéro sert seulement à l'ordre.
  const folderTitle = f => f.replace(/^\d+\s*[-_.)]\s*/, "");
  const sortFr = (a, b) => a.localeCompare(b, "fr", { numeric: true });
  const path = (folder, name) => BASE + encodeURIComponent(folder) + "/" + encodeURIComponent(name);

  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status + " " + url);
    return r.json();
  }

  async function fromManifest() {
    const m = await getJSON(BASE + "index.json");
    return m.chapters || [];
  }

  // Liste en direct via l'API GitHub (seulement sur *.github.io).
  async function fromGitHub() {
    const host = location.hostname;
    if (!host.endsWith(".github.io")) return null;
    const owner = host.split(".")[0];
    const seg = location.pathname.split("/").filter(Boolean)[0];
    const repo = seg && !seg.includes(".") ? seg : host;
    const cacheKey = "bodtests.tree." + owner + "/" + repo;
    try {
      const c = JSON.parse(sessionStorage.getItem(cacheKey));
      if (c && Date.now() - c.t < 120000) return c.chapters;
    } catch {}
    const info = await getJSON(`https://api.github.com/repos/${owner}/${repo}`);
    const tree = await getJSON(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`);
    const map = new Map();
    for (const item of tree.tree || []) {
      if (item.type !== "blob" || !item.path.startsWith(BASE)) continue;
      const parts = item.path.slice(BASE.length).split("/");
      if (parts.length !== 2) continue;
      const [folder, name] = parts;
      if (folder.startsWith("_") || folder.startsWith(".")) continue;
      if (!map.has(folder)) map.set(folder, { folder, files: [], hasMeta: false });
      if (name === "_dossier.json") map.get(folder).hasMeta = true;
      else if (EXT.test(name) && !name.startsWith("_") && !name.startsWith(".")) map.get(folder).files.push({ name });
    }
    const chapters = [...map.values()].sort((a, b) => sortFr(a.folder, b.folder));
    chapters.forEach(c => c.files.sort((a, b) => sortFr(a.name, b.name)));
    try { sessionStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), chapters })); } catch {}
    return chapters;
  }

  let chaptersPromise = null;
  const fileCache = new Map();

  const Content = {
    TYPES,
    guessType,
    titleFromName,
    folderTitle,

    chapters() {
      if (!chaptersPromise) chaptersPromise = (async () => {
        // La liste chapitres/index.json est recréée à chaque mise en ligne : c'est la source principale.
        // Si elle manque (par exemple GitHub Pages en mode « branche » sans action), on demande à GitHub.
        const manifest = await fromManifest().catch(() => null);
        const live = manifest ? null : await fromGitHub().catch(() => null);
        const known = new Map((manifest || []).map(c => [c.folder, c]));
        const raw = live || manifest || [];
        const out = [];
        for (const c of raw) {
          const m = known.get(c.folder) || {};
          let title = c.title || m.title, icon = c.icon || m.icon;
          if (live && c.hasMeta && !m.title) {
            try { const meta = await getJSON(path(c.folder, "_dossier.json")); title = meta.titre || meta.title; icon = meta.icone || meta.icon; } catch {}
          }
          const mFiles = new Map((m.files || []).map(f => [f.name, f]));
          out.push({
            folder: c.folder,
            title: title || folderTitle(c.folder),
            icon: icon || "",
            files: c.files.map(f => {
              const mf = mFiles.get(f.name) || f;
              return {
                name: f.name,
                path: path(c.folder, f.name),
                key: "c:" + c.folder + "/" + f.name,
                type: /\.(md|txt)$/i.test(f.name) ? "lesson" : TYPES[mf.type] ? mf.type : guessType(f.name),
                title: mf.title || titleFromName(f.name),
                description: mf.description || ""
              };
            }).sort((a, b) => ORDER[a.type] - ORDER[b.type] || sortFr(a.name, b.name))
          });
        }
        return out;
      })();
      return chaptersPromise;
    },

    async chapter(folder) {
      return (await Content.chapters()).find(c => c.folder === folder);
    },

    // Lit un fichier. Les .json donnent un objet, les .md du texte, les .html/.pdf une simple adresse.
    async file(f) {
      if (fileCache.has(f.path)) return fileCache.get(f.path);
      const ext = (f.name.match(EXT) || [""])[0].toLowerCase();
      let data;
      if (ext === ".json") {
        const r = await fetch(f.path, { cache: "no-cache" });
        if (!r.ok) throw new Error(r.status);
        data = Normalize.normalize(Normalize.parse(await r.text()), f.type);
      } else if (ext === ".md" || ext === ".txt") {
        const r = await fetch(f.path, { cache: "no-cache" });
        if (!r.ok) throw new Error(r.status);
        data = { type: "lesson", title: f.title, markdown: await r.text() };
      } else {
        data = { type: f.type, title: f.title, url: f.path, embed: true };
      }
      fileCache.set(f.path, data);
      return data;
    }
  };

  window.Content = Content;
})();
