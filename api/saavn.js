/* =========================================================
   /api/saavn
   A thin server-side proxy for JioSaavn.

   Why this exists at all: JioSaavn's endpoint sends no CORS
   headers, so the browser cannot call it directly. The audio CDN
   it points at, however, does send Access-Control-Allow-Origin:*,
   so once we have a stream URL the browser can fetch and, more
   importantly, run it through Web Audio. That is the whole point
   of preferring this over a YouTube iframe: real audio means the
   tone knob, the hiss and the level lamps act on the actual song,
   and there are no adverts.

   No third-party API, no API key, no npm dependencies.
   ========================================================= */

"use strict";

const { desDecryptECB } = require("./_des.js");

const DES_KEY = Buffer.from("38346591", "utf8");
const API = "https://www.jiosaavn.com/api.php";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
           "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/* JioSaavn pads with PKCS#5, so the last byte says how much to drop. */
function stripPkcs5(buf){
  if(!buf.length) return buf;
  const pad = buf[buf.length - 1];
  if(pad > 0 && pad <= 8 && pad <= buf.length){
    let ok = true;
    for(let i = buf.length - pad; i < buf.length; i++) if(buf[i] !== pad) ok = false;
    if(ok) return buf.subarray(0, buf.length - pad);
  }
  /* Older payloads are NUL padded instead. */
  let end = buf.length;
  while(end > 0 && buf[end - 1] === 0) end--;
  return buf.subarray(0, end);
}

function decryptUrl(encrypted){
  if(!encrypted) return null;
  try{
    const out = desDecryptECB(DES_KEY, Buffer.from(encrypted, "base64"));
    const url = stripPkcs5(out).toString("utf8");
    return /^https?:\/\//.test(url) ? url : null;
  }catch(e){
    return null;
  }
}

/* The decrypted URL is the 96kbps file. The same path serves 320
   when the track is flagged for it. */
function atQuality(url, has320){
  if(!url) return null;
  const https = url.replace(/^http:/, "https:");
  return has320 ? https.replace(/_96\.mp4$/, "_320.mp4") : https;
}

const entities = { "&quot;":'"', "&amp;":"&", "&#039;":"'", "&apos;":"'", "&lt;":"<", "&gt;":">" };
const clean = s => String(s || "").replace(/&quot;|&amp;|&#039;|&apos;|&lt;|&gt;/g, m => entities[m]).trim();

/* Prefer a large square image; the API hands back a 150x150 by default. */
const bigImage = s => String(s || "").replace(/150x150/, "500x500");

function shape(song){
  const mi = song.more_info || {};
  const has320 = String(mi["320kbps"]) === "true";
  const raw = decryptUrl(mi.encrypted_media_url);
  const url = atQuality(raw, has320);
  if(!url) return null;

  let artists = "";
  const map = mi.artistMap || {};
  const list = map.primary_artists || map.artists || [];
  if(Array.isArray(list) && list.length) artists = list.map(a => clean(a.name)).join(", ");

  return {
    id:song.id,
    title:clean(song.title),
    subtitle:clean(song.subtitle),
    artists:artists || clean(song.subtitle),
    album:clean(mi.album),
    year:song.year || null,
    duration:Number(mi.duration) || 0,
    image:bigImage(song.image),
    quality:has320 ? "320kbps" : "96kbps",
    url:url,
    permalink:song.perma_url || null
  };
}

async function callApi(params){
  const qs = new URLSearchParams(Object.assign({
    _format:"json", _marker:"0", api_version:"4", ctx:"web6dot0"
  }, params));

  const res = await fetch(`${API}?${qs}`, {
    headers:{ "User-Agent":UA, "Accept":"application/json,*/*" }
  });
  if(!res.ok) throw new Error(`JioSaavn responded ${res.status}`);

  const text = await res.text();
  /* Some responses arrive with junk before the JSON body. */
  try{ return JSON.parse(text); }
  catch(e){
    const at = text.indexOf("{");
    if(at > -1) return JSON.parse(text.slice(at));
    throw new Error("Unparseable response from JioSaavn");
  }
}

async function search(query, n){
  const data = await callApi({ __call:"search.getResults", q:query, n:String(n || 5), p:"1" });
  const results = Array.isArray(data.results) ? data.results : [];
  return results.map(shape).filter(Boolean);
}

async function byId(id){
  const data = await callApi({ __call:"song.getDetails", pids:id });
  const song = data[id] || (data.songs && data.songs[0]);
  const out = song ? shape(song) : null;
  return out ? [out] : [];
}

/* --------------------------- handler --------------------------- */
module.exports = async function handler(req, res){
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const q  = url.searchParams.get("q");
  const id = url.searchParams.get("id");
  const n  = Math.min(10, Math.max(1, Number(url.searchParams.get("n")) || 5));

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  /* Stream URLs are time-limited on the CDN, so keep this short. */
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");

  if(req.method === "OPTIONS"){ res.statusCode = 204; return res.end(); }

  if(!q && !id){
    res.statusCode = 400;
    return res.end(JSON.stringify({ error:"Pass ?q=<search> or ?id=<songId>" }));
  }

  try{
    const results = id ? await byId(id) : await search(q, n);
    res.statusCode = 200;
    res.end(JSON.stringify({ query:q || null, id:id || null, count:results.length, results }));
  }catch(err){
    res.statusCode = 502;
    res.end(JSON.stringify({ error:"Upstream failed", detail:String(err.message || err) }));
  }
};

/* Exported for the local dev server and for testing. */
module.exports.search = search;
module.exports.byId = byId;
module.exports.decryptUrl = decryptUrl;
