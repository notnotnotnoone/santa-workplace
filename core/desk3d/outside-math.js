/*
 * core/desk3d/outside-math.js: the small pure maths behind the Outside. Daniel-owned.
 * Directions are east-north-up (x east, y north, z up), the observatory's own frame. A basis is
 * { r, u, f }: right, up and forward on screen, with u = r x f. Azimuth runs clockwise from north, altitude up from
 * the horizon, both in degrees. bufferScale sizes the Outside's canvas for the screen's pixel density. windowFrame
 * lets a phone's window show the laptop's picture.
 */
(function () {
  'use strict';

  var DEG = Math.PI / 180;

  function basisOf(azDeg, altDeg) {
    var a = altDeg * DEG, z = azDeg * DEG;
    var ca = Math.cos(a), sa = Math.sin(a), cz = Math.cos(z), sz = Math.sin(z);
    return {
      f: [ca * sz, ca * cz, sa],
      r: [cz, -sz, 0],
      u: [-sz * sa, -cz * sa, ca]
    };
  }

  /* Where a direction lands on a pinhole screen (focal length S px, centre cx, cy), or null behind the camera. */
  function projectDir(dir, basis, S, cx, cy) {
    var f = basis.f, r = basis.r, u = basis.u;
    var depth = dir[0] * f[0] + dir[1] * f[1] + dir[2] * f[2];
    if (depth <= 1e-6) return null;
    var x = dir[0] * r[0] + dir[1] * r[1] + dir[2] * r[2];
    var y = dir[0] * u[0] + dir[1] * u[1] + dir[2] * u[2];
    return [cx + S * x / depth, cy - S * y / depth];
  }

  /*
   * Buffer pixels per CSS pixel for a canvas bw x bh CSS px: the screen's own pixel density (capped at maxDpr), held to
   * maxMegapixels million pixels, times the ladder's quality.
   */
  function bufferScale(bw, bh, dpr, maxDpr, maxMegapixels, quality) {
    var density = Math.min(dpr > 0 ? dpr : 1, maxDpr);
    return Math.min(density, Math.sqrt(maxMegapixels * 1e6 / (bw * bh))) * quality;
  }

  /*
   * A phone's window shows the laptop's picture (phase 6). `lap` is the window's box on the laptop's screen as shares of
   * it ({ x, y, w, h }), `aspect` that screen's width over height, `rect` the window's box on the phone (CSS px).
   * Returns a laptop-shaped picture as wide as the phone's window ({ fullW, fullH }), the window's box in it ({ x, y, w,
   * h }), and `sy`, how much to stretch that box's height to fill the phone's window (below 1: seen from above, the
   * window looks squatter than it does from the Seat).
   */
  function windowFrame(lap, aspect, rect) {
    var fullW = rect.width / lap.w;
    var fullH = fullW / aspect;
    var h = lap.h * fullH;
    return { fullW: fullW, fullH: fullH, x: lap.x * fullW, y: lap.y * fullH, w: rect.width, h: h, sy: rect.height / h };
  }

  NOEL.desk3d.outsideMath = { basisOf: basisOf, projectDir: projectDir, bufferScale: bufferScale, windowFrame: windowFrame };
})();
