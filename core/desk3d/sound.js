/*
 * core/desk3d/sound.js: the 3D desk's sound (phase 5). Daniel-owned.
 *
 * Silent until the visitor's first key or click (browsers block sound before it, and the opening is silent on
 * purpose). That gesture creates the desk's buses on the one shared mixer (core/audio.js; never another
 * AudioContext):
 *
 *   NOEL.audio.master <- desk <- room   (the room tone: wind and a faint fire crackle)
 *                             <- sfx    (small desk sounds: lift, ink, thump)
 *                     <- music  <- pan <- the carol player (carols.js), switched on by the boombox
 *
 * `desk` is what picking up an App fades out (over half a second) and putting it down brings back; Apps' own sound
 * goes straight to the master and is untouched. If an App is already open at the first gesture (a deep link, or the
 * click that opens one), the room tone waits until it is put down.
 * The room tone is made in code: looped brown noise under a lowpass with a slow gust, plus sparse clicks through a
 * bandpass for the crackle. No audio files.
 * Desk sounds: play('lift' | 'ink' | 'thump' | 'shake' | 'munch' | 'gulp' | 'burp' | 'pop', { rate }) plays one short sound
 * on `sfx` (rate: its speed and pitch, 1 as made, so bites and sips don't all sound the same), built once at the first gesture from a
 * ZzFX parameter list (vendor/zzfx: only its sample builder, never its own AudioContext). One voice: a new sound
 * fades the one before it out over 10 ms first, so a fast sweep across the desk never stacks. Silent before the first
 * gesture, while an App is open, on phones and under mute. The hooks: feel.js (ink, when a hover starts inking),
 * pickup.js (lift as a pick-up starts, thump as the landing settles), inspect.js (lift on open, thump once lowered),
 * globe.js (shake, when the held snow globe is tapped), treats.js (munch, gulp, burp and pop for the snacks; lift and thump
 * as a drink comes up and goes down).
 * Music: the boombox (boombox.js) is the one music source. Switching it on makes one carol player (once) on the music
 * bus; on/off play and stop it, next skips, the knob sets the level. While it plays the room tone ducks to half over
 * 0.8 s. On the desk it plays at volume x 0.6, panned toward where the boombox stands in the resting view (its screen x,
 * -1..1, x 0.6); while it is Inspected, centred at full volume. The music is on its own bus straight to the master, so
 * it plays on across the whole site: under every App too (centred there). While it plays, a small now-playing pill sits
 * at the top of the screen, over the desk and Apps alike, with the carol's name, Next and Stop.
 * group.userData.playing makes its speaker cones pulse.
 * Phones stay silent here (no room tone, no desk sounds) until the boombox is switched on, which starts the context
 * and the music only.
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
    crackleDecay: 0.004, // s: each click's decaying burst
    duck: 0.5,       // the room bus's share while a carol plays
    duckTime: 0.8,   // s: the duck's ramp, down and back
    musicDesk: 0.6,  // the music's level on the desk (x the boombox volume); full while Inspected
    musicPan: 0.6,   // how far toward the boombox's side of the screen the music pans on the desk
    musicMove: 0.3   // s: level and pan glide this long when the boombox is lifted or put back, or the knob turns
  };
  /* The desk sounds: ZzFX parameter lists (volume, randomness, frequency, attack, sustain, release, shape, ...). */
  var SFX = {
    level: 0.6,  // the sfx bus
    fade: 0.01,  // s: a new sound fades the one before it out this fast
    lift: [0.25, 0, 220, 0.01, 0.06, 0.12, 0, 0.6, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0.6], // a soft rising whoosh
    ink: [0.08, 0, 1800, 0, 0.02, 0.04, 4, 0.2, 0, 0, 0, 0, 0, 0.6],               // a tiny pencil scratch
    thump: [0.35, 0, 90, 0, 0.02, 0.09, 1, 2, -2],                                 // a felt-padded thunk
    shake: [0.3, 0.05, 900, 0.03, 0.12, 0.25, 4, 0, 0, 0, 0, 0, 0, 1.5, 0, 0, 0, 0.6, 0, 0.35], // the snow globe: a glassy swish
    munch: [0.5, 0.2, 240, 0, 0.03, 0.06, 4, 1.5, 0, 0, 0, 0, 0, 7, 0, 0.2], // a bite of cookie: a short crunch
    gulp: [0.45, 0.05, 160, 0.01, 0.04, 0.08, 0, 1.2, 10],                // a swallow of milk or coffee
    burp: [0.35, 0.05, 85, 0.02, 0.12, 0.14, 2, 1.6, -1, 0, 0, 0, 0, 0.6, 14], // a small one, after a cookie
    pop: [0.18, 0, 1300, 0, 0.01, 0.07, 0, 2, 0, 0, 400, 0.03]            // a cookie back on the plate
  };
  var SFX_NAMES = ['lift', 'ink', 'thump', 'shake', 'munch', 'gulp', 'burp', 'pop'];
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
  var sceneApi = null;
  var listening = false;  // the boombox and Inspect are being watched
  var boomboxMesh = null; // the boombox Object (objectsReady), if the roster has one
  var player = null;      // the one carol player, made the first time the boombox is switched on
  var panner = null;      // StereoPannerNode between the player and the music bus (null where unsupported)
  var musicOn = false;    // the boombox is on
  var volume = 0.6;       // the boombox's volume knob (0..1)
  var track = 0;          // the boombox's track counter, to spot a press of next
  var heldBoombox = false; // the boombox is being Inspected
  var spot = null;        // THREE.Vector3: where the boombox stands, for the pan (reused)

  function isPhone() {
    var mm = window.matchMedia;
    var coarseOnly = !!mm && mm('(pointer: coarse)').matches && !mm('(any-pointer: fine)').matches;
    return !!(NOEL.fullscreen && NOEL.fullscreen.isPhone && NOEL.fullscreen.isPhone()) || coarseOnly;
  }

  function enable(scene) {
    sceneApi = scene;
    phone = isPhone();
    if (!listening) {
      listening = true;
      if (NOEL.desk3d.boombox) {
        var b = NOEL.desk3d.boombox.state();
        volume = b.volume;
        track = b.track;
        NOEL.desk3d.boombox.onChange(onBoombox);
      }
      scene.onFrame(watchInspect);
    }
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
    if (bus) return;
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
    bus.music.gain.value = volume * SOUND.musicDesk;
    bus.room.connect(bus.desk);
    bus.sfx.connect(bus.desk);
    bus.music.connect(NOEL.audio.master); // not through `desk`: the carols play on under Apps
    bus.desk.connect(NOEL.audio.master);
    started = true;
    if (!phone) buildBuffers();
  }

  /* The buses now, whatever the first gesture is doing (the boombox's on press, on phones too). False if no sound. */
  function ensure() {
    if (bus) return true;
    try {
      build();
    } catch (err) {
      console.warn('[NOEL] desk sound unavailable', err && err.message);
      return false;
    }
    return true;
  }

  var SFX_ZZFX_VOLUME = 0.3; // upstream ZZFX.volume: the parameter lists sound as they do in the ZzFX designer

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
      for (var i = 0; i < samples.length; i++) samples[i] *= SFX_ZZFX_VOLUME; // ZzFX's own master volume (playSamples), which the port leaves out
      buffer.getChannelData(0).set(samples);
      buffers[name] = buffer;
    });
  }

  /* Plays one desk sound (see the header). The one before it, if still sounding, fades out first. */
  function play(name, opts) {
    if (!bus || phone || paused || !buffers || !buffers[name]) return;
    if (NOEL.audio.muted && NOEL.audio.muted()) return;
    stopVoice();
    var src = ac.createBufferSource();
    src.buffer = buffers[name];
    if (opts && opts.rate > 0) src.playbackRate.value = opts.rate;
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

  /* After the first gesture: start the room tone, unless that gesture began picking up an App (the float runs ~1 s
   * before the App opens and pauses the desk). Then wait: put down's resume() starts it, or, if the float was
   * cancelled, the next check once the pick-up is idle again. */
  function startRoomIfShown() {
    if (paused) return;
    var pk = NOEL.desk3d.pickup;
    if (pk && pk.state().phase !== 'idle') { setTimeout(startRoomIfShown, 250); return; }
    startRoom();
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
    g.linearRampToValueAtTime(roomLevel(), now + SOUND.fadeIn);
  }

  /* The room bus's level: ducked to half while a carol plays. */
  function roomLevel() { return SOUND.room * (musicOn ? SOUND.duck : 1); }

  function duck() {
    if (!bus || !roomOn) return; // a room tone yet to start fades in to the right level by itself
    glide(bus.room.gain, roomLevel(), SOUND.duckTime);
  }

  /* Ramps a param from wherever it is now to `to` over `seconds`. */
  function glide(param, to, seconds) {
    var now = ac.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(to, now + seconds);
  }

  /* ------------------------------------------------------------------ the boombox's music */

  /* desk3d.js, once the Objects exist: where the boombox stands (for the pan), and its group (for the cones). */
  function objectsReady(objects) {
    boomboxMesh = objects.byId('boombox') || null;
    if (boomboxMesh) spot = boomboxMesh.position.clone(); // on its Spot now, in scene space
  }

  /* The pan from the boombox's resting screen x (-1 left .. 1 right), x SOUND.musicPan. Rare (not per frame). */
  function restingPan() {
    if (!spot || !sceneApi) return 0;
    var v = spot.clone().project(sceneApi.restCamera());
    return Math.max(-1, Math.min(1, v.x)) * SOUND.musicPan;
  }

  /* Level and pan: full and centred while Inspected, quieter and to its side on the desk, centred under an App. */
  function applyMusic(seconds) {
    if (!bus) return;
    var t = seconds === undefined ? SOUND.musicMove : seconds;
    glide(bus.music.gain, volume * (heldBoombox ? 1 : SOUND.musicDesk), t);
    if (panner) glide(panner.pan, heldBoombox || paused ? 0 : restingPan(), t);
  }

  function makePlayer() {
    if (player) return true;
    if (!NOEL.desk3d.carols || !ensure()) return false;
    var out = bus.music;
    if (typeof ac.createStereoPanner === 'function') {
      panner = ac.createStereoPanner();
      panner.connect(bus.music);
      out = panner;
    }
    player = NOEL.desk3d.carols.createPlayer(ac, out);
    NOEL.desk3d.carols.player = player; // the one player, for anyone (the check) who wants its position
    applyMusic(0);
    return true;
  }

  function setPlaying(on) {
    if (boomboxMesh) boomboxMesh.userData.playing = on; // the cones pulse (boombox.js)
  }

  /* The boombox's controls changed (boombox.js): on/off, next, volume. */
  function onBoombox(st) {
    var skipped = st.track !== track;
    var first = false; // this press made the player and started it on the boombox's (already current) track
    track = st.track;
    if (st.volume !== volume) {
      volume = st.volume;
      applyMusic();
    }
    if (st.on && !musicOn) {
      first = !player;
      if (!makePlayer()) return;
      musicOn = true;
      if (first) player.play(st.track); else player.play(); // the first time from the boombox's track, then its own
      setPlaying(true);
      duck();
    } else if (!st.on && musicOn) {
      musicOn = false;
      player.stop();
      setPlaying(false);
      duck();
    }
    if (skipped && player && !first) player.next(); // while off it only moves the player's track on
    syncPill();
  }

  /* ------------------------------------------------------------------ the now-playing pill */

  var pill = null;
  var pillTitle = null;
  var pillTrack = -1;
  var pillTimer = 0;
  var ICON_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6.5v11l7.5-5.5z"/><path d="M15.5 6.5h2v11h-2z"/></svg>';
  var ICON_STOP = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="7" y="7" width="10" height="10" rx="1.6"/></svg>';

  function carolTitle(i) {
    var list = NOEL.desk3d.carols && NOEL.desk3d.carols.list;
    return list && list[i] ? list[i].title : 'A carol';
  }

  function makePill() {
    pill = document.createElement('div');
    pill.className = 'carol-pill';
    pill.setAttribute('role', 'region');
    pill.setAttribute('aria-label', 'Boombox');
    pill.innerHTML =
      '<span class="carol-pill__bars" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="carol-pill__text"><span class="carol-pill__kicker">Boombox</span><span class="carol-pill__title" aria-live="polite"></span></span>' +
      '<button type="button" class="carol-pill__btn" data-next aria-label="Next carol" title="Next carol">' + ICON_NEXT + '</button>' +
      '<button type="button" class="carol-pill__btn carol-pill__stop" data-stop aria-label="Stop the music" title="Stop the music">' + ICON_STOP + '</button>';
    pillTitle = pill.querySelector('.carol-pill__title');
    pill.querySelector('[data-next]').addEventListener('click', function () {
      if (NOEL.desk3d.boombox && NOEL.desk3d.boombox.next) NOEL.desk3d.boombox.next();
    });
    pill.querySelector('[data-stop]').addEventListener('click', function () {
      if (NOEL.desk3d.boombox && NOEL.desk3d.boombox.setOn) NOEL.desk3d.boombox.setOn(false);
    });
    document.body.appendChild(pill);
  }

  /* Shown while the boombox is on; the title follows the player (one carol rolls into the next by itself). */
  function syncPill() {
    if (musicOn && !pill) makePill();
    if (!pill) return;
    clearInterval(pillTimer);
    pillTimer = 0;
    if (musicOn) {
      pill.hidden = false;
      requestAnimationFrame(function () { if (pill && musicOn) pill.classList.add('is-open'); });
      updatePillTitle();
      pillTimer = setInterval(updatePillTitle, 1000);
    } else {
      pill.classList.remove('is-open');
      setTimeout(function () { if (pill && !musicOn) pill.hidden = true; }, 260);
    }
  }

  function updatePillTitle() {
    if (!pill || !player) return;
    var t = player.position().track;
    if (t === pillTrack) return;
    pillTrack = t;
    pillTitle.textContent = carolTitle(t);
  }

  /* A scene frame: has the boombox just been lifted into Inspect, or started back to the desk? Allocates nothing. */
  function watchInspect() {
    var held = NOEL.desk3d.inspect ? NOEL.desk3d.inspect.current() === 'boombox' : false;
    if (held === heldBoombox) return;
    heldBoombox = held;
    applyMusic();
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

  /* An App was picked up: fade the desk's sound out (the carols play on, centred). The context keeps running. */
  function pause() {
    paused = true;
    rampDesk(0);
    applyMusic();
  }

  /* The App was put down: bring the desk back, and start the room tone if it was waiting for this. */
  function resume() {
    paused = false;
    rampDesk(1);
    applyMusic();
    if (bus && !roomOn && !phone) startRoom(); // phones: the boombox may have made the buses, but no room tone
  }

  function state() {
    return {
      started: started,
      room: bus ? bus.room.gain.value : 0,
      paused: paused,
      phone: phone,
      voices: voice ? 1 : 0, // desk sounds playing on sfx now (one voice, never more)
      last: last,            // the last desk sound played, or null
      music: {
        on: musicOn,
        playing: !!player && player.playing(),
        position: player ? player.position() : null, // { track, beat }
        level: bus ? bus.music.gain.value : 0,
        pan: panner ? panner.pan.value : 0,
        held: heldBoombox
      },
      scheduled: player ? player._debug.scheduled : 0, // carol notes scheduled since the last play()
      lastTick: player ? player._debug.lastTick : null,
      jumpClock: function (seconds) { if (player) player._debug.jumpClock(seconds); } // pretend the tab slept
    };
  }

  NOEL.desk3d.sound = {
    SOUND: SOUND,
    SFX: SFX,
    enable: enable,
    play: play,
    objectsReady: objectsReady,
    buses: function () { return bus; },
    pause: pause,
    resume: resume,
    state: state
  };
})();
