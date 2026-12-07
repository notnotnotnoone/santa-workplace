/*
 * core/desk3d/outside-math.js: the small pure maths behind the Outside. Daniel-owned.
 * Directions are east-north-up (x east, y north, z up), the observatory's own frame. A basis is
 * { r, u, f }: right, up and forward on screen, with u = r x f. Azimuth runs clockwise from north, altitude up from
 * the horizon, both in degrees.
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

  NOEL.desk3d.outsideMath = { basisOf: basisOf, projectDir: projectDir };
})();
