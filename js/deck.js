/* =========================================================
   THE DECK
   Builds every control on the box and reports intent upward.
   This file knows nothing about YouTube or tapes; it only
   knows about switches, keys, knobs and needles.
   ========================================================= */

window.NST = window.NST || {};

NST.deck = (function(){
  "use strict";

  var A = NST.audio;

  var deckBox   = document.getElementById("deckBox");
  var stage     = document.getElementById("stage");
  var dialEl    = document.getElementById("dial");
  var scaleEl   = document.getElementById("dialScale");
  var markerEl  = document.getElementById("dialMarker");
  var grabEl    = document.getElementById("dialGrab");
  var fnBank    = document.getElementById("fnBank");
  var bandBank  = document.getElementById("bandBank");
  var keysEl    = document.getElementById("keys");
  var freqEl    = document.getElementById("readoutFreq");
  var unitEl    = document.getElementById("readoutUnit");
  var cassette  = document.getElementById("cassette");
  var counterEl = document.getElementById("counter");
  var ledRec    = document.getElementById("ledRec");
  var ledL      = document.getElementById("ledL");
  var ledR      = document.getElementById("ledR");
  var tfName    = document.getElementById("tfName");
  var tfBrand   = document.getElementById("tfBrand");
  var tfSide    = document.getElementById("tfSide");
  var volKnob   = document.getElementById("volKnob");
  var toneKnob  = document.getElementById("toneKnob");

  var handlers  = { key:[], fn:[], band:[], tune:[], knob:[] };
  var tiltLocked = false;

  var state = {
    fn:"TAPE",
    band:"FM",
    freq:94.3
  };

  function emit(name, payload){
    handlers[name].forEach(function(fn){
      try{ fn(payload); }catch(e){}
    });
  }
  function on(name, fn){ if(handlers[name]) handlers[name].push(fn); }

  /* ============================= DIAL ============================ */
  /* Matches the two rows printed on the tuning scale. */
  var BAND_ORDER = ["FM","SW"];

  function buildDial(){
    scaleEl.innerHTML = "";
    BAND_ORDER.forEach(function(id){
      var b = NST.BANDS[id];
      var row = document.createElement("div");
      row.className = "dial__band";
      row.setAttribute("data-band", id);

      var name = document.createElement("span");
      name.className = "dial__bandname";
      name.textContent = id;
      row.appendChild(name);

      /* 40 ticks across the band, every fifth major, every tenth
         numbered. Numbers are stepped so the printed scale reads like
         the real thing: 88 92 96 100 104 108 on FM. */
      var TICKS = 40;
      for(var i = 0; i <= TICKS; i++){
        var pct = i / TICKS;
        var t = document.createElement("i");
        t.className = "dial__tick" + (i % 5 === 0 ? " is-major" : "");
        t.style.left = (7 + pct * 90) + "%";
        row.appendChild(t);

        if(i % 8 === 0){
          var num = document.createElement("span");
          num.className = "dial__num";
          var v = b.a + (b.b - b.a) * pct;
          num.textContent = (b.b - b.a) > 40 ? Math.round(v) : v.toFixed(1);
          num.style.left = (7 + pct * 90) + "%";
          row.appendChild(num);
        }
      }
      scaleEl.appendChild(row);
    });
    markBand();
  }

  function markBand(){
    Array.prototype.forEach.call(scaleEl.children, function(row){
      row.classList.toggle("is-active", row.getAttribute("data-band") === state.band);
    });
  }

  function freqToPct(){
    var b = NST.BANDS[state.band];
    return Math.max(0, Math.min(1, (state.freq - b.a) / (b.b - b.a)));
  }

  function drawDial(){
    markerEl.style.left = (7 + freqToPct() * 90) + "%";
    var b = NST.BANDS[state.band];
    freqEl.textContent = (b.b - b.a) > 40 ? Math.round(state.freq) : state.freq.toFixed(1);
    unitEl.textContent = b.unit;
    grabEl.setAttribute("aria-valuemin", b.a);
    grabEl.setAttribute("aria-valuemax", b.b);
    grabEl.setAttribute("aria-valuenow", state.freq.toFixed(2));
  }

  function setFreq(v, quiet){
    var b = NST.BANDS[state.band];
    state.freq = Math.max(b.a, Math.min(b.b, v));
    drawDial();
    if(!quiet) emit("tune", { band:state.band, freq:state.freq });
  }

  /* The dial sits on a 3D plane, so drag is mapped from the projected
     box. Tilt is frozen while dragging to keep that mapping honest. */
  function bindDial(){
    var dragging = false;

    function fromClientX(cx){
      var r = grabEl.getBoundingClientRect();
      if(!r.width) return;
      var f = (cx - r.left) / r.width;
      var b = NST.BANDS[state.band];
      setFreq(b.a + Math.max(0, Math.min(1, f)) * (b.b - b.a));
    }

    grabEl.addEventListener("pointerdown", function(e){
      e.preventDefault();
      A.ensure();
      dragging = true; tiltLocked = true;
      grabEl.setPointerCapture(e.pointerId);
      fromClientX(e.clientX);
    });
    grabEl.addEventListener("pointermove", function(e){
      if(dragging) fromClientX(e.clientX);
    });
    ["pointerup","pointercancel"].forEach(function(ev){
      grabEl.addEventListener(ev, function(){ dragging = false; tiltLocked = false; });
    });

    grabEl.addEventListener("keydown", function(e){
      var b = NST.BANDS[state.band];
      var d = e.key === "ArrowRight" ? b.step : (e.key === "ArrowLeft" ? -b.step : 0);
      if(!d) return;
      e.preventDefault();
      A.ensure();
      setFreq(state.freq + d * (e.shiftKey ? 10 : 1));
    });
  }

  /* ============================ SWITCHES ========================= */
  function buildBank(el, items, active, cb){
    el.innerHTML = "";
    items.forEach(function(id){
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = id;
      b.setAttribute("role","radio");
      b.setAttribute("data-id", id);
      b.setAttribute("aria-checked", id === active ? "true" : "false");
      if(id === active) b.classList.add("is-on");
      b.addEventListener("click", function(){
        A.ensure(); A.click();
        Array.prototype.forEach.call(el.children, function(c){
          var on = c === b;
          c.classList.toggle("is-on", on);
          c.setAttribute("aria-checked", on ? "true" : "false");
        });
        cb(id);
      });
      el.appendChild(b);
    });
  }

  /* ============================== KEYS =========================== */
  var KEYS = [
    { act:"REW",   ico:"\u25C0\u25C0", cap:"REW"   },
    { act:"PLAY",  ico:"\u25B6",       cap:"PLAY"  },
    { act:"FF",    ico:"\u25B6\u25B6", cap:"F.FWD" },
    { act:"PAUSE", ico:"\u2016",       cap:"PAUSE" },
    { act:"STOP",  ico:"\u25A0",       cap:"STOP"  },
    { act:"REC",   ico:"\u25CF",       cap:"REC"   }
  ];
  var keyEls = {};

  function buildKeys(){
    keysEl.innerHTML = "";
    KEYS.forEach(function(k){
      var b = document.createElement("button");
      b.type = "button";
      b.className = "key" + (k.act === "REC" ? " key--rec" : "");
      b.setAttribute("data-act", k.act);
      b.setAttribute("aria-label", k.cap);
      b.innerHTML =
        '<span class="key__ico" aria-hidden="true">' + k.ico + '</span>' +
        '<span class="key__cap">' + k.cap + '</span>';

      b.addEventListener("pointerdown", function(){ A.ensure(); A.clunk(); });
      b.addEventListener("click", function(){ emit("key", k.act); });

      keyEls[k.act] = b;
      keysEl.appendChild(b);
    });
  }

  /* Latched keys stay depressed, the way real transport keys do. */
  function latch(list){
    Object.keys(keyEls).forEach(function(act){
      keyEls[act].classList.toggle("is-down", list.indexOf(act) !== -1);
    });
  }

  /* ============================= KNOBS =========================== */
  function bindKnob(el, get, set){
    var ind = el.querySelector("i");
    var drag = null;

    function draw(){
      var v = get();
      ind.style.setProperty("--a", (-135 + v * 270) + "deg");
      el.setAttribute("aria-valuenow", Math.round(v * 100));
    }

    el.addEventListener("pointerdown", function(e){
      e.preventDefault();
      A.ensure();
      el.setPointerCapture(e.pointerId);
      drag = { y:e.clientY, x:e.clientX, v:get() };
    });
    el.addEventListener("pointermove", function(e){
      if(!drag) return;
      /* Up or right raises, the way a real spindle feels under a thumb. */
      var d = (drag.y - e.clientY) + (e.clientX - drag.x);
      set(Math.max(0, Math.min(1, drag.v + d / 180)));
      draw();
      emit("knob", el.id);
    });
    ["pointerup","pointercancel"].forEach(function(ev){
      el.addEventListener(ev, function(){ drag = null; });
    });

    el.addEventListener("keydown", function(e){
      var d = e.key === "ArrowUp" || e.key === "ArrowRight" ? 0.05
            : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -0.05 : 0;
      if(!d) return;
      e.preventDefault();
      A.ensure();
      set(Math.max(0, Math.min(1, get() + d)));
      draw();
    });

    el.addEventListener("wheel", function(e){
      e.preventDefault();
      A.ensure();
      set(Math.max(0, Math.min(1, get() + (e.deltaY < 0 ? 0.04 : -0.04))));
      draw();
    }, { passive:false });

    draw();
    return draw;
  }

  /* ============================== TILT ===========================
     A slight parallax so the box reads as an object in the room
     rather than a picture of one. */
  function bindTilt(){
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if(window.matchMedia("(hover: none)").matches) return;

    var raf = null, tx = 0, ty = 0;

    window.addEventListener("pointermove", function(e){
      if(tiltLocked) return;
      var cx = window.innerWidth  / 2;
      var cy = window.innerHeight / 2;
      ty = ((e.clientX - cx) / cx) * 7;
      tx = -((e.clientY - cy) / cy) * 4;
      if(raf) return;
      raf = requestAnimationFrame(function(){
        raf = null;
        deckBox.classList.add("is-tilting");
        deckBox.style.setProperty("--ry", ty.toFixed(2) + "deg");
        deckBox.style.setProperty("--rx", tx.toFixed(2) + "deg");
      });
    });

    /* The stage is pointer-events:none, so settle when the pointer
       leaves the document rather than listening on it. */
    document.addEventListener("pointerleave", function(){
      deckBox.classList.remove("is-tilting");
      deckBox.style.setProperty("--ry","0deg");
      deckBox.style.setProperty("--rx","0deg");
    });
  }

  /* ========================= TAPE + READOUTS ===================== */
  function setTape(tape){
    if(!tape){
      cassette.classList.remove("has-tape");
      return;
    }
    cassette.classList.add("has-tape");
    tfName.textContent  = tape.name;
    tfBrand.textContent = tape.brand;
    tfSide.textContent  = tape.side;
  }

  function openDoor(open){
    cassette.classList.toggle("is-open", !!open);
    A.thud();
  }

  function setRunning(running){
    cassette.classList.toggle("is-running", !!running);
  }

  function setCounter(seconds){
    if(!counterEl) return;
    var n = Math.floor(Math.max(0, seconds || 0)) % 1000;
    counterEl.textContent = String(n).padStart(3, "0");
  }

  /* Two level lamps rather than a needle, as on the real unit. They
     light at different thresholds so the pair reads as a meter. */
  function setLevel(v){
    var lvl = Math.max(0, Math.min(1, v));
    if(ledL) ledL.classList.toggle("is-on", lvl > 0.16);
    if(ledR) ledR.classList.toggle("is-on", lvl > 0.52);
  }

  function setRecLamp(on){
    if(ledRec) ledRec.classList.toggle("is-on", !!on);
  }

  /* ============================== FIT ============================
     Tilted and projected, the box needs about 480px of height at
     scale 1 while its layout box is only --deck-h tall. The stage is
     the free grid row, and its height does not depend on the scale,
     so measuring it cannot feed back into itself. */
  /* At scale 1 the tilted, projected box needs roughly this much height:
     h*cos(16deg) + d*sin(16deg), plus a margin for perspective
     magnification of the near edge. */
  var PROJECTED_H = 330;
  var fitRaf = null;

  function fitDeck(){
    var avail = stage.clientHeight - 10;
    var scaleH = avail / PROJECTED_H;
    var scaleW = (window.innerWidth - 110) / parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--deck-w")
    );
    var s = Math.min(1, scaleH, scaleW);
    if(!isFinite(s) || s <= 0) s = 0.7;
    document.documentElement.style.setProperty("--deck-scale", s.toFixed(3));
  }

  function scheduleFit(){
    if(fitRaf) return;
    fitRaf = requestAnimationFrame(function(){
      fitRaf = null;
      fitDeck();
    });
  }

  /* ============================== BUILD ========================== */
  function build(){
    buildDial();
    bindDial();
    buildKeys();

    buildBank(fnBank, ["TAPE","RADIO","OFF"], state.fn, function(id){
      state.fn = id;
      emit("fn", id);
    });
    buildBank(bandBank, BAND_ORDER, state.band, function(id){
      state.band = id;
      markBand();
      /* Land somewhere sensible inside the new band. */
      var b = NST.BANDS[id];
      setFreq(b.a + (b.b - b.a) * 0.35);
      emit("band", id);
    });

    bindKnob(volKnob,  A.getVolume, A.setVolume);
    bindKnob(toneKnob, A.getTone,   A.setTone);

    drawDial();
    bindTilt();
    setCounter(0);
    setLevel(0);

    fitDeck();
    window.addEventListener("resize", scheduleFit);
    window.addEventListener("orientationchange", scheduleFit);

    /* The stage is the free grid row, so anything that changes the nav or
       the bottom band changes it too: web fonts landing, the shelf
       wrapping, the source module appearing. Observing the row itself
       catches all of it. Safe from feedback, because a transform on the
       deck does not affect layout. */
    if(window.ResizeObserver){
      new ResizeObserver(scheduleFit).observe(stage);
    }else if(document.fonts && document.fonts.ready){
      document.fonts.ready.then(scheduleFit);
    }
  }

  return {
    build:build, on:on, fit:fitDeck,
    state:state,
    latch:latch,
    setTape:setTape, openDoor:openDoor, setRunning:setRunning,
    setCounter:setCounter, setLevel:setLevel, setRecLamp:setRecLamp,
    setFreq:setFreq
  };
})();
