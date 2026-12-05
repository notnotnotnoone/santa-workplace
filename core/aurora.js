/*
 * core/aurora.js: the living northern-lights sky behind the desk. Daniel-owned.
 * One WebGL fragment shader: deep night sky, faint stars, soft vertical aurora curtains that swell under
 * the cursor, subtle contour-band ridges, light mezzotint grain. Colours come from the scene tokens in tokens.css. Dims with world.weather.
 * Falls back to the CSS gradient on .desk if WebGL is unavailable. Static under prefers-reduced-motion.
 * mount(canvas) returns { pause(), resume(), frame(rect) } (a no-op handle without WebGL). frame(rect) composes
 * the whole sky into one screen rectangle ({ left, top, width, height } in CSS px; null = the full screen),
 * so the 3D desk can fit the curtains and ridges into its window. The canvas itself stays full screen, but a framed
 * sky shades only its rectangle (a scissor box); outside it the canvas is left black, hidden behind the scene.
 */
(function () {
  'use strict';

  var VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

  var FRAG = [
    'precision mediump float;',
    'uniform vec2 uRes; uniform float uTime; uniform float uIntensity; uniform vec3 uMouse;',
    /* uFrame: the screen region the sky is composed into (x, y, w, h as fractions, GL origin bottom-left) */
    'uniform vec4 uFrame;',
    'uniform vec3 uS0, uS1, uS2, uS3, uS4, uA1, uA2, uA3, uRidgeFar, uRidgeNear, uContour;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y); }',
    'float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }',
    /* ridged noise: sharp peaks for the mountain line */
    'float ridged(vec2 p){ float v = 0.0, a = 0.55; for (int i = 0; i < 5; i++){ float n = 1.0 - abs(noise(p)*2.0 - 1.0); v += a*n*n; p *= 2.1; a *= 0.45; } return v; }',

    /* sky: five stops compressed toward the horizon so the upper sky stays deep for the aurora */
    'vec3 sky(float y){',
    '  vec3 c = mix(uS4, uS3, smoothstep(0.14, 0.26, y));',
    '  c = mix(c, uS2, smoothstep(0.22, 0.36, y));',
    '  c = mix(c, uS1, smoothstep(0.32, 0.58, y));',
    '  return mix(c, uS0, smoothstep(0.55, 1.0, y)); }',

    'void main(){',
    '  vec2 res = uRes * uFrame.zw;',
    '  vec2 uv = (gl_FragCoord.xy - uRes * uFrame.xy) / res;',
    '  float aspect = res.x / res.y;',
    '  vec2 p = vec2(uv.x * aspect, uv.y);',
    '  float px = 1.0 / res.y;',
    '  vec3 col = sky(uv.y);',

    /* faint stars, high in the sky (sized against the full screen, so a small frame doesn't shrink them to noise) */
    '  vec2 sg = p * 260.0 * uFrame.w; float s = hash(floor(sg));',
    '  float star = step(0.9965, s) * smoothstep(0.5, 0.0, length(fract(sg) - 0.5)) * (0.55 + 0.45*sin(uTime*1.7 + s*80.0));',
    '  col += star * 0.6 * smoothstep(0.4, 0.9, uv.y) * vec3(0.92, 0.95, 1.0);',

    /* aurora curtains */
    '  float t = uTime * 0.035;',
    '  vec3 aur = vec3(0.0);',
    '  for (int i = 0; i < 3; i++){',
    '    float fi = float(i);',
    '    float x = p.x * 0.55 + fi * 1.9;',
    '    float band = 0.40 + fi*0.05 + 0.06*sin(x*2.2 + t*3.0 + fi*2.0) + 0.16*(fbm(vec2(x*1.2, t + fi*3.0)) - 0.5);',
    '    float d = uv.y - band;',
    /* tall, soft vertical curtains: blurred base, long fade upward */
    '    float curtain = smoothstep(-0.10, 0.02, d) * exp(-max(d, 0.0) * (2.2 + fi*1.2));',
    '    float streak = fbm(vec2(x*7.0, t*2.0 + fi*7.0));',
    '    float rays = pow(smoothstep(0.30, 0.85, streak), 1.6);',
    '    float mask = smoothstep(0.35, 0.75, fbm(vec2(x*0.9 + 4.0, t*0.6 + fi)));',
    '    vec3 c = mix(uA1, uA2, clamp(d*2.5, 0.0, 1.0));',
    '    c = mix(c, uA3, smoothstep(0.18, 0.5, d));',
    '    aur += c * curtain * rays * mask * (1.0 - fi*0.3);',
    '  }',
    /* the curtains swell and brighten under the cursor (uMouse.z = presence, eased in JS) */
    '  float near = exp(-pow((gl_FragCoord.x / uRes.x - uMouse.x) * (uRes.x / uRes.y) * 2.2, 2.0)) * uMouse.z;',
    '  col += aur * uIntensity * (1.0 + 0.9 * near);',

    /* contour-band ridges: four layers stepping darker toward the viewer, each with a faint hairline crest */
    '  for (int i = 0; i < 4; i++){',
    '    float fi = float(i);',
    '    float k = fi / 3.0;',
    '    float h = 0.10 - fi*0.022 + (0.15 - fi*0.03)*ridged(vec2(p.x*(1.1 + fi*0.6) + fi*11.0, fi*1.7));',
    '    col = mix(col, mix(uRidgeFar, uRidgeNear, k), smoothstep(h + px, h - px, uv.y));',
    '    col = mix(col, uContour, smoothstep(1.4*px, 0.0, abs(uv.y - h)) * (0.16 - k*0.1));',
    '  }',

    /* vignette */
    '  col *= 1.0 - 0.32 * pow(length(uv - vec2(0.5, 0.62)), 2.0);',

    /* Tottori mezzotint: sparse speckle that shifts slowly, like old print stock */
    '  float g = hash(floor(gl_FragCoord.xy / 1.4) + floor(uTime * 6.0) * 17.0);',
    '  float lum = dot(col, vec3(0.3, 0.59, 0.11));',
    '  col += (step(0.88, g) * 0.03 - step(g, 0.08) * 0.025) * (0.4 + lum);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var UNIFORM_TOKENS = {
    uS0: '--sky-0', uS1: '--sky-1', uS2: '--sky-2', uS3: '--sky-3', uS4: '--sky-4',
    uA1: '--aurora-1', uA2: '--aurora-2', uA3: '--aurora-3',
    uRidgeFar: '--ridge-far', uRidgeNear: '--ridge-near', uContour: '--ridge-contour'
  };
  var INTENSITY = { clear: 1.0, snow: 0.6, blizzard: 0.18 };
  var RENDER_SCALE = 0.6; // the sky is soft; rendering below CSS resolution keeps it cheap on old laptops
  var SCISSOR_PAD = 2;    // canvas px added around a framed rectangle's scissor box

  var NO_OP = { pause: function () {}, resume: function () {}, frame: function () {} };

  function mount(canvas) {
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return NO_OP; // the CSS gradient fallback stays visible

    var prog = link(gl, VERT, FRAG);
    if (!prog) return NO_OP;
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var u = {};
    ['uRes', 'uTime', 'uIntensity', 'uMouse', 'uFrame'].concat(Object.keys(UNIFORM_TOKENS))
      .forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });

    var style = getComputedStyle(document.documentElement);
    Object.keys(UNIFORM_TOKENS).forEach(function (k) {
      var rgb = toRgb(style.getPropertyValue(UNIFORM_TOKENS[k]).trim());
      gl.uniform3f(u[k], rgb[0], rgb[1], rgb[2]);
    });

    function resize() {
      canvas.width = Math.max(1, Math.round(innerWidth * RENDER_SCALE));
      canvas.height = Math.max(1, Math.round(innerHeight * RENDER_SCALE));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      scissor();
    }

    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var start = performance.now() - 40000; // open mid-dance, not at t = 0
    var intensity = INTENSITY[NOEL.state.get('world.weather')] || 1;
    var targetIntensity = intensity;

    var mouse = { x: 0.5, z: 0, tx: 0.5, tz: 0 };
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      mouse.tx = e.clientX / innerWidth;
      mouse.tz = 1;
    });
    document.addEventListener('pointerleave', function () { mouse.tz = 0; });

    function draw(now) {
      intensity += (targetIntensity - intensity) * (still ? 1 : 0.02);
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.z += (mouse.tz - mouse.z) * 0.03;
      gl.uniform3f(u.uMouse, mouse.x, 0, still ? 0 : mouse.z);
      gl.uniform1f(u.uTime, (now - start) / 1000);
      gl.uniform1f(u.uIntensity, intensity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    var raf = 0;
    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (!document.hidden) draw(now);
    }
    function resume() { if (!raf && !still) raf = requestAnimationFrame(loop); }
    function pause() { cancelAnimationFrame(raf); raf = 0; }

    var view = [0, 0, 1, 1]; // preallocated: frame() runs every frame on the 3D desk, so it allocates nothing
    function frame(rect) {
      var x = 0, y = 0, w = 1, h = 1;
      if (rect) {
        x = rect.left / innerWidth;
        y = 1 - (rect.top + rect.height) / innerHeight;
        w = rect.width / innerWidth;
        h = rect.height / innerHeight;
      }
      if (x === view[0] && y === view[1] && w === view[2] && h === view[3]) return;
      view[0] = x; view[1] = y; view[2] = w; view[3] = h;
      gl.uniform4f(u.uFrame, x, y, w, h);
      scissor();
      if (still) draw(performance.now());
    }
    gl.uniform4f(u.uFrame, 0, 0, 1, 1);

    /*
     * Shade only the framed rectangle (on the 3D desk that's the window, a small part of the screen). In canvas
     * pixels, GL origin bottom-left, rounded outward by SCISSOR_PAD so no seam shows at the window's edges. The
     * full screen (the classic desk) needs no scissor.
     */
    function scissor() {
      if (view[0] <= 0 && view[1] <= 0 && view[2] >= 1 && view[3] >= 1) {
        gl.disable(gl.SCISSOR_TEST);
        return;
      }
      var cw = canvas.width, ch = canvas.height;
      var x0 = Math.max(0, Math.floor(view[0] * cw) - SCISSOR_PAD);
      var y0 = Math.max(0, Math.floor(view[1] * ch) - SCISSOR_PAD);
      var x1 = Math.min(cw, Math.ceil((view[0] + view[2]) * cw) + SCISSOR_PAD);
      var y1 = Math.min(ch, Math.ceil((view[1] + view[3]) * ch) + SCISSOR_PAD);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
    }

    NOEL.state.watch('world.weather', function (w) {
      targetIntensity = INTENSITY[w];
      if (still) draw(performance.now());
    });
    window.addEventListener('resize', function () { resize(); if (still) draw(performance.now()); });

    resize();
    canvas.classList.add('is-live');
    if (still) draw(performance.now());
    else resume();
    return { pause: pause, resume: resume, frame: frame };
  }

  function link(gl, vs, fs) {
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error('[NOEL] aurora shader failed: ' + gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    }
    var v = compile(gl.VERTEX_SHADER, vs);
    var f = compile(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[NOEL] aurora link failed: ' + gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  /* Any CSS colour -> [r, g, b] in 0..1, via the 2D canvas colour parser. */
  var parser = document.createElement('canvas').getContext('2d');
  function toRgb(css) {
    parser.fillStyle = '#000';
    parser.fillStyle = css || '#000';
    var v = parser.fillStyle;
    if (v.charAt(0) === '#') {
      return [1, 3, 5].map(function (i) { return parseInt(v.substr(i, 2), 16) / 255; });
    }
    var m = v.match(/[\d.]+/g) || [0, 0, 0];
    return [m[0] / 255, m[1] / 255, m[2] / 255];
  }

  NOEL.aurora = { mount: mount };
})();
