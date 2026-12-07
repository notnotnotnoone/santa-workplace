/*
 * apps/sled-grand-prix/app.js
 * Grade Sled Grand Prix: four sleds, one per grade (9-12). Nobody steers. Each grade drives its sled
 * together: a vote every 5 seconds (Boost / Sabotage / Shield) and the reindeer reins pulled in rhythm.
 *
 * Solo (no phones): you are the whole grade; keys 1/2/3 vote, Left/Right pull the reins; the computer
 * runs the other three grades. Live (assembly, stage-live): Core's stage:* events drive all four grades;
 * the presenter's Reveal key starts a race and, after the podium, returns to the lobby.
 *
 * Files: race.js (rules, no drawing), world.js (three.js), sound.js, remote.js (phone screen + the
 * rhythm scorer reused here), devcrowd.js (?devcrowd=1 only). Spec: docs/superpowers/specs/2026-12-06-sled-grand-prix-design.md
 */
(function () {
  'use strict';

  var APP_ID = 'sled-grand-prix';
  var BASE = 'apps/sled-grand-prix/';
  var GRADES = ['9', '10', '11', '12'];
  var PALETTE = {
    sky: '--sgp-sky', snow: '--sgp-snow', bank: '--sgp-bank', pine: '--sgp-pine', pineDark: '--sgp-pine-dark',
    trunk: '--sgp-trunk', aurora: '--sgp-aurora', aurora2: '--sgp-aurora-2', gold: '--sgp-gold', wood: '--sgp-wood',
    woodDark: '--sgp-wood-dark', brass: '--sgp-brass', santa: '--sgp-santa', skin: '--sgp-skin', ink: '--sgp-ink',
    g9: '--sgp-g9', g10: '--sgp-g10', g11: '--sgp-g11', g12: '--sgp-g12'
  };
  var ACTIONS = ['boost', 'sabotage', 'shield'];
  var NAME = { boost: 'Boost', sabotage: 'Sabotage', shield: 'Shield' };
  var ICON = {
    boost: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.6z"/></svg>',
    sabotage: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="14.5" cy="12" r="7"/><path d="M1.5 8.5h5M.5 12h5M2 15.5h4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 19.5a10 10 0 0 1 20 0z"/><path d="M1 21.5h22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  var SOUND_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>' +
    '<path class="sgp-on" d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/><path class="sgp-off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

  var loading = {};
  function loadScript(src) {
    if (loading[src]) return loading[src];
    loading[src] = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return loading[src];
  }
  function ordinal(n) { return ['1st', '2nd', '3rd', '4th'][n - 1] || ''; }
  function gradeTag(g) { return '<b data-grade="' + g + '">Grade ' + g + '</b>'; }
  function gateHTML(g, tag, extra) {
    return '<' + tag + ' class="sgp-gate" data-grade="' + g + '"' + (tag === 'button' ? ' type="button"' : '') + '>' +
      '<small>GRADE</small><strong>' + g + '</strong><span>' + extra + '</span></' + tag + '>';
  }

  var MARKUP =
    '<div class="sgp-stage"></div>' +
    '<div class="sgp-lanes" hidden></div>' +
    '<div class="sgp-flashes" aria-hidden="true"></div>' +
    '<header class="sgp-hud" hidden>' +
      '<ol class="sgp-standings" aria-label="Standings">' +
        GRADES.map(function (g) {
          return '<li class="sgp-standing" data-grade="' + g + '"><span class="sgp-place">1</span>' +
            '<span class="sgp-grade-name">Grade ' + g + '</span><span class="sgp-meter"><i></i></span></li>';
        }).join('') +
      '</ol>' +
      '<div class="sgp-clock" hidden><svg viewBox="0 0 40 40"><circle class="sgp-ring-bg" cx="20" cy="20" r="17" pathLength="100"/>' +
        '<circle class="sgp-ring" cx="20" cy="20" r="17" pathLength="100"/></svg>' +
        '<span class="sgp-clock-num">5</span><span class="sgp-clock-label">next move</span></div>' +
    '</header>' +
    '<button type="button" class="sgp-sound" aria-pressed="false" aria-label="Mute sound">' + SOUND_ICON + '</button>' +
    '<div class="sgp-callout" aria-live="polite"></div>' +
    '<div class="sgp-countdown" hidden></div>' +
    '<div class="sgp-solo" hidden>' +
      '<div class="sgp-votes">' + ACTIONS.map(function (a, i) {
        return '<button type="button" class="sgp-vote" data-act="' + a + '">' + ICON[a] + NAME[a] +
          ' <span class="sgp-key">' + (i + 1) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="sgp-reins">' +
        '<button type="button" class="sgp-key sgp-rein" data-side="L" aria-label="Pull left rein">&larr;</button>' +
        '<span class="sgp-beat" aria-hidden="true"></span>' +
        '<button type="button" class="sgp-key sgp-rein" data-side="R" aria-label="Pull right rein">&rarr;</button>' +
        '<span class="sgp-reins-label">Reins on the beat · <span class="sgp-streak">streak x0</span></span>' +
      '</div>' +
    '</div>' +
    '<div class="sgp-overlay sgp-start">' +
      '<div class="sgp-card">' +
        '<h1 class="sgp-title">Grade Sled Grand Prix</h1>' +
        '<p class="sgp-sub">Pick your grade. You drive the whole sled: vote on a move every 5 seconds, ' +
          'and pull the reins with <span class="sgp-key">&larr;</span> <span class="sgp-key">&rarr;</span> on the beat.</p>' +
        '<div class="sgp-gates">' + GRADES.map(function (g) { return gateHTML(g, 'button', 'Race'); }).join('') + '</div>' +
        '<p class="sgp-hint">At the assembly, every grade drives its own sled together from their phones.</p>' +
      '</div>' +
    '</div>' +
    '<div class="sgp-overlay sgp-lobby" hidden>' +
      '<div class="sgp-card">' +
        '<h1 class="sgp-title">Grade Sled Grand Prix</h1>' +
        '<p class="sgp-sub">Join on your phone and pick your grade. Vote together, pull the reins together.</p>' +
        '<div class="sgp-gates">' + GRADES.map(function (g) { return gateHTML(g, 'div', '<em class="sgp-count">0</em> phones'); }).join('') + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="sgp-overlay sgp-podium" hidden>' +
      '<div class="sgp-card">' +
        '<h2 class="sgp-title sgp-winner"></h2>' +
        '<ol class="sgp-podium-list"></ol>' +
        '<div class="sgp-actions">' +
          '<button type="button" class="sgp-btn is-primary sgp-again">Race Again</button>' +
          '<button type="button" class="sgp-btn sgp-switch">Switch Grade</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  /*
   * Put-down safety. Core's ctx.cleanup callbacks do not run today (core/noel.js guards them with `alive`,
   * which dispose() clears first), so this app keeps its own list and runs it from unmount(), which core
   * calls after dispose(). Each callback is still handed to ctx.cleanup too and runs at most once, so
   * nothing changes when core is fixed.
   */
  var mountedDowns = null;
  function withOwnCleanup(ctx, downs) {
    var c = Object.create(ctx);
    Object.defineProperty(c, 'cleanup', {
      value: function (fn) {
        var done = false;
        var once = function () { if (!done) { done = true; fn(); } };
        downs.push(once);
        ctx.cleanup(once);
      }
    });
    return c;
  }

  NOEL.registerApp({
    id: APP_ID,
    mount: function (root, coreCtx) {
      var devcrowd = /[?&]devcrowd=1(&|$)/.test(window.location.search);
      var downs = mountedDowns = [];
      var ctx = withOwnCleanup(coreCtx, downs);
      root.innerHTML = MARKUP;
      var alive = true;
      ctx.cleanup(function () { alive = false; });

      // Listen for Stage Mode from the first moment (Core may send it right as the app opens, before the
      // files below finish loading); boot() takes over once it is ready.
      var stage = { seen: false, active: false, apply: null };
      ctx.events.on('stage:status', function (p) {
        if (!p) return;
        stage.seen = true;
        stage.active = !!p.active;
        if (stage.apply) stage.apply(stage.active);
      });

      var files = ['race.js', 'world.js', 'sound.js', 'remote.js'];
      if (devcrowd) files.push('devcrowd.js');
      Promise.all(files.map(function (f) { return loadScript(BASE + f); })).then(function () {
        if (alive && window.__NOEL_SGP_RACE && window.__NOEL_SGP_SOUND) boot(root, ctx, devcrowd, stage);
      });
    },
    unmount: function () {
      var downs = mountedDowns;
      mountedDowns = null;
      if (!downs) return;
      var firstError = null;
      downs.splice(0).reverse().forEach(function (fn) {
        try { fn(); } catch (e) { if (!firstError) firstError = e; }
      });
      if (firstError) throw firstError;
    }
  });

  function boot(root, ctx, devcrowd, stage) {
    var $ = function (s) { return root.querySelector(s); };
    var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var R = window.__NOEL_SGP_RACE;
    var remote = window.__NOEL_REMOTES && window.__NOEL_REMOTES[APP_ID];
    var sound = window.__NOEL_SGP_SOUND.createSound(ctx);
    var reduced = !!(ctx.env && ctx.env.reducedMotion);

    /* ---------- World (or the plain-lanes fallback without WebGL) ---------- */
    var palette = {};
    Object.keys(PALETTE).forEach(function (k) { palette[k] = ctx.token(PALETTE[k]); });
    var world = window.__NOEL_SGP_WORLD ? window.__NOEL_SGP_WORLD.createWorld($('.sgp-stage'), { palette: palette, reducedMotion: reduced }) : null;
    var lanes = {};
    if (world) {
      world.resize(root.clientWidth, root.clientHeight);
      ctx.cleanup(function () { world.dispose(); world = null; });
    } else {
      var lanesEl = $('.sgp-lanes');
      lanesEl.hidden = false;
      lanesEl.innerHTML = GRADES.map(function (g) { return '<div class="sgp-lane" data-grade="' + g + '"><b>Grade ' + g + '</b></div>'; }).join('');
      GRADES.forEach(function (g) { lanes[g] = lanesEl.querySelector('[data-grade="' + g + '"] b'); });
    }
    ctx.onResize(function (s) { if (world) world.resize(s.width, s.height); });

    /* ---------- State ---------- */
    var live = false;
    var race = R.createRace({ mode: 'solo' });
    var playerGrade = null;
    var rhythm = null;
    var lastPhase = race.phase;
    var countdownAt = 0;
    var shownCount = 0;
    var goT = 0;
    var beatAcc = 0;
    var beatN = 0;
    var beatT = 0;
    var myVote = null;
    var pulledT = { L: 0, R: 0 };
    var callQ = [];
    var callT = 0;
    var callGap = 0;
    var flashes = {};
    var hint = { phase: null, payload: null };
    var hintFns = [];

    var el = {
      hud: $('.sgp-hud'), clock: $('.sgp-clock'), clockNum: $('.sgp-clock-num'), ring: $('.sgp-ring'),
      callout: $('.sgp-callout'), countdown: $('.sgp-countdown'), solo: $('.sgp-solo'), beat: $('.sgp-beat'),
      streak: $('.sgp-streak'), start: $('.sgp-start'), lobby: $('.sgp-lobby'), podium: $('.sgp-podium'),
      winner: $('.sgp-winner'), podiumList: $('.sgp-podium-list'), actions: $('.sgp-actions'),
      flashes: $('.sgp-flashes'), sound: $('.sgp-sound')
    };
    var standing = {}, meter = {}, place = {}, count = {};
    GRADES.forEach(function (g) {
      standing[g] = $('.sgp-standing[data-grade="' + g + '"]');
      meter[g] = standing[g].querySelector('.sgp-meter i');
      place[g] = standing[g].querySelector('.sgp-place');
      count[g] = $('.sgp-lobby [data-grade="' + g + '"] .sgp-count');
      var f = document.createElement('div');
      f.className = 'sgp-flash';
      f.setAttribute('data-grade', g);
      f.innerHTML = ACTIONS.map(function (a) {
        return '<span class="sgp-flash-row" data-act="' + a + '">' + ICON[a] + '<i><u></u></i><em>0</em></span>';
      }).join('');
      el.flashes.appendChild(f);
      flashes[g] = { el: f, t: 0 };
    });

    /* ---------- Screens ---------- */
    function show(name) {
      el.start.hidden = name !== 'start';
      el.lobby.hidden = name !== 'lobby';
      el.podium.hidden = name !== 'podium';
    }

    function setRacingUI(on) {
      el.hud.hidden = !on;
      el.clock.hidden = !on;
      el.solo.hidden = !(on && !live && playerGrade);
      GRADES.forEach(function (g) { standing[g].classList.toggle('is-you', g === playerGrade); });
    }

    function clearTransient() {
      callQ = []; callT = 0; callGap = 0;
      el.callout.classList.remove('is-on');
      el.countdown.hidden = true;
      GRADES.forEach(function (g) { flashes[g].t = 0; flashes[g].el.classList.remove('is-on'); });
      myVote = null;
      markVotes();
    }

    function startRace() {
      race.start();
      countdownAt = race.time;
      shownCount = 0;
      beatAcc = 0;
      beatN = 0;
      show(null);
      clearTransient();
      setRacingUI(true);
    }

    function pickGrade(g) {
      playerGrade = g;
      race = R.createRace({ mode: 'solo', playerGrade: g });
      rhythm = remote && remote.createRhythm ? remote.createRhythm({ bpm: R.BPM }) : null;
      lastPhase = race.phase;
      startRace();
    }

    function toStart() {
      playerGrade = null;
      rhythm = null;
      race = R.createRace({ mode: 'solo' });
      lastPhase = race.phase;
      clearTransient();
      setRacingUI(false);
      show('start');
    }

    function setLive(on) {
      if (on === live) return;
      live = on;
      root.setAttribute('data-mode', on ? 'live' : 'solo');
      if (on) {
        playerGrade = null;
        rhythm = null;
        race = R.createRace({ mode: 'live' });
        lastPhase = race.phase;
        clearTransient();
        setRacingUI(false);
        show('lobby');
        emitHint();
      } else {
        hint = { phase: null, payload: null };
        toStart();
      }
    }

    function showPodium() {
      var order = race.standings();
      var w = race.winner();
      el.winner.innerHTML = gradeTag(w) + ' wins!';
      el.podiumList.innerHTML = order.map(function (g, i) {
        return '<li data-grade="' + g + '"><em>' + ordinal(i + 1) + '</em>Grade ' + g + (g === playerGrade ? ' (you)' : '') + '</li>';
      }).join('');
      el.actions.hidden = live;
      setRacingUI(false);
      el.hud.hidden = false;
      show('podium');
    }

    function onPhase() {
      var p = race.phase;
      if (p === 'racing') {
        goT = 0.7;
        el.countdown.hidden = false;
        el.countdown.innerHTML = '<span>GO!</span>';
        sound.go();
      } else if (p === 'finished') {
        showPodium();
      } else if (p === 'lobby' && live) {
        clearTransient();
        setRacingUI(false);
        show('lobby');
      }
      if (live) emitHint();
    }

    /* ---------- Live: hints to phones, and the devcrowd host ---------- */
    function emitHint() {
      if (!live) return;
      var payload = race.hintPayload();
      hint = { phase: race.phase, payload: payload };
      ctx.events.emit('stage:mode-hint', { appId: APP_ID, phase: race.phase, payload: payload });
      hintFns.slice().forEach(function (fn) { fn(race.phase, payload); });
    }
    ctx.interval(function () { if (live && race.phase !== 'finished') emitHint(); }, 1000);

    ctx.events.on('stage:reveal', function (p) {
      if (!p || p.appId !== APP_ID || !live) return;
      if (race.phase === 'lobby') startRace();
      else if (race.phase === 'finished') race.reset();
    });
    // A phone message only counts while live. It switches to live by itself only when no Stage status has
    // arrived since the app opened (opened mid-show); once Stage Mode is turned off, it stays off.
    function fromPhone(p) {
      if (!p || R.GRADES.indexOf(p.grade) === -1 || typeof p.userId !== 'string' || !p.userId) return false;
      if (!live && !stage.seen) setLive(true);
      return live;
    }
    ctx.events.on('stage:sled-reins', function (p) {
      if (fromPhone(p)) race.reins(p.userId, p.grade, p.rhythm);
    });
    ctx.events.on('stage:sled-action', function (p) {
      if (fromPhone(p)) race.vote(p.userId, p.grade, p.action);
    });

    /* ---------- Solo input ---------- */
    function markVotes() {
      $$('.sgp-vote').forEach(function (b) { b.classList.toggle('is-picked', b.getAttribute('data-act') === myVote); });
    }
    function castVote(action) {
      if (live || !playerGrade || race.phase !== 'racing') return;
      if (race.vote('you', playerGrade, action)) { myVote = action; markVotes(); }
    }
    function pull(side) {
      if (live || !rhythm || (race.phase !== 'racing' && race.phase !== 'countdown')) return;
      rhythm.pull(side, race.time);
      pulledT[side] = 0.09;
    }
    $$('.sgp-vote').forEach(function (b) {
      ctx.on(b, 'click', function () { castVote(b.getAttribute('data-act')); });
    });
    $$('.sgp-rein').forEach(function (b) {
      ctx.on(b, 'pointerdown', function (e) { e.preventDefault(); pull(b.getAttribute('data-side')); });
    });
    $$('.sgp-start .sgp-gate').forEach(function (b) {
      ctx.on(b, 'click', function () { pickGrade(b.getAttribute('data-grade')); });
    });
    ctx.on($('.sgp-again'), 'click', function () { if (playerGrade) pickGrade(playerGrade); });
    ctx.on($('.sgp-switch'), 'click', toStart);
    ctx.on(el.sound, 'click', function () {
      sound.setMuted(!sound.isMuted());
      el.sound.setAttribute('aria-pressed', String(sound.isMuted()));
      el.sound.setAttribute('aria-label', sound.isMuted() ? 'Unmute sound' : 'Mute sound');
    });
    ctx.on(window, 'keydown', function (e) {
      if (live || !playerGrade || e.repeat) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') castVote(ACTIONS[Number(e.key) - 1]);
      else if (e.key === 'ArrowLeft') { e.preventDefault(); pull('L'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); pull('R'); }
    });

    /* ---------- Race events -> callouts, sounds, effects ---------- */
    function callout(html) {
      callQ.push(html);
      if (callQ.length > 3) callQ.splice(0, callQ.length - 3);
    }

    function flash(ev) {
      var total = ev.split.boost + ev.split.sabotage + ev.split.shield;
      if (!total) return;
      var f = flashes[ev.grade];
      f.t = 1.8;
      f.el.classList.add('is-on');
      ACTIONS.forEach(function (a) {
        var row = f.el.querySelector('[data-act="' + a + '"]');
        row.classList.toggle('is-win', a === ev.action);
        row.querySelector('u').style.transform = 'scaleX(' + (ev.split[a] / total) + ')';
        row.querySelector('em').textContent = String(ev.split[a]);
      });
    }

    function handle(ev) {
      if (world) world.effect(ev);
      switch (ev.type) {
        case 'lock':
          flash(ev);
          if (ev.grade === playerGrade) {
            myVote = null;
            markVotes();
            if (ev.action) {
              var b = $('.sgp-vote[data-act="' + ev.action + '"]');
              b.classList.remove('is-fired');
              void b.offsetWidth;
              b.classList.add('is-fired');
            }
          }
          break;
        case 'boost':
          callout(gradeTag(ev.grade) + ' voted Boost!');
          sound.boost();
          break;
        case 'shield':
          callout(gradeTag(ev.grade) + ' raised a shield!');
          sound.shield();
          break;
        case 'snowball':
          callout(gradeTag(ev.from) + ' voted Sabotage: snowball on ' + gradeTag(ev.to) + '!');
          sound.throw();
          break;
        case 'hit':
          sound.hit();
          break;
        case 'blocked':
          callout(gradeTag(ev.grade) + '’s shield blocked ' + gradeTag(ev.from) + '’s snowball!');
          sound.glance();
          break;
        case 'finish':
          if (ev.place === 1) { callout(gradeTag(ev.grade) + ' wins!'); sound.fanfare(); }
          break;
      }
    }

    /* ---------- The frame loop ---------- */
    var orderKey = '';
    ctx.frame(function (dt) {
      dt = Math.min(0.1, Math.max(0, dt || 0));
      var p = race.phase;

      if (!live && playerGrade && rhythm && (p === 'countdown' || p === 'racing')) {
        race.reins('you', playerGrade, rhythm.score(race.time));
      }
      race.step(dt).forEach(handle);
      if (race.phase !== lastPhase) { lastPhase = race.phase; onPhase(); }
      p = race.phase;

      // Countdown numbers, then GO!
      if (p === 'countdown') {
        var n = Math.max(1, 3 - Math.floor(race.time - countdownAt));
        if (n !== shownCount) {
          shownCount = n;
          el.countdown.hidden = false;
          el.countdown.innerHTML = '<span>' + n + '</span>';
          sound.tick();
        }
      } else if (goT > 0) {
        goT -= dt;
        if (goT <= 0) el.countdown.hidden = true;
      }

      // The beat: sleigh bells at 120 bpm while a race is on.
      if (p === 'countdown' || p === 'racing') {
        beatAcc += dt;
        var period = 60 / R.BPM;
        if (beatAcc >= period) {
          beatAcc -= period;
          beatN += 1;
          sound.bell(beatN % 4 === 1);
          beatT = 0.08;
        }
      }
      beatT = Math.max(0, beatT - dt);
      el.beat.classList.toggle('is-on', beatT > 0);
      ['L', 'R'].forEach(function (s) {
        pulledT[s] = Math.max(0, pulledT[s] - dt);
        root.querySelector('.sgp-rein[data-side="' + s + '"]').classList.toggle('is-pulled', pulledT[s] > 0);
      });
      if (rhythm) el.streak.textContent = 'streak x' + rhythm.streak();

      // Standings strip, rhythm meters and the vote clock.
      if (!el.hud.hidden) {
        var order = race.standings();
        var key = order.join(',');
        if (key !== orderKey) {
          orderKey = key;
          order.forEach(function (g, i) { standing[g].style.order = String(i); place[g].textContent = String(i + 1); });
        }
        GRADES.forEach(function (g) { meter[g].style.transform = 'scaleX(' + race.sleds[g].rhythm.toFixed(3) + ')'; });
        if (!el.clock.hidden) {
          var left = race.nextLockIn();
          el.clockNum.textContent = String(Math.max(1, Math.ceil(left)));
          el.ring.style.strokeDashoffset = String(100 - (left / R.VOTE_EVERY) * 100);
        }
      }

      // Lobby phone counts.
      if (live && p === 'lobby') {
        var counts = race.phoneCounts();
        GRADES.forEach(function (g) { if (count[g]) count[g].textContent = String(counts[g]); });
      }

      // Callouts, one at a time.
      if (callT > 0) {
        callT -= dt;
        if (callT <= 0) { el.callout.classList.remove('is-on'); callGap = 0.18; }
      } else if (callGap > 0) {
        callGap -= dt;
      } else if (callQ.length) {
        el.callout.innerHTML = callQ.shift();
        el.callout.classList.add('is-on');
        callT = 1.3;
      }

      // Draw.
      var view = { phase: p, time: race.time, sleds: race.sleds };
      if (world) world.render(view, dt);
      else GRADES.forEach(function (g) { lanes[g].style.left = (race.sleds[g].progress * 82).toFixed(2) + '%'; });

      // Vote-split flashes ride beside their sleds.
      GRADES.forEach(function (g) {
        var f = flashes[g];
        if (f.t <= 0) return;
        f.t -= dt;
        if (f.t <= 0) { f.el.classList.remove('is-on'); return; }
        var at = world ? world.project(g) : { x: root.clientWidth * (0.1 + race.sleds[g].progress * 0.8), y: root.clientHeight * 0.5, visible: true };
        f.el.style.visibility = at.visible ? '' : 'hidden';
        f.el.style.transform = 'translate(' + Math.round(at.x + 34) + 'px,' + Math.round(at.y - 70) + 'px)';
      });
    });

    /* ---------- Start ---------- */
    if (devcrowd) root.__sgp = { world: function () { return world; }, race: function () { return race; } };
    root.setAttribute('data-mode', 'solo');
    show('start');
    stage.apply = setLive;
    ctx.cleanup(function () { stage.apply = null; });
    if (stage.seen) setLive(stage.active);
    if (devcrowd && window.__NOEL_SGP_DEVCROWD) {
      window.__NOEL_SGP_DEVCROWD.mount(root, ctx, {
        appId: APP_ID,
        isLive: function () { return live; },
        race: function () { return race; },
        hint: function () { return hint; },
        onHint: function (fn) {
          hintFns.push(fn);
          return function () { var i = hintFns.indexOf(fn); if (i !== -1) hintFns.splice(i, 1); };
        }
      });
    }
  }
})();
