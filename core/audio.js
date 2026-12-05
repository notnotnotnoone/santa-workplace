/*
 * core/audio.js: the shared mixer. Daniel-owned.
 *
 * The only AudioContext in the OS. Apps never create their own (the check rejects it); they reach sound
 * through ctx.audio, which hands each app a private gain node wired into one master bus. That keeps the
 * browser's audio-context limit safe, lets later phases duck or mute everything in one place, and lets a
 * closing window fade out and disconnect cleanly.
 *
 * Lazy on purpose: no context exists until an app first touches ctx.audio, so a silent desk costs nothing
 * and avoids creating a context the visitor never needed. Once it exists it is resumed on the first gesture
 * (pointer, key, click or touch) anywhere, because browsers may keep it suspended until the visitor interacts.
 *
 * Classic script on purpose (see core/noel.js). Loaded after core/manifest.js; used by createCtx in noel.js.
 */
(function () {
  'use strict';

  var FADE_SECONDS = 0.03; // per-app output ramps to silence over this long before it is disconnected
  var FADE_MS = 40;        // a hair longer than the ramp, so the disconnect never clips it

  var audioContext = null;
  var live = []; // per-app outputs that have not been disconnected yet

  function context() {
    if (audioContext) return audioContext;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) throw new Error('[NOEL] this browser has no Web Audio');
    audioContext = new Ctor();
    api.master = audioContext.createGain();
    api.master.connect(audioContext.destination);
    armResume();
    return audioContext;
  }

  /*
   * Browsers keep a new context suspended until the visitor has interacted, and only some events count:
   * a touch pointerdown does not in Chrome, and iOS wants touchend/click. So listen for all of them and
   * try resume() on each one, and only let go once the context is actually running (it may also drop back
   * to suspended/interrupted, e.g. after a phone call; the listeners simply stay until it is running again).
   * Armed by context() only, so a gesture alone never creates a context.
   */
  var GESTURES = ['pointerdown', 'pointerup', 'keydown', 'click', 'touchend'];

  function armResume() {
    var ac = audioContext;
    var armed = true;
    function disarm() {
      if (!armed) return;
      armed = false;
      GESTURES.forEach(function (t) { window.removeEventListener(t, attempt, true); });
    }
    function attempt() {
      if (ac.state === 'running') return disarm();
      var p;
      try { p = ac.resume(); } catch (e) { return; }
      if (p && p.then) p.then(function () { if (ac.state === 'running') disarm(); }, function () { /* still blocked: wait for the next gesture */ });
    }
    GESTURES.forEach(function (t) { window.addEventListener(t, attempt, true); });
    // The click that opened the app may already count as activation, so try straight away too.
    attempt();
  }

  /* A per-app gain node on the master bus. dispose() fades it out over 30 ms, then disconnects it. */
  function outputFor(id) {
    var ac = context();
    var gain = ac.createGain();
    gain.connect(api.master);
    var entry = { id: id, output: gain };
    live.push(entry);

    var disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      var now = ac.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
      } catch (e) { /* the ramp is cosmetic; the disconnect below is what matters */ }
      setTimeout(function () {
        try { gain.disconnect(); } catch (e) { /* already disconnected */ }
        var i = live.indexOf(entry);
        if (i !== -1) live.splice(i, 1);
      }, FADE_MS);
    }

    return { output: gain, dispose: dispose };
  }

  var api = {
    context: context,
    master: null, // the master bus; null until the context exists
    outputFor: outputFor,
    _debug: {
      outputs: function () { return live.length; }
    }
  };

  NOEL.audio = api;
})();
