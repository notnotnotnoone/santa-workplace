/*
 * apps/sprint-telemetry/ex4-codebase.js
 * Exhibit 04, The Codebase: every un-squashed commit as a skyline (lines added up, deleted down, linear),
 * the running total of lines written against what survives on main, the printed-page stack, and a
 * blueprint of the repo where each file's area is its surviving lines and its glow is how often it was rewritten.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };
  var HOUR = 3600000;
  var GRID_STEPS = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];

  ST.ex.codebase = function (section, ctx, M, app) {
    var L = ST.lib;
    var lines = M.lines || { gross: M.linesAdded, surviving: M.survivingLines, rewriteRatio: M.linesAdded / Math.max(1, M.survivingLines), commits: M.evolution.length, deleted: M.linesDeleted };
    var tb = M.textbook || { pages: lines.gross / 50, textbooks: lines.gross / 50000 };
    var bf = M.battleFile;
    var hist = M.history || {};

    section.innerHTML =
      '<header class="st-ex-head">' +
        '<p class="st-eyebrow">04 · The Codebase</p>' +
        '<h2 class="st-h">' + L.int(lines.gross) + ' lines written. <em>' + L.int(lines.surviving) + ' survived.</em></h2>' +
        '<p class="st-lede">The agents did not get it right the first time. They wrote, tested, threw away and wrote again: ' + L.fixed(lines.rewriteRatio, 1) + ' lines written for every line still in the app today. That is iteration, not a lucky first draft.</p>' +
      '</header>' +
      '<div class="st-code-stats" data-stop>' +
        '<div><b>' + L.int(lines.commits || M.evolution.length) + '</b><span>un-squashed commits' + (hist.refsWalked ? ', recovered from ' + L.int(hist.refsWalked) + ' branches and pull requests' : '') + '</span></div>' +
        '<div><b>' + L.int(lines.gross) + '</b><span>lines written, gross</span></div>' +
        '<div><b>' + L.int(lines.surviving) + '</b><span>lines still on main</span></div>' +
        '<div><b>' + L.fixed(lines.rewriteRatio, 2) + '<i>×</i></b><span>rewrite ratio</span></div>' +
      '</div>' +
      '<div class="st-block st-sky-block">' +
        '<div class="st-block-head"><div><h3 class="st-sub">Commit skyline</h3><p class="st-lede">One bar per commit at the moment it landed. Lines added rise, lines deleted hang below. The gold line is everything ever written; the dashed line is what is still on main.</p></div>' +
        '<div class="st-legend-row"><span><i class="st-dot st-dot--add"></i>Added</span><span><i class="st-dot st-dot--del"></i>Deleted</span><span><i class="st-dot st-dot--gold"></i>Written so far</span></div></div>' +
        '<div class="st-sky"><canvas class="st-sky-canvas"></canvas></div>' +
      '</div>' +
      '<div class="st-block st-code-split" data-stop>' +
        '<div class="st-pages">' +
          '<h3 class="st-sub">' + L.int(Math.round(tb.pages)) + ' printed pages</h3>' +
          '<p class="st-lede">At 50 lines a page, everything the agents wrote would fill ' + L.fixed(tb.textbooks, 1) + ' thousand-page AP textbooks, a stack ' + L.fixed(tb.heightCm || tb.textbooks * 5, 1) + ' cm tall. Both stacks drawn to the same scale.</p>' +
          '<div class="st-pages-stage"><canvas class="st-pages-canvas"></canvas></div>' +
        '</div>' +
        '<div class="st-bp">' +
          '<div class="st-block-head"><div><h3 class="st-sub">Blueprint of the repo</h3><p class="st-lede">Each box is one file, sized by its surviving lines. The warmer it glows, the more times it was rewritten.' + (bf ? ' The most battle-tested: <code>' + L.esc(bf.path) + '</code>, touched by ' + L.int(bf.commits) + ' commits.' : '') + '</p></div></div>' +
          '<div class="st-bp-stage"><canvas class="st-bp-canvas"></canvas></div>' +
          '<div class="st-bp-scale"><span>rewritten once</span><i></i><span>rewritten often</span></div>' +
        '</div>' +
      '</div>';

    var sky = mountSkyline(section, ctx, M, app, lines);
    var pages = mountPages(section, ctx, M, app, tb);
    var bp = mountBlueprint(section, ctx, M, app, bf);
    return {
      visible: function (v) { sky.visible(v); },
      resize: function () { sky.resize(); pages.resize(); bp.resize(); }
    };
  };

  function mountSkyline(section, ctx, M, app, lines) {
    var L = ST.lib;
    var host = section.querySelector('.st-sky');
    var canvas = section.querySelector('.st-sky-canvas');
    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-ink-4', 'st-line', 'st-line-2', 'st-aurora', 'st-aurora-2', 'st-ember', 'st-gold', 'st-gold-2', 'st-ice', 'st-night']);
    var ev = M.evolution.slice().sort(function (a, b) { return a.t - b.t; });
    /* running total in time order (the export's own running total follows a different order) */
    var run = 0;
    ev.forEach(function (c) { run += c.add; c.cumAdd = run; });
    var maxAdd = 1, maxDel = 1, biggest = null, second = 0;
    ev.forEach(function (c) {
      if (c.add > maxAdd) maxAdd = c.add;
      if (c.del > maxDel) maxDel = c.del;
      if (!biggest || c.add > biggest.add) { if (biggest) second = Math.max(second, biggest.add); biggest = c; } else if (c.add > second) second = c.add;
    });
    /* a commit four times bigger than any other gets a label, so the spike explains itself */
    var outlier = biggest && biggest.add > second * 4 ? biggest : null;
    var cumMax = ev.length ? ev[ev.length - 1].cumAdd : 1;
    var T0 = M.start, T1 = M.end;
    var W = 0, H = 0, hits = [], hover = null, grow = 0, started = false, isVisible = false;
    var pad = { l: 64, r: 74, t: 20, b: 30 };

    function draw() {
      var c = L.canvasFit(canvas), g = c.g; W = c.w; H = c.h;
      g.clearRect(0, 0, W, H);
      var ph = H - pad.t - pad.b;
      var upH = ph * (maxAdd / (maxAdd + maxDel)), base = pad.t + upH;
      var lin = upH / maxAdd; /* one linear scale for added and deleted */
      var e = ctx.env.reducedMotion ? 1 : L.easeOutCubic(L.clamp(grow, 0, 1));
      hits = [];

      /* grid */
      g.font = L.px(12) + 'px ' + L.font(ctx, '--st-mono', 'monospace');
      g.textAlign = 'right'; g.textBaseline = 'middle';
      /* one round step for both directions, wide enough that labels never touch and at most four
         above the line: a single huge commit stretches the scale, so the step follows it */
      var gap = L.px(12) * 1.8, step = GRID_STEPS[GRID_STEPS.length - 1];
      for (var si = 0; si < GRID_STEPS.length; si++) {
        if (GRID_STEPS[si] * lin >= gap && maxAdd / GRID_STEPS[si] <= 4) { step = GRID_STEPS[si]; break; }
      }
      /* the left margin fits the widest label */
      pad.l = Math.max(64, Math.ceil(g.measureText('+' + L.int(Math.floor(maxAdd / step) * step)).width) + 16);
      var pw = W - pad.l - pad.r;
      var x = function (t) { return pad.l + (t - T0) / (T1 - T0) * pw; };
      var gridLine = function (v, y) {
        y = Math.round(y) + 0.5;
        g.fillStyle = v === 0 ? col['st-line-2'] : col['st-line'];
        g.fillRect(pad.l, y, pw, 1);
        g.fillStyle = col['st-ink-3'];
        g.fillText(v === 0 ? '0' : (v > 0 ? '+' : '-') + L.int(Math.abs(v)), pad.l - 10, y);
      };
      for (var gv = 0; gv <= maxAdd; gv += step) gridLine(gv, base - gv * lin);
      for (gv = step; gv <= maxDel; gv += step) gridLine(-gv, base + gv * lin);
      /* day labels */
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (var t = Math.ceil(T0 / HOUR) * HOUR; t <= T1; t += HOUR) {
        var hr = L.hourOfDay(t);
        if (hr % 6) continue;
        g.fillStyle = hr === 0 ? col['st-ink-2'] : col['st-ink-4'];
        g.fillText(hr === 0 ? L.dayLabel(t).split(',')[0] : L.timeLabel(t).replace(':00', ''), x(t), H - pad.b + 10);
      }

      /* bars */
      var bw = Math.max(2, Math.min(7, pw / ev.length * 0.5));
      var cut = T0 + (T1 - T0) * e;
      ev.forEach(function (cmt) {
        if (cmt.t > cut) return;
        var cx = x(cmt.t);
        var isHov = hover === cmt;
        var ah = cmt.add * lin, dh = cmt.del * lin;
        g.fillStyle = isHov ? col['st-ice'] : col['st-aurora'];
        g.fillRect(cx - bw / 2, base - ah, bw, Math.max(ah, cmt.add ? 1 : 0));
        g.fillStyle = isHov ? col['st-ice'] : col['st-ember'];
        g.fillRect(cx - bw / 2, base + 1, bw, dh);
        hits.push({ c: cmt, x0: cx - Math.max(4, bw), x1: cx + Math.max(4, bw) });
      });
      if (outlier && outlier.t <= cut && e > 0.98) {
        g.font = L.px(12) + 'px ' + L.font(ctx, '--st-mono', 'monospace');
        g.textAlign = 'right'; g.textBaseline = 'top';
        g.fillStyle = col['st-ink-2'];
        g.fillText('+' + L.int(outlier.add) + ' lines in one commit', x(outlier.t) - bw - 6, base - outlier.add * lin + 2);
      }

      /* cumulative written (gold) and surviving today (dashed), on the right-hand scale */
      var cy = function (v) { return base - (v / cumMax) * (upH - 6); };
      g.strokeStyle = col['st-gold']; g.lineWidth = 2;
      g.beginPath();
      var started2 = false;
      ev.forEach(function (cmt) {
        if (cmt.t > cut) return;
        var px = x(cmt.t), py = cy(cmt.cumAdd);
        if (!started2) { g.moveTo(px, cy(0)); started2 = true; }
        g.lineTo(px, py);
      });
      g.stroke();
      var sy = cy(lines.surviving);
      g.setLineDash([5, 5]); g.strokeStyle = col['st-ink-2']; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(pad.l, sy); g.lineTo(pad.l + pw, sy); g.stroke();
      g.setLineDash([]);
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.font = '600 ' + L.px(13) + 'px ' + L.font(ctx, '--font-body', 'sans-serif');
      if (e > 0.98) {
        g.fillStyle = col['st-gold-2'];
        g.fillText(L.compact(cumMax, 1), pad.l + pw + 8, cy(cumMax));
        g.fillStyle = col['st-ink-2'];
        g.fillText(L.compact(lines.surviving, 1), pad.l + pw + 8, sy);
        g.font = L.px(12) + 'px ' + L.font(ctx, '--font-body', 'sans-serif');
        g.fillStyle = col['st-ink-3'];
        g.fillText('written', pad.l + pw + 8, cy(cumMax) + 16);
        g.fillText('on main', pad.l + pw + 8, sy + 16);
      }
    }

    ctx.on(canvas, 'mousemove', function (ev2) {
      var r = canvas.getBoundingClientRect(), mx = ev2.clientX - r.left;
      var hit = null, bd = 9;
      hits.forEach(function (h) { var d = Math.abs((h.x0 + h.x1) / 2 - mx); if (d < bd) { bd = d; hit = h.c; } });
      if (hit !== hover) { hover = hit; draw(); }
      if (hit) {
        app.tooltip.show(ev2.clientX, ev2.clientY, '<b>' + L.esc(hit.hash) + ' · ' + L.esc(M.person(hit.who).name) + '</b>' +
          '<div class="st-tip-row"><span>Added</span><span>+' + L.int(hit.add) + '</span></div>' +
          '<div class="st-tip-row"><span>Deleted</span><span>-' + L.int(hit.del) + '</span></div>' +
          '<div class="st-tip-row"><span>Landed</span><span>' + L.esc(L.timeLabel(hit.t, true)) + '</span></div>');
      } else app.tooltip.hide();
    });
    ctx.on(canvas, 'mouseleave', function () { if (hover) { hover = null; draw(); } app.tooltip.hide(); });

    draw();
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) started = true; }, { root: app.scroller, threshold: 0.4 });
    io.observe(host);
    ctx.cleanup(function () { io.disconnect(); });
    ctx.frame(function (dt) {
      if (!isVisible || !started || grow >= 1) return;
      grow = Math.min(1, grow + Math.min(dt, 0.05) / 2.2);
      draw();
    });
    return { visible: function (v) { isVisible = v; }, resize: draw };
  }

  function mountPages(section, ctx, M, app, tb) {
    var L = ST.lib;
    var canvas = section.querySelector('.st-pages-canvas');
    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-line-2', 'st-gold', 'st-gold-2', 'st-ice', 'st-aurora', 'st-night']);
    var pages = Math.round(tb.pages || 0);
    function draw() {
      var c = L.canvasFit(canvas), g = c.g, W = c.w, H = c.h;
      g.clearRect(0, 0, W, H);
      /* one linear scale for both stacks: a 1,000-page textbook beside the weekend's pages */
      var top = 30, bottom = H - 34;
      var per = (bottom - top) / Math.max(pages, 1000);
      var bw = Math.min(180, W * 0.36);
      function stack(x, n, tint, label, sub) {
        var h = n * per;
        /* the block of paper, then its edge: a faint line every 10 pages, a firmer one every 100 */
        var grd = g.createLinearGradient(x, 0, x + bw, 0);
        grd.addColorStop(0, L.rgba(tint, 0.5)); grd.addColorStop(0.5, L.rgba(tint, 0.82)); grd.addColorStop(1, L.rgba(tint, 0.6));
        g.fillStyle = grd;
        g.fillRect(x, bottom - h, bw, h);
        for (var i = 10; i < n; i += 10) {
          var y = Math.round(bottom - i * per) + 0.5;
          g.fillStyle = L.rgba(col['st-night'], i % 100 === 0 ? 0.4 : 0.14);
          g.fillRect(x + Math.sin(i * 0.37) * 1.5, y, bw, 1);
        }
        /* the top sheet, seen slightly from above */
        g.fillStyle = L.rgba(tint, 0.95);
        g.beginPath(); g.moveTo(x, bottom - h); g.lineTo(x + 14, bottom - h - 8); g.lineTo(x + bw + 14, bottom - h - 8); g.lineTo(x + bw, bottom - h); g.closePath(); g.fill();
        g.fillStyle = L.rgba(tint, 0.35);
        g.beginPath(); g.moveTo(x + bw, bottom - h); g.lineTo(x + bw + 14, bottom - h - 8); g.lineTo(x + bw + 14, bottom - 8); g.lineTo(x + bw, bottom); g.closePath(); g.fill();
        g.fillStyle = col['st-ink'];
        g.font = '500 ' + L.px(14) + 'px ' + L.font(ctx, '--font-body', 'sans-serif');
        g.textAlign = 'center'; g.textBaseline = 'bottom';
        g.fillText(label, x + bw / 2, bottom - h - 16);
        g.fillStyle = col['st-ink-3'];
        g.font = L.px(12) + 'px ' + L.font(ctx, '--font-body', 'sans-serif');
        g.textBaseline = 'top';
        g.fillText(sub, x + bw / 2, bottom + 10);
      }
      stack(W * 0.08, 1000, col['st-ink-2'], '1 AP textbook', '1,000 pages');
      stack(W * 0.56, pages, col['st-gold-2'], L.int(pages) + ' pages', 'the weekend');
    }
    draw();
    return { resize: draw };
  }

  /* Squarified treemap. items: [{v, ...}] in a rect; returns items with x,y,w,h. */
  function squarify(items, x, y, w, h) {
    var out = [];
    items = items.filter(function (i) { return i.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    var total = 0;
    items.forEach(function (i) { total += i.v; });
    var scale = (w * h) / Math.max(1, total);
    var rest = items.map(function (i) { return { item: i, a: i.v * scale }; });
    function worst(row, side) {
      var s = 0, mx = 0, mn = Infinity;
      row.forEach(function (r) { s += r.a; if (r.a > mx) mx = r.a; if (r.a < mn) mn = r.a; });
      return Math.max(side * side * mx / (s * s), (s * s) / (side * side * mn));
    }
    while (rest.length) {
      var side = Math.min(w, h);
      var row = [rest.shift()];
      while (rest.length && worst(row.concat([rest[0]]), side) <= worst(row, side)) row.push(rest.shift());
      var sum = 0;
      row.forEach(function (r) { sum += r.a; });
      if (w >= h) {
        var rw = sum / h, yy = y;
        row.forEach(function (r) { var rh = r.a / rw; out.push({ item: r.item, x: x, y: yy, w: rw, h: rh }); yy += rh; });
        x += rw; w -= rw;
      } else {
        var rh2 = sum / w, xx = x;
        row.forEach(function (r) { var rw2 = r.a / rh2; out.push({ item: r.item, x: xx, y: y, w: rw2, h: rh2 }); xx += rw2; });
        y += rh2; h -= rh2;
      }
    }
    return out;
  }

  function mountBlueprint(section, ctx, M, app, bf) {
    var L = ST.lib;
    var canvas = section.querySelector('.st-bp-canvas');
    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-line', 'st-line-2', 'st-line-3', 'st-aurora-3', 'st-aurora-2', 'st-aurora', 'st-gold', 'st-gold-2', 'st-night', 'st-ember']);
    /* group files into areas: apps/<id>, core/desk3d, core, docs, tools, root */
    var groups = {};
    M.files.forEach(function (f) {
      if (!f.survivingLines) return;
      var parts = f.path.split('/');
      var key = parts.length === 1 ? 'root files' : (parts[0] === 'apps' || parts[0] === 'core' && parts[1] === 'desk3d' || parts[0] === 'docs' && parts[1] === 'superpowers' ? parts.slice(0, 2).join('/') : parts[0]);
      if (parts[0] === 'core' && parts[1] !== 'desk3d') key = 'core';
      (groups[key] = groups[key] || { name: key, v: 0, files: [] }).files.push({ v: f.survivingLines, f: f });
      groups[key].v += f.survivingLines;
    });
    var gl = Object.keys(groups).map(function (k) { return groups[k]; });
    var maxEdit = 1;
    M.files.forEach(function (f) { if (f.editCount > maxEdit) maxEdit = f.editCount; });
    var rects = [], hover = null;

    function heat(n) {
      var t = Math.pow(L.clamp((n - 1) / Math.max(1, maxEdit - 1), 0, 1), 0.6);
      return t < 0.5 ? L.mix(col['st-aurora-3'], col['st-aurora'], t * 2) : L.mix(col['st-aurora'], col['st-gold'], (t - 0.5) * 2);
    }

    function draw() {
      var c = L.canvasFit(canvas), g = c.g, W = c.w, H = c.h;
      g.clearRect(0, 0, W, H);
      rects = [];
      var outer = squarify(gl, 0, 0, W, H);
      outer.forEach(function (o) {
        var gp = 3, hdr = o.h > 60 && o.w > 90 ? 22 : 0;
        var inner = squarify(o.item.files, o.x + gp, o.y + gp + hdr, o.w - gp * 2, o.h - gp * 2 - hdr);
        inner.forEach(function (r) {
          var f = r.item.f;
          var isBf = bf && f.path === bf.path;
          var isHov = hover === f;
          var fill = heat(f.editCount || 1);
          g.fillStyle = L.rgba(fill, isHov ? 0.95 : 0.55);
          g.fillRect(r.x + 0.5, r.y + 0.5, Math.max(0, r.w - 1), Math.max(0, r.h - 1));
          if (isBf) {
            g.strokeStyle = col['st-gold-2']; g.lineWidth = 2;
            g.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
          }
          if (r.w > 84 && r.h > 34) {
            g.font = L.px(12) + 'px ' + L.font(ctx, '--st-mono', 'monospace');
            g.textAlign = 'left'; g.textBaseline = 'top';
            g.fillStyle = col['st-ink'];
            var name = f.path.split('/').pop();
            while (name.length > 3 && g.measureText(name).width > r.w - 14) name = name.slice(0, -2);
            g.fillText(name, r.x + 7, r.y + 6);
            if (r.h > 52) { g.fillStyle = col['st-ink-2']; g.fillText(L.int(f.survivingLines) + ' lines', r.x + 7, r.y + 22); }
          }
          rects.push({ f: f, x: r.x, y: r.y, w: r.w, h: r.h, group: o.item.name });
        });
        g.strokeStyle = col['st-line-3']; g.lineWidth = 1;
        g.strokeRect(o.x + 0.5, o.y + 0.5, o.w - 1, o.h - 1);
        if (hdr) {
          g.font = '600 ' + L.px(12) + 'px ' + L.font(ctx, '--font-body', 'sans-serif');
          g.fillStyle = col['st-ink'];
          g.textAlign = 'left'; g.textBaseline = 'middle';
          var nm = o.item.name;
          while (nm.length > 3 && g.measureText(nm).width > o.w - 70) nm = nm.slice(0, -2);
          g.fillText(nm, o.x + 8, o.y + 14);
          g.font = L.px(11) + 'px ' + L.font(ctx, '--st-mono', 'monospace');
          g.fillStyle = col['st-ink-3'];
          g.textAlign = 'right';
          g.fillText(L.int(o.item.v), o.x + o.w - 8, o.y + 14);
        }
      });
    }

    ctx.on(canvas, 'mousemove', function (e) {
      var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var hit = null;
      for (var i = 0; i < rects.length; i++) { var q = rects[i]; if (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) { hit = q; break; } }
      var f = hit ? hit.f : null;
      if (f !== hover) { hover = f; draw(); }
      if (hit) {
        app.tooltip.show(e.clientX, e.clientY, '<b>' + L.esc(f.path) + '</b>' +
          '<div class="st-tip-row"><span>Surviving lines</span><span>' + L.int(f.survivingLines) + '</span></div>' +
          '<div class="st-tip-row"><span>Lines ever written</span><span>' + L.int(f.totalAdded) + '</span></div>' +
          '<div class="st-tip-row"><span>Commits touching it</span><span>' + L.int(f.editCount) + '</span></div>' +
          (f.dominantModel ? '<div class="st-tip-row"><span>Mostly written by</span><span>' + L.esc(M.model(f.dominantModel).name) + '</span></div>' : ''));
      } else app.tooltip.hide();
    });
    ctx.on(canvas, 'mouseleave', function () { if (hover) { hover = null; draw(); } app.tooltip.hide(); });
    draw();
    return { resize: draw };
  }
})();
