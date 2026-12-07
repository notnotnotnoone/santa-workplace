/*
 * core/desk3d/sound.js: the 3D desk's sound (phase 5). Daniel-owned.
 *
 * Silent until the visitor's first key or click (browsers block sound before it, and the opening is silent on
 * purpose). That gesture creates the desk's buses on the one shared mixer (core/audio.js; never another
 * AudioContext):
 *
 *   NOEL.audio.master <- desk <- room   (the room tone: wind and a faint fire crackle)
 *                             <- sfx    (small desk sounds: lift, ink, thump)
 *                             <- music  (the boombox's carols, later)
 *
 * `desk` is what picking up an App fades out (over half a second) and putting it down brings back; Apps' own sound
 * goes straight to the master and is untouched. If an App is already open at the first gesture (a deep link, or the
 * click that opens one), the room tone waits until it is put down.
 * The room tone is made in code: looped brown noise under a lowpass with a slow gust, plus sparse clicks through a
 * bandpass for the crackle. No audio files.
 * Desk sounds: play('lift' | 'ink' | 'thump') plays one short sound on `sfx`, built once at the first gesture from a
 * ZzFX parameter list (vendor/zzfx: only its sample builder, never its own AudioContext). One voice: a new sound
 * fades the one before it out over 10 ms first, so a fast sweep across the desk never stacks. Silent before the first
 * gesture, while an App is open, on phones and under mute. The hooks: feel.js (ink, when a hover starts inking),
 * pickup.js (lift as a pick-up starts, thump as the landing settles), inspect.js (lift on open, thump once lowered).
 * Phones stay silent here (no room tone, no desk sounds).
 * Classic script; loaded after the other core/desk3d/ files. enable() runs from desk3d.js mount.
 */
(function () {
  'use strict';

  var SOUND = {
    room: 0.09,      // the room bus level (the wind)
    crackle: 0.035,  // the crackle's level at the output (it rides the room bus, so it ducks with it)
    fadeIn: 3,       // s: the room tone's first fade-in
    appFade: 0.5,    // s: the desk's fade out when an App is picked up, and back when it is put down
    windCutoff: 380, // Hz: lowpass on the brown noise
    gustRate: 0.07,  // Hz: the slow gust
    gustDepth: 0.3,  // ±30% of the wind's gain
    crackleBand: 2200, // Hz: bandpass centre for the crackle
    crackleQ: 1.2,
    crackleRate: 3,  // clicks per second, on average
    crackleDecay: 0.004 // s: each click's decaying burst
  };
  /* The desk sounds: ZzFX parameter lists (volume, randomness, frequency, attack, sustain, release, shape, ...). */
  var SFX = {
    level: 0.6,  // the sfx bus
    fade: 0.01,  // s: a new sound fades the one before it out this fast
    lift: [0.25, 0, 220, 0.01, 0.06, 0.12, 0, 0.6, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0.6], // a soft rising whoosh
    ink: [0.08, 0, 1800, 0, 0.02, 0.04, 4, 0.2, 0, 0, 0, 0, 0, 0.6],               // a tiny pencil scratch
    thump: [0.35, 0, 90, 0, 0.02, 0.09, 1, 2, -2]                                  // a felt-padded thunk
  };
  var SFX_NAMES = ['lift', 'ink', 'thump'];
  var WIND_SECONDS = 4;
  var CRACKLE_SECONDS = 6;

  var GESTURES = ['pointerdown', 'keydown'];

  var armed = false;
  var started = false;
  var paused = false;     // an App is open (pauseWhileOpen)
  var roomOn = false;     // the room tone's sources are running
  var phone = false;
  var bus = null;         // { room, sfx, music, desk }
  var ac = null;
  var buffers = null;     // desk sound name -> AudioBuffer, built at the first gesture
  var voice = null;       // the desk sound playing now: { src, gain }
  var last = null;        // the last desk sound played (for the check)

  function isPhone() {
    var mm = window.matchMedia;
    var coarseOnly = !!mm && mm('(pointer: coarse)').matches && !mm('(any-pointer: fine)').matches;
    return !!(NOEL.fullscreen && NOEL.fullscreen.isPhone && NOEL.fullscreen.isPhone()) || coarseOnly;
  }

  function enable(sceneApi) {
    phone = isPhone();
    if (phone || armed || started) return; // decision 6: phones get no room tone or desk sounds
    armed = true;
    GESTURES.forEach(function (t) { window.addEventListener(t, onGesture, true); });
  }

  /*
   * The first gesture: make the context and buses inside it (so the browser lets them run), then start the room tone
   * once the gesture has done its work, so a click that opens an App has already paused the desk by then.
   */
  function onGesture(e) {
    GESTURES.forEach(function (t) { window.removeEventListener(t, onGesture, true); });
    armed = false;
    try {
      build();
    } catch (err) {
      console.warn('[NOEL] desk sound unavailable', err && err.message);
      return;
    }
    if (e.type === 'pointerdown') {
      var done = false;
      var later = function () {
        if (done) return;
        done = true;
        window.removeEventListener('pointerup', up, true);
        clearTimeout(fallback);
        setTimeout(startRoomIfShown, 0); // after the click this pointer makes (picking opens Apps on click)
      };
      var up = function () { later(); };
      var fallback = setTimeout(later, 1500);
      window.addEventListener('pointerup', up, true);
    } else {
      setTimeout(startRoomIfShown, 0); // after the key's own handlers (Enter on an App's Spot opens it)
    }
  }

  function build() {
    ac = NOEL.audio.context();
    bus = {
      desk: ac.createGain(),
      room: ac.createGain(),
      sfx: ac.createGain(),
      music: ac.createGain()
    };
    bus.desk.gain.value = paused ? 0 : 1;
    bus.room.gain.value = 0; // fades in when the room tone starts
    bus.sfx.gain.value = SFX.level;
    bus.room.connect(bus.desk);
    bus.sfx.connect(bus.desk);
    bus.music.connect(bus.desk);
    bus.desk.connect(NOEL.audio.master);
    started = true;
    if (!phone) buildBuffers();
  }

  /* The desk sounds' buffers, once. Without ZzFX (vendor/zzfx) the desk simply has no small sounds. */
  function buildBuffers() {
    buffers = {};
    var Z = window.ZZFX;
    if (!Z || typeof Z.buildSamples !== 'function') {
      console.warn('[NOEL] desk sounds unavailable: vendor/zzfx is not loaded');
      return;
    }
    Z.sampleRate = ac.sampleRate;
    SFX_NAMES.forEach(function (name) {
      var samples = Z.buildSamples.apply(Z, SFX[name]);
      if (!samples || !samples.length) return;
      var buffer = ac.createBuffer(1, samples.length, ac.sampleRate);
      buffer.getChannelData(0).set(samples);
      buffers[name] = buffer;
    });
  }

  /* Plays one desk sound (see the header). The one before it, if still sounding, fades out first. */
  function play(name) {
    if (!bus || phone || paused || !buffers || !buffers[name]) return;
    if (NOEL.audio.muted && NOEL.audio.muted()) return;
    stopVoice();
    var src = ac.createBufferSource();
    src.buffer = buffers[name];
    var gain = ac.createGain();
    src.connect(gain);
    gain.connect(bus.sfx);
    var v = { src: src, gain: gain };
    src.onended = function () {
      try { src.disconnect(); gain.disconnect(); } catch (e) { /* already disconnected */ }
      if (voice === v) voice = null;
    };
    voice = v;
    last = name;
    src.start();
  }

  /* Fades the playing desk sound out over SFX.fade and lets it go; it no longer counts as a voice. */
  function stopVoice() {
    var v = voice;
    if (!v) return;
    voice = null;
    var now = ac.currentTime;
    try {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setValueAtTime(v.gain.gain.value, now);
      v.gain.gain.linearRampToValueAtTime(0, now + SFX.fade);
      v.src.stop(now + SFX.fade + 0.002);
    } catch (e) { /* it had already ended */ }
  }

  function startRoomIfShown() {
    if (!paused) startRoom();
  }

  /* The room tone: built and started once, the first time the desk is showing after the first gesture. */
  function startRoom() {
    if (roomOn || !bus) return;
    roomOn = true;
    var now = ac.currentTime;

    // Wind: looped brown noise, lowpassed, its gain swaying with a slow gust.
    var wind = ac.createBufferSource();
    wind.buffer = brownNoise(ac, WIND_SECONDS);
    wind.loop = true;
    var lowpass = ac.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = SOUND.windCutoff;
    var windGain = ac.createGain();
    windGain.gain.value = 1;
    var gust = ac.createOscillator();
    gust.frequency.value = SOUND.gustRate;
    var gustDepth = ac.createGain();
    gustDepth.gain.value = SOUND.gustDepth;
    gust.connect(gustDepth);
    gustDepth.connect(windGain.gain);
    wind.connect(lowpass);
    lowpass.connect(windGain);
    windGain.connect(bus.room);

    // Crackle: sparse decaying clicks through a bandpass, set relative to the room bus so it lands at SOUND.crackle.
    var crackle = ac.createBufferSource();
    crackle.buffer = clicks(ac, CRACKLE_SECONDS);
    crackle.loop = true;
    var band = ac.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = SOUND.crackleBand;
    band.Q.value = SOUND.crackleQ;
    var crackleGain = ac.createGain();
    crackleGain.gain.value = SOUND.crackle / SOUND.room;
    crackle.connect(band);
    band.connect(crackleGain);
    crackleGain.connect(bus.room);

    wind.start(now);
    gust.start(now);
    crackle.start(now);

    var g = bus.room.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    g.linearRampToValueAtTime(SOUND.room, now + SOUND.fadeIn);
  }

  /* Brown noise (integrated white noise), normalised to a peak of 1, with the loop seam smoothed out. */
  function brownNoise(context, seconds) {
    var rate = context.sampleRate;
    var n = Math.floor(rate * seconds);
    var buffer = context.createBuffer(1, n, rate);
    var d = buffer.getChannelData(0);
    var last = 0;
    var peak = 0;
    for (var i = 0; i < n; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last;
    }
    // Remove the drift between the ends so the loop does not click: subtract a straight line from first to last.
    var a = d[0];
    var b = d[n - 1];
    for (i = 0; i < n; i++) {
      d[i] -= a + (b - a) * (i / (n - 1));
      if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    }
    if (peak > 0) for (i = 0; i < n; i++) d[i] /= peak;
    return buffer;
  }

  /* Sparse random clicks: about SOUND.crackleRate per second, each a few ms of decaying noise. */
  function clicks(context, seconds) {
    var rate = context.sampleRate;
    var n = Math.floor(rate * seconds);
    var buffer = context.createBuffer(1, n, rate);
    var d = buffer.getChannelData(0);
    var count = Math.round(SOUND.crackleRate * seconds);
    var burst = Math.floor(rate * SOUND.crackleDecay * 4); // the tail is negligible after four time constants
    for (var c = 0; c < count; c++) {
      var at = Math.floor(Math.random() * (n - burst));
      var amp = 0.3 + 0.7 * Math.random() * Math.random(); // mostly small, now and then a pop
      for (var i = 0; i < burst; i++) {
        d[at + i] += amp * (Math.random() * 2 - 1) * Math.exp(-i / (rate * SOUND.crackleDecay));
      }
    }
    return buffer;
  }

  function rampDesk(to) {
    if (!bus) return;
    var now = ac.currentTime;
    var g = bus.desk.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + SOUND.appFade);
  }

  /* An App was picked up: fade the desk's sound out. The context keeps running for the App. */
  function pause() {
    paused = true;
    rampDesk(0);
  }

  /* The App was put down: bring the desk back, and start the room tone if it was waiting for this. */
  function resume() {
    paused = false;
    rampDesk(1);
    if (bus && !roomOn) startRoom();
  }

  function state() {
    return {
      started: started,
      room: bus ? bus.room.gain.value : 0,
      paused: paused,
      phone: phone,
      voices: voice ? 1 : 0, // desk sounds playing on sfx now (one voice, never more)
      last: last             // the last desk sound played, or null
    };
  }

  NOEL.desk3d.sound = {
    SOUND: SOUND,
    SFX: SFX,
    enable: enable,
    play: play,
    buses: function () { return bus; },
    pause: pause,
    resume: resume,
    state: state
  };
})();
