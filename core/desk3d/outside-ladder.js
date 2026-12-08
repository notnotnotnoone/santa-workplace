/*
 * core/desk3d/outside-ladder.js: the Outside's degrade ladder. Daniel-owned.
 * The Outside gives way first so the desk keeps its 60fps: when the desk's frames stay slow for about 2 seconds the
 * Outside steps down one level (smaller picture, drawn less often, then a still). Once the frames are fast again for
 * RECOVER seconds it climbs back one level, so a slow moment (another program busy, a page still loading) doesn't
 * leave the window blurry for the rest of the visit. Each climb waits twice as long as the one before, and there are
 * at most MAX_UPS of them, so a machine on the edge settles rather than flickering between levels. It never climbs
 * above the level it started at (software WebGL and reduced motion start at the still). outside.js samples it with
 * the scene's frame time every frame.
 */
(function () {
  'use strict';

  /*
   * quality: the buffer's scale; every: draw every n-th frame (0: a still, drawn again only when something changes);
   * calm: the world's own calm flag (its wildlife stands still).
   */
  var LEVELS = [ // the picture stays sharp all the way down (0.4 was visibly blurry); it is drawn less often instead
    { quality: 1, every: 1, calm: false },
    { quality: 0.85, every: 2, calm: false },
    { quality: 0.7, every: 3, calm: true },
    { quality: 0.7, every: 0, calm: true }
  ];
  var WINDOW = 2;      // seconds of frames averaged before a decision to step down
  var SLOW = 0.020;    // a mean frame time over this (in seconds) steps down one level
  var CAP = 0.05;      // a frame counts for at most this: one pause (a shader compile, a garbage collection) adds
                       // little, but a machine that never gets under 50 ms still steps down
  var FAST = 0.0175;   // a mean frame time under this (60fps, give or take) counts as fast
  var RECOVER = 5;     // seconds of fast frames before the first climb back; doubled after each climb
  var MAX_UPS = 3;     // climbs per visit, at most

  function createLadder(opts) {
    var last = LEVELS.length - 1;
    var floor = Math.max(0, Math.min(last, (opts && opts.startLevel) | 0)); // the best level it may climb back to
    var level = floor;
    var total = 0;     // seconds of frames in the current step-down window
    var count = 0;
    var upTotal = 0;   // seconds of frames in the current climb window
    var upCount = 0;
    var ups = 0;       // climbs so far
    return {
      /* Takes one frame's seconds; returns the level now. */
      sample: function (dt) {
        if (!(dt > 0)) return level;
        var d = Math.min(dt, CAP);
        if (level < last) {
          total += d;
          count++;
          if (total >= WINDOW - 1e-9) {
            if (total / count > SLOW) {
              level++;
              upTotal = upCount = 0;
            }
            total = count = 0;
          }
        }
        if (level > floor && ups < MAX_UPS) {
          upTotal += d;
          upCount++;
          if (upTotal / upCount > FAST) {
            upTotal = upCount = 0; // a slow stretch starts the wait again
          } else if (upTotal >= RECOVER * Math.pow(2, ups) - 1e-9) {
            level--;
            ups++;
            upTotal = upCount = 0;
            total = count = 0;
          }
        }
        return level;
      },
      /* Forgets the frames so far (after a pause, so the first frames back are judged afresh). */
      clear: function () { total = count = upTotal = upCount = 0; },
      spec: function () { var l = LEVELS[level]; return { quality: l.quality, every: l.every, calm: l.calm }; },
      level: function () { return level; }
    };
  }

  NOEL.desk3d.createLadder = createLadder;
})();
