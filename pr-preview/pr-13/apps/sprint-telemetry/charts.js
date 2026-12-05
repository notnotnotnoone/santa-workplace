/*
 * apps/sprint-telemetry/charts.js
 * Precision static Canvas 2D & DOM data visualizations (zero fake motion wobble).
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
    el.style.left = Math.min(vw - 295, Math.max(12, x + 14)) + 'px';
    el.style.top = Math.min(vh - 130, Math.max(12, y - 16)) + 'px';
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

  function modelColor(ctx, slot) {
    var map = {
      cyan: ctx.token('--st-accent') || '#8fd8e2',
      teal: ctx.token('--st-teal') || '#4cc38a',
      gold: ctx.token('--st-gold') || '#e6c47a',
      coral: ctx.token('--st-coral') || '#e56b6f',
      slate: ctx.token('--st-slate') || '#7e97b8',
      silver: ctx.token('--st-silver') || '#c2cad8'
    };
    return map[slot] || map.cyan;
  }

  /* ------------------------------------------------------------------------
   * Shared Compressed Timeline Utility: collapses inactive gaps > 90 mins
   * ---------------------------------------------------------------------- */
  function buildCompressedTimeline(intervals, plotLeft, plotWidth, minGapMs) {
    minGapMs = minGapMs || (90 * 60000);
    if (!intervals.length) {
      return {
        xOf: function () { return plotLeft; },
        breaks: []
      };
    }
    var sorted = intervals.slice().sort(function (a, b) { return a[0] - b[0]; });
    var merged = [sorted[0].slice()];
    for (var i = 1; i < sorted.length; i++) {
      var prev = merged[merged.length - 1];
      if (sorted[i][0] <= prev[1] + minGapMs) {
        prev[1] = Math.max(prev[1], sorted[i][1]);
      } else {
        merged.push(sorted[i].slice());
      }
    }

    var gapCount = Math.max(0, merged.length - 1);
    var breakPx = gapCount > 0 ? Math.min(116, Math.max(72, plotWidth * 0.14 / gapCount)) : 0;
    var activePx = Math.max(40, plotWidth - gapCount * breakPx);
    var totalActiveMs = merged.reduce(function (s, seg) { return s + Math.max(60000, seg[1] - seg[0]); }, 0);

    var segments = [];
    var breaks = [];
    var curX = plotLeft;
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
          label: 'Inactive ' + fmtLocalTime(seg[1]) + '–' + fmtLocalTime(nextS)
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
   * Exhibit 1: Static Sprint Swarm Activity Chart (Agents + Tokens, zero wobble)
   * ====================================================================== */

  function mountSwarmOverviewChart(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    // Group cadence into clean active hours & collapse >90m inactive gaps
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

      var padL = 44, padR = 44, padT = 24, padB = 34;
      var plotW = Math.max(60, w - padL - padR);
      var plotH = Math.max(60, h - padT - padB);
      var baseY = padT + plotH;

      var cLine = ctx.token('--st-line') || '#1d212e';
      var cLineStrong = ctx.token('--st-line-strong') || '#2c3345';
      var cMuted = ctx.token('--st-ink-3') || '#7a8296';
      var cInk = ctx.token('--st-ink') || '#eef0f5';
      var cAccent = ctx.token('--st-accent') || '#8fd8e2';
      var cSlate = ctx.token('--st-slate') || '#7e97b8';
      var cCard = ctx.token('--st-card') || '#11141c';

      // Horizontal 8% hairlines
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      for (var g = 0; g <= 3; g++) {
        var gy = padT + (g / 3) * plotH;
        c2d.strokeStyle = g === 3 ? cLineStrong : cLine;
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.moveTo(padL, gy);
        c2d.lineTo(w - padR, gy);
        c2d.stroke();
        if (g < 3) {
          c2d.fillStyle = cMuted;
          c2d.textAlign = 'right';
          c2d.fillText(String(Math.round(maxAg * (1 - g / 3))), padL - 8, gy + 3);
        }
      }

      // Compute compressed x slots with break dividers where gap > 90m
      var items = [];
      var gaps = [];
      for (var i = 0; i < activePts.length; i++) {
        var ms = new Date(activePts[i].ts).getTime();
        if (i > 0) {
          var prevMs = new Date(activePts[i - 1].ts).getTime();
          if (ms - prevMs > 90 * 60000) {
            gaps.push({ afterIdx: i - 1, prevMs: prevMs, nextMs: ms });
          }
        }
        items.push({ pt: activePts[i], ms: ms });
      }

      var gapW = gaps.length ? Math.min(96, Math.max(64, plotW * 0.14 / gaps.length)) : 0;
      var colAreaW = Math.max(40, plotW - gaps.length * gapW);
      var colSlotW = colAreaW / items.length;
      var barW = clamp(colSlotW * 0.56, 8, 36);

      var curX = padL;
      var coords = [];
      var gapBoxes = [];
      for (var j = 0; j < items.length; j++) {
        var cx = curX + colSlotW * 0.5;
        coords.push(cx);
        curX += colSlotW;
        var gMatch = gaps.find(function (gp) { return gp.afterIdx === j; });
        if (gMatch) {
          gapBoxes.push({ x: curX, w: gapW, label: 'Inactive ' + fmtLocalHour(gMatch.prevMs) + '–' + fmtLocalHour(gMatch.nextMs) });
          curX += gapW;
        }
      }

      // Draw inactive break markers
      gapBoxes.forEach(function (gb) {
        c2d.save();
        c2d.fillStyle = cCard;
        c2d.fillRect(gb.x + 2, padT, gb.w - 4, plotH);
        c2d.strokeStyle = cLineStrong;
        c2d.setLineDash([3, 3]);
        c2d.beginPath();
        c2d.moveTo(gb.x + gb.w * 0.5, padT);
        c2d.lineTo(gb.x + gb.w * 0.5, baseY);
        c2d.stroke();
        c2d.setLineDash([]);
        c2d.fillStyle = cMuted;
        c2d.textAlign = 'center';
        c2d.fillText(gb.label, gb.x + gb.w * 0.5, padT + 14);
        c2d.restore();
      });

      // Draw static bars for Parallel Agents
      hitCols = [];
      var ease = 1 - Math.pow(1 - revealT, 3);
      coords.forEach(function (cx, idx) {
        var pt = items[idx].pt;
        var agH = ((pt.activeAgents || 0) / maxAg) * plotH * 0.85 * ease;
        var isPeak = pt.activeAgents === maxAg;
        var isHover = idx === hoverIdx;
        c2d.fillStyle = isPeak || isHover ? cAccent : cSlate;
        c2d.globalAlpha = isHover ? 1 : isPeak ? 0.92 : 0.48;
        c2d.beginPath();
        c2d.roundRect(cx - barW * 0.5, baseY - agH, barW, Math.max(2, agH), [3, 3, 0, 0]);
        c2d.fill();
        c2d.globalAlpha = 1;

        hitCols.push({ x: cx - colSlotW * 0.5, w: colSlotW, idx: idx, cx: cx });

        // Hour label
        if (items.length <= 14 || idx % 2 === 0) {
          c2d.fillStyle = isHover ? cInk : cMuted;
          c2d.textAlign = 'center';
          c2d.fillText(fmtLocalHour(items[idx].ms), cx, baseY + 18);
        }
      });

      // Draw crisp Token Volume polyline across active segments (broken across inactive gaps)
      c2d.strokeStyle = cInk;
      c2d.lineWidth = 1.75;
      c2d.beginPath();
      var started = false;
      coords.forEach(function (cx, idx) {
        var pt = items[idx].pt;
        var ty = baseY - ((pt.tokens || 0) / maxTok) * plotH * 0.92 * ease;
        var brokeBefore = idx > 0 && gaps.some(function (gp) { return gp.afterIdx === idx - 1; });
        if (!started || brokeBefore) { c2d.moveTo(cx, ty); started = true; }
        else c2d.lineTo(cx, ty);
      });
      c2d.stroke();

      // Data dots on Token curve
      coords.forEach(function (cx, idx) {
        var pt = items[idx].pt;
        var ty = baseY - ((pt.tokens || 0) / maxTok) * plotH * 0.92 * ease;
        c2d.fillStyle = idx === hoverIdx ? cAccent : cInk;
        c2d.beginPath();
        c2d.arc(cx, ty, idx === hoverIdx ? 4.5 : 2.5, 0, Math.PI * 2);
        c2d.fill();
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
        'Tokens: ' + fmtCompact(pt.tokens),
        'Actions: ' + fmtInt(pt.actions) + ' · Commits: ' + fmtInt(pt.commits)
      ]);
    });
    ctx.on(canvas, 'pointerleave', function () { hoverIdx = -1; render(); hideTooltip(tooltipEl); });

    if (revealT < 1) {
      var stop = ctx.frame(function (dt) {
        revealT = Math.min(1, revealT + dt / 0.45);
        render();
        if (revealT >= 1) stop();
      });
    } else {
      render();
    }
    ctx.cleanup(function () { ro.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 2: Parallel Hive Mind Branching Brain Map (1 Root -> Branches)
   * ====================================================================== */

  function mountHiveMindTree(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    var tracks = (data.swarm.tracks || []).slice().sort(function (a, b) {
      return new Date(a.startIso) - new Date(b.startIso);
    });
    var milestones = data.swarm.milestones || [];
    var modelMap = {};
    (data.swarm.models || []).forEach(function (m) { modelMap[m.id] = m; });

    // Build active intervals for compressed timeline
    var intervals = tracks.map(function (t) {
      var s = new Date(t.startIso).getTime();
      var e = Math.max(s + 180000, new Date(t.endIso).getTime());
      return [s, e];
    });
    if (!intervals.length) {
      var now = Date.now();
      intervals = [[now - 3600000, now]];
    }

    // Build parent -> child hierarchy & symmetric vertical spine slots (brain-map layout)
    var byId = {};
    tracks.forEach(function (t) {
      byId[t.id] = {
        track: t,
        startMs: new Date(t.startIso).getTime(),
        endMs: Math.max(new Date(t.startIso).getTime() + 180000, new Date(t.endIso).getTime()),
        children: [],
        yNorm: 0.5
      };
    });

    var roots = [];
    tracks.forEach(function (t) {
      var node = byId[t.id];
      if (t.parentId && byId[t.parentId]) byId[t.parentId].children.push(node);
      else roots.push(node);
    });

    // Assign ordered leaf slots symmetrically so branches fan out without ever crossing/cramming
    var flatList = [];
    function collect(node, depth) {
      node.depth = depth;
      flatList.push(node);
      node.children.forEach(function (ch) { collect(ch, depth + 1); });
    }
    roots.forEach(function (r) { collect(r, 0); });

    // Alternate above/below center spine for clean brain-map fan-out
    var ordered = [];
    flatList.forEach(function (n, idx) {
      if (idx % 2 === 0) ordered.push(n);
      else ordered.unshift(n);
    });
    ordered.forEach(function (n, idx) {
      n.yNorm = ordered.length === 1 ? 0.5 : (0.12 + (idx / (ordered.length - 1)) * 0.76);
    });

    var activeModel = null, scrollProgress = 1, hitTargets = [];

    function render() {
      if (!c2d) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padL = 78, padR = 28, padT = 38, padB = 34;
      var plotW = Math.max(80, w - padL - padR);
      var plotH = Math.max(80, h - padT - padB);
      var spineY = padT + plotH * 0.5;
      var rootX = 28;

      var tl = buildCompressedTimeline(intervals, padL, plotW, 90 * 60000);
      var cLine = ctx.token('--st-line') || '#1d212e';
      var cLineStrong = ctx.token('--st-line-strong') || '#2c3345';
      var cMuted = ctx.token('--st-ink-3') || '#7a8296';
      var cInk = ctx.token('--st-ink') || '#eef0f5';
      var cAccent = ctx.token('--st-accent') || '#8fd8e2';
      var cGold = ctx.token('--st-gold') || '#e6c47a';
      var cCard = ctx.token('--st-card') || '#11141c';

      // Draw compressed inactive gap bands
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      tl.breaks.forEach(function (br) {
        c2d.fillStyle = cCard;
        c2d.fillRect(br.x + 2, padT, br.w - 4, plotH);
        c2d.strokeStyle = cLineStrong;
        c2d.setLineDash([4, 4]);
        c2d.beginPath();
        c2d.moveTo(br.x + br.w * 0.5, padT);
        c2d.lineTo(br.x + br.w * 0.5, padT + plotH);
        c2d.stroke();
        c2d.setLineDash([]);
        c2d.fillStyle = cMuted;
        c2d.textAlign = 'center';
        c2d.fillText(br.label, br.x + br.w * 0.5, padT + 14);
      });

      // Active segment start/end time labels
      tl.segments.forEach(function (sg) {
        c2d.fillStyle = cMuted;
        c2d.textAlign = 'left';
        c2d.fillText(fmtLocalHour(sg.s), sg.x, padT + plotH + 18);
        c2d.textAlign = 'right';
        c2d.fillText(fmtLocalHour(sg.e), sg.x + sg.w, padT + plotH + 18);
      });

      // Clip horizontal growth to scrollProgress (from rootX -> w - padR)
      var revealX = rootX + clamp(scrollProgress, 0.08, 1) * (w - padR - rootX);
      c2d.save();
      c2d.beginPath();
      c2d.rect(0, 0, revealX, h);
      c2d.clip();

      // Central spine line from origin node
      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1.5;
      c2d.beginPath();
      c2d.moveTo(rootX, spineY);
      c2d.lineTo(w - padR, spineY);
      c2d.stroke();

      hitTargets = [];

      // Draw each branch curving out of root (or its parent branch)
      flatList.forEach(function (node) {
        var tr = node.track;
        var mod = modelMap[tr.modelId];
        var col = modelColor(ctx, mod ? mod.colorSlot : 'cyan');
        var isMatch = !activeModel || tr.modelId === activeModel;
        var alpha = isMatch ? 0.92 : 0.14;

        var startX = tl.xOf(node.startMs);
        var endX = Math.max(startX + 14, tl.xOf(node.endMs));
        var y = padT + node.yNorm * plotH;

        var parentNode = tr.parentId && byId[tr.parentId];
        var originX = parentNode ? clamp(startX - 28, rootX, startX) : rootX;
        var originY = parentNode ? (padT + parentNode.yNorm * plotH) : spineY;

        // Smooth Bezier branch from origin to session start
        c2d.globalAlpha = isMatch ? 0.65 : 0.09;
        c2d.strokeStyle = col;
        c2d.lineWidth = parentNode ? 1.4 : 1.8;
        c2d.beginPath();
        c2d.moveTo(originX, originY);
        var cpX = originX + (startX - originX) * 0.55;
        c2d.bezierCurveTo(cpX, originY, cpX, y, startX, y);
        c2d.stroke();

        // Session active span
        c2d.globalAlpha = alpha;
        c2d.lineWidth = 2.6;
        c2d.beginPath();
        c2d.moveTo(startX, y);
        c2d.lineTo(endX, y);
        c2d.stroke();

        // Start & leaf nodes
        c2d.fillStyle = col;
        c2d.beginPath();
        c2d.arc(startX, y, 3.2, 0, Math.PI * 2);
        c2d.arc(endX, y, 3.8, 0, Math.PI * 2);
        c2d.fill();

        // Short branch label at leaf end
        if (isMatch && endX - startX > 36) {
          c2d.fillStyle = cInk;
          c2d.globalAlpha = 0.82;
          c2d.textAlign = 'left';
          var shortLbl = tr.label.length > 22 ? tr.label.slice(0, 21) + '…' : tr.label;
          var lblX = Math.min(w - padR - 120, endX + 8);
          if (endX + 125 < w - padR) c2d.fillText(shortLbl, lblX, y + 3);
        }

        hitTargets.push({ kind: 'track', x: startX - 6, y: y - 9, w: (endX - startX) + 12, h: 18, data: tr, model: mod });
      });

      // Milestones (commits & PRs along top axis)
      c2d.globalAlpha = 1;
      milestones.forEach(function (m) {
        var mx = tl.xOf(new Date(m.ts).getTime());
        var isPr = m.type === 'pr';
        var my = isPr ? 16 : 24;
        c2d.strokeStyle = isPr ? cGold : cLineStrong;
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.moveTo(mx, my + 4);
        c2d.lineTo(mx, padT);
        c2d.stroke();

        c2d.fillStyle = isPr ? cGold : cAccent;
        c2d.beginPath();
        c2d.arc(mx, my, isPr ? 4 : 2.6, 0, Math.PI * 2);
        c2d.fill();
        hitTargets.push({ kind: 'milestone', x: mx - 7, y: my - 7, w: 14, h: 14, data: m });
      });

      // Origin Root Node (the single source of the Hive Mind)
      c2d.fillStyle = cAccent;
      c2d.beginPath();
      c2d.arc(rootX, spineY, 6, 0, Math.PI * 2);
      c2d.fill();
      c2d.fillStyle = cInk;
      c2d.textAlign = 'center';
      c2d.fillText('Origin', rootX, spineY + 18);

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
      if (!hit) { hideTooltip(tooltipEl); return; }
      if (hit.kind === 'milestone') {
        var m = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, (m.type === 'pr' ? 'PR Merged ' : 'Commit ') + m.ref, [
          m.title, 'By ' + m.author + ' · ' + fmtLocalTime(new Date(m.ts).getTime())
        ]);
      } else {
        var tr = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, tr.label, [
          'Model: ' + (hit.model ? hit.model.name : tr.modelId),
          'Tokens: ' + fmtCompact(tr.tokens) + ' · ' + fmtUsd(tr.equivalentUsd),
          'Actions: ' + fmtInt(tr.actionCount) + (tr.parentId ? ' · Subagent branch' : ' · Root session')
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hideTooltip(tooltipEl); });

    render();
    ctx.cleanup(function () { ro.disconnect(); });

    return {
      setModelFilter: function (modelId) { activeModel = modelId; render(); },
      setProgress: function (p) { scrollProgress = clamp(p, 0.12, 1); render(); }
    };
  }

  /* ========================================================================
   * Exhibit 4 Beat A: Commit Waterfall (+added / -deleted bars + Net step line)
   * ====================================================================== */

  function mountCommitWaterfall(canvas, tooltipEl, ctx, data) {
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

      var padL = 56, padR = 56, padT = 26, padB = 30;
      var plotW = Math.max(60, w - padL - padR);
      var plotH = Math.max(60, h - padT - padB);
      var zeroY = padT + plotH * 0.72;

      // Compute per-commit deltas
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

      var maxDelta = Math.max(1, Math.max.apply(null, deltas.map(function (d) { return Math.max(d.added, d.deleted); })));
      var maxNet = Math.max(1, Math.max.apply(null, deltas.map(function (d) { return d.netLines; })));
      var upH = zeroY - padT;
      var dnH = padT + plotH - zeroY;

      var cAdd = ctx.token('--st-teal') || '#4cc38a';
      var cDel = ctx.token('--st-coral') || '#e56b6f';
      var cInk = ctx.token('--st-ink') || '#eef0f5';
      var cAccent = ctx.token('--st-accent') || '#8fd8e2';
      var cLine = ctx.token('--st-line') || '#1d212e';
      var cLineStrong = ctx.token('--st-line-strong') || '#2c3345';
      var cMuted = ctx.token('--st-ink-3') || '#7a8296';

      // Baseline & gridlines
      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1;
      c2d.beginPath(); c2d.moveTo(padL, zeroY); c2d.lineTo(w - padR, zeroY); c2d.stroke();
      c2d.strokeStyle = cLine;
      c2d.beginPath(); c2d.moveTo(padL, padT); c2d.lineTo(w - padR, padT); c2d.stroke();

      c2d.fillStyle = cMuted;
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.textAlign = 'right';
      c2d.fillText('+' + fmtInt(maxDelta), padL - 8, padT + 8);
      c2d.fillText('0', padL - 8, zeroY + 3);
      c2d.textAlign = 'left';
      c2d.fillText(fmtInt(maxNet) + ' net', w - padR + 8, padT + 8);

      var slotW = plotW / deltas.length;
      var barW = clamp(slotW * 0.56, 6, 26);

      deltas.forEach(function (d, i) {
        var cx = padL + (i + 0.5) * slotW;
        var aH = (d.added / maxDelta) * upH * 0.92;
        var dH = (d.deleted / maxDelta) * dnH * 0.92;
        var isHover = i === hoverIdx;

        c2d.globalAlpha = isHover ? 1 : 0.72;
        c2d.fillStyle = cAdd;
        c2d.fillRect(cx - barW * 0.5, zeroY - aH, barW, Math.max(1, aH));
        if (d.deleted > 0) {
          c2d.fillStyle = cDel;
          c2d.fillRect(cx - barW * 0.5, zeroY, barW, Math.max(1, dH));
        }
        c2d.globalAlpha = 1;
      });

      // Net surviving step line
      c2d.strokeStyle = cAccent;
      c2d.lineWidth = 1.75;
      c2d.beginPath();
      deltas.forEach(function (d, i) {
        var cx = padL + (i + 0.5) * slotW;
        var ny = zeroY - (d.netLines / maxNet) * upH * 0.94;
        if (i === 0) c2d.moveTo(cx, ny);
        else c2d.lineTo(cx, ny);
      });
      c2d.stroke();

      deltas.forEach(function (d, i) {
        var cx = padL + (i + 0.5) * slotW;
        var ny = zeroY - (d.netLines / maxNet) * upH * 0.94;
        c2d.fillStyle = i === hoverIdx ? cInk : cAccent;
        c2d.beginPath();
        c2d.arc(cx, ny, i === hoverIdx ? 4.5 : 2.5, 0, Math.PI * 2);
        c2d.fill();
      });

      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var u = clamp((e.clientX - r.left - 56) / Math.max(1, r.width - 112), 0, 0.999);
      hoverIdx = Math.floor(u * series.length);
      render();
      var s = series[hoverIdx];
      var prev = hoverIdx > 0 ? series[hoverIdx - 1] : { cumAdded: 0, cumDeleted: 0 };
      if (s) {
        showTooltip(tooltipEl, e.clientX, e.clientY, 'Commit ' + s.sha, [
          'Added: +' + fmtInt(s.cumAdded - prev.cumAdded),
          'Deleted: -' + fmtInt(s.cumDeleted - prev.cumDeleted),
          'Net Surviving: ' + fmtInt(s.netLines) + ' lines'
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hoverIdx = -1; render(); hideTooltip(tooltipEl); });

    render();
    ctx.cleanup(function () { ro.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 4 Beat B: Monochromatic Ink Repo Treemap + Top Iterated Table
   * ====================================================================== */

  function squarify(items, x, y, w, h) {
    var total = items.reduce(function (s, it) { return s + it._val; }, 0);
    if (!total || w <= 0 || h <= 0) return [];
    var area = w * h;
    var scaled = items.slice().sort(function (a, b) { return b._val - a._val; }).map(function (it) {
      return { item: it, a: (it._val / total) * area };
    });
    var rects = [];

    function worstRatio(row, side) {
      if (!row.length) return Infinity;
      var s = 0, mx = 0, mn = Infinity;
      row.forEach(function (r) { s += r.a; if (r.a > mx) mx = r.a; if (r.a < mn) mn = r.a; });
      var s2 = s * s, w2 = side * side;
      return Math.max((w2 * mx) / s2, s2 / (w2 * mn));
    }

    function layoutRow(row, rx, ry, rw, rh, horiz) {
      var sum = row.reduce(function (s, r) { return s + r.a; }, 0), off = 0;
      if (horiz) {
        var rowH = sum / rw;
        row.forEach(function (r) { var cw = r.a / rowH; rects.push({ item: r.item, x: rx + off, y: ry, w: cw, h: rowH }); off += cw; });
        return { x: rx, y: ry + rowH, w: rw, h: rh - rowH };
      }
      var colW = sum / rh;
      row.forEach(function (r) { var ch = r.a / colW; rects.push({ item: r.item, x: rx, y: ry + off, w: colW, h: ch }); off += ch; });
      return { x: rx + colW, y: ry, w: rw - colW, h: rh };
    }

    var rem = scaled, box = { x: x, y: y, w: w, h: h };
    while (rem.length) {
      var horiz = box.w < box.h, side = Math.min(box.w, box.h), row = [rem[0]], idx = 1;
      while (idx < rem.length) {
        var nextRow = row.concat([rem[idx]]);
        if (worstRatio(nextRow, side) <= worstRatio(row, side)) { row = nextRow; idx++; } else break;
      }
      box = layoutRow(row, box.x, box.y, box.w, box.h, horiz);
      rem = rem.slice(idx);
    }
    return rects;
  }

  function mountRepoTreemap(container, breadcrumbEl, tableEl, tooltipEl, ctx, data, playClick) {
    var rootTree = data.codebase.tree;
    var currentPath = [];
    var hideVendor = true;

    function resolveNode() {
      var node = rootTree;
      currentPath.forEach(function (name) {
        var found = (node.children || []).find(function (c) { return c.name === name; });
        if (found) node = found;
      });
      return node;
    }

    function collectLeaves(node, out) {
      if (!node.children || !node.children.length) { out.push(node); return; }
      node.children.forEach(function (c) {
        if (hideVendor && (c.name === 'vendor' || String(c.path).indexOf('vendor/') === 0)) return;
        collectLeaves(c, out);
      });
    }

    function renderBreadcrumbs() {
      breadcrumbEl.innerHTML = '';
      var rootBtn = document.createElement('button');
      rootBtn.type = 'button'; rootBtn.className = 'st-crumb-btn'; rootBtn.textContent = 'repo/';
      rootBtn.addEventListener('click', function () { currentPath = []; if (playClick) playClick(); render(); });
      breadcrumbEl.appendChild(rootBtn);

      currentPath.forEach(function (seg, idx) {
        breadcrumbEl.appendChild(document.createTextNode('/'));
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'st-crumb-btn'; b.textContent = seg;
        b.addEventListener('click', function () {
          currentPath = currentPath.slice(0, idx + 1);
          if (playClick) playClick();
          render();
        });
        breadcrumbEl.appendChild(b);
      });
    }

    function render() {
      renderBreadcrumbs();
      var node = resolveNode();
      var children = (node.children || []).filter(function (c) {
        return !hideVendor || (c.name !== 'vendor' && c.path.indexOf('vendor/') !== 0);
      }).map(function (c) {
        return Object.assign({}, c, { _val: Math.max(15, c.lines || 15) });
      });

      // Populate Top Iterated Files table
      if (tableEl) {
        var leaves = [];
        collectLeaves(node, leaves);
        leaves.sort(function (a, b) { return (b.edits - a.edits) || (b.lines - a.lines); });
        tableEl.innerHTML = '<div class="st-tree-table-head">Top iterated files</div>';
        leaves.slice(0, 10).forEach(function (lf) {
          var row = document.createElement('div');
          row.className = 'st-tree-row';
          row.innerHTML =
            '<span class="st-tree-row-name"></span>' +
            '<span class="st-tree-row-ln">' + fmtInt(lf.lines) + ' ln</span>' +
            '<span class="st-tree-row-ed">' + fmtInt(lf.edits) + 'x</span>';
          row.children[0].textContent = lf.path;
          tableEl.appendChild(row);
        });
      }

      container.innerHTML = '';
      var w = container.clientWidth, h = container.clientHeight;
      if (!w || !h || !children.length) return;

      var maxEdits = Math.max(1, Math.max.apply(null, children.map(function (c) { return c.edits || 1; })));
      var rects = squarify(children, 0, 0, w, h);
      rects.forEach(function (r) {
        var it = r.item;
        var isDir = Array.isArray(it.children) && it.children.length > 0;
        var ratio = (it.edits || 1) / maxEdits;
        var lvl = ratio >= 0.75 ? 'lvl4' : ratio >= 0.45 ? 'lvl3' : ratio >= 0.25 ? 'lvl2' : 'lvl1';
        var isHot = (it.edits || 1) >= Math.max(3, maxEdits * 0.72);

        var tile = document.createElement('div');
        tile.className = 'st-tile st-tile--' + lvl + (isHot ? ' st-tile--hot' : '');
        tile.style.left = r.x.toFixed(1) + 'px';
        tile.style.top = r.y.toFixed(1) + 'px';
        tile.style.width = Math.max(0, r.w).toFixed(1) + 'px';
        tile.style.height = Math.max(0, r.h).toFixed(1) + 'px';

        if (r.w > 54 && r.h > 28) {
          var nm = document.createElement('div');
          nm.className = 'st-tile-name';
          nm.textContent = it.name + (isDir ? '/' : '');
          tile.appendChild(nm);
        }
        if (r.w > 78 && r.h > 46) {
          var mt = document.createElement('div');
          mt.className = 'st-tile-meta';
          mt.textContent = fmtInt(it.lines) + ' ln · ' + fmtInt(it.edits) + ' ed';
          tile.appendChild(mt);
        }

        tile.addEventListener('pointermove', function (e) {
          showTooltip(tooltipEl, e.clientX, e.clientY, it.path + (isDir ? '/' : ''), [
            'Lines: ' + fmtInt(it.lines),
            'Edits: ' + fmtInt(it.edits) + ' · Churn: ' + fmtInt(it.churn),
            isDir ? 'Click to open folder' : 'Source file'
          ]);
        });
        tile.addEventListener('pointerleave', function () { hideTooltip(tooltipEl); });
        if (isDir) {
          tile.addEventListener('click', function () {
            currentPath.push(it.name);
            hideTooltip(tooltipEl);
            if (playClick) playClick();
            render();
          });
        }
        container.appendChild(tile);
      });
    }

    var ro = new ResizeObserver(render);
    ro.observe(container);
    render();
    ctx.cleanup(function () { ro.disconnect(); });

    return {
      toggleVendor: function () { hideVendor = !hideVendor; render(); return hideVendor; }
    };
  }

  window.__NOEL_ST_CHARTS = {
    mountSwarmOverviewChart: mountSwarmOverviewChart,
    mountHiveMindTree: mountHiveMindTree,
    mountCommitWaterfall: mountCommitWaterfall,
    mountRepoTreemap: mountRepoTreemap
  };
})();
