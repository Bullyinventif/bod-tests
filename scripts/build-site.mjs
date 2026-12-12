#!/usr/bin/env node
// Bod'Tests : prépare le site pour Vercel (lancé automatiquement à chaque mise en ligne).
// 1. recrée chapitres/index.json (la liste des chapitres et des fichiers) ;
// 2. copie le site dans public/, le dossier que Vercel met en ligne.
import { cpSync, rmSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
await import("./build-manifest.mjs");
const OUT = join(ROOT, "public");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const item of ["index.html", "assets", "chapitres"]) cpSync(join(ROOT, item), join(OUT, item), { recursive: true });
console.log("✅ Site prêt dans public/");
