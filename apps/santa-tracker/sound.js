/* Santa Tracker sounds: small synthesized cues through the desk's shared mixer (ctx.audio), no audio files.
 * tick (last seconds of the vote), chime (city locked), whoosh (take-off), pop (parachute opens),
 * burst (presents everywhere), thunk (an "Approved" stamp), notes (the wish sheet's chimes). */
function createSantaTrackerSound(audio) {
  const ac = audio && audio.context;
  const out = audio && audio.output;
  const live = new Set();
  if (!ac || !out) {
    const quiet = () => {};
    return { tick: quiet, chime: quiet, whoosh: quiet, pop: quiet, burst: quiet, thunk: quiet, boost: quiet, notes: quiet, dispose: quiet };
  }

  let noiseBuffer = null;
  function noise() {
    if (!noiseBuffer) {
      noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    return src;
  }

  function play(src, gain, start, stop, via) {
    if (via) { src.connect(via); via.connect(gain); } else src.connect(gain);
    gain.connect(out);
    live.add(src);
    src.onended = () => { live.delete(src); gain.disconnect(); };
    src.start(start);
    src.stop(stop);
  }

  function tone(freq, { at = 0, dur = 0.3, peak = 0.12, type = 'sine', slide = 0 } = {}) {
    const t = ac.currentTime + at;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    play(osc, g, t, t + dur + 0.05);
  }

  function hiss({ at = 0, dur = 0.6, peak = 0.1, from = 400, to = 2400, q = 0.9, type = 'bandpass' } = {}) {
    const t = ac.currentTime + at;
    const src = noise();
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    play(src, g, t, t + dur + 0.05, f);
  }

  let lastBoost = 0, lastNotes = 0;
  return {
    /* A little rising chord, the same cue Wishlist Globe plays on its wish sheet. */
    notes(freqs, peak = 0.04, dur = 0.5) {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const now = ac.currentTime;
      if (now - lastNotes < 0.07) return;
      lastNotes = now;
      freqs.forEach((f, i) => tone(f, { at: i * 0.07, dur, peak }));
    },
    tick(final) { tone(final ? 1320 : 990, { dur: 0.08, peak: final ? 0.07 : 0.045, type: 'triangle' }); },
    chime() {
      tone(784, { dur: 0.9, peak: 0.08 });
      tone(1175, { at: 0.11, dur: 1.1, peak: 0.07 });
      tone(1568, { at: 0.22, dur: 1.2, peak: 0.05 });
    },
    whoosh(strength = 1) { hiss({ dur: 1.4, peak: 0.09 * strength, from: 300, to: 3200 }); },
    boost() {
      const now = ac.currentTime;
      if (now - lastBoost < 0.09) return;
      lastBoost = now;
      tone(1400 + Math.random() * 600, { dur: 0.12, peak: 0.03, type: 'triangle' });
    },
    pop() {
      hiss({ dur: 0.35, peak: 0.12, from: 1800, to: 500, q: 0.7 });
      tone(180, { dur: 0.25, peak: 0.08, slide: 0.6 });
    },
    burst() {
      tone(90, { dur: 0.7, peak: 0.16, slide: 0.5 });
      hiss({ dur: 0.9, peak: 0.08, from: 4000, to: 900, q: 0.5 });
      const notes = [1568, 1976, 2349, 2637, 3136, 2093, 2794];
      notes.forEach((f, i) => tone(f, { at: 0.05 + i * 0.07 + Math.random() * 0.04, dur: 0.5, peak: 0.035 }));
    },
    thunk(first) {
      tone(first ? 120 : 140, { dur: 0.18, peak: first ? 0.16 : 0.11, slide: 0.55 });
      hiss({ dur: 0.12, peak: first ? 0.08 : 0.05, from: 900, to: 300, q: 0.6, type: 'lowpass' });
    },
    dispose() {
      live.forEach(src => { try { src.stop(); } catch (error) { /* already stopped */ } });
      live.clear();
    }
  };
}
