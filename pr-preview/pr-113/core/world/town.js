/* core/world/town.js: cities up close. The golden street-lamp web, blocks and yards, cozy houses with
 * lit windows, trees, farms, and one hand-built house for the kid you are visiting (the doorstep close-up).
 *
 * Each city draws in its own tangent-plane frame (a Group with a float64 matrix, local metres: x east, y north,
 * z up), so positions stay exact down to a 5 m view. The street network is the gaps between the kid treemap's
 * rectangles (places.js): every split leaves a street, the root's splits are the avenues.
 */
(function () {
  'use strict';

  var NWG = window.NoelWorld = window.NoelWorld || {};
  if (NWG.Town) return;
  var geo = NWG.geo, places = NWG.places;

  var TOWN_SPAN = 130e3;        // city layers exist below this view size
  var HOUSE_SPAN = 1250;        // instanced houses below this
  var TREE_SPAN = 650;
  var HERO_SPAN = 420;          // the hand-built house below this
  var REFINE_PX = 46, LOT_PX = 150;
  var MAX_HOUSES = 5200;
  var GAPS = [44, 32, 26, 20, 16, 13, 11, 10, 9];

  function v3(hex) { return NWG.Earth.v3(hex); }

  /* A point given relative to a house's centre (dx east, dy north before turning), turned with the house. */
  var HP = { x: 0, y: 0 };
  function housePt(h, dx, dy) {
    var r = h.rot || 0, c = Math.cos(r), s = Math.sin(r);
    HP.x = h.x + c * dx - s * dy; HP.y = h.y + s * dx + c * dy;
    return HP;
  }

  var LIGHT_GLSL = [
    'uniform vec3 uLightView; uniform vec3 uKey; uniform vec3 uShade; uniform vec3 uFogColor;',
    'uniform float uTwilight; uniform float uFogNear; uniform float uFogFar;',
    'vec3 townLight(vec3 col, vec3 nv) {',
    '  float ndl = dot(nv, uLightView);',
    '  vec3 light = mix(uShade, uKey, clamp(ndl * 0.6 + 0.45, 0.0, 1.0));',
    '  light *= mix(1.0, 0.8, uTwilight);',
    '  light *= mix(vec3(1.0), vec3(0.86, 0.86, 1.04), uTwilight * 0.7);',
    '  return col * light;',
    '}',
    'vec3 townFog(vec3 col, float dist) { return mix(col, uFogColor, smoothstep(uFogNear, uFogFar, dist)); }'
  ].join('\n');

  function Town(opts) {
    var C = opts.colors, scene = opts.scene, reduced = !!opts.reducedMotion;
    var earthU = opts.landUniforms;
    var disposables = [];
    function track(x) { disposables.push(x); return x; }

    var shared = {
      uLightView: earthU.uLightView, uKey: earthU.uKey, uShade: earthU.uShade,
      uFogColor: { value: v3(C.fog) }, uTwilight: { value: 0 }, uFogNear: { value: 1e6 }, uFogFar: { value: 2e6 },
      uTime: { value: 0 }, uSnow: { value: 0 }, uAmt: { value: 1 }
    };
    var palette = {
      walls: [C.wall1, C.wall2, C.wall3, C.wall4, C.wall5, C.wall6].map(v3),
      roofs: [C.roof1, C.roof2, C.roof3, C.roof4].map(v3),
      doors: [C.door1, C.door2, C.door3, C.door4].map(v3)
    };

    /* ------------------------------------------------------------ geometry templates */

    function quadGeo() { // unit square 0..1 in xy
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return g;
    }
    function boxGeo() { // x,y in -0.5..0.5, z in 0..1, with normals
      var b = new THREE.BoxGeometry(1, 1, 1);
      b.translate(0, 0, 0.5);
      return b;
    }
    function roofGeo() { // gable prism: ridge along x, slopes north/south, z from 0 to 1
      var v = [], n = [];
      function tri(a, b, c, nn) { v.push.apply(v, a.concat(b, c)); for (var i = 0; i < 3; i++) n.push.apply(n, nn); }
      var s = Math.SQRT1_2;
      // south slope (normal -y,+z), north slope (+y,+z)
      tri([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0, 1], [0, -s, s]); tri([-0.5, -0.5, 0], [0.5, 0, 1], [-0.5, 0, 1], [0, -s, s]);
      tri([0.5, 0.5, 0], [-0.5, 0.5, 0], [-0.5, 0, 1], [0, s, s]); tri([0.5, 0.5, 0], [-0.5, 0, 1], [0.5, 0, 1], [0, s, s]);
      // gables (west -x, east +x)
      tri([-0.5, 0.5, 0], [-0.5, -0.5, 0], [-0.5, 0, 1], [-1, 0, 0]);
      tri([0.5, -0.5, 0], [0.5, 0.5, 0], [0.5, 0, 1], [1, 0, 0]);
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      return g;
    }
    function firGeo() { // trunk + three stacked cones, aPart: 0 trunk, 1 foliage; height 1
      var pos = [], nor = [], part = [];
      function cone(r, z0, z1, seg, p) {
        for (var i = 0; i < seg; i++) {
          var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
          var x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
          pos.push(x0, y0, z0, x1, y1, z0, 0, 0, z1);
          var am = (a0 + a1) / 2, sl = r / (z1 - z0), nl = Math.sqrt(1 + sl * sl);
          var nx = Math.cos(am) / nl, ny = Math.sin(am) / nl, nz = sl / nl;
          nor.push(Math.cos(a0) / nl, Math.sin(a0) / nl, nz, Math.cos(a1) / nl, Math.sin(a1) / nl, nz, nx, ny, nz);
          part.push(p, p, p);
        }
      }
      function cyl(r, z0, z1, seg) {
        for (var i = 0; i < seg; i++) {
          var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
          var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
          pos.push(c0 * r, s0 * r, z0, c1 * r, s1 * r, z0, c1 * r, s1 * r, z1, c0 * r, s0 * r, z0, c1 * r, s1 * r, z1, c0 * r, s0 * r, z1);
          nor.push(c0, s0, 0, c1, s1, 0, c1, s1, 0, c0, s0, 0, c1, s1, 0, c0, s0, 0);
          part.push(0, 0, 0, 0, 0, 0);
        }
      }
      cyl(0.05, 0, 0.22, 5);
      cone(0.36, 0.14, 0.62, 7, 1); cone(0.29, 0.38, 0.84, 7, 1); cone(0.2, 0.6, 1.0, 7, 1);
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
      return g;
    }

    var QUAD = track(quadGeo()), BOX = track(boxGeo()), ROOF = track(roofGeo()), FIR = track(firGeo());

    /* ------------------------------------------------------------ materials (per city: they carry the city frame) */

    function cityUniforms(frame) {
      return {
        uCityUp: { value: new THREE.Vector3(frame.u.x, frame.u.y, frame.u.z) },
        uCityE: { value: new THREE.Vector3(frame.e.x, frame.e.y, frame.e.z) },
        uCityN: { value: new THREE.Vector3(frame.n.x, frame.n.y, frame.n.z) }
      };
    }

    var LANDMASK_GLSL = [
      'uniform sampler2D uSdf; uniform vec3 uCityUp; uniform vec3 uCityE; uniform vec3 uCityN;',
      'vec2 globeUV(vec2 p) {',
      '  vec3 n = normalize(uCityUp + (uCityE * p.x + uCityN * p.y) / 6371000.0);',
      '  return vec2(atan(n.x, n.z) * 0.15915494 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) * 0.31830989);',
      '}',
      'float landHere(vec2 p) { return texture2D(uSdf, globeUV(p)).r; }'
    ].join('\n');

    /* flat ground pieces: city base, blocks, yards, paths (kind in aInfo.x) */
    function groundMaterial(cu, aptZone) {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({
          uSdf: earthU.uSdf, uBiome: earthU.uBiome,
          uDeepSage: earthU.uDeepSage, uOchre: earthU.uOchre, uTerra: earthU.uTerra, uTundra: earthU.uTundra, uIce: earthU.uIce,
          uAsphalt: { value: v3(C.asphalt) }, uYard: { value: v3(C.yard) }, uYard2: { value: v3(C.yard2) },
          uPath: { value: v3(C.path) }, uSnowYard: { value: v3(C.snowYard) }, uWin: { value: v3(C.window) }, uSnowCol: { value: v3(C.snow) },
          uRoofs: { value: palette.roofs },
          uAptRoof1: { value: v3(C.roof2) }, uAptRoof2: { value: v3(C.wall4) }, uAptZone: { value: aptZone || new THREE.Vector4(0, 0, 1, 2) },
          uLotMode: { value: 0 }, uSpan: { value: 1e4 }, uMask: { value: 1 }
        }, shared, cu),
        vertexShader: [
          'attribute vec4 aRect; attribute vec4 aInfo; attribute vec4 aQa; attribute vec4 aQb;',
          'varying vec2 vP; varying vec4 vInfo; varying vec3 vViewPos; varying vec2 vUV; varying vec2 vL;',
          'void main() {',
          '  vec2 p = mix(aRect.xy, aRect.zw, position.xy); vL = p;',
          /* a bent piece of a city: its four corners in display metres (aRect stays the straight layout rect) */
          '  if (abs(aQa.x) + abs(aQa.y) + abs(aQa.z) + abs(aQb.x) + abs(aQb.y) + abs(aQb.z) > 0.0) {',
          '    p = mix(mix(aQa.xy, aQa.zw, position.x), mix(aQb.zw, aQb.xy, position.x), position.y);',
          '  } else if (aInfo.y != 0.0) { vec2 c = (aRect.xy + aRect.zw) * 0.5; vec2 d = p - c; float cr = cos(aInfo.y), sr = sin(aInfo.y); p = c + vec2(cr * d.x - sr * d.y, sr * d.x + cr * d.y); }',
          '  vP = p; vInfo = aInfo; vUV = position.xy * (aRect.zw - aRect.xy);',
          '  vec4 mv = modelViewMatrix * vec4(p, 0.0, 1.0);',
          '  vViewPos = mv.xyz;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D uBiome; uniform vec3 uDeepSage; uniform vec3 uOchre; uniform vec3 uTerra; uniform vec3 uTundra; uniform vec3 uIce;',
          'uniform vec3 uSnowYard; uniform vec3 uAsphalt; uniform vec3 uYard; uniform vec3 uYard2; uniform vec3 uPath; uniform vec3 uWin; uniform vec3 uSnowCol;',
          'uniform vec3 uRoofs[4]; uniform vec3 uAptRoof1; uniform vec3 uAptRoof2; uniform vec4 uAptZone;',
          'uniform float uSpan; uniform float uSnow; uniform float uAmt; uniform float uTime; uniform float uMask;',
          LANDMASK_GLSL, LIGHT_GLSL, NWG.Earth.NOISE_GLSL,
          'varying vec2 vP; varying vec4 vInfo; varying vec3 vViewPos; varying vec2 vUV; varying vec2 vL;',
          'vec3 biomeYard(vec2 uv, vec3 base) {',
          '  vec4 b = texture2D(uBiome, uv);',
          '  vec3 c = mix(base, uDeepSage, b.b * 0.85);',
          '  c = mix(c, uOchre, b.r * 0.82);',
          '  c = mix(c, uTerra, b.g * 0.5);',
          '  c = mix(c, uTundra, smoothstep(0.0, 0.5, b.a));',
          '  c = mix(c, uIce, smoothstep(0.5, 1.0, b.a));',
          '  return c;',
          '}',
          'vec3 pickRoof(float h) {',
          '  return h < 0.25 ? uRoofs[0] : (h < 0.5 ? uRoofs[1] : (h < 0.75 ? uRoofs[2] : uRoofs[3]));',
          '}',
          'void main() {',
          '  vec2 uvG = globeUV(vP);',
          '  if (uMask > 0.5 && texture2D(uSdf, uvG).r < 0.05) discard;',
          '  vec3 nv = normalize((viewMatrix * vec4(uCityUp, 0.0)).xyz);',
          '  float kind = vInfo.x; vec3 col;',
          '  if (kind < 0.5) {', // asphalt under a block (its streets)
          '    col = uAsphalt * (0.9 + 0.1 * wgNoise2(vP / 7.0));',
          '  } else if (kind < 1.5) {', // a block seen from afar: suburban houses vs downtown apartment towers
          '    vec2 cell = vL / vec2(24.0, 30.0); vec2 id = floor(cell); vec2 f = fract(cell);',
          '    float px = fwidth(cell.x);',
          '    float h = wgHash2(id + vInfo.z * 13.0);',
          '    float h2 = wgHash2(id * 1.7 + 7.1);',
          '    float core = clamp(1.0 - length(vL - uAptZone.xy) / max(uAptZone.z, 1.0), 0.0, 1.0);',
          '    float isApt = step(uAptZone.w, core);',
          '    float far = smoothstep(0.25, 0.6, px);',
          '    if (isApt > 0.5) {', // downtown apartment blocks: dense flat rooftops, paved lots, warm window bands
          '      float bldg = step(0.08, f.x) * step(f.x, 0.92) * step(0.10, f.y) * step(f.y, 0.90);',
          '      float inner = step(0.15, f.x) * step(f.x, 0.85) * step(0.17, f.y) * step(f.y, 0.83);',
          '      float rim = bldg * (1.0 - inner);',
          '      float mech = step(0.24, f.x) * step(f.x, 0.50) * step(0.54, f.y) * step(f.y, 0.76) * step(0.35, h2);',
          '      vec3 plaza = uAsphalt * (1.12 + 0.1 * h2);',
          '      vec3 roofC = mix(uAptRoof1 * 0.72, uAptRoof2 * 0.78, h);',
          '      roofC = mix(roofC, roofC * 1.25, rim);',
          '      roofC = mix(roofC, uPath * 0.65, mech);',
          '      vec3 detail = mix(plaza, roofC, bldg);',
          '      float wx = step(0.25, fract(f.x * 5.0)) * step(0.12, f.x) * step(f.x, 0.88);',
          '      float edgeLit = bldg * (step(f.y, 0.19) + step(0.81, f.y)) * wx * step(0.32, wgHash2(id * 3.1 + floor(f.x * 5.0)));',
          '      vec3 avg = mix(plaza, roofC, 0.72);',
          '      col = mix(detail, avg, far);',
          '      col = townLight(col, nv);',
          '      col += uWin * edgeLit * (1.0 - far) * 0.85 + uWin * far * 0.11 * max(vInfo.w, 0.35);',
          '      col = mix(col, uSnowCol * 0.58, uSnow * 0.42 * bldg);',
          '    } else {', // suburban house blocks: biome-matched yards with dark asphalt lot gaps & matching roof colors
          '      float inLot = step(0.07, f.x) * step(f.x, 0.93) * step(0.09, f.y) * step(f.y, 0.91);',
          '      float showRoof = smoothstep(1050.0, 1300.0, uSpan);',
          '      float roof = step(0.26, f.x) * step(f.x, 0.74) * step(0.30, f.y) * step(f.y, 0.68) * showRoof;',
          '      vec3 yard = biomeYard(uvG, mix(uYard, uYard2, wgHash2(id * 0.7)));',
          '      yard = mix(yard, uSnowYard, uSnow * 0.85);',
          '      vec3 roofC = mix(pickRoof(h), uSnowCol * 0.75, uSnow * 0.55);',
          '      vec3 lotCol = mix(yard, roofC, roof);',
          '      vec3 streetC = uAsphalt * (0.92 + 0.08 * h2);',
          '      vec3 detail = mix(streetC, lotCol, inLot);',
          '      float lit = step(0.55, h) * step(0.42, f.x) * step(f.x, 0.58) * step(0.25, f.y) * step(f.y, 0.34) * showRoof;',
          '      vec3 avg = mix(streetC, mix(yard, roofC, 0.28 * showRoof), 0.72);',
          '      col = mix(detail, avg, far);',
          '      col = townLight(col, nv);',
          '      col += uWin * lit * (1.0 - far) * 0.85 + uWin * far * 0.06 * vInfo.w;',
          '    }',
          '    gl_FragColor = vec4(townFog(col, length(vViewPos)), uAmt);',
          '    return;',
          '  } else if (kind < 2.5) {', // a yard (lot mode)
          '    float g1 = wgNoise2(vP / 3.0) * 0.6 + wgNoise2(vP / 0.9) * 0.4;',
          '    col = biomeYard(uvG, mix(uYard, uYard2, g1));',
          '    col = mix(col, uSnowYard, uSnow * 0.85);',
          '  } else {', // a garden path / driveway
          '    col = uPath * (0.85 + 0.15 * wgNoise2(vP / 0.6));',
          '    col = mix(col, uSnowCol * 0.8, uSnow * 0.4);',
          '  }',
          '  col = townLight(col, nv);',
          '  gl_FragColor = vec4(townFog(col, length(vViewPos)), uAmt);',
          '}'
        ].join('\n'),
        transparent: true, depthTest: false, depthWrite: false
      });
    }

    /* golden lamp glows: points with size by distance */
    function lampMaterial(cu) {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({ uSdf: earthU.uSdf, uLamp: { value: v3(C.lamp) }, uDpr: { value: 1 }, uFocal: { value: 800 }, uMin: { value: 1.4 } }, shared, cu),
        vertexShader: [
          'attribute vec2 aInfo;',
          'uniform float uDpr; uniform float uFocal; uniform float uMin; uniform float uTime;',
          'varying float vB; varying float vFog;',
          'uniform float uFogNear; uniform float uFogFar;',
          'void main() {',
          '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
          '  float d = -mv.z;',
          '  float s = aInfo.x * uFocal / max(d, 1.0);',
          '  gl_PointSize = clamp(s, uMin, 46.0) * uDpr;',
          '  vB = aInfo.y * clamp(s / uMin, 0.35, 1.0);',
          '  vFog = smoothstep(uFogNear, uFogFar, d);',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uLamp; uniform float uAmt;',
          'varying float vB; varying float vFog;',
          'void main() {',
          '  vec2 q = gl_PointCoord - 0.5; float d2 = dot(q, q) * 4.0;',
          '  if (d2 > 1.0) discard;',
          '  float a = exp(-d2 * 5.0) + exp(-d2 * 26.0) * 0.8;',
          '  gl_FragColor = vec4(uLamp * a * vB * uAmt * (1.0 - vFog * 0.75), 1.0);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      });
    }

    /* warm pools of lamplight on the ground (additive decals) */
    function poolMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({ uLamp: { value: v3(C.lamp) } }, shared),
        vertexShader: [
          'attribute vec4 aRect; attribute vec4 aInfo;',
          'varying vec2 vQ; varying float vB; varying vec3 vViewPos;',
          'void main() {',
          '  vec2 p = mix(aRect.xy, aRect.zw, position.xy);',
          '  vQ = position.xy * 2.0 - 1.0; vB = aInfo.x;',
          '  vec4 mv = modelViewMatrix * vec4(p, 0.05, 1.0); vViewPos = mv.xyz;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uLamp; uniform float uAmt; uniform float uFogNear; uniform float uFogFar;',
          'varying vec2 vQ; varying float vB; varying vec3 vViewPos;',
          'void main() {',
          '  float d2 = dot(vQ, vQ); if (d2 > 1.0) discard;',
          '  float a = (exp(-d2 * 3.2) - 0.04) * vB * uAmt * (1.0 - smoothstep(uFogNear, uFogFar, length(vViewPos)));',
          '  gl_FragColor = vec4(uLamp * a * 0.42, 1.0);',
          '}'
        ].join('\n'),
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending
      });
    }
    var sharedPoolMat = track(poolMaterial());

    /* house walls: procedural windows, door and trim */
    var HOUSE_VS = [
      'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute float aR;',
      'varying vec3 vNV; varying vec3 vObjN; varying vec2 vFace; varying vec3 vViewPos; varying vec4 vB; varying vec4 vC; varying float vFaceW; varying float vDoorU;',
      'void main() {',
      '  vec3 p = position; vec3 n = normal;',
      '  float cr = cos(aR), sr = sin(aR); vec2 q = vec2(p.x * aA.z, p.y * aA.w);',
      '  vec3 local = vec3(aA.x + cr * q.x - sr * q.y, aA.y + sr * q.x + cr * q.y, p.z * aB.x);',
      '  vObjN = n;',
      '  vFace = abs(n.y) > 0.5 ? vec2(p.x * aA.z * sign(-n.y), local.z) : vec2(p.y * aA.w * sign(n.x), local.z);',
      '  vFaceW = abs(n.y) > 0.5 ? aA.z : aA.w;',
      '  vDoorU = aB.z;',
      '  vB = aB; vC = aC;',
      '  vNV = normalize(normalMatrix * vec3(cr * n.x - sr * n.y, sr * n.x + cr * n.y, n.z));',
      '  vec4 mv = modelViewMatrix * vec4(local, 1.0);',
      '  vViewPos = mv.xyz;',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n');

    function houseMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({
          uWalls: { value: palette.walls }, uDoors: { value: palette.doors }, uWin: { value: v3(C.window) },
          uTrim: { value: v3(C.trim) }, uGlass: { value: v3(C.roof3) }
        }, shared),
        vertexShader: HOUSE_VS,
        fragmentShader: [
          'uniform vec3 uWalls[6]; uniform vec3 uDoors[4]; uniform vec3 uWin; uniform vec3 uTrim; uniform vec3 uGlass;',
          'uniform float uAmt;',
          LIGHT_GLSL, NWG.Earth.NOISE_GLSL,
          'varying vec3 vNV; varying vec3 vObjN; varying vec2 vFace; varying vec3 vViewPos; varying vec4 vB; varying vec4 vC; varying float vFaceW; varying float vDoorU;',
          'void main() {',
          '  int wi = int(vC.x + 0.5); vec3 wall = uWalls[0];',
          '  for (int i = 0; i < 6; i++) { if (i == wi) wall = uWalls[i]; }',
          '  vec3 col = townLight(wall * (0.93 + 0.07 * wgNoise2(vFace * 1.7)), normalize(vNV));',
          '  if (abs(vObjN.z) < 0.5) {',
          '    float u = vFace.x, v = vFace.y;',
          '    bool front = vObjN.y < -0.5;',
          '    float floorH = 2.9; float fl = floor(v / floorH); float fv = v - fl * floorH;',
          '    float nWin = max(1.0, floor((vFaceW - 0.8) / 2.7));',
          '    float spacing = vFaceW / nWin;',
          '    float wi2 = floor((u + vFaceW * 0.5) / spacing);',
          '    float cu = -vFaceW * 0.5 + spacing * (wi2 + 0.5);',
          '    float du = u - cu;',
          '    bool doorHere = front && fl < 0.5 && abs(u - vDoorU) < 1.15;',
          '    float isWin = (abs(du) < 0.56 && fv > 0.92 && fv < 2.18 && v < vB.x - 0.25 && !doorHere) ? 1.0 : 0.0;',
          '    float frame = (abs(du) < 0.66 && fv > 0.82 && fv < 2.28 && v < vB.x - 0.15 && !doorHere) ? 1.0 : 0.0;',
          '    float lit = step(0.3, fract(sin(dot(vec3(wi2, fl, vObjN.x * 3.0 + vObjN.y * 7.0) + vB.w * 17.0, vec3(12.9898, 78.233, 37.719))) * 43758.5453));',
          '    col = mix(col, townLight(uTrim, normalize(vNV)), frame * (1.0 - isWin));',
          '    vec3 glass = townLight(uGlass * 0.7, normalize(vNV));',
          '    vec3 glow = uWin * (0.75 + 0.35 * smoothstep(2.2, 0.9, fv)) * (0.92 + 0.08 * sin(vB.w * 50.0));',
          '    col = mix(col, mix(glass, glow, lit), isWin);',
          '    if (front && fl < 0.5) {',
          '      float dd = abs(u - vDoorU);',
          '      if (dd < 0.62 && v < 2.25) col = townLight(uTrim, normalize(vNV));',
          '      if (dd < 0.5 && v < 2.12) {',
          '        int di = int(vC.y + 0.5); vec3 door = uDoors[0];',
          '        for (int i = 0; i < 4; i++) { if (i == di) door = uDoors[i]; }',
          '        col = townLight(door, normalize(vNV));',
          '        if (v > 1.55 && v < 1.95 && dd < 0.32) col = mix(col, uWin, 0.65);', // door window
          '      }',
          '    }',
          '    col *= 0.86 + 0.14 * smoothstep(0.0, 0.5, v);',
          '  }',
          '  gl_FragColor = vec4(townFog(col, length(vViewPos)), uAmt);',
          '}'
        ].join('\n'),
        transparent: true
      });
    }

    function roofMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({
          uRoofs: { value: palette.roofs }, uSnowCol: { value: v3(C.snow) },
          uBulbs: { value: [v3(C.bulb1), v3(C.bulb2), v3(C.bulb3)] }, uSpan: { value: 1000 }
        }, shared),
        vertexShader: [
          'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute float aR;',
          'varying vec3 vNV; varying vec3 vObjN; varying vec3 vLocal; varying vec3 vViewPos; varying vec4 vB; varying vec4 vC; varying vec3 vP;',
          'void main() {',
          '  vec3 p = position;',
          '  vec3 n = normal; float cr = cos(aR), sr = sin(aR); vec2 q = vec2(p.x * aA.z * 1.08, p.y * aA.w * 1.16);',
          '  vec3 local = vec3(aA.x + cr * q.x - sr * q.y, aA.y + sr * q.x + cr * q.y, aB.x + p.z * aB.y);',
          '  vObjN = normal; vLocal = local; vB = aB; vC = aC; vP = p * vec3(aA.z * 1.08, aA.w * 1.16, aB.y);',
          '  vNV = normalize(normalMatrix * vec3(cr * n.x - sr * n.y, sr * n.x + cr * n.y, n.z));',
          '  vec4 mv = modelViewMatrix * vec4(local, 1.0);',
          '  vViewPos = mv.xyz;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uRoofs[4]; uniform vec3 uSnowCol; uniform vec3 uBulbs[3]; uniform float uSpan; uniform float uAmt; uniform float uTime;',
          LIGHT_GLSL, NWG.Earth.NOISE_GLSL,
          'varying vec3 vNV; varying vec3 vObjN; varying vec3 vLocal; varying vec3 vViewPos; varying vec4 vB; varying vec4 vC; varying vec3 vP;',
          'void main() {',
          '  int ri = int(vC.z + 0.5); vec3 roof = uRoofs[0];',
          '  for (int i = 0; i < 4; i++) { if (i == ri) roof = uRoofs[i]; }',
          '  float shingle = 0.9 + 0.1 * step(0.5, fract(vP.z * 3.2 + step(0.5, fract(vP.x * 1.1)) * 0.5));',
          '  vec3 col = roof * shingle;',
          '  float snow = vC.w * smoothstep(0.2, 0.6, vObjN.z) * (0.85 + 0.15 * wgNoise2(vP.xy * 2.0));',
          '  col = mix(col, uSnowCol, snow);',
          '  col = townLight(col, normalize(vNV));',
          /* string lights along both eaves on some houses */
          '  if (fract(vB.w * 7.31) < 0.42 && abs(vObjN.z) > 0.1) {',
          '    float along = vP.x / 0.46; float k = floor(along); float f = fract(along) - 0.5;',
          '    float h = vP.z;',
          '    float bulb = smoothstep(0.24, 0.05, length(vec2(f * 0.46, (h - 0.12) * 1.0)));',
          '    int bi = int(mod(k, 3.0)); vec3 bc = uBulbs[0]; if (bi == 1) bc = uBulbs[1]; if (bi == 2) bc = uBulbs[2];',
          '    float tw = 0.75 + 0.25 * sin(uTime * 2.0 + k * 1.7);',
          '    col = mix(col, bc * 1.35 * tw, bulb * smoothstep(900.0, 120.0, uSpan));',
          '  }',
          '  gl_FragColor = vec4(townFog(col, length(vViewPos)), uAmt);',
          '}'
        ].join('\n'),
        transparent: true
      });
    }

    function chimneyMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({ uCol: { value: v3(C.wall5) }, uSnowCol: { value: v3(C.snow) } }, shared),
        vertexShader: [
          'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute float aR;',
          'varying vec3 vNV; varying vec3 vViewPos; varying float vTop; varying float vSnow;',
          'void main() {',
          '  vec3 p = position;',
          '  float on = step(abs(aB.z), 100.0);',
          '  vec3 n = normal; float cr = cos(aR), sr = sin(aR); vec2 q = vec2(aB.z + p.x * 0.7 * on, aA.w * 0.12 + p.y * 0.7 * on);',
          '  vec3 local = vec3(aA.x + cr * q.x - sr * q.y, aA.y + sr * q.x + cr * q.y, aB.x + p.z * (aB.y + 1.1) * on);',
          '  vTop = step(0.5, normal.z); vSnow = aC.w;',
          '  vNV = normalize(normalMatrix * vec3(cr * n.x - sr * n.y, sr * n.x + cr * n.y, n.z));',
          '  vec4 mv = modelViewMatrix * vec4(local, 1.0); vViewPos = mv.xyz;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uCol; uniform vec3 uSnowCol; uniform float uAmt;',
          LIGHT_GLSL,
          'varying vec3 vNV; varying vec3 vViewPos; varying float vTop; varying float vSnow;',
          'void main() { vec3 c = mix(uCol * 0.8, uSnowCol, vTop * vSnow); gl_FragColor = vec4(townFog(townLight(c, normalize(vNV)), length(vViewPos)), uAmt); }'
        ].join('\n'),
        transparent: true
      });
    }

    function treeMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({ uLeaf: { value: v3(C.leaf) }, uLeaf2: { value: v3(C.leaf2) }, uTrunk: { value: v3(C.trunk) }, uSnowCol: { value: v3(C.snow) }, uBulbs: { value: [v3(C.bulb1), v3(C.bulb2), v3(C.bulb3)] } }, shared),
        vertexShader: [
          'attribute vec4 aT; attribute float aPart;',
          'varying vec3 vNV; varying vec3 vViewPos; varying float vPart; varying float vSeed; varying vec3 vP; varying float vUp;',
          'void main() {',
          '  vec3 p = position * vec3(aT.z, aT.z, aT.z);',
          '  vec3 local = vec3(aT.x + p.x, aT.y + p.y, p.z);',
          '  vPart = aPart; vSeed = aT.w; vP = position; vUp = normal.z;',
          '  vNV = normalize(normalMatrix * normal);',
          '  vec4 mv = modelViewMatrix * vec4(local, 1.0); vViewPos = mv.xyz;',
          '  gl_Position = projectionMatrix * mv;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uLeaf; uniform vec3 uLeaf2; uniform vec3 uTrunk; uniform vec3 uSnowCol; uniform vec3 uBulbs[3]; uniform float uAmt; uniform float uTime; uniform float uSnow;',
          LIGHT_GLSL,
          'varying vec3 vNV; varying vec3 vViewPos; varying float vPart; varying float vSeed; varying vec3 vP; varying float vUp;',
          'void main() {',
          '  vec3 c = vPart < 0.5 ? uTrunk : mix(uLeaf, uLeaf2, fract(vSeed * 3.7));',
          '  c = mix(c, uSnowCol, uSnow * vPart * smoothstep(0.5, 0.75, vUp) * 0.85);',
          '  c = townLight(c, normalize(vNV));',
          '  if (vPart > 0.5 && fract(vSeed * 5.3) < 0.3) {', // a few trees wear lights
          '    float a = atan(vP.y, vP.x); float k = floor((a + 3.1416) / 0.7 + vP.z * 9.0);',
          '    vec2 cell = vec2(fract((a + 3.1416) / 0.7 + vP.z * 9.0) - 0.5, fract(vP.z * 9.0) - 0.5);',
          '    float b = smoothstep(0.2, 0.05, length(cell));',
          '    int bi = int(mod(k, 3.0)); vec3 bc = uBulbs[0]; if (bi == 1) bc = uBulbs[1]; if (bi == 2) bc = uBulbs[2];',
          '    c = mix(c, bc * (0.8 + 0.2 * sin(uTime * 2.4 + k)), b * 0.9);',
          '  }',
          '  gl_FragColor = vec4(townFog(c, length(vViewPos)), uAmt);',
          '}'
        ].join('\n'),
        transparent: true
      });
    }

    /* the lit-colour material for the hand-built house */
    function litMaterial(hex, emissive) {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({ uCol: { value: v3(hex) }, uEmit: { value: emissive ? 1 : 0 } }, shared),
        vertexShader: 'varying vec3 vNV; varying vec3 vViewPos; void main() { vNV = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vViewPos = mv.xyz; gl_Position = projectionMatrix * mv; }',
        fragmentShader: [
          'uniform vec3 uCol; uniform float uEmit; uniform float uAmt;',
          LIGHT_GLSL,
          'varying vec3 vNV; varying vec3 vViewPos;',
          'void main() { vec3 c = uEmit > 0.5 ? uCol : townLight(uCol, normalize(vNV)); gl_FragColor = vec4(townFog(c, length(vViewPos)), uAmt); }'
        ].join('\n'),
        transparent: true
      });
    }

    /* ------------------------------------------------------------ buffers that grow */

    /* A mesh whose per-instance (or per-point) buffers grow on demand. Growing builds a fresh geometry:
     * Three.js caps an instanced geometry's drawable count at the size its buffers had when first drawn. */
    function growable(geoTemplate, attrs, material, order, points) {
      function fresh() {
        var ng = points ? new THREE.BufferGeometry() : new THREE.InstancedBufferGeometry();
        if (!points) { // own copies: disposing a geometry frees its buffers, so they must not be shared
          if (geoTemplate.index) ng.index = geoTemplate.index.clone();
          Object.keys(geoTemplate.attributes).forEach(function (k) { ng.setAttribute(k, geoTemplate.attributes[k].clone()); });
        }
        return ng;
      }
      var g = fresh();
      var cap = 0, arrays = {};
      var mesh = points ? new THREE.Points(g, material) : new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      var handle = { mesh: mesh, geo: g };
      function ensure(n) {
        if (n <= cap) return;
        var old = cap ? g : null;
        cap = Math.max(64, Math.ceil(n * 1.5));
        if (old) { g = fresh(); mesh.geometry = g; handle.geo = g; }
        Object.keys(attrs).forEach(function (k) {
          var size = attrs[k], prev = arrays[k];
          arrays[k] = new Float32Array(cap * size);
          if (prev) arrays[k].set(prev.subarray(0, Math.min(prev.length, arrays[k].length)));
          var attr = points ? new THREE.BufferAttribute(arrays[k], size) : new THREE.InstancedBufferAttribute(arrays[k], size);
          attr.setUsage(THREE.DynamicDrawUsage);
          g.setAttribute(k, attr);
        });
        if (old) old.dispose();
      }
      function commit(n) {
        // upload only the part in use (the buffers keep room to grow, often far past n)
        Object.keys(attrs).forEach(function (k) {
          var a = g.getAttribute(k);
          a.clearUpdateRanges();
          if (n > 0) a.addUpdateRange(0, n * attrs[k]);
          a.needsUpdate = true;
        });
        if (points) g.setDrawRange(0, n); else g.instanceCount = n;
        mesh.visible = n > 0;
      }
      ensure(64);
      handle.ensure = ensure;
      handle.arrays = function () { return arrays; };
      handle.commit = commit;
      handle.dispose = function () { g.dispose(); };
      return handle;
    }

    /* ------------------------------------------------------------ city layers */

    var layers = new Map();
    var M = new Float64Array(16), camPos = { x: 0, y: 0, z: 0 }, focal = 800, Wpx = 1, Hpx = 1;
    var WP = { x: 0, y: 0, z: 0 };

    function screenOf(x, y, z, out) {
      var cw = M[3] * x + M[7] * y + M[11] * z + M[15];
      if (cw <= 1e-6) { out.ok = false; return out; }
      out.x = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / cw * 0.5 + 0.5) * Wpx;
      out.y = (0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / cw * 0.5) * Hpx;
      out.ok = true;
      return out;
    }
    var SP = { x: 0, y: 0, ok: false };

    function makeLayer(city) {
      var fr = city.frame;
      var group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.set(fr.e.x, fr.n.x, fr.u.x, fr.c.x, fr.e.y, fr.n.y, fr.u.y, fr.c.y, fr.e.z, fr.n.z, fr.u.z, fr.c.z, 0, 0, 0, 1);
      group.matrixWorldNeedsUpdate = true;
      var cu = cityUniforms(fr);
      var wp = city.wp || { cx: 0, cy: 0, h: 1 };
      var aptLine = city.kids >= 25000 ? 0.8 - 0.32 * Math.min(1, Math.sqrt(city.kids / 250000)) : 2.0;
      var gm = groundMaterial(cu, new THREE.Vector4(wp.cx, wp.cy, wp.h, aptLine)), lm = lampMaterial(cu);
      var L = {
        city: city, group: group, gm: gm, lm: lm, lastUsed: 0,
        ground: growable(QUAD, { aRect: 4, aInfo: 4, aQa: 4, aQb: 4 }, gm, 4),
        lamps: growable(null, { position: 3, aInfo: 2 }, lm, 9, true),
        houses: growable(BOX, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedHouseMat, 8),
        roofs: growable(ROOF, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedRoofMat, 8),
        chimneys: growable(BOX, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedChimneyMat, 8),
        trees: growable(FIR, { aT: 4 }, sharedTreeMat, 8),
        porch: growable(null, { position: 3, aInfo: 2 }, lm, 10, true),
        pools: growable(QUAD, { aRect: 4, aInfo: 4 }, sharedPoolMat, 5),
        houseSig: '',
        bent: new Map(), bentPiece: 0, built: null, hardKey: ''
      };
      [L.ground, L.lamps, L.houses, L.roofs, L.chimneys, L.trees, L.porch, L.pools].forEach(function (b) { group.add(b.mesh); });
      scene.add(group);
      return L;
    }

    function disposeLayer(L) {
      scene.remove(L.group);
      [L.ground, L.lamps, L.houses, L.roofs, L.chimneys, L.trees, L.porch, L.pools].forEach(function (b) { b.dispose(); });
      L.gm.dispose(); L.lm.dispose();
    }

    var sharedHouseMat = track(houseMaterial());
    var sharedRoofMat = track(roofMaterial());
    var sharedChimneyMat = track(chimneyMaterial());
    var sharedTreeMat = track(treeMaterial());

    /* walk the city tree: blocks to draw, streets to light, house blocks to fill */
    var out = { blocks: [], cuts: [], leafParents: [], budget: 0 };

    var VB = {}, CV = {}, BUILD_PAD = 0.3, B0 = { x: 0, y: 0 }, B1 = { x: 0, y: 0 }, B2 = { x: 0, y: 0 };
    function overlaps(n, vb) { return !(n.x1 < vb.x0 || n.x0 > vb.x1 || n.y1 < vb.y0 || n.y0 > vb.y1); }

    /* screen radius of a node, measured from its nearest point to the camera */
    function nodePx(n, vb) {
      var nx = vb.cx < n.x0 ? n.x0 : (vb.cx > n.x1 ? n.x1 : vb.cx);
      var ny = vb.cy < n.y0 ? n.y0 : (vb.cy > n.y1 ? n.y1 : vb.cy);
      var dx = nx - vb.cx, dy = ny - vb.cy;
      return n.radius * focal / Math.max(1, Math.sqrt(dx * dx + dy * dy + vb.cz * vb.cz));
    }

    function walk(node, vb, view) {
      if (!overlaps(node, vb)) return;
      var rpx = nodePx(node, vb);
      if (node.count <= places.LEAF_MAX) {
        out.blocks.push([node, rpx > LOT_PX ? 2 : 1]);
        if (view.span < HOUSE_SPAN) out.leafParents.push(node);
        return;
      }
      if (rpx > REFINE_PX) {
        var known = places.cached(node);
        if (known || out.budget > 0) {
          if (!known) out.budget--;
          var kids = places.children(node);
          out.cuts.push(node);
          for (var i = 0; i < kids.length; i++) walk(kids[i], vb, view);
          return;
        }
      }
      out.blocks.push([node, 1]);
    }

    function updateLayer(L, view, t) {
      var city = L.city;
      out.blocks.length = 0; out.cuts.length = 0; out.leafParents.length = 0; out.budget = 90;
      var vb = places.viewInLayout(city, view, VB);   // the walk happens in layout metres (before the bend)
      // build a margin past the screen edge, so small pans and zooms reuse this build (see update)
      var padX = (vb.x1 - vb.x0) * BUILD_PAD, padY = (vb.y1 - vb.y0) * BUILD_PAD;
      vb.x0 -= padX; vb.x1 += padX; vb.y0 -= padY; vb.y1 += padY;
      L.built = { x0: vb.x0, y0: vb.y0, x1: vb.x1, y1: vb.y1, span: view.span, hard: L.hardKey };
      walk(places.rootOf(city), vb, view);
      // bend pieces ~20px on screen, snapped to powers of two so a block's bent grid can be reused while zooming.
      // Diving in, the pieces may grow to ~40px before the size steps down, so a dive re-bends every block half as
      // often (each re-bend of a whole city view was one of the dive's stutters on a slow laptop); climbing out
      // steps as before, so newly seen blocks never get extra-fine pieces.
      var want = Math.log(geo.clamp(view.span / Math.min(Wpx, Hpx) * 20, 12, 400)) / Math.LN2;
      var drift = L.bentPiece ? want - Math.log(L.bentPiece) / Math.LN2 : 9;
      var piece = drift >= -1 && drift <= 0.5 ? L.bentPiece : Math.pow(2, Math.round(want));
      if (L.bentPiece !== piece || L.bent.size > 6000) { L.bent.clear(); L.bentPiece = piece; }
      L.pending = out.budget <= 0;

      /* ground: asphalt under every block (covering its half of the streets), then the block or its yards */
      var nGround = 0, blocks = out.blocks;
      var lotMode = 0, nCuts = 0;
      blocks.forEach(function (b) { if (b[1] === 2) lotMode++; });
      out.cuts.forEach(function (c) { nCuts += (c.cuts || []).length; });
      var estimate = blocks.length * 2 + lotMode * 130 + nCuts;
      L.ground.ensure(estimate);
      var A = L.ground.arrays(), R = A.aRect, I = A.aInfo, QA = A.aQa, QB = A.aQb;
      function pushRect(x0, y0, x1, y1, kind, seed, light, rot, q) {
        if ((nGround + 1) * 4 > R.length) { L.ground.ensure(nGround * 2 + 64); A = L.ground.arrays(); R = A.aRect; I = A.aInfo; QA = A.aQa; QB = A.aQb; }
        var o = nGround * 4;
        R[o] = x0; R[o + 1] = y0; R[o + 2] = x1; R[o + 3] = y1;
        I[o] = kind; I[o + 1] = rot || 0; I[o + 2] = seed; I[o + 3] = light;
        for (var qi = 0; qi < 4; qi++) { QA[o + qi] = q ? q[qi] : 0; QB[o + qi] = q ? q[4 + qi] : 0; }
        nGround++;
      }
      // a straight layout rectangle, bent: a grid of pieces whose corners are bent exactly, so neighbours share edges
      var GX = [], GY = [], Q8 = [0, 0, 0, 0, 0, 0, 0, 0];
      function bentRect(x0, y0, x1, y1, kind, seed, light, cacheKey) {
        var hit = cacheKey && L.bent.get(cacheKey), j, i, o, n;
        if (hit) {   // same block, same piece size: copy its bent pieces straight in (every rebuild replays most blocks)
          n = hit.n;
          if ((nGround + n) * 4 > R.length) { L.ground.ensure((nGround + n) * 2 + 64); A = L.ground.arrays(); R = A.aRect; I = A.aInfo; QA = A.aQa; QB = A.aQb; }
          o = nGround * 4;
          R.set(hit.r, o); QA.set(hit.qa, o); QB.set(hit.qb, o);
          for (i = 0; i < n; i++, o += 4) { I[o] = kind; I[o + 1] = 0; I[o + 2] = seed; I[o + 3] = light; }
          nGround += n;
          return;
        }
        var nx = Math.max(1, Math.min(48, Math.ceil((x1 - x0) / piece))), ny = Math.max(1, Math.min(48, Math.ceil((y1 - y0) / piece)));
        var sx = (x1 - x0) / nx, sy = (y1 - y0) / ny, k = 0, start = nGround;
        for (j = 0; j <= ny; j++) for (i = 0; i <= nx; i++, k++) { places.warp(city, x0 + sx * i, y0 + sy * j, B0); GX[k] = B0.x; GY[k] = B0.y; }
        for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
          var a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1;
          Q8[0] = GX[a]; Q8[1] = GY[a]; Q8[2] = GX[b]; Q8[3] = GY[b]; Q8[4] = GX[c]; Q8[5] = GY[c]; Q8[6] = GX[d]; Q8[7] = GY[d];
          pushRect(x0 + sx * i, y0 + sy * j, x0 + sx * (i + 1), y0 + sy * (j + 1), kind, seed, light, 0, Q8);
        }
        if (cacheKey) {   // keep a copy of what was just written, in the buffers' own layout
          var s0 = start * 4, s1 = nGround * 4;
          L.bent.set(cacheKey, { n: nGround - start, r: R.slice(s0, s1), qa: QA.slice(s0, s1), qb: QB.slice(s0, s1) });
        }
      }
      // the streets themselves: every gap a split opened, clipped to what the camera sees
      for (var ci = 0; ci < out.cuts.length; ci++) {
        var cn = out.cuts[ci], half = (GAPS[Math.min(cn.depth, GAPS.length - 1)] || 10) / 2 + 1;
        var cl = cn.cuts || [];
        for (var cj = 0; cj < cl.length; cj++) {
          var s = cl[cj], sx0, sy0, sx1, sy1;
          if (s[0] === s[2]) { sx0 = s[0] - half; sx1 = s[0] + half; sy0 = s[1]; sy1 = s[3]; }
          else { sx0 = s[0]; sx1 = s[2]; sy0 = s[1] - half; sy1 = s[1] + half; }
          sx0 = Math.max(sx0, vb.x0); sy0 = Math.max(sy0, vb.y0); sx1 = Math.min(sx1, vb.x1); sy1 = Math.min(sy1, vb.y1);
          if (sx1 > sx0 && sy1 > sy0) bentRect(sx0, sy0, sx1, sy1, 0, 0, 0);
        }
      }
      for (var i = 0; i < blocks.length; i++) {
        var n = blocks[i][0], g = (GAPS[Math.min(n.depth - 1 < 0 ? 0 : n.depth - 1, GAPS.length - 1)] || 10) * 0.5 + 0.5;
        bentRect(n.x0 - g, n.y0 - g, n.x1 + g, n.y1 + g, 0, 0, 0, 'a' + n.id);
      }
      for (i = 0; i < blocks.length; i++) {
        var b = blocks[i][0], seed = (b.cx * 0.013 + b.cy * 0.007) % 97;
        if (blocks[i][1] === 2) {
          var kids = places.children(b);
          for (var k = 0; k < kids.length; k++) {
            var kd = kids[k], h = places.houseOf(kd), kr = kd.rot || 0, kc = Math.cos(kr), ks = Math.sin(kr);
            // the yard, turned with the house (apartments sit on paved plazas instead of green suburban lawns)
            var yx = kd.x - ks * kd.lotD * 0.08, yy = kd.y + kc * kd.lotD * 0.08, yw = kd.lotW / 2 - 1.2, yh = kd.lotD / 2 + 0.3;
            pushRect(yx - yw, yy - yh, yx + yw, yy + yh, h.apartment ? 0 : 2, kd.seed % 97, 0, kr);
            // the garden path from the street to the front door
            var p0 = -kd.lotD * 0.42 - 0.6, p1 = -h.d / 2 - 0.3, pc = housePt(h, h.doorX - h.x, (p0 + p1) / 2), ph = Math.max(0.2, (p1 - p0) / 2);
            pushRect(pc.x - 0.7, pc.y - ph, pc.x + 0.7, pc.y + ph, 3, 0, 0, kr);
          }
        } else bentRect(b.x0, b.y0, b.x1, b.y1, 1, seed, Math.min(1, b.count / 2000), 'b' + b.id);
      }
      L.ground.commit(nGround);
      L.stats = { blocks: blocks.length, lotMode: lotMode, ground: nGround, cap: A.aRect.length / 4, cuts: out.cuts.length, leafParents: out.leafParents.length };
      L.gm.uniforms.uSpan.value = view.span;

      /* lamps: both kerbs of every street the walk opened (clipped to what the camera sees), then the lanes */
      var mpp = view.span / Math.min(Wpx, Hpx);
      var nL = 0;
      var spacingBase = Math.max(30, mpp * 9);
      var lampCap = 9000;
      L.lamps.ensure(2048);
      var LA = L.lamps.arrays(), LP = LA.position, LI = LA.aInfo;
      function lamp(x, y, size, bright) {
        if (nL >= lampCap) return;
        if (nL * 3 + 3 > LP.length) { L.lamps.ensure(nL * 2 + 64); LA = L.lamps.arrays(); LP = LA.position; LI = LA.aInfo; }
        places.warp(city, x, y, B0);   // lamps are spaced along the straight layout street, then bent with it
        LP[nL * 3] = B0.x; LP[nL * 3 + 1] = B0.y; LP[nL * 3 + 2] = 5.5;
        LI[nL * 2] = size; LI[nL * 2 + 1] = bright;
        nL++;
      }
      function street(x0, y0, x1, y1, depth) {
        // clip the segment to the visible box (segments are axis-aligned)
        if (x0 === x1) { if (x0 < vb.x0 || x0 > vb.x1) return; y0 = Math.max(y0, vb.y0); y1 = Math.min(y1, vb.y1); if (y1 <= y0) return; }
        else { if (y0 < vb.y0 || y0 > vb.y1) return; x0 = Math.max(x0, vb.x0); x1 = Math.min(x1, vb.x1); if (x1 <= x0) return; }
        var sp = spacingBase * (depth <= 1 ? 0.75 : 1.1);
        var a0 = x0 === x1 ? y0 : x0, a1 = x0 === x1 ? y1 : x1;
        var first = Math.ceil(a0 / sp), last = Math.floor(a1 / sp); // a fixed grid along the street: no crawling while panning
        var bright = depth === 0 ? 1.0 : (depth === 1 ? 0.85 : (depth <= 3 ? 0.62 : 0.45));
        var size = depth <= 1 ? 9 : 7;
        for (var q = first; q <= last && nL < lampCap; q++) {
          if (x0 === x1) lamp(x0, q * sp, size, bright); else lamp(q * sp, y0, size, bright);
        }
      }
      for (i = 0; i < out.cuts.length; i++) {
        var node = out.cuts[i], cuts = node.cuts || [], half = (GAPS[Math.min(node.depth, GAPS.length - 1)] || 10) / 2 - 1.5;
        for (var s = 0; s < cuts.length; s++) {
          var cs = cuts[s];
          if (cs[0] === cs[2]) { street(cs[0] - half, cs[1], cs[0] - half, cs[3], node.depth); street(cs[0] + half, cs[1], cs[0] + half, cs[3], node.depth); }
          else { street(cs[0], cs[1] - half, cs[2], cs[1] - half, node.depth); street(cs[0], cs[1] + half, cs[2], cs[1] + half, node.depth); }
        }
      }
      if (view.span < 2500) {
        for (i = 0; i < blocks.length; i++) {
          var bl = blocks[i][0], rows = Math.max(1, Math.round((bl.y1 - bl.y0) / 30)), rowD = (bl.y1 - bl.y0) / rows;
          for (var r = 0; r < rows; r++) street(bl.x0, bl.y0 + r * rowD + 1.2, bl.x1, bl.y0 + r * rowD + 1.2, 8);
        }
      }
      L.lamps.commit(nL);
      L.stats.lamps = nL;

      // lamplight pools on the road near the camera
      var nP = 0;
      if (view.span < 2200) {
        L.pools.ensure(nL);
        var PO = L.pools.arrays(), pr = 8 + Math.min(10, view.span / 120);
        for (var pi = 0; pi < nL; pi++) {
          var lx = LP[pi * 3], ly = LP[pi * 3 + 1], o4 = nP * 4;
          PO.aRect[o4] = lx - pr; PO.aRect[o4 + 1] = ly - pr; PO.aRect[o4 + 2] = lx + pr; PO.aRect[o4 + 3] = ly + pr;
          PO.aInfo[o4] = LI[pi * 2 + 1]; PO.aInfo[o4 + 1] = 0; PO.aInfo[o4 + 2] = 0; PO.aInfo[o4 + 3] = 0;
          nP++;
        }
      }
      L.pools.commit(nP);
      L.lm.uniforms.uDpr.value = view.dpr;
      L.lm.uniforms.uFocal.value = focal;
      L.lm.uniforms.uMin.value = view.span < 3000 ? 1.0 : 1.6;

      updateHouses(L, view);
    }

    function updateHouses(L, view) {
      var list = view.span < HOUSE_SPAN ? out.leafParents.slice() : [];
      if (list.length) {
        var tx = VB.tx, ty = VB.ty;
        list.sort(function (a, b) {
          var da = (a.cx - tx) * (a.cx - tx) + (a.cy - ty) * (a.cy - ty), db = (b.cx - tx) * (b.cx - tx) + (b.cy - ty) * (b.cy - ty);
          return da - db;
        });
        var keep = 0, total = 0;
        while (keep < list.length && total < MAX_HOUSES) { total += list[keep].count; keep++; }
        list.length = keep;
        list.sort(function (a, b) { return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0); });
      }
      var sig = list.map(function (n) { return n.id; }).join('|') + ':' + (heroKid ? heroKid.id : '') + ':' + (view.span < TREE_SPAN ? 1 : 0);
      if (sig === L.houseSig) return;
      L.houseSig = sig;
      var kids = [];
      for (var i = 0; i < list.length && kids.length < MAX_HOUSES; i++) {
        var ch = places.children(list[i]);
        for (var k = 0; k < ch.length; k++) kids.push(ch[k]);
      }
      var n = kids.length;
      [L.houses, L.roofs, L.chimneys].forEach(function (b) { b.ensure(n); });
      L.porch.ensure(n);
      var HA = L.houses.arrays(), RA = L.roofs.arrays(), CA = L.chimneys.arrays(), PA = L.porch.arrays();
      var trees = view.span < TREE_SPAN;
      L.trees.ensure(trees ? n * 2 : 1);
      var TA = L.trees.arrays();
      var m = 0, mb = 0, nt = 0, np = 0;
      function write(A, o, h, kid, seedVal) {
        A.aA[o] = h.x; A.aA[o + 1] = h.y; A.aA[o + 2] = h.w; A.aA[o + 3] = h.d;
        A.aB[o] = h.wallH; A.aB[o + 1] = h.roofH; A.aB[o + 2] = A === CA ? (h.chimney ? h.chimneyX : 9999) : h.doorX - h.x; A.aB[o + 3] = seedVal;
        A.aC[o] = h.body; A.aC[o + 1] = h.door; A.aC[o + 2] = h.roof; A.aC[o + 3] = kid.snow;
        A.aR[o / 4] = h.rot || 0;
      }
      for (i = 0; i < n; i++) {
        var kid = kids[i];
        var h = places.houseOf(kid), o = m * 4;
        var hero = heroKid && kid.id === heroKid.id;
        // the visited kid's house keeps its shingled roof (with lights) and chimney; hero apartments build their own flat roof
        if (!(hero && h.apartment)) {
          write(RA, o, h, kid, hero ? 0.5 : (kid.seed % 1000) / 1000); // 0.5: no painted bulbs, the 3D ones hang there
          write(CA, o, h, kid, (kid.seed % 1000) / 1000);
          m++;
        }
        if (hero) continue;
        write(HA, mb * 4, h, kid, (kid.seed % 1000) / 1000);
        mb++;
        var pp = housePt(h, h.doorX - h.x, -h.d / 2 - 0.35);
        PA.position[np * 3] = pp.x; PA.position[np * 3 + 1] = pp.y; PA.position[np * 3 + 2] = 2.45;
        PA.aInfo[np * 2] = 1.1; PA.aInfo[np * 2 + 1] = 0.9; np++;
        if (trees && h.tree > 0.25) {
          var t4 = nt * 4, tr = geo.rng(kid.seed ^ 0x51ed);
          var tp = housePt(h, (tr() - 0.5) * kid.lotW * 0.7, h.d / 2 + 2.5 + tr() * 3.5);
          TA.aT[t4] = tp.x; TA.aT[t4 + 1] = tp.y;
          TA.aT[t4 + 2] = 6 + tr() * 5; TA.aT[t4 + 3] = tr(); nt++;
          if (h.tree > 0.7 && !h.apartment) {
            t4 = nt * 4;
            tp = housePt(h, (tr() > 0.5 ? 1 : -1) * (kid.lotW * 0.42), -kid.lotD * 0.3);
            TA.aT[t4] = tp.x; TA.aT[t4 + 1] = tp.y;
            TA.aT[t4 + 2] = 3.5 + tr() * 2.5; TA.aT[t4 + 3] = tr(); nt++;
          }
        }
      }
      L.houses.commit(mb); L.roofs.commit(m); L.chimneys.commit(m); L.trees.commit(nt); L.porch.commit(np);
    }

    /* ------------------------------------------------------------ roads: highways, country roads, farm lanes */

    var roads = null;
    var RW = [16, 7, 3.4], RK = [0, 0, 3];       // ribbon width (m) and ground kind: highway, country road, lane
    function roadLayer(lat, lon) {
      var fr = places.frameAt(lat, lon), group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.set(fr.e.x, fr.n.x, fr.u.x, fr.c.x, fr.e.y, fr.n.y, fr.u.y, fr.c.y, fr.e.z, fr.n.z, fr.u.z, fr.c.z, 0, 0, 0, 1);
      group.matrixWorldNeedsUpdate = true;
      var cu = cityUniforms(fr), gm = groundMaterial(cu), lm = lampMaterial(cu);
      var R = {
        lat: lat, lon: lon, fr: fr, group: group, gm: gm, lm: lm, key: '',
        ground: growable(QUAD, { aRect: 4, aInfo: 4, aQa: 4, aQb: 4 }, gm, 3),
        lamps: growable(null, { position: 3, aInfo: 2 }, lm, 9, true)
      };
      group.add(R.ground.mesh); group.add(R.lamps.mesh);
      scene.add(group);
      return R;
    }
    function disposeRoads() {
      if (!roads) return;
      scene.remove(roads.group); roads.ground.dispose(); roads.lamps.dispose(); roads.gm.dispose(); roads.lm.dispose();
      roads = null;
    }

    var RP = { x: 0, y: 0, z: 0 }, RX = [], RY = [];
    function updateRoads(view) {
      var span = view.span, mpp = span / Math.min(Wpx, Hpx);
      var radius = Math.min(60e3, span * 1.6 + 1500);
      var snap = 0.1, aLat = Math.round(view.lat / snap) * snap, aLon = geo.wrapLon(Math.round(view.lon / snap) * snap);
      if (!roads || roads.lat !== aLat || roads.lon !== aLon) { disposeRoads(); roads = roadLayer(aLat, aLon); }
      var step = radius / 111e3 * 0.2;
      var key = Math.round(view.lat / step) + ',' + Math.round(view.lon / step) + ',' + Math.round(Math.log(span) * 5) + ',' + (heroKid ? 1 : 0);
      roads.group.visible = true;
      roads.lm.uniforms.uDpr.value = view.dpr; roads.lm.uniforms.uFocal.value = focal; roads.lm.uniforms.uMin.value = 1.2;
      roads.gm.uniforms.uSpan.value = span;
      if (key === roads.key) return;
      roads.key = key;
      var fr = roads.fr, dLat = radius * 1.2 / 111e3, dLon = dLat / Math.max(0.15, Math.cos(view.lat * geo.D2R));
      var list = places.roadsIn(view.lat - dLat, view.lat + dLat, geo.wrapLon(view.lon - dLon), geo.wrapLon(view.lon + dLon));
      var T = view.target, tx = (T.x - fr.c.x) * fr.e.x + (T.y - fr.c.y) * fr.e.y + (T.z - fr.c.z) * fr.e.z;
      var ty = (T.x - fr.c.x) * fr.n.x + (T.y - fr.c.y) * fr.n.y + (T.z - fr.c.z) * fr.n.z, lim = radius * 1.25;
      var nG = 0, nL = 0;
      roads.ground.ensure(4096); roads.lamps.ensure(1024);
      var A = roads.ground.arrays(), LA = roads.lamps.arrays();
      var lampSp = Math.max(70, mpp * 10);
      var cityList = places.cities();
      function quad(x0, y0, x1, y1, w0x, w0y, w1x, w1y, kind, len, w) {
        if ((nG + 1) * 4 > A.aRect.length) { roads.ground.ensure(nG * 2 + 64); A = roads.ground.arrays(); }
        var o = nG * 4;
        A.aRect[o] = 0; A.aRect[o + 1] = 0; A.aRect[o + 2] = len; A.aRect[o + 3] = w;
        A.aInfo[o] = kind; A.aInfo[o + 1] = 0; A.aInfo[o + 2] = 0; A.aInfo[o + 3] = 0;
        A.aQa[o] = x0 - w0x; A.aQa[o + 1] = y0 - w0y; A.aQa[o + 2] = x1 - w1x; A.aQa[o + 3] = y1 - w1y;
        A.aQb[o] = x1 + w1x; A.aQb[o + 1] = y1 + w1y; A.aQb[o + 2] = x0 + w0x; A.aQb[o + 3] = y0 + w0y;
        nG++;
      }
      function lamp(x, y, bright) {
        if (nL >= 6000) return;
        if ((nL + 1) * 3 > LA.position.length) { roads.lamps.ensure(nL * 2 + 64); LA = roads.lamps.arrays(); }
        LA.position[nL * 3] = x; LA.position[nL * 3 + 1] = y; LA.position[nL * 3 + 2] = 5.5;
        LA.aInfo[nL * 2] = 8; LA.aInfo[nL * 2 + 1] = bright; nL++;
      }
      for (var r = 0; r < list.length; r++) {
        var rd = list[r], kind = rd.kind;
        if (kind === 2 && span > 30e3) continue;      // lanes only once the farms are near
        if (kind === 1 && span > 95e3) continue;
        var w = Math.max(RW[kind], mpp * (kind === 0 ? 1.6 : 1.1)), pts = rd.pts, n = pts.length / 2, m = 0;
        var ca = rd.a ? places.city(rd.a) : null, cb = rd.b ? places.city(rd.b) : null;
        // project to the layer's plane, dropping points far from the view and (for highways) inside the cities
        for (var i = 0; i < n; i++) {
          var la = pts[2 * i], lo = pts[2 * i + 1];
          if ((ca && geo.greatCircleKm(la, lo, ca.lat, ca.lon) < ca.rcKm * 0.85) || (cb && geo.greatCircleKm(la, lo, cb.lat, cb.lon) < cb.rcKm * 0.85)) { RX[m] = NaN; RY[m++] = NaN; continue; }
          geo.ecef(la, lo, RP);
          var dx = RP.x - fr.c.x, dy = RP.y - fr.c.y, dz = RP.z - fr.c.z;
          var x = dx * fr.e.x + dy * fr.e.y + dz * fr.e.z, y = dx * fr.n.x + dy * fr.n.y + dz * fr.n.z;
          if (Math.abs(x - tx) > lim || Math.abs(y - ty) > lim) { RX[m] = NaN; RY[m++] = NaN; continue; }
          RX[m] = x; RY[m++] = y;
        }
        var acc = 0;
        for (i = 0; i + 1 < m; i++) {
          var x0 = RX[i], y0 = RY[i], x1 = RX[i + 1], y1 = RY[i + 1];
          if (x0 !== x0 || x1 !== x1) continue;
          var sx = x1 - x0, sy = y1 - y0, len = Math.sqrt(sx * sx + sy * sy) || 1;
          // join normals: averaged with the neighbouring segments so the ribbon bends without gaps
          var nx0 = -sy / len, ny0 = sx / len, nx1 = nx0, ny1 = ny0;
          if (i > 0 && RX[i - 1] === RX[i - 1]) { var px = x0 - RX[i - 1], py = y0 - RY[i - 1], pl = Math.sqrt(px * px + py * py) || 1; nx0 += -py / pl; ny0 += px / pl; var l0 = Math.sqrt(nx0 * nx0 + ny0 * ny0) || 1; nx0 /= l0; ny0 /= l0; }
          if (i + 2 < m && RX[i + 2] === RX[i + 2]) { var qx = RX[i + 2] - x1, qy = RY[i + 2] - y1, ql = Math.sqrt(qx * qx + qy * qy) || 1; nx1 += -qy / ql; ny1 += qx / ql; var l1 = Math.sqrt(nx1 * nx1 + ny1 * ny1) || 1; nx1 /= l1; ny1 /= l1; }
          var hw = w / 2;
          quad(x0, y0, x1, y1, nx0 * hw, ny0 * hw, nx1 * hw, ny1 * hw, RK[kind], len, w);
          if (kind === 0) { // lamps along both sides of the highway, on a fixed spacing
            var first = Math.ceil(acc / lampSp) * lampSp;
            for (var dd = first; dd < acc + len; dd += lampSp) {
              var f = (dd - acc) / len, lx = x0 + sx * f, ly = y0 + sy * f;
              if (Math.abs(lx - tx) > radius || Math.abs(ly - ty) > radius) continue;
              lamp(lx - (sy / len) * (hw + 1.5), ly + (sx / len) * (hw + 1.5), 0.8);
              lamp(lx + (sy / len) * (hw + 1.5), ly - (sx / len) * (hw + 1.5), 0.8);
            }
          }
          acc += len;
        }
      }
      roads.ground.commit(nG); roads.lamps.commit(nL);
      roads.stats = { roads: list.length, pieces: nG, lamps: nL };
    }

    /* ------------------------------------------------------------ farms (rural kids) */

    var farms = new Map();
    function farmLayer(kid) {
      var fr = kid.frame;
      var group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.set(fr.e.x, fr.n.x, fr.u.x, fr.c.x, fr.e.y, fr.n.y, fr.u.y, fr.c.y, fr.e.z, fr.n.z, fr.u.z, fr.c.z, 0, 0, 0, 1);
      group.matrixWorldNeedsUpdate = true;
      var cu = cityUniforms(fr);
      var gm = groundMaterial(cu), lm = lampMaterial(cu);
      var F = {
        kid: kid, group: group, gm: gm, lm: lm, lastUsed: 0,
        ground: growable(QUAD, { aRect: 4, aInfo: 4 }, gm, 4),
        houses: growable(BOX, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedHouseMat, 8),
        roofs: growable(ROOF, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedRoofMat, 8),
        chimneys: growable(BOX, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedChimneyMat, 8),
        trees: growable(FIR, { aT: 4 }, sharedTreeMat, 8),
        porch: growable(null, { position: 3, aInfo: 2 }, lm, 10, true),
        pools: growable(QUAD, { aRect: 4, aInfo: 4 }, sharedPoolMat, 5),
        hero: false
      };
      [F.ground, F.houses, F.roofs, F.chimneys, F.trees, F.porch, F.pools].forEach(function (b) { group.add(b.mesh); });
      scene.add(group);
      fillFarm(F);
      return F;
    }

    function fillFarm(F) {
      var kid = F.kid, h = places.houseOf(kid), r = geo.rng(kid.seed ^ 0xfa53);
      var showHouse = !(heroKid && heroKid.id === kid.id);
      F.hero = !showHouse;
      F.ground.ensure(4);
      var A = F.ground.arrays();
      function rect(i, x0, y0, x1, y1, kind, rot) { var o = i * 4; A.aRect[o] = x0; A.aRect[o + 1] = y0; A.aRect[o + 2] = x1; A.aRect[o + 3] = y1; A.aInfo[o] = kind; A.aInfo[o + 1] = rot || 0; A.aInfo[o + 2] = 3; A.aInfo[o + 3] = 0; }
      // the farm track from the door to where the lane starts (places.lanePt), turned with the house
      var tc = housePt(h, h.doorX - h.x, -h.d / 2 - 5.4);
      rect(0, tc.x - 1.4, tc.y - 5.2, tc.x + 1.4, tc.y + 5.2, 3, h.rot);
      F.ground.commit(1);
      var bxo = 22 + r() * 6, byo = 10 + r() * 6, bp = housePt(h, bxo, byo), bx = bp.x, by = bp.y;
      var items = [
        { x: h.x, y: h.y, w: h.w, d: h.d, wallH: h.wallH, roofH: h.roofH, door: h.doorX - h.x, body: h.body, doorC: h.door, roof: h.roof, chim: h.chimney ? h.chimneyX : 0, house: true, rot: h.rot },
        { x: bx, y: by, w: 11, d: 15, wallH: 4.4, roofH: 3.6, door: 0, body: 4, doorC: 3, roof: 1, chim: 0, rot: h.rot } // the barn
      ];
      if (!h.barn) items.length = 1;   // suburb homes have no barn
      var counts = { houses: 0, roofs: 0, chimneys: 0 };
      ['houses', 'roofs', 'chimneys'].forEach(function (key) { F[key].ensure(items.length); });
      items.forEach(function (it, i) {
        ['houses', 'roofs', 'chimneys'].forEach(function (key) {
          // the visited farmhouse keeps its roof and chimney; its walls come from the hand-built house
          if (key === 'houses' && it.house && !showHouse) return;
          var B = F[key].arrays(), o = counts[key]++ * 4;
          var seedVal = it.house && !showHouse && key === 'roofs' ? 0.5 : (kid.seed % 997) / 997 + i * 0.37;
          B.aA[o] = it.x; B.aA[o + 1] = it.y; B.aA[o + 2] = it.w; B.aA[o + 3] = it.d;
          B.aB[o] = it.wallH; B.aB[o + 1] = it.roofH; B.aB[o + 2] = key === 'chimneys' ? (it.chim ? it.chim : 9999) : it.door; B.aB[o + 3] = seedVal;
          B.aC[o] = it.body; B.aC[o + 1] = it.doorC; B.aC[o + 2] = it.roof; B.aC[o + 3] = kid.snow;
          B.aR[o / 4] = it.rot || 0;
        });
      });
      ['houses', 'roofs', 'chimneys'].forEach(function (key) { F[key].commit(counts[key]); });
      // warm light spilling onto the yard from the porch and the barn
      F.pools.ensure(3);
      var PO = F.pools.arrays();
      var lp1 = housePt(h, h.doorX - h.x, -h.d / 2 - 3), l1 = [lp1.x, lp1.y, 9, 0.9];
      var lp2 = housePt(h, 0, -h.d / 2 - 2), l2 = [lp2.x, lp2.y, 12, 0.45];
      var lp3 = housePt(h, bxo, byo - 8.5), l3 = [lp3.x, lp3.y, 8, h.barn ? 0.55 : 0];
      [l1, l2, l3].forEach(function (p, i) {
        PO.aRect[i * 4] = p[0] - p[2]; PO.aRect[i * 4 + 1] = p[1] - p[2]; PO.aRect[i * 4 + 2] = p[0] + p[2]; PO.aRect[i * 4 + 3] = p[1] + p[2];
        PO.aInfo[i * 4] = p[3]; PO.aInfo[i * 4 + 1] = 0; PO.aInfo[i * 4 + 2] = 0; PO.aInfo[i * 4 + 3] = 0;
      });
      F.pools.commit(3);
      var nt = 5 + Math.floor(r() * 5);
      F.trees.ensure(nt);
      var TA = F.trees.arrays();
      for (var i = 0; i < nt; i++) {
        var ang = r() * Math.PI * 2, rad = 18 + r() * 22;
        TA.aT[i * 4] = Math.cos(ang) * rad; TA.aT[i * 4 + 1] = Math.sin(ang) * rad + 8;
        TA.aT[i * 4 + 2] = 7 + r() * 7; TA.aT[i * 4 + 3] = r();
      }
      F.trees.commit(nt);
      F.porch.ensure(2);
      var PA = F.porch.arrays();
      var pl = housePt(h, h.doorX - h.x, -h.d / 2 - 0.35);
      PA.position[0] = pl.x; PA.position[1] = pl.y; PA.position[2] = 2.45; PA.aInfo[0] = 1.2; PA.aInfo[1] = 1;
      F.porch.commit(showHouse ? 1 : 0);
    }

    function disposeFarm(F) {
      scene.remove(F.group);
      [F.ground, F.houses, F.roofs, F.chimneys, F.trees, F.porch, F.pools].forEach(function (b) { b.dispose(); });
      F.gm.dispose(); F.lm.dispose();
    }

    /* ------------------------------------------------------------ the North Pole village */

    /* Santa's workshop: the big toy factory, ten elf cottages around a plaza, a candy-cane pole, lamps and firs.
     * Built once when the camera comes near the pole, in the village's own frame (places.northPole()). */
    var village = null;

    function stripeMaterial() {
      return new THREE.ShaderMaterial({
        uniforms: Object.assign({ uA: { value: v3(C.candy || C.door1) }, uB: { value: v3(C.trim) } }, shared),
        vertexShader: 'varying vec3 vNV; varying vec3 vViewPos; varying vec3 vP; void main() { vP = position; vNV = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vViewPos = mv.xyz; gl_Position = projectionMatrix * mv; }',
        fragmentShader: [
          'uniform vec3 uA; uniform vec3 uB; uniform float uAmt;',
          LIGHT_GLSL,
          'varying vec3 vNV; varying vec3 vViewPos; varying vec3 vP;',
          'void main() {',
          '  float band = step(0.5, fract(vP.y * 0.9 + atan(vP.z, vP.x) * 0.15915));',
          '  vec3 c = townLight(mix(uB, uA, band), normalize(vNV));',
          '  gl_FragColor = vec4(townFog(c, length(vViewPos)), uAmt);',
          '}'
        ].join('\n'),
        transparent: true
      });
    }

    function buildVillage() {
      var P = places.northPole(), fr = P.frame, cu = cityUniforms(fr);
      var group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.set(fr.e.x, fr.n.x, fr.u.x, fr.c.x, fr.e.y, fr.n.y, fr.u.y, fr.c.y, fr.e.z, fr.n.z, fr.u.z, fr.c.z, 0, 0, 0, 1);
      group.matrixWorldNeedsUpdate = true;
      var gm = groundMaterial(cu), lm = lampMaterial(cu);
      gm.uniforms.uMask.value = 0; // the village stands on sea ice, which the land map calls water
      var V = {
        P: P, group: group, gm: gm, lm: lm, lastUsed: 0, heroId: '', mats: [], geos: [],
        ground: growable(QUAD, { aRect: 4, aInfo: 4 }, gm, 4),
        houses: growable(BOX, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedHouseMat, 8),
        roofs: growable(ROOF, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedRoofMat, 8),
        chimneys: growable(BOX, { aA: 4, aB: 4, aC: 4, aR: 1 }, sharedChimneyMat, 8),
        trees: growable(FIR, { aT: 4 }, sharedTreeMat, 8),
        lamps: growable(null, { position: 3, aInfo: 2 }, lm, 9, true),
        porch: growable(null, { position: 3, aInfo: 2 }, lm, 10, true),
        pools: growable(QUAD, { aRect: 4, aInfo: 4 }, sharedPoolMat, 5)
      };
      [V.ground, V.houses, V.roofs, V.chimneys, V.trees, V.lamps, V.porch, V.pools].forEach(function (b) { group.add(b.mesh); });

      /* ground: an octagonal plaza, the road in from the south, and a path to every cottage door */
      var rects = [];
      function rect(cx, cy, len, wid, rot) { rects.push([cx - len / 2, cy - wid / 2, cx + len / 2, cy + wid / 2, rot]); }
      rect(0, 2, 34, 34, 0); rect(0, 2, 34, 34, Math.PI / 4);
      rect(0, -120, 7, 210, 0);
      rect(0, 20, 12, 14, 0); // up to the factory doors
      P.elves.forEach(function (kid) {
        var h = kid.house, door = housePt(h, h.doorX - h.x, -h.d / 2 - 0.4), dx = 0 - door.x, dy = 2 - door.y;
        var len = Math.sqrt(dx * dx + dy * dy) - 16, ux = dx / (len + 16), uy = dy / (len + 16);
        if (len > 0) rect(door.x + ux * len / 2, door.y + uy * len / 2, len, 1.8, Math.atan2(dy, dx));
      });
      V.ground.ensure(rects.length);
      var GA = V.ground.arrays();
      rects.forEach(function (r, i) {
        var o = i * 4;
        GA.aRect[o] = r[0]; GA.aRect[o + 1] = r[1]; GA.aRect[o + 2] = r[2]; GA.aRect[o + 3] = r[3];
        GA.aInfo[o] = 3; GA.aInfo[o + 1] = r[4]; GA.aInfo[o + 2] = 0; GA.aInfo[o + 3] = 0;
      });
      V.ground.commit(rects.length);

      /* firs: a dark forest ring around the village, and a few on the plaza edge */
      var tr = geo.rng(0x5a17a), trees = [];
      for (var i = 0; i < 70; i++) {
        var a = tr() * Math.PI * 2, rad = 72 + tr() * 60;
        var tx = Math.cos(a) * rad, ty = Math.sin(a) * rad + 10;
        if (Math.abs(tx) < 9 && ty < -40) continue; // keep the road clear
        trees.push([tx, ty, 8 + tr() * 9, tr()]);
      }
      [[-30, 24], [30, 24], [-13, -24], [13, -24]].forEach(function (p) { trees.push([p[0], p[1], 6 + tr() * 2, 0.02]); }); // lit ones
      V.trees.ensure(trees.length);
      var TA = V.trees.arrays();
      trees.forEach(function (t4, j) { TA.aT[j * 4] = t4[0]; TA.aT[j * 4 + 1] = t4[1]; TA.aT[j * 4 + 2] = t4[2]; TA.aT[j * 4 + 3] = t4[3]; });
      V.trees.commit(trees.length);

      /* lamps round the plaza and down the road, with warm pools on the snow */
      var lamps = [];
      for (var k = 0; k < 12; k++) { var la = (k + 0.5) / 12 * Math.PI * 2; lamps.push([Math.cos(la) * 22, Math.sin(la) * 22 + 2]); }
      for (var q = 0; q < 6; q++) { lamps.push([-5.5, -32 - q * 30]); lamps.push([5.5, -47 - q * 30]); }
      V.lamps.ensure(lamps.length); V.pools.ensure(lamps.length);
      var LA = V.lamps.arrays(), PO = V.pools.arrays();
      lamps.forEach(function (l, j) {
        LA.position[j * 3] = l[0]; LA.position[j * 3 + 1] = l[1]; LA.position[j * 3 + 2] = 4.5;
        LA.aInfo[j * 2] = 8; LA.aInfo[j * 2 + 1] = 0.9;
        var o = j * 4;
        PO.aRect[o] = l[0] - 9; PO.aRect[o + 1] = l[1] - 9; PO.aRect[o + 2] = l[0] + 9; PO.aRect[o + 3] = l[1] + 9;
        PO.aInfo[o] = 0.8; PO.aInfo[o + 1] = 0; PO.aInfo[o + 2] = 0; PO.aInfo[o + 3] = 0;
      });
      V.lamps.commit(lamps.length); V.pools.commit(lamps.length);

      /* the hand-made pieces: candy-cane pole with a gold ball, the factory's big doors, wreath and roof star */
      function mat(m) { V.mats.push(m); return m; }
      function mesh(geom, m, x, y, z, rx) { V.geos.push(geom); var o = new THREE.Mesh(geom, m); o.position.set(x, y, z); if (rx) o.rotation.x = rx; o.renderOrder = 8; o.frustumCulled = false; group.add(o); return o; }
      var mStripe = mat(stripeMaterial()), mGold = mat(litMaterial(C.gold, true)), mDoor = mat(litMaterial(C.door1)), mTrim = mat(litMaterial(C.trim));
      var mWreath = mat(litMaterial(C.wreath)), mGlow = mat(litMaterial(C.window, true)), mStar = mat(litMaterial(C.starGold, true));
      var fp = P.flagpole, F = P.factory, front = F.y - F.d / 2;
      mesh(new THREE.CylinderGeometry(0.42, 0.48, 9, 20), mStripe, fp.x, fp.y, 4.5, Math.PI / 2);
      mesh(new THREE.SphereGeometry(0.85, 20, 14), mGold, fp.x, fp.y, 9.6);
      mesh(new THREE.BoxGeometry(6.4, 0.5, 6.2), mTrim, 0, front - 0.2, 3.1);         // door frame
      mesh(new THREE.BoxGeometry(5.4, 0.6, 5.6), mDoor, 0, front - 0.3, 2.8);         // the big doors
      mesh(new THREE.BoxGeometry(0.12, 0.7, 5.6), mTrim, 0, front - 0.35, 2.8);
      mesh(new THREE.BoxGeometry(4.6, 0.3, 1.2), mGlow, 0, front - 0.25, 7.0);        // lit transom over the doors
      var tor = new THREE.TorusGeometry(1.5, 0.4, 10, 28);
      mesh(tor, mWreath, 0, front - 0.6, 8.6, Math.PI / 2);
      var star = new THREE.OctahedronGeometry(1.6, 0);
      var starMesh = mesh(star, mStar, P.landing.x, P.landing.y, P.landing.h);
      starMesh.scale.set(1, 0.35, 1.25);
      V.star = starMesh;
      // glows: the roof star, the transom, the pole's gold ball
      var gPos = [P.landing.x, P.landing.y, P.landing.h, 0, front - 0.8, 7.0, fp.x, fp.y, 9.6], gInf = [7, 1, 5, 0.7, 3, 0.6];
      var gg = new THREE.BufferGeometry(); V.geos.push(gg);
      gg.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      gg.setAttribute('aInfo', new THREE.Float32BufferAttribute(gInf, 2));
      var pts = new THREE.Points(gg, lm); pts.frustumCulled = false; pts.renderOrder = 10; group.add(pts);

      scene.add(group);
      fillVillage(V);
      return V;
    }

    /* The factory and the cottages (the visited elf's walls come from the hand-built house instead). */
    function fillVillage(V) {
      var P = V.P, F = P.factory, heroId = heroKid && heroKid.elf ? heroKid.id : '';
      V.heroId = heroId;
      var items = [{ x: F.x, y: F.y, w: F.w, d: F.d, wallH: F.wallH, roofH: F.roofH, door: 9999, body: F.body, doorC: F.door, roof: F.roof, chim: F.w * 0.3, rot: 0, seed: 0.13, kid: null }];
      P.elves.forEach(function (kid) {
        var h = kid.house;
        items.push({ x: h.x, y: h.y, w: h.w, d: h.d, wallH: h.wallH, roofH: h.roofH, door: h.doorX - h.x, body: h.body, doorC: h.door, roof: h.roof, chim: h.chimneyX, rot: h.rot, seed: (kid.seed % 997) / 997, kid: kid });
      });
      var counts = { houses: 0, roofs: 0, chimneys: 0 };
      ['houses', 'roofs', 'chimneys'].forEach(function (key) { V[key].ensure(items.length); });
      items.forEach(function (it) {
        var hero = it.kid && it.kid.id === heroId;
        ['houses', 'roofs', 'chimneys'].forEach(function (key) {
          if (key === 'houses' && hero) return;
          var B = V[key].arrays(), o = counts[key]++ * 4;
          B.aA[o] = it.x; B.aA[o + 1] = it.y; B.aA[o + 2] = it.w; B.aA[o + 3] = it.d;
          B.aB[o] = it.wallH; B.aB[o + 1] = it.roofH; B.aB[o + 2] = key === 'chimneys' ? it.chim : it.door; B.aB[o + 3] = hero && key === 'roofs' ? 0.5 : it.seed;
          B.aC[o] = it.body; B.aC[o + 1] = it.doorC; B.aC[o + 2] = it.roof; B.aC[o + 3] = 1;
          B.aR[o / 4] = it.rot;
        });
      });
      ['houses', 'roofs', 'chimneys'].forEach(function (key) { V[key].commit(counts[key]); });
      var np = 0;
      V.porch.ensure(P.elves.length);
      var PA = V.porch.arrays();
      P.elves.forEach(function (kid) {
        if (kid.id === heroId) return;
        var h = kid.house, pp = housePt(h, h.doorX - h.x, -h.d / 2 - 0.35);
        PA.position[np * 3] = pp.x; PA.position[np * 3 + 1] = pp.y; PA.position[np * 3 + 2] = 2.45;
        PA.aInfo[np * 2] = 1.2; PA.aInfo[np * 2 + 1] = 1; np++;
      });
      V.porch.commit(np);
    }

    function disposeVillage() {
      if (!village) return;
      scene.remove(village.group);
      [village.ground, village.houses, village.roofs, village.chimneys, village.trees, village.lamps, village.porch, village.pools].forEach(function (b) { b.dispose(); });
      village.gm.dispose(); village.lm.dispose();
      village.mats.forEach(function (m) { m.dispose(); });
      village.geos.forEach(function (g) { g.dispose(); });
      village = null;
    }

    /* ------------------------------------------------------------ the hand-built house (doorstep close-up) */

    var heroKid = null, hero = null;

    /* One of each kind of material the hand-built house uses, kept (never drawn) for the life of the town. A shader
     * stays compiled while any material still uses it, so the house can be torn down and rebuilt for every kid
     * visited without the graphics card compiling it again (a 50-450 ms freeze on a school Chromebook). The app's
     * warm-up compile meets these too, so even the first doorstep visit is smooth. */
    var keepers = new THREE.Group();
    keepers.visible = false;
    (function () {
      var g = track(new THREE.PlaneGeometry(1, 1));
      var tex = track(new THREE.CanvasTexture(document.createElement('canvas')));
      [litMaterial(C.trim), new THREE.MeshBasicMaterial({ map: tex, transparent: true })].forEach(function (m) {
        keepers.add(new THREE.Mesh(g, track(m)));
      });
    })();
    scene.add(keepers);

    function buildHero(kid) {
      var h = places.houseOf(kid), fr = kid.frame, frameGroup = new THREE.Group(), mats = [], geos = [];
      frameGroup.matrixAutoUpdate = false;
      frameGroup.matrix.set(fr.e.x, fr.n.x, fr.u.x, fr.c.x, fr.e.y, fr.n.y, fr.u.y, fr.c.y, fr.e.z, fr.n.z, fr.u.z, fr.c.z, 0, 0, 0, 1);
      frameGroup.matrixWorldNeedsUpdate = true;
      // everything below is laid out as if the house faced south, then turned with it about its centre
      var pivot = new THREE.Group(); pivot.position.set(h.x, h.y, 0); pivot.rotation.z = h.rot || 0;
      var group = new THREE.Group(); group.position.set(-h.x, -h.y, 0);
      pivot.add(group); frameGroup.add(pivot);
      function mat(hex, emit) { var m = litMaterial(hex, emit); mats.push(m); return m; }
      function box(w, d, hgt, x, y, z, m) {
        var g = new THREE.BoxGeometry(w, d, hgt); geos.push(g);
        var mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z + hgt / 2); mesh.renderOrder = 8; group.add(mesh); return mesh;
      }
      function cyl(r0, r1, hgt, x, y, z, m, seg) {
        var g = new THREE.CylinderGeometry(r1, r0, hgt, seg || 12); g.rotateX(Math.PI / 2); geos.push(g);
        var mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z + hgt / 2); mesh.renderOrder = 8; group.add(mesh); return mesh;
      }
      function sphere(r, x, y, z, m, seg) {
        var g = new THREE.SphereGeometry(r, seg || 12, seg ? Math.max(6, seg >> 1) : 8); geos.push(g);
        var mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.renderOrder = 8; group.add(mesh); return mesh;
      }
      var wallHex = [C.wall1, C.wall2, C.wall3, C.wall4, C.wall5, C.wall6][h.body];
      var roofHex = [C.roof1, C.roof2, C.roof3, C.roof4][h.roof];
      var doorHex = [C.door1, C.door2, C.door3, C.door4][h.door];
      var mWall = mat(wallHex), mTrim = mat(C.trim), mRoof = mat(roofHex), mDoor = mat(doorHex);
      var mGlow = mat(C.window, true), mBulbs = [mat(C.bulb1, true), mat(C.bulb2, true), mat(C.bulb3, true)];
      var mWreath = mat(C.wreath), mBrass = mat(C.gold, true), mStep = mat(C.path), mLeaf = mat(C.leaf), mSnow = mat(C.snow), mTrunk = mat(C.trunk);
      var mRibbon = mat(C.door1);
      var x0 = h.x, y0 = h.y, w = h.w, d = h.d, H = h.wallH, front = y0 - d / 2;
      var dx = h.doorX;
      var gPos = [], gInf = [];
      function glow(x, y, z, size, b) { gPos.push(x, y, z); gInf.push(size, b); }

      if (h.apartment) {
        // High-detail apartment building: stone plinth, recessed glazed lobby + canopy, multi-story
        // framed windows & balconies on front and sides, parapet cornice, rooftop penthouse + tree.
        var mDim = mat(C.roof2);
        var floorsA = h.floors || Math.max(3, Math.floor((H - 0.3) / 2.9));
        var rndA = geo.rng(geo.mix(kid.seed, 901));
        var plinthH = 3.05;

        // Ground-floor stone plinth & main tower shaft
        box(w + 0.28, d + 0.28, plinthH, x0, y0, 0, mStep);
        box(w + 0.44, d + 0.44, 0.22, x0, y0, plinthH, mTrim);
        box(w, d, Math.max(0.5, H - plinthH), x0, y0, plinthH, mWall);

        // Corner pilasters for architectural depth
        [-1, 1].forEach(function (sx) {
          [-1, 1].forEach(function (sy) {
            box(0.55, 0.55, H, x0 + sx * (w / 2 - 0.14), y0 + sy * (d / 2 - 0.14), 0, mTrim);
          });
        });

        // Subtle horizontal string-courses every 3 floors + projecting roof cornice & parapet
        for (var fb = 3; fb < floorsA; fb += 3) {
          box(w + 0.26, d + 0.26, 0.18, x0, y0, fb * 2.9 + 0.1, mTrim);
        }
        box(w + 0.65, d + 0.65, 0.34, x0, y0, H - 0.16, mTrim);
        var parH = 0.72, parT = 0.36;
        box(w + 0.24, parT, parH, x0, y0 - d / 2 + parT / 2 - 0.1, H + 0.18, mWall);
        box(w + 0.24, parT, parH, x0, y0 + d / 2 - parT / 2 + 0.1, H + 0.18, mWall);
        box(parT, d + 0.24, parH, x0 - w / 2 + parT / 2 - 0.1, y0, H + 0.18, mWall);
        box(parT, d + 0.24, parH, x0 + w / 2 - parT / 2 + 0.1, y0, H + 0.18, mWall);
        box(w - 0.3, d - 0.3, 0.12, x0, y0, H + 0.18, kid.snow > 0.25 ? mSnow : mRoof);

        // Front & side windows with sills, mullions, and alternating balconies
        var nWinF = Math.max(2, Math.floor((w - 1.4) / 2.6)), spF = (w - 1.0) / nWinF;
        for (var fa = 0; fa < floorsA; fa++) {
          var zf = fa * 2.9 + 0.95;
          for (var ia = 0; ia < nWinF; ia++) {
            var cxf = x0 - (w - 1.0) / 2 + spF * (ia + 0.5);
            if (fa === 0 && Math.abs(cxf - dx) < 2.2) continue;
            var litF = fa === 0 || rndA() < 0.72;
            var paneMat = litF ? mGlow : mDim;
            box(1.36, 0.14, 1.5, cxf, front - 0.05, zf - 0.1, mTrim);
            box(1.12, 0.09, 1.28, cxf, front - 0.11, zf, paneMat);
            box(0.06, 0.11, 1.28, cxf, front - 0.15, zf, mTrim);
            box(1.12, 0.11, 0.06, cxf, front - 0.15, zf + 0.64, mTrim);
            box(1.54, 0.28, 0.1, cxf, front - 0.18, zf - 0.14, mTrim);
            if (litF && (fa < 6 || (fa + ia) % 2 === 0)) glow(cxf, front - 0.35, zf + 0.64, 1.85, 0.34);

            // Projecting balconies on upper floors (checkerboard pattern)
            if (fa >= 1 && fa < floorsA && (fa + ia) % 2 === 1 && spF >= 2.2) {
              var bw = Math.min(2.1, spF * 0.78), bd = 0.95, bz = fa * 2.9 + 0.12;
              box(bw, bd, 0.14, cxf, front - bd / 2, bz, mStep);
              box(bw, 0.07, 0.07, cxf, front - bd + 0.05, bz + 0.95, mTrim);
              box(0.07, bd, 0.07, cxf - bw / 2 + 0.04, front - bd / 2, bz + 0.95, mTrim);
              box(0.07, bd, 0.07, cxf + bw / 2 - 0.04, front - bd / 2, bz + 0.95, mTrim);
              for (var rp = -2; rp <= 2; rp++) {
                box(0.05, 0.05, 0.85, cxf + rp * (bw * 0.22), front - bd + 0.05, bz + 0.14, mTrim);
              }
              if (rndA() < 0.45) {
                for (var lb = 0; lb < 5; lb++) {
                  sphere(0.045, cxf - bw * 0.4 + lb * (bw * 0.2), front - bd - 0.02, bz + 0.92, mBulbs[(fa + lb) % 3], 6);
                }
              }
            }
          }
        }
        // Side-wall windows (left and right) so orbiting around the building looks detailed
        var nWinS = Math.max(2, Math.floor((d - 1.8) / 3.0)), spS = (d - 1.2) / nWinS;
        [-1, 1].forEach(function (side) {
          var sx = x0 + side * (w / 2);
          for (var fs = 1; fs < floorsA; fs++) {
            var zs = fs * 2.9 + 0.95;
            for (var is = 0; is < nWinS; is++) {
              var cys = y0 - (d - 1.2) / 2 + spS * (is + 0.5);
              var litS = rndA() < 0.6;
              box(0.14, 1.32, 1.46, sx + side * 0.04, cys, zs - 0.1, mTrim);
              box(0.08, 1.08, 1.24, sx + side * 0.1, cys, zs, litS ? mGlow : mDim);
            }
          }
        });

        // Recessed glazed lobby entrance + awning canopy + flanking planters
        var lobW = 3.4, canD = 2.0;
        box(lobW + 0.4, 0.26, 2.78, dx, front - 0.12, 0, mTrim);
        box(lobW, 0.16, 2.58, dx, front - 0.2, 0, mGlow);
        box(1.9, 0.18, 2.2, dx, front - 0.24, 0, mDoor);
        box(0.08, 0.22, 2.2, dx, front - 0.26, 0, mTrim); // double-door split
        sphere(0.055, dx - 0.18, front - 0.38, 1.05, mBrass, 8);
        sphere(0.055, dx + 0.18, front - 0.38, 1.05, mBrass, 8);
        // Lobby steps & landing
        box(lobW + 0.6, canD + 0.2, 0.2, dx, front - canD / 2 - 0.1, 0, mStep);
        box(lobW + 0.1, 0.55, 0.1, dx, front - canD - 0.42, 0, mStep);
        // Projecting entrance canopy
        box(lobW + 0.7, canD, 0.24, dx, front - canD / 2, 2.72, mRoof);
        box(lobW + 0.78, canD + 0.08, 0.12, dx, front - canD / 2, 2.68, mTrim);
        [-1, 1].forEach(function (s) {
          cyl(0.075, 0.075, 2.52, dx + s * (lobW / 2 + 0.18), front - canD + 0.18, 0.2, mTrim, 8);
        });
        glow(dx, front - canD * 0.5, 2.55, 2.4, 1.0);
        // Wreath on lobby entrance
        var torA = new THREE.TorusGeometry(0.32, 0.085, 8, 20); geos.push(torA);
        var wreathA = new THREE.Mesh(torA, mWreath);
        wreathA.rotation.x = Math.PI / 2; wreathA.position.set(dx, front - 0.36, 1.65); wreathA.renderOrder = 8; group.add(wreathA);
        box(0.16, 0.05, 0.12, dx, front - 0.44, 1.32, mRibbon);
        // Flanking planter boxes with lit mini-evergreens
        [-1, 1].forEach(function (s) {
          var px = dx + s * (lobW / 2 + 0.85), py = front - 0.85;
          box(0.85, 0.85, 0.55, px, py, 0, mStep);
          var cSmall = new THREE.ConeGeometry(0.45, 1.35, 8); cSmall.rotateX(Math.PI / 2); geos.push(cSmall);
          var tSmall = new THREE.Mesh(cSmall, mLeaf); tSmall.position.set(px, py, 1.2); tSmall.renderOrder = 8; group.add(tSmall);
          for (var pb = 0; pb < 6; pb++) {
            var pa = pb * 2.1, pz = 0.72 + (pb / 6) * 1.05, pr2 = 0.42 * (1 - (pz - 0.55) / 1.35);
            sphere(0.04, px + Math.cos(pa) * pr2, py + Math.sin(pa) * pr2, pz, mBulbs[pb % 3], 6);
          }
        });

        // Rooftop penthouse, water tower (tall buildings), and lit rooftop Christmas tree
        var phW = Math.min(5.2, w * 0.36), phD = Math.min(4.4, d * 0.34);
        box(phW, phD, 2.4, x0 - w * 0.2, y0 + d * 0.15, H + 0.24, mWall);
        box(phW + 0.3, phD + 0.3, 0.2, x0 - w * 0.2, y0 + d * 0.15, H + 2.64, mTrim);
        box(0.95, 0.1, 1.9, x0 - w * 0.2, y0 + d * 0.15 - phD / 2 - 0.04, H + 0.24, mDoor);
        if (floorsA >= 6) {
          var wtx = x0 + w * 0.24, wty = y0 + d * 0.2;
          [-0.55, 0.55].forEach(function (lx) {
            [-0.55, 0.55].forEach(function (ly) {
              cyl(0.07, 0.07, 1.5, wtx + lx, wty + ly, H + 0.24, mTrunk, 6);
            });
          });
          cyl(0.95, 0.95, 1.7, wtx, wty, H + 1.7, mTrunk, 12);
          var wtRoof = new THREE.ConeGeometry(1.08, 0.75, 12); wtRoof.rotateX(Math.PI / 2); geos.push(wtRoof);
          var wtMesh = new THREE.Mesh(wtRoof, mRoof); wtMesh.position.set(wtx, wty, H + 3.75); wtMesh.renderOrder = 8; group.add(wtMesh);
        }
        // Rooftop festive tree near front corner
        var rtx = x0 + w * 0.26, rty = y0 - d * 0.22;
        cyl(0.08, 0.08, 0.45, rtx, rty, H + 0.24, mTrunk, 6);
        var rCone = new THREE.ConeGeometry(0.85, 2.3, 9); rCone.rotateX(Math.PI / 2); geos.push(rCone);
        var rTree = new THREE.Mesh(rCone, mLeaf); rTree.position.set(rtx, rty, H + 1.8); rTree.renderOrder = 8; group.add(rTree);
        sphere(0.13, rtx, rty, H + 3.05, mBrass, 8);
        glow(rtx, rty, H + 3.05, 1.6, 0.85);
      } else {
        // walls (the instanced walls are hidden while this one shows; its shingled roof and chimney stay)
        box(w, d, H, x0, y0, 0, mWall);
        var over = 0.55;
        // windows: frames + glowing panes on the front and sides
        var floors = Math.max(1, Math.floor((H - 0.3) / 2.9));
        var nWin = Math.max(1, Math.floor((w - 0.8) / 2.7)), spacing = w / nWin;
        for (var f = 0; f < floors; f++) {
          for (var i = 0; i < nWin; i++) {
            var cx = x0 - w / 2 + spacing * (i + 0.5);
            if (f === 0 && Math.abs(cx - dx) < 1.3) continue;
            var zb = f * 2.9 + 0.95;
            box(1.32, 0.12, 1.42, cx, front - 0.04, zb - 0.1, mTrim);
            box(1.08, 0.08, 1.2, cx, front - 0.1, zb, mGlow);
            box(0.06, 0.1, 1.2, cx, front - 0.14, zb, mTrim);
            box(1.08, 0.1, 0.06, cx, front - 0.14, zb + 0.6, mTrim);
            box(1.5, 0.35, 0.1, cx, front - 0.2, zb - 0.14, mTrim); // sill
          }
        }
        // door, frame, wreath, knob
        box(1.34, 0.16, 2.32, dx, front - 0.05, 0, mTrim);
        box(1.04, 0.12, 2.12, dx, front - 0.12, 0, mDoor);
        box(0.5, 0.06, 0.38, dx, front - 0.19, 1.55, mGlow);
        sphere(0.055, dx + 0.36, front - 0.24, 1.02, mBrass, 10);
        var tor = new THREE.TorusGeometry(0.3, 0.085, 8, 22); geos.push(tor);
        var wreath = new THREE.Mesh(tor, mWreath);
        wreath.rotation.x = Math.PI / 2; wreath.position.set(dx, front - 0.22, 1.5); wreath.renderOrder = 8; group.add(wreath);
        box(0.16, 0.05, 0.12, dx, front - 0.3, 1.18, mRibbon);
        for (var b = 0; b < 7; b++) {
          var ba = b / 7 * Math.PI * 2;
          sphere(0.035, dx + Math.cos(ba) * 0.3, front - 0.3, 1.5 + Math.sin(ba) * 0.3, mBulbs[b % 3], 6);
        }
        // porch: slab, steps, posts, little roof, lantern
        var pw = 2.6, pd = 1.7;
        box(pw, pd, 0.22, dx, front - pd / 2, 0, mStep);
        box(pw * 0.7, 0.5, 0.11, dx, front - pd - 0.25, 0, mStep);
        [-1, 1].forEach(function (s) { cyl(0.07, 0.07, 2.55, dx + s * (pw / 2 - 0.15), front - pd + 0.15, 0.22, mTrim, 8); });
        var pr = new THREE.BoxGeometry(pw + 0.4, pd + 0.4, 0.14); geos.push(pr);
        var porchRoof = new THREE.Mesh(pr, mRoof);
        porchRoof.position.set(dx, front - pd / 2 + 0.05, 2.85); porchRoof.rotation.x = -0.18; porchRoof.renderOrder = 8; group.add(porchRoof);
        box(0.22, 0.22, 0.32, dx - 0.95, front - 0.16, 2.0, mTrim);
        sphere(0.1, dx - 0.95, front - 0.2, 2.17, mGlow, 10);
        // eave string lights across the front, hanging in soft swags under the gutter
        var nb = Math.floor((w + 1) / 0.42);
        for (var k = 0; k <= nb; k++) {
          var bx = x0 - (w + 1) / 2 + k * (w + 1) / nb, sw = Math.sin((k % 6) / 6 * Math.PI);
          sphere(0.055, bx, front - over * 0.9, H - 0.12 - 0.16 * sw, mBulbs[k % 3], 6);
        }
        // path & bushes
        box(1.3, Math.max(0.5, front - (y0 - kid.lotD * 0.42) - pd), 0.04, dx, (front - pd + y0 - kid.lotD * 0.42) / 2, 0, mStep);
        [-1, 1].forEach(function (s) { sphere(0.55, dx + s * 2.1, front - 0.7, 0.4, mLeaf, 10); });
        // a decorated tree in the front garden, and a snowman when it is snowy
        var tx = dx + (dx < x0 ? 3.6 : -3.6);
        cyl(0.09, 0.09, 0.5, tx, front - 3.2, 0, mTrunk, 6);
        var cone = new THREE.ConeGeometry(0.85, 2.4, 9); cone.rotateX(Math.PI / 2); geos.push(cone);
        var tree = new THREE.Mesh(cone, mLeaf); tree.position.set(tx, front - 3.2, 1.65); tree.renderOrder = 8; group.add(tree);
        for (var j = 0; j < 16; j++) {
          var ta = j * 2.3, tz = 0.6 + (j / 16) * 1.9, tr = 0.8 * (1 - (tz - 0.45) / 2.4);
          sphere(0.05, tx + Math.cos(ta) * tr, front - 3.2 + Math.sin(ta) * tr, tz, mBulbs[j % 3], 6);
        }
        sphere(0.12, tx, front - 3.2, 2.9, mBrass, 8);
        if (kid.snow > 0.3) {
          var sx = dx - (dx < x0 ? -3.4 : 3.4) * 0.8, sy = front - 3.6;
          sphere(0.45, sx, sy, 0.42, mSnow, 14); sphere(0.33, sx, sy, 1.08, mSnow, 14); sphere(0.22, sx, sy, 1.55, mSnow, 12);
          sphere(0.035, sx - 0.08, sy - 0.2, 1.6, mDoor, 6); sphere(0.035, sx + 0.08, sy - 0.2, 1.6, mDoor, 6);
          cyl(0.035, 0.01, 0.2, sx, sy - 0.22, 1.52, mat(C.terra), 6).rotation.x = Math.PI / 2;
        }
        glow(dx - 0.95, front - 0.3, 2.17, 1.6, 1);
        for (var f2 = 0; f2 < floors; f2++) for (var i2 = 0; i2 < nWin; i2++) {
          var cx2 = x0 - w / 2 + spacing * (i2 + 0.5);
          if (f2 === 0 && Math.abs(cx2 - dx) < 1.3) continue;
          glow(cx2, front - 0.35, f2 * 2.9 + 1.55, 1.9, 0.38);
        }
      }

      // mailbox with the kid's name (and big name board for visitor wishes)
      var mx = dx + 2.4, my = y0 - kid.lotD * 0.42 + 0.8;
      cyl(0.05, 0.05, 1.05, mx, my, 0, mTrunk, 6);
      box(0.32, 0.48, 0.3, mx, my, 1.05, mat(C.door3));
      // a visitor's own house (Wishlist Globe's guestbook: kid.guest) gets a big name board on the post, readable
      // from the doorstep view; everyone else has the small plate on the mailbox
      var guest = !!kid.guest;
      var label = nameTexture(kid.name, guest);
      var lw = guest ? 1.3 : 0.46, lh = guest ? 0.42 : 0.17, lz = guest ? 1.72 : 1.2;
      if (guest) {
        cyl(0.05, 0.05, 0.62, mx, my, 1.35, mTrunk, 6);
        box(lw + 0.12, 0.07, lh + 0.12, mx, my - 0.02, lz - (lh + 0.12) / 2, mat(C.door3));
      }
      var lg = new THREE.PlaneGeometry(lw, lh); geos.push(lg);
      var lmat = new THREE.MeshBasicMaterial({ map: label, transparent: true }); mats.push(lmat);
      var lmesh = new THREE.Mesh(lg, lmat);
      lmesh.rotation.x = Math.PI / 2; lmesh.position.set(mx, guest ? my - 0.065 : my - 0.25, lz); lmesh.renderOrder = 9; group.add(lmesh);
      // glow sprites (additive points)
      var gg = new THREE.BufferGeometry(); geos.push(gg);
      gg.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      gg.setAttribute('aInfo', new THREE.Float32BufferAttribute(gInf, 2));
      var gm = lampMaterial(cityUniforms(fr)); mats.push(gm);
      var pts = new THREE.Points(gg, gm); pts.frustumCulled = false; pts.renderOrder = 10; group.add(pts);
      frameGroup.traverse(function (o) { o.frustumCulled = false; });
      scene.add(frameGroup);
      return { kid: kid, group: frameGroup, mats: mats, geos: geos, glowMat: gm, label: label };
    }

    function nameTexture(name, big) {
      var c = document.createElement('canvas');
      var cw = big ? 640 : 256, ch = big ? 208 : 96;
      c.width = cw; c.height = ch;
      var x = c.getContext('2d');
      x.fillStyle = C.trim; x.fillRect(0, 0, cw, ch);
      x.fillStyle = C.door3; x.font = '600 ' + (big ? 128 : 52) + 'px "WG Caveat", "Segoe Print", cursive';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(name, cw / 2, ch * 0.54, cw - 20);
      var t = new THREE.CanvasTexture(c);
      t.anisotropy = 4;
      return t;
    }

    function disposeHero() {
      if (!hero) return;
      scene.remove(hero.group);
      hero.mats.forEach(function (m) { m.dispose(); });
      hero.geos.forEach(function (g) { g.dispose(); });
      if (hero.label) hero.label.dispose();
      hero = null;
    }

    /* ------------------------------------------------------------ per frame */

    var focusKid = null, lastSweep = 0;

    function update(view, camera, t) {
      var span = view.span;
      var e = M, pm = camera.projectionMatrix.elements, vm = camera.matrixWorldInverse.elements;
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
        e[c * 4 + r] = pm[r] * vm[c * 4] + pm[4 + r] * vm[c * 4 + 1] + pm[8 + r] * vm[c * 4 + 2] + pm[12 + r] * vm[c * 4 + 3];
      }
      camPos.x = camera.position.x; camPos.y = camera.position.y; camPos.z = camera.position.z;
      Wpx = view.w; Hpx = view.h;
      focal = Hpx / (2 * Math.tan(camera.fov * geo.D2R / 2));

      shared.uTime.value = reduced ? 0 : t;
      shared.uTwilight.value = geo.smoothstep(30e3, 600, span);
      shared.uFogNear.value = view.dist * 1.05 + 20;   // same haze as the ground patch (earth.js)
      shared.uFogFar.value = view.dist * 4.2 + 200;
      shared.uSnow.value = places.snowFor(view.lat, view.lon);
      var amt = view.landFine ? geo.smoothstep(TOWN_SPAN, TOWN_SPAN * 0.55, span) : 0;
      shared.uAmt.value = amt;
      sharedRoofMat.uniforms.uSpan.value = span;

      var active = new Set();
      if (amt > 0.001) {
        var cities = places.cities();
        for (var i = 0; i < cities.length; i++) {
          var city = cities[i];
          var dKm = geo.greatCircleKm(view.lat, view.lon, city.lat, city.lon);
          var reach = span / 1000 * 2.6 + 25;
          if (dKm > reach) continue;
          places.rootOf(city);
          var L = layers.get(city.id);
          if (!L) { L = makeLayer(city); layers.set(city.id, L); }
          L.group.visible = true;
          L.lastUsed = t;
          active.add(city.id);
          // rebuild only when the view leaves what was built (it has a margin), the zoom moved a step, or splits
          // were left for the next frame; otherwise the last build is still right
          L.hardKey = view.w + 'x' + view.h + ',' + (heroKid ? heroKid.id : '') + ',' + (view.span < TREE_SPAN ? 1 : 0);
          var B = L.built, need = !B || L.pending || B.hard !== L.hardKey;
          // a zoom step refreshes the detail, but a fast dive or climb does so at most ~8 times a second
          if (!need && (view.span > B.span * 1.15 || view.span < B.span / 1.15)) need = !(t - L.builtAt < 0.12);
          if (!need) {
            var cv = places.viewInLayout(city, view, CV);
            need = cv.x0 < B.x0 || cv.y0 < B.y0 || cv.x1 > B.x1 || cv.y1 > B.y1;
          }
          if (need) { updateLayer(L, view, t); L.builtAt = t; }
          L.gm.uniforms.uSpan.value = view.span;
          L.lm.uniforms.uDpr.value = view.dpr; L.lm.uniforms.uFocal.value = focal; L.lm.uniforms.uMin.value = view.span < 3000 ? 1.0 : 1.6;
        }
      }
      layers.forEach(function (L, id) {
        if (active.has(id)) return;
        L.group.visible = false;
        if (t - L.lastUsed > 8) { disposeLayer(L); layers.delete(id); }
      });

      // farms near the target
      var farmIds = new Set();
      if (amt > 0.001 && span < 4000) {
        var dLat = span / 111e3 * 2.5 + 0.01, dLon = dLat / Math.max(0.2, Math.cos(view.lat * geo.D2R));
        var kids = places.ruralIn(view.lat - dLat, view.lat + dLat, geo.wrapLon(view.lon - dLon), geo.wrapLon(view.lon + dLon), 40);
        for (var k = 0; k < kids.length; k++) {
          var kid = kids[k], F = farms.get(kid.id);
          if (!F) { F = farmLayer(kid); farms.set(kid.id, F); }
          var wantHero = heroKid && heroKid.id === kid.id;
          if (F.hero !== !!wantHero) fillFarm(F);
          F.group.visible = true; F.lastUsed = t; farmIds.add(kid.id);
        }
      }
      farms.forEach(function (F, id) {
        if (farmIds.has(id)) return;
        F.group.visible = false;
        if (t - F.lastUsed > 6) { disposeFarm(F); farms.delete(id); }
      });

      // the road network around the view
      if (amt > 0.001 && geo.land.ready && view.lat < 80) updateRoads(view);
      else if (roads) roads.group.visible = false;

      // Santa's village, when the camera is near the pole
      var nearPole = amt > 0.001 && span < 60e3 && view.lat > 88;
      if (nearPole) {
        if (!village) village = buildVillage();
        var wantHeroElf = heroKid && heroKid.elf ? heroKid.id : '';
        if (village.heroId !== wantHeroElf) fillVillage(village);
        village.group.visible = true; village.lastUsed = t;
        village.lm.uniforms.uDpr.value = view.dpr; village.lm.uniforms.uFocal.value = focal;
        if (village.star && !reduced) village.star.rotation.z = t * 0.6;
      } else if (village) {
        village.group.visible = false;
        if (t - village.lastUsed > 8) disposeVillage();
      }

      // the hand-built house for the kid being visited
      var wantHeroKid = focusKid && span < HERO_SPAN && amt > 0.001 ? focusKid : null;
      // a visitor's house (kid.guest) shares its kid's id, so the name decides too
      if ((wantHeroKid && wantHeroKid.id) !== (heroKid && heroKid.id) || (wantHeroKid && wantHeroKid.name) !== (heroKid && heroKid.name)) {
        disposeHero();
        heroKid = wantHeroKid;
        if (heroKid) { var __h0 = performance.now(); hero = buildHero(heroKid); (window.__tl = window.__tl || []).push(['hero', Math.round(performance.now() - __h0)]); }
        layers.forEach(function (L) { L.houseSig = ''; });
      }
      if (hero) {
        hero.glowMat.uniforms.uDpr.value = view.dpr;
        hero.glowMat.uniforms.uFocal.value = focal;
      }
    }

    function setFocus(kid) { focusKid = kid; }

    function dispose() {
      layers.forEach(disposeLayer); layers.clear();
      farms.forEach(disposeFarm); farms.clear();
      disposeVillage();
      disposeHero();
      disposeRoads();
      scene.remove(keepers);
      disposables.forEach(function (d) { if (d && d.dispose) d.dispose(); });
      disposables.length = 0;
    }

    function debug() {
      var o = {};
      layers.forEach(function (L, id) { if (L.group.visible) o[id] = Object.assign({ houses: L.houses.geo.instanceCount, lamps: L.lamps.geo.drawRange.count }, L.stats); });
      if (roads && roads.group.visible) o.roads = roads.stats;
      return o;
    }

    return { update: update, setFocus: setFocus, dispose: dispose, debug: debug };
  }

  NWG.Town = Town;
})();
