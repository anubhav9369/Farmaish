/* =========================================================
   Local dev server.

   The site is static apart from one thing: /api/saavn has to run
   server-side, because JioSaavn sends no CORS headers. Vercel
   picks up anything in /api automatically, but a plain static
   file server cannot, so this stands in locally.

   Run:  node dev-server.js        (then open http://localhost:4173)
   ========================================================= */

"use strict";

const http = require("http");
const fs   = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 4173;
const ROOT = __dirname;

const TYPES = {
  ".html":"text/html; charset=utf-8",
  ".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8",
  ".mjs":"text/javascript; charset=utf-8",
  ".json":"application/json; charset=utf-8",
  ".mp4":"video/mp4",
  ".m4a":"audio/mp4",
  ".mp3":"audio/mpeg",
  ".webm":"video/webm",
  ".svg":"image/svg+xml",
  ".png":"image/png",
  ".jpg":"image/jpeg",
  ".jpeg":"image/jpeg",
  ".webp":"image/webp",
  ".ico":"image/x-icon",
  ".md":"text/markdown; charset=utf-8"
};

const saavn = require("./api/saavn.js");

/* Video needs range requests so the browser can seek and stream. */
function serveFile(req, res, filePath){
  const stat = fs.statSync(filePath);
  const type = TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range;

  if(range){
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end   = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
    if(isNaN(start) || start < 0) start = 0;
    if(isNaN(end) || end >= stat.size) end = stat.size - 1;
    if(start > end){
      res.writeHead(416, { "Content-Range":`bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, {
      "Content-Type":type,
      "Content-Length":end - start + 1,
      "Content-Range":`bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges":"bytes",
      "Cache-Control":"no-cache"
    });
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }

  res.writeHead(200, {
    "Content-Type":type,
    "Content-Length":stat.size,
    "Accept-Ranges":"bytes",
    /* No caching in dev, so edits always show up. */
    "Cache-Control":"no-store"
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  let pathname;
  try{
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  }catch(e){
    res.writeHead(400); return res.end("Bad request");
  }

  if(pathname === "/api/saavn"){
    try{ return await saavn(req, res); }
    catch(err){
      res.writeHead(500, { "Content-Type":"application/json" });
      return res.end(JSON.stringify({ error:String(err.message || err) }));
    }
  }

  if(pathname === "/") pathname = "/index.html";

  /* Keep requests inside the project directory. */
  const filePath = path.join(ROOT, pathname);
  if(!filePath.startsWith(ROOT)){
    res.writeHead(403); return res.end("Forbidden");
  }

  fs.stat(filePath, (err, stat) => {
    if(err || !stat.isFile()){
      res.writeHead(404, { "Content-Type":"text/plain" });
      return res.end("Not found");
    }
    try{ serveFile(req, res, filePath); }
    catch(e){
      res.writeHead(500); res.end("Server error");
    }
  });
});

server.listen(PORT, () => {
  console.log(`फ़रमाइश dev server  →  http://localhost:${PORT}`);
  console.log(`JioSaavn proxy      →  http://localhost:${PORT}/api/saavn?q=pal+pal+dil+ke+paas`);
});
