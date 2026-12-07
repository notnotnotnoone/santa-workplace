/*
 * core/desk3d/outside-ladder.js: the Outside's degrade ladder. Daniel-owned.
 * The Outside gives way first so the desk keeps its 60fps: when the desk's frames stay slow for about 2 seconds the
 * Outside steps down one level (smaller picture, drawn less often, then a still), and it never steps back up on its
 * own, so it cannot flicker between levels. outside.js samples it with the scene's frame time every frame.
 */
(function () {
  'use strict';

  /*
   * quality: the buffer's scale; every: draw every n-th frame (0: a still, drawn again only when something changes);
   * calm: the world's own calm flag (its wildlife stands still).
   */
  var LEVELS = [
    { quality: 1, every: 1, calm: false },
    { quality: 0.6, every: 2, calm: false },
    { quality: 0.4, every: 3, calm: true },
    { quality: 0.4, every: 0, calm: true }
  ];
  var WINDOW = 2;      // seconds of frames averaged before a decision
  var SLOW = 0.020;    // a mean frame time over this (in seconds) steps down one level
  var CAP = 0.05;      // a frame counts for at most this: one pause (a shader compile, a garbage collection) adds
                       // little, but a machine that never gets under 50 ms still steps down

  function createLadder(opts) {
    var level = Math.max(0, Math.min(LEVELS.length - 1, (opts && opts.startLevel) | 0));
    var total = 0;     // seconds of frames in the current window
    var count = 0;
    return {
      /* Takes one frame's seconds; returns the level now. */
      sample: function (dt) {
        if (!(dt > 0) || level === LEVELS.length - 1) return level;
        total += Math.min(dt, CAP);
        count++;
        if (total >= WINDOW - 1e-9) {
          if (total / count > SLOW) level++;
          total = 0;
          count = 0;
        }
        return level;
      },
      /* Forgets the frames so far (after a pause, so the first frames back are judged afresh). */
      clear: function () { total = 0; count = 0; },
      spec: function () { var l = LEVELS[level]; return { quality: l.quality, every: l.every, calm: l.calm }; },
      level: function () { return level; }
    };
  }

  NOEL.desk3d.createLadder = createLadder;
})();
