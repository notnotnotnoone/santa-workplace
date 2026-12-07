/*
 * apps/sled-grand-prix/sound.js
 * Small synthesized sounds on the shared mixer (ctx.audio). Never creates its own AudioContext.
 * Classic script; exposes window.__NOEL_SGP_SOUND.
 */
(function () {
  'use strict';

  function createSound(ctx) {
    var muted = false;
    var live = [];

    function ready() {
      var a = ctx.audio;
      if (muted || !a || !a.context || !a.output) return null;
      return a.context.state === 'running' ? a.context : null;
    }

    function track(node, end) {
      live.push(node);
      node.onended = function () { var i = live.indexOf(node); if (i !== -1) live.splice(i, 1); };
      node.start();
      node.stop(end);
    }

    function tone(freq, endFreq, dur, type, vol, delay) {
      var ac = ready();
      if (!ac) return;
      var t = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator(), g = ac.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(ctx.audio.output);
      live.push(osc);
      osc.onended = function () { var i = live.indexOf(osc); if (i !== -1) live.splice(i, 1); };
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    function noise(dur, freq, q, vol) {
      var ac = ready();
      if (!ac) return;
      var len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = buf;
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(ctx.audio.output);
      track(src, ac.currentTime + dur);
    }

    var api = {
      bell: function (accent) {           // one sleigh-bell jingle on the beat
        noise(0.09, 6200, 6, accent ? 0.16 : 0.09);
        tone(2637, 0, 0.12, 'sine', accent ? 0.05 : 0.03);
      },
      boost: function () { tone(220, 880, 0.38, 'sawtooth', 0.05); noise(0.3, 1800, 1.2, 0.08); },
      throw: function () { tone(900, 380, 0.22, 'sine', 0.04); },
      hit: function () { tone(160, 60, 0.28, 'sine', 0.16); noise(0.22, 700, 0.8, 0.2); },
      shield: function () { tone(660, 0, 0.5, 'sine', 0.05); tone(990, 0, 0.5, 'sine', 0.04, 0.04); },
      glance: function () { tone(1760, 1200, 0.2, 'triangle', 0.07); },
      fanfare: function () {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0, 0.42, 'triangle', 0.07, i * 0.13); });
      },
      go: function () { tone(880, 0, 0.35, 'square', 0.04); },
      tick: function () { tone(440, 0, 0.12, 'square', 0.03); },
      setMuted: function (m) { muted = !!m; if (muted) api.stop(); },
      isMuted: function () { return muted; },
      stop: function () {
        live.splice(0).forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } });
      }
    };
    ctx.cleanup(api.stop);
    return api;
  }

  window.__NOEL_SGP_SOUND = { createSound: createSound };
})();
