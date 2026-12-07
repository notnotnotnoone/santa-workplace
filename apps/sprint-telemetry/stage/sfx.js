/*
 * apps/sprint-telemetry/sfx.js
 * Tiny tactile synth cues for the stage show. Off by default; M toggles (app.js owns the key).
 *
 *   var sfx = STX.createSfx(ctx.audio, ctx.store);  // store is optional: without it the on/off lives in memory
 *   sfx.enabled            // live: true when sound is on
 *   sfx.toggle()           // flips it, saves it under the store key 'sound', returns the new state
 *   sfx.thud()             // book drop: a low sine falling ~0.25 s with a soft paper tick
 *   sfx.chime()            // MERGED stamp: two soft sine partials
 *   sfx.bass()             // the Act III failure: ~55 Hz for 0.4 s
 *   sfx.bright()           // ALL CHECKS PASSED: a rising triad
 *
 * Every node is made on demand and wired into ctx.audio.output only (never a new audio context). Every source has its
 * stop() scheduled the moment it starts and disconnects itself when it ends, so nothing outlives its sound; core
 * fades and disconnects the app's output when the window closes.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};

  var MAX_VOICES = 24; // a presenter mashing the clicker never piles up sound

  STX.createSfx = function (audio, store) {
    var canStore = !!(store && typeof store.get === 'function' && typeof store.set === 'function');
    var enabled = canStore ? store.get('sound', false) === true : false;
    var live = [];
    var noiseBuffer = null;

    function ac() {
      var c = audio && audio.context;
      if (!c || !audio.output || c.state === 'closed') return null;
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        try { c.resume(); } catch (e) { /* the next gesture resumes it (core/audio.js) */ }
      }
      return c;
    }

    function release(nodes) {
      for (var i = 0; i < nodes.length; i++) {
        try { nodes[i].disconnect(); } catch (e) { /* already gone */ }
      }
    }

    /* A source plus its chain: starts at `at`, stop() scheduled at `end`, everything let go when it ends. */
    function run(src, chain, at, end) {
      var entry = { src: src, nodes: [src].concat(chain) };
      live.push(entry);
      src.onended = function () {
        src.onended = null;
        var idx = live.indexOf(entry);
        if (idx >= 0) live.splice(idx, 1);
        release(entry.nodes);
      };
      src.start(at);
      src.stop(end);
    }

    /* Gain envelope: a quick attack to `peak`, then an exponential fall to silence by `end`. */
    function envelope(c, at, attack, peak, end) {
      var gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      gain.connect(audio.output);
      return gain;
    }

    function tone(c, type, freq, at, attack, peak, length, freqEnd) {
      var end = at + length;
      var osc = c.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, at);
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, end);
      var gain = envelope(c, at, attack, peak, end);
      osc.connect(gain);
      run(osc, [gain], at, end + 0.02);
    }

    function noise(c, at, length, peak, cutoff) {
      if (!noiseBuffer || noiseBuffer.sampleRate !== c.sampleRate) {
        var frames = Math.ceil(c.sampleRate * 0.08);
        noiseBuffer = c.createBuffer(1, frames, c.sampleRate);
        var data = noiseBuffer.getChannelData(0);
        for (var i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
      }
      var end = at + length;
      var src = c.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, at);
      var gain = envelope(c, at, 0.002, peak, end);
      src.connect(filter);
      filter.connect(gain);
      run(src, [filter, gain], at, end + 0.02);
    }

    /* Wraps a cue: silent when off, when there is no audio, or when too many voices are already sounding. */
    function cue(fn) {
      return function () {
        if (!enabled || live.length >= MAX_VOICES) return;
        var c = ac();
        if (!c) return;
        try { fn(c, c.currentTime + 0.005); } catch (e) { /* a sound cue never breaks the show */ }
      };
    }

    var api = {
      toggle: function () {
        enabled = !enabled;
        if (canStore) store.set('sound', enabled);
        if (enabled) ac(); // the M press is a gesture: wake the shared context now
        else api.stopAll();
        return enabled;
      },

      /* Silences anything still ringing (also used when sound is switched off). */
      stopAll: function () {
        var c = audio && audio.context;
        var now = c ? c.currentTime : 0;
        live.slice().forEach(function (entry) {
          try { entry.src.stop(now); } catch (e) { /* already stopped */ }
        });
      },

      thud: cue(function (c, at) {
        tone(c, 'sine', 150, at, 0.004, 0.5, 0.25, 46);
        noise(c, at, 0.05, 0.08, 900);
      }),

      chime: cue(function (c, at) {
        tone(c, 'sine', 987.77, at, 0.006, 0.11, 1.3);           // B5
        tone(c, 'sine', 1479.98, at + 0.012, 0.006, 0.055, 0.9); // F#6, a fifth above
      }),

      bass: cue(function (c, at) {
        tone(c, 'sine', 55, at, 0.012, 0.55, 0.4);
        tone(c, 'sine', 110, at, 0.012, 0.12, 0.3); // the octave, so laptop speakers carry it
      }),

      bright: cue(function (c, at) {
        tone(c, 'sine', 523.25, at, 0.008, 0.1, 0.55);        // C5
        tone(c, 'sine', 659.25, at + 0.07, 0.008, 0.1, 0.55); // E5
        tone(c, 'sine', 783.99, at + 0.14, 0.008, 0.11, 0.9); // G5, rings longest
      })
    };

    Object.defineProperty(api, 'enabled', { enumerable: true, get: function () { return enabled; } });
    return api;
  };
})();
