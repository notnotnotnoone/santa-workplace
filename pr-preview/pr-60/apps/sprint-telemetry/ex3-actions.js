/*
 * apps/sprint-telemetry/ex3-actions.js
 * Exhibit 03, Every Autonomous Action: all 4,505 actions as 4,505 sparks, one per action, stacked in the
 * hour they happened and banded by kind. Pills isolate a kind; Play replays the weekend hour by hour.
 * Beside it, the flight recorder: the longest hands-off run and the busiest 60 minutes.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  var HOUR = 3600000, MIN = 60000;
  var KINDS = [
    { key: 'terminal', name: 'Terminal commands' },
    { key: 'reading', name: 'Files read' },
    { key: 'editing', name: 'Code edits' },
    { key: 'git', name: 'Git and GitHub' },
    { key: 'browser', name: 'Browser checks', note: 'the AI opening a browser to look at its own work' },
    { key: 'subagent', name: 'Subagent calls' },
    { key: 'other', name: 'Everything else', note: 'planning, searching, to-do lists and other tools' }
  ];

  ST.ex.actions = function (section, ctx, M, app) {
    var L = ST.lib;
    var E = M.engine;
    var lr = M.longest, burn = M.burn;

    var pills = KINDS.map(function (k, i) {
      var n = E.cats[k.key] || 0;
      var extra = k.key === 'subagent' && E.subagentsSpawned ? ' <em>· ' + L.int(E.subagentsSpawned) + ' hired</em>' : '';
      return '<button type="button" class="st-pill" data-k="' + k.key + '" style="--k: var(--st-c-' + k.key + ')"><i></i><b>' + L.int(n) + '</b><span>' + k.name + extra + '</span></button>';
    }).join('');

    section.innerHTML =
      '<header class="st-ex-head">' +
        '<p class="st-eyebrow">03 · Every Autonomous Action</p>' +
        '<h2 class="st-h"><span class="st-act-total">' + L.int(E.total) + '</span> things the AI <em>did by itself</em></h2>' +
        '<p class="st-lede">Every command it ran, file it read, edit it made and browser it opened. One spark per action, all ' + L.int(E.total) + ' of them, stacked in the hour they happened.</p>' +
      '</header>' +
      '<div class="st-wall-wrap" data-stop>' +
        '<div class="st-pills">' + pills + '</div>' +
        '<div class="st-wall"><canvas class="st-wall-canvas"></canvas></div>' +
        '<div class="st-wall-scrub">' +
          '<button type="button" class="st-btn st-wall-play"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2l9 5-9 5z" fill="currentColor"/></svg><span>Replay the weekend</span></button>' +
          '<input type="range" class="st-wall-range" min="0" max="1000" value="1000" aria-label="Scrub through the weekend">' +
          '<span class="st-wall-time"></span>' +
          '<div class="st-seg st-wall-mode" role="group" aria-label="Arrange"><button type="button" class="is-on" data-m="wall">One wall</button><button type="button" data-m="hours">By hour</button></div>' +
        '</div>' +
      '</div>' +
      '<div class="st-rec" data-stop>' +
        (lr ? '<article class="st-rec-card st-rec-run">' +
          '<p class="st-kicker"><i class="st-rec-led"></i>Flight recorder · longest hands-off run</p>' +
          '<div class="st-rec-big"><div><b>' + Math.round(lr.minutes) + '</b><span>minutes</span></div><div><b>' + L.int(lr.toolCalls) + '</b><span>steps</span></div><div><b>0</b><span>human touches</span></div><div><b>' + L.int(lr.filesEdited) + '</b><span>files edited</span></div></div>' +
          '<div class="st-rec-trace"><canvas class="st-rec-canvas"></canvas></div>' +
          '<p class="st-rec-cap">One prompt from ' + L.esc(M.person(lr.who).name) + ', then ' + L.esc(M.model(lr.model).name) + ' worked on its own for nearly two hours' + (lr.session ? ' on <q>' + L.esc(lr.session.label) + '</q>' : '') + '. ' + L.esc(L.timeLabel(lr.start, true)) + ' to ' + L.esc(L.timeLabel(lr.end)) + '. Each tick is one step.</p>' +
        '</article>' : '') +
        (burn ? '<article class="st-rec-card st-rec-burn">' +
          '<p class="st-kicker">The busiest 60 minutes</p>' +
          '<div class="st-rec-burn-num">' + L.compact(burn.tokens, 1) + '<span>tokens</span></div>' +
          '<dl class="st-rec-dl">' +
            '<div><dt>API value</dt><dd>' + L.usd(burn.cost) + '</dd></div>' +
            '<div><dt>Harry Potter series</dt><dd>' + L.int(Math.round(burn.tokens / M.hp.seriesTokens)) + ' in one hour</dd></div>' +
            '<div><dt>When</dt><dd>' + L.esc(L.timeLabel(burn.start, true)) + '</dd></div>' +
          '</dl>' +
          '<div class="st-rec-spark"><canvas class="st-rec-spark-canvas"></canvas></div>' +
        '</article>' : '') +
      '</div>';

    var wall = mountWall(section, ctx, M, app);
    var rec = mountRecorder(section, ctx, M, app);
    return {
      visible: function (v) { wall.visible(v); },
      resize: function () { wall.resize(); rec.resize(); }
    };
  };

  function mountWall(section, ctx, M, app) {
    var L = ST.lib, E = M.engine;
    var host = section.querySelector('.st-wall');
    var canvas = section.querySelector('.st-wall-canvas');
    var range = section.querySelector('.st-wall-range');
    var playBtn = section.querySelector('.st-wall-play');
    var timeEl = section.querySelector('.st-wall-time');
    var g = canvas.getContext('2d');
    var kc = {};
    KINDS.forEach(function (k) { kc[k.key] = ctx.token('--st-c-' + k.key); });
    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-ink-4', 'st-line', 'st-line-2', 'st-night', 'st-gold']);

    var h0 = Math.floor(M.start / HOUR) * HOUR;
    var nH = Math.ceil((M.end - h0) / HOUR) + 1;
    var hoursArr = [];
    for (var i = 0; i < nH; i++) hoursArr.push({ t: h0 + i * HOUR, counts: {}, total: 0 });
    E.timeline.forEach(function (row) {
      var ci = Math.round((Math.floor(row.t / HOUR) * HOUR - h0) / HOUR);
      if (ci < 0 || ci >= nH) return;
      KINDS.forEach(function (k) { hoursArr[ci].counts[k.key] = (hoursArr[ci].counts[k.key] || 0) + (row[k.key] || 0); });
      hoursArr[ci].total += row.total || 0;
    });
    var maxHour = 1;
    hoursArr.forEach(function (h) { if (h.total > maxHour) maxHour = h.total; });

    var sparks = []; /* {x,y,k,t} built on layout; wx/wy = wall spot, hx/hy = hour-column spot */
    var mode = 'wall', morph = 1, morphAnim = null;
    var W = 0, H = 0, dpr = 1, isVisible = false;
    var focus = null, hoverKind = null;
    var reveal = 1; /* 0..1 of the weekend shown */
    var play = null, played = false;

    function layout() {
      var r = host.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var padB = 30, padT = 6;

      /* By hour: each clock hour is a column of sparks, banded by kind */
      var cw = W / nH;
      var pitch = 6;
      for (; pitch > 2; pitch -= 0.25) {
        var perRow = Math.max(1, Math.floor((cw - 2) / pitch));
        if (Math.ceil(maxHour / perRow) * pitch <= H - padB - padT) break;
      }
      var hSize = Math.max(1.4, pitch * 0.62);
      var perRowF = Math.max(1, Math.floor((cw - 2) / pitch));
      var list = [];
      hoursArr.forEach(function (h, ci) {
        var x0 = ci * cw + (cw - perRowF * pitch) / 2;
        /* The tracker counts actions per hour, not their order inside it, so inside an hour the
           kinds are shuffled (seeded, same every time) rather than drawn as false stripes. */
        var order = [];
        for (var q = 0; q < h.total; q++) order.push(q);
        var rnd = L.rng(1 + ci * 7919);
        for (q = order.length - 1; q > 0; q--) { var j0 = Math.floor(rnd() * (q + 1)), tmp = order[q]; order[q] = order[j0]; order[j0] = tmp; }
        var n = 0;
        KINDS.forEach(function (k) {
          var c = h.counts[k.key] || 0;
          for (var j = 0; j < c; j++) {
            var cx = n % perRowF, cy = Math.floor(n / perRowF);
            var slot = order[n] != null ? order[n] : n;
            list.push({ hx: x0 + cx * pitch + pitch / 2, hy: H - padB - cy * pitch - pitch / 2, k: k.key, t: h.t + ((slot + 0.5) / Math.max(1, h.total)) * HOUR, tw: rnd() * 6.28 });
            n++;
          }
        });
      });

      /* One wall: every spark in time order, filled column by column, so left to right is the weekend */
      var total = list.length;
      var areaH = H - padB - padT;
      var wp = Math.sqrt((W * areaH) / Math.max(1, total));
      var rowsN = Math.max(1, Math.floor(areaH / wp)), cols = Math.ceil(total / rowsN);
      while (cols * wp > W && wp > 2) { wp -= 0.2; rowsN = Math.max(1, Math.floor(areaH / wp)); cols = Math.ceil(total / rowsN); }
      var offX = (W - cols * wp) / 2, offY = padT + (areaH - rowsN * wp) / 2;
      list.sort(function (a, b) { return a.t - b.t; });
      list.forEach(function (sp, i) {
        sp.wx = offX + Math.floor(i / rowsN) * wp + wp / 2;
        sp.wy = offY + (i % rowsN) * wp + wp / 2;
      });
      /* where each day starts on the wall, for the labels under it */
      dayMarks = [];
      var d = new Date(M.start); d.setHours(0, 0, 0, 0);
      for (var dt = d.getTime(); dt < M.end; dt += 24 * HOUR) {
        var first = -1;
        for (var si = 0; si < list.length; si++) if (list[si].t >= dt) { first = si; break; }
        if (first < 0) continue;
        dayMarks.push({ x: offX + Math.floor(first / rowsN) * wp, t: Math.max(dt, M.start), start: dt <= M.start });
      }
      wallBottom = offY + rowsN * wp;
      sparks = list;
      wallSize = Math.max(2, wp * 0.74);
      wallPitch = wp; wallTop = offY; wallOffX = offX; wallRows = rowsN;
      hourSize = hSize;
      /* every cell of the finished wall, drawn once, for the replay's "still to come" ghosts */
      ghost.width = canvas.width; ghost.height = canvas.height;
      var gg = ghost.getContext('2d'), gh = wallSize / 2;
      gg.setTransform(dpr, 0, 0, dpr, 0, 0);
      gg.clearRect(0, 0, W, H);
      gg.fillStyle = col['st-ink-3'];
      list.forEach(function (sp) { gg.fillRect(sp.wx - gh, sp.wy - gh, wallSize, wallSize); });
    }
    var wallSize = 4, hourSize = 3, dayMarks = [], wallBottom = 0, wallPitch = 4, wallTop = 0, wallOffX = 0, wallRows = 1;
    var ghost = document.createElement('canvas');

    /* draw(time, target): target is the visible canvas while things move, or the cached still
       image once the wall has settled (the sparkle pass adds the life back on top of that). */
    function draw(time, g) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      var cutoff = M.start + (M.end - M.start) * reveal;
      var cw = W / nH;
      /* axis */
      g.font = L.px(12) + 'px ' + (ctx.token('--st-mono') || 'monospace');
      g.textAlign = 'center'; g.textBaseline = 'top';
      g.globalAlpha = mode === 'hours' ? L.easeInOutCubic(morph) : 1 - L.easeInOutCubic(morph);
      g.fillStyle = col['st-line-2'];
      g.fillRect(0, H - 26, W, 1);
      hoursArr.forEach(function (h, ci) {
        var hr = L.hourOfDay(h.t);
        if (hr % 6 === 0) {
          g.fillStyle = hr === 0 ? col['st-ink-2'] : col['st-ink-4'];
          g.fillText(hr === 0 ? L.dayLabel(h.t).split(',')[0] : L.timeLabel(h.t).replace(':00', ''), ci * cw + cw / 2, H - 20);
        }
      });
      /* on the wall: a label where each day begins */
      g.globalAlpha = mode === 'wall' ? L.easeInOutCubic(morph) : 1 - L.easeInOutCubic(morph);
      g.textAlign = 'left';
      dayMarks.forEach(function (dm) {
        g.fillStyle = col['st-line-2'];
        g.fillRect(Math.round(dm.x) - 0.5, wallBottom + 4, 1, 12);
        g.fillStyle = col['st-ink-3'];
        g.fillText(L.dayLabel(dm.t).split(',')[0], Math.round(dm.x) + 6, wallBottom + 5);
      });
      g.globalAlpha = 1;
      var active = focus || hoverKind;
      var m = L.easeInOutCubic(morph);
      var size = mode === 'wall' ? L.lerp(hourSize, wallSize, m) : L.lerp(wallSize, hourSize, m);
      var half = size / 2;
      /* during a replay on the wall, the actions still to come wait as faint empty cells, so the
         whole wall is there from the start and visibly fills; a gold edge marks "now" */
      var replayWall = reveal < 1 && mode === 'wall' && morph >= 1;
      var edge = -1;
      if (replayWall) {
        /* sparks are in time order: find the last one shown, then paint the cached ghost wall from
           the next column on, plus the unfilled cells of the column in progress */
        var lo = 0, hi = sparks.length - 1;
        edge = -1;
        while (lo <= hi) { var mid = (lo + hi) >> 1; if (sparks[mid].t <= cutoff) { edge = mid; lo = mid + 1; } else hi = mid - 1; }
        var ec = edge >= 0 ? Math.floor(edge / wallRows) : -1;
        var gx0 = Math.max(0, wallOffX + (ec + 1) * wallPitch);
        g.globalAlpha = 0.07;
        if (gx0 < W) g.drawImage(ghost, Math.round(gx0 * dpr), 0, ghost.width - Math.round(gx0 * dpr), ghost.height, Math.round(gx0 * dpr) / dpr, 0, W - Math.round(gx0 * dpr) / dpr, H);
        g.fillStyle = col['st-ink-3'];
        for (var gj = edge + 1; gj < sparks.length && Math.floor(gj / wallRows) === ec; gj++) {
          g.fillRect(sparks[gj].wx - half, sparks[gj].wy - half, size, size);
        }
        g.globalAlpha = 1;
      }
      /* Sparks are gathered into one path per kind and filled once each (a handful of draw calls
         instead of thousands); only the few fresh ones at a replay's leading edge are drawn singly. */
      var body = {}, halo = {}, fresh = [];
      KINDS.forEach(function (k) { body[k.key] = new Path2D(); halo[k.key] = new Path2D(); });
      for (var i = 0; i < sparks.length; i++) {
        var s = sparks[i];
        if (s.t > cutoff) continue;
        var fx = mode === 'wall' ? s.hx : s.wx, fy = mode === 'wall' ? s.hy : s.wy;
        var tx = mode === 'wall' ? s.wx : s.hx, ty = mode === 'wall' ? s.wy : s.hy;
        /* stagger the flight a little so the sparks stream rather than slide */
        var lag = (i / sparks.length) * 0.35;
        var mm = morph >= 1 ? 1 : L.easeInOutCubic(L.clamp((morph - lag) / 0.65, 0, 1));
        s.x = L.lerp(fx, tx, mm); s.y = L.lerp(fy, ty, mm);
        var fr = reveal < 1 ? L.clamp(1 - ((cutoff - s.t) / HOUR) * 1.5, 0, 1) : 0;
        if (fr > 0) { fresh.push(s, fr); continue; }
        if (!body[s.k]) continue;
        body[s.k].rect(s.x - half, s.y - half, size, size);
        if (s.k === 'browser') halo[s.k].rect(s.x - half * 1.7, s.y - half * 1.7, half * 3.4, half * 3.4);
      }
      KINDS.forEach(function (k) {
        var on = !active || active === k.key;
        g.fillStyle = kc[k.key];
        g.globalAlpha = on ? 0.9 : 0.09;
        g.fill(body[k.key]);
        if (on) { g.globalAlpha = 0.25; g.fill(halo[k.key]); }
      });
      for (var fi = 0; fi < fresh.length; fi += 2) {
        var fs = fresh[fi], fv = fresh[fi + 1], fon = !active || active === fs.k;
        var sz = size * (1 + fv * 0.8);
        g.fillStyle = kc[fs.k];
        g.globalAlpha = fon ? 0.9 : 0.09;
        g.fillRect(fs.x - sz / 2, fs.y - sz / 2, sz, sz);
        if (fon && (fs.k === 'browser' || fv > 0.4)) {
          g.globalAlpha = 0.25 + fv * 0.3;
          g.fillRect(fs.x - half * 1.7, fs.y - half * 1.7, half * 3.4, half * 3.4);
        }
      }
      g.globalAlpha = 1;
      if (replayWall && edge >= 0 && edge < sparks.length - 1) {
        var ex = Math.round(sparks[edge].wx + wallPitch / 2) + 0.5;
        g.strokeStyle = col['st-gold']; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(ex, wallTop - 6); g.lineTo(ex, wallBottom + 2); g.stroke();
        g.lineWidth = 1;
      }
      /* during a replay, a big running count waits in the empty space ahead of the wall */
      if (replayWall) {
        var fade = L.clamp((1 - reveal) * 4, 0, 1);
        var big = Math.round(L.clamp(H * 0.3, 48, 96));
        g.globalAlpha = fade;
        g.textAlign = 'right'; g.textBaseline = 'alphabetic';
        g.font = big + 'px ' + (ctx.token('--font-display') || 'serif');
        g.fillStyle = col['st-ink'];
        var cy0 = H * 0.5;
        g.fillText(L.int(shown()), W - 8, cy0);
        g.font = L.px(13) + 'px ' + (ctx.token('--st-mono') || 'monospace');
        g.fillStyle = col['st-ink-3'];
        g.fillText((focus ? 'sparks' : 'actions') + ' so far · ' + L.timeLabel(cutoff, true), W - 10, cy0 + 26);
        g.globalAlpha = 1;
      }
      if (reveal < 1 && mode === 'hours') {
        var x = ((cutoff - h0) / HOUR) * cw;
        g.fillStyle = col['st-gold'];
        g.fillRect(x, 0, 1.5, H - 26);
      }
    }

    function shown() {
      var cutoff = M.start + (M.end - M.start) * reveal, n = 0;
      for (var i = 0; i < sparks.length; i++) if (sparks[i].t <= cutoff && (!focus || sparks[i].k === focus)) n++;
      return n;
    }
    function syncTime() {
      var cutoff = M.start + (M.end - M.start) * reveal;
      timeEl.textContent = reveal >= 1 ? L.int(focus ? shown() : E.total) + ' sparks · whole weekend' : L.int(shown()) + ' sparks · ' + L.timeLabel(cutoff, true);
    }

    function startPlay() {
      if (play) play();
      reveal = 0; played = true;
      playBtn.classList.add('is-on');
      var dur = 7;
      play = ctx.frame(function (dt) {
        reveal = Math.min(1, reveal + Math.min(dt, 0.05) / dur);
        range.value = String(Math.round(reveal * 1000));
        syncTime();
        if (reveal >= 1) { var p = play; play = null; p(); playBtn.classList.remove('is-on'); }
      });
      app.tick(560);
    }

    ctx.on(playBtn, 'click', startPlay);
    section.querySelectorAll('.st-wall-mode button').forEach(function (b) {
      ctx.on(b, 'click', function () {
        if (b.dataset.m === mode) return;
        mode = b.dataset.m;
        section.querySelectorAll('.st-wall-mode button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        if (morphAnim) morphAnim();
        morph = ctx.env.reducedMotion ? 1 : 0;
        if (!ctx.env.reducedMotion) morphAnim = ctx.frame(function (dt) {
          morph = Math.min(1, morph + Math.min(dt, 0.05) / 1.3);
          if (morph >= 1) { var a = morphAnim; morphAnim = null; a(); }
        });
        app.tick(mode === 'wall' ? 520 : 680);
      });
    });
    ctx.on(range, 'input', function () {
      if (play) { play(); play = null; playBtn.classList.remove('is-on'); }
      reveal = Number(range.value) / 1000; syncTime();
    });
    section.querySelectorAll('.st-pill').forEach(function (p) {
      ctx.on(p, 'mouseenter', function () { hoverKind = p.dataset.k; });
      ctx.on(p, 'mouseleave', function () { hoverKind = null; });
      ctx.on(p, 'click', function () {
        focus = focus === p.dataset.k ? null : p.dataset.k;
        section.querySelectorAll('.st-pill').forEach(function (x) { x.classList.toggle('is-on', x.dataset.k === focus); x.classList.toggle('is-off', !!focus && x.dataset.k !== focus); });
        syncTime();
        app.tick(760);
      });
    });
    ctx.on(canvas, 'mousemove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var ci = Math.floor(x / (W / nH));
      if (mode === 'wall') {
        var best = null, bd = 1e9;
        for (var i = 0; i < sparks.length; i++) { var d = Math.abs(sparks[i].x - x) + Math.abs(sparks[i].y - y); if (d < bd) { bd = d; best = sparks[i]; } }
        ci = best && bd < 14 ? Math.round((Math.floor(best.t / HOUR) * HOUR - h0) / HOUR) : -1;
      }
      var h = hoursArr[ci];
      if (!h || !h.total) { app.tooltip.hide(); return; }
      var rows = KINDS.filter(function (k) { return h.counts[k.key]; }).map(function (k) {
        return '<div class="st-tip-row"><span><i class="st-dot" style="background:var(--st-c-' + k.key + ')"></i> ' + k.name + '</span><span>' + L.int(h.counts[k.key]) + '</span></div>';
      }).join('');
      app.tooltip.show(e.clientX, e.clientY, '<b>' + L.esc(L.timeLabel(h.t, true)) + ' · ' + L.int(h.total) + ' actions</b>' + rows);
    });
    ctx.on(canvas, 'mouseleave', function () { app.tooltip.hide(); });

    layout();
    syncTime();
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && !played && !ctx.env.reducedMotion) startPlay();
    }, { root: app.scroller, threshold: 0.5 });
    io.observe(host);
    ctx.cleanup(function () { io.disconnect(); });

    /* Once nothing is moving, the wall is drawn once into a still image; each frame then costs one
       image copy plus a handful of brief sparkles, instead of redrawing all 4,505 sparks. */
    var still = document.createElement('canvas'), sg = still.getContext('2d'), stillKey = '';
    function sparkle(time) {
      var active = focus || hoverKind;
      var size = mode === 'wall' ? wallSize : hourSize;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = 'lighter';
      var cutoff = M.start + (M.end - M.start) * reveal;
      for (var i = 0; i < sparks.length; i++) {
        var s = sparks[i];
        if (s.t > cutoff || (active && active !== s.k)) continue;
        var v = Math.sin(time * 0.9 + s.tw * 7.3);
        if (v < 0.985) continue;
        var a = (v - 0.985) / 0.015;
        g.globalAlpha = a * 0.7;
        g.fillStyle = kc[s.k];
        var sz = size * (1 + a * 0.5);
        g.fillRect(s.x - sz / 2, s.y - sz / 2, sz, sz);
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    var clock = 0;
    ctx.frame(function (dt) {
      if (!isVisible) return;
      clock += Math.min(dt, 0.05);
      var calm = ctx.env.reducedMotion;
      if ((play || morph < 1) && !calm) { stillKey = ''; draw(clock, g, false); return; }
      var key = [canvas.width, canvas.height, mode, focus, hoverKind, reveal].join('|');
      if (key !== stillKey) {
        still.width = canvas.width; still.height = canvas.height;
        draw(clock, sg, true);
        stillKey = key;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(still, 0, 0);
      if (!calm) sparkle(clock);
    });
    return { visible: function (v) { isVisible = v; }, resize: function () { layout(); stillKey = ''; draw(clock, g, true); } };
  }

  function mountRecorder(section, ctx, M, app) {
    var L = ST.lib;
    var lr = M.longest, burn = M.burn;
    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-ink-4', 'st-line', 'st-line-2', 'st-gold', 'st-gold-2', 'st-aurora', 'st-aurora-2', 'st-ice']);
    var traceCanvas = section.querySelector('.st-rec-canvas');
    var sparkCanvas = section.querySelector('.st-rec-spark-canvas');

    function drawTrace() {
      if (!traceCanvas || !lr) return;
      var c = L.canvasFit(traceCanvas), g = c.g, W = c.w, H = c.h;
      g.clearRect(0, 0, W, H);
      var a = lr.start, b = lr.end;
      var x = function (t) { return (t - a) / (b - a) * W; };
      /* minute grid */
      g.fillStyle = col['st-line'];
      for (var m = 0; m <= lr.minutes; m += 10) g.fillRect(Math.round(x(a + m * MIN)), 0, 1, H - 16);
      g.font = L.px(11) + 'px ' + (ctx.token('--st-mono') || 'monospace');
      g.fillStyle = col['st-ink-3'];
      g.textBaseline = 'bottom';
      for (m = 0; m <= lr.minutes; m += 30) { g.textAlign = m === 0 ? 'left' : 'center'; g.fillText(m + ' min', Math.max(0, x(a + m * MIN)), H); }
      var s = lr.session;
      var mid = (H - 16) / 2;
      g.fillStyle = col['st-line-2'];
      g.fillRect(0, mid, W, 1);
      if (!s) return;
      /* the agent's working time, clipped to the run */
      var turns = s.turns.filter(function (w) { return w[1] >= a && w[0] <= b; });
      var active = 0;
      turns.forEach(function (w) { active += Math.min(w[1], b) - Math.max(w[0], a); });
      var grd = g.createLinearGradient(0, 0, W, 0);
      grd.addColorStop(0, col['st-aurora-2']); grd.addColorStop(1, col['st-aurora']);
      turns.forEach(function (w) {
        var x0 = x(Math.max(w[0], a)), x1 = x(Math.min(w[1], b));
        g.fillStyle = grd;
        g.fillRect(x0, mid - 9, Math.max(1, x1 - x0), 18);
      });
      /* one tick per step: steps spread over the working time */
      var steps = lr.toolCalls, per = active > 0 ? steps / active : 0, done = 0;
      g.fillStyle = col['st-ice'];
      turns.forEach(function (w, i) {
        var s0 = Math.max(w[0], a), s1 = Math.min(w[1], b);
        var n = i === turns.length - 1 ? steps - done : Math.round((s1 - s0) * per);
        n = Math.max(0, Math.min(n, steps - done));
        for (var k = 0; k < n; k++) {
          var tx = x(s0 + (s1 - s0) * ((k + 0.5) / n));
          var hgt = 6 + ((k * 37) % 11);
          g.fillRect(tx, mid - 9 - hgt - 2, 1, hgt);
        }
        done += n;
      });
      /* the one human prompt */
      g.fillStyle = col['st-gold'];
      g.beginPath(); g.arc(1.5, mid, 4, 0, Math.PI * 2); g.fill();
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillStyle = col['st-gold-2'];
      g.font = L.px(12) + 'px ' + (ctx.token('--font-body') || 'sans-serif');
      g.fillText('1 prompt', 8, mid + 12);
    }

    function drawSpark() {
      if (!sparkCanvas || !burn) return;
      var c = L.canvasFit(sparkCanvas), g = c.g, W = c.w, H = c.h;
      g.clearRect(0, 0, W, H);
      /* tokens by clock hour around the busiest window, linear */
      var cad = M.cadence;
      if (!cad.length) return;
      var t0 = Math.floor(M.start / HOUR) * HOUR, t1 = M.end;
      var list = cad.filter(function (h) { return h.t >= t0 && h.t <= t1; });
      var max = 1;
      list.forEach(function (h) { if (h.tokens > max) max = h.tokens; });
      var n = Math.round((t1 - t0) / HOUR);
      var bw = W / n;
      list.forEach(function (h) {
        var i = Math.round((h.t - t0) / HOUR);
        var hh = (h.tokens / max) * (H - 18);
        var inBurn = h.t + HOUR > burn.start && h.t < burn.end;
        g.fillStyle = inBurn ? col['st-gold'] : col['st-aurora-2'];
        g.fillRect(i * bw + 1, H - 16 - hh, Math.max(1, bw - 2), hh);
      });
      g.fillStyle = col['st-ink-3'];
      g.font = L.px(11) + 'px ' + (ctx.token('--st-mono') || 'monospace');
      g.textBaseline = 'bottom'; g.textAlign = 'left';
      g.fillText('every hour of the weekend, linear', 0, H);
    }

    drawTrace();
    drawSpark();
    return { resize: function () { drawTrace(); drawSpark(); } };
  }
})();
