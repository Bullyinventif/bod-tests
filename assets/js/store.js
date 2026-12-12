/* Bod'Tests : progression de l'élève, sauvegardée dans le navigateur (localStorage).
   Le professeur ne voit rien : rien n'est envoyé sur Internet. */
(function () {
  const KEY = "bodtests.v1";
  const DEFAULT = () => ({
    pseudo: "",
    bolts: 0,
    glasses: 0,
    done: {},      // clé d'activité -> { type, title, count, best, glassesEarned, date }
    studio: [],    // artefacts créés dans le Studio
    imported: []   // ids des artefacts du Studio rangés dans « Importés »
  });

  // Barème des récompenses (facile à modifier).
  const REWARDS = {
    bolts: { quiz: 10, flashcards: 5, lesson: 5 },
    streakSize: 5,          // bonnes réponses d'affilée pour la série parfaite
    streakBolts: 5,
    streakGlasses: 1
  };

  function load() {
    try { return Object.assign(DEFAULT(), JSON.parse(localStorage.getItem(KEY)) || {}); }
    catch { return DEFAULT(); }
  }
  let state = load();
  const listeners = new Set();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    listeners.forEach(fn => fn(state));
  }

  const Store = {
    REWARDS,
    get: () => state,
    onChange: fn => listeners.add(fn),
    setPseudo(p) { state.pseudo = String(p || "").trim().slice(0, 30); save(); },
    add(bolts, glasses) {
      state.bolts += bolts || 0;
      state.glasses += glasses || 0;
      save();
    },
    /* Enregistre une activité terminée et renvoie les récompenses gagnées.
       - Éclairs : à chaque fois que l'activité est terminée.
       - Lunettes (quiz) : 1 si 18/20 ou plus, 1 de plus si 20/20, au maximum 2 par quiz
         (on ne peut pas les regagner en refaisant le même quiz). */
    complete(key, info) {
      const prev = state.done[key] || { count: 0, best: null, glassesEarned: 0 };
      const bolts = REWARDS.bolts[info.type] || 5;
      let glasses = 0;
      if (info.type === "quiz" && typeof info.score20 === "number") {
        const target = info.score20 >= 20 ? 2 : info.score20 >= 18 ? 1 : 0;
        glasses = Math.max(0, target - (prev.glassesEarned || 0));
      }
      state.bolts += bolts;
      state.glasses += glasses;
      state.done[key] = {
        type: info.type,
        title: info.title,
        count: prev.count + 1,
        best: typeof info.score20 === "number" ? Math.max(prev.best ?? 0, info.score20) : prev.best,
        glassesEarned: (prev.glassesEarned || 0) + glasses,
        date: new Date().toISOString()
      };
      save();
      return { bolts, glasses };
    },
    isDone: key => !!state.done[key],
    doneInfo: key => state.done[key],

    // Studio
    saveArtifact(a) {
      const i = state.studio.findIndex(x => x.id === a.id);
      a.updated = new Date().toISOString();
      if (i >= 0) state.studio[i] = a; else state.studio.unshift(a);
      save();
    },
    deleteArtifact(id) {
      state.studio = state.studio.filter(x => x.id !== id);
      state.imported = state.imported.filter(x => x !== id);
      save();
    },
    artifact: id => state.studio.find(x => x.id === id),
    setImported(id, yes) {
      state.imported = state.imported.filter(x => x !== id);
      if (yes) state.imported.push(id);
      save();
    },
    isImported: id => state.imported.includes(id),

    // Réinitialise la progression. Les créations du Studio sont gardées, sauf si everything = true.
    reset(everything) {
      const keep = everything ? {} : { studio: state.studio, imported: state.imported, pseudo: state.pseudo };
      state = Object.assign(DEFAULT(), keep);
      save();
    }
  };

  window.Store = Store;
})();
