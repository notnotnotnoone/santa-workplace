/* Santa Tracker: "Leave a wish", the same sheet of paper as Wishlist Globe's (apps/wishlist-globe/guestbook.js),
 * ported here because Apps never load each other's files. Same steps, same words, same round trip:
 *   sign in (visitor:sign-in) -> write "Dear Santa, ..." -> Plant my wish -> foyer:wish -> core checks it
 *   (the AI online, the word guard offline) -> foyer:wish-status "checking" then "done"/"refused" -> the report
 *   with its medal and bars -> "Fly to my house".
 * The approved wish joins 'wishes.live' (core), so it shows up in Wishlist Globe too. Here, "Fly to my house"
 * sends Santa's sleigh to the visitor's city to deliver it.
 *
 * createSantaTrackerComposer({ host, root, ctx, places, geo, sound, onPlant(wish), onOpen(), onClose() })
 *   -> { start(), isOpen(), mine() } */
function createSantaTrackerComposer({ host, root, ctx, places, geo, sound, wishes, onPlant, onOpen, onClose }) {
  const MAX_TEXT = 180;

  const GLYPH = {
    quill: '<path d="M16.5 3.5c-5 .6-8.6 4-10 9.6l-1.2 3.4M16.5 3.5c.3 4.6-2.8 8.3-8.2 9.4M9 9.6l2.4 2.2"/>',
    house: '<path d="M3.5 9.2L10 3.8l6.5 5.4M5.5 7.8v8.7h9V7.8M8.6 16.5v-4.2h2.8v4.2"/>',
    shield: '<path d="M10 2.8l6 2.2v4.6c0 3.8-2.6 6.6-6 7.7-3.4-1.1-6-3.9-6-7.7V5z"/><path d="M7.4 10l1.9 1.9 3.4-3.6"/>',
    pin: '<path d="M10 17.5s-5.5-5-5.5-9a5.5 5.5 0 0 1 11 0c0 4-5.5 9-5.5 9z"/><circle cx="10" cy="8.5" r="1.9"/>',
    close: '<path d="M5 5l10 10M15 5L5 15"/>'
  };
  const glyph = name => '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" '
    + 'stroke-linecap="round" stroke-linejoin="round">' + GLYPH[name] + '</svg>';
  const medal = tier => '<svg class="wish-medal wish-medal--' + tier + '" viewBox="0 0 64 64" aria-hidden="true">'
    + '<circle class="wish-medal-ring" cx="32" cy="32" r="26"/><circle class="wish-medal-inner" cx="32" cy="32" r="19"/>'
    + '<path class="wish-medal-star" d="M32 20.5l3.4 7 7.7 1.1-5.6 5.4 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.6-5.4 7.7-1.1z"/></svg>';
  const tierName = t => (t === 'gold' ? 'Gold' : t === 'silver' ? 'Silver' : 'Bronze');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(n || 0).toLocaleString('en-US');

  /* What to say when a wish comes back (word for word the Globe's). */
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

  /* ------------------------------------------------------------ DOM */

  const leave = document.createElement('button');
  leave.type = 'button';
  leave.className = 'wish-leave';
  leave.innerHTML = glyph('quill') + '<span>Leave a wish</span>';
  host.appendChild(leave);

  const compose = document.createElement('aside');
  compose.className = 'wish-compose';
  compose.setAttribute('aria-hidden', 'true');
  compose.setAttribute('aria-label', 'Leave a wish');
  const listId = 'st-city-list-' + Math.random().toString(36).slice(2, 8);
  compose.innerHTML =
    '<form class="wish-paper" novalidate autocomplete="off">' +
      '<div class="wish-head"><p class="wish-kicker">' + glyph('quill') + '<span>Leave a wish</span></p>' +
        '<button type="button" class="wish-close" aria-label="Close">' + glyph('close') + '</button></div>' +
      '<p class="wish-dear">Dear Santa,</p>' +
      '<textarea class="wish-text" rows="4" maxlength="' + MAX_TEXT + '" spellcheck="true" placeholder="This year I wish for..."></textarea>' +
      '<p class="wish-sign"><span class="wish-from">Love,</span> <span class="wish-name"></span>' +
        '<button type="button" class="wish-switch">not you?</button></p>' +
      '<div class="wish-row">' +
        '<label class="wish-city">' + glyph('pin') + '<span class="wish-sr">City</span>' +
          '<input type="text" list="' + listId + '" maxlength="40" spellcheck="false" value="Vancouver"></label>' +
        '<span class="wish-count">0/' + MAX_TEXT + '</span>' +
      '</div>' +
      '<datalist id="' + listId + '"></datalist>' +
      '<p class="wish-msg" role="status" aria-live="polite"></p>' +
      '<div class="wish-actions"><button type="submit" class="wish-send">' + glyph('house') + '<span>Plant my wish</span></button>' +
        '<span class="wish-edits"></span></div>' +
      '<div class="wish-check" aria-hidden="true">' +
        '<div class="wish-check-scan"></div>' +
        '<div class="wish-check-panel">' +
          '<p class="wish-check-line">' + glyph('shield') + '<span class="wish-check-text"></span></p>' +
          '<div class="wish-report">' +
            '<div class="wish-report-head">' +
              '<span class="wish-stamp-medal"></span>' +
              '<div><p class="wish-stamp-word"></p><p class="wish-stamp-sub"></p></div>' +
            '</div>' +
            '<div class="wish-bars">' +
              '<div class="wish-bar"><div class="wish-bar-row"><span>Kindness &amp; safety</span><b data-b="safety-v">-</b></div><div class="wish-bar-track"><i class="wish-bar-fill wish-bar-fill--ok" data-b="safety"></i></div></div>' +
              '<div class="wish-bar"><div class="wish-bar-row"><span>Wish quality</span><b data-b="quality-v">-</b></div><div class="wish-bar-track"><i class="wish-bar-fill wish-bar-fill--gold" data-b="quality"></i></div></div>' +
              '<div class="wish-bar"><div class="wish-bar-row"><span>Check speed</span><b data-b="speed-v">-</b></div><div class="wish-bar-track"><i class="wish-bar-fill wish-bar-fill--speed" data-b="speed"></i></div></div>' +
            '</div>' +
            '<p class="wish-report-foot"></p>' +
            '<button type="button" class="wish-send wish-report-go">' + glyph('house') + '<span>Fly to my house</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</form>';
  host.appendChild(compose);

  const $ = sel => compose.querySelector(sel);
  const form = $('form');
  const textIn = $('.wish-text');
  const cityIn = $('.wish-city input');
  const msg = $('.wish-msg');
  const sendBtn = $('.wish-send');
  const goBtn = $('.wish-report-go');

  // the city list: every city the globe knows, biggest first
  $('datalist').innerHTML = places.cities().slice().sort((a, b) => b.kids - a.kids)
    .map(c => '<option value="' + esc(c.name) + '">' + esc(c.country) + '</option>').join('');

  /* The Globe's handwriting, added only when the sheet first opens (a big font is not worth decoding sooner). */
  let fontFace = null;
  function loadHand() {
    if (fontFace) return;
    try {
      if (window.NOEL_FONTS && NOEL_FONTS.caveat && window.FontFace && document.fonts) {
        fontFace = new FontFace('ST Caveat', 'url(' + NOEL_FONTS.caveat + ')', { weight: '500' });
        document.fonts.add(fontFace);
        fontFace.load().catch(() => {});
      }
    } catch (error) { fontFace = null; }
  }
  ctx.cleanup(() => { if (fontFace) { try { document.fonts.delete(fontFace); } catch (error) { /* gone */ } } });

  /* ------------------------------------------------------------ state */

  let visitor = ctx.state.get('visitor.name');
  let composing = false, pendingCompose = false, requestId = null, phase = 'idle';
  const none = () => {};
  let stopVerdict = none, stopFocus = none, pendingWish = null;

  let shieldData = ctx.state.get('foyer.shield') || null;
  ctx.state.watch('foyer.shield', s => { shieldData = s || null; });

  ctx.state.watch('visitor.name', name => {
    visitor = name;
    sync();
    if (name && pendingCompose) { pendingCompose = false; open(); }
    if (!name && composing && phase !== 'checking') close();
  });
  wishes.onChange(sync);

  function sync() {
    $('.wish-name').textContent = visitor || '';
    const mine = wishes.mineFor(visitor);
    leave.querySelector('span').textContent = mine ? 'Edit your wish' : 'Leave a wish';
    $('.wish-kicker span').textContent = mine ? 'Edit your wish' : 'Leave a wish';
    $('.wish-send span').textContent = mine ? 'Update my wish' : 'Plant my wish';
  }
  sync();

  function start() {
    if (!visitor) {
      pendingCompose = true;
      ctx.events.emit('visitor:sign-in', { reason: 'Sign in to leave your wish on the globe. Your name goes on your mailbox.' });
      return;
    }
    open();
  }

  function open() {
    if (composing) { textIn.focus(); return; }
    loadHand();
    composing = true;
    phase = 'idle';
    const mine = wishes.mineFor(visitor);
    textIn.value = mine ? mine.text : '';
    if (mine && mine.cityName) cityIn.value = mine.cityName;
    $('.wish-edits').textContent = '';
    setMsg('');
    count();
    sync();
    compose.classList.remove('is-checking', 'is-verdict', 'is-ok', 'is-no');
    root.classList.add('is-composing');
    compose.setAttribute('aria-hidden', 'false');
    sound.notes([587.33, 880], 0.04, 0.45);
    if (onOpen) onOpen();
    stopFocus();
    stopFocus = ctx.timeout(() => { if (composing) textIn.focus({ preventScroll: true }); }, 60);
  }

  function close() {
    if (!composing) return;
    stopVerdict();
    composing = false;
    pendingCompose = false;
    phase = 'idle';
    sendBtn.disabled = false;
    root.classList.remove('is-composing');
    compose.classList.remove('is-checking', 'is-verdict', 'is-ok', 'is-no');
    compose.setAttribute('aria-hidden', 'true');
    if (compose.contains(document.activeElement)) document.activeElement.blur(); // keys go back to the Tracker
    if (onClose) onClose();
  }

  function setMsg(text, bad) {
    msg.textContent = text;
    msg.classList.toggle('is-bad', !!bad);
  }
  function count() { $('.wish-count').textContent = textIn.value.length + '/' + MAX_TEXT; }

  ctx.on(leave, 'click', start);
  ctx.on($('.wish-close'), 'click', () => { if (phase !== 'checking') close(); });
  ctx.on($('.wish-switch'), 'click', () => {
    ctx.events.emit('visitor:sign-in', { reason: 'Switch to your own name. Your wish goes on your mailbox.' });
  });
  ctx.on(textIn, 'input', () => { count(); if (msg.classList.contains('is-bad')) setMsg(''); });
  ctx.on(textIn, 'keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } // a wish is one line; Enter sends it
  });
  ctx.on(form, 'submit', e => { e.preventDefault(); submit(); });
  ctx.on(window, 'keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || !composing) return;
    e.preventDefault(); // Escape closes the composer, not the App
    if (phase !== 'checking') close();
  });

  function submit() {
    if (phase === 'checking') return;
    const text = textIn.value.replace(/\s+/g, ' ').trim();
    if (!text) { setMsg(refusal('empty'), true); textIn.focus(); return; }
    const city = places.cityFor(cityIn.value.trim());
    if (!city) {
      setMsg('That city isn\'t on the globe yet. Try a big city near you.', true);
      cityIn.focus();
      return;
    }
    cityIn.value = city.name;
    requestId = 'st' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    phase = 'checking';
    setMsg('');
    // the city's middle; the house itself is chosen from the wish id, inside that city (same as the Globe)
    ctx.events.emit('foyer:wish', { requestId, text, city: city.name + ', ' + city.country, lat: city.lat, lon: city.lon });
  }

  function setBar(key, pct, label) {
    const fill = compose.querySelector('[data-b="' + key + '"]');
    const val = compose.querySelector('[data-b="' + key + '-v"]');
    if (val) val.textContent = label;
    if (fill) fill.style.width = Math.max(4, Math.min(100, Math.round(pct))) + '%';
  }

  ctx.on(goBtn, 'click', () => {
    const w = pendingWish;
    pendingWish = null;
    close();
    phase = 'idle';
    if (w && onPlant) onPlant(w);
  });

  ctx.events.on('foyer:wish-status', s => {
    if (!s || s.requestId !== requestId) return;
    if (s.phase === 'checking') {
      pendingWish = null;
      compose.classList.remove('is-verdict', 'is-ok', 'is-no');
      compose.classList.add('is-checking');
      $('.wish-check-text').textContent = (s.model || 'The AI') + ' is checking your message for inappropriate content...';
      sendBtn.disabled = true;
      return;
    }
    sendBtn.disabled = false;
    const ok = s.phase === 'done';
    phase = ok ? 'done' : 'idle';
    if (!ok && !compose.classList.contains('is-checking')) {
      sound.notes([220, 330], 0.05, 0.32);
      setMsg(refusal(s.code, s.reason), true);
      textIn.focus({ preventScroll: true });
      return;
    }
    compose.classList.add('is-verdict', ok ? 'is-ok' : 'is-no');
    $('.wish-stamp-medal').innerHTML = ok ? medal(s.tier || 'bronze') : '';
    $('.wish-stamp-word').textContent = ok ? 'Ready for Santa!' : 'Try wording it differently';
    const rc = s.receipt || null;
    $('.wish-stamp-sub').textContent = ok
      ? tierName(s.tier) + ' wish · checked by ' + (s.model || 'Santa\'s helper')
      : refusal(s.code, s.reason);

    const safetyPct = rc && typeof rc.pAllow === 'number' ? Math.round(rc.pAllow * 100) : (ok ? 99 : 18);
    setBar('safety', safetyPct, safetyPct + '%');
    let qualPct = s.tier === 'gold' ? 96 : s.tier === 'silver' ? 68 : 40;
    if (rc && typeof rc.qualityScore === 'number') qualPct = Math.round(Math.max(0, Math.min(1, rc.qualityScore / 2)) * 100);
    setBar('quality', ok ? qualPct : 12, ok ? tierName(s.tier) + ' · ' + qualPct + '%' : 'Needs a rewrite');
    const ms = typeof s.latencyMs === 'number' ? s.latencyMs : 1;
    const speedPct = Math.max(18, Math.min(100, Math.round(100 - (ms / 1800) * 80)));
    setBar('speed', speedPct, ms < 15 ? 'Instant' : (ms < 500 ? fmt(ms) + ' ms · Fast' : fmt(ms) + ' ms'));

    const footBits = ['Checked by ' + (s.model || 'Elf Guard')];
    if (shieldData && shieldData.screened) {
      footBits.push(fmt(shieldData.screened) + ' wishes checked today');
      if (shieldData.blocked) footBits.push(fmt(shieldData.blocked) + ' naughty ones caught');
    }
    $('.wish-report-foot').textContent = footBits.join(' · ');

    stopVerdict();
    if (ok) {
      pendingWish = s.wish || null;
      sound.notes(s.tier === 'gold' ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99], 0.045, 0.8);
      if (typeof s.remainingEdits === 'number') {
        $('.wish-edits').textContent = s.remainingEdits + (s.remainingEdits === 1 ? ' change' : ' changes') + ' left';
      }
    } else {
      pendingWish = null;
      sound.notes([220, 330], 0.05, 0.32);
      stopVerdict = ctx.timeout(() => {
        compose.classList.remove('is-checking', 'is-verdict', 'is-no');
        setMsg(refusal(s.code, s.reason), true);
        textIn.focus({ preventScroll: true });
      }, 2400);
    }
  });

  ctx.cleanup(() => { root.classList.remove('is-composing'); });

  return {
    start,
    isOpen: () => composing,
    debug: () => ({ composing, phase, visitor })
  };
}
