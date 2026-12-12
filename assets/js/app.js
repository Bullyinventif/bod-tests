/* Bod'Tests : navigation entre les pages (#/accueil, #/studio, #/importer, #/compte). */
(function () {
  const app = document.getElementById("app");
  const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
  let current = "";
  let first = true;
  let homeCtl = null; // permet d'ouvrir un autre dossier sans recharger l'accueil

  Fx.syncCounters(Store.get());
  Store.onChange(s => Fx.syncCounters(s));

  function parse() {
    const parts = (location.hash.replace(/^#\/?/, "") || "accueil").split("/");
    return { page: parts[0], args: parts.slice(1).map(dec) };
  }

  async function route() {
    const { page, args } = parse();
    // Sur l'accueil, ouvrir un autre dossier ne recharge pas toute la page.
    const key = page + "/" + args.join("/");
    if (key === current) return;
    const stayHome = page === "accueil" && current.startsWith("accueil/") && homeCtl;
    current = key;
    if (stayHome) { homeCtl.open(args[0]); return; }
    homeCtl = null;
    Players.stop();

    const nav = { accueil: "accueil", c: "accueil", studio: "studio", s: "studio", importer: "importer", compte: "compte" }[page] || "accueil";
    document.querySelectorAll(".nav a").forEach(a => a.classList.toggle("active", a.dataset.page === nav));

    if (!first) await Fx.pageOut(app);
    first = false;
    app.style.opacity = 0;
    window.scrollTo({ top: 0 });

    const titles = { accueil: "Accueil", studio: "Studio", importer: "Importer", compte: "Compte" };
    document.title = (titles[nav] ? titles[nav] + " · " : "") + "Bod'Tests";

    switch (page) {
      case "c": Pages.activity(app, args[0], args[1]); break;
      case "s": Pages.studioActivity(app, args[0]); break;
      case "studio": args[0] ? Pages.studio(app, args[0]) : Pages.studioList(app); break;
      case "importer": Pages.importer(app); break;
      case "compte": Pages.account(app); break;
      default: Pages.home(app, args[0]).then(ctl => { if (current.startsWith("accueil/")) homeCtl = ctl; });
    }
    Fx.pageIn(app);
    app.focus({ preventScroll: true });
  }

  window.addEventListener("hashchange", route);
  route();
})();
