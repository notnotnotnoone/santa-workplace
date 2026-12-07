/*
 * apps/sprint-telemetry/ex2-sessions.js
 * Exhibit 02, Parallel Sessions: every AI chat of the weekend on one zoomable timeline.
 *  - a seismograph mini-map of the whole 52 hours (drag the window, or pick a zoom preset)
 *  - bars that show real working turns, token heat and tool-call bursts when zoomed in
 *  - branch connectors from each chat to the helper agents it spawned
 *  - colour by model, or lanes by teammate; click any bar for its inspector
 *  - three spotlights: peak swarm, the busiest hour, the longest hands-off run
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  var MIN = 60000, HOUR = 3600000;
  var TICKS = [MIN, 5 * MIN, 15 * MIN, 30 * MIN, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR];

  ST.ex.sessions = function (section, ctx, M, app) {
    var L = ST.lib;
    var lr = M.longest, burn = M.burn, peak = M.swarmPeak;
    var hpPerBurn = burn ? burn.tokens / M.hp.seriesTokens : 0;

    section.innerHTML =
      '<header class="st-ex-head">' +
        '<p class="st-eyebrow">02 · Parallel Sessions</p>' +
        '<h2 class="st-h">When every chat <em>ran</em></h2>' +
        '<p class="st-lede">Each bar is one AI chat, from its first message to its last. The bright pulses are the moments it was actually working; thin lines branch off to the helper agents it hired. Drag the waveform to zoom in.</p>' +
      '</header>' +
      '<div class="st-tl-spots" data-stop>' +
        '<button type="button" class="st-spot" data-spot="swarm"><span class="st-spot-k">Peak swarm</span><span class="st-spot-v">' + L.int(peak.agents) + ' AI agents at once</span></button>' +
        (burn ? '<button type="button" class="st-spot" data-spot="burn"><span class="st-spot-k">Peak madness hour</span><span class="st-spot-v">' + L.compact(burn.tokens, 1) + ' tokens in 60 min</span></button>' : '') +
        (lr ? '<button type="button" class="st-spot" data-spot="run"><span class="st-spot-k">Zero-touch run</span><span class="st-spot-v">' + Math.round(lr.minutes) + ' min · ' + L.int(lr.toolCalls) + ' steps</span></button>' : '') +
      '</div>' +
      '<div class="st-tl-caption"><p class="st-tl-caption-idle">Pick a spotlight, or drag the gold window across the waveform.</p><div class="st-tl-caption-on"></div></div>' +
      '<div class="st-tl-bar">' +
        '<div class="st-seg st-tl-group" role="group" aria-label="Group"><button type="button" class="is-on" data-g="model">By AI model</button><button type="button" data-g="person">Lanes by teammate</button></div>' +
        '<div class="st-seg st-tl-zoom" role="group" aria-label="Zoom"><button type="button" class="is-on" data-z="full">Full weekend</button><button type="button" data-z="6h">6-hour</button><button type="button" data-z="30m">30-min microscope</button></div>' +
      '</div>' +
      '<div class="st-tl">' +
        '<div class="st-tl-mini"><canvas class="st-tl-mini-canvas"></canvas><div class="st-tl-brush"><i class="st-tl-h st-tl-h-l"></i><i class="st-tl-h st-tl-h-r"></i></div></div>' +
        '<div class="st-tl-main"><canvas class="st-tl-canvas"></canvas></div>' +
        '<aside class="st-insp" aria-live="polite"></aside>' +
      '</div>' +
      '<div class="st-tl-foot"><div class="st-tl-legend"></div><p class="st-note st-tl-help">Drag to pan · pinch or Ctrl + scroll to zoom · click a bar for details</p></div>';

    var tl = section.querySelector('.st-tl');
    var main = section.querySelector('.st-tl-main');
    var canvas = section.querySelector('.st-tl-canvas');
    var mini = section.querySelector('.st-tl-mini');
    var miniCanvas = section.querySelector('.st-tl-mini-canvas');
    var brush = section.querySelector('.st-tl-brush');
    var caption = section.querySelector('.st-tl-caption');
    var captionOn = section.querySelector('.st-tl-caption-on');
    var insp = section.querySelector('.st-insp');
    var legendEl = section.querySelector('.st-tl-legend');

    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-ink-4', 'st-line', 'st-line-2', 'st-line-3', 'st-gold', 'st-gold-2', 'st-night', 'st-night-2', 'st-aurora', 'st-aurora-2', 'st-ice']);
    var mColor = {};
    M.models.forEach(function (m) { mColor[m.id] = ctx.token('--st-' + m.slot); });
    var pColor = {};
    M.people.forEach(function (p) { pColor[p.id] = ctx.token('--st-' + p.slot); });
    function colorOf(s) { return mColor[s.model] || ctx.token('--st-m-x'); }

    var T0 = M.start, T1 = M.end;
    var view = { a: T0 - 10 * MIN, b: T1 + 10 * MIN };
    var FULL = { a: view.a, b: view.b };

    var group = 'model';
    var modelFilter = null;
    var spot = null; /* { key, set, band:[a,b], line:t, text } */
    var hover = null, selected = null;
    var dirty = true, isVisible = false;

    /* Overlapping working turns inside one chat are helpers running in parallel: give each its own strand. */
    M.sessions.forEach(function (s) {
      var free = [];
      s.track = s.turns.map(function (w) {
        for (var k = 0; ; k++) if (!free[k] || free[k] <= w[0]) { free[k] = w[1]; return k; }
      });
      s.tracks = Math.max(1, free.length);
    });

    /* ---------------- layout: families packed into rows ---------------- */
    var roots = M.sessions.filter(function (s) { return !s.parent; });
    function familyOf(r) {
      var out = [r];
      (function walk(s) { s.children.forEach(function (c) { out.push(c); walk(c); }); })(r);
      return out;
    }
    var rows = [], lanes = [];
    var famSpan = new Map();
    roots.forEach(function (r) {
      var a = r.start, b = r.end;
      familyOf(r).forEach(function (s) { if (s.start < a) a = s.start; if (s.end > b) b = s.end; });
      famSpan.set(r, [a, b]);
    });
    var packGap = 6 * MIN;
    function packRows(list, rowFree, baseRow) {
      /* children of a root sit in rows under it; families reuse rows once the earlier family ends */
      list.sort(function (a, b) { return a.start - b.start; });
      var maxRow = baseRow;
      list.forEach(function (r) {
        var fam = familyOf(r);
        var kids = fam.slice(1).sort(function (a, b) { return a.start - b.start; });
        var kidRows = [];
        kids.forEach(function (k) {
          for (var i = 0; ; i++) { if (!kidRows[i] || kidRows[i] + packGap / 3 < k.start) { kidRows[i] = k.end; k._kr = i; break; } }
        });
        var height = 1 + kidRows.length;
        var famEnd = r.end;
        kids.forEach(function (k) { if (k.end > famEnd) famEnd = k.end; });
        var gapMs = packGap;
        for (var row = baseRow; ; row++) {
          var ok = true;
          for (var j = 0; j < height; j++) if ((rowFree[row + j] || 0) + gapMs > r.start) { ok = false; break; }
          if (ok) {
            for (j = 0; j < height; j++) rowFree[row + j] = famEnd;
            r._row = row;
            kids.forEach(function (k) { k._row = row + 1 + k._kr; });
            if (row + height > maxRow) maxRow = row + height;
            break;
          }
        }
      });
      return maxRow;
    }
    /* Rows are packed for the time window on screen, so a zoomed view fills the space with the chats
       that are actually in it. When the window changes, rows glide to their new places and chats that
       left the window fade out (trans holds where everything was drawn a moment ago). */
    var layoutKey = '', trans = null, TRANS = 0.55;
    function layout(a, b, instant) {
      a = a == null ? view.a : a; b = b == null ? view.b : b;
      packGap = L.clamp((b - a) * 0.002, 20000, 6 * MIN);
      var inView = roots.filter(function (r) { var sp = famSpan.get(r); return sp[1] >= a && sp[0] <= b; });
      var key = group + '|' + Math.round(packGap / 1000) + '|' + inView.map(function (r) { return r.idx; }).join(',');
      if (key === layoutKey) return;
      layoutKey = key;
      var snap = new Map(), laneSnap = {};
      M.sessions.forEach(function (s) { if (s._py != null) snap.set(s, s._py); s._row = null; s._py = null; });
      lanes.forEach(function (ln) { if (ln._py != null) laneSnap[ln.id] = [ln._py, ln._ph]; });
      lanes = [];
      if (group === 'model') {
        var n = packRows(inView.slice(), {}, 0);
        lanes.push({ id: null, label: '', from: 0, to: n });
      } else {
        var r0 = 0;
        M.people.forEach(function (p) {
          var mine = inView.filter(function (s) { return s.who === p.id; });
          if (!mine.length) return;
          var end = packRows(mine, {}, r0);
          lanes.push({ id: p.id, label: p.name, from: r0, to: end });
          r0 = end + 1;
        });
      }
      rows = lanes.length ? lanes[lanes.length - 1].to : 0;
      trans = (instant || ctx.env.reducedMotion || !snap.size) ? null : { t: 0, snap: snap, laneSnap: laneSnap, rh: rowH };
      dirty = true;
    }
    var relayoutTimer = null;
    function relayoutSoon() {
      if (relayoutTimer) relayoutTimer();
      relayoutTimer = ctx.timeout(function () { relayoutTimer = null; layout(); }, 260);
    }
    layout(FULL.a, FULL.b, true);

    /* ---------------- the seismograph: agents working, minute by minute ---------------- */
    var bins = Math.ceil((T1 - T0) / MIN) + 1;
    var activity = new Float32Array(bins);
    M.sessions.forEach(function (s) {
      s.turns.forEach(function (w) {
        var i0 = Math.max(0, Math.floor((w[0] - T0) / MIN)), i1 = Math.min(bins - 1, Math.floor((w[1] - T0) / MIN));
        for (var i = i0; i <= i1; i++) activity[i] += 1;
      });
    });
    var actMax = 1;
    for (var q = 0; q < bins; q++) if (activity[q] > actMax) actMax = activity[q];

    /* ---------------- canvases ---------------- */
    var g = canvas.getContext('2d'), mg = miniCanvas.getContext('2d');
    var W = 0, H = 0, MW = 0, MH = 0, dpr = 1;
    var gutter = 0, axisH = 30, rowH = 18;
    var hits = [];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var r = main.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var mr = mini.getBoundingClientRect();
      MW = Math.max(1, mr.width); MH = Math.max(1, mr.height);
      miniCanvas.width = Math.round(MW * dpr); miniCanvas.height = Math.round(MH * dpr);
      drawMini();
      dirty = true;
    }

    function xOf(t) { return gutter + (t - view.a) / (view.b - view.a) * (W - gutter - 12); }
    function tOf(x) { return view.a + (x - gutter) / (W - gutter - 12) * (view.b - view.a); }
    function mxOf(t) { return (t - FULL.a) / (FULL.b - FULL.a) * MW; }
    function mtOf(x) { return FULL.a + x / MW * (FULL.b - FULL.a); }

    function drawMini() {
      mg.setTransform(dpr, 0, 0, dpr, 0, 0);
      mg.clearRect(0, 0, MW, MH);
      var mid = MH / 2;
      mg.strokeStyle = col['st-line'];
      mg.beginPath(); mg.moveTo(0, mid + 0.5); mg.lineTo(MW, mid + 0.5); mg.stroke();
      /* one column per pixel: the busiest minute in that pixel */
      var grad = mg.createLinearGradient(0, 0, 0, MH);
      grad.addColorStop(0, col['st-ice']); grad.addColorStop(0.35, col['st-aurora']); grad.addColorStop(0.5, col['st-aurora-2']);
      grad.addColorStop(0.65, col['st-aurora']); grad.addColorStop(1, col['st-ice']);
      mg.fillStyle = grad;
      for (var x = 0; x < MW; x++) {
        var i0 = Math.floor((mtOf(x) - T0) / MIN), i1 = Math.floor((mtOf(x + 1) - T0) / MIN);
        var v = 0;
        for (var i = Math.max(0, i0); i <= Math.min(bins - 1, i1); i++) if (activity[i] > v) v = activity[i];
        if (!v) continue;
        var h = (v / actMax) * (MH / 2 - 3);
        mg.fillRect(x, mid - h, 1, h * 2);
      }
      /* day ticks */
      mg.fillStyle = col['st-ink-3'];
      mg.font = L.px(11) + 'px ' + (ctx.token('--st-mono') || 'monospace');
      mg.textBaseline = 'top';
      var d = new Date(FULL.a); d.setHours(24, 0, 0, 0);
      for (var t = d.getTime(); t < FULL.b; t += 24 * HOUR) {
        var px = mxOf(t);
        mg.fillRect(px, 0, 1, MH);
        mg.fillText(L.dayLabel(t).split(',')[0], px + 5, 4);
      }
      /* spotlight markers */
      [peak && peak.at, burn && burn.start, lr && lr.start].forEach(function (t) {
        if (!t) return;
        mg.fillStyle = col['st-gold'];
        mg.beginPath(); mg.arc(mxOf(t), MH - 5, 2.5, 0, Math.PI * 2); mg.fill();
      });
    }

    function syncBrush() {
      var x0 = mxOf(view.a), x1 = mxOf(view.b);
      brush.style.transform = 'translateX(' + Math.max(0, x0) + 'px)';
      brush.style.width = Math.max(6, Math.min(MW, x1) - Math.max(0, x0)) + 'px';
    }

    function pickStep() {
      var span = view.b - view.a, px = W - gutter;
      for (var i = 0; i < TICKS.length; i++) if (TICKS[i] / span * px >= 96) return TICKS[i];
      return 24 * HOUR;
    }

    function draw() {
      var span = view.b - view.a;
      var pxPerMin = (W - gutter) / (span / MIN);
      var avail = H - axisH - 8;
      rowH = L.clamp(avail / Math.max(1, rows + (lanes.length > 1 ? lanes.length - 1 : 0)), 8, 56);
      gutter = group === 'person' ? 118 : 0;
      hits = [];
      var tE = trans ? L.easeInOutCubic(L.clamp(trans.t / TRANS, 0, 1)) : 1;
      var rh = trans ? L.lerp(trans.rh, rowH, tE) : rowH; /* the row height bars are drawn at */

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);

      /* axis + grid */
      var step = pickStep();
      var first = Math.ceil(view.a / step) * step;
      if (step >= HOUR) { var dd = new Date(view.a); dd.setMinutes(0, 0, 0); first = dd.getTime(); while (first < view.a || L.hourOfDay(first) % (step / HOUR) !== 0) first += HOUR; }
      g.font = L.px(12) + 'px ' + (ctx.token('--st-mono') || 'monospace');
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      for (var t = first; t <= view.b; t += step) {
        var x = Math.round(xOf(t)) + 0.5;
        if (x < gutter) continue;
        var isDay = L.hourOfDay(t) === 0 && new Date(t).getMinutes() === 0;
        g.strokeStyle = isDay ? col['st-line-2'] : col['st-line'];
        g.beginPath(); g.moveTo(x, axisH - 6); g.lineTo(x, H); g.stroke();
        g.fillStyle = isDay ? col['st-ink-2'] : col['st-ink-3'];
        var lbl = step >= HOUR ? L.timeLabel(t).replace(':00', '') : L.timeLabel(t);
        if (isDay) lbl = L.dayLabel(t).split(',')[0];
        g.fillText(lbl, x + 6, axisH / 2);
      }

      /* lanes */
      var laneTop = {};
      var usedH = (rows + (lanes.length > 1 ? lanes.length - 1 : 0)) * rowH;
      var yCursor = axisH + 4 + Math.max(0, (avail - usedH) * 0.32); /* a sparse window sits nearer the middle */
      lanes.forEach(function (ln, li) {
        laneTop[li] = yCursor - ln.from * rowH;
        var h = (ln.to - ln.from) * rowH;
        if (ln.id) {
          var from = trans && trans.laneSnap[ln.id];
          var ly = from ? L.lerp(from[0], yCursor, tE) : yCursor, lh = from ? L.lerp(from[1], h, tE) : h;
          ln._py = ly; ln._ph = lh;
          g.fillStyle = L.rgba(pColor[ln.id] || col['st-ink-3'], 0.05);
          g.fillRect(0, ly - 2, W, lh + 4);
          g.fillStyle = pColor[ln.id] || col['st-ink-2'];
          g.fillRect(0, ly - 2, 2, lh + 4);
          g.font = '600 ' + L.px(14) + 'px ' + (ctx.token('--font-body') || 'sans-serif');
          g.textAlign = 'left'; g.textBaseline = 'top';
          g.fillStyle = col['st-ink'];
          g.fillText(ln.label, 14, ly + 2);
          if (lh >= 36) {
            var n = M.sessions.filter(function (s) { return s.who === ln.id; }).length;
            g.font = L.px(12) + 'px ' + (ctx.token('--st-mono') || 'monospace');
            g.fillStyle = col['st-ink-3'];
            g.fillText(n + ' chats', 14, ly + 20);
          }
        }
        yCursor += h + rowH;
      });
      function yOfRow(s) {
        for (var li = 0; li < lanes.length; li++) {
          var ln = lanes[li];
          if (s._row >= ln.from && s._row < ln.to) return laneTop[li] + s._row * rowH;
        }
        return -100;
      }
      /* where a chat is drawn right now: gliding from its old row, or fading out where it was */
      function yDisp(s) {
        var from = trans ? trans.snap.get(s) : null;
        if (s._row == null) return from != null ? from : null;
        var to = yOfRow(s) + (rowH - rh) / 2;
        return from != null ? L.lerp(from, to, tE) : to;
      }
      function alphaOf(s) {
        if (!trans) return 1;
        if (s._row == null) return 1 - tE;
        return trans.snap.has(s) ? 1 : tE;
      }

      /* spotlight band */
      if (spot && spot.band) {
        var bx0 = xOf(spot.band[0]), bx1 = xOf(spot.band[1]);
        g.fillStyle = L.rgba(col['st-gold'], 0.08);
        g.fillRect(bx0, axisH - 6, bx1 - bx0, H);
        g.strokeStyle = L.rgba(col['st-gold'], 0.5);
        g.beginPath(); g.moveTo(Math.round(bx0) + 0.5, axisH - 6); g.lineTo(Math.round(bx0) + 0.5, H); g.moveTo(Math.round(bx1) + 0.5, axisH - 6); g.lineTo(Math.round(bx1) + 0.5, H); g.stroke();
      }

      g.save();
      g.beginPath(); g.rect(gutter, axisH - 6, W - gutter, H); g.clip();

      var showTicks = pxPerMin > 5;
      var showLabels = true;
      var labelSpans = {}; /* row -> [[x0,x1]] already used by a label */
      var labels = []; /* drawn last, over every bar, with a dark outline so they stay readable */
      var swarmDots = [];

      /* connectors first, under the bars */
      M.sessions.forEach(function (s) {
        if (!s.parent) return;
        var ys = yDisp(s), yp = yDisp(s.parent);
        if (ys == null || yp == null) return;
        var px = xOf(s.start), py = yp + rh / 2, cy = ys + rh / 2;
        if (px > W + 20 || xOf(s.end) < gutter - 20) return;
        var dim = isDim(s) && isDim(s.parent);
        g.globalAlpha = Math.min(alphaOf(s), alphaOf(s.parent));
        g.strokeStyle = L.rgba(colorOf(s.parent), dim ? 0.1 : 0.55);
        g.lineWidth = 1;
        var r = Math.min(6, Math.abs(cy - py) / 2);
        g.beginPath();
        g.moveTo(px - r, py);
        g.quadraticCurveTo(px, py, px, py + r);
        g.lineTo(px, cy - r);
        g.quadraticCurveTo(px, cy, px + r, cy);
        g.stroke();
        g.fillStyle = L.rgba(colorOf(s.parent), dim ? 0.15 : 0.9);
        g.beginPath(); g.arc(px, py, 1.8, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
      });

      /* bars */
      M.sessions.forEach(function (s) {
        var y = yDisp(s);
        s._py = s._row == null ? null : y;
        if (y == null) return;
        var x0 = xOf(s.start), x1 = xOf(s.end);
        if (x1 < gutter - 4 || x0 > W + 4) return;
        var cy = y + rh / 2;
        var c = colorOf(s);
        var dim = isDim(s);
        var a = (dim ? 0.16 : 1) * alphaOf(s);
        if (a <= 0.01) return;
        var isSel = selected === s, isHov = hover === s;

        /* the chat's whole life: a hairline */
        g.fillStyle = L.rgba(c, 0.32 * a);
        g.fillRect(x0, cy - 0.75, Math.max(1, x1 - x0), 1.5);
        g.fillRect(x0, cy - rh * 0.22, 1.2, rh * 0.44);

        /* working turns, brighter where the chat burned more tokens per working minute */
        var heat = s.activeMs > 0 ? (s.tokens / (s.activeMs / MIN)) : 0;
        var hot = L.clamp(Math.log(1 + heat / 2e5) / Math.log(1 + 2e6 / 2e5), 0, 1);
        var bh = Math.max(3, rh * (0.36 + hot * 0.2));
        var fill = L.mix(c, col['st-ice'], hot * 0.45);
        var strandGap = Math.min(6, Math.max(2, rh * 0.09));
        var fan = pxPerMin > 3 && s.tracks > 1;
        var lastX = -1e9, i, w, tx0, tx1, tw;
        /* a soft glow under each working pulse, so busy stretches read as light, not a barcode */
        if (!dim) {
          g.fillStyle = L.rgba(fill, 0.09 * a);
          for (i = 0; i < s.turns.length; i++) {
            w = s.turns[i];
            tx0 = xOf(w[0]); tx1 = xOf(w[1]);
            if (tx1 < gutter || tx0 > W || (fan && s.track[i] > 0)) continue;
            tw = Math.max(1, tx1 - tx0);
            g.fillRect(tx0 - 2, cy - bh * 0.75, tw + 4, bh * 1.5);
          }
        }
        g.fillStyle = L.rgba(fill, a);
        for (i = 0; i < s.turns.length; i++) {
          w = s.turns[i];
          tx0 = xOf(w[0]); tx1 = xOf(w[1]);
          if (tx1 < gutter || tx0 > W) continue;
          tw = Math.max(1, tx1 - tx0);
          var tk = fan ? s.track[i] : 0;
          if (tk > 0) {
            /* a helper strand: thinner, stacked under the main pulse */
            g.fillStyle = L.rgba(fill, a * 0.8);
            g.fillRect(tx0, cy + bh / 2 + tk * strandGap - strandGap * 0.6, tw, Math.max(1, strandGap * 0.6));
            g.fillStyle = L.rgba(fill, a);
            continue;
          }
          if (tx0 < lastX && tw < 1.5) continue;
          g.fillRect(tx0, cy - bh / 2, tw, bh);
          lastX = tx0 + tw;
        }
        /* at the swarm instant, one gold dot per agent working (drawn last, over everything) */
        if (spot && spot.line && !dim) {
          for (i = 0; i < s.turns.length; i++) {
            var sw = s.turns[i];
            if (sw[0] <= spot.line && sw[1] >= spot.line) {
              var dk = fan ? s.track[i] : 0;
              swarmDots.push({ y: dk > 0 ? cy + bh / 2 + dk * strandGap - strandGap * 0.3 : cy, r: dk > 0 ? L.clamp(strandGap * 0.5, 1.8, 2.6) : 4, ring: dk > 0 ? 0.8 : 1.5, a: alphaOf(s) });
            }
          }
        }

        /* tool-call bursts: one tick per call, spread over the working time */
        if (showTicks && s.tools && s.activeMs > 0 && !dim) {
          g.fillStyle = L.rgba(col['st-ice'], 0.85);
          var perMs = s.tools / s.activeMs;
          for (i = 0; i < s.turns.length; i++) {
            var tw2 = s.turns[i];
            var tx = xOf(tw2[0]), txe = xOf(tw2[1]);
            if (txe < gutter || tx > W) continue;
            var n = Math.max(1, Math.round((tw2[1] - tw2[0]) * perMs));
            for (var k = 0; k < n; k++) {
              var px2 = tx + (txe - tx) * ((k + 0.5) / n);
              g.fillRect(px2, cy - bh / 2 - 4, 1, 3);
            }
          }
        }

        if (isSel || isHov) {
          g.strokeStyle = isSel ? col['st-gold'] : col['st-ink'];
          g.lineWidth = 1.2;
          g.strokeRect(Math.max(gutter, x0) - 2, cy - bh / 2 - 3, Math.min(W, x1) - Math.max(gutter, x0) + 4, bh + 6);
        }

        /* label where the bar has room */
        if (showLabels && !dim) {
          var room = Math.min(W - 8, x1) - Math.max(gutter + 4, x0);
          if (room > 90 && rh >= 20) {
            g.font = (s.isSub ? '' : '500 ') + Math.min(L.px(13), Math.round(rh * 0.62)) + 'px ' + (ctx.token('--font-body') || 'sans-serif');
            g.textBaseline = 'bottom'; g.textAlign = 'left';
            var label = s.label;
            var maxW = room - 8;
            if (g.measureText(label).width > maxW) {
              while (label.length > 3 && g.measureText(label + '…').width > maxW) label = label.slice(0, -1);
              label += '…';
            }
            var lx0 = Math.max(gutter + 4, x0) + 6, lx1 = lx0 + g.measureText(label).width + 10;
            var lk = Math.round(cy / 4);
            var used = labelSpans[lk] || (labelSpans[lk] = []);
            var clash = used.some(function (u) { return lx0 < u[1] && lx1 > u[0]; });
            if (label.length > 4 && !clash) {
              used.push([lx0, lx1]);
              labels.push({ text: label, font: g.font, x: lx0, y: cy - bh / 2 - (showTicks ? 5 : 2), a: (isSel || isHov ? 1 : 0.82) * alphaOf(s) });
            }
          }
        }
        if (s._row != null) hits.push({ s: s, x0: x0, x1: x1, y0: y, y1: y + rh });
      });

      g.textBaseline = 'bottom'; g.textAlign = 'left';
      g.lineJoin = 'round'; g.lineWidth = 3.5;
      labels.forEach(function (lb) {
        g.font = lb.font;
        g.strokeStyle = L.rgba(col['st-night'], 0.85 * lb.a);
        g.strokeText(lb.text, lb.x, lb.y);
        g.fillStyle = L.rgba(col['st-ink'], lb.a);
        g.fillText(lb.text, lb.x, lb.y);
      });
      g.lineWidth = 1;

      /* spotlight instant: the dashed line, then one ringed bead per agent, then a tag that counts them */
      if (spot && spot.line) {
        var lx = Math.round(xOf(spot.line)) + 0.5;
        g.strokeStyle = col['st-gold']; g.lineWidth = 1.5;
        g.setLineDash([4, 4]);
        g.beginPath(); g.moveTo(lx, axisH - 6); g.lineTo(lx, H); g.stroke();
        g.setLineDash([]);
        swarmDots.forEach(function (d) {
          g.globalAlpha = d.a; g.lineWidth = d.ring;
          g.beginPath(); g.arc(lx, d.y, d.r, 0, Math.PI * 2);
          g.strokeStyle = col['st-night']; g.stroke();
          g.fillStyle = col['st-gold-2']; g.fill();
        });
        g.globalAlpha = 1;
        if (peak && spot.line === peak.at && swarmDots.length) {
          var tag = L.int(peak.agents) + ' agents · ' + L.timeLabel(peak.at);
          var tfs = L.px(12);
          g.font = '600 ' + tfs + 'px ' + (ctx.token('--st-mono') || 'monospace');
          var tw3 = g.measureText(tag).width + 16, th3 = tfs + 12;
          var tx3 = lx + 10 + tw3 > W - 4 ? lx - 10 - tw3 : lx + 10, ty3 = axisH + 6;
          g.fillStyle = L.rgba(col['st-night'], 0.9);
          g.fillRect(tx3, ty3, tw3, th3);
          g.strokeStyle = L.rgba(col['st-gold'], 0.7); g.lineWidth = 1;
          g.strokeRect(Math.round(tx3) + 0.5, Math.round(ty3) + 0.5, Math.round(tw3) - 1, Math.round(th3) - 1);
          g.fillStyle = col['st-gold-2'];
          g.textAlign = 'left'; g.textBaseline = 'middle';
          g.fillText(tag, tx3 + 8, ty3 + th3 / 2 + 0.5);
        }
      }
      g.restore();

      /* lane gutter divider */
      if (gutter) { g.fillStyle = col['st-line-2']; g.fillRect(gutter - 1, axisH - 6, 1, H); }

      syncBrush();
    }

    function isDim(s) {
      if (spot && spot.set) return !spot.set[s.id];
      if (modelFilter) return s.model !== modelFilter;
      return false;
    }

    /* ---------------- view animation ---------------- */
    var anim = null;
    function animateTo(a, b, dur) {
      var span = b - a;
      if (span < 4 * MIN) { var c = (a + b) / 2; a = c - 2 * MIN; b = c + 2 * MIN; }
      a = Math.max(FULL.a - HOUR, a); b = Math.min(FULL.b + HOUR, b);
      if (anim) anim();
      layout(a, b);
      if (ctx.env.reducedMotion) { view.a = a; view.b = b; dirty = true; return; }
      var fa = view.a, fb = view.b, t = 0;
      var fc = (fa + fb) / 2, tc = (a + b) / 2, fs = Math.log(fb - fa), ts = Math.log(b - a);
      anim = ctx.frame(function (dt) {
        t += Math.min(dt, 0.05);
        var p = Math.min(1, t / (dur || 1.1));
        var e = L.easeInOutCubic(p);
        var s = Math.exp(L.lerp(fs, ts, e)), c2 = L.lerp(fc, tc, e);
        view.a = c2 - s / 2; view.b = c2 + s / 2;
        dirty = true;
        if (p >= 1) { var an = anim; anim = null; an(); }
      });
    }
    function setZoomButtons(key) {
      section.querySelectorAll('.st-tl-zoom button').forEach(function (b) { b.classList.toggle('is-on', b.dataset.z === key); });
    }

    /* ---------------- spotlights ---------------- */
    function activeAt(t, pad) {
      var set = {}, n = 0;
      M.sessions.forEach(function (s) {
        for (var i = 0; i < s.turns.length; i++) if (s.turns[i][0] - (pad || 0) <= t && s.turns[i][1] + (pad || 0) >= t) { set[s.id] = true; n++; break; }
      });
      return { set: set, n: n };
    }
    function activeIn(a, b) {
      var set = {}, n = 0;
      M.sessions.forEach(function (s) {
        for (var i = 0; i < s.turns.length; i++) if (s.turns[i][0] <= b && s.turns[i][1] >= a) { set[s.id] = true; n++; break; }
      });
      return { set: set, n: n };
    }
    function setSpot(key) {
      section.querySelectorAll('.st-spot').forEach(function (b) { b.classList.toggle('is-on', b.dataset.spot === key); });
      if (!key) { spot = null; caption.classList.remove('is-on'); dirty = true; return; }
      if (key === 'swarm') {
        var at = activeAt(peak.at, 0);
        var helpers = Math.max(0, peak.agents - at.n);
        spot = { key: key, set: at.set, line: peak.at, anchor: peak.at,
          title: L.int(peak.agents) + ' AI agents working at the same instant',
          body: L.timeLabel(peak.at) + ', ' + L.dayLabel(peak.at) + ': ' + at.n + (at.n === 1 ? ' chat' : ' chats') + (helpers ? ', with ' + helpers + ' helper agents running inside them,' : '') + ' all mid-task at once. Each gold dot is one agent.' };
        animateTo(peak.at - 40 * MIN, peak.at + 40 * MIN, 1.4);
        setZoomButtons(null);
      } else if (key === 'burn' && burn) {
        var ai = activeIn(burn.start, burn.end);
        spot = { key: key, set: ai.set, band: [burn.start, burn.end], anchor: burn.start,
          title: L.compact(burn.tokens, 1) + ' tokens in 60 minutes',
          body: L.usd(burn.cost) + ' of API time in one hour, about ' + Math.round(hpPerBurn) + ' full Harry Potter series. ' + L.timeLabel(burn.start) + ' to ' + L.timeLabel(burn.end) + ', ' + ai.n + ' chats working.' };
        animateTo(burn.start - 12 * MIN, burn.end + 12 * MIN, 1.4);
        setZoomButtons(null);
      } else if (key === 'run' && lr) {
        var set = {};
        if (lr.session) set[lr.session.id] = true;
        spot = { key: key, set: set, band: [lr.start, lr.end], anchor: lr.start,
          title: Math.round(lr.minutes) + ' minutes, ' + L.int(lr.toolCalls) + ' steps, zero human touches',
          body: 'One prompt from ' + M.person(lr.who).name + ', then ' + M.model(lr.model).name + ' kept working on its own: ' + L.int(lr.toolCalls) + ' tool calls, ' + L.int(lr.filesEdited) + ' files edited.' };
        animateTo(lr.start - 10 * MIN, lr.end + 10 * MIN, 1.4);
        setZoomButtons(null);
        if (lr.session) openInspector(lr.session);
      }
      captionOn.innerHTML = '<b>' + L.esc(spot.title) + '</b><span>' + L.esc(spot.body) + '</span>';
      caption.classList.add('is-on');
      dirty = true;
      app.tick(820);
    }

    /* ---------------- inspector ---------------- */
    function openInspector(s) {
      selected = s;
      var p = M.person(s.who), m = M.model(s.model);
      var mix = s.modelsUsed.map(function (id) { var mm = M.model(id); return '<span class="st-chip"><i class="st-dot" style="background:var(--st-' + mm.slot + ')"></i>' + L.esc(mm.name) + '</span>'; }).join('');
      var kids = s.children.slice().sort(function (a, b) { return a.start - b.start; });
      insp.innerHTML =
        '<button type="button" class="st-insp-x" aria-label="Close details"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>' +
        '<p class="st-kicker">' + (s.isSub ? 'Helper agent' : 'AI chat') + ' · ' + L.esc(s.sourceName) + '</p>' +
        '<h3 class="st-insp-title">' + L.esc(s.label) + '</h3>' +
        '<p class="st-insp-who"><i class="st-dot" style="background:var(--st-' + p.slot + ')"></i>' + L.esc(p.name) + '</p>' +
        '<dl class="st-insp-grid">' +
          '<div><dt>Tokens</dt><dd>' + L.int(s.tokens) + '</dd></div>' +
          '<div><dt>API value</dt><dd>' + L.usd(s.cost) + '</dd></div>' +
          '<div><dt>Active AI time</dt><dd>' + L.hours(s.hours) + '</dd></div>' +
          '<div><dt>Tool calls</dt><dd>' + L.int(s.tools) + '</dd></div>' +
          '<div><dt>Working turns</dt><dd>' + L.int(s.turns.length) + '</dd></div>' +
          '<div><dt>Open from</dt><dd>' + L.esc(L.timeLabel(s.start, true)) + '</dd></div>' +
        '</dl>' +
        '<p class="st-kicker">Model mix</p><div class="st-chips">' + mix + '</div>' +
        (s.parent ? '<p class="st-kicker">Hired by</p><button type="button" class="st-insp-link" data-id="' + L.esc(s.parent.id) + '">' + L.esc(s.parent.label) + '</button>' : '') +
        (kids.length ? '<p class="st-kicker">Helpers it hired · ' + kids.length + '</p><div class="st-insp-kids">' + kids.map(function (k) { return '<button type="button" class="st-insp-link" data-id="' + L.esc(k.id) + '">' + L.esc(k.label) + '</button>'; }).join('') + '</div>' : '') +
        (s.inParent ? '<p class="st-note">Its tokens are already counted inside the chat that hired it.</p>' : '');
      insp.scrollTop = 0;
      var was = tl.classList.contains('has-insp');
      insp.classList.add('is-on');
      tl.classList.add('has-insp');
      if (!was) resize();
      dirty = true;
    }
    function closeInspector() { selected = null; insp.classList.remove('is-on'); tl.classList.remove('has-insp'); resize(); dirty = true; }
    ctx.on(insp, 'click', function (e) {
      var x = e.target.closest('.st-insp-x');
      if (x) { closeInspector(); return; }
      var link = e.target.closest('.st-insp-link');
      if (link) {
        var s = M.sessionById[link.dataset.id];
        if (s) { openInspector(s); if (s.end < view.a || s.start > view.b) animateTo(s.start - 20 * MIN, Math.max(s.end, s.start + 40 * MIN) + 20 * MIN, 1.1); }
      }
    });

    /* ---------------- legend ---------------- */
    function buildLegend() {
      var used = {};
      M.sessions.forEach(function (s) { used[s.model] = true; });
      legendEl.innerHTML = M.models.filter(function (m) { return used[m.id]; }).map(function (m) {
        return '<button type="button" class="st-leg" data-m="' + L.esc(m.id) + '"><i class="st-dot" style="background:var(--st-' + m.slot + ')"></i>' + L.esc(m.name) + '</button>';
      }).join('');
    }
    buildLegend();
    ctx.on(legendEl, 'click', function (e) {
      var b = e.target.closest('.st-leg');
      if (!b) return;
      modelFilter = modelFilter === b.dataset.m ? null : b.dataset.m;
      legendEl.querySelectorAll('.st-leg').forEach(function (x) { x.classList.toggle('is-on', x.dataset.m === modelFilter); x.classList.toggle('is-off', !!modelFilter && x.dataset.m !== modelFilter); });
      if (spot) setSpot(null);
      dirty = true;
      app.tick(700);
    });

    /* ---------------- controls ---------------- */
    section.querySelectorAll('.st-tl-group button').forEach(function (b) {
      ctx.on(b, 'click', function () {
        group = b.dataset.g;
        section.querySelectorAll('.st-tl-group button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        layout();
        app.tick(640);
      });
    });
    section.querySelectorAll('.st-tl-zoom button').forEach(function (b) {
      ctx.on(b, 'click', function () {
        var c = (view.a + view.b) / 2;
        if (spot) c = spot.band ? (spot.band[0] + spot.band[1]) / 2 : spot.anchor;
        if (b.dataset.z === 'full') { animateTo(FULL.a, FULL.b, 1.2); setSpot(null); }
        else if (b.dataset.z === '6h') animateTo(c - 3 * HOUR, c + 3 * HOUR, 1.2);
        else animateTo(c - 15 * MIN, c + 15 * MIN, 1.2);
        setZoomButtons(b.dataset.z);
        app.tick(600);
      });
    });
    section.querySelectorAll('.st-spot').forEach(function (b) {
      ctx.on(b, 'click', function () { setSpot(spot && spot.key === b.dataset.spot ? null : b.dataset.spot); });
    });

    /* drag to pan, ctrl/pinch wheel to zoom, horizontal wheel to pan */
    var drag = null;
    ctx.on(canvas, 'pointerdown', function (e) {
      drag = { x: e.clientX, a: view.a, b: view.b, moved: false };
      canvas.setPointerCapture(e.pointerId);
    });
    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      if (drag) {
        var dx = e.clientX - drag.x;
        if (Math.abs(dx) > 3) drag.moved = true;
        if (drag.moved) {
          var dt = -dx / (W - gutter) * (drag.b - drag.a);
          view.a = drag.a + dt; view.b = drag.b + dt;
          if (anim) { anim(); anim = null; }
          setZoomButtons(null);
          dirty = true;
          app.tooltip.hide();
          return;
        }
      }
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var hit = null;
      for (var i = hits.length - 1; i >= 0; i--) {
        var h = hits[i];
        if (y >= h.y0 && y <= h.y1 && x >= h.x0 - 4 && x <= h.x1 + 4) { hit = h.s; break; }
      }
      if (hit !== hover) { hover = hit; dirty = true; canvas.style.cursor = hit ? 'pointer' : 'grab'; }
      if (hit) {
        var p = M.person(hit.who);
        app.tooltip.show(e.clientX, e.clientY,
          '<b>' + L.esc(hit.label) + '</b>' +
          '<div class="st-tip-row"><span>' + L.esc(p.name) + ' · ' + L.esc(M.model(hit.model).name) + '</span><span></span></div>' +
          '<div class="st-tip-row"><span>Tokens</span><span>' + L.compact(hit.tokens) + '</span></div>' +
          '<div class="st-tip-row"><span>Tool calls</span><span>' + L.int(hit.tools) + '</span></div>' +
          '<div class="st-tip-row"><span>Open</span><span>' + L.esc(L.timeLabel(hit.start)) + ' → ' + L.esc(L.timeLabel(hit.end)) + '</span></div>');
      } else app.tooltip.hide();
    });
    ctx.on(canvas, 'pointerup', function () {
      if (drag && !drag.moved) { if (hover) { openInspector(hover); app.tick(900); } else if (selected) closeInspector(); }
      if (drag && drag.moved) relayoutSoon();
      drag = null;
    });
    ctx.on(canvas, 'pointerleave', function () { if (hover) { hover = null; dirty = true; } app.tooltip.hide(); });
    ctx.on(canvas, 'wheel', function (e) {
      var horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!(e.ctrlKey || e.metaKey) && !horizontal && !e.shiftKey) return; /* plain vertical scroll moves the page */
      e.preventDefault();
      if (anim) { anim(); anim = null; }
      var r = canvas.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        var t = tOf(e.clientX - r.left);
        var k = Math.exp(e.deltaY * 0.01);
        var na = t - (t - view.a) * k, nb = t + (view.b - t) * k;
        if (nb - na < 4 * MIN || nb - na > (FULL.b - FULL.a) * 1.3) return;
        view.a = na; view.b = nb;
      } else {
        var d = (horizontal ? e.deltaX : e.deltaY) / (W - gutter) * (view.b - view.a);
        view.a += d; view.b += d;
      }
      setZoomButtons(null);
      dirty = true;
      relayoutSoon();
    }, { passive: false });

    /* mini-map: drag the window, drag its edges, or click to jump */
    var mdrag = null;
    ctx.on(mini, 'pointerdown', function (e) {
      var r = mini.getBoundingClientRect();
      var x = e.clientX - r.left;
      var x0 = mxOf(view.a), x1 = mxOf(view.b);
      var mode = 'move';
      if (e.target.classList.contains('st-tl-h-l')) mode = 'l';
      else if (e.target.classList.contains('st-tl-h-r')) mode = 'r';
      else if (x < x0 || x > x1) {
        var span = view.b - view.a, c = mtOf(x);
        view.a = c - span / 2; view.b = c + span / 2;
        dirty = true;
      }
      if (anim) { anim(); anim = null; }
      mdrag = { mode: mode, x: e.clientX, a: view.a, b: view.b };
      mini.setPointerCapture(e.pointerId);
      setZoomButtons(null);
    });
    ctx.on(mini, 'pointermove', function (e) {
      if (!mdrag) return;
      var dt = (e.clientX - mdrag.x) / MW * (FULL.b - FULL.a);
      if (mdrag.mode === 'move') { view.a = mdrag.a + dt; view.b = mdrag.b + dt; }
      else if (mdrag.mode === 'l') view.a = Math.min(mdrag.a + dt, view.b - 4 * MIN);
      else view.b = Math.max(mdrag.b + dt, view.a + 4 * MIN);
      dirty = true;
    });
    ctx.on(mini, 'pointerup', function () { if (mdrag) relayoutSoon(); mdrag = null; });

    resize();
    ctx.frame(function (dt) {
      if (!isVisible) return;
      if (trans) { trans.t += dt; dirty = true; }
      if (!dirty) return;
      dirty = false;
      draw();
      if (trans && trans.t >= TRANS) trans = null;
    });

    return {
      visible: function (v) { isVisible = v; if (v) dirty = true; },
      resize: resize
    };
  };
})();
