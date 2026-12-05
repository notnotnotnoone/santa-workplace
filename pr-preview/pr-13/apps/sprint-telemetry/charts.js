/*
 * apps/sprint-telemetry/charts.js
 * Five bespoke, rock-solid static gallery-grade visualizations (Canvas 2D & DOM):
 *   1. mountSwarmMatrixChart   -> Precision LED Dot-Matrix Swarm Meter + Fuji Token Contour
 *   2. mountBrainMap           -> Non-Crossing 3-Tier Organic Dendrogram Brain Map + Active-Time Ribbon
 *   3. mountActionSlatMatrix   -> 240-Slat Optical Unit Matrix (MicroSlats-inspired, 100% real data)
 *   4. mountCommitSkyline      -> Hairline Architectural Commit Skyline + Cumulative Net Contour
 *   5. mountDirectoryBlueprint -> Proportional Directory Strata Beam + Edit-Heat Pip File Ledger
 */
(function () {
  'use strict';

  var clamp = function (v, min, max) { return Math.min(max, Math.max(min, v)); };

  function fmtInt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function fmtUsd(n) { return '$' + (n || 0).toFixed(2); }
  function fmtCompact(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(Math.round(n));
  }
  function fmtLocalTime(ms) {
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00 ', ' ');
  }
  function fmtLocalHour(ms) {
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: 'numeric' });
  }

  function showTooltip(el, x, y, title, lines) {
    el.innerHTML = '<div class="st-tooltip-title"></div><div></div>';
    el.children[0].textContent = title;
    el.children[1].innerHTML = lines.join('<br>');
    var vw = window.innerWidth, vh = window.innerHeight;
    el.style.left = Math.min(vw - 295, Math.max(12, x + 16)) + 'px';
    el.style.top = Math.min(vh - 135, Math.max(12, y - 18)) + 'px';
    el.classList.add('is-visible');
  }

  function hideTooltip(el) { el.classList.remove('is-visible'); }

  function fitCanvas(canvas, parent) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, parent.clientWidth);
    var h = Math.max(1, parent.clientHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    return { w: w, h: h, dpr: dpr };
  }

  function paletteColor(ctx, slot) {
    var map = {
      cyan: ctx.token('--st-accent') || '#7ce8f2',
      teal: ctx.token('--st-teal') || '#4ad4a0',
      gold: ctx.token('--st-gold') || '#f0c975',
      coral: ctx.token('--st-coral') || '#ee7478',
      slate: ctx.token('--st-slate') || '#7ea3c4',
      silver: ctx.token('--st-silver') || '#cedbe3'
    };
    return map[slot] || map.cyan;
  }

  function drawSlashBreak(c2d, x, yTop, yBot, color) {
    var midY = (yTop + yBot) * 0.5;
    c2d.save();
    c2d.strokeStyle = color;
    c2d.lineWidth = 1;
    c2d.setLineDash([2, 4]);
    c2d.beginPath();
    c2d.moveTo(x, yTop);
    c2d.lineTo(x, midY - 12);
    c2d.moveTo(x, midY + 12);
    c2d.lineTo(x, yBot);
    c2d.stroke();
    c2d.setLineDash([]);
    // Architectural double slash "//"
    c2d.lineWidth = 1.25;
    c2d.beginPath();
    c2d.moveTo(x - 6, midY + 6);
    c2d.lineTo(x - 1, midY - 6);
    c2d.moveTo(x + 1, midY + 6);
    c2d.lineTo(x + 6, midY - 6);
    c2d.stroke();
    c2d.restore();
  }

  function buildCompressedTimeline(intervals, plotLeft, plotWidth, minGapMs) {
    minGapMs = minGapMs || (90 * 60000);
    if (!intervals.length) {
      return { xOf: function () { return plotLeft; }, breaks: [], segments: [] };
    }
    var sorted = intervals.slice().sort(function (a, b) { return a[0] - b[0]; });
    var merged = [sorted[0].slice()];
    for (var i = 1; i < sorted.length; i++) {
      var prev = merged[merged.length - 1];
      if (sorted[i][0] <= prev[1] + minGapMs) prev[1] = Math.max(prev[1], sorted[i][1]);
      else merged.push(sorted[i].slice());
    }

    var gapCount = Math.max(0, merged.length - 1);
    var breakPx = gapCount > 0 ? Math.min(108, Math.max(66, plotWidth * 0.13 / gapCount)) : 0;
    var activePx = Math.max(40, plotWidth - gapCount * breakPx);
    var totalActiveMs = merged.reduce(function (s, seg) { return s + Math.max(60000, seg[1] - seg[0]); }, 0);

    var segments = [], breaks = [], curX = plotLeft;
    merged.forEach(function (seg, idx) {
      var dur = Math.max(60000, seg[1] - seg[0]);
      var segW = (dur / totalActiveMs) * activePx;
      segments.push({ s: seg[0], e: seg[1], x: curX, w: segW });
      curX += segW;
      if (idx < merged.length - 1) {
        var nextS = merged[idx + 1][0];
        breaks.push({
          x: curX,
          w: breakPx,
          startMs: seg[1],
          endMs: nextS,
          label: 'Inactive ' + fmtLocalHour(seg[1]) + '–' + fmtLocalHour(nextS)
        });
        curX += breakPx;
      }
    });

    function xOf(ms) {
      for (var k = 0; k < segments.length; k++) {
        var sg = segments[k];
        if (ms <= sg.s) return sg.x;
        if (ms <= sg.e) return sg.x + ((ms - sg.s) / Math.max(1, sg.e - sg.s)) * sg.w;
        if (k < breaks.length && ms < breaks[k].endMs) {
          var br = breaks[k];
          return br.x + ((ms - br.startMs) / Math.max(1, br.endMs - br.startMs)) * br.w;
        }
      }
      var last = segments[segments.length - 1];
      return last.x + last.w;
    }

    return { xOf: xOf, breaks: breaks, segments: segments };
  }

  /* ========================================================================
   * Exhibit 1: Precision LED Dot-Matrix Swarm Meter + Fuji Token Contour
   * ====================================================================== */

  function mountSwarmMatrixChart(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    var rawCadence = (data.scale.cadence || []).slice().sort(function (a, b) {
      return new Date(a.ts) - new Date(b.ts);
    });
    var activePts = rawCadence.filter(function (c) {
      return (c.tokens || 0) > 0 || (c.actions || 0) > 0 || (c.activeAgents || 0) > 0;
    });
    if (!activePts.length) activePts = rawCadence;

    var maxAg = Math.max(1, Math.max.apply(null, activePts.map(function (c) { return c.activeAgents || 0; })));
    var maxTok = Math.max(1, Math.max.apply(null, activePts.map(function (c) { return c.tokens || 0; })));

    var hoverIdx = -1;
    var revealT = ctx.env.reducedMotion ? 1 : 0;
    var hitCols = [];

    function render() {
      if (!c2d || !activePts.length) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padL = 42, padR = 48, padT = 32, padB = 34;
      var plotW = Math.max(60, w - padL - padR);
      var plotH = Math.max(80, h - padT - padB);
      var baseY = padT + plotH;

      var cLine = ctx.token('--st-line') || 'rgba(190,232,240,0.14)';
      var cLineStrong = ctx.token('--st-line-strong') || 'rgba(190,232,240,0.3)';
      var cMuted = ctx.token('--st-ink-3') || '#6f8a96';
      var cInk = ctx.token('--st-ink') || '#f2f7f9';
      var cAccent = ctx.token('--st-accent') || '#7ce8f2';
      var cGold = ctx.token('--st-gold') || '#f0c975';
      var mono = '10px ' + (ctx.token('--font-mono') || 'monospace');

      // Subtle architectural baseline & top elevation rule
      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(padL, baseY);
      c2d.lineTo(w - padR, baseY);
      c2d.stroke();

      c2d.font = mono;
      c2d.fillStyle = cMuted;
      c2d.textAlign = 'right';
      c2d.fillText(String(maxAg) + ' ag', padL - 8, padT + 10);
      c2d.fillText('0', padL - 8, baseY + 3);
      c2d.textAlign = 'left';
      c2d.fillText(fmtCompact(maxTok), w - padR + 8, padT + 10);

      // Compute compressed horizontal slots with >90m inactive breaks
      var items = [], gaps = [];
      for (var i = 0; i < activePts.length; i++) {
        var ms = new Date(activePts[i].ts).getTime();
        if (i > 0) {
          var prevMs = new Date(activePts[i - 1].ts).getTime();
          if (ms - prevMs > 90 * 60000) gaps.push({ afterIdx: i - 1, prevMs: prevMs, nextMs: ms });
        }
        items.push({ pt: activePts[i], ms: ms });
      }

      var gapW = gaps.length ? Math.min(104, Math.max(66, plotW * 0.14 / gaps.length)) : 0;
      var colAreaW = Math.max(40, plotW - gaps.length * gapW);
      var slotW = colAreaW / items.length;

      var curX = padL, coords = [], gapBoxes = [];
      for (var j = 0; j < items.length; j++) {
        coords.push(curX + slotW * 0.5);
        curX += slotW;
        var gMatch = gaps.find(function (gp) { return gp.afterIdx === j; });
        if (gMatch) {
          gapBoxes.push({ x: curX, w: gapW, label: 'Inactive ' + fmtLocalHour(gMatch.prevMs) + '–' + fmtLocalHour(gMatch.nextMs) });
          curX += gapW;
        }
      }

      // Draw minimalist architectural "//" inactive gap dividers
      gapBoxes.forEach(function (gb) {
        var mx = gb.x + gb.w * 0.5;
        drawSlashBreak(c2d, mx, padT + 14, baseY - 2, cLineStrong);
        c2d.fillStyle = cMuted;
        c2d.textAlign = 'center';
        c2d.fillText(gb.label, mx, padT + 8);
      });

      // LED Matrix parameters (each glowing cell = 1 parallel agent)
      var cellRows = Math.min(18, Math.max(8, maxAg));
      var matrixH = plotH * 0.84;
      var cellPitchY = matrixH / cellRows;
      var cellH = Math.max(3, Math.min(7, cellPitchY - 3));
      var cellW = clamp(slotW * 0.46, 12, 34);
      var ease = 1 - Math.pow(1 - revealT, 3);

      hitCols = [];

      // Draw LED dot-matrix stacks
      coords.forEach(function (cx, idx) {
        var pt = items[idx].pt;
        var agents = pt.activeAgents || 0;
        var isPeak = agents === maxAg;
        var isHover = idx === hoverIdx;
        var litCount = Math.round(((agents / maxAg) * cellRows) * ease);

        // Hover vertical reticle hairline
        if (isHover) {
          c2d.strokeStyle = cLineStrong;
          c2d.lineWidth = 1;
          c2d.beginPath();
          c2d.moveTo(cx, padT);
          c2d.lineTo(cx, baseY);
          c2d.stroke();
        }

        for (var r = 0; r < cellRows; r++) {
          var cy = baseY - (r + 1) * cellPitchY + (cellPitchY - cellH) * 0.5;
          var isLit = r < litCount;
          if (!isLit) {
            // Subtle ghost instrument slot
            c2d.fillStyle = cLine;
            c2d.globalAlpha = isHover ? 0.55 : 0.28;
            c2d.fillRect(cx - cellW * 0.5, cy, cellW, cellH * 0.55);
            continue;
          }
          var ratio = (r + 1) / Math.max(1, litCount);
          c2d.fillStyle = isPeak ? cGold : cAccent;
          c2d.globalAlpha = isHover ? 1 : (0.42 + ratio * 0.54);
          if (isPeak || isHover) {
            c2d.shadowColor = isPeak ? cGold : cAccent;
            c2d.shadowBlur = isPeak ? 10 : 8;
          }
          c2d.beginPath();
          c2d.roundRect(cx - cellW * 0.5, cy, cellW, cellH, 1.5);
          c2d.fill();
          c2d.shadowBlur = 0;
        }
        c2d.globalAlpha = 1;

        // Crisp peak count badge right above peak stack
        if (isPeak && ease > 0.85) {
          c2d.fillStyle = cGold;
          c2d.textAlign = 'center';
          c2d.fillText('PEAK · ' + fmtInt(agents), cx, baseY - litCount * cellPitchY - 8);
        }

        hitCols.push({ x: cx - slotW * 0.5, w: slotW, idx: idx, cx: cx });

        // Hour ticks below baseline
        if (items.length <= 14 || idx % 2 === 0) {
          c2d.fillStyle = isHover ? cInk : cMuted;
          c2d.textAlign = 'center';
          c2d.fillText(fmtLocalHour(items[idx].ms), cx, baseY + 18);
        }
      });

      // Fuji-inspired razor-thin smooth Token Contour Curve across active segments
      var segments = [];
      var curSeg = [];
      coords.forEach(function (cx, idx) {
        var pt = items[idx].pt;
        var ty = baseY - ((pt.tokens || 0) / maxTok) * plotH * 0.90 * ease;
        var brokeBefore = idx > 0 && gaps.some(function (gp) { return gp.afterIdx === idx - 1; });
        if (brokeBefore && curSeg.length) { segments.push(curSeg); curSeg = []; }
        curSeg.push({ x: cx, y: ty, idx: idx, pt: pt });
      });
      if (curSeg.length) segments.push(curSeg);

      segments.forEach(function (seg) {
        if (!seg.length) return;
        c2d.save();
        c2d.strokeStyle = cInk;
        c2d.lineWidth = 1.5;
        c2d.beginPath();
        c2d.moveTo(seg[0].x, seg[0].y);
        for (var k = 0; k < seg.length - 1; k++) {
          var p0 = seg[k], p1 = seg[k + 1];
          var midX = (p0.x + p1.x) * 0.5;
          c2d.bezierCurveTo(midX, p0.y, midX, p1.y, p1.x, p1.y);
        }
        c2d.stroke();

        // Precision coordinate pins along the contour
        seg.forEach(function (p) {
          var isH = p.idx === hoverIdx;
          c2d.fillStyle = isH ? cAccent : cInk;
          c2d.beginPath();
          c2d.arc(p.x, p.y, isH ? 4.5 : 2.2, 0, Math.PI * 2);
          c2d.fill();
        });
        c2d.restore();
      });

      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left;
      var hit = hitCols.find(function (hc) { return x >= hc.x && x <= hc.x + hc.w; });
      if (!hit) { if (hoverIdx !== -1) { hoverIdx = -1; render(); hideTooltip(tooltipEl); } return; }
      hoverIdx = hit.idx;
      render();
      var pt = activePts[hoverIdx];
      showTooltip(tooltipEl, e.clientX, e.clientY, fmtLocalTime(new Date(pt.ts).getTime()), [
        'Parallel Agents: ' + fmtInt(pt.activeAgents),
        'Token Volume: ' + fmtCompact(pt.tokens),
        'Actions: ' + fmtInt(pt.actions) + ' · Commits: ' + fmtInt(pt.commits)
      ]);
    });
    ctx.on(canvas, 'pointerleave', function () { hoverIdx = -1; render(); hideTooltip(tooltipEl); });

    if (revealT < 1) {
      var stop = ctx.frame(function (rawDt) {
        var dt = clamp(rawDt, 0.008, 0.05);
        revealT = Math.min(1, revealT + dt / 0.55);
        render();
        if (revealT >= 1) stop();
      });
    } else {
      render();
    }
    ctx.cleanup(function () { ro.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 2: Guaranteed Non-Crossing 3-Tier Organic Dendrogram Brain Map
   *            + Synchronized Compressed Active-Time Ribbon
   * ====================================================================== */

  function mountBrainMap(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    var tracks = (data.swarm.tracks || []).slice().sort(function (a, b) {
      return new Date(a.startIso) - new Date(b.startIso);
    });
    var models = (data.swarm.models || []).slice();
    var milestones = data.swarm.milestones || [];
    var modelMap = {};
    models.forEach(function (m) { modelMap[m.id] = m; });

    // Build clean 3-tier hierarchy: Origin -> Model Trunks -> Root Sessions -> Subagent Twigs
    var byId = {};
    tracks.forEach(function (t) {
      byId[t.id] = { track: t, children: [] };
    });
    var rootTracks = [];
    tracks.forEach(function (t) {
      if (t.parentId && byId[t.parentId]) byId[t.parentId].children.push(byId[t.id]);
      else rootTracks.push(byId[t.id]);
    });

    // Group root sessions by their primary model (guaranteeing disjoint vertical bands = ZERO crossings)
    var groups = models.map(function (m) {
      return { model: m, roots: [] };
    });
    var groupById = {};
    groups.forEach(function (g) { groupById[g.model.id] = g; });

    rootTracks.forEach(function (node) {
      var mid = node.track.modelId;
      var g = groupById[mid] || groups[0];
      if (g) g.roots.push(node);
    });
    groups = groups.filter(function (g) { return g.roots.length > 0; });

    // Compute leaf count weight per group for balanced vertical allocation
    var totalLeaves = 0;
    groups.forEach(function (g) {
      var leaves = 0;
      g.roots.forEach(function (r) {
        leaves += Math.max(1, r.children.length);
      });
      g.weight = Math.max(1.2, leaves);
      totalLeaves += g.weight;
    });

    // Compressed timeline intervals for the synchronized bottom ribbon
    var intervals = tracks.map(function (t) {
      var s = new Date(t.startIso).getTime();
      var e = Math.max(s + 180000, new Date(t.endIso).getTime());
      return [s, e];
    });
    if (!intervals.length) {
      var now = Date.now();
      intervals = [[now - 3600000, now]];
    }

    var maxTokens = Math.max(1, Math.max.apply(null, tracks.map(function (t) { return t.tokens || 1; })));
    var activeModel = null;
    var scrollProgress = 1;
    var hoveredNodeId = null;
    var hitTargets = [];

    function render() {
      if (!c2d) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var ribbonH = 54;
      var padL = 56, padR = 32, padT = 20, padB = ribbonH + 18;
      var treeH = Math.max(160, h - padT - padB);
      var treeW = Math.max(240, w - padL - padR);

      var xOrigin = padL;
      var yOrigin = padT + treeH * 0.5;
      var xModel = padL + treeW * 0.25;
      var xSession = padL + treeW * 0.58;
      var xSub = padL + treeW * 0.84;

      var cLine = ctx.token('--st-line') || 'rgba(190,232,240,0.14)';
      var cLineStrong = ctx.token('--st-line-strong') || 'rgba(190,232,240,0.3)';
      var cMuted = ctx.token('--st-ink-3') || '#6f8a96';
      var cInk = ctx.token('--st-ink') || '#f2f7f9';
      var cAccent = ctx.token('--st-accent') || '#7ce8f2';
      var cGold = ctx.token('--st-gold') || '#f0c975';
      var mono = '10px ' + (ctx.token('--font-mono') || 'monospace');
      var monoLabel = '11px ' + (ctx.token('--font-mono') || 'monospace');

      // Subtle vertical tier guide hairlines + tier captions
      c2d.font = mono;
      var tiers = [
        { x: xOrigin, name: 'ORIGIN' },
        { x: xModel, name: 'MODEL TRUNKS' },
        { x: xSession, name: 'ROOT SESSIONS' },
        { x: xSub, name: 'SUBAGENT TWIGS' }
      ];
      tiers.forEach(function (tr) {
        c2d.strokeStyle = cLine;
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.moveTo(tr.x, padT + 14);
        c2d.lineTo(tr.x, padT + treeH);
        c2d.stroke();
        c2d.fillStyle = cMuted;
        c2d.textAlign = 'center';
        c2d.fillText(tr.name, tr.x, padT + 8);
      });

      // Scroll-driven horizontal reveal clip for the organic neural tree
      var revealX = xOrigin + clamp(scrollProgress, 0.14, 1) * (w - xOrigin);
      c2d.save();
      c2d.beginPath();
      c2d.rect(0, 0, revealX, h - ribbonH);
      c2d.clip();

      hitTargets = [];

      var cursorY = padT + 22;
      var availH = Math.max(80, treeH - 28);
      var minBandH = Math.min(36, availH / Math.max(1, groups.length));
      var extraH = Math.max(0, availH - minBandH * groups.length);
      var cBg = ctx.token('--st-bg') || '#070c11';

      function drawCrispText(txt, tx, ty, align, fill) {
        c2d.save();
        c2d.textAlign = align;
        c2d.lineJoin = 'round';
        c2d.lineWidth = 3;
        c2d.strokeStyle = cBg;
        c2d.strokeText(txt, tx, ty);
        c2d.fillStyle = fill;
        c2d.fillText(txt, tx, ty);
        c2d.restore();
      }

      groups.forEach(function (g) {
        var bandH = minBandH + (g.weight / totalLeaves) * extraH;
        var bandTop = cursorY;
        var bandMid = bandTop + bandH * 0.5;
        cursorY += bandH;

        var mod = g.model;
        var col = paletteColor(ctx, mod.colorSlot);
        var isModelMatch = !activeModel || activeModel === mod.id;

        // Tier 1: Origin -> Model Trunk Bezier
        var trunkW = clamp(1.5 + (mod.sharePct / 100) * 4.5, 1.5, 5.5);
        c2d.save();
        c2d.strokeStyle = col;
        c2d.globalAlpha = isModelMatch ? 0.85 : 0.11;
        c2d.lineWidth = trunkW;
        c2d.beginPath();
        c2d.moveTo(xOrigin, yOrigin);
        var cp1x = xOrigin + (xModel - xOrigin) * 0.52;
        c2d.bezierCurveTo(cp1x, yOrigin, cp1x, bandMid, xModel, bandMid);
        c2d.stroke();

        // Model hub node
        c2d.fillStyle = col;
        c2d.globalAlpha = isModelMatch ? 1 : 0.16;
        if (isModelMatch) { c2d.shadowColor = col; c2d.shadowBlur = 10; }
        c2d.beginPath();
        c2d.arc(xModel, bandMid, 5.2, 0, Math.PI * 2);
        c2d.fill();
        c2d.shadowBlur = 0;

        // Model hub label (with subtle dark halo so it stays crisp over bright ASCII)
        c2d.font = monoLabel;
        c2d.globalAlpha = isModelMatch ? 0.96 : 0.18;
        drawCrispText(mod.name, xModel - 10, bandMid - 3, 'right', cInk);
        c2d.font = mono;
        drawCrispText(mod.sharePct.toFixed(1) + '% · ' + fmtCompact(mod.tokens), xModel - 10, bandMid + 10, 'right', col);
        c2d.restore();

        hitTargets.push({ kind: 'model', x: xModel - 110, y: bandMid - 14, w: 124, h: 28, data: mod });

        // Allocate vertical sub-corridors for each root session strictly inside [bandTop, bandTop + bandH]
        var rootTotalW = g.roots.reduce(function (s, r) { return s + Math.max(1, r.children.length); }, 0);
        var rCurY = bandTop;

        g.roots.forEach(function (rNode) {
          var rSpan = (Math.max(1, rNode.children.length) / rootTotalW) * bandH;
          var rY = rCurY + rSpan * 0.5;
          var rTop = rCurY;
          rCurY += rSpan;

          var tr = rNode.track;
          var isNodeHover = hoveredNodeId === tr.id;
          var tokRatio = Math.log10(Math.max(1000, tr.tokens)) / Math.log10(Math.max(10000, maxTokens));
          var nodeR = clamp(3 + tokRatio * 4.5, 3, 7.2);

          // Tier 2: Model Hub -> Root Session Bezier (ZERO crossings possible)
          c2d.save();
          c2d.strokeStyle = col;
          c2d.globalAlpha = isModelMatch ? (isNodeHover ? 1 : 0.62) : 0.08;
          c2d.lineWidth = isNodeHover ? 2.4 : 1.45;
          c2d.beginPath();
          c2d.moveTo(xModel, bandMid);
          var cp2x = xModel + (xSession - xModel) * 0.52;
          c2d.bezierCurveTo(cp2x, bandMid, cp2x, rY, xSession, rY);
          c2d.stroke();

          // Root session node
          c2d.fillStyle = isNodeHover ? cInk : col;
          c2d.globalAlpha = isModelMatch ? 0.96 : 0.14;
          if (isNodeHover) { c2d.shadowColor = col; c2d.shadowBlur = 12; }
          c2d.beginPath();
          c2d.arc(xSession, rY, nodeR, 0, Math.PI * 2);
          c2d.fill();
          c2d.shadowBlur = 0;

          // Root session label (only if vertical spacing allows crisp legibility, never overlapping)
          if (isModelMatch && (rSpan >= 17 || isNodeHover)) {
            c2d.font = mono;
            c2d.fillStyle = isNodeHover ? cInk : cMuted;
            c2d.globalAlpha = isNodeHover ? 1 : 0.88;
            c2d.textAlign = 'left';
            var lbl = tr.displayLabel || tr.label;
            if (lbl.length > 24) lbl = lbl.slice(0, 23) + '…';
            // If it has children, put label slightly above-left so it doesn't collide with twigs
            if (rNode.children.length > 0) {
              c2d.textAlign = 'right';
              c2d.fillText(lbl, xSession - nodeR - 6, rY + 3);
            } else {
              c2d.fillText(lbl, xSession + nodeR + 8, rY + 3);
            }
          }
          c2d.restore();

          hitTargets.push({ kind: 'track', x: xSession - 12, y: rY - 9, w: 120, h: 18, data: tr, model: mod });

          // Tier 3: Subagent Twigs fanning strictly inside [rTop, rTop + rSpan]
          var chCount = rNode.children.length;
          if (chCount > 0) {
            rNode.children.forEach(function (chNode, cIdx) {
              var chY = chCount === 1 ? rY : (rTop + ((cIdx + 0.5) / chCount) * rSpan);
              var chTr = chNode.track;
              var chMod = modelMap[chTr.modelId] || mod;
              var chCol = paletteColor(ctx, chMod.colorSlot);
              var isChMatch = !activeModel || activeModel === chTr.modelId || activeModel === mod.id;
              var isChHover = hoveredNodeId === chTr.id;

              c2d.save();
              c2d.strokeStyle = chCol;
              c2d.globalAlpha = isChMatch ? (isChHover ? 1 : 0.55) : 0.08;
              c2d.lineWidth = isChHover ? 2 : 1.15;
              c2d.beginPath();
              c2d.moveTo(xSession, rY);
              var cp3x = xSession + (xSub - xSession) * 0.5;
              c2d.bezierCurveTo(cp3x, rY, cp3x, chY, xSub, chY);
              c2d.stroke();

              c2d.fillStyle = isChHover ? cInk : chCol;
              c2d.globalAlpha = isChMatch ? 0.95 : 0.14;
              c2d.beginPath();
              c2d.arc(xSub, chY, isChHover ? 4.2 : 2.8, 0, Math.PI * 2);
              c2d.fill();

              if (isChMatch && ((rSpan / chCount) >= 14 || isChHover)) {
                c2d.font = mono;
                c2d.fillStyle = isChHover ? cInk : cMuted;
                c2d.textAlign = 'left';
                var cLbl = chTr.displayLabel || chTr.label;
                if (cLbl.length > 20) cLbl = cLbl.slice(0, 19) + '…';
                c2d.fillText(cLbl, xSub + 8, chY + 3);
              }
              c2d.restore();

              hitTargets.push({ kind: 'track', x: xSub - 10, y: chY - 8, w: 110, h: 16, data: chTr, model: chMod });
            });
          }
        });
      });

      // Origin Luminous Core Node (the single point from which the entire Hive Mind grows)
      c2d.save();
      c2d.strokeStyle = cAccent;
      c2d.globalAlpha = 0.32;
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.arc(xOrigin, yOrigin, 15, 0, Math.PI * 2);
      c2d.stroke();

      c2d.fillStyle = cAccent;
      c2d.globalAlpha = 1;
      c2d.shadowColor = cAccent;
      c2d.shadowBlur = 16;
      c2d.beginPath();
      c2d.arc(xOrigin, yOrigin, 6.5, 0, Math.PI * 2);
      c2d.fill();
      c2d.shadowBlur = 0;

      c2d.font = mono;
      c2d.fillStyle = cInk;
      c2d.textAlign = 'center';
      c2d.fillText('ORIGIN', xOrigin, yOrigin + 28);
      c2d.restore();

      c2d.restore(); // end reveal clip

      // Synchronized Compressed Active-Time Ribbon along the bottom
      var ribY = h - ribbonH + 14;
      var ribLineY = ribY + 14;
      var tl = buildCompressedTimeline(intervals, padL, treeW, 90 * 60000);

      c2d.save();
      c2d.strokeStyle = cLine;
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(padL, ribY - 8);
      c2d.lineTo(w - padR, ribY - 8);
      c2d.stroke();

      // Active time segments
      tl.segments.forEach(function (sg) {
        c2d.strokeStyle = cLineStrong;
        c2d.lineWidth = 2;
        c2d.beginPath();
        c2d.moveTo(sg.x, ribLineY);
        c2d.lineTo(sg.x + sg.w, ribLineY);
        c2d.stroke();

        c2d.font = mono;
        c2d.fillStyle = cMuted;
        c2d.textAlign = 'left';
        c2d.fillText(fmtLocalHour(sg.s), sg.x, ribLineY + 17);
        c2d.textAlign = 'right';
        c2d.fillText(fmtLocalHour(sg.e), sg.x + sg.w, ribLineY + 17);
      });

      // Inactive compressed gap cuts (label sits cleanly ABOVE the line so hours below never collide)
      tl.breaks.forEach(function (br) {
        var mx = br.x + br.w * 0.5;
        drawSlashBreak(c2d, mx, ribLineY - 7, ribLineY + 12, cLineStrong);
        c2d.font = mono;
        drawCrispText(br.label, mx, ribLineY - 12, 'center', cMuted);
      });

      // Session duration micro-ticks on the ribbon
      tracks.forEach(function (t) {
        var sx = tl.xOf(new Date(t.startIso).getTime());
        var mod = modelMap[t.modelId];
        var col = paletteColor(ctx, mod ? mod.colorSlot : 'cyan');
        c2d.strokeStyle = col;
        c2d.globalAlpha = (!activeModel || activeModel === t.modelId) ? 0.72 : 0.14;
        c2d.lineWidth = 1.5;
        c2d.beginPath();
        c2d.moveTo(sx, ribLineY - 5);
        c2d.lineTo(sx, ribLineY + 5);
        c2d.stroke();
      });

      // Gold PR halo pins & cyan commit ticks on the ribbon
      c2d.globalAlpha = 1;
      milestones.forEach(function (m) {
        var mx = tl.xOf(new Date(m.ts).getTime());
        var isPr = m.type === 'pr';
        c2d.fillStyle = isPr ? cGold : cAccent;
        if (isPr) {
          c2d.strokeStyle = cGold;
          c2d.lineWidth = 1;
          c2d.beginPath();
          c2d.arc(mx, ribLineY, 7, 0, Math.PI * 2);
          c2d.stroke();
        }
        c2d.beginPath();
        c2d.arc(mx, ribLineY, isPr ? 3.2 : 2, 0, Math.PI * 2);
        c2d.fill();
        hitTargets.push({ kind: 'milestone', x: mx - 8, y: ribLineY - 10, w: 16, h: 20, data: m });
      });

      c2d.restore();
      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var hit = null;
      for (var i = hitTargets.length - 1; i >= 0; i--) {
        var t = hitTargets[i];
        if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) { hit = t; break; }
      }
      var nextHover = hit && hit.kind === 'track' ? hit.data.id : null;
      if (nextHover !== hoveredNodeId) { hoveredNodeId = nextHover; render(); }

      if (!hit) { hideTooltip(tooltipEl); return; }
      if (hit.kind === 'milestone') {
        var m = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, (m.type === 'pr' ? 'PR Merged ' : 'Commit ') + m.ref, [
          m.title || 'Sprint milestone',
          'By ' + m.author + ' · ' + fmtLocalTime(new Date(m.ts).getTime())
        ]);
      } else if (hit.kind === 'model') {
        var md = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, md.name, [
          'Share: ' + md.sharePct.toFixed(1) + '% of tokens',
          'Volume: ' + fmtCompact(md.tokens) + ' · ' + fmtUsd(md.equivalentUsd),
          'Sessions: ' + fmtInt(md.sessionCount)
        ]);
      } else {
        var tr = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, tr.displayLabel || tr.label, [
          'Model: ' + (hit.model ? hit.model.name : tr.modelId),
          'Tokens: ' + fmtCompact(tr.tokens) + ' · ' + fmtUsd(tr.equivalentUsd),
          'Actions: ' + fmtInt(tr.actionCount) + (tr.parentId ? ' · Subagent branch' : ' · Root session')
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () {
      if (hoveredNodeId !== null) { hoveredNodeId = null; render(); }
      hideTooltip(tooltipEl);
    });

    render();
    ctx.cleanup(function () { ro.disconnect(); });

    return {
      setModelFilter: function (modelId) { activeModel = modelId; render(); },
      setProgress: function (p) { scrollProgress = clamp(p, 0.16, 1); render(); }
    };
  }

  /* ========================================================================
   * Exhibit 3: 240-Slat Optical Unit Matrix (MicroSlats aesthetic, 100% real data)
   * ====================================================================== */

  function mountActionSlatMatrix(canvas, tooltipEl, ctx, categories, totalActions, onHoverCat) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    var COLS = 20, ROWS = 12, TOTAL_SLATS = COLS * ROWS;
    var catSum = categories.reduce(function (s, c) { return s + (c.val || 0); }, 0);
    var safeTotal = Math.max(1, catSum || totalActions);

    // Allocate exact proportional slats summing cleanly to 240 (largest remainder method)
    var exact = categories.map(function (c, i) {
      var raw = (c.val / safeTotal) * TOTAL_SLATS;
      return { idx: i, cat: c, floor: Math.floor(raw), rem: raw - Math.floor(raw) };
    });
    // Guarantee every non-zero category gets at least 1 slat before balancing remainder
    exact.forEach(function (e) { if (e.cat.val > 0 && e.floor === 0) { e.floor = 1; e.rem = -1; } });
    var sumFloor = exact.reduce(function (s, e) { return s + e.floor; }, 0);
    var leftover = TOTAL_SLATS - sumFloor;
    if (leftover > 0) {
      exact.slice().sort(function (a, b) { return b.rem - a.rem; }).forEach(function (e, i) {
        if (i < leftover) e.floor += 1;
      });
    } else if (leftover < 0) {
      exact.slice().sort(function (a, b) { return b.floor - a.floor; }).forEach(function (e) {
        if (leftover < 0 && e.floor > 1) { e.floor -= 1; leftover += 1; }
      });
    }

    var slats = [];
    exact.forEach(function (e) {
      for (var k = 0; k < e.floor && slats.length < TOTAL_SLATS; k++) {
        slats.push({ catIdx: e.idx, cat: e.cat, count: e.floor });
      }
    });
    while (slats.length < TOTAL_SLATS && exact.length) {
      var lastE = exact[exact.length - 1];
      slats.push({ catIdx: lastE.idx, cat: lastE.cat, count: lastE.floor });
    }

    var focusedCat = -1;
    var revealT = ctx.env.reducedMotion ? 1 : 0;

    function render() {
      if (!c2d) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padX = 8, padY = 8;
      var usableW = Math.max(40, w - padX * 2);
      var usableH = Math.max(40, h - padY * 2);
      var pitchX = usableW / COLS;
      var pitchY = usableH / ROWS;
      var slatW = clamp(pitchX * 0.42, 4, 11);
      var slatHBase = clamp(pitchY * 0.70, 10, 22);
      var ease = 1 - Math.pow(1 - revealT, 3);

      for (var i = 0; i < TOTAL_SLATS; i++) {
        var col = i % COLS;
        var row = Math.floor(i / COLS);
        var s = slats[i];
        var color = paletteColor(ctx, s.cat.colorSlot);
        var isFocus = focusedCat === -1 || focusedCat === s.catIdx;
        var isActiveFocus = focusedCat === s.catIdx;

        // Clean wave-free deterministic optical proportion (taller when focused)
        var hScale = isActiveFocus ? 1.16 : (isFocus ? 0.96 : 0.62);
        var sh = slatHBase * hScale * ease;
        var cx = padX + (col + 0.5) * pitchX;
        var cy = padY + (row + 0.5) * pitchY;

        c2d.fillStyle = color;
        c2d.globalAlpha = isActiveFocus ? 1 : (isFocus ? 0.82 : 0.14);
        if (isActiveFocus) {
          c2d.shadowColor = color;
          c2d.shadowBlur = 9;
        }
        c2d.beginPath();
        c2d.roundRect(cx - slatW * 0.5, cy - sh * 0.5, slatW, Math.max(3, sh), slatW * 0.5);
        c2d.fill();
        c2d.shadowBlur = 0;
      }

      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left - 8;
      var y = e.clientY - r.top - 8;
      var col = Math.floor((x / Math.max(1, r.width - 16)) * COLS);
      var row = Math.floor((y / Math.max(1, r.height - 16)) * ROWS);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) {
        if (focusedCat !== -1) { focusedCat = -1; render(); if (onHoverCat) onHoverCat(-1); }
        hideTooltip(tooltipEl);
        return;
      }
      var idx = row * COLS + col;
      var s = slats[idx];
      if (!s) return;
      if (focusedCat !== s.catIdx) {
        focusedCat = s.catIdx;
        render();
        if (onHoverCat) onHoverCat(focusedCat);
      }
      var pct = ((s.cat.val / safeTotal) * 100).toFixed(1) + '%';
      showTooltip(tooltipEl, e.clientX, e.clientY, s.cat.label, [
        'Operations: ' + fmtInt(s.cat.val) + ' (' + pct + ')',
        'Matrix footprint: ' + s.count + ' of ' + TOTAL_SLATS + ' slats',
        '1 slat ≈ ' + (safeTotal / TOTAL_SLATS).toFixed(1) + ' ops'
      ]);
    });

    ctx.on(canvas, 'pointerleave', function () {
      focusedCat = -1;
      render();
      if (onHoverCat) onHoverCat(-1);
      hideTooltip(tooltipEl);
    });

    if (revealT < 1) {
      var stop = ctx.frame(function (rawDt) {
        var dt = clamp(rawDt, 0.008, 0.05);
        revealT = Math.min(1, revealT + dt / 0.5);
        render();
        if (revealT >= 1) stop();
      });
    } else {
      render();
    }
    ctx.cleanup(function () { ro.disconnect(); });

    return {
      setFocus: function (catIdx) { focusedCat = catIdx; render(); }
    };
  }

  /* ========================================================================
   * Exhibit 4 Beat A: Hairline Architectural Commit Skyline + Net Contour
   * ====================================================================== */

  function mountCommitSkyline(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);
    var series = data.codebase.churnSeries || [];
    var hoverIdx = -1;

    function render() {
      if (!c2d || !series.length) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padL = 54, padR = 64, padT = 28, padB = 34;
      var plotW = Math.max(80, w - padL - padR);
      var plotH = Math.max(80, h - padT - padB);
      var datumY = padT + plotH * 0.78;
      var upH = datumY - padT;
      var dnH = padT + plotH - datumY;

      var deltas = series.map(function (s, i) {
        var prevA = i > 0 ? series[i - 1].cumAdded : 0;
        var prevD = i > 0 ? series[i - 1].cumDeleted : 0;
        return {
          sha: s.sha,
          message: s.message,
          added: Math.max(0, s.cumAdded - prevA),
          deleted: Math.max(0, s.cumDeleted - prevD),
          netLines: s.netLines
        };
      });

      var maxAddPow = Math.max(1, Math.max.apply(null, deltas.map(function (d) { return Math.pow(d.added, 0.45); })));
      var maxDelPow = Math.max(1, Math.max.apply(null, deltas.map(function (d) { return Math.pow(d.deleted, 0.45); })));
      var maxNet = Math.max(1, Math.max.apply(null, deltas.map(function (d) { return d.netLines; })));

      var cAccent = ctx.token('--st-accent') || '#7ce8f2';
      var cTeal = ctx.token('--st-teal') || '#4ad4a0';
      var cCoral = ctx.token('--st-coral') || '#ee7478';
      var cInk = ctx.token('--st-ink') || '#f2f7f9';
      var cLine = ctx.token('--st-line') || 'rgba(190,232,240,0.14)';
      var cLineStrong = ctx.token('--st-line-strong') || 'rgba(190,232,240,0.3)';
      var cMuted = ctx.token('--st-ink-3') || '#6f8a96';
      var mono = '10px ' + (ctx.token('--font-mono') || 'monospace');

      // Subtle architectural elevation hairlines
      c2d.font = mono;
      [0.25, 0.5, 0.75, 1].forEach(function (f) {
        var y = datumY - f * upH;
        c2d.strokeStyle = cLine;
        c2d.lineWidth = 1;
        c2d.beginPath(); c2d.moveTo(padL, y); c2d.lineTo(w - padR, y); c2d.stroke();
      });

      // Datum baseline
      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1;
      c2d.beginPath(); c2d.moveTo(padL, datumY); c2d.lineTo(w - padR, datumY); c2d.stroke();

      c2d.fillStyle = cMuted;
      c2d.textAlign = 'right';
      c2d.fillText('+ADD', padL - 10, padT + 8);
      c2d.fillText('0', padL - 10, datumY + 3);
      c2d.fillText('-DEL', padL - 10, padT + plotH);
      c2d.textAlign = 'left';
      c2d.fillText(fmtInt(maxNet), w - padR + 10, padT + 8);
      c2d.fillText('NET', w - padR + 10, padT + 20);

      var slotW = plotW / Math.max(1, deltas.length);
      var netPts = deltas.map(function (d, i) {
        return {
          x: padL + (i + 0.5) * slotW,
          y: datumY - (d.netLines / maxNet) * upH * 0.94
        };
      });

      // Whisper-subtle translucent contour wash under Net Surviving curve
      c2d.save();
      var grad = c2d.createLinearGradient(0, padT, 0, datumY);
      grad.addColorStop(0, cAccent);
      grad.addColorStop(1, 'transparent');
      c2d.globalAlpha = 0.14;
      c2d.fillStyle = grad;
      c2d.beginPath();
      c2d.moveTo(netPts[0].x, datumY);
      c2d.lineTo(netPts[0].x, netPts[0].y);
      for (var k = 0; k < netPts.length - 1; k++) {
        var p0 = netPts[k], p1 = netPts[k + 1];
        var mx = (p0.x + p1.x) * 0.5;
        c2d.bezierCurveTo(mx, p0.y, mx, p1.y, p1.x, p1.y);
      }
      c2d.lineTo(netPts[netPts.length - 1].x, datumY);
      c2d.closePath();
      c2d.fill();
      c2d.restore();

      // Hairline architectural stems (+added upward, -deleted downward)
      deltas.forEach(function (d, i) {
        var cx = netPts[i].x;
        var aH = (Math.pow(d.added, 0.45) / maxAddPow) * upH * 0.84;
        var dH = (Math.pow(d.deleted, 0.45) / maxDelPow) * dnH * 0.84;
        var isHover = i === hoverIdx;

        // Vertical crosshair on hover
        if (isHover) {
          c2d.strokeStyle = cLineStrong;
          c2d.lineWidth = 1;
          c2d.beginPath();
          c2d.moveTo(cx, padT);
          c2d.lineTo(cx, padT + plotH);
          c2d.stroke();
        }

        // Upward +added stem + luminous tip node
        c2d.save();
        c2d.strokeStyle = cTeal;
        c2d.globalAlpha = isHover ? 1 : 0.72;
        c2d.lineWidth = isHover ? 2.2 : 1.5;
        c2d.beginPath();
        c2d.moveTo(cx, datumY);
        c2d.lineTo(cx, datumY - aH);
        c2d.stroke();

        var rNode = clamp(2.5 + (Math.pow(d.added, 0.45) / maxAddPow) * 3.5, 2.5, 6);
        c2d.fillStyle = isHover ? cInk : cTeal;
        if (isHover) { c2d.shadowColor = cTeal; c2d.shadowBlur = 10; }
        c2d.beginPath();
        c2d.arc(cx, datumY - aH, isHover ? rNode + 1.5 : rNode, 0, Math.PI * 2);
        c2d.fill();
        c2d.shadowBlur = 0;

        // Downward -deleted hairline stem
        if (d.deleted > 0) {
          c2d.strokeStyle = cCoral;
          c2d.globalAlpha = isHover ? 1 : 0.75;
          c2d.lineWidth = isHover ? 2 : 1.4;
          c2d.beginPath();
          c2d.moveTo(cx, datumY);
          c2d.lineTo(cx, datumY + Math.max(4, dH));
          c2d.stroke();

          c2d.fillStyle = cCoral;
          c2d.beginPath();
          c2d.arc(cx, datumY + Math.max(4, dH), isHover ? 3.2 : 2, 0, Math.PI * 2);
          c2d.fill();
        }
        c2d.restore();

        // Commit short-hash ticks (spaced cleanly)
        var step = deltas.length > 14 ? 3 : 2;
        if (i === 0 || i === deltas.length - 1 || i % step === 0 || isHover) {
          c2d.fillStyle = isHover ? cInk : cMuted;
          c2d.textAlign = 'center';
          c2d.fillText(d.sha.slice(0, 6), cx, padT + plotH + 16);
        }
      });

      // Fuji-style smooth cumulative Net Surviving curve
      c2d.save();
      c2d.strokeStyle = cAccent;
      c2d.lineWidth = 1.85;
      c2d.beginPath();
      c2d.moveTo(netPts[0].x, netPts[0].y);
      for (var m = 0; m < netPts.length - 1; m++) {
        var q0 = netPts[m], q1 = netPts[m + 1];
        var qx = (q0.x + q1.x) * 0.5;
        c2d.bezierCurveTo(qx, q0.y, qx, q1.y, q1.x, q1.y);
      }
      c2d.stroke();

      netPts.forEach(function (pt, i) {
        var isH = i === hoverIdx;
        c2d.fillStyle = isH ? cInk : cAccent;
        c2d.beginPath();
        c2d.arc(pt.x, pt.y, isH ? 4.5 : 2.3, 0, Math.PI * 2);
        c2d.fill();
      });
      c2d.restore();

      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var u = clamp((e.clientX - r.left - 54) / Math.max(1, r.width - 118), 0, 0.999);
      hoverIdx = Math.floor(u * series.length);
      render();
      var s = series[hoverIdx];
      var prev = hoverIdx > 0 ? series[hoverIdx - 1] : { cumAdded: 0, cumDeleted: 0 };
      if (s) {
        var lines = [
          'Added: +' + fmtInt(s.cumAdded - prev.cumAdded),
          'Deleted: -' + fmtInt(s.cumDeleted - prev.cumDeleted),
          'Net Surviving: ' + fmtInt(s.netLines) + ' lines'
        ];
        if (s.message) lines.unshift(s.message);
        showTooltip(tooltipEl, e.clientX, e.clientY, 'Commit ' + s.sha, lines);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hoverIdx = -1; render(); hideTooltip(tooltipEl); });

    render();
    ctx.cleanup(function () { ro.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 4 Beat B: Proportional Directory Strata Beam + Edit-Heat File Ledger
   * ====================================================================== */

  function mountDirectoryBlueprint(beamEl, filtersEl, ledgerEl, tooltipEl, ctx, data, playClick) {
    var rootTree = data.codebase.tree;
    var hideVendor = true;
    var activeDir = null;
    var sortBy = 'lines'; // 'lines' | 'edits'

    function collectLeaves(node, out) {
      if (!node.children || !node.children.length) { out.push(node); return; }
      node.children.forEach(function (c) {
        if (hideVendor && (c.name === 'vendor' || String(c.path).indexOf('vendor/') === 0)) return;
        collectLeaves(c, out);
      });
    }

    function topDirOf(path) {
      var parts = String(path || '').split('/');
      return parts.length > 1 ? (parts[0] + '/') : 'root';
    }

    var dirColors = ['cyan', 'teal', 'gold', 'slate', 'silver', 'coral'];

    function render() {
      var leaves = [];
      collectLeaves(rootTree, leaves);

      // Roll up top-level directory strata
      var dirMap = {};
      leaves.forEach(function (f) {
        var d = topDirOf(f.path);
        if (!dirMap[d]) dirMap[d] = { name: d, lines: 0, files: 0, edits: 0 };
        dirMap[d].lines += f.lines || 0;
        dirMap[d].files += 1;
        dirMap[d].edits += f.edits || 0;
      });
      var dirs = Object.keys(dirMap).map(function (k) { return dirMap[k]; })
        .sort(function (a, b) { return b.lines - a.lines; });
      var totalLines = Math.max(1, dirs.reduce(function (s, d) { return s + d.lines; }, 0));

      if (activeDir && !dirMap[activeDir]) activeDir = null;

      // Render filter chips
      filtersEl.innerHTML = '';
      var allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'st-ink-btn' + (!activeDir ? ' is-active' : '');
      allBtn.textContent = 'All (' + leaves.length + ')';
      allBtn.addEventListener('click', function () {
        activeDir = null;
        if (playClick) playClick();
        render();
      });
      filtersEl.appendChild(allBtn);

      dirs.forEach(function (d) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'st-ink-btn' + (activeDir === d.name ? ' is-active' : '');
        b.textContent = d.name + ' · ' + Math.round((d.lines / totalLines) * 100) + '%';
        b.addEventListener('click', function () {
          activeDir = activeDir === d.name ? null : d.name;
          if (playClick) playClick();
          render();
        });
        filtersEl.appendChild(b);
      });

      // Render proportional Directory Strata Beam
      beamEl.innerHTML = '';
      dirs.forEach(function (d, idx) {
        var pct = (d.lines / totalLines) * 100;
        var seg = document.createElement('button');
        seg.type = 'button';
        seg.className = 'st-strata-seg st-strata-seg--' + dirColors[idx % dirColors.length] +
          (activeDir === d.name ? ' is-selected' : '') +
          (activeDir && activeDir !== d.name ? ' is-dimmed' : '');
        seg.style.flex = String(Math.max(1, d.lines));
        if (pct >= 8) {
          seg.innerHTML = '<span class="st-strata-label"></span><span>' + Math.round(pct) + '%</span>';
          seg.children[0].textContent = d.name;
        }
        seg.addEventListener('mouseenter', function (e) {
          showTooltip(tooltipEl, e.clientX, e.clientY, d.name, [
            'Surviving lines: ' + fmtInt(d.lines) + ' (' + pct.toFixed(1) + '%)',
            'Files: ' + fmtInt(d.files) + ' · Total edits: ' + fmtInt(d.edits)
          ]);
        });
        seg.addEventListener('mouseleave', function () { hideTooltip(tooltipEl); });
        seg.addEventListener('click', function () {
          activeDir = activeDir === d.name ? null : d.name;
          if (playClick) playClick();
          render();
        });
        beamEl.appendChild(seg);
      });

      // Render crisp Architectural File Ledger
      var filtered = activeDir ? leaves.filter(function (f) { return topDirOf(f.path) === activeDir; }) : leaves.slice();
      filtered.sort(function (a, b) {
        if (sortBy === 'edits') return (b.edits - a.edits) || (b.lines - a.lines);
        return (b.lines - a.lines) || (b.edits - a.edits);
      });

      var maxFileLines = Math.max(1, filtered.reduce(function (m, f) { return Math.max(m, f.lines || 0); }, 1));
      var maxFileEdits = Math.max(1, filtered.reduce(function (m, f) { return Math.max(m, f.edits || 0); }, 1));

      ledgerEl.innerHTML = '';
      filtered.slice(0, 28).forEach(function (f) {
        var row = document.createElement('div');
        row.className = 'st-file-row';
        var parts = String(f.path || f.name).split('/');
        var fname = parts.pop();
        var dirPrefix = parts.length ? (parts.join('/') + '/') : '';
        var scalePct = Math.max(2, Math.round(((f.lines || 0) / maxFileLines) * 100));
        var pipCount = Math.min(8, Math.max(1, f.edits || 1));
        var isHot = (f.edits || 0) >= Math.max(4, maxFileEdits * 0.55);

        var pipsHtml = '';
        for (var p = 0; p < pipCount; p++) {
          pipsHtml += '<i class="st-pip' + (isHot ? ' st-pip--hot' : '') + '"></i>';
        }

        row.innerHTML =
          '<span class="st-file-path"><span class="st-file-dir"></span><span class="st-file-base"></span></span>' +
          '<div class="st-file-scale"><div class="st-file-scale-fill" style="width:' + scalePct + '%"></div></div>' +
          '<span class="st-file-lines">' + fmtInt(f.lines) + ' ln</span>' +
          '<span class="st-heat-pips">' + pipsHtml + '<span>' + fmtInt(f.edits) + '×</span></span>';
        row.querySelector('.st-file-dir').textContent = dirPrefix;
        row.querySelector('.st-file-base').textContent = fname;
        ledgerEl.appendChild(row);
      });
    }

    render();

    return {
      toggleVendor: function () { hideVendor = !hideVendor; render(); return hideVendor; },
      toggleSort: function () { sortBy = sortBy === 'lines' ? 'edits' : 'lines'; render(); return sortBy; }
    };
  }

  window.__NOEL_ST_CHARTS = {
    mountSwarmMatrixChart: mountSwarmMatrixChart,
    mountBrainMap: mountBrainMap,
    mountActionSlatMatrix: mountActionSlatMatrix,
    mountCommitSkyline: mountCommitSkyline,
    mountDirectoryBlueprint: mountDirectoryBlueprint
  };
})();
