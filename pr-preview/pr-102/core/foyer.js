/*
 * core/foyer.js: the Wonderville foyer. One visitor identity for the whole desk.
 *
 *  - Sign in: a username and an optional 4-digit code (never a password field). The name is checked first (the AI
 *    online, a small word guard offline). The code is never kept as typed: the server hashes it, and offline this
 *    laptop keeps only a salted hash.
 *  - The visitor's name flows to Apps through 'visitor.name'; Apps ask for the sheet with the visitor:sign-in event.
 *  - Wishes (foyer:wish from Wishlist Globe) and Closing Bell scores (foyer:score from Claus Street) are checked and
 *    kept here; approved wishes join 'wishes.live', the day's board is 'foyer.board', the AI telemetry 'foyer.shield'.
 *  - Online only when a foyer server address is given: ?foyer=wss://host/ws (remembered on this laptop; ?foyer=off
 *    forgets it). Never on file:// by default, and offline it makes zero network calls.
 *  - Kiosk mode (?kiosk=1, remembered; ?kiosk=0 turns it off): after 30 s without a touch a "Still here?" card counts
 *    down 60 s, then the visitor is signed out, any open App is put down and the desk is ready for the next person.
 *    Wishes and scores stay.
 *
 * Classic script, loaded before boot.js. Core-owned: it writes only core keys.
 */
(function () {
  'use strict';

  var PREFIX = 'noel:foyer:';
  var IDLE_ASK_MS = 30000;     // no touch for this long: "Still here?"
  var IDLE_GIVE_MS = 60000;    // then this long to answer before the next visitor gets the desk (90 s in all)
  var MIN_HOLD_MS = 1500;      // the "checking your message" moment always lasts at least this long
  var REQUEST_TIMEOUT_MS = 12000;
  var WISH_EDITS = 3;          // same rules as the server
  var WISH_COOLDOWN_MS = 15000;
  var BOARD_SHOW = 10;
  var BOARD_KEEP = 50;
  var MAX_WORTH = 1e7;
  var OFFLINE_MODEL = 'Elf Guard';
  /* A built-in server address for the deployed (http/https) desk. Empty: online only when ?foyer= gives one. */
  var DEFAULT_URL = '';

  var params = new URLSearchParams(location.search);

  /* ---------------------------------------------------------------- tiny storage helpers */

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(PREFIX + key);
      else localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) { /* private mode or full: the session still works, it just isn't remembered */ }
  }

  function now() { return Date.now(); }
  function rid(prefix) { return (prefix || 'r') + now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function nameKey(s) { return cleanName(s).toLowerCase(); }
  function isPin(s) { return /^\d{4}$/.test(String(s || '')); }

  /* The foyer's day runs on Vancouver time, like the server's. */
  function foyerDay(t) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(new Date(t || now()));
    } catch (e) {
      var d = new Date(t || now());
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
  }

  /* ---------------------------------------------------------------- settings from the address bar */

  var kiosk = load('kiosk', false);
  if (params.get('kiosk') === '1') kiosk = true;
  if (params.get('kiosk') === '0') kiosk = false;
  save('kiosk', kiosk || null);
  if (kiosk) document.documentElement.classList.add('is-kiosk');

  function parseUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    if (/^https:\/\//i.test(s)) s = 'wss://' + s.slice(8);
    else if (/^http:\/\//i.test(s)) s = 'ws://' + s.slice(7);
    else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = (/^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(s) ? 'ws://' : 'wss://') + s;
    try {
      var u = new URL(s);
      if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return null;
      if (!u.pathname || u.pathname === '/') u.pathname = '/ws';
      u.searchParams.delete('role');
      u.searchParams.delete('token');
      return u.toString();
    } catch (e) { return null; }
  }

  var serverUrl = load('url', null);
  if (params.has('foyer')) {
    var given = params.get('foyer');
    serverUrl = given === 'off' ? null : parseUrl(given);
    save('url', serverUrl);
  }
  if (!serverUrl && DEFAULT_URL && /^https?:$/.test(location.protocol)) serverUrl = parseUrl(DEFAULT_URL);

  var deviceId = load('device', null);
  if (!deviceId) { deviceId = 'laptop_' + rid(''); save('device', deviceId); }

  /* ---------------------------------------------------------------- the word guard (offline moderation) */

  // Whole words only for the short ones, so "Dickens", "cocktail" and "Essex" pass.
  var BAD_WORDS = ['dick', 'cock', 'sex', 'sexy', 'fag', 'fags', 'kys', 'rape', 'raped', 'porn', 'nazi', 'nazis', 'penis',
    'vagina', 'boobs', 'tits', 'slut', 'whore', 'hoe', 'hoes', 'retard', 'retarded', 'bastard', 'damn', 'crap', 'piss',
    'wtf', 'stfu', 'kill', 'die', 'dead', 'hate', 'stupid', 'idiot', 'dumb', 'loser', 'ugly', 'fat', 'butt', 'poop'];
  var BAD_PARTS = ['fuck', 'fuk', 'shit', 'bitch', 'cunt', 'asshole', 'nigg', 'faggot', 'motherf', 'pussy', 'dildo',
    'killyourself', 'jizz', 'wank'];
  // Unkind, not banned: these get "please change it" (a wish should be kind), not a block.
  var UNKIND = ['kill', 'die', 'dead', 'hate', 'stupid', 'idiot', 'dumb', 'loser', 'ugly', 'fat', 'butt', 'poop', 'damn', 'crap'];
  var LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };

  function normalize(text) {
    return String(text || '').toLowerCase().replace(/[013457@$!]/g, function (c) { return LEET[c]; });
  }

  /* -> { verdict: 'allow'|'ask_to_change'|'ban', reason?, tier?, score? } */
  function localGuard(text, kind) {
    var raw = cleanName(text);
    var norm = normalize(raw);
    var words = norm.split(/[^a-zÀ-ɏ]+/).filter(Boolean);
    var squashed = norm.replace(/[^a-z]/g, '');
    for (var i = 0; i < BAD_PARTS.length; i++) {
      if (squashed.indexOf(BAD_PARTS[i]) !== -1) return { verdict: 'ban', reason: 'language' };
    }
    for (var j = 0; j < words.length; j++) {
      if (BAD_WORDS.indexOf(words[j]) === -1) continue;
      return { verdict: UNKIND.indexOf(words[j]) === -1 ? 'ban' : 'ask_to_change', reason: 'kindness' };
    }
    if (/@[a-z0-9-]+\.|https?:|www\.|\.(com|net|org|ca|io)\b/i.test(raw)) return { verdict: 'ask_to_change', reason: 'links' };
    if ((raw.match(/\d/g) || []).length >= 7) return { verdict: 'ask_to_change', reason: 'numbers' };
    var letters = squashed.length;
    if (letters >= 4) {
      var vowels = (squashed.match(/[aeiouy]/g) || []).length;
      if (vowels / letters < 0.18) return { verdict: 'ask_to_change', reason: 'gibberish' };
    }
    if (/(.)\1{4,}/.test(squashed) || /asdf|qwer|zxcv|hjkl|sdfg|dfgh|fghj|uiop|wxyz/.test(squashed)) {
      return { verdict: 'ask_to_change', reason: 'gibberish' };
    }
    if (kind === 'username') return { verdict: 'allow' };

    if (!words.length || letters < 3) return { verdict: 'ask_to_change', reason: 'short' };
    if (words.some(function (w) { return w.length > 18; })) return { verdict: 'ask_to_change', reason: 'gibberish' };
    var distinct = {};
    words.forEach(function (w) { distinct[w] = 1; });
    var variety = Object.keys(distinct).length / words.length;
    var heart = /\b(because|so that|so my|for my|for our|to help|my (mom|dad|mum|sister|brother|grandma|grandpa|nana|family|friend|friends|teacher|dog|cat))\b/.test(norm);
    var tier = 'bronze';
    if (words.length >= 5 && variety > 0.6) tier = 'silver';
    if ((words.length >= 9 && heart) || (words.length >= 16 && variety > 0.7)) tier = 'gold';
    return { verdict: 'allow', tier: tier, score: tier === 'gold' ? 3 : tier === 'silver' ? 2 : 1 };
  }

  /* ---------------------------------------------------------------- the code, hashed (offline only) */

  function fallbackHash(s) { // FNV-1a, stretched: only for very old browsers without crypto.subtle
    var h = 0x811c9dc5;
    for (var r = 0; r < 4000; r++) {
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      s = h.toString(16) + s.slice(0, 32);
    }
    return 'f' + h.toString(16);
  }
  function hashPin(pin, salt) {
    var input = salt + ':' + pin;
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        return crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)).then(function (buf) {
          return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        }).catch(function () { return fallbackHash(input); });
      }
    } catch (e) { /* fall through */ }
    return Promise.resolve(fallbackHash(input));
  }

  /* ---------------------------------------------------------------- the visitor session */

  var session = load('session', null); // { name, key, token|null, mode: 'online'|'offline', hasPin }

  function setSession(s) {
    session = s;
    save('session', s);
    NOEL.state.set('visitor.name', s ? s.name : null);
    syncChip();
  }

  /* ---------------------------------------------------------------- the server link */

  var ws = null;
  var online = false;
  var retryMs = 2000;
  var retryTimer = 0;
  var modelName = OFFLINE_MODEL;
  var minHold = MIN_HOLD_MS;
  var pending = {}; // requestId -> { resolve, onPending, timer }
  var serverWishes = {};

  function connect() {
    if (!serverUrl || ws) return;
    var url;
    try {
      var u = new URL(serverUrl);
      u.searchParams.set('role', 'foyer');
      u.searchParams.set('deviceId', deviceId);
      url = u.toString();
      ws = new WebSocket(url);
    } catch (e) { ws = null; scheduleRetry(); return; }
    ws.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      handle(msg);
    };
    ws.onclose = function () {
      ws = null;
      setOnline(false);
      Object.keys(pending).forEach(function (id) { finish(id, null); });
      scheduleRetry();
    };
    ws.onerror = function () { /* onclose follows */ };
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, retryMs);
    retryMs = Math.min(retryMs * 2, 30000);
  }

  function setOnline(on) {
    if (online === on) return;
    online = on;
    NOEL.state.set('foyer.online', on);
    if (!on) {
      modelName = OFFLINE_MODEL;
      minHold = MIN_HOLD_MS;
      NOEL.state.set('foyer.shield', null);
      publishBoard(localBoard());
    }
    publishWishes();
    syncChip();
  }

  function send(msg) {
    if (!ws || !online || ws.readyState !== 1) return false;
    try { ws.send(JSON.stringify(msg)); return true; } catch (e) { return false; }
  }

  /* Send a request and wait for its answer (null on timeout or a dropped link). */
  function request(msg, onPending) {
    return new Promise(function (resolve) {
      msg.requestId = msg.requestId || rid('f');
      if (!send(msg)) return resolve(null);
      pending[msg.requestId] = {
        resolve: resolve,
        onPending: onPending,
        timer: setTimeout(function () { finish(msg.requestId, null); }, REQUEST_TIMEOUT_MS)
      };
    });
  }
  function finish(id, msg) {
    var p = pending[id];
    if (!p) return;
    delete pending[id];
    clearTimeout(p.timer);
    p.resolve(msg);
  }

  function handle(msg) {
    switch (msg.type) {
      case 'foyer_welcome':
        retryMs = 2000;
        modelName = msg.modelDisplayName || 'AI';
        minHold = Math.max(MIN_HOLD_MS, Number(msg.minHoldMs) || 0);
        serverWishes = {};
        (msg.wishes || []).forEach(function (w) { if (w && w.id) serverWishes[w.id] = w; });
        setOnline(true);
        NOEL.state.set('foyer.shield', msg.shield || null);
        if (msg.board) publishBoard(msg.board);
        publishWishes();
        if (session && session.token) {
          send({ type: 'visitor_resume', token: session.token });
        } else if (session && session.mode === 'online') {
          setSession(null);
        }
        return;
      case 'foyer_wish':
        if (msg.wish && msg.wish.id) { serverWishes[msg.wish.id] = msg.wish; publishWishes(); }
        return;
      case 'foyer_board':
        if (msg.board) publishBoard(msg.board);
        return;
      case 'foyer_shield':
        NOEL.state.set('foyer.shield', msg.shield || null);
        return;
      case 'moderation_pending':
        if (msg.requestId && pending[msg.requestId] && pending[msg.requestId].onPending) pending[msg.requestId].onPending(msg);
        return;
      case 'visitor_result':
        if (msg.requestId && pending[msg.requestId]) return finish(msg.requestId, msg);
        // a resume answer: the server forgot us (signed out on another screen, or a fresh server)
        if (msg.resumed && msg.ok) return;
        if (!msg.ok && session && session.mode === 'online') setSession(null);
        return;
      case 'foyer_wish_result':
      case 'wolf_result':
      case 'action_error':
        if (msg.requestId) finish(msg.requestId, msg);
        return;
      default:
    }
  }

  /* ---------------------------------------------------------------- wishes */

  var localWishes = load('wishes', []); // this laptop's visitors' wishes (offline), newest last

  function publishWishes() {
    var byId = {};
    localWishes.forEach(function (w) { byId[w.id] = w; });
    if (online) Object.keys(serverWishes).forEach(function (id) { byId[id] = serverWishes[id]; });
    var list = Object.keys(byId).map(function (id) { return byId[id]; })
      .filter(function (w) { return typeof w.lat === 'number' && typeof w.lon === 'number'; })
      .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    NOEL.state.set('wishes.live', list);
  }

  function wishStatus(payload) {
    payload.online = online;
    NOEL.events.emit('foyer:wish-status', payload);
  }

  function hold(started) {
    var wait = Math.max(0, minHold - (now() - started));
    return new Promise(function (resolve) { setTimeout(resolve, wait); });
  }

  function onWish(p) {
    var requestId = String((p && p.requestId) || rid('w'));
    var text = cleanName(p && p.text).slice(0, 180);
    var started = now();
    if (!session) return wishStatus({ requestId: requestId, phase: 'refused', code: 'signed_out' });
    if (!text) return wishStatus({ requestId: requestId, phase: 'refused', code: 'empty' });
    wishStatus({ requestId: requestId, phase: 'checking', model: online && session.token ? modelName : OFFLINE_MODEL });

    if (online && session.token) {
      request({ type: 'foyer_wish', requestId: requestId, token: session.token, text: text, city: p.city, lat: p.lat, lon: p.lon })
        .then(function (res) {
          return hold(started).then(function () {
            if (!res) return localWish(requestId, text, p);
            if (!res.ok) {
              if (res.code === 'signed_out') setSession(null);
              return wishStatus({ requestId: requestId, phase: 'refused', code: res.code || 'wish_blocked',
                model: (res.receipt && res.receipt.modelDisplayName) || modelName,
                latencyMs: res.receipt && res.receipt.latencyMs, receipt: res.receipt || null });
            }
            serverWishes[res.wish.id] = res.wish;
            publishWishes();
            wishStatus({ requestId: requestId, phase: 'done', model: (res.receipt && res.receipt.modelDisplayName) || modelName,
              tier: res.wish.tier, latencyMs: res.receipt && res.receipt.latencyMs, receipt: res.receipt || null,
              wish: res.wish, remainingEdits: res.remainingEdits });
          });
        });
      return;
    }
    hold(started).then(function () { localWish(requestId, text, p); });
  }

  function localWish(requestId, text, p) {
    if (!session) return wishStatus({ requestId: requestId, phase: 'refused', code: 'signed_out', model: OFFLINE_MODEL });
    var key = session.key;
    var mine = localWishes.filter(function (w) { return w.key === key; })[0];
    var meta = load('edits', {});
    var m = meta[key] || { edits: 0, last: 0 };
    if (mine && m.edits >= WISH_EDITS) return wishStatus({ requestId: requestId, phase: 'refused', code: 'edit_limit', model: OFFLINE_MODEL });
    if (mine && now() - m.last < WISH_COOLDOWN_MS) return wishStatus({ requestId: requestId, phase: 'refused', code: 'cooldown', model: OFFLINE_MODEL });
    var t0 = now();
    var verdict = localGuard(text, mine ? 'wish_edit' : 'wish');
    var latencyMs = Math.max(1, now() - t0); // the guard's own time: honest, and tiny
    if (verdict.verdict !== 'allow') {
      return wishStatus({ requestId: requestId, phase: 'refused', code: verdict.verdict === 'ban' ? 'wish_blocked' : 'ask_to_change',
        reason: verdict.reason, model: OFFLINE_MODEL, latencyMs: latencyMs });
    }
    var wish = {
      id: mine ? mine.id : 'wish_local_' + rid(''),
      key: key,
      username: session.name,
      text: text,
      city: String(p.city || 'Vancouver').slice(0, 60),
      lat: Number(p.lat),
      lon: Number(p.lon),
      tier: verdict.tier,
      at: now(),
      source: 'foyer'
    };
    localWishes = localWishes.filter(function (w) { return w.key !== key; }).concat([wish]).slice(-300);
    save('wishes', localWishes);
    meta[key] = { edits: mine ? m.edits + 1 : 0, last: now() };
    save('edits', meta);
    publishWishes();
    wishStatus({ requestId: requestId, phase: 'done', model: OFFLINE_MODEL, tier: wish.tier, latencyMs: latencyMs, wish: publicWish(wish),
      remainingEdits: WISH_EDITS - meta[key].edits });
  }

  function publicWish(w) {
    return { id: w.id, username: w.username, text: w.text, city: w.city, lat: w.lat, lon: w.lon, tier: w.tier, at: w.at, source: 'foyer' };
  }

  /* ---------------------------------------------------------------- the all-day board */

  function localBoard() {
    var b = load('board', null);
    var day = foyerDay();
    if (!b || b.day !== day) b = { day: day, rows: [] };
    return b;
  }

  function publishBoard(board) {
    var rows = (board.rows || []).slice(0, BOARD_SHOW).map(function (r) {
      return { name: r.name, worth: r.worth, ret: r.ret, at: r.at };
    });
    NOEL.state.set('foyer.board', { day: board.day || foyerDay(), rows: rows });
  }

  function onScore(p) {
    var worth = Number(p && p.worth);
    var ret = Number(p && p.ret) || 0;
    function reply(r) { r.online = online; NOEL.events.emit('foyer:score-status', r); }
    if (!session) return reply({ ok: false, code: 'signed_out' });
    if (!isFinite(worth) || worth <= 0 || worth > MAX_WORTH) return reply({ ok: false, code: 'bad_score' });

    if (online && session.token) {
      request({ type: 'wolf_score', token: session.token, worth: worth, ret: ret }).then(function (res) {
        if (!res) return reply(localScore(worth, ret));
        if (!res.ok && res.code === 'signed_out') setSession(null);
        if (res.board) publishBoard(res.board);
        reply({ ok: !!res.ok, improved: res.improved, rank: res.rank, code: res.code });
      });
      return;
    }
    reply(localScore(worth, ret));
  }

  function localScore(worth, ret) {
    var b = localBoard();
    var key = session.key;
    var row = b.rows.filter(function (r) { return r.key === key; })[0];
    var improved = !row || worth > row.worth;
    if (improved) {
      b.rows = b.rows.filter(function (r) { return r.key !== key; });
      b.rows.push({ key: key, name: session.name, worth: Math.round(worth * 100) / 100, ret: ret, at: now() });
      b.rows.sort(function (a, c) { return c.worth - a.worth || a.at - c.at; });
      b.rows = b.rows.slice(0, BOARD_KEEP);
      save('board', b);
    }
    if (!online) publishBoard(b);
    var rank = 0;
    b.rows.some(function (r, i) { if (r.key === key) { rank = i + 1; return true; } return false; });
    return { ok: true, improved: improved, rank: rank || null };
  }

  /* ---------------------------------------------------------------- signing in and out */

  var NAME_ERRORS = {
    bad_name: 'Names are 2 to 20 letters or numbers.',
    name_blocked: 'That name can\'t go on the board. Try another one.',
    name_rejected: 'Let\'s pick a different name.',
    pin_required: 'That name has a PIN. Type its 4 digits.',
    wrong_pin: 'That PIN doesn\'t match.',
    locked: 'Too many tries for that name. Pick another name for now.',
    bad_pin: 'A PIN is exactly 4 digits.',
    slow_down: 'One moment, then try again.',
    no_answer: 'The server didn\'t answer. Try again.'
  };

  /* -> Promise<{ ok, code?, triesLeft? }> ; onChecking(model) fires when a new name is being checked */
  function signIn(rawName, pin, onChecking) {
    var name = cleanName(rawName);
    pin = String(pin || '').trim();
    if (name.length < 2 || name.length > 20 || !/^[\p{L}\p{N}][\p{L}\p{N} '._-]*$/u.test(name)) return Promise.resolve({ ok: false, code: 'bad_name' });
    if (pin && !isPin(pin)) return Promise.resolve({ ok: false, code: 'bad_pin' });
    var started = now();

    if (online) {
      return request({ type: 'visitor_sign_in', username: name, pin: pin || undefined }, function (pend) {
        onChecking(pend.modelDisplayName || modelName);
      }).then(function (res) {
        if (!res) return signInLocal(name, pin, started, onChecking);
        if (res.type === 'action_error') return { ok: false, code: res.code || 'slow_down' };
        return hold(res.created ? started : now()).then(function () {
          if (!res.ok) return { ok: false, code: res.code, triesLeft: res.triesLeft };
          setSession({ name: res.name, key: nameKey(res.name), token: res.token, mode: 'online', hasPin: !!res.hasPin });
          return { ok: true, created: res.created, name: res.name };
        });
      });
    }
    return signInLocal(name, pin, started, onChecking);
  }

  function signInLocal(name, pin, started, onChecking) {
    var key = nameKey(name);
    var visitors = load('visitors', {});
    var v = visitors[key];
    var locks = load('locks', {});
    var lock = locks[key];
    if (lock && lock.until > now()) return Promise.resolve({ ok: false, code: 'locked' });

    if (v) {
      if (!v.pinHash) {
        setSession({ name: v.name, key: key, token: null, mode: 'offline', hasPin: false });
        return Promise.resolve({ ok: true, created: false, name: v.name });
      }
      if (!pin) return Promise.resolve({ ok: false, code: 'pin_required' });
      return hashPin(pin, v.pinSalt).then(function (h) {
        if (h !== v.pinHash) {
          var fails = lock && lock.until <= now() && lock.until !== 0 ? 0 : (lock ? lock.fails : 0);
          fails += 1;
          locks[key] = { fails: fails, until: fails >= 5 ? now() + 10 * 60000 : 0 };
          save('locks', locks);
          return { ok: false, code: fails >= 5 ? 'locked' : 'wrong_pin', triesLeft: Math.max(0, 5 - fails) };
        }
        delete locks[key];
        save('locks', locks);
        setSession({ name: v.name, key: key, token: null, mode: 'offline', hasPin: true });
        return { ok: true, created: false, name: v.name };
      });
    }

    onChecking(OFFLINE_MODEL);
    var verdict = localGuard(name, 'username');
    return hold(started).then(function () {
      if (verdict.verdict === 'ban') return { ok: false, code: 'name_blocked' };
      if (verdict.verdict !== 'allow') return { ok: false, code: 'name_rejected' };
      var salt = rid('s');
      return (pin ? hashPin(pin, salt) : Promise.resolve(null)).then(function (h) {
        visitors = load('visitors', {});
        visitors[key] = { name: name, pinHash: h, pinSalt: h ? salt : null, created: now() };
        save('visitors', visitors);
        setSession({ name: name, key: key, token: null, mode: 'offline', hasPin: !!h });
        return { ok: true, created: true, name: name };
      });
    });
  }

  function signOut() {
    if (session && session.token) send({ type: 'visitor_sign_out', token: session.token });
    setSession(null);
  }

  /* ---------------------------------------------------------------- UI: the sign-in sheet */

  var ICON_PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4"/></svg>';
  var ICON_SHIELD = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5l7 2.6v5.4c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6.1z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>';

  var sheet = null;
  var sheetReturn = null;

  function openSheet(reason) {
    if (sheet) { sheet.querySelector('[name="name"]').focus(); return; }
    sheetReturn = document.activeElement;
    sheet = document.createElement('div');
    sheet.className = 'visitor-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'visitor-sheet-title');
    sheet.innerHTML =
      '<div class="visitor-sheet__scrim"></div>' +
      '<form class="visitor-sheet__card" novalidate autocomplete="off">' +
        '<p class="visitor-sheet__kicker">' + ICON_PERSON + '<span>Visitor sign-in</span></p>' +
        '<h2 class="visitor-sheet__title" id="visitor-sheet-title">Who\'s at the desk?</h2>' +
        '<p class="visitor-sheet__lede"></p>' +
        '<label class="visitor-sheet__field"><span>Your name</span>' +
          '<input name="name" type="text" maxlength="20" spellcheck="false" autocapitalize="words" autocomplete="off" placeholder="Snow Queen">' +
        '</label>' +
        '<label class="visitor-sheet__field"><span>4-digit PIN <em>optional</em></span>' +
          '<input name="pin" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" spellcheck="false" placeholder="- - - -">' +
        '</label>' +
        '<p class="visitor-sheet__hint">Add a 4-digit PIN to sign back in on another laptop or at home. Not a password, just four numbers.</p>' +
        '<p class="visitor-sheet__status" role="status" aria-live="polite"></p>' +
        '<div class="visitor-sheet__actions">' +
          '<button type="button" class="visitor-sheet__ghost" data-cancel>Not now</button>' +
          '<button type="submit" class="visitor-sheet__go">Sign in</button>' +
        '</div>' +
      '</form>';
    var lede = sheet.querySelector('.visitor-sheet__lede');
    lede.textContent = reason || 'Your name goes on your wish and on today\'s Claus Street board.';
    document.body.appendChild(sheet);

    var form = sheet.querySelector('form');
    var nameIn = form.querySelector('[name="name"]');
    var pinIn = form.querySelector('[name="pin"]');
    var status = form.querySelector('.visitor-sheet__status');
    var go = form.querySelector('.visitor-sheet__go');
    var busy = false;

    pinIn.addEventListener('input', function () { pinIn.value = pinIn.value.replace(/\D/g, '').slice(0, 4); });
    sheet.querySelector('[data-cancel]').addEventListener('click', closeSheet);
    sheet.querySelector('.visitor-sheet__scrim').addEventListener('click', function () { if (!busy) closeSheet(); });
    sheet.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!busy) closeSheet(); }
      e.stopPropagation(); // the desk and Apps' hotkeys stay out of the way while typing here
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      busy = true;
      sheet.classList.add('is-busy');
      sheet.classList.remove('is-error');
      go.disabled = true;
      status.textContent = 'One moment...';
      signIn(nameIn.value, pinIn.value, function (model) {
        status.innerHTML = '';
        var line = document.createElement('span');
        line.className = 'visitor-sheet__checking';
        line.innerHTML = ICON_SHIELD;
        line.appendChild(document.createTextNode(model + ' is checking your name for anything unkind...'));
        status.appendChild(line);
      }).then(function (res) {
        busy = false;
        go.disabled = false;
        sheet.classList.remove('is-busy');
        if (res.ok) {
          status.textContent = 'Welcome, ' + res.name + '.';
          closeSheet();
          return;
        }
        sheet.classList.add('is-error');
        var msg = NAME_ERRORS[res.code] || NAME_ERRORS.no_answer;
        if (res.code === 'wrong_pin' && res.triesLeft) msg += ' ' + res.triesLeft + (res.triesLeft === 1 ? ' try' : ' tries') + ' left.';
        status.textContent = msg;
        (res.code === 'pin_required' || res.code === 'wrong_pin' || res.code === 'bad_pin' ? pinIn : nameIn).focus();
      });
    });

    requestAnimationFrame(function () { if (sheet) sheet.classList.add('is-open'); });
    nameIn.focus({ preventScroll: true });
  }

  function closeSheet() {
    if (!sheet) return;
    var el = sheet;
    sheet = null;
    el.classList.remove('is-open');
    el.classList.add('is-leaving');
    setTimeout(function () { el.remove(); }, 200);
    if (sheetReturn && document.contains(sheetReturn) && sheetReturn.focus) sheetReturn.focus({ preventScroll: true });
    sheetReturn = null;
  }

  /* ---------------------------------------------------------------- UI: the visitor chip (desk, top right) */

  var chip = null;

  function mountChip() {
    var desk = document.getElementById('desk');
    if (!desk || chip) return;
    chip = document.createElement('div');
    chip.className = 'visitor-chip';
    chip.innerHTML =
      '<button type="button" class="visitor-chip__who">' + ICON_PERSON + '<span class="visitor-chip__name"></span>' +
        '<i class="visitor-chip__dot" aria-hidden="true"></i></button>' +
      '<button type="button" class="visitor-chip__out">Sign out<span class="visitor-chip__next"> · Next visitor</span></button>';
    chip.querySelector('.visitor-chip__who').addEventListener('click', function () { if (!session) openSheet(); });
    chip.querySelector('.visitor-chip__out').addEventListener('click', nextVisitor);
    desk.appendChild(chip);
    syncChip();
  }

  function syncChip() {
    if (!chip) return;
    var who = chip.querySelector('.visitor-chip__who');
    chip.classList.toggle('is-in', !!session);
    chip.classList.toggle('is-online', online);
    chip.querySelector('.visitor-chip__name').textContent = session ? session.name : 'Sign in';
    who.setAttribute('aria-label', session ? 'Signed in as ' + session.name : 'Sign in as a visitor');
    who.title = online ? 'Synced across the foyer' : 'Saved on this laptop';
  }

  /* Sign out, put any App down, and leave a fresh desk for the next person. */
  function nextVisitor() {
    closeIdle();
    closeSheet();
    signOut();
    NOEL.slots().forEach(function (s) { if (NOEL.isRunning(s.id)) NOEL.close(s.id); });
  }

  /* ---------------------------------------------------------------- kiosk: "Still here?" */

  var lastTouch = now();
  var idleCard = null;
  var idleEnds = 0;
  var idleTick = 0;

  function touched() {
    lastTouch = now();
  }

  function anyAppOpen() {
    return NOEL.slots().some(function (s) { return NOEL.isRunning(s.id); });
  }

  function idleCheck() {
    if (idleCard) return;
    if (!session && !anyAppOpen() && !sheet) { lastTouch = now(); return; }
    if (now() - lastTouch >= IDLE_ASK_MS) openIdle();
  }

  function openIdle() {
    idleEnds = now() + IDLE_GIVE_MS;
    idleCard = document.createElement('div');
    idleCard.className = 'visitor-idle';
    idleCard.setAttribute('role', 'alertdialog');
    idleCard.setAttribute('aria-modal', 'true');
    idleCard.setAttribute('aria-labelledby', 'visitor-idle-title');
    idleCard.innerHTML =
      '<div class="visitor-idle__scrim"></div>' +
      '<div class="visitor-idle__card">' +
        '<div class="visitor-idle__ring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="visitor-idle__track" cx="32" cy="32" r="28"/>' +
          '<circle class="visitor-idle__arc" cx="32" cy="32" r="28" pathLength="100"/></svg><span class="visitor-idle__secs">60</span></div>' +
        '<h2 class="visitor-idle__title" id="visitor-idle-title">Still here?</h2>' +
        '<p class="visitor-idle__lede"></p>' +
        '<div class="visitor-idle__actions">' +
          '<button type="button" class="visitor-idle__out">Next visitor</button>' +
          '<button type="button" class="visitor-idle__stay">Keep playing</button>' +
        '</div>' +
      '</div>';
    idleCard.querySelector('.visitor-idle__lede').textContent = session
      ? 'We\'ll sign ' + session.name + ' out so the next visitor gets a fresh desk. Your wish and score stay.'
      : 'We\'ll tidy the desk for the next visitor.';
    idleCard.querySelector('.visitor-idle__stay').addEventListener('click', closeIdle);
    idleCard.querySelector('.visitor-idle__out').addEventListener('click', nextVisitor);
    idleCard.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeIdle(); }
      e.stopPropagation();
    });
    document.body.appendChild(idleCard);
    requestAnimationFrame(function () { if (idleCard) idleCard.classList.add('is-open'); });
    idleCard.querySelector('.visitor-idle__stay').focus({ preventScroll: true });
    idleTick = setInterval(renderIdle, 250);
    renderIdle();
  }

  function renderIdle() {
    if (!idleCard) return;
    var left = Math.max(0, idleEnds - now());
    idleCard.querySelector('.visitor-idle__secs').textContent = String(Math.ceil(left / 1000));
    idleCard.querySelector('.visitor-idle__arc').style.strokeDashoffset = String(100 - (left / IDLE_GIVE_MS) * 100);
    if (left <= 0) nextVisitor();
  }

  function closeIdle() {
    if (!idleCard) return;
    clearInterval(idleTick);
    idleCard.remove();
    idleCard = null;
    lastTouch = now();
  }

  function startKiosk() {
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (type) {
      window.addEventListener(type, function (e) {
        // any click or key answers "Still here?" with yes, except the Next visitor button itself
        if (idleCard && !(e.target && e.target.closest && e.target.closest('.visitor-idle__out'))) closeIdle();
        touched();
      }, { capture: true, passive: true });
    });
    var lastMove = 0;
    window.addEventListener('pointermove', function () {
      var t = now();
      if (t - lastMove > 500 && !idleCard) { lastMove = t; touched(); }
    }, { capture: true, passive: true });
    setInterval(idleCheck, 1000);
  }

  /* ---------------------------------------------------------------- start */

  NOEL.events.on('visitor:sign-in', function (p) { openSheet(p && p.reason); });
  NOEL.events.on('foyer:wish', onWish);
  NOEL.events.on('foyer:score', onScore);

  NOEL.ready.then(function () {
    if (session) NOEL.state.set('visitor.name', session.name);
    publishBoard(localBoard());
    publishWishes();
    mountChip();
    if (kiosk) startKiosk();
    connect();
  });

  NOEL.foyer = {
    signIn: signIn,
    signOut: signOut,
    nextVisitor: nextVisitor,
    openSheet: openSheet,
    isKiosk: function () { return kiosk; },
    isOnline: function () { return online; },
    _guard: localGuard // for tools/tests
  };
})();
