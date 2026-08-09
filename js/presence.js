/* =========================================================
   PRESENCE  (optional)
   Anonymous realtime listener count. Stays completely dormant
   unless both Supabase meta tags in index.html are filled in,
   so the site works with no backend at all.

   The publishable key is meant to be public; it only permits
   what your Row Level Security policies allow. Do not put a
   service role key here.
   ========================================================= */

(function(){
  "use strict";

  var el   = document.getElementById("presence");
  var text = document.getElementById("presenceText");
  if(!el || !text) return;

  var url = (document.querySelector('meta[name="supabase-url"]') || {}).content;
  var key = (document.querySelector('meta[name="supabase-publishable-key"]') || {}).content;
  url = (url || "").trim();
  key = (key || "").trim();
  if(!url || !key) return;      /* not configured, stay hidden */

  var DEVICE_KEY = "nostalgia-presence-device";

  function deviceId(){
    var id = null;
    try{ id = localStorage.getItem(DEVICE_KEY); }catch(e){}
    if(!id){
      id = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : "d" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try{ localStorage.setItem(DEVICE_KEY, id); }catch(e){}
    }
    return id;
  }

  (async function(){
    try{
      var mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      var supabase = mod.createClient(url, key, {
        realtime:{ params:{ eventsPerSecond:2 } }
      });

      var id = deviceId();
      var channel = supabase.channel("nostalgia-listeners", {
        config:{ presence:{ key:id } }
      });

      function render(){
        var state = channel.presenceState();
        var n = Object.keys(state || {}).length;
        if(!n) return;
        text.textContent = n === 1
          ? "1 listener vibing right now"
          : n + " listeners vibing right now";
        el.hidden = false;
      }

      channel
        .on("presence", { event:"sync" }, render)
        .on("presence", { event:"join" }, render)
        .on("presence", { event:"leave" }, render)
        .subscribe(async function(status){
          if(status !== "SUBSCRIBED") return;
          await channel.track({ at:new Date().toISOString() });
          render();
        });

      window.addEventListener("pagehide", function(){
        try{ channel.unsubscribe(); }catch(e){}
      });
    }catch(e){
      /* Presence is decoration. If it fails, the deck still works. */
    }
  })();
})();
