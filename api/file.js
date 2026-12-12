/* Bod'Tests : sert un fichier du prof (rangé dans Vercel Blob) depuis l'adresse du site.
   Les pages .html sont servies « en bac à sable » (Content-Security-Policy: sandbox) :
   elles peuvent lancer leurs scripts, mais ne peuvent ni lire la progression des élèves
   (localStorage) ni parler à l'espace professeur. */
const { head } = require("@vercel/blob");
const { PREFIX, EXT } = require("./_lib.js");

const SANDBOX = "sandbox allow-scripts allow-forms allow-popups allow-modals";

// Petit bouton « Full screen » ajouté en bas à droite de chaque page HTML du prof.
const FS_BUTTON = `
<div id="bodtests-fs" style="position:fixed;right:16px;bottom:16px;z-index:2147483647;font:700 15px/1 system-ui,sans-serif">
<button type="button" style="all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;padding:11px 16px;border-radius:999px;background:#13285a;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25)">
<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h7v2H5v5H3zm11 0h7v7h-2V5h-5zM3 14h2v5h5v2H3zm16 0h2v7h-7v-2h5z"/></svg>
<span>Full screen</span></button></div>
<script>(function(){var w=document.getElementById("bodtests-fs"),b=w.querySelector("button"),t=b.querySelector("span");
var inFrame=true;try{inFrame=window.self!==window.top;}catch(e){}
if(inFrame||!document.documentElement.requestFullscreen){w.remove();return;}
b.onclick=function(){document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(function(){});};
document.addEventListener("fullscreenchange",function(){t.textContent=document.fullscreenElement?"Exit full screen":"Full screen";});})();</script>
`;
function withFullscreenButton(html) {
  return /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, FS_BUTTON + "</body>") : html + FS_BUTTON;
}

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
    let bytes = Buffer.from(await r.arrayBuffer());
    const type = meta.contentType || "application/octet-stream";
    res.setHeader("Content-Type", type);
    if (/html/i.test(type) || /\.html?$/i.test(p)) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Security-Policy", SANDBOX);
      bytes = Buffer.from(withFullscreenButton(bytes.toString("utf8")), "utf8");
    }
    // ?v= change à chaque nouvel envoi : la copie gardée par Vercel peut durer longtemps.
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=86400");
    return res.status(200).send(bytes);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ error: "File not found." });
  }
};
