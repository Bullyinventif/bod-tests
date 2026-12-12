/* Bod'Tests : outils partagés par les fonctions serveur (fichier ignoré par Vercel comme route,
   car il commence par « _ »). Les fichiers ajoutés par le prof sont rangés dans Vercel Blob,
   sous « chapitres/<chapitre>/<fichier> ». Les réglages des chapitres et l'historique sont
   dans « bodtests/chapters.json » et « bodtests/history.json ». */
const { list, head, put } = require("@vercel/blob");
const { parse, normalize } = require("../assets/js/normalize.js");

const PREFIX = "chapitres/";
const EXT = /\.(json|md|txt|html?|pdf)$/i;
const SETTINGS = "bodtests/chapters.json";
const HISTORY = "bodtests/history.json";

// Tous les fichiers du prof (pagination comprise).
async function allBlobs() {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out
    .map(b => {
      const rest = b.pathname.slice(PREFIX.length).split("/");
      if (rest.length !== 2 || !rest[0] || !EXT.test(rest[1])) return null;
      return { chapter: rest[0], name: rest[1], url: b.url, pathname: b.pathname, size: b.size, uploadedAt: b.uploadedAt };
    })
    .filter(Boolean);
}

// Petit fichier JSON rangé dans Blob (réglages, historique). Lu sans passer par le cache.
async function readJson(pathname, fallback) {
  try {
    const meta = await head(pathname);
    const r = await fetch(meta.url + "?v=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return fallback;
    return await r.json();
  } catch {
    return fallback;
  }
}
async function writeJson(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: "public", addRandomSuffix: false, allowOverwrite: true,
    contentType: "application/json; charset=utf-8", cacheControlMaxAge: 60
  });
}

// Ce que le site affichera pour un .json : type, titre, description (même lecture que côté élève).
function describeJson(text) {
  const d = normalize(parse(text));
  const n = d.type === "quiz" ? d.questions.length : d.type === "flashcards" ? d.cards.length : (d.sections ? d.sections.length : (d.markdown || "").length);
  if (!n) throw new Error("empty");
  return { type: d.type, title: d.title || "", description: d.description || "", count: n };
}

module.exports = { PREFIX, EXT, SETTINGS, HISTORY, allBlobs, readJson, writeJson, describeJson };
