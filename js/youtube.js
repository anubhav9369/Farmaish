/* =========================================================
   YOUTUBE SOURCE
   Same approach the original takes: the catalogue lives on
   YouTube, so the licensing lives there too and no audio is
   hosted here. Accepts either a playlist id or an explicit
   list of video ids; the list is preferred because it makes a
   real tracklist and direct track jumps possible.

   Kept in a visible flat panel rather than inside the 3D box.
   YouTube throttles players that are hidden or heavily
   transformed, and reliable playback is worth more than the
   illusion of the iframe being part of the mechanism.
   ========================================================= */

window.NST = window.NST || {};

NST.yt = (function(){
  "use strict";

  var player   = null;
  var ready    = false;
  var pending  = null;   /* a tape asked for before the API arrived */
  var current  = null;
  var errSkips = 0;
  var poll     = null;
  var listeners = {};

  /* The transport bar itself is owned by app.js, which drives both
     sources. This module only touches the player and its own stage. */
  var mountEl  = document.getElementById("ytPlayer");
  var stageEl  = document.getElementById("ytStage");
  var fbEl     = document.getElementById("ytFallback");
  var msgEl    = document.getElementById("ytMsg");
  var openEl   = document.getElementById("ytOpen");

  /* ----------------------------- events ------------------------- */
  function on(name, fn){
    (listeners[name] = listeners[name] || []).push(fn);
  }
  function emit(name, payload){
    (listeners[name] || []).forEach(function(fn){
      try{ fn(payload); }catch(e){}
    });
  }

  /* ---------------------------- helpers ------------------------- */
  function hasSource(tape){
    if(!tape || !tape.youtube) return false;
    var y = tape.youtube;
    return !!(y.playlistId || (y.videoIds && y.videoIds.length));
  }

  function canStep(tape){
    if(!tape || !tape.youtube) return false;
    var y = tape.youtube;
    return !!(y.playlistId || (y.videoIds && y.videoIds.length > 1));
  }

  function watchUrl(tape){
    if(!tape || !tape.youtube) return "#";
    var y = tape.youtube;
    if(y.playlistId) return "https://www.youtube.com/playlist?list=" + encodeURIComponent(y.playlistId);
    if(y.videoIds && y.videoIds.length) return "https://www.youtube.com/watch?v=" + encodeURIComponent(y.videoIds[0]);
    return "#";
  }

  function fmt(s){
    if(!isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60);
    var r = Math.floor(s % 60);
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function setMsg(text){ if(msgEl) msgEl.textContent = text || ""; }

  /* ----------------------------- API load ----------------------- */
  function loadAPI(){
    if(window.YT && window.YT.Player){ onAPIReady(); return; }
    if(document.getElementById("yt-api")) return;

    var prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function(){
      if(typeof prev === "function"){ try{ prev(); }catch(e){} }
      onAPIReady();
    };

    var s = document.createElement("script");
    s.id  = "yt-api";
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = function(){
      if(fbEl) fbEl.hidden = false;
      setMsg("YouTube could not be reached.");
    };
    document.head.appendChild(s);
  }

  function onAPIReady(){
    if(player) return;
    player = new YT.Player(mountEl, {
      width:200,
      height:200,
      /* origin is only valid over http(s); sending "null" from a
         file:// page makes the API reject the embed. */
      playerVars:(function(){
        var v = {
          autoplay:0, controls:0, disablekb:1, modestbranding:1,
          rel:0, iv_load_policy:3, playsinline:1, fs:0
        };
        if(/^https?:$/.test(location.protocol)) v.origin = location.origin;
        return v;
      })(),
      events:{
        onReady:function(){
          ready = true;
          if(pending){ var t = pending; pending = null; load(t); }
        },
        onStateChange:onState,
        onError:onError
      }
    });
  }

  /* ---------------------------- playback ------------------------ */
  function load(tape){
    current = tape;
    errSkips = 0;

    if(!hasSource(tape)){
      emit("nosource", tape);
      return;
    }

    if(stageEl) stageEl.hidden = false;
    if(openEl) openEl.href = watchUrl(tape);
    setMsg("Loading tape…");

    if(!ready){ pending = tape; loadAPI(); return; }

    var y = tape.youtube;
    try{
      if(y.videoIds && y.videoIds.length){
        player.loadPlaylist({ playlist:y.videoIds, index:y.startIndex || 0, startSeconds:0 });
      }else{
        player.loadPlaylist({
          listType:"playlist",
          list:y.playlistId,
          index:y.startIndex || 0,
          startSeconds:0
        });
      }
    }catch(e){
      setMsg("Could not load this tape.");
      if(fbEl) fbEl.hidden = false;
    }
  }

  function onState(e){
    var s = e.data;
    var playing = (s === YT.PlayerState.PLAYING);

    if(playing){
      errSkips = 0;
      setMsg("");
      if(fbEl) fbEl.hidden = true;
      startPoll();
      refreshMeta();
    }
    if(s === YT.PlayerState.PAUSED)  stopPoll();
    if(s === YT.PlayerState.BUFFERING) setMsg("Buffering…");
    if(s === YT.PlayerState.ENDED){
      stopPoll();
      emit("ended", current);
    }

    emit("state", { playing:playing, raw:s });
  }

  /* Dead or embed-blocked videos are common in long playlists.
     Step past a handful before giving up on the tape. */
  function onError(){
    if(current && canStep(current) && errSkips < 6){
      errSkips++;
      setMsg("Skipping unavailable track…");
      try{ player.nextVideo(); }catch(e){}
      return;
    }
    setMsg("This tape cannot play here.");
    if(fbEl) fbEl.hidden = false;
    emit("error", current);
  }

  function refreshMeta(){
    if(!player || !player.getVideoData) return;
    try{
      var d = player.getVideoData();
      if(d && d.title) emit("meta", { title:d.title, author:d.author || "" });
    }catch(e){}
  }

  function startPoll(){
    if(poll) return;
    poll = setInterval(function(){
      if(!player || !player.getDuration) return;
      var dur = 0, at = 0;
      try{ dur = player.getDuration() || 0; at = player.getCurrentTime() || 0; }catch(e){ return; }
      emit("progress", { at:at, duration:dur });
    }, 500);
  }
  function stopPoll(){
    if(poll){ clearInterval(poll); poll = null; }
  }

  /* --------------------------- transport ------------------------ */
  function play(){ try{ player && player.playVideo(); }catch(e){} }
  function pause(){ try{ player && player.pauseVideo(); }catch(e){} }
  function stop(){
    stopPoll();
    try{ player && player.stopVideo(); }catch(e){}
  }
  function next(){ try{ player && player.nextVideo(); }catch(e){} }
  function prev(){ try{ player && player.previousVideo(); }catch(e){} }
  function seekBy(sec){
    try{
      var at = player.getCurrentTime() || 0;
      player.seekTo(Math.max(0, at + sec), true);
    }catch(e){}
  }
  function isPlaying(){
    try{ return player && player.getPlayerState() === YT.PlayerState.PLAYING; }
    catch(e){ return false; }
  }

  /* True when the last video of the list has finished, so the caller can
     move on to the next tape instead of stopping. */
  function atEnd(){
    try{
      var list = player.getPlaylist();
      if(!list || !list.length) return true;
      return player.getPlaylistIndex() >= list.length - 1;
    }catch(e){ return true; }
  }
  function toggle(){ isPlaying() ? pause() : play(); }
  function hide(){ if(stageEl) stageEl.hidden = true; }

  /* No button wiring here on purpose: app.js owns the transport bar so
     one set of controls drives whichever source is active. Wiring them
     in both places made every click fire twice. */

  return {
    init:loadAPI,
    load:load, hide:hide,
    play:play, pause:pause, toggle:toggle, stop:stop,
    next:next, prev:prev, seekBy:seekBy,
    isPlaying:isPlaying, atEnd:atEnd,
    hasSource:hasSource, canStep:canStep, watchUrl:watchUrl,
    on:on
  };
})();
