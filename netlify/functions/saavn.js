/* =========================================================
   Netlify wrapper around the same proxy.

   Netlify functions use a different signature to Vercel's: an
   `event` object in, and an object with statusCode/headers/body
   out, rather than Node's (req, res). The actual work lives in
   api/saavn.js and is shared, so there is one implementation and
   this file only adapts the calling convention.

   netlify.toml rewrites /api/saavn to here, so the front end does
   not need to know which host it is running on.
   ========================================================= */

"use strict";

const saavn = require("../../api/saavn.js");

exports.handler = async function(event){
  const p = event.queryStringParameters || {};
  const q  = p.q;
  const id = p.id;
  const n  = Math.min(10, Math.max(1, Number(p.n) || 5));

  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    /* Stream URLs are time-limited on the CDN, so keep this short. */
    "Cache-Control": "public, max-age=300"
  };

  if(event.httpMethod === "OPTIONS") return { statusCode:204, headers, body:"" };

  if(!q && !id){
    return {
      statusCode:400, headers,
      body:JSON.stringify({ error:"Pass ?q=<search> or ?id=<songId>" })
    };
  }

  try{
    const results = id ? await saavn.byId(id) : await saavn.search(q, n);
    return {
      statusCode:200, headers,
      body:JSON.stringify({ query:q || null, id:id || null, count:results.length, results })
    };
  }catch(err){
    return {
      statusCode:502, headers,
      body:JSON.stringify({ error:"Upstream failed", detail:String(err.message || err) })
    };
  }
};
