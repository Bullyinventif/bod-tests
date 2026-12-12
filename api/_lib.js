/* Bod'Tests : outils partagés par les fonctions serveur (fichier ignoré par Vercel comme route,
   car il commence par « _ »). Les fichiers ajoutés par le prof sont rangés dans Vercel Blob,
   sous « chapitres/<chapitre>/<fichier> ». Les réglages des chapitres et l'historique sont
   dans « bodtests/chapters/ » et « bodtests/history/ » (un fichier par enregistrement). */
const { list, head, put, del, BlobNotFoundError } = require("@vercel/blob");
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

// Petits fichiers JSON (réglages, historique). Le réseau de Vercel Blob peut garder une ancienne copie
// d'un fichier réécrit pendant environ une minute : relire cette copie puis la réenregistrer ferait
// revenir des chapitres supprimés. Donc chaque enregistrement est un NOUVEAU fichier
// (« bodtests/chapters/<date>.json ») qu'on ne réécrit jamais ; on lit le plus récent grâce à list(),
// qui répond toujours à jour. On garde les 5 derniers, les plus vieux sont effacés.
const KEEP = 5;
const versionDir = pathname => pathname.replace(/\.json$/, "") + "/";
async function versions(pathname) {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix: versionDir(pathname), cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => a.pathname < b.pathname ? -1 : 1);
}
async function fetchJson(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error("blob read " + r.status);
  return r.json();
}
// Une erreur de lecture est remontée (et l'action est refusée) au lieu de repartir d'un fichier vide.
async function readJson(pathname, fallback) {
  const v = await versions(pathname);
  if (v.length) return fetchJson(v[v.length - 1].url);
  // Ancien format : un seul fichier réécrit à chaque fois.
  let meta;
  try { meta = await head(pathname); }
  catch (e) { if (e instanceof BlobNotFoundError) return fallback; throw e; }
  return fetchJson(meta.url + "?v=" + Date.now());
}
async function writeJson(pathname, data) {
  const name = versionDir(pathname) + String(Date.now()).padStart(15, "0") + "-" + Math.random().toString(36).slice(2, 8) + ".json";
  await put(name, JSON.stringify(data), {
    access: "public", addRandomSuffix: false,
    contentType: "application/json; charset=utf-8"
  });
  try {
    const v = await versions(pathname);
    const old = v.slice(0, Math.max(0, v.length - KEEP)).map(b => b.url);
    if (old.length) await del(old);
  } catch {}
}

// Ce que le site affichera pour un .json : type, titre, description (même lecture que côté élève).
function describeJson(text) {
  const d = normalize(parse(text));
  const n = d.type === "quiz" ? d.questions.length : d.type === "flashcards" ? d.cards.length : (d.sections ? d.sections.length : (d.markdown || "").length);
  if (!n) throw new Error("empty");
  return { type: d.type, title: d.title || "", description: d.description || "", count: n };
}

module.exports = { PREFIX, EXT, SETTINGS, HISTORY, allBlobs, readJson, writeJson, describeJson };
