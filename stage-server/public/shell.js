/**
 * Barebones structural phone remote shell for Santa's Workplace Stage Live.
 * Classic script (zero import/export, zero external CDNs, zero raw emojis).
 */
(function () {
  'use strict';

  var H = window.__NOEL_SHELL_HELPERS;
  if (!H) return;

  var DEVICE_STORAGE_KEY = 'noel_device_id';
  var LOCAL_PROFILE_KEY = 'noel_stage_profile_v1';
  var APP_ID_RE = /^[a-z][a-z0-9-]*$/;
  var HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MOD_SAFETY_TIMEOUT_MS = 12000;

  var ROOT_EL = document.getElementById('app');
  var MOUNT_ROOT = document.getElementById('stage-remote-root');
  var STATUS_EL = document.getElementById('stage-status');
  var CONN_EL = document.getElementById('shell-conn-indicator');
  var AVATAR_BTN = document.getElementById('shell-avatar-btn');
  var AVATAR_ICON_EL = document.getElementById('shell-avatar-icon');
  var USERNAME_LABEL_EL = document.getElementById('shell-username-label');
  var GRADE_SELECT_EL = document.getElementById('shell-grade-select');
  var INBOX_BTN = document.getElementById('shell-inbox-btn');
  var INBOX_COUNT_EL = document.getElementById('shell-inbox-count');
  var STICKY_BANNER_EL = document.getElementById('shell-sticky-banner');
  var STICKY_TEXT_EL = document.getElementById('shell-sticky-text');
  var STICKY_SWITCH_BTN = document.getElementById('shell-sticky-switch');
  var BANNED_BANNER_EL = document.getElementById('shell-banned-banner');
  var ENDED_BANNER_EL = document.getElementById('shell-ended-banner');
  var RECONNECT_BTN = document.getElementById('shell-reconnect-btn');

  var MOD_CARD_EL = document.getElementById('shell-moderation-card');
  var MOD_HEADING_EL = document.getElementById('shell-mod-heading');
  var MOD_MSG_EL = document.getElementById('shell-mod-message');
  var MOD_VERDICT_EL = document.getElementById('shell-mod-verdict');
  var MOD_DETAIL_EL = document.getElementById('shell-mod-detail');
  var MOD_RECEIPT_EL = document.getElementById('shell-mod-receipt');
  var MOD_CLOSE_BTN = document.getElementById('shell-mod-close');

  var USER_MODAL_EL = document.getElementById('shell-username-modal');
  var USER_FORM_EL = document.getElementById('shell-username-form');
  var USER_INPUT_EL = document.getElementById('shell-username-input');
  var USER_ERROR_EL = document.getElementById('shell-username-error');
  var USER_CANCEL_BTN = document.getElementById('shell-username-cancel');
  var USER_SUBMIT_BTN = document.getElementById('shell-username-submit');

  var INBOX_PANEL_EL = document.getElementById('shell-inbox-panel');
  var INBOX_LIST_EL = document.getElementById('shell-inbox-list');
  var INBOX_CLOSE_BTN = document.getElementById('shell-inbox-close');

  var SHOW_OVER_EL = document.getElementById('shell-show-over');
  var OVER_STATUS_EL = document.getElementById('shell-over-status');
  var OVER_LINK_EL = document.getElementById('shell-over-link');

  if (!ROOT_EL || !MOUNT_ROOT) return;

  function safeStorageGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (_err) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch (_err) {
      // Ignore private-mode storage failures
    }
  }

  function readCookie(name) {
    try {
      var cookies = String(document.cookie || '').split(';');
      var prefix = name + '=';
      for (var i = 0; i < cookies.length; i++) {
        var entry = cookies[i].trim();
        if (entry.indexOf(prefix) === 0) {
          return decodeURIComponent(entry.slice(prefix.length));
        }
      }
    } catch (_err) {
      // Ignore cookie read errors
    }
    return '';
  }

  function writeCookie(name, value) {
    try {
      document.cookie =
        name +
        '=' +
        encodeURIComponent(value) +
        '; path=/; max-age=2592000; SameSite=Lax';
    } catch (_err) {
      // Ignore cookie write errors
    }
  }

  function generateDeviceId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return 'dev_' + window.crypto.randomUUID().replace(/-/g, '').slice(0, 20);
      }
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        var bytes = new Uint8Array(12);
        window.crypto.getRandomValues(bytes);
        var hex = '';
        for (var i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return 'dev_' + hex;
      }
    } catch (_err) {
      // Fall back to Date + Math.random on restricted contexts
    }
    return 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function sanitizeLocalDeviceId(raw) {
    var s = String(raw || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(s)) return '';
    return s;
  }

  function getOrCreateDeviceId() {
    var fromLs = sanitizeLocalDeviceId(safeStorageGet(DEVICE_STORAGE_KEY));
    var fromCookie = sanitizeLocalDeviceId(readCookie(DEVICE_STORAGE_KEY));
    var id = fromLs || fromCookie || generateDeviceId();
    persistDeviceId(id);
    return id;
  }

  function persistDeviceId(id) {
    var clean = sanitizeLocalDeviceId(id);
    if (!clean) return;
    safeStorageSet(DEVICE_STORAGE_KEY, clean);
    writeCookie(DEVICE_STORAGE_KEY, clean);
  }

  function loadLocalPrefs() {
    try {
      var raw = safeStorageGet(LOCAL_PROFILE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_err) {
      return null;
    }
  }

  function saveLocalPrefs(avatar, grade) {
    try {
      safeStorageSet(LOCAL_PROFILE_KEY, JSON.stringify({ avatar: avatar, grade: grade || null }));
    } catch (_err) {
      // Ignore
    }
  }

  function sanitizeColor(color) {
    return typeof color === 'string' && HEX_COLOR_RE.test(color.trim()) ? color.trim().toLowerCase() : '#38bdf8';
  }

  function sanitizeShape(shape) {
    return H.AVATAR_SHAPES.indexOf(shape) !== -1 ? shape : 'circle';
  }

  function createSvgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return node;
  }

  function buildAvatarSvg(avatar, size) {
    var sz = size || 28;
    var shape = sanitizeShape(avatar && avatar.shape);
    var color = sanitizeColor(avatar && avatar.color);
    var svg = createSvgEl('svg', {
      viewBox: '0 0 32 32',
      width: sz,
      height: sz,
      'aria-hidden': 'true'
    });

    if (shape === 'circle') {
      svg.appendChild(createSvgEl('circle', { cx: 16, cy: 16, r: 12, fill: color }));
    } else if (shape === 'square') {
      svg.appendChild(createSvgEl('rect', { x: 5, y: 5, width: 22, height: 22, rx: 4, fill: color }));
    } else if (shape === 'diamond') {
      svg.appendChild(createSvgEl('polygon', { points: '16,3 29,16 16,29 3,16', fill: color }));
    } else if (shape === 'triangle') {
      svg.appendChild(createSvgEl('polygon', { points: '16,4 28,26 4,26', fill: color }));
    } else if (shape === 'hex') {
      svg.appendChild(createSvgEl('polygon', { points: '16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5', fill: color }));
    } else {
      svg.appendChild(createSvgEl('polygon', {
        points: '16,2.5 19.8,10.6 28.8,11.7 22.1,17.8 23.9,26.8 16,22.3 8.1,26.8 9.9,17.8 3.2,11.7 12.2,10.6',
        fill: color
      }));
    }
    return svg;
  }

  function buildIconSvg(name, size) {
    var paths = {
      gem: 'M4.5 9 L8.25 4 H15.75 L19.5 9 L12 20.5 Z',
      spark: 'M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z',
      crown: 'M3.5 17 L3 6.5 L8 11 L12 4 L16 11 L21 6.5 L20.5 17 Z M3.5 18.5 H20.5 V21 H3.5 Z',
      slop: 'M3.5 11 C3.5 4.5 20.5 4.5 20.5 11 V16 C20.5 18.4 17.5 18.4 17.5 16 V13.5 C17 13.5 16 13.6 15 13.6 V19 C15 21.5 11.8 21.5 11.8 19 V13.8 C10.2 13.8 8.8 13.7 7.8 13.6 V15.5 C7.8 17.8 4.8 17.8 4.8 15.5 V13 C4 12.5 3.5 11.8 3.5 11 Z',
      trash: 'M4 5.5 H20 V8 H4 Z M9.5 3 H14.5 V5.5 H9.5 Z M6 9 H18 L16.6 21 H7.4 Z',
      skull: 'M12 2.5 C6.8 2.5 4 6 4 10.2 C4 13 5.4 14.9 7.5 15.8 V19.5 C7.5 20.6 8.4 21.5 9.5 21.5 H14.5 C15.6 21.5 16.5 20.6 16.5 19.5 V15.8 C18.6 14.9 20 13 20 10.2 C20 6 17.2 2.5 12 2.5 Z M9 8.6 A2 2 0 1 0 9 12.6 A2 2 0 1 0 9 8.6 Z M15 8.6 A2 2 0 1 0 15 12.6 A2 2 0 1 0 15 8.6 Z',
      star: 'M12 2.5 L14.8 8.8 L21.6 9.6 L16.4 14.2 L17.9 20.9 L12 17.3 L6.1 20.9 L7.6 14.2 L2.4 9.6 L9.2 8.8 Z',
      bauble: 'M10 3 H14 V5.5 H10 Z M12 6 A7 7 0 1 0 12 20 A7 7 0 1 0 12 6 Z',
      icicle: 'M6 3 H18 L14 14 L12 22 L10 14 Z',
      gift: 'M4 9 H20 V20 H4 Z M3 6 H21 V9 H3 Z M11 6 V20 H13 V6 Z',
      bell: 'M12 3 C8.7 3 6.5 5.4 6.5 9 V14 L4.5 17 H19.5 L17.5 14 V9 C17.5 5.4 15.3 3 12 3 Z M10 18.5 A2 2 0 0 0 14 18.5 Z',
      snowflake: 'M11 2 H13 V22 H11 Z M3.4 7 L19.6 16.4 L18.6 18.1 L2.4 8.7 Z M18.6 5.9 L19.6 7.6 L3.4 17 L2.4 15.3 Z'
    };
    var svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      width: size || 20,
      height: size || 20,
      'aria-hidden': 'true'
    });
    var d = paths[name] || paths.star;
    var pathAttrs = { d: d, fill: 'currentColor' };
    if (name === 'skull' || name === 'bauble') {
      pathAttrs['fill-rule'] = 'evenodd';
    }
    svg.appendChild(createSvgEl('path', pathAttrs));
    return svg;
  }

  var initialPrefs = loadLocalPrefs();
  var state = {
    deviceId: getOrCreateDeviceId(),
    profile: {
      deviceId: null,
      username: null,
      usernameApproved: false,
      avatar: (initialPrefs && initialPrefs.avatar) || H.pickNextAvatar(null),
      grade: (initialPrefs && initialPrefs.grade) || null,
      wishId: null,
      wishEditCount: 0,
      lastWishEditAt: null,
      candySentCount: 0
    },
    localAvatarDirty: Boolean(initialPrefs && initialPrefs.avatar),
    localGradeDirty: Boolean(initialPrefs && initialPrefs.grade),
    banned: false,
    appId: 'idle',
    phase: 'idle',
    payload: null,
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500,
    users: [],
    candyInbox: [],
    unreadInboxCount: 0,
    isTyping: false,
    pendingTarget: null,
    skippedGuessUsername: false,
    showsOver: false,
    stageEnded: false,
    connStatus: 'connecting',
    reconnectAttempt: 0,
    reconnectTimer: null,
    pingTimer: null,
    redirectTimer: null,
    ws: null,
    mountGen: 0,
    mountedAppId: null,
    mountedCleanups: [],
    phaseListeners: [],
    modListeners: [],
    inboxListeners: [],
    usersListeners: [],
    activeModeration: null,
    modHoldTimer: null,
    modSafetyTimer: null,
    pendingUsernamePrompt: null,
    lastAttemptedUsername: '',
    drafts: {
      wishText: '',
      wishCity: 'Vancouver, Canada',
      savedWishText: '',
      candyToUserId: '',
      candyText: '',
      candyAnonymous: false
    },
    remoteScriptCache: {},
    remoteCssLoaded: {},
    reqSeq: 0
  };
  state.profile.deviceId = state.deviceId;

  function nextRequestId() {
    state.reqSeq += 1;
    return 'req_' + Date.now().toString(36) + '_' + state.reqSeq;
  }

  function isReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_err) {
      return false;
    }
  }

  function setConnectionStatus(status, label) {
    state.connStatus = status;
    ROOT_EL.setAttribute('data-conn', status);
    if (CONN_EL) CONN_EL.setAttribute('data-conn', status);
    if (STATUS_EL) STATUS_EL.textContent = label;
    if (ENDED_BANNER_EL) {
      ENDED_BANNER_EL.hidden = !state.stageEnded;
    }
  }

  function renderHeader() {
    if (AVATAR_ICON_EL) {
      AVATAR_ICON_EL.innerHTML = '';
      AVATAR_ICON_EL.appendChild(buildAvatarSvg(state.profile.avatar, 30));
    }
    if (USERNAME_LABEL_EL) {
      USERNAME_LABEL_EL.textContent = state.profile.username || 'Elf';
    }
    if (GRADE_SELECT_EL) {
      var want = state.profile.grade || '';
      if (GRADE_SELECT_EL.value !== want) {
        GRADE_SELECT_EL.value = want;
      }
    }
    if (BANNED_BANNER_EL) {
      BANNED_BANNER_EL.hidden = !state.banned;
    }
    renderInboxBadge();
  }

  function renderInboxBadge() {
    if (!INBOX_COUNT_EL) return;
    INBOX_COUNT_EL.textContent = String(state.candyInbox.length);
    INBOX_COUNT_EL.setAttribute('data-unread', state.unreadInboxCount > 0 ? 'true' : 'false');
  }

  function renderStickyBanner() {
    if (!STICKY_BANNER_EL || !STICKY_TEXT_EL) return;
    if (state.isTyping && state.pendingTarget) {
      STICKY_TEXT_EL.textContent =
        'Stage moved to ' + H.getAppLabel(state.pendingTarget.appId) + ' — Finish or Switch';
      STICKY_BANNER_EL.hidden = false;
    } else {
      STICKY_TEXT_EL.textContent = '';
      STICKY_BANNER_EL.hidden = true;
    }
  }

  function notifyPhaseListeners(phase) {
    var list = state.phaseListeners.slice();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](phase);
      } catch (_err) {
        // Ignore app listener errors
      }
    }
  }

  function notifyModListeners(evt) {
    var list = state.modListeners.slice();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](evt);
      } catch (_err) {
        // Ignore app listener errors
      }
    }
  }

  function notifyInboxListeners() {
    var snapshot = state.candyInbox.slice();
    var list = state.inboxListeners.slice();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](snapshot);
      } catch (_err) {
        // Ignore app listener errors
      }
    }
  }

  function notifyUsersListeners() {
    var snapshot = state.users.slice();
    var list = state.usersListeners.slice();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](snapshot);
      } catch (_err) {
        // Ignore app listener errors
      }
    }
  }

  function sendRaw(obj) {
    if (!state.ws || state.ws.readyState !== 1) return false;
    try {
      state.ws.send(JSON.stringify(obj));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function clearModHoldTimer() {
    if (state.modHoldTimer !== null) {
      clearTimeout(state.modHoldTimer);
      state.modHoldTimer = null;
    }
  }

  function clearModSafetyTimer() {
    if (state.modSafetyTimer !== null) {
      clearTimeout(state.modSafetyTimer);
      state.modSafetyTimer = null;
    }
  }

  function setModerationOverlayPending(modelName) {
    if (!MOD_CARD_EL) return;
    var displayModel = String(modelName || state.modelDisplayName || 'AI Moderator');
    MOD_HEADING_EL.textContent = 'Checking your message';
    MOD_MSG_EL.textContent = displayModel + ' is checking your message for inappropriate content...';
    MOD_VERDICT_EL.hidden = true;
    MOD_VERDICT_EL.textContent = '';
    MOD_VERDICT_EL.removeAttribute('data-verdict');
    MOD_DETAIL_EL.hidden = true;
    MOD_DETAIL_EL.textContent = '';
    MOD_RECEIPT_EL.hidden = true;
    MOD_RECEIPT_EL.innerHTML = '';
    MOD_CLOSE_BTN.hidden = true;
    MOD_CARD_EL.hidden = false;
  }

  function appendReceiptRow(label, value, extraAttrs) {
    var dt = document.createElement('dt');
    dt.textContent = label;
    var dd = document.createElement('dd');
    dd.textContent = value;
    if (extraAttrs) {
      var keys = Object.keys(extraAttrs);
      for (var i = 0; i < keys.length; i++) {
        dd.setAttribute(keys[i], String(extraAttrs[keys[i]]));
      }
    }
    MOD_RECEIPT_EL.appendChild(dt);
    MOD_RECEIPT_EL.appendChild(dd);
  }

  function showModerationResultUI(msg) {
    if (!MOD_CARD_EL) return;
    var verdict = msg.verdict || 'ask_to_change';
    var tier = (msg.wish && msg.wish.tier) || msg.tier || null;
    var score = msg.wish && msg.wish.score !== undefined ? msg.wish.score : msg.score;
    var stats = H.formatReceiptStats(msg.receipt, {
      verdict: verdict,
      tier: tier,
      score: score
    });

    if (verdict === 'allow') {
      MOD_HEADING_EL.textContent = 'Approved';
      MOD_VERDICT_EL.textContent =
        msg.kind === 'wish' || msg.kind === 'wish_edit'
          ? 'Wish live on the globe' + (stats.tier ? ' (' + stats.tier.toUpperCase() + ')' : '')
          : msg.kind === 'candy_gram'
            ? 'Candy Gram delivered'
            : 'Stage name approved';
    } else if (verdict === 'ban') {
      MOD_HEADING_EL.textContent = 'Message blocked';
      MOD_VERDICT_EL.textContent = 'Device muted for assembly';
    } else {
      MOD_HEADING_EL.textContent = 'Try another phrasing';
      MOD_VERDICT_EL.textContent = 'Needs a quick change';
    }

    MOD_MSG_EL.textContent = stats.modelDisplayName + ' finished checking your message.';
    MOD_VERDICT_EL.setAttribute('data-verdict', verdict);
    MOD_VERDICT_EL.hidden = false;

    var detailText = '';
    if (verdict === 'allow') {
      if (msg.kind === 'wish' || msg.kind === 'wish_edit') {
        var editsLeft = typeof msg.remainingEdits === 'number' ? msg.remainingEdits : Math.max(0, 3 - (state.profile.wishEditCount || 0));
        detailText = 'Remaining wish edits: ' + editsLeft + '.';
      } else if (msg.kind === 'candy_gram') {
        var gramsLeft = typeof msg.remainingCandyGrams === 'number' ? msg.remainingCandyGrams : Math.max(0, 3 - (state.profile.candySentCount || 0));
        detailText = 'Candy Grams remaining: ' + gramsLeft + '.';
      } else {
        detailText = 'Your guess and stage name are live.';
      }
    } else if (verdict === 'ban') {
      detailText = 'Inappropriate content detected. Further submissions are blocked.';
    } else {
      detailText = stats.refusal || stats.error
        ? 'Could not verify this message safely. Please try wording it clearly.'
        : 'Please write a clear, assembly-friendly message and try again.';
    }
    MOD_DETAIL_EL.textContent = detailText;
    MOD_DETAIL_EL.hidden = false;

    MOD_RECEIPT_EL.innerHTML = '';
    appendReceiptRow('Model', stats.modelDisplayName);
    appendReceiptRow('AI Latency', stats.latencyLabel);
    appendReceiptRow('P(allow)', stats.pAllowPercent);
    appendReceiptRow('Confidence', stats.confidencePercent);
    appendReceiptRow('Batch Size', String(stats.batchSize));
    if (stats.tier) {
      appendReceiptRow('Wish Tier', stats.tier.toUpperCase(), { 'data-tier': stats.tier });
    }
    if (stats.score !== null) {
      appendReceiptRow('Quality Score', stats.score + ' / 100');
    }
    MOD_RECEIPT_EL.hidden = false;
    MOD_CLOSE_BTN.hidden = false;
    MOD_CARD_EL.hidden = false;
  }

  function showModerationErrorUI(title, message) {
    if (!MOD_CARD_EL) return;
    MOD_HEADING_EL.textContent = title || 'Could not send';
    MOD_MSG_EL.textContent = message || 'Please try again in a moment.';
    MOD_VERDICT_EL.hidden = true;
    MOD_DETAIL_EL.hidden = true;
    MOD_RECEIPT_EL.hidden = true;
    MOD_RECEIPT_EL.innerHTML = '';
    MOD_CLOSE_BTN.hidden = false;
    MOD_CARD_EL.hidden = false;
  }

  function startModerationHold(requestId, kind, modelName, minHoldMs) {
    clearModHoldTimer();
    clearModSafetyTimer();
    var hold = Number.isFinite(Number(minHoldMs)) ? Math.max(0, Number(minHoldMs)) : state.minHoldMs;
    var displayModel = String(modelName || state.modelDisplayName || 'Bison 1');
    state.activeModeration = {
      requestId: requestId,
      kind: kind,
      submittedAt: Date.now(),
      minHoldMs: hold,
      modelDisplayName: displayModel
    };
    setModerationOverlayPending(displayModel);
    notifyModListeners({
      status: 'pending',
      requestId: requestId,
      kind: kind,
      modelDisplayName: displayModel,
      minHoldMs: hold
    });
    var safetyDelay = Math.max(MOD_SAFETY_TIMEOUT_MS, hold + 8000);
    state.modSafetyTimer = setTimeout(function () {
      state.modSafetyTimer = null;
      if (!state.activeModeration || state.activeModeration.requestId !== requestId || state.modHoldTimer !== null) {
        return;
      }
      state.activeModeration = null;
      showModerationErrorUI(
        'Check timed out',
        'No response arrived from the stage server. Please close this notice and try sending again.'
      );
      notifyModListeners({
        status: 'error',
        requestId: requestId,
        code: 'moderation_timeout',
        message: 'Check timed out. Please try sending again.'
      });
    }, safetyDelay);
  }

  function setTypingState(nextTyping) {
    var flag = Boolean(nextTyping);
    if (state.isTyping === flag) {
      if (!flag && state.pendingTarget) flushPendingAutoFollow();
      return;
    }
    state.isTyping = flag;
    if (!flag && state.pendingTarget) {
      flushPendingAutoFollow();
    } else {
      renderStickyBanner();
    }
  }

  function flushPendingAutoFollow() {
    if (!state.pendingTarget) {
      renderStickyBanner();
      return;
    }
    var target = state.pendingTarget;
    state.pendingTarget = null;
    state.isTyping = false;
    renderStickyBanner();
    var next = H.resolveAutoFollow(state.appId, state.phase, target.appId, target.phase, false);
    if (next.changed) {
      applyAppAndPhase(next.appId, next.phase, state.payload);
    }
  }

  function handleStageSyncMessage(msg) {
    if (msg.modelDisplayName) state.modelDisplayName = String(msg.modelDisplayName);
    if (Number.isFinite(Number(msg.minHoldMs))) state.minHoldMs = Math.max(0, Number(msg.minHoldMs));
    if (msg.payload !== undefined) state.payload = msg.payload;

    var nextAppId = msg.appId || 'idle';
    var nextPhase = msg.phase || 'idle';
    var decision = H.resolveAutoFollow(state.appId, state.phase, nextAppId, nextPhase, state.isTyping);

    if (decision.held) {
      state.pendingTarget = decision.pending;
      renderStickyBanner();
      return;
    }

    state.pendingTarget = null;
    renderStickyBanner();
    if (decision.changed) {
      applyAppAndPhase(decision.appId, decision.phase, state.payload);
    }
  }

  function openUsernameModal(options) {
    if (!USER_MODAL_EL || !USER_INPUT_EL) return;
    state.pendingUsernamePrompt = options || null;
    USER_INPUT_EL.value = state.profile.username || state.lastAttemptedUsername || '';
    USER_ERROR_EL.hidden = true;
    USER_ERROR_EL.textContent = '';
    if (USER_CANCEL_BTN) {
      USER_CANCEL_BTN.textContent = options && options.allowSkip ? 'Play as Elf' : 'Cancel';
    }
    if (USER_SUBMIT_BTN) {
      USER_SUBMIT_BTN.textContent = options && options.submitLabel ? options.submitLabel : 'Save & Send';
    }
    USER_MODAL_EL.hidden = false;
    try {
      USER_INPUT_EL.focus();
    } catch (_err) {
      // Ignore focus errors in headless contexts
    }
  }

  function closeUsernameModal(reason) {
    var pending = state.pendingUsernamePrompt;
    state.pendingUsernamePrompt = null;
    if (USER_MODAL_EL) USER_MODAL_EL.hidden = true;
    if (USER_ERROR_EL) {
      USER_ERROR_EL.hidden = true;
      USER_ERROR_EL.textContent = '';
    }
    if (reason === 'cancel' && pending && typeof pending.onCancel === 'function') {
      pending.onCancel();
    }
  }

  function submitOutboundAction(kind, payload) {
    var wireType = H.mapOutboundWireType(kind);
    if (!wireType) return false;

    var data = payload && typeof payload === 'object' ? Object.assign({}, payload) : {};

    if (state.banned) {
      showModerationErrorUI('Device muted', 'Submissions are disabled for this device.');
      return false;
    }

    if (wireType === 'telemetry_guess') {
      var hasExplicitUser = typeof data.username === 'string' && data.username.trim().length > 0;
      if (!hasExplicitUser && !state.profile.username && !state.skippedGuessUsername) {
        openUsernameModal({
          allowSkip: true,
          submitLabel: 'Save & Lock Guess',
          onSubmit: function (username) {
            state.lastAttemptedUsername = username;
            state.profile.username = username;
            state.profile.usernameApproved = false;
            renderHeader();
            submitOutboundAction('telemetry_guess', Object.assign({}, data, { username: username }));
          },
          onCancel: function () {
            state.skippedGuessUsername = true;
            submitOutboundAction('telemetry_guess', data);
          }
        });
        return true;
      }

      var needsUserMod = Boolean(
        hasExplicitUser
          ? (!state.profile.usernameApproved || data.username.trim() !== state.profile.username)
          : (state.profile.username && !state.profile.usernameApproved)
      );

      if (needsUserMod) {
        var guessReqId = data.requestId || nextRequestId();
        data.requestId = guessReqId;
        if (!hasExplicitUser && state.profile.username) data.username = state.profile.username;
        startModerationHold(guessReqId, 'username', state.modelDisplayName, state.minHoldMs);
        if (!sendRaw(Object.assign({ type: wireType }, data))) {
          clearModHoldTimer();
          clearModSafetyTimer();
          state.activeModeration = null;
          showModerationErrorUI('Reconnecting', 'Not connected to the stage yet. Try again in a moment.');
          return false;
        }
        return true;
      }

      return sendRaw(Object.assign({ type: wireType }, data));
    }

    if (wireType === 'wish_submit' || wireType === 'wish_edit' || wireType === 'candy_gram_send') {
      var modKind =
        wireType === 'candy_gram_send'
          ? 'candy_gram'
          : wireType === 'wish_edit' || state.profile.wishId
            ? 'wish_edit'
            : 'wish';

      var suppliedName = typeof data.username === 'string' ? data.username.trim() : '';
      if (!suppliedName && !state.profile.username) {
        openUsernameModal({
          allowSkip: false,
          submitLabel: 'Save & Send',
          onSubmit: function (username) {
            state.lastAttemptedUsername = username;
            state.profile.username = username;
            state.profile.usernameApproved = false;
            renderHeader();
            submitOutboundAction(wireType, Object.assign({}, data, { username: username }));
          }
        });
        return true;
      }

      if (!suppliedName && state.profile.username) {
        data.username = state.profile.username;
      }
      var reqId = data.requestId || nextRequestId();
      data.requestId = reqId;
      startModerationHold(reqId, modKind, state.modelDisplayName, state.minHoldMs);

      if (!sendRaw(Object.assign({ type: wireType }, data))) {
        clearModHoldTimer();
        clearModSafetyTimer();
        state.activeModeration = null;
        showModerationErrorUI('Reconnecting', 'Not connected to the stage yet. Please tap Send again once reconnected.');
        return false;
      }
      return true;
    }

    return sendRaw(Object.assign({ type: wireType }, data));
  }

  function unmountCurrentApp() {
    var cleanups = state.mountedCleanups.splice(0, state.mountedCleanups.length);
    for (var i = cleanups.length - 1; i >= 0; i--) {
      try {
        cleanups[i]();
      } catch (_err) {
        // Keep tearing down remaining cleanups
      }
    }
    state.phaseListeners = [];
    state.modListeners = [];
    state.inboxListeners = [];
    state.usersListeners = [];
    state.mountedAppId = null;
    MOUNT_ROOT.innerHTML = '';
  }

  function buildRemoteContext(appId) {
    var subs = state.mountedCleanups;
    var r = {
      appId: appId,
      get user() {
        return {
          userId: state.deviceId,
          username: state.profile.username || 'Elf',
          avatar: {
            shape: sanitizeShape(state.profile.avatar && state.profile.avatar.shape),
            color: sanitizeColor(state.profile.avatar && state.profile.avatar.color)
          },
          grade: state.profile.grade || null
        };
      },
      get phase() {
        return state.phase;
      },
      get payload() {
        return state.payload;
      },
      get users() {
        return state.users.slice();
      },
      get candyInbox() {
        return state.candyInbox.slice();
      },
      get modelName() {
        return state.modelDisplayName;
      },
      get minHoldMs() {
        return state.minHoldMs;
      },
      reducedMotion: isReducedMotion(),
      onPhase: function (fn) {
        if (typeof fn !== 'function') return function () {};
        state.phaseListeners.push(fn);
        var off = function () {
          var idx = state.phaseListeners.indexOf(fn);
          if (idx !== -1) state.phaseListeners.splice(idx, 1);
        };
        subs.push(off);
        return off;
      },
      send: function (kind, payload) {
        return submitOutboundAction(kind, payload);
      },
      on: function (target, type, fn, opts) {
        if (!target || typeof target.addEventListener !== 'function') return function () {};
        target.addEventListener(type, fn, opts);
        var off = function () {
          try {
            target.removeEventListener(type, fn, opts);
          } catch (_err) {
            // Ignore removal failures
          }
        };
        subs.push(off);
        return off;
      },
      frame: function (fn) {
        if (typeof fn !== 'function') return function () {};
        var raf = window.requestAnimationFrame || function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
        var caf = window.cancelAnimationFrame || clearTimeout;
        var active = true;
        var id = null;
        var start = null;
        var prev = null;
        function tick(nowTs) {
          if (!active) return;
          if (start === null) {
            start = nowTs;
            prev = nowTs;
          }
          var dt = Math.min(0.1, Math.max(0, (nowTs - prev) / 1000));
          var elapsed = Math.max(0, (nowTs - start) / 1000);
          prev = nowTs;
          try {
            fn(dt, elapsed);
          } catch (_err) {
            // Keep shell resilient
          }
          if (active) id = raf(tick);
        }
        id = raf(tick);
        var off = function () {
          active = false;
          if (id !== null) caf(id);
        };
        subs.push(off);
        return off;
      },
      timeout: function (fn, ms) {
        var timer = setTimeout(fn, ms);
        var off = function () {
          clearTimeout(timer);
        };
        subs.push(off);
        return off;
      },
      cleanup: function (fn) {
        if (typeof fn === 'function') subs.push(fn);
      },
      setTyping: function (typing) {
        setTypingState(typing);
      },
      onModeration: function (fn) {
        if (typeof fn !== 'function') return function () {};
        state.modListeners.push(fn);
        var off = function () {
          var idx = state.modListeners.indexOf(fn);
          if (idx !== -1) state.modListeners.splice(idx, 1);
        };
        subs.push(off);
        return off;
      },
      onCandyInbox: function (fn) {
        if (typeof fn !== 'function') return function () {};
        state.inboxListeners.push(fn);
        try {
          fn(state.candyInbox.slice());
        } catch (_err) {
          // Ignore
        }
        var off = function () {
          var idx = state.inboxListeners.indexOf(fn);
          if (idx !== -1) state.inboxListeners.splice(idx, 1);
        };
        subs.push(off);
        return off;
      },
      onUsers: function (fn) {
        if (typeof fn !== 'function') return function () {};
        state.usersListeners.push(fn);
        try {
          fn(state.users.slice());
        } catch (_err) {
          // Ignore
        }
        var off = function () {
          var idx = state.usersListeners.indexOf(fn);
          if (idx !== -1) state.usersListeners.splice(idx, 1);
        };
        subs.push(off);
        return off;
      }
    };
    return r;
  }

  function loadAppCssOnce(appId) {
    if (!APP_ID_RE.test(appId) || appId === 'idle') return;
    if (state.remoteCssLoaded[appId]) return;
    state.remoteCssLoaded[appId] = true;
    try {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/apps/' + encodeURIComponent(appId) + '/remote.css';
      link.onerror = function () {
        if (link.parentNode) link.parentNode.removeChild(link);
      };
      document.head.appendChild(link);
    } catch (_err) {
      // Ignore CSS load failures when app has no remote.css
    }
  }

  function loadAppRemoteScript(appId) {
    if (!APP_ID_RE.test(appId) || appId === 'idle') {
      return Promise.resolve(false);
    }
    if (window.__NOEL_REMOTES && window.__NOEL_REMOTES[appId] && typeof window.__NOEL_REMOTES[appId].mount === 'function') {
      return Promise.resolve(true);
    }
    if (state.remoteScriptCache[appId]) {
      return state.remoteScriptCache[appId];
    }

    loadAppCssOnce(appId);

    state.remoteScriptCache[appId] = new Promise(function (resolve) {
      var settled = false;
      var finish = function (ok) {
        if (settled) return;
        settled = true;
        clearTimeout(guardTimer);
        resolve(ok);
      };
      var guardTimer = setTimeout(function () {
        finish(Boolean(window.__NOEL_REMOTES && window.__NOEL_REMOTES[appId]));
      }, 2500);

      try {
        var script = document.createElement('script');
        script.src = '/apps/' + encodeURIComponent(appId) + '/remote.js';
        script.onload = function () {
          finish(Boolean(window.__NOEL_REMOTES && window.__NOEL_REMOTES[appId] && typeof window.__NOEL_REMOTES[appId].mount === 'function'));
        };
        script.onerror = function () {
          finish(false);
        };
        document.head.appendChild(script);
      } catch (_err) {
        finish(false);
      }
    });

    return state.remoteScriptCache[appId];
  }

  function makeElement(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function mountFallbackApp(mountEl, appId, r) {
    var card = makeElement('section', 'shell-fallback');
    card.setAttribute('data-app-id', appId);
    card.setAttribute('data-phase', r.phase || 'idle');

    var kicker = makeElement('p', 'shell-kicker', H.getAppLabel(appId));
    card.appendChild(kicker);

    if (appId === 'idle') {
      card.appendChild(makeElement('h1', 'shell-title', 'Eyes on the big screen'));
      card.appendChild(makeElement('p', 'shell-muted', 'Your remote switches automatically whenever the stage opens an app.'));
      var tips = makeElement('p', 'shell-status-note', 'Shuffle your geometric avatar or pick your grade above while waiting.');
      card.appendChild(tips);
      if (state.candyInbox.length > 0) {
        var openInboxBtn = makeElement('button', 'shell-btn', 'View ' + state.candyInbox.length + ' Candy Gram(s)');
        openInboxBtn.type = 'button';
        r.on(openInboxBtn, 'click', function () {
          openInboxPanel();
        });
        card.appendChild(openInboxBtn);
      }
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'wishlist-globe') {
      mountWishlistFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'sprint-telemetry') {
      mountTelemetryFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'polar-observatory') {
      mountObservatoryFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'candy-grams') {
      mountCandyGramsFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'sled-grand-prix') {
      mountSledFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'ornament-tree') {
      mountOrnamentTreeFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    if (appId === 'santa-tracker') {
      mountSantaTrackerFallback(card, r);
      mountEl.appendChild(card);
      return;
    }

    card.appendChild(makeElement('h1', 'shell-title', H.getAppLabel(appId)));
    card.appendChild(makeElement('p', 'shell-muted', 'Watch the big screen for live instructions.'));
    mountEl.appendChild(card);
  }

  function mountWishlistFallback(card, r) {
    var hasWish = Boolean(state.profile.wishId);
    var title = makeElement('h1', 'shell-title', hasWish ? 'Edit your North Pole wish' : 'Send a wish to the Globe');
    var sub = makeElement('p', 'shell-muted', 'AI scores your wish quality for Bronze, Silver, or Gold ring placement.');
    card.appendChild(title);
    card.appendChild(sub);

    var form = makeElement('form', 'shell-stack');
    form.noValidate = true;

    var textField = makeElement('label', 'shell-field');
    var textHead = makeElement('span', 'shell-field-head');
    textHead.appendChild(makeElement('span', '', 'Your wish'));
    var counter = makeElement('span', 'shell-counter', '0 / 300');
    textHead.appendChild(counter);
    textField.appendChild(textHead);

    var textarea = makeElement('textarea', 'shell-textarea');
    textarea.maxLength = 300;
    textarea.placeholder = 'Share a wish for yourself, friends, or the school...';
    textarea.value = state.drafts.wishText || state.drafts.savedWishText || '';
    textField.appendChild(textarea);
    form.appendChild(textField);

    var cityField = makeElement('label', 'shell-field');
    cityField.appendChild(makeElement('span', '', 'City pin on the globe'));
    var citySelect = makeElement('select', 'shell-select');
    for (var i = 0; i < H.CITY_OPTIONS.length; i++) {
      var opt = document.createElement('option');
      opt.value = H.CITY_OPTIONS[i];
      opt.textContent = H.CITY_OPTIONS[i];
      citySelect.appendChild(opt);
    }
    citySelect.value = state.drafts.wishCity || 'Vancouver, Canada';
    cityField.appendChild(citySelect);
    form.appendChild(cityField);

    var statusNote = makeElement('p', 'shell-status-note', '');
    var actions = makeElement('div', 'shell-row');
    var clearBtn = makeElement('button', 'shell-btn', 'Clear');
    clearBtn.type = 'button';
    var submitBtn = makeElement('button', 'shell-btn shell-btn--primary', hasWish ? 'Update Wish' : 'Send Wish');
    submitBtn.type = 'submit';
    actions.appendChild(clearBtn);
    actions.appendChild(submitBtn);
    form.appendChild(actions);
    form.appendChild(statusNote);
    card.appendChild(form);

    function refreshMeta() {
      var len = textarea.value.length;
      counter.textContent = len + ' / 300';
      var isEdit = Boolean(state.profile.wishId);
      title.textContent = isEdit ? 'Edit your North Pole wish' : 'Send a wish to the Globe';
      submitBtn.textContent = isEdit ? 'Update Wish' : 'Send Wish';
      var editsLeft = Math.max(0, 3 - (state.profile.wishEditCount || 0));
      if (isEdit) {
        statusNote.textContent = 'Edits remaining: ' + editsLeft + ' of 3 (15s cooldown between edits).';
        submitBtn.disabled = editsLeft <= 0 || state.banned;
      } else {
        statusNote.textContent = '';
        submitBtn.disabled = state.banned;
      }
    }

    refreshMeta();

    r.on(textarea, 'input', function () {
      state.drafts.wishText = textarea.value;
      counter.textContent = textarea.value.length + ' / 300';
      r.setTyping(textarea.value.trim().length > 0);
    });

    r.on(citySelect, 'change', function () {
      state.drafts.wishCity = citySelect.value;
    });

    r.on(clearBtn, 'click', function () {
      textarea.value = '';
      state.drafts.wishText = '';
      r.setTyping(false);
      refreshMeta();
    });

    r.on(form, 'submit', function (e) {
      e.preventDefault();
      var text = textarea.value.trim();
      if (!text) {
        statusNote.textContent = 'Write a wish before sending.';
        return;
      }
      var kind = state.profile.wishId ? 'wish_edit' : 'wish_submit';
      r.send(kind, { text: text, city: citySelect.value });
    });

    r.onModeration(function (evt) {
      if (evt && evt.status === 'result' && evt.verdict === 'allow' && (evt.kind === 'wish' || evt.kind === 'wish_edit')) {
        state.drafts.savedWishText = textarea.value.trim();
        state.drafts.wishText = '';
        refreshMeta();
      } else if (evt && evt.status === 'error') {
        statusNote.textContent = evt.message || 'Could not send wish.';
      }
    });
  }

  function mountTelemetryFallback(card, r) {
    var MIN = 1e6;
    var MAX = 1e10;
    var STEPS = 1000;
    var currentGuess = 100e6;
    var locked = false;
    var reactIcons = { gem: 'gem', slop: 'slop' };
    var tapTimes = [];

    function toGuess(step) {
      var g = MIN * Math.pow(MAX / MIN, step / STEPS);
      var mag = Math.pow(10, Math.floor(Math.log10(g)) - 1);
      return Math.round(g / mag) * mag;
    }

    function toStep(g) {
      return Math.round((Math.log(Math.min(MAX, Math.max(MIN, g)) / MIN) / Math.log(MAX / MIN)) * STEPS);
    }

    var body = makeElement('div', 'shell-stack');
    card.appendChild(body);

    function renderPhase(phase) {
      card.setAttribute('data-phase', phase || 'idle');
      body.innerHTML = '';

      if (phase === 'guess') {
        body.appendChild(makeElement('h1', 'shell-title', 'Guess the total AI tokens burned'));
        var readout = makeElement('div', 'shell-readout', Math.round(currentGuess).toLocaleString('en-US'));
        var compact = makeElement('p', 'shell-muted', H.formatCompactNumber(currentGuess) + ' tokens');
        var slider = makeElement('input', 'shell-slider');
        slider.type = 'range';
        slider.min = '0';
        slider.max = String(STEPS);
        slider.step = '1';
        slider.value = String(toStep(currentGuess));
        slider.setAttribute('aria-label', 'Token guess slider');

        var exactInput = makeElement('input', 'shell-input');
        exactInput.type = 'number';
        exactInput.min = '0';
        exactInput.max = '1000000000000';
        exactInput.placeholder = 'Or enter exact tokens';

        var lockBtn = makeElement('button', 'shell-btn shell-btn--primary shell-btn--block', locked ? 'Change guess' : 'Lock it in');
        lockBtn.type = 'button';
        var note = makeElement('p', 'shell-status-note', locked ? 'Guess locked: ' + H.formatCompactNumber(currentGuess) : '');

        r.on(slider, 'input', function () {
          if (locked) return;
          currentGuess = toGuess(Number(slider.value));
          readout.textContent = Math.round(currentGuess).toLocaleString('en-US');
          compact.textContent = H.formatCompactNumber(currentGuess) + ' tokens';
          exactInput.value = '';
        });

        r.on(exactInput, 'input', function () {
          if (locked) return;
          var parsed = Number(exactInput.value);
          if (Number.isFinite(parsed) && parsed >= 0) {
            currentGuess = Math.min(1e12, Math.round(parsed));
            readout.textContent = Math.round(currentGuess).toLocaleString('en-US');
            compact.textContent = H.formatCompactNumber(currentGuess) + ' tokens';
            slider.value = String(toStep(currentGuess));
          }
        });

        r.on(lockBtn, 'click', function () {
          if (locked) {
            locked = false;
            lockBtn.textContent = 'Lock it in';
            note.textContent = '';
            return;
          }
          locked = true;
          lockBtn.textContent = 'Change guess';
          note.textContent = 'Locked in at ' + H.formatCompactNumber(currentGuess) + '.';
          r.send('telemetry-guess', { guess: currentGuess });
        });

        body.appendChild(readout);
        body.appendChild(compact);
        body.appendChild(slider);
        body.appendChild(exactInput);
        body.appendChild(lockBtn);
        body.appendChild(note);
        return;
      }

      if (phase === 'reveal') {
        body.appendChild(makeElement('h1', 'shell-title', 'Guesses locked'));
        body.appendChild(makeElement('p', 'shell-muted', 'Watch the big screen for the closest guesser reveal.'));
        return;
      }

      if (phase === 'react') {
        body.appendChild(makeElement('h1', 'shell-title', 'Live Reaction'));
        body.appendChild(makeElement('p', 'shell-muted', 'Pick an icon and tap to send live reactions to the stage.'));

        var iconRow = makeElement('div', 'shell-split-actions');
        ['gem', 'slop'].forEach(function (side) {
          var group = makeElement('div', 'shell-chip-grid');
          var ids = side === 'gem' ? ['gem', 'spark', 'crown'] : ['slop', 'trash', 'skull'];
          ids.forEach(function (id) {
            var chip = makeElement('button', 'shell-chip-btn');
            chip.type = 'button';
            chip.setAttribute('aria-label', side + ' ' + id);
            chip.setAttribute('aria-pressed', String(reactIcons[side] === id));
            chip.appendChild(buildIconSvg(id, 18));
            r.on(chip, 'click', function () {
              reactIcons[side] = id;
              var all = group.querySelectorAll('.shell-chip-btn');
              for (var k = 0; k < all.length; k++) {
                all[k].setAttribute('aria-pressed', String(all[k] === chip));
              }
            });
            group.appendChild(chip);
          });
          iconRow.appendChild(group);
        });
        body.appendChild(iconRow);

        var split = makeElement('div', 'shell-split-actions');
        var gemBtn = makeElement('button', 'shell-btn shell-btn--primary shell-big-pad', 'AI GEM');
        gemBtn.type = 'button';
        var slopBtn = makeElement('button', 'shell-btn shell-btn--danger shell-big-pad', 'AI SLOP');
        slopBtn.type = 'button';

        function sendReact(side) {
          var now = Date.now();
          while (tapTimes.length > 0 && now - tapTimes[0] > 1000) tapTimes.shift();
          if (tapTimes.length >= 10) return;
          tapTimes.push(now);
          r.send('telemetry-react', { side: side, icon: reactIcons[side] });
        }

        r.on(gemBtn, 'click', function () { sendReact('gem'); });
        r.on(slopBtn, 'click', function () { sendReact('slop'); });
        split.appendChild(gemBtn);
        split.appendChild(slopBtn);
        body.appendChild(split);
        return;
      }

      body.appendChild(makeElement('h1', 'shell-title', 'Eyes on the big screen'));
      body.appendChild(makeElement('p', 'shell-muted', 'Token guessing will begin shortly.'));
    }

    renderPhase(r.phase || 'idle');
    r.onPhase(function (p) {
      if (p === 'idle') locked = false;
      renderPhase(p);
    });
  }

  function mountObservatoryFallback(card, r) {
    var colors = ['#7ce8f2', '#fde68a', '#f472b6', '#4ad4a0', '#fb923c', '#f8fafc'];
    var chosenColor = colors[0];
    var launchTimes = [];
    var pointerStart = null;

    card.appendChild(makeElement('h1', 'shell-title', 'Launch a Shooting Star'));
    card.appendChild(makeElement('p', 'shell-muted', 'Pick a sky color and swipe up or tap Launch.'));

    var paletteRow = makeElement('div', 'shell-chip-grid');
    colors.forEach(function (hex, idx) {
      var btn = makeElement('button', 'shell-chip-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Star color ' + (idx + 1));
      btn.setAttribute('aria-pressed', String(hex === chosenColor));
      var sw = makeElement('span', 'shell-swatch');
      sw.style.backgroundColor = hex;
      btn.appendChild(sw);
      r.on(btn, 'click', function () {
        chosenColor = hex;
        var all = paletteRow.querySelectorAll('.shell-chip-btn');
        for (var k = 0; k < all.length; k++) {
          all[k].setAttribute('aria-pressed', String(all[k] === btn));
        }
      });
      paletteRow.appendChild(btn);
    });
    card.appendChild(paletteRow);

    var pad = makeElement('div', 'shell-touchpad');
    pad.appendChild(makeElement('strong', '', 'Swipe upward here'));
    pad.appendChild(makeElement('span', 'shell-muted', 'Up to 3 shooting stars per second'));
    card.appendChild(pad);

    var status = makeElement('p', 'shell-status-note', '');
    var fallbackBtn = makeElement('button', 'shell-btn shell-btn--primary shell-btn--block', 'Launch Shooting Star');
    fallbackBtn.type = 'button';
    card.appendChild(fallbackBtn);
    card.appendChild(status);

    function fireStar(angle, power) {
      var now = Date.now();
      while (launchTimes.length > 0 && now - launchTimes[0] > 1000) launchTimes.shift();
      if (launchTimes.length >= 3) {
        status.textContent = 'Catching breath — max 3 stars per second.';
        return;
      }
      launchTimes.push(now);
      status.textContent = 'Launched shooting star!';
      r.send('shooting-star', { color: chosenColor, angle: angle, power: power });
    }

    r.on(pad, 'pointerdown', function (e) {
      pointerStart = { x: e.clientX, y: e.clientY, t: Date.now() };
    });

    r.on(pad, 'pointerup', function (e) {
      if (!pointerStart) return;
      var dx = e.clientX - pointerStart.x;
      var dy = pointerStart.y - e.clientY;
      pointerStart = null;
      if (dy < 18) return;
      var angle = Math.round(Math.max(-65, Math.min(65, (Math.atan2(dx, dy) * 180) / Math.PI)));
      var power = Math.round(Math.max(0.25, Math.min(1, dy / 180)) * 100) / 100;
      fireStar(angle, power);
    });

    r.on(fallbackBtn, 'click', function () {
      fireStar(Math.round((Math.random() - 0.5) * 40), 0.85);
    });
  }

  function mountCandyGramsFallback(card, r) {
    card.appendChild(makeElement('h1', 'shell-title', 'Send a Candy Gram'));
    card.appendChild(makeElement('p', 'shell-muted', 'Your message stays private between you and your recipient (limit 3).'));

    var form = makeElement('form', 'shell-stack');
    form.noValidate = true;

    var recField = makeElement('label', 'shell-field');
    recField.appendChild(makeElement('span', '', 'Recipient'));
    var recSelect = makeElement('select', 'shell-select');
    recField.appendChild(recSelect);
    form.appendChild(recField);

    var textField = makeElement('label', 'shell-field');
    var head = makeElement('span', 'shell-field-head');
    head.appendChild(makeElement('span', '', 'Note'));
    var counter = makeElement('span', 'shell-counter', '0 / 300');
    head.appendChild(counter);
    textField.appendChild(head);

    var textarea = makeElement('textarea', 'shell-textarea');
    textarea.maxLength = 300;
    textarea.placeholder = 'Write something kind or encouraging...';
    textarea.value = state.drafts.candyText || '';
    textField.appendChild(textarea);
    form.appendChild(textField);

    var anonLabel = makeElement('label', 'shell-checkbox-row');
    var anonBox = document.createElement('input');
    anonBox.type = 'checkbox';
    anonBox.checked = Boolean(state.drafts.candyAnonymous);
    anonLabel.appendChild(anonBox);
    anonLabel.appendChild(makeElement('span', '', 'Send anonymously (originates from Santa star)'));
    form.appendChild(anonLabel);

    var status = makeElement('p', 'shell-status-note', '');
    var row = makeElement('div', 'shell-row');
    var clearBtn = makeElement('button', 'shell-btn', 'Clear');
    clearBtn.type = 'button';
    var sendBtn = makeElement('button', 'shell-btn shell-btn--primary', 'Send Candy Gram');
    sendBtn.type = 'submit';
    var inboxBtn = makeElement('button', 'shell-btn', 'Open Inbox');
    inboxBtn.type = 'button';

    row.appendChild(clearBtn);
    row.appendChild(sendBtn);
    row.appendChild(inboxBtn);
    form.appendChild(row);
    form.appendChild(status);
    card.appendChild(form);

    function renderRecipients(usersList) {
      var prev = recSelect.value || state.drafts.candyToUserId;
      recSelect.innerHTML = '';
      var eligible = [];
      for (var i = 0; i < usersList.length; i++) {
        if (usersList[i] && usersList[i].userId && usersList[i].userId !== state.deviceId) {
          eligible.push(usersList[i]);
        }
      }
      if (eligible.length === 0) {
        var emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = 'Waiting for classmates to join...';
        recSelect.appendChild(emptyOpt);
      } else {
        var placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = 'Pick a classmate...';
        recSelect.appendChild(placeholder);
        for (var j = 0; j < eligible.length; j++) {
          var u = eligible[j];
          var opt = document.createElement('option');
          opt.value = u.userId;
          opt.textContent = u.username + (u.grade ? ' (Grade ' + u.grade + ')' : '');
          recSelect.appendChild(opt);
        }
        if (prev) recSelect.value = prev;
      }
      var remaining = Math.max(0, 3 - (state.profile.candySentCount || 0));
      status.textContent = 'Candy Grams remaining: ' + remaining + ' of 3.';
      sendBtn.disabled = remaining <= 0 || state.banned;
    }

    r.onUsers(renderRecipients);

    r.on(recSelect, 'change', function () {
      state.drafts.candyToUserId = recSelect.value;
    });

    r.on(textarea, 'input', function () {
      state.drafts.candyText = textarea.value;
      counter.textContent = textarea.value.length + ' / 300';
      r.setTyping(textarea.value.trim().length > 0);
    });

    r.on(anonBox, 'change', function () {
      state.drafts.candyAnonymous = anonBox.checked;
    });

    r.on(clearBtn, 'click', function () {
      textarea.value = '';
      state.drafts.candyText = '';
      counter.textContent = '0 / 300';
      r.setTyping(false);
    });

    r.on(inboxBtn, 'click', function () {
      openInboxPanel();
    });

    r.on(form, 'submit', function (e) {
      e.preventDefault();
      var toUserId = recSelect.value;
      var text = textarea.value.trim();
      if (!toUserId) {
        status.textContent = 'Choose a classmate first.';
        return;
      }
      if (!text) {
        status.textContent = 'Write a note before sending.';
        return;
      }
      r.send('candy-gram-send', {
        toUserId: toUserId,
        text: text,
        anonymous: anonBox.checked
      });
    });

    r.onModeration(function (evt) {
      if (evt && evt.status === 'result' && evt.kind === 'candy_gram' && evt.verdict === 'allow') {
        textarea.value = '';
        state.drafts.candyText = '';
        counter.textContent = '0 / 300';
        renderRecipients(state.users);
      } else if (evt && evt.status === 'error') {
        status.textContent = evt.message || 'Could not send Candy Gram.';
      }
    });
  }

  function mountSledFallback(card, r) {
    var teamGrade = H.SLED_GRADES.indexOf(state.profile.grade) !== -1 ? state.profile.grade : '9';
    var targetGrade = teamGrade === '12' ? '9' : '12';
    var cooldownUntil = 0;

    card.appendChild(makeElement('h1', 'shell-title', 'Grade Sled Grand Prix'));
    card.appendChild(makeElement('p', 'shell-muted', 'Coordinate Boost, Sabotage, and Shield on a 1.5s cooldown.'));

    var teamField = makeElement('label', 'shell-field');
    teamField.appendChild(makeElement('span', '', 'Your sled team'));
    var teamSelect = makeElement('select', 'shell-select');
    H.SLED_GRADES.forEach(function (g) {
      var opt = document.createElement('option');
      opt.value = g;
      opt.textContent = 'Grade ' + g;
      teamSelect.appendChild(opt);
    });
    teamSelect.value = teamGrade;
    teamField.appendChild(teamSelect);
    card.appendChild(teamField);

    var targetField = makeElement('label', 'shell-field');
    targetField.appendChild(makeElement('span', '', 'Sabotage rival'));
    var targetSelect = makeElement('select', 'shell-select');
    targetField.appendChild(targetSelect);
    card.appendChild(targetField);

    function syncRivals() {
      targetSelect.innerHTML = '';
      var rivals = H.SLED_GRADES.filter(function (g) { return g !== teamGrade; });
      rivals.forEach(function (g) {
        var opt = document.createElement('option');
        opt.value = g;
        opt.textContent = 'Grade ' + g;
        targetSelect.appendChild(opt);
      });
      if (rivals.indexOf(targetGrade) === -1) targetGrade = rivals[0];
      targetSelect.value = targetGrade;
    }
    syncRivals();

    r.on(teamSelect, 'change', function () {
      teamGrade = teamSelect.value;
      syncRivals();
    });
    r.on(targetSelect, 'change', function () {
      targetGrade = targetSelect.value;
    });

    var status = makeElement('p', 'shell-status-note', 'Ready to race.');
    var btnRow = makeElement('div', 'shell-stack');
    var boostBtn = makeElement('button', 'shell-btn shell-btn--primary shell-btn--block', 'Boost Grade ' + teamGrade);
    var sabBtn = makeElement('button', 'shell-btn shell-btn--danger shell-btn--block', 'Sabotage Rival');
    var shieldBtn = makeElement('button', 'shell-btn shell-btn--block', 'Aurora Shield');
    [boostBtn, sabBtn, shieldBtn].forEach(function (b) {
      b.type = 'button';
      btnRow.appendChild(b);
    });
    card.appendChild(btnRow);
    card.appendChild(status);

    function fireAction(action) {
      var now = Date.now();
      if (now < cooldownUntil) {
        status.textContent = 'Cooldown: ' + Math.ceil((cooldownUntil - now) / 100) / 10 + 's';
        return;
      }
      cooldownUntil = now + 1500;
      boostBtn.textContent = 'Boost Grade ' + teamGrade;
      var payload = { grade: teamGrade, action: action };
      if (action === 'sabotage') payload.targetGrade = targetGrade;
      r.send('sled-action', payload);
      status.textContent = 'Sent ' + action + ' for Grade ' + teamGrade + '!';
    }

    r.on(boostBtn, 'click', function () { fireAction('boost'); });
    r.on(sabBtn, 'click', function () { fireAction('sabotage'); });
    r.on(shieldBtn, 'click', function () { fireAction('shield'); });
  }

  function mountOrnamentTreeFallback(card, r) {
    var selectedShape = H.ORNAMENT_SHAPES[0];
    var colors = ['#ef4444', '#f59e0b', '#10b981', '#38bdf8', '#ec4899', '#f8fafc'];
    var selectedColor = colors[0];
    var cooldownUntil = 0;

    card.appendChild(makeElement('h1', 'shell-title', 'Decorate the Giant Tree'));
    card.appendChild(makeElement('p', 'shell-muted', 'Choose a preset shape and color, then tap the tree silhouette.'));

    var shapeGrid = makeElement('div', 'shell-chip-grid');
    H.ORNAMENT_SHAPES.forEach(function (shape) {
      var btn = makeElement('button', 'shell-chip-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', shape);
      btn.setAttribute('aria-pressed', String(shape === selectedShape));
      btn.appendChild(buildIconSvg(shape, 20));
      r.on(btn, 'click', function () {
        selectedShape = shape;
        var all = shapeGrid.querySelectorAll('.shell-chip-btn');
        for (var k = 0; k < all.length; k++) all[k].setAttribute('aria-pressed', String(all[k] === btn));
      });
      shapeGrid.appendChild(btn);
    });
    card.appendChild(shapeGrid);

    var colorGrid = makeElement('div', 'shell-chip-grid');
    colors.forEach(function (hex, idx) {
      var btn = makeElement('button', 'shell-chip-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Ornament color ' + (idx + 1));
      btn.setAttribute('aria-pressed', String(hex === selectedColor));
      var sw = makeElement('span', 'shell-swatch');
      sw.style.backgroundColor = hex;
      btn.appendChild(sw);
      r.on(btn, 'click', function () {
        selectedColor = hex;
        var all = colorGrid.querySelectorAll('.shell-chip-btn');
        for (var k = 0; k < all.length; k++) all[k].setAttribute('aria-pressed', String(all[k] === btn));
      });
      colorGrid.appendChild(btn);
    });
    card.appendChild(colorGrid);

    var pad = makeElement('div', 'shell-tree-pad');
    pad.setAttribute('role', 'button');
    pad.tabIndex = 0;
    pad.setAttribute('aria-label', 'Tap a spot on the tree to hang your ornament');
    var treeSvg = createSvgEl('svg', { viewBox: '0 0 100 110', 'aria-hidden': 'true' });
    treeSvg.appendChild(createSvgEl('polygon', { points: '50,8 88,92 12,92', fill: '#14532d', stroke: '#4ade80', 'stroke-width': '1.5' }));
    treeSvg.appendChild(createSvgEl('rect', { x: 43, y: 92, width: 14, height: 12, fill: '#78350f' }));
    pad.appendChild(treeSvg);
    card.appendChild(pad);

    var status = makeElement('p', 'shell-status-note', 'Tap anywhere on the tree (1s cooldown).');
    card.appendChild(status);

    function placeAt(nx, ny) {
      var now = Date.now();
      if (now < cooldownUntil) {
        status.textContent = 'Wait 1 second between ornaments.';
        return;
      }
      cooldownUntil = now + 1000;
      var x = Math.round(Math.max(0, Math.min(1, nx)) * 1000) / 1000;
      var y = Math.round(Math.max(0, Math.min(1, ny)) * 1000) / 1000;
      r.send('ornament-place', { shape: selectedShape, color: selectedColor, x: x, y: y });
      status.textContent = 'Hung a ' + selectedShape + ' on the tree!';
    }

    r.on(pad, 'pointerdown', function (e) {
      var rect = pad.getBoundingClientRect ? pad.getBoundingClientRect() : { left: 0, top: 0, width: 100, height: 110 };
      var nx = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      var ny = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      placeAt(nx, ny);
    });

    r.on(pad, 'keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        placeAt(0.5, 0.5);
      }
    });
  }

  function mountSantaTrackerFallback(card, r) {
    var payloadChoices =
      r.payload && Array.isArray(r.payload.choices) && r.payload.choices.length > 0
        ? r.payload.choices
        : ['Tokyo, Japan', 'Reykjavik, Iceland', 'Toronto, Canada'];
    var voteTimes = [];

    card.appendChild(makeElement('h1', 'shell-title', 'Santa Tracker Co-Pilot'));
    card.appendChild(makeElement('p', 'shell-muted', 'Vote on Santa\'s next detour or tap Boost Sleigh.'));

    var choicesStack = makeElement('div', 'shell-stack');
    var status = makeElement('p', 'shell-status-note', '');

    function canVote() {
      var now = Date.now();
      while (voteTimes.length > 0 && now - voteTimes[0] > 1000) voteTimes.shift();
      if (voteTimes.length >= 2) {
        status.textContent = 'Slow down — max 2 votes per second.';
        return false;
      }
      voteTimes.push(now);
      return true;
    }

    payloadChoices.slice(0, 4).forEach(function (choice) {
      var label = String(choice).slice(0, 48);
      var btn = makeElement('button', 'shell-btn shell-btn--block', 'Detour: ' + label);
      btn.type = 'button';
      r.on(btn, 'click', function () {
        if (!canVote()) return;
        r.send('tracker-vote', { kind: 'detour', choice: label });
        status.textContent = 'Voted for ' + label + '!';
      });
      choicesStack.appendChild(btn);
    });

    var boostBtn = makeElement('button', 'shell-btn shell-btn--primary shell-btn--block', 'Turbo Boost Sleigh');
    boostBtn.type = 'button';
    r.on(boostBtn, 'click', function () {
      if (!canVote()) return;
      r.send('tracker-vote', { kind: 'boost' });
      status.textContent = 'Sent sleigh boost!';
    });

    card.appendChild(choicesStack);
    card.appendChild(boostBtn);
    card.appendChild(status);
  }

  function applyAppAndPhase(appId, phase, payload) {
    var nextApp = String(appId || 'idle').trim() || 'idle';
    var nextPhase = String(phase || 'idle').trim() || 'idle';
    state.appId = nextApp;
    state.phase = nextPhase;
    if (payload !== undefined) state.payload = payload;

    ROOT_EL.setAttribute('data-app', nextApp);
    ROOT_EL.setAttribute('data-phase', nextPhase);

    // Same mounted app: preserve DOM & state, broadcast phase update only
    if (state.mountedAppId === nextApp && MOUNT_ROOT.firstChild) {
      var activeFallback = MOUNT_ROOT.querySelector('.shell-fallback');
      if (activeFallback) activeFallback.setAttribute('data-phase', nextPhase);
      notifyPhaseListeners(nextPhase);
      return;
    }

    var myGen = ++state.mountGen;
    unmountCurrentApp();

    var mountEl = makeElement('div', 'shell-mount app-' + nextApp);
    mountEl.id = 'shell-app-mount';

    if (nextApp === 'idle') {
      MOUNT_ROOT.appendChild(mountEl);
      var idleCtx = buildRemoteContext(nextApp);
      state.mountedAppId = nextApp;
      mountFallbackApp(mountEl, nextApp, idleCtx);
      return;
    }

    var loadingNote = makeElement('p', 'shell-status-note', 'Loading ' + H.getAppLabel(nextApp) + '...');
    MOUNT_ROOT.appendChild(loadingNote);

    loadAppRemoteScript(nextApp).then(function (hasNative) {
      if (myGen !== state.mountGen) return;
      MOUNT_ROOT.innerHTML = '';
      MOUNT_ROOT.appendChild(mountEl);
      var r = buildRemoteContext(nextApp);
      state.mountedAppId = nextApp;

      var remoteApi = window.__NOEL_REMOTES && window.__NOEL_REMOTES[nextApp];
      if (hasNative && remoteApi && typeof remoteApi.mount === 'function') {
        try {
          remoteApi.mount(mountEl, r);
          return;
        } catch (_err) {
          unmountCurrentApp();
          MOUNT_ROOT.appendChild(mountEl);
          r = buildRemoteContext(nextApp);
          state.mountedAppId = nextApp;
        }
      }
      mountFallbackApp(mountEl, nextApp, r);
    });
  }

  function downloadCandyGramKeepsake(gram) {
    var fromText = gram.anonymous || !gram.fromUsername ? 'Secret Santa' : 'From ' + gram.fromUsername;
    var toText = gram.toUsername ? 'To ' + gram.toUsername : 'For You';
    var bodyText = String(gram.text || '');
    var dateStr = gram.createdAt ? new Date(gram.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

    var lines = [];
    var words = bodyText.split(/\s+/);
    var cur = '';
    for (var i = 0; i < words.length; i++) {
      var candidate = cur ? cur + ' ' + words[i] : words[i];
      if (candidate.length > 38 && cur) {
        lines.push(cur);
        cur = words[i];
      } else {
        cur = candidate;
      }
    }
    if (cur) lines.push(cur);

    var textNodes = '';
    for (var j = 0; j < Math.min(lines.length, 6); j++) {
      textNodes +=
        '<text x="32" y="' +
        (132 + j * 26) +
        '" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="18">' +
        H.escapeXml(lines[j]) +
        '</text>';
    }

    var svgContent =
      '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="340" viewBox="0 0 520 340">' +
      '<rect width="520" height="340" rx="18" fill="#0f1e30" stroke="#38bdf8" stroke-width="3"/>' +
      '<text x="32" y="46" fill="#38bdf8" font-family="monospace" font-size="13">SANTA\'S WORKPLACE CANDY GRAM</text>' +
      '<text x="32" y="78" fill="#f1f5f9" font-family="system-ui, sans-serif" font-size="22" font-weight="700">' +
      H.escapeXml(toText) +
      '</text>' +
      '<text x="32" y="102" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="14">' +
      H.escapeXml(fromText + (dateStr ? ' • ' + dateStr : '')) +
      '</text>' +
      textNodes +
      '</svg>';

    try {
      var blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'candy-gram-' + String(gram.id || 'keepsake') + '.svg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (_err) {
      // Ignore environments without Blob/URL support
    }
  }

  function renderInboxList() {
    if (!INBOX_LIST_EL) return;
    INBOX_LIST_EL.innerHTML = '';

    if (state.candyInbox.length === 0) {
      INBOX_LIST_EL.appendChild(
        makeElement('p', 'shell-muted', 'No Candy Grams yet. Approved cards sent to you will appear here!')
      );
      return;
    }

    for (var i = 0; i < state.candyInbox.length; i++) {
      (function (gram) {
        var card = makeElement('article', 'shell-gram-card');
        var meta = makeElement('div', 'shell-gram-meta');
        var senderLabel = gram.anonymous || !gram.fromUsername
          ? 'From: Secret Santa'
          : 'From: ' + gram.fromUsername + (gram.fromGrade ? ' (Grade ' + gram.fromGrade + ')' : '');
        meta.appendChild(makeElement('span', '', senderLabel));
        if (gram.createdAt) {
          meta.appendChild(makeElement('span', '', new Date(gram.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })));
        }
        card.appendChild(meta);

        var body = makeElement('p', 'shell-gram-text', gram.text || '');
        card.appendChild(body);

        var saveBtn = makeElement('button', 'shell-btn shell-btn--sm', 'Save Keepsake Card');
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', function () {
          downloadCandyGramKeepsake(gram);
        });
        card.appendChild(saveBtn);
        INBOX_LIST_EL.appendChild(card);
      })(state.candyInbox[i]);
    }
  }

  function openInboxPanel() {
    if (!INBOX_PANEL_EL) return;
    state.unreadInboxCount = 0;
    renderInboxBadge();
    renderInboxList();
    INBOX_PANEL_EL.hidden = false;
  }

  function closeInboxPanel() {
    if (INBOX_PANEL_EL) INBOX_PANEL_EL.hidden = true;
  }

  function upsertCandyUser(user) {
    if (!user || !user.userId) return;
    var next = [];
    var replaced = false;
    for (var i = 0; i < state.users.length; i++) {
      if (state.users[i].userId === user.userId) {
        next.push(user);
        replaced = true;
      } else {
        next.push(state.users[i]);
      }
    }
    if (!replaced) next.push(user);
    state.users = next;
    notifyUsersListeners();
  }

  function handleShowsOver(msg) {
    state.showsOver = true;
    clearReconnectTimer();
    clearPingTimer();
    clearModSafetyTimer();
    if (state.activeModeration && state.modHoldTimer === null) {
      clearModHoldTimer();
      state.activeModeration = null;
    }
    if (MOD_CARD_EL && state.modHoldTimer === null) {
      MOD_CARD_EL.hidden = true;
    }
    if (MOD_CLOSE_BTN && state.modHoldTimer === null) {
      MOD_CLOSE_BTN.hidden = false;
    }
    if (state.ws) {
      try {
        state.ws.close(1000, 'shows_over');
      } catch (_err) {
        // Ignore
      }
      state.ws = null;
    }
    setConnectionStatus('ended', 'Ended');
    if (SHOW_OVER_EL) SHOW_OVER_EL.hidden = false;

    var rawUrl = typeof msg.redirectUrl === 'string' ? msg.redirectUrl.trim() : '';
    if (H.isSafeRedirectUrl(rawUrl)) {
      if (OVER_LINK_EL) {
        OVER_LINK_EL.href = rawUrl;
        OVER_LINK_EL.hidden = false;
      }
      if (OVER_STATUS_EL) {
        OVER_STATUS_EL.textContent = 'Taking you to ' + rawUrl + '...';
      }
      if (state.redirectTimer !== null) clearTimeout(state.redirectTimer);
      state.redirectTimer = setTimeout(function () {
        state.redirectTimer = null;
        try {
          window.location.assign(rawUrl);
        } catch (_err) {
          // Ignore location errors in test environments
        }
      }, 1500);
    } else if (OVER_STATUS_EL) {
      OVER_STATUS_EL.textContent = 'Thank you for participating live!';
      if (OVER_LINK_EL) OVER_LINK_EL.hidden = true;
    }
  }

  function handleModerationResult(msg) {
    var active = state.activeModeration;
    var matchesActive =
      active && (!msg.requestId || !active.requestId || msg.requestId === active.requestId);

    var startedAt = matchesActive ? active.submittedAt : Date.now();
    var holdMs =
      msg.receipt && Number.isFinite(Number(msg.receipt.minHoldMs))
        ? Math.max(0, Number(msg.receipt.minHoldMs))
        : matchesActive
          ? active.minHoldMs
          : state.minHoldMs;

    var waitMs = H.computeMinHoldRemaining(startedAt, Date.now(), holdMs);

    clearModSafetyTimer();
    clearModHoldTimer();
    if (!matchesActive && (!MOD_CARD_EL || MOD_CARD_EL.hidden)) {
      setModerationOverlayPending(msg.receipt && msg.receipt.modelDisplayName);
    }

    var applyResult = function () {
      state.modHoldTimer = null;
      state.activeModeration = null;

      if (msg.profile && typeof msg.profile === 'object') {
        state.profile = Object.assign({}, state.profile, msg.profile);
      }
      if (msg.verdict === 'ask_to_change' && !state.profile.usernameApproved) {
        if (state.profile.username) {
          state.lastAttemptedUsername = state.profile.username;
        }
        state.profile.username = null;
      }
      if (msg.banned) {
        state.banned = true;
      }
      renderHeader();
      showModerationResultUI(msg);

      if (msg.verdict === 'allow') {
        if (msg.kind === 'wish' || msg.kind === 'wish_edit' || msg.kind === 'candy_gram') {
          setTypingState(false);
        }
      } else if (msg.verdict === 'ban') {
        setTypingState(false);
      }

      notifyModListeners({
        status: 'result',
        requestId: msg.requestId || null,
        kind: msg.kind || null,
        verdict: msg.verdict,
        banned: Boolean(msg.banned),
        wish: msg.wish || null,
        gram: msg.gram || null,
        receipt: msg.receipt || null,
        remainingEdits: msg.remainingEdits,
        remainingCandyGrams: msg.remainingCandyGrams
      });
    };

    if (waitMs > 0) {
      state.modHoldTimer = setTimeout(applyResult, waitMs);
    } else {
      applyResult();
    }
  }

  function describeActionError(msg) {
    var code = msg && msg.code ? String(msg.code) : 'error';
    if (code === 'banned') return 'This device has been muted for the rest of the assembly.';
    if (code === 'edit_limit') return 'You have used all 3 wish edits.';
    if (code === 'edit_cooldown') {
      var secs = Math.max(1, Math.ceil((Number(msg.retryAfterMs) || 1000) / 1000));
      return 'Please wait ' + secs + 's before editing your wish again.';
    }
    if (code === 'candy_limit') return 'You have reached the 3 Candy Gram limit.';
    if (code === 'invalid_recipient') return 'Pick an eligible classmate before sending.';
    if (code === 'rate_limited' || code === 'cooldown') return 'Slow down a moment before tapping again.';
    return 'Action could not be completed (' + code + ').';
  }

  function handleServerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    switch (msg.type) {
      case 'welcome': {
        state.reconnectAttempt = 0;
        state.stageEnded = false;
        setConnectionStatus('connected', 'Live');

        if (state.activeModeration && state.modHoldTimer === null) {
          clearModSafetyTimer();
          var staleModId = state.activeModeration.requestId;
          state.activeModeration = null;
          if (MOD_CLOSE_BTN) MOD_CLOSE_BTN.hidden = false;
          if (MOD_CARD_EL) MOD_CARD_EL.hidden = true;
          notifyModListeners({
            status: 'error',
            requestId: staleModId,
            code: 'reconnected',
            message: 'Reconnected to stage before check finished. Please try sending again.'
          });
        } else if (
          state.modHoldTimer === null &&
          MOD_CARD_EL &&
          !MOD_CARD_EL.hidden &&
          MOD_CLOSE_BTN &&
          MOD_CLOSE_BTN.hidden
        ) {
          MOD_CLOSE_BTN.hidden = false;
          MOD_CARD_EL.hidden = true;
        }

        if (msg.deviceId) {
          state.deviceId = msg.deviceId;
          persistDeviceId(msg.deviceId);
        }
        if (msg.modelDisplayName) state.modelDisplayName = String(msg.modelDisplayName);
        if (Number.isFinite(Number(msg.minHoldMs))) state.minHoldMs = Math.max(0, Number(msg.minHoldMs));
        state.banned = Boolean(msg.banned);

        var localAvatar = state.profile.avatar;
        var localGrade = state.profile.grade;
        if (msg.profile && typeof msg.profile === 'object') {
          state.profile = Object.assign({}, state.profile, msg.profile);
        }
        if (state.localAvatarDirty && localAvatar) {
          state.profile.avatar = localAvatar;
          sendRaw({ type: 'profile_update', avatar: localAvatar });
        }
        if (state.localGradeDirty) {
          state.profile.grade = localGrade || null;
          sendRaw({ type: 'profile_update', grade: state.profile.grade });
        }

        if (Array.isArray(msg.candyInbox)) {
          state.candyInbox = msg.candyInbox.slice();
          notifyInboxListeners();
        }
        if (Array.isArray(msg.users)) {
          state.users = msg.users.slice();
          notifyUsersListeners();
        }

        renderHeader();
        handleStageSyncMessage({
          appId: msg.activeAppId || 'idle',
          phase: msg.phase || 'idle',
          payload: msg.payload || null,
          modelDisplayName: msg.modelDisplayName,
          minHoldMs: msg.minHoldMs
        });
        return;
      }

      case 'profile_updated': {
        if (msg.profile && typeof msg.profile === 'object') {
          state.profile = Object.assign({}, state.profile, msg.profile);
          saveLocalPrefs(state.profile.avatar, state.profile.grade);
          renderHeader();
        }
        return;
      }

      case 'stage_sync': {
        handleStageSyncMessage(msg);
        return;
      }

      case 'stage_reveal': {
        return;
      }

      case 'moderation_pending': {
        if (msg.modelDisplayName) state.modelDisplayName = String(msg.modelDisplayName);
        if (Number.isFinite(Number(msg.minHoldMs))) state.minHoldMs = Math.max(0, Number(msg.minHoldMs));
        if (!state.activeModeration || (msg.requestId && state.activeModeration.requestId !== msg.requestId)) {
          startModerationHold(msg.requestId || nextRequestId(), msg.kind || 'wish', msg.modelDisplayName, msg.minHoldMs);
        } else {
          state.activeModeration.modelDisplayName = msg.modelDisplayName || state.activeModeration.modelDisplayName;
          if (Number.isFinite(Number(msg.minHoldMs))) {
            state.activeModeration.minHoldMs = Math.max(0, Number(msg.minHoldMs));
          }
          setModerationOverlayPending(state.activeModeration.modelDisplayName);
        }
        return;
      }

      case 'moderation_result': {
        handleModerationResult(msg);
        return;
      }

      case 'action_error': {
        var textErr = describeActionError(msg);
        if (msg.code === 'banned') {
          state.banned = true;
          renderHeader();
        }
        if (msg.code === 'edit_limit') {
          state.profile.wishEditCount = 3;
        }
        if (msg.code === 'candy_limit') {
          state.profile.candySentCount = 3;
        }
        if (
          state.activeModeration &&
          (!msg.requestId || msg.requestId === state.activeModeration.requestId)
        ) {
          clearModHoldTimer();
          clearModSafetyTimer();
          state.activeModeration = null;
          showModerationErrorUI('Action blocked', textErr);
        }
        notifyModListeners({
          status: 'error',
          requestId: msg.requestId || null,
          code: msg.code,
          message: textErr
        });
        return;
      }

      case 'candy_gram_received': {
        if (msg.gram && msg.gram.id) {
          var exists = false;
          for (var i = 0; i < state.candyInbox.length; i++) {
            if (state.candyInbox[i].id === msg.gram.id) {
              exists = true;
              break;
            }
          }
          if (!exists) {
            state.candyInbox.unshift(msg.gram);
            if (!INBOX_PANEL_EL || INBOX_PANEL_EL.hidden) {
              state.unreadInboxCount += 1;
            } else {
              renderInboxList();
            }
            renderInboxBadge();
            notifyInboxListeners();
          }
        }
        return;
      }

      case 'user_joined': {
        if (msg.user) upsertCandyUser(msg.user);
        return;
      }

      case 'shows_over': {
        handleShowsOver(msg);
        return;
      }

      default:
        return;
    }
  }

  function clearReconnectTimer() {
    if (state.reconnectTimer !== null) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
  }

  function clearPingTimer() {
    if (state.pingTimer !== null) {
      clearInterval(state.pingTimer);
      state.pingTimer = null;
    }
  }

  function startPingTimer() {
    clearPingTimer();
    state.pingTimer = setInterval(function () {
      sendRaw({ type: 'ping' });
    }, 25000);
  }

  function buildWsUrl() {
    var proto = window.location && window.location.protocol === 'https:' ? 'wss://' : 'ws://';
    var host = (window.location && window.location.host) || '127.0.0.1:8787';
    return proto + host + '/ws?role=phone&deviceId=' + encodeURIComponent(state.deviceId);
  }

  function connectSocket() {
    if (state.showsOver) return;
    clearReconnectTimer();

    var WsCtor = window.WebSocket || (typeof WebSocket !== 'undefined' ? WebSocket : null);
    if (!WsCtor) {
      setConnectionStatus('offline', 'Offline');
      return;
    }

    setConnectionStatus(state.reconnectAttempt > 0 ? 'reconnecting' : 'connecting', state.reconnectAttempt > 0 ? 'Reconnecting...' : 'Connecting...');

    var ws;
    try {
      ws = new WsCtor(buildWsUrl());
    } catch (_err) {
      scheduleReconnect();
      return;
    }
    state.ws = ws;

    ws.addEventListener('open', function () {
      if (state.ws !== ws) return;
      startPingTimer();
    });

    ws.addEventListener('message', function (ev) {
      if (state.ws !== ws) return;
      try {
        var parsed = JSON.parse(String(ev.data));
        handleServerMessage(parsed);
      } catch (_err) {
        // Ignore malformed payloads
      }
    });

    ws.addEventListener('close', function (ev) {
      if (state.ws !== ws) return;
      state.ws = null;
      clearPingTimer();

      if (state.activeModeration && state.modHoldTimer === null) {
        clearModSafetyTimer();
        var pendingReqId = state.activeModeration.requestId;
        state.activeModeration = null;

        if (ev && ev.code === 4000) {
          if (MOD_CLOSE_BTN) MOD_CLOSE_BTN.hidden = false;
          if (MOD_CARD_EL) MOD_CARD_EL.hidden = true;
          notifyModListeners({
            status: 'error',
            requestId: pendingReqId,
            code: 'stage_ended',
            message: 'Stage session ended.'
          });
        } else {
          showModerationErrorUI(
            'Connection lost',
            'Connection dropped while checking your message. Close this notice and try sending again once reconnected.'
          );
          notifyModListeners({
            status: 'error',
            requestId: pendingReqId,
            code: 'connection_lost',
            message: 'Connection lost while checking your message.'
          });
        }
      }

      if (state.showsOver) return;
      if (ev && ev.code === 4000) {
        state.stageEnded = true;
        setConnectionStatus('ended', 'Ended');
        return;
      }
      scheduleReconnect();
    });

    ws.addEventListener('error', function () {
      // Wait for close event to drive reconnect
    });
  }

  function scheduleReconnect() {
    if (state.showsOver || state.stageEnded) return;
    clearReconnectTimer();
    var delay = H.nextReconnectDelay(state.reconnectAttempt);
    state.reconnectAttempt += 1;
    setConnectionStatus('reconnecting', 'Reconnecting...');
    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      connectSocket();
    }, delay);
  }

  // Shell DOM Listeners
  if (AVATAR_BTN) {
    AVATAR_BTN.addEventListener('click', function () {
      var nextAvatar = H.pickNextAvatar(state.profile.avatar);
      state.profile.avatar = nextAvatar;
      state.localAvatarDirty = true;
      saveLocalPrefs(nextAvatar, state.profile.grade);
      renderHeader();
      sendRaw({ type: 'profile_update', avatar: nextAvatar });
    });
  }

  if (GRADE_SELECT_EL) {
    GRADE_SELECT_EL.addEventListener('change', function () {
      var val = GRADE_SELECT_EL.value || null;
      state.profile.grade = val;
      state.localGradeDirty = true;
      saveLocalPrefs(state.profile.avatar, val);
      sendRaw({ type: 'profile_update', grade: val });
    });
  }

  if (STICKY_SWITCH_BTN) {
    STICKY_SWITCH_BTN.addEventListener('click', function () {
      flushPendingAutoFollow();
    });
  }

  if (RECONNECT_BTN) {
    RECONNECT_BTN.addEventListener('click', function () {
      state.stageEnded = false;
      state.reconnectAttempt = 0;
      connectSocket();
    });
  }

  if (MOD_CLOSE_BTN) {
    MOD_CLOSE_BTN.addEventListener('click', function () {
      if (MOD_CARD_EL) MOD_CARD_EL.hidden = true;
    });
  }

  if (MOD_CARD_EL) {
    MOD_CARD_EL.addEventListener('click', function (e) {
      if (e.target === MOD_CARD_EL && MOD_CLOSE_BTN && !MOD_CLOSE_BTN.hidden) {
        MOD_CARD_EL.hidden = true;
      }
    });
  }

  window.addEventListener('keydown', function (e) {
    if (
      e &&
      e.key === 'Escape' &&
      MOD_CARD_EL &&
      !MOD_CARD_EL.hidden &&
      MOD_CLOSE_BTN &&
      !MOD_CLOSE_BTN.hidden
    ) {
      MOD_CARD_EL.hidden = true;
    }
  });

  if (USER_CANCEL_BTN) {
    USER_CANCEL_BTN.addEventListener('click', function () {
      closeUsernameModal('cancel');
    });
  }

  if (USER_FORM_EL) {
    USER_FORM_EL.addEventListener('submit', function (e) {
      e.preventDefault();
      var cleaned = String(USER_INPUT_EL ? USER_INPUT_EL.value : '').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (cleaned.length < 2) {
        if (USER_ERROR_EL) {
          USER_ERROR_EL.textContent = 'Enter at least 2 characters.';
          USER_ERROR_EL.hidden = false;
        }
        return;
      }
      var pending = state.pendingUsernamePrompt;
      closeUsernameModal('submit');
      if (pending && typeof pending.onSubmit === 'function') {
        pending.onSubmit(cleaned);
      }
    });
  }

  if (INBOX_BTN) {
    INBOX_BTN.addEventListener('click', function () {
      openInboxPanel();
    });
  }

  if (INBOX_CLOSE_BTN) {
    INBOX_CLOSE_BTN.addEventListener('click', function () {
      closeInboxPanel();
    });
  }

  window.addEventListener('pagehide', function () {
    clearReconnectTimer();
    clearPingTimer();
    clearModHoldTimer();
    clearModSafetyTimer();
  });

  renderHeader();
  applyAppAndPhase('idle', 'idle', null);
  connectSocket();
})();
