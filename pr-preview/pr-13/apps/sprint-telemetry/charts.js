/*
 * apps/sprint-telemetry/charts.js
 * Bespoke Canvas 2D + DOM visualizations (zero charting libraries, DPR <= 2).
 */
(function () {
  'use strict';

  var clamp = function (v, min, max) { return Math.min(max, Math.max(min, v)); };

  function fmtInt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function fmtUsd(n) { return '$' + (n || 0).toFixed(2); }
  function fmtHourShort(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return String(d.getHours()).padStart(2, '0') + ':00';
  }

  function showTooltip(el, x, y, title, lines) {
    el.innerHTML = '<div class="st-tooltip-title"></div><div></div>';
    el.children[0].textContent = title;
    el.children[1].innerHTML = lines.join('<br>');
    var vw = window.innerWidth, vh = window.innerHeight;
    var left = Math.min(vw - 295, Math.max(12, x + 14));
    var top = Math.min(vh - 130, Math.max(12, y - 16));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.classList.add('is-visible');
  }

  function hideTooltip(el) {
    el.classList.remove('is-visible');
  }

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
      teal: ctx.token('--st-aurora-1') || '#3fcfa8',
      gold: ctx.token('--st-gold') || '#f0cf8c',
      coral: ctx.token('--st-coral') || '#e58278',
      slate: ctx.token('--st-slate') || '#7e97b8',
      silver: ctx.token('--st-silver') || '#c8d2de'
    };
    return map[slot] || map.cyan;
  }

  /* ========================================================================
   * Exhibit 1: Procedural Aurora Waveform driven by real sprint cadence
   * ====================================================================== */

  function mountAuroraWaveform(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);
    var cadence = data.scale.cadence || [];
    var maxTok = Math.max(1, Math.max.apply(null, cadence.map(function (c) { return c.tokens || 0; })));
    var maxAct = Math.max(1, Math.max.apply(null, cadence.map(function (c) { return c.actions || 0; })));
    var maxAg = Math.max(1, Math.max.apply(null, cadence.map(function (c) { return c.activeAgents || 0; })));

    var samples = cadence.map(function (c) {
      var e = 0.48 * ((c.tokens || 0) / maxTok) + 0.34 * ((c.actions || 0) / maxAct) + 0.18 * ((c.activeAgents || 0) / maxAg);
      return clamp(0.08 + e * 0.92, 0.08, 1);
    });
    if (samples.length < 2) samples = [0.2, 0.45, 0.85, 0.5, 0.9];

    var hoverIdx = -1, weather = 'clear', time = 0, visible = true;
    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); });
    ro.observe(parent);
    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (e) { return e.isIntersecting; }); });
    io.observe(parent);

    function sampleAt(u) {
      var pos = u * (samples.length - 1);
      var i = Math.floor(pos);
      var f = pos - i;
      var s0 = samples[Math.max(0, i - 1)], s1 = samples[i], s2 = samples[Math.min(samples.length - 1, i + 1)], s3 = samples[Math.min(samples.length - 1, i + 2)];
      var t2 = f * f, t3 = t2 * f;
      return clamp(0.5 * ((2 * s1) + (-s0 + s2) * f + (2 * s0 - 5 * s1 + 4 * s2 - s3) * t2 + (-s0 + 3 * s1 - 3 * s2 + s3) * t3), 0.05, 1.05);
    }

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var u = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
      hoverIdx = Math.round(u * (cadence.length - 1));
      var item = cadence[hoverIdx];
      if (item) {
        showTooltip(tooltipEl, e.clientX, e.clientY, fmtHourShort(item.ts) + ' Sprint Cadence', [
          'Tokens: ' + fmtInt(item.tokens),
          'Actions: ' + fmtInt(item.actions),
          'Active Agents: ' + fmtInt(item.activeAgents),
          'Commits: ' + fmtInt(item.commits)
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hoverIdx = -1; hideTooltip(tooltipEl); });

    ctx.frame(function (dt) {
      if (!visible || !c2d) return;
      if (!ctx.env.reducedMotion) {
        var speedMult = weather === 'blizzard' ? 1.8 : weather === 'snow' ? 1.3 : 1.0;
        time += dt * speedMult;
      }
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padX = 20, baseY = h * 0.84, maxAmp = h * 0.68;
      var c1 = ctx.token('--st-aurora-1') || '#3fcfa8';
      var c2 = ctx.token('--st-accent') || '#8fd8e2';
      var c3 = ctx.token('--st-gold') || '#f0cf8c';
      var cLine = ctx.token('--st-line-strong') || '#2d3b4e';
      var cMuted = ctx.token('--st-ink-muted') || '#93a0ae';

      // Baseline ruler + hour ticks
      c2d.strokeStyle = cLine;
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(padX, baseY);
      c2d.lineTo(w - padX, baseY);
      c2d.stroke();

      c2d.fillStyle = cMuted;
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.textAlign = 'center';
      var tickStep = Math.max(1, Math.floor(cadence.length / 6));
      for (var ti = 0; ti < cadence.length; ti += tickStep) {
        var tx = padX + (ti / Math.max(1, cadence.length - 1)) * (w - padX * 2);
        c2d.fillRect(tx, baseY, 1, 5);
        c2d.fillText(fmtHourShort(cadence[ti].ts), tx, baseY + 16);
      }

      // Three layered procedural aurora curtains
      var bands = [
        { color: c1, alpha: 0.28, amp: 1.0, phase: 0.0, freq: 1.0 },
        { color: c2, alpha: 0.24, amp: 0.84, phase: 1.6, freq: 1.4 },
        { color: c3, alpha: 0.16, amp: 0.62, phase: 3.1, freq: 1.9 }
      ];
      var steps = Math.max(72, Math.floor((w - padX * 2) / 5));

      bands.forEach(function (b, bi) {
        var grad = c2d.createLinearGradient(0, baseY - maxAmp, 0, baseY);
        grad.addColorStop(0, b.color);
        grad.addColorStop(1, 'transparent');

        c2d.beginPath();
        c2d.moveTo(padX, baseY);
        var pts = [];
        for (var s = 0; s <= steps; s++) {
          var u = s / steps;
          var x = padX + u * (w - padX * 2);
          var env = sampleAt(u);
          var ripple = Math.sin(u * 14 * b.freq - time * 1.4 + b.phase) * 0.06 +
            Math.cos(u * 29 - time * 0.9 + bi) * 0.035;
          var y = baseY - clamp(env * b.amp + ripple * env, 0.03, 1.04) * maxAmp;
          pts.push([x, y]);
          c2d.lineTo(x, y);
        }
        c2d.lineTo(w - padX, baseY);
        c2d.closePath();
        c2d.globalAlpha = b.alpha;
        c2d.fillStyle = grad;
        c2d.fill();

        // Crest hairline
        c2d.beginPath();
        pts.forEach(function (p, pi) {
          if (pi === 0) c2d.moveTo(p[0], p[1]);
          else c2d.lineTo(p[0], p[1]);
        });
        c2d.globalAlpha = b.alpha * 2.2;
        c2d.strokeStyle = b.color;
        c2d.lineWidth = bi === 0 ? 1.8 : 1.1;
        c2d.stroke();

        // Subtle vertical aurora rays on peaks
        if (bi === 0) {
          c2d.lineWidth = 1;
          for (var r = 2; r < pts.length; r += 4) {
            var rp = pts[r];
            var rayH = (baseY - rp[1]) * 0.65;
            if (rayH < 18) continue;
            c2d.globalAlpha = 0.14;
            c2d.beginPath();
            c2d.moveTo(rp[0], rp[1]);
            c2d.lineTo(rp[0], rp[1] + rayH);
            c2d.stroke();
          }
        }
      });

      // Hover crosshair
      if (hoverIdx >= 0 && cadence.length > 1) {
        var hx = padX + (hoverIdx / (cadence.length - 1)) * (w - padX * 2);
        var hy = baseY - sampleAt(hoverIdx / (cadence.length - 1)) * maxAmp;
        c2d.globalAlpha = 0.7;
        c2d.strokeStyle = c2;
        c2d.setLineDash([3, 3]);
        c2d.beginPath();
        c2d.moveTo(hx, baseY);
        c2d.lineTo(hx, 12);
        c2d.stroke();
        c2d.setLineDash([]);
        c2d.globalAlpha = 1;
        c2d.fillStyle = c3;
        c2d.beginPath();
        c2d.arc(hx, hy, 4.5, 0, Math.PI * 2);
        c2d.fill();
      }
      c2d.restore();
    });

    ctx.cleanup(function () { ro.disconnect(); io.disconnect(); });
    return { setWeather: function (m) { weather = m || 'clear'; } };
  }

  /* ========================================================================
   * Exhibit 2: Scroll-Scrubbed Parallel Swarm Swimlane Timeline
   * ====================================================================== */

  function mountSwarmTimeline(canvas, tooltipEl, ctx, data) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);

    var tracks = (data.swarm.tracks || []).slice().sort(function (a, b) {
      return new Date(a.startIso) - new Date(b.startIso);
    });
    var milestones = data.swarm.milestones || [];
    var tMin = new Date(data.sprint.startIso).getTime();
    var tMax = new Date(data.sprint.endIso).getTime();
    if (!isFinite(tMin) || !isFinite(tMax) || tMax <= tMin) {
      tMin = Date.now() - 86400000; tMax = Date.now();
    }

    // Greedy lane packing so concurrent sessions sit in parallel lanes
    var laneEnds = [];
    var trackBoxes = tracks.map(function (tr) {
      var s = new Date(tr.startIso).getTime(), e = Math.max(s + 120000, new Date(tr.endIso).getTime());
      var lane = 0;
      while (lane < laneEnds.length && laneEnds[lane] > s) lane++;
      laneEnds[lane] = e;
      return { track: tr, startMs: s, endMs: e, lane: lane };
    });
    var laneCount = Math.max(1, laneEnds.length);
    var modelMap = {};
    (data.swarm.models || []).forEach(function (m) { modelMap[m.id] = m; });

    var activeModel = null, scrollScrub = 1, hoverItem = null;
    var hitTargets = [];

    function render() {
      if (!c2d) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var padL = 22, padR = 22, padT = 36, padB = 26;
      var plotW = Math.max(40, w - padL - padR);
      var plotH = Math.max(40, h - padT - padB);
      var laneH = plotH / laneCount;

      var cLine = ctx.token('--st-line') || '#1d2633';
      var cLineStrong = ctx.token('--st-line-strong') || '#2d3b4e';
      var cMuted = ctx.token('--st-ink-muted') || '#93a0ae';
      var cGold = ctx.token('--st-gold') || '#f0cf8c';
      var cAccent = ctx.token('--st-accent') || '#8fd8e2';

      function xOf(ms) { return padL + clamp((ms - tMin) / (tMax - tMin), 0, 1) * plotW; }

      // Time axis gridlines
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.fillStyle = cMuted;
      c2d.textAlign = 'center';
      for (var g = 0; g <= 6; g++) {
        var gx = padL + (g / 6) * plotW;
        c2d.strokeStyle = cLine;
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.moveTo(gx, padT);
        c2d.lineTo(gx, h - padB);
        c2d.stroke();
        var gms = tMin + (g / 6) * (tMax - tMin);
        c2d.fillText(fmtHourShort(new Date(gms).toISOString()), gx, h - 8);
      }

      // Scroll-scrub playhead
      var scrubX = padL + clamp(scrollScrub, 0.08, 1) * plotW;
      c2d.strokeStyle = cAccent;
      c2d.globalAlpha = 0.28;
      c2d.beginPath();
      c2d.moveTo(scrubX, padT - 10);
      c2d.lineTo(scrubX, h - padB);
      c2d.stroke();
      c2d.globalAlpha = 1;

      hitTargets = [];

      // Lanes
      trackBoxes.forEach(function (tb) {
        var tr = tb.track;
        var mod = modelMap[tr.modelId];
        var col = modelColor(ctx, mod ? mod.colorSlot : 'cyan');
        var isMatch = !activeModel || tr.modelId === activeModel;
        var alpha = isMatch ? 0.92 : 0.14;
        var x1 = xOf(tb.startMs);
        var x2 = Math.max(x1 + 5, xOf(tb.endMs));
        var y = padT + tb.lane * laneH + laneH * 0.5;
        var barH = clamp(laneH * 0.44, 4, 13);

        // Faint full session span
        c2d.globalAlpha = isMatch ? 0.25 : 0.06;
        c2d.strokeStyle = col;
        c2d.lineWidth = 1.5;
        c2d.beginPath();
        c2d.moveTo(x1, y);
        c2d.lineTo(x2, y);
        c2d.stroke();

        // Active working turns
        c2d.globalAlpha = alpha;
        c2d.fillStyle = col;
        var turns = tr.workingTurns && tr.workingTurns.length ? tr.workingTurns : [[tr.startIso, tr.endIso]];
        turns.forEach(function (pair) {
          var tx1 = xOf(new Date(pair[0]).getTime());
          var tx2 = Math.max(tx1 + 4, xOf(new Date(pair[1]).getTime()));
          if (tx1 > scrubX) return;
          var drawW = Math.min(tx2, scrubX) - tx1;
          if (drawW <= 0) return;
          c2d.beginPath();
          c2d.roundRect(tx1, y - barH / 2, Math.max(3, drawW), barH, 2);
          c2d.fill();
        });

        hitTargets.push({ kind: 'track', x: x1, y: y - barH / 2 - 3, w: x2 - x1, h: barH + 6, data: tr, model: mod });
      });

      // Milestones (commits & merged PRs) along top rail
      c2d.globalAlpha = 1;
      milestones.forEach(function (m) {
        var mx = xOf(new Date(m.ts).getTime());
        if (mx > scrubX) return;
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
        if (isPr) {
          c2d.arc(mx, my, 4.2, 0, Math.PI * 2);
        } else {
          c2d.moveTo(mx, my - 3.5);
          c2d.lineTo(mx + 3.5, my);
          c2d.lineTo(mx, my + 3.5);
          c2d.lineTo(mx - 3.5, my);
          c2d.closePath();
        }
        c2d.fill();
        hitTargets.push({ kind: 'milestone', x: mx - 6, y: my - 6, w: 12, h: 12, data: m });
      });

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
      if (!hit) { if (hoverItem) { hoverItem = null; hideTooltip(tooltipEl); } return; }
      hoverItem = hit;
      if (hit.kind === 'milestone') {
        var m = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, (m.type === 'pr' ? 'PR Merged ' : 'Commit ') + m.ref, [
          m.title,
          'By: ' + m.author + ' · ' + fmtHourShort(m.ts)
        ]);
      } else {
        var tr = hit.data;
        showTooltip(tooltipEl, e.clientX, e.clientY, tr.label, [
          'Model: ' + (hit.model ? hit.model.name : tr.modelId),
          'Tokens: ' + fmtInt(tr.tokens) + ' · ' + fmtUsd(tr.equivalentUsd),
          'Actions: ' + fmtInt(tr.actionCount) + (tr.parentId ? ' · Subagent' : '')
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hoverItem = null; hideTooltip(tooltipEl); });

    render();
    ctx.cleanup(function () { ro.disconnect(); });

    return {
      setModelFilter: function (modelId) { activeModel = modelId; render(); },
      setScrub: function (p) { scrollScrub = clamp(p, 0.15, 1); render(); }
    };
  }

  /* ========================================================================
   * Exhibit 3: 24-Hour Polar Sprint Clock + Live Slats Driver
   * ====================================================================== */

  function mountSprintClock(canvas, tooltipEl, ctx, data, slatsApi) {
    var parent = canvas.parentElement;
    var c2d = canvas.getContext('2d');
    var dims = fitCanvas(canvas, parent);
    var hours = data.engine.hourlyClock || [];
    var maxTot = Math.max(1, Math.max.apply(null, hours.map(function (h) { return h.total || 0; })));
    var peakHour = data.engine.peakActivityHour;
    var hoverHour = -1, visible = true, pulseAcc = 0, pulseIdx = 0;

    function render() {
      if (!c2d) return;
      var w = dims.w, h = dims.h;
      c2d.save();
      c2d.scale(dims.dpr, dims.dpr);
      c2d.clearRect(0, 0, w, h);

      var cx = w / 2, cy = h / 2;
      var rMax = Math.max(38, Math.min(w, h) * 0.35);
      var rInner = rMax * 0.34;
      var cLine = ctx.token('--st-line-strong') || '#2d3b4e';
      var cMuted = ctx.token('--st-ink-muted') || '#93a0ae';
      var cAccent = ctx.token('--st-accent') || '#8fd8e2';
      var cTeal = ctx.token('--st-aurora-1') || '#3fcfa8';
      var cGold = ctx.token('--st-gold') || '#f0cf8c';

      // Dial rings
      [rInner, (rInner + rMax) * 0.5, rMax].forEach(function (rr) {
        c2d.strokeStyle = cLine;
        c2d.lineWidth = 1;
        c2d.beginPath();
        c2d.arc(cx, cy, rr, 0, Math.PI * 2);
        c2d.stroke();
      });

      // Late-night chaos arc (00:00 to 05:00)
      c2d.strokeStyle = cGold;
      c2d.globalAlpha = 0.25;
      c2d.lineWidth = 4;
      c2d.beginPath();
      c2d.arc(cx, cy, rMax + 7, -Math.PI / 2, -Math.PI / 2 + (5 / 24) * Math.PI * 2);
      c2d.stroke();
      c2d.globalAlpha = 1;

      hours.forEach(function (item) {
        var ang = -Math.PI / 2 + (item.hour / 24) * Math.PI * 2;
        var norm = (item.total || 0) / maxTot;
        var rOuter = rInner + norm * (rMax - rInner);
        var isPeak = item.hour === peakHour;
        var isHover = item.hour === hoverHour;
        c2d.strokeStyle = isPeak ? cGold : isHover ? cAccent : cTeal;
        c2d.lineWidth = isHover || isPeak ? 6 : 4;
        c2d.lineCap = 'round';
        c2d.globalAlpha = item.total > 0 ? (isPeak || isHover ? 1 : 0.72) : 0.16;
        c2d.beginPath();
        c2d.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
        c2d.lineTo(cx + Math.cos(ang) * Math.max(rInner + 3, rOuter), cy + Math.sin(ang) * Math.max(rInner + 3, rOuter));
        c2d.stroke();
      });

      // Hour labels (00, 06, 12, 18)
      c2d.globalAlpha = 1;
      c2d.fillStyle = cMuted;
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.textAlign = 'center';
      c2d.textBaseline = 'middle';
      [0, 6, 12, 18].forEach(function (hr) {
        var a = -Math.PI / 2 + (hr / 24) * Math.PI * 2;
        c2d.fillText(String(hr).padStart(2, '0'), cx + Math.cos(a) * (rMax + 18), cy + Math.sin(a) * (rMax + 18));
      });

      // Center peak readout
      c2d.fillStyle = cGold;
      c2d.font = '600 13px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.fillText(String(peakHour).padStart(2, '0') + ':00', cx, cy - 6);
      c2d.fillStyle = cMuted;
      c2d.font = '9px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.fillText('PEAK', cx, cy + 8);

      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);
    var io = new IntersectionObserver(function (entries) { visible = entries.some(function (e) { return e.isIntersecting; }); });
    io.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var dx = e.clientX - r.left - dims.w / 2;
      var dy = e.clientY - r.top - dims.h / 2;
      var ang = Math.atan2(dy, dx) + Math.PI / 2;
      if (ang < 0) ang += Math.PI * 2;
      var hr = Math.round((ang / (Math.PI * 2)) * 24) % 24;
      hoverHour = hr;
      render();
      var item = hours[hr];
      if (item) {
        showTooltip(tooltipEl, e.clientX, e.clientY, String(hr).padStart(2, '0') + ':00 Local Sprint Hour', [
          'Total Actions: ' + fmtInt(item.total),
          'Read ' + fmtInt(item.read) + ' · Edit ' + fmtInt(item.edit),
          'Terminal ' + fmtInt(item.terminal) + ' · Git ' + fmtInt(item.git)
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hoverHour = -1; render(); hideTooltip(tooltipEl); });

    // Pulse autonomous action bursts into the adjacent MicroSlats wall while Exhibit 3 is visible
    ctx.frame(function (dt) {
      if (!visible || !slatsApi || ctx.env.reducedMotion) return;
      pulseAcc += dt;
      if (pulseAcc > 0.65) {
        pulseAcc = 0;
        var activeHrs = hours.filter(function (h) { return h.total > 0; });
        if (activeHrs.length) {
          var sample = activeHrs[pulseIdx % activeHrs.length];
          pulseIdx++;
          slatsApi.pulseBurst((sample.hour + 0.5) / 24, 0.7 + (sample.total / maxTot) * 0.8);
        }
      }
    });

    render();
    ctx.cleanup(function () { ro.disconnect(); io.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 4 Beat A: Mirrored Code Churn River
   * ====================================================================== */

  function mountChurnRiver(canvas, tooltipEl, ctx, data) {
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

      var padL = 56, padR = 24, padT = 26, padB = 30;
      var plotW = Math.max(40, w - padL - padR);
      var plotH = Math.max(60, h - padT - padB);
      var midY = padT + plotH * 0.62;
      var maxAdd = Math.max(1, Math.max.apply(null, series.map(function (s) { return s.cumAdded; })));
      var maxDel = Math.max(1, Math.max.apply(null, series.map(function (s) { return s.cumDeleted; })));
      var upScale = (midY - padT) / maxAdd;
      var dnScale = Math.max((h - padB - midY) / maxDel, upScale * 0.35);
      var scale = Math.min(upScale, dnScale);

      var cAdd = ctx.token('--st-aurora-1') || '#3fcfa8';
      var cDel = ctx.token('--st-coral') || '#e58278';
      var cNet = ctx.token('--st-ink') || '#eef2f6';
      var cLine = ctx.token('--st-line-strong') || '#2d3b4e';
      var cMuted = ctx.token('--st-ink-muted') || '#93a0ae';

      // Zero line
      c2d.strokeStyle = cLine;
      c2d.lineWidth = 1;
      c2d.beginPath();
      c2d.moveTo(padL, midY);
      c2d.lineTo(w - padR, midY);
      c2d.stroke();

      c2d.fillStyle = cMuted;
      c2d.font = '10px ' + (ctx.token('--font-mono') || 'monospace');
      c2d.textAlign = 'right';
      c2d.fillText('+' + fmtInt(maxAdd), padL - 8, padT + 8);
      c2d.fillText('0', padL - 8, midY + 3);
      c2d.fillText('-' + fmtInt(maxDel), padL - 8, h - padB);

      function xAt(i) { return padL + (i / Math.max(1, series.length - 1)) * plotW; }

      // Added river above zero
      c2d.beginPath();
      c2d.moveTo(xAt(0), midY);
      series.forEach(function (s, i) { c2d.lineTo(xAt(i), midY - s.cumAdded * upScale); });
      c2d.lineTo(xAt(series.length - 1), midY);
      c2d.closePath();
      c2d.fillStyle = cAdd;
      c2d.globalAlpha = 0.22;
      c2d.fill();

      c2d.beginPath();
      series.forEach(function (s, i) {
        if (i === 0) c2d.moveTo(xAt(i), midY - s.cumAdded * upScale);
        else c2d.lineTo(xAt(i), midY - s.cumAdded * upScale);
      });
      c2d.globalAlpha = 0.85;
      c2d.strokeStyle = cAdd;
      c2d.lineWidth = 1.6;
      c2d.stroke();

      // Deleted river mirrored below zero
      var delCap = (h - padB - midY) * 0.92;
      c2d.beginPath();
      c2d.moveTo(xAt(0), midY);
      series.forEach(function (s, i) {
        var dy = Math.min(delCap, s.cumDeleted * Math.max(scale, (delCap / maxDel)));
        c2d.lineTo(xAt(i), midY + dy);
      });
      c2d.lineTo(xAt(series.length - 1), midY);
      c2d.closePath();
      c2d.fillStyle = cDel;
      c2d.globalAlpha = 0.28;
      c2d.fill();

      c2d.beginPath();
      series.forEach(function (s, i) {
        var dy = Math.min(delCap, s.cumDeleted * Math.max(scale, (delCap / maxDel)));
        if (i === 0) c2d.moveTo(xAt(i), midY + dy);
        else c2d.lineTo(xAt(i), midY + dy);
      });
      c2d.globalAlpha = 0.9;
      c2d.strokeStyle = cDel;
      c2d.lineWidth = 1.5;
      c2d.stroke();

      // Net surviving curve
      c2d.beginPath();
      series.forEach(function (s, i) {
        var ny = midY - s.netLines * upScale;
        if (i === 0) c2d.moveTo(xAt(i), ny);
        else c2d.lineTo(xAt(i), ny);
      });
      c2d.globalAlpha = 0.95;
      c2d.strokeStyle = cNet;
      c2d.lineWidth = 2;
      c2d.stroke();

      if (hoverIdx >= 0 && series[hoverIdx]) {
        var hx = xAt(hoverIdx);
        var hs = series[hoverIdx];
        c2d.globalAlpha = 0.6;
        c2d.strokeStyle = ctx.token('--st-gold') || '#f0cf8c';
        c2d.setLineDash([3, 3]);
        c2d.beginPath();
        c2d.moveTo(hx, padT);
        c2d.lineTo(hx, h - padB);
        c2d.stroke();
        c2d.setLineDash([]);
        c2d.globalAlpha = 1;
        c2d.fillStyle = ctx.token('--st-gold') || '#f0cf8c';
        c2d.beginPath();
        c2d.arc(hx, midY - hs.netLines * upScale, 4.5, 0, Math.PI * 2);
        c2d.fill();
      }
      c2d.restore();
    }

    var ro = new ResizeObserver(function () { dims = fitCanvas(canvas, parent); render(); });
    ro.observe(parent);

    ctx.on(canvas, 'pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var u = clamp((e.clientX - r.left - 56) / Math.max(1, r.width - 80), 0, 1);
      hoverIdx = Math.round(u * (series.length - 1));
      render();
      var s = series[hoverIdx];
      if (s) {
        showTooltip(tooltipEl, e.clientX, e.clientY, 'Commit ' + s.sha, [
          'Cumulative Added: +' + fmtInt(s.cumAdded),
          'Cumulative Deleted: -' + fmtInt(s.cumDeleted),
          'Net Surviving: ' + fmtInt(s.netLines) + ' lines'
        ]);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hoverIdx = -1; render(); hideTooltip(tooltipEl); });

    render();
    ctx.cleanup(function () { ro.disconnect(); });
  }

  /* ========================================================================
   * Exhibit 4 Beat B: Interactive Zoomable Squarified Repo Treemap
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
      var sum = row.reduce(function (s, r) { return s + r.a; }, 0);
      var off = 0;
      if (horiz) {
        var rowH = sum / rw;
        row.forEach(function (r) {
          var cw = r.a / rowH;
          rects.push({ item: r.item, x: rx + off, y: ry, w: cw, h: rowH });
          off += cw;
        });
        return { x: rx, y: ry + rowH, w: rw, h: rh - rowH };
      }
      var colW = sum / rh;
      row.forEach(function (r) {
        var ch = r.a / colW;
        rects.push({ item: r.item, x: rx, y: ry + off, w: colW, h: ch });
        off += ch;
      });
      return { x: rx + colW, y: ry, w: rw - colW, h: rh };
    }

    var rem = scaled, box = { x: x, y: y, w: w, h: h };
    while (rem.length) {
      var horiz = box.w < box.h;
      var side = Math.min(box.w, box.h);
      var row = [rem[0]], idx = 1;
      while (idx < rem.length) {
        var nextRow = row.concat([rem[idx]]);
        if (worstRatio(nextRow, side) <= worstRatio(row, side)) {
          row = nextRow; idx++;
        } else break;
      }
      box = layoutRow(row, box.x, box.y, box.w, box.h, horiz);
      rem = rem.slice(idx);
    }
    return rects;
  }

  function mountRepoTreemap(container, breadcrumbEl, tooltipEl, ctx, data, playClick) {
    var rootTree = data.codebase.tree;
    var currentPath = [];
    var hideVendor = false;

    function resolveNode() {
      var node = rootTree;
      currentPath.forEach(function (name) {
        var found = (node.children || []).find(function (c) { return c.name === name; });
        if (found) node = found;
      });
      return node;
    }

    function heatColor(edits, isVendor) {
      if (isVendor) return ctx.token('--st-surface-2') || '#111822';
      if (edits >= 5) return ctx.token('--st-coral') || '#e58278';
      if (edits >= 3) return ctx.token('--st-gold') || '#f0cf8c';
      if (edits >= 2) return ctx.token('--st-aurora-1') || '#3fcfa8';
      return ctx.token('--st-aurora-3') || '#22466e';
    }

    function renderBreadcrumbs() {
      breadcrumbEl.innerHTML = '';
      var rootBtn = document.createElement('button');
      rootBtn.type = 'button';
      rootBtn.className = 'st-crumb-btn';
      rootBtn.textContent = 'repo/';
      rootBtn.addEventListener('click', function () { currentPath = []; if (playClick) playClick(); render(); });
      breadcrumbEl.appendChild(rootBtn);

      currentPath.forEach(function (seg, idx) {
        breadcrumbEl.appendChild(document.createTextNode('/'));
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'st-crumb-btn';
        b.textContent = seg;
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

      container.innerHTML = '';
      var w = container.clientWidth, h = container.clientHeight;
      if (!w || !h || !children.length) return;

      var rects = squarify(children, 0, 0, w, h);
      rects.forEach(function (r) {
        var it = r.item;
        var isDir = Array.isArray(it.children) && it.children.length > 0;
        var isVendor = it.path === 'vendor' || it.path.indexOf('vendor/') === 0;
        var tile = document.createElement('div');
        tile.className = 'st-tile' + (isVendor ? ' st-tile--vendor' : '');
        tile.style.left = r.x.toFixed(1) + 'px';
        tile.style.top = r.y.toFixed(1) + 'px';
        tile.style.width = Math.max(0, r.w).toFixed(1) + 'px';
        tile.style.height = Math.max(0, r.h).toFixed(1) + 'px';
        tile.style.backgroundColor = heatColor(it.edits || 1, isVendor);

        if (r.w > 48 && r.h > 26) {
          var nm = document.createElement('div');
          nm.className = 'st-tile-name';
          nm.textContent = it.name + (isDir ? '/' : '');
          tile.appendChild(nm);
        }
        if (r.w > 70 && r.h > 44) {
          var mt = document.createElement('div');
          mt.className = 'st-tile-meta';
          mt.textContent = fmtInt(it.lines) + ' ln · ' + fmtInt(it.edits) + ' ed';
          tile.appendChild(mt);
        }

        tile.addEventListener('pointermove', function (e) {
          showTooltip(tooltipEl, e.clientX, e.clientY, it.path + (isDir ? '/' : ''), [
            'Lines: ' + fmtInt(it.lines),
            'Edits: ' + fmtInt(it.edits) + ' · Churn: ' + fmtInt(it.churn),
            isDir ? 'Click to drill into folder' : 'File leaf'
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
    mountAuroraWaveform: mountAuroraWaveform,
    mountSwarmTimeline: mountSwarmTimeline,
    mountSprintClock: mountSprintClock,
    mountChurnRiver: mountChurnRiver,
    mountRepoTreemap: mountRepoTreemap
  };
})();
