/* =========================================================
   AUDIO
   The texture engine. Hiss, motor whir, wow and flutter, key
   clunks and the whole radio band are synthesised here, so the
   deck makes convincing noise with no audio files at all.

   Local files (tape.tracks) are routed through this chain via
   createMediaElementSource, so the tone knob and tape colouring
   genuinely process them. A YouTube iframe is cross-origin and
   cannot be, so that audio sits alongside the texture rather
   than inside it, and the VU is driven from a reported level.
   ========================================================= */

window.NST = window.NST || {};

NST.audio = (function(){
  "use strict";

  var AC = null;
  var bus, master, analyser, hp, peak, bassShelf, toneLP;
  var hissG, whirG, whirOsc, staticG, flutterG;
  var mediaNode = null, mediaEl = null;
  var data = null;
  var externalLevel = 0, lastExternal = 0;

  var volume = 0.7;
  var tone = 0.55;
  var powered = true;

  /* --------------------------- helpers -------------------------- */
  function ramp(param, value, time){
    if(!AC) return;
    var t = AC.currentTime;
    try{
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(value, t + (time || 0.08));
    }catch(e){ param.value = value; }
  }

  function noiseBuffer(seconds){
    var len = Math.floor(AC.sampleRate * (seconds || 2));
    var b = AC.createBuffer(1, len, AC.sampleRate);
    var ch = b.getChannelData(0);
    for(var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    return b;
  }

  var mtf = function(n){ return 440 * Math.pow(2, (n - 69) / 12); };

  /* Tone knob position to cutoff, curved so the useful range is spread
     across the travel instead of bunched at the top. */
  function toneHz(t){
    return 900 + Math.pow(Math.max(0, Math.min(1, t)), 1.7) * 17000;
  }

  /* ---------------------------- setup --------------------------- */
  function ensure(){
    if(AC){
      if(AC.state === "suspended") AC.resume();
      return AC;
    }

    var Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx) return null;
    AC = new Ctx();

    /* Colouring chain. Rolls off rumble, pushes presence around 1.5k,
       then a lowpass that the tone knob sweeps.

       The highpass sits at 55Hz rather than up at 185Hz: real music now
       runs through this chain, and cutting at 185 stripped the bass out
       of every song. Tape character should be a choice on the tone
       knob, not something baked in. */
    hp = AC.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 55;

    peak = AC.createBiquadFilter();
    peak.type = "peaking"; peak.frequency.value = 1500;
    peak.Q.value = 0.8; peak.gain.value = 4;

    bassShelf = AC.createBiquadFilter();
    bassShelf.type = "lowshelf"; bassShelf.frequency.value = 230;
    bassShelf.gain.value = 3;

    /* Wide sweep: fully open is effectively transparent, fully closed is
       a muffled tape. 1500..8000 made even the top of the range sound
       broken once actual songs went through it. */
    toneLP = AC.createBiquadFilter();
    toneLP.type = "lowpass";
    toneLP.frequency.value = toneHz(tone);

    master = AC.createGain();
    master.gain.value = powered ? volume * 1.2 : 0;

    analyser = AC.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.7;
    data = new Uint8Array(analyser.fftSize);

    bus = AC.createGain();
    bus.gain.value = 0.9;

    bus.connect(hp); hp.connect(peak); peak.connect(bassShelf);
    bassShelf.connect(toneLP); toneLP.connect(master);
    master.connect(analyser); analyser.connect(AC.destination);

    /* Wow and flutter: a slow oscillator wired into detune. */
    flutterG = AC.createGain();
    flutterG.gain.value = 7;
    var flo = AC.createOscillator();
    flo.frequency.value = 5.4;
    flo.connect(flutterG);
    flo.start();

    /* Tape hiss. */
    var hn = AC.createBufferSource();
    hn.buffer = noiseBuffer(3); hn.loop = true;
    var hhp = AC.createBiquadFilter();
    hhp.type = "highpass"; hhp.frequency.value = 5500;
    hissG = AC.createGain(); hissG.gain.value = 0;
    hn.connect(hhp); hhp.connect(hissG); hissG.connect(bus);
    hn.start();

    /* Capstan motor. */
    whirOsc = AC.createOscillator();
    whirOsc.type = "sawtooth";
    whirOsc.frequency.value = 41;
    var wf = AC.createBiquadFilter();
    wf.type = "lowpass"; wf.frequency.value = 170;
    whirG = AC.createGain(); whirG.gain.value = 0;
    whirOsc.connect(wf); wf.connect(whirG); whirG.connect(bus);
    whirOsc.start();

    /* Between-station static, shaped so it is not painful. */
    var sn = AC.createBufferSource();
    sn.buffer = noiseBuffer(3); sn.loop = true;
    var sbp = AC.createBiquadFilter();
    sbp.type = "bandpass"; sbp.frequency.value = 1900; sbp.Q.value = 0.6;
    staticG = AC.createGain(); staticG.gain.value = 0;
    sn.connect(sbp); sbp.connect(staticG); staticG.connect(bus);
    sn.start();

    return AC;
  }

  /* --------------------------- one shots ------------------------ */
  function burst(opts){
    if(!AC) return;
    var t = AC.currentTime;
    var dur = opts.dur || 0.08;
    var s = AC.createBufferSource();
    s.buffer = noiseBuffer(0.35);
    var f = AC.createBiquadFilter();
    f.type = opts.type || "bandpass";
    f.frequency.value = opts.freq || 1800;
    if(opts.q) f.Q.value = opts.q;
    var g = AC.createGain();
    g.gain.setValueAtTime(opts.gain || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t); s.stop(t + dur + 0.02);
  }

  /* A key going down: a low mechanical thunk plus a bright tick. */
  function clunk(){
    ensure();
    burst({ freq:220, q:1.1, gain:0.10, dur:0.13, type:"lowpass" });
    burst({ freq:4200, q:5, gain:0.035, dur:0.05 });
  }
  function click(){
    ensure();
    burst({ freq:5200, q:6, gain:0.028, dur:0.035 });
  }
  /* Door and cassette seating. */
  function thud(){
    ensure();
    burst({ freq:160, q:1, gain:0.13, dur:0.22, type:"lowpass" });
  }

  /* --------------------------- transport ------------------------ */
  /* running: reels turning, so motor and hiss come up. */
  function setTransport(running){
    ensure();
    if(!AC) return;
    ramp(hissG.gain, running ? 0.02 : 0, 0.25);
    ramp(whirG.gain, running ? 0.05 : 0, 0.25);
  }

  /* --------------------------- controls ------------------------- */
  function setVolume(v){
    volume = Math.max(0, Math.min(1, v));
    if(master) ramp(master.gain, powered ? volume * 1.2 : 0, 0.06);
    if(mediaEl) mediaEl.volume = volume;
    return volume;
  }
  function setTone(t){
    tone = Math.max(0, Math.min(1, t));
    if(toneLP) ramp(toneLP.frequency, toneHz(tone), 0.06);
    return tone;
  }
  function setPower(on){
    powered = !!on;
    if(master) ramp(master.gain, powered ? volume * 1.2 : 0, 0.12);
  }
  function getVolume(){ return volume; }
  function getTone(){ return tone; }

  /* ----------------------------- radio -------------------------- */
  var station = null;      /* currently locked station */
  var timer = null;        /* note scheduler */
  var noteIx = 0;
  var radioOn = false;

  function stopScheduler(){
    if(timer){ clearInterval(timer); timer = null; }
  }

  function playNote(n, dur, wave){
    if(!AC || n == null) return;
    var t = AC.currentTime;
    var o = AC.createOscillator();
    o.type = wave || "sine";
    o.frequency.value = mtf(n);
    if(flutterG) flutterG.connect(o.detune);

    var g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    var lp = AC.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 2400;

    o.connect(lp); lp.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function startStation(st){
    stopScheduler();
    station = st;
    noteIx = 0;
    if(!st) return;
    timer = setInterval(function(){
      if(!radioOn || !station) return;
      var n = station.notes[noteIx % station.notes.length];
      noteIx++;
      playNote(n, station.tempo / 1000 * 0.9, station.wave);
    }, station.tempo);
  }

  /* Tune. Returns the locked station or null, plus how clean it is. */
  function tune(band, freq){
    ensure();
    if(!AC) return null;

    var lock = NST.LOCK[band] || 0.3;
    var best = null, bestD = Infinity;
    for(var i = 0; i < NST.STATIONS.length; i++){
      var s = NST.STATIONS[i];
      if(s.band !== band) continue;
      var d = Math.abs(s.freq - freq);
      if(d < bestD){ bestD = d; best = s; }
    }

    var locked = best && bestD <= lock ? best : null;
    /* Clean at dead centre, gone by the edge of the lock window. */
    var clarity = locked ? 1 - (bestD / lock) : 0;

    if(radioOn){
      ramp(staticG.gain, 0.035 * (1 - clarity * 0.92) + 0.004, 0.12);
    }

    if(locked !== station){
      startStation(locked);
      if(locked) click();
    }
    return { station:locked, clarity:clarity };
  }

  function setRadio(on){
    ensure();
    radioOn = !!on;
    if(!AC) return;
    if(!radioOn){
      stopScheduler();
      station = null;
      ramp(staticG.gain, 0, 0.2);
    }else{
      ramp(staticG.gain, 0.03, 0.2);
    }
  }

  /* -------------------------- local media ----------------------- */
  /* Only same-origin files can be routed through the chain. */
  function attachMedia(el){
    ensure();
    if(!AC || !el || el === mediaEl) return;
    mediaEl = el;
    try{
      mediaNode = AC.createMediaElementSource(el);
      mediaNode.connect(bus);
      el.volume = volume;
    }catch(e){
      /* Already attached elsewhere, or blocked. Leave it playing dry. */
      mediaNode = null;
    }
  }

  /* --------------------------- metering ------------------------- */
  /* YouTube audio cannot be analysed, so app.js reports a level for it
     and we take whichever signal is louder. */
  function setExternalLevel(v){
    externalLevel = Math.max(0, Math.min(1, v));
    lastExternal = Date.now();
  }

  function level(){
    var real = 0;
    if(analyser && data){
      analyser.getByteTimeDomainData(data);
      var sum = 0;
      for(var i = 0; i < data.length; i++){
        var x = (data[i] - 128) / 128;
        sum += x * x;
      }
      real = Math.min(1, Math.sqrt(sum / data.length) * 3.2);
    }
    var ext = Date.now() - lastExternal < 400 ? externalLevel : 0;
    return Math.max(real, ext);
  }

  return {
    ensure:ensure,
    clunk:clunk, click:click, thud:thud,
    setTransport:setTransport,
    setVolume:setVolume, getVolume:getVolume,
    setTone:setTone, getTone:getTone,
    setPower:setPower,
    tune:tune, setRadio:setRadio,
    attachMedia:attachMedia,
    setExternalLevel:setExternalLevel,
    level:level
  };
})();
