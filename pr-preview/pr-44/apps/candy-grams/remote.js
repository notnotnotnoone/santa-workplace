/*
 * apps/candy-grams/remote.js
 * Candy Grams phone screen (stage-live branch).
 *
 * Remote contract, the shape Core's phone shell hands to mount(el, r):
 *   r.user           { userId, username, avatar, grade }
 *   r.moderator      name of the model that checks notes, e.g. 'Gemini Flash'
 *   r.roster()       everyone else who joined: [{ userId, username, avatar, grade }]
 *   r.onRoster(fn)   called when someone joins
 *   r.send('candy-gram', { toUserId, text, anonymous })
 *                    returns a Promise of { ok: true } or { ok: false, reason }
 *                    once moderation has run. Core then fires stage:candy-gram
 *                    (without the text) for the big screen.
 *   r.onGram(fn)     a gram arrived for this phone:
 *                    { id, text, anonymous, fromUsername|null, fromAvatar|null, fromGrade|null, sentAt }
 *   r.on / r.frame / r.timeout / r.cleanup   tracked like ctx.*, removed on unmount
 *   r.reducedMotion  boolean
 * Needs apps/candy-grams/app.css (palette) and remote.css loaded.
 * Under ?devcrowd=1, stage.js previews this screen in a phone frame on the desk.
 */
(function () {
  'use strict';

  var MAX = 3;
  var MAX_CHARS = 140;
  var GRADES = ['9', '10', '11', '12', 'staff'];

  function gi(grade) {
    var s = String(grade == null ? '' : grade).toLowerCase().replace(/^grade\s*/, '').trim();
    var i = GRADES.indexOf(s);
    return i >= 0 ? i : 4;
  }
  function gradeLabel(grade) { var i = gi(grade); return i === 4 ? 'Staff' : 'Grade ' + GRADES[i]; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function avatar(av, grade) {
    var shapes = window.__NOEL_CG_SHAPES;
    var shape = (av && av.shape) || 'circle';
    return '<span class="cgr-av" style="--av: var(--cg-g' + gi(grade) + ')">' + (shapes ? shapes.svg(shape) : '') + '</span>';
  }

  var SEAL = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="var(--cg-wax)" d="M24 2.5c3 0 4.2 2.4 7 3.2 2.9.8 5.4-.6 7.4 1.4s.9 4.6 2 7.3c1 2.6 3.7 3.9 3.7 7.1 0 3.1-2.6 4.5-3.5 7.2-.9 2.8.4 5.4-1.6 7.5-2.1 2.1-4.8.8-7.5 1.9-2.7 1-4.1 3.9-7.5 3.9s-4.6-2.6-7.3-3.6c-2.7-1-5.4.4-7.5-1.7-2.1-2.1-.7-4.8-1.7-7.5C4.5 30.6 2 29.3 2 26c0-3.2 2.6-4.5 3.5-7.2.9-2.7-.4-5.3 1.6-7.4 2.1-2.1 4.7-.7 7.4-1.7C17.3 8.7 18.7 2.5 24 2.5Z"/><circle cx="24" cy="24.5" r="13.5" fill="none" stroke="var(--cg-wax-hi)" stroke-width="1.4"/><path fill="var(--cg-foil)" d="M24 14.6l2.6 6.1 6.6.5-5 4.3 1.6 6.4L24 28.4l-5.8 3.5 1.6-6.4-5-4.3 6.6-.5Z"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.6l1.7 4 4.3.3-3.3 2.8 1 4.2L8 10.6l-3.7 2.3 1-4.2L2 5.9l4.3-.3Z"/></svg>';
  var ICON_X = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>';
  var ICON_SEARCH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg>';

  function mount(el, r) {
    if (!el.closest('.app-candy-grams')) el.classList.add('app-candy-grams');
    var left = MAX;
    var picked = null;
    var inbox = [];
    var busy = false;

    var box = document.createElement('div');
    box.className = 'cgr';
    box.setAttribute('data-view', 'send');
    box.innerHTML =
      '<header class="cgr-top">' +
        '<span class="cgr-seal">' + SEAL + '</span>' +
        '<div><p class="cgr-kicker">Candy Grams</p><p class="cgr-left"></p></div>' +
      '</header>' +
      '<nav class="cgr-tabs" role="tablist">' +
        '<button type="button" role="tab" class="cgr-tab is-on" data-tab="send" aria-selected="true">Send</button>' +
        '<button type="button" role="tab" class="cgr-tab" data-tab="inbox" aria-selected="false">Inbox <span class="cgr-badge" hidden>0</span></button>' +
      '</nav>' +

      '<section class="cgr-view cgr-view--send">' +
        '<label class="cgr-label" for="cgr-find">Who is it for?</label>' +
        '<div class="cgr-to" hidden></div>' +
        '<div class="cgr-find">' + ICON_SEARCH +
          '<input id="cgr-find" class="cgr-search" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search names">' +
        '</div>' +
        '<ul class="cgr-list" role="listbox" aria-label="People in the starfield"></ul>' +
        '<label class="cgr-label" for="cgr-note">Your note</label>' +
        '<div class="cgr-notewrap">' +
          '<textarea id="cgr-note" class="cgr-note" rows="3" maxlength="' + MAX_CHARS + '" placeholder="Say something kind"></textarea>' +
          '<span class="cgr-chars">0 / ' + MAX_CHARS + '</span>' +
        '</div>' +
        '<label class="cgr-anon">' +
          '<input type="checkbox" class="cgr-anon-box">' +
          '<span class="cgr-switch" aria-hidden="true"></span>' +
          '<span><b>Send anonymously</b><br><small>Your name stays hidden. It flies out of Santa\'s star.</small></span>' +
        '</label>' +
        '<button type="button" class="cgr-go" disabled>' + ICON_SEND + '<span>Send Candy Gram</span></button>' +
      '</section>' +

      '<section class="cgr-view cgr-view--check" aria-live="polite">' +
        '<span class="cgr-check-seal">' + SEAL + '</span>' +
        '<p class="cgr-check-text"></p>' +
      '</section>' +

      '<section class="cgr-view cgr-view--done" aria-live="polite">' +
        '<span class="cgr-check-seal is-still">' + SEAL + '</span>' +
        '<p class="cgr-done-big"></p>' +
        '<p class="cgr-done-small"></p>' +
        '<button type="button" class="cgr-again">Write another</button>' +
      '</section>' +

      '<section class="cgr-view cgr-view--inbox">' +
        '<p class="cgr-empty">No Candy Grams yet. They show up here the moment someone sends you one.</p>' +
        '<ul class="cgr-inbox"></ul>' +
      '</section>' +

      '<div class="cgr-pop" hidden>' +
        '<article class="cgr-card">' +
          '<button type="button" class="cgr-card-x" aria-label="Close">' + ICON_X + '</button>' +
          '<span class="cgr-card-seal">' + SEAL + '</span>' +
          '<p class="cgr-card-to">A Candy Gram for</p>' +
          '<p class="cgr-card-name"></p>' +
          '<p class="cgr-card-note"></p>' +
          '<p class="cgr-card-from"></p>' +
          '<button type="button" class="cgr-save">Save as image</button>' +
        '</article>' +
      '</div>';
    el.appendChild(box);
    r.cleanup(function () { if (box.parentNode) box.parentNode.removeChild(box); });

    var $ = function (s) { return box.querySelector(s); };
    var listEl = $('.cgr-list');
    var search = $('.cgr-search');
    var toEl = $('.cgr-to');
    var findEl = $('.cgr-find');
    var note = $('.cgr-note');
    var chars = $('.cgr-chars');
    var anonBox = $('.cgr-anon-box');
    var go = $('.cgr-go');
    var badge = $('.cgr-badge');
    var pop = $('.cgr-pop');
    var openCard = null;

    function setView(v) { box.setAttribute('data-view', v); }
    function renderLeft() {
      $('.cgr-left').textContent = left > 0 ? left + ' of ' + MAX + ' left to send' : 'All 3 sent. Watch the big screen.';
    }
    function canSend() { return !busy && left > 0 && picked && note.value.trim().length > 0; }
    function syncGo() { go.disabled = !canSend(); }

    function renderList() {
      var q = search.value.trim().toLowerCase();
      var people = (r.roster ? r.roster() : []).filter(function (p) {
        return p.userId !== r.user.userId && (!q || String(p.username).toLowerCase().indexOf(q) >= 0);
      });
      people.sort(function (a, b) { return String(a.username).localeCompare(String(b.username)); });
      listEl.innerHTML = people.slice(0, 60).map(function (p) {
        return '<li><button type="button" class="cgr-person" role="option" data-id="' + esc(p.userId) + '">' +
          avatar(p.avatar, p.grade) + '<span class="cgr-pname">' + esc(p.username) + '</span>' +
          '<span class="cgr-pgrade">' + esc(gradeLabel(p.grade)) + '</span></button></li>';
      }).join('') || '<li class="cgr-none">' + (q ? 'Nobody by that name yet.' : 'Waiting for people to join…') + '</li>';
    }
    function pick(p) {
      picked = p;
      if (p) {
        toEl.innerHTML = avatar(p.avatar, p.grade) + '<span class="cgr-pname">' + esc(p.username) + '</span>' +
          '<span class="cgr-pgrade">' + esc(gradeLabel(p.grade)) + '</span>' +
          '<button type="button" class="cgr-change">Change</button>';
      }
      toEl.hidden = !p;
      findEl.hidden = !!p;
      listEl.hidden = !!p;
      syncGo();
    }

    r.on(search, 'input', renderList);
    r.on(listEl, 'click', function (e) {
      var b = e.target.closest('.cgr-person');
      if (!b) return;
      var id = b.getAttribute('data-id');
      var p = (r.roster ? r.roster() : []).filter(function (x) { return String(x.userId) === id; })[0];
      if (p) { pick(p); note.focus(); }
    });
    r.on(toEl, 'click', function (e) {
      if (e.target.closest('.cgr-change')) { pick(null); search.value = ''; renderList(); }
    });
    r.on(note, 'input', function () {
      chars.textContent = note.value.length + ' / ' + MAX_CHARS;
      syncGo();
    });
    if (r.onRoster) r.onRoster(function () { if (!picked) renderList(); });

    r.on(go, 'click', function () {
      if (!canSend()) return;
      busy = true;
      var who = picked;
      var anon = anonBox.checked;
      $('.cgr-check-text').textContent = (r.moderator || 'Our AI') + ' is checking your message for inappropriate content...';
      setView('check');
      var p;
      try { p = r.send('candy-gram', { toUserId: who.userId, text: note.value.trim().slice(0, MAX_CHARS), anonymous: anon }); } catch (err) { p = null; }
      Promise.resolve(p).then(function (res) {
        busy = false;
        res = res || { ok: false, reason: 'Could not reach the North Pole. Try again.' };
        if (res.ok) {
          left = Math.max(0, left - 1);
          renderLeft();
          box.classList.remove('is-bad');
          $('.cgr-done-big').textContent = 'Sent to ' + who.username;
          $('.cgr-done-small').textContent = anon ? 'It flew out of Santa\'s star. Nobody knows it was you.' : 'Watch the big screen. Your stars just got tied together.';
          $('.cgr-again').textContent = left > 0 ? 'Write another' : 'Done';
          note.value = '';
          chars.textContent = '0 / ' + MAX_CHARS;
          anonBox.checked = false;
          pick(null);
          search.value = '';
          renderList();
        } else {
          box.classList.add('is-bad');
          $('.cgr-done-big').textContent = 'Not sent';
          $('.cgr-done-small').textContent = res.reason || 'Try saying it another way.';
          $('.cgr-again').textContent = 'Edit my note';
        }
        setView('done');
      });
    });
    r.on($('.cgr-again'), 'click', function () {
      box.classList.remove('is-bad');
      setView('send');
      syncGo();
    });

    // Tabs
    r.on($('.cgr-tabs'), 'click', function (e) {
      var b = e.target.closest('.cgr-tab');
      if (!b || busy) return;
      var tab = b.getAttribute('data-tab');
      box.querySelectorAll('.cgr-tab').forEach(function (t) {
        var on = t === b;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', String(on));
      });
      setView(tab === 'inbox' ? 'inbox' : 'send');
      if (tab === 'inbox') { badge.hidden = true; badge.textContent = '0'; }
    });

    // Inbox and keepsake cards
    function renderInbox() {
      $('.cgr-empty').hidden = inbox.length > 0;
      $('.cgr-inbox').innerHTML = inbox.map(function (c, i) {
        return '<li><button type="button" class="cgr-gram" data-i="' + i + '">' +
          '<span class="cgr-gram-seal">' + SEAL + '</span>' +
          '<span><b>' + (c.anonymous ? 'A secret admirer' : esc(c.fromUsername)) + '</b><br><small>' + esc(String(c.text).slice(0, 38)) + (c.text.length > 38 ? '…' : '') + '</small></span>' +
          '</button></li>';
      }).join('');
    }
    function showCard(c) {
      openCard = c;
      $('.cgr-card-name').textContent = r.user.username;
      $('.cgr-card-note').textContent = c.text;
      $('.cgr-card-from').textContent = c.anonymous ? 'from a secret admirer' : 'from ' + c.fromUsername;
      pop.hidden = false;
      if (!r.reducedMotion) { pop.classList.remove('is-in'); void pop.offsetWidth; }
      pop.classList.add('is-in');
    }
    r.on($('.cgr-inbox'), 'click', function (e) {
      var b = e.target.closest('.cgr-gram');
      if (b) showCard(inbox[Number(b.getAttribute('data-i'))]);
    });
    r.on($('.cgr-card-x'), 'click', function () { pop.hidden = true; openCard = null; });
    r.on(pop, 'click', function (e) { if (e.target === pop) { pop.hidden = true; openCard = null; } });
    r.on($('.cgr-save'), 'click', function () { if (openCard) saveImage(openCard); });

    if (r.onGram) r.onGram(function (c) {
      if (!c || !c.text) return;
      inbox.unshift(c);
      renderInbox();
      if (box.getAttribute('data-view') !== 'inbox') { badge.hidden = false; badge.textContent = String(Number(badge.textContent || 0) + 1); }
      if (!busy) showCard(c);
      if (navigator.vibrate) { try { navigator.vibrate([12, 60, 12]); } catch (err) { /* no buzz */ } }
    });

    function saveImage(c) {
      var css = getComputedStyle(box);
      var col = function (n) { return css.getPropertyValue(n).trim(); };
      var W = 1080, H = 1350;
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var g = cv.getContext('2d');
      g.fillStyle = col('--cg-lining');
      g.fillRect(0, 0, W, H);
      // the card
      var x = 90, y = 150, w = W - 180, h = H - 300;
      g.save();
      g.translate(W / 2, H / 2);
      g.rotate(-0.015);
      g.translate(-W / 2, -H / 2);
      g.fillStyle = col('--cg-paper');
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, h, 24); else g.rect(x, y, w, h);
      g.fill();
      g.strokeStyle = col('--cg-paper-faint');
      g.globalAlpha = 0.18;
      for (var ly = y + 300; ly < y + h - 160; ly += 64) { g.beginPath(); g.moveTo(x + 60, ly); g.lineTo(x + w - 60, ly); g.stroke(); }
      g.globalAlpha = 1;
      g.fillStyle = col('--cg-paper-faint');
      g.font = '600 28px ' + (css.getPropertyValue('--font-body') || 'sans-serif');
      g.fillText('A CANDY GRAM FOR', x + 70, y + 120);
      g.fillStyle = col('--cg-paper-ink');
      g.font = '500 84px Caveat, Georgia, serif';
      g.fillText(r.user.username, x + 70, y + 210);
      g.font = '500 58px Caveat, Georgia, serif';
      var words = String(c.text).split(/\s+/), line = '', ty = y + 340;
      words.forEach(function (wd) {
        var test = line ? line + ' ' + wd : wd;
        if (g.measureText(test).width > w - 140 && line) { g.fillText(line, x + 70, ty); ty += 64; line = wd; }
        else line = test;
      });
      if (line) g.fillText(line, x + 70, ty);
      g.fillStyle = col('--cg-paper-faint');
      g.font = '500 52px Caveat, Georgia, serif';
      g.textAlign = 'right';
      g.fillText(c.anonymous ? 'from a secret admirer' : 'from ' + c.fromUsername, x + w - 70, y + h - 90);
      // wax seal
      g.textAlign = 'left';
      var sx = x + w - 150, sy = y - 40;
      g.fillStyle = col('--cg-wax');
      g.beginPath(); g.arc(sx + 60, sy + 60, 62, 0, Math.PI * 2); g.fill();
      g.strokeStyle = col('--cg-wax-hi'); g.lineWidth = 3;
      g.beginPath(); g.arc(sx + 60, sy + 60, 42, 0, Math.PI * 2); g.stroke();
      g.fillStyle = col('--cg-foil');
      g.beginPath();
      for (var k = 0; k < 10; k++) {
        var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 12 : 28;
        g.lineTo(sx + 60 + Math.cos(a) * rr, sy + 60 + Math.sin(a) * rr);
      }
      g.closePath(); g.fill();
      g.restore();
      g.fillStyle = col('--cg-ink-faint');
      g.font = '500 26px ' + (css.getPropertyValue('--font-body') || 'sans-serif');
      g.textAlign = 'center';
      g.fillText('Candy Grams · Santa\'s Workplace', W / 2, H - 60);

      cv.toBlob(function (blob) {
        if (!blob) return;
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'candy-gram.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        r.timeout(function () { URL.revokeObjectURL(url); }, 4000);
      }, 'image/png');
    }

    renderLeft();
    renderList();
    renderInbox();
    pick(null);
  }

  window.__NOEL_REMOTES = window.__NOEL_REMOTES || {};
  window.__NOEL_REMOTES['candy-grams'] = { mount: mount };
})();
