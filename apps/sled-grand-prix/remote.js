/*
 * apps/sled-grand-prix/remote.js
 * Grade Sled Grand Prix phone screen (stage-live branch), plus the reins rhythm scorer that
 * the big screen's solo mode reuses for the arrow keys.
 */
(function () {
  'use strict';

  /*
   * Reins rhythm: how steady and alternating the pulls are, close to the beat's tempo.
   * Not synced to any clock: pulling along with the gym's bells scores well because the tempo matches.
   *   pull(side 'L'|'R', t seconds)   score(t) -> 0..1   streak() -> good pulls in a row
   */
  function createRhythm(opts) {
    var T = 60 / ((opts && opts.bpm) || 120);
    var pulls = [];
    var streak = 0;

    function quality(a, b) {
      if (a.side === b.side) return 0;
      return Math.max(0, 1 - Math.abs((b.t - a.t) - T) / (0.5 * T));
    }

    return {
      pull: function (side, t) {
        if (side !== 'L' && side !== 'R') return;
        var p = { side: side, t: t };
        var last = pulls[pulls.length - 1];
        if (last) streak = quality(last, p) >= 0.6 ? streak + 1 : 0;
        pulls.push(p);
        pulls = pulls.filter(function (x) { return t - x.t <= 3; }).slice(-6);
      },
      score: function (t) {
        if (pulls.length < 2) return 0;
        var sum = 0;
        for (var i = 1; i < pulls.length; i++) sum += quality(pulls[i - 1], pulls[i]);
        var s = sum / (pulls.length - 1);
        var gap = t - pulls[pulls.length - 1].t;
        if (gap > 1.5 * T) s *= Math.max(0, 1 - (gap - 1.5 * T) / 1.5);
        if (s <= 0) { streak = 0; return 0; }
        return s;
      },
      streak: function () { return streak; }
    };
  }

  function mount() { /* the phone screen arrives with the live build */ }

  window.__NOEL_REMOTES = window.__NOEL_REMOTES || {};
  window.__NOEL_REMOTES['sled-grand-prix'] = { mount: mount, createRhythm: createRhythm };
})();
