/*
 * core/guide.js: the hands-off guide (issue #110). Core-owned. Classic script, loaded after core/guide-copy.js.
 *
 * Nobody stands next to the laptop when a judge tries the desk, so the desk and every App quietly explain themselves.
 * Hands-off, atmospheric, never pushy: nothing here ever dims the desk, locks the screen or blocks a click.
 *
 *   Desk      a one-time welcome line at the bottom that fades on its own; a small "?" (the Workshop Guide: every App
 *             with a Visited tick and a one-click jump, plus the quick keys) and "Rate" in the bottom-right corner;
 *             and a floating preview card when the pointer rests on anything you can use (picking.js reports hovers).
 *   Apps      the first time an App is opened a small card slides into the bottom-left corner: what it is, two or three
 *             things to try, a Got it. It leaves by itself when the visitor starts using the App (after a short grace
 *             beat so the opening click doesn't kill it) or after about ten seconds. A "?" pill and a "Rate" pill sit
 *             beside Core's Put down control to bring it back or rate that App. All of it hangs off the App's stage, so
 *             closing the App removes it, and Apps need no code at all.
 *   Guestbook Overall stars + a heart, a stars-and-heart row for every App, a one-line note, and a GitHub star link.
 *             Everything is saved on this laptop at once, so it always feels alive offline; if a hosted endpoint is
 *             configured the same answers are sent to it, only when the visitor presses something (never on load).
 *
 * The endpoint: set ENDPOINT below, or open the desk once with ?guestbook=https://your.endpoint (remembered on this
 * laptop; ?guestbook=off forgets it). Each answer is POSTed as a small text/plain JSON body with navigator.sendBeacon
 * (a "simple" request: no preflight, works from a file:// page, nothing to wait for). Shapes:
 *   { v:1, kind:'rating', target:'overall'|'<app id>', stars:0-5, liked:bool, visitor, at }
 *   { v:1, kind:'note', name, text, from:'desk'|'<app id>', visitor, at }
 *
 * Automated browsers (the check) skip the unprompted bits (welcome, auto tutorials, nudge); ?guide=1 forces them.
 * Mounted by desk3d.js on the 3D desk only. Uses only DOM it creates itself; it makes no sound and no network calls.
 */
(function () {
  'use strict';

  /* Paste a hosted endpoint here to collect ratings and notes from every visitor (https only). Empty: local only. */
  var ENDPOINT = '';

  var KEY = 'noel:guide:v1';
  var NAME_MAX = 20;
  var NOTE_MAX = 140;
  var NOTES_KEEP = 40;
  var NOTES_SHOW = 6;
  var WHISPER = { wait: 900, hold: 9500 };      // ms after the opening (and the sign-in door); how long it stays
  var TUTORIAL = { grace: 1400, hold: 11000, held: 16000 }; // ms: before a click can dismiss; auto; after "?" reopened it
  var NUDGE = { wait: 1500, hold: 20000 };
  var SEND_SOON = 900;                          // ms a rating waits for the next tap before it is sent
  var TIP_WAIT = 140;                           // ms the pointer rests before a preview card appears

  var COPY = NOEL.guideCopy;
  var params = new URLSearchParams(location.search);
  var auto = !navigator.webdriver || params.get('guide') === '1';

  /* ---------------------------------------------------------------- saved on this laptop */

  function fresh() {
    return { visited: {}, tuts: {}, welcomed: false, nudged: false, ratings: {}, notes: [], name: '', endpoint: null };
  }
  function read() {
    var d = fresh();
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && typeof raw === 'object') {
        Object.keys(d).forEach(function (k) {
          var ok = raw[k] !== undefined && (k === 'endpoint' ? typeof raw[k] === 'string' : typeof raw[k] === typeof d[k]);
          if (ok) d[k] = raw[k];
        });
      }
    } catch (e) { /* unreadable: start fresh */ }
    if (!Array.isArray(d.notes)) d.notes = [];
    return d;
  }
  var data = read();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode: it still works this visit */ }
  }

  /* ---------------------------------------------------------------- the hosted endpoint (optional) */

  var given = params.get('guestbook');
  if (given === 'off') { data.endpoint = null; save(); }
  else if (given && /^https:\/\//i.test(given)) { data.endpoint = given; save(); }
  function endpoint() { return ENDPOINT || data.endpoint || ''; }

  function visitor() { var v = NOEL.state.get('visitor.name'); return typeof v === 'string' ? v : ''; }

  /* True when the answer was handed to the browser to send (it can't tell us more than that). */
  function send(body) {
    var url = endpoint();
    if (!url || !navigator.sendBeacon) return false;
    try {
      body.v = 1;
      body.visitor = visitor();
      body.at = Date.now();
      return navigator.sendBeacon(url, new Blob([JSON.stringify(body)], { type: 'text/plain;charset=UTF-8' }));
    } catch (e) { return false; }
  }

  /* ---------------------------------------------------------------- tiny helpers */

  var ICON = {
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.7 5.6 6 .8-4.4 4.2 1.1 6L12 17.1 6.6 20l1.1-6L3.3 9.8l6-.8z"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-7.6-10.2A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7.6 2.4c0 5.6-7.6 10.2-7.6 10.2z"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.6"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5h13a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 3.5V16h-1A1.5 1.5 0 0 1 4 14.5v-8A1.5 1.5 0 0 1 5.5 5z"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3.5a5.5 5.5 0 0 0-3.2 10c.7.5 1.2 1.4 1.2 2.2V16h4v-.3c0-.8.5-1.7 1.2-2.2A5.5 5.5 0 0 0 12 3.5z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg>'
  };

  function h(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }
  function text(tag, cls, s) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    n.textContent = s;
    return n;
  }
  function isTyping() {
    var el = document.activeElement;
    return !!el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable);
  }
  function overlayOpen() {
    return NOEL.fullscreen.isOpen() || !!(NOEL.desk3d.inspect && NOEL.desk3d.inspect.current()) ||
      !!(NOEL.desk3d.search && NOEL.desk3d.search.isOpen());
  }
  function gateUp() { return !!document.querySelector('.visitor-sheet'); }
  function slotOf(id) { return NOEL.slots().filter(function (s) { return s.id === id; })[0] || null; }
  function appSlots() {
    return NOEL.slots().filter(function (s) { return s.kind === 'app' && COPY.apps[s.id] && s.status !== 'planned'; });
  }
  function ago(t) {
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
  }
  function visitedCount() { return Object.keys(data.visited).length; }

  /* ---------------------------------------------------------------- ratings */

  var syncers = []; // live widgets (stars + hearts) that repaint when a rating changes
  var sendTimers = {};

  function rating(target) {
    var r = data.ratings[target];
    return { stars: r && r.stars || 0, liked: !!(r && r.liked) };
  }
  function setRating(target, patch) {
    var r = rating(target);
    if (patch.stars !== undefined) r.stars = patch.stars;
    if (patch.liked !== undefined) r.liked = patch.liked;
    data.ratings[target] = r;
    save();
    syncers.slice().forEach(function (fn) { fn(); });
    clearTimeout(sendTimers[target]);
    sendTimers[target] = setTimeout(function () {
      var now = rating(target);
      send({ kind: 'rating', target: target, stars: now.stars, liked: now.liked });
    }, SEND_SOON);
  }

  /* A row of five stars for `target`. Tapping the star you already gave takes it back. */
  function starRow(target, label, small) {
    var row = h('div', 'guide-stars' + (small ? ' is-small' : ''));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    var buttons = [];
    for (var i = 1; i <= 5; i++) {
      var b = h('button', 'guide-star', ICON.star);
      b.type = 'button';
      b.setAttribute('aria-label', i + (i === 1 ? ' star' : ' stars'));
      b.addEventListener('click', (function (n) {
        return function () { setRating(target, { stars: rating(target).stars === n ? 0 : n }); };
      })(i));
      row.appendChild(b);
      buttons.push(b);
    }
    function sync() {
      var n = rating(target).stars;
      buttons.forEach(function (b, k) {
        b.classList.toggle('is-on', k < n);
        b.setAttribute('aria-pressed', String(k + 1 === n));
      });
    }
    syncers.push(sync);
    sync();
    return row;
  }

  function heartButton(target, label, small) {
    var b = h('button', 'guide-heart' + (small ? ' is-small' : ''), ICON.heart);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.addEventListener('click', function () { setRating(target, { liked: !rating(target).liked }); });
    function sync() {
      var on = rating(target).liked;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    syncers.push(sync);
    sync();
    return b;
  }

  function dropSyncers(from) { syncers.length = from; } // widgets built after `from` are being thrown away

  /* ---------------------------------------------------------------- the desk's corner: "?" and "Rate" */

  var deskEl = null;
  var dock = null;
  var helpBtn = null;
  var rateBtn = null;

  function buildDock() {
    dock = h('div', 'guide-dock');
    rateBtn = h('button', 'guide-dock__btn guide-dock__rate', ICON.star + '<span>Rate</span>');
    rateBtn.type = 'button';
    rateBtn.setAttribute('aria-haspopup', 'dialog');
    rateBtn.setAttribute('aria-label', 'Rate Santa’s Desk and leave a note');
    rateBtn.addEventListener('click', function () { openGuestbook(); });
    helpBtn = h('button', 'guide-dock__btn guide-dock__help', '<span aria-hidden="true">?</span>');
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-haspopup', 'dialog');
    helpBtn.setAttribute('aria-expanded', 'false');
    helpBtn.setAttribute('aria-label', 'Workshop guide: what to try on the desk');
    helpBtn.addEventListener('click', function () { if (panel) closePanel(); else openPanel(); });
    dock.appendChild(rateBtn);
    dock.appendChild(helpBtn);
    deskEl.appendChild(dock);
  }

  /* ---------------------------------------------------------------- the welcome line */

  var whisper = null;
  var whisperOff = null;

  function showWhisper() {
    if (whisper || data.welcomed || overlayOpen() || panel || book) return;
    whisper = h('p', 'guide-whisper', COPY.whisper);
    whisper.setAttribute('role', 'status');
    deskEl.appendChild(whisper);
    requestAnimationFrame(function () { if (whisper) whisper.classList.add('is-in'); });
    var timer = setTimeout(hideWhisper, WHISPER.hold);
    function away(e) {
      if (e && e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift')) return;
      hideWhisper();
    }
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', away, true);
    whisperOff = function () {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', away, true);
    };
  }

  function hideWhisper() {
    if (!whisper) return;
    var gone = whisper;
    whisper = null;
    if (whisperOff) whisperOff();
    whisperOff = null;
    data.welcomed = true;
    save();
    gone.classList.remove('is-in');
    setTimeout(function () { gone.remove(); }, 700);
  }

  /* Waits until the opening is over and the sign-in door (if any) is out of the way. */
  function scheduleWelcome() {
    if (!auto || data.welcomed) return;
    var tries = 0;
    (function wait() {
      if (data.welcomed || whisper) return;
      if (gateUp() || overlayOpen() || ++tries > 400) {
        if (tries <= 400) setTimeout(wait, 500);
        return;
      }
      setTimeout(showWhisper, WHISPER.wait);
    })();
  }

  /* ---------------------------------------------------------------- hover preview cards */

  var tip = null;
  var tipTimer = 0;
  var tipRaf = 0;
  var tipTarget = null;
  var tipKey = null;

  function tipContent(key) {
    var box = h('div', 'guide-tip__inner');
    var title;
    var hook;
    var cue;
    var id = null;
    if (key.indexOf('piece:') === 0) {
      var p = COPY.pieces[key.slice(6)];
      if (!p) return null;
      title = p.title; hook = p.hook; cue = p.cue;
    } else {
      var slot = slotOf(key);
      var c = COPY.apps[key];
      if (!slot || !c) return null;
      id = key;
      title = slot.title;
      hook = c.hook || slot.blurb || '';
      cue = c.cue || (slot.kind === 'app' ? 'Click to pick up' : 'Click to inspect');
    }
    var head = h('p', 'guide-tip__head');
    head.appendChild(text('span', 'guide-tip__title', title));
    if (id && data.visited[id]) head.appendChild(h('span', 'guide-tip__seen', ICON.check + 'Visited'));
    box.appendChild(head);
    if (id && rating(id).stars) {
      var stars = h('p', 'guide-tip__stars');
      stars.setAttribute('aria-label', 'You rated it ' + rating(id).stars + ' of 5');
      for (var i = 1; i <= 5; i++) stars.appendChild(h('span', i <= rating(id).stars ? 'is-on' : '', ICON.star));
      box.appendChild(stars);
    }
    box.appendChild(text('p', 'guide-tip__hook', hook));
    box.appendChild(h('p', 'guide-tip__cue', '<span></span>' + ICON.arrow)).firstChild.textContent = cue;
    return box;
  }

  function onHover(key, target) {
    clearTimeout(tipTimer);
    if (!key) return hideTip();
    if (tip && tipKey !== key) tip.classList.remove('is-in'); // moving between things: the old card fades while the next waits
    if (NOEL.desk3d.phone && NOEL.desk3d.phone.is()) return;
    tipTimer = setTimeout(function () { showTip(key, target); }, TIP_WAIT);
  }

  function showTip(key, target) {
    if (overlayOpen() || panel || book || gateUp() || (NOEL.desk3d.treats && NOEL.desk3d.treats.busy && NOEL.desk3d.treats.busy())) return;
    var content = tipContent(key);
    if (!content || !NOEL.desk3d.screenRect) return;
    if (!tip) {
      tip = h('div', 'guide-tip');
      tip.setAttribute('role', 'tooltip');
      deskEl.appendChild(tip);
    }
    tip.textContent = '';
    tip.appendChild(content);
    tipKey = key;
    tipTarget = target;
    tip.classList.remove('is-in');
    place();
    cancelAnimationFrame(tipRaf);
    tipRaf = requestAnimationFrame(function follow() {
      if (!tipTarget) return;
      place();
      tipRaf = requestAnimationFrame(follow);
    });
    requestAnimationFrame(function () { if (tip && tipTarget) tip.classList.add('is-in'); });
  }

  /* The card rides above the thing (or under it when there is no room), so it never covers what you are looking at. */
  function place() {
    if (!tip || !tipTarget) return;
    var r = NOEL.desk3d.screenRect(tipTarget);
    if (!r) { tip.classList.remove('is-in'); return; }
    var w = tip.offsetWidth;
    var hgt = tip.offsetHeight;
    var gap = 14;
    var vw = document.documentElement.clientWidth;
    var vh = document.documentElement.clientHeight;
    var x = (r.left + r.right) / 2 - w / 2;
    var y = r.top - hgt - gap;
    var below = y < 8;
    if (below) y = r.bottom + gap;
    x = Math.max(8, Math.min(vw - w - 8, x));
    y = Math.max(8, Math.min(vh - hgt - 8, y));
    tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    tip.classList.toggle('is-below', below);
  }

  function hideTip() {
    clearTimeout(tipTimer);
    cancelAnimationFrame(tipRaf);
    tipTarget = null;
    tipKey = null;
    if (tip) tip.classList.remove('is-in');
  }

  /* ---------------------------------------------------------------- the Workshop Guide (the "?" panel) */

  var panel = null;
  var panelFrom = 0;

  function openPanel() {
    if (panel || overlayOpen()) return;
    hideWhisper();
    hideTip();
    hideNudge();
    panelFrom = syncers.length;
    panel = h('section', 'guide-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Workshop guide');
    var slots = appSlots();
    var seen = slots.filter(function (s) { return data.visited[s.id]; }).length;

    var head = h('header', 'guide-panel__head');
    var heading = h('div');
    heading.appendChild(text('h2', 'guide-panel__title', 'Workshop guide'));
    heading.appendChild(text('p', 'guide-panel__lede', 'Hover to preview, click to pick up. ' + seen + ' of ' + slots.length + ' visited.'));
    head.appendChild(heading);
    var x = h('button', 'guide-x', ICON.close);
    x.type = 'button';
    x.setAttribute('aria-label', 'Close the guide');
    x.addEventListener('click', closePanel);
    head.appendChild(x);
    panel.appendChild(head);

    var list = h('ul', 'guide-apps');
    slots.forEach(function (s) {
      var row = h('li', 'guide-apps__row' + (data.visited[s.id] ? ' is-seen' : ''));
      row.appendChild(h('span', 'guide-apps__tick', data.visited[s.id] ? ICON.check : ''));
      var words = h('span', 'guide-apps__words');
      var line = text('b', '', s.title);
      var r = rating(s.id);
      if (r.stars) line.appendChild(text('i', 'guide-apps__rated', ' ' + r.stars + '/5'));
      words.appendChild(line);
      words.appendChild(text('span', '', COPY.apps[s.id].hook));
      row.appendChild(words);
      var go = text('button', 'guide-apps__go', data.visited[s.id] ? 'Open' : 'Try it');
      go.type = 'button';
      go.setAttribute('aria-label', (data.visited[s.id] ? 'Open ' : 'Try ') + s.title);
      go.addEventListener('click', function () {
        closePanel(true);
        if (NOEL.desk3d.pickUp) NOEL.desk3d.pickUp(s.id); else NOEL.open(s.id);
      });
      row.appendChild(go);
      list.appendChild(row);
    });
    panel.appendChild(list);

    var keys = h('div', 'guide-keys');
    COPY.keys.forEach(function (k) {
      var item = h('span', 'guide-keys__item', '<kbd></kbd><span></span>');
      keys.appendChild(item);
      item.firstChild.textContent = k.k;
      item.lastChild.textContent = k.d;
    });
    panel.appendChild(keys);

    var foot = h('footer', 'guide-panel__foot');
    var again = text('button', 'guide-link', 'Show the welcome again');
    again.type = 'button';
    again.addEventListener('click', function () {
      closePanel(true);
      data.welcomed = false;
      save();
      showWhisper();
    });
    var rate = h('button', 'guide-link guide-link--gold', ICON.star + '<span>Rate &amp; leave a note</span>');
    rate.type = 'button';
    rate.addEventListener('click', function () { closePanel(true); openGuestbook(); });
    foot.appendChild(again);
    foot.appendChild(rate);
    panel.appendChild(foot);

    deskEl.appendChild(panel);
    helpBtn.setAttribute('aria-expanded', 'true');
    helpBtn.classList.add('is-open');
    requestAnimationFrame(function () { if (panel) panel.classList.add('is-in'); });
    window.addEventListener('keydown', onPanelKey, true);
    window.addEventListener('pointerdown', onPanelOutside, true);
    var first = panel.querySelector('.guide-apps__go');
    if (first) first.focus({ preventScroll: true });
  }

  function onPanelKey(e) {
    if (e.key !== 'Escape' || !panel) return;
    e.preventDefault();
    e.stopPropagation();
    closePanel();
  }
  function onPanelOutside(e) {
    if (panel && !panel.contains(e.target) && !dock.contains(e.target)) closePanel(true);
  }

  function closePanel(keepFocus) {
    if (!panel) return;
    var gone = panel;
    panel = null;
    dropSyncers(panelFrom);
    window.removeEventListener('keydown', onPanelKey, true);
    window.removeEventListener('pointerdown', onPanelOutside, true);
    helpBtn.setAttribute('aria-expanded', 'false');
    helpBtn.classList.remove('is-open');
    gone.classList.remove('is-in');
    setTimeout(function () { gone.remove(); }, 240);
    if (keepFocus !== true) helpBtn.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------------- the Guestbook (Rate + note + GitHub star) */

  var book = null;
  var bookFrom = 0;
  var bookReturn = null;

  /* focusNote: jump straight to the note box (from an App's Rate pill). `from`: the App the visitor was in. */
  function openGuestbook(opts) {
    opts = opts || {};
    if (book) { if (opts.focusNote) book.querySelector('.guide-book__text').focus(); return; }
    hideWhisper();
    hideTip();
    hideNudge();
    if (panel) closePanel(true);
    bookReturn = document.activeElement;
    bookFrom = syncers.length;
    book = h('div', 'guide-book');
    book.setAttribute('role', 'dialog');
    book.setAttribute('aria-modal', 'true');
    book.setAttribute('aria-labelledby', 'guide-book-title');
    book.innerHTML = '<div class="guide-book__scrim"></div><div class="guide-book__card"></div>';
    var card = book.querySelector('.guide-book__card');

    var head = h('header', 'guide-book__head');
    var titles = h('div');
    titles.appendChild(text('p', 'guide-kicker', 'Guestbook'));
    var title = text('h2', 'guide-book__title', 'How was the desk?');
    title.id = 'guide-book-title';
    titles.appendChild(title);
    head.appendChild(titles);
    var x = h('button', 'guide-x', ICON.close);
    x.type = 'button';
    x.setAttribute('aria-label', 'Close the guestbook');
    x.addEventListener('click', closeGuestbook);
    head.appendChild(x);
    card.appendChild(head);

    var star = h('a', 'guide-github');
    star.href = COPY.github;
    star.target = '_blank';
    star.rel = 'noopener noreferrer';
    star.innerHTML = ICON.star + '<span><b>Star us on GitHub</b><i></i></span>' + ICON.arrow;
    star.querySelector('i').textContent = COPY.githubLine;
    card.appendChild(star);

    var overall = h('div', 'guide-overall');
    overall.appendChild(text('span', 'guide-overall__label', 'The whole workshop'));
    overall.appendChild(starRow('overall', 'Rate the whole workshop'));
    overall.appendChild(heartButton('overall', 'Like the whole workshop'));
    card.appendChild(overall);

    card.appendChild(text('p', 'guide-book__sub', 'Or rate each app'));
    var grid = h('ul', 'guide-grid');
    appSlots().forEach(function (s) {
      var li = h('li', 'guide-grid__row');
      li.appendChild(text('span', 'guide-grid__name', s.title));
      li.appendChild(starRow(s.id, 'Rate ' + s.title, true));
      li.appendChild(heartButton(s.id, 'Like ' + s.title, true));
      grid.appendChild(li);
    });
    card.appendChild(grid);

    card.appendChild(text('p', 'guide-book__sub', 'Leave a note'));
    var form = h('form', 'guide-form');
    form.noValidate = true;
    form.autocomplete = 'off';
    form.innerHTML =
      '<input class="guide-book__name" name="name" type="text" maxlength="' + NAME_MAX + '" placeholder="Your name (optional)" aria-label="Your name, optional">' +
      '<input class="guide-book__text" name="text" type="text" maxlength="' + NOTE_MAX + '" placeholder="One line is plenty" aria-label="Your note">' +
      '<button class="guide-send" type="submit">Send</button>' +
      '<p class="guide-form__status" role="status" aria-live="polite"></p>';
    var nameIn = form.querySelector('.guide-book__name');
    var textIn = form.querySelector('.guide-book__text');
    var status = form.querySelector('.guide-form__status');
    nameIn.value = data.name || visitor();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var line = textIn.value.replace(/\s+/g, ' ').trim();
      if (line.length < 2) { status.textContent = 'Write a few words first.'; status.className = 'guide-form__status is-bad'; textIn.focus(); return; }
      var who = nameIn.value.replace(/\s+/g, ' ').trim() || 'A visitor';
      var guard = NOEL.foyer && NOEL.foyer._guard;
      if (guard) {
        var verdict = guard(who, 'username');
        var verdictText = guard(line, 'note');
        if (verdict.verdict === 'ban' || verdictText.verdict === 'ban' || verdictText.reason === 'links' || verdictText.reason === 'numbers') {
          status.textContent = 'Let’s keep it kind and link-free. Try wording it another way.';
          status.className = 'guide-form__status is-bad';
          return;
        }
      }
      data.name = nameIn.value.replace(/\s+/g, ' ').trim();
      data.notes.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: who, text: line, at: Date.now() });
      data.notes.length = Math.min(data.notes.length, NOTES_KEEP);
      save();
      var sent = send({ kind: 'note', name: who, text: line, from: opts.from || 'desk' });
      textIn.value = '';
      status.textContent = sent ? 'Thank you. Saved here and sent to the guestbook.' : 'Thank you. Saved on this laptop.';
      status.className = 'guide-form__status is-good';
      drawNotes();
    });
    card.appendChild(form);

    var notes = h('ul', 'guide-notes');
    notes.setAttribute('aria-label', 'Notes from visitors');
    card.appendChild(notes);
    function drawNotes() {
      notes.textContent = '';
      data.notes.slice(0, NOTES_SHOW).forEach(function (n) {
        var li = h('li', 'guide-notes__item');
        var top = h('p', 'guide-notes__who');
        top.appendChild(text('b', '', n.name));
        top.appendChild(text('span', '', ago(n.at)));
        li.appendChild(top);
        li.appendChild(text('p', 'guide-notes__text', n.text));
        notes.appendChild(li);
      });
      notes.hidden = !data.notes.length;
    }
    drawNotes();

    card.appendChild(text('p', 'guide-book__foot', endpoint()
      ? 'Your answers are saved on this laptop and sent to our guestbook when you press them.'
      : 'Your answers are saved on this laptop.'));

    // Keys stay inside: the desk's shortcuts (M, /) and an App's hotkeys must not fire while someone types a note.
    book.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeGuestbook(); }
      else if (e.key === 'Tab') trapTab(e);
      e.stopPropagation();
    });
    book.querySelector('.guide-book__scrim').addEventListener('click', closeGuestbook);

    document.body.appendChild(book);
    requestAnimationFrame(function () { if (book) book.classList.add('is-in'); });
    (opts.focusNote ? textIn : x).focus({ preventScroll: true });
  }

  function trapTab(e) {
    var all = Array.prototype.slice.call(book.querySelectorAll('button, a[href], input')).filter(function (n) { return !n.disabled && n.offsetParent !== null; });
    if (!all.length) return;
    var first = all[0];
    var last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function closeGuestbook() {
    if (!book) return;
    var gone = book;
    book = null;
    dropSyncers(bookFrom);
    gone.classList.remove('is-in');
    setTimeout(function () { gone.remove(); }, 240);
    var back = bookReturn;
    bookReturn = null;
    if (back && document.contains(back) && back.focus) back.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------------- the one-time nudge */

  var nudge = null;
  var nudgeTimer = 0;

  function maybeNudge() {
    if (!auto || data.nudged || nudge || visitedCount() < 2) return;
    setTimeout(function () {
      if (data.nudged || nudge || overlayOpen() || panel || book || gateUp()) return;
      data.nudged = true;
      save();
      nudge = h('div', 'guide-nudge');
      nudge.setAttribute('role', 'status');
      nudge.appendChild(text('p', 'guide-nudge__text', COPY.nudge));
      var row = h('div', 'guide-nudge__row');
      var go = text('button', 'guide-nudge__go', 'Rate & leave a note');
      go.type = 'button';
      go.addEventListener('click', function () { hideNudge(); openGuestbook(); });
      var no = h('button', 'guide-x', ICON.close);
      no.type = 'button';
      no.setAttribute('aria-label', 'Dismiss');
      no.addEventListener('click', hideNudge);
      row.appendChild(go);
      row.appendChild(no);
      nudge.appendChild(row);
      deskEl.appendChild(nudge);
      requestAnimationFrame(function () { if (nudge) nudge.classList.add('is-in'); });
      nudgeTimer = setTimeout(hideNudge, NUDGE.hold);
    }, NUDGE.wait);
  }

  function hideNudge() {
    clearTimeout(nudgeTimer);
    if (!nudge) return;
    var gone = nudge;
    nudge = null;
    gone.classList.remove('is-in');
    setTimeout(function () { gone.remove(); }, 400);
  }

  /* ---------------------------------------------------------------- inside an App: the card, "?" and "Rate" */

  var inApp = null; // { id, stage, card, pills, pop, timers, off }

  function attachApp(id) {
    if (NOEL.host !== NOEL.fullscreen) return; // the classic desk's windows have no guide
    var slot = slotOf(id);
    var copy = COPY.apps[id];
    var stage = document.querySelector('.stage[data-app="' + id + '"]');
    if (!slot || !copy || !copy.tries || !stage) return;
    detachApp();
    inApp = { id: id, stage: stage, card: null, pills: null, pop: null, timers: [], off: [] };

    var pills = h('div', 'guide-pills');
    var help = h('button', 'guide-pill guide-pill--help', '<span aria-hidden="true">?</span><span class="guide-pill__label">How to use</span>');
    help.type = 'button';
    help.setAttribute('aria-label', 'How to use ' + slot.title);
    help.addEventListener('click', function () { if (inApp && inApp.card) hideCard(); else showCard(true); });
    var rate = h('button', 'guide-pill guide-pill--rate', ICON.star + '<span class="guide-pill__label">Rate</span>');
    rate.type = 'button';
    rate.setAttribute('aria-haspopup', 'dialog');
    rate.setAttribute('aria-label', 'Rate ' + slot.title);
    rate.addEventListener('click', function () { if (inApp && inApp.pop) closePop(); else openPop(); });
    pills.appendChild(help);
    pills.appendChild(rate);
    stage.appendChild(pills);
    inApp.pills = pills;

    if (auto && !data.tuts[id]) showCard(false);
  }

  function detachApp() {
    if (!inApp) return;
    hideCard(true);
    closePop(true);
    inApp.timers.forEach(clearTimeout);
    if (inApp.pills) inApp.pills.remove();
    inApp = null;
  }

  function showCard(manual) {
    var app = inApp;
    if (!app || app.card) return;
    var slot = slotOf(app.id);
    var copy = COPY.apps[app.id];
    data.tuts[app.id] = true;
    save();
    closePop(true);

    var card = h('aside', 'guide-card');
    card.setAttribute('role', 'note');
    card.setAttribute('aria-label', 'How to use ' + slot.title);
    card.appendChild(h('p', 'guide-kicker', ICON.bulb + '<span>How to use</span>'));
    card.appendChild(text('h2', 'guide-card__title', slot.title));
    card.appendChild(text('p', 'guide-card__what', copy.what));
    card.appendChild(text('p', 'guide-card__try', 'Try this'));
    var ul = h('ul', 'guide-card__list');
    copy.tries.forEach(function (t) { ul.appendChild(text('li', '', t)); });
    card.appendChild(ul);
    var foot = h('div', 'guide-card__foot');
    foot.appendChild(h('span', 'guide-card__esc', '<kbd>Esc</kbd> to put down'));
    var got = text('button', 'guide-card__got', 'Got it');
    got.type = 'button';
    got.addEventListener('click', function () { hideCard(); });
    foot.appendChild(got);
    card.appendChild(foot);
    app.stage.appendChild(card);
    app.card = card;
    requestAnimationFrame(function () { if (app.card === card) card.classList.add('is-in'); });
    if (app.pills) app.pills.querySelector('.guide-pill--help').classList.add('is-open');

    // It leaves by itself: the first real click or key inside the App (after a grace beat), or the clock.
    var armed = false;
    var armTimer = setTimeout(function () { armed = true; }, TUTORIAL.grace);
    var clock = setTimeout(function () { hideCard(); }, manual ? TUTORIAL.held : TUTORIAL.hold);
    function used(e) {
      if (!armed) return;
      if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'Shift' || e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey)) return;
      if (e.target && e.target.closest && e.target.closest('.guide-card, .guide-pills, .guide-book')) return;
      hideCard();
    }
    app.stage.addEventListener('pointerdown', used, true);
    window.addEventListener('keydown', used, true);
    app.off = [function () {
      clearTimeout(armTimer);
      clearTimeout(clock);
      app.stage.removeEventListener('pointerdown', used, true);
      window.removeEventListener('keydown', used, true);
    }];
  }

  function hideCard(instant) {
    var app = inApp;
    if (!app || !app.card) return;
    var card = app.card;
    app.card = null;
    app.off.forEach(function (fn) { fn(); });
    app.off = [];
    if (app.pills) app.pills.querySelector('.guide-pill--help').classList.remove('is-open');
    card.classList.remove('is-in');
    if (instant) card.remove(); else setTimeout(function () { card.remove(); }, 320);
  }

  /* The little rating popover under the Rate pill. */
  var popFrom = 0;

  function openPop() {
    var app = inApp;
    if (!app || app.pop) return;
    var slot = slotOf(app.id);
    hideCard();
    popFrom = syncers.length;
    var pop = h('div', 'guide-pop');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Rate ' + slot.title);
    pop.appendChild(text('p', 'guide-pop__title', 'Rate ' + slot.title));
    var row = h('div', 'guide-pop__row');
    row.appendChild(starRow(app.id, 'Rate ' + slot.title));
    row.appendChild(heartButton(app.id, 'Like ' + slot.title));
    pop.appendChild(row);
    var note = h('button', 'guide-link', ICON.note + '<span>Leave a note</span>');
    note.type = 'button';
    note.addEventListener('click', function () { var from = app.id; closePop(); openGuestbook({ focusNote: true, from: from }); });
    pop.appendChild(note);
    app.pills.appendChild(pop);
    app.pop = pop;
    app.pills.querySelector('.guide-pill--rate').classList.add('is-open');
    requestAnimationFrame(function () { if (app.pop === pop) pop.classList.add('is-in'); });

    function key(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // the stage keeps the App when Escape is handled (core/fullscreen.js)
      closePop();
    }
    function outside(e) { if (!pop.contains(e.target) && !app.pills.contains(e.target)) closePop(); }
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', outside, true);
    pop._off = function () {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', outside, true);
    };
    var firstStar = pop.querySelector('.guide-star');
    if (firstStar) firstStar.focus({ preventScroll: true });
  }

  function closePop(instant) {
    var app = inApp;
    if (!app || !app.pop) return;
    var pop = app.pop;
    app.pop = null;
    dropSyncers(popFrom);
    if (pop._off) pop._off();
    if (app.pills) app.pills.querySelector('.guide-pill--rate').classList.remove('is-open');
    pop.classList.remove('is-in');
    if (instant) pop.remove(); else setTimeout(function () { pop.remove(); }, 240);
  }

  /* ---------------------------------------------------------------- mount */

  function mount(el) {
    if (deskEl) return;
    deskEl = el;
    buildDock();

    NOEL.desk3d.hover.on(onHover);

    NOEL.events.on('app:opened', function (p) {
      data.visited[p.id] = true;
      save();
      hideWhisper();
      hideTip();
      hideNudge();
      attachApp(p.id);
    });
    NOEL.events.on('app:closed', function () {
      detachApp();
      maybeNudge();
    });

    // "?" opens the guide from the keyboard too, on the desk only and never while typing.
    window.addEventListener('keydown', function (e) {
      if (e.key !== '?' || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping() || overlayOpen() || book || gateUp()) return;
      e.preventDefault();
      if (panel) closePanel(); else openPanel();
    });

    NOEL.desk3d.opening.onDone(function () {
      dock.classList.add('is-in');
      scheduleWelcome();
    });
  }

  NOEL.guide = {
    mount: mount,
    visited: function (id) { return !!data.visited[id]; },
    rating: rating,
    notes: function () { return data.notes.slice(); },
    openGuide: openPanel,
    openGuestbook: openGuestbook,
    showWelcome: showWhisper,
    endpoint: endpoint
  };
})();
