/*
 * core/dev/dev-perf.js: Uncapped FPS & Chromebook Stutter Detector (Tab 1).
 * Measures both Actual FPS and true per-frame JS/WebGL work time ("Headroom FPS")
 * so a 200 -> 60 FPS drop on a fast laptop is caught before it becomes 60 -> 10 FPS on a Chromebook.
 */
(function () {
  'use strict';

  var D = window.NOEL_DEV;
  if (!D) return;

  var nativeRAF = window.requestAnimationFrame.bind(window);
  var nativeCAF = window.cancelAnimationFrame.bind(window);

  var uncapped = false;
  var cbMultiplier = 4; // estimated Chromebook slowdown factor
  var cpuDragMs = 0;    // optional "Chromebook Feel" busy-wait per frame

  var nextId = 1;
  var queue = {};
  var orderedIds = [];
  var pumpScheduled = false;

  var channel = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
  if (channel) {
    channel.port1.onmessage = function () {
      pumpScheduled = false;
      runFrame(performance.now());
    };
  }

  function schedulePump() {
    if (pumpScheduled) return;
    pumpScheduled = true;
    if (uncapped) {
      if (channel) channel.port2.postMessage(0);
      else setTimeout(function () { pumpScheduled = false; runFrame(performance.now()); }, 0);
    } else {
      nativeRAF(function (ts) {
        pumpScheduled = false;
        runFrame(ts);
      });
    }
  }

  /* ------------------------------------------------------------------ frame metrics */

  var HISTORY_LEN = 120;
  var workHistory = [];
  var frameHistory = [];
  var hitches = [];
  var lastFrameTs = performance.now();
  var fpsFrames = 0;
  var fpsWindowStart = performance.now();
  var actualFps = 0;
  var avgWorkMs = 2;
  var baselineWorkMs = 2;
  var peakWorkMs = 0;
  var stutterStatus = 'ok';
  var lastStutterAt = 0;
  var pendingOpen = null; // { id, startedAt, maxFrameMs }

  function recordHitch(label, workMs, frameMs) {
    var estCb = Math.max(1, Math.round(1000 / Math.max(workMs * cbMultiplier, 1)));
    var item = {
      at: new Date().toLocaleTimeString(),
      label: label,
      workMs: Math.round(workMs * 10) / 10,
      frameMs: Math.round(frameMs * 10) / 10,
      estCb: estCb
    };
    hitches.unshift(item);
    if (hitches.length > 40) hitches.pop();
    D.emit('hitch', item);
  }

  function runFrame(ts) {
    var frameMs = Math.max(0.1, ts - lastFrameTs);
    lastFrameTs = ts;

    var ids = orderedIds.splice(0, orderedIds.length);
    var workStart = performance.now();

    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var fn = queue[id];
      if (!fn) continue;
      delete queue[id];
      try { fn(ts); } catch (e) { console.error(e); }
    }

    // Optional calibrated "Chromebook Feel" drag
    if (cpuDragMs > 0) {
      var targetEnd = performance.now() + cpuDragMs;
      while (performance.now() < targetEnd) { /* calibrated drag */ }
    }

    var workMs = Math.max(0.1, performance.now() - workStart);

    workHistory.push(workMs);
    if (workHistory.length > HISTORY_LEN) workHistory.shift();
    frameHistory.push(frameMs);
    if (frameHistory.length > HISTORY_LEN) frameHistory.shift();

    // Rolling baseline (slow EMA when not spiking)
    avgWorkMs = avgWorkMs * 0.88 + workMs * 0.12;
    if (workMs < baselineWorkMs * 2) {
      baselineWorkMs = baselineWorkMs * 0.96 + workMs * 0.04;
    }
    if (workMs > peakWorkMs) peakWorkMs = workMs;

    if (pendingOpen) {
      if (frameMs > pendingOpen.maxFrameMs) pendingOpen.maxFrameMs = frameMs;
      if (workMs > pendingOpen.maxWorkMs) pendingOpen.maxWorkMs = workMs;
    }

    // Stutter detection: catches 200 -> 60 effective FPS (e.g. 4ms -> 16ms) AND hard >50ms hitches
    var now = performance.now();
    var isHardHitch = frameMs > 50 || workMs > 30;
    var isChromebookDip = workMs > Math.max(11, baselineWorkMs * 2.5);

    if (isHardHitch) {
      stutterStatus = 'bad';
      lastStutterAt = now;
      recordHitch('Hard hitch', workMs, frameMs);
    } else if (isChromebookDip && now - lastStutterAt > 600) {
      stutterStatus = 'warn';
      lastStutterAt = now;
      recordHitch('Chromebook dip', workMs, frameMs);
    } else if (now - lastStutterAt > 1500) {
      stutterStatus = 'ok';
    }

    fpsFrames++;
    if (ts - fpsWindowStart >= 400) {
      actualFps = Math.round((fpsFrames * 1000) / (ts - fpsWindowStart));
      fpsFrames = 0;
      fpsWindowStart = ts;
      var headroom = Math.min(999, Math.round(1000 / Math.max(avgWorkMs, 0.25)));
      D.setPill({ fps: actualFps, headroom: headroom, status: stutterStatus, uncapped: uncapped });
    }

    // Keep measuring even if no app rAF is active while HUD is alive
    if (orderedIds.length > 0) schedulePump();
  }

  window.requestAnimationFrame = function (cb) {
    var id = nextId++;
    queue[id] = cb;
    orderedIds.push(id);
    schedulePump();
    return id;
  };

  window.cancelAnimationFrame = function (id) {
    if (queue[id]) delete queue[id];
  };

  // Heartbeat loop so FPS/headroom stays live even on quiet screens
  function heartbeat() {
    window.requestAnimationFrame(heartbeat);
  }
  window.requestAnimationFrame(heartbeat);

  /* ------------------------------------------------------------------ app open/close hitch timer */

  function hookAppLifecycle() {
    if (!window.NOEL || !NOEL.open || NOEL.open._devPerfWrapped) return;
    var origOpen = NOEL.open;
    NOEL.open = function (id, opts) {
      pendingOpen = { id: id, startedAt: performance.now(), maxFrameMs: 0, maxWorkMs: 0 };
      var t0 = performance.now();
      var res = origOpen.apply(this, arguments);
      var syncMs = performance.now() - t0;
      if (syncMs > 16) recordHitch('Open ' + id + ' (sync)', syncMs, syncMs);
      setTimeout(function () {
        if (pendingOpen && pendingOpen.id === id) {
          var total = Math.round(performance.now() - pendingOpen.startedAt);
          if (pendingOpen.maxFrameMs > 20 || pendingOpen.maxWorkMs > 12) {
            recordHitch('Open ' + id + ' (' + total + 'ms)', pendingOpen.maxWorkMs, pendingOpen.maxFrameMs);
          }
          pendingOpen = null;
        }
      }, 650);
      return res;
    };
    NOEL.open._devPerfWrapped = true;
  }
  hookAppLifecycle();
  if (window.NOEL && NOEL.ready) NOEL.ready.then(hookAppLifecycle);

  /* ------------------------------------------------------------------ Tab UI */

  D.registerTab({
    id: 'perf',
    label: 'Perf',
    order: 1,
    mount: function (root) {
      var el = D.el;

      var vActual = el('div', { class: 'noel-dev__stat-value', text: '--' });
      var vHeadroom = el('div', { class: 'noel-dev__stat-value noel-dev__stat-value--accent', text: '--' });
      var vWork = el('div', { class: 'noel-dev__stat-value', text: '-- ms' });
      var vEstCb = el('div', { class: 'noel-dev__stat-value noel-dev__stat-value--ok', text: '--' });

      var statsCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'FPS & Uncapped Headroom' }),
          el('span', { class: 'noel-dev__badge', text: 'Est. CB = Headroom / ' + cbMultiplier + 'x' })
        ]),
        el('div', { class: 'noel-dev__grid noel-dev__grid--4' }, [
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Actual FPS' }), vActual]),
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Headroom*' }), vHeadroom]),
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Work Time' }), vWork]),
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Est. CB FPS' }), vEstCb])
        ])
      ]);

      var uncapBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Uncapped Loop: OFF',
        onClick: function () {
          uncapped = !uncapped;
          uncapBtn.textContent = uncapped ? 'Uncapped Loop: ON' : 'Uncapped Loop: OFF';
          uncapBtn.classList.toggle('noel-dev__btn--active', uncapped);
          D.setPill({ uncapped: uncapped });
        }
      });

      var copyFlagsBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Copy Chrome VSync-Off Flags',
        onClick: function () {
          D.copyText('chrome.exe --disable-frame-rate-limit --disable-gpu-vsync');
          copyFlagsBtn.textContent = 'Copied Chrome Flags!';
          setTimeout(function () { copyFlagsBtn.textContent = 'Copy Chrome VSync-Off Flags'; }, 1600);
        }
      });

      var dragSelect = el('select', { class: 'noel-dev__select' }, [
        el('option', { value: '0', text: 'Chromebook Feel: Off' }),
        el('option', { value: '4', text: 'CB Feel: +4ms/frame' }),
        el('option', { value: '8', text: 'CB Feel: +8ms/frame' }),
        el('option', { value: '12', text: 'CB Feel: +12ms/frame (Heavy)' })
      ]);
      dragSelect.addEventListener('change', function () { cpuDragMs = Number(dragSelect.value) || 0; });

      var multSelect = el('select', { class: 'noel-dev__select' }, [
        el('option', { value: '3', text: 'CB Scale: 3x slower' }),
        el('option', { value: '4', selected: 'selected', text: 'CB Scale: 4x slower' }),
        el('option', { value: '5', text: 'CB Scale: 5x slower' })
      ]);
      multSelect.addEventListener('change', function () {
        cbMultiplier = Number(multSelect.value) || 4;
        statsCard.querySelector('.noel-dev__badge').textContent = 'Est. CB = Headroom / ' + cbMultiplier + 'x';
      });

      var controlsCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'Uncapped & Chromebook Stress' }),
        el('div', { class: 'noel-dev__row' }, [uncapBtn, copyFlagsBtn]),
        el('div', { class: 'noel-dev__row' }, [dragSelect, multSelect])
      ]);

      var canvas = el('canvas', { class: 'noel-dev__canvas', width: '380', height: '64' });
      var ctx2d = canvas.getContext('2d');
      var vWebgl = el('div', { class: 'noel-dev__muted', text: 'Canvases: --' });

      var graphCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Frame Work Sparkline (16.7ms line)' }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--sm',
            text: 'Reset Peak',
            onClick: function () { peakWorkMs = 0; hitches.length = 0; renderHitches(); }
          })
        ]),
        canvas,
        vWebgl
      ]);

      var hitchLog = el('div', { class: 'noel-dev__log' });
      var hitchCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Stutter & App Open/Close Hitch Log' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Clear', onClick: function () { hitches.length = 0; renderHitches(); } })
        ]),
        hitchLog
      ]);

      root.appendChild(statsCard);
      root.appendChild(controlsCard);
      root.appendChild(graphCard);
      root.appendChild(hitchCard);

      function renderHitches() {
        hitchLog.innerHTML = '';
        if (!hitches.length) {
          hitchLog.appendChild(el('div', { class: 'noel-dev__muted', text: 'No stutters caught yet. Try opening an app or enabling Uncapped Loop.' }));
          return;
        }
        hitches.slice(0, 15).forEach(function (h) {
          var cls = h.frameMs > 50 || h.workMs > 30 ? 'noel-dev__log-row--bad' : 'noel-dev__log-row--warn';
          hitchLog.appendChild(el('div', { class: 'noel-dev__log-row ' + cls }, [
            el('span', { text: '[' + h.at + '] ' + h.label }),
            el('span', { text: 'work ' + h.workMs + 'ms / frame ' + h.frameMs + 'ms (~' + h.estCb + ' CB fps)' })
          ]));
        });
      }
      renderHitches();
      D.on('hitch', renderHitches);

      function drawGraph() {
        if (!ctx2d) return;
        var w = canvas.width;
        var h = canvas.height;
        ctx2d.clearRect(0, 0, w, h);

        // 16.7ms reference line (max scale = 33.3ms)
        var maxMs = 33.3;
        var lineY = h - (16.7 / maxMs) * h;
        ctx2d.strokeStyle = 'rgba(251, 191, 36, 0.35)';
        ctx2d.setLineDash([4, 4]);
        ctx2d.beginPath();
        ctx2d.moveTo(0, lineY);
        ctx2d.lineTo(w, lineY);
        ctx2d.stroke();
        ctx2d.setLineDash([]);

        var bw = w / HISTORY_LEN;
        for (var i = 0; i < workHistory.length; i++) {
          var ms = workHistory[i];
          var bh = Math.min(h, (ms / maxMs) * h);
          ctx2d.fillStyle = ms > 16.7 ? '#f87171' : ms > 8 ? '#fbbf24' : '#34d399';
          ctx2d.fillRect(i * bw, h - bh, Math.max(1, bw - 0.8), bh);
        }
      }

      setInterval(function () {
        if (!D.isOpen()) return;
        var headroom = Math.min(999, Math.round(1000 / Math.max(avgWorkMs, 0.25)));
        var estCb = Math.round(headroom / cbMultiplier);
        vActual.textContent = String(actualFps);
        vHeadroom.textContent = String(headroom);
        vWork.textContent = (Math.round(avgWorkMs * 10) / 10) + 'ms (pk ' + (Math.round(peakWorkMs * 10) / 10) + ')';
        vEstCb.textContent = '~' + estCb;
        vEstCb.className = 'noel-dev__stat-value ' + (estCb < 25 ? 'noel-dev__stat-value--bad' : estCb < 45 ? 'noel-dev__stat-value--warn' : 'noel-dev__stat-value--ok');

        var canvases = document.querySelectorAll('canvas:not(.noel-dev__canvas)').length;
        var decs = window.NOEL && NOEL.desk3d && NOEL.desk3d._debug ? NOEL.desk3d._debug.decorations() : null;
        var tris = 0;
        if (Array.isArray(decs)) {
          decs.forEach(function (d) { if (d && d.triangles) tris += d.triangles; });
        }
        vWebgl.textContent = 'Page canvases: ' + canvases + (tris ? ' | 3D desk deco tris: ' + tris.toLocaleString() : '') + ' | Baseline work: ' + (Math.round(baselineWorkMs * 10) / 10) + 'ms';
        drawGraph();
      }, 250);
    }
  });

  D.registerReport('Performance', function () {
    var headroom = Math.min(999, Math.round(1000 / Math.max(avgWorkMs, 0.25)));
    return [
      '- Actual FPS: ' + actualFps + (uncapped ? ' (Uncapped Loop ON)' : ' (VSync)'),
      '- Headroom FPS: ' + headroom + ' (avg work ' + (Math.round(avgWorkMs * 10) / 10) + 'ms, peak ' + (Math.round(peakWorkMs * 10) / 10) + 'ms)',
      '- Est. Chromebook FPS (' + cbMultiplier + 'x): ~' + Math.round(headroom / cbMultiplier),
      '- Recent Hitches (' + hitches.length + '): ' + (hitches.slice(0, 5).map(function (h) { return h.label + ' ' + h.workMs + 'ms/' + h.frameMs + 'ms'; }).join('; ') || 'none')
    ].join('\n');
  });
})();
