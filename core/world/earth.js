/* core/world/earth.js: the warm globe, its sky, city light pools, skylines and the ground patch.
 *
 * Everything is in ECEF metres. Objects near the camera carry their own float64 frame (a Group matrix) and
 * small local coordinates, so Three.js' float64 modelView maths keeps them steady down to a 5 m view.
 * Colours come from the App's CSS palette (passed in as #hex strings) and are used as-is in the shaders.
 */
(function () {
  'use strict';

  var NWG = window.NoelWorld = window.NoelWorld || {};
  if (NWG.Earth) return;
  var geo = NWG.geo;

  function v3(hex) {
    var s = String(hex || '#000000').trim().replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s.slice(0, 6), 16) || 0;
    return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }

  function smooth(a, b, v) { return geo.smoothstep(a, b, v); }

  /* ------------------------------------------------------------------ GLSL */

  var NOISE_GLSL = [
    'float wgHash3(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float wgNoise3(vec3 x) {',
    '  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(wgHash3(i), wgHash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(wgHash3(i + vec3(0.0, 1.0, 0.0)), wgHash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),',
    '             mix(mix(wgHash3(i + vec3(0.0, 0.0, 1.0)), wgHash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(wgHash3(i + vec3(0.0, 1.0, 1.0)), wgHash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);',
    '}',
    'float wgHash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'float wgNoise2(vec2 x) {',
    '  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(wgHash2(i), wgHash2(i + vec2(1.0, 0.0)), f.x), mix(wgHash2(i + vec2(0.0, 1.0)), wgHash2(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}'
  ].join('\n');

  /* Shared land shading: n = unit surface direction (world), returns colour + land amount. */
  var LAND_GLSL = [
    'uniform sampler2D uSdf;',
    'uniform sampler2D uBiome;',
    'uniform float uLandReady;',
    'uniform vec3 uOceanDeep, uOcean, uShelf, uCoast, uSand, uSage, uDeepSage, uOchre, uTerra, uTundra, uIce;',
    'uniform vec3 uLightView, uKey, uShade, uGlint, uLightWorld;',
    'uniform float uCoastLine; uniform float uGlintAmt; uniform float uRelief;',
    NOISE_GLSL,
    /* fake relief: noise hills lit from the key light, stronger where a slow noise says "mountains" */
    'float wgRelief(vec3 n) {',
    '  vec3 t1 = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-5, 0.0, 0.0)); vec3 t2 = cross(n, t1);',
    '  float e = 0.0011;',
    '  vec3 a = n * 240.0, b = (n + t1 * e) * 240.0, c = (n + t2 * e) * 240.0;',
    '  float h0 = wgNoise3(a) * 0.62 + wgNoise3(a * 2.7) * 0.38;',
    '  float h1 = wgNoise3(b) * 0.62 + wgNoise3(b * 2.7) * 0.38;',
    '  float h2 = wgNoise3(c) * 0.62 + wgNoise3(c * 2.7) * 0.38;',
    '  vec2 lt = vec2(dot(uLightWorld, t1), dot(uLightWorld, t2));',
    '  float mountains = smoothstep(0.42, 0.78, wgNoise3(n * 16.0) * 0.7 + wgNoise3(n * 41.0) * 0.3);',
    '  return dot(vec2(h1 - h0, h2 - h0), lt) * (0.35 + 0.65 * mountains);',
    '}',
    'vec2 wgUV(vec3 n) { return vec2(atan(n.x, n.z) * 0.15915494 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) * 0.31830989); }',
    'void wgGrads(vec2 uv, out vec2 gx, out vec2 gy) {',
    '  vec2 b = vec2(fract(uv.x + 0.5), uv.y);',
    '  vec2 ax = dFdx(uv), ay = dFdy(uv), bx = dFdx(b), by = dFdy(b);',
    '  bool useB = abs(ax.x) + abs(ay.x) > abs(bx.x) + abs(by.x) + 1e-7;',
    '  gx = useB ? bx : ax; gy = useB ? by : ay;',
    '}',
    /* grow: km of extra land on the seaward side only (keeps every house on land) */
    'vec4 wgLand(vec3 n, vec3 nv, vec3 vdir, float grow, float detail, out float landAmt, out float sdfKm) {',
    '  vec2 uv = wgUV(n); vec2 gx, gy; wgGrads(uv, gx, gy);',
    '  float d = texture(uSdf, uv).r;',
    /* the polar ice cap: the frozen sea around the North Pole reads as land (Santa's village stands on it) */
    '  float cap = smoothstep(0.9951, 0.9967, n.y + (wgNoise3(n * 90.0) - 0.5) * 0.0018 + (wgNoise3(n * 400.0) - 0.5) * 0.0005);',
    '  d = mix(d, max(d, 8.0), cap);',
    '  float dd = d + grow;',
    '  float aa = max(fwidth(dd), 1e-5);',
    '  landAmt = smoothstep(-aa * 0.8, aa * 0.8, dd) * uLandReady;',
    '  sdfKm = dd;',
    '  vec4 b = textureGrad(uBiome, uv, gx, gy);',
    '  b = mix(b, vec4(0.0, 0.0, 0.0, 1.0), cap);',
    '  vec3 col = uSage;',
    '  col = mix(col, uDeepSage, b.b);',
    '  col = mix(col, uOchre, b.r * 0.82);',
    '  col = mix(col, uTerra, b.g * 0.5);',
    '  float warmth = smoothstep(0.38, 0.8, wgNoise3(n * 7.0));',
    '  float lush = smoothstep(0.42, 0.85, wgNoise3(n * 11.0 + 5.0)) * (1.0 - b.r);',
    '  col = mix(col, mix(col, uOchre, 0.5), warmth * 0.55 * (1.0 - b.a));',
    '  col = mix(col, uDeepSage, lush * 0.4 * (1.0 - b.a));',
    '  if (uRelief > 0.001) col *= 1.0 + clamp(wgRelief(n) * 2.2, -0.08, 0.08) * uRelief * (1.0 - smoothstep(0.55, 1.0, b.a) * 0.6);',
    '  col = mix(col, uTundra, smoothstep(0.0, 0.5, b.a));',
    '  col = mix(col, uIce, smoothstep(0.5, 1.0, b.a));',
    '  float mot = wgNoise3(n * 160.0) * 0.55 + wgNoise3(n * 520.0) * 0.3 + wgNoise3(n * 1500.0) * 0.15;',
    '  col *= 0.93 + 0.13 * mot;',
    '  float beach = (1.0 - smoothstep(0.0, 1.4, dd)) * (1.0 - smoothstep(0.4, 0.9, b.a));',
    '  col = mix(col, uSand, beach * 0.75 * detail);',
    '  float shelf = exp(-max(-d, 0.0) / 170.0);',
    '  vec3 ocean = mix(uOceanDeep, uOcean, smoothstep(0.0, 0.6, exp(-max(-d, 0.0) / 900.0)));',
    '  ocean = mix(ocean, uShelf, shelf * 0.8);',
    '  float ndl = dot(nv, uLightView);',
    '  float wrap = clamp(ndl * 0.62 + 0.42, 0.0, 1.0);',
    '  vec3 light = mix(uShade, uKey, wrap);',
    '  vec3 h = normalize(uLightView + vdir);',
    '  float spec = pow(max(dot(nv, h), 0.0), 140.0) * 0.26 * smoothstep(-0.1, 0.4, ndl) * uGlintAmt;',
    '  vec3 sea = ocean * light + uGlint * spec;',
    '  vec3 ground = col * light;',
    '  vec3 outc = mix(sea, ground, landAmt);',
    '  float line = (1.0 - smoothstep(0.55, 1.6, abs(dd) / aa)) * uLandReady * uCoastLine;',
    '  outc = mix(outc, uCoast * mix(0.75, 1.0, wrap), line * 0.5);',
    '  return vec4(outc, 1.0);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------ textures */

  function makeLandTextures(land) {
    var sdf = new THREE.DataTexture(land.half, land.W, land.H, THREE.RedFormat, THREE.HalfFloatType);
    sdf.wrapS = THREE.RepeatWrapping; sdf.wrapT = THREE.ClampToEdgeWrapping;
    sdf.magFilter = THREE.LinearFilter; sdf.minFilter = THREE.LinearFilter; sdf.generateMipmaps = false;
    sdf.needsUpdate = true;
    var bio = new THREE.DataTexture(land.biome, land.BW, land.BH, THREE.RGBAFormat, THREE.UnsignedByteType);
    bio.wrapS = THREE.RepeatWrapping; bio.wrapT = THREE.ClampToEdgeWrapping;
    bio.magFilter = THREE.LinearFilter; bio.minFilter = THREE.LinearMipmapLinearFilter; bio.generateMipmaps = true;
    bio.needsUpdate = true;
    return { sdf: sdf, biome: bio };
  }

  function placeholderTextures() {
    var s = new THREE.DataTexture(new Uint16Array([0xd800]), 1, 1, THREE.RedFormat, THREE.HalfFloatType); // -128 km
    s.needsUpdate = true;
    var b = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    b.needsUpdate = true;
    return { sdf: s, biome: b };
  }

  /* ------------------------------------------------------------------ the Earth */

  function Earth(opts) {
    var C = opts.colors;
    var R = geo.R;
    var disposables = [];
    function track(x) { disposables.push(x); return x; }

    var scene = new THREE.Scene();
    var placeholders = placeholderTextures();
    track(placeholders.sdf); track(placeholders.biome);

    var landUniforms = {
      uSdf: { value: placeholders.sdf },
      uBiome: { value: placeholders.biome },
      uLandReady: { value: 0 },
      uOceanDeep: { value: v3(C.oceanDeep) }, uOcean: { value: v3(C.ocean) }, uShelf: { value: v3(C.shelf) },
      uCoast: { value: v3(C.coast) }, uSand: { value: v3(C.sand) },
      uSage: { value: v3(C.sage) }, uDeepSage: { value: v3(C.deepSage) }, uOchre: { value: v3(C.ochre) },
      uTerra: { value: v3(C.terra) }, uTundra: { value: v3(C.tundra) }, uIce: { value: v3(C.ice) },
      uLightView: { value: new THREE.Vector3(-0.52, 0.5, 0.69).normalize() },
      uLightWorld: { value: new THREE.Vector3(0, 1, 0) },
      uKey: { value: v3(C.key) }, uShade: { value: v3(C.shade) }, uGlint: { value: v3(C.glint) },
      uCoastLine: { value: 1 }, uGlintAmt: { value: 1 }, uRelief: { value: 0.5 }
    };

    /* --- globe --- */
    var globeGeo = track(new THREE.SphereGeometry(R, 288, 144));
    var globeMat = track(new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uRim: { value: v3(C.rim) }, uRimAmt: { value: 1 }, uGrowKm: { value: 2.5 }, uDetail: { value: 0 }
      }, landUniforms),
      vertexShader: [
        'varying vec3 vN; varying vec3 vNV; varying vec3 vViewPos;',
        'void main() {',
        '  vN = normalize(position);',
        '  vNV = normalize(normalMatrix * normal);',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  vViewPos = mv.xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uRim; uniform float uRimAmt; uniform float uGrowKm; uniform float uDetail;',
        LAND_GLSL,
        'varying vec3 vN; varying vec3 vNV; varying vec3 vViewPos;',
        'void main() {',
        '  vec3 n = normalize(vN); vec3 nv = normalize(vNV); vec3 vdir = normalize(-vViewPos);',
        '  float grow = uGrowKm * (wgNoise3(n * 420.0) * 0.65 + wgNoise3(n * 1150.0) * 0.35);',
        '  float landAmt, sdfKm;',
        '  vec4 c = wgLand(n, nv, vdir, grow, uDetail, landAmt, sdfKm);',
        '  float ndv = max(dot(nv, vdir), 0.0);',
        '  float fres = pow(1.0 - ndv, 2.6);',
        '  float lit = smoothstep(-0.35, 0.7, dot(nv, uLightView));',
        '  c.rgb += uRim * fres * (0.35 + 0.65 * lit) * 0.85 * uRimAmt;',
        '  gl_FragColor = c;',
        '}'
      ].join('\n')
    }));
    var globe = new THREE.Mesh(globeGeo, globeMat);
    globe.renderOrder = 0;
    scene.add(globe);

    /* --- atmosphere halo: brightest at the limb, fading out by the shell edge (impact parameter of each ray) --- */
    var RS = R * 1.11;
    var atmoGeo = track(new THREE.SphereGeometry(RS, 128, 64));
    var atmoMat = track(new THREE.ShaderMaterial({
      uniforms: { uRim: { value: v3(C.rim) }, uAmt: { value: 1 }, uLightView: landUniforms.uLightView, uCenter: { value: new THREE.Vector3() }, uR: { value: R }, uRs: { value: RS } },
      vertexShader: [
        'varying vec3 vViewPos;',
        'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vViewPos = mv.xyz; gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uRim; uniform float uAmt; uniform vec3 uLightView; uniform vec3 uCenter; uniform float uR; uniform float uRs;',
        'varying vec3 vViewPos;',
        'void main() {',
        '  vec3 dir = normalize(vViewPos);',
        '  vec3 closest = dir * dot(uCenter, dir);',
        '  float b = length(uCenter - closest);',
        '  float t = clamp((uRs - b) / (uRs - uR), 0.0, 1.0);',
        '  float glow = pow(t, 2.6) * 0.55 + pow(t, 9.0) * 0.75;',
        '  vec3 side = normalize(closest - uCenter);',
        '  float lit = 0.4 + 0.6 * smoothstep(-0.7, 0.8, dot(side, uLightView));',
        '  gl_FragColor = vec4(uRim * glow * lit * uAmt, 1.0);',
        '}'
      ].join('\n'),
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    var atmo = new THREE.Mesh(atmoGeo, atmoMat);
    atmo.renderOrder = 1;
    scene.add(atmo);

    /* --- ground patch: a static grid laid on the sphere around the camera target, in the target's frame --- */
    var PATCH_N = 112;
    var patchGeo = track(new THREE.PlaneGeometry(2, 2, PATCH_N, PATCH_N));
    var patchUniforms = Object.assign({
      uL: { value: 1000 }, uR: { value: R },
      uUp: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() },
      uNoiseOff: { value: new THREE.Vector2() }, uNoiseM: { value: new THREE.Vector4(1, 0, 0, 1) },
      uAlpha: { value: 0 }, uSpan: { value: 1e5 }, uGrowKm: { value: 2.5 },
      uField: { value: v3(C.field) }, uField2: { value: v3(C.field2) }, uHedge: { value: v3(C.hedge) }, uSnow: { value: 0 },
      uFogColor: { value: v3(C.fog) }, uFogNear: { value: 1e9 }, uFogFar: { value: 2e9 },
      uSnowDusk: { value: v3(C.snowDusk) }, uSnowLit: { value: v3(C.snowLit) }
    }, landUniforms);
    var patchMat = track(new THREE.ShaderMaterial({
      uniforms: patchUniforms,
      vertexShader: [
        'uniform float uL; uniform float uR; uniform vec3 uUp; uniform vec3 uE; uniform vec3 uN;',
        'uniform vec2 uNoiseOff; uniform vec4 uNoiseM;',
        'varying vec3 vN; varying vec2 vNoise; varying vec3 vViewPos; varying vec2 vLocal;',
        'void main() {',
        '  vec2 p = position.xy; p = sign(p) * p * p;', // denser near the centre
        '  vec2 xy = p * uL; float r2 = dot(xy, xy);',
        '  float q = sqrt(uR * uR + r2); float s = uR / q;',
        '  vec3 local = vec3(xy * s, -r2 * uR / (q * (uR + q)));',
        '  vN = normalize(uUp + (uE * xy.x + uN * xy.y) / uR);',
        '  vNoise = uNoiseOff + vec2(uNoiseM.x * xy.x + uNoiseM.y * xy.y, uNoiseM.z * xy.x + uNoiseM.w * xy.y);',
        '  vLocal = xy;',
        '  vec4 mv = modelViewMatrix * vec4(local, 1.0);',
        '  vViewPos = mv.xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uAlpha; uniform float uSpan; uniform float uGrowKm; uniform vec3 uField; uniform vec3 uField2; uniform vec3 uHedge; uniform float uSnow; uniform float uL; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uSnowDusk; uniform vec3 uSnowLit;',
        LAND_GLSL,
        'varying vec3 vN; varying vec2 vNoise; varying vec3 vViewPos; varying vec2 vLocal;',
        'void main() {',
        '  vec3 n = normalize(vN);',
        '  vec3 nv = normalize((viewMatrix * vec4(n, 0.0)).xyz);',
        '  vec3 vdir = normalize(-vViewPos);',
        '  vec2 w = vNoise;',
        '  float grow = uGrowKm * (wgNoise3(n * 420.0) * 0.65 + wgNoise3(n * 1150.0) * 0.35);',
        '  float fine = smoothstep(90000.0, 20000.0, uSpan);',
        '  float mid = smoothstep(900000.0, 200000.0, uSpan);',
        '  grow += mid * (wgNoise3(n * 122.0) * 2.2 + wgNoise3(n * 398.0) * 1.0) * (1.0 - fine * 0.6);',
        '  grow += fine * (wgNoise2(w / 3800.0) * 1.1 + wgNoise2(w / 1100.0) * 0.4 + wgNoise2(w / 330.0) * 0.12);',
        '  float landAmt, sdfKm;',
        '  vec4 c = wgLand(n, nv, vdir, grow, 1.0, landAmt, sdfKm);',
        /* fine ground texture on land so the magnified map never looks smeared (hills, woods, open country) */
        '  float tex = wgNoise3(n * 277.0) * 0.55 + wgNoise3(n * 910.0) * 0.3 + wgNoise3(n * 3034.0) * 0.15;',
        '  c.rgb *= 1.0 + (tex - 0.5) * 0.16 * landAmt * smoothstep(1200000.0, 150000.0, uSpan);',
        /* patchwork fields and hedgerows on rural land */
        '  float fields = smoothstep(26000.0, 7000.0, uSpan) * landAmt * smoothstep(1.0, 4.0, sdfKm) * (1.0 - smoothstep(0.994, 0.9958, n.y));',
        '  vec2 cp = w / 540.0 + vec2(wgNoise2(w / 3100.0), wgNoise2(w / 3100.0 + 17.0)) * 0.9;',
        '  vec2 ci = floor(cp), cf = fract(cp), best = vec2(0.0); float d1 = 9.0, d2 = 9.0;',
        '  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {',
        '    vec2 gg = vec2(float(xx), float(yy));',
        '    vec2 rr = gg + vec2(wgHash2(ci + gg), wgHash2(ci + gg + 17.3)) * 0.8 + 0.1 - cf;',
        '    float dd2 = dot(rr, rr);',
        '    if (dd2 < d1) { d2 = d1; d1 = dd2; best = ci + gg; } else if (dd2 < d2) { d2 = dd2; }',
        '  }',
        '  float pick = wgHash2(best);',
        '  vec3 fcol = mix(uField, uField2, pick);',
        '  fcol = mix(fcol, c.rgb, 0.5 + 0.3 * wgHash2(best + 3.1));',
        '  float edge = sqrt(d2) - sqrt(d1);',
        '  float hedgeW = max(fwidth(cp.x), 0.003) * 1.5;',
        '  float hedge = (1.0 - smoothstep(hedgeW * 0.6, hedgeW * 2.0, edge)) * smoothstep(0.25, 0.08, hedgeW);',
        '  vec3 rural = mix(fcol, uHedge, hedge * 0.4);',
        '  float rows = 0.5 + 0.5 * sin(dot(w, pick > 0.5 ? vec2(0.6, 0.8) : vec2(0.8, -0.6)) * 0.35);',
        '  rural *= 0.95 + 0.05 * rows * smoothstep(5000.0, 1500.0, uSpan);',
        '  float ndl = dot(nv, uLightView);',
        '  vec3 light = mix(uShade, uKey, clamp(ndl * 0.62 + 0.42, 0.0, 1.0));',
        '  c.rgb = mix(c.rgb, rural * light, fields * 0.85);',
        /* dusk: the ground dims and cools as you come down to the streets (matches town.js) */
        '  float dusk = smoothstep(30000.0, 600.0, uSpan);',
        '  c.rgb *= mix(vec3(1.0), vec3(0.8, 0.8, 0.88), dusk);',
        /* December snow, blue-lavender in the twilight, broken by hedges and furrows */
        '  float snowAmt = uSnow * landAmt * smoothstep(40000.0, 8000.0, uSpan) * (1.0 - hedge * 0.5 * fields);',
        '  vec3 snowCol = mix(uSnowDusk, uSnowLit, clamp(ndl * 0.8, 0.0, 1.0)) * mix(1.0, 0.88, dusk);',
        '  snowCol *= 0.94 + 0.06 * wgNoise2(w / 14.0);',
        '  c.rgb = mix(c.rgb, snowCol, snowAmt * 0.85);',
        /* soft vignette at the patch edge so it melts into the globe */
        '  c.rgb = mix(c.rgb, uFogColor, smoothstep(uFogNear, uFogFar, length(vViewPos)) * 0.85);',
        '  float rr = length(vLocal) / uL;',
        '  float a = uAlpha * (1.0 - smoothstep(0.82, 1.0, rr));',
        '  gl_FragColor = vec4(c.rgb, a);',
        '}'
      ].join('\n'),
      transparent: true, depthTest: false, depthWrite: false
    }));
    var patch = new THREE.Mesh(patchGeo, patchMat);
    patch.frustumCulled = false;
    patch.renderOrder = 2;
    var patchGroup = new THREE.Group();
    patchGroup.matrixAutoUpdate = false;
    patchGroup.add(patch);
    scene.add(patchGroup);

    /* --- city light pools + countryside speckles (instanced quads on the surface) --- */
    var pools = buildPools();
    function buildPools() {
      var cities = NWG.places.cities(), regions = NWG.places.regions();
      var items = [];
      cities.forEach(function (c, i) {
        var k = Math.sqrt(c.kids / 300000);
        items.push([c.lat, c.lon, 30 + 70 * k, 0.55 + 0.45 * k, i * 0.37]);
      });
      regions.forEach(function (r) {
        var rnd = geo.rng(geo.hash('speck:' + r.id)), b = r.box;
        var area = (b[1] - b[0]) * (b[3] - b[2]);
        var n = Math.round(Math.min(60, 4 + area * r.density * 2.2));
        for (var s = 0; s < n; s++) {
          var la = b[0] + (b[1] - b[0]) * rnd(), lo = b[2] + (b[3] - b[2]) * rnd();
          items.push([la, lo, 7 + 5 * rnd(), 0.22 + 0.2 * rnd(), rnd() * 6.28]);
        }
      });
      var g = new THREE.InstancedBufferGeometry();
      var quad = new THREE.PlaneGeometry(2, 2);
      g.index = quad.index;
      g.setAttribute('position', quad.getAttribute('position'));
      var centre = new Float32Array(items.length * 3), info = new Float32Array(items.length * 3), p = { x: 0, y: 0, z: 0 };
      items.forEach(function (it, i) {
        geo.ecef(it[0], it[1], p);
        centre[i * 3] = p.x; centre[i * 3 + 1] = p.y; centre[i * 3 + 2] = p.z;
        info[i * 3] = it[2] * 1000; info[i * 3 + 1] = it[3]; info[i * 3 + 2] = it[4];
      });
      g.setAttribute('aCentre', new THREE.InstancedBufferAttribute(centre, 3));
      g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
      var grant = new THREE.InstancedBufferAttribute(new Float32Array(items.length), 1); // 1 = Santa delivered here
      g.setAttribute('aGrant', grant);
      g.instanceCount = items.length;
      quad.dispose();
      track(g);
      var m = track(new THREE.ShaderMaterial({
        uniforms: { uScale: { value: 1 }, uAmt: { value: 1 }, uTime: { value: 0 }, uAmber: { value: v3(C.amber) }, uGold: { value: v3(C.gold) }, uGranted: { value: v3(C.starGold) }, uTwinkle: { value: 1 } },
        vertexShader: [
          'attribute vec3 aCentre; attribute vec3 aInfo; attribute float aGrant;',
          'uniform float uScale; uniform float uTime; uniform float uTwinkle;',
          'varying vec2 vQ; varying float vI; varying float vGrant;',
          'void main() {',
          '  vec3 up = normalize(aCentre);',
          '  vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), up) + vec3(1e-6, 0.0, 0.0)); vec3 n = cross(up, e);',
          '  vGrant = aGrant;',
          '  float r = aInfo.x * uScale * (1.0 + aGrant * (0.45 + uTwinkle * 0.12 * sin(uTime * 2.2 + aInfo.z)));',
          '  vec3 p = aCentre + (e * position.x + n * position.y) * r + up * 1800.0;',
          '  vQ = position.xy;',
          '  vI = aInfo.y * (1.0 + uTwinkle * 0.12 * sin(uTime * 1.3 + aInfo.z * 7.0));',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uAmt; uniform vec3 uAmber; uniform vec3 uGold; uniform vec3 uGranted;',
          'varying vec2 vQ; varying float vI; varying float vGrant;',
          'void main() {',
          '  float d2 = dot(vQ, vQ);',
          '  if (d2 > 1.0) discard;',
          '  float glow = exp(-d2 * 4.2) - 0.015;',
          '  float core = exp(-d2 * 26.0);',
          '  vec3 col = mix(uAmber, uGold, core) * (glow * 0.85 + core * 0.6);',
          // a delivered city burns a richer, brighter gold with a soft ring around it
          '  float ring = exp(-pow((sqrt(d2) - 0.62) * 9.0, 2.0)) * 0.5;',
          '  vec3 gold = mix(uGranted, uGold, core) * (glow * 1.25 + core * 0.9 + ring);',
          '  col = mix(col, gold, vGrant);',
          '  gl_FragColor = vec4(col * mix(vI, max(vI, 0.95), vGrant) * uAmt, 1.0);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      }));
      var mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      scene.add(mesh);
      return { mesh: mesh, mat: m, grant: grant, cityCount: cities.length };
    }

    /* Cities Santa Tracker delivered to glow gold: ids is a list (or Set) of shared-world city ids. */
    /* --- highways seen from above: faint warm lines between neighbouring cities (places.highways), built once
     * the land is ready; they fade in under 3,000 km and hand over to the town's real roads near the ground --- */
    var roadLines = null;
    function buildRoadLines() {
      var hw = NWG.places.highways();
      if (!hw.length) return null;
      var pos = [], p = { x: 0, y: 0, z: 0 }, lift = R + 120;
      hw.forEach(function (r) {
        for (var i = 0; i + 3 < r.pts.length; i += 2) {
          geo.ecef(r.pts[i], r.pts[i + 1], p); pos.push(p.x / R * lift, p.y / R * lift, p.z / R * lift);
          geo.ecef(r.pts[i + 2], r.pts[i + 3], p); pos.push(p.x / R * lift, p.y / R * lift, p.z / R * lift);
        }
      });
      var g = track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      var m = track(new THREE.ShaderMaterial({
        uniforms: { uCol: { value: v3(C.lamp) }, uAmt: { value: 0 } },
        vertexShader: [
          'varying float vFace;',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vFace = dot(normalize(wp.xyz), normalize(cameraPosition - wp.xyz));',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: 'uniform vec3 uCol; uniform float uAmt; varying float vFace; void main() { gl_FragColor = vec4(uCol * uAmt * smoothstep(0.0, 0.2, vFace), 1.0); }',
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
      }));
      var lines = new THREE.LineSegments(g, m);
      lines.frustumCulled = false;
      lines.renderOrder = 3;
      scene.add(lines);
      return { lines: lines, mat: m };
    }

    function setGranted(ids) {
      var set = ids instanceof Set ? ids : new Set(ids || []), cities = NWG.places.cities(), a = pools.grant.array;
      for (var i = 0; i < pools.cityCount; i++) a[i] = set.has(cities[i].id) ? 1 : 0;
      pools.grant.needsUpdate = true;
    }

    /* --- skylines: compact downtown blocks that rise in the Cities stage --- */
    var sky = buildSkylines();
    function buildSkylines() {
      var cities = NWG.places.cities(), rows = [];
      cities.forEach(function (c) {
        var k = Math.sqrt(c.kids / 300000), rnd = geo.rng(geo.hash('sky:' + c.id));
        var n = 7 + Math.round(15 * k), spread = 1900 + 4300 * k, hMax = 900 + 3200 * k;
        for (var b = 0; b < n; b++) {
          var ang = rnd() * Math.PI * 2, rad = spread * Math.pow(rnd(), 0.75) * (b === 0 ? 0 : 1);
          var centrality = 1 - rad / spread;
          var h = hMax * (0.28 + 0.72 * centrality * (0.55 + 0.45 * rnd()));
          var w = 640 + 1100 * rnd() * (0.6 + k), d = 640 + 1100 * rnd() * (0.6 + k);
          rows.push([c.lat, c.lon, Math.cos(ang) * rad, Math.sin(ang) * rad, w, h, d, rnd() * 1.57, rnd()]);
        }
      });
      var box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
      var g = new THREE.InstancedBufferGeometry();
      g.index = box.index;
      g.setAttribute('position', box.getAttribute('position'));
      g.setAttribute('normal', box.getAttribute('normal'));
      var city = new Float32Array(rows.length * 3), off = new Float32Array(rows.length * 4), size = new Float32Array(rows.length * 3), p = { x: 0, y: 0, z: 0 };
      rows.forEach(function (r, i) {
        geo.ecef(r[0], r[1], p);
        city[i * 3] = p.x; city[i * 3 + 1] = p.y; city[i * 3 + 2] = p.z;
        off[i * 4] = r[2]; off[i * 4 + 1] = r[3]; off[i * 4 + 2] = r[7]; off[i * 4 + 3] = r[8];
        size[i * 3] = r[4]; size[i * 3 + 1] = r[5]; size[i * 3 + 2] = r[6];
      });
      g.setAttribute('aCity', new THREE.InstancedBufferAttribute(city, 3));
      g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
      g.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 3));
      g.instanceCount = rows.length;
      box.dispose();
      track(g);
      var m = track(new THREE.ShaderMaterial({
        uniforms: {
          uRise: { value: 0 }, uScale: { value: 1 }, uLightView: landUniforms.uLightView,
          uWall: { value: v3(C.skyWall) }, uWall2: { value: v3(C.skyWall2) }, uRoof: { value: v3(C.skyRoof) },
          uWindow: { value: v3(C.window) }, uKey: landUniforms.uKey, uShade: landUniforms.uShade
        },
        vertexShader: [
          'attribute vec3 aCity; attribute vec4 aOff; attribute vec3 aSize;',
          'uniform float uRise; uniform float uScale;',
          'varying vec3 vNV; varying vec3 vLocal; varying vec3 vSize; varying float vSeed; varying vec3 vObjN;',
          'void main() {',
          '  vec3 up = normalize(aCity);',
          '  vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), up) + vec3(1e-6, 0.0, 0.0)); vec3 n = cross(up, e);',
          '  float c = cos(aOff.z), s = sin(aOff.z);',
          '  vec3 re = e * c + n * s; vec3 rn = -e * s + n * c;',
          '  vec3 sz = aSize * uScale; sz.y *= uRise;',
          '  vec3 lp = position * sz;',
          '  vec3 base = aCity + (e * aOff.x + n * aOff.y) * uScale - up * 60.0;',
          '  vec3 p = base + re * lp.x + up * lp.y + rn * lp.z;',
          '  vec3 wn = re * normal.x + up * normal.y + rn * normal.z;',
          '  vNV = normalize((modelViewMatrix * vec4(wn, 0.0)).xyz);',
          '  vLocal = position; vSize = aSize; vSeed = aOff.w; vObjN = normal;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uLightView; uniform vec3 uWall; uniform vec3 uWall2; uniform vec3 uRoof; uniform vec3 uWindow; uniform vec3 uKey; uniform vec3 uShade;',
          'varying vec3 vNV; varying vec3 vLocal; varying vec3 vSize; varying float vSeed; varying vec3 vObjN;',
          NOISE_GLSL,
          'void main() {',
          '  vec3 nv = normalize(vNV);',
          '  float ndl = dot(nv, uLightView);',
          '  vec3 light = mix(uShade, uKey, clamp(ndl * 0.6 + 0.45, 0.0, 1.0));',
          '  vec3 wall = mix(uWall, uWall2, vSeed);',
          '  vec3 col;',
          '  if (vObjN.y > 0.5) { col = uRoof * light; }',
          '  else {',
          '    float along = abs(vObjN.x) > 0.5 ? vLocal.z * vSize.z : vLocal.x * vSize.x;',
          '    float floorH = 140.0; float bayW = 120.0;',
          '    vec2 cell = vec2(along / bayW, vLocal.y * vSize.y / floorH);',
          '    vec2 id = floor(cell); vec2 f = fract(cell);',
          '    float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.78);',
          '    float lit = step(0.42, wgHash2(id + vSeed * 31.0));',
          '    col = wall * light;',
          '    col = mix(col, uWindow * (0.85 + 0.3 * wgHash2(id * 1.7)), win * lit * 0.95);', '    float far = clamp(fwidth(cell.x) * 1.6, 0.0, 1.0);', '    col = mix(col, mix(wall * light, uWindow, 0.42), far);',
          '    col *= 0.78 + 0.22 * smoothstep(0.0, 0.25, vLocal.y);',
          '  }',
          '  gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n')
      }));
      var mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh: mesh, mat: m };
    }

    /* ------------------------------------------------------------------ sky: stars + moon (fixed camera) */

    var skyScene = new THREE.Scene();
    var skyCam = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

    /* twilight backdrop: warm behind the globe, deep at the edges (dithered against banding) */
    var bgMat = track(new THREE.ShaderMaterial({
      uniforms: { uWarm: { value: v3(C.nightWarm) }, uNight: { value: v3(C.night) }, uDeep: { value: v3(C.nightDeep) }, uAspect: { value: 1 } },
      vertexShader: 'varying vec2 vUV; void main() { vUV = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
      fragmentShader: [
        'uniform vec3 uWarm; uniform vec3 uNight; uniform vec3 uDeep; uniform float uAspect; varying vec2 vUV;',
        'void main() {',
        '  vec2 p = vUV * vec2(uAspect, 1.0);',
        '  float r = length(p - vec2(0.0, -0.04));',
        '  vec3 c = mix(uWarm, uNight, smoothstep(0.05, 0.85, r));',
        '  c = mix(c, uDeep, smoothstep(0.8, 1.7, r));',
        '  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
        '  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    }));
    var bg = new THREE.Mesh(track(new THREE.PlaneGeometry(2, 2)), bgMat);
    bg.frustumCulled = false;
    bg.renderOrder = -10;
    skyScene.add(bg);
    var stars = buildStars();
    function buildStars() {
      var n = 1100, pos = new Float32Array(n * 3), info = new Float32Array(n * 3), rnd = geo.rng(4242);
      for (var i = 0; i < n; i++) {
        var u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
        pos[i * 3] = s * Math.cos(a) * 200; pos[i * 3 + 1] = u * 200; pos[i * 3 + 2] = s * Math.sin(a) * 200;
        var big = rnd();
        info[i * 3] = big > 0.985 ? 3.2 + rnd() * 1.5 : (big > 0.9 ? 1.8 + rnd() : 0.8 + rnd() * 0.9);
        info[i * 3 + 1] = rnd();               // warm or cool
        info[i * 3 + 2] = rnd() * 6.28;        // twinkle phase
      }
      var g = track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
      var m = track(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uAmt: { value: 1 }, uWarm: { value: v3(C.star) }, uCool: { value: v3(C.starCool) }, uTwinkle: { value: 1 } },
        vertexShader: [
          'attribute vec3 aInfo; uniform float uTime; uniform float uDpr; uniform float uTwinkle;',
          'varying float vB; varying float vWarm;',
          'void main() {',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          '  float tw = 1.0 + uTwinkle * 0.35 * sin(uTime * (0.6 + aInfo.z * 0.25) + aInfo.z * 11.0);',
          '  gl_PointSize = aInfo.x * uDpr * (0.85 + 0.15 * tw);',
          '  vB = (0.45 + 0.55 * min(1.0, aInfo.x / 2.5)) * tw; vWarm = aInfo.y;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uAmt; uniform vec3 uWarm; uniform vec3 uCool;',
          'varying float vB; varying float vWarm;',
          'void main() {',
          '  vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;',
          '  float a = smoothstep(1.0, 0.0, d); a *= a;',
          '  vec3 col = mix(uCool, uWarm, step(0.45, vWarm));',
          '  gl_FragColor = vec4(col * a * vB * uAmt, 1.0);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      var pts = new THREE.Points(g, m);
      skyScene.add(pts);
      return { pts: pts, mat: m };
    }

    /* The moon's direction in the world: where it hangs beside the globe on the opening view (upper right).
     * It stays there, so it drifts as the globe turns and hides when the Earth is in front of it. */
    var MOON_DIR = (function () {
      var c = new THREE.PerspectiveCamera(30, 1, 1, 1e8), f = geo.enu(24, 18), p = geo.ecef(24, 18), k = 1 + 2.9e7 / R;
      c.position.set(p.x * k, p.y * k, p.z * k);
      c.up.set(f.n.x, f.n.y, f.n.z);
      c.lookAt(0, 0, 0);
      c.updateMatrixWorld(true);
      return new THREE.Vector3(0.21, 0.135, -1).normalize().transformDirection(c.matrixWorld);
    })();

    var moon = buildMoon();
    function buildMoon() {
      var g = track(new THREE.SphereGeometry(1, 64, 40));
      var m = track(new THREE.ShaderMaterial({
        // lit by the same key light as the globe (view space), so its bright side matches the Earth's
        uniforms: { uMoon: { value: v3(C.moon) }, uMoonDark: { value: v3(C.moonDark) }, uLight: landUniforms.uLightView, uAmt: { value: 1 }, uRim: { value: v3(C.rim) } },
        vertexShader: [
          'varying vec3 vN; varying vec3 vObj; varying vec3 vViewPos;',
          'void main() { vN = normalize(normalMatrix * normal); vObj = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vViewPos = mv.xyz; gl_Position = projectionMatrix * mv; }'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uMoon; uniform vec3 uMoonDark; uniform vec3 uLight; uniform float uAmt; uniform vec3 uRim;',
          'varying vec3 vN; varying vec3 vObj; varying vec3 vViewPos;',
          NOISE_GLSL,
          'void main() {',
          '  vec3 n = normalize(vN);',
          '  float maria = smoothstep(0.52, 0.68, wgNoise3(vObj * 1.6 + 3.0) * 0.7 + wgNoise3(vObj * 3.4) * 0.3);',
          '  float crater = 0.0;',
          '  for (int i = 0; i < 3; i++) { float s = 5.0 + float(i) * 6.0; float c = wgNoise3(vObj * s + float(i) * 7.0); crater += smoothstep(0.78, 0.86, c) * (0.5 - float(i) * 0.12) - smoothstep(0.86, 0.95, c) * 0.25; }',
          '  vec3 col = mix(uMoon, uMoonDark, maria * 0.55);',
          '  col *= 0.92 + 0.16 * wgNoise3(vObj * 9.0) - crater * 0.25;',
          '  float ndl = dot(n, uLight);',
          '  float lit = smoothstep(-0.2, 0.45, ndl);',
          '  vec3 outc = col * (0.16 + 0.95 * lit);',
          '  float rim = pow(1.0 - max(dot(n, normalize(-vViewPos)), 0.0), 3.0);',
          '  outc += uRim * rim * 0.25 * lit;',
          '  gl_FragColor = vec4(outc * uAmt, uAmt);',
          '}'
        ].join('\n'),
        transparent: true
      }));
      var mesh = new THREE.Mesh(g, m);
      skyScene.add(mesh);
      var haloMat = track(new THREE.ShaderMaterial({
        uniforms: { uCol: { value: v3(C.moonGlow) }, uAmt: { value: 1 } },
        vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uCol; uniform float uAmt; varying vec2 vQ; void main() { float d = length(vQ); float a = exp(-d * d * 2.4) * 0.55 * smoothstep(1.0, 0.75, d); gl_FragColor = vec4(uCol * a * uAmt, 1.0); }',
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      var halo = new THREE.Mesh(track(new THREE.PlaneGeometry(2, 2)), haloMat);
      skyScene.add(halo);
      halo.renderOrder = -1;
      return { mesh: mesh, mat: m, halo: halo, haloMat: haloMat };
    }

    /* ------------------------------------------------------------------ land arrival */

    /* A quick half-resolution preview may arrive first; the full field replaces it. */
    var landTex = null, landCoarse = false;
    function setLand(land) {
      if (landTex && (!landCoarse || land.coarse)) return;
      var next = makeLandTextures(land);
      if (landTex) { landTex.sdf.dispose(); landTex.biome.dispose(); }
      landTex = next; landCoarse = !!land.coarse;
      landUniforms.uSdf.value = landTex.sdf;
      landUniforms.uBiome.value = landTex.biome;
    }

    /* ------------------------------------------------------------------ per frame */

    var tmp = new THREE.Vector3(), tmpM = new THREE.Matrix4(), mvRot = new THREE.Matrix3();
    var noiseOrigin = null;

    function update(view, camera, t, dt) {
      var span = view.span;
      landUniforms.uLandReady.value = view.landReady;

      // the key light lives in view space; derive its world direction for nothing else: shaders use view space
      var far = smooth(1800e3, 9000e3, span);

      globe.visible = span > 36e3;
      globeMat.uniforms.uRimAmt.value = smooth(900e3, 5000e3, span);
      globeMat.uniforms.uDetail.value = 1 - smooth(200e3, 1200e3, span);
      landUniforms.uCoastLine.value = 0.35 + 0.65 * smooth(400e3, 3000e3, span);
      landUniforms.uGlintAmt.value = 0.15 + 0.85 * smooth(300e3, 3000e3, span);
      landUniforms.uRelief.value = (1 - smooth(1.2e6, 3.5e6, span)) * smooth(25e3, 90e3, span);
      tmp.copy(landUniforms.uLightView.value).transformDirection(camera.matrixWorld);
      landUniforms.uLightWorld.value.copy(tmp);
      atmo.visible = span > 700e3;
      atmoMat.uniforms.uAmt.value = smooth(700e3, 3500e3, span);
      var me = camera.matrixWorldInverse.elements;
      atmoMat.uniforms.uCenter.value.set(me[12], me[13], me[14]);

      // pools: big soft glows from orbit, true size near the ground, gone once the street lights take over
      pools.mat.uniforms.uScale.value = 1 + 2.6 * far;
      pools.mat.uniforms.uAmt.value = (0.55 + 0.45 * far) * smooth(110e3, 420e3, span) * view.landReady;
      pools.mat.uniforms.uTime.value = t;
      pools.mat.uniforms.uTwinkle.value = view.reducedMotion ? 0 : 1;
      pools.mesh.visible = span > 110e3;

      // highways from above: in under 3,000 km, out as the town's own roads arrive (130 -> 80 km)
      var roadAmt = (1 - smooth(1500e3, 3000e3, span)) * smooth(80e3, 140e3, span) * view.landReady;
      if (!roadLines && roadAmt > 0.001) roadLines = buildRoadLines();
      if (roadLines) { roadLines.lines.visible = roadAmt > 0.001; roadLines.mat.uniforms.uAmt.value = roadAmt * 0.2; }

      // skylines: hidden on the globe, rise 2,200 -> 1,000 km, retract 160 -> 60 km (gone before the street web)
      var rise = (1 - smooth(1000e3, 2200e3, span)) * smooth(60e3, 160e3, span);
      sky.mesh.visible = rise > 0.003;
      sky.mat.uniforms.uRise.value = rise;
      sky.mat.uniforms.uScale.value = Math.pow(geo.clamp(span / 150e3, 1, 16), 0.75);

      // ground patch around the target, in the target's own frame
      var pa = 1 - smooth(450e3, 900e3, span);
      patch.visible = pa > 0.002;
      if (patch.visible) {
        var f = geo.enu(view.lat, view.lon), c = geo.ecef(view.lat, view.lon);
        tmpM.set(
          f.e.x, f.n.x, f.u.x, c.x,
          f.e.y, f.n.y, f.u.y, c.y,
          f.e.z, f.n.z, f.u.z, c.z,
          0, 0, 0, 1
        );
        patchGroup.matrix.copy(tmpM);
        patchGroup.matrixWorldNeedsUpdate = true;
        var L = geo.clamp(span * 2.8, 400, 2600e3);
        patchUniforms.uL.value = L;
        patchUniforms.uUp.value.set(f.u.x, f.u.y, f.u.z);
        patchUniforms.uE.value.set(f.e.x, f.e.y, f.e.z);
        patchUniforms.uN.value.set(f.n.x, f.n.y, f.n.z);
        patchUniforms.uAlpha.value = pa;
        patchUniforms.uSpan.value = span;
        patchUniforms.uSnow.value = NWG.places.snowFor(view.lat, view.lon);
        patchUniforms.uFogNear.value = view.dist * 1.05 + 20;
        patchUniforms.uFogFar.value = view.dist * 4.2 + 200;
        // stable noise coordinates: relative to a 1-degree cell origin, in that origin's frame
        var oLat = Math.round(view.lat), oLon = Math.round(view.lon);
        if (!noiseOrigin || noiseOrigin.lat !== oLat || noiseOrigin.lon !== oLon) {
          var of = geo.enu(oLat, oLon);
          noiseOrigin = { lat: oLat, lon: oLon, c: geo.ecef(oLat, oLon), e: of.e, n: of.n };
        }
        var O = noiseOrigin, dx = c.x - O.c.x, dy = c.y - O.c.y, dz = c.z - O.c.z;
        patchUniforms.uNoiseOff.value.set(dx * O.e.x + dy * O.e.y + dz * O.e.z, dx * O.n.x + dy * O.n.y + dz * O.n.z);
        patchUniforms.uNoiseM.value.set(
          f.e.x * O.e.x + f.e.y * O.e.y + f.e.z * O.e.z, f.n.x * O.e.x + f.n.y * O.e.y + f.n.z * O.e.z,
          f.e.x * O.n.x + f.e.y * O.n.y + f.e.z * O.n.z, f.n.x * O.n.x + f.n.y * O.n.y + f.n.z * O.n.z
        );
      }

      // sky
      skyCam.fov = camera.fov; skyCam.aspect = camera.aspect; skyCam.updateProjectionMatrix();
      var skyAmt = smooth(2500e3, 7000e3, span);
      stars.mat.uniforms.uTime.value = t;
      stars.mat.uniforms.uDpr.value = view.dpr;
      stars.mat.uniforms.uAmt.value = skyAmt;
      stars.mat.uniforms.uTwinkle.value = view.reducedMotion ? 0 : 1;
      // the sky turns with the camera: stars and moon sit at fixed directions in the world, so spinning the
      // globe sweeps them across the view and the Earth can pass in front of the moon
      skyCam.quaternion.copy(camera.quaternion);
      skyCam.updateMatrixWorld(true);
      var aspect = camera.aspect, tanV = Math.tan(camera.fov * geo.D2R / 2);
      var moonR = tanV * 60 * 0.07 / Math.max(1, 1 / aspect);
      bgMat.uniforms.uAspect.value = aspect;
      moon.mesh.position.copy(MOON_DIR).multiplyScalar(60);
      moon.mesh.scale.setScalar(moonR);
      moon.halo.position.copy(MOON_DIR).multiplyScalar(60 + moonR * 1.2);
      moon.halo.quaternion.copy(skyCam.quaternion);
      moon.halo.scale.setScalar(moonR * 3.4);
      moon.mat.uniforms.uAmt.value = skyAmt;
      moon.haloMat.uniforms.uAmt.value = skyAmt;
      moon.mesh.visible = moon.halo.visible = stars.pts.visible = skyAmt > 0.002;
    }

    function dispose() {
      scene.traverse(function (o) { if (o.material && disposables.indexOf(o.material) === -1) disposables.push(o.material); });
      disposables.forEach(function (d) { if (d && d.dispose) d.dispose(); });
      disposables.length = 0;
      if (landTex) { landTex.sdf.dispose(); landTex.biome.dispose(); landTex = null; }
    }

    return {
      scene: scene,
      skyScene: skyScene,
      skyCam: skyCam,
      update: update,
      setLand: setLand,
      setGranted: setGranted,
      landUniforms: landUniforms,
      dispose: dispose,
      track: track
    };
  }

  Earth.v3 = v3;
  Earth.NOISE_GLSL = NOISE_GLSL;
  NWG.Earth = Earth;
})();
