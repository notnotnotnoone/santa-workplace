/*
 * apps/sprint-telemetry/charts.js
 * Five bespoke, static gallery-grade visualizations (Canvas 2D & DOM):
 *   1. mountSessionBlocksChart -> Hourly stacks of session blocks, sized by tokens
 *   2. mountParallelTimeline   -> Independent left-to-right timestamp timeline with subagent branches
 *                                 and dynamic expand/retract height (zero squishing or clipping)
 *   3. mountActionSlatMatrix   -> 240-Slat Optical Unit Matrix (MicroSlats aesthetic, 100% real data)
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
  function fmtDuration(ms) {
    var mins = Math.max(1, Math.round(ms / 60000));
    if (mins < 60) return mins + 'm';
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return m ? (h + 'h ' + m + 'm') : (h + 'h');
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
    el.style.top = Math.min(vh - 145, Math.max(12, y - 18)) + 'px';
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
      slate: ctx.token('--st-slate') || '#89b2d6',
      silver: ctx.token('--st-silver') || '#d4e1e8'
    };
    return map[slot] || map.cyan;
  }

  function drawCrispText(c2d, txt, tx, ty, align, fill, bg) {
    c2d.save();
    c2d.textAlign = align;
    c2d.lineJoin = 'round';
    c2d.lineWidth = 3.5;
    c2d.strokeStyle = bg;
    c2d.strokeText(txt, tx, ty);
    c2d.fillStyle = fill;
    c2d.fillText(txt, tx, ty);
    c2d.restore();
  }

  function drawSlashBreak(c2d, x, yTop, yBot, color) {
    var midY = (yTop + yBot) * 0.5;
    c2d.save();
    c2d.strokeStyle = color;
    c2d.lineWidth = 1;
    c2d.setLineDash([2, 4]);
    c2d.beginPath();
    c2d.moveTo(x, yTop);
    c2d.lineTo(x, midY - 11);
    c2d.moveTo(x, midY + 11);
    c2d.lineTo(x, yBot);
    c2d.stroke();
    c2d.setLineDash([]);
    c2d.lineWidth = 1.25;
    c2d.beginPath();
    c2d.moveTo(x - 5, midY + 5);
    c2d.lineTo(x - 1, midY - 5);
    c2d.moveTo(x + 1, midY + 5);
    c2d.lineTo(x + 5, midY - 5);
    c2d.stroke();
    c2d.restore();
  }

  function buildCompressedTimeline(intervals, plotLeft, plotWidth, minGapMs) {
    minGapMs = minGapMs || (90 * 60000);
    if (!intervals.length) {
      return { xOf: function () { return plotLeft; }, msOf: function () { return Date.now(); }, breaks: [], segments: [] };
    }
    var sorted = intervals.slice().sort(function (a, b) { return a[0] - b[0]; });
    var merged = [sorted[0].slice()];
    for (var i = 1; i < sorted.length; i++) {
      var prev = merged[merged.length - 1];
      if (sorted[i][0] <= prev[1] + minGapMs) prev[1] = Math.max(prev[1], sorted[i][1]);
      else merged.push(sorted[i].slice());
    }

    var gapCount = Math.max(0, merged.length - 1);
    var breakPx = gapCount > 0 ? Math.min(110, Math.max(70, plotWidth * 0.13 / gapCount)) : 0;
    var activePx = Math.max(60, plotWidth - gapCount * breakPx);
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

    function msOf(px) {
      for (var k = 0; k < segments.length; k++) {
        var sg = segments[k];
        if (px <= sg.x) return sg.s;
        if (px <= sg.x + sg.w) return sg.s + ((px - sg.x) / Math.max(1, sg.w)) * (sg.e - sg.s);
        if (k < breaks.length && px < breaks[k].x + breaks[k].w) {
          var br = breaks[k];
          return br.startMs + ((px - br.x) / Math.max(1, br.w)) * (br.endMs - br.startMs);
        }
      }
      var last = segments[segments.length - 1];
      return last.e;
    }

    return { xOf: xOf, msOf: msOf, breaks: breaks, segments: segments };
  }

  /* ========================================================================
   * Exhibit 1: Session Blocks — an LED-style stack per active hour where every
   * block is one session and its size is how many tokens it used that hour.
   * Hovering a block lights up the same session across every hour.
   * ====================================================================== */

  function mountSessionBlocksChart(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    var modelMap = {};
    (data.swarm.models || []).forEach(function (m) { modelMap[m.id] = m; });

    var sessions = (data.swarm.tracks || []).map(function (t) {
      var s = new Date(t.startIso).getTime();
      var e = Math.max(s + 60000, new Date(t.endIso).getTime());
      return { t: t, s: s, e: e, tokens: t.tokens || 0 };
    }).filter(function (x) { return x.tokens > 0 && isFinite(x.s); });

    var cadence = (data.scale.cadence || []).slice().sort(function (a, b) {
      return new Date(a.ts) - new Date(b.ts);
    });
    var hourPts = cadence.filter(function (c) {
      return (c.tokens || 0) > 0 || (c.actions || 0) > 0 || (c.activeAgents || 0) > 0;
    });
    if (!hourPts.length) hourPts = cadence;

    // Spread each session's tokens across the hours it was open, in proportion to time spent
    var cols = hourPts.map(function (pt) {
      var h0 = new Date(pt.ts).getTime(), h1 = h0 + 3600000;
      var blocks = [], total = 0;
      sessions.forEach(function (sx) {
        var overlap = Math.min(h1, sx.e) - Math.max(h0, sx.s);
        if (overlap <= 0) return;
        var tok = sx.tokens * overlap / (sx.e - sx.s);
        blocks.push({ sx: sx, tok: tok });
        total += tok;
      });
      blocks.sort(function (a, b) { return b.tok - a.tok; });
      return { ms: h0, pt: pt, blocks: blocks, total: total };
    });

    var hoverSession = null;
    var revealT = ctx.env.reducedMotion ? 1 : 0;
    var hits = [];

    function render() {
      if (!c2d || !cols.length) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padL = 20, padR = 20, padT = 42, padB = 34;
      var plotW = Math.max(80, w - padL - padR);
      var plotH = Math.max(100, h - padT - padB);
      var baseY = padT + plotH;

      var cLineStrong = ctx.token('--st-line-strong') || 'rgba(190,232,240,0.34)';
      var cInk = ctx.token('--st-ink') || '#f4f8fa';
      var cMuted = ctx.token('--st-ink-3') || '#92aab7';
      var cInv = ctx.token('--st-ink-inv') || '#061017';
      var cBg = ctx.token('--st-bg') || '#070c11';
      var mono = '10px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.font = mono;

      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1;
      c2d.beginPath(); c2d.moveTo(padL, baseY); c2d.lineTo(w - padR, baseY); c2d.stroke();

      // Compress long idle stretches into a short "//" cut
      var gaps = [];
      for (var i = 1; i < cols.length; i++) {
        if (cols[i].ms - cols[i - 1].ms > 90 * 60000 + 3600000) {
          gaps.push({ afterIdx: i - 1, prevMs: cols[i - 1].ms + 3600000, nextMs: cols[i].ms });
        }
      }
      var gapW = gaps.length ? Math.min(96, Math.max(60, plotW * 0.12 / gaps.length)) : 0;
      var slotW = Math.max(24, (plotW - gaps.length * gapW) / cols.length);
      var cellW = clamp(slotW * 0.66, 14, 54);

      var xs = [], curX = padL;
      cols.forEach(function (c, idx) {
        xs.push(curX + slotW * 0.5);
        curX += slotW;
        var g = gaps.filter(function (gp) { return gp.afterIdx === idx; })[0];
        if (g) {
          var mx = curX + gapW * 0.5;
          drawSlashBreak(c2d, mx, padT + 4, baseY - 2, cLineStrong);
          drawCrispText(c2d, 'Idle ' + fmtLocalHour(g.prevMs) + '–' + fmtLocalHour(g.nextMs), mx, padT - 12, 'center', cMuted, cBg);
          curX += gapW;
        }
      });

      // Block height grows with the square root of tokens so big sessions read big, small ones stay visible
      var gapPx = 2, minH = 5, scaleA = Infinity;
      cols.forEach(function (c) {
        var sq = 0;
        c.blocks.forEach(function (b) { sq += Math.sqrt(b.tok); });
        if (sq <= 0) return;
        var fixed = c.blocks.length * (minH + gapPx);
        scaleA = Math.min(scaleA, (plotH - 8 - fixed) / sq);
      });
      if (!isFinite(scaleA) || scaleA < 0.02) scaleA = 0.02;
      var ease = 1 - Math.pow(1 - revealT, 3);

      hits = [];
      cols.forEach(function (c, ci) {
        var cx = xs[ci];
        var y = baseY - 1;
        c.blocks.forEach(function (b) {
          var bh = (minH + scaleA * Math.sqrt(b.tok)) * ease;
          var mod = modelMap[b.sx.t.modelId];
          var col = paletteColor(ctx, mod ? mod.colorSlot : 'cyan');
          var isSame = hoverSession === b.sx.t.id;
          var dim = hoverSession && !isSame;
          var top = y - bh;

          c2d.save();
          c2d.globalAlpha = dim ? 0.22 : (isSame ? 1 : 0.9);
          c2d.fillStyle = col;
          if (isSame) { c2d.shadowColor = col; c2d.shadowBlur = 12; }
          c2d.beginPath();
          c2d.roundRect(cx - cellW * 0.5, top, cellW, Math.max(2, bh), 2);
          c2d.fill();
          c2d.restore();

          if (bh >= 18 && cellW >= 34 && !dim) {
            c2d.font = mono;
            c2d.fillStyle = cInv;
            c2d.textAlign = 'center';
            c2d.fillText(fmtCompact(b.tok), cx, top + bh * 0.5 + 3.5);
          }
          hits.push({ x: cx - slotW * 0.5, y: top, w: slotW, h: bh + gapPx, b: b, col: c });
          y = top - gapPx;
        });

        c2d.font = mono;
        if (c.total > 0) drawCrispText(c2d, fmtCompact(c.total), cx, y - 6, 'center', cMuted, cBg);
        if (cols.length <= 16 || ci % 2 === 0) {
          drawCrispText(c2d, fmtLocalHour(c.ms), cx, baseY + 18, 'center', cMuted, cBg);
        }
      });

      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var hit = null;
      for (var i = hits.length - 1; i >= 0; i--) {
        var q = hits[i];
        if (x >= q.x && x <= q.x + q.w && y >= q.y - 1 && y <= q.y + q.h) { hit = q; break; }
      }
      var next = hit ? hit.b.sx.t.id : null;
      if (next !== hoverSession) { hoverSession = next; render(); }
      if (!hit) { hideTooltip(tooltipEl); return; }
      var tr = hit.b.sx.t, mod = modelMap[tr.modelId];
      showTooltip(tooltipEl, e.clientX, e.clientY, tr.displayLabel || tr.label, [
        'This hour: ' + fmtCompact(hit.b.tok) + ' tokens (' + fmtLocalHour(hit.col.ms) + ')',
        'Whole session: ' + fmtCompact(tr.tokens) + ' tokens · ' + fmtUsd(tr.equivalentUsd),
        'Model: ' + (mod ? mod.name : tr.modelId),
        fmtLocalTime(hit.b.sx.s) + ' → ' + fmtLocalTime(hit.b.sx.e) + ' (' + fmtDuration(hit.b.sx.e - hit.b.sx.s) + ')' + (tr.parentId ? ' · Subagent' : '')
      ]);
    });
    ctx.on(canvas, 'pointerleave', function () {
      if (hoverSession !== null) { hoverSession = null; render(); }
      hideTooltip(tooltipEl);
    });

    if (revealT < 1) {
      var stop = ctx.frame(function (rawDt) {
        revealT = Math.min(1, revealT + clamp(rawDt, 0.008, 0.05) / 0.5);
        render();
        if (revealT >= 1) stop();
      });
    } else {
      render();
    }
    ctx.cleanup(function () { ro.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 2: Session timeline — every chat on its own lane, left to right by
   * real time. Scrolls sideways (wheel, trackpad or drag). Subagents drop down
   * from the exact moment they were spawned by their parent chat.
   * ====================================================================== */

  function mountParallelTimeline(canvas, tooltipEl, ctx, data) {
    var track = canvas.parentElement;
    var scroller = track.parentElement;
    var c2d = canvas.getContext('2d');

    var PX_PER_MIN = 5.2;
    var padL = 28, padR = 140, headerH = 60, botH = 34;

    var allTracks = (data.swarm.tracks || []).slice().sort(function (a, b) {
      return new Date(a.startIso) - new Date(b.startIso);
    });
    var milestones = data.swarm.milestones || [];
    var modelMap = {};
    (data.swarm.models || []).forEach(function (m) { modelMap[m.id] = m; });
    var maxTok = Math.max(1, Math.max.apply(null, allTracks.map(function (t) { return t.tokens || 0; })));

    var byId = {};
    allTracks.forEach(function (t) {
      var sMs = new Date(t.startIso).getTime();
      var eMs = Math.max(sMs + 90000, new Date(t.endIso).getTime());
      byId[t.id] = { track: t, startMs: sMs, endMs: eMs, children: [] };
    });
    var roots = [];
    allTracks.forEach(function (t) {
      var node = byId[t.id];
      if (t.parentId && byId[t.parentId]) byId[t.parentId].children.push(node);
      else roots.push(node);
    });
    roots.sort(function (a, b) { return a.startMs - b.startMs; });
    Object.keys(byId).forEach(function (id) {
      byId[id].children.sort(function (a, b) { return a.startMs - b.startMs; });
    });

    var activeModel = null;
    var expandSubagents = true;
    var hoverNodeId = null;
    var hoverX = -1;
    var view = { w: 1, dpr: 1 };
    var layoutH = 300;
    var lanes = [];
    var tl = null;
    var hitTargets = [];
    var dragging = false, dragStartX = 0, dragStartScroll = 0;

    function layout() {
      lanes = [];
      view.w = Math.max(1, scroller.clientWidth);
      view.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Filter visible root clusters first
      var clusters = [];
      roots.forEach(function (rNode) {
        var kids = rNode.children.filter(function (ch) { return !activeModel || ch.track.modelId === activeModel; });
        var rootMatches = !activeModel || rNode.track.modelId === activeModel;
        if (!rootMatches && !kids.length) return;
        var visKids = expandSubagents ? kids : [];
        var endMs = rNode.endMs;
        visKids.forEach(function (k) { if (k.endMs > endMs) endMs = k.endMs; });
        clusters.push({
          root: rNode,
          kids: visKids,
          dimmed: !rootMatches,
          subCount: rNode.children.length,
          startMs: rNode.startMs,
          endMs: endMs,
          height: 46 + (visKids.length ? (visKids.length * 26 + 12) : 6)
        });
      });

      var intervals = clusters.map(function (cl) { return [cl.startMs, cl.endMs]; });
      if (!intervals.length) {
        intervals = allTracks.map(function (t) {
          var s = new Date(t.startIso).getTime();
          return [s, Math.max(s + 90000, new Date(t.endIso).getTime())];
        });
      }
      var probe = buildCompressedTimeline(intervals, padL, 1000, 90 * 60000);
      var activeMs = probe.segments.reduce(function (s, sg) { return s + Math.max(60000, sg.e - sg.s); }, 0);
      var gapCount = Math.max(0, probe.segments.length - 1);
      var plotW = Math.max(view.w - padL - padR, (activeMs / 60000) * PX_PER_MIN + gapCount * 110);
      tl = buildCompressedTimeline(intervals, padL, plotW, 90 * 60000);

      // Pack non-overlapping clusters horizontally into bands so scrolling right is NEVER empty
      var bands = []; // each band: { yTop, height, rightX }
      var minHorizGap = 240; // generous room for titles & subagent labels before reusing a band

      clusters.forEach(function (cl) {
        var sx = tl.xOf(cl.root.startMs);
        var ex = Math.max(sx + 70, tl.xOf(cl.endMs));
        // Reserve extra right margin if subagents have right-hand labels
        var labelPad = cl.kids.length ? 260 : 120;
        var placedBand = null;
        for (var bi = 0; bi < bands.length; bi++) {
          if (sx >= bands[bi].rightX + minHorizGap) {
            placedBand = bands[bi];
            break;
          }
        }
        if (!placedBand) {
          placedBand = { yTop: 0, height: cl.height, rightX: ex + labelPad, items: [] };
          bands.push(placedBand);
        } else {
          placedBand.rightX = Math.max(placedBand.rightX, ex + labelPad);
          placedBand.height = Math.max(placedBand.height, cl.height);
        }
        placedBand.items.push(cl);
      });

      var curY = headerH + 14;
      bands.forEach(function (band) {
        band.yTop = curY;
        band.items.forEach(function (cl) {
          var y = band.yTop;
          var parentLane = { kind: 'root', node: cl.root, y: y + 30, dimmed: cl.dimmed, subCount: cl.subCount };
          lanes.push(parentLane);
          y += 46;
          cl.kids.forEach(function (chNode) {
            lanes.push({ kind: 'sub', node: chNode, parentLane: parentLane, y: y + 11, dimmed: false });
            y += 26;
          });
        });
        curY += band.height + 10;
      });

      layoutH = Math.max(260, curY + botH);

      track.style.width = (padL + plotW + padR) + 'px';
      track.style.height = layoutH + 'px';
      canvas.style.width = view.w + 'px';
      canvas.style.height = layoutH + 'px';
      canvas.width = Math.round(view.w * view.dpr);
      canvas.height = Math.round(layoutH * view.dpr);
    }

    function render() {
      if (!c2d || !tl) return;
      var sl = scroller.scrollLeft, vw = view.w, h = layoutH;
      var x0 = sl, x1 = sl + vw;
      var plotTop = headerH, plotBot = h - botH;

      var cLine = ctx.token('--st-line') || 'rgba(190,232,240,0.16)';
      var cLineStrong = ctx.token('--st-line-strong') || 'rgba(190,232,240,0.34)';
      var cInk = ctx.token('--st-ink') || '#f4f8fa';
      var cInk2 = ctx.token('--st-ink-2') || '#c9dae3';
      var cMuted = ctx.token('--st-ink-3') || '#92aab7';
      var cAccent = ctx.token('--st-accent') || '#7ce8f2';
      var cGold = ctx.token('--st-gold') || '#f0c975';
      var cBg = ctx.token('--st-bg') || '#070c11';
      var monoFamily = ctx.token('--font-mono') || 'monospace';
      var mono = '10px ' + monoFamily;

      c2d.save();
      c2d.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      c2d.clearRect(0, 0, vw, h);
      c2d.translate(-sl, 0);

      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(x0, plotTop); c2d.lineTo(x1, plotTop);
      c2d.moveTo(x0, plotBot); c2d.lineTo(x1, plotBot);
      c2d.stroke();

      // Time axis: hour ticks inside each active stretch
      c2d.font = mono;
      tl.segments.forEach(function (sg) {
        if (sg.x + sg.w < x0 - 60 || sg.x > x1 + 60) return;
        c2d.strokeStyle = cLineStrong;
        c2d.beginPath();
        c2d.moveTo(sg.x, plotTop); c2d.lineTo(sg.x, plotBot);
        c2d.stroke();
        drawCrispText(c2d, fmtLocalTime(sg.s), sg.x + 4, plotBot + 17, 'left', cInk2, cBg);

        var d = new Date(sg.s); d.setMinutes(0, 0, 0);
        var t = d.getTime(); if (t <= sg.s) t += 3600000;
        for (; t < sg.e; t += 3600000) {
          var tx = tl.xOf(t);
          if (tx < x0 - 30 || tx > x1 + 30) continue;
          c2d.strokeStyle = cLine;
          c2d.beginPath(); c2d.moveTo(tx, plotTop); c2d.lineTo(tx, plotBot); c2d.stroke();
          if (tx - sg.x > 70) drawCrispText(c2d, fmtLocalHour(t), tx, plotBot + 17, 'center', cMuted, cBg);
        }
      });

      tl.breaks.forEach(function (br) {
        if (br.x + br.w < x0 - 60 || br.x > x1 + 60) return;
        var mx = br.x + br.w * 0.5;
        drawSlashBreak(c2d, mx, plotTop + 4, plotBot - 4, cLineStrong);
        drawCrispText(c2d, br.label, mx, plotTop - 10, 'center', cMuted, cBg);
      });

      hitTargets = [];

      milestones.forEach(function (m) {
        var mx = tl.xOf(new Date(m.ts).getTime());
        var isPr = m.type === 'pr';
        var my = isPr ? 22 : 36;
        c2d.save();
        c2d.strokeStyle = isPr ? cGold : cLineStrong;
        c2d.globalAlpha = isPr ? 0.7 : 0.5;
        c2d.beginPath(); c2d.moveTo(mx, my + 5); c2d.lineTo(mx, plotTop); c2d.stroke();
        c2d.globalAlpha = 1;
        if (isPr) { c2d.strokeStyle = cGold; c2d.beginPath(); c2d.arc(mx, my, 6.5, 0, Math.PI * 2); c2d.stroke(); }
        c2d.fillStyle = isPr ? cGold : cAccent;
        c2d.beginPath(); c2d.arc(mx, my, isPr ? 3 : 2.1, 0, Math.PI * 2); c2d.fill();
        c2d.restore();
        hitTargets.push({ kind: 'milestone', x: mx - 8, y: my - 8, w: 16, h: 16, data: m });
      });

      // Branch lines first so bars sit on top
      lanes.forEach(function (ln) {
        if (ln.kind !== 'sub') return;
        var mod = modelMap[ln.node.track.modelId];
        var col = paletteColor(ctx, mod ? mod.colorSlot : 'cyan');
        var sx = tl.xOf(ln.node.startMs);
        if (sx < x0 - 40 || sx > x1 + 40) return;
        var isHover = hoverNodeId === ln.node.track.id;
        c2d.save();
        c2d.strokeStyle = col;
        c2d.globalAlpha = isHover ? 0.95 : 0.45;
        c2d.lineWidth = isHover ? 1.8 : 1.1;
        c2d.beginPath();
        c2d.moveTo(sx, ln.parentLane.y);
        c2d.lineTo(sx, ln.y);
        c2d.stroke();
        c2d.fillStyle = col;
        c2d.globalAlpha = 0.9;
        c2d.beginPath(); c2d.arc(sx, ln.parentLane.y, 2.6, 0, Math.PI * 2); c2d.fill();
        c2d.restore();
      });

      lanes.forEach(function (ln) {
        var tr = ln.node.track;
        var mod = modelMap[tr.modelId];
        var col = paletteColor(ctx, mod ? mod.colorSlot : 'cyan');
        var isSub = ln.kind === 'sub';
        var isHover = hoverNodeId === tr.id;
        var tok = tr.tokens || 0;
        var tokRatio = Math.sqrt(tok / maxTok);
        var thick = isSub ? 3.4 + 3 * tokRatio : 4 + 6 * tokRatio;
        if (isHover) thick += 1.5;
        var sx = tl.xOf(ln.node.startMs);
        var ex = Math.max(sx + (isSub ? 54 : 70), tl.xOf(ln.node.endMs));
        var y = ln.y;
        if (ex < x0 - 20 || sx > x1 + 20) {
          hitTargets.push({ kind: 'track', x: sx - 8, y: y - 12, w: ex - sx + 16, h: 24, data: tr, model: mod, node: ln.node });
          return;
        }
        var durMs = Math.max(60000, ln.node.endMs - ln.node.startMs);

        c2d.save();
        c2d.globalAlpha = ln.dimmed ? 0.28 : (isHover ? 1 : 0.92);
        c2d.strokeStyle = col;
        c2d.lineWidth = thick;
        c2d.lineCap = 'round';
        if (isHover) { c2d.shadowColor = col; c2d.shadowBlur = 12; }
        c2d.beginPath(); c2d.moveTo(sx, y); c2d.lineTo(ex, y); c2d.stroke();
        c2d.shadowBlur = 0;
        c2d.fillStyle = isHover ? cInk : col;
        c2d.beginPath(); c2d.arc(sx, y, isSub ? 2.8 : 4, 0, Math.PI * 2); c2d.fill();
        c2d.restore();

        c2d.save();
        c2d.globalAlpha = ln.dimmed ? 0.4 : 1;
        var name = tr.displayLabel || tr.label || 'Session';
        if (!isSub) {
          // Chat title pins cleanly to the left edge of the view while its bar is on screen
          if (name.length > 56) name = name.slice(0, 55) + '…';
          c2d.font = '600 12px ' + monoFamily;
          var tw = c2d.measureText(name).width;
          var lx = sx;
          if (sx < sl + 12 && ex > sl + 40) lx = Math.min(sl + 12, Math.max(sx, ex - 80));
          var ty = y - thick * 0.5 - 8;
          drawCrispText(c2d, name, lx, ty, 'left', isHover ? cInk : cInk, cBg);
          var meta = (mod ? mod.name : '') + ' · ' + fmtCompact(tok) + ' tokens · ' + fmtDuration(durMs);
          if (!expandSubagents && ln.subCount > 0) meta += ' · ' + ln.subCount + ' subagents';
          c2d.font = '10.5px ' + monoFamily;
          drawCrispText(c2d, meta, lx + tw + 12, ty, 'left', cMuted, cBg);
        } else {
          if (name.length > 44) name = name.slice(0, 43) + '…';
          c2d.font = '11px ' + monoFamily;
          var nw = c2d.measureText(name).width;
          drawCrispText(c2d, name, ex + 10, y + 3.5, 'left', isHover ? cInk : cInk2, cBg);
          c2d.font = '10px ' + monoFamily;
          drawCrispText(c2d, fmtCompact(tok) + ' · ' + fmtDuration(durMs), ex + 10 + nw + 10, y + 3.5, 'left', cMuted, cBg);
        }
        c2d.restore();

        hitTargets.push({ kind: 'track', x: sx - 8, y: y - 12, w: ex - sx + 16, h: 24, data: tr, model: mod, node: ln.node });
      });

      c2d.restore();

      // Hover time readout (screen space)
      if (hoverX >= 0 && hoverX <= vw && !dragging) {
        c2d.save();
        c2d.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
        c2d.strokeStyle = cLineStrong;
        c2d.setLineDash([3, 3]);
        c2d.beginPath(); c2d.moveTo(hoverX, plotTop); c2d.lineTo(hoverX, plotBot); c2d.stroke();
        c2d.setLineDash([]);
        c2d.font = mono;
        drawCrispText(c2d, fmtLocalTime(tl.msOf(hoverX + sl)), hoverX, plotTop - 24, 'center', cAccent, cBg);
        c2d.restore();
      }
    }

    layout();
    var ro = new ResizeObserver(function () { layout(); render(); });
    ro.observe(scroller);

    ctx.on(scroller, 'scroll', function () { render(); }, { passive: true });

    ctx.on(canvas, 'pointerdown', function (e) {
      if (e.button !== 0) return;
      dragging = true;
      dragStartX = e.clientX;
      dragStartScroll = scroller.scrollLeft;
      scroller.classList.add('is-dragging');
      hideTooltip(tooltipEl);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    var endDrag = function (e) {
      if (!dragging) return;
      dragging = false;
      scroller.classList.remove('is-dragging');
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    };
    ctx.on(canvas, 'pointerup', endDrag);
    ctx.on(canvas, 'pointercancel', endDrag);

    ctx.on(canvas, 'pointermove', function (e) {
      if (dragging) {
        scroller.scrollLeft = dragStartScroll - (e.clientX - dragStartX);
        return;
      }
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var wx = x + scroller.scrollLeft;
      hoverX = x;
      var hit = null;
      for (var i = hitTargets.length - 1; i >= 0; i--) {
        var t = hitTargets[i];
        if (wx >= t.x && wx <= t.x + t.w && y >= t.y && y <= t.y + t.h) { hit = t; break; }
      }
      hoverNodeId = hit && hit.kind === 'track' ? hit.data.id : null;
      render();

      if (!hit) { hideTooltip(tooltipEl); return; }
      if (hit.kind === 'milestone') {
        var m = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, (m.type === 'pr' ? 'PR merged ' : 'Commit ') + m.ref, [
          m.title || 'Sprint milestone',
          'By ' + m.author + ' · ' + fmtLocalTime(new Date(m.ts).getTime())
        ]);
      } else {
        var tr = hit.data;
        var durMs = Math.max(60000, hit.node.endMs - hit.node.startMs);
        var lines = [
          fmtLocalTime(hit.node.startMs) + ' → ' + fmtLocalTime(hit.node.endMs) + ' (' + fmtDuration(durMs) + ')',
          'Model: ' + (hit.model ? hit.model.name : tr.modelId),
          'Tokens: ' + fmtCompact(tr.tokens) + ' · ' + fmtUsd(tr.equivalentUsd),
          'Actions: ' + fmtInt(tr.actionCount)
        ];
        if (tr.parentId) lines.push('Subagent' + (tr.subagentType ? ' · ' + tr.subagentType : ''));
        else if (hit.node.children.length) lines.push(hit.node.children.length + ' subagents spawned');
        showTooltip(tooltipEl, e.clientX, e.clientY, tr.displayLabel || tr.label, lines);
      }
    });

    ctx.on(canvas, 'pointerleave', function () {
      hoverNodeId = null;
      hoverX = -1;
      render();
      hideTooltip(tooltipEl);
    });

    render();
    ctx.cleanup(function () { ro.disconnect(); });

    return {
      setModelFilter: function (modelId) {
        activeModel = modelId;
        layout();
        scroller.scrollLeft = Math.min(scroller.scrollLeft, Math.max(0, track.offsetWidth - view.w));
        render();
      },
      toggleSubagents: function () {
        expandSubagents = !expandSubagents;
        layout();
        render();
        return expandSubagents;
      }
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

    var exact = categories.map(function (c, i) {
      var raw = (c.val / safeTotal) * TOTAL_SLATS;
      return { idx: i, cat: c, floor: Math.floor(raw), rem: raw - Math.floor(raw) };
    });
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

        var hScale = isActiveFocus ? 1.16 : (isFocus ? 0.96 : 0.62);
        var sh = slatHBase * hScale * ease;
        var cx = padX + (col + 0.5) * pitchX;
        var cy = padY + (row + 0.5) * pitchY;

        c2d.fillStyle = color;
        c2d.globalAlpha = isActiveFocus ? 1 : (isFocus ? 0.86 : 0.16);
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
      var cInk = ctx.token('--st-ink') || '#f4f8fa';
      var cLine = ctx.token('--st-line') || 'rgba(190,232,240,0.16)';
      var cLineStrong = ctx.token('--st-line-strong') || 'rgba(190,232,240,0.34)';
      var cMuted = ctx.token('--st-ink-3') || '#92aab7';
      var cBg = ctx.token('--st-bg') || '#070c11';
      var mono = '10px ' + (ctx.token('--font-mono') || 'monospace');

      c2d.font = mono;
      [0.25, 0.5, 0.75, 1].forEach(function (f) {
        var y = datumY - f * upH;
        c2d.strokeStyle = cLine;
        c2d.lineWidth = 1;
        c2d.beginPath(); c2d.moveTo(padL, y); c2d.lineTo(w - padR, y); c2d.stroke();
      });

      c2d.strokeStyle = cLineStrong;
      c2d.lineWidth = 1;
      c2d.beginPath(); c2d.moveTo(padL, datumY); c2d.lineTo(w - padR, datumY); c2d.stroke();

      drawCrispText(c2d, '+Add', padL - 10, padT + 8, 'right', cMuted, cBg);
      drawCrispText(c2d, '0', padL - 10, datumY + 3, 'right', cMuted, cBg);
      drawCrispText(c2d, '-Del', padL - 10, padT + plotH, 'right', cMuted, cBg);
      drawCrispText(c2d, fmtInt(maxNet), w - padR + 10, padT + 8, 'left', cMuted, cBg);
      drawCrispText(c2d, 'net', w - padR + 10, padT + 20, 'left', cMuted, cBg);

      var slotW = plotW / Math.max(1, deltas.length);
      var netPts = deltas.map(function (d, i) {
        return {
          x: padL + (i + 0.5) * slotW,
          y: datumY - (d.netLines / maxNet) * upH * 0.94
        };
      });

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

      deltas.forEach(function (d, i) {
        var cx = netPts[i].x;
        var aH = (Math.pow(d.added, 0.45) / maxAddPow) * upH * 0.84;
        var dH = (Math.pow(d.deleted, 0.45) / maxDelPow) * dnH * 0.84;
        var isHover = i === hoverIdx;

        if (isHover) {
          c2d.strokeStyle = cLineStrong;
          c2d.lineWidth = 1;
          c2d.beginPath(); c2d.moveTo(cx, padT); c2d.lineTo(cx, padT + plotH); c2d.stroke();
        }

        c2d.save();
        c2d.strokeStyle = cTeal;
        c2d.globalAlpha = isHover ? 1 : 0.78;
        c2d.lineWidth = isHover ? 2.2 : 1.5;
        c2d.beginPath(); c2d.moveTo(cx, datumY); c2d.lineTo(cx, datumY - aH); c2d.stroke();

        var rNode = clamp(2.5 + (Math.pow(d.added, 0.45) / maxAddPow) * 3.5, 2.5, 6);
        c2d.fillStyle = isHover ? cInk : cTeal;
        if (isHover) { c2d.shadowColor = cTeal; c2d.shadowBlur = 10; }
        c2d.beginPath(); c2d.arc(cx, datumY - aH, isHover ? rNode + 1.5 : rNode, 0, Math.PI * 2); c2d.fill();
        c2d.shadowBlur = 0;

        if (d.deleted > 0) {
          c2d.strokeStyle = cCoral;
          c2d.globalAlpha = isHover ? 1 : 0.82;
          c2d.lineWidth = isHover ? 2 : 1.4;
          c2d.beginPath(); c2d.moveTo(cx, datumY); c2d.lineTo(cx, datumY + Math.max(4, dH)); c2d.stroke();
          c2d.fillStyle = cCoral;
          c2d.beginPath(); c2d.arc(cx, datumY + Math.max(4, dH), isHover ? 3.2 : 2, 0, Math.PI * 2); c2d.fill();
        }
        c2d.restore();

        var step = deltas.length > 14 ? 3 : 2;
        if (i === 0 || i === deltas.length - 1 || i % step === 0 || isHover) {
          drawCrispText(c2d, d.sha.slice(0, 6), cx, padT + plotH + 16, 'center', isHover ? cInk : cMuted, cBg);
        }
      });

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
        c2d.beginPath(); c2d.arc(pt.x, pt.y, isH ? 4.5 : 2.3, 0, Math.PI * 2); c2d.fill();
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
    var sortBy = 'lines';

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

      filtersEl.innerHTML = '';
      var allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'st-ink-btn' + (!activeDir ? ' is-active' : '');
      allBtn.textContent = 'All (' + leaves.length + ')';
      allBtn.addEventListener('click', function () { activeDir = null; if (playClick) playClick(); render(); });
      filtersEl.appendChild(allBtn);

      dirs.forEach(function (d) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'st-ink-btn' + (activeDir === d.name ? ' is-active' : '');
        b.textContent = d.name + ' ' + Math.round((d.lines / totalLines) * 100) + '%';
        b.addEventListener('click', function () { activeDir = activeDir === d.name ? null : d.name; if (playClick) playClick(); render(); });
        filtersEl.appendChild(b);
      });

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
        seg.addEventListener('click', function () { activeDir = activeDir === d.name ? null : d.name; if (playClick) playClick(); render(); });
        beamEl.appendChild(seg);
      });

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
    mountSessionBlocksChart: mountSessionBlocksChart,
    mountParallelTimeline: mountParallelTimeline,
    mountActionSlatMatrix: mountActionSlatMatrix,
    mountCommitSkyline: mountCommitSkyline,
    mountDirectoryBlueprint: mountDirectoryBlueprint
  };
})();
