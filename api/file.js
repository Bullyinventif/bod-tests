/* Bod'Tests : sert un fichier du prof (rangé dans Vercel Blob) depuis l'adresse du site.
   Les pages .html sont servies « en bac à sable » (Content-Security-Policy: sandbox) :
   elles peuvent lancer leurs scripts, mais ne peuvent ni lire la progression des élèves
   (localStorage) ni parler à l'espace professeur. */
const { head } = require("@vercel/blob");
const { PREFIX, EXT } = require("./_lib.js");

const SANDBOX = "sandbox allow-scripts allow-forms allow-popups allow-modals";

module.exports = async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).json({ error: "Method not allowed" });
  const p = String((req.query && req.query.p) || "");
  const parts = p.split("/");
  if (parts.length !== 2 || parts.some(x => !x || x.includes("..") || /^[._]/.test(x)) || !EXT.test(parts[1])) {
    return res.status(400).json({ error: "Bad file name." });
  }
  try {
    const meta = await head(PREFIX + p);
    const r = await fetch(meta.url + "?v=" + new Date(meta.uploadedAt).getTime());
    if (!r.ok) throw new Error("fetch");
    const bytes = Buffer.from(await r.arrayBuffer());
    const type = meta.contentType || "application/octet-stream";
    res.setHeader("Content-Type", type);
    if (/html/i.test(type) || /\.html?$/i.test(p)) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Security-Policy", SANDBOX);
    }
    // ?v= change à chaque nouvel envoi : la copie gardée par Vercel peut durer longtemps.
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=86400");
    return res.status(200).send(bytes);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ error: "File not found." });
  }
};
