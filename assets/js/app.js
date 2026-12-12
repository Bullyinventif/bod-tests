/* Bod'Tests : navigation entre les pages et thème clair / sombre.
   Adresses : #/accueil, #/dossier/<chapitre>, #/c/<chapitre>/<fichier>, #/studio, #/importer, #/compte */
(function () {
  const app = document.getElementById("app");
  const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
  let first = true;

  // Icônes statiques de la page (barre latérale, barre du haut).
  document.querySelectorAll("[data-icon]").forEach(el => (el.innerHTML = Icon(el.dataset.icon)));

  // Thème clair / sombre, mémorisé dans le navigateur.
  document.querySelectorAll("[data-theme-switch]").forEach(btn => (btn.onclick = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("bodtests.theme", next); } catch {}
    Fx.elastic(btn);
  }));

  Fx.syncCounters(Store.get());
  Store.onChange(s => Fx.syncCounters(s));

  function parse() {
    const parts = (location.hash.replace(/^#\/?/, "") || "accueil").split("/");
    return { page: parts[0], args: parts.slice(1).map(dec) };
  }

  async function route() {
    const { page, args } = parse();
    // Anciennes adresses « #/accueil/<chapitre> » : on redirige vers la page du dossier.
    if (page === "accueil" && args[0]) { location.replace("#/dossier/" + encodeURIComponent(args[0])); return; }
    Players.stop();

    const nav = { accueil: "accueil", dossier: "accueil", c: "accueil", studio: "studio", s: "studio", importer: "importer", compte: "compte", teacher: "teacher" }[page] || "accueil";
    document.querySelectorAll(".nav a").forEach(a => {
      const on = a.dataset.page === nav;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });

    if (!first) await Fx.pageOut(app);
    first = false;
    app.style.opacity = 0;
    window.scrollTo({ top: 0 });

    const titles = { accueil: "Home", studio: "Studio", importer: "Import", compte: "Account", teacher: "Teacher area" };
    document.title = (titles[nav] ? titles[nav] + " · " : "") + "Bod'Tests";

    switch (page) {
      case "dossier": Pages.folder(app, args[0]); break;
      case "c": Pages.activity(app, args[0], args[1]); break;
      case "s": Pages.studioActivity(app, args[0]); break;
      case "studio": args[0] ? Pages.studio(app, args[0]) : Pages.studioList(app); break;
      case "importer": Pages.importer(app); break;
      case "compte": Pages.account(app); break;
      case "teacher": Pages.teacher(app); break;
      default: Pages.home(app);
    }
    Fx.pageIn(app);
    app.focus({ preventScroll: true });
  }

  window.addEventListener("hashchange", route);
  route();
})();
