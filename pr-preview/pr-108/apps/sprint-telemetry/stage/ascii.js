/*
 * apps/sprint-telemetry/ascii.js
 * The living ASCII backdrop: a faint field of graphite characters on the cream stage, like engraved letterpress
 * that breathes. It sits under everything and never fights the words: under any text block it fades to a whisper.
 *
 *   var ascii = STX.createAscii(g, ctx.token);   // g = the stage canvas 2D context (app.js)
 *   ascii.setMode('breathe' | 'stretch' | 'flow' | 'frost' | 'calm');
 *   ascii.ripple(x, y, strength);                 // stage pixels from the top-left; strength ~0.3 (soft) .. 1 (slam)
 *   ascii.dim([{ x, y, w, h }, ...]);             // stage-pixel boxes behind text; [] or null clears
 *   ascii.draw(dt, t, w, h);                      // app.js calls this every frame, in screen space, before the camera
 *
 * Modes (they ease into each other, never snap):
 *   breathe  slow noise with a seven-second breath        stretch  streaks pulled toward the centre, strokes elongate
 *   flow     the field drifts upward (the speedrun)        frost    locks still, thinner and cooler
 *   calm     the same field at lower amplitude (closing poster)
 *
 * Cost: glyphs are pre-rendered once per resize into an atlas (glyph x alpha level x tint); no fillText per frame.
 * The field lives in its own canvas: each frame recomputes every cell but redraws only the cells whose glyph changed
 * (capped per frame), then the stage gets one drawImage of the field. Under reduced motion the field is painted
 * once (per resize, mode or dim change) and only blitted after that.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};

  /* Index 0 is blank; 1..9 get heavier; 10..13 are box strokes ─ │ ╲ ╱ drawn as hairlines. */
  var GLYPHS = ' .:-=+*#%@';
  var STROKE_H = 10;
  var STROKE_V = 11;
  var STROKE_D = 12; // ╲ top-left to bottom-right
  var STROKE_A = 13; // ╱ bottom-left to top-right
  var GLYPH_COUNT = 14;

  /* Alpha per level. Level 0 (0.03) is what a dimmed cell may use: always <= 0.04 behind text. */
  var LEVELS = [0.03, 0.055, 0.085, 0.115, 0.15, 0.185, 0.225, 0.27];
  var DIM_MAX_LEVEL = 0;
  var DIM_MAX_GLYPH = 2;

  var BASE_CELL = 14;      // cell width at 1280 wide
  var CELL_RATIO = 1.6;    // cell height / width
  var MAX_RIPPLES = 6;
  var BUDGET = 260;        // most cells redrawn in one frame; the rest catch up on the next
  var PHASES = 3;          // each frame recomputes one cell in three (a fixed random third): ~20 Hz per cell

  var MODES = {
    //          amp   speed  drift stretch frost alpha
    breathe: [1.0, 0.07, 0.0, 0.0, 0.0, 1.0],
    stretch: [1.0, 0.10, 0.0, 1.0, 0.0, 1.0],
    flow:    [1.0, 0.12, 1.0, 0.0, 0.0, 1.0],
    frost:   [0.9, 0.0, 0.0, 0.0, 1.0, 0.72],
    calm:    [0.62, 0.04, 0.0, 0.0, 0.0, 0.8]
  };

  /* ------------------------------------------------------------------ pure helpers (tested in node) */

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  /* Cell size in stage pixels: about 14 px at 1280 wide, scaling with the stage so the texture reads the same on
     any projector. Never under 9 px, so a small window does not turn into grey static. */
  function cellSize(w) {
    var cw = Math.max(9, BASE_CELL * (w / 1280));
    return { cw: cw, ch: cw * CELL_RATIO };
  }

  /* Intensity v (0..1) to a glyph index (0 = blank) and an alpha level. */
  function glyphFor(v) {
    if (!(v > 0)) return 0;
    return clamp(Math.ceil(Math.pow(v, 1.7) * 9), 1, 9); // light marks dominate; # % @ only at the very top
  }
  function levelFor(v, alphaScale) {
    if (!(v > 0)) return 0;
    return clamp(Math.floor(Math.pow(v, 1.15) * alphaScale * LEVELS.length), 0, LEVELS.length - 1);
  }

  /* Direction from the centre to a stroke glyph that lies along it (screen y points down). */
  function strokeFor(ux, uy) {
    var a = Math.atan2(uy, ux); // -PI..PI
    var k = ((Math.round(a / (Math.PI / 4)) % 4) + 4) % 4; // 0: ─  1: ╲  2: │  3: ╱
    return [STROKE_H, STROKE_D, STROKE_V, STROKE_A][k];
  }

  /* Seeded permutation for the noise below. */
  var PERM = new Uint8Array(512);
  (function seed() {
    var p = [];
    var i;
    for (i = 0; i < 256; i++) p.push(i);
    var s = 1337;
    for (i = 255; i > 0; i--) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      var j = s % (i + 1);
      var tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();

  /* Improved Perlin gradient noise, mapped to about 0..1 (organic contours, no visible lattice). */
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function grad(h, x, y, z) {
    var k = h & 15;
    var u = k < 8 ? x : y;
    var v = k < 4 ? y : (k === 12 || k === 14 ? x : z);
    return ((k & 1) ? -u : u) + ((k & 2) ? -v : v);
  }
  function noise3(x, y, z) {
    var xf = Math.floor(x);
    var yf = Math.floor(y);
    var zf = Math.floor(z);
    var X = xf & 255;
    var Y = yf & 255;
    var Z = zf & 255;
    x -= xf;
    y -= yf;
    z -= zf;
    var u = fade(x);
    var v = fade(y);
    var w = fade(z);
    var A = PERM[X] + Y;
    var AA = PERM[A] + Z;
    var AB = PERM[A + 1] + Z;
    var B = PERM[X + 1] + Y;
    var BA = PERM[B] + Z;
    var BB = PERM[B + 1] + Z;
    var l1 = grad(PERM[AA], x, y, z);
    var l2 = grad(PERM[BA], x - 1, y, z);
    var l3 = grad(PERM[AB], x, y - 1, z);
    var l4 = grad(PERM[BB], x - 1, y - 1, z);
    var l5 = grad(PERM[AA + 1], x, y, z - 1);
    var l6 = grad(PERM[BA + 1], x - 1, y, z - 1);
    var l7 = grad(PERM[AB + 1], x, y - 1, z - 1);
    var l8 = grad(PERM[BB + 1], x - 1, y - 1, z - 1);
    var a1 = l1 + (l2 - l1) * u;
    var a2 = l3 + (l4 - l3) * u;
    var a3 = l5 + (l6 - l5) * u;
    var a4 = l7 + (l8 - l7) * u;
    var b1 = a1 + (a2 - a1) * v;
    var b2 = a3 + (a4 - a3) * v;
    var n = b1 + (b2 - b1) * w; // about -1..1
    n = 0.5 + n * 0.55;
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  /* Two octaves, roughly 0..1 centred on 0.5. Each octave is turned off the grid axes so the lattice never shows. */
  var R1C = Math.cos(0.61);
  var R1S = Math.sin(0.61);
  var R2C = Math.cos(-1.13);
  var R2S = Math.sin(-1.13);
  function fbm(x, y, z) {
    var a = noise3(x * R1C - y * R1S, x * R1S + y * R1C, z);
    var b = noise3((x * R2C - y * R2S) * 2.3 + 17.1, (x * R2S + y * R2C) * 2.3 + 3.7, z * 1.7);
    return (a * 2 + b) / 3;
  }

  /* The live part of a rect list: accepts { x, y, w, h } or DOMRect-like { left, top, width, height }. */
  function normRects(rects) {
    if (!rects) return [];
    var list = Array.isArray(rects) ? rects : [rects];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r) continue;
      var x = r.x != null ? r.x : r.left;
      var y = r.y != null ? r.y : r.top;
      var w = r.w != null ? r.w : r.width;
      var h = r.h != null ? r.h : r.height;
      if (isFinite(x) && isFinite(y) && w > 0 && h > 0) out.push({ x: +x, y: +y, w: +w, h: +h });
    }
    return out;
  }

  STX.asciiInternals = {
    GLYPHS: GLYPHS, LEVELS: LEVELS, MODES: MODES, DIM_MAX_LEVEL: DIM_MAX_LEVEL,
    cellSize: cellSize, glyphFor: glyphFor, levelFor: levelFor, strokeFor: strokeFor,
    noise3: noise3, fbm: fbm, normRects: normRects
  };

  /* ------------------------------------------------------------------ the backdrop */

  STX.createAscii = function (g, readToken, opts) {
    opts = opts || {};
    var token = typeof readToken === 'function' ? readToken : function () { return ''; };

    var W = 0;
    var H = 0;
    var dpr = 1;
    var cw = BASE_CELL;           // cell size in stage px
    var ch = BASE_CELL * CELL_RATIO;
    var cwd = 0;                  // cell size in device px (whole pixels, so cells tile the field exactly)
    var chd = 0;
    var cols = 0;
    var rows = 0;
    var reduced = false;

    // Per cell (rebuilt per resize)
    var n = 0;
    var px;      // top-left in device px
    var py;
    var cx;      // centre, stage px
    var cy;
    var ux;      // unit direction from the stage centre
    var uy;
    var rn;      // distance from the centre, 0..1
    var stroke;  // stroke glyph that lies along the radius
    var rnd;     // fixed per-cell random 0..1
    var phase;   // which frame of PHASES recomputes this cell
    var capT;    // dim target: 0 under text, 1 elsewhere
    var capC;    // dim current (eases toward capT)
    var shown;   // what the field canvas shows for this cell now (packed glyph/level/tint), -1 unknown

    var atlas = null;
    var field = null;  // the whole backdrop, device px; only changed cells are redrawn into it
    var fg = null;
    var cursor = 0;    // where the next pass starts, so a capped pass never starves the same rows
    var fresh = true;  // repaint everything on the next pass (resize, reduced-motion change)
    var pending = false; // the last pass hit its budget; cells are still catching up
    var frame = 0;
    var lastSig = new Array(11); // what fed the field last frame (empty slots: the first frame always counts as a change)
    var settle = 0;

    var modeName = 'breathe';
    var target = MODES.breathe.slice();
    var p = MODES.breathe.slice(); // eased live params: amp, speed, drift, stretch, frost, alpha
    var clockZ = 0;      // noise time
    var clockFlow = 0;   // upward drift, in noise units
    var clockPull = 0;   // radial pull, in noise units
    var clockBreath = 0; // the seven-second breath
    var ripples = [];
    var rects = [];

    function makeCanvas(w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w));
      c.height = Math.max(1, Math.ceil(h));
      return c;
    }

    /* Glyph atlas, one cell per glyph x level x tint, at device resolution. Tint 0 graphite; tint 1 frost (graphite
       with ink laid over it: colder, and used at the lower frost alpha). Strokes run edge to edge so neighbours join
       into streaks. */
    function buildAtlas() {
      atlas = makeCanvas(cwd * GLYPH_COUNT, chd * LEVELS.length * 2);
      var a = atlas.getContext('2d');
      var graphite = token('--stx-graphite') || 'gray';
      var ink = token('--stx-ink') || 'black';
      var mono = token('--stx-mono') || 'monospace';
      a.font = '400 ' + (cw * 1.12 * dpr).toFixed(2) + 'px ' + mono;
      a.textAlign = 'center';
      a.textBaseline = 'middle';
      a.lineCap = 'butt';
      a.lineWidth = Math.max(1, 0.9 * dpr);

      for (var tint = 0; tint < 2; tint++) {
        for (var l = 0; l < LEVELS.length; l++) {
          var oy = (tint * LEVELS.length + l) * chd;
          a.globalAlpha = LEVELS[l];
          a.fillStyle = graphite;
          a.strokeStyle = graphite;
          for (var gi = 1; gi < GLYPH_COUNT; gi++) {
            var ox = gi * cwd;
            var mx = ox + cwd / 2;
            var my = oy + chd / 2;
            if (gi < GLYPHS.length) {
              a.fillText(GLYPHS[gi], mx, my + 0.04 * chd);
            } else {
              a.save();
              a.beginPath();
              a.rect(ox, oy, cwd, chd);
              a.clip();
              a.beginPath();
              if (gi === STROKE_H) { a.moveTo(ox, my); a.lineTo(ox + cwd, my); }
              else if (gi === STROKE_V) { a.moveTo(mx, oy); a.lineTo(mx, oy + chd); }
              else if (gi === STROKE_D) { a.moveTo(ox, oy); a.lineTo(ox + cwd, oy + chd); }
              else { a.moveTo(ox, oy + chd); a.lineTo(ox + cwd, oy); }
              a.stroke();
              a.restore();
            }
          }
          if (tint === 1) {
            a.save();
            a.globalCompositeOperation = 'source-atop';
            a.globalAlpha = 0.45;
            a.fillStyle = ink;
            a.fillRect(0, oy, cwd * GLYPH_COUNT, chd);
            a.restore();
          }
        }
      }
      a.globalAlpha = 1;
    }

    function buildGrid() {
      var size = cellSize(W);
      cwd = Math.max(1, Math.round(size.cw * dpr));
      chd = Math.max(1, Math.round(size.ch * dpr));
      cw = cwd / dpr;
      ch = chd / dpr;
      var fw = Math.max(1, Math.round(W * dpr));
      var fh = Math.max(1, Math.round(H * dpr));
      cols = Math.ceil(fw / cwd) + 1;
      rows = Math.ceil(fh / chd) + 1;
      n = cols * rows;
      px = new Int32Array(n);
      py = new Int32Array(n);
      cx = new Float32Array(n);
      cy = new Float32Array(n);
      ux = new Float32Array(n);
      uy = new Float32Array(n);
      rn = new Float32Array(n);
      stroke = new Uint8Array(n);
      rnd = new Float32Array(n);
      phase = new Uint8Array(n);
      capT = new Float32Array(n);
      capC = new Float32Array(n);
      shown = new Int16Array(n);
      // Centre the grid on the stage so the pattern is symmetric.
      var ox = Math.round((fw - cols * cwd) / 2);
      var oy = Math.round((fh - rows * chd) / 2);
      var mx = W / 2;
      var my = H / 2;
      var maxR = Math.sqrt(mx * mx + my * my) || 1;
      var s = 9781;
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var i = r * cols + c;
          px[i] = ox + c * cwd;
          py[i] = oy + r * chd;
          var x = (px[i] + cwd / 2) / dpr;
          var y = (py[i] + chd / 2) / dpr;
          var dx = x - mx;
          var dy = y - my;
          var d = Math.sqrt(dx * dx + dy * dy) || 1;
          cx[i] = x;
          cy[i] = y;
          ux[i] = dx / d;
          uy[i] = dy / d;
          rn[i] = d / maxR;
          stroke[i] = strokeFor(dx, dy);
          s = (s * 16807) % 2147483647;
          rnd[i] = s / 2147483647;
          s = (s * 16807) % 2147483647;
          phase[i] = Math.floor((s / 2147483647) * PHASES);
          shown[i] = -1;
        }
      }
      field = makeCanvas(fw, fh);
      fg = field.getContext('2d');
      cursor = 0;
      fresh = true;
      applyDim(true);
    }

    function applyDim(snap) {
      if (!n) return;
      var padX = cw * 0.75;
      var padY = ch * 0.5;
      for (var i = 0; i < n; i++) {
        var inside = 0;
        for (var k = 0; k < rects.length; k++) {
          var b = rects[k];
          if (cx[i] >= b.x - padX && cx[i] <= b.x + b.w + padX && cy[i] >= b.y - padY && cy[i] <= b.y + b.h + padY) {
            inside = 1;
            break;
          }
        }
        capT[i] = inside ? 0 : 1;
        if (snap) capC[i] = capT[i];
      }
    }

    function ensure(w, h) {
      var nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === W && h === H && nextDpr === dpr && atlas) return;
      W = w;
      H = h;
      dpr = nextDpr;
      reduced = opts.reducedMotion != null ? !!opts.reducedMotion
        : !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      buildGrid();
      buildAtlas();
    }

    /* What cell i should show now, packed: glyph | level << 4 | tint << 7; 0 is blank. */
    function cellCode(i, amp, f) {
      var x = cx[i];
      var y = cy[i];
      var stretchAmt = p[3];
      var flowAmt = p[2];
      var frostAmt = p[4];

      var v = fbm(x * f, y * f + clockFlow, clockZ);
      if (stretchAmt > 0.01) {
        // Polar sample: slow along the radius, quick across it, so features become streaks toward the centre.
        var vr = fbm(ux[i] * 3.2, uy[i] * 3.2, rn[i] * 2.4 + clockPull + clockZ * 0.3);
        v += (vr - v) * stretchAmt;
      }
      v = (v - 0.465) / 0.38 * amp; // ~40% of cells blank; peaks ~0.85, leaving room for ripples

      var nr = ripples.length;
      if (nr) {
        // A ring lifts every cell it crosses, blank ones too, so it reads as a ring and not a flare.
        var lift = 0;
        for (var k = 0; k < nr; k++) {
          var rp = ripples[k];
          var ddx = x - rp.x;
          var ddy = y - rp.y;
          var off = (Math.sqrt(ddx * ddx + ddy * ddy) - rp.r) / rp.width;
          if (off > -3 && off < 3) lift += rp.a * Math.exp(-off * off);
        }
        if (lift > 0.02) v = (v > 0 ? v : 0) + lift;
      }

      if (!(v > 0)) return 0;
      if (v > 1) v = 1;

      var gi = glyphFor(v);
      var lv = levelFor(v, p[5]);
      var rr = rnd[i];

      // Stretch: more of the field turns into radial strokes the further out it is, so the streaks lengthen outward.
      if (stretchAmt > 0.01 && rr < stretchAmt * (0.15 + 0.8 * rn[i])) gi = stroke[i];
      else if (flowAmt > 0.01 && rr > 1 - flowAmt * 0.22 && gi > 1) gi = STROKE_V;

      var cap = capC[i];
      if (cap < 0.999) {
        var maxL = DIM_MAX_LEVEL + Math.floor(cap * (LEVELS.length - 1 - DIM_MAX_LEVEL));
        var maxG = DIM_MAX_GLYPH + Math.floor(cap * (9 - DIM_MAX_GLYPH));
        if (lv > maxL) lv = maxL;
        if (gi > 9) { if (cap < 0.5) gi = DIM_MAX_GLYPH; }
        else if (gi > maxG) gi = maxG;
      }

      var tint = frostAmt > 0.01 && rr < frostAmt ? 1 : 0;
      return gi | (lv << 4) | (tint << 7);
    }

    /* Bring the field canvas up to date: recompute every cell, redraw only the ones whose glyph changed, at most
       `budget` of them (the rest catch up next frame). */
    function update(budget, part) {
      var amp = p[0] * (reduced ? 1 : 0.86 + 0.14 * Math.sin(clockBreath));
      var f = 0.085 / cw; // noise units per stage px: a feature is ~12 cells wide
      var L = LEVELS.length;
      if (fresh) {
        fg.setTransform(1, 0, 0, 1, 0, 0);
        fg.clearRect(0, 0, field.width, field.height);
        for (var j = 0; j < n; j++) shown[j] = 0;
        fresh = false;
        budget = n;
        part = false;
      }
      // A third of the cells per frame, when asked: the field moves slowly and glyphs change in steps anyway.
      var now = (frame++) % PHASES;
      var drawn = 0;
      var start = cursor;
      for (var step = 0; step < n; step++) {
        var i = start + step;
        if (i >= n) i -= n;
        if (part && phase[i] !== now) continue;
        var code = cellCode(i, amp, f);
        if (code === shown[i]) continue;
        if (drawn >= budget) {
          cursor = i;
          pending = true;
          return;
        }
        fg.clearRect(px[i], py[i], cwd, chd);
        if (code) {
          var gi = code & 15;
          var row = ((code >> 7) & 1) * L + ((code >> 4) & 7);
          fg.drawImage(atlas, gi * cwd, row * chd, cwd, chd, px[i], py[i], cwd, chd);
        }
        shown[i] = code;
        drawn++;
      }
      cursor = 0;
      pending = false;
    }

    function step(dt) {
      // Ease toward the mode over about 0.6 s; frost locks faster (bullet time should feel like a stop).
      var k = 1 - Math.exp(-dt / 0.6);
      var kFast = 1 - Math.exp(-dt / 0.18);
      for (var j = 0; j < p.length; j++) {
        var kk = (target[4] > 0.5 && (j === 1 || j === 2 || j === 4)) ? kFast : k;
        p[j] += (target[j] - p[j]) * kk;
        if (Math.abs(target[j] - p[j]) < 1e-4) p[j] = target[j];
      }
      clockZ += p[1] * dt;
      clockFlow += p[2] * 0.55 * dt;
      clockPull += p[3] * 0.35 * dt;
      clockBreath += (Math.PI * 2 / 7) * dt * (1 - p[4]);

      for (var r = ripples.length - 1; r >= 0; r--) {
        var rp = ripples[r];
        rp.age += dt;
        rp.r += rp.speed * dt;
        rp.a = rp.s * 0.75 * Math.exp(-rp.age * 1.5);
        if (rp.a < 0.01) ripples.splice(r, 1);
      }

      var kd = 1 - Math.exp(-dt / 0.15);
      var moving = false;
      for (var i = 0; i < n; i++) {
        var t = capT[i];
        var c = capC[i];
        if (c !== t) {
          capC[i] = Math.abs(t - c) < 0.002 ? t : c + (t - c) * kd;
          moving = true;
        }
      }

      // Nothing that feeds the field changed (frost, once it has locked): skip the whole pass, after a few more
      // frames so every phase of cells has caught up with the last change.
      var changed = sigPut(0, clockZ) | sigPut(1, clockFlow) | sigPut(2, clockPull) | sigPut(3, clockBreath) |
        sigPut(4, p[0]) | sigPut(5, p[2]) | sigPut(6, p[3]) | sigPut(7, p[4]) | sigPut(8, p[5]) |
        sigPut(9, ripples.length) | sigPut(10, moving ? 1 : 0);
      if (changed) settle = PHASES;
      else if (settle > 0) settle--;
      return settle === 0 && !pending;
    }

    // Stores one input of the field and says whether it changed since last frame (numbers only, no allocation).
    // NaN counts as equal to NaN, as the old string signature did.
    function sigPut(i, v) {
      var was = lastSig[i];
      if (was === v || (v !== v && was !== was)) return 0;
      lastSig[i] = v;
      return 1;
    }

    var stillDirty = true;

    function draw(dt, t, w, h) {
      if (!(w > 0) || !(h > 0)) return;
      ensure(w, h);
      if (!atlas || !field) return;

      if (reduced) {
        // Still: settle on the mode and repaint only when something changed (resize, mode, dim).
        if (stillDirty || fresh) {
          p = target.slice();
          for (var i = 0; i < n; i++) capC[i] = capT[i];
          update(n);
          stillDirty = false;
        }
      } else if (!step(clamp(+dt || 0, 0, 0.1)) || fresh) {
        update(BUDGET, true);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(field, 0, 0, field.width / dpr, field.height / dpr);
    }

    return {
      setMode: function (name) {
        if (!MODES[name]) return;
        modeName = name;
        target = MODES[name].slice();
        stillDirty = true;
      },
      ripple: function (x, y, strength) {
        if (reduced) return;
        var s = strength == null ? 0.6 : clamp(+strength || 0, 0, 1.5);
        if (!(s > 0)) return;
        var rx = x == null ? W / 2 : +x;
        var ry = y == null ? H / 2 : +y;
        if (!isFinite(rx) || !isFinite(ry)) return;
        if (ripples.length >= MAX_RIPPLES) ripples.shift();
        var span = Math.max(W, H) || 1280;
        ripples.push({ x: rx, y: ry, s: s, a: s * 0.75, age: 0, r: 0, speed: span * 0.34, width: cw * 2.2 });
      },
      dim: function (list) {
        rects = normRects(list);
        applyDim(false);
        stillDirty = true;
      },
      draw: draw,
      get mode() { return modeName; }
    };
  };
})();
