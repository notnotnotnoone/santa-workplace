/*
 * apps/sled-grand-prix/devcrowd.js
 * The hidden crowd simulator, only with ?devcrowd=1 (app.js loads this file then, never otherwise).
 * It fakes up to 300 phones through the exact events real phones use (stage:sled-reins, stage:sled-action),
 * so they take the live path. Also: Stage on/off, Reveal, an FPS readout and a phone-screen preview.
 * Classic script; exposes window.__NOEL_SGP_DEVCROWD = { mount(root, ctx, host), createCrowd(opts) }.
 *
 * host (from app.js): { appId, isLive() -> bool, race() -> race | null, hint() -> { phase, payload },
 *                       onHint(fn(phase, payload)) -> off }
 */
(function () {
  'use strict';

  var GRADES = ['9', '10', '11', '12'];
  var ACTIONS = ['boost', 'sabotage', 'shield'];
  var UNEVEN = { '9': 150, '10': 30, '11': 60, '12': 60 }; // out of MAX_PHONES
  var MAX_PHONES = 300;
  var TICK_MS = 100;
  var SLICES = 10;          // each tick sends reins for a tenth of the phones, so every phone sends once a second
  var SPREAD = 0.12;        // each phone's own skill offset, +/-
  var NOISE = 0.05;         // wobble on every send, +/-
  var MASH_MAX = 0.15;      // mashers never score above this
  var LEAN = 0.7;           // a leaning grade picks its move 70% of the time, otherwise random
  var VOTE_FROM = 0.04;     // a phone votes at a random moment between 4% ...
  var VOTE_SPAN = 0.86;     // ... and 90% of each 5-second window
  var GAP = 12;             // panel margin from the edges, px

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  /* How n phones spread over the grades: even, or uneven (150 / 30 / 60 / 60 at 300). */
  function splitCounts(n, mode) {
    var out = {};
    if (mode === 'uneven') {
      var used = 0;
      var rest = [];
      GRADES.forEach(function (g) {
        var exact = n * UNEVEN[g] / MAX_PHONES;
        out[g] = Math.floor(exact);
        used += out[g];
        rest.push({ g: g, f: exact - out[g] });
      });
      rest.sort(function (a, b) { return b.f - a.f; });
      for (var i = 0; used < n; i++, used++) out[rest[i % rest.length].g] += 1;
    } else {
      GRADES.forEach(function (g, i) { out[g] = Math.floor(n / 4) + (i < n % 4 ? 1 : 0); });
    }
    return out;
  }

  /*
   * The fake crowd, with no DOM, so it runs under Node too.
   * createCrowd({ emit(name, payload), rng?, voteEvery? }) -> { setTotal, setSplit, setGrade, grade, counts,
   * total, split, tick(phase, lockIn), quiet }. Call tick every 100 ms while Stage is on.
   */
  function createCrowd(opts) {
    opts = opts || {};
    var emit = opts.emit;
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var every = opts.voteEvery || 5;
    var cfg = { total: 0, split: 'even', grades: {} };
    var byGrade = {};
    var flat = [];
    var slice = 0;
    var win = 0;          // which vote window the crowd is in
    var lastLockIn = null;

    GRADES.forEach(function (g) {
      cfg.grades[g] = { skill: 0.6, mashers: false, lean: 'random' };
      byGrade[g] = [];
    });

    function rebuild() {
      var want = splitCounts(cfg.total, cfg.split);
      var longest = 0;
      GRADES.forEach(function (g) {
        var list = byGrade[g];
        while (list.length < want[g]) {
          list.push({ userId: 'sim-' + g + '-' + list.length, grade: g, offset: (rng() * 2 - 1) * SPREAD, win: -1, at: 1, voted: true });
        }
        list.length = want[g];
        if (want[g] > longest) longest = want[g];
      });
      // Interleave the grades so every 100 ms slice carries some of each.
      flat = [];
      for (var i = 0; i < longest; i++) {
        for (var k = 0; k < GRADES.length; k++) {
          var p = byGrade[GRADES[k]][i];
          if (p) flat.push(p);
        }
      }
    }

    function rhythm(p) {
      var c = cfg.grades[p.grade];
      if (c.mashers) return round3(rng() * MASH_MAX);
      return round3(clamp01(c.skill + p.offset + (rng() * 2 - 1) * NOISE));
    }

    function pick(lean) {
      if (ACTIONS.indexOf(lean) !== -1 && rng() < LEAN) return lean;
      return ACTIONS[Math.floor(rng() * ACTIONS.length)];
    }

    /* phase: the app's hint phase. lockIn: seconds to the next vote lock (only read while racing). */
    function tick(phase, lockIn) {
      for (var i = slice; i < flat.length; i += SLICES) {
        var p = flat[i];
        emit('stage:sled-reins', { grade: p.grade, rhythm: rhythm(p), userId: p.userId });
      }
      slice = (slice + 1) % SLICES;

      if (phase !== 'racing' || typeof lockIn !== 'number' || !isFinite(lockIn)) { lastLockIn = null; return; }
      if (lastLockIn === null || lockIn > lastLockIn + 0.25) win += 1; // racing began, or a lock just happened
      lastLockIn = lockIn;
      var done = 1 - lockIn / every;
      for (var j = 0; j < flat.length; j++) {
        var q = flat[j];
        if (q.win !== win) { q.win = win; q.at = VOTE_FROM + rng() * VOTE_SPAN; q.voted = false; }
        if (!q.voted && done >= q.at) {
          q.voted = true;
          emit('stage:sled-action', { grade: q.grade, action: pick(cfg.grades[q.grade].lean), userId: q.userId });
        }
      }
    }

    return {
      setTotal: function (n) {
        cfg.total = Math.max(0, Math.min(MAX_PHONES, Math.round(Number(n) || 0)));
        rebuild();
      },
      setSplit: function (mode) {
        cfg.split = mode === 'uneven' ? 'uneven' : 'even';
        rebuild();
      },
      setGrade: function (g, patch) {
        var c = cfg.grades[g];
        if (!c || !patch) return;
        if (typeof patch.skill === 'number' && isFinite(patch.skill)) c.skill = clamp01(patch.skill);
        if (typeof patch.mashers === 'boolean') c.mashers = patch.mashers;
        if (typeof patch.lean === 'string') c.lean = patch.lean;
      },
      grade: function (g) {
        var c = cfg.grades[g];
        return { skill: c.skill, mashers: c.mashers, lean: c.lean };
      },
      counts: function () {
        var out = {};
        GRADES.forEach(function (g) { out[g] = byGrade[g].length; });
        return out;
      },
      total: function () { return flat.length; },
      split: function () { return cfg.split; },
      tick: tick,
      quiet: function () { slice = 0; lastLockIn = null; }
    };
  }

  /* ------------------------------------------------------------------ DOM helpers */

  function loadCss(id, href) {
    if (document.getElementById(id)) return;
    var l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  }

  /* h('button', { class: 'x', text: 'Hi', type: 'button' }, [children]) */
  function h(tag, props, kids) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'svg') el.innerHTML = v; // static inline icons only
        else el.setAttribute(k, v === true ? '' : String(v));
      });
    }
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function press(el, on) { el.setAttribute('aria-pressed', on ? 'true' : 'false'); }

  var CHEVRON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg>';
  var LEAN_OPTIONS = [['random', 'random'], ['boost', 'boost'], ['sabotage', 'sabo'], ['shield', 'shield']];

  /* ------------------------------------------------------------------ the panel */

  function mount(root, ctx, host) {
    host = host || {};
    var APP = host.appId || 'sled-grand-prix';
    var RACE = window.__NOEL_SGP_RACE || {};
    loadCss('sgd-devcrowd-css', 'apps/' + APP + '/devcrowd.css');

    var crowd = createCrowd({
      emit: function (name, payload) { ctx.events.emit(name, payload); },
      voteEvery: RACE.VOTE_EVERY || 5
    });
    crowd.setTotal(120);
    var stageOn = false;

    function hintNow() {
      var hn = typeof host.hint === 'function' ? host.hint() : null;
      return hn || { phase: null, payload: null };
    }
    function raceNow() { return typeof host.race === 'function' ? host.race() : null; }
    function lockInOf(hn) {
      var race = raceNow();
      if (race && race.phase === 'racing' && typeof race.nextLockIn === 'function') return race.nextLockIn();
      return hn.payload && typeof hn.payload.nextLockIn === 'number' ? hn.payload.nextLockIn : null;
    }

    /* ---- build */

    var dot = h('span', { class: 'sgd-dot', 'aria-hidden': 'true' });
    var fpsEl = h('span', { class: 'sgd-fps', text: '-- fps' });
    var foldBtn = h('button', { type: 'button', class: 'sgd-fold', 'aria-expanded': 'true', 'aria-label': 'Fold the simulator', svg: CHEVRON });
    var stageBtn = h('button', { type: 'button', class: 'sgd-btn sgd-stage', 'aria-pressed': 'false', text: 'Stage off' });
    var revealBtn = h('button', { type: 'button', class: 'sgd-btn', text: 'Reveal' });
    var pingBtn = h('button', { type: 'button', class: 'sgd-btn', title: 'Send one stage:sled-reins (sim-9-0), even with Stage off', text: 'Ping' });
    var statusEl = h('p', { class: 'sgd-status', 'aria-live': 'off', text: 'solo' });

    var totalIn = h('input', { type: 'range', min: 0, max: MAX_PHONES, step: 10, value: crowd.total(), 'aria-label': 'Fake phones' });
    var totalOut = h('output', { class: 'sgd-out', text: String(crowd.total()) });
    var evenBtn = h('button', { type: 'button', class: 'sgd-btn', 'aria-pressed': 'true', text: 'Even' });
    var unevenBtn = h('button', { type: 'button', class: 'sgd-btn', 'aria-pressed': 'false', title: 'Grades 9 / 10 / 11 / 12 get 150 / 30 / 60 / 60 of 300', text: '150/30/60/60' });

    var rows = {};
    var gradeEls = GRADES.map(function (g) {
      var c = crowd.grade(g);
      var row = {
        count: h('span', { class: 'sgd-count', text: '0' }),
        bar: h('i'),
        skill: h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: c.skill, 'aria-label': 'Grade ' + g + ' skill (mean rhythm)' }),
        skillOut: h('output', { class: 'sgd-out', text: c.skill.toFixed(2) }),
        mash: h('input', { type: 'checkbox', 'aria-label': 'Grade ' + g + ' mashers' }),
        lean: h('select', { 'aria-label': 'Grade ' + g + ' vote leaning' }, LEAN_OPTIONS.map(function (o) {
          return h('option', { value: o[0], selected: o[0] === c.lean, text: o[1] });
        }))
      };
      rows[g] = row;
      return h('div', { class: 'sgd-grade', 'data-g': g }, [
        h('div', { class: 'sgd-grade-top' }, [
          h('b', { class: 'sgd-tag', text: 'G' + g }),
          row.count,
          h('span', { class: 'sgd-meter', title: 'This grade\'s rhythm as the race sees it' }, [row.bar])
        ]),
        h('div', { class: 'sgd-grade-ctl' }, [
          row.skill,
          row.skillOut,
          h('label', { class: 'sgd-mash', title: 'Every phone in this grade mashes (rhythm 0.15 or less)' }, [row.mash, 'mash']),
          row.lean
        ])
      ]);
    });

    var phoneBtn = h('button', { type: 'button', class: 'sgd-btn', 'aria-pressed': 'false', text: 'Phone' });
    var phoneSel = h('select', {
      'aria-label': 'Phone preview grade',
      title: 'The preview phone\'s grade. "none" tests the phone\'s own grade picker. dev-you keeps its first grade until Stage is turned off and on.'
    }, [['none', 'no grade']].concat(GRADES.map(function (g) { return [g, 'Grade ' + g]; })).map(function (o) {
      return h('option', { value: o[0], text: o[1] });
    }));

    var body = h('div', { class: 'sgd-body' }, [
      h('div', { class: 'sgd-row' }, [stageBtn, revealBtn, pingBtn]),
      statusEl,
      h('div', { class: 'sgd-field' }, [h('span', { class: 'sgd-label', text: 'phones' }), totalIn, totalOut]),
      h('div', { class: 'sgd-row sgd-seg', role: 'group', 'aria-label': 'Split across grades' }, [evenBtn, unevenBtn]),
      h('div', { class: 'sgd-grades' }, gradeEls),
      h('div', { class: 'sgd-row' }, [phoneBtn, phoneSel])
    ]);
    var panel = h('aside', { class: 'sgd', 'aria-label': 'Dev crowd simulator' }, [
      h('div', { class: 'sgd-head' }, [dot, h('p', { class: 'sgd-title', text: 'devcrowd' }), fpsEl, foldBtn]),
      body
    ]);
    root.appendChild(panel);
    ctx.cleanup(function () { if (panel.parentNode) panel.parentNode.removeChild(panel); });

    /* ---- state -> panel */

    function render() {
      stageBtn.textContent = stageOn ? 'Stage on' : 'Stage off';
      press(stageBtn, stageOn);
      panel.classList.toggle('is-on', stageOn);
      totalOut.textContent = String(crowd.total());
      press(evenBtn, crowd.split() === 'even');
      press(unevenBtn, crowd.split() === 'uneven');
      var counts = crowd.counts();
      GRADES.forEach(function (g) { rows[g].count.textContent = counts[g] + ' ph'; });
      press(phoneBtn, !!phone);
    }

    function sendStatus() { ctx.events.emit('stage:status', { active: stageOn, connectedCount: crowd.total() }); }

    /* ---- controls */

    ctx.on(foldBtn, 'click', function () {
      var folded = panel.classList.toggle('is-folded');
      foldBtn.setAttribute('aria-expanded', folded ? 'false' : 'true');
      foldBtn.setAttribute('aria-label', folded ? 'Open the simulator' : 'Fold the simulator');
    });
    ctx.on(stageBtn, 'click', function () {
      stageOn = !stageOn;
      if (!stageOn) crowd.quiet();
      sendStatus();
      render();
    });
    ctx.on(revealBtn, 'click', function () { ctx.events.emit('stage:reveal', { appId: APP }); });
    ctx.on(pingBtn, 'click', function () { ctx.events.emit('stage:sled-reins', { grade: '9', rhythm: 0.5, userId: 'sim-9-0' }); });

    ctx.on(totalIn, 'input', function () { crowd.setTotal(totalIn.value); render(); });
    ctx.on(totalIn, 'change', function () { if (stageOn) sendStatus(); }); // Core re-sends status when the count changes
    function setSplit(mode) {
      if (crowd.split() === mode) return;
      crowd.setSplit(mode);
      render();
      if (stageOn) sendStatus();
    }
    ctx.on(evenBtn, 'click', function () { setSplit('even'); });
    ctx.on(unevenBtn, 'click', function () { setSplit('uneven'); });

    GRADES.forEach(function (g) {
      var row = rows[g];
      ctx.on(row.skill, 'input', function () {
        crowd.setGrade(g, { skill: Number(row.skill.value) });
        row.skillOut.textContent = crowd.grade(g).skill.toFixed(2);
      });
      ctx.on(row.mash, 'change', function () { crowd.setGrade(g, { mashers: !!row.mash.checked }); });
      ctx.on(row.lean, 'change', function () { crowd.setGrade(g, { lean: row.lean.value }); });
    });

    // Typing in the panel must not drive the race (arrows, 1/2/3). Escape still reaches Core's put-down.
    ctx.on(panel, 'keydown', function (e) { if (e.key !== 'Escape') e.stopPropagation(); });

    /* ---- the fake phones: one 100 ms beat, a tenth of the phones each */

    ctx.interval(function () {
      if (!stageOn) return;
      var hn = hintNow();
      crowd.tick(hn.phase, lockInOf(hn));
    }, TICK_MS);

    /* ---- FPS, live readouts, and keeping clear of the solo controls (4 times a second) */

    var fps = 0;
    var since = 0;
    var lift = -1;
    ctx.frame(function (dt) {
      if (dt > 0.0005) fps = fps ? fps + (1 / dt - fps) * Math.min(1, dt / 0.5) : 1 / dt;
      since += dt;
      if (since < 0.25) return;
      since = 0;
      fpsEl.textContent = Math.round(fps) + ' fps';
      readouts();
      dodge();
    });

    function readouts() {
      var hn = hintNow();
      var live = typeof host.isLive === 'function' && host.isLive();
      var bits = [live ? 'live' : 'solo', hn.phase || '-'];
      if (hn.phase === 'racing') {
        var li = lockInOf(hn);
        if (typeof li === 'number') bits.push(li.toFixed(1) + 's');
      }
      var heard = hn.payload && hn.payload.counts;
      if (live && heard) {
        var n = 0;
        GRADES.forEach(function (g) { n += heard[g] || 0; });
        bits.push(n + ' heard');
      }
      statusEl.textContent = bits.join(' · ');
      var race = raceNow();
      GRADES.forEach(function (g) {
        var s = race && race.sleds && race.sleds[g];
        var r = s && typeof s.rhythm === 'number' ? clamp01(s.rhythm) : 0;
        rows[g].bar.style.transform = 'scaleX(' + r.toFixed(3) + ')';
      });
    }

    // If the solo controls (bottom centre) reach under the panel, lift the panel above them.
    function dodge() {
      var up = 0;
      var solo = root.querySelector('.sgp-solo');
      if (solo) {
        var a = solo.getBoundingClientRect();
        var rr = root.getBoundingClientRect();
        if (a.width > 0 && a.height > 0 && root.offsetWidth) {
          var scale = rr.width / root.offsetWidth || 1;
          var panelLeft = rr.right - (GAP + panel.offsetWidth) * scale;
          if (a.right + GAP * scale > panelLeft) up = Math.ceil((rr.bottom - a.top) / scale) + GAP;
        }
      }
      if (up === lift) return;
      lift = up;
      panel.style.bottom = up ? up + 'px' : '';
      panel.style.maxHeight = up ? 'calc(100% - ' + (up + 84) + 'px)' : '';
    }

    /* ------------------------------------------------------------------ phone preview */

    var phone = null;

    function closePhone() {
      if (!phone) return;
      phone.dispose();
      phone = null;
    }

    function openPhone() {
      var reg = window.__NOEL_REMOTES && window.__NOEL_REMOTES[APP];
      if (!reg || typeof reg.mount !== 'function') {
        console.warn('[devcrowd] remote.js is not loaded, so there is no phone screen to preview');
        return;
      }
      loadCss('sgd-remote-css', 'apps/' + APP + '/remote.css');

      var screen = h('div', { class: 'sgd-phone-screen' });
      var frame = h('div', { class: 'sgd-phone', role: 'region', 'aria-label': 'Phone screen preview' }, [
        h('div', { class: 'sgd-phone-notch', 'aria-hidden': 'true' }),
        screen
      ]);
      root.appendChild(frame);

      var subs = [];
      var phaseFns = [];
      function keep(off) { subs.push(off); return off; }
      var user = { userId: 'dev-you', username: 'you', avatar: { shape: 'star' } };
      if (GRADES.indexOf(phoneSel.value) !== -1) user.grade = phoneSel.value;
      var first = hintNow();

      var r = {
        appId: APP,
        user: user,
        phase: first.phase,
        payload: first.payload,
        reducedMotion: !!(ctx.env && ctx.env.reducedMotion),
        onPhase: function (fn) {
          phaseFns.push(fn);
          return function () { var i = phaseFns.indexOf(fn); if (i >= 0) phaseFns.splice(i, 1); };
        },
        send: function (kind, payload) {
          payload = payload || {};
          var grade = payload.grade !== undefined ? payload.grade : user.grade;
          if (kind === 'sled-vote') {
            ctx.events.emit('stage:sled-action', { grade: grade, action: payload.action, userId: user.userId });
          } else if (kind === 'sled-reins') {
            ctx.events.emit('stage:sled-reins', { grade: grade, rhythm: payload.rhythm, userId: user.userId });
          }
        },
        on: function (target, type, fn, o) { return keep(ctx.on(target, type, fn, o)); },
        frame: function (fn) { return keep(ctx.frame(fn)); },
        timeout: function (fn, ms) { return keep(ctx.timeout(fn, ms)); },
        cleanup: function (fn) { subs.push(fn); }
      };

      var offHint = typeof host.onHint === 'function' ? host.onHint(function (phase, payload) {
        r.phase = phase;
        r.payload = payload;
        phaseFns.slice().forEach(function (fn) {
          try { fn(phase, payload); } catch (e) { console.error('[devcrowd] the phone screen threw on a hint', e); }
        });
      }) : function () {};

      phone = {
        dispose: function () {
          offHint();
          phaseFns.length = 0;
          subs.splice(0).reverse().forEach(function (fn) { try { fn(); } catch (e) { /* already gone */ } });
          if (frame.parentNode) frame.parentNode.removeChild(frame);
        }
      };
      reg.mount(screen, r);
    }

    ctx.on(phoneBtn, 'click', function () {
      if (phone) closePhone(); else openPhone();
      render();
    });
    ctx.on(phoneSel, 'change', function () {
      if (!phone) return;
      closePhone();
      openPhone();
      render();
    });
    ctx.cleanup(closePhone);

    render();
  }

  window.__NOEL_SGP_DEVCROWD = { mount: mount, createCrowd: createCrowd };
})();
