/* Bod'Tests : espace professeur (fonction serveur Vercel).
   Le professeur envoie un fichier depuis le site ; cette fonction le range dans Vercel Blob,
   sous chapitres/<chapitre>/<fichier>. Le site l'affiche aussitôt (via api/content.js).
   Le mot de passe et la clé de stockage restent sur le serveur, jamais dans le navigateur.

   Variables d'environnement (voir DEPLOY.md) :
   - TEACHER_PASSWORD       : le mot de passe du professeur (obligatoire)
   - BLOB_READ_WRITE_TOKEN  : ajoutée toute seule par Vercel quand on relie un stockage Blob au projet */
const crypto = require("node:crypto");
const { put, head, del, BlobNotFoundError } = require("@vercel/blob");
const { PREFIX, EXT, SETTINGS, HISTORY, allBlobs, readJson, writeJson, describeJson } = require("./_lib.js");

const MAX_BYTES = 3 * 1024 * 1024;

// Anti-force brute basique : 8 essais ratés par adresse IP et par quart d'heure.
const failures = new Map();
const WINDOW = 15 * 60 * 1000, MAX_FAILS = 8;
function blocked(ip) {
  const f = failures.get(ip);
  if (!f) return false;
  if (Date.now() - f.start > WINDOW) { failures.delete(ip); return false; }
  return f.count >= MAX_FAILS;
}
function fail(ip) {
  const f = failures.get(ip);
  if (!f || Date.now() - f.start > WINDOW) failures.set(ip, { start: Date.now(), count: 1 });
  else f.count++;
}

function passwordOk(given) {
  const real = process.env.TEACHER_PASSWORD || "";
  if (!real || typeof given !== "string") return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(real).digest();
  return crypto.timingSafeEqual(a, b);
}

// Jeton de session : « expiration.signature ». La signature dépend du mot de passe (HMAC) :
// le navigateur ne garde jamais le mot de passe, et changer le mot de passe sur Vercel annule tous les jetons.
const TOKEN_LIFE = 8 * 60 * 60 * 1000;
const sign = exp => crypto.createHmac("sha256", process.env.TEACHER_PASSWORD || "").update("bodtests-teacher:" + exp).digest("base64url");
const makeToken = () => { const exp = Date.now() + TOKEN_LIFE; return exp + "." + sign(exp); };
function tokenOk(token) {
  if (!process.env.TEACHER_PASSWORD || typeof token !== "string") return false;
  const [exp, sig] = token.split(".");
  if (!/^\d{13}$/.test(exp || "") || !sig || +exp < Date.now() || +exp > Date.now() + TOKEN_LIFE) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(exp));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Noms sûrs : pas de « / », pas de « .. », pas de caractères interdits sous Windows.
function cleanChapter(name) {
  const n = String(name || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!n || /^[._]/.test(n) || n.includes("..")) return null;
  return n;
}
function cleanFile(name) {
  let n = String(name || "").normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, "-").replace(/-+/g, "-").trim().slice(0, 80);
  n = n.replace(/^[._-]+/, "");
  if (!n || n.includes("..") || !EXT.test(n)) return null;
  return n;
}

const CT = { json: "application/json", md: "text/markdown", txt: "text/plain", html: "text/html", htm: "text/html", pdf: "application/pdf" };
const contentType = f => (CT[f.split(".").pop().toLowerCase()] || "application/octet-stream") + (/\.pdf$/i.test(f) ? "" : "; charset=utf-8");

async function exists(pathname) {
  try { await head(pathname); return true; }
  catch (e) { if (e instanceof BlobNotFoundError) return false; throw e; }
}

// Titre lisible d'un fichier, pour l'historique.
function titleOf(file, bytes, detected) {
  const text = /\.(json|md|txt|html?)$/i.test(file) ? bytes.toString("utf8") : "";
  if (detected && detected.title) return detected.title;
  const m = /\.md$/i.test(file) ? text.match(/^#\s+(.+)$/m) : /\.html?$/i.test(file) ? text.match(/<title[^>]*>([^<]{1,120})<\/title>/i) : null;
  return m ? m[1].trim() : "";
}
const kindOf = (file, detected) => detected ? detected.type : /\.(md|txt)$/i.test(file) ? "lesson" : /\.pdf$/i.test(file) ? "pdf" : /\.html?$/i.test(file) ? "page" : "file";

// Historique : les 300 dernières actions, la plus récente en premier.
async function addHistory(entry) {
  try {
    const h = await readJson(HISTORY, []);
    const list = Array.isArray(h) ? h : [];
    list.unshift({ at: new Date().toISOString(), ...entry });
    await writeJson(HISTORY, list.slice(0, 300));
  } catch {}
}

const ICON = /^[a-z0-9-]{1,40}$/;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const configured = !!(process.env.TEACHER_PASSWORD && process.env.BLOB_READ_WRITE_TOKEN);
  if (req.method === "GET") return res.status(200).json({ ok: true, configured });
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!configured) return res.status(503).json({ error: "The teacher area is not set up yet (missing settings on Vercel)." });

  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (blocked(ip)) return res.status(429).json({ error: "Too many wrong passwords. Try again in 15 minutes." });

  let body = req.body || {};
  if (typeof body === "string") { try { body = JSON.parse(body || "{}"); } catch { body = {}; } }
  const byPassword = body.password != null && passwordOk(body.password);
  if (!byPassword && !tokenOk(body.token)) {
    fail(ip);
    return res.status(401).json({ error: body.password != null ? "Wrong password." : "Please log in again." });
  }

  try {
    if (body.action === "login" || body.action === "list") {
      const [blobs, settings] = await Promise.all([allBlobs(), readJson(SETTINGS, {})]);
      const files = blobs.map(f => ({ chapter: f.chapter, name: f.name, size: f.size, uploadedAt: f.uploadedAt }));
      return res.status(200).json({ ok: true, files, settings: settings || {}, ...(body.action === "login" && { token: byPassword ? makeToken() : body.token }) });
    }

    if (body.action === "history") {
      const h = await readJson(HISTORY, []);
      return res.status(200).json({ ok: true, history: Array.isArray(h) ? h : [] });
    }

    // Réglages d'un chapitre : titre affiché et icône. Crée aussi un chapitre vide.
    if (body.action === "chapter") {
      const chapter = cleanChapter(body.chapter);
      if (!chapter) return res.status(400).json({ error: "Please choose a valid chapter name." });
      const title = String(body.title || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
      const icon = ICON.test(String(body.icon || "")) ? String(body.icon) : "";
      const settings = (await readJson(SETTINGS, {})) || {};
      const isNew = !!body.create && !settings[chapter];
      settings[chapter] = { ...(title && { title }), ...(icon && { icon }), ...(body.hidden === true && { hidden: true }) };
      await writeJson(SETTINGS, settings);
      await addHistory({ action: isNew ? "chapter-created" : body.restored ? "chapter-restored" : "chapter-updated", chapter, title, icon });
      return res.status(200).json({ ok: true, chapter, settings });
    }

    if (body.action === "upload") {
      const chapter = cleanChapter(body.chapter);
      const file = cleanFile(body.filename);
      if (!chapter) return res.status(400).json({ error: "Please choose a valid chapter name." });
      if (!file) return res.status(400).json({ error: "File type not supported. Use .json, .md, .txt, .html or .pdf." });
      const bytes = Buffer.from(String(body.content || ""), "base64");
      if (!bytes.length) return res.status(400).json({ error: "The file is empty." });
      if (bytes.length > MAX_BYTES) return res.status(413).json({ error: "The file is too big (3 MB max)." });

      // Un .json doit être un quiz, des flashcards ou une leçon que le site sait lire.
      let detected = null;
      if (/\.json$/i.test(file)) {
        try { detected = describeJson(bytes.toString("utf8")); }
        catch { return res.status(400).json({ error: "This JSON file isn't a quiz, flashcards or lesson the site can read." }); }
      }

      const pathname = `${PREFIX}${chapter}/${file}`;
      const already = await exists(pathname);
      if (already && !body.overwrite) return res.status(409).json({ error: "A file with this name already exists in this chapter.", exists: true });

      await put(pathname, bytes, {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: contentType(file),
        cacheControlMaxAge: 60
      });
      // Un envoi dans un chapitre supprimé le fait réapparaître.
      try {
        const st = (await readJson(SETTINGS, {})) || {};
        if (st[chapter] && st[chapter].hidden) { delete st[chapter].hidden; await writeJson(SETTINGS, st); }
      } catch {}
      await addHistory({
        action: already ? "replaced" : "added", chapter, file, size: bytes.length,
        kind: kindOf(file, detected), title: titleOf(file, bytes, detected),
        ...(detected && detected.count && { count: detected.count }),
        ...(body.source === "studio" && { source: "studio" })
      });
      return res.status(200).json({ ok: true, chapter, file, type: detected && detected.type, updated: already });
    }

    if (body.action === "delete") {
      const chapter = cleanChapter(body.chapter);
      const file = cleanFile(body.filename);
      if (!chapter || !file) return res.status(400).json({ error: "Unknown file." });
      const pathname = `${PREFIX}${chapter}/${file}`;
      if (!(await exists(pathname))) return res.status(404).json({ error: "This file is already gone." });
      await del(pathname);
      await addHistory({ action: "deleted", chapter, file, kind: kindOf(file, null) });
      return res.status(200).json({ ok: true });
    }

    // Supprimer un chapitre : ses fichiers envoyés sont effacés, et le chapitre est caché aux élèves
    // (c'est la seule façon de retirer un chapitre livré avec le site).
    if (body.action === "deleteChapter") {
      const chapter = cleanChapter(body.chapter);
      if (!chapter) return res.status(400).json({ error: "Unknown chapter." });
      const files = (await allBlobs()).filter(f => f.chapter === chapter);
      for (let i = 0; i < files.length; i += 100) await del(files.slice(i, i + 100).map(f => f.pathname));
      const settings = (await readJson(SETTINGS, {})) || {};
      settings[chapter] = { ...(settings[chapter] || {}), hidden: true };
      await writeJson(SETTINGS, settings);
      await addHistory({ action: "chapter-deleted", chapter, title: (settings[chapter] && settings[chapter].title) || "", count: files.length });
      return res.status(200).json({ ok: true, deleted: files.length, settings });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (e) {
    return res.status(502).json({ error: "Could not reach the file storage. Check the Blob store on Vercel." });
  }
};
