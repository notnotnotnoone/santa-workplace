/*
 * apps/polar-observatory/world3d.js: the North Pole you stand in, as real 3D (three.js, from vendor/ via core).
 *
 * Two scenes share one WebGL renderer and a camera locked to the 2D sky's (same orientation, focal length and
 * principal point):
 *   - the northern lights: five curved ribbon meshes on a sphere around the eye, shaded on the GPU (emerald hem,
 *     fine vertical rays, a fade through glacier cyan to night blue). app.js adds this frame onto the sky behind
 *     the stars, so there is no per-strip canvas work and no blur on the CPU.
 *   - the world: an island of snow and ice about 400 m across, with you on a rise near its middle some 20 m above
 *     the sea: rolling snow hills, wind drifts and a broken rock-and-ice shore. Around it the Arctic Ocean runs out
 *     in every direction into the polar mist (a water shader with drifting ripples, Fresnel sheen, shore foam and
 *     the aurora and Moon in it), with tiered icebergs and bobbing floes at every distance and snowy mountain
 *     ranges far off in the haze. A polar bear walks the slope below you; spruce stand on a hill; the lantern of
 *     Santa's workshop glows near the shore. app.js draws this frame over the stars and under the weather.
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
  var GROUND = -EYE;                // the snow under your feet, on a rise near the middle of the island
  var SEA = GROUND - 20;            // the sea: you stand about 20 m above it, so the ocean opens out below you
  var SKY_R = 5000;                 // the aurora hangs on this sphere around the eye
  var CURTAINS = 5;

  // The island's coastline: a radius in metres for each angle (three.js atan2(z, x)), a sum of whole-number
  // harmonics so it closes on itself. The water shader gets the same numbers, so its shore foam sits on the shore.
  var COAST_R0 = 195;
  var COAST = [[2, 26, 1.3], [3, 17, 0.4], [5, 10, 2.2], [7, 6, 4.1], [11, 4, 0.9], [17, 2.5, 3.3]];
  function coastR(th) {
    var r = COAST_R0;
    for (var i = 0; i < COAST.length; i++) r += COAST[i][1] * Math.sin(COAST[i][0] * th + COAST[i][2]);
    return r;
  }
  var COAST_GLSL = 'float coastR(float th) { return ' + COAST_R0.toFixed(1) + COAST.map(function (c) {
    return ' + ' + c[1].toFixed(2) + ' * sin(' + c[0].toFixed(1) + ' * th + ' + c[2].toFixed(2) + ')';
  }).join('') + '; }';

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

  /* The northern lights. Each curtain is a ribbon that runs right round the sky (or across a span of it, away from
     the Pole), with no ends to cut off. Its shape comes from noise, not sine waves: 3D value noise sampled on a
     circle (so it closes on itself round the sky) with time as the third axis, domain-warped by more noise, so the
     curtain snakes and folds unpredictably. Broad noise patches decide where it is lit: they drift sideways round
     the sky and swell or fade, so one region blooms while another goes dark. Fine vertical rays slide and morph
     inside the lit stretches. AURORA_NOISE is shared by the ribbons and by the small map the sea reflects. */
  var AURORA_NOISE = [
    'float ah(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float avn(vec3 x) {',
    '  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(ah(i), ah(i + vec3(1.0, 0.0, 0.0)), f.x), mix(ah(i + vec3(0.0, 1.0, 0.0)), ah(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),',
    '             mix(mix(ah(i + vec3(0.0, 0.0, 1.0)), ah(i + vec3(1.0, 0.0, 1.0)), f.x), mix(ah(i + vec3(0.0, 1.0, 1.0)), ah(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);',
    '}',
    'float afbm(vec3 p) {',
    '  float s = 0.0, a = 0.5;',
    '  for (int i = 0; i < 3; i++) { s += a * avn(p); p = p * 2.03 + 17.3; a *= 0.5; }',
    '  return s / 0.875;',
    '}',
    // x: height offset -1..1 (snaking), y: how lit this stretch is 0..1 (bloom), z: fold 0..1, w: ray reach 0..1
    'vec4 auroraShape(float az, float t, float sd) {',
    '  float a = radians(az);',
    '  vec2 c = vec2(cos(a), sin(a));',
    '  vec3 p = vec3(c * 1.9, t * 0.035 + sd);',
    '  vec2 w = vec2(afbm(p + vec3(sd, 3.1, 0.0)), afbm(p + vec3(7.7, sd, 1.3))) - 0.5;',
    '  float snake = afbm(vec3(c * 1.8 + w * 1.0, t * 0.05 + sd * 1.7)) * 2.0 - 1.0;',
    '  float d = a + t * 0.012 + sd;',                                     // the lit patches drift round the sky
    '  float bloom = smoothstep(0.36, 0.7, afbm(vec3(cos(d) * 1.7, sin(d) * 1.7, t * 0.022 + sd * 3.0)));',
    '  float fold = afbm(vec3(c * 6.0 + w * 1.4, t * 0.09 + sd));',
    '  float reach = afbm(vec3(c * 4.0, t * 0.06 + sd * 2.0));',
    '  return vec4(snake, bloom, fold, reach);',
    '}',
    // periodic value noise: x wraps every N cells (once round the sky), y runs free (time)
    'float pnoise(float x, float y, float N, float sd) {',
    '  float i = floor(x), f = fract(x), j = floor(y), g = fract(y);',
    '  f = f * f * (3.0 - 2.0 * f); g = g * g * (3.0 - 2.0 * g);',
    '  float i0 = mod(i, N), i1 = mod(i + 1.0, N);',
    '  return mix(mix(ah(vec3(i0, j, sd)), ah(vec3(i1, j, sd)), f), mix(ah(vec3(i0, j + 1.0, sd)), ah(vec3(i1, j + 1.0, sd)), f), g);',
    '}'
  ].join('\n');

  var AURORA_VERT = [
    'uniform float uAz0, uAz1, uBase, uAmp, uHeight, uPh, uT;',
    'varying float vAz;',
    'varying float vV;',
    'varying float vU;',
    'varying vec4 vShape;',
    'const float D2R = 0.017453292519943295;',
    AURORA_NOISE,
    'void main() {',
    '  float az = mix(uAz0, uAz1, uv.x);',
    '  vec4 sh = auroraShape(az, uT, uPh);',
    '  float rel = -0.16 + 1.4 * uv.y;',                                  // a little below the hem, for its glow
    '  float alt = min(89.0, uBase + uAmp * 2.4 * sh.x + uHeight * rel);',
    '  float ca = cos(alt * D2R);',
    '  vec3 d = vec3(sin(az * D2R) * ca, sin(alt * D2R), -cos(az * D2R) * ca);',
    '  vAz = az; vV = rel; vU = uv.x; vShape = sh;',
    '  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + d * ' + SKY_R.toFixed(1) + ', 1.0);',
    '}'
  ].join('\n');

  // Per pixel: fine rays (two scales of periodic noise that slide and change), how high the light reaches, and the
  // colour ramp: a soft glow under a luminous emerald hem, emerald rising into pale glacier cyan, then night blue
  // dissolving to nothing. Everything fades smoothly to zero: below the hem, above the rays, along the curtain where
  // it is unlit, and at the ends of a curtain that only spans part of the sky. Premultiplied, blended additively.
  var AURORA_FRAG = [
    'uniform vec3 uAur, uCyan, uDeep;',
    'uniform float uI, uT, uPh, uFull;',
    'varying float vAz;',
    'varying float vV;',
    'varying float vU;',
    'varying vec4 vShape;',
    AURORA_NOISE,
    'void main() {',
    '  float ends = uFull > 0.5 ? 1.0 : smoothstep(0.0, 0.22, min(vU, 1.0 - vU));',
    '  float x = vAz / 360.0;',
    '  float r1 = pnoise(x * 520.0 + uT * 0.55, uT * 0.32, 520.0, uPh);',
    '  float r2 = pnoise(x * 140.0 - uT * 0.22, uT * 0.15 + 7.0, 140.0, uPh + 3.0);',
    '  float ray = r1 * r1 * r1 * 0.65 + r2 * r2 * 0.5;',
    '  float top = 0.5 + 0.4 * vShape.w + 0.32 * ray;',
    '  float s = vV / top;',
    '  float a; vec3 c;',
    '  if (s < 0.0) { float g = clamp(1.0 + s / 0.14, 0.0, 1.0); a = 0.08 * g * g * (3.0 - 2.0 * g); c = uAur; }',
    '  else if (s < 0.09) { a = mix(0.08, 0.66, smoothstep(0.0, 0.09, s)); c = uAur; }',
    '  else if (s < 0.22) { a = mix(0.66, 0.38, smoothstep(0.09, 0.22, s)); c = uAur; }',
    '  else if (s < 0.55) { float k = smoothstep(0.22, 0.55, s); a = mix(0.38, 0.16, k); c = mix(uAur, uCyan, k); }',
    '  else { float k = smoothstep(0.55, 1.0, s); a = mix(0.16, 0.0, k); c = mix(uCyan, uDeep, k); }',
    '  float fold = 0.35 + 0.9 * vShape.z * vShape.z;',
    '  a = clamp(a * uI * ends * vShape.y * fold * (0.4 + 0.85 * ray), 0.0, 1.0);',
    '  gl_FragColor = vec4(c * a, a);',
    '}'
  ].join('\n');

  // The aurora map the sea reflects: one row per curtain, 256 azimuths. R: how brightly that stretch is lit (with
  // the sky-wide activity), G: hem altitude / 90, B: height / 60. Same noise as the ribbons, so the reflections lie
  // exactly under the light.
  var AURORA_MAP_FRAG = [
    'uniform float uT, uAct;',
    'uniform vec4 uMA[' + CURTAINS + '];',
    'uniform vec4 uMB[' + CURTAINS + '];',
    AURORA_NOISE,
    'void main() {',
    '  int row = int(floor(gl_FragCoord.y));',
    '  vec4 A = vec4(0.0), B = vec4(0.0);',
    '  for (int k = 0; k < ' + CURTAINS + '; k++) { if (k == row) { A = uMA[k]; B = uMB[k]; } }',
    '  if (B.w < 0.5) { gl_FragColor = vec4(0.0); return; }',
    '  float az = (gl_FragCoord.x - 0.5) / 256.0 * 360.0;',
    '  float aa = az;',
    '  if (aa < A.x) aa += 360.0;',
    '  float u = (aa - A.x) / (A.y - A.x);',
    '  float ends = B.z > 0.5 ? 1.0 : (u > 0.0 && u < 1.0 ? smoothstep(0.0, 0.22, min(u, 1.0 - u)) : 0.0);',
    '  vec4 sh = auroraShape(aa, uT, B.y);',
    '  float lit = clamp(sh.y * ends * B.x * uAct * (0.35 + 0.9 * sh.z * sh.z), 0.0, 1.0);',
    '  gl_FragColor = vec4(lit, clamp((A.z + A.w * 2.4 * sh.x) / 90.0, 0.0, 1.0), clamp(B.w / 60.0, 0.0, 1.0), 1.0);',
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
    'uniform vec3 uDeep, uScatter, uSkyTop, uSkyLow, uAur, uMoonCol, uMoonDir, uFogColor, uFoam;',
    'uniform sampler2D uAurMap;',
    'varying vec3 vW;',
    COAST_GLSL,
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
    '    vec4 m = texture2D(uAurMap, vec2(az / 360.0, (float(i) + 0.5) / 8.0));',
    '    if (m.r < 0.004) continue;',
    '    float base = m.g * 90.0, h = (alt - base) / max(m.b * 60.0, 1.0);',
    '    float body = smoothstep(-0.04, 0.03, h) * (1.0 - smoothstep(0.05, 0.9, h));',
    '    float smear = exp(min(alt - base, 0.0) / 7.0) * 0.55;',
    '    aur += m.r * max(body, smear);',
    '  }',
    '  vec3 refl = sky + uAur * aur * uAurora * 0.75;',
    '  refl += uMoonCol * pow(max(dot(R, uMoonDir), 0.0), 400.0) * uMoonLit * 5.0;',
    '  vec3 col = mix(uDeep + uScatter * pow(ndv, 3.0) * 0.4, refl, fres);',
    // Shore foam: a broken pale fringe where the swell meets the island, surging in and out.
    '  float shore = length(vW.xz) - coastR(atan(vW.z, vW.x)) + 1.6;',
    '  float fn = texture2D(uNormal, p / 2.3 + vec2(uT * 0.03, -uT * 0.02)).x;',
    '  float surge = 0.5 + 0.5 * sin(uT * 0.9 - shore * 0.8);',
    '  float foam = (1.0 - smoothstep(0.0, 3.0 + 4.0 * surge, shore)) * smoothstep(0.32, 0.66, fn + 0.22 * surge);',
    '  col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * 0.8);',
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

  // Far mountains: their own mist, thick at the sea and thinning up the slopes, so the peaks rise out of the haze.
  var MIST_VERT = '#include <project_vertex>\nvMistY = (modelMatrix * vec4(transformed, 1.0)).y;';
  var MIST_FRAG = [
    '#ifdef USE_FOG',
    '  float mistK = clamp(uMist * mix(0.94, 0.62, smoothstep(' + SEA.toFixed(1) + ', ' + (SEA + 520).toFixed(1) + ', vMistY)), 0.0, 1.0);',
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mistK);',
    '#endif'
  ].join('\n');

  // The lighthouse beam: a long cone of light, brightest at the lamp and soft at its edges, fading with distance.
  var BEAM_VERT = [
    'uniform float uLen;',
    'varying float vAlong;',
    'varying vec3 vNw;',
    'varying vec3 vPw;',
    'void main() {',
    '  vAlong = position.x / uLen;',
    '  vec4 w = modelMatrix * vec4(position, 1.0);',
    '  vPw = w.xyz;',
    '  vNw = normalize(mat3(modelMatrix) * normal);',
    '  gl_Position = projectionMatrix * viewMatrix * w;',
    '}'
  ].join('\n');
  var BEAM_FRAG = [
    'uniform vec3 uCol;',
    'uniform float uI;',
    'varying float vAlong;',
    'varying vec3 vNw;',
    'varying vec3 vPw;',
    'void main() {',
    '  vec3 V = normalize(cameraPosition - vPw);',
    '  float edge = pow(abs(dot(normalize(vNw), V)), 1.6);',
    '  float a = uI * edge * pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.7) * smoothstep(0.0, 0.03, vAlong);',
    '  gl_FragColor = vec4(uCol * a, a);',
    '}'
  ].join('\n');

  /* ---------------------------------------------------------------- the world */

  function create(THREE, opts) {
    var C = opts.colours;               // palette name -> [r, g, b] 0..255
    var L = opts.layout || {};          // openAz: where app.js opens the view
    var A = window.POLAR_OBSERVATORY_ARCTIC;
    var OPEN = L.openAz === undefined ? 235 : L.openAz;               // kept low and clear, so the sea stays in view
    var world = { ready: false, auroraReady: false, failed: false, error: null, progress: 0 };
    var renderer = null, auroraRenderer = null, scene = null, auroraScene = null, camera = null, envRT = null;
    var hemi = null, auroraLight = null, moonLight = null;
    var FONT = opts.font || 'serif';
    var auroraMeshes = [], waterMat = null, snowShader = null, floes = [], mistU = { value: 1 };
    var bearPairs = [], frost = [], foxes = [], owls = [], perches = [], whale = null, rings = [], herd = [], smoke = [];
    var lamps = [], beams = null;
    var aurMap = null, aurMapMat = null, aurMapScene = null, aurMapCam = null, aurMapFrame = 0;
    var parked = null, team = null, lastAnimT = null;
    var eveT0 = null, eveFlight = -1, eveAz = 0;
    var shared = {};

    /* How active the whole display is right now: it wanders slowly between a quiet glow and a full storm. */
    function auroraActivity(t) { return 0.62 + 0.38 * smooth01(0.5 + 0.75 * noise2(t * 0.03, 3.3, 777)); }
    var sparkT = { value: 0 };
    var maps = {};
    var mapsPending = 0, mapsDone = false; // the baked maps still loading, and whether they have all been asked for
    function mapLoaded() { mapsPending--; }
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

    /* ------------------------------------------------------------ the island: one height field */

    var PINE_AZ = 285, PINE_R = 105;
    var pineAt = at(PINE_AZ, PINE_R);
    // Behind you (opposite the view you open on): a rise with a pine grove, Santa's cabin on a level plot, a
    // trodden trail up to it from just behind where you stand, and reindeer grazing by the trees.
    var BACK = (OPEN + 180) % 360;
    var CABIN_AZ = BACK - 3, CABIN_R = 60;
    var cabinAt = at(CABIN_AZ, CABIN_R), riseAt = at(BACK, 76);
    var TRAIL = [at(BACK, 3), at(BACK + 3, 18), at(BACK - 1, 34), at(CABIN_AZ, CABIN_R - 7)];
    var HERD = [
      [BACK + 24, 70, 0.3, true],
      [BACK + 33, 79, 2.1, false],
      [BACK + 17, 86, 4.4, true],
      [BACK - 24, 68, 1.2, false],
      [BACK - 34, 82, 3.6, true],
      [OPEN + 72, 54, 5.1, false],
      [OPEN - 66, 60, 2.8, false]
    ];
    var lastRock = 0, lastTrail = 99, padH = null;
    function segDist(px, pz, a, b) {
      var dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
      var t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0;
      return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
    }
    function trailDist(x, z) {
      var d = 1e9;
      for (var i = 0; i < TRAIL.length - 1; i++) d = Math.min(d, segDist(x, z, TRAIL[i], TRAIL[i + 1]));
      return d;
    }

    /* Height above GROUND (negative: toward and under the sea). A dome from your feet down to the shore, rolling
       hills (kept low toward the view you open on), wind drifts, hummocks, a hill for the spruce, and a band of
       broken rock and ice along the coast, which then drops into the sea. */
    function heightAt(x, z) {
      var r = Math.hypot(x, z), az = azOf(x, z), R = coastR(Math.atan2(z, x)), d = r - R;
      var u = Math.min(1.3, r / R);
      // You stand on a small summit: the snow drops 2.5 m around you, then runs down in a gently concave slope to
      // 1.2 m above the sea at the shore, so from the top you see all of it, the coast and the open water beyond.
      var knoll = -2.5 * (1 - Math.exp(-r * r / (2 * 14 * 14)));
      var dome = (SEA - GROUND + 1.2 + 2.5) * Math.pow(Math.sqrt(u * u + 0.0025) - 0.05, 0.85) / 0.958 + knoll;
      var inland = smooth01(-d / 45);
      var near = smooth01((r - 6) / 40);                                    // level where you stand
      var away = smooth01((Math.abs(angDiff(az, OPEN)) - 30) / 25);        // 0 toward the view you open on
      var fbm = 0.55 * noise2(x / 120, z / 120, 11) + 0.3 * noise2(x / 55, z / 55, 15) + 0.15 * noise2(x / 22, z / 22, 16);
      var hills = 9 * smooth01((fbm + 0.08) / 0.62) * smooth01((r - 25) / 70) * inland * (0.1 + 0.9 * away);
      var w = x * 0.819 + z * 0.574;                                        // drifts across a wind from about 35 degrees
      var drift = 0.55 * (0.5 + 0.5 * Math.sin(w / 6.5 + 1.8 * noise2(x / 40, z / 40, 13))) * (0.6 + 0.4 * noise2(x / 90, z / 90, 14));
      var hum = 0.9 * (0.5 + 0.5 * noise2(x / 12, z / 12, 12));
      var px = x - pineAt[0], pz = z - pineAt[1];
      var pineHill = 11 * Math.exp(-(px * px + pz * pz) / (2 * 45 * 45)) * inland;
      var band = smooth01((d + 18) / 9) * (1 - smooth01((d - 3) / 4));     // the shore
      lastRock = band * Math.max(0, noise2(x / 9, z / 9, 18) * 1.4 + 0.25);
      var rocks = band * (1.8 * Math.pow(Math.max(0, noise2(x / 7, z / 7, 19)), 1.3) + 0.5 * lastRock);
      var rx = x - riseAt[0], rz = z - riseAt[1];
      var rise = 10 * Math.exp(-(rx * rx + rz * rz) / (2 * 46 * 46)) * inland * smooth01((r - 18) / 34);   // not under your feet
      var land = dome + near * (hills + (drift + hum) * (0.35 + 0.65 * away)) + pineHill + rise + rocks;
      var cx = x - cabinAt[0], cz = z - cabinAt[1], cd = cx * cx + cz * cz;       // the cabin's level plot
      if (padH !== null && cd < 324) land += (padH - land) * (1 - smooth01((Math.sqrt(cd) - 9) / 9));
      lastTrail = trailDist(x, z);                                              // the trodden trail
      if (lastTrail < 2.4) land -= 0.14 * (1 - smooth01(lastTrail / 2.4));
      return land + (SEA - GROUND - 6 - land) * smooth01((d + 4) / 10);   // the shore drops into the sea
    }
    world.heightAt = function (x, z) { return GROUND + heightAt(x, z); };

    function terrain() {
      var SEG = 288, rings = [0], pos = [], uv = [], idx = [], rock = [], trail = [];
      for (var rr = 1.5; rr < 330; rr *= 1.024) rings.push(rr);
      rings.push(330);
      rings.forEach(function (r, ri) {
        var count = ri === 0 ? 1 : SEG;
        for (var k = 0; k < count; k++) {
          var a = k / SEG * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
          pos.push(x, heightAt(x, z), z);
          rock.push(lastRock);
          trail.push(lastTrail);
          uv.push(x / 8, -z / 8);                 // one snow tile every 8 m (about 50 across the island)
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
      // Blue ice on steep faces; dark rock breaking through along the shore.
      var n = g.attributes.normal, ice = col('ice-band'), stone = col('rock'), packed = col('pbr-snow-shade');
      var colours = new Float32Array(n.count * 3);
      for (var v = 0; v < n.count; v++) {
        var steep = smooth01((0.92 - n.getY(v)) / 0.3);
        var ki = steep * 0.75, kr = Math.min(1, rock[v]) * (0.35 + 0.65 * steep);
        var cr = 1 + (ice.r - 1) * ki, cg = 1 + (ice.g - 1) * ki, cb = 1 + (ice.b - 1) * ki;
        cr += (stone.r - cr) * kr; cg += (stone.g - cg) * kr; cb += (stone.b - cb) * kr;
        var kt = (1 - smooth01(trail[v] / 2)) * 0.5;                               // packed snow on the trail
        colours[v * 3] = cr + (packed.r - cr) * kt;
        colours[v * 3 + 1] = cg + (packed.g - cg) * kt;
        colours[v * 3 + 2] = cb + (packed.b - cb) * kt;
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

    /* A pack-ice floe of radius ~1: an irregular flat slab, snow on top and ice on the sides (two groups). The
       floes are instances of three of these, scaled, turned and bobbing on the swell. */
    function floeShape(seed) {
      var r = rng(seed), m = 8 + Math.floor(r() * 4), ring = [], top = [], topUv = [], side = [], sideUv = [];
      for (var i = 0; i < m; i++) {
        var a = (i + r() * 0.5) / m * Math.PI * 2, rr = 0.7 + r() * 0.45;
        ring.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      var yt = 0.35, yb = -0.7;
      for (var j = 0; j < m; j++) {
        var p0 = ring[j], p1 = ring[(j + 1) % m];
        top.push(0, yt, 0, p1[0], yt, p1[1], p0[0], yt, p0[1]);
        topUv.push(0, 0, p1[0] * 0.6, -p1[1] * 0.6, p0[0] * 0.6, -p0[1] * 0.6);
        side.push(p0[0], yt, p0[1], p1[0], yt, p1[1], p0[0], yb, p0[1], p1[0], yt, p1[1], p1[0], yb, p1[1], p0[0], yb, p0[1]);
        var u0 = j / m * 2, u1 = (j + 1) / m * 2;
        sideUv.push(u0, 0.15, u1, 0.15, u0, 0, u1, 0.15, u1, 0, u0, 0);
      }
      var g = geometry(top.concat(side), topUv.concat(sideUv), null);
      g.addGroup(0, top.length / 3, 0);
      g.addGroup(top.length / 3, side.length / 3, 1);
      return g;
    }

    /* Far mountains: clusters of jagged low-poly peaks standing in the sea, snow on the gentler faces and dark rock
       on the steep ones. [from azimuth, to azimuth, peaks, nearest, farthest] - sectors, not a ring around you. */
    function mountainsGeometry() {
      var RANGES = [[150, 194, 5, 3600, 5600], [266, 296, 4, 4200, 6000], [336, 368, 5, 3400, 5400], [68, 100, 4, 4400, 6200]];
      var pos = [], cols = [], r = rng(606), snow = col('pbr-snow'), stone = col('rock'), n = 0;
      var a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      RANGES.forEach(function (R) {
        for (var i = 0; i < R[2]; i++, n++) {
          var az = R[0] + (R[1] - R[0]) * (i + 0.2 + r() * 0.6) / R[2], d = R[3] + r() * (R[4] - R[3]);
          var h = 200 + r() * 360, rad = h * (1.5 + r() * 0.9), lean = (r() - 0.5) * 0.35 * rad, seed = 700 + n * 7;
          var cg = new THREE.ConeGeometry(rad, h, 11, 6), ng = cg.toNonIndexed();
          cg.dispose();
          var p = ng.attributes.position, base = at(az, d), first = pos.length;
          for (var v = 0; v < p.count; v++) {
            var x = p.getX(v), y = p.getY(v), z = p.getZ(v), t = y / h + 0.5;
            var ang = Math.atan2(z, x), rr = Math.hypot(x, z);
            rr *= 1 + 0.24 * noise2(Math.cos(ang) * 2.2 + seed, Math.sin(ang) * 2.2 + t * 3.1, seed);
            var yy = t * h * (1 + 0.1 * noise2(Math.cos(ang) * 3 + t * 2, Math.sin(ang) * 3, seed + 1));
            pos.push(base[0] + Math.cos(ang) * rr + lean * t, SEA - 25 + yy, base[1] + Math.sin(ang) * rr);
          }
          ng.dispose();
          for (var q = first; q < pos.length; q += 9) {                 // colour each facet: snow or rock
            a.set(pos[q], pos[q + 1], pos[q + 2]); b.set(pos[q + 3], pos[q + 4], pos[q + 5]); c.set(pos[q + 6], pos[q + 7], pos[q + 8]);
            var ny = b.clone().sub(a).cross(c.clone().sub(a)).normalize().y;
            var tf = ((a.y + b.y + c.y) / 3 - SEA) / h;
            var isSnow = ny > 0.62 - 0.3 * tf + 0.12 * (hashI(q, n, 31) - 0.5);
            var k = isSnow ? snow : stone;
            for (var e = 0; e < 3; e++) cols.push(k.r, k.g, k.b);
          }
        }
      });
      return geometry(pos, null, null, cols);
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

    function cloneBaked(list, parent) {
      for (var i = 0; i < list.length; i++) parent.add(new THREE.Mesh(list[i].g, list[i].m));
    }
    function bakedParts(group) {
      var out = [];
      group.children.forEach(function (c) { if (c.isMesh) out.push({ g: c.geometry, m: c.material }); });
      return out;
    }

    /* A floppy low-poly Santa hat: a cranberry cone bent back at the tip, an ivory fur band and a pom-pom. */
    function getHatAssets() {
      if (shared.hat) return shared.hat;
      var red = mat('hat-red', { roughness: 0.75 }), trim = mat('hat-trim', { roughness: 0.95 });
      var cone = keep(new THREE.ConeGeometry(0.125, 0.32, 10, 5));
      cone.translate(0, 0.16, 0);
      var p = cone.attributes.position;
      for (var i = 0; i < p.count; i++) { var k = p.getY(i) / 0.32; p.setX(i, p.getX(i) - k * k * 0.17); p.setY(i, p.getY(i) - k * k * 0.05); }
      cone.computeVertexNormals();
      var band = keep(new THREE.TorusGeometry(0.125, 0.04, 6, 16));
      var pom = keep(new THREE.SphereGeometry(0.05, 8, 6));
      shared.hat = { red: red, trim: trim, cone: cone, band: band, pom: pom };
      return shared.hat;
    }
    function makeHat(scale, pos, rotZ) {
      var a = getHatAssets(), g = new THREE.Group();
      g.add(new THREE.Mesh(a.cone, a.red));
      var band = new THREE.Mesh(a.band, a.trim);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.02;
      g.add(band);
      var pom = new THREE.Mesh(a.pom, a.trim);
      pom.position.set(-0.17, 0.27, 0);
      g.add(pom);
      if (pos) g.position.set(pos[0], pos[1], pos[2]);
      else g.position.set(0.47, 0.085, 0);
      g.rotation.z = rotZ === undefined ? 0.22 : rotZ;
      if (scale && scale !== 1) g.scale.setScalar(scale);
      return g;
    }

    function getBearAssets() {
      if (shared.bear) return shared.bear;
      var fur = keep(new THREE.MeshStandardMaterial({ color: col('bear-fur'), roughness: 0.82, envMapIntensity: 0.85, emissive: col('bear-fur', 0.06) }));
      var dark = keep(new THREE.MeshStandardMaterial({ color: col('bear-nose'), roughness: 0.35 }));
      var bodyGeo = loft([
        [-1.04, 0.93, 0, 0.02, 0.02], [-0.99, 0.94, 0, 0.1, 0.09], [-0.92, 0.92, 0, 0.29, 0.25], [-0.74, 0.88, 0, 0.42, 0.36],
        [-0.48, 0.84, 0, 0.44, 0.38], [-0.14, 0.8, 0, 0.43, 0.375], [0.18, 0.8, 0, 0.43, 0.35], [0.4, 0.83, 0, 0.4, 0.31],
        [0.6, 0.85, 0, 0.28, 0.22], [0.7, 0.85, 0, 0.04, 0.04]
      ], 'x', 4, 18);
      var skullGeo = loft([
        [-0.1, 0, 0, 0.02, 0.02], [-0.05, 0, 0, 0.27, 0.22], [0.2, -0.03, 0, 0.225, 0.185], [0.37, -0.06, 0, 0.19, 0.16],
        [0.51, -0.07, 0, 0.17, 0.145], [0.61, -0.08, 0, 0.15, 0.125], [0.71, -0.11, 0, 0.11, 0.095],
        [0.81, -0.125, 0, 0.085, 0.075], [0.88, -0.13, 0, 0.055, 0.05], [0.91, -0.13, 0, 0.01, 0.01]
      ], 'x', 4, 16);
      var earGeo = keep(new THREE.SphereGeometry(0.045, 10, 8));
      var noseGeo = keep(new THREE.SphereGeometry(0.036, 10, 8));
      var eyeGeo = keep(new THREE.SphereGeometry(0.017, 8, 6));
      function buildHead(withHat) {
        var h = new THREE.Group();
        h.add(new THREE.Mesh(skullGeo, fur));
        [[0.49, 0.07, 0.09], [0.49, 0.07, -0.09]].forEach(function (e) {
          var ear = new THREE.Mesh(earGeo, fur);
          ear.position.set(e[0], e[1], e[2]);
          ear.scale.set(0.7, 1, 1);
          h.add(ear);
        });
        var nose = new THREE.Mesh(noseGeo, dark);
        nose.position.set(0.905, -0.115, 0);
        h.add(nose);
        [0.083, -0.083].forEach(function (z) {
          var eye = new THREE.Mesh(eyeGeo, dark);
          eye.position.set(0.66, -0.035, z);
          h.add(eye);
        });
        if (withHat) h.add(makeHat(1, [0.47, 0.085, 0], 0.22));
        return bakedParts(bake(h));
      }
      function legGeo(hind) {
        var top = hind ? 0.86 : 0.8;
        var k = hind
          ? [[0.86, 0.04, 0, 0.27, 0.2], [0.6, 0, 0, 0.2, 0.16], [0.34, -0.1, 0, 0.12, 0.11], [0.13, -0.04, 0, 0.11, 0.105],
            [0.05, 0.03, 0, 0.16, 0.13], [0.005, 0.06, 0, 0.145, 0.12], [-0.002, 0.06, 0, 0.02, 0.02]]
          : [[0.8, 0, 0, 0.19, 0.15], [0.52, 0.02, 0, 0.155, 0.13], [0.28, 0.02, 0, 0.12, 0.11], [0.12, 0.02, 0, 0.115, 0.11],
            [0.05, 0.08, 0, 0.165, 0.13], [0.005, 0.1, 0, 0.15, 0.12], [-0.002, 0.1, 0, 0.02, 0.02]];
        return loft(k.map(function (row) { return [row[0] - top, row[1], row[2], row[3], row[4]]; }), 'y', 3, 12);
      }
      var shadowGeo = keep(new THREE.PlaneGeometry(1, 1));
      var shadowMat = keep(new THREE.MeshBasicMaterial({
        color: col('ocean'), transparent: true, opacity: 0.45, depthWrite: false,
        alphaMap: radialTexture([[0, cssCol('pbr-snow')], [0.55, cssCol('pbr-snow', 0.47)], [1, cssCol('pbr-snow', 0)]])
      }));
      shared.bear = {
        fur: fur, bodyGeo: bodyGeo, headPlain: buildHead(false), headHat: buildHead(true),
        frontLeg: legGeo(false), hindLeg: legGeo(true), shadowGeo: shadowGeo, shadowMat: shadowMat
      };
      return shared.bear;
    }

    /* The polar bear: long neck, small low-carried head, high hindquarters, heavy paws. Faces +x, feet on y = 0,
       about 2.5 m nose to tail. Shares geometries and materials across every copy. */
    function makeBear(hat) {
      var a = getBearAssets();
      var group = new THREE.Group();
      var body = new THREE.Mesh(a.bodyGeo, a.fur);
      group.add(live(body));
      var head = live(new THREE.Group());
      head.position.set(0.55, 0.86, 0);
      cloneBaked(hat ? a.headHat : a.headPlain, head);
      group.add(head);
      var legs = [];
      [[0.42, 0.17, false], [0.42, -0.17, false], [-0.62, 0.19, true], [-0.62, -0.19, true]].forEach(function (l) {
        var pivot = live(new THREE.Group());
        pivot.position.set(l[0], l[2] ? 0.86 : 0.8, l[1]);
        pivot.add(new THREE.Mesh(l[2] ? a.hindLeg : a.frontLeg, a.fur));
        group.add(pivot);
        legs.push(pivot);
      });
      var shadow = new THREE.Mesh(a.shadowGeo, a.shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(2.9, 1.2, 1);
      shadow.position.set(-0.1, 0.015, 0);
      group.add(shadow);
      return { group: group, body: body, head: head, legs: legs };     // body stays its own mesh: it breathes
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

    /* ------------------------------------------------------------ small helpers for the living things and places */

    function mat(name, extra) {
      var o = { color: col(name), roughness: 0.85 };
      for (var k in extra) o[k] = extra[k];
      return keep(new THREE.MeshStandardMaterial(o));
    }
    function mesh(geo, material) { return new THREE.Mesh(keep(geo), material); }
    function V3(x, y, z) { return new THREE.Vector3(x, y, z); }
    function rod(a, b, r, material) {                       // a thin tapered cylinder from point a to point b
      var v = new THREE.Vector3().subVectors(b, a), len = v.length();
      var m = mesh(new THREE.CylinderGeometry(r * 0.7, r, len, 5), material);
      m.position.copy(a).addScaledVector(v, 0.5);
      m.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize());
      return m;
    }
    /* Fewer draw calls: merge every static mesh under root into one mesh per material, in root's own space. Parts
       marked live (legs, heads, wings, the lighthouse beams) are left alone, to be baked on their own if wanted. */
    var bakeInv = new THREE.Matrix4(), bakeM = new THREE.Matrix4();
    function live(o) { o.userData.live = true; return o; }
    function bake(root) {
      root.updateMatrixWorld(true);
      bakeInv.copy(root.matrixWorld).invert();
      var buckets = [], gone = [];
      (function walk(node) {
        node.children.forEach(function (o) {
          if (o.userData.live) return;
          if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material)) {
            var g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
            g.applyMatrix4(bakeM.multiplyMatrices(bakeInv, o.matrixWorld));
            var b = buckets.filter(function (x) { return x.m === o.material; })[0];
            if (!b) buckets.push(b = { m: o.material, g: [] });
            b.g.push(g);
            gone.push(o);
          }
          walk(o);
        });
      })(root);
      gone.forEach(function (o) { o.parent.remove(o); });
      buckets.forEach(function (b) {
        var withUv = b.g.every(function (g) { return !!g.attributes.uv; }), pos = [], nor = [], uv = [];
        b.g.forEach(function (g) {
          Array.prototype.push.apply(pos, g.attributes.position.array);
          Array.prototype.push.apply(nor, g.attributes.normal.array);
          if (withUv) Array.prototype.push.apply(uv, g.attributes.uv.array);
          g.dispose();
        });
        var mg = keep(new THREE.BufferGeometry());
        mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        mg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        if (withUv) mg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        root.add(new THREE.Mesh(mg, b.m));
      });
      return root;
    }
    function faceAz(obj, az) { obj.rotation.y = (90 - az) * D2R; }  // turn a model that faces +x toward azimuth az
    function fan(points, material) {                        // a flat shape: a fan of triangles around points[0]
      var pos = [];
      for (var i = 1; i < points.length - 1; i++) pos.push.apply(pos, points[0].concat(points[i], points[i + 1]));
      return new THREE.Mesh(geometry(pos, null, null), material);
    }
    var glowTex = {};
    function glowSprite(name, size) {                       // a soft halo of light, for lanterns and lit windows
      var tex = glowTex[name] || (glowTex[name] = radialTexture([[0, cssColA(name, 1)], [0.14, cssColA(name, 0.6)],
        [0.45, cssColA(name, 0.12)], [1, cssColA(name, 0)]]));
      var sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: false })));
      sp.scale.set(size, size, 1);
      return sp;
    }
    function puffSprite(name) {                             // a soft round puff of breath or smoke
      var tex = glowTex['puff-' + name] || (glowTex['puff-' + name] = radialTexture([[0, cssColA(name, 0.9)], [0.45, cssColA(name, 0.4)], [1, cssColA(name, 0)]]));
      return new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, opacity: 0 })));
    }
    function woodTexture(logs) {                            // dark timber: round logs, or boards with grain
      var cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      var g = cv.getContext('2d'), r = rng(logs ? 61 : 62), bands = logs ? 8 : 6, bh = 256 / bands;
      g.fillStyle = cssCol('timber');
      g.fillRect(0, 0, 256, 256);
      for (var b = 0; b < bands; b++) {
        var y0 = b * bh, gr = g.createLinearGradient(0, y0, 0, y0 + bh);
        gr.addColorStop(0, cssColA('timber-dark', 0.85));
        gr.addColorStop(0.18, cssColA('timber', 0));
        gr.addColorStop(logs ? 0.55 : 0.85, cssColA('timber', 0));
        gr.addColorStop(1, cssColA('timber-dark', logs ? 0.9 : 0.6));
        g.fillStyle = gr;
        g.fillRect(0, y0, 256, bh);
        for (var i = 0; i < 12; i++) {
          var yy = y0 + 3 + r() * (bh - 6), wob = r() * 1.6;
          g.strokeStyle = cssColA('timber-dark', 0.2 + r() * 0.3);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(0, yy);
          for (var x = 16; x <= 256; x += 16) g.lineTo(x, yy + Math.sin(x * 0.05 + i) * wob);
          g.stroke();
        }
      }
      return dataTexture(cv, true);
    }
    function windowTexture() {                              // four warm panes in a dark frame
      var cv = document.createElement('canvas');
      cv.width = cv.height = 128;
      var g = cv.getContext('2d'), gr = g.createRadialGradient(64, 72, 6, 64, 64, 92);
      gr.addColorStop(0, cssCol('lantern'));
      gr.addColorStop(1, cssCol('lantern', 0.55));
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = cssCol('timber-dark');
      g.fillRect(0, 0, 128, 10); g.fillRect(0, 118, 128, 10); g.fillRect(0, 0, 10, 128); g.fillRect(118, 0, 10, 128);
      g.fillRect(60, 0, 8, 128); g.fillRect(0, 60, 128, 8);
      return dataTexture(cv, true);
    }
    function signTexture(text, point) {                     // a timber board with brass lettering; point: arrow end
      var cv = document.createElement('canvas');
      cv.width = 512; cv.height = 128;
      var g = cv.getContext('2d');
      g.fillStyle = cssCol('timber');
      g.fillRect(0, 0, 512, 128);
      g.strokeStyle = cssCol('brass');
      g.lineWidth = 5;
      g.strokeRect(12, 12, 488, 104);
      g.fillStyle = cssCol('brass');
      g.font = '62px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 256 - point * 22, 68);
      if (point) {
        var x = point > 0 ? 462 : 50;
        g.beginPath();
        g.moveTo(x + 26 * point, 64); g.lineTo(x - 4 * point, 38); g.lineTo(x - 4 * point, 90);
        g.closePath();
        g.fill();
      }
      return dataTexture(cv, true);
    }

    /* The arctic fox: small, white, a long bushy tail. Faces +x, 0.6 m long. Shares geometry/materials across copies. */
    function getFoxAssets() {
      if (shared.fox) return shared.fox;
      var furM = mat('fox', { roughness: 0.9, envMapIntensity: 0.6, emissive: col('fox', 0.05) });
      var dark = mat('bear-nose', { roughness: 0.5 });
      var bodyGeo = loft([[-0.3, 0.36, 0, 0.02, 0.02], [-0.26, 0.37, 0, 0.1, 0.085], [-0.08, 0.36, 0, 0.125, 0.1],
        [0.12, 0.37, 0, 0.12, 0.095], [0.24, 0.4, 0, 0.09, 0.075], [0.3, 0.42, 0, 0.02, 0.02]], 'x', 4, 12);
      var tailGeo = loft([[0.01, 0, 0, 0.03, 0.03], [-0.09, -0.02, 0, 0.08, 0.075], [-0.25, -0.07, 0, 0.11, 0.1],
        [-0.41, -0.09, 0, 0.09, 0.085], [-0.51, -0.08, 0, 0.02, 0.02]], 'x', 4, 10);
      var legGeo = loft([[0, 0, 0, 0.038, 0.034], [-0.17, 0.01, 0, 0.03, 0.028], [-0.3, 0, 0, 0.026, 0.025],
        [-0.326, 0.02, 0, 0.03, 0.026], [-0.33, 0.02, 0, 0.005, 0.005]], 'y', 3, 8);
      var skullGeo = keep(new THREE.SphereGeometry(0.085, 10, 8));
      var snoutGeo = keep(new THREE.ConeGeometry(0.045, 0.13, 8));
      var noseGeo = keep(new THREE.SphereGeometry(0.015, 6, 5));
      var earGeo = keep(new THREE.ConeGeometry(0.03, 0.08, 6));
      function buildHead(withHat) {
        var h = new THREE.Group();
        var skull = new THREE.Mesh(skullGeo, furM);
        skull.scale.set(1.1, 0.9, 0.95);
        h.add(skull);
        var snout = new THREE.Mesh(snoutGeo, furM);
        snout.rotation.z = -Math.PI / 2;
        snout.position.set(0.11, -0.02, 0);
        h.add(snout);
        var nose = new THREE.Mesh(noseGeo, dark);
        nose.position.set(0.178, -0.02, 0);
        h.add(nose);
        [0.045, -0.045].forEach(function (z) {
          var ear = new THREE.Mesh(earGeo, furM);
          ear.position.set(-0.01, 0.085, z);
          ear.rotation.x = z > 0 ? 0.3 : -0.3;
          h.add(ear);
        });
        if (withHat) h.add(makeHat(0.48, [0.01, 0.072, 0], 0.16));
        return bakedParts(bake(h));
      }
      shared.fox = { furM: furM, bodyGeo: bodyGeo, tailGeo: tailGeo, legGeo: legGeo, headPlain: buildHead(false), headHat: buildHead(true) };
      return shared.fox;
    }
    function makeFox(hat) {
      var a = getFoxAssets(), g = new THREE.Group();
      g.add(new THREE.Mesh(a.bodyGeo, a.furM));
      var tail = live(new THREE.Group());
      tail.position.set(-0.27, 0.38, 0);
      tail.add(new THREE.Mesh(a.tailGeo, a.furM));
      g.add(tail);
      var head = live(new THREE.Group());
      head.position.set(0.27, 0.45, 0);
      cloneBaked(hat ? a.headHat : a.headPlain, head);
      g.add(head);
      var legs = [];
      [[0.17, 0.06], [0.17, -0.06], [-0.2, 0.07], [-0.2, -0.07]].forEach(function (l) {
        var pv = live(new THREE.Group());
        pv.position.set(l[0], 0.33, l[1]);
        pv.add(new THREE.Mesh(a.legGeo, a.furM));
        g.add(pv);
        legs.push(pv);
      });
      return { group: g, head: head, tail: tail, legs: legs };
    }

    /* A reindeer: brown body, pale neck, branching antlers. Faces +x, about 2 m long. Shares geometry/materials across copies. */
    function getReindeerAssets() {
      if (shared.reindeer) return shared.reindeer;
      var hide = mat('reindeer', { roughness: 0.9, envMapIntensity: 0.4 }), pale = mat('reindeer-pale', { roughness: 0.95 });
      var horn = mat('antler', { roughness: 0.8 });
      var bodyGroup = new THREE.Group();
      bodyGroup.add(new THREE.Mesh(loft([[-0.78, 1.12, 0, 0.02, 0.02], [-0.72, 1.14, 0, 0.2, 0.17], [-0.45, 1.12, 0, 0.32, 0.26],
        [0.05, 1.1, 0, 0.34, 0.27], [0.42, 1.14, 0, 0.31, 0.24], [0.58, 1.18, 0, 0.05, 0.05]], 'x', 4, 14), hide));
      var scut = mesh(new THREE.SphereGeometry(0.08, 8, 6), pale);
      scut.position.set(-0.78, 1.2, 0);
      bodyGroup.add(scut);
      var bodyParts = bakedParts(bake(bodyGroup));
      var legGeo = loft([[0, 0, 0, 0.085, 0.07], [-0.4, 0.01, 0, 0.055, 0.05], [-0.78, 0, 0, 0.04, 0.04],
        [-0.82, 0, 0, 0.042, 0.042], [-0.83, 0, 0, 0.005, 0.005]], 'y', 3, 8);
      var neckGeo = keep(new THREE.CylinderGeometry(0.1, 0.17, 0.66, 8));
      neckGeo.translate(0, 0.33, 0);
      var skullGeo = loft([[0.34, 0.5, 0, 0.02, 0.02], [0.38, 0.51, 0, 0.11, 0.09], [0.54, 0.46, 0, 0.1, 0.08],
        [0.7, 0.39, 0, 0.065, 0.055], [0.77, 0.37, 0, 0.02, 0.02]], 'x', 4, 10);
      var earGeo = keep(new THREE.ConeGeometry(0.035, 0.13, 6));
      function buildHead(withHat) {
        var h = new THREE.Group();
        var neck = new THREE.Mesh(neckGeo, pale);
        neck.rotation.z = -0.72;
        h.add(neck);
        h.add(new THREE.Mesh(skullGeo, hide));
        [1, -1].forEach(function (sd) {
          var ear = new THREE.Mesh(earGeo, hide);
          ear.position.set(0.4, 0.6, 0.08 * sd);
          ear.rotation.x = 0.9 * sd;
          h.add(ear);
          var p0 = V3(0.42, 0.58, 0.05 * sd), p1 = V3(0.34, 0.86, 0.2 * sd), p2 = V3(0.26, 1.1, 0.3 * sd), p3 = V3(0.34, 1.3, 0.24 * sd);
          h.add(rod(p0, p1, 0.028, horn), rod(p1, p2, 0.024, horn), rod(p2, p3, 0.02, horn),
            rod(p1, V3(0.52, 1.0, 0.16 * sd), 0.016, horn), rod(p2, V3(0.42, 1.26, 0.38 * sd), 0.014, horn),
            rod(p0.clone().add(V3(0.02, 0.06, 0)), V3(0.6, 0.72, 0.08 * sd), 0.014, horn));
        });
        if (withHat) h.add(makeHat(0.72, [0.46, 0.58, 0], 0.18));
        return bakedParts(bake(h));
      }
      shared.reindeer = { hide: hide, bodyParts: bodyParts, legGeo: legGeo, headPlain: buildHead(false), headHat: buildHead(true) };
      return shared.reindeer;
    }
    function makeReindeer(hat) {
      var a = getReindeerAssets(), g = new THREE.Group();
      cloneBaked(a.bodyParts, g);
      var head = live(new THREE.Group());
      head.position.set(0.44, 1.26, 0);
      cloneBaked(hat ? a.headHat : a.headPlain, head);
      g.add(head);
      var legs = [];
      [[0.32, 0.13], [0.32, -0.13], [-0.5, 0.14], [-0.5, -0.14]].forEach(function (l) {
        var pv = live(new THREE.Group());
        pv.position.set(l[0], 0.95, l[1]);
        pv.add(new THREE.Mesh(a.legGeo, a.hide));
        g.add(pv);
        legs.push(pv);
      });
      return { group: g, head: head, legs: legs };
    }

    /* A snowy owl: round white body, big head, broad wings on shoulder pivots. Faces +x, ~1.9 m wingspan. */
    function getOwlAssets() {
      if (shared.owl) return shared.owl;
      var white = mat('owl', { roughness: 0.9, side: THREE.DoubleSide, emissive: col('owl', 0.08) });
      var dark = mat('bear-nose', { roughness: 0.5 });
      var g = new THREE.Group();
      var body = mesh(new THREE.SphereGeometry(0.2, 10, 8), white);
      body.scale.set(1.5, 0.85, 0.9);
      g.add(body);
      var head = mesh(new THREE.SphereGeometry(0.15, 10, 8), white);
      head.position.set(0.27, 0.07, 0);
      g.add(head);
      var beak = mesh(new THREE.ConeGeometry(0.025, 0.06, 5), dark);
      beak.rotation.z = -Math.PI / 2;
      beak.position.set(0.43, 0.05, 0);
      g.add(beak);
      g.add(fan([[-0.25, 0, 0], [-0.55, 0.02, 0.12], [-0.6, 0.02, 0], [-0.55, 0.02, -0.12]], white));
      var bodyParts = bakedParts(bake(g));
      var wingGeo = fan([[0, 0, 0], [0.14, 0, 0], [0.2, 0, 0.36], [0.12, 0, 0.72], [-0.04, 0, 0.92], [-0.2, 0, 0.78], [-0.24, 0, 0.42], [-0.14, 0, 0]], white).geometry;
      shared.owl = { white: white, bodyParts: bodyParts, wingGeo: wingGeo };
      return shared.owl;
    }
    function makeOwl() {
      var a = getOwlAssets(), g = new THREE.Group();
      cloneBaked(a.bodyParts, g);
      var wings = [1, -1].map(function (sd) {
        var pv = live(new THREE.Group());
        pv.position.set(0.04, 0.06, 0.12 * sd);
        pv.add(new THREE.Mesh(a.wingGeo, a.white));
        pv.scale.z = sd;
        g.add(pv);
        return pv;
      });
      g.scale.setScalar(1.3);
      return { group: g, wings: wings };
    }

    /* A narwhal: a long dark back, tail flukes and a pale spiral tusk. Faces +x, about 7 m with the tusk. */
    function makeNarwhal() {
      var skin = mat('whale', { roughness: 0.4, envMapIntensity: 1.0 }), ivory = mat('tusk', { roughness: 0.5 });
      var g = new THREE.Group();
      g.add(new THREE.Mesh(loft([[-2.2, 0, 0, 0.02, 0.02], [-1.95, 0, 0, 0.16, 0.13], [-1.3, 0.02, 0, 0.4, 0.36],
        [-0.2, 0.04, 0, 0.6, 0.55], [0.9, 0.04, 0, 0.56, 0.5], [1.65, 0.02, 0, 0.38, 0.34], [2.05, 0, 0, 0.16, 0.15],
        [2.15, 0, 0, 0.02, 0.02]], 'x', 4, 14), skin));
      var flukes = mat('whale', { roughness: 0.4, side: THREE.DoubleSide });
      g.add(fan([[-2.0, 0, 0], [-2.55, 0, 0.6], [-2.3, 0, 0], [-2.55, 0, -0.6]], flukes));
      var tusk = keep(new THREE.ConeGeometry(0.05, 2.4, 6));
      tusk.rotateZ(-Math.PI / 2);
      tusk.translate(2.15 + 1.2, 0.03, 0);
      g.add(new THREE.Mesh(tusk, ivory));
      bake(g);
      g.scale.setScalar(1.5);
      return { group: g };
    }

    /* Santa's sleigh, parked: curled brass runners, a dark-timber body, a cranberry seat, a stack of wrapped gifts
       and a small lantern on the dash. Faces +x, about 3.3 m long. */
    function makeSleigh() {
      var wood = mat('timber', { map: woodTexture(false), roughness: 0.85 }), brass = mat('brass', { roughness: 0.35, metalness: 0.6 });
      var seat = mat('hat-red', { roughness: 0.8 }), lit = keep(new THREE.MeshBasicMaterial({ color: col('lantern') }));
      var g = new THREE.Group();
      [0.62, -0.62].forEach(function (z) {
        var pts = [V3(-1.55, 0.06, z), V3(1.1, 0.06, z), V3(1.55, 0.22, z), V3(1.75, 0.55, z), V3(1.62, 0.86, z), V3(1.42, 0.82, z)];
        for (var i = 0; i < pts.length - 1; i++) g.add(rod(pts[i], pts[i + 1], 0.05, brass));
        [-1.05, 0.75].forEach(function (x) { g.add(rod(V3(x, 0.06, z), V3(x, 0.55, z * 0.9), 0.04, brass)); });
      });
      var body = mesh(new THREE.BoxGeometry(2.6, 0.7, 1.45), wood);
      body.position.set(-0.15, 0.88, 0);
      g.add(body);
      var dash = mesh(new THREE.BoxGeometry(0.55, 1.0, 1.45), wood);
      dash.position.set(1.18, 1.1, 0);
      dash.rotation.z = -0.55;
      g.add(dash);
      var back = mesh(new THREE.BoxGeometry(0.2, 0.95, 1.45), wood);
      back.position.set(-1.38, 1.6, 0);
      g.add(back);
      var cushion = mesh(new THREE.BoxGeometry(0.95, 0.14, 1.3), seat);
      cushion.position.set(-0.85, 1.3, 0);
      g.add(cushion);
      // Wrapped gifts behind the seat, each tied with a brass ribbon.
      [[-1.0, 1.55, 0.3, 0.55, 'gift-a'], [-1.05, 1.6, -0.32, 0.6, 'gift-b'], [-0.95, 2.05, 0.02, 0.42, 'gift-c'], [-0.45, 1.5, -0.4, 0.38, 'gift-c']].forEach(function (b) {
        var box = mesh(new THREE.BoxGeometry(b[3], b[3], b[3]), mat(b[4], { roughness: 0.7 }));
        box.position.set(b[0], b[1], b[2]);
        g.add(box);
        var r1 = mesh(new THREE.BoxGeometry(b[3] + 0.02, b[3] + 0.02, 0.07), brass);
        r1.position.copy(box.position);
        g.add(r1);
        var r2 = mesh(new THREE.BoxGeometry(0.07, b[3] + 0.02, b[3] + 0.02), brass);
        r2.position.copy(box.position);
        g.add(r2);
      });
      var post = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 5), brass);
      post.position.set(1.32, 1.85, 0.6);
      g.add(post);
      var lamp = mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), lit);
      lamp.position.set(1.32, 2.27, 0.6);
      g.add(lamp);
      var glow = glowSprite('lantern', 2.2);
      glow.position.set(1.32, 2.27, 0.6);
      g.add(glow);
      lamps.push(glow);
      return bake(g);
    }

    /* Christmas Eve: the sleigh and a team of eight in flight, a dark silhouette against the aurora, a tiny warm
       red light out in front and a trail of golden stardust. Faces +x; the sleigh at the origin, the team ahead. */
    function makeTeam() {
      var dark = keep(new THREE.MeshBasicMaterial({ color: col('ground'), fog: false }));
      var deer = new THREE.Group();
      [[0, 0.95, 0, 1.5, 0.5, 0.4], [0.82, 1.32, 0, 0.36, 0.22, 0.22], [0.55, 1.15, 0, 0.5, 0.18, 0.18]].forEach(function (b) {
        var m = mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), dark);
        m.position.set(b[0], b[1], b[2]);
        if (b[3] === 0.5) m.rotation.z = 0.7;
        deer.add(m);
      });
      [[0.55, 0.75, 0.95, 0.25], [0.5, 0.75, 0.7, 0.55], [-0.55, 0.75, -0.95, 0.25], [-0.5, 0.75, -0.75, 0.55]].forEach(function (l) {
        deer.add(rod(V3(l[0], l[1], 0.12), V3(l[2], l[3] - 0.25, 0.12), 0.05, dark), rod(V3(l[0], l[1], -0.12), V3(l[2], l[3] - 0.25, -0.12), 0.05, dark));
      });
      [1, -1].forEach(function (sd) {
        deer.add(rod(V3(0.8, 1.42, 0.06 * sd), V3(0.7, 1.85, 0.22 * sd), 0.03, dark), rod(V3(0.76, 1.62, 0.12 * sd), V3(0.95, 1.8, 0.2 * sd), 0.02, dark));
      });
      bake(deer);
      var deerGeo = deer.children[0].geometry;
      var g = new THREE.Group();
      var herd = keep(new THREE.InstancedMesh(deerGeo, dark, 8));
      herd.frustumCulled = false;
      g.add(herd);
      var sled = new THREE.Group();
      [[0, 0.7, 0, 2.4, 0.7, 1.2], [1.1, 0.95, 0, 0.5, 0.8, 1.2], [-0.2, 0.18, 0, 3.0, 0.1, 1.1]].forEach(function (b) {
        var m = mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), dark);
        m.position.set(b[0], b[1], b[2]);
        sled.add(m);
      });
      var santa = mesh(new THREE.SphereGeometry(0.45, 8, 6), dark);
      santa.position.set(-0.2, 1.35, 0);
      sled.add(santa);
      var sack = mesh(new THREE.SphereGeometry(0.55, 8, 6), dark);
      sack.position.set(-0.95, 1.3, 0);
      sled.add(sack);
      sled.add(rod(V3(1.3, 1.0, 0), V3(13.2, 1.1, 0), 0.04, dark));          // the traces, up to the lead pair
      g.add(bake(sled));
      var nose = glowSprite('hat-red', 1.6);
      nose.position.set(14.4, 1.25, 0);
      g.add(nose);
      var N = 150, dust = new THREE.BufferGeometry();
      dust.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
      var cols = new Float32Array(N * 4), gold = col('lantern');
      for (var i = 0; i < N; i++) { cols[i * 4] = gold.r; cols[i * 4 + 1] = gold.g; cols[i * 4 + 2] = gold.b; cols[i * 4 + 3] = 0; }
      dust.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4));
      keep(dust);
      var stardust = new THREE.Points(dust, keep(new THREE.PointsMaterial({
        size: 2.2, map: glowTex.lantern || radialTexture([[0, cssColA('lantern', 1)], [1, cssColA('lantern', 0)]]),
        vertexColors: true, transparent: true, depthWrite: false, fog: false, sizeAttenuation: true
      })));
      stardust.frustumCulled = false;
      var wrap = new THREE.Group();
      wrap.add(g);
      return { group: wrap, team: g, herd: herd, dust: stardust, n: N };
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
        // Software WebGL (no GPU): app.js starts the 3D layers at half resolution.
        try {
          var gl = renderer.getContext(), name = String(gl.getParameter(gl.RENDERER));
          if (/webkit|mozilla/i.test(name)) {
            var info = gl.getExtension('WEBGL_debug_renderer_info');
            if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
          }
          world.software = /swiftshader|llvmpipe|softpipe|software/i.test(name);
        } catch (e) { world.software = false; }
        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(col('sky-horizon').lerp(col('moonlight'), 0.18), 0.00055);   // the polar haze
        camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000);

        // The northern lights: one ribbon per curtain, bent onto the sky sphere by the vertex shader. They get their own
        // small canvas (no antialiasing, at most 1.25 pixels per point: they are light, not edges), so each canvas is
        // rendered and copied once per frame; sharing one canvas for both passes cost a quarter of the frame rate.
        auroraRenderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
        auroraRenderer.setClearColor(new THREE.Color(0, 0, 0), 0);
        auroraScene = new THREE.Scene();
        var ribbon = keep(new THREE.PlaneGeometry(1, 1, 360, 14));
        for (var i = 0; i < CURTAINS; i++) {
          var m = keep(new THREE.ShaderMaterial({
            uniforms: {
              uAz0: { value: 0 }, uAz1: { value: 1 }, uBase: { value: 20 }, uAmp: { value: 0 }, uHeight: { value: 20 },
              uPh: { value: 0 }, uT: { value: 0 }, uI: { value: 0 }, uFull: { value: 1 },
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
          mapsPending++;
          var t = keep(loader.load(A.maps[key], mapLoaded, undefined, mapLoaded));
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = aniso;
          t.colorSpace = /-albedo$/.test(key) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          maps[key] = t;
        });
        mapsDone = true;
      },

      function environment() {
        // A small night sky to reflect in ice and fur: dark zenith, emerald curtains above a dim horizon. (Skipped
        // on software WebGL, where its blur passes would hold up the first frame for seconds.)
        if (world.software) return;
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
        auroraLight.position.copy(dir(OPEN + 20, 30)).multiplyScalar(100);
        scene.add(auroraLight);
        moonLight = new THREE.DirectionalLight(col('moonlight'), 0);
        scene.add(moonLight);
        var low = new THREE.DirectionalLight(col('moonlight'), 0.8);
        low.position.copy(dir(OPEN - 75, 9)).multiplyScalar(100);
        scene.add(low);
      },

      function textures() {
        iceTextures();
        waterTexture();
      },

      function ground() {
        // The island: a radial mesh, fine near you and coarser toward the shore and the sea bed just beyond it.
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
        padH = heightAt(cabinAt[0], cabinAt[1]);           // level the cabin's plot at the snow's own height there
        var groundMesh = new THREE.Mesh(terrain(), snowMat);
        groundMesh.position.y = GROUND;
        scene.add(groundMesh);

      },

      function sea() {
        // The Arctic Ocean: a disc around the island 7 km across, far beyond where the haze swallows it, so the
        // sea simply fades into the sky with no edge. (Under the island it is hidden, well below the snow.)
        var pos = [], idx = [], SEG = 160, rings = [];
        for (var r = 50; r < 7000; r *= 1.07) rings.push(r);
        rings.push(7000);
        rings.forEach(function (r) {
          for (var j = 0; j <= SEG; j++) { var d = dir(360 * j / SEG, 0); pos.push(d.x * r, SEA, d.z * r); }
        });
        for (var i = 0; i < rings.length - 1; i++) {
          for (var j = 0; j < SEG; j++) {
            var a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1;
            idx.push(a, b, c, b, d, c);                                           // facing up
          }
        }
        var mA = [], mB = [];
        for (var q = 0; q < CURTAINS; q++) { mA.push(new THREE.Vector4()); mB.push(new THREE.Vector4()); }
        aurMap = new THREE.WebGLRenderTarget(256, 8, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        aurMap.texture.wrapS = THREE.RepeatWrapping;
        aurMapMat = keep(new THREE.ShaderMaterial({
          uniforms: { uT: { value: 0 }, uAct: { value: 1 }, uMA: { value: mA }, uMB: { value: mB } },
          vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader: AURORA_MAP_FRAG, depthTest: false, depthWrite: false
        }));
        aurMapScene = new THREE.Scene();
        var quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), aurMapMat);
        quad.frustumCulled = false;
        aurMapScene.add(quad);
        aurMapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        waterMat = keep(new THREE.ShaderMaterial({
          uniforms: {
            uNormal: { value: maps['water-normal'] }, uT: { value: 0 }, uAurora: { value: 0 }, uMoonLit: { value: 0 },
            uFogDensity: { value: 0.00045 },
            uDeep: { value: raw('ocean') }, uScatter: { value: raw('ocean-scatter') },
            uSkyTop: { value: raw('sky') }, uSkyLow: { value: rawMix('sky-horizon', 'moonlight', 0.12) },
            uAur: { value: raw('aurora') }, uMoonCol: { value: raw('moonlight') }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
            uFogColor: { value: rawMix('sky-horizon', 'moonlight', 0.18) }, uFoam: { value: raw('pbr-snow-shade', 0.85) },
            uAurMap: { value: aurMap.texture }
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
        // Icebergs all around the island: [azimuth, distance, width, height, tiers, turn].
        var bergs = [[226, 330, 30, 30, 3, 1.9], [250, 560, 55, 48, 3, 3.1], [212, 1300, 26, 52, 4, 1.2], [262, 1700, 90, 40, 3, 5.2],
          [200, 650, 18, 14, 2, 0.4], [238, 2300, 120, 55, 3, 0.9], [300, 700, 40, 30, 3, 2.0], [345, 1100, 70, 40, 2, 4.4],
          [20, 600, 30, 26, 3, 0.7], [70, 1400, 50, 60, 4, 2.6], [120, 800, 45, 28, 2, 1.5], [160, 1900, 80, 44, 3, 3.6]];
        var placed = [], bergGroup = new THREE.Group();
        bergs.forEach(function (b, i) {
          var m = new THREE.Mesh(bergGeometry(60 + i * 13, b[2], b[3], b[4]), iceMat);
          var p = at(b[0], b[1]);
          m.position.set(p[0], SEA - 0.4, p[1]);
          m.rotation.y = b[5];
          bergGroup.add(m);
          placed.push({ x: p[0], z: p[1], r: b[2] * 1.2 });
        });
        scene.add(bake(bergGroup));
        // Pack ice: floes all around the shore, thinning out to sea, each one riding the swell.
        var floeTop = keep(new THREE.MeshStandardMaterial(pbr('snow', 1, { envMapIntensity: 0.15 })));
        var r = rng(404), shapes = [floeShape(501), floeShape(502), floeShape(503)], lists = [[], [], []], all = [];
        for (var tries = 0; all.length < 78 && tries < 2000; tries++) {
          var th = r() * Math.PI * 2, d = coastR(th) + 7 + Math.pow(r(), 1.7) * 650, fr = 1.5 + r() * (2.5 + d * 0.011);
          var x = Math.cos(th) * d, z = Math.sin(th) * d;
          var clear = all.concat(placed).every(function (f) { return Math.hypot(f.x - x, f.z - z) > f.r + fr + 1.5; });
          if (!clear) continue;
          var f = { x: x, z: z, r: fr, ys: 0.7 + r() * 0.6, rot: r() * Math.PI * 2, ph: r() * Math.PI * 2,
            amp: 0.06 + r() * 0.1, w: 1.1 + r() * 0.7, tilt: 0.01 + r() * 0.025 };
          all.push(f);
          lists[all.length % 3].push(f);
        }
        lists.forEach(function (list, i) {
          var mesh = keep(new THREE.InstancedMesh(shapes[i], [floeTop, iceMat], list.length));
          mesh.frustumCulled = false;
          scene.add(mesh);
          floes.push({ mesh: mesh, list: list });
        });
        bobFloes(0);
      },

      function mountains() {
        var mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, envMapIntensity: 0.25 }));
        mat.onBeforeCompile = function (sh) {
          sh.uniforms.uMist = mistU;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMistY;')
            .replace('#include <project_vertex>', MIST_VERT);
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMistY;\nuniform float uMist;')
            .replace('#include <fog_fragment>', MIST_FRAG);
        };
        var m = new THREE.Mesh(mountainsGeometry(), mat);
        m.frustumCulled = false;
        scene.add(m);
      },

      function bears() {
        // Two mother-and-cub pairs: the front pair (both in Santa hats) and a second coastal pair farther along the shore.
        var defs = [
          { center: at(OPEN - 6, 46), e1: at(OPEN + 90, 1), e2: at(OPEN, 1), a: 13, b: 5, cubHat: true, clock: 0 },
          { center: at(OPEN + 26, 62), e1: at(OPEN + 116, 1), e2: at(OPEN + 26, 1), a: 11, b: 4.5, cubHat: false, clock: 9.5 }
        ];
        bearPairs = defs.map(function (d) {
          var m = makeBear(true);
          var c = makeBear(d.cubHat);
          c.group.scale.setScalar(0.55);
          scene.add(m.group, c.group);
          var puffs = [puffSprite('moonlight'), puffSprite('moonlight')];
          puffs.forEach(function (f) { scene.add(f); frost.push(f); });
          return {
            mother: m, cub: c, frost: puffs,
            center: d.center, e1: d.e1, e2: d.e2, a: d.a, b: d.b,
            clock: d.clock, pokeAsk: false, pokeT: null
          };
        });
      },

      function pines() {
        // Spruce on the hill to your right, and a grove around the cabin behind you.
        var pine = pineGeometry();
        var pineMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, envMapIntensity: 0.2 }));
        var spots = [], r = rng(818);
        for (var i = 0; i < 16; i++) spots.push(at(PINE_AZ + (r() - 0.5) * 34 * (0.4 + r() * 0.6), PINE_R + (r() - 0.5) * 60).concat([1.1 + r() * 0.8]));
        var herdAt = HERD.map(function (h) { return at(h[0], h[1]); });
        for (var tries = 0; spots.length < 56 && tries < 800; tries++) {
          var q = at(BACK - 30 + r() * 64, 50 + r() * 64);
          if (Math.hypot(q[0] - cabinAt[0], q[1] - cabinAt[1]) < 13 || trailDist(q[0], q[1]) < 4) continue;
          if (herdAt.some(function (h) { return Math.hypot(q[0] - h[0], q[1] - h[1]) < 7; })) continue;
          spots.push(q.concat([1.0 + r() * 0.9]));
        }
        var trees = keep(new THREE.InstancedMesh(pine, pineMat, spots.length)), m4 = new THREE.Matrix4();
        var qq = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = V3(0, 1, 0);
        spots.forEach(function (sp, k) {
          ps.set(sp[0], world.heightAt(sp[0], sp[1]) - 0.3, sp[1]);
          qq.setFromAxisAngle(up, r() * Math.PI * 2);
          sc.set(sp[2] * (0.85 + r() * 0.3), sp[2], sp[2] * (0.85 + r() * 0.3));
          trees.setMatrixAt(k, m4.compose(ps, qq, sc));
        });
        trees.instanceMatrix.needsUpdate = true;
        trees.frustumCulled = false;
        scene.add(trees);
        // Record 4 tall pine treetops as owl perches (2 on the right hill, 2 in the cabin grove).
        [2, 11, 24, 42].forEach(function (idx) {
          var sp = spots[Math.min(idx, spots.length - 1)];
          perches.push({ x: sp[0], y: world.heightAt(sp[0], sp[1]) - 0.3 + 6.55 * sp[2], z: sp[1], yaw: azOf(-sp[0], -sp[1]) });
        });
      },

      function front() {
        var wood = mat('timber', { map: woodTexture(false), roughness: 0.9 }), snowTop = mat('pbr-snow', { roughness: 0.95 });
        var brass = mat('brass', { roughness: 0.35, metalness: 0.6 }), dark = mat('timber-dark', { roughness: 0.9 });
        var lit = keep(new THREE.MeshBasicMaterial({ color: col('lantern') }));
        // The pier: from the shore rocks below you 34 m out over the water, angled so you see its length, with snow
        // on its boards and a lantern at the end.
        var PIER_AZ = OPEN - 16, u = at(PIER_AZ, 1), R = coastR(Math.atan2(u[1], u[0])), L = 40;
        var start = at(PIER_AZ, R - 3), pier = new THREE.Group();
        pier.position.set(start[0], SEA + 1.6, start[1]);
        faceAz(pier, PIER_AZ + 35);
        var deck = mesh(new THREE.BoxGeometry(L, 0.24, 2.6), wood);
        deck.position.x = L / 2;
        pier.add(deck);
        var cover = mesh(new THREE.BoxGeometry(L - 0.6, 0.08, 2.1), snowTop);
        cover.position.set(L / 2, 0.15, 0);
        pier.add(cover);
        var postGeo = keep(new THREE.CylinderGeometry(0.13, 0.16, 5, 6));
        for (var i = 0; i < 10; i++) {
          [1.2, -1.2].forEach(function (z) { var pp = new THREE.Mesh(postGeo, wood); pp.position.set(1 + i * 4, -2.3, z); pier.add(pp); });
        }
        var pole = mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6), dark);
        pole.position.set(L - 0.6, 1.3, 1.0);
        pier.add(pole);
        var lamp = mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), lit);
        lamp.position.set(L - 0.6, 2.75, 1.0);
        pier.add(lamp);
        var cap = mesh(new THREE.ConeGeometry(0.26, 0.22, 4), brass);
        cap.position.set(L - 0.6, 3.04, 1.0);
        cap.rotation.y = Math.PI / 4;
        pier.add(cap);
        var glow = glowSprite('lantern', 7);
        glow.position.set(L - 0.6, 2.75, 1.0);
        pier.add(glow);
        lamps.push(glow);
        pier.updateMatrixWorld(true);
        var pierPerch = pier.localToWorld(V3(L - 0.6, 3.34, 1.0));
        perches.push({ x: pierPerch.x, y: pierPerch.y, z: pierPerch.z, yaw: azOf(-pierPerch.x, -pierPerch.z) });
        scene.add(bake(pier));

        // The lighthouse on a rocky islet out to sea: a white tower with a dark band, a glowing lamp room and two
        // soft beams turning slowly through the mist.
        var LH = at(OPEN + 27, 760), lh = new THREE.Group();
        lh.position.set(LH[0], SEA, LH[1]);
        var isle = new THREE.CylinderGeometry(10, 30, 16, 12, 3), ip = isle.attributes.position;
        for (var v = 0; v < ip.count; v++) {
          var x = ip.getX(v), y = ip.getY(v), z = ip.getZ(v), a = Math.atan2(z, x);
          var k = 1 + 0.25 * noise2(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + y * 0.12, 88);
          ip.setXYZ(v, x * k, y + 1.5 * noise2(Math.cos(a) * 3, Math.sin(a) * 3 + 9, 89), z * k);
        }
        isle.computeVertexNormals();
        var rockIsle = mesh(isle, mat('rock', { flatShading: true, roughness: 0.95 }));
        rockIsle.position.y = 5;
        lh.add(rockIsle);
        var capSnow = mesh(new THREE.CylinderGeometry(10.5, 12.5, 1.4, 12), snowTop);
        capSnow.position.y = 13.4;
        lh.add(capSnow);
        var white = mat('lighthouse', { roughness: 0.7 });
        var tower = mesh(new THREE.CylinderGeometry(2.0, 2.9, 22, 16), white);
        tower.position.y = 25;
        lh.add(tower);
        var band = mesh(new THREE.CylinderGeometry(2.45, 2.55, 2.6, 16), dark);
        band.position.y = 25;
        lh.add(band);
        var gallery = mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.4, 16), dark);
        gallery.position.y = 36.2;
        lh.add(gallery);
        var room = mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.6, 12), lit);
        room.position.y = 37.7;
        lh.add(room);
        var roof = mesh(new THREE.ConeGeometry(2.1, 2.0, 12), dark);
        roof.position.y = 40;
        lh.add(roof);
        var halo = glowSprite('lantern', 26);
        halo.position.y = 37.7;
        lh.add(halo);
        var beamGeo = keep(new THREE.ConeGeometry(16, 300, 20, 1, true));
        beamGeo.rotateZ(Math.PI / 2);
        beamGeo.translate(150, 0, 0);
        var beamMat = keep(new THREE.ShaderMaterial({
          uniforms: { uLen: { value: 300 }, uCol: { value: raw('lantern') }, uI: { value: 0.2 } },
          vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
          transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide
        }));
        beams = live(new THREE.Group());
        beams.position.y = 37.7;
        var b1 = new THREE.Mesh(beamGeo, beamMat), b2 = new THREE.Mesh(beamGeo, beamMat);
        b2.rotation.y = Math.PI;
        beams.add(b1, b2);
        lh.add(beams);
        scene.add(bake(lh));
      },

      function behind() {
        var logs = mat('timber', { map: woodTexture(true), roughness: 0.9 }), dark = mat('timber-dark', { roughness: 0.9 });
        var snow = mat('pbr-snow', { roughness: 0.95 }), stone = mat('rock', { roughness: 0.95, flatShading: true });
        var brass = mat('brass', { roughness: 0.35, metalness: 0.6 });
        var panes = keep(new THREE.MeshBasicMaterial({ map: windowTexture() }));
        var lit = keep(new THREE.MeshBasicMaterial({ color: col('lantern') }));
        // Santa's cabin: a dark-timber A-frame with snow on its steep roof, warm paned windows and a door facing
        // you, its light spilling onto the snow, and woodsmoke rising from the chimney.
        var cabin = new THREE.Group();
        cabin.position.set(cabinAt[0], world.heightAt(cabinAt[0], cabinAt[1]), cabinAt[1]);
        faceAz(cabin, (CABIN_AZ + 180) % 360);
        var base = mesh(new THREE.BoxGeometry(10.4, 0.8, 10), stone);
        base.position.y = 0;
        cabin.add(base);
        var HW = 4.7, HT = 7.6, A = Math.atan2(HT, HW), slope = Math.hypot(HW, HT);
        [1, -1].forEach(function (sd) {
          var slab = mesh(new THREE.BoxGeometry(10, 0.4, slope + 0.5), logs);
          slab.rotation.x = sd * A;
          slab.position.set(0, 0.4 + HT / 2, sd * HW / 2);
          cabin.add(slab);
          var cap = mesh(new THREE.BoxGeometry(10.3, 0.22, slope + 0.3), snow);
          cap.rotation.x = sd * A;
          cap.position.set(0, 0.4 + HT / 2 + Math.cos(A) * 0.3, sd * (HW / 2 + Math.sin(A) * 0.3));
          cabin.add(cap);
        });
        [4.7, -4.7].forEach(function (x) {                 // the gable walls, front and back
          var w = 4.5, top = 0.4 + 7.3;
          var pos = x > 0 ? [x, 0.4, w, x, 0.4, -w, x, top, 0] : [x, 0.4, -w, x, 0.4, w, x, top, 0];
          cabin.add(new THREE.Mesh(geometry(pos, [0, 0, 2.2, 0, 1.1, 1.8], null), logs));
        });
        function pane(w, h, y, z) {
          var frame = mesh(new THREE.BoxGeometry(0.12, h + 0.26, w + 0.26), dark);
          frame.position.set(4.72, y, z);
          cabin.add(frame);
          var glass = mesh(new THREE.PlaneGeometry(w, h), panes);
          glass.position.set(4.8, y, z);
          glass.rotation.y = Math.PI / 2;
          cabin.add(glass);
        }
        pane(1.5, 1.7, 2.2, -2.15);
        pane(1.5, 1.7, 2.2, 2.15);
        pane(1.6, 1.4, 5.0, 0);
        var door = mesh(new THREE.BoxGeometry(0.16, 2.3, 1.2), dark);
        door.position.set(4.78, 1.55, 0);
        cabin.add(door);
        var doorLamp = mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), lit);
        doorLamp.position.set(4.95, 3.0, 0.95);
        cabin.add(doorLamp);
        var doorGlow = glowSprite('lantern', 2.6);
        doorGlow.position.set(5.0, 3.0, 0.95);
        cabin.add(doorGlow);
        lamps.push(doorGlow);
        var chimney = mesh(new THREE.BoxGeometry(1.0, 3.2, 1.0), stone);
        chimney.position.set(-2.2, 6.0, -1.7);
        cabin.add(chimney);
        var chimneyCap = mesh(new THREE.BoxGeometry(1.15, 0.18, 1.15), snow);
        chimneyCap.position.set(-2.2, 7.68, -1.7);
        cabin.add(chimneyCap);
        // Warm light from the windows lying on the snow in front.
        var spill = mesh(new THREE.PlaneGeometry(9, 8), keep(new THREE.MeshBasicMaterial({
          map: radialTexture([[0, cssColA('lantern', 0.5)], [0.5, cssColA('lantern', 0.16)], [1, cssColA('lantern', 0)]]),
          transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        })));
        spill.rotation.x = -Math.PI / 2;
        spill.position.set(8.2, 0.45, 0);
        cabin.add(spill);
        for (var i = 0; i < 7; i++) {
          var puff = puffSprite('smoke');
          puff.position.set(-2.2, 7.8, -1.7);
          cabin.add(puff);
          smoke.push(puff);
        }
        cabin.updateMatrixWorld(true);
        var cabFront = cabin.localToWorld(V3(3.6, 8.48, 0));
        var cabBack = cabin.localToWorld(V3(-3.4, 8.48, 0.25));
        perches.push({ x: cabFront.x, y: cabFront.y, z: cabFront.z, yaw: azOf(-cabFront.x, -cabFront.z) });
        perches.push({ x: cabBack.x, y: cabBack.y, z: cabBack.z, yaw: azOf(-cabBack.x, -cabBack.z) });
        scene.add(bake(cabin));
        // For the desk's Outside: a camera at the cabin window must see through the solid pane frames, so the A-frame
        // can be hidden, and a point in the cabin's own frame (+x out through the door, y up) maps to world space.
        cabin.updateMatrixWorld(true);
        world.cabin = {
          az: (CABIN_AZ + 180) % 360,
          toWorld: function (local) {
            cabin.updateMatrixWorld(true);
            var p = cabin.localToWorld(V3(local[0], local[1], local[2]));
            return [p.x, p.y, p.z];
          }
        };
        world.hideCabin = function (hidden) { cabin.visible = !hidden; };

        // Santa's sleigh, parked beside the cabin on ordinary December nights.
        parked = makeSleigh();
        var sp0 = cabin.localToWorld(V3(3.2, 0, 7.4)), sp1 = cabin.localToWorld(V3(6, 0, 7.0));
        parked.position.set(sp0.x, world.heightAt(sp0.x, sp0.z), sp0.z);
        faceAz(parked, azOf(sp1.x - sp0.x, sp1.z - sp0.z));
        scene.add(parked);

        // The North Pole signpost just behind where you stand, its boards turned toward you.
        var sp = at(BACK, 9), sign = new THREE.Group();
        sign.position.set(sp[0], world.heightAt(sp[0], sp[1]), sp[1]);
        faceAz(sign, OPEN - 90);
        var post = mesh(new THREE.BoxGeometry(0.2, 3.4, 0.2), dark);
        post.position.y = 1.7;
        sign.add(post);
        var knob = mesh(new THREE.SphereGeometry(0.13, 10, 8), brass);
        knob.position.y = 3.5;
        sign.add(knob);
        [['North Pole', 0, 3.0, 0, 0], ['Observatory', 1, 2.5, 0.62, 0.55], ['Workshop', -1, 2.02, -0.62, -0.5]].forEach(function (b) {
          var arm = new THREE.Group();
          arm.position.y = b[2];
          arm.rotation.y = b[4];
          var board = mesh(new THREE.BoxGeometry(1.5, 0.36, 0.06), logs);
          board.position.set(b[3], 0, 0.14);                // in front of the post
          arm.add(board);
          [1, -1].forEach(function (sd) {                    // lettering on both faces, the arrow the same way round
            var face = mesh(new THREE.PlaneGeometry(1.5, 0.36), keep(new THREE.MeshStandardMaterial({ map: signTexture(b[0], b[1] * sd), roughness: 0.85 })));
            face.position.set(b[3], 0, 0.14 + 0.031 * sd);
            if (sd < 0) face.rotation.y = Math.PI;
            face.userData.live = true;                       // each has its own lettering: keep apart
            arm.add(face);
          });
          sign.add(arm);
        });
        sign.updateMatrixWorld(true);
        var signPerch = sign.localToWorld(V3(0, 3.74, 0));
        perches.push({ x: signPerch.x, y: signPerch.y, z: signPerch.z, yaw: OPEN });
        scene.add(bake(sign));

        // Two brass post-lanterns lighting the trail up to the cabin.
        [[TRAIL[1], 1.8], [TRAIL[2], -1.8]].forEach(function (L) {
          var x = L[0][0] + L[1], z = L[0][1] + L[1] * 0.4, g = new THREE.Group();
          g.position.set(x, world.heightAt(x, z), z);
          var pole = mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.6, 6), dark);
          pole.position.y = 0.8;
          g.add(pole);
          var box = mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), lit);
          box.position.y = 1.75;
          g.add(box);
          var cap = mesh(new THREE.ConeGeometry(0.2, 0.2, 4), brass);
          cap.position.y = 2.0;
          cap.rotation.y = Math.PI / 4;
          g.add(cap);
          var halo = glowSprite('lantern', 3.4);
          halo.position.y = 1.75;
          g.add(halo);
          lamps.push(halo);
          scene.add(bake(g));
        });
      },

      function wildlife() {
        var foxDefs = [
          { center: at(OPEN + 52, 30), e1: at(OPEN + 142, 1), e2: at(OPEN + 52, 1), a: 14, b: 4, weave: 1.0, speed: 1.4, phase: 0, hat: true },
          { center: at(OPEN - 38, 38), e1: at(OPEN + 52, 1), e2: at(OPEN - 38, 1), a: 12, b: 3.8, weave: 0.9, speed: 1.35, phase: 11, hat: true },
          { center: at(BACK + 8, 36), e1: at(BACK + 98, 1), e2: at(BACK + 8, 1), a: 10, b: 3.5, weave: 0.8, speed: 1.3, phase: 23, hat: false }
        ];
        foxes = foxDefs.map(function (d) {
          var f = makeFox(d.hat);
          scene.add(f.group);
          return { model: f, center: d.center, e1: d.e1, e2: d.e2, a: d.a, b: d.b, weave: d.weave, speed: d.speed, phase: d.phase };
        });
        // Three always-visible snowy owls flying between disjoint landmark perches (pier, signpost, cabin roof, pine tops).
        var owlDefs = [
          { route: [4, 0, 7], perchDur: 11.5, flyDur: 6.5, lift: 11, phase: 0 },
          { route: [5, 2, 6], perchDur: 12.5, flyDur: 7.5, lift: 12, phase: 8.5 },
          { route: [1, 3], perchDur: 13.5, flyDur: 7.5, lift: 14, phase: 15.0 }
        ];
        owls = owlDefs.map(function (d) {
          var o = makeOwl();
          o.route = d.route;
          o.perchDur = d.perchDur;
          o.flyDur = d.flyDur;
          o.lift = d.lift;
          o.phase = d.phase;
          scene.add(o.group);
          return o;
        });
        whale = makeNarwhal();
        whale.group.visible = false;
        scene.add(whale.group);
        var ringGeo = keep(new THREE.RingGeometry(0.85, 1.0, 48));
        for (var i = 0; i < 2; i++) {
          var ring = new THREE.Mesh(ringGeo, keep(new THREE.MeshBasicMaterial({ color: col('pbr-snow-shade'), transparent: true, opacity: 0, depthWrite: false })));
          ring.rotation.x = -Math.PI / 2;
          ring.visible = false;
          scene.add(ring);
          rings.push(ring);
        }
        herd = HERD.map(function (h, k) {
          var d = makeReindeer(!!h[3]);
          d.home = at(h[0], h[1]);
          d.ph = h[2];
          d.a0 = k * 2.1;
          scene.add(d.group);
          return d;
        });
        team = makeTeam();
        team.group.visible = false;
        team.dust.visible = false;
        scene.add(team.group, team.dust);
        var hidden = [whale.group, team.group, team.dust].concat(rings, frost);
        hidden.forEach(function (o) { o.visible = true; });
        renderer.compile(scene, camera);
        hidden.forEach(function (o) { o.visible = false; });
        world.ready = true;
      }
    ];

    var bobM = new THREE.Matrix4(), bobQ = new THREE.Quaternion(), bobE = new THREE.Euler(), bobP = new THREE.Vector3(), bobS = new THREE.Vector3();
    function bobFloes(t) {
      floes.forEach(function (F) {
        F.list.forEach(function (f, i) {
          var ph = t * f.w + f.ph;
          bobP.set(f.x, SEA + f.amp * Math.sin(ph), f.z);
          bobQ.setFromEuler(bobE.set(f.tilt * Math.sin(ph + 1.3), f.rot, f.tilt * Math.cos(ph * 0.8)));
          bobS.set(f.r, f.ys, f.r);
          F.mesh.setMatrixAt(i, bobM.compose(bobP, bobQ, bobS));
        });
        F.mesh.instanceMatrix.needsUpdate = true;
      });
    }

    /* ------------------------------------------------------------ animation: everything is a function of s.t, the
       app's animation clock, so it all holds still under reduced motion (the narwhal and the owl stay away). */
    /* A click at normalised device coordinates (x, y in -1..1): 'bear:<i>' if it lands on a mother bear. */
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), bearSphere = new THREE.Sphere();
    world.pick = function (x, y) {
      if (!world.ready || !bearPairs.length) return null;
      ndc.set(x, y);
      ray.setFromCamera(ndc, camera);
      for (var i = 0; i < bearPairs.length; i++) {
        bearSphere.center.copy(bearPairs[i].mother.group.position).add(tmpB.set(0, 0.85, 0));
        bearSphere.radius = 1.7;
        if (ray.ray.intersectsSphere(bearSphere)) return 'bear:' + i;
      }
      return null;
    };
    world.pokeBear = function (which) {
      var idx = typeof which === 'string' && which.indexOf('bear:') === 0 ? parseInt(which.slice(5), 10) : 0;
      if (bearPairs[idx]) bearPairs[idx].pokeAsk = true;
    };
    var tmpB = new THREE.Vector3();
    var EVE_EVERY = 34, EVE_LEN = 18;
    /* Is anything flying overhead (so the world must be drawn even while you look straight up)? */
    world.skyBusy = function (t, eve) {
      if (world.owlAt(t)) return true;
      return !!eve;
    };

    world.owlAt = function (t) {
      for (var i = 0; i < owls.length; i++) {
        var o = owls[i], leg = o.perchDur + o.flyDur;
        var lt = ((t + o.phase) % leg + leg) % leg;
        if (lt >= o.perchDur) return true;
      }
      return false;
    };
    var tmpA = new THREE.Vector3(), tmpP0 = [0, 0], tmpP1 = [0, 0], tmpTeam0 = [0, 0, 0], tmpTeam1 = [0, 0, 0];
    function loopPointInto(out, c, e1, e2, A, B, th, weave) {
      var w = weave ? weave * Math.sin(th * 5) : 0, ct = Math.cos(th), st = Math.sin(th);
      out[0] = c[0] + e1[0] * A * ct + e2[0] * (B * st + w);
      out[1] = c[1] + e1[1] * A * ct + e2[1] * (B * st + w);
    }
    function walkLoop(model, c, e1, e2, A, B, dist, weave) {   // put a walker at arc length dist on its loop
      var R = Math.sqrt((A * A + B * B) / 2), th = dist / R;
      loopPointInto(tmpP0, c, e1, e2, A, B, th, weave);
      loopPointInto(tmpP1, c, e1, e2, A, B, th + 0.01, weave);
      model.group.position.set(tmpP0[0], world.heightAt(tmpP0[0], tmpP0[1]), tmpP0[1]);
      faceAz(model.group, azOf(tmpP1[0] - tmpP0[0], tmpP1[1] - tmpP0[1]));
    }
    function swing(legs, ph, amp, offs) { for (var i = 0; i < legs.length; i++) legs[i].rotation.z = amp * Math.sin(ph + offs[i]); }
    var WALK = [Math.PI / 2, Math.PI * 1.5, 0, Math.PI], TROT = [0, Math.PI, Math.PI, 0];

    function animate(s) {
      var t = s.t, calm = !!s.calm, i;
      var dt = lastAnimT === null ? 0 : Math.max(0, Math.min(0.1, t - lastAnimT));
      lastAnimT = t;
      // Each mother bear walks her loop for 15 s, then stops for 6 to look around and breathe out a little frost.
      // Click either mother and she stops, turns to look at you, gives a small nod and puffs a cloud of frosty breath.
      for (var bi = 0; bi < bearPairs.length; bi++) {
        var bp = bearPairs[bi], bear = bp.mother, cub = bp.cub;
        if (bp.pokeAsk) { bp.pokeT = t; bp.pokeAsk = false; }
        var pk = bp.pokeT === null ? -1 : t - bp.pokeT, poked = bp.pokeT !== null && (calm || pk < 4.4);
        if (!poked) bp.clock += dt;
        var bt = bp.clock;
        var cyc = Math.floor(bt / 21), ct = bt - cyc * 21, walking = ct < 15 && !poked, pt = ct - 15;
        var dist = (cyc * 15 + Math.min(ct, 15)) * 0.5, ph = dist / 1.5 * Math.PI * 2;
        walkLoop(bear, bp.center, bp.e1, bp.e2, bp.a, bp.b, dist, 0);
        swing(bear.legs, ph, walking ? 0.32 : 0, WALK);
        bear.body.position.y = walking ? 0.025 * Math.sin(ph * 2) : 0;
        var breathe = Math.sin(t * 1.35 + bi);
        bear.body.scale.set(1, 1 + 0.014 * breathe, 1 + 0.018 * breathe);
        bear.head.rotation.y = walking ? 0.1 * Math.sin(t * 0.5 + bi) : ct < 15 ? 0 : 0.75 * Math.sin(pt * 0.85);
        bear.head.rotation.z = walking ? -0.04 + 0.03 * Math.sin(ph) : ct < 15 ? -0.02 : -0.02 + 0.1 * Math.sin(pt * 0.6);
        var needFrost = !calm && (poked || (!walking && ct >= 15));
        if (poked) {
          bear.group.updateMatrixWorld(true);
          var eye = bear.group.worldToLocal(tmpB.set(0, 0, 0));          // you, in the bear's own frame
          var look = Math.max(-1.25, Math.min(1.25, Math.atan2(-(eye.z), eye.x - 0.55)));
          var k = calm ? 1 : smooth01(pk / 0.6) * (1 - smooth01((pk - 3.6) / 0.8));
          bear.head.rotation.y += (look - bear.head.rotation.y) * k;
          bear.head.rotation.z = calm ? -0.02 : -0.02 - 0.2 * Math.sin(Math.PI * Math.max(0, Math.min(1, (pk - 0.8) / 0.7)));
        }
        if (needFrost) {
          bear.group.updateMatrixWorld(true);
          bear.head.localToWorld(tmpA.set(1.0, -0.1, 0));
          for (var fk = 0; fk < bp.frost.length; fk++) {
            var f = bp.frost[fk];
            var fa = poked ? pk - (1.7 + fk * 0.9) : pt - (1.0 + fk * 2.4);
            if (fa < 0 || fa > 2.2) { f.visible = false; continue; }
            var fu = fa / 2.2;
            f.visible = true;
            f.position.set(tmpA.x, tmpA.y + 0.3 * fu, tmpA.z);
            f.scale.setScalar(0.18 + 0.6 * fu);
            f.material.opacity = 0.32 * Math.sin(Math.PI * Math.min(1, fu * 1.3));
          }
        } else {
          for (var fk2 = 0; fk2 < bp.frost.length; fk2++) bp.frost[fk2].visible = false;
        }
        // The cub trots the same loop 3.4 m behind, on shorter, quicker legs.
        var cd = dist - 3.4, cph = cd / 0.8 * Math.PI * 2;
        walkLoop(cub, bp.center, bp.e1, bp.e2, bp.a, bp.b, cd, 0);
        swing(cub.legs, cph, walking ? 0.4 : 0, WALK);
        cub.body.position.y = walking ? 0.03 * Math.sin(cph * 2) : 0;
        cub.head.rotation.y = walking ? 0.15 * Math.sin(t * 0.9 + bi) : 0.4 * Math.sin(pt * 1.3 + 1);
        cub.head.rotation.z = walking ? 0 : 0.05 * Math.sin(pt * 2);
      }

      // Three arctic foxes trotting S-shaped loops around the snow rises.
      for (var fi = 0; fi < foxes.length; fi++) {
        var fx = foxes[fi], fd = (t + fx.phase) * fx.speed, fph = fd / 0.55 * Math.PI * 2;
        walkLoop(fx.model, fx.center, fx.e1, fx.e2, fx.a, fx.b, fd, fx.weave);
        swing(fx.model.legs, fph, 0.5, TROT);
        fx.model.tail.rotation.y = 0.2 * Math.sin(fph * 0.5);
        fx.model.head.rotation.z = 0.05 * Math.sin(fph * 2);
      }

      // Three snowy owls: always visible, perching on landmarks and flying high curved arcs between them.
      for (var oi = 0; oi < owls.length; oi++) {
        var ow = owls[oi], rt = ow.route;
        if (!perches.length || !rt.length) continue;
        var leg = ow.perchDur + ow.flyDur;
        if (calm) {
          var pCalm = perches[rt[0] % perches.length];
          ow.group.position.set(pCalm.x, pCalm.y, pCalm.z);
          faceAz(ow.group, pCalm.yaw);
          ow.group.rotation.z = 0;
          ow.wings[0].rotation.x = -1.12;
          ow.wings[1].rotation.x = 1.12;
          continue;
        }
        var total = t + ow.phase, legIdx = Math.floor(total / leg), lt = total - legIdx * leg;
        var fromIdx = rt[((legIdx % rt.length) + rt.length) % rt.length];
        var toIdx = rt[(((legIdx + 1) % rt.length) + rt.length) % rt.length];
        var pA = perches[fromIdx % perches.length], pB = perches[toIdx % perches.length];
        if (lt < ow.perchDur) {
          ow.group.position.set(pA.x, pA.y + 0.025 * Math.sin(t * 2.0 + oi * 1.7), pA.z);
          faceAz(ow.group, pA.yaw + 26 * Math.sin(t * 0.42 + oi * 2.1));
          ow.group.rotation.z = 0;
          ow.wings[0].rotation.x = -1.12;
          ow.wings[1].rotation.x = 1.12;
        } else {
          var u = (lt - ow.perchDur) / ow.flyDur, eu = smooth01(u), arc = Math.sin(Math.PI * u);
          var baseY = pA.y + (pB.y - pA.y) * eu;
          var hiY = Math.max(pA.y, pB.y);
          var ox = pA.x + (pB.x - pA.x) * eu, oz = pA.z + (pB.z - pA.z) * eu;
          var oy = baseY + (hiY - baseY) * 0.4 * arc + ow.lift * arc;
          ow.group.position.set(ox, oy, oz);
          faceAz(ow.group, azOf(pB.x - pA.x, pB.z - pA.z));
          ow.group.rotation.z = 0.2 * Math.cos(Math.PI * u);
          var spread = smooth01(u / 0.14) * (1 - smooth01((u - 0.86) / 0.14));
          var flapRaw = u < 0.65 ? 0.68 * Math.sin(lt * Math.PI * 2 * 2.3) : 0.12;
          var wingAngle = -1.12 + (flapRaw + 1.12) * spread;
          ow.wings[0].rotation.x = -wingAngle;
          ow.wings[1].rotation.x = wingAngle;
        }
      }

      // The narwhal surfaces between the icebergs every 16-22 s, its rings spreading where it rises and dives.
      var best = null, wk = Math.floor((t - 6) / 19);
      for (var j = Math.max(0, wk - 1); j <= wk; j++) {
        var st = 6 + j * 19 + 1.5 * (hashI(j, 3, 91) * 2 - 1);
        if (t - st >= 0 && t - st < 11) best = { j: j, l: t - st };
      }
      var wc = null, whead = 0;
      if (best && !calm) {
        wc = at(OPEN - 10 + 22 * hashI(best.j, 1, 92), 250 + 80 * hashI(best.j, 2, 93));
        whead = OPEN + (hashI(best.j, 4, 94) > 0.5 ? 90 : -90) + 30 * (hashI(best.j, 5, 95) - 0.5);
      }
      var wp = best ? best.l / 7.5 : 0, wf = at(whead, 1);
      whale.group.visible = !!wc && wp < 1;
      if (whale.group.visible) {
        var off = (wp - 0.5) * 10;
        whale.group.position.set(wc[0] + wf[0] * off, SEA - 2.6 + 3.0 * Math.sin(Math.PI * wp), wc[1] + wf[1] * off);
        faceAz(whale.group, whead);
        whale.group.rotation.z = 0.42 * Math.cos(Math.PI * wp);
      }
      rings.forEach(function (ring, k) {
        var born = k === 0 ? 0.14 : 0.8, age = wc ? best.l - born * 7.5 : -1;
        ring.visible = age >= 0 && age < 3.5;
        if (!ring.visible) return;
        var o = (born - 0.5) * 10;
        ring.position.set(wc[0] + wf[0] * o, SEA + 0.04, wc[1] + wf[1] * o);
        ring.scale.setScalar(1.5 + age * 3.2);
        ring.material.opacity = 0.4 * (1 - age / 3.5);
      });

      // Reindeer graze (head down five seconds, up to look around four), and every third time take a few steps.
      herd.forEach(function (d) {
        var tt = t + d.ph * 7, c9 = Math.floor(tt / 9), c = tt - c9 * 9, block = c9 % 3;
        var frac = block === 0 ? 0 : block === 1 ? Math.max(0, Math.min(1, (c - 5.5) / 2.5)) : 1;
        var walked = (Math.floor(c9 / 3) + frac) * 1.6, ang = d.a0 + walked / 3;
        var px = d.home[0] + Math.cos(ang) * 3, pz = d.home[1] + Math.sin(ang) * 3;
        d.group.position.set(px, world.heightAt(px, pz), pz);
        faceAz(d.group, azOf(-Math.sin(ang), Math.cos(ang)));
        d.head.rotation.z = -1.0 * smooth01(c / 0.8) * (1 - smooth01((c - 4.2) / 1.0));
        d.head.rotation.y = c > 5.2 ? 0.3 * Math.sin(tt * 0.7) : 0;
        swing(d.legs, (c - 5.5) * Math.PI * 2 * 1.2, block === 1 && frac > 0 && frac < 1 ? 0.35 : 0, WALK);
      });

      // Woodsmoke from the cabin chimney, lanterns flickering, the lighthouse turning.
      for (i = 0; i < smoke.length; i++) {
        var a = (t / 7 + i / smoke.length) % 1;
        smoke[i].position.set(-2.2 - a * 1.6, 7.8 + a * 6, -1.7 + 0.4 * Math.sin(a * 5 + i));
        smoke[i].scale.setScalar(0.7 + a * 2.8);
        smoke[i].material.opacity = 0.3 * Math.sin(Math.PI * a) * (1 - 0.3 * a);
      }
      for (i = 0; i < lamps.length; i++) lamps[i].material.opacity = 0.82 + 0.18 * Math.sin(t * 7.3 + i) * Math.sin(t * 3.1 + i * 2);
      beams.rotation.y = 1.2 + t * 0.42;

      // Christmas Eve: the parked sleigh is gone, and every half minute the team crosses the sky you are facing.
      var eve = !!s.eve;
      parked.visible = !eve;
      if (eve && eveT0 === null) { eveT0 = t; eveFlight = -1; }
      if (!eve) eveT0 = null;
      var el = eve ? t - eveT0 - 1.2 : -1, ek = Math.floor(el / EVE_EVERY), eu = (el - ek * EVE_EVERY) / EVE_LEN;
      var flying2 = eve && (calm || (el >= 0 && eu < 1));
      team.group.visible = team.dust.visible = flying2;
      if (flying2) {
        if (calm) { ek = 0; eu = 0.5; eveAz = OPEN; }
        else if (eveFlight !== ek) { eveFlight = ek; eveAz = azOf(s.f[0], -s.f[1]); }
        var way2 = ek % 2 ? -1 : 1;
        var teamAtInto = function (out, u) {                     // a gentle rising and falling arc, 200 m out
          var az = eveAz + way2 * (u - 0.5) * 110, alt = 18 + 13 * Math.sin(Math.PI * u);
          var ar = az * D2R;
          out[0] = Math.sin(ar) * 200;
          out[1] = 200 * Math.tan(alt * D2R);
          out[2] = -Math.cos(ar) * 200;
        };
        teamAtInto(tmpTeam0, eu);
        teamAtInto(tmpTeam1, eu + 0.004);
        team.team.position.set(tmpTeam0[0], tmpTeam0[1], tmpTeam0[2]);
        team.team.scale.setScalar(2.2);
        team.team.lookAt(tmpTeam1[0], tmpTeam1[1], tmpTeam1[2]);
        team.team.rotateY(-Math.PI / 2);                       // the model faces +x; lookAt aims +z
        for (i = 0; i < 8; i++) {
          var row = Math.floor(i / 2), bob = calm ? 0 : 0.18 * Math.sin(t * 9 + i * 1.3);
          bobP.set(4.2 + row * 2.5, bob, (i % 2 ? 0.7 : -0.7));
          team.herd.setMatrixAt(i, bobM.compose(bobP, bobQ.identity(), bobS.set(1, 1, 1)));
        }
        team.herd.instanceMatrix.needsUpdate = true;
        // Golden stardust: a trail of fine sparks behind the sleigh, drifting down and fading.
        var pa = team.dust.geometry.attributes.position, ca = team.dust.geometry.attributes.color;
        for (i = 0; i < team.n; i++) {
          var lag = i / team.n;
          teamAtInto(tmpTeam0, Math.max(0, eu - lag * 0.16));
          var jx = (hashI(i, 1, 51) - 0.5) * 4 * lag, jz = (hashI(i, 2, 52) - 0.5) * 4 * lag;
          pa.setXYZ(i, tmpTeam0[0] + jx, tmpTeam0[1] + 0.8 - lag * 7 - (calm ? 0 : 0.8 * Math.sin(t * 2 + i)) * lag, tmpTeam0[2] + jz);
          ca.setW(i, eu - lag * 0.16 < 0 ? 0 : 0.85 * (1 - lag) * (0.5 + 0.5 * hashI(i, Math.floor(t * 6), 53)));
        }
        pa.needsUpdate = true;
        ca.needsUpdate = true;
      }
    }

    var next = 0;
    world.step = function () {
      if (world.failed || next >= steps.length || !alive) return true;
      try {
        steps[next++]();
        world.progress = next / steps.length;
      } catch (err) {
        world.failed = true;
        world.error = err;
        world.progress = 1;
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
      camera.position.fromArray(s.eye || [0, 0, 0]);                             // optional: the desk's Outside looks from the cabin window
      if (s.crop) {                                                              // optional: a W x H window onto a notional fullW x fullH image
        var cr = s.crop;
        camera.fov = 2 * Math.atan((cr.fullH / 2) / s.S) / D2R;
        camera.aspect = cr.fullW / cr.fullH;
        camera.setViewOffset(cr.fullW, cr.fullH, cr.x, cr.y, s.W, s.H);
      } else {
        var full = s.H + s.insetB;                                               // the sky's principal point sits insetB/2 up
        camera.fov = 2 * Math.atan((full / 2) / s.S) / D2R;
        camera.aspect = s.W / full;
        camera.setViewOffset(s.W, full, 0, s.insetB, s.W, s.H);
      }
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
        u.uHeight.value = c.height; u.uPh.value = c.ph; u.uT.value = s.t;
        u.uI.value = s.aurora * c.bright * auroraActivity(s.t);
        u.uFull.value = c.az1 - c.az0 >= 359.9 ? 1 : 0;
      }
      auroraRenderer.render(auroraScene, camera);
      return auroraRenderer.domElement;
    };

    /* s: as above, plus storm, haze, moonDir (east-north-up unit vector), moonLit. */
    world.render = function (s) {
      aim(s, renderer, 1.5);
      var a = s.aurora, t = s.t;
      hemi.intensity = 0.48 + 0.08 * a;
      var act = auroraActivity(t);
      auroraLight.intensity = 0.12 * a * act;                    // green bounce on the snow follows the display
      var moonUp = s.moonDir && s.moonDir[2] > 0.01;
      if (moonUp) {
        moonLight.position.copy(toT(s.moonDir)).multiplyScalar(100);
        moonLight.intensity = 0.15 + 1.1 * s.moonLit;
      } else {
        moonLight.intensity = 0;
      }
      scene.fog.density = 0.00045 * (1 + 4 * s.storm + 1.5 * s.haze);
      mistU.value = 1 + 0.6 * s.haze + 1.2 * s.storm;
      sparkT.value = t;
      if (s.f[2] <= 0.42) bobFloes(t);

      var u = waterMat.uniforms, cs = s.curtains || [];
      u.uT.value = t;
      u.uAurora.value = a;
      u.uFogDensity.value = scene.fog.density;
      u.uMoonLit.value = moonUp ? 0.25 + s.moonLit : 0;
      if (moonUp) u.uMoonDir.value.copy(toT(s.moonDir)).normalize();
      // Redraw the aurora map the sea reflects every 3rd frame (aurora drifts slowly; frame 0 always renders).
      if (aurMapFrame++ % 3 === 0) {
        var mu = aurMapMat.uniforms;
        mu.uT.value = t;
        mu.uAct.value = act;
        for (var i = 0; i < CURTAINS; i++) {
          var c = cs[i];
          if (c) { mu.uMA.value[i].set(c.az0, c.az1, c.base, c.amp); mu.uMB.value[i].set(c.bright, c.ph, c.az1 - c.az0 >= 359.9 ? 1 : 0, c.height); }
          else mu.uMB.value[i].set(0, 0, 0, 0);
        }
        renderer.setRenderTarget(aurMap);
        renderer.render(aurMapScene, aurMapCam);
        renderer.setRenderTarget(null);
      }

      animate(s);

      renderer.render(scene, camera);
      return renderer.domElement;
    };

    /* Optional (the desk's Outside): true once the baked snow maps have loaded (or failed), so a still can wait for them. */
    world.mapsReady = function () { return mapsDone && mapsPending === 0; };

    /* Draw calls and triangles of the last world.render() (the main pass; three resets them each render() call). */
    world.stats = function () {
      var info = renderer && renderer.info.render;
      return { calls: info ? info.calls : 0, triangles: info ? info.triangles : 0 };
    };

    world.dispose = function () {
      alive = false;
      owned.forEach(function (o) { if (o && o.dispose) o.dispose(); });
      owned = [];
      if (envRT) envRT.dispose();
      if (aurMap) aurMap.dispose();
      [renderer, auroraRenderer].forEach(function (r) { if (r) { r.dispose(); r.forceContextLoss(); } });
      renderer = auroraRenderer = scene = auroraScene = camera = null;
      auroraMeshes = [];
      world.ready = world.auroraReady = false;
    };

    return world;
  }

  window.POLAR_OBSERVATORY_WORLD3D = { create: create };
})();
