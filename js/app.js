/* =========================================================
   APP
   Wires the shelf to the deck, the deck to whichever source a
   tape uses, and the source back to the lamps and the scrubber.

   Two sources, one interface. JioSaavn is preferred: it gives real
   audio through the Web Audio chain, so the tone knob works on the
   song and there are no adverts. YouTube stays as the fallback for
   any tape JioSaavn cannot resolve.
   ========================================================= */

(function(){
  "use strict";

  var A = NST.audio, D = NST.deck, R = NST.room, Y = NST.yt, S = NST.saavn;

  var rackEl    = document.getElementById("rack");
  var hintEl    = document.getElementById("hint");
  var hintText  = document.getElementById("hintText");
  var hintDone  = document.getElementById("hintClose");

  var barEl     = document.getElementById("nowbar");
  var dotEl     = document.getElementById("ytDot");
  var titleEl   = document.getElementById("ytTitle");
  var artistEl  = document.getElementById("nowArtist");
  var msgEl     = document.getElementById("ytMsg");
  var srcEl     = document.getElementById("nowSrc");
  var atEl      = document.getElementById("nowAt");
  var endEl     = document.getElementById("nowEnd");
  var scrubEl   = document.getElementById("scrub");
  var fillEl    = document.getElementById("scrubFill");
  var knobEl    = document.getElementById("scrubKnob");
  var progEl    = document.getElementById("ytBar");
  var ytStage   = document.getElementById("ytStage");
  var ytOpenEl  = document.getElementById("ytOpen");

  var HINT_KEY = "farmaish-hint-v2";

  var current  = null;   /* loaded tape */
  var mode     = null;   /* "saavn" | "youtube" | null */
  var playing  = false;
  var pseudo   = 0;
  var dragging = false;
  var lastAt = 0, lastDur = 0;

  /* ============================== HINTS ========================== */
  var hintTimer = null;
  function hint(text, sticky){
    if(!hintEl) return;
    hintText.textContent = text;
    hintEl.hidden = false;
    if(hintTimer) clearTimeout(hintTimer);
    if(!sticky) hintTimer = setTimeout(function(){ hintEl.hidden = true; }, 5200);
  }
  if(hintDone) hintDone.addEventListener("click", function(){
    hintEl.hidden = true;
    try{ localStorage.setItem(HINT_KEY, "1"); }catch(e){}
  });

  /* ============================= HELPERS ========================= */
  function fmt(s){
    if(!isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ":" + (r < 10 ? "0" : "") + r;
  }
  function tapeHasAnySource(t){
    return S.hasSource(t) || Y.hasSource(t) || !!(t.tracks && t.tracks.length);
  }
  function tapeIndex(t){
    for(var i = 0; i < NST.TAPES.length; i++) if(NST.TAPES[i].id === t.id) return i;
    return -1;
  }

  /* ============================== SHELF ========================== */
  function tapeButton(tape){
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tape";
    b.setAttribute("data-id", tape.id);
    b.setAttribute("aria-label", tape.name + " — " + tape.tag);
    if(!tapeHasAnySource(tape)) b.setAttribute("data-nosource","true");

    b.style.setProperty("--shell", tape.shell);
    b.style.setProperty("--label", tape.label);
    b.style.setProperty("--ink-t", tape.ink);

    b.innerHTML =
      '<span class="tape__shell">' +
        '<span class="tape__label">' +
          '<span class="tape__brand">' + tape.brand + '</span>' +
          '<span class="tape__name">' + tape.name + '</span>' +
        '</span>' +
        '<span class="tape__body">' +
          '<span class="tape__reel"></span><span class="tape__reel"></span>' +
          '<span class="tape__side">' + tape.side + '</span>' +
        '</span>' +
      '</span>' +
      '<span class="tape__tag">' + tape.tag + '</span>';

    b.addEventListener("click", function(){
      if(current && current.id === tape.id) ejectTape();
      else loadTape(tape);
    });
    return b;
  }

  function buildShelf(){
    rackEl.innerHTML = "";
    NST.TAPES.forEach(function(t){ rackEl.appendChild(tapeButton(t)); });
  }
  function markShelf(){
    Array.prototype.forEach.call(rackEl.children, function(el){
      el.classList.toggle("is-loaded", !!current && el.getAttribute("data-id") === current.id);
    });
  }

  /* ============================ THE BAR ========================== */
  function showBar(on){ if(barEl) barEl.hidden = !on; }
  function setMsg(t){ if(msgEl) msgEl.textContent = t || ""; }

  function setNow(title, artist, source){
    if(titleEl)  titleEl.textContent  = title || "—";
    if(artistEl) artistEl.textContent = artist || "";
    /* Only badge the fallback. JioSaavn is the normal path, so naming it
       just adds noise next to the song title. */
    if(srcEl)    srcEl.textContent    = (source === "YOUTUBE") ? "YOUTUBE" : "";
    if(ytStage)  ytStage.hidden  = (source !== "YOUTUBE");
    if(ytOpenEl) ytOpenEl.hidden = (source !== "YOUTUBE");
  }

  function paintProgress(at, dur){
    lastAt = at; lastDur = dur;
    if(dragging) return;
    var f = dur > 0 ? Math.max(0, Math.min(1, at / dur)) : 0;
    if(fillEl) fillEl.style.width = (f * 100) + "%";
    if(knobEl) knobEl.style.left = (f * 100) + "%";
    if(progEl) progEl.style.width = (f * 100) + "%";
    if(atEl)   atEl.textContent  = fmt(at);
    if(endEl)  endEl.textContent = fmt(dur);
    if(scrubEl) scrubEl.setAttribute("aria-valuenow", Math.round(f * 100));
  }

  /* ---------------------------- scrubbing ----------------------- */
  function fractionFromEvent(e){
    var track = scrubEl.querySelector(".scrub__track") || scrubEl;
    var r = track.getBoundingClientRect();
    if(!r.width) return 0;
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  }

  function previewAt(f){
    if(fillEl) fillEl.style.width = (f * 100) + "%";
    if(knobEl) knobEl.style.left = (f * 100) + "%";
    if(atEl && lastDur) atEl.textContent = fmt(f * lastDur);
  }

  function commitSeek(f){
    if(mode === "saavn") S.seekToFraction(f);
    else if(mode === "youtube" && lastDur) Y.seekBy(f * lastDur - lastAt);
  }

  if(scrubEl){
    scrubEl.addEventListener("pointerdown", function(e){
      if(!mode) return;
      e.preventDefault();
      dragging = true;
      scrubEl.classList.add("is-dragging");
      scrubEl.setPointerCapture(e.pointerId);
      previewAt(fractionFromEvent(e));
    });
    scrubEl.addEventListener("pointermove", function(e){
      if(dragging) previewAt(fractionFromEvent(e));
    });
    ["pointerup","pointercancel"].forEach(function(ev){
      scrubEl.addEventListener(ev, function(e){
        if(!dragging) return;
        var f = fractionFromEvent(e);
        dragging = false;
        scrubEl.classList.remove("is-dragging");
        commitSeek(f);
      });
    });
    scrubEl.addEventListener("keydown", function(e){
      var step = e.shiftKey ? 30 : 5;
      if(e.key === "ArrowRight"){ e.preventDefault(); seek(step); }
      if(e.key === "ArrowLeft"){  e.preventDefault(); seek(-step); }
    });
  }

  function seek(sec){
    if(mode === "saavn") S.seekBy(sec);
    else if(mode === "youtube") Y.seekBy(sec);
  }

  /* ============================ LOAD A TAPE ====================== */
  function loadTape(tape, continuing){
    A.ensure();
    stop(true);
    if(!continuing) autoFails = 0;

    current = tape;
    D.setCounter(0);
    D.openDoor(true);
    R.set(tape);

    if(D.state.fn !== "TAPE"){
      var tapeBtn = document.querySelector('#fnBank button[data-id="TAPE"]');
      if(tapeBtn) tapeBtn.click();
    }

    setTimeout(function(){
      D.setTape(tape);
      setTimeout(function(){ D.openDoor(false); }, 240);
    }, 280);

    markShelf();
    paintProgress(0, 0);

    /* JioSaavn first: real audio, no adverts, and it runs through the
       tape chain. YouTube only if that fails. */
    if(S.hasSource(tape)){
      mode = "saavn";
      showBar(true);
      setNow(tape.name, "", "JIOSAAVN");
      setMsg("Finding songs…");
      S.load(tape).then(function(ok){
        if(!ok){ fallbackToYouTube(tape); return; }
        setMsg("");
        autoFails = 0;        /* a side loaded, so the chain is healthy */
        play();
      });
    }else if(Y.hasSource(tape)){
      startYouTube(tape);
    }else{
      mode = null;
      showBar(false);
      hint("This tape has no songs wired up yet. Add a saavn query or video ids in js/data.js.", true);
    }
  }

  function startYouTube(tape){
    mode = "youtube";
    showBar(true);
    setNow(tape.youtube.label || tape.name, "", "YOUTUBE");
    if(ytOpenEl) ytOpenEl.href = Y.watchUrl(tape);
    Y.load(tape);
    setTimeout(play, 850);
  }

  function fallbackToYouTube(tape){
    if(Y.hasSource(tape)){
      setMsg("JioSaavn missed, using YouTube");
      startYouTube(tape);
    }else{
      mode = null;
      setMsg("Could not find this song");
      hint("Could not resolve this tape's song. Check the query in js/data.js.");
    }
  }

  function ejectTape(){
    stop(true);
    D.openDoor(true);
    setTimeout(function(){ D.setTape(null); D.openDoor(false); }, 400);
    current = null;
    mode = null;
    showBar(false);
    Y.hide();
    R.clear();
    markShelf();
    hint("Tape out.");
  }

  /* ============================ TRANSPORT ======================== */
  function setPlaying(on){
    playing = !!on;
    D.setRunning(playing);
    A.setTransport(playing);
    D.latch(playing ? ["PLAY"] : []);
    if(dotEl) dotEl.classList.toggle("is-live", playing);
    var pb = document.getElementById("ytPlay");
    if(pb) pb.innerHTML = playing ? "&#10073;&#10073;" : "&#9654;";
    markShelf();
  }

  function play(){
    if(mode === "saavn") S.play();
    else if(mode === "youtube") Y.play();
  }
  function pause(){
    if(mode === "saavn") S.pause();
    else if(mode === "youtube") Y.pause();
    setPlaying(false);
  }
  function stop(silent){
    if(mode === "saavn") S.stop();
    else if(mode === "youtube") Y.stop();
    setPlaying(false);
    D.latch([]);
    paintProgress(0, lastDur);
    if(!silent) A.clunk();
  }

  /* ====================== CONTINUOUS PLAY ========================
     When a side runs out, roll straight into the next tape rather than
     stopping. The shelf wraps, so it plays all 25 songs and keeps going.

     autoFails guards the one dangerous case: if tapes cannot resolve,
     advancing on failure would spin through the shelf forever. After a
     full lap of failures it gives up and says so. */
  var autoFails = 0;

  function advanceTape(dir){
    if(!current) return;
    var i = tapeIndex(current);
    if(i < 0) return;

    if(autoFails > NST.TAPES.length){
      autoFails = 0;
      stop(true);
      hint("Stopped — could not load the next tape.");
      return;
    }

    var nextTape = NST.TAPES[(i + (dir || 1) + NST.TAPES.length) % NST.TAPES.length];
    hint("Side finished · अगला टेप: " + nextTape.tag);
    autoFails++;
    loadTape(nextTape, true);
  }

  /* Step songs inside a tape when it holds more than one, otherwise
     step to the neighbouring tape. Either way the button does something. */
  function step(dir){
    if(!current) return;
    /* Ask the tape how many songs it declares, not how many have
       resolved yet. The queue fills in behind the first track, so
       checking the queue made next/prev jump tapes for a moment. */
    var multi = (mode === "saavn" && S.canStep(current)) ||
                (mode === "youtube" && Y.canStep(current));
    if(multi){
      if(mode === "saavn"){
        /* Falling off either end of a side moves to the neighbouring
           tape rather than wrapping inside the same one. */
        if(dir > 0 && S.atLast()){ advanceTape(1); return; }
        if(dir < 0 && S.atFirst() && S.position() <= 3){ advanceTape(-1); return; }
        dir > 0 ? S.next() : S.prev();
      }else{
        dir > 0 ? Y.next() : Y.prev();
      }
      return;
    }
    var i = tapeIndex(current);
    if(i < 0) return;
    loadTape(NST.TAPES[(i + dir + NST.TAPES.length) % NST.TAPES.length]);
  }

  function press(act){
    A.ensure();

    if(D.state.fn === "OFF"){ hint("The function switch is at OFF. Turn it to TAPE or RADIO."); return; }

    if(D.state.fn === "RADIO"){
      var b = NST.BANDS[D.state.band];
      if(act === "FF")   D.setFreq(D.state.freq + b.step * 4);
      if(act === "REW")  D.setFreq(D.state.freq - b.step * 4);
      if(act === "STOP"){ A.setRadio(false); D.latch([]); D.setRecLamp(false); }
      if(act === "PLAY"){ A.setRadio(true);  D.latch(["PLAY"]); D.setRecLamp(true); tuneNow(); }
      return;
    }

    if(!current){ hint("Nothing in the deck. Pick a tape off the shelf first."); return; }

    switch(act){
      case "PLAY":  if(!mode){ hint("This tape has no songs wired up yet."); return; }
                    play(); break;
      case "PAUSE": if(playing){ pause(); D.latch(["PLAY","PAUSE"]); } break;
      case "STOP":  stop(); break;
      /* On the deck the wind keys scrub, like holding fast-forward. */
      case "FF":    seek(15);  break;
      case "REW":   seek(-15); break;
      case "REC":   hint("Record is not wired up. The deck plays back only, for now."); break;
    }
  }

  /* ============================== RADIO ========================== */
  function tuneNow(){
    if(D.state.fn !== "RADIO") return;
    var res = A.tune(D.state.band, D.state.freq);
    if(res && res.station && res.clarity > 0.25) hint("Tuned in: " + res.station.name);
  }

  /* ============================ FUNCTION ========================= */
  function setFunction(id){
    if(id === "OFF"){
      A.setRadio(false); A.setPower(false);
      pause(); R.clear(); D.latch([]); D.setRecLamp(false);
      return;
    }
    A.setPower(true);
    D.setRecLamp(true);

    if(id === "RADIO"){
      pause();
      showBar(false);
      A.setRadio(true);
      D.latch(["PLAY"]);
      D.setRunning(false);
      A.setTransport(false);
      tuneNow();
      hint("Drag the tuning scale, or focus it and use the arrow keys, to find a station.");
    }else{
      A.setRadio(false);
      D.latch([]);
      if(current && mode) showBar(true);
      if(current) R.set(current);
    }
  }

  /* ============================= METERS ==========================
     Through JioSaavn the song really is in the Web Audio graph, so the
     lamps show a measured level. YouTube cannot be analysed, so in that
     mode a smoothed random walk stands in: ornament, not measurement. */
  function meterLoop(){
    if(playing && mode === "youtube"){
      pseudo += (Math.random() - 0.45) * 0.16;
      pseudo = Math.max(0.2, Math.min(0.95, pseudo));
      A.setExternalLevel(pseudo);
    }
    D.setLevel(A.level());
    requestAnimationFrame(meterLoop);
  }

  /* ============================== BOOT =========================== */
  function boot(){
    D.build();
    buildShelf();
    R.clear();
    D.setRecLamp(true);
    showBar(false);

    D.on("key",  press);
    D.on("fn",   setFunction);
    D.on("band", tuneNow);
    D.on("tune", tuneNow);

    /* ---- JioSaavn ---- */
    S.on("state", function(s){ if(s.playing !== playing) setPlaying(s.playing); });
    S.on("progress", function(p){
      paintProgress(p.at, p.duration);
      D.setCounter(p.at);
    });
    S.on("track", function(t){
      setNow(t.track.title, t.track.artists, "JIOSAAVN");
      paintProgress(0, t.track.duration || 0);
    });
    S.on("message", setMsg);
    /* End of the side: roll into the next tape without being asked. */
    S.on("ended", function(){ advanceTape(1); });
    S.on("error", function(){
      if(current) fallbackToYouTube(current);
    });

    /* ---- YouTube fallback ---- */
    Y.on("state", function(s){ if(s.playing !== playing) setPlaying(s.playing); });
    Y.on("progress", function(p){
      paintProgress(p.at, p.duration);
      D.setCounter(p.at);
    });
    Y.on("ended", function(){
      /* Mid-list the player advances itself; only move on at the end. */
      if(current && Y.canStep(current) && !Y.atEnd()) return;
      advanceTape(1);
    });
    Y.on("error", function(){ hint("That source will not play here."); });

    /* ---- bar buttons ---- */
    document.getElementById("ytPlay").addEventListener("click", function(){
      A.ensure();
      playing ? pause() : play();
    });
    document.getElementById("ytPrev").addEventListener("click", function(){ A.ensure(); step(-1); });
    document.getElementById("ytNext").addEventListener("click", function(){ A.ensure(); step(1); });
    document.getElementById("seekBack").addEventListener("click", function(){ A.ensure(); seek(-10); });
    document.getElementById("seekFwd").addEventListener("click", function(){ A.ensure(); seek(10); });

    /* ---- keyboard ---- */
    document.addEventListener("keydown", function(e){
      var tag = (e.target.tagName || "").toLowerCase();
      if(e.target.getAttribute && e.target.getAttribute("role") === "slider") return;
      if(tag === "button" || tag === "a" || tag === "input" || tag === "textarea") return;

      if(e.code === "Space"){ e.preventDefault(); playing ? pause() : play(); }
      else if(e.key === "ArrowRight"){ e.preventDefault(); e.shiftKey ? step(1)  : seek(10); }
      else if(e.key === "ArrowLeft"){  e.preventDefault(); e.shiftKey ? step(-1) : seek(-10); }
      else if(e.key === "Escape") stop();
    });

    var seen = false;
    try{ seen = !!localStorage.getItem(HINT_KEY); }catch(e){}
    if(!seen){
      hint("Pick a tape and it plays itself. Drag the bar to move through the song, or use the 10s buttons. Click a tape again to eject.", true);
    }

    requestAnimationFrame(meterLoop);
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
