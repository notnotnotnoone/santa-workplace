/*
 * core/dev/dev-screen.js: Chromebook 1366x648 Frame, Safe-Corner Overlay & Overflow Alarm (Tab 2).
 */
(function () {
  'use strict';

  var D = window.NOEL_DEV;
  if (!D) return;

  var activePreset = 'full'; // 'full' | 'chromebook' | 'phone'
  var safeZoneOn = false;
  var highlightOverflow = true;
  var lastCollisions = [];
  var lastOverflows = [];

  var PRESETS = {
    full: null,
    chromebook: { w: 1366, h: 648, label: 'Chromebook 1366x648' },
    phone: { w: 390, h: 844, label: 'Phone 390x844' }
  };

  var safeZoneEl = D.el('div', { class: 'noel-dev__safe-zone', hidden: true, text: 'PUT DOWN SAFE (150x64)' });
  var frameBannerEl = D.el('div', { class: 'noel-dev__frame-banner', hidden: true, text: '' });
  D.root.appendChild(safeZoneEl);
  D.root.appendChild(frameBannerEl);

  var applying = false;
  function applyViewport(preset) {
    if (applying) return;
    applying = true;
    activePreset = preset;
    var spec = PRESETS[preset];
    var desk = document.getElementById('desk');
    if (!desk) { applying = false; return; }

    if (!spec) {
      document.documentElement.classList.remove('noel-dev-framed');
      desk.style.width = '';
      desk.style.height = '';
      desk.style.transform = '';
      frameBannerEl.hidden = true;
    } else {
      document.documentElement.classList.add('noel-dev-framed');
      var availW = Math.max(320, window.innerWidth - 24);
      var availH = Math.max(320, window.innerHeight - 40);
      var scale = Math.min(1, availW / spec.w, availH / spec.h);
      desk.style.width = spec.w + 'px';
      desk.style.height = spec.h + 'px';
      desk.style.transform = 'translate(-50%, -50%) scale(' + scale.toFixed(4) + ')';
      frameBannerEl.textContent = spec.label + (scale < 0.999 ? ' @ ' + Math.round(scale * 100) + '%' : ' @ 100%');
      frameBannerEl.hidden = false;
    }
    try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignore */ }
    applying = false;
  }

  window.addEventListener('resize', function () {
    if (activePreset !== 'full') applyViewport(activePreset);
  });

  function describeEl(node) {
    if (!node) return 'unknown';
    var tag = node.tagName ? node.tagName.toLowerCase() : 'node';
    var cls = typeof node.className === 'string' && node.className.trim()
      ? '.' + node.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
    var txt = (node.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return tag + cls + (txt ? ' "' + txt + '"' : '');
  }

  function scanSafeCorner() {
    var hits = [];
    var desk = document.getElementById('desk');
    var deskRect = desk ? desk.getBoundingClientRect() : { left: 0, top: 0 };
    var zoneLeft = deskRect.left;
    var zoneTop = deskRect.top;
    var zoneRight = zoneLeft + 150;
    var zoneBottom = zoneTop + 64;

    // Position the visual overlay relative to #desk
    safeZoneEl.style.left = zoneLeft + 'px';
    safeZoneEl.style.top = zoneTop + 'px';

    var roots = document.querySelectorAll('.app-root');
    for (var r = 0; r < roots.length; r++) {
      var nodes = roots[r].querySelectorAll('button, a, [role="button"], input, select');
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        var rect = n.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) continue;
        var st = getComputedStyle(n);
        if (st.visibility === 'hidden' || st.display === 'none' || st.opacity === '0') continue;
        if (rect.left < zoneRight && rect.right > zoneLeft && rect.top < zoneBottom && rect.bottom > zoneTop) {
          var ox = Math.round(Math.min(rect.right, zoneRight) - Math.max(rect.left, zoneLeft));
          var oy = Math.round(Math.min(rect.bottom, zoneBottom) - Math.max(rect.top, zoneTop));
          hits.push({ desc: describeEl(n), overlap: ox + 'x' + oy + 'px' });
        }
      }
    }
    lastCollisions = hits;
    return hits;
  }

  function clearOverflowOutlines() {
    var prev = document.querySelectorAll('.noel-dev-overflow-hit');
    for (var i = 0; i < prev.length; i++) prev[i].classList.remove('noel-dev-overflow-hit');
  }

  function scanOverflow() {
    clearOverflowOutlines();
    var hits = [];
    var docDiff = Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (docDiff > 0) {
      hits.push({ where: 'document', px: docDiff });
    }

    var roots = document.querySelectorAll('.app-root');
    for (var r = 0; r < roots.length; r++) {
      var root = roots[r];
      var rootRect = root.getBoundingClientRect();
      var diff = Math.round(root.scrollWidth - root.clientWidth);
      if (diff > 0) {
        hits.push({ where: describeEl(root), px: diff });
        var children = root.querySelectorAll('*');
        var flagged = 0;
        for (var i = 0; i < children.length && flagged < 6; i++) {
          var c = children[i];
          var cr = c.getBoundingClientRect();
          if (cr.width > 0 && cr.right > rootRect.right + 1) {
            if (highlightOverflow) c.classList.add('noel-dev-overflow-hit');
            hits.push({ where: describeEl(c), px: Math.round(cr.right - rootRect.right) });
            flagged++;
          }
        }
      }
    }
    lastOverflows = hits;
    return hits;
  }

  D.registerTab({
    id: 'screen',
    label: 'Screen',
    order: 2,
    mount: function (root) {
      var el = D.el;

      var sizeReadout = el('span', { class: 'noel-dev__badge', text: window.innerWidth + 'x' + window.innerHeight });

      var btnFull = el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--active', text: 'Full Window' });
      var btnCb = el('button', { type: 'button', class: 'noel-dev__btn', text: 'Chromebook 1366x648' });
      var btnPhone = el('button', { type: 'button', class: 'noel-dev__btn', text: 'Phone 390x844' });

      function setPreset(p) {
        applyViewport(p);
        btnFull.classList.toggle('noel-dev__btn--active', p === 'full');
        btnCb.classList.toggle('noel-dev__btn--active', p === 'chromebook');
        btnPhone.classList.toggle('noel-dev__btn--active', p === 'phone');
      }
      btnFull.addEventListener('click', function () { setPreset('full'); });
      btnCb.addEventListener('click', function () { setPreset('chromebook'); });
      btnPhone.addEventListener('click', function () { setPreset('phone'); });

      var vpCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Viewport Simulator' }),
          sizeReadout
        ]),
        el('div', { class: 'noel-dev__row' }, [btnFull, btnCb, btnPhone])
      ]);

      var safeBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Safe-Corner Overlay: OFF',
        onClick: function () {
          safeZoneOn = !safeZoneOn;
          safeZoneEl.hidden = !safeZoneOn;
          safeBtn.textContent = safeZoneOn ? 'Safe-Corner Overlay: ON' : 'Safe-Corner Overlay: OFF';
          safeBtn.classList.toggle('noel-dev__btn--active', safeZoneOn);
          refreshChecks();
        }
      });

      var hlBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn noel-dev__btn--active',
        text: 'Outline Overflows: ON',
        onClick: function () {
          highlightOverflow = !highlightOverflow;
          hlBtn.textContent = highlightOverflow ? 'Outline Overflows: ON' : 'Outline Overflows: OFF';
          hlBtn.classList.toggle('noel-dev__btn--active', highlightOverflow);
          if (!highlightOverflow) clearOverflowOutlines();
          else refreshChecks();
        }
      });

      var rescanBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Scan Now',
        onClick: function () { refreshChecks(); }
      });

      var colLog = el('div', { class: 'noel-dev__log' });
      var ovfLog = el('div', { class: 'noel-dev__log' });

      var colCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'Top-Left Put-Down Collision (150x64)' }),
        el('div', { class: 'noel-dev__row' }, [safeBtn, rescanBtn]),
        colLog
      ]);

      var ovfCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'Horizontal Overflow Alarm' }),
        el('div', { class: 'noel-dev__row' }, [hlBtn]),
        ovfLog
      ]);

      root.appendChild(vpCard);
      root.appendChild(colCard);
      root.appendChild(ovfCard);

      function refreshChecks() {
        var desk = document.getElementById('desk');
        var rect = desk ? desk.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
        sizeReadout.textContent = Math.round(rect.width) + 'x' + Math.round(rect.height);

        var cols = scanSafeCorner();
        colLog.innerHTML = '';
        if (!cols.length) {
          colLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--ok', text: 'Clear: no app controls overlap the 150x64 top-left Put Down zone.' }));
        } else {
          cols.forEach(function (c) {
            colLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--bad' }, [
              el('span', { text: c.desc }),
              el('span', { text: c.overlap })
            ]));
          });
        }

        var ovfs = scanOverflow();
        ovfLog.innerHTML = '';
        if (!ovfs.length) {
          ovfLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--ok', text: 'Clear: 0px horizontal overflow detected.' }));
        } else {
          ovfs.forEach(function (o) {
            ovfLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--bad' }, [
              el('span', { text: o.where }),
              el('span', { text: '+' + o.px + 'px' })
            ]));
          });
        }
      }

      setInterval(function () {
        if (D.isOpen() || safeZoneOn) refreshChecks();
      }, 700);
      refreshChecks();
    }
  });

  D.registerReport('Screen & Collisions', function () {
    return [
      '- Active Preset: ' + activePreset,
      '- Top-Left Safe-Zone Collisions: ' + (lastCollisions.length ? lastCollisions.map(function (c) { return c.desc + ' (' + c.overlap + ')'; }).join('; ') : 'none'),
      '- Horizontal Overflows: ' + (lastOverflows.length ? lastOverflows.map(function (o) { return o.where + ' (+' + o.px + 'px)'; }).join('; ') : 'none')
    ].join('\n');
  });
})();
