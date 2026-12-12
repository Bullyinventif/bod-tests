/* Bod'Tests : outils partagés par les fonctions serveur (fichier ignoré par Vercel comme route,
   car il commence par « _ »). Les fichiers ajoutés par le prof sont rangés dans Vercel Blob,
   sous « chapitres/<chapitre>/<fichier> ». */
const { list } = require("@vercel/blob");
const { parse, normalize } = require("../assets/js/normalize.js");

const PREFIX = "chapitres/";
const EXT = /\.(json|md|txt|html?|pdf)$/i;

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

// Ce que le site affichera pour un .json : type, titre, description (même lecture que côté élève).
function describeJson(text) {
  const d = normalize(parse(text));
  const n = d.type === "quiz" ? d.questions.length : d.type === "flashcards" ? d.cards.length : (d.sections ? d.sections.length : (d.markdown || "").length);
  if (!n) throw new Error("empty");
  return { type: d.type, title: d.title || "", description: d.description || "" };
}

module.exports = { PREFIX, EXT, allBlobs, describeJson };
