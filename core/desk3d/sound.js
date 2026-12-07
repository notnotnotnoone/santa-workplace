/*
 * core/desk3d/sound.js: the 3D desk's sound (phase 5). Daniel-owned.
 *
 * Silent until the visitor's first key or click (browsers block sound before it, and the opening is silent on
 * purpose). That gesture creates the desk's buses on the one shared mixer (core/audio.js; never another
 * AudioContext):
 *
 *   NOEL.audio.master <- desk <- room   (the room tone: wind and a faint fire crackle)
 *                             <- sfx    (small desk sounds, later)
 *                             <- music  (the boombox's carols, later)
 *
 * `desk` is what picking up an App fades out (over half a second) and putting it down brings back; Apps' own sound
 * goes straight to the master and is untouched. If an App is already open at the first gesture (a deep link, or the
 * click that opens one), the room tone waits until it is put down.
 * The room tone is made in code: looped brown noise under a lowpass with a slow gust, plus sparse clicks through a
 * bandpass for the crackle. No audio files.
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
    bus.room.connect(bus.desk);
    bus.sfx.connect(bus.desk);
    bus.music.connect(bus.desk);
    bus.desk.connect(NOEL.audio.master);
    started = true;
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
      phone: phone
    };
  }

  NOEL.desk3d.sound = {
    SOUND: SOUND,
    enable: enable,
    buses: function () { return bus; },
    pause: pause,
    resume: resume,
    state: state
  };
})();
