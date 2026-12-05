/*
 * apps/polar-observatory/world3d.js: the North Pole you stand in, as real 3D (three.js, from vendor/ via core).
 *
 * Two scenes share one WebGL renderer and a camera locked to the 2D sky's (same orientation, focal length and
 * principal point):
 *   - the northern lights: five curved ribbon meshes on a sphere around the eye, shaded on the GPU (emerald hem,
 *     fine vertical rays, a fade through glacier cyan to night blue). app.js adds this frame onto the sky behind
 *     the stars, so there is no per-strip canvas work and no blur on the CPU.
 *   - the world: rolling snow hills with wind drifts and jagged pressure ridges, an open bay of the Arctic Ocean
 *     (a water shader with moving ripples, Fresnel sheen and the aurora and Moon in it), tiered icebergs and pack
 *     ice, a polar bear on a floe by the ice edge, snow-dusted pines on a far ridge and the warm lantern of Santa's
 *     workshop. app.js draws this frame over the stars and under the weather.
 * Everything is made here in code when the app opens (geometry, the ice and water textures, the shaders), except
 * the snow maps, which were baked in Blender (source/arctic.blender.py) and come from arctic-assets.js as WebP data
 * URIs. No fetch, so a double-clicked index.html works offline.
 *
 * Classic script: sets one global, POLAR_OBSERVATORY_WORLD3D. app.js steps the build (one piece per frame);
 * dispose() frees every geometry, material, texture, render target and the WebGL context (app.js calls it from
 * ctx.cleanup()). Colours all come from the app's palette (opts.colours), never from this file.
 *
 * Coordinates: metres, y up, north = -z, east = +x, the eye at the origin 1.7 m above the snow.
 */
(function () {
  'use strict';

  var D2R = Math.PI / 180;
  var EYE = 1.7;
  var GROUND = -EYE;                // the snow you stand on
  var WATER = GROUND - 0.8;         // the sea: the ice edge stands 0.8 m above it
  var SKY_R = 5000;                 // the aurora hangs on this sphere around the eye
  var BAY_S0 = 18;                  // the ice edge, metres ahead toward the open water
  var CURTAINS = 5;

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function hashI(ix, iy, seed) {
    var h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  /* Smooth value noise in -1..1. With `period` it tiles every `period` cells (seamless textures). */
  function noise2(x, y, seed, period) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var x0 = ix, x1 = ix + 1, y0 = iy, y1 = iy + 1;
    if (period) {
      x0 = ((x0 % period) + period) % period; x1 = ((x1 % period) + period) % period;
      y0 = ((y0 % period) + period) % period; y1 = ((y1 % period) + period) % period;
    }
    var a = hashI(x0, y0, seed), b = hashI(x1, y0, seed), c = hashI(x0, y1, seed), d = hashI(x1, y1, seed);
    return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * 2 - 1;
  }
  function smooth01(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function azOf(x, z) { var a = Math.atan2(x, -z) / D2R; return a < 0 ? a + 360 : a; }
  function angDiff(a, b) { return ((a - b + 540) % 360) - 180; }

  /* Catmull-Rom through rows of numbers, `per` samples between each pair of keys. */
  function resample(keys, per) {
    function cr(p0, p1, p2, p3, t) {
      var t2 = t * t, t3 = t2 * t;
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
    }
    var out = [];
    for (var i = 0; i < keys.length - 1; i++) {
      var k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
      for (var j = 0; j < per; j++) {
        var row = [];
        for (var f = 0; f < k1.length; f++) row.push(cr(k0[f], k1[f], k2[f], k3[f], j / per));
        out.push(row);
      }
    }
    out.push(keys[keys.length - 1].slice());
    return out;
  }

  /* ---------------------------------------------------------------- shaders */

  var AURORA_VERT = [
    'uniform float uAz0, uAz1, uBase, uAmp, uHeight, uPh, uT;',
    'varying float vAz;',
    'varying float vV;',
    'varying float vU;',
    'const float D2R = 0.017453292519943295;',
    'void main() {',
    '  float az = mix(uAz0, uAz1, uv.x);',
    '  float wave = sin(az * 0.07 + uT * 0.22 + uPh) + 0.5 * sin(az * 0.19 - uT * 0.37 + uPh * 2.0);',
    '  float rel = -0.14 + 1.34 * uv.y;',                              // a little below the hem, for its glow
    '  float alt = min(89.0, uBase + uAmp * wave + uHeight * rel);',
    '  float ca = cos(alt * D2R);',
    '  vec3 d = vec3(sin(az * D2R) * ca, sin(alt * D2R), -cos(az * D2R) * ca);',
    '  vAz = az; vV = rel; vU = uv.x;',
    '  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + d * ' + SKY_R.toFixed(1) + ', 1.0);',
    '}'
  ].join('\n');

  // Per pixel: soft ends, slow folds, two scales of vertical rays (rays also reach higher), and the colour ramp of
  // the old 2D curtains (a sharp bright hem, emerald, glacier cyan, night blue, nothing). Output is premultiplied
  // and blended additively, so overlapping curtains add up like light.
  var AURORA_FRAG = [
    'uniform vec3 uAur, uCyan, uDeep;',
    'uniform float uI, uT, uPh;',
    'varying float vAz;',
    'varying float vV;',
    'varying float vU;',
    'void main() {',
    '  float az = vAz;',
    '  float e = clamp(min(vU, 1.0 - vU) / 0.16, 0.0, 1.0); e = e * e * (3.0 - 2.0 * e);',
    '  float fold = 0.5 + 0.5 * sin(az * 0.85 + uT * 1.1 + uPh * 3.0); fold = 0.4 + 0.6 * fold * fold;',
    '  float r1 = 0.5 + 0.5 * sin(az * 2.3 + 1.7 * sin(az * 0.31 + uT * 0.4 + uPh) + uT * 0.15);',
    '  float r2 = 0.5 + 0.5 * sin(az * 9.7 + 2.3 * sin(az * 0.9 - uT * 0.3 + uPh * 1.7) - uT * 0.45);',
    '  float ray = r1 * r1 * r1 * 0.8 + pow(r2, 6.0) * 0.35;',
    '  float top = 0.62 + 0.24 * sin(az * 0.11 + uT * 0.29 + uPh) + 0.3 * ray;',
    '  float s = vV / top;',
    '  float a; vec3 c;',
    '  if (s < 0.0) { float g = clamp(1.0 + s / 0.12, 0.0, 1.0); a = 0.11 * g * g; c = uAur; }',
    '  else if (s < 0.035) { a = mix(0.11, 0.78, s / 0.035); c = uAur; }',
    '  else if (s < 0.2) { a = mix(0.78, 0.4, (s - 0.035) / 0.165); c = uAur; }',
    '  else if (s < 0.5) { float k = (s - 0.2) / 0.3; a = mix(0.4, 0.19, k); c = mix(uAur, uCyan, k); }',
    '  else if (s < 0.8) { float k = (s - 0.5) / 0.3; a = mix(0.19, 0.08, k); c = mix(uCyan, uDeep, k); }',
    '  else { a = 0.08 * max(0.0, 1.0 - (s - 0.8) / 0.2); c = uDeep; }',
    '  a = clamp(a * uI * e * fold * (0.45 + 0.75 * ray), 0.0, 1.0);',
    '  gl_FragColor = vec4(c * a, a);',
    '}'
  ].join('\n');

  var WATER_VERT = [
    'varying vec3 vW;',
    'void main() {',
    '  vec4 w = modelMatrix * vec4(position, 1.0);',
    '  vW = w.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * w;',
    '}'
  ].join('\n');

  // Polar sea: three layers of a seamless ripple normal map drifting at different speeds, Fresnel between the
  // dark water and what it reflects (the night sky, the aurora curtains smeared down the ripples, the Moon's
  // glitter path), then the same exponential haze as the rest of the scene.
  var WATER_FRAG = [
    'uniform sampler2D uNormal;',
    'uniform float uT, uAurora, uMoonLit, uFogDensity;',
    'uniform vec3 uDeep, uScatter, uSkyTop, uSkyLow, uAur, uMoonCol, uMoonDir, uFogColor;',
    'uniform vec4 uCurA[' + CURTAINS + '];',
    'uniform vec4 uCurB[' + CURTAINS + '];',
    'varying vec3 vW;',
    'void main() {',
    '  vec3 toEye = cameraPosition - vW;',
    '  float dist = length(toEye);',
    '  vec3 V = toEye / dist;',
    '  vec2 p = vW.xz;',
    '  vec2 n1 = texture2D(uNormal, p / 7.0 + vec2(uT * 0.013, uT * 0.008)).xy * 2.0 - 1.0;',
    '  vec2 n2 = texture2D(uNormal, p / 19.0 + vec2(-uT * 0.007, uT * 0.011)).xy * 2.0 - 1.0;',
    '  vec2 n3 = texture2D(uNormal, p / 61.0 + vec2(uT * 0.004, -uT * 0.003)).xy * 2.0 - 1.0;',
    '  float k = mix(0.3, 0.07, smoothstep(15.0, 700.0, dist));',
    '  vec3 N = normalize(vec3((n1.x + 0.8 * n2.x + n3.x) * k, 1.0, (n1.y + 0.8 * n2.y + n3.y) * k));',
    '  float ndv = max(dot(N, V), 0.0);',
    '  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);',
    '  vec3 R = reflect(-V, N);',
    '  vec3 Rs = reflect(-V, normalize(vec3(N.x * 0.3, 1.0, N.z * 0.3)));',   // calmer, for the soft aurora streaks
    '  float ry = max(Rs.y, 0.0);',
    '  vec3 sky = mix(uSkyLow, uSkyTop, smoothstep(0.0, 0.35, ry));',
    '  float az = degrees(atan(Rs.x, -Rs.z));',
    '  if (az < 0.0) az += 360.0;',
    '  float alt = degrees(asin(clamp(ry, 0.0, 1.0)));',
    '  float aur = 0.0;',
    '  for (int i = 0; i < ' + CURTAINS + '; i++) {',
    '    vec4 A = uCurA[i]; vec4 B = uCurB[i];',
    '    if (B.w < 0.5) continue;',
    '    float a = az;',
    '    if (a < A.x) a += 360.0;',
    '    if (a <= A.x || a >= A.y) continue;',
    '    float u = (a - A.x) / (A.y - A.x);',
    '    float e = smoothstep(0.0, 0.16, min(u, 1.0 - u));',
    '    float base = A.z + B.x * (sin(a * 0.07 + uT * 0.22 + B.z) + 0.5 * sin(a * 0.19 - uT * 0.37 + B.z * 2.0));',
    '    float ray = 0.5 + 0.5 * sin(a * 2.3 + 1.7 * sin(a * 0.31 + uT * 0.4 + B.z) + uT * 0.15);',
    '    float h = (alt - base) / A.w;',
    '    float body = smoothstep(-0.04, 0.03, h) * (1.0 - smoothstep(0.05, 0.9, h));',
    '    float smear = exp(min(alt - base, 0.0) / 7.0) * 0.55;',
    '    aur += e * B.y * (0.4 + 0.8 * ray * ray) * max(body, smear);',
    '  }',
    '  vec3 refl = sky + uAur * aur * uAurora * 0.75;',
    '  refl += uMoonCol * pow(max(dot(R, uMoonDir), 0.0), 400.0) * uMoonLit * 5.0;',
    '  vec3 col = mix(uDeep + uScatter * pow(ndv, 3.0) * 0.4, refl, fres);',
    '  float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);',
    '  gl_FragColor = vec4(mix(col, uFogColor, f), 1.0);',
    '}'
  ].join('\n');

  // Pin-point glints in the snow near you: tiny cells that catch the light and twinkle (still under reduced motion).
  var SPARKLE_FRAG = [
    '{',
    '  vec3 cell = vSparkW * 40.0;',
    '  vec3 sp = floor(cell);',
    '  float h = fract(sin(dot(sp, vec3(12.9898, 78.233, 37.719))) * 43758.5453);',
    '  float dot0 = 1.0 - smoothstep(0.12, 0.3, length(fract(cell) - 0.5));',
    '  float dist = length(vSparkW - cameraPosition);',
    '  float tw = 0.55 + 0.45 * sin(uSparkT * (1.5 + h * 3.0) + h * 40.0);',
    '  float glint = step(0.996, h) * dot0 * tw * (1.0 - smoothstep(4.0, 22.0, dist));',
    '  totalEmissiveRadiance += uSparkC * glint * 1.6;',
    '}'
  ].join('\n');

  /* ---------------------------------------------------------------- the world */

  function create(THREE, opts) {
    var C = opts.colours;               // palette name -> [r, g, b] 0..255
    var L = opts.layout;                // shared with the 2D fallback: lowRidge(az), bayAz
    var A = window.POLAR_OBSERVATORY_ARCTIC;
    var BAY = L.bayAz === undefined ? 235 : L.bayAz;
    var bx = Math.sin(BAY * D2R), bz = -Math.cos(BAY * D2R);           // toward the open water
    var world = { ready: false, auroraReady: false, failed: false, error: null };
    var renderer = null, auroraRenderer = null, scene = null, auroraScene = null, camera = null, envRT = null;
    var hemi = null, auroraLight = null, moonLight = null;
    var auroraMeshes = [], waterMat = null, snowShader = null, bear = null, lantern = null;
    var sparkT = { value: 0 };
    var maps = {};
    var owned = [];
    var alive = true;
    var aniso = 1;
    var basis = new THREE.Matrix4();
    var tmpV = new THREE.Vector3();

    function keep(x) { owned.push(x); return x; }
    function col(name, k) {               // linear, for three's own materials
      var c = C[name]; k = k === undefined ? 1 : k;
      return new THREE.Color().setRGB(c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k, THREE.SRGBColorSpace);
    }
    function raw(name, k) {               // as written in the palette, for the hand-written shaders
      var c = C[name]; k = k === undefined ? 1 : k;
      return new THREE.Vector3(c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k);
    }
    function rawMix(a, b, t) { return raw(a).lerp(raw(b), t); }
    function cssColA(name, a) {
      var c = C[name];
      return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
    }
    function cssCol(name, k) {
      var c = C[name]; k = k === undefined ? 1 : k;
      return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')';
    }
    function toT(v) { return new THREE.Vector3(v[0], v[2], -v[1]); }           // east-north-up -> three
    function dir(az, alt) {
      var a = alt * D2R, z = az * D2R;
      return new THREE.Vector3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a));
    }
    function at(az, dist) { return [Math.sin(az * D2R) * dist, -Math.cos(az * D2R) * dist]; }
    function tiled(t, rx, ry) { var c = keep(t.clone()); c.repeat.set(rx, ry); c.needsUpdate = true; return c; }
    function pbr(prefix, repeat, extra) {
      var o = {
        map: tiled(maps[prefix + '-albedo'], repeat, repeat),
        normalMap: tiled(maps[prefix + '-normal'], repeat, repeat),
        roughnessMap: tiled(maps[prefix + '-roughness'], repeat, repeat),
        roughness: 1, metalness: 0
      };
      for (var k in extra) o[k] = extra[k];
      return o;
    }
    function dataTexture(canvas, srgb) {
      var t = keep(new THREE.CanvasTexture(canvas));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      return t;
    }
    function geometry(pos, uv, idx, colours) {
      var g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (colours) g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      if (idx) g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    /* ------------------------------------------------------------ the land: one height field */

    /* > 0 inside the open water (roughly metres from the ice edge), < 0 on the ice. */
    function bayEdge(x, z) {
      var s = x * bx + z * bz, t = -x * bz + z * bx;
      var w = 12 + 0.62 * Math.max(0, s - BAY_S0);
      var grow = smooth01((s - BAY_S0 + 10) / 40);
      var wob = (5 * noise2(x / 26, z / 26, 3) + 1.4 * noise2(x / 7, z / 7, 5)) * grow;
      return Math.min(w - Math.abs(t), (s - BAY_S0) * 1.6) + wob;
    }

    // Pressure ridges: arcs of jagged ice rubble where floes were pushed together.
    var RIDGES = [
      { az0: 285, az1: 410, r: 88, w: 10, h: 4.5, seed: 21 },
      { az0: 105, az1: 192, r: 120, w: 12, h: 5.5, seed: 22 },
      { az0: 20, az1: 95, r: 240, w: 16, h: 7, seed: 23 }
    ];
    var PINE_AZ = 280, PINE_R = 430;
    var WORKSHOP_AZ = 196, WORKSHOP_R = 760;

    function ridgeAt(x, z, r, az) {
      var sum = 0;
      for (var i = 0; i < RIDGES.length; i++) {
        var R = RIDGES[i], a = az;
        if (a < R.az0) a += 360;
        if (a > R.az1) continue;
        var u = (a - R.az0) / (R.az1 - R.az0);
        var rr = R.r * (1 + 0.12 * noise2(a / 18, 0.5, R.seed));
        var d = Math.abs(r - rr) / R.w;
        if (d >= 1) continue;
        var k = (1 - d) * (1 - d);
        var jag = 0.5 + 0.5 * Math.abs(noise2(x / 2.2, z / 2.2, R.seed + 1)) + 0.3 * noise2(x / 6, z / 6, R.seed + 2);
        sum += R.h * smooth01(Math.min(u, 1 - u) / 0.15) * k * jag;
      }
      return sum;
    }
    function pineHill(r, az) {
      var dr = r - PINE_R, dt = angDiff(az, PINE_AZ) * D2R * PINE_R;
      return 26 * Math.exp(-(dr * dr) / (2 * 90 * 90) - (dt * dt) / (2 * 150 * 150));
    }
    var lastRidge = 0;
    function land(x, z) {
      var r = Math.hypot(x, z), az = azOf(x, z);
      var near = smooth01((r - 4) / 40);                                    // level where you stand
      var fbm = 0.6 * noise2(x / 260, z / 260, 11) + 0.3 * noise2(x / 110, z / 110, 15) + 0.1 * noise2(x / 45, z / 45, 16);
      var hills = 26 * smooth01((fbm + 0.05) / 0.6) * smooth01((r - 50) / 140) +            // rounded snow domes
        0.9 * (0.5 + 0.5 * noise2(x / 14, z / 14, 12)) + 1.6 * (0.5 + 0.5 * noise2(x / 55, z / 55, 17));   // hummocks
      var u = x * 0.819 + z * 0.574;                                         // wind from about 35 degrees
      var drift = 0.5 * (0.5 + 0.5 * Math.sin(u / 6.5 + 1.8 * noise2(x / 40, z / 40, 13))) *
        (0.6 + 0.4 * noise2(x / 90, z / 90, 14));
      lastRidge = ridgeAt(x, z, r, az) * near;
      return near * (hills + drift) + lastRidge + pineHill(r, az) + 0.0016 * Math.max(0, r - 250);
    }
    /* Height of the surface above GROUND (negative: under the sea). */
    function heightAt(x, z) {
      var e = bayEdge(x, z);
      var h = land(x, z) * (0.12 + 0.88 * smooth01(-e / 40)) + 0.25 * (1 - smooth01(-e / 3));   // low ice by the water
      var inside = smooth01((e + 1.2) / (3.2 + Math.hypot(x, z) * 0.008));
      return h + (WATER - GROUND - 7 - h) * inside;
    }
    world.heightAt = function (x, z) { return GROUND + heightAt(x, z); };

    function terrain() {
      var SEG = 256, rings = [0], pos = [], uv = [], idx = [], ridge = [];
      for (var rr = 1.5; rr < 3000; rr *= 1.03) rings.push(rr);
      rings.push(3000);
      rings.forEach(function (r, ri) {
        var count = ri === 0 ? 1 : SEG;
        for (var k = 0; k < count; k++) {
          var a = k / SEG * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
          pos.push(x, heightAt(x, z), z);
          ridge.push(lastRidge);
          uv.push(x / 7, -z / 7);                 // one snow tile every 7 m: ripples you can read at your feet
        }
      });
      for (var k = 0; k < SEG; k++) idx.push(0, 1 + k, 1 + (k + 1) % SEG);
      for (var ri = 1; ri < rings.length - 1; ri++) {
        var a0 = 1 + (ri - 1) * SEG, a1 = 1 + ri * SEG;
        for (var j = 0; j < SEG; j++) {
          var j1 = (j + 1) % SEG;
          idx.push(a0 + j, a1 + j, a0 + j1, a0 + j1, a1 + j, a1 + j1);
        }
      }
      var g = geometry(pos, uv, idx);
      if (g.attributes.normal.getY(0) < 0) {                                        // face up, always
        var ia = g.index.array;
        for (var q = 0; q < ia.length; q += 3) { var tmp = ia[q + 1]; ia[q + 1] = ia[q + 2]; ia[q + 2] = tmp; }
        g.computeVertexNormals();
      }
      // Exposed blue ice on steep faces: the ice edge, ridge rubble, the flanks of the hills.
      var n = g.attributes.normal, ice = col('ice-band'), colours = new Float32Array(n.count * 3);
      for (var v = 0; v < n.count; v++) {
        var steep = smooth01((0.94 - n.getY(v)) / 0.3);
        var kk = Math.min(1, Math.max(steep * 0.8, Math.min(1, ridge[v] / 3) * 0.55));
        colours[v * 3] = 1 + (ice.r - 1) * kk;
        colours[v * 3 + 1] = 1 + (ice.g - 1) * kk;
        colours[v * 3 + 2] = 1 + (ice.b - 1) * kk;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      return g;
    }

    /* ------------------------------------------------------------ textures made in code */

    function iceTextures() {
      // Glacial ice, seamless 256 px: Voronoi facets with their own tilt, cyan crevices along the cell edges,
      // wavy blue strata, and frosted patches. Albedo (sRGB), normal and roughness (linear) from the same fields.
      var N = 256, r = rng(91), pts = [];
      for (var i = 0; i < 7; i++) pts.push([r() * N, r() * N, r() - 0.5, r() - 0.5]);
      var hgt = new Float32Array(N * N), crev = new Float32Array(N * N), band = new Float32Array(N * N), frost = new Float32Array(N * N);
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          var d1 = 1e9, d2 = 1e9, best = 0, bdx = 0, bdy = 0;
          for (var p = 0; p < pts.length; p++) {
            var dx = x - pts[p][0], dy = y - pts[p][1];
            dx -= N * Math.round(dx / N); dy -= N * Math.round(dy / N);
            var d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; best = p; bdx = dx; bdy = dy; } else if (d < d2) d2 = d;
          }
          var edge = Math.sqrt(d2) - Math.sqrt(d1);
          var o = y * N + x;
          crev[o] = (1 - smooth01(edge / 1.6)) * (0.55 + 0.45 * noise2(x / 16, y / 16, 45, 16));
          var sv = y / N * 9 + 0.9 * noise2(x / 32, y / 32, 41, 8);
          var f = sv - Math.floor(sv);
          band[o] = Math.max(1 - smooth01(f / 0.12), 0.35 * (1 - smooth01(Math.abs(f - 0.55) / 0.08)));
          frost[o] = smooth01((noise2(x / 16, y / 16, 42, 16) * 0.7 + noise2(x / 8, y / 8, 43, 32) * 0.3 + 0.15) / 0.5);
          hgt[o] = (pts[best][2] * bdx + pts[best][3] * bdy) * 0.02 - crev[o] * 0.9 + band[o] * 0.45 + frost[o] * 0.25 +
            0.12 * noise2(x / 4, y / 4, 44, 64);
        }
      }
      function canvasOf(fill) {
        var cv = document.createElement('canvas');
        cv.width = cv.height = N;
        var cg = cv.getContext('2d'), img = cg.createImageData(N, N);
        for (var o = 0; o < N * N; o++) fill(o, img.data, o * 4);
        cg.putImageData(img, 0, 0);
        return cv;
      }
      var gl = C['ice-glacier'], bd = C['ice-band'], cr = C['ice-crevice'], dp = C['ice-deep'];
      var albedo = canvasOf(function (o, d, q) {
        for (var c = 0; c < 3; c++) {
          var v = gl[c] + (bd[c] - gl[c]) * (band[o] * 0.55 + (1 - frost[o]) * 0.18);
          v += (cr[c] - v) * crev[o] * 0.6;
          v += (dp[c] - v) * crev[o] * crev[o] * 0.25;
          d[q + c] = v;
        }
        d[q + 3] = 255;
      });
      var normal = canvasOf(function (o, d, q) {
        var x = o % N, y = (o - x) / N;
        var hx = hgt[y * N + (x + 1) % N] - hgt[y * N + (x + N - 1) % N];
        var hy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
        var nx = -hx * 2.2, ny = hy * 2.2, l = Math.sqrt(nx * nx + ny * ny + 1);
        d[q] = (nx / l * 0.5 + 0.5) * 255; d[q + 1] = (ny / l * 0.5 + 0.5) * 255; d[q + 2] = (1 / l * 0.5 + 0.5) * 255; d[q + 3] = 255;
      });
      var rough = canvasOf(function (o, d, q) {
        var v = (0.1 + 0.5 * frost[o] + 0.15 * crev[o]) * 255;           // glossy facets, frosted ridges
        d[q] = d[q + 1] = d[q + 2] = v; d[q + 3] = 255;
      });
      maps['ice-albedo'] = dataTexture(albedo, true);
      maps['ice-normal'] = dataTexture(normal, false);
      maps['ice-roughness'] = dataTexture(rough, false);
    }

    function waterTexture() {
      // Seamless ripples: crossing wave trains with whole-number wave counts in many directions (so they tile and
      // have no grid), longer waves stronger than short ones.
      var N = 256, h = new Float32Array(N * N), TAU = Math.PI * 2, r = rng(31), waves = [];
      for (var i = 0; i < 22; i++) {
        var kx = Math.round((r() * 2 - 1) * (3 + i)), ky = Math.round((r() * 2 - 1) * (3 + i));
        if (!kx && !ky) kx = 1;
        waves.push([kx, ky, 1 / Math.pow(Math.hypot(kx, ky), 1.2), r() * TAU]);
      }
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          var v = 0;
          for (var w = 0; w < waves.length; w++) v += waves[w][2] * Math.sin(TAU * (waves[w][0] * x + waves[w][1] * y) / N + waves[w][3]);
          h[y * N + x] = v;
        }
      }
      var cv = document.createElement('canvas');
      cv.width = cv.height = N;
      var cg = cv.getContext('2d'), img = cg.createImageData(N, N), d = img.data;
      for (var o = 0; o < N * N; o++) {
        var x = o % N, y = (o - x) / N;
        var hx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N];
        var hy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
        var nx = -hx * 4, ny = -hy * 4, l = Math.sqrt(nx * nx + ny * ny + 1);
        d[o * 4] = (nx / l * 0.5 + 0.5) * 255; d[o * 4 + 1] = (ny / l * 0.5 + 0.5) * 255;
        d[o * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; d[o * 4 + 3] = 255;
      }
      cg.putImageData(img, 0, 0);
      maps['water-normal'] = dataTexture(cv, false);
    }

    function radialTexture(stops) {
      var cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      var cg = cv.getContext('2d'), gr = cg.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
      cg.fillStyle = gr;
      cg.fillRect(0, 0, 64, 64);
      var t = keep(new THREE.CanvasTexture(cv));
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    /* ------------------------------------------------------------ shapes made in code */

    /* Tiered iceberg: an icosphere pushed into stacked mesas (flat tops, cliff sides, each tier set back), with
       a ragged outline and chiselled jitter. Every displacement is a function of the original vertex position, so
       the non-indexed (faceted) mesh never cracks. */
    function bergGeometry(seed, w, h, tiers) {
      var g = new THREE.IcosahedronGeometry(1, 3);
      var p = g.attributes.position, uv = [];
      function tierR(k, ang) { return w * (1 - 0.27 * k) * (1 + 0.2 * noise2(Math.cos(ang) * 1.6 + k * 7.3, Math.sin(ang) * 1.6, seed)); }
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        var lat = Math.hypot(x, z), ang = Math.atan2(z, x), Y, R;
        if (y >= 0) {
          var lvl = y * tiers, k = Math.min(tiers - 1, Math.floor(lvl)), f = lvl - k;
          var base = h * k / tiers, top = h * (k + 1) / tiers;
          if (f < 0.6) { Y = base + (top - base) * smooth01(f / 0.6); R = tierR(k, ang); }
          else {
            Y = top;
            var q = (f - 0.6) / 0.4;
            R = k < tiers - 1 ? tierR(k, ang) + (tierR(k + 1, ang) - tierR(k, ang)) * q : tierR(k, ang) * (1 - q * q);
          }
        } else {
          Y = h * 0.55 * y;
          R = tierR(0, ang) * (1 + 0.15 * -y) * Math.pow(Math.max(0, 1 - y * y), 0.35);
        }
        var j1 = noise2(x * 3.1 + z * 1.7 + seed, y * 3.3 - z * 2.1, seed + 1);
        var j2 = noise2(x * 2.3 - y * 1.9, z * 2.9 + y * 1.3 + seed, seed + 2);
        R *= 1 + 0.07 * j1;
        Y += h * 0.035 * j2;
        var dx = lat > 1e-6 ? x / lat : 0, dz = lat > 1e-6 ? z / lat : 0;
        p.setXYZ(i, dx * R, Y, dz * R);
        uv.push((ang / (Math.PI * 2) + 0.5) * w * 0.4, Y / 9);
      }
      for (var t = 0; t < uv.length; t += 6) {                          // no texture smear across the seam
        var u0 = uv[t], u1 = uv[t + 2], u2 = uv[t + 4], mx = Math.max(u0, u1, u2), span = w * 0.4;
        if (mx - Math.min(u0, u1, u2) > span / 2) {
          if (u0 < span / 2) uv[t] += span;
          if (u1 < span / 2) uv[t + 2] += span;
          if (u2 < span / 2) uv[t + 4] += span;
        }
      }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return keep(g);
    }

    /* Pack ice: irregular flat floes, snow on top and ice on the sides, all merged into one mesh (two groups). */
    function floesGeometry(list) {
      var top = [], topUv = [], side = [], sideUv = [];
      list.forEach(function (f, n) {
        var r = rng(500 + n), m = 8 + Math.floor(r() * 4), ring = [];
        for (var i = 0; i < m; i++) {
          var a = (i + r() * 0.5) / m * Math.PI * 2, rr = f.r * (0.7 + r() * 0.45);
          ring.push([f.x + Math.cos(a) * rr, f.z + Math.sin(a) * rr]);
        }
        var yt = WATER + f.free, yb = WATER - 0.7;
        for (var j = 0; j < m; j++) {
          var p0 = ring[j], p1 = ring[(j + 1) % m];
          top.push(f.x, yt, f.z, p1[0], yt, p1[1], p0[0], yt, p0[1]);
          topUv.push(f.x / 7, -f.z / 7, p1[0] / 7, -p1[1] / 7, p0[0] / 7, -p0[1] / 7);
          side.push(p0[0], yt, p0[1], p1[0], yt, p1[1], p0[0], yb, p0[1], p1[0], yt, p1[1], p1[0], yb, p1[1], p0[0], yb, p0[1]);
          var u0 = j / m * f.r, u1 = (j + 1) / m * f.r;
          sideUv.push(u0, 0.2, u1, 0.2, u0, 0, u1, 0.2, u1, 0, u0, 0);
        }
      });
      var g = geometry(top.concat(side), topUv.concat(sideUv), null);
      g.addGroup(0, top.length / 3, 0);
      g.addGroup(top.length / 3, side.length / 3, 1);
      return g;
    }

    /* A smooth closed body swept along a spine. keys rows: [along, a, b, r1, r2]. axis 'x': along = x, a = y,
       b = z, r1 vertical, r2 lateral. axis 'y': along = y (top to bottom), a = x, b = z, r1 fore-aft, r2 lateral. */
    function loft(keys, axis, per, seg) {
      var rings = resample(keys, per), pos = [], idx = [], n = rings.length;
      function put(along, a, b) { if (axis === 'x') pos.push(along, a, b); else pos.push(a, along, b); }
      rings.forEach(function (k) {
        for (var j = 0; j < seg; j++) {
          var th = j / seg * Math.PI * 2;
          put(k[0], k[1] + Math.cos(th) * k[3], k[2] + Math.sin(th) * k[4]);
        }
      });
      for (var i = 0; i < n - 1; i++) {
        for (var j = 0; j < seg; j++) {
          var a = i * seg + j, b = i * seg + (j + 1) % seg, c = (i + 1) * seg + j, d = (i + 1) * seg + (j + 1) % seg;
          idx.push(a, b, c, b, d, c);
        }
      }
      var s0 = n * seg, f0 = rings[0], f1 = rings[n - 1];
      put(f0[0], f0[1], f0[2]);
      put(f1[0], f1[1], f1[2]);
      for (var q = 0; q < seg; q++) {
        idx.push(s0, (q + 1) % seg, q);
        idx.push(s0 + 1, (n - 1) * seg + q, (n - 1) * seg + (q + 1) % seg);
      }
      return geometry(pos, null, idx);
    }

    /* The polar bear: long neck, small low-carried head, high hindquarters, heavy paws; mid-stride. Faces +x,
       feet on y = 0, about 2.5 m nose to tail. The head and neck turn on their own pivot; the body breathes. */
    function makeBear() {
      var fur = keep(new THREE.MeshStandardMaterial({ color: col('bear-fur'), roughness: 0.82, envMapIntensity: 0.85, emissive: col('bear-fur', 0.06) }));
      var dark = keep(new THREE.MeshStandardMaterial({ color: col('bear-nose'), roughness: 0.35 }));
      var group = new THREE.Group();
      var body = new THREE.Mesh(loft([
        [-1.04, 0.93, 0, 0.02, 0.02], [-0.99, 0.94, 0, 0.1, 0.09], [-0.92, 0.92, 0, 0.29, 0.25], [-0.74, 0.88, 0, 0.42, 0.36],
        [-0.48, 0.84, 0, 0.44, 0.38], [-0.14, 0.8, 0, 0.43, 0.375], [0.18, 0.8, 0, 0.43, 0.35], [0.4, 0.83, 0, 0.4, 0.31],
        [0.6, 0.85, 0, 0.28, 0.22], [0.7, 0.85, 0, 0.04, 0.04]
      ], 'x', 4, 18), fur);
      group.add(body);
      var head = new THREE.Group();
      head.position.set(0.55, 0.86, 0);
      var neck = new THREE.Mesh(loft([
        [-0.1, 0, 0, 0.02, 0.02], [-0.05, 0, 0, 0.27, 0.22], [0.2, -0.03, 0, 0.225, 0.185], [0.37, -0.06, 0, 0.19, 0.16],
        [0.51, -0.07, 0, 0.17, 0.145], [0.61, -0.08, 0, 0.15, 0.125], [0.71, -0.11, 0, 0.11, 0.095],
        [0.81, -0.125, 0, 0.085, 0.075], [0.88, -0.13, 0, 0.055, 0.05], [0.91, -0.13, 0, 0.01, 0.01]
      ], 'x', 4, 16), fur);
      head.add(neck);
      [[0.49, 0.07, 0.09], [0.49, 0.07, -0.09]].forEach(function (e) {
        var ear = new THREE.Mesh(keep(new THREE.SphereGeometry(0.045, 10, 8)), fur);
        ear.position.set(e[0], e[1], e[2]);
        ear.scale.set(0.7, 1, 1);
        head.add(ear);
      });
      var nose = new THREE.Mesh(keep(new THREE.SphereGeometry(0.036, 10, 8)), dark);
      nose.position.set(0.905, -0.115, 0);
      head.add(nose);
      [0.083, -0.083].forEach(function (z) {
        var eye = new THREE.Mesh(keep(new THREE.SphereGeometry(0.017, 8, 6)), dark);
        eye.position.set(0.66, -0.035, z);
        head.add(eye);
      });
      group.add(head);
      // Legs, top (inside the body) to the ground. stride: how far the foot is ahead of the hip.
      function leg(x, z, thick, stride, hind) {
        var k = hind
          ? [[0.86, x + 0.04, z, 0.27, 0.2], [0.6, x, z, 0.2, 0.16], [0.34, x - 0.1 + stride * 0.6, z, 0.12, 0.11],
            [0.13, x - 0.04 + stride, z, 0.11, 0.105], [0.05, x + 0.03 + stride, z, 0.16, 0.13], [0.005, x + 0.06 + stride, z, 0.145, 0.12],
            [-0.002, x + 0.06 + stride, z, 0.02, 0.02]]
          : [[0.8, x, z, 0.19 * thick, 0.15], [0.52, x + 0.02 + stride * 0.4, z, 0.155 * thick, 0.13],
            [0.28, x + 0.02 + stride * 0.75, z, 0.12, 0.11], [0.12, x + 0.02 + stride, z, 0.115, 0.11],
            [0.05, x + 0.08 + stride, z, 0.165, 0.13], [0.005, x + 0.1 + stride, z, 0.15, 0.12], [-0.002, x + 0.1 + stride, z, 0.02, 0.02]];
        group.add(new THREE.Mesh(loft(k, 'y', 3, 12), fur));
      }
      leg(0.42, 0.17, 1, 0.13, false);
      leg(0.42, -0.17, 1, -0.07, false);
      leg(-0.62, 0.19, 1, -0.08, true);
      leg(-0.62, -0.19, 1, 0.1, true);
      // A soft contact shadow so the bear stands on the floe instead of floating over it.
      var shadow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({
        color: col('ocean'), transparent: true, opacity: 0.45, depthWrite: false,
        alphaMap: radialTexture([[0, cssCol('pbr-snow')], [0.55, cssCol('pbr-snow', 0.47)], [1, cssCol('pbr-snow', 0)]])
      })));
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(2.9, 1.2, 1);
      shadow.position.set(-0.1, 0.015, 0);
      group.add(shadow);
      return { group: group, body: body, head: head };
    }

    /* One snow-dusted spruce, about 7 m: a dark trunk and five drooping tiers whose upper faces carry snow. */
    function pineGeometry() {
      var pos = [], colours = [], needle = col('pine'), trunk = col('pine-trunk'), snow = col('pbr-snow');
      function add(g, pick) {
        var ng = g.index ? g.toNonIndexed() : g;
        var p = ng.attributes.position;
        for (var i = 0; i < p.count; i += 3) {
          var c = pick(p.getY(i), p.getY(i + 1), p.getY(i + 2), i);
          for (var v = 0; v < 3; v++) { pos.push(p.getX(i + v), p.getY(i + v), p.getZ(i + v)); colours.push(c.r, c.g, c.b); }
        }
        ng.dispose();
        if (ng !== g) g.dispose();
      }
      var tg = new THREE.CylinderGeometry(0.11, 0.17, 1.5, 6);
      tg.translate(0, 0.75, 0);
      add(tg, function () { return trunk; });
      for (var t = 0; t < 5; t++) {
        var rad = 1.55 - t * 0.29, hh = 2.1 - t * 0.22, y0 = 0.9 + t * 1.12;
        var cg = new THREE.ConeGeometry(rad, hh, 8, 3);
        cg.translate(0, y0 + hh / 2, 0);
        (function (y0, hh, t) {
          add(cg, function (a, b, c, i) {
            var f = ((a + b + c) / 3 - y0) / hh;
            return f > 0.38 + 0.3 * hashI(i, t, 77) ? snow : needle;
          });
        })(y0, hh, t);
      }
      var g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      g.computeVertexNormals();
      return g;
    }

    /* ------------------------------------------------------------ the build, one step per frame */
    var steps = [
      function rendererAndAurora() {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setClearColor(new THREE.Color(0, 0, 0), 0);
        renderer.toneMapping = THREE.NeutralToneMapping;       // keeps white snow white (ACES pushes cool blues to cyan)
        renderer.toneMappingExposure = 1.0;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(col('sky-horizon').lerp(col('moonlight'), 0.18), 0.00055);   // the polar haze
        camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000);

        // The northern lights: one ribbon per curtain, bent onto the sky sphere by the vertex shader. They get their own
        // small canvas (no antialiasing, at most 1.25 pixels per point: they are light, not edges), so each canvas is
        // rendered and copied once per frame; sharing one canvas for both passes cost a quarter of the frame rate.
        auroraRenderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
        auroraRenderer.setClearColor(new THREE.Color(0, 0, 0), 0);
        auroraScene = new THREE.Scene();
        var ribbon = keep(new THREE.PlaneGeometry(1, 1, 220, 12));
        for (var i = 0; i < CURTAINS; i++) {
          var m = keep(new THREE.ShaderMaterial({
            uniforms: {
              uAz0: { value: 0 }, uAz1: { value: 1 }, uBase: { value: 20 }, uAmp: { value: 0 }, uHeight: { value: 20 },
              uPh: { value: 0 }, uT: { value: 0 }, uI: { value: 0 },
              uAur: { value: raw('aurora') }, uCyan: { value: raw('aurora-cyan') }, uDeep: { value: raw('aurora-deep') }
            },
            vertexShader: AURORA_VERT,
            fragmentShader: AURORA_FRAG,
            transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
            blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor
          }));
          var mesh = new THREE.Mesh(ribbon, m);
          mesh.frustumCulled = false;
          mesh.visible = false;
          auroraScene.add(mesh);
          auroraMeshes.push(mesh);
        }
        world.auroraReady = true;
      },

      function bakedMaps() {
        // Snow maps baked in Blender, embedded as WebP data URIs. Albedo is sRGB; normal and roughness are linear.
        var loader = new THREE.TextureLoader();
        Object.keys(A.maps).forEach(function (key) {
          var t = keep(loader.load(A.maps[key]));
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = aniso;
          t.colorSpace = /-albedo$/.test(key) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          maps[key] = t;
        });
      },

      function environment() {
        // A small night sky to reflect in ice and fur: dark zenith, emerald curtains above a dim horizon.
        var ec = document.createElement('canvas');
        ec.width = 512; ec.height = 256;
        var eg = ec.getContext('2d');
        var gr = eg.createLinearGradient(0, 0, 0, 128);
        gr.addColorStop(0, cssCol('sky'));
        gr.addColorStop(1, cssCol('sky-horizon', 1.6));
        eg.fillStyle = gr;
        eg.fillRect(0, 0, 512, 128);
        eg.globalCompositeOperation = 'lighter';
        var r = rng(7);
        for (var i = 0; i < 26; i++) {
          var x = r() * 512, w = 18 + r() * 40, top = 30 + r() * 40, bottom = 92 + r() * 22;
          var ag = eg.createLinearGradient(0, bottom, 0, top);
          ag.addColorStop(0, cssCol('aurora', 0.14));
          ag.addColorStop(0.35, cssCol('aurora', 0.06));
          ag.addColorStop(1, cssCol('aurora-cyan', 0));
          eg.fillStyle = ag;
          eg.fillRect(x, top, w, bottom - top);
          if (x + w > 512) eg.fillRect(x - 512, top, w, bottom - top);
        }
        eg.globalCompositeOperation = 'source-over';
        eg.fillStyle = cssCol('pbr-snow-shade', 0.22);
        eg.fillRect(0, 128, 512, 128);
        var et = new THREE.CanvasTexture(ec);
        et.mapping = THREE.EquirectangularReflectionMapping;
        et.colorSpace = THREE.SRGBColorSpace;
        var pm = new THREE.PMREMGenerator(renderer);
        envRT = pm.fromEquirectangular(et);
        pm.dispose();
        et.dispose();
        scene.environment = envRT.texture;
      },

      function lights() {
        // Night light: a cool moonlit sky fill (snow stays white-blue, not green), a low raking light to model the
        // drifts, a faint green bounce from the aurora that breathes with it, and the Moon itself when it is up.
        hemi = new THREE.HemisphereLight(col('moonlight'), col('pbr-snow-shade', 0.3), 0.45);
        scene.add(hemi);
        auroraLight = new THREE.DirectionalLight(col('aurora'), 0.5);
        auroraLight.position.copy(dir(BAY + 20, 30)).multiplyScalar(100);
        scene.add(auroraLight);
        moonLight = new THREE.DirectionalLight(col('moonlight'), 0);
        scene.add(moonLight);
        var low = new THREE.DirectionalLight(col('moonlight'), 0.8);
        low.position.copy(dir(BAY - 75, 9)).multiplyScalar(100);
        scene.add(low);
      },

      function textures() {
        iceTextures();
        waterTexture();
      },

      function ground() {
        // Snow hills, wind drifts and pressure ridges to the horizon, level where you stand, dropping at the ice
        // edge into the bay. A radial mesh: fine near you, coarse far away.
        var snowMat = keep(new THREE.MeshStandardMaterial(pbr('snow', 1, { envMapIntensity: 0.1, vertexColors: true })));
        snowMat.normalScale.set(1.15, 1.15);
        var sparkC = raw('moonlight');
        snowMat.onBeforeCompile = function (sh) {
          sh.uniforms.uSparkT = sparkT;
          sh.uniforms.uSparkC = { value: sparkC };
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vSparkW;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvSparkW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vSparkW;\nuniform float uSparkT;\nuniform vec3 uSparkC;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + SPARKLE_FRAG);
          snowShader = sh;
        };
        var groundMesh = new THREE.Mesh(terrain(), snowMat);
        groundMesh.position.y = GROUND;
        scene.add(groundMesh);

        // The far edge of the ice 2.6 km out, open (at sea level) where the bay runs to the horizon.
        var R = 2600, pos = [], uv = [], idx = [];
        for (var i = 0; i <= 360; i++) {
          var open = 1 - smooth01((Math.abs(angDiff(i, BAY)) - 30) / 6);
          var y = GROUND + R * Math.tan(L.lowRidge(i) * D2R);
          var top = dir(i, 0).multiplyScalar(R);
          pos.push(top.x, y + (WATER - 1 - y) * open, top.z, top.x, GROUND - 4, top.z);
          uv.push(i / 6, 1, i / 6, 0);
          if (i < 360) { var k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
        var ridgeMat = keep(new THREE.MeshStandardMaterial(pbr('snow', 1, { side: THREE.DoubleSide, envMapIntensity: 0.4 })));
        scene.add(new THREE.Mesh(geometry(pos, uv, idx), ridgeMat));
      },

      function sea() {
        // The bay: a fan of water under the terrain, only where the ice opens (so no water shows through the land).
        var pos = [], idx = [], A0 = BAY - 44, SEG = 48, rings = [];
        for (var r = 12; r < 3300; r *= 1.1) rings.push(r);
        rings.forEach(function (r) {
          for (var j = 0; j <= SEG; j++) { var d = dir(A0 + 88 * j / SEG, 0); pos.push(d.x * r, WATER, d.z * r); }
        });
        for (var i = 0; i < rings.length - 1; i++) {
          for (var j = 0; j < SEG; j++) {
            var a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1;
            idx.push(a, b, c, b, d, c);                                           // facing up
          }
        }
        var curA = [], curB = [];
        for (var q = 0; q < CURTAINS; q++) { curA.push(new THREE.Vector4()); curB.push(new THREE.Vector4()); }
        waterMat = keep(new THREE.ShaderMaterial({
          uniforms: {
            uNormal: { value: maps['water-normal'] }, uT: { value: 0 }, uAurora: { value: 0 }, uMoonLit: { value: 0 },
            uFogDensity: { value: 0.00055 },
            uDeep: { value: raw('ocean') }, uScatter: { value: raw('ocean-scatter') },
            uSkyTop: { value: raw('sky') }, uSkyLow: { value: rawMix('sky-horizon', 'moonlight', 0.12) },
            uAur: { value: raw('aurora') }, uMoonCol: { value: raw('moonlight') }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
            uFogColor: { value: rawMix('sky-horizon', 'moonlight', 0.18) },
            uCurA: { value: curA }, uCurB: { value: curB }
          },
          vertexShader: WATER_VERT,
          fragmentShader: WATER_FRAG,
          polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4
        }));
        var water = new THREE.Mesh(geometry(pos, null, idx), waterMat);
        water.frustumCulled = false;
        scene.add(water);
      },

      function ice() {
        var iceMat = keep(new THREE.MeshStandardMaterial(pbr('ice', 1, { flatShading: true, roughness: 1, envMapIntensity: 1.5 })));
        iceMat.normalScale.set(0.8, 0.8);
        // Icebergs out in the bay: [azimuth, distance, width, height, tiers, turn]. The nearest is aground on the shore.
        [[246, 230, 34, 32, 3, 1.9], [216, 340, 26, 18, 2, 0.4], [233, 700, 80, 52, 3, 3.1], [208, 560, 20, 44, 4, 1.2],
          [259, 980, 60, 28, 2, 5.2], [224, 1400, 110, 40, 3, 0.9], [266, 150, 12, 8, 2, 2.4]].forEach(function (b, i) {
          var m = new THREE.Mesh(bergGeometry(60 + i * 13, b[2], b[3], b[4]), iceMat);
          var p = at(b[0], b[1]);
          m.position.set(p[0], WATER - 0.4, p[1]);
          m.rotation.y = b[5];
          scene.add(m);
        });
        // Pack ice: floes scattered over the bay, thicker near the edge; the bear's floe first.
        var floeTop = keep(new THREE.MeshStandardMaterial(pbr('snow', 1, { envMapIntensity: 0.15 })));
        var r = rng(404), list = [], bp = at(BAY - 8, 24);
        list.push({ x: bp[0], z: bp[1], r: 3.6, free: 0.45 });
        for (var tries = 0; list.length < 42 && tries < 900; tries++) {
          var s = BAY_S0 + 6 + Math.pow(r(), 1.8) * 520, w = 12 + 0.62 * (s - BAY_S0);
          var t = (r() * 2 - 1) * w * 0.85, fr = 1.2 + r() * (2 + s * 0.02);
          var x = bx * s - bz * t, z = bz * s + bx * t;
          if (bayEdge(x, z) < fr + 2.5) continue;
          var clear = list.every(function (f) { return Math.hypot(f.x - x, f.z - z) > f.r + fr + 1.5; });
          if (clear) list.push({ x: x, z: z, r: fr, free: 0.25 + r() * 0.25 });
        }
        scene.add(new THREE.Mesh(floesGeometry(list), [floeTop, iceMat]));
        world.bearFloe = list[0];
      },

      function polarBear() {
        bear = makeBear();
        var f = world.bearFloe;
        bear.group.position.set(f.x, WATER + f.free, f.z);
        var heading = BAY - 8 + 180 - 70;                       // three-quarters on, walking along the ice edge
        bear.group.rotation.y = (90 - heading) * D2R;
        bear.yaw = 0;
        scene.add(bear.group);
      },

      function pinesAndWorkshop() {
        // A stand of spruce on the far ridge.
        var pine = pineGeometry();
        var pineMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, envMapIntensity: 0.2 }));
        var COUNT = 36, trees = keep(new THREE.InstancedMesh(pine, pineMat, COUNT)), r = rng(818), m4 = new THREE.Matrix4();
        var q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
        for (var i = 0; i < COUNT; i++) {
          var az = PINE_AZ + (r() - 0.5) * 28 * (0.4 + r() * 0.6), d = PINE_R + (r() - 0.5) * 140;
          var p = at(az, d), s = 1.5 + r() * 0.9;
          ps.set(p[0], world.heightAt(p[0], p[1]) - 0.3, p[1]);
          q.setFromAxisAngle(up, r() * Math.PI * 2);
          sc.set(s * (0.85 + r() * 0.3), s, s * (0.85 + r() * 0.3));
          trees.setMatrixAt(i, m4.compose(ps, q, sc));
        }
        trees.instanceMatrix.needsUpdate = true;
        trees.frustumCulled = false;
        scene.add(trees);

        // Santa's workshop, far across the snow: a dark cabin, one lit window and the warm glow of its lantern. It
        // stands at the farthest spot in its quarter that you can actually see (no hill between you and it).
        var best = null;
        for (var az = WORKSHOP_AZ - 12; az <= WORKSHOP_AZ + 4; az += 1) {
          for (var dd = 250; dd <= 950; dd += 25) {
            var c = at(az, dd), cy = world.heightAt(c[0], c[1]) + 3, seen = true;
            if (cy < WATER + 0.5) continue;
            for (var k = 1; k < 40 && seen; k++) {
              var f = k / 40, sx = c[0] * f, sz = c[1] * f;
              if (world.heightAt(sx, sz) > cy * f + 0.4) seen = false;
            }
            if (seen && (!best || dd > best.d)) best = { az: az, d: dd };
          }
        }
        if (best) { WORKSHOP_AZ = best.az; WORKSHOP_R = best.d; }
        var wp = at(WORKSHOP_AZ, WORKSHOP_R), wy = world.heightAt(wp[0], wp[1]);
        var face = (90 - (WORKSHOP_AZ + 180)) * D2R;            // turn the front toward you
        var cabinMat = keep(new THREE.MeshStandardMaterial({ color: col('pine-trunk'), roughness: 0.9 }));
        var house = new THREE.Group();
        var box = new THREE.Mesh(keep(new THREE.BoxGeometry(7, 4.2, 5.5)), cabinMat);
        box.position.y = 2.1;
        house.add(box);
        var roof = new THREE.Mesh(keep(new THREE.ConeGeometry(5.4, 2.8, 4)), keep(new THREE.MeshStandardMaterial({ color: col('pbr-snow'), roughness: 0.9 })));
        roof.position.y = 5.6;
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1.05, 1, 0.82);
        house.add(roof);
        var win = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.4, 1.1)), keep(new THREE.MeshBasicMaterial({ color: col('lantern'), fog: false })));
        win.position.set(3.51, 2.2, 0);
        win.rotation.y = Math.PI / 2;
        house.add(win);
        house.position.set(wp[0], wy - 0.2, wp[1]);
        house.rotation.y = face;
        scene.add(house);
        lantern = new THREE.Sprite(keep(new THREE.SpriteMaterial({
          map: radialTexture([[0, cssColA('lantern', 1)], [0.14, cssColA('lantern', 0.6)], [0.45, cssColA('lantern', 0.12)], [1, cssColA('lantern', 0)]]),
          depthWrite: false, transparent: true, fog: false
        })));
        var lp = at(WORKSHOP_AZ, WORKSHOP_R - 6);
        lantern.position.set(lp[0], wy + 2.6, lp[1]);
        lantern.scale.set(40, 40, 1);
        scene.add(lantern);
        world.ready = true;
      }
    ];

    var next = 0;
    world.step = function () {
      if (world.failed || next >= steps.length || !alive) return true;
      try {
        steps[next++]();
      } catch (err) {
        world.failed = true;
        world.error = err;
        if (window.console && console.warn) console.warn('[polar-observatory] 3D world unavailable, using the 2D horizon:', err && err.message);
      }
      return next >= steps.length;
    };

    /* Size a drawing buffer and lock the camera to the 2D sky. The world: DPR 2 at most, 1.5 on big buffers, then
       * scaled by app.js's adaptive quality (fewer pixels while frames run slow). */
    function aim(s, rnd, maxDpr) {
      var d = Math.min(s.dpr || 1, maxDpr);
      if (s.W * s.H * d * d > 1.8e6) d = Math.min(d, 1.5);
      d = Math.max(0.5, Math.round(d * (s.quality || 1) * 20) / 20);
      if (rnd.getPixelRatio() !== d || rnd.domElement.width !== Math.floor(s.W * d) ||
        rnd.domElement.height !== Math.floor(s.H * d)) {
        rnd.setPixelRatio(d);
        rnd.setSize(s.W, s.H, false);
      }
      var full = s.H + s.insetB;                                                 // the sky's principal point sits insetB/2 up
      camera.fov = 2 * Math.atan((full / 2) / s.S) / D2R;
      camera.aspect = s.W / full;
      camera.setViewOffset(s.W, full, 0, s.insetB, s.W, s.H);
      basis.makeBasis(toT(s.r), toT(s.u), toT(s.f).negate());
      camera.quaternion.setFromRotationMatrix(basis);
      camera.updateMatrixWorld();
    }

    /* s: { r, u, f (east-north-up basis), S (focal px), W, H, insetB, dpr, aurora, curtains, t, ... } */
    world.renderAurora = function (s) {
      aim(s, auroraRenderer, 1.25);
      var cs = s.curtains || [];
      for (var i = 0; i < CURTAINS; i++) {
        var mesh = auroraMeshes[i], c = cs[i];
        mesh.visible = !!c;
        if (!c) continue;
        var u = mesh.material.uniforms;
        u.uAz0.value = c.az0; u.uAz1.value = c.az1; u.uBase.value = c.base; u.uAmp.value = c.amp;
        u.uHeight.value = c.height; u.uPh.value = c.ph; u.uT.value = s.t; u.uI.value = s.aurora * c.bright;
      }
      auroraRenderer.render(auroraScene, camera);
      return auroraRenderer.domElement;
    };

    /* s: as above, plus storm, haze, moonDir (east-north-up unit vector), moonLit. */
    world.render = function (s) {
      aim(s, renderer, 2);
      var a = s.aurora, t = s.t;
      hemi.intensity = 0.48 + 0.08 * a;
      auroraLight.intensity = 0.09 * a * (0.8 + 0.2 * Math.sin(t * 0.6) * Math.sin(t * 0.23 + 1));
      var moonUp = s.moonDir && s.moonDir[2] > 0.01;
      if (moonUp) {
        moonLight.position.copy(toT(s.moonDir)).multiplyScalar(100);
        moonLight.intensity = 0.15 + 1.1 * s.moonLit;
      } else {
        moonLight.intensity = 0;
      }
      scene.fog.density = 0.00055 * (1 + 4 * s.storm + 1.5 * s.haze);
      sparkT.value = t;

      var u = waterMat.uniforms, cs = s.curtains || [];
      u.uT.value = t;
      u.uAurora.value = a;
      u.uFogDensity.value = scene.fog.density;
      u.uMoonLit.value = moonUp ? 0.25 + s.moonLit : 0;
      if (moonUp) u.uMoonDir.value.copy(toT(s.moonDir)).normalize();
      for (var i = 0; i < CURTAINS; i++) {
        var c = cs[i];
        if (c) { u.uCurA.value[i].set(c.az0, c.az1, c.base, c.height); u.uCurB.value[i].set(c.amp, c.bright, c.ph, 1); }
        else u.uCurB.value[i].w = 0;
      }

      // The bear breathes slowly and now and then turns its head to look along the ice, or at you.
      var breathe = Math.sin(t * 1.35);
      bear.body.scale.set(1, 1 + 0.014 * breathe, 1 + 0.018 * breathe);
      bear.head.rotation.y = 0.32 * Math.sin(t * 0.21) + 0.12 * Math.sin(t * 0.57 + 2) + 0.18;
      bear.head.rotation.z = -0.06 + 0.05 * Math.sin(t * 0.33 + 1);
      lantern.material.opacity = 0.85 + 0.15 * Math.sin(t * 7.3) * Math.sin(t * 3.1);

      renderer.render(scene, camera);
      return renderer.domElement;
    };

    world.dispose = function () {
      alive = false;
      owned.forEach(function (o) { if (o && o.dispose) o.dispose(); });
      owned = [];
      if (envRT) envRT.dispose();
      [renderer, auroraRenderer].forEach(function (r) { if (r) { r.dispose(); r.forceContextLoss(); } });
      renderer = auroraRenderer = scene = auroraScene = camera = null;
      auroraMeshes = [];
      world.ready = world.auroraReady = false;
    };

    return world;
  }

  window.POLAR_OBSERVATORY_WORLD3D = { create: create };
})();
