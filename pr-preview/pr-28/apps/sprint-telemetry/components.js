/*
 * apps/sprint-telemetry/components.js
 * Zero-dependency vanilla ports of Daniel's handpicked elements:
 *   1. GradientASCII (React Bits) -> One continuous, scrollable living ASCII "paper sheet"
 *      that travels seamlessly with page scroll through distinct light formations
 *      (horizon -> pinch -> rise -> horizon -> eclipse), with gentle drift,
 *      cursor scramble trail, and click decode wave.
 *   2. InfiniteSpiral (React Bits)-> Sleek translucent hairline specimen carousel.
 *   3. Editorial craft primitives -> Rolling labels, clean headings, hairline buttons.
 */
(function () {
  'use strict';

  var clamp = function (v, min, max) { return Math.min(max, Math.max(min, v)); };

  function parseCssColor(value) {
    var probe = parseCssColor._ctx || (parseCssColor._ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }));
    if (!probe) return [0, 0, 0, 1];
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000000';
    probe.fillStyle = String(value || '#000000');
    probe.fillRect(0, 0, 1, 1);
    var d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
  }

  function toLinear(v) {
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function toLab(rgb) {
    var lr = toLinear(rgb[0]), lg = toLinear(rgb[1]), lb = toLinear(rgb[2]);
    var l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    var m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    var s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    ];
  }

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function linkProgram(gl, vertSrc, fragSrc) {
    var v = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    var f = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    var prog = gl.createProgram();
    if (!v || !f || !prog) {
      if (v) gl.deleteShader(v);
      if (f) gl.deleteShader(f);
      if (prog) gl.deleteProgram(prog);
      return null;
    }
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    var uniforms = {};
    var count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < count; i++) {
      var info = gl.getActiveUniform(prog, i);
      if (!info) continue;
      var name = info.name.replace(/\[0\]$/, '');
      uniforms[name] = gl.getUniformLocation(prog, name);
    }
    return { program: prog, uniforms: uniforms };
  }

  /* ========================================================================
   * 1. GradientASCII — One Continuous Scrollable Sheet of Living Paper
   *    Every formation (horizon, pinch, rise, drift, eclipse) is anchored
   *    at its own vertical coordinate along the tall document sheet, so
   *    scrolling moves smoothly down the paper while the light gently lives.
   * ====================================================================== */

  var GA_VERT = [
    '#version 300 es',
    'out vec2 vUv;',
    'void main(){',
    '  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));',
    '  vUv = p;',
    '  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  var GA_COMMON = [
    'float hash12(vec2 p) {',
    '  vec3 q = fract(vec3(p.xyx) * 0.1031);',
    '  q += dot(q, q.yzx + 33.33);',
    '  return fract((q.x + q.y) * q.z);',
    '}'
  ].join('\n');

  var GA_FIELD = [
    '#version 300 es',
    'precision highp float;',
    'precision highp int;',
    'uniform float uAspect, uTime, uScale, uSoftness, uFlow, uRadius, uIntro, uFrame, uScrollVh;',
    'uniform float uCenters[5];',
    'uniform int uCount, uClickEffect;',
    'uniform vec3 uRamp[8];',
    'uniform vec2 uSeed;',
    'uniform vec4 uTrail[24];',
    'uniform vec4 uClicks[4];',
    'in vec2 vUv;',
    'layout(location = 0) out vec4 outColor;',
    'layout(location = 1) out vec4 outAux;',
    GA_COMMON,
    'vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(0.1031,0.103,0.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy)*2.0-1.0; }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);',
    '  return 0.5 + 0.5 * mix(mix(dot(hash22(i),f), dot(hash22(i+vec2(1.0,0.0)), f-vec2(1.0,0.0)), u.x),',
    '    mix(dot(hash22(i+vec2(0.0,1.0)), f-vec2(0.0,1.0)), dot(hash22(i+vec2(1.0,1.0)), f-vec2(1.0,1.0)), u.x), u.y); }',
    'vec3 labToRgb(vec3 lab){',
    '  float l = lab.x + 0.3963377774*lab.y + 0.2158037573*lab.z;',
    '  float m = lab.x - 0.1055613458*lab.y - 0.0638541728*lab.z;',
    '  float s = lab.x - 0.0894841775*lab.y - 1.2914855480*lab.z;',
    '  l = l*l*l; m = m*m*m; s = s*s*s;',
    '  return vec3(4.0767416621*l - 3.3077115913*m + 0.2309699292*s,',
    '    -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,',
    '    -0.0041960863*l - 0.7034186147*m + 1.7076147010*s);',
    '}',
    'vec3 encode(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4))-0.055, step(0.0031308, c)); }',
    'float fHorizon(vec2 p, float time){',
    '  float span = 0.5 * max(uAspect, 1.0);',
    '  float x = p.x / span;',
    '  float arch = -0.18 - 0.14 * x * x + 0.02 * sin(time * 0.5);',
    '  float dy = p.y - arch;',
    '  float band = exp(-pow((dy - 0.16) / 0.36, 2.0)) * 0.95;',
    '  float env = exp(-pow(p.y / 0.75, 2.0));',
    '  return band * env * 1.2;',
    '}',
    'float fPinch(vec2 p, float time){',
    '  float span = 0.5 * max(uAspect, 0.75);',
    '  float x = p.x / span;',
    '  float sway = 0.03 * sin(x * 1.5 + time * 0.45);',
    '  float width = (0.16 + 0.22 * x * x) * (1.0 + 0.05 * sin(time * 0.65));',
    '  float y = abs(p.y - sway) / width;',
    '  return exp(-pow(y, 2.0)) * (0.46 + 0.54 * exp(-x * x * 1.3)) * 0.99;',
    '}',
    'float fRise(vec2 p, float time){',
    '  float wide = max(uAspect, 0.9);',
    '  vec2 c = vec2(0.18 * wide + 0.05 * sin(time * 0.38) * wide, -0.22);',
    '  float d = length((p - c) / vec2(0.86 * wide, 0.62));',
    '  return clamp(pow(clamp(1.0 - d, 0.0, 1.0), 0.95) * 0.95, 0.0, 1.0);',
    '}',
    'float fDiagonal(vec2 p, float time){',
    '  float span = 0.5 * max(uAspect, 1.0);',
    '  float x = p.x / span;',
    '  float ridge = p.y - (0.18 * x + 0.03 * sin(x * 2.0 - time * 0.4));',
    '  return exp(-pow(ridge / 0.26, 2.0)) * exp(-pow(p.y / 0.78, 2.0)) * 0.78;',
    '}',
    'float fEclipse(vec2 p, float time){',
    '  float fit = min(1.0, uAspect * 1.2);',
    '  float r = 0.25 * fit * (1.0 + 0.015 * sin(time * 0.6));',
    '  float d = length(p);',
    '  float ring = exp(-pow((d - r) / (0.095 * fit), 2.0)) * 0.92;',
    '  float outer = exp(-max(d - r, 0.0) / (0.34 * fit)) * 0.54 * smoothstep(r * 0.75, r * 1.05, d);',
    '  return clamp(max(ring, outer), 0.0, 1.0);',
    '}',
    'vec4 tone(float t){',
    '  float x = smoothstep(0.06, 1.0, t) * float(uCount - 1);',
    '  int index = int(floor(x));',
    '  return vec4(mix(uRamp[index], uRamp[min(index + 1, uCount - 1)], fract(x)), smoothstep(0.0, 0.26, t));',
    '}',
    'void main(){',
    '  vec2 screenP = (vUv - 0.5) * vec2(uAspect, 1.0);',
    '  float docY = uScrollVh + (1.0 - vUv.y);',
    '  float time = uTime;',
    '  vec2 worldQ = vec2(screenP.x, -docY) / uScale;',
    '  vec2 warp = vec2(noise(worldQ*1.35 + uSeed + vec2(0.0, time*0.14)), noise(worldQ*1.35 + uSeed.yx + vec2(4.3, -time*0.12))) - 0.5;',
    '  vec2 wOff = warp * uFlow * 0.20;',
    '  float wx = screenP.x + wOff.x;',
    '  float wy = docY - wOff.y;',
    '  float amb = 0.26 + 0.22 * noise(vec2(wx * 1.15, wy * 1.05) + vec2(time * 0.06, -time * 0.04));',
    '  float s0 = fHorizon(vec2(wx, uCenters[0] - wy), time);',
    '  float s1 = fPinch(vec2(wx, uCenters[1] - wy), time);',
    '  float s2 = fRise(vec2(wx, uCenters[2] - wy), time);',
    '  float s3 = fDiagonal(vec2(wx, uCenters[3] - wy), time);',
    '  float s4 = fEclipse(vec2(wx, uCenters[4] - wy), time);',
    '  float fieldVal = clamp(max(amb, max(s0, max(s1, max(s2, max(s3, s4))))), 0.0, 1.0);',
    '  float reveal = clamp(uIntro, 0.0, 1.0);',
    '  float scramble = 0.0;',
    '  for (int i = 0; i < 24; i++){',
    '    vec4 point = uTrail[i];',
    '    if (point.z <= 0.0) continue;',
    '    vec2 d = screenP - point.xy;',
    '    scramble = max(scramble, point.z * exp(-dot(d, d) / (uRadius * uRadius)));',
    '  }',
    '  for (int i = 0; i < 4; i++){',
    '    vec4 c = uClicks[i];',
    '    if (c.w <= 0.0) continue;',
    '    float d = length(screenP - c.xy);',
    '    if (uClickEffect == 1) scramble = max(scramble, exp(-pow((d - c.z * 0.78) / 0.055, 2.0)) * c.w);',
    '  }',
    '  vec4 mixed = tone(fieldVal * mix(0.72, 1.0, reveal));',
    '  vec3 color = encode(labToRgb(mixed.rgb));',
    '  float alpha = mixed.a * reveal;',
    '  float dither = (hash12(gl_FragCoord.xy + uFrame * 13.7) - 0.5) / 255.0;',
    '  outColor = clamp(vec4(color * alpha + dither, alpha + dither), 0.0, 1.0);',
    '  outAux = vec4(reveal, scramble, 0.0, 1.0);',
    '}'
  ].join('\n');

  var GA_GLYPHS = [
    'uniform sampler2D uField, uAux, uAtlas;',
    'uniform vec2 uResolution, uCell, uOffset, uAtlasGrid;',
    'uniform float uCount, uDensity, uOpacity, uFlicker, uDepth, uGlyphTime, uSeedValue, uScrollPx;',
    GA_COMMON,
    'float sampleGlyph(float index, vec2 local, vec2 coord, float soft){',
    '  float column = mod(index, uAtlasGrid.x);',
    '  float row = floor(index / uAtlasGrid.x);',
    '  vec2 atlasUv = vec2((column + local.x) / uAtlasGrid.x, (row + 1.0 - local.y) / uAtlasGrid.y);',
    '  vec2 continuous = coord / uAtlasGrid;',
    '  float scale = exp2(soft);',
    '  return textureGrad(uAtlas, atlasUv, dFdx(continuous) * scale, dFdy(continuous) * scale).a;',
    '}',
    'vec4 glyphAt(vec2 px){',
    '  vec2 paperPx = vec2(px.x, px.y - uScrollPx);',
    '  vec2 coord = (paperPx - uOffset) / uCell;',
    '  vec2 cell = floor(coord);',
    '  vec2 local = coord - cell;',
    '  vec2 screenCellPx = (cell + 0.5) * uCell + uOffset + vec2(0.0, uScrollPx);',
    '  vec2 uv = clamp(screenCellPx / uResolution, vec2(0.0), vec2(1.0));',
    '  vec4 field = texture(uField, uv);',
    '  vec4 aux = texture(uAux, uv);',
    '  float value = dot(field.rgb, vec3(0.2126, 0.7152, 0.0722));',
    '  float pick = hash12(cell + uSeedValue * 7.31);',
    '  float level = hash12(cell * 1.73 + 4.1 + uSeedValue);',
    '  float tick = floor(uGlyphTime * 6.0 + level * 7.0);',
    '  float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.32 + (level - 0.5) * 0.1;',
    '  float tone = clamp(pow(value, 0.75) + wobble, 0.0, 1.0);',
    '  float index = floor(tone * (uCount - 1.0) + 0.5);',
    '  float decode = max(aux.g, 1.0 - aux.r);',
    '  if (decode > 0.02){',
    '    float frame = floor(uGlyphTime * 18.0);',
    '    if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));',
    '  }',
    '  float present = step(pick, uDensity * mix(1.0, 0.48 + tone * 0.9, 0.52));',
    '  float cutoff = smoothstep(0.015, 0.07, value);',
    '  float focus = step(hash12(cell * 0.71 + 9.2 + uSeedValue), uDepth);',
    '  float coverage = sampleGlyph(index, local, coord, focus * 1.1);',
    '  float alpha = uOpacity * present * cutoff * coverage * mix(1.0, 0.45 + 0.55 * level, 0.45) * (1.0 - focus * 0.4);',
    '  vec3 light = field.rgb * 0.85 + vec3(0.06) * field.a;',
    '  return vec4(light * alpha, 0.76 * field.a * alpha);',
    '}'
  ].join('\n');

  var GA_HALO = '#version 300 es\nprecision highp float;\nuniform float uDownscale;\nin vec2 vUv;\nout vec4 outColor;\n' +
    GA_GLYPHS + '\nvoid main(){ outColor = glyphAt(gl_FragCoord.xy * uDownscale); }';

  var GA_BLUR = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uSource; uniform vec2 uStep; in vec2 vUv; out vec4 outColor;',
    'void main(){',
    '  vec4 sum = texture(uSource, vUv) * 0.2270270270;',
    '  sum += texture(uSource, vUv + uStep * 1.3846153846) * 0.3162162162;',
    '  sum += texture(uSource, vUv - uStep * 1.3846153846) * 0.3162162162;',
    '  sum += texture(uSource, vUv + uStep * 3.2307692308) * 0.0702702703;',
    '  sum += texture(uSource, vUv - uStep * 3.2307692308) * 0.0702702703;',
    '  outColor = sum;',
    '}'
  ].join('\n');

  var GA_COMPOSITE = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uHalo; uniform float uGlow, uGradient, uGrain, uFrame;',
    'in vec2 vUv; out vec4 outColor;',
    GA_GLYPHS,
    'void main(){',
    '  vec4 base = texture(uField, vUv) * uGradient;',
    '  vec4 glyph = glyphAt(gl_FragCoord.xy);',
    '  vec4 halo = texture(uHalo, vUv) * uGlow;',
    '  vec4 color = base + glyph + halo;',
    '  float grain = (hash12(gl_FragCoord.xy + uFrame * vec2(17.0, 59.0)) + hash12(gl_FragCoord.xy * 1.31 + uFrame * 7.0) - 1.0) * uGrain;',
    '  color.rgb += grain * (0.25 + clamp(color.a, 0.0, 1.0)) * 0.36;',
    '  color.a = clamp(color.a, 0.0, 1.0);',
    '  color.rgb = clamp(color.rgb, 0.0, color.a);',
    '  outColor = color;',
    '}'
  ].join('\n');

  function createGradientASCII(container, ctx, opts) {
    opts = opts || {};
    var canvas = document.createElement('canvas');
    canvas.className = 'st-ascii-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    var gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false
    });
    if (!gl) return createGradientASCIIFallback(canvas, container, ctx);

    var fieldProg = linkProgram(gl, GA_VERT, GA_FIELD);
    var haloProg = linkProgram(gl, GA_VERT, GA_HALO);
    var blurProg = linkProgram(gl, GA_VERT, GA_BLUR);
    var compProg = linkProgram(gl, GA_VERT, GA_COMPOSITE);
    if (!fieldProg || !haloProg || !blurProg || !compProg) {
      [fieldProg, haloProg, blurProg, compProg].forEach(function (p) { if (p) gl.deleteProgram(p.program); });
      return createGradientASCIIFallback(canvas, container, ctx);
    }

    var vao = gl.createVertexArray();
    function makeTarget(count) {
      var textures = [];
      for (var i = 0; i < count; i++) {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        textures.push(tex);
      }
      return { textures: textures, framebuffer: gl.createFramebuffer(), width: 0, height: 0 };
    }
    function sizeTarget(target, w, h) {
      if (target.width === w && target.height === h) return;
      target.width = w; target.height = h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      target.textures.forEach(function (tex, i) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tex, 0);
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    var fieldTarget = makeTarget(2), haloA = makeTarget(1), haloB = makeTarget(1);

    var chars = opts.characters || ' .:=+xX0S8#@';
    var charList = chars.split('').filter(function (c, i, a) { return a.indexOf(c) === i && c !== '\n' && c !== '\r'; });
    if (!charList.length) charList.push(' ');
    var ATLAS_W = 60, ATLAS_H = 100, COLS = Math.min(16, charList.length), ROWS = Math.ceil(charList.length / COLS);
    var atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = ATLAS_W * COLS; atlasCanvas.height = ATLAS_H * ROWS;
    var actx = atlasCanvas.getContext('2d');
    if (actx) {
      actx.font = '300 ' + Math.round(ATLAS_H * 0.78) + 'px ' + (ctx.token('--font-mono') || 'monospace');
      actx.textAlign = 'center'; actx.textBaseline = 'middle'; actx.fillStyle = '#fff';
      charList.forEach(function (ch, idx) {
        actx.fillText(ch, (idx % COLS) * ATLAS_W + ATLAS_W / 2, Math.floor(idx / COLS) * ATLAS_H + ATLAS_H / 2 + 3);
      });
    }
    var atlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    var ramp = new Float32Array(24);
    var paletteColors = [
      ctx.token('--st-ascii-0') || '#091b25',
      ctx.token('--st-ascii-1') || '#113e4f',
      ctx.token('--st-ascii-2') || '#2c8a9b',
      ctx.token('--st-ascii-3') || '#79cad7'
    ];
    paletteColors.forEach(function (c, i) {
      var lab = toLab(parseCssColor(c));
      ramp[i * 3] = lab[0]; ramp[i * 3 + 1] = lab[1]; ramp[i * 3 + 2] = lab[2];
    });

    var reduce = ctx.env.reducedMotion;
    var view = { width: 1, height: 1, ratio: 1 };
    var weatherCfg = { speed: 0.55, flow: 0.48, flicker: 0.14, opacity: 0.96 };
    var trailData = new Float32Array(24 * 4), clickData = new Float32Array(4 * 4);
    var trail = [], clicks = [];
    var time = 0, glyphTime = 0, introClock = reduce ? 1 : 0.78, frameSeed = 0, grainClock = 0;
    var visible = true, disposed = false;

    // Paper scroll state: scroll position in pixels & document-space centers (in viewport-heights)
    var scrollTopPx = 0;
    var centersVh = new Float32Array([0.42, 1.45, 2.55, 3.55, 4.6]);

    function setWeather(mode) {
      if (mode === 'blizzard') { weatherCfg.speed = 0.95; weatherCfg.flow = 0.72; weatherCfg.flicker = 0.22; }
      else if (mode === 'snow') { weatherCfg.speed = 0.72; weatherCfg.flow = 0.58; weatherCfg.flicker = 0.18; }
      else { weatherCfg.speed = 0.55; weatherCfg.flow = 0.48; weatherCfg.flicker = 0.14; }
    }

    function setScrollPaper(topPx, sectionCenterPxList) {
      scrollTopPx = Math.max(0, topPx || 0);
      var vh = Math.max(1, view.height);
      if (Array.isArray(sectionCenterPxList) && sectionCenterPxList.length >= 5) {
        for (var i = 0; i < 5; i++) {
          centersVh[i] = sectionCenterPxList[i] / vh;
        }
      }
    }

    function bindGlyphs(prog, w, h) {
      var u = prog.uniforms;
      var cellH = 17 * view.ratio, cellW = cellH * (ATLAS_W / ATLAS_H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[0]); gl.uniform1i(u.uField, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[1]); gl.uniform1i(u.uAux, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(u.uAtlas, 2);
      gl.uniform2f(u.uResolution, w, h);
      gl.uniform2f(u.uCell, cellW, cellH);
      gl.uniform2f(u.uOffset, (w - Math.ceil(w / cellW) * cellW) / 2, (h - Math.ceil(h / cellH) * cellH) / 2);
      gl.uniform2f(u.uAtlasGrid, COLS, ROWS);
      gl.uniform1f(u.uCount, charList.length);
      gl.uniform1f(u.uDensity, 0.86);
      gl.uniform1f(u.uOpacity, weatherCfg.opacity);
      gl.uniform1f(u.uFlicker, reduce ? 0 : weatherCfg.flicker);
      gl.uniform1f(u.uDepth, 0.08);
      gl.uniform1f(u.uGlyphTime, glyphTime);
      gl.uniform1f(u.uSeedValue, 2.0);
      gl.uniform1f(u.uScrollPx, scrollTopPx * view.ratio);
    }

    function draw() {
      if (disposed || gl.isContextLost()) return;
      var aspect = view.width / Math.max(1, view.height);
      var scrollVh = scrollTopPx / Math.max(1, view.height);

      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fieldTarget.framebuffer);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.viewport(0, 0, fieldTarget.width, fieldTarget.height);
      gl.useProgram(fieldProg.program);
      var fu = fieldProg.uniforms;
      gl.uniform1f(fu.uAspect, aspect);
      gl.uniform1f(fu.uTime, time);
      gl.uniform1f(fu.uScrollVh, scrollVh);
      gl.uniform1fv(fu.uCenters, centersVh);
      gl.uniform3fv(fu.uRamp, ramp);
      gl.uniform1i(fu.uCount, paletteColors.length);
      gl.uniform1f(fu.uScale, 1.12);
      gl.uniform1f(fu.uSoftness, 0.6);
      gl.uniform1f(fu.uFlow, weatherCfg.flow);
      gl.uniform2f(fu.uSeed, 3.17, 1.91);
      gl.uniform4fv(fu.uTrail, trailData);
      gl.uniform1f(fu.uRadius, 0.11);
      gl.uniform4fv(fu.uClicks, clickData);
      gl.uniform1i(fu.uClickEffect, 1);
      gl.uniform1f(fu.uIntro, introClock);
      gl.uniform1f(fu.uFrame, frameSeed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, haloA.framebuffer);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.viewport(0, 0, haloA.width, haloA.height);
      gl.useProgram(haloProg.program);
      bindGlyphs(haloProg, canvas.width, canvas.height);
      gl.uniform1f(haloProg.uniforms.uDownscale, canvas.width / Math.max(1, haloA.width));
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(blurProg.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(blurProg.uniforms.uSource, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, haloB.framebuffer);
      gl.bindTexture(gl.TEXTURE_2D, haloA.textures[0]);
      gl.uniform2f(blurProg.uniforms.uStep, 1 / Math.max(1, haloA.width), 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, haloA.framebuffer);
      gl.bindTexture(gl.TEXTURE_2D, haloB.textures[0]);
      gl.uniform2f(blurProg.uniforms.uStep, 0, 1 / Math.max(1, haloA.height));
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(compProg.program);
      bindGlyphs(compProg, canvas.width, canvas.height);
      var cu = compProg.uniforms;
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, haloA.textures[0]);
      gl.uniform1i(cu.uHalo, 3);
      gl.uniform1f(cu.uGlow, 0.32);
      gl.uniform1f(cu.uGradient, 0.84);
      gl.uniform1f(cu.uGrain, 0.06);
      gl.uniform1f(cu.uFrame, frameSeed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function resize() {
      view.width = Math.max(1, container.clientWidth);
      view.height = Math.max(1, container.clientHeight);
      view.ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(view.width * view.ratio));
      canvas.height = Math.max(1, Math.round(view.height * view.ratio));
      sizeTarget(fieldTarget, Math.max(1, Math.round(canvas.width / 2)), Math.max(1, Math.round(canvas.height / 2)));
      var hw = Math.max(1, Math.round(canvas.width / 4)), hh = Math.max(1, Math.round(canvas.height / 4));
      sizeTarget(haloA, hw, hh); sizeTarget(haloB, hw, hh);
      draw();
    }

    function locate(e) {
      var r = container.getBoundingClientRect();
      var x = (e.clientX - r.left) / Math.max(1, r.width);
      var y = 1 - (e.clientY - r.top) / Math.max(1, r.height);
      var asp = r.width / Math.max(1, r.height);
      return { inside: x >= 0 && x <= 1 && y >= 0 && y <= 1, x: (x - 0.5) * asp, y: y - 0.5 };
    }

    ctx.on(window, 'pointermove', function (e) {
      if (reduce) return;
      var p = locate(e);
      if (!p.inside) return;
      var head = trail[0];
      if (head && Math.hypot(p.x - head.x, p.y - head.y) < 0.015) return;
      trail.unshift({ x: p.x, y: p.y, age: 0 });
      if (trail.length > 24) trail.length = 24;
    }, { passive: true });

    ctx.on(window, 'pointerdown', function (e) {
      if (reduce) return;
      var p = locate(e);
      if (!p.inside) return;
      clicks.unshift({ x: p.x, y: p.y, age: 0 });
      if (clicks.length > 4) clicks.length = 4;
    }, { passive: true });

    var ro = new ResizeObserver(resize); ro.observe(container);
    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (en) { return en.isIntersecting; }); });
    io.observe(container);

    resize();
    ctx.frame(function (rawDt) {
      if (disposed || !visible || document.hidden) return;
      var dt = clamp(rawDt, 0.001, 0.05);
      if (!reduce) {
        time += dt * weatherCfg.speed * 0.5;
        glyphTime += dt * 0.38;
        introClock = Math.min(1, introClock + dt / 0.85);
      } else {
        introClock = 1;
      }
      grainClock += dt;
      if (!reduce && grainClock > 1 / 24) { grainClock = 0; frameSeed = (frameSeed + 1) % 97; }

      trail.forEach(function (pt) { pt.age += dt; });
      while (trail.length && trail[trail.length - 1].age > 0.7) trail.pop();
      for (var i = 0; i < 24; i++) {
        var pt = trail[i];
        if (!pt) { trailData[i * 4 + 2] = 0; continue; }
        var k = 1 - pt.age / 0.7;
        trailData.set([pt.x, pt.y, k * k, 0], i * 4);
      }

      clicks.forEach(function (c) { c.age += dt; });
      while (clicks.length && clicks[clicks.length - 1].age > 1.2) clicks.pop();
      for (var j = 0; j < 4; j++) {
        var cl = clicks[j];
        if (!cl) { clickData[j * 4 + 3] = 0; continue; }
        var t = cl.age / 1.2;
        clickData.set([cl.x, cl.y, t, 1 - t], j * 4);
      }
      draw();
    });

    ctx.cleanup(function () {
      disposed = true; ro.disconnect(); io.disconnect();
      [fieldTarget, haloA, haloB].forEach(function (t) {
        t.textures.forEach(function (tx) { gl.deleteTexture(tx); });
        gl.deleteFramebuffer(t.framebuffer);
      });
      gl.deleteTexture(atlasTex); gl.deleteVertexArray(vao);
      [fieldProg, haloProg, blurProg, compProg].forEach(function (p) { gl.deleteProgram(p.program); });
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    });

    return { setWeather: setWeather, setScrollPaper: setScrollPaper };
  }

  function createGradientASCIIFallback(canvas, container, ctx) {
    var c2d = canvas.getContext('2d'), glyphs = ' .:=+xX0S8#@', visible = true, t = 0, scrollPx = 0;
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(container.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(container.clientHeight * dpr));
    }
    var ro = new ResizeObserver(resize); ro.observe(container);
    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (e) { return e.isIntersecting; }); });
    io.observe(container); resize();
    ctx.frame(function (rawDt) {
      if (!visible || !c2d) return;
      var dt = clamp(rawDt, 0.001, 0.05);
      if (!ctx.env.reducedMotion) t += dt * 0.4;
      var w = canvas.width, h = canvas.height;
      c2d.clearRect(0, 0, w, h);
      c2d.fillStyle = ctx.token('--st-ascii-2') || '#2c8a9b';
      c2d.font = '14px monospace';
      for (var y = 18; y < h; y += 18) {
        for (var x = 18; x < w; x += 18) {
          var v = 0.5 + 0.5 * Math.sin(x * 0.015 + t) * Math.cos((y + scrollPx) * 0.018 - t * 0.6);
          if (v < 0.25) continue;
          c2d.globalAlpha = (v - 0.25) * 0.55;
          c2d.fillText(glyphs[Math.min(glyphs.length - 1, Math.floor(v * glyphs.length))], x, y);
        }
      }
      c2d.globalAlpha = 1;
    });
    ctx.cleanup(function () { ro.disconnect(); io.disconnect(); });
    return { setWeather: function () {}, setScrollPaper: function (top) { scrollPx = top || 0; } };
  }

  /* ========================================================================
   * 2. InfiniteSpiral (Translucent Hairline Specimen Carousel)
   * ====================================================================== */

  function createInfiniteSpiral(container, ctx, scrollEl, items) {
    container.innerHTML = '<div class="st-spiral__stage" role="list" aria-label="Sprint highlight plates"></div>';
    var stage = container.querySelector('.st-spiral__stage');
    var cardW = 210, cardH = 152, spacingX = 232;
    var cards = items.map(function (item) {
      var el = document.createElement('div');
      el.className = 'st-spiral__item';
      el.style.width = cardW + 'px';
      el.style.height = cardH + 'px';
      el.setAttribute('role', 'listitem');
      el.innerHTML =
        '<div class="st-plate-top"><span>' + item.index + '</span><span>' + item.category + '</span></div>' +
        '<div><div class="st-plate-val">' + item.value + '</div><div class="st-plate-title">' + item.title + '</div></div>' +
        '<div class="st-plate-sub">' + item.subline + '</div>';
      stage.appendChild(el);
      return el;
    });

    var progress = 0, targetProgress = 0, autoSpeed = 0, hovered = false, visible = true, dragging = false, lastX = 0;
    var lastScrollY = scrollEl ? scrollEl.scrollTop : 0;

    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (e) { return e.isIntersecting; }); });
    io.observe(container);

    if (scrollEl) {
      ctx.on(scrollEl, 'scroll', function () {
        var next = scrollEl.scrollTop, dy = next - lastScrollY;
        lastScrollY = next;
        if (!visible || dy === 0) return;
        targetProgress += clamp(dy / 260, -0.8, 0.8);
      }, { passive: true });
    }

    ctx.on(container, 'mouseenter', function () { hovered = true; });
    ctx.on(container, 'mouseleave', function () { hovered = false; });
    ctx.on(container, 'pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true; lastX = e.clientX; targetProgress = progress;
      container.setPointerCapture(e.pointerId);
    });
    ctx.on(container, 'pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX; lastX = e.clientX;
      targetProgress -= dx / spacingX;
    });
    var stopDrag = function (e) {
      if (!dragging) return; dragging = false;
      if (container.hasPointerCapture(e.pointerId)) container.releasePointerCapture(e.pointerId);
    };
    ctx.on(container, 'pointerup', stopDrag);
    ctx.on(container, 'pointercancel', stopDrag);

    ctx.frame(function (rawDt) {
      if (!visible) return;
      var dt = clamp(rawDt, 0.001, 0.05);
      var desired = (!ctx.env.reducedMotion && !dragging && !hovered) ? 0.2 : 0;
      autoSpeed += (desired - autoSpeed) * (1 - Math.exp(-dt * 7));
      targetProgress += autoSpeed * dt;
      progress += (targetProgress - progress) * (1 - Math.exp(-dt * (dragging ? 20 : 10)));

      var count = cards.length, half = count / 2;
      for (var i = 0; i < count; i++) {
        var offset = ((i - progress + half) % count + count) % count - half;
        var dist = Math.abs(offset);
        var x = offset * spacingX;
        var z = -dist * 48;
        var scale = Math.max(0.84, 1 - dist * 0.06);
        var opacity = clamp(1 - Math.max(0, dist - 2.15) * 0.65, 0, 1);

        var card = cards[i];
        card.style.transform = 'translate(-50%,-50%) translate3d(' + x.toFixed(1) + 'px,0,' + z.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
        card.style.opacity = opacity.toFixed(3);
        card.style.zIndex = String(100 - Math.round(dist * 10));
      }
    });

    ctx.cleanup(function () { io.disconnect(); });
  }

  /* ========================================================================
   * 3. Editorial Craft Primitives (Rolling Labels, Hairline Buttons)
   * ====================================================================== */

  function mountRevealHeading(headEl) {
    headEl.classList.add('is-revealed');
  }

  function createRollingLabel(text) {
    var wrap = document.createElement('span');
    wrap.className = 'st-roll';
    wrap.innerHTML = '<span></span><span aria-hidden="true"></span>';
    wrap.children[0].textContent = text;
    wrap.children[1].textContent = text;
    return wrap;
  }

  function createInkButton(label, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'st-ink-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  window.__NOEL_ST_COMPONENTS = {
    createGradientASCII: createGradientASCII,
    createInfiniteSpiral: createInfiniteSpiral,
    mountRevealHeading: mountRevealHeading,
    createRollingLabel: createRollingLabel,
    createInkButton: createInkButton
  };
})();
