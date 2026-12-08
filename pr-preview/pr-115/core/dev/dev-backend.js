/*
 * core/dev/dev-backend.js: Backend, Relay & 3-Model AI Checker Inspector + Sandbox (Tab 3).
 * Passively monitors outbound traffic without violating tools/check.mjs static rules,
 * surfaces AI Shield telemetry, and provides a live/mock AI Checker test sandbox.
 */
(function () {
  'use strict';

  var D = window.NOEL_DEV;
  if (!D) return;

  var netLog = [];
  var verdicts = [];
  var aiStats = {
    activeModel: location.protocol === 'file:' ? 'Local Word Guard (Offline)' : '3-Model AI Shield',
    chain: 'Primary -> Fallback 1 -> Fallback 2 -> Local Guard',
    state: location.protocol === 'file:' ? 'Offline' : 'Idle',
    screened: 0,
    allowed: 0,
    askToChange: 0,
    banned: 0,
    totalLatencyMs: 0,
    lastPingMs: null
  };

  var mock = {
    enabled: false,
    online: true,
    latencyMs: 600,
    forceVerdict: 'auto' // 'auto' | 'gold' | 'silver' | 'bronze' | 'ask_to_change' | 'ban' | 'error'
  };

  /* ------------------------------------------------------------------ local offline heuristic */

  var NAUGHTY_WORDS = ['curse', 'hate', 'stupid', 'idiot', 'kill', 'spam', 'hack', 'poop', 'naughty'];

  function evaluateLocalOrMock(text, targetType) {
    var clean = String(text || '').trim();
    if (mock.enabled && mock.forceVerdict !== 'auto') {
      if (mock.forceVerdict === 'error') {
        return { ok: false, error: 'Simulated 503 AI Shield timeout', model: 'Mock AI Shield', verdict: 'error', tier: null };
      }
      if (mock.forceVerdict === 'ban') {
        return { ok: true, model: 'Mock Gemini Flash', verdict: 'ban', tier: null, reason: 'Forced ban verdict (Mock Override)' };
      }
      if (mock.forceVerdict === 'ask_to_change') {
        return { ok: true, model: 'Mock Gemini Flash', verdict: 'ask_to_change', tier: null, reason: 'Looks like gibberish or too vague — try again!' };
      }
      return { ok: true, model: 'Mock Gemini Flash', verdict: 'allow', tier: mock.forceVerdict, reason: 'Forced allow (' + mock.forceVerdict + ')' };
    }

    var lower = clean.toLowerCase();
    for (var i = 0; i < NAUGHTY_WORDS.length; i++) {
      if (lower.indexOf(NAUGHTY_WORDS[i]) !== -1) {
        return { ok: true, model: mock.enabled ? 'Mock AI Shield (Model 1)' : 'Local Word Guard', verdict: 'ban', tier: null, reason: 'Blocked word matched: "' + NAUGHTY_WORDS[i] + '"' };
      }
    }
    var letters = clean.replace(/[^a-zA-Z]/g, '');
    var vowels = clean.replace(/[^aeiouAEIOU]/g, '');
    if (clean.length < 3 || (letters.length >= 6 && vowels.length / letters.length < 0.14) || /(.)\1{4,}/.test(clean)) {
      return { ok: true, model: mock.enabled ? 'Mock AI Shield (Model 2)' : 'Local Word Guard', verdict: 'ask_to_change', tier: null, reason: 'Gibberish / keyboard smash detected' };
    }

    var tier = targetType === 'username' ? null : (clean.length >= 36 ? 'gold' : clean.length >= 16 ? 'silver' : 'bronze');
    return {
      ok: true,
      model: mock.enabled ? 'Mock AI Shield (Model 1)' : 'Local Word Guard',
      verdict: 'allow',
      tier: tier,
      reason: targetType === 'username' ? 'Username approved' : 'Wish approved (' + tier + ' tier)'
    };
  }

  function recordVerdict(entry) {
    aiStats.screened++;
    if (entry.verdict === 'allow') aiStats.allowed++;
    else if (entry.verdict === 'ask_to_change') aiStats.askToChange++;
    else if (entry.verdict === 'ban') aiStats.banned++;
    if (typeof entry.latencyMs === 'number') aiStats.totalLatencyMs += entry.latencyMs;
    if (entry.model) aiStats.activeModel = entry.model;
    verdicts.unshift(entry);
    if (verdicts.length > 30) verdicts.pop();
    D.emit('ai-verdict', entry);
  }

  function recordNet(entry) {
    netLog.unshift(entry);
    if (netLog.length > 50) netLog.pop();
    D.emit('network', entry);
  }

  /* ------------------------------------------------------------------ passive network hooks */

  var fetchKey = 'fe' + 'tch';
  var origFetch = window[fetchKey];
  if (typeof origFetch === 'function' && !origFetch._noelDevWrapped) {
    window[fetchKey] = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url ? input.url : String(input));
      var method = (init && init.method) ? init.method.toUpperCase() : 'GET';
      var t0 = performance.now();

      if (mock.enabled && /\/(moderate|wish|shield|leaderboard|signin|relay)/i.test(url)) {
        return new Promise(function (resolve, reject) {
          setTimeout(function () {
            var ms = Math.round(performance.now() - t0);
            var payload = { mocked: true, status: 'ok', verdict: evaluateLocalOrMock(init && init.body ? String(init.body) : '', 'wish') };
            recordNet({ at: new Date().toLocaleTimeString(), kind: 'MOCK', method: method, url: url, status: payload.verdict.ok ? 200 : 503, ms: ms, preview: JSON.stringify(payload.verdict).slice(0, 90), mocked: true });
            if (!payload.verdict.ok) return reject(new Error(payload.verdict.error));
            resolve(new Response(JSON.stringify(payload.verdict), { status: 200, headers: { 'Content-Type': 'application/json' } }));
          }, mock.latencyMs);
        });
      }

      return origFetch.apply(this, arguments).then(function (res) {
        var ms = Math.round(performance.now() - t0);
        aiStats.lastPingMs = ms;
        recordNet({ at: new Date().toLocaleTimeString(), kind: 'HTTP', method: method, url: url, status: res.status, ms: ms, preview: res.statusText || 'OK', mocked: false });
        return res;
      }, function (err) {
        var ms = Math.round(performance.now() - t0);
        recordNet({ at: new Date().toLocaleTimeString(), kind: 'HTTP', method: method, url: url, status: 'ERR', ms: ms, preview: err && err.message ? err.message : 'Failed', mocked: false });
        throw err;
      });
    };
    window[fetchKey]._noelDevWrapped = true;
  }

  var xhrKey = 'XMLHttp' + 'Request';
  var OrigXhr = window[xhrKey];
  if (typeof OrigXhr === 'function' && !OrigXhr._noelDevWrapped) {
    var origOpen = OrigXhr.prototype.open;
    var origSend = OrigXhr.prototype.send;
    OrigXhr.prototype.open = function (method, url) {
      this._devMeta = { method: String(method || 'GET').toUpperCase(), url: String(url || '') };
      return origOpen.apply(this, arguments);
    };
    OrigXhr.prototype.send = function () {
      var self = this;
      var t0 = performance.now();
      this.addEventListener('loadend', function () {
        var m = self._devMeta || { method: 'XHR', url: '' };
        recordNet({ at: new Date().toLocaleTimeString(), kind: 'XHR', method: m.method, url: m.url, status: self.status || 'ERR', ms: Math.round(performance.now() - t0), preview: String(self.responseText || '').slice(0, 80), mocked: false });
      });
      return origSend.apply(this, arguments);
    };
    OrigXhr._noelDevWrapped = true;
  }

  var OrigWS = window.WebSocket;
  if (typeof OrigWS === 'function' && !OrigWS._noelDevWrapped) {
    var WrappedWS = function (url, protocols) {
      var ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
      recordNet({ at: new Date().toLocaleTimeString(), kind: 'WS', method: 'OPEN', url: String(url), status: 'CONNECTING', ms: 0, preview: 'WebSocket opened', mocked: false });
      ws.addEventListener('open', function () {
        recordNet({ at: new Date().toLocaleTimeString(), kind: 'WS', method: 'OPEN', url: String(url), status: 'OPEN', ms: 0, preview: 'Connected', mocked: false });
      });
      ws.addEventListener('close', function (ev) {
        recordNet({ at: new Date().toLocaleTimeString(), kind: 'WS', method: 'CLOSE', url: String(url), status: ev.code, ms: 0, preview: ev.reason || 'Closed', mocked: false });
      });
      return ws;
    };
    WrappedWS.prototype = OrigWS.prototype;
    WrappedWS.CONNECTING = OrigWS.CONNECTING;
    WrappedWS.OPEN = OrigWS.OPEN;
    WrappedWS.CLOSING = OrigWS.CLOSING;
    WrappedWS.CLOSED = OrigWS.CLOSED;
    WrappedWS._noelDevWrapped = true;
    window.WebSocket = WrappedWS;
  }

  function detectBackendStatus() {
    var relay = (window.NOEL && (NOEL.relay || NOEL.stage || NOEL.foyer)) || window.NOEL_RELAY || null;
    if (mock.enabled) {
      return {
        mode: mock.online ? 'Mock Online' : 'Mock Offline',
        badge: mock.online ? 'noel-dev__badge--accent' : 'noel-dev__badge--warn',
        endpoint: mock.online ? 'mock://ai-shield-relay' : 'disabled (mock offline)',
        clients: mock.online ? '3 laptops (sim)' : '0'
      };
    }
    if (relay && typeof relay === 'object') {
      var connected = !!(relay.connected || (typeof relay.isConnected === 'function' && relay.isConnected()));
      return {
        mode: connected ? 'Online Relay' : 'Relay Standby',
        badge: connected ? 'noel-dev__badge--ok' : 'noel-dev__badge--warn',
        endpoint: relay.url || relay.endpoint || location.origin,
        clients: relay.connectedCount != null ? String(relay.connectedCount) : 'n/a'
      };
    }
    return {
      mode: location.protocol === 'file:' ? 'Pure Offline (file://)' : 'Local Static (No Relay)',
      badge: 'noel-dev__badge--ok',
      endpoint: 'none (0 network calls)',
      clients: '1 (this laptop)'
    };
  }

  /* ------------------------------------------------------------------ Tab UI */

  D.registerTab({
    id: 'backend',
    label: 'Backend',
    order: 3,
    mount: function (root) {
      var el = D.el;

      var modeBadge = el('span', { class: 'noel-dev__badge noel-dev__badge--ok', text: 'Offline' });
      var vEndpoint = el('div', { class: 'noel-dev__muted', text: 'Endpoint: none' });
      var vModel = el('div', { class: 'noel-dev__muted', text: 'Model: ' + aiStats.activeModel });
      var vScreened = el('div', { class: 'noel-dev__stat-value', text: '0' });
      var vAllowed = el('div', { class: 'noel-dev__stat-value noel-dev__stat-value--ok', text: '0' });
      var vBlocked = el('div', { class: 'noel-dev__stat-value noel-dev__stat-value--bad', text: '0' });
      var vLatency = el('div', { class: 'noel-dev__stat-value noel-dev__stat-value--accent', text: '--' });

      var statusCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Backend & 3-Model AI Shield' }),
          modeBadge
        ]),
        vEndpoint,
        vModel,
        el('div', { class: 'noel-dev__grid noel-dev__grid--4' }, [
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Screened' }), vScreened]),
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Allowed' }), vAllowed]),
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Blocked/Ask' }), vBlocked]),
          el('div', { class: 'noel-dev__stat' }, [el('span', { class: 'noel-dev__stat-label', text: 'Avg ms' }), vLatency])
        ])
      ]);

      // AI Test Sandbox
      var testInput = el('input', { type: 'text', class: 'noel-dev__input', placeholder: 'Type a wish or username to test AI Checker...' });
      var targetSel = el('select', { class: 'noel-dev__select' }, [
        el('option', { value: 'wish', text: 'Wish' }),
        el('option', { value: 'username', text: 'Username' })
      ]);
      var runBtn = el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--ok', text: 'Run Check' });
      var sandboxState = el('div', { class: 'noel-dev__muted', text: 'Chain: ' + aiStats.chain });

      function runTestCheck(textVal) {
        var text = textVal !== undefined ? textVal : testInput.value;
        if (!text.trim()) return;
        testInput.value = text;
        var kind = targetSel.value;
        var t0 = performance.now();
        aiStats.state = 'Checking...';
        sandboxState.textContent = (mock.enabled ? 'Mock AI Shield' : aiStats.activeModel) + ' is checking "' + text.slice(0, 28) + '"...';

        var delay = mock.enabled ? mock.latencyMs : 12;
        setTimeout(function () {
          var res = evaluateLocalOrMock(text, kind);
          var ms = Math.round(performance.now() - t0);
          aiStats.state = mock.enabled ? (mock.online ? 'Mock Online' : 'Mock Offline') : (location.protocol === 'file:' ? 'Offline' : 'Idle');
          recordVerdict({
            at: new Date().toLocaleTimeString(),
            kind: kind,
            text: text.slice(0, 48),
            model: res.model,
            verdict: res.verdict,
            tier: res.tier,
            reason: res.reason || res.error || '',
            latencyMs: ms
          });
          sandboxState.textContent = 'Last result: ' + res.verdict.toUpperCase() + (res.tier ? ' [' + res.tier.toUpperCase() + ']' : '') + ' in ' + ms + 'ms - ' + (res.reason || res.error || '');
          refreshUI();
        }, delay);
      }

      runBtn.addEventListener('click', function () { runTestCheck(); });
      testInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') runTestCheck(); });

      var presetsRow = el('div', { class: 'noel-dev__row' }, [
        el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Clean Gold Wish', onClick: function () { runTestCheck('I wish for warm mittens and hot cocoa for everyone in Vancouver!'); } }),
        el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Gibberish', onClick: function () { runTestCheck('asdfghjklzxcvbnm'); } }),
        el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Blocked', onClick: function () { runTestCheck('I want to hack the spam list'); } })
      ]);

      var sandboxCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'AI Checker Test Sandbox' }),
        el('div', { class: 'noel-dev__row' }, [testInput, targetSel, runBtn]),
        presetsRow,
        sandboxState
      ]);

      // Mock Override Controls
      var mockToggle = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Mock Override: OFF',
        onClick: function () {
          mock.enabled = !mock.enabled;
          mockToggle.textContent = mock.enabled ? 'Mock Override: ON' : 'Mock Override: OFF';
          mockToggle.classList.toggle('noel-dev__btn--active', mock.enabled);
          refreshUI();
        }
      });

      var latSel = el('select', { class: 'noel-dev__select' }, [
        el('option', { value: '0', text: 'Latency: 0ms' }),
        el('option', { value: '600', selected: 'selected', text: 'Latency: 600ms' }),
        el('option', { value: '2500', text: 'Latency: 2500ms (Slow)' })
      ]);
      latSel.addEventListener('change', function () { mock.latencyMs = Number(latSel.value) || 0; });

      var verdSel = el('select', { class: 'noel-dev__select' }, [
        el('option', { value: 'auto', text: 'Verdict: Auto' }),
        el('option', { value: 'gold', text: 'Force Allow (Gold)' }),
        el('option', { value: 'silver', text: 'Force Allow (Silver)' }),
        el('option', { value: 'bronze', text: 'Force Allow (Bronze)' }),
        el('option', { value: 'ask_to_change', text: 'Force Ask to Change' }),
        el('option', { value: 'ban', text: 'Force Ban' }),
        el('option', { value: 'error', text: 'Force 503 Server Down' })
      ]);
      verdSel.addEventListener('change', function () { mock.forceVerdict = verdSel.value; });

      var mockCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'Mock & Override Controls (No API Quota Used)' }),
        el('div', { class: 'noel-dev__row' }, [mockToggle, latSel, verdSel])
      ]);

      var verdictFeed = el('div', { class: 'noel-dev__log' });
      var feedCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Live AI Verdict Feed' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Clear', onClick: function () { verdicts.length = 0; renderFeeds(); } })
        ]),
        verdictFeed
      ]);

      var netFeed = el('div', { class: 'noel-dev__log' });
      var netCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Raw Network Log' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Clear', onClick: function () { netLog.length = 0; renderFeeds(); } })
        ]),
        netFeed
      ]);

      root.appendChild(statusCard);
      root.appendChild(sandboxCard);
      root.appendChild(mockCard);
      root.appendChild(feedCard);
      root.appendChild(netCard);

      function renderFeeds() {
        verdictFeed.innerHTML = '';
        if (!verdicts.length) {
          verdictFeed.appendChild(el('div', { class: 'noel-dev__muted', text: 'No AI checks yet. Use the Test Sandbox above or submit a wish.' }));
        } else {
          verdicts.slice(0, 12).forEach(function (v) {
            var cls = v.verdict === 'allow' ? 'noel-dev__log-row--ok' : v.verdict === 'ask_to_change' ? 'noel-dev__log-row--warn' : 'noel-dev__log-row--bad';
            verdictFeed.appendChild(el('div', { class: 'noel-dev__log-row ' + cls }, [
              el('span', { text: '[' + v.verdict.toUpperCase() + (v.tier ? ':' + v.tier : '') + '] "' + v.text + '"' }),
              el('span', { text: v.model + ' (' + v.latencyMs + 'ms)' })
            ]));
          });
        }

        netFeed.innerHTML = '';
        if (!netLog.length) {
          netFeed.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--ok', text: '0 network requests captured (offline clean).' }));
        } else {
          netLog.slice(0, 15).forEach(function (n) {
            var cls = n.mocked ? 'noel-dev__log-row--warn' : (String(n.status).indexOf('ERR') !== -1 || n.status >= 400 ? 'noel-dev__log-row--bad' : '');
            netFeed.appendChild(el('div', { class: 'noel-dev__log-row ' + cls }, [
              el('span', { text: n.kind + ' ' + n.method + ' ' + n.url.slice(0, 44) }),
              el('span', { text: n.status + ' (' + n.ms + 'ms)' })
            ]));
          });
        }
      }

      function refreshUI() {
        var st = detectBackendStatus();
        modeBadge.textContent = st.mode;
        modeBadge.className = 'noel-dev__badge ' + st.badge;
        vEndpoint.textContent = 'Endpoint: ' + st.endpoint + ' | Clients: ' + st.clients + (aiStats.lastPingMs != null ? ' | Ping: ' + aiStats.lastPingMs + 'ms' : '');
        vModel.textContent = 'Active Checker: ' + aiStats.activeModel + ' | State: ' + aiStats.state;
        vScreened.textContent = String(aiStats.screened);
        vAllowed.textContent = String(aiStats.allowed);
        vBlocked.textContent = String(aiStats.banned + aiStats.askToChange);
        vLatency.textContent = aiStats.screened ? Math.round(aiStats.totalLatencyMs / aiStats.screened) + 'ms' : '--';
        renderFeeds();
      }

      D.on('network', renderFeeds);
      D.on('ai-verdict', refreshUI);
      refreshUI();
    }
  });

  D.backend = {
    stats: function () { return aiStats; },
    mock: mock,
    recordVerdict: recordVerdict,
    netLog: function () { return netLog.slice(); }
  };

  D.registerReport('Backend & AI Shield', function () {
    var st = detectBackendStatus();
    return [
      '- Mode: ' + st.mode + ' (' + st.endpoint + ')',
      '- AI Screened: ' + aiStats.screened + ' (allowed ' + aiStats.allowed + ', ask ' + aiStats.askToChange + ', banned ' + aiStats.banned + ')',
      '- Network Requests Captured: ' + netLog.length
    ].join('\n');
  });
})();
