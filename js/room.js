/* =========================================================
   THE ROOM
   Swaps the background to the place a tape belongs to, then
   pulls focus back so the deck stays the subject.

   The video is held open by force: play() on load, again on
   every pause, ended, loadedmetadata and canplay, again when
   the tab regains focus, and once a second from a watchdog.
   Rejected play() promises are swallowed, because a blocked
   autoplay is not an error worth surfacing.
   ========================================================= */

window.NST = window.NST || {};

NST.room = (function(){
  "use strict";

  var root    = document.documentElement;
  var roomEl  = document.getElementById("room");
  var videoEl = document.getElementById("roomVideo");
  var settleTimer = null;
  var watchdog = null;
  var bound = false;

  function nudge(){
    if(!videoEl || !videoEl.getAttribute("src")) return;
    var p = videoEl.play();
    if(p && typeof p.catch === "function") p.catch(function(){});
  }

  function bind(){
    if(bound || !videoEl) return;
    bound = true;

    ["pause","ended","loadedmetadata","canplay","stalled","suspend"]
      .forEach(function(ev){ videoEl.addEventListener(ev, nudge); });

    document.addEventListener("visibilitychange", function(){
      if(!document.hidden) nudge();
    });

    watchdog = setInterval(function(){
      if(videoEl.getAttribute("src") && videoEl.paused) nudge();
    }, 1000);

    /* Tear down on navigate away, so nothing keeps ticking. */
    window.addEventListener("pagehide", teardown);
  }

  function teardown(){
    if(watchdog){ clearInterval(watchdog); watchdog = null; }
    if(settleTimer){ clearTimeout(settleTimer); settleTimer = null; }
  }

  function palette(tape){
    root.style.setProperty("--tint",  (tape && tape.tint)  || "#c2603a");
    root.style.setProperty("--tint2", (tape && tape.tint2) || "#1c6b52");
    root.style.setProperty("--tape-shell", (tape && tape.shell) || "#d8cbb0");
    root.style.setProperty("--tape-label", (tape && tape.label) || "#e7d8b9");
    root.style.setProperty("--tape-ink",   (tape && tape.ink)   || "#3b2118");
  }

  /* Arrive sharp so the place is readable, then defocus. */
  function reveal(){
    if(settleTimer) clearTimeout(settleTimer);
    roomEl.classList.remove("is-settled");
    roomEl.classList.add("is-on");
    settleTimer = setTimeout(function(){
      roomEl.classList.add("is-settled");
    }, 1500);
  }

  /* Points the video at a scene, or clears it, and tells the CSS which
     mode the room is in so the procedural layer knows whether it is the
     room itself or just a wash over the film. */
  function scene(url){
    if(url){
      if(videoEl.getAttribute("src") !== url){
        videoEl.setAttribute("src", url);
        videoEl.load();
      }
      roomEl.classList.add("has-video");
      nudge();
    }else{
      videoEl.removeAttribute("src");
      try{ videoEl.load(); }catch(e){}
      roomEl.classList.remove("has-video");
    }
  }

  function set(tape){
    palette(tape);
    bind();
    scene((tape && tape.scene) || NST.DEFAULT_SCENE || "");
    reveal();
  }

  /* Ejecting a tape returns the room to its default warmth rather than
     switching it off. A room does not vanish when the tape comes out,
     and a black page on arrival is not the look. */
  function clear(){
    palette(null);
    bind();
    scene(NST.DEFAULT_SCENE || "");
    reveal();
  }

  return { set:set, clear:clear, palette:palette };
})();
