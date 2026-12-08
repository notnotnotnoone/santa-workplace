/*
 * apps/sprint-telemetry/atmos.js
 * The polar night behind every exhibit: slow aurora curtains drawn on a tiny canvas and blown up
 * soft, plus a faint ASCII field that only lights where the aurora is bright.
 * Cheap on purpose: the curtains render at 1/8 size, the ASCII field redraws ~12 times a second.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  var GLYPHS = ' .·:-=+*#%';

  ST.atmos = function (canvas, asciiCanvas, ctx, app) {
    var lib = ST.lib;
    var col = lib.tokens(ctx, ['st-night', 'st-aurora', 'st-aurora-2', 'st-aurora-3', 'st-ice', 'st-gold']);
    var cA = lib.rgb(col['st-aurora']), cB = lib.rgb(col['st-aurora-2']), cC = lib.rgb(col['st-aurora-3']), cG = lib.rgb(col['st-gold']), cN = lib.rgb(col['st-night']), cI = lib.rgb(col['st-ice']);
    var stars = [];
    var g = canvas.getContext('2d');
    var ag = asciiCanvas.getContext('2d');
    /* The aurora is computed into a tiny canvas and softened there (a blur on ~240x135 pixels costs
       almost nothing); the visible canvas is that soft image scaled up, with no full-screen filter. */
    var raw = document.createElement('canvas'), rg = raw.getContext('2d');
    var W = 0, H = 0, w = 0, h = 0, img = null;
    var aw = 0, ah = 0, cell = 16, dpr = 1;
    var progress = 0, progressShown = 0;
    var time = 0, asciiClock = 1;

    function resize() {
      var r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      w = Math.max(32, Math.round(W / 8)); h = Math.max(20, Math.round(H / 8));
      canvas.width = w; canvas.height = h;
      raw.width = w; raw.height = h;
      img = rg.createImageData(w, h);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      asciiCanvas.width = Math.round(W * dpr); asciiCanvas.height = Math.round(H * dpr);
      cell = Math.max(14, Math.round(Math.min(W, 1920) / 110));
      aw = Math.ceil(W / cell); ah = Math.ceil(H / (cell * 1.35));
      asciiClock = 1;
      allocField();
      buildAtlas();
      /* a thin scatter of stars, mostly high in the sky, a few of them slowly breathing */
      var rnd = lib.rng(2026);
      var n = Math.round(W * H / 9000);
      stars = [];
      for (var s = 0; s < n; s++) {
        var sy = Math.pow(rnd(), 1.6);
        stars.push({ x: rnd() * W, y: sy * H, r: rnd() < 0.12 ? 1.6 : 1, a: 0.12 + rnd() * 0.38 * (1 - sy * 0.7), p: rnd() * 6.28, f: rnd() < 0.3 ? 0.6 + rnd() * 1.4 : 0 });
      }
    }

    /* Aurora intensity over the small grid. Three drifting curtains shaped like the real thing:
       a sharp, bright lower hem that ripples across the sky, thin vertical rays, and a long fade
       upward. Each curtain covers a wide stretch of sky rather than a single pillar.
       Everything that depends only on the row or only on the column is worked out once per frame,
       so each pixel costs two exponentials per curtain. The ASCII layer reads the same values. */
    var vals = null, cxRow = [], rayCol = [], hemCol = [];
    function allocField() {
      vals = new Float32Array(w * h);
      for (var k = 0; k < 3; k++) { cxRow[k] = new Float32Array(h); rayCol[k] = new Float32Array(w); hemCol[k] = new Float32Array(w); }
    }
    function computeField(t, shift) {
      var k, x, y, nx;
      vals.fill(0);
      for (k = 0; k < 3; k++) {
        var phase = t * (0.05 + k * 0.017) + k * 2.1 + shift * 1.7;
        var inv = 1 / (0.17 + 0.05 * Math.sin(phase * 1.3 + k));
        var tau = 0.24 - k * 0.04, wk = k === 1 ? 1 : 0.8;
        var cr = cxRow[k], rc = rayCol[k], hc = hemCol[k];
        for (y = 0; y < h; y++) cr[y] = 0.16 + k * 0.34 + 0.1 * Math.sin(phase + (y / h) * 1.6);
        for (x = 0; x < w; x++) {
          nx = x / w;
          var r = 0.5 + 0.5 * Math.sin(nx * 70 + phase * 3.2 + 2.2 * Math.sin(nx * 9 + phase));
          rc[x] = (0.45 + 0.55 * r * r) * wk;
          hc[x] = 0.36 + k * 0.07 + 0.06 * Math.sin(nx * 6 + phase * 1.4) + 0.025 * Math.sin(nx * 17 - phase * 2.1);
        }
        for (y = 0; y < h; y++) {
          var ny = y / h, cxy = cr[y], row = y * w;
          for (x = 0; x < w; x++) {
            var d = (x / w - cxy) * inv;
            if (d > 3 || d < -3) continue;
            var dy = ny - hc[x];
            var vertical = dy > 0 ? Math.exp(-(dy * dy) / 0.0022) : Math.exp(dy / tau);
            vals[row + x] += Math.exp(-d * d) * rc[x] * vertical;
          }
        }
      }
    }

    function draw() {
      var d = img.data;
      var shift = progressShown;
      computeField(time, shift);
      /* exhibits drift the hue: emerald (01) to polar teal (02-04) to a touch of lamplight gold (05) */
      var warm = Math.max(0, (shift - 0.7) / 0.3) * 0.28;
      for (var y = 0; y < h; y++) {
        var ny = y / h;
        for (var x = 0; x < w; x++) {
          var v = Math.min(1, vals[y * w + x]);
          var hi = Math.max(0, 1 - ny * 0.9);
          /* green at the hem, cooling to teal as the curtain fades upward; the brightest folds go icy */
          var t1 = Math.min(1, Math.max(0, 1 - ny * 2.1) + shift * 0.2);
          var r = cA[0] * (1 - t1) + cB[0] * t1, gg = cA[1] * (1 - t1) + cB[1] * t1, b = cA[2] * (1 - t1) + cB[2] * t1;
          var ice = Math.max(0, v - 0.72) * 1.6;
          r += (cI[0] - r) * ice; gg += (cI[1] - gg) * ice; b += (cI[2] - b) * ice;
          r = r * (1 - warm) + cG[0] * warm; gg = gg * (1 - warm) + cG[1] * warm; b = b * (1 - warm) + cG[2] * warm;
          var a = v * 0.46 * (0.35 + 0.65 * hi);
          var top = Math.max(0, 0.22 - ny) * 0.5;
          var i = (y * w + x) * 4;
          d[i] = cN[0] + (r - cN[0]) * a + cC[0] * top;
          d[i + 1] = cN[1] + (gg - cN[1]) * a + cC[1] * top;
          d[i + 2] = cN[2] + (b - cN[2]) * a + cC[2] * top;
          d[i + 3] = 255;
        }
      }
      rg.putImageData(img, 0, 0);
      g.clearRect(0, 0, w, h);
      g.filter = 'blur(1.4px)';
      g.drawImage(raw, 0, 0);
      g.filter = 'none';
    }

    function drawAscii() {
      ag.setTransform(dpr, 0, 0, dpr, 0, 0);
      ag.clearRect(0, 0, W, H);
      ag.fillStyle = col['st-ice'];
      for (var si = 0; si < stars.length; si++) {
        var st = stars[si];
        ag.globalAlpha = st.f ? st.a * (0.55 + 0.45 * Math.sin(time * st.f + st.p)) : st.a;
        ag.fillRect(st.x, st.y, st.r, st.r);
      }
      var ch = cell * 1.35;
      for (var y = 0; y < ah; y++) {
        var ny = y / ah;
        var sy = Math.min(h - 1, Math.floor((y + 0.5) * ch / H * h));
        for (var x = 0; x < aw; x++) {
          var sx = Math.min(w - 1, Math.floor((x + 0.5) * cell / W * w));
          var v = Math.min(1, vals[sy * w + sx]);
          if (v < 0.18) continue;
          var gi = Math.min(GLYPHS.length - 1, Math.floor(v * GLYPHS.length));
          ag.globalAlpha = (v - 0.18) * 0.16 * (1 - ny * 0.6);
          ag.drawImage(atlas, gi * atlasW, 0, atlasW, atlasH, x * cell, y * ch, cell, ch);
        }
      }
      ag.globalAlpha = 1;
    }

    /* the glyphs are drawn once into a strip and stamped from there, which is far cheaper than text */
    var atlas = document.createElement('canvas'), atlasW = 1, atlasH = 1;
    function buildAtlas() {
      atlasW = Math.ceil(cell * dpr); atlasH = Math.ceil(cell * 1.35 * dpr);
      atlas.width = atlasW * GLYPHS.length; atlas.height = atlasH;
      var a = atlas.getContext('2d');
      a.clearRect(0, 0, atlas.width, atlas.height);
      a.font = Math.round(cell * 0.78 * dpr) + 'px ' + (ctx.token('--font-mono') || 'monospace');
      a.textBaseline = 'top';
      a.fillStyle = col['st-aurora'];
      for (var i = 0; i < GLYPHS.length; i++) a.fillText(GLYPHS[i], i * atlasW, 0);
    }

    resize();
    draw();
    drawAscii();

    var still = ctx.env.reducedMotion;
    var frameClock = 0;
    ctx.frame(function (dt) {
      if (still) return;
      dt = Math.min(dt, 0.1);
      time += dt;
      progressShown += (progress - progressShown) * Math.min(1, dt * 2.5);
      frameClock += dt;
      if (frameClock >= 1 / 30) { frameClock = 0; draw(); }
      asciiClock += dt;
      if (asciiClock >= 1 / 12) { asciiClock = 0; drawAscii(); }
    });

    return {
      resize: function () { resize(); draw(); drawAscii(); },
      progress: function (p) { progress = p; if (still) { progressShown = p; draw(); drawAscii(); } }
    };
  };
})();
