/*
 * apps/candy-grams/stage.js
 * Stage Live layer for Candy Grams (lives on the stage-live branch).
 *
 * Dormant offline: the elf network keeps running until Core sends
 * stage:status { active: true }. Then the box empties and fills with the gym:
 *   stage:candy-user  -> a new unnamed star, coloured by grade
 *   stage:candy-gram  -> a ribbon from sender to receiver (anonymous ones from the wax seal)
 * Private note text never arrives here and is never drawn. Kill-Switch (active: false)
 * puts the elves back.
 *
 * With ?devcrowd=1 in the URL a small dev panel fakes 50-300 phones and previews
 * the phone screen (remote.js) in a phone frame.
 */
(function () {
  'use strict';

  var APP_ID = 'candy-grams';
  var GRADES = ['9', '10', '11', '12', 'Staff'];
  var LABELS = ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Staff'];

  function gradeIndex(grade) {
    var s = String(grade == null ? '' : grade).toLowerCase().replace(/^grade\s*/, '').trim();
    if (s === 'staff' || s === 'teacher') return 4;
    var i = GRADES.indexOf(s);
    return i >= 0 ? i : 4;
  }
  function str(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 24); }
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function mount(root, ctx, api) {
    var devcrowd = /[?&]devcrowd=1(&|$)/.test(window.location.search);
    var active = false;
    var users = {};          // userId -> { userId, username, avatar, grade }
    var rosterFns = [];

    function setActive(on) {
      if (on === active) return;
      active = on;
      if (on) {
        users = {};
        api.goLive(LABELS);
      } else {
        api.goOffline();
      }
      ctx.events.emit('stage:mode-hint', { appId: APP_ID, phase: on ? 'send' : 'idle' });
    }

    function addUser(u) {
      if (!u || !u.userId) return;
      if (!active) setActive(true);
      var id = str(u.userId, 64);
      if (users[id]) return;
      users[id] = {
        userId: id,
        username: str(u.username, 24) || 'someone',
        avatar: u.avatar || {},
        grade: u.grade != null ? String(u.grade) : ''
      };
      api.addPerson({
        id: id,
        name: users[id].username,
        group: gradeIndex(u.grade),
        shape: (u.avatar && u.avatar.shape) || null
      });
      rosterFns.slice().forEach(function (fn) { fn(); });
    }

    function onGram(p) {
      if (!p || !p.toUserId) return;
      if (!active) setActive(true);
      // Late joiners still get a star when a gram names them.
      if (!api.has(p.toUserId)) addUser({ userId: p.toUserId, username: p.toUsername, grade: p.toGrade, avatar: {} });
      var anon = !!p.anonymous || !p.fromUserId;
      if (!anon && !api.has(p.fromUserId)) addUser({ userId: p.fromUserId, username: p.fromUsername, grade: p.fromGrade, avatar: {} });
      api.gram({ fromId: anon ? null : p.fromUserId, toId: p.toUserId, anonymous: anon });
    }

    ctx.events.on('stage:status', function (s) { if (s) setActive(!!s.active); });
    ctx.events.on('stage:candy-user', addUser);
    ctx.events.on('stage:candy-gram', onGram);
    ctx.cleanup(function () { rosterFns.length = 0; });

    if (devcrowd) mountDevCrowd(root, ctx, {
      active: function () { return active; },
      users: function () { return users; },
      onRoster: function (fn) { rosterFns.push(fn); return function () { var i = rosterFns.indexOf(fn); if (i >= 0) rosterFns.splice(i, 1); }; }
    });
  }

  /* ------------------------------------------------- ?devcrowd=1 simulator */

  var ADJ = ['frosty', 'sleepy', 'turbo', 'tiny', 'cosmic', 'jolly', 'sneaky', 'polar', 'glitter', 'midnight', 'crunchy', 'cozy'];
  var NOUN = ['elf', 'moose', 'yeti', 'reindeer', 'penguin', 'gingerbread', 'snowball', 'otter', 'comet', 'walrus', 'puffin', 'mitten'];
  var SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hex', 'star'];
  var FAKE_NOTES = [
    'you carried our group project fr. thank you!!',
    'merry christmas to my favourite lab partner',
    'thanks for always saving me a seat at lunch',
    'you are genuinely the funniest person in math class',
    'happy holidays!! see you at practice in january',
    'you made grade 9 way less scary. thank you'
  ];

  function fakeUser(n) {
    var h = hash('cg' + n);
    var gi = n % 23 === 0 ? 4 : (h >>> 12) % 4;
    return {
      userId: 'dev-' + n,
      username: ADJ[h % ADJ.length] + '_' + NOUN[(h >>> 8) % NOUN.length] + (h % 3 ? '' : String(h % 97)),
      avatar: { shape: SHAPES[(h >>> 4) % SHAPES.length] },
      grade: GRADES[gi],
      clique: gi * 100 + ((h >>> 16) % 9)   // friend group inside the grade
    };
  }

  function loadOnce(id, make) {
    if (document.getElementById(id)) return null;
    var el = make();
    el.id = id;
    document.head.appendChild(el);
    return el;
  }

  function mountDevCrowd(root, ctx, host) {
    var next = 0;
    var made = [];            // fake users we created, with cliques
    var sentBy = {};
    var phoneUser = { userId: 'dev-you', username: 'you', avatar: { shape: 'star' }, grade: '11' };
    var panel = document.createElement('aside');
    panel.className = 'cgs-dev';
    panel.setAttribute('aria-label', 'Dev crowd simulator');
    panel.innerHTML =
      '<p class="cgs-dev-title">devcrowd</p>' +
      '<div class="cgs-dev-row">' +
        '<button type="button" data-act="stage">Stage on</button>' +
        '<button type="button" data-act="phone">Phone</button>' +
      '</div>' +
      '<div class="cgs-dev-row">' +
        '<button type="button" data-act="j60">+60 join</button>' +
        '<button type="button" data-act="j300">+300 join</button>' +
      '</div>' +
      '<div class="cgs-dev-row">' +
        '<button type="button" data-act="g60">60 grams</button>' +
        '<button type="button" data-act="g300">300 grams</button>' +
        '<button type="button" data-act="anon">20 anon</button>' +
      '</div>' +
      '<div class="cgs-dev-row">' +
        '<button type="button" data-act="me">Gram to you</button>' +
      '</div>';
    root.appendChild(panel);
    ctx.cleanup(function () { if (panel.parentNode) panel.parentNode.removeChild(panel); });

    var stageBtn = panel.querySelector('[data-act="stage"]');
    function sync() { stageBtn.textContent = host.active() ? 'Stage off' : 'Stage on'; }

    function burst(n, seconds, fire) {
      for (var i = 0; i < n; i++) {
        (function (k) { ctx.timeout(function () { fire(k); }, Math.random() * seconds * 1000); })(i);
      }
    }

    function status() { ctx.events.emit('stage:status', { active: true, connectedCount: made.length }); }

    function joins(n) {
      if (!host.active()) status();
      burst(n, 2.5, function () {
        var u = fakeUser(next++);
        made.push(u);
        ctx.events.emit('stage:candy-user', { userId: u.userId, username: u.username, avatar: u.avatar, grade: u.grade });
        if (made.length % 25 === 0) status();
      });
    }

    function pickFriend(from) {
      var r = Math.random(), pool;
      if (r < 0.7) pool = made.filter(function (u) { return u.clique === from.clique && u !== from; });
      else if (r < 0.85) pool = made.filter(function (u) { return u.grade === from.grade && u !== from; });
      else pool = made.filter(function (u) { return u !== from; });
      if (!pool.length) pool = made.filter(function (u) { return u !== from; });
      return pool[Math.floor(Math.random() * pool.length)];
    }

    function grams(n, anonShare) {
      if (made.length < 12) joins(60);
      ctx.timeout(function () {
        burst(n, n > 100 ? 14 : 6, function () {
          var open = made.filter(function (u) { return (sentBy[u.userId] || 0) < 3; });
          if (!open.length) return;
          var from = open[Math.floor(Math.random() * open.length)];
          var to = pickFriend(from);
          if (!to) return;
          sentBy[from.userId] = (sentBy[from.userId] || 0) + 1;
          var anon = Math.random() < anonShare;
          ctx.events.emit('stage:candy-gram', {
            id: 'g' + Math.random().toString(36).slice(2, 9),
            fromUserId: anon ? null : from.userId, fromUsername: anon ? null : from.username, fromGrade: anon ? undefined : from.grade,
            toUserId: to.userId, toUsername: to.username, toGrade: to.grade, anonymous: anon
          });
        });
      }, made.length < 12 ? 2800 : 0);
    }

    ctx.on(panel, 'click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'stage') ctx.events.emit('stage:status', { active: !host.active(), connectedCount: made.length });
      else if (act === 'j60') joins(60);
      else if (act === 'j300') joins(300);
      else if (act === 'g60') grams(60, 0.12);
      else if (act === 'g300') grams(300, 0.12);
      else if (act === 'anon') grams(20, 1);
      else if (act === 'me') giftToPhone();
      else if (act === 'phone') togglePhone();
      if (!host.active()) { made = []; sentBy = {}; }
      sync();
    });

    /* The phone preview: mounts remote.js in a phone frame, with a pretend Core. */
    var phone = null;
    var inboxFns = [];
    function giftToPhone() {
      if (!made.length) joins(20);
      ctx.timeout(function () {
        var anon = Math.random() < 0.4;
        var from = made[Math.floor(Math.random() * made.length)];
        if (!host.users()[phoneUser.userId]) ctx.events.emit('stage:candy-user', phoneUser);
        ctx.events.emit('stage:candy-gram', {
          id: 'g' + Math.random().toString(36).slice(2, 9),
          fromUserId: anon ? null : from.userId, fromUsername: anon ? null : from.username, fromGrade: anon ? undefined : from.grade,
          toUserId: phoneUser.userId, toUsername: phoneUser.username, toGrade: phoneUser.grade, anonymous: anon
        });
        // Core delivers the private text to the receiver's phone only.
        var card = {
          id: 'in' + Date.now(), anonymous: anon, fromUsername: anon ? null : from.username,
          fromAvatar: anon ? null : from.avatar, fromGrade: anon ? null : from.grade,
          text: FAKE_NOTES[Math.floor(Math.random() * FAKE_NOTES.length)], sentAt: Date.now()
        };
        inboxFns.slice().forEach(function (fn) { fn(card); });
      }, made.length ? 0 : 2800);
    }

    function togglePhone() {
      if (phone) { phone.dispose(); phone = null; return; }
      loadOnce('cgs-remote-css', function () {
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'apps/candy-grams/remote.css'; return l;
      });
      if (window.__NOEL_REMOTES && window.__NOEL_REMOTES[APP_ID]) { openPhone(); return; }
      var s = document.getElementById('cgs-remote-js');
      if (!s) {
        s = document.createElement('script');
        s.id = 'cgs-remote-js';
        s.src = 'apps/candy-grams/remote.js';
        document.head.appendChild(s);
      }
      ctx.on(s, 'load', function () { if (!phone) openPhone(); });
    }

    function openPhone() {
      var reg = window.__NOEL_REMOTES && window.__NOEL_REMOTES[APP_ID];
      if (!reg) return;
      if (!host.active()) ctx.events.emit('stage:status', { active: true, connectedCount: made.length });
      if (!made.length) joins(40);
      ctx.events.emit('stage:candy-user', phoneUser);
      var frame = document.createElement('div');
      frame.className = 'cgs-phone';
      frame.innerHTML = '<div class="cgs-phone-notch" aria-hidden="true"></div><div class="cgs-phone-screen"></div>';
      root.appendChild(frame);
      var subs = [];
      var rosterFns = [];
      var offRoster = host.onRoster(function () { rosterFns.slice().forEach(function (fn) { fn(); }); });
      var r = {
        appId: APP_ID,
        user: phoneUser,
        moderator: 'Gemini Flash',
        reducedMotion: !!ctx.env.reducedMotion,
        roster: function () {
          var u = host.users();
          return Object.keys(u).filter(function (id) { return id !== phoneUser.userId; }).map(function (id) { return u[id]; });
        },
        onRoster: function (fn) { rosterFns.push(fn); },
        onGram: function (fn) { inboxFns.push(fn); subs.push(function () { var i = inboxFns.indexOf(fn); if (i >= 0) inboxFns.splice(i, 1); }); },
        sent: 0,
        send: function (kind, payload) {
          return new Promise(function (resolve) {
            if (kind !== 'candy-gram' || !payload) return resolve({ ok: false, reason: 'Something went wrong.' });
            ctx.timeout(function () {
              if (/\b(stupid|dumb|hate|idiot|ugly|loser|shut up)\b/i.test(payload.text || '')) {
                resolve({ ok: false, reason: 'That one did not sound kind. Try another way to say it.' });
                return;
              }
              var to = host.users()[payload.toUserId];
              if (!to) return resolve({ ok: false, reason: 'They left the starfield.' });
              var anon = !!payload.anonymous;
              ctx.events.emit('stage:candy-gram', {
                id: 'g' + Math.random().toString(36).slice(2, 9),
                fromUserId: anon ? null : phoneUser.userId, fromUsername: anon ? null : phoneUser.username, fromGrade: anon ? undefined : phoneUser.grade,
                toUserId: to.userId, toUsername: to.username, toGrade: to.grade, anonymous: anon
              });
              resolve({ ok: true });
            }, 1700 + Math.random() * 900);
          });
        },
        on: function (t, ty, fn, o) { var off = ctx.on(t, ty, fn, o); subs.push(off); return off; },
        frame: function (fn) { var off = ctx.frame(fn); subs.push(off); return off; },
        timeout: function (fn, ms) { var off = ctx.timeout(fn, ms); subs.push(off); return off; },
        cleanup: function (fn) { subs.push(fn); }
      };
      reg.mount(frame.querySelector('.cgs-phone-screen'), r);
      phone = {
        dispose: function () {
          offRoster();
          subs.splice(0).reverse().forEach(function (fn) { try { fn(); } catch (e) { /* already gone */ } });
          if (frame.parentNode) frame.parentNode.removeChild(frame);
        }
      };
    }
    ctx.cleanup(function () { if (phone) { phone.dispose(); phone = null; } inboxFns.length = 0; });
  }

  window.__NOEL_CG_STAGE = { mount: mount };
})();
