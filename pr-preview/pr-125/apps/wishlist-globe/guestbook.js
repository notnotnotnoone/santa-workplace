/* apps/wishlist-globe/guestbook.js: the living foyer guestbook (classic script, loaded by app.js).
 *
 * Visitors leave a wish right here ("Leave a wish"): core checks it (the AI online, a word guard offline, see
 * core/foyer.js) and the wish moves into a real house in its city, with the visitor's name painted on the mailbox.
 * Every human-written wish ('wishes.live': foyer visitors and phones) gets a gold pin on the globe; the
 * All / Human-written switch fades the 150 built-in letters away and lists the real wishes, newest or Gold first.
 * Online, the AI Shield panel shows the live moderation numbers.
 *
 * NoelWishlistGlobe.Guestbook(api) -> { frame(camera, t), renderCard(kid), humanOnly(), isComposing() }
 * api: { root, ctx, places, geo, icon, flyTo, selectKid, closeCard, span, chime, blip, onFirstMove }
 */
(function () {
  'use strict';

  var NWG = window.NoelWishlistGlobe = window.NoelWishlistGlobe || {};
  if (NWG.Guestbook) return;

  var MAX_TEXT = 180;
  var CITY_SPAN = 150e3;     // above this view size, pins gather into one per city
  var PIN_HIDE_SPAN = 40;    // at the doorstep the mailbox does the talking
  var MAX_PINS = 48;
  var RESOLVE_PER_FRAME = 4; // houses found per frame (each one walks a city's kid tree)
  var BUILT_IN = 150;

  var GLYPH = {
    quill: '<path d="M16.5 3.5c-5 .6-8.6 4-10 9.6l-1.2 3.4M16.5 3.5c.3 4.6-2.8 8.3-8.2 9.4M9 9.6l2.4 2.2"/>',
    house: '<path d="M3.5 9.2L10 3.8l6.5 5.4M5.5 7.8v8.7h9V7.8M8.6 16.5v-4.2h2.8v4.2"/>',
    shield: '<path d="M10 2.8l6 2.2v4.6c0 3.8-2.6 6.6-6 7.7-3.4-1.1-6-3.9-6-7.7V5z"/><path d="M7.4 10l1.9 1.9 3.4-3.6"/>',
    person: '<circle cx="10" cy="7" r="3"/><path d="M4.2 16.6c1-3 3.2-4.5 5.8-4.5s4.8 1.5 5.8 4.5"/>',
    pin: '<path d="M10 17.5s-5.5-5-5.5-9a5.5 5.5 0 0 1 11 0c0 4-5.5 9-5.5 9z"/><circle cx="10" cy="8.5" r="1.9"/>',
    close: '<path d="M5 5l10 10M15 5L5 15"/>'
  };
  function glyph(name) {
    return '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + GLYPH[name] + '</svg>';
  }
  function medal(tier) {
    return '<svg class="wg-medal wg-medal--' + tier + '" viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle class="wg-medal-ring" cx="32" cy="32" r="26"/><circle class="wg-medal-inner" cx="32" cy="32" r="19"/>' +
      '<path class="wg-medal-star" d="M32 20.5l3.4 7 7.7 1.1-5.6 5.4 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.6-5.4 7.7-1.1z"/></svg>';
  }
  function tierName(t) { return t === 'gold' ? 'Gold' : t === 'silver' ? 'Silver' : 'Bronze'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function ago(t) {
    var s = Math.max(0, (Date.now() - (t || 0)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return Math.floor(s / 86400) + ' d ago';
  }

  /* What to say when a wish comes back. reason comes from the offline word guard. */
  function refusal(code, reason) {
    if (code === 'ask_to_change') {
      if (reason === 'links' || reason === 'numbers') return 'Keep it to a wish: no links, emails or phone numbers.';
      if (reason === 'kindness') return 'Wishes on the globe stay kind. Try saying it another way.';
      if (reason === 'short') return 'Tell Santa a little more: what would you wish for?';
      return 'Santa\'s helpers couldn\'t read that one. Try writing it as a real wish.';
    }
    if (code === 'wish_blocked') return 'That one can\'t go on the globe. Try a different wish.';
    if (code === 'cooldown') return 'Give it a few seconds before changing your wish again.';
    if (code === 'edit_limit') return 'You\'ve changed your wish three times already. It stays on the globe as it is.';
    if (code === 'signed_out') return 'You were signed out. Sign in again to send it.';
    if (code === 'empty') return 'Write your wish first.';
    return 'The wish didn\'t go through. Try again.';
  }

  function Guestbook(api) {
    var root = api.root, ctx = api.ctx, places = api.places, geo = api.geo;
    var $ = function (sel) { return root.querySelector(sel); };

    /* ------------------------------------------------------------ DOM */
    var filter = document.createElement('div');
    filter.className = 'wg-filter';
    filter.setAttribute('role', 'tablist');
    filter.setAttribute('aria-label', 'Which wishes');
    filter.innerHTML =
      '<button type="button" role="tab" class="wg-filter-tab" data-mode="all" aria-selected="true">All wishes <b class="wg-filter-all">' + BUILT_IN + '</b></button>' +
      '<button type="button" role="tab" class="wg-filter-tab" data-mode="human" aria-selected="false">' + glyph('person') + 'Human-written <b class="wg-filter-human">0</b></button>';
    root.appendChild(filter);

    var visit = $('.wg-visit');
    var actions = document.createElement('div');
    actions.className = 'wg-actions';
    var leave = document.createElement('button');
    leave.type = 'button';
    leave.className = 'wg-leave';
    leave.innerHTML = glyph('quill') + '<span>Leave a wish</span>';
    visit.parentNode.insertBefore(actions, visit);
    actions.appendChild(leave);
    actions.appendChild(visit);

    var pinLayer = document.createElement('div');
    pinLayer.className = 'wg-pins';
    root.insertBefore(pinLayer, $('.wg-vignette').nextSibling);

    var list = document.createElement('aside');
    list.className = 'wg-guests';
    list.setAttribute('aria-label', 'Human-written wishes');
    list.innerHTML =
      '<div class="wg-guests-head"><p class="wg-guests-title">Human-written wishes</p>' +
        '<div class="wg-guests-sort" role="group" aria-label="Sort">' +
          '<button type="button" data-sort="new" aria-pressed="true">Newest</button>' +
          '<button type="button" data-sort="gold" aria-pressed="false">Gold first</button>' +
        '</div></div>' +
      '<ol class="wg-guests-list"></ol>' +
      '<div class="wg-guests-empty"><p>No visitor wishes yet.</p><button type="button" class="wg-guests-first">' + glyph('quill') + 'Be the first</button></div>';
    root.appendChild(list);

    var compose = document.createElement('aside');
    compose.className = 'wg-compose';
    compose.setAttribute('aria-hidden', 'true');
    compose.setAttribute('aria-label', 'Leave a wish');
    compose.innerHTML =
      '<form class="wg-compose-paper" novalidate autocomplete="off">' +
        '<div class="wg-card-head"><p class="wg-compose-kicker">' + glyph('quill') + '<span>Leave a wish</span></p>' +
          '<button type="button" class="wg-card-close wg-compose-close" aria-label="Close">' + glyph('close') + '</button></div>' +
        '<p class="wg-compose-dear">Dear Santa,</p>' +
        '<textarea class="wg-compose-text" rows="4" maxlength="' + MAX_TEXT + '" spellcheck="true" placeholder="This year I wish for..."></textarea>' +
        '<p class="wg-compose-sign"><span class="wg-compose-from">Love,</span> <span class="wg-compose-name"></span>' +
          '<button type="button" class="wg-compose-switch">not you?</button></p>' +
        '<div class="wg-compose-row">' +
          '<label class="wg-compose-city">' + glyph('pin') + '<span class="wg-sr">City</span>' +
            '<input type="text" list="wg-city-list" maxlength="40" spellcheck="false" value="Vancouver"></label>' +
          '<span class="wg-compose-count">0/' + MAX_TEXT + '</span>' +
        '</div>' +
        '<datalist id="wg-city-list"></datalist>' +
        '<p class="wg-compose-msg" role="status" aria-live="polite"></p>' +
        '<div class="wg-compose-actions"><button type="submit" class="wg-compose-send">' + glyph('house') + '<span>Plant my wish</span></button>' +
          '<span class="wg-compose-edits"></span></div>' +
        '<div class="wg-check" aria-hidden="true">' +
          '<div class="wg-check-scan"></div>' +
          '<div class="wg-check-panel">' +
            '<p class="wg-check-line">' + glyph('shield') + '<span class="wg-check-text"></span></p>' +
            '<div class="wg-report">' +
              '<div class="wg-report-head">' +
                '<span class="wg-stamp-medal"></span>' +
                '<div><p class="wg-stamp-word"></p><p class="wg-stamp-sub"></p></div>' +
              '</div>' +
              '<div class="wg-bars">' +
                '<div class="wg-bar"><div class="wg-bar-row"><span>Kindness &amp; safety</span><b data-b="safety-v">-</b></div><div class="wg-bar-track"><i class="wg-bar-fill wg-bar-fill--ok" data-b="safety"></i></div></div>' +
                '<div class="wg-bar"><div class="wg-bar-row"><span>Wish quality</span><b data-b="quality-v">-</b></div><div class="wg-bar-track"><i class="wg-bar-fill wg-bar-fill--gold" data-b="quality"></i></div></div>' +
                '<div class="wg-bar"><div class="wg-bar-row"><span>Check speed</span><b data-b="speed-v">-</b></div><div class="wg-bar-track"><i class="wg-bar-fill wg-bar-fill--speed" data-b="speed"></i></div></div>' +
              '</div>' +
              '<p class="wg-report-foot"></p>' +
              '<button type="button" class="wg-compose-send wg-report-go">' + glyph('house') + '<span>Fly to my house</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</form>';
    root.appendChild(compose);

    var form = compose.querySelector('form');
    var textIn = compose.querySelector('.wg-compose-text');
    var cityIn = compose.querySelector('.wg-compose-city input');
    var msg = compose.querySelector('.wg-compose-msg');
    var sendBtn = compose.querySelector('.wg-compose-send');
    var goBtn = compose.querySelector('.wg-report-go');
    var listEl = list.querySelector('.wg-guests-list');

    // the city list: every city the globe knows, biggest first
    (function () {
      var opts = places.cities().slice().sort(function (a, b) { return b.kids - a.kids; }).map(function (c) {
        return '<option value="' + esc(c.name) + '">' + esc(c.country) + '</option>';
      });
      compose.querySelector('datalist').innerHTML = opts.join('');
    })();

    /* ------------------------------------------------------------ state */
    var visitor = ctx.state.get('visitor.name');
    var wishes = [];             // human-written wishes, oldest first
    var mode = 'all', sort = 'new';
    var composing = false, pendingCompose = false, requestId = null, phase = 'idle';
    var kidCache = new Map();    // wish id -> guest kid
    var cityFrames = new Map();

    function readWishes(list) {
      wishes = (Array.isArray(list) ? list : []).filter(function (w) {
        return w && !w.pretend && typeof w.lat === 'number' && typeof w.lon === 'number' && w.text;
      });
      filter.querySelector('.wg-filter-human').textContent = String(wishes.length);
      filter.querySelector('.wg-filter-all').textContent = wishes.length ? BUILT_IN + ' + ' + wishes.length : String(BUILT_IN);
      renderList();
      syncCompose();
    }
    readWishes(ctx.state.get('wishes.live'));
    ctx.state.watch('wishes.live', readWishes);

    ctx.state.watch('visitor.name', function (name) {
      visitor = name;
      syncCompose();
      if (name && pendingCompose) { pendingCompose = false; openCompose(); }
      if (!name && composing && phase !== 'checking') closeCompose();
    });

    function myWish() {
      if (!visitor) return null;
      var key = visitor.toLowerCase(), mine = null;
      wishes.forEach(function (w) { if (w.source === 'foyer' && String(w.username).toLowerCase() === key) mine = w; });
      return mine;
    }

    /* ------------------------------------------------------------ live shield totals (for the report note) */
    var shieldData = ctx.state.get('foyer.shield') || null;
    ctx.state.watch('foyer.shield', function (s) { shieldData = s || null; });

    /* ------------------------------------------------------------ a wish's house */
    function cityOf(w) {
      return places.cityFor(w.city, w.lat, w.lon, 250) || places.city('vancouver');
    }

    /* The house a wish lives in: one real house in its city, the same one every time (picked by the wish's id).
     * The doorstep close-up paints the visitor's name on its mailbox. Null until the land map is ready. */
    function kidFor(w) {
      var hit = kidCache.get(w.id);
      if (hit && hit.guest === w) return hit;
      if (hit && hit.guest && hit.guest.city === w.city && hit.guest.lat === w.lat && hit.guest.lon === w.lon) {
        hit = Object.assign({}, hit, { name: w.username, guest: w });
        kidCache.set(w.id, hit);
        return hit;
      }
      if (!geo.land.ready) return null;
      var city = cityOf(w);
      if (!city) return null;
      var rnd = geo.rng(geo.hash('guest:' + w.id)), node = places.rootOf(city), base = null;
      for (var guard = 0; guard < 24 && !base; guard++) {
        var ch = places.children(node);
        if (!ch || !ch.length) return null;
        if (ch[0].leaf) { base = ch[Math.floor(rnd() * ch.length)]; break; }
        var r = rnd() * node.count, i;
        for (i = 0; i < ch.length; i++) { r -= ch[i].count; if (r <= 0) break; }
        node = ch[Math.min(i, ch.length - 1)];
      }
      if (!base) return null;
      var kid = Object.assign({}, base, { name: w.username, guest: w, place: city.name, country: city.country });
      kidCache.set(w.id, kid);
      return kid;
    }

    /* Where to stand to read the mailbox: a few metres in front of it, facing the house. */
    function mailboxView(kid) {
      var h = places.houseOf(kid);
      var ll = places.houseSpot(kid, h.doorX - h.x + 2.4, -kid.lotD * 0.42 + 0.8 + 0.4);
      return { lat: ll.lat, lon: ll.lon, heading: h.rot || 0 };
    }

    function visitWish(w, opts) {
      opts = opts || {};
      var kid = kidFor(w);
      if (!kid) return false;
      api.onFirstMove();
      api.selectKid(kid, false);
      var v = opts.mailbox ? mailboxView(kid) : api.frontOf(kid);
      api.flyTo(v.lat, v.lon, opts.mailbox ? 6 : 26, { heading: v.heading, duration: opts.duration });
      return true;
    }

    /* ------------------------------------------------------------ the guest letter (on the shared card) */
    function renderCard(kid) {
      var w = kid.guest;
      $('.wg-card-place span').textContent = String(w.city || kid.place).replace(/,.*$/, '') + (kid.country ? ', ' + kid.country : '');
      $('.wg-card-first').textContent = w.username;
      $('.wg-card-age').innerHTML = '<span class="wg-tier-chip wg-tier-chip--' + esc(w.tier || 'bronze') + '">' + tierName(w.tier) + ' wish</span>';
      $('.wg-letter-open').textContent = 'Dear Santa,';
      $('.wg-letter-list').innerHTML = '';
      var note = $('.wg-letter-note');
      note.textContent = w.text;
      $('.wg-letter-sign').textContent = 'Love, ' + w.username;
      $('.wg-card-meta').textContent = 'Human-written ' + (w.source === 'foyer' ? 'at the foyer' : 'from a phone') + ' · ' + ago(w.at);
      var paper = $('.wg-card-paper');
      var old = paper.querySelector('.wg-card-medal');
      if (old) old.remove();
      var m = document.createElement('div');
      m.className = 'wg-card-medal';
      m.innerHTML = medal(w.tier || 'bronze');
      paper.appendChild(m);
      paper.classList.remove('is-new'); void paper.offsetWidth; paper.classList.add('is-new');
    }

    /* ------------------------------------------------------------ the list (Human-written mode) */
    var TIER_RANK = { gold: 3, silver: 2, bronze: 1 };
    function renderList() {
      var rows = wishes.slice();
      if (sort === 'gold') rows.sort(function (a, b) { return (TIER_RANK[b.tier] || 0) - (TIER_RANK[a.tier] || 0) || (b.at || 0) - (a.at || 0); });
      else rows.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      rows = rows.slice(0, 60);
      list.classList.toggle('is-empty', !rows.length);
      listEl.innerHTML = rows.map(function (w) {
        return '<li><button type="button" class="wg-guest" data-id="' + esc(w.id) + '">' +
          '<span class="wg-guest-tier wg-guest-tier--' + esc(w.tier || 'bronze') + '" title="' + tierName(w.tier) + '"></span>' +
          '<span class="wg-guest-main"><span class="wg-guest-name">' + esc(w.username) + '</span>' +
            '<span class="wg-guest-text">' + esc(w.text) + '</span></span>' +
          '<span class="wg-guest-where">' + esc(String(w.city || '').replace(/,.*$/, '')) + '<br>' + ago(w.at) + '</span>' +
        '</button></li>';
      }).join('');
    }

    ctx.on(listEl, 'click', function (e) {
      var b = e.target.closest('.wg-guest');
      if (!b) return;
      var w = wishes.filter(function (x) { return x.id === b.dataset.id; })[0];
      if (w && visitWish(w)) api.blip(620, 0.04);
    });
    ctx.on(list.querySelector('.wg-guests-sort'), 'click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      sort = b.dataset.sort;
      list.querySelectorAll('.wg-guests-sort button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      renderList();
    });
    ctx.on(list.querySelector('.wg-guests-first'), 'click', function () { startWish(); });

    function setMode(m) {
      mode = m;
      root.classList.toggle('is-human', m === 'human');
      filter.querySelectorAll('.wg-filter-tab').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.mode === m)); });
      api.blip(m === 'human' ? 660 : 520, 0.035);
      if (m === 'human') renderList();
    }
    ctx.on(filter, 'click', function (e) {
      var t = e.target.closest('.wg-filter-tab');
      if (t && t.dataset.mode !== mode) setMode(t.dataset.mode);
    });

    /* ------------------------------------------------------------ the composer */
    function syncCompose() {
      compose.querySelector('.wg-compose-name').textContent = visitor || '';
      var mine = myWish();
      leave.querySelector('span').textContent = mine ? 'Edit your wish' : 'Leave a wish';
      compose.querySelector('.wg-compose-kicker span').textContent = mine ? 'Edit your wish' : 'Leave a wish';
      compose.querySelector('.wg-compose-send span').textContent = mine ? 'Update my wish' : 'Plant my wish';
    }

    function startWish() {
      if (!visitor) {
        pendingCompose = true;
        ctx.events.emit('visitor:sign-in', { reason: 'Sign in to leave your wish on the globe. Your name goes on your mailbox.' });
        return;
      }
      openCompose();
    }

    function openCompose() {
      if (composing) { textIn.focus(); return; }
      api.closeCard();
      composing = true;
      phase = 'idle';
      var mine = myWish();
      textIn.value = mine ? mine.text : '';
      if (mine && mine.city) cityIn.value = String(mine.city).replace(/,.*$/, '');
      compose.querySelector('.wg-compose-edits').textContent = '';
      setMsg('');
      count();
      syncCompose();
      compose.classList.remove('is-checking', 'is-verdict', 'is-ok', 'is-no');
      root.classList.add('is-composing');
      compose.setAttribute('aria-hidden', 'false');
      api.chime([587.33, 880], 0.04, 0.45);
      setTimeout(function () { if (composing) textIn.focus({ preventScroll: true }); }, 60);
    }

    function closeCompose() {
      if (!composing) return;
      clearTimeout(verdictTimer);
      composing = false;
      pendingCompose = false;
      phase = 'idle';
      sendBtn.disabled = false;
      root.classList.remove('is-composing');
      compose.classList.remove('is-checking', 'is-verdict', 'is-ok', 'is-no');
      compose.setAttribute('aria-hidden', 'true');
      if (compose.contains(document.activeElement)) document.activeElement.blur(); // keys go back to the globe
    }

    function setMsg(text, bad) {
      msg.textContent = text;
      msg.classList.toggle('is-bad', !!bad);
    }
    function count() {
      compose.querySelector('.wg-compose-count').textContent = textIn.value.length + '/' + MAX_TEXT;
    }

    ctx.on(leave, 'click', startWish);
    ctx.on(compose.querySelector('.wg-compose-close'), 'click', function () { if (phase !== 'checking') closeCompose(); });
    ctx.on(compose.querySelector('.wg-compose-switch'), 'click', function () {
      ctx.events.emit('visitor:sign-in', { reason: 'Switch to your own name. Your wish goes on your mailbox.' });
    });
    ctx.on(textIn, 'input', function () { count(); if (msg.classList.contains('is-bad')) setMsg(''); });
    ctx.on(textIn, 'keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } // a wish is one line; Enter sends it
    });
    ctx.on(form, 'submit', function (e) { e.preventDefault(); submit(); });
    ctx.on(window, 'keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !composing) return;
      e.preventDefault(); // Escape closes the composer, not the App
      if (phase !== 'checking') closeCompose();
    });

    function submit() {
      if (phase === 'checking') return;
      var text = textIn.value.replace(/\s+/g, ' ').trim();
      if (!text) { setMsg(refusal('empty'), true); textIn.focus(); return; }
      if (!geo.land.ready) { setMsg('The globe is still unrolling its map. One second...'); return; }
      var city = places.cityFor(cityIn.value.trim());
      if (!city) {
        setMsg('That city isn\'t on the globe yet. Try a big city near you.', true);
        cityIn.focus();
        return;
      }
      cityIn.value = city.name;
      requestId = 'wg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      phase = 'checking';
      setMsg('');
      // the city's middle; the house itself is chosen from the wish id, inside that city
      ctx.events.emit('foyer:wish', { requestId: requestId, text: text, city: city.name + ', ' + city.country, lat: city.lat, lon: city.lon });
    }

    var verdictTimer = null, pendingWish = null;
    ctx.cleanup(function () { clearTimeout(verdictTimer); });

    function setBar(key, pct, label) {
      var fill = compose.querySelector('[data-b="' + key + '"]');
      var val = compose.querySelector('[data-b="' + key + '-v"]');
      if (val) val.textContent = label;
      if (fill) fill.style.width = Math.max(4, Math.min(100, Math.round(pct))) + '%';
    }

    ctx.on(goBtn, 'click', function () {
      var w = pendingWish;
      pendingWish = null;
      plant(w);
    });

    ctx.events.on('foyer:wish-status', function (s) {
      if (!s || s.requestId !== requestId) return;
      if (s.phase === 'checking') {
        pendingWish = null;
        compose.classList.remove('is-verdict', 'is-ok', 'is-no');
        compose.classList.add('is-checking');
        compose.querySelector('.wg-check-text').textContent = (s.model || 'The AI') + ' is checking your message for inappropriate content...';
        sendBtn.disabled = true;
        return;
      }
      sendBtn.disabled = false;
      var ok = s.phase === 'done';
      phase = ok ? 'done' : 'idle';
      if (!ok && !compose.classList.contains('is-checking')) {
        api.blip(220, 0.05);
        setMsg(refusal(s.code, s.reason), true);
        textIn.focus({ preventScroll: true });
        return;
      }
      compose.classList.add('is-verdict', ok ? 'is-ok' : 'is-no');
      compose.querySelector('.wg-stamp-medal').innerHTML = ok ? medal(s.tier || 'bronze') : '';
      compose.querySelector('.wg-stamp-word').textContent = ok ? 'Ready for Santa!' : 'Try wording it differently';
      var rc = s.receipt || null;
      compose.querySelector('.wg-stamp-sub').textContent = ok
        ? tierName(s.tier) + ' wish · checked by ' + (s.model || 'Santa\'s helper')
        : refusal(s.code, s.reason);

      // Populate friendly visual stat bars
      var safetyPct = rc && typeof rc.pAllow === 'number' ? Math.round(rc.pAllow * 100) : (ok ? 99 : 18);
      setBar('safety', safetyPct, safetyPct + '%');

      var qualPct = s.tier === 'gold' ? 96 : s.tier === 'silver' ? 68 : 40;
      if (rc && typeof rc.qualityScore === 'number') qualPct = Math.round(Math.max(0, Math.min(1, rc.qualityScore / 2)) * 100);
      setBar('quality', ok ? qualPct : 12, ok ? tierName(s.tier) + ' · ' + qualPct + '%' : 'Needs a rewrite');

      var ms = typeof s.latencyMs === 'number' ? s.latencyMs : 1;
      var speedPct = Math.max(18, Math.min(100, Math.round(100 - (ms / 1800) * 80)));
      var speedLabel = ms < 15 ? 'Instant' : (ms < 500 ? fmt(ms) + ' ms · Fast' : fmt(ms) + ' ms');
      setBar('speed', speedPct, speedLabel);

      var foot = compose.querySelector('.wg-report-foot');
      var footBits = ['Checked by ' + (s.model || 'Elf Guard')];
      if (shieldData && shieldData.screened) {
        footBits.push(fmt(shieldData.screened) + ' wishes checked today');
        if (shieldData.blocked) footBits.push(fmt(shieldData.blocked) + ' naughty ones caught');
      }
      foot.textContent = footBits.join(' · ');

      if (ok) {
        pendingWish = s.wish;
        api.chime(s.tier === 'gold' ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99], 0.045, 0.8);
        if (typeof s.remainingEdits === 'number') {
          compose.querySelector('.wg-compose-edits').textContent = s.remainingEdits + (s.remainingEdits === 1 ? ' change' : ' changes') + ' left';
        }
        clearTimeout(verdictTimer);
      } else {
        pendingWish = null;
        api.blip(220, 0.05);
        clearTimeout(verdictTimer);
        verdictTimer = setTimeout(function () {
          compose.classList.remove('is-checking', 'is-verdict', 'is-no');
          setMsg(refusal(s.code, s.reason), true);
          textIn.focus({ preventScroll: true });
        }, 2400);
      }
    });

    /* Approved: the composer goes, and the camera glides down to the new house's mailbox. */
    function plant(wish) {
      closeCompose();
      phase = 'idle';
      if (!wish) return;
      var w = wishes.filter(function (x) { return x.id === wish.id; })[0] || wish;
      kidCache.delete(w.id);
      visitWish(w, { mailbox: true, duration: 4.2 });
    }

    /* ------------------------------------------------------------ pins on the globe */
    var M = new Float64Array(16), P = { x: 0, y: 0, z: 0 }, S = { x: 0, y: 0, ok: false };
    var pins = [], W = 1, H = 1, pinClick = null;
    ctx.onResize(function (r) { W = r.width; H = r.height; });
    W = root.clientWidth || 1; H = root.clientHeight || 1;

    function pinEl(i) {
      if (pins[i]) return pins[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'wg-pin';
      b.innerHTML = '<span class="wg-pin-dot">' + glyph('house') + '</span><span class="wg-pin-label"></span>';
      b.hidden = true;
      pinLayer.appendChild(b);
      pins[i] = { el: b, label: b.querySelector('.wg-pin-label'), key: '', text: '' };
      return pins[i];
    }

    ctx.on(pinLayer, 'click', function (e) {
      var b = e.target.closest('.wg-pin');
      if (!b || !pinClick) return;
      var target = pinClick[b.dataset.key];
      if (!target) return;
      if (target.wish) { visitWish(target.wish); api.blip(660, 0.04); return; }
      api.onFirstMove();
      api.flyTo(target.city.lat, target.city.lon, 48e3);
      api.blip(560, 0.04);
    });

    function project(x, y, z) {
      var cw = M[3] * x + M[7] * y + M[11] * z + M[15];
      if (cw <= 1e-6) { S.ok = false; return S; }
      S.x = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / cw * 0.5 + 0.5) * W;
      S.y = (0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / cw * 0.5) * H;
      S.ok = S.x > -40 && S.x < W + 40 && S.y > -40 && S.y < H + 40;
      return S;
    }

    function frameOfCity(c) {
      var f = cityFrames.get(c.id);
      if (!f) { f = places.frameAt(c.lat, c.lon); cityFrames.set(c.id, f); }
      return f;
    }

    function frame(camera) {
      var span = api.span();
      var used = 0;
      pinClick = {};
      if (wishes.length && span > PIN_HIDE_SPAN && !root.classList.contains('is-sending')) {
        var pm = camera.projectionMatrix.elements, vm = camera.matrixWorldInverse.elements;
        for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
          M[c * 4 + r] = pm[r] * vm[c * 4] + pm[4 + r] * vm[c * 4 + 1] + pm[8 + r] * vm[c * 4 + 2] + pm[12 + r] * vm[c * 4 + 3];
        }
        var cp = camera.position;
        var facing = function (p) { return p.x * cp.x + p.y * cp.y + p.z * cp.z > (p.x * p.x + p.y * p.y + p.z * p.z) * 1.0000005; };

        if (span > CITY_SPAN) {
          // one pin per city: how many visitors wished there
          var byCity = {};
          wishes.forEach(function (w) {
            var city = cityOf(w);
            if (!city) return;
            var g = byCity[city.id] || (byCity[city.id] = { city: city, n: 0, gold: false, newest: 0 });
            g.n++; g.gold = g.gold || w.tier === 'gold'; g.newest = Math.max(g.newest, w.at || 0);
          });
          Object.keys(byCity).forEach(function (id) {
            if (used >= MAX_PINS) return;
            var g = byCity[id];
            places.localToWorld(frameOfCity(g.city), 0, 0, 0, P);
            if (!facing(P) || !project(P.x, P.y, P.z).ok) return;
            var pin = pinEl(used++), key = 'c:' + id;
            place(pin, key, g.city.name + (g.n > 1 ? ' · ' + g.n : ''), S.x, S.y, g.gold, true);
            pinClick[key] = { city: g.city };
          });
        } else {
          // one pin per house, for wishes in the cities near the camera
          var resolved = 0, look = api.target();
          wishes.forEach(function (w) {
            if (used >= MAX_PINS) return;
            if (geo.greatCircleKm(look.lat, look.lon, w.lat, w.lon) > Math.max(60, span / 1000 * 2.5)) return;
            var kid = kidCache.get(w.id);
            if (!kid || kid.guest !== w) {
              if (resolved >= RESOLVE_PER_FRAME) return;
              resolved++;
              kid = kidFor(w);
              if (!kid) return;
            }
            places.worldOf(kid, 13, P);
            if (!facing(P) || !project(P.x, P.y, P.z).ok) return;
            var pin = pinEl(used++), key = 'w:' + w.id;
            place(pin, key, w.username, S.x, S.y, w.tier === 'gold', false);
            pinClick[key] = { wish: w };
          });
        }
      }
      for (var i = used; i < pins.length; i++) if (!pins[i].el.hidden) { pins[i].el.hidden = true; pins[i].key = ''; }
    }

    function place(pin, key, text, x, y, gold, isCity) {
      if (pin.key !== key) {
        pin.key = key;
        pin.el.dataset.key = key;
        pin.el.classList.toggle('is-gold', gold);
        pin.el.classList.toggle('is-city', isCity);
        pin.el.setAttribute('aria-label', isCity ? 'Visitor wishes in ' + text : text + '\'s wish');
      }
      if (pin.text !== text) { pin.text = text; pin.label.textContent = text; }
      pin.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      if (pin.el.hidden) pin.el.hidden = false;
    }

    ctx.cleanup(function () { kidCache.clear(); cityFrames.clear(); });

    return {
      frame: frame,
      renderCard: renderCard,
      humanOnly: function () { return mode === 'human'; },
      isComposing: function () { return composing; },
      debug: function () { return { wishes: wishes.length, mode: mode, composing: composing, phase: phase, pins: pins.filter(function (p) { return !p.el.hidden; }).length }; }
    };
  }

  NWG.Guestbook = Guestbook;
})();
