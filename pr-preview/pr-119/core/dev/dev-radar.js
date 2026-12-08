/*
 * core/dev/dev-radar.js: Submission Health Radar — Errors, Offline Network Guard, Leaks & Emoji Scanner (Tab 6).
 */
(function () {
  'use strict';

  var D = window.NOEL_DEV;
  if (!D) return;

  var errors = [];
  var netAlerts = [];
  var leaks = [];
  var emojiHits = [];
  var strictOffline = location.protocol === 'file:';

  function pushError(kind, msg) {
    var item = { at: new Date().toLocaleTimeString(), kind: kind, msg: String(msg || '').slice(0, 220) };
    errors.unshift(item);
    if (errors.length > 50) errors.pop();
    D.setPill({ errors: errors.length });
    D.emit('error', item);
  }

  // Wrap console.error
  var origConsoleError = console.error;
  if (typeof origConsoleError === 'function' && !origConsoleError._noelDevWrapped) {
    console.error = function () {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) {
        var a = arguments[i];
        parts.push(a instanceof Error ? a.message : typeof a === 'object' ? String(a) : String(a));
      }
      var joined = parts.join(' ');
      pushError(joined.indexOf('[NOEL]') !== -1 ? 'NOEL' : 'console.error', joined);
      return origConsoleError.apply(this, arguments);
    };
    console.error._noelDevWrapped = true;
  }

  window.addEventListener('error', function (ev) {
    pushError('Uncaught', (ev && ev.message) || 'Runtime error');
  });

  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    pushError('Promise', r && r.message ? r.message : String(r || 'Unhandled rejection'));
  });

  // Offline network guard
  D.on('network', function (entry) {
    if (!entry || entry.mocked) return;
    if (strictOffline) {
      netAlerts.unshift(entry);
      if (netAlerts.length > 30) netAlerts.pop();
      D.setPill({ net: netAlerts.length });
    }
  });

  // App open/close subscription leak detector
  var baselineSubs = {};
  function wireLeakWatcher() {
    if (!window.NOEL || !NOEL.open || NOEL.open._devLeakWrapped) return;
    var origOpen = NOEL.open;
    NOEL.open = function (id) {
      if (NOEL._debug && typeof NOEL._debug.subscriptions === 'function') {
        baselineSubs[id] = NOEL._debug.subscriptions();
      }
      return origOpen.apply(this, arguments);
    };
    NOEL.open._devLeakWrapped = true;

    NOEL.events.on('app:closed', function (p) {
      if (!p || !p.id || baselineSubs[p.id] === undefined) return;
      var before = baselineSubs[p.id];
      delete baselineSubs[p.id];
      setTimeout(function () {
        var after = NOEL._debug ? NOEL._debug.subscriptions() : before;
        var delta = after - before;
        leaks.unshift({ at: new Date().toLocaleTimeString(), id: p.id, delta: delta });
        if (leaks.length > 20) leaks.pop();
        D.emit('leak', { id: p.id, delta: delta });
      }, 60);
    });
  }
  wireLeakWatcher();
  if (window.NOEL && NOEL.ready) NOEL.ready.then(wireLeakWatcher);

  // Visible DOM raw emoji scanner
  var EMOJI_RE;
  try { EMOJI_RE = new RegExp('\\p{Extended_Pictographic}', 'u'); }
  catch (e) { EMOJI_RE = /[\uD83C-\uDBFF][\uDC00-\uDFFF]/; }

  function scanEmojis() {
    var hits = [];
    var roots = document.querySelectorAll('.app-root');
    var scope = roots.length ? Array.prototype.slice.call(roots) : [document.body];
    scope.forEach(function (container) {
      if (!container) return;
      var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      var node;
      while ((node = walker.nextNode())) {
        var parent = node.parentElement;
        if (!parent || parent.closest('.noel-dev')) continue;
        var tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
        var txt = (node.nodeValue || '').trim();
        if (!txt) continue;
        if (EMOJI_RE.test(txt)) {
          var cls = typeof parent.className === 'string' && parent.className.trim() ? '.' + parent.className.trim().split(/\s+/)[0] : '';
          hits.push({ where: tag.toLowerCase() + cls, snippet: txt.slice(0, 48) });
          if (hits.length >= 25) break;
        }
      }
    });
    emojiHits = hits;
    return hits;
  }

  /* ------------------------------------------------------------------ Tab UI */

  D.registerTab({
    id: 'radar',
    label: 'Radar',
    order: 6,
    mount: function (root) {
      var el = D.el;

      var copyBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn noel-dev__btn--ok',
        text: 'Copy Full Diagnostic Report',
        onClick: function () {
          D.copyText(D.collectReport());
          copyBtn.textContent = 'Copied Markdown Report!';
          setTimeout(function () { copyBtn.textContent = 'Copy Full Diagnostic Report'; }, 1600);
        }
      });

      var offlineBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn' + (strictOffline ? ' noel-dev__btn--active' : ''),
        text: strictOffline ? 'Offline Guard: STRICT' : 'Offline Guard: OFF',
        onClick: function () {
          strictOffline = !strictOffline;
          offlineBtn.textContent = strictOffline ? 'Offline Guard: STRICT' : 'Offline Guard: OFF';
          offlineBtn.classList.toggle('noel-dev__btn--active', strictOffline);
        }
      });

      var actionsCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'Submission Health Controls' }),
        el('div', { class: 'noel-dev__row' }, [copyBtn, offlineBtn])
      ]);

      var errLog = el('div', { class: 'noel-dev__log' });
      var errCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Console & [NOEL] Error Feed' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Clear', onClick: function () { errors.length = 0; D.setPill({ errors: 0 }); renderAll(); } })
        ]),
        errLog
      ]);

      var leakLog = el('div', { class: 'noel-dev__log' });
      var leakCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'App Open/Close Leak & Offline Network Guard' }),
        leakLog
      ]);

      var emojiLog = el('div', { class: 'noel-dev__log' });
      var emojiCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Stray UI Emoji Scanner' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Scan Now', onClick: function () { scanEmojis(); renderAll(); } })
        ]),
        emojiLog
      ]);

      root.appendChild(actionsCard);
      root.appendChild(errCard);
      root.appendChild(leakCard);
      root.appendChild(emojiCard);

      function renderAll() {
        errLog.innerHTML = '';
        if (!errors.length) {
          errLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--ok', text: '0 console / [NOEL] errors.' }));
        } else {
          errors.slice(0, 15).forEach(function (e) {
            errLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--bad' }, [
              el('span', { text: '[' + e.kind + '] ' + e.msg }),
              el('span', { text: e.at })
            ]));
          });
        }

        leakLog.innerHTML = '';
        if (netAlerts.length) {
          netAlerts.slice(0, 6).forEach(function (n) {
            leakLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--bad', text: 'OFFLINE NET VIOLATION: ' + n.kind + ' ' + n.url }));
          });
        } else {
          leakLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--ok', text: 'Offline Guard: 0 forbidden network calls.' }));
        }
        if (!leaks.length) {
          leakLog.appendChild(el('div', { class: 'noel-dev__muted', text: 'Open and close an app to check subscription cleanup.' }));
        } else {
          leaks.slice(0, 8).forEach(function (l) {
            var cls = l.delta > 0 ? 'noel-dev__log-row--bad' : 'noel-dev__log-row--ok';
            leakLog.appendChild(el('div', { class: 'noel-dev__log-row ' + cls }, [
              el('span', { text: l.id + ' close' }),
              el('span', { text: l.delta > 0 ? '+' + l.delta + ' LEAKED' : '0 leaked (clean)' })
            ]));
          });
        }

        emojiLog.innerHTML = '';
        if (!emojiHits.length) {
          emojiLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--ok', text: 'No raw emojis detected in active view (click Scan Now after opening an app).' }));
        } else {
          emojiHits.forEach(function (h) {
            emojiLog.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--bad' }, [
              el('span', { text: h.where }),
              el('span', { text: h.snippet })
            ]));
          });
        }
      }

      D.on('error', renderAll);
      D.on('network', renderAll);
      D.on('leak', renderAll);
      renderAll();
    }
  });

  D.registerReport('Submission Radar', function () {
    return [
      '- Console / [NOEL] Errors: ' + errors.length + (errors.length ? ' (latest: ' + errors[0].msg + ')' : ''),
      '- Offline Network Violations: ' + netAlerts.length,
      '- App Leaks Recorded: ' + leaks.filter(function (l) { return l.delta > 0; }).length,
      '- Stray UI Emojis Found: ' + emojiHits.length
    ].join('\n');
  });
})();
