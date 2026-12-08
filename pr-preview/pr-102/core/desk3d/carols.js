/*
 * core/desk3d/carols.js: the boombox's music. Five public-domain carols, a music-box voice and a lookahead scheduler.
 * Daniel-owned.
 * No audio files: every note is synthesised. createPlayer(context, output) plays into whatever node it is given (the
 * desk's music bus); it never makes an AudioContext of its own.
 *
 *   NOEL.desk3d.carols.list                  [{ title, bpm, notes: [[midi|null, beats], ...], bass: [...] }]
 *   NOEL.desk3d.carols.createPlayer(ac, out) { play(i), stop(), next(), pause(), resume(), playing(), position() }
 *
 * Scheduling: a 25 ms interval schedules notes up to 0.12 s ahead on the audio clock, never more than 0.25 s of
 * music per tick. If the clock ran on without us (a hidden tab throttles timers), the next tick resyncs to "now" and
 * carries on from the note it had reached, instead of firing every missed note at once. pause() stops the interval,
 * silences notes not yet sounding and remembers the beat; resume() carries on from it. One carol follows another.
 * _debug is for tools/check-carols.mjs: tick(t) pretends the clock reads t and runs one tick (an OfflineAudioContext's
 * clock does not move on its own); jumpClock(s) pretends the clock leapt ahead.
 * Classic script; loads after desk3d.js.
 */
(function () {
  'use strict';

  var TICK_MS = 25;      // scheduler interval
  var AHEAD = 0.12;      // schedule notes this far ahead of the clock (s)
  var MAX_PER_TICK = 0.25; // never schedule more than this much music in one tick (s)
  var LEAD = 0.05;       // a (re)start begins this far after "now", so its first note is never late
  var GAP = 1.5;         // silence between one carol and the next (s)

  var VOICE = {
    attack: 0.002,       // s
    decay: 0.9,          // s to near silence (exponential)
    floor: 0.001,        // the level the decay ramps down to before the note stops
    harmonics: [0, 1, 0.16, 0.07], // sine plus a quiet 2nd and 3rd harmonic (index = harmonic number)
    melody: 0.2,         // peak gain of a tune note (with the harmonics, about 0.25)
    bass: 0.13           // peak gain of a bass note
  };

  /* ---------------------------------------------------------------- tune data */

  var STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  /* 'G4:1.5 A4:0.5 | r:1 ...' -> [[67, 1.5], [69, 0.5], [null, 1]]. Duration defaults to one beat; '|' is a bar line. */
  function tune(src) {
    var out = [];
    src.split(/[\s|]+/).forEach(function (tok) {
      if (!tok) return;
      var m = /^(?:([A-G])(#|b)?(\d)|r)(?::([\d.]+))?$/.exec(tok);
      if (!m) throw new Error('[NOEL] carols: bad note ' + tok);
      var beats = m[4] ? parseFloat(m[4]) : 1;
      var midi = m[1] ? 12 * (parseInt(m[3], 10) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null;
      out.push([midi, beats]);
    });
    return out;
  }

  /*
   * A bass line from one chord per bar: 'G' plays the root then the fifth, 'C.D' plays two roots, '-1' rests one beat
   * (a pickup). split says how a bar divides: [2, 2] in 4/4, [2, 1] in 3/4 (a two-root bar is [1, 2] there, the change
   * landing where the tune's harmony does), [1.5, 1.5] for Silent Night's 6/8 (counted in quarter-note beats).
   */
  var ROOTS = { C: 48, 'C#': 49, D: 50, Eb: 51, E: 52, F: 53, 'F#': 54, G: 43, Ab: 44, A: 45, Bb: 46, B: 47 };
  function bass(src, split, twoSplit) {
    var out = [];
    src.split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      if (tok.charAt(0) === '-') { out.push([null, parseFloat(tok.slice(1))]); return; }
      var parts = tok.split('.');
      if (!(parts[0] in ROOTS) || (parts[1] && !(parts[1] in ROOTS))) throw new Error('[NOEL] carols: bad chord ' + tok);
      if (parts[1]) {
        var s = twoSplit || split;
        out.push([ROOTS[parts[0]], s[0]], [ROOTS[parts[1]], s[1]]);
      } else {
        out.push([ROOTS[parts[0]], split[0]], [ROOTS[parts[0]] + 7, split[1]]);
      }
    });
    return out;
  }

  var FOUR = [2, 2];
  var THREE = [2, 1];
  var THREE_TWO = [1, 2];
  var SIX_EIGHT = [1.5, 1.5];

  var WISH_VERSE = 'G4 G4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4 E4 E4 | A4 A4:0.5 B4:0.5 A4:0.5 G4:0.5 | F#4 D4 D4 | ' +
    'B4 B4:0.5 C5:0.5 B4:0.5 A4:0.5 | G4 E4 D4:0.5 D4:0.5 | E4 A4 F#4 |';
  var TREE_HALF = 'G4:0.75 G4:0.25 G4:1.5 A4:0.5 | B4:0.75 B4:0.25 B4:1.5 B4:0.5 | A4:0.5 B4:0.5 C5 F#4 | A4 G4 D5 | ' +
    'D5:0.75 B4:0.25 E5:1.5 D5:0.5 | D5:0.75 C5:0.25 C5:1.5 C5:0.5 | C5:0.75 A4:0.25 D5:1.5 C5:0.5 | C5:0.75 B4:0.25 B4 D4 | ' +
    'G4:0.75 G4:0.25 G4:1.5 A4:0.5 | B4:0.75 B4:0.25 B4:1.5 B4:0.5 | A4:0.5 B4:0.5 C5 F#4 |';
  var TREE_BASS = 'G G D D.G G.C D D D.G G G D D.G';
  var DECK_LINE = 'C5:1.5 Bb4:0.5 A4 G4 | F4 G4 A4 F4 | G4:0.5 A4:0.5 Bb4:0.5 G4:0.5 A4:1.5 G4:0.5 | F4 E4 F4:2 |';

  var list = [
    {
      title: 'Jingle Bells', // G major, 4/4: the first half of the verse, then the chorus
      bpm: 116,
      notes: tune(
        'D4 B4 A4 G4 | D4:3 D4:0.5 D4:0.5 | D4 B4 A4 G4 | E4:4 | E4 C5 B4 A4 | F#4:4 | D5 D5 C5 A4 | B4:4 | ' +
        'B4 B4 B4:2 | B4 B4 B4:2 | B4 D5 G4:1.5 A4:0.5 | B4:4 | C5 C5 C5:1.5 C5:0.5 | C5 B4 B4 B4:0.5 B4:0.5 | B4 A4 A4 B4 | A4:2 D5:2 | ' +
        'B4 B4 B4:2 | B4 B4 B4:2 | B4 D5 G4:1.5 A4:0.5 | B4:4 | C5 C5 C5 C5 | C5 B4 B4 B4:0.5 B4:0.5 | D5 D5 C5 A4 | G4:4'),
      bass: bass('G G G C C D D G  G G G G C G A D  G G G G C G D G', FOUR)
    },
    {
      title: 'Deck the Halls', // F major, 4/4
      bpm: 112,
      notes: tune(DECK_LINE + DECK_LINE +
        'G4:1.5 A4:0.5 Bb4 G4 | A4:1.5 Bb4:0.5 C5 G4 | A4:0.5 B4:0.5 C5 D5:0.5 E5:0.5 F5 | E5 D5 C5:2 | ' +
        'C5:1.5 Bb4:0.5 A4 G4 | F4 G4 A4 F4 | D5:0.5 D5:0.5 D5:0.5 D5:0.5 C5:1.5 Bb4:0.5 | A4 G4 F4:2'),
      bass: bass('F F C.F C.F  F F C.F C.F  C F.C C.G C  F F Bb.F C.F', FOUR)
    },
    {
      title: 'We Wish You a Merry Christmas', // G major, 3/4: verse, chorus, verse
      bpm: 132,
      notes: tune('D4 | ' + WISH_VERSE + ' G4:2 D4 | ' +
        'G4 G4 G4 | F#4:2 F#4 | G4 F#4 E4 | D4:2 A4 | B4 A4 G4 | D5 D4 D4:0.5 D4:0.5 | E4 A4 F#4 | G4:2 D4 | ' +
        WISH_VERSE + ' G4:2 r'),
      bass: bass('-1  G C A D B E C.D G  G D E D G D C.D G  G C A D B E C.D G', THREE, THREE_TWO)
    },
    {
      title: 'Silent Night', // C major, 6/8 counted in quarter-note beats (a bar is 3)
      bpm: 100,
      notes: tune(
        'G4:1.5 A4:0.5 G4 | E4:3 | G4:1.5 A4:0.5 G4 | E4:3 | D5:2 D5 | B4:3 | C5:2 C5 | G4:3 | ' +
        'A4:2 A4 | C5:1.5 B4:0.5 A4 | G4:1.5 A4:0.5 G4 | E4:3 | A4:2 A4 | C5:1.5 B4:0.5 A4 | G4:1.5 A4:0.5 G4 | E4:3 | ' +
        'D5:2 D5 | F5:1.5 D5:0.5 B4 | C5:3 | E5:3 | C5:1.5 G4:0.5 E4 | G4:1.5 F4:0.5 D4 | C4:3 | r:3'),
      bass: bass('C C C C G G C C  F F C C F F C C  G G C C C G C C', SIX_EIGHT)
    },
    {
      title: 'O Christmas Tree', // G major, 3/4: twice through
      bpm: 104,
      notes: tune('D4 | ' + TREE_HALF + ' A4 G4 D4 | ' + TREE_HALF + ' A4 G4:2'),
      bass: bass('-1 ' + TREE_BASS + ' ' + TREE_BASS, THREE, THREE_TWO)
    }
  ];

  /* Both parts as one list of { beat, midi, part }, sorted by beat; rests dropped. Built once per carol. */
  function eventsOf(carol) {
    if (carol._events) return carol._events;
    var ev = [];
    [['notes', 'melody'], ['bass', 'bass']].forEach(function (p) {
      var beat = 0;
      carol[p[0]].forEach(function (n) {
        if (n[0] !== null) ev.push({ beat: beat, midi: n[0], part: p[1] });
        beat += n[1];
      });
    });
    ev.sort(function (a, b) { return a.beat - b.beat; });
    var total = carol.notes.reduce(function (s, n) { return s + n[1]; }, 0);
    Object.defineProperty(carol, '_events', { value: { list: ev, total: total } }); // hidden from JSON/keys
    return carol._events;
  }

  /* ---------------------------------------------------------------- player */

  function createPlayer(ac, output) {
    var wave = null;
    var track = 0;
    var on = false;        // between play() and stop()
    var paused = false;
    var pausedBeat = 0;
    var timer = null;
    var anchorTime = 0;    // the clock time at which anchorBeat sounds
    var anchorBeat = 0;
    var cursor = 0;        // everything before this beat has been scheduled
    var idx = 0;           // next event to schedule
    var voices = [];       // notes scheduled and not yet ended: { osc, gain, beat, track, start }
    var scheduled = 0;
    var fakeNow = null;    // check-only: the clock as tick(t) last set it
    var offset = 0;        // check-only: jumpClock()
    var lastTick = { from: 0, to: 0, notes: 0, earliest: null, resynced: false };

    function now() { return (fakeNow === null ? ac.currentTime : fakeNow) + offset; }
    function carol() { return list[track]; }
    function bps() { return carol().bpm / 60; }
    function timeOf(beat) { return anchorTime + (beat - anchorBeat) / bps(); }

    function periodicWave() {
      if (!wave) {
        var h = VOICE.harmonics;
        wave = ac.createPeriodicWave(new Float32Array(h.length), new Float32Array(h), { disableNormalization: true });
      }
      return wave;
    }

    /* One music-box note: 2 ms attack, exponential decay, then the nodes stop and disconnect. */
    function voice(midi, when, peak, beat) {
      var osc = ac.createOscillator();
      osc.setPeriodicWave(periodicWave());
      osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      var gain = ac.createGain();
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(peak, when + VOICE.attack);
      gain.gain.exponentialRampToValueAtTime(VOICE.floor, when + VOICE.attack + VOICE.decay);
      osc.connect(gain);
      gain.connect(output);
      var v = { osc: osc, gain: gain, beat: beat, track: track, start: when };
      voices.push(v);
      osc.onended = function () {
        osc.disconnect();
        gain.disconnect();
        var i = voices.indexOf(v);
        if (i >= 0) voices.splice(i, 1);
      };
      osc.start(when);
      osc.stop(when + VOICE.attack + VOICE.decay + 0.02);
      scheduled++;
    }

    /*
     * all: every note fades out over ~30 ms (play, stop). Otherwise (pause) only notes that have not started yet are
     * dropped, those from fromBeat on (resume schedules them again), and the ones already ringing die away naturally.
     */
    function silence(all, fromBeat) {
      var t = ac.currentTime;
      var n = now();
      voices.slice().forEach(function (v) {
        if (!all) {
          if ((v.track === track && v.beat >= fromBeat) || v.start > n) { try { v.osc.stop(0); } catch (e) { /* ended */ } }
          return;
        }
        if (v.start > n) { try { v.osc.stop(0); } catch (e) { /* ended */ } return; } // not sounding yet: drop it (a ramp would start it at full gain)
        try {
          v.gain.gain.cancelScheduledValues(t);
          v.gain.gain.setValueAtTime(v.gain.gain.value, t);
          v.gain.gain.linearRampToValueAtTime(0, t + 0.03);
          v.osc.stop(t + 0.04);
        } catch (e) { /* already stopped */ }
      });
    }

    function seek(beat) {
      var ev = eventsOf(carol()).list;
      idx = 0;
      while (idx < ev.length && ev[idx].beat < beat) idx++;
      cursor = anchorBeat = beat;
      anchorTime = now() + LEAD;
    }

    function tick(t) {
      if (!on || paused) return;
      var n = t === undefined ? now() : t;
      lastTick = { from: 0, to: 0, notes: 0, earliest: null, resynced: false };
      // Fell behind (the clock jumped while timers slept): carry on from the cursor, starting now. No catch-up burst.
      if (timeOf(cursor) < n) {
        anchorBeat = cursor;
        anchorTime = n + LEAD;
        lastTick.resynced = true;
      }
      var from = timeOf(cursor);
      var to = Math.min(n + AHEAD, from + MAX_PER_TICK);
      lastTick.from = from;
      lastTick.to = Math.max(from, to);
      for (var guard = 0; guard < 4 && timeOf(cursor) < to; guard++) {
        var c = eventsOf(carol());
        var end = Math.min(c.total, anchorBeat + (to - anchorTime) * bps());
        while (idx < c.list.length && c.list[idx].beat < end) {
          var e = c.list[idx++];
          var when = timeOf(e.beat);
          voice(e.midi, when, e.part === 'melody' ? VOICE.melody : VOICE.bass, e.beat);
          lastTick.notes++;
          if (lastTick.earliest === null || when < lastTick.earliest) lastTick.earliest = when;
        }
        cursor = Math.max(cursor, end);
        if (cursor >= c.total) { // the carol is done: the next one starts after a short gap
          var next = timeOf(c.total) + GAP;
          track = (track + 1) % list.length;
          idx = 0;
          cursor = anchorBeat = 0;
          anchorTime = next;
        }
      }
    }

    function startTimer() {
      if (timer === null) timer = window.setInterval(function () { tick(); }, TICK_MS);
    }
    function stopTimer() {
      if (timer !== null) { window.clearInterval(timer); timer = null; }
    }

    var player = {
      play: function (i) {
        if (typeof i === 'number' && isFinite(i)) track = ((Math.floor(i) % list.length) + list.length) % list.length;
        silence(true, 0);
        on = true;
        paused = false;
        scheduled = 0;
        seek(0);
        startTimer();
        tick();
      },
      stop: function () {
        stopTimer();
        silence(true, 0);
        on = false;
        paused = false;
        idx = 0;
        cursor = anchorBeat = pausedBeat = 0;
      },
      next: function () {
        var i = (track + 1) % list.length;
        if (on) player.play(i); else track = i;
      },
      pause: function () {
        if (!on || paused) return;
        pausedBeat = player.position().beat;
        stopTimer();
        silence(false, pausedBeat);
        paused = true;
      },
      resume: function () {
        if (!on || !paused) return;
        paused = false;
        seek(pausedBeat);
        startTimer();
        tick();
      },
      playing: function () { return on && !paused; },
      position: function () {
        if (!on) return { track: track, beat: 0 };
        if (paused) return { track: track, beat: pausedBeat };
        var b = anchorBeat + Math.max(0, now() - anchorTime) * bps();
        return { track: track, beat: Math.min(b, cursor) };
      },
      _debug: {
        get scheduled() { return scheduled; },
        get lastTick() { return lastTick; },
        get startTime() { return timeOf(0); },
        tick: function (t) { fakeNow = t; tick(); },
        jumpClock: function (seconds) { offset += seconds; }
      }
    };
    return player;
  }

  NOEL.desk3d.carols = { list: list, createPlayer: createPlayer };
})();
