/*
 * core/stage.js: Dormant-until-activated presenter bridge, secret hotkeys & offline QR overlay.
 * Classic IIFE script (no import/export, no fetch/XMLHttpRequest, zero emojis).
 *
 * 100% dormant on load: creates zero WebSockets, zero network calls, zero DOM overlays,
 * and zero timers until the presenter presses a secret Alt+Shift hotkey (or calls NOEL.stage).
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'noel:stage:config';
  var PING_INTERVAL_MS = 25000;
  var RECONNECT_BASE_MS = 500;
  var RECONNECT_MAX_MS = 10000;

  var FORWARDED_STAGE_EVENTS = {
    'stage:wish': true,
    'stage:telemetry-guess': true,
    'stage:telemetry-react': true,
    'stage:shooting-star': true,
    'stage:candy-user': true,
    'stage:candy-gram': true,
    'stage:sled-action': true,
    'stage:ornament-place': true,
    'stage:tracker-vote': true
  };

  var active = false;
  var reconnectAllowed = false;
  var connectedCount = 0;
  var activeAppId = 'idle';
  var activeModeHint = null;
  var activeSocket = null;
  var wsState = 'closed'; // 'closed' | 'connecting' | 'open'
  var pingTimer = null;
  var reconnectTimer = null;
  var reconnectAttempt = 0;
  var lastLocalReveal = null;

  var seenWishSigs = Object.create(null);
  var cachedWishesById = Object.create(null);
  var cachedWishOrder = [];

  var qrEl = null;
  var qrOpen = false;
  var cfgEl = null;
  var cfgOpen = false;
  var cfgFromQr = false;
  var lastFocus = null;

  var config = loadInitialConfig();

  function trimStr(val) {
    return typeof val === 'string' ? val.trim() : '';
  }

  function safeStorageGet(key) {
    try {
      return root.localStorage ? root.localStorage.getItem(key) : null;
    } catch (_err) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      if (root.localStorage) root.localStorage.setItem(key, value);
    } catch (_err) {
      // Storage unavailable (private mode / restricted sandbox)
    }
  }

  function loadInitialConfig() {
    var base = { wsUrl: '', joinUrl: '', token: '', redirectUrl: '' };
    var raw = safeStorageGet(STORAGE_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          base.wsUrl = trimStr(parsed.wsUrl);
          base.joinUrl = trimStr(parsed.joinUrl);
          base.token = trimStr(parsed.token);
          base.redirectUrl = trimStr(parsed.redirectUrl);
        }
      } catch (_err) {
        // Ignore malformed saved config
      }
    }

    try {
      var search = root.location && typeof root.location.search === 'string' ? root.location.search : '';
      if (search && typeof URLSearchParams === 'function') {
        var params = new URLSearchParams(search);
        var qStage = trimStr(params.get('stage'));
        var qToken = trimStr(params.get('stageToken'));
        var qJoin = trimStr(params.get('stageJoin'));
        var qRedirect = trimStr(params.get('stageRedirect'));
        if (qStage) {
          base.wsUrl = qStage;
          var parsedStage = parseWsSpec(qStage);
          if (!qToken && parsedStage && parsedStage.extractedToken) {
            base.token = parsedStage.extractedToken;
          }
        }
        if (qToken) base.token = qToken;
        if (qJoin) base.joinUrl = qJoin;
        if (qRedirect) base.redirectUrl = qRedirect;
      }
    } catch (_err) {
      // Ignore query parse failures
    }

    return base;
  }

  function isLocalHostSpec(str) {
    return /^(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(str);
  }

  function parseWsSpec(raw) {
    var s = trimStr(raw);
    if (!s) return null;
    if (/^https:\/\//i.test(s)) s = 'wss://' + s.slice(8);
    else if (/^http:\/\//i.test(s)) s = 'ws://' + s.slice(7);
    else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
      s = (isLocalHostSpec(s) ? 'ws://' : 'wss://') + s;
    }

    try {
      var u = new URL(s);
      if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return null;
      var extractedToken = trimStr(u.searchParams.get('token'));
      if (!u.pathname || u.pathname === '/') u.pathname = '/ws';
      return { url: u, extractedToken: extractedToken };
    } catch (_err) {
      return null;
    }
  }

  function normalizeHttpUrl(raw) {
    var s = trimStr(raw);
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
      s = (isLocalHostSpec(s) ? 'http://' : 'https://') + s;
    }
    try {
      var u = new URL(s);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.toString();
    } catch (_err) {
      return '';
    }
  }

  function buildPresenterWsUrl() {
    var spec = parseWsSpec(config.wsUrl);
    if (!spec) return '';
    var u = new URL(spec.url.toString());
    u.searchParams.set('role', 'presenter');
    var tok = trimStr(config.token) || spec.extractedToken;
    if (tok) u.searchParams.set('token', tok);
    else u.searchParams.delete('token');
    return u.toString();
  }

  function resolveJoinUrl() {
    var explicit = normalizeHttpUrl(config.joinUrl);
    if (explicit) return explicit;
    var spec = parseWsSpec(config.wsUrl);
    if (!spec) return '';
    var u = new URL(spec.url.toString());
    u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
    u.pathname = '/';
    u.search = '';
    u.hash = '';
    return u.toString();
  }

  function formatDisplayUrl(url) {
    return String(url || '')
      .replace(/^https?:\/\//i, '')
      .replace(/\/$/, '');
  }

  function defaultRedirectUrl() {
    var explicit = trimStr(config.redirectUrl);
    if (explicit) return explicit;
    try {
      var loc = root.location;
      if (loc && (loc.protocol === 'http:' || loc.protocol === 'https:') && loc.origin && loc.origin !== 'null') {
        return loc.origin;
      }
    } catch (_err) {
      // Ignore location access issues
    }
    return '';
  }

  function noel() {
    return root.NOEL || null;
  }

  function emitLocal(name, payload) {
    var n = noel();
    if (n && n.events && typeof n.events.emit === 'function') {
      n.events.emit(name, payload);
    }
  }

  function syncActiveAppFromKernel() {
    if (activeAppId && activeAppId !== 'idle') return;
    var n = noel();
    if (n && n._debug && typeof n._debug.running === 'function') {
      var running = n._debug.running();
      if (running && running.length) {
        activeAppId = running[running.length - 1];
      }
    }
  }

  function wishSig(w) {
    if (!w || typeof w !== 'object') return '';
    return [
      w.id || '',
      w.username || '',
      w.text || '',
      w.city || '',
      w.tier || '',
      w.score || '',
      w.isEdit ? '1' : '0',
      w.updatedAt || ''
    ].join('|');
  }

  function recordAndEmitWish(wish, allowDuplicateLive) {
    if (!wish || typeof wish !== 'object') return;
    var id = wish.id ? String(wish.id) : '';
    var sig = wishSig(wish);
    if (id) {
      if (!cachedWishesById[id]) cachedWishOrder.push(id);
      cachedWishesById[id] = wish;
      if (!allowDuplicateLive && seenWishSigs[id] === sig) return;
      seenWishSigs[id] = sig;
    }
    emitLocal('stage:wish', wish);
  }

  function resetWishCache() {
    seenWishSigs = Object.create(null);
    cachedWishesById = Object.create(null);
    cachedWishOrder = [];
  }

  /* ------------------------------------------------------------------ WebSocket */

  function clearPingTimer() {
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  }

  function clearReconnectTimer() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function sendRaw(obj) {
    if (!activeSocket || activeSocket.readyState !== 1) return false;
    try {
      activeSocket.send(JSON.stringify(obj));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function closeSocketOnly() {
    clearPingTimer();
    clearReconnectTimer();
    var sock = activeSocket;
    activeSocket = null;
    wsState = 'closed';
    if (sock) {
      sock.onopen = null;
      sock.onmessage = null;
      sock.onerror = null;
      sock.onclose = null;
      try {
        if (sock.readyState === 0 || sock.readyState === 1) {
          sock.close(1000, 'presenter_closed');
        }
      } catch (_err) {
        // Ignore close errors
      }
    }
    updateQrDom();
  }

  function scheduleReconnect() {
    if (!active || !reconnectAllowed || reconnectTimer !== null) return;
    var delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * Math.pow(2, reconnectAttempt));
    delay += Math.floor(Math.random() * 400);
    reconnectAttempt = Math.min(reconnectAttempt + 1, 6);
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null;
      if (active && reconnectAllowed) connectSocket();
    }, delay);
  }

  function handleInboundMessage(raw) {
    var msg;
    try {
      msg = JSON.parse(String(raw));
    } catch (_err) {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    if (msg.type === 'stage:status') {
      var st = msg.payload && typeof msg.payload === 'object' ? msg.payload : {};
      var nextCount = typeof st.connectedCount === 'number' && isFinite(st.connectedCount)
        ? Math.max(0, Math.round(st.connectedCount))
        : 0;
      if (st.active === false) {
        shutdownLocally();
        return;
      }
      connectedCount = nextCount;
      updateQrDom();
      emitLocal('stage:status', { active: true, connectedCount: connectedCount });
      return;
    }

    if (msg.type === 'wishes_snapshot') {
      if (Array.isArray(msg.wishes)) {
        for (var i = 0; i < msg.wishes.length; i++) {
          recordAndEmitWish(msg.wishes[i], false);
        }
      }
      return;
    }

    if (msg.type === 'stage:wish') {
      recordAndEmitWish(msg.payload, true);
      return;
    }

    if (msg.type === 'stage_reveal') {
      var revId = trimStr(msg.appId) || activeAppId;
      if (
        lastLocalReveal &&
        lastLocalReveal.appId === revId &&
        Date.now() - lastLocalReveal.at < 1500
      ) {
        lastLocalReveal = null;
        return;
      }
      emitLocal('stage:reveal', { appId: revId });
      return;
    }

    if (FORWARDED_STAGE_EVENTS[msg.type]) {
      emitLocal(msg.type, msg.payload);
    }
  }

  function connectSocket() {
    if (!active || !reconnectAllowed) return;
    if (typeof root.WebSocket !== 'function') return;
    var url = buildPresenterWsUrl();
    if (!url) return;

    closeSocketOnly();
    wsState = 'connecting';
    updateQrDom();

    var sock;
    try {
      sock = new root.WebSocket(url);
    } catch (_err) {
      wsState = 'closed';
      updateQrDom();
      scheduleReconnect();
      return;
    }

    activeSocket = sock;

    sock.onopen = function () {
      if (sock !== activeSocket || !active) {
        try { sock.close(1000, 'stale'); } catch (_err) {}
        return;
      }
      reconnectAttempt = 0;
      wsState = 'open';
      updateQrDom();

      clearPingTimer();
      pingTimer = setInterval(function () {
        sendRaw({ type: 'ping' });
      }, PING_INTERVAL_MS);

      syncActiveAppFromKernel();
      if (activeAppId && activeAppId !== 'idle') {
        sendRaw({ type: 'app_change', appId: activeAppId });
        if (activeModeHint && activeModeHint.appId === activeAppId) {
          sendRaw({
            type: 'mode_hint',
            appId: activeModeHint.appId,
            phase: activeModeHint.phase,
            payload: activeModeHint.payload || undefined
          });
        }
      }
    };

    sock.onmessage = function (ev) {
      if (sock !== activeSocket || !active) return;
      handleInboundMessage(ev && ev.data);
    };

    sock.onerror = function () {
      if (sock !== activeSocket) return;
      if (sock.readyState !== 1) {
        wsState = 'closed';
        updateQrDom();
        scheduleReconnect();
      }
    };

    sock.onclose = function () {
      if (sock !== activeSocket) return;
      clearPingTimer();
      activeSocket = null;
      wsState = 'closed';
      updateQrDom();
      scheduleReconnect();
    };
  }

  /* ------------------------------------------------------------------ overlays */

  function captureFocus() {
    var doc = root.document;
    if (!doc) return;
    var cur = doc.activeElement;
    if (cur && (!qrEl || !qrEl.contains(cur)) && (!cfgEl || !cfgEl.contains(cur))) {
      lastFocus = cur;
    }
  }

  function restoreFocus() {
    if (qrOpen || cfgOpen) return;
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try {
        if (!root.document || root.document.contains(lastFocus)) {
          lastFocus.focus({ preventScroll: true });
        }
      } catch (_err) {
        // Ignore focus errors
      }
    }
    lastFocus = null;
  }

  function updateQrDom() {
    if (!qrEl) return;
    qrEl.setAttribute('data-ws', wsState);
    var countEl = qrEl.querySelector('.stage-qr__count');
    if (countEl) {
      countEl.textContent = connectedCount + (connectedCount === 1 ? ' phone connected' : ' phones connected');
    }
    var urlEl = qrEl.querySelector('.stage-qr__url');
    var frameEl = qrEl.querySelector('.stage-qr__frame');
    var joinUrl = resolveJoinUrl();
    if (urlEl) urlEl.textContent = formatDisplayUrl(joinUrl);
    if (frameEl && joinUrl && noel() && noel().stageQR) {
      if (frameEl.dataset.qrUrl !== joinUrl) {
        frameEl.dataset.qrUrl = joinUrl;
        frameEl.innerHTML = noel().stageQR.toSvg(joinUrl, {
          margin: 4,
          dark: '#090b0f',
          light: '#ffffff',
          className: 'stage-qr__svg'
        });
      }
    }
  }

  function openQr() {
    var doc = root.document;
    if (!doc || !doc.body) return false;
    var joinUrl = resolveJoinUrl();
    if (!joinUrl) return false;

    captureFocus();
    if (!qrEl) {
      qrEl = doc.createElement('div');
      qrEl.className = 'stage-qr';
      qrEl.innerHTML =
        '<div class="stage-qr__backdrop"></div>' +
        '<section class="stage-qr__dialog" role="dialog" aria-modal="true" aria-label="Join on your phone" tabindex="-1">' +
          '<p class="stage-qr__kicker">Join on your phone</p>' +
          '<div class="stage-qr__frame"></div>' +
          '<p class="stage-qr__url"></p>' +
          '<p class="stage-qr__meta"><span class="stage-qr__dot" aria-hidden="true"></span><span class="stage-qr__count"></span></p>' +
        '</section>';
      qrEl.querySelector('.stage-qr__backdrop').addEventListener('click', closeQr);
      doc.body.appendChild(qrEl);
    }
    qrOpen = true;
    updateQrDom();
    var dialog = qrEl.querySelector('.stage-qr__dialog');
    if (dialog && typeof dialog.focus === 'function') dialog.focus({ preventScroll: true });
    return true;
  }

  function closeQr() {
    if (!qrOpen && !qrEl) return false;
    qrOpen = false;
    if (qrEl && qrEl.parentNode) qrEl.parentNode.removeChild(qrEl);
    qrEl = null;
    restoreFocus();
    return false;
  }

  function openConfig(fromQr) {
    var doc = root.document;
    if (!doc || !doc.body) return false;

    captureFocus();
    cfgFromQr = !!fromQr;
    if (!cfgEl) {
      cfgEl = doc.createElement('div');
      cfgEl.className = 'stage-cfg';
      cfgEl.innerHTML =
        '<div class="stage-cfg__backdrop"></div>' +
        '<section class="stage-cfg__panel" role="dialog" aria-modal="true" aria-label="Stage Live Setup" tabindex="-1">' +
          '<div class="stage-cfg__head">' +
            '<h2 class="stage-cfg__title">Stage Live Setup</h2>' +
            '<button type="button" class="stage-cfg__close" aria-label="Close setup">' +
              '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
            '</button>' +
          '</div>' +
          '<p class="stage-cfg__hint" hidden></p>' +
          '<form class="stage-cfg__form" novalidate>' +
            '<label class="stage-cfg__field">' +
              '<span class="stage-cfg__label">Server WebSocket URL</span>' +
              '<input class="stage-cfg__input" name="wsUrl" type="text" autocomplete="off" spellcheck="false" placeholder="wss://santa-stage.workers.dev/ws">' +
            '</label>' +
            '<label class="stage-cfg__field">' +
              '<span class="stage-cfg__label">Admin Token</span>' +
              '<div class="stage-cfg__input-wrap">' +
                '<input class="stage-cfg__input" name="token" type="password" autocomplete="off" spellcheck="false" placeholder="Presenter token">' +
                '<button type="button" class="stage-cfg__eye" aria-label="Show token" aria-pressed="false">' +
                  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/></svg>' +
                '</button>' +
              '</div>' +
            '</label>' +
            '<label class="stage-cfg__field">' +
              '<span class="stage-cfg__label">Phone Join URL (optional)</span>' +
              '<input class="stage-cfg__input" name="joinUrl" type="text" autocomplete="off" spellcheck="false" placeholder="Auto from server URL (https://...)">' +
            '</label>' +
            '<label class="stage-cfg__field">' +
              '<span class="stage-cfg__label">Show&rsquo;s Over Redirect URL (optional)</span>' +
              '<input class="stage-cfg__input" name="redirectUrl" type="text" autocomplete="off" spellcheck="false" placeholder="Optional post-show URL">' +
            '</label>' +
            '<p class="stage-cfg__error" role="alert" hidden></p>' +
            '<div class="stage-cfg__actions">' +
              '<button type="button" class="stage-cfg__btn" data-act="cancel">Cancel</button>' +
              '<button type="submit" class="stage-cfg__btn" data-act="save">Save</button>' +
              '<button type="button" class="stage-cfg__btn stage-cfg__btn--primary" data-act="live">Save &amp; Show QR</button>' +
            '</div>' +
          '</form>' +
          '<p class="stage-cfg__keys">' +
            '<kbd>Alt+Shift+Q</kbd> QR &middot; <kbd>Alt+Shift+R</kbd> Reveal &middot; <kbd>Alt+Shift+O</kbd> Show&rsquo;s Over &middot; <kbd>Alt+Shift+K</kbd> Kill &middot; <kbd>Esc</kbd> Close' +
          '</p>' +
        '</section>';

      cfgEl.querySelector('.stage-cfg__backdrop').addEventListener('click', closeConfig);
      cfgEl.querySelector('.stage-cfg__close').addEventListener('click', closeConfig);
      cfgEl.querySelector('[data-act="cancel"]').addEventListener('click', closeConfig);

      var eyeBtn = cfgEl.querySelector('.stage-cfg__eye');
      var tokInput = cfgEl.querySelector('input[name="token"]');
      eyeBtn.addEventListener('click', function () {
        var show = tokInput.type === 'password';
        tokInput.type = show ? 'text' : 'password';
        eyeBtn.setAttribute('aria-pressed', String(show));
        eyeBtn.setAttribute('aria-label', show ? 'Hide token' : 'Show token');
      });

      function readFormAndValidate() {
        var wsRaw = trimStr(cfgEl.querySelector('input[name="wsUrl"]').value);
        var tokRaw = trimStr(cfgEl.querySelector('input[name="token"]').value);
        var joinRaw = trimStr(cfgEl.querySelector('input[name="joinUrl"]').value);
        var redirRaw = trimStr(cfgEl.querySelector('input[name="redirectUrl"]').value);
        var errEl = cfgEl.querySelector('.stage-cfg__error');

        if (!wsRaw || !parseWsSpec(wsRaw)) {
          errEl.textContent = 'Enter a valid server URL (e.g. wss://your-worker.workers.dev/ws or ws://127.0.0.1:8787/ws).';
          errEl.hidden = false;
          cfgEl.querySelector('input[name="wsUrl"]').focus();
          return null;
        }
        if (joinRaw && !normalizeHttpUrl(joinRaw)) {
          errEl.textContent = 'Phone Join URL must use http:// or https://.';
          errEl.hidden = false;
          cfgEl.querySelector('input[name="joinUrl"]').focus();
          return null;
        }
        errEl.hidden = true;
        errEl.textContent = '';
        return { wsUrl: wsRaw, token: tokRaw, joinUrl: joinRaw, redirectUrl: redirRaw };
      }

      cfgEl.querySelector('.stage-cfg__form').addEventListener('submit', function (e) {
        e.preventDefault();
        var next = readFormAndValidate();
        if (!next) return;
        configure(next);
        var shouldShowQr = cfgFromQr;
        closeConfig();
        if (shouldShowQr) {
          activate();
          openQr();
        }
      });

      cfgEl.querySelector('[data-act="live"]').addEventListener('click', function () {
        var next = readFormAndValidate();
        if (!next) return;
        configure(next);
        closeConfig();
        activate();
        openQr();
      });

      doc.body.appendChild(cfgEl);
    }

    cfgEl.querySelector('input[name="wsUrl"]').value = config.wsUrl;
    cfgEl.querySelector('input[name="token"]').value = config.token;
    cfgEl.querySelector('input[name="joinUrl"]').value = config.joinUrl;
    cfgEl.querySelector('input[name="redirectUrl"]').value = config.redirectUrl;

    var errEl = cfgEl.querySelector('.stage-cfg__error');
    errEl.hidden = true;
    errEl.textContent = '';

    var hintEl = cfgEl.querySelector('.stage-cfg__hint');
    if (cfgFromQr && !parseWsSpec(config.wsUrl)) {
      hintEl.textContent = 'Enter your Stage Live server URL to connect and show the QR code.';
      hintEl.hidden = false;
    } else {
      hintEl.hidden = true;
      hintEl.textContent = '';
    }

    cfgOpen = true;
    var first = cfgEl.querySelector('input[name="wsUrl"]');
    if (first && typeof first.focus === 'function') first.focus();
    return true;
  }

  function closeConfig() {
    if (!cfgOpen && !cfgEl) return false;
    cfgOpen = false;
    cfgFromQr = false;
    if (cfgEl && cfgEl.parentNode) cfgEl.parentNode.removeChild(cfgEl);
    cfgEl = null;
    restoreFocus();
    return false;
  }

  /* ------------------------------------------------------------------ stage actions */

  function activate() {
    if (!parseWsSpec(config.wsUrl)) return false;
    syncActiveAppFromKernel();
    if (!active) {
      active = true;
      reconnectAllowed = true;
      reconnectAttempt = 0;
      emitLocal('stage:status', { active: true, connectedCount: connectedCount });
      connectSocket();
    } else if (!activeSocket && reconnectAllowed) {
      connectSocket();
    }
    return true;
  }

  function shutdownLocally() {
    active = false;
    reconnectAllowed = false;
    reconnectAttempt = 0;
    connectedCount = 0;
    lastLocalReveal = null;
    resetWishCache();
    closeQr();
    closeConfig();
    closeSocketOnly();
    emitLocal('stage:status', { active: false, connectedCount: 0 });
  }

  function toggleQr() {
    if (!parseWsSpec(config.wsUrl)) {
      if (cfgOpen && cfgFromQr) return closeConfig();
      openConfig(true);
      return false;
    }
    if (!active) activate();
    if (qrOpen) return closeQr();
    return openQr();
  }

  function toggleConfig() {
    if (cfgOpen) return closeConfig();
    return openConfig(false);
  }

  function reveal(appId) {
    if (!active) return false;
    syncActiveAppFromKernel();
    var targetId = trimStr(appId) || activeAppId || 'idle';
    lastLocalReveal = { appId: targetId, at: Date.now() };
    emitLocal('stage:reveal', { appId: targetId });
    sendRaw({ type: 'reveal', appId: targetId });
    return true;
  }

  function killSwitch() {
    if (activeSocket && activeSocket.readyState === 1) {
      sendRaw({ type: 'kill_switch' });
    }
    shutdownLocally();
    return true;
  }

  function showsOver(redirectUrl) {
    if (!active) return false;
    var url = typeof redirectUrl === 'string' ? trimStr(redirectUrl) : defaultRedirectUrl();
    return sendRaw({ type: 'shows_over', redirectUrl: url });
  }

  function configure(opts) {
    if (!opts || typeof opts !== 'object') return getConfig();
    var prevWs = buildPresenterWsUrl();
    var prevJoin = resolveJoinUrl();

    if (Object.prototype.hasOwnProperty.call(opts, 'wsUrl')) config.wsUrl = trimStr(opts.wsUrl);
    if (Object.prototype.hasOwnProperty.call(opts, 'joinUrl')) config.joinUrl = trimStr(opts.joinUrl);
    if (Object.prototype.hasOwnProperty.call(opts, 'token')) config.token = trimStr(opts.token);
    if (Object.prototype.hasOwnProperty.call(opts, 'redirectUrl')) config.redirectUrl = trimStr(opts.redirectUrl);

    if (opts.persist !== false) {
      safeStorageSet(STORAGE_KEY, JSON.stringify(config));
    }

    var nextWs = buildPresenterWsUrl();
    var nextJoin = resolveJoinUrl();
    if (active && nextWs && nextWs !== prevWs) {
      reconnectAttempt = 0;
      connectSocket();
    } else if (qrOpen && nextJoin !== prevJoin) {
      updateQrDom();
    }
    return getConfig();
  }

  function getConfig() {
    return {
      wsUrl: config.wsUrl,
      joinUrl: config.joinUrl,
      token: config.token,
      redirectUrl: config.redirectUrl
    };
  }

  /* ------------------------------------------------------------------ wiring */

  function onKeyDown(e) {
    if (!e || e.isComposing) return;

    if (e.key === 'Escape') {
      if (cfgOpen) {
        e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        closeConfig();
      } else if (qrOpen) {
        e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        closeQr();
      }
      return;
    }

    if (e.repeat) return;
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;

    switch (e.code) {
      case 'KeyQ':
        e.preventDefault();
        toggleQr();
        break;
      case 'KeyR':
        e.preventDefault();
        reveal();
        break;
      case 'KeyK':
        e.preventDefault();
        killSwitch();
        break;
      case 'KeyO':
        e.preventDefault();
        showsOver();
        break;
      case 'KeyC':
        e.preventDefault();
        toggleConfig();
        break;
      default:
        break;
    }
  }

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('keydown', onKeyDown, true);
    root.addEventListener('pagehide', function () {
      reconnectAllowed = false;
      closeSocketOnly();
    });
  }

  var n = noel();
  if (n && n.events && typeof n.events.on === 'function') {
    n.events.on('app:opened', function (p) {
      var id = p && p.id ? String(p.id) : 'idle';
      activeAppId = id;
      if (activeModeHint && activeModeHint.appId !== id) {
        activeModeHint = null;
      }
      if (!active) return;

      var preMountHint = (activeModeHint && activeModeHint.appId === id) ? activeModeHint : null;
      sendRaw({ type: 'app_change', appId: id });
      if (preMountHint) {
        sendRaw({
          type: 'mode_hint',
          appId: preMountHint.appId,
          phase: preMountHint.phase,
          payload: preMountHint.payload || undefined
        });
      }
      emitLocal('stage:status', { active: true, connectedCount: connectedCount });
      if (id === 'wishlist-globe' && cachedWishOrder.length) {
        for (var i = 0; i < cachedWishOrder.length; i++) {
          var w = cachedWishesById[cachedWishOrder[i]];
          if (w) emitLocal('stage:wish', w);
        }
      }
    });

    n.events.on('app:closed', function (p) {
      var closedId = p && p.id ? String(p.id) : '';
      if (closedId && activeAppId !== closedId) return;
      var cur = noel();
      var running = cur && cur._debug && typeof cur._debug.running === 'function' ? cur._debug.running() : [];
      activeAppId = running.length ? running[running.length - 1] : 'idle';
      activeModeHint = null;
      if (active) {
        sendRaw({ type: 'app_change', appId: activeAppId });
      }
    });

    n.events.on('stage:mode-hint', function (p) {
      if (!p || !p.appId) return;
      activeModeHint = {
        appId: String(p.appId),
        phase: trimStr(p.phase) || 'idle',
        payload: p.payload && typeof p.payload === 'object' ? p.payload : null
      };
      if (active) {
        sendRaw({
          type: 'mode_hint',
          appId: activeModeHint.appId,
          phase: activeModeHint.phase,
          payload: activeModeHint.payload || undefined
        });
      }
    });
  }

  var host = root.NOEL || (root.NOEL = {});
  host.stage = {
    isActive: function () { return active; },
    isQrOpen: function () { return qrOpen; },
    isConfigOpen: function () { return cfgOpen; },
    connectedCount: function () { return connectedCount; },
    activeApp: function () { return activeAppId; },
    toggleQr: toggleQr,
    toggleConfig: toggleConfig,
    reveal: reveal,
    killSwitch: killSwitch,
    showsOver: showsOver,
    configure: configure,
    getConfig: getConfig,
    _debug: {
      wsState: function () { return wsState; },
      buildPresenterWsUrl: buildPresenterWsUrl,
      resolveJoinUrl: resolveJoinUrl
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
