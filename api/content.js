/* Bod'Tests : liste publique des fichiers ajoutés par le prof depuis l'espace professeur.
   Le site la fusionne avec chapitres/index.json (les fichiers livrés avec le site). */
const { allBlobs, describeJson, readJson, SETTINGS } = require("./_lib.js");

// Petit cache en mémoire : un .json n'est relu que s'il a changé.
const meta = new Map();
async function metaFor(f) {
  if (!/\.(json|html?)$/i.test(f.name)) return {};
  const key = f.url + "|" + f.uploadedAt;
  if (meta.has(key)) return meta.get(key);
  let m = {};
  try {
    const r = await fetch(f.url + "?v=" + encodeURIComponent(String(f.uploadedAt)));
    if (r.ok && /\.json$/i.test(f.name)) m = describeJson(await r.text());
    // Page HTML : on prend son <title> comme titre, et le type d'après le nom du fichier.
    else if (r.ok) {
      const t = (await r.text()).match(/<title[^>]*>([^<]{1,120})<\/title>/i);
      if (t) m = { title: t[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() };
    }
  } catch {}
  meta.set(key, m);
  return m;
}

module.exports = async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ chapters: [] });
  }
  try {
    const [files, settings] = await Promise.all([allBlobs(), readJson(SETTINGS, {})]);
    const byChapter = new Map();
    await Promise.all(files.map(async f => {
      const m = await metaFor(f);
      if (!byChapter.has(f.chapter)) byChapter.set(f.chapter, []);
      // Le site lit le fichier via api/file (même adresse que le site, HTML en bac à sable).
      const url = "api/file?p=" + encodeURIComponent(f.chapter + "/" + f.name) + "&v=" + new Date(f.uploadedAt).getTime();
      byChapter.get(f.chapter).push({ name: f.name, url, ...m });
    }));
    // Réglages du prof (titre affiché, icône) : aussi pour les chapitres livrés avec le site,
    // et pour un chapitre encore vide qu'il vient de créer.
    for (const folder of Object.keys(settings || {})) if (!byChapter.has(folder)) byChapter.set(folder, []);
    const chapters = [...byChapter].map(([folder, list]) => {
      const s = (settings && settings[folder]) || {};
      return { folder, ...(s.title && { title: s.title }), ...(s.icon && { icon: s.icon }), ...(s.hidden && { hidden: true }), files: s.hidden ? [] : list };
    });
    // Le réseau de Vercel garde la réponse 5 s (le site du prof demande une adresse neuve après chaque changement).
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=5, stale-while-revalidate=20");
    return res.status(200).json({ chapters });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ chapters: [], error: "storage" });
  }
};
