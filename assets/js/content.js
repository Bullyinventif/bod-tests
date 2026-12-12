/* Bod'Tests : trouve les chapitres (dossiers) et leurs fichiers, automatiquement.
   Un site statique ne peut pas « lister » un dossier tout seul : à chaque mise en ligne, Vercel lance
   scripts/build-manifest.mjs, qui écrit la liste dans chapitres/index.json. Le prof n'y touche jamais.
   Les fichiers ajoutés depuis l'espace professeur viennent en plus de api/content (stockage Vercel Blob). */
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
    try { return (await getJSON(BASE + "index.json")).chapters || []; } catch { return []; }
  }
  // Fichiers du prof : chaque fichier a sa propre adresse (url).
  // Le réseau de Vercel garde la liste quelques secondes. Juste après un changement du prof, on demande
  // une adresse neuve (?fresh=) pour voir tout de suite ce qu'il vient de faire, même après Ctrl+F5.
  const STAMP = "bt-content-stamp";
  function teacherUrl() {
    let s = 0;
    try { s = +localStorage.getItem(STAMP) || 0; } catch {}
    return s && Date.now() - s < 15 * 60 * 1000 ? "api/content?fresh=" + s : "api/content";
  }
  async function fromTeacher() {
    try { return (await getJSON(teacherUrl())).chapters || []; } catch { return []; }
  }
  // Fusionne les deux listes : même dossier = même chapitre ; même nom de fichier = celui du prof gagne.
  function merge(a, b) {
    const map = new Map(a.map(c => [c.folder, { ...c, files: [...c.files] }]));
    for (const c of b) {
      const cur = map.get(c.folder) || { folder: c.folder, files: [] };
      if (c.title) cur.title = c.title;
      if (c.icon) cur.icon = c.icon;
      if (c.hidden) { map.delete(c.folder); continue; }
      for (const f of c.files) {
        const i = cur.files.findIndex(x => x.name === f.name);
        if (i >= 0) cur.files[i] = f; else cur.files.push(f);
      }
      map.set(c.folder, cur);
    }
    return [...map.values()].sort((x, y) => sortFr(x.folder, y.folder));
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
        const [mine, teacher] = await Promise.all([fromManifest(), fromTeacher()]);
        const raw = merge(mine, teacher);
        const out = [];
        for (const c of raw) {
          const title = c.title, icon = c.icon;
          out.push({
            folder: c.folder,
            title: title || folderTitle(c.folder),
            icon: icon || "",
            files: c.files.map(f => {
              const mf = f;
              return {
                name: f.name,
                path: f.url || path(c.folder, f.name),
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

    // Oublie la liste (après un envoi du prof) pour la relire au prochain affichage.
    refresh() { chaptersPromise = null; fileCache.clear(); },
    // Le prof vient de changer quelque chose : relire la liste sans passer par la copie du réseau.
    changed() {
      try { localStorage.setItem(STAMP, String(Date.now())); } catch {}
      Content.refresh();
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
