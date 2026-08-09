/* =========================================================
   JIOSAAVN SOURCE
   Resolves a tape's song list through /api/saavn, then plays the
   returned stream in a real <audio> element.

   The important part: the CDN sends Access-Control-Allow-Origin:*,
   and the element is marked crossorigin="anonymous", so the audio
   can be routed through the Web Audio chain without tainting it.
   That means the tone knob genuinely filters the song, the hiss and
   flutter sit on top of it, and the level lamps show a real reading
   rather than a decorative one. None of that is possible with a
   YouTube iframe. There are also no adverts.

   Mirrors the interface of js/youtube.js so app.js can drive either.
   ========================================================= */

window.NST = window.NST || {};

NST.saavn = (function(){
  "use strict";

  var el = null;             /* the audio element */
  var listeners = {};
  var queue = [];            /* resolved tracks for the loaded tape */
  var index = 0;
  var currentTape = null;
  var loadToken = 0;         /* guards against a slow load landing late */
  var lastError = "";

  /* ----------------------------- events ------------------------- */
  function on(name, fn){ (listeners[name] = listeners[name] || []).push(fn); }
  function emit(name, payload){
    (listeners[name] || []).forEach(function(fn){
      try{ fn(payload); }catch(e){}
    });
  }

  /* ---------------------------- element ------------------------- */
  function ensureEl(){
    if(el) return el;
    el = document.createElement("audio");
    /* Must be set before any src is assigned, or the stream is tainted
       and the Web Audio graph outputs silence. */
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    el.setAttribute("playsinline", "");

    el.addEventListener("playing", function(){
      emit("message", "");          /* clear any lingering "Buffering…" */
      emit("state", { playing:true });
    });
    el.addEventListener("canplay", function(){ emit("message", ""); });
    el.addEventListener("pause",   function(){ emit("state", { playing:false }); });
    el.addEventListener("waiting", function(){ emit("message", "Buffering…"); });
    el.addEventListener("timeupdate", function(){
      emit("progress", { at:el.currentTime || 0, duration:el.duration || 0 });
    });
    el.addEventListener("loadedmetadata", function(){
      emit("progress", { at:0, duration:el.duration || 0 });
    });
    el.addEventListener("ended", function(){ next(true); });
    el.addEventListener("error", function(){
      lastError = "Stream failed";
      emit("error", { tape:currentTape, track:queue[index] });
    });

    document.body.appendChild(el);
    /* Route into the tape chain so tone, hiss and metering apply. */
    NST.audio.ensure();
    NST.audio.attachMedia(el);
    return el;
  }

  /* --------------------------- resolving ------------------------
     A tape lists exact JioSaavn song ids, which is the reliable way:
     search strings drift and happily return Jhankar Beats remixes,
     lo-fi covers, karaoke tracks or dialogue reels instead of the
     original. `queries` is still honoured as a fallback. */
  function songList(tape){
    if(!tape || !tape.saavn) return [];
    var s = tape.saavn;
    if(s.songIds && s.songIds.length) return s.songIds.map(function(id){ return { id:id }; });
    if(s.queries && s.queries.length) return s.queries.map(function(q){ return { q:q }; });
    return [];
  }
  function hasSource(tape){ return songList(tape).length > 0; }
  function canStep(tape){ return songList(tape).length > 1; }

  function resolve(item){
    var url = item.id
      ? "/api/saavn?id=" + encodeURIComponent(item.id)
      : "/api/saavn?q=" + encodeURIComponent(item.q) + "&n=1";
    return fetch(url)
      .then(function(r){
        if(!r.ok) throw new Error("proxy " + r.status);
        return r.json();
      })
      .then(function(d){
        var t = d && d.results && d.results[0];
        if(!t) throw new Error("no match");
        return t;
      });
  }

  /* Resolve the first song before anything else so playback can start,
     then fill in the rest quietly in the background. */
  function load(tape){
    currentTape = tape;
    queue = [];
    index = 0;
    lastError = "";
    var token = ++loadToken;

    if(!hasSource(tape)){
      emit("nosource", tape);
      return Promise.resolve(false);
    }

    ensureEl();
    emit("message", "Loading side A…");

    var items = songList(tape);

    return resolve(items[0]).then(function(first){
      if(token !== loadToken) return false;
      queue = [first];
      emit("track", { track:first, index:0, total:items.length });
      cue(0);

      /* The rest fill in behind the first track, so playback starts
         immediately instead of waiting on the whole side. */
      if(items.length > 1){
        Promise.all(items.slice(1).map(function(it){
          return resolve(it).catch(function(){ return null; });
        })).then(function(rest){
          if(token !== loadToken) return;
          queue = [first].concat(rest.filter(Boolean));
          emit("queue", { total:queue.length, index:index });
        });
      }
      return true;
    }).catch(function(err){
      if(token !== loadToken) return false;
      lastError = String(err.message || err);
      emit("error", { tape:tape, detail:lastError });
      return false;
    });
  }

  /* --------------------------- transport ------------------------ */
  function cue(i){
    if(!queue.length) return;
    index = (i + queue.length) % queue.length;
    var t = queue[index];
    ensureEl();
    if(el.src !== t.url) el.src = t.url;
    emit("track", { track:t, index:index, total:queue.length });
    emit("message", "");
  }

  function play(){
    if(!queue.length) return;
    ensureEl();
    NST.audio.ensure();
    var p = el.play();
    if(p && p.catch) p.catch(function(){ emit("message", "Tap the deck to allow audio"); });
  }
  function pause(){ if(el) el.pause(); }
  function toggle(){ isPlaying() ? pause() : play(); }
  function stop(){
    if(!el) return;
    el.pause();
    try{ el.currentTime = 0; }catch(e){}
    emit("progress", { at:0, duration:el.duration || 0 });
  }
  function isPlaying(){ return !!(el && !el.paused && !el.ended && el.readyState > 2); }

  function next(auto){
    if(!queue.length) return;
    /* At the end of the last track, stop rather than looping forever. */
    if(auto && index === queue.length - 1){
      emit("state", { playing:false });
      emit("ended", currentTape);
      return;
    }
    var wasPlaying = isPlaying() || auto;
    cue(index + 1);
    if(wasPlaying) play();
  }
  function prev(){
    if(!queue.length) return;
    /* Restart the track first, the way a real deck's rewind behaves. */
    if(el && el.currentTime > 3){ el.currentTime = 0; return; }
    var wasPlaying = isPlaying();
    cue(index - 1);
    if(wasPlaying) play();
  }

  /* ----------------------------- seeking ------------------------ */
  function seekBy(sec){
    if(!el || !isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(el.duration - 0.3, (el.currentTime || 0) + sec));
  }
  function seekToFraction(f){
    if(!el || !isFinite(el.duration) || !el.duration) return;
    el.currentTime = Math.max(0, Math.min(el.duration - 0.3, f * el.duration));
  }
  function duration(){ return el && isFinite(el.duration) ? el.duration : 0; }
  function position(){ return el ? (el.currentTime || 0) : 0; }
  function track(){ return queue[index] || null; }
  function trackCount(){ return queue.length; }
  function trackIndex(){ return index; }
  function atLast(){ return queue.length > 0 && index >= queue.length - 1; }
  function atFirst(){ return index === 0; }

  return {
    hasSource:hasSource, canStep:canStep,
    load:load, cue:cue,
    play:play, pause:pause, toggle:toggle, stop:stop,
    next:next, prev:prev,
    seekBy:seekBy, seekToFraction:seekToFraction,
    duration:duration, position:position,
    isPlaying:isPlaying, track:track,
    trackCount:trackCount, trackIndex:trackIndex,
    atLast:atLast, atFirst:atFirst,
    on:on
  };
})();
