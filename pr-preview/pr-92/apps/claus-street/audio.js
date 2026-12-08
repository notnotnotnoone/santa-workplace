/* Claus Street: procedural sound, built only on the shared mixer (ctx.audio.context -> ctx.audio.output).
 * A brass exchange bell, crisp fill ticks, a low whale ping, a liquidation buzzer, the power-hour tick, and the
 * Insider Tip pips and floor hit.
 * Respects mute; every live source is stopped on dispose. Exposes window.ClausStreetAudio.create(ctx). */
window.ClausStreetAudio = (() => {
  function create(ctx, startMuted) {
    let muted = !!startMuted;
    let armed = false;
    const live = new Set();
    let bus = null;

    function out() {
      if (muted || !armed) return null;
      const a = ctx.audio;
      if (!a) return null;
      if (!bus) {
        bus = a.context.createGain();
        bus.gain.value = 0.55;
        bus.connect(a.output);
      }
      return { ac: a.context, bus };
    }

    function voice(type, freq, start, dur, peak, dest, glideTo) {
      const { ac } = dest;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + dur);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g);
      g.connect(dest.bus);
      osc.start(start);
      osc.stop(start + dur + 0.05);
      live.add(osc);
      osc.onended = () => { live.delete(osc); osc.disconnect(); g.disconnect(); };
    }

    /* A struck brass bell: inharmonic partials with long, staggered decays. */
    function bell(strikes) {
      const d = out();
      if (!d) return;
      const base = 523.25;
      const partials = [[0.5, 0.22, 2.6], [1, 0.3, 2.2], [1.183, 0.16, 1.7], [1.506, 0.12, 1.4], [2, 0.1, 1.1], [2.74, 0.06, 0.8], [3.76, 0.04, 0.5]];
      for (let s = 0; s < (strikes || 1); s++) {
        const t = d.ac.currentTime + 0.02 + s * 0.42;
        partials.forEach(([r, amp, dur]) => voice('sine', base * r, t, dur, amp * 0.5, d));
        voice('triangle', base * 4.2, t, 0.06, 0.05, d);
      }
    }

    function fill(side) {
      const d = out();
      if (!d) return;
      const t = d.ac.currentTime + 0.005;
      const f = side === 'buy' ? 1320 : 880;
      voice('triangle', f, t, 0.07, 0.16, d);
      voice('sine', f * (side === 'buy' ? 1.5 : 0.75), t + 0.05, 0.09, 0.1, d);
    }

    function whale() {
      const d = out();
      if (!d) return;
      const t = d.ac.currentTime + 0.01;
      voice('sine', 98, t, 0.7, 0.32, d, 73);
      voice('sine', 196, t, 0.35, 0.08, d);
    }

    function liquidation() {
      const d = out();
      if (!d) return;
      const t = d.ac.currentTime + 0.01;
      voice('sawtooth', 220, t, 0.42, 0.09, d, 70);
      voice('square', 110, t + 0.02, 0.38, 0.05, d, 55);
    }

    function payday() {
      const d = out();
      if (!d) return;
      const t = d.ac.currentTime + 0.01;
      [784, 988, 1175, 1568].forEach((f, i) => voice('triangle', f, t + i * 0.06, 0.22, 0.12, d));
    }

    /* A tip lands on your wire: two quick teletype pips and a soft rising tone. */
    function tip() {
      const d = out();
      if (!d) return;
      const t = d.ac.currentTime + 0.01;
      voice('square', 1568, t, 0.05, 0.05, d);
      voice('square', 2093, t + 0.08, 0.06, 0.05, d);
      voice('sine', 660, t + 0.12, 0.35, 0.09, d, 990);
    }

    /* The tip goes public: a low thud under a bright brass stab, the sound of the floor waking up. */
    function hit() {
      const d = out();
      if (!d) return;
      const t = d.ac.currentTime + 0.01;
      voice('sine', 130, t, 0.45, 0.3, d, 65);
      [523.25, 659.25, 783.99].forEach(f => voice('triangle', f, t + 0.02, 0.5, 0.08, d));
    }

    function tick() {
      const d = out();
      if (!d) return;
      voice('square', 1760, d.ac.currentTime + 0.005, 0.03, 0.035, d);
    }

    function setMuted(m) {
      muted = m;
      if (m) stopAll();
    }

    function stopAll() {
      live.forEach(o => { try { o.stop(); } catch (e) { /* already stopped */ } });
      live.clear();
    }

    function dispose() {
      stopAll();
      if (bus) { bus.disconnect(); bus = null; }
    }

    return { arm: () => { armed = true; }, bell, fill, whale, liquidation, payday, tick, tip, hit, setMuted, isMuted: () => muted, dispose };
  }

  return { create };
})();
