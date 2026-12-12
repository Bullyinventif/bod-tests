#!/usr/bin/env node
// Bod'Tests : génère chapitres/index.json, la liste des chapitres et de leurs fichiers.
// Le prof n'a jamais besoin de lancer ce script : Vercel le fait tout seul à chaque mise en ligne.
// Usage manuel (facultatif) : node scripts/build-manifest.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, extname, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const { parse, normalize } = createRequire(import.meta.url)("../assets/js/normalize.js");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "chapitres");
const EXT = new Set([".json", ".md", ".txt", ".html", ".htm", ".pdf"]);

// Même logique que le site (assets/js/content.js) pour deviner le type d'un fichier.
function guessType(name) {
  const n = name.toLowerCase();
  if (/flash|carte|card/.test(n)) return "flashcards";
  if (/quiz|test|exo|exercice|qcm/.test(n)) return "quiz";
  return "lesson";
}

const chapters = [];
for (const folder of readdirSync(DIR).sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))) {
  const full = join(DIR, folder);
  if (!statSync(full).isDirectory() || folder.startsWith(".") || folder.startsWith("_")) continue;
  let meta = {};
  try { meta = JSON.parse(readFileSync(join(full, "_dossier.json"), "utf8")); } catch {}
  const files = [];
  for (const file of readdirSync(full).sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))) {
    const ext = extname(file).toLowerCase();
    if (!EXT.has(ext) || file.startsWith("_") || file.startsWith(".")) continue;
    const entry = { name: file, type: guessType(file) };
    if (ext === ".json") {
      try {
        const data = normalize(parse(readFileSync(join(full, file), "utf8")), entry.type);
        entry.type = data.type;
        if (data.title) entry.title = data.title;
        if (data.description) entry.description = String(data.description).slice(0, 160);
      } catch (e) {
        console.warn(`⚠️  ${folder}/${file} n'est pas un JSON valide : ${e.message}`);
      }
    } else if (ext === ".md" || ext === ".txt") {
      entry.type = "lesson";
      const first = readFileSync(join(full, file), "utf8").match(/^#\s+(.+)$/m);
      if (first) entry.title = first[1].trim();
      const para = readFileSync(join(full, file), "utf8").split(/\n\s*\n/).map(x => x.trim()).find(x => x && !/^[#>\-*]/.test(x));
      if (para) entry.description = para.replace(/[*_`]/g, "").slice(0, 160);
    }
    files.push(entry);
  }
  const title = meta.titre || meta.title, icon = meta.icone || meta.icon;
  chapters.push({ folder, ...(title && { title }), ...(icon && { icon }), files });
}

const out = { generated: "auto", chapters };
writeFileSync(join(DIR, "index.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`✅ chapitres/index.json : ${chapters.length} chapitres, ${chapters.reduce((s, c) => s + c.files.length, 0)} fichiers`);
