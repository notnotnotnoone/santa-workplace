/*
 * apps/sprint-telemetry/components.js
 * Zero-dependency vanilla ports of Daniel's 4 handpicked elements:
 *   1. GradientASCII (React Bits) -> WebGL2 multi-pass ASCII horizon
 *   2. MicroSlats (React Bits)    -> Raw WebGL2 fluid-driven equalizer wall (no ogl)
 *   3. InfiniteSpiral (React Bits)-> 3D CSS helix of editorial SVG specimen plates
 *   4. Elias Craft Primitives (21st.dev) -> MaskedWord kerning, rolling labels, ink buttons, wax seal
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
    var d = probe.getImageData(0, 0, 1, 1).data;
    probe.fillRect(0, 0, 1, 1);
    d = probe.getImageData(0, 0, 1, 1).data;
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
   * 1. GradientASCII (WebGL2 port)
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
    'uniform float uAspect, uTime, uScale, uSoftness, uFlow, uRadius, uIntro, uFrame;',
    'uniform int uShape, uCount, uClickEffect;',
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
    'vec3 horizon(vec2 p, float time, out float order){',
    '  float span = 0.5 * max(uAspect, 1.0);',
    '  float x = p.x / span;',
    '  float arch = -0.17 - 0.2 * x * x + 0.02 * sin(time * 0.6);',
    '  float soft = mix(0.05, 0.22, uSoftness);',
    '  float edge = p.y - arch;',
    '  float rim = 0.38 * smoothstep(-soft, 0.42, edge);',
    '  vec2 sun = vec2(0.08 * sin(time * 0.31) * span, 0.58);',
    '  float spread = length((p - sun) / vec2(0.95 * span, 0.75));',
    '  float sky = mix(0.55, 1.0, smoothstep(0.2, 0.95, spread));',
    '  order = clamp(edge * 1.3, 0.0, 1.0);',
    '  return vec3(rim, sky, smoothstep(0.18, 0.62, edge));',
    '}',
    'vec4 tone(float t){',
    '  float x = smoothstep(0.3, 1.0, t) * float(uCount - 1);',
    '  int index = int(floor(x));',
    '  return vec4(mix(uRamp[index], uRamp[min(index + 1, uCount - 1)], fract(x)), smoothstep(0.0, 0.38, t));',
    '}',
    'void main(){',
    '  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);',
    '  float time = uTime;',
    '  vec2 q = p / uScale;',
    '  vec2 warp = vec2(noise(q*1.6 + uSeed + vec2(0.0, time*0.3)), noise(q*1.6 + uSeed.yx + vec2(4.3, -time*0.24))) - 0.5;',
    '  q += warp * uFlow * 0.18;',
    '  float order = 0.0;',
    '  vec3 shape = horizon(q, time, order);',
    '  float reveal = clamp((uIntro * 1.45 - order) / 0.45, 0.0, 1.0);',
    '  reveal = reveal * reveal * (3.0 - 2.0 * reveal);',
    '  float scramble = 0.0;',
    '  for (int i = 0; i < 24; i++){',
    '    vec4 point = uTrail[i];',
    '    if (point.z <= 0.0) continue;',
    '    vec2 d = p - point.xy;',
    '    scramble = max(scramble, point.z * exp(-dot(d, d) / (uRadius * uRadius)));',
    '  }',
    '  for (int i = 0; i < 4; i++){',
    '    vec4 c = uClicks[i];',
    '    if (c.w <= 0.0) continue;',
    '    float d = length(p - c.xy);',
    '    if (uClickEffect == 1) scramble = max(scramble, exp(-pow((d - c.z * 0.75) / 0.06, 2.0)) * c.w);',
    '  }',
    '  vec2 t = clamp(shape.xy * mix(0.7, 1.0, reveal), 0.0, 1.0);',
    '  vec4 mixed = mix(tone(t.x), tone(t.y), shape.z);',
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
    'uniform float uCount, uDensity, uOpacity, uFlicker, uDepth, uGlyphTime, uSeedValue;',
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
    '  vec2 coord = (px - uOffset) / uCell;',
    '  vec2 cell = floor(coord);',
    '  vec2 local = coord - cell;',
    '  vec2 uv = clamp(((cell + 0.5) * uCell + uOffset) / uResolution, vec2(0.0), vec2(1.0));',
    '  vec4 field = texture(uField, uv);',
    '  vec4 aux = texture(uAux, uv);',
    '  float value = dot(field.rgb, vec3(0.2126, 0.7152, 0.0722));',
    '  float pick = hash12(cell + uSeedValue * 7.31);',
    '  float level = hash12(cell * 1.73 + 4.1 + uSeedValue);',
    '  float tick = floor(uGlyphTime * 9.0 + level * 9.0);',
    '  float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.4 + (level - 0.5) * 0.1;',
    '  float tone = clamp(pow(value, 0.75) + wobble, 0.0, 1.0);',
    '  float index = floor(tone * (uCount - 1.0) + 0.5);',
    '  float decode = max(aux.g, 1.0 - aux.r);',
    '  if (decode > 0.02){',
    '    float frame = floor(uGlyphTime * 20.0);',
    '    if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));',
    '  }',
    '  float present = step(pick, uDensity * mix(1.0, 0.3 + tone * 1.1, 0.55));',
    '  float cutoff = smoothstep(0.03, 0.1, value);',
    '  float focus = step(hash12(cell * 0.71 + 9.2 + uSeedValue), uDepth);',
    '  float coverage = sampleGlyph(index, local, coord, focus * 1.2);',
    '  float alpha = uOpacity * present * cutoff * coverage * mix(1.0, 0.35 + 0.65 * level, 0.55) * (1.0 - focus * 0.5);',
    '  vec3 light = field.rgb * 0.58 + vec3(0.03) * field.a;',
    '  return vec4(light * alpha, 0.62 * field.a * alpha);',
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
    '  color.rgb += grain * (0.25 + clamp(color.a, 0.0, 1.0)) * 0.5;',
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
    if (!gl) {
      return createGradientASCIIFallback(canvas, container, ctx);
    }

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
      target.width = w;
      target.height = h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      target.textures.forEach(function (tex, i) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tex, 0);
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    var fieldTarget = makeTarget(2);
    var haloA = makeTarget(1);
    var haloB = makeTarget(1);

    var chars = opts.characters || ' .:-=+xX0S8#@';
    var charList = chars.split('').filter(function (c, i, a) { return a.indexOf(c) === i && c !== '\n' && c !== '\r'; });
    if (!charList.length) charList.push(' ');
    var ATLAS_W = 60, ATLAS_H = 100, COLS = Math.min(16, charList.length), ROWS = Math.ceil(charList.length / COLS);
    var atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = ATLAS_W * COLS;
    atlasCanvas.height = ATLAS_H * ROWS;
    var actx = atlasCanvas.getContext('2d');
    if (actx) {
      actx.font = '300 ' + Math.round(ATLAS_H * 0.78) + 'px ' + (ctx.token('--font-mono') || 'monospace');
      actx.textAlign = 'center';
      actx.textBaseline = 'middle';
      actx.fillStyle = '#fff';
      charList.forEach(function (ch, idx) {
        var col = idx % COLS, row = Math.floor(idx / COLS);
        actx.fillText(ch, col * ATLAS_W + ATLAS_W / 2, row * ATLAS_H + ATLAS_H / 2 + 3);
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
      ctx.token('--st-aurora-3') || '#22466e',
      ctx.token('--st-aurora-2') || '#2b8fa8',
      ctx.token('--st-aurora-1') || '#3fcfa8',
      ctx.token('--st-accent') || '#8fd8e2',
      ctx.token('--st-ink') || '#eef2f6'
    ];
    paletteColors.forEach(function (c, i) {
      var lab = toLab(parseCssColor(c));
      ramp[i * 3] = lab[0]; ramp[i * 3 + 1] = lab[1]; ramp[i * 3 + 2] = lab[2];
    });

    var reduce = ctx.env.reducedMotion;
    var view = { width: 1, height: 1, ratio: 1 };
    var weatherCfg = { speed: 0.85, flow: 0.55, flicker: 0.18, opacity: 0.85 };
    var trailData = new Float32Array(24 * 4);
    var clickData = new Float32Array(4 * 4);
    var trail = [], clicks = [];
    var time = 0, glyphTime = 0, introClock = reduce ? 1 : 0, frameSeed = 0, grainClock = 0;
    var visible = true, disposed = false;

    function setWeather(mode) {
      if (mode === 'blizzard') {
        weatherCfg.speed = 1.45; weatherCfg.flow = 0.95; weatherCfg.flicker = 0.34; weatherCfg.opacity = 0.68;
      } else if (mode === 'snow') {
        weatherCfg.speed = 1.1; weatherCfg.flow = 0.72; weatherCfg.flicker = 0.24; weatherCfg.opacity = 0.78;
      } else {
        weatherCfg.speed = 0.85; weatherCfg.flow = 0.55; weatherCfg.flicker = 0.18; weatherCfg.opacity = 0.85;
      }
    }

    function bindGlyphs(prog, w, h) {
      var u = prog.uniforms;
      var cellH = 18 * view.ratio;
      var cellW = cellH * (ATLAS_W / ATLAS_H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[0]); gl.uniform1i(u.uField, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fieldTarget.textures[1]); gl.uniform1i(u.uAux, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(u.uAtlas, 2);
      gl.uniform2f(u.uResolution, w, h);
      gl.uniform2f(u.uCell, cellW, cellH);
      gl.uniform2f(u.uOffset, (w - Math.ceil(w / cellW) * cellW) / 2, (h - Math.ceil(h / cellH) * cellH) / 2);
      gl.uniform2f(u.uAtlasGrid, COLS, ROWS);
      gl.uniform1f(u.uCount, charList.length);
      gl.uniform1f(u.uDensity, 0.78);
      gl.uniform1f(u.uOpacity, weatherCfg.opacity);
      gl.uniform1f(u.uFlicker, reduce ? 0 : weatherCfg.flicker);
      gl.uniform1f(u.uDepth, 0.12);
      gl.uniform1f(u.uGlyphTime, glyphTime);
      gl.uniform1f(u.uSeedValue, 1.0);
    }

    function draw() {
      if (disposed || gl.isContextLost()) return;
      var aspect = view.width / Math.max(1, view.height);
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fieldTarget.framebuffer);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.viewport(0, 0, fieldTarget.width, fieldTarget.height);
      gl.useProgram(fieldProg.program);
      var fu = fieldProg.uniforms;
      gl.uniform1f(fu.uAspect, aspect);
      gl.uniform1f(fu.uTime, time);
      gl.uniform1i(fu.uShape, 0);
      gl.uniform3fv(fu.uRamp, ramp);
      gl.uniform1i(fu.uCount, paletteColors.length);
      gl.uniform1f(fu.uScale, 1.05);
      gl.uniform1f(fu.uSoftness, 0.55);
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
      gl.uniform1f(cu.uGlow, 0.28);
      gl.uniform1f(cu.uGradient, 0.88);
      gl.uniform1f(cu.uGrain, 0.08);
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
      var hw = Math.max(1, Math.round(canvas.width / 4));
      var hh = Math.max(1, Math.round(canvas.height / 4));
      sizeTarget(haloA, hw, hh);
      sizeTarget(haloB, hw, hh);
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

    var ro = new ResizeObserver(resize);
    ro.observe(container);
    var io = new IntersectionObserver(function (entries) {
      visible = entries.some(function (en) { return en.isIntersecting; });
    });
    io.observe(container);

    resize();
    ctx.frame(function (dt) {
      if (disposed || !visible || document.hidden) return;
      if (!reduce) {
        time += dt * weatherCfg.speed * 0.5;
        glyphTime += dt * Math.max(weatherCfg.speed, 0.2);
      }
      if (introClock < 1) introClock = Math.min(1, introClock + dt / 1.15);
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
        var c = clicks[j];
        if (!c) { clickData[j * 4 + 3] = 0; continue; }
        var ck = c.age / 1.2;
        var env = Math.min(1, c.age / 0.08) * (1 - ck) * (1 - ck);
        clickData.set([c.x, c.y, c.age, env], j * 4);
      }
      draw();
    });

    ctx.cleanup(function () {
      disposed = true;
      ro.disconnect();
      io.disconnect();
      [fieldTarget, haloA, haloB].forEach(function (t) {
        t.textures.forEach(function (tx) { gl.deleteTexture(tx); });
        gl.deleteFramebuffer(t.framebuffer);
      });
      gl.deleteTexture(atlasTex);
      gl.deleteVertexArray(vao);
      [fieldProg, haloProg, blurProg, compProg].forEach(function (p) { gl.deleteProgram(p.program); });
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    });

    return { setWeather: setWeather };
  }

  function createGradientASCIIFallback(canvas, container, ctx) {
    var c2d = canvas.getContext('2d');
    var glyphs = ' .:-=+*#%@';
    var visible = true;
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(container.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(container.clientHeight * dpr));
    }
    var ro = new ResizeObserver(resize);
    ro.observe(container);
    var io = new IntersectionObserver(function (entries) {
      visible = entries.some(function (en) { return en.isIntersecting; });
    });
    io.observe(container);
    resize();
    var t = 0;
    ctx.frame(function (dt) {
      if (!visible || !c2d) return;
      if (!ctx.env.reducedMotion) t += dt * 0.6;
      var w = canvas.width, h = canvas.height;
      c2d.clearRect(0, 0, w, h);
      c2d.fillStyle = ctx.token('--st-aurora-2') || '#2b8fa8';
      c2d.font = '14px monospace';
      var step = 20;
      for (var y = step; y < h; y += step) {
        for (var x = step; x < w; x += step) {
          var v = 0.5 + 0.5 * Math.sin(x * 0.015 + t) * Math.cos(y * 0.02 - t * 0.7);
          if (v < 0.35) continue;
          c2d.globalAlpha = (v - 0.35) * 0.5;
          c2d.fillText(glyphs[Math.min(glyphs.length - 1, Math.floor(v * glyphs.length))], x, y);
        }
      }
      c2d.globalAlpha = 1;
    });
    ctx.cleanup(function () { ro.disconnect(); io.disconnect(); });
    return { setWeather: function () {} };
  }

  /* ========================================================================
   * 2. MicroSlats (Raw WebGL2 port, no ogl, aurora/cyan/gold palette)
   * ====================================================================== */

  var MS_PASS_VERT = '#version 300 es\nin vec2 position;\nvoid main(){ gl_Position = vec4(position, 0.0, 1.0); }';

  var MS_FLUID_VERT = [
    '#version 300 es',
    'in vec2 position; uniform vec2 uTexel;',
    'out vec2 vUv, vL, vR, vT, vB;',
    'void main(){',
    '  vUv = position * 0.5 + 0.5;',
    '  vL = vUv - vec2(uTexel.x, 0.0); vR = vUv + vec2(uTexel.x, 0.0);',
    '  vT = vUv + vec2(0.0, uTexel.y); vB = vUv - vec2(0.0, uTexel.y);',
    '  gl_Position = vec4(position, 0.0, 1.0);',
    '}'
  ].join('\n');

  var MS_HEAD = '#version 300 es\nprecision highp float;\nin vec2 vUv, vL, vR, vT, vB;\nout vec4 fragColor;\n';

  var MS_SPLAT = MS_HEAD +
    'uniform sampler2D uTarget; uniform float uAspect, uRadius; uniform vec2 uPoint; uniform vec3 uValue;\n' +
    'void main(){ vec2 d = vUv - uPoint; d.x *= uAspect; fragColor = vec4(texture(uTarget, vUv).xyz + uValue * exp(-dot(d,d)/uRadius), 1.0); }';

  var MS_CURL = MS_HEAD +
    'uniform sampler2D uVelocity;\n' +
    'void main(){ fragColor = vec4(0.5*(texture(uVelocity,vR).y - texture(uVelocity,vL).y - texture(uVelocity,vT).x + texture(uVelocity,vB).x), 0.0, 0.0, 1.0); }';

  var MS_VORTICITY = MS_HEAD +
    'uniform sampler2D uVelocity, uCurl; uniform float uSwirl, uDt;\n' +
    'void main(){ float l=texture(uCurl,vL).x, r=texture(uCurl,vR).x, t=texture(uCurl,vT).x, b=texture(uCurl,vB).x, m=texture(uCurl,vUv).x;\n' +
    '  vec2 f = 0.5*vec2(abs(t)-abs(b), abs(r)-abs(l)); f = f/(length(f)+0.0001)*uSwirl*m; f.y = -f.y;\n' +
    '  fragColor = vec4(clamp(texture(uVelocity,vUv).xy + f*uDt, -1000.0, 1000.0), 0.0, 1.0); }';

  var MS_DIVERGENCE = MS_HEAD +
    'uniform sampler2D uVelocity;\n' +
    'void main(){ vec2 m=texture(uVelocity,vUv).xy;\n' +
    '  float l=vL.x<0.0?-m.x:texture(uVelocity,vL).x, r=vR.x>1.0?-m.x:texture(uVelocity,vR).x;\n' +
    '  float t=vT.y>1.0?-m.y:texture(uVelocity,vT).y, b=vB.y<0.0?-m.y:texture(uVelocity,vB).y;\n' +
    '  fragColor = vec4(0.5*(r-l+t-b), 0.0, 0.0, 1.0); }';

  var MS_PRESSURE = MS_HEAD +
    'uniform sampler2D uPressure, uDivergence;\n' +
    'void main(){ fragColor = vec4((texture(uPressure,vL).x+texture(uPressure,vR).x+texture(uPressure,vT).x+texture(uPressure,vB).x-texture(uDivergence,vUv).x)*0.25, 0.0, 0.0, 1.0); }';

  var MS_PROJECT = MS_HEAD +
    'uniform sampler2D uPressure, uVelocity;\n' +
    'void main(){ vec2 v=texture(uVelocity,vUv).xy - vec2(texture(uPressure,vR).x-texture(uPressure,vL).x, texture(uPressure,vT).x-texture(uPressure,vB).x);\n' +
    '  fragColor = vec4(v, 0.0, 1.0); }';

  var MS_ADVECT = MS_HEAD +
    'uniform sampler2D uVelocity, uSource; uniform vec2 uTexel; uniform float uDt, uFade;\n' +
    'void main(){ vec2 from = vUv - uDt * texture(uVelocity,vUv).xy * uTexel; fragColor = texture(uSource, from) / (1.0 + uFade*uDt); }';

  var MS_SCALE = MS_HEAD +
    'uniform sampler2D uSource; uniform float uValue;\nvoid main(){ fragColor = texture(uSource, vUv) * uValue; }';

  var MS_FIELD = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec2 uSize, uOrigin, uSlat, uFluidTexel;',
    'uniform vec4 uGrid;',
    'uniform float uTime, uScale, uDirection, uChop, uStretch, uGlint, uContrast, uPerspective, uFog, uIntro, uFluid, uInk, uLean;',
    'uniform sampler2D tVelocity, tInk;',
    'out vec4 fragColor;',
    'const float TURN[4] = float[4](0.0, -0.95, 0.78, 1.62);',
    'const float LENGTH[4] = float[4](2.6, 1.7, 1.12, 0.76);',
    'const float HEIGHT[4] = float[4](1.0, 0.75, 0.5, 0.3);',
    'const float SHIFT[4] = float[4](0.0, 2.3, 4.1, 1.1);',
    'void main(){',
    '  vec2 cell = floor(gl_FragCoord.xy);',
    '  float row = uGrid.y - 1.0 - cell.y;',
    '  vec2 center = uOrigin + vec2(cell.x, row) * uGrid.zw + uSlat * 0.5;',
    '  float v = clamp(center.y / uSize.y, 0.0, 1.0);',
    '  vec2 flow = vec2(0.0); float ink = 0.0;',
    '  if (uFluid > 0.5){',
    '    vec2 fuv = clamp(vec2(center.x / uSize.x, 1.0 - center.y / uSize.y), 0.0, 1.0);',
    '    flow = texture(tVelocity, fuv).xy * uFluidTexel * uSize;',
    '    ink = texture(tInk, fuv).x;',
    '  }',
    '  float horizon = mix(8.0, 0.5, uPerspective);',
    '  float depth = (1.0 + horizon) / (v + horizon);',
    '  vec2 world = vec2((center.x - uSize.x * 0.5) / uSize.y * depth, (depth - 1.0) * horizon * 2.2);',
    '  world -= flow * 0.00018 * depth;',
    '  world /= max(uScale, 0.05);',
    '  float meander = 0.55*sin(dot(world,vec2(0.23,0.41))*0.9+uTime*0.13) + 0.3*sin(dot(world,vec2(-0.37,0.19))*1.4-uTime*0.09);',
    '  float steep = uChop * 0.45, height = 0.0, total = 0.0;',
    '  for (int i = 0; i < 4; i++){',
    '    float ang = uDirection + TURN[i];',
    '    vec2 h = vec2(cos(ang), sin(ang));',
    '    float k = 6.2831853 / LENGTH[i];',
    '    float w = sqrt(9.81 * k) * 0.35;',
    '    float th = k * dot(world, h) - w * uTime + SHIFT[i] + meander * (0.6 + 0.3 * float(i));',
    '    height += HEIGHT[i] * (cos(th) + steep * cos(2.0 * th));',
    '    total += HEIGHT[i] * (1.0 + steep);',
    '  }',
    '  float level = clamp(0.5 + 0.5 * height / (total * 0.85), 0.0, 1.0);',
    '  float crest = smoothstep(0.6, 1.0, level);',
    '  float glint = crest * crest * uGlint;',
    '  float haze = mix(1.0, 1.0 - uFog, pow(1.0 - v, 1.4));',
    '  float light = (pow(level, uContrast) + glint * 0.8) * haze;',
    '  float glow = 1.0 - exp(-max(ink, 0.0) * uInk * 1.6);',
    '  light = 1.0 - (1.0 - clamp(light, 0.0, 1.0)) * (1.0 - glow);',
    '  float front = uIntro * 1.35;',
    '  float reveal = 1.0 - smoothstep(front - 0.35, front, v);',
    '  light = max(light * reveal, 0.08 * reveal);',
    '  float span = clamp(mix(1.0 - uStretch, 1.0, level) + glow * 0.35, 0.08, 1.0) * mix(0.1, 1.0, reveal);',
    '  float tint = clamp(max(glint * 1.4, glow * 0.95), 0.0, 1.0);',
    '  float lean = clamp(flow.x / 1400.0, -1.0, 1.0) * uLean * reveal;',
    '  fragColor = vec4(clamp(light, 0.0, 1.0), span, tint, 0.5 + 0.5 * lean);',
    '}'
  ].join('\n');

  var MS_SLAT = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D tField;',
    'uniform vec2 uSize, uOrigin, uSlat;',
    'uniform vec4 uGrid, uBackground;',
    'uniform float uDpr, uRound, uTilt;',
    'uniform vec3 uColor, uGlintColor;',
    'out vec4 fragColor;',
    'float pill(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }',
    'void main(){',
    '  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;',
    '  vec2 local = p - uOrigin;',
    '  vec2 cell = floor(local / uGrid.zw);',
    '  vec4 bg = vec4(uBackground.rgb * uBackground.a, uBackground.a);',
    '  vec4 slat = vec4(0.0);',
    '  if (cell.x >= 0.0 && cell.y >= 0.0 && cell.x < uGrid.x && cell.y < uGrid.y){',
    '    vec4 f = texelFetch(tField, ivec2(int(cell.x), int(uGrid.y - 1.0 - cell.y)), 0);',
    '    vec2 off = local - cell * uGrid.zw - uSlat * 0.5;',
    '    vec2 hs = vec2(uSlat.x * 0.5, uSlat.y * 0.5 * f.g);',
    '    float r = uRound * min(hs.x, hs.y);',
    '    float alpha = clamp(0.5 - pill(off, hs, r) * uDpr, 0.0, 1.0) * f.r;',
    '    slat = vec4(mix(uColor, uGlintColor, f.b) * alpha, alpha);',
    '  }',
    '  fragColor = slat + bg * (1.0 - slat.a);',
    '}'
  ].join('\n');

  function createMicroSlats(container, ctx) {
    var canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    var gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return createMicroSlatsFallback(canvas, container, ctx);

    var vao = gl.createVertexArray();
    var vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    function makeProg(vert, frag) {
      var p = linkProgram(gl, vert, frag);
      if (!p) return null;
      var loc = gl.getAttribLocation(p.program, 'position');
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
      return p;
    }

    var fieldProg = makeProg(MS_PASS_VERT, MS_FIELD);
    var slatProg = makeProg(MS_PASS_VERT, MS_SLAT);
    var splatProg = makeProg(MS_FLUID_VERT, MS_SPLAT);
    var curlProg = makeProg(MS_FLUID_VERT, MS_CURL);
    var vortProg = makeProg(MS_FLUID_VERT, MS_VORTICITY);
    var divProg = makeProg(MS_FLUID_VERT, MS_DIVERGENCE);
    var pressProg = makeProg(MS_FLUID_VERT, MS_PRESSURE);
    var projProg = makeProg(MS_FLUID_VERT, MS_PROJECT);
    var advProg = makeProg(MS_FLUID_VERT, MS_ADVECT);
    var scaleProg = makeProg(MS_FLUID_VERT, MS_SCALE);

    var progs = [fieldProg, slatProg, splatProg, curlProg, vortProg, divProg, pressProg, projProg, advProg, scaleProg];
    if (progs.some(function (p) { return !p; })) {
      progs.forEach(function (p) { if (p) gl.deleteProgram(p.program); });
      return createMicroSlatsFallback(canvas, container, ctx);
    }

    function createRT(w, h, filter, isFloat) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (isFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      var fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex: tex, fb: fb, w: w, h: h };
    }
    function freeRT(rt) {
      if (!rt) return;
      gl.deleteFramebuffer(rt.fb);
      gl.deleteTexture(rt.tex);
    }

    var hasFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var blankTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blankTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

    var fieldRT = createRT(1, 1, gl.NEAREST, false);
    var fluid = null;
    var fluidTexel = [1 / 64, 1 / 64];

    function buildFluid(w, h) {
      if (!hasFloat) return;
      var asp = w / Math.max(1, h);
      var fw = Math.max(12, Math.round(asp >= 1 ? 80 * asp : 80));
      var fh = Math.max(12, Math.round(asp >= 1 ? 80 : 80 / asp));
      if (fluid && fluid.w === fw && fluid.h === fh) return;
      if (fluid) {
        [fluid.vel.r, fluid.vel.w, fluid.ink.r, fluid.ink.w, fluid.press.r, fluid.press.w, fluid.div, fluid.curl].forEach(freeRT);
      }
      function pair() {
        return {
          r: createRT(fw, fh, gl.LINEAR, true),
          w: createRT(fw, fh, gl.LINEAR, true),
          swap: function () { var t = this.r; this.r = this.w; this.w = t; }
        };
      }
      fluid = { w: fw, h: fh, vel: pair(), ink: pair(), press: pair(), div: createRT(fw, fh, gl.LINEAR, true), curl: createRT(fw, fh, gl.LINEAR, true) };
      fluidTexel = [1 / fw, 1 / fh];
    }

    function runPass(prog, rt, setup) {
      gl.useProgram(prog.program);
      if (rt) { gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.viewport(0, 0, rt.w, rt.h); }
      else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); }
      if (prog.uniforms.uTexel) gl.uniform2f(prog.uniforms.uTexel, fluidTexel[0], fluidTexel[1]);
      setup(prog.uniforms);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function bindTex(unit, tex, loc) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(loc, unit);
    }

    var baseColor = parseCssColor(ctx.token('--st-aurora-2') || '#2b8fa8').slice(0, 3);
    var glintColor = parseCssColor(ctx.token('--st-gold') || '#f0cf8c').slice(0, 3);
    var bgColor = parseCssColor(ctx.token('--st-sunken') || '#070a10');

    var width = 1, height = 1, dpr = 1, visible = true, disposed = false;
    var time = 0, introClock = 1, fluidUntil = 0;
    var splats = [], pointer = { x: 0, y: 0, tracked: false };

    function resize() {
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      buildFluid(width, height);
    }

    function splatAt(u, v, du, dv, inkVal, rad) {
      if (!fluid) return;
      runPass(splatProg, fluid.vel.w, function (un) {
        bindTex(0, fluid.vel.r.tex, un.uTarget);
        gl.uniform1f(un.uAspect, width / Math.max(1, height));
        gl.uniform2f(un.uPoint, u, v);
        gl.uniform3f(un.uValue, du * 5200, dv * 5200, 0);
        gl.uniform1f(un.uRadius, rad);
      });
      fluid.vel.swap();
      runPass(splatProg, fluid.ink.w, function (un) {
        bindTex(0, fluid.ink.r.tex, un.uTarget);
        gl.uniform1f(un.uAspect, width / Math.max(1, height));
        gl.uniform2f(un.uPoint, u, v);
        gl.uniform3f(un.uValue, inkVal, 0, 0);
        gl.uniform1f(un.uRadius, rad);
      });
      fluid.ink.swap();
    }

    function pulseBurst(normX, intensity) {
      if (!fluid || ctx.env.reducedMotion) return;
      splats.push([clamp(normX, 0.05, 0.95), 0.35 + Math.random() * 0.3, 0, 0.04 * (intensity || 1), 0.35 * (intensity || 1), 0.012]);
      fluidUntil = performance.now() + 2600;
    }

    ctx.on(window, 'pointermove', function (e) {
      if (!fluid || ctx.env.reducedMotion) return;
      var r = container.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { pointer.tracked = false; return; }
      if (pointer.tracked) {
        splats.push([x / r.width, 1 - y / r.height, (x - pointer.x) / r.height, (pointer.y - y) / r.height, 0.16, 0.008]);
        fluidUntil = performance.now() + 3000;
      }
      pointer.x = x; pointer.y = y; pointer.tracked = true;
    }, { passive: true });

    ctx.on(window, 'pointerdown', function (e) {
      if (!fluid || ctx.env.reducedMotion) return;
      var r = container.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) return;
      pulseBurst(x / r.width, 1.35);
    }, { passive: true });

    var ro = new ResizeObserver(resize);
    ro.observe(container);
    var io = new IntersectionObserver(function (entries) {
      visible = entries.some(function (en) { return en.isIntersecting; });
    });
    io.observe(container);

    resize();

    ctx.frame(function (dt) {
      if (disposed || !visible || document.hidden) return;
      if (!ctx.env.reducedMotion) time += dt * 1.15;
      if (introClock < 1) introClock = Math.min(1, introClock + dt / 1.4);

      if (fluid && splats.length) {
        splats.splice(0).forEach(function (sp) { splatAt(sp[0], sp[1], sp[2], sp[3], sp[4], sp[5]); });
      }
      var fluidActive = fluid && performance.now() < fluidUntil;
      if (fluidActive) {
        runPass(divProg, fluid.div, function (un) { bindTex(0, fluid.vel.r.tex, un.uVelocity); });
        runPass(scaleProg, fluid.press.w, function (un) { bindTex(0, fluid.press.r.tex, un.uSource); gl.uniform1f(un.uValue, 0.75); });
        fluid.press.swap();
        for (var i = 0; i < 10; i++) {
          runPass(pressProg, fluid.press.w, function (un) {
            bindTex(0, fluid.press.r.tex, un.uPressure);
            bindTex(1, fluid.div.tex, un.uDivergence);
          });
          fluid.press.swap();
        }
        runPass(projProg, fluid.vel.w, function (un) {
          bindTex(0, fluid.press.r.tex, un.uPressure);
          bindTex(1, fluid.vel.r.tex, un.uVelocity);
        });
        fluid.vel.swap();
        runPass(advProg, fluid.vel.w, function (un) {
          bindTex(0, fluid.vel.r.tex, un.uVelocity);
          bindTex(1, fluid.vel.r.tex, un.uSource);
          gl.uniform1f(un.uDt, dt); gl.uniform1f(un.uFade, 1.2);
        });
        fluid.vel.swap();
        runPass(advProg, fluid.ink.w, function (un) {
          bindTex(0, fluid.vel.r.tex, un.uVelocity);
          bindTex(1, fluid.ink.r.tex, un.uSource);
          gl.uniform1f(un.uDt, dt); gl.uniform1f(un.uFade, 0.85);
        });
        fluid.ink.swap();
      }

      var slatW = 10, slatH = 26, gap = 3, pitchX = slatW + gap, pitchY = slatH + gap;
      var cols = Math.min(1024, Math.ceil((width + gap) / pitchX) + 1);
      var rows = Math.min(1024, Math.ceil((height + gap) / pitchY) + 1);
      var ox = (width - (cols * pitchX - gap)) / 2;
      var oy = (height - (rows * pitchY - gap)) / 2;
      if (fieldRT.w !== cols || fieldRT.h !== rows) {
        freeRT(fieldRT);
        fieldRT = createRT(cols, rows, gl.NEAREST, false);
      }

      runPass(fieldProg, fieldRT, function (un) {
        gl.uniform2f(un.uSize, width, height);
        gl.uniform4f(un.uGrid, cols, rows, pitchX, pitchY);
        gl.uniform2f(un.uOrigin, ox, oy);
        gl.uniform2f(un.uSlat, slatW, slatH);
        gl.uniform1f(un.uTime, time);
        gl.uniform1f(un.uScale, 0.85);
        gl.uniform1f(un.uDirection, Math.PI);
        gl.uniform1f(un.uChop, 0.6);
        gl.uniform1f(un.uStretch, 0.85);
        gl.uniform1f(un.uGlint, 0.45);
        gl.uniform1f(un.uContrast, 1.2);
        gl.uniform1f(un.uPerspective, 0.0);
        gl.uniform1f(un.uFog, 0.0);
        gl.uniform1f(un.uIntro, introClock);
        gl.uniform1f(un.uFluid, fluidActive ? 1.0 : 0.0);
        bindTex(0, fluidActive ? fluid.vel.r.tex : blankTex, un.tVelocity);
        bindTex(1, fluidActive ? fluid.ink.r.tex : blankTex, un.tInk);
        gl.uniform2f(un.uFluidTexel, fluidTexel[0], fluidTexel[1]);
        gl.uniform1f(un.uInk, 1.3);
        gl.uniform1f(un.uLean, 0.0);
      });

      runPass(slatProg, null, function (un) {
        bindTex(0, fieldRT.tex, un.tField);
        gl.uniform2f(un.uSize, width, height);
        gl.uniform1f(un.uDpr, dpr);
        gl.uniform4f(un.uGrid, cols, rows, pitchX, pitchY);
        gl.uniform2f(un.uOrigin, ox, oy);
        gl.uniform2f(un.uSlat, slatW, slatH);
        gl.uniform1f(un.uRound, 0.72);
        gl.uniform1f(un.uTilt, 0.0);
        gl.uniform3f(un.uColor, baseColor[0], baseColor[1], baseColor[2]);
        gl.uniform3f(un.uGlintColor, glintColor[0], glintColor[1], glintColor[2]);
        gl.uniform4f(un.uBackground, bgColor[0], bgColor[1], bgColor[2], 1.0);
      });
    });

    ctx.cleanup(function () {
      disposed = true;
      ro.disconnect();
      io.disconnect();
      freeRT(fieldRT);
      if (fluid) {
        [fluid.vel.r, fluid.vel.w, fluid.ink.r, fluid.ink.w, fluid.press.r, fluid.press.w, fluid.div, fluid.curl].forEach(freeRT);
      }
      gl.deleteTexture(blankTex);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      progs.forEach(function (p) { gl.deleteProgram(p.program); });
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    });

    return { pulseBurst: pulseBurst };
  }

  function createMicroSlatsFallback(canvas, container, ctx) {
    var c2d = canvas.getContext('2d');
    var visible = true, pulseX = -1, pulseA = 0, t = 0;
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(container.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(container.clientHeight * dpr));
    }
    var ro = new ResizeObserver(resize);
    ro.observe(container);
    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (e) { return e.isIntersecting; }); });
    io.observe(container);
    resize();
    ctx.frame(function (dt) {
      if (!visible || !c2d) return;
      if (!ctx.env.reducedMotion) t += dt * 1.4;
      pulseA = Math.max(0, pulseA - dt * 0.8);
      var w = canvas.width, h = canvas.height;
      c2d.fillStyle = ctx.token('--st-sunken') || '#070a10';
      c2d.fillRect(0, 0, w, h);
      var stepX = 18, stepY = 36;
      var cBase = ctx.token('--st-aurora-2') || '#2b8fa8';
      var cGold = ctx.token('--st-gold') || '#f0cf8c';
      for (var y = 10; y < h - 10; y += stepY) {
        for (var x = 10; x < w - 10; x += stepX) {
          var v = 0.5 + 0.5 * Math.sin(x * 0.03 + t) * Math.cos(y * 0.02 - t * 0.6);
          var near = pulseX >= 0 ? Math.exp(-Math.pow((x / w - pulseX) * 6, 2)) * pulseA : 0;
          var hh = (stepY - 6) * clamp(0.2 + v * 0.7 + near * 0.3, 0.15, 1);
          c2d.fillStyle = near > 0.3 ? cGold : cBase;
          c2d.globalAlpha = 0.35 + v * 0.55;
          c2d.fillRect(x, y + (stepY - hh) / 2, 10, hh);
        }
      }
      c2d.globalAlpha = 1;
    });
    ctx.cleanup(function () { ro.disconnect(); io.disconnect(); });
    return { pulseBurst: function (nx, intensity) { pulseX = nx; pulseA = intensity || 1; } };
  }

  /* ========================================================================
   * 3. InfiniteSpiral (3D CSS Helix of Editorial SVG Specimen Plates)
   * ====================================================================== */

  function plateSvgPattern(style) {
    if (style === 'harbor') {
      return '<svg class="st-plate-svg" viewBox="0 0 120 140" aria-hidden="true">' +
        '<defs><pattern id="st-dots" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="2.1" fill="none" stroke="currentColor" stroke-width="0.9"/></pattern></defs>' +
        '<rect width="120" height="140" fill="url(#st-dots)"/></svg>';
    }
    if (style === 'fuji') {
      return '<svg class="st-plate-svg" viewBox="0 0 120 140" aria-hidden="true">' +
        '<path d="M0 30 Q35 20 65 32 T120 26 M0 60 Q45 50 75 62 T120 56 M0 92 Q40 82 80 95 T120 88 M0 118 Q50 108 90 120 T120 115" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
    }
    if (style === 'snow') {
      return '<svg class="st-plate-svg" viewBox="0 0 120 140" aria-hidden="true">' +
        '<text x="8" y="24" font-family="monospace" font-size="9" fill="currentColor">::++==**##@@</text>' +
        '<text x="8" y="42" font-family="monospace" font-size="9" fill="currentColor">..::--++==**</text>' +
        '<text x="8" y="108" font-family="monospace" font-size="9" fill="currentColor">==**##@@##**</text>' +
        '<text x="8" y="126" font-family="monospace" font-size="9" fill="currentColor">::--==++::..</text></svg>';
    }
    return '<svg class="st-plate-svg" viewBox="0 0 120 140" aria-hidden="true">' +
      '<rect x="8" y="8" width="104" height="124" fill="none" stroke="currentColor" stroke-width="0.8"/></svg>';
  }

  function createInfiniteSpiral(container, ctx, scrollEl, items) {
    container.innerHTML = '<div class="st-spiral__stage" role="list" aria-label="Sprint highlight specimen plates"></div>';
    var stage = container.querySelector('.st-spiral__stage');
    var cardW = 148, cardH = 172, radius = 155, verticalSpacing = 62, perspective = 1000, cardsPerTurn = 6.5;
    var cards = items.map(function (item) {
      var el = document.createElement('div');
      el.className = 'st-spiral__item st-plate--' + (item.style || 'syne');
      el.style.width = cardW + 'px';
      el.style.height = cardH + 'px';
      el.setAttribute('role', 'listitem');
      el.innerHTML =
        plateSvgPattern(item.style) +
        '<div class="st-plate-top"><span>' + item.index + '</span><span>' + item.category + '</span></div>' +
        '<div class="st-plate-mid"><div class="st-plate-title">' + item.title + '</div><div class="st-plate-val">' + item.value + '</div></div>' +
        '<div class="st-plate-sub">' + item.subline + '</div>';
      stage.appendChild(el);
      return el;
    });

    var progress = 0, targetProgress = 0, autoSpeed = 0, hovered = false, visible = true, dragging = false, lastY = 0;
    var lastScrollY = scrollEl ? scrollEl.scrollTop : 0;
    var bounds = container.getBoundingClientRect();

    var ro = new ResizeObserver(function () { bounds = container.getBoundingClientRect(); });
    ro.observe(container);
    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (e) { return e.isIntersecting; }); });
    io.observe(container);

    if (scrollEl) {
      ctx.on(scrollEl, 'scroll', function () {
        var next = scrollEl.scrollTop;
        var dy = next - lastScrollY;
        lastScrollY = next;
        if (!visible || dy === 0) return;
        targetProgress += clamp(dy / (verticalSpacing * 2), -1.2, 1.2);
      }, { passive: true });
    }

    ctx.on(container, 'mouseenter', function () { hovered = true; });
    ctx.on(container, 'mouseleave', function () { hovered = false; });
    ctx.on(container, 'pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true;
      lastY = e.clientY;
      targetProgress = progress;
      container.setPointerCapture(e.pointerId);
    });
    ctx.on(container, 'pointermove', function (e) {
      if (!dragging) return;
      var dy = e.clientY - lastY;
      lastY = e.clientY;
      targetProgress -= dy / verticalSpacing;
    });
    var stopDrag = function (e) {
      if (!dragging) return;
      dragging = false;
      if (container.hasPointerCapture(e.pointerId)) container.releasePointerCapture(e.pointerId);
    };
    ctx.on(container, 'pointerup', stopDrag);
    ctx.on(container, 'pointercancel', stopDrag);

    ctx.frame(function (dt) {
      if (!visible && cards.length) return;
      var desired = (!ctx.env.reducedMotion && !dragging && !hovered) ? 0.36 : 0;
      autoSpeed += (desired - autoSpeed) * (1 - Math.exp(-dt * 7));
      targetProgress += autoSpeed * dt;
      progress += (targetProgress - progress) * (1 - Math.exp(-dt * (dragging ? 22 : 11)));

      var count = cards.length, half = count / 2;
      var w = Math.max(1, bounds.width), h = Math.max(1, bounds.height);
      var fit = Math.min(1, w / (cardW * 2.5), h / (cardH * 2.1));
      var respR = Math.min(radius, Math.max(68, w * 0.34)) * fit;

      for (var i = 0; i < count; i++) {
        var offset = ((i - progress + half) % count + count) % count - half;
        var edge = Math.min(Math.abs(offset) / Math.max(half, 1), 1);
        var fadeStart = 0.7;
        var t = clamp((edge - fadeStart) / (1 - fadeStart), 0, 1);
        var opacity = 1 - t * t * (3 - 2 * t);
        var focus = 1 - Math.min(Math.abs(offset) / (cardsPerTurn * 0.65), 1);
        var scale = (1 + 0.18 * focus) * fit;
        var rad = (offset * (360 / cardsPerTurn) * Math.PI) / 180;
        var x = Math.sin(rad) * respR;
        var z = Math.cos(rad) * respR;
        var depthScale = clamp(perspective / Math.max(perspective - z, 1), 0.72, 1.42);
        var depth = (z / Math.max(respR, 1) + 1) / 2;
        var blurT = clamp((edge - 0.35) / 0.65, 0, 1);
        var blur = 5 * blurT * blurT * (3 - 2 * blurT);

        var card = cards[i];
        card.style.transform = 'translate(-50%,-50%) translate3d(' + x.toFixed(1) + 'px,' + (offset * verticalSpacing * fit).toFixed(1) + 'px,0) scale(' + (scale * depthScale).toFixed(3) + ')';
        card.style.opacity = opacity.toFixed(3);
        card.style.filter = blur > 0.05 ? 'blur(' + blur.toFixed(1) + 'px)' : 'none';
        card.style.zIndex = String(Math.round(depth * 1000) + i);
      }
    });

    ctx.cleanup(function () { ro.disconnect(); io.disconnect(); });
  }

  /* ========================================================================
   * 4. Elias Editorial Craft Primitives
   * ====================================================================== */

  function measureKerning(el, text) {
    var c = measureKerning._ctx || (measureKerning._ctx = document.createElement('canvas').getContext('2d'));
    if (!c) return [];
    var s = getComputedStyle(el);
    c.font = s.fontWeight + ' 100px ' + s.fontFamily;
    var chars = text.split('');
    return chars.map(function (ch, idx) {
      var next = chars[idx + 1];
      if (!next) return 0;
      return (c.measureText(ch + next).width - c.measureText(ch).width - c.measureText(next).width) / 100;
    });
  }

  function mountMaskedHeading(headEl, titleEl, text, ctx) {
    var kerning = measureKerning(titleEl, text);
    titleEl.innerHTML = '';
    text.split('').forEach(function (ch, idx) {
      if (ch === ' ') {
        titleEl.appendChild(document.createTextNode(' '));
        return;
      }
      var mask = document.createElement('span');
      mask.className = 'st-letter-mask';
      if (kerning[idx]) mask.style.marginRight = kerning[idx] + 'em';
      var glyph = document.createElement('span');
      glyph.className = 'st-letter-glyph';
      glyph.style.transitionDelay = (idx * 8) + 'ms';
      glyph.textContent = ch;
      mask.appendChild(glyph);
      titleEl.appendChild(mask);
    });

    if (ctx.env.reducedMotion) {
      titleEl.classList.add('is-revealed');
      headEl.classList.add('is-revealed');
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        titleEl.classList.add('is-revealed');
        headEl.classList.add('is-revealed');
        io.disconnect();
      }
    }, { threshold: 0.15 });
    io.observe(headEl);
    ctx.cleanup(function () { io.disconnect(); });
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
    btn.innerHTML =
      '<span></span>' +
      '<span class="st-ink-mark" aria-hidden="true">' +
        '<svg class="st-ink-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M3.5 8h9M8.5 4l4 4-4 4"/>' +
        '</svg>' +
      '</span>';
    btn.children[0].textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  window.__NOEL_ST_COMPONENTS = {
    createGradientASCII: createGradientASCII,
    createMicroSlats: createMicroSlats,
    createInfiniteSpiral: createInfiniteSpiral,
    mountMaskedHeading: mountMaskedHeading,
    createRollingLabel: createRollingLabel,
    createInkButton: createInkButton
  };
})();
