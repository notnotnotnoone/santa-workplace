/*
 * apps/sled-grand-prix/remote.js
 * Grade Sled Grand Prix phone screen (stage-live branch), plus the reins rhythm scorer that
 * the big screen's solo mode reuses for the arrow keys.
 *
 * Remote contract, the shape Core's phone shell hands to mount(el, r):
 *   r.user           { userId, username, avatar, grade? }
 *                    grade is '9' | '10' | '11' | '12', 'staff' or missing. Without a 9-12 grade the screen
 *                    asks "Which grade are you racing for?" first and keeps the answer for this mount.
 *   r.phase          'lobby' | 'countdown' | 'racing' | 'finished'   (undefined or 'idle' counts as lobby)
 *   r.payload        the latest stage:mode-hint payload, or undefined:
 *                    { places: { '9': 1-4, ... }, tallies: { '9': { boost, sabotage, shield }, ... },
 *                      nextLockIn: seconds, bpm: 120, counts: { '9': phones, ... }, winner: '11' | null }
 *   r.onPhase(fn)    fn(phase, payload) on every hint: about once a second while racing, and on each phase change
 *   r.send(kind, payload)
 *                    'sled-vote'  { action: 'boost' | 'sabotage' | 'shield', grade }  -> stage:sled-action
 *                                 sent on a tap while racing; the latest vote before the lock counts
 *                    'sled-reins' { rhythm: 0-1, grade }                            -> stage:sled-reins
 *                                 sent once a second in lobby, countdown and racing, 0 when idle
 *                                 (it doubles as the heartbeat behind the lobby's phone counts)
 *   r.on / r.frame(fn(dt, t)) / r.timeout / r.cleanup   tracked like ctx.*, removed on unmount
 *   r.reducedMotion  boolean
 * Needs apps/sled-grand-prix/app.css (the palette) and remote.css loaded. The mount element sits inside
 * .app-sled-grand-prix (mount adds the class to it otherwise).
 * Under ?devcrowd=1, devcrowd.js previews this screen in a phone frame on the desk.
 */
(function () {
  'use strict';

  /*
   * Reins rhythm: how steady and alternating the pulls are, close to the beat's tempo.
   * Not synced to any clock: pulling along with the gym's bells scores well because the tempo matches.
   *   pull(side 'L'|'R', t seconds)   score(t) -> 0..1   streak() -> good pulls in a row
   */
  function createRhythm(opts) {
    var T = 60 / ((opts && opts.bpm) || 120);
    var pulls = [];
    var streak = 0;

    function quality(a, b) {
      if (a.side === b.side) return 0;
      return Math.max(0, 1 - Math.abs((b.t - a.t) - T) / (0.5 * T));
    }

    return {
      pull: function (side, t) {
        if (side !== 'L' && side !== 'R') return;
        var p = { side: side, t: t };
        var last = pulls[pulls.length - 1];
        if (last) streak = quality(last, p) >= 0.6 ? streak + 1 : 0;
        pulls.push(p);
        pulls = pulls.filter(function (x) { return t - x.t <= 3; }).slice(-6);
      },
      score: function (t) {
        if (pulls.length < 2) return 0;
        var sum = 0;
        for (var i = 1; i < pulls.length; i++) sum += quality(pulls[i - 1], pulls[i]);
        var s = sum / (pulls.length - 1);
        var gap = t - pulls[pulls.length - 1].t;
        if (gap > 1.5 * T) s *= Math.max(0, 1 - (gap - 1.5 * T) / 1.5);
        if (s <= 0) { streak = 0; return 0; }
        return s;
      },
      streak: function () { return streak; }
    };
  }

  /* ------------------------------------------------------------------ phone screen */

  var GRADES = ['9', '10', '11', '12'];
  var ACTIONS = ['boost', 'sabotage', 'shield'];
  var LABELS = { boost: 'Boost', sabotage: 'Sabotage', shield: 'Shield' };
  var REINS_PHASES = { lobby: true, countdown: true, racing: true };
  var WINDOW = 5; // seconds per vote window (the spec's lock cadence)

  var ICONS = {
    boost: '<path d="M12 2.8 L20.2 11 L17.4 13.8 L12 8.4 L6.6 13.8 L3.8 11 Z M12 10.2 L20.2 18.4 L17.4 21.2 L12 15.8 L6.6 21.2 L3.8 18.4 Z"/>',
    sabotage: '<path fill-rule="evenodd" d="M15 2.6 A6.4 6.4 0 1 0 15.001 2.6 Z M13.2 6.2 A1.1 1.1 0 1 0 13.201 6.2 Z M17.6 10.4 A0.9 0.9 0 1 0 17.601 10.4 Z"/>' +
      '<path d="M2.8 21.2 L8.2 15.8 M2.6 15.6 L6 12.2 M8.4 21.4 L11.8 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    shield: '<path fill-rule="evenodd" d="M12 2.4 L20.2 5.5 V11.2 C20.2 16.3 16.8 20 12 21.6 C7.2 20 3.8 16.3 3.8 11.2 V5.5 Z M12 5 L6.3 7.2 V11.2 C6.3 14.9 8.6 17.8 12 19.1 Z"/>',
    bell: '<circle cx="12" cy="4.4" r="1.9" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<path fill-rule="evenodd" d="M4.4 13.8 A7.6 7.6 0 1 0 19.6 13.8 A7.6 7.6 0 1 0 4.4 13.8 Z M7.2 13.6 H16.8 V15.4 H7.2 Z M10.9 18.4 A1.1 1.1 0 1 0 13.1 18.4 A1.1 1.1 0 1 0 10.9 18.4 Z"/>',
    pull: '<path d="M6 5.5 L12 11.5 L18 5.5 M6 12 L12 18 L18 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    tick: '<path d="M5.5 12.5 L10 17 L18.5 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    trophy: '<path d="M7 3 H17 V9.4 C17 12.4 14.8 14.6 12 14.8 C9.2 14.6 7 12.4 7 9.4 Z M10.7 14.5 H13.3 V17.6 H16 V21 H8 V17.6 H10.7 Z"/>' +
      '<path d="M7 5.2 H4.2 V7.4 C4.2 9.5 5.6 10.9 7.5 11.2 M17 5.2 H19.8 V7.4 C19.8 9.5 18.4 10.9 16.5 11.2" fill="none" stroke="currentColor" stroke-width="1.7"/>'
  };

  function icon(id, cls) {
    return '<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[id] + '</svg>';
  }
  function gradeOf(g) {
    var s = String(g == null ? '' : g).replace(/^\s*grade\s*/i, '').trim();
    return GRADES.indexOf(s) >= 0 ? s : null;
  }
  function phaseOf(p) { return p === 'countdown' || p === 'racing' || p === 'finished' ? p : 'lobby'; }
  function ordinal(n) {
    var tens = n % 100;
    var suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th';
    return n + suffix;
  }
  function placeOf(payload, g) {
    var p = Number(payload && payload.places && payload.places[g]);
    return p >= 1 && p <= 4 ? Math.round(p) : 0;
  }
  function splitOf(payload, g) {
    var t = (payload && payload.tallies && payload.tallies[g]) || {};
    var out = { total: 0 };
    ACTIONS.forEach(function (a) { out[a] = Math.max(0, Math.round(Number(t[a]) || 0)); out.total += out[a]; });
    return out;
  }
  function setText(node, text) { if (node.textContent !== text) node.textContent = text; }
  function quiet(result) { if (result && typeof result.catch === 'function') result.catch(function () { /* shell reports it */ }); }
  function buzz(ms) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(ms); } catch (err) { /* no buzz */ } }
  }

  function mount(el, r) {
    if (!el.closest || !el.closest('.app-sled-grand-prix')) el.classList.add('app-sled-grand-prix');

    var user = r.user || {};
    var grade = gradeOf(user.grade);
    var isStaff = String(user.grade || '').toLowerCase() === 'staff';
    var phase = phaseOf(r.phase);
    var payload = r.payload || null;

    var bpm = 0;
    var T = 0.5;
    var rh = null;
    function setTempo(b) {
      b = Number(b);
      if (!(b >= 40 && b <= 240)) b = 120;
      if (rh && b === bpm) return;
      bpm = b;
      T = 60 / b;
      rh = createRhythm({ bpm: b });
    }
    setTempo(payload && payload.bpm);

    var clock = 0;          // the reins clock: seconds since mount, the sum of frame dt
    var wallAtFrame = 0;    // performance.now() at the last frame, so a pull between frames lands on time
    var sendAcc = 0;
    var lastBeat = -1;
    var parity = 0;         // which side the even beats light up; follows the player's own pulls
    var beatUntil = 0;
    var popUntil = 0;
    var cueUntil = { L: 0, R: 0 };
    var pullUntil = { L: 0, R: 0 };
    var meter = 0;
    var shownMeter = -1;
    var shownStreak = -1;
    var shownRing = -1;

    var picked = null;      // this phone's vote in the current window
    var votedAt = -1;
    var lockAt = -1;        // reins-clock time of the next lock
    var prevTotal = 0;

    var gradeButtons = GRADES.map(function (g) {
      return '<button type="button" class="sgr-grade" data-grade="' + g + '" aria-label="Grade ' + g + '">' +
        '<small>Grade</small><strong>' + g + '</strong></button>';
    }).join('');
    var voteButtons = ACTIONS.map(function (a) {
      return '<button type="button" class="sgr-vote" data-act="' + a + '" aria-pressed="false">' +
        icon(a, 'sgr-vote-icon') +
        '<span class="sgr-vote-name">' + LABELS[a] + '</span>' +
        '<span class="sgr-bar" aria-hidden="true"><i></i></span>' +
        '<span class="sgr-tick" aria-hidden="true">' + icon('tick', 'sgr-tick-icon') + '</span>' +
      '</button>';
    }).join('');
    function strap(side, d, kind) {
      return '<path class="sgr-strap sgr-strap--' + side + ' sgr-strap--' + kind + '" d="' + d + '"/>' +
        '<path class="sgr-stitch sgr-strap--' + side + ' sgr-strap--' + kind + '" d="' + d + '"/>';
    }
    function pad(side, name) {
      return '<button type="button" class="sgr-pad" data-side="' + side + '" aria-label="Pull the ' + name.toLowerCase() + ' rein">' +
        '<span class="sgr-grip" aria-hidden="true">' + side + '</span>' +
        icon('pull', 'sgr-pull') +
        '<span class="sgr-pad-name" aria-hidden="true">' + name + '</span>' +
      '</button>';
    }

    var box = document.createElement('div');
    box.className = 'sgr' + (r.reducedMotion ? ' is-calm' : '');
    box.innerHTML =
      '<section class="sgr-view sgr-pick">' +
        '<p class="sgr-kicker">Grade Sled Grand Prix</p>' +
        '<h1 class="sgr-ask">Which grade are you racing for?</h1>' +
        (isStaff ? '<p class="sgr-sub">Staff: pick a grade to help.</p>' : '') +
        '<div class="sgr-grades">' + gradeButtons + '</div>' +
      '</section>' +
      '<section class="sgr-view sgr-lobby">' +
        '<p class="sgr-kicker sgr-gname"></p>' +
        '<h1 class="sgr-title">Waiting for the race</h1>' +
        '<p class="sgr-count" role="status"><b class="sgr-count-n">0</b><span class="sgr-count-rest"></span></p>' +
        '<span class="sgr-rule" aria-hidden="true"></span>' +
      '</section>' +
      '<section class="sgr-view sgr-ready">' +
        '<p class="sgr-kicker sgr-gname"></p>' +
        '<h1 class="sgr-go">Get ready!</h1>' +
        '<span class="sgr-rule" aria-hidden="true"></span>' +
      '</section>' +
      '<section class="sgr-view sgr-race">' +
        '<h1 class="sgr-head"><span class="sgr-head-grade"></span>' +
          '<span class="sgr-head-at"><span class="sgr-head-sep"> · </span>' +
          '<span class="sgr-head-place"><b class="sgr-head-n"></b> place</span></span></h1>' +
        '<span class="sgr-rule" aria-hidden="true"></span>' +
        '<div class="sgr-clock">' +
          '<span class="sgr-next" role="timer"></span>' +
          '<svg class="sgr-ring" viewBox="0 0 40 40" aria-hidden="true">' +
            '<circle class="sgr-ring-bg" cx="20" cy="20" r="16"/>' +
            '<circle class="sgr-ring-fg" cx="20" cy="20" r="16" pathLength="100"/>' +
          '</svg>' +
        '</div>' +
        '<div class="sgr-votes" role="group" aria-label="Vote for your grade\'s next move">' + voteButtons + '</div>' +
      '</section>' +
      '<section class="sgr-reins">' +
        '<div class="sgr-rig">' +
          '<svg class="sgr-straps" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
            strap('L', 'M50 0 C47 34 18 30 25 58', 'slack') + strap('L', 'M50 0 L25 61', 'taut') +
            strap('R', 'M50 0 C53 34 82 30 75 58', 'slack') + strap('R', 'M50 0 L75 61', 'taut') +
          '</svg>' +
          '<span class="sgr-terret" aria-hidden="true"></span>' +
          pad('L', 'Left') +
          pad('R', 'Right') +
          '<span class="sgr-bell" aria-hidden="true">' +
            '<svg class="sgr-meter" viewBox="0 0 40 40">' +
              '<circle class="sgr-meter-bg" cx="20" cy="20" r="18"/>' +
              '<circle class="sgr-meter-fg" cx="20" cy="20" r="18" pathLength="100"/>' +
            '</svg>' +
            icon('bell', 'sgr-bell-icon') +
          '</span>' +
        '</div>' +
        '<p class="sgr-streak">streak x<b class="sgr-streak-n">0</b></p>' +
        '<p class="sgr-hint">Pull left, right, left, right — on the beat</p>' +
      '</section>' +
      '<section class="sgr-view sgr-done">' +
        '<p class="sgr-kicker sgr-gname"></p>' +
        '<div class="sgr-medal">' +
          '<span class="sgr-medal-n"></span>' +
          icon('trophy', 'sgr-trophy') +
        '</div>' +
        '<h1 class="sgr-result"></h1>' +
        '<p class="sgr-won">Your grade won!</p>' +
        '<p class="sgr-winner"></p>' +
        '<ol class="sgr-podium" aria-label="Final places"></ol>' +
        '<p class="sgr-small">Watch the big screen for the next race.</p>' +
      '</section>';
    el.appendChild(box);
    r.cleanup(function () { if (box.parentNode) box.parentNode.removeChild(box); });

    function q(sel) { return box.querySelector(sel); }
    var gnames = Array.prototype.slice.call(box.querySelectorAll('.sgr-gname'));
    var countN = q('.sgr-count-n');
    var countRest = q('.sgr-count-rest');
    var headGrade = q('.sgr-head-grade');
    var headAt = q('.sgr-head-at');
    var headN = q('.sgr-head-n');
    var nextEl = q('.sgr-next');
    var clockEl = q('.sgr-clock');
    var ringFg = q('.sgr-ring-fg');
    var meterFg = q('.sgr-meter-fg');
    var bellEl = q('.sgr-bell');
    var streakEl = q('.sgr-streak');
    var streakN = q('.sgr-streak-n');
    var medalN = q('.sgr-medal-n');
    var resultEl = q('.sgr-result');
    var winnerEl = q('.sgr-winner');
    var podiumEl = q('.sgr-podium');
    var pads = { L: q('.sgr-pad[data-side="L"]'), R: q('.sgr-pad[data-side="R"]') };
    var votes = {};
    ACTIONS.forEach(function (a) {
      var btn = q('.sgr-vote[data-act="' + a + '"]');
      votes[a] = { btn: btn, bar: btn.querySelector('.sgr-bar i') };
    });

    /* ---------------------------------------------------------------- render */

    function render() {
      var view = grade ? phase : 'pick';
      if (box.getAttribute('data-view') !== view) box.setAttribute('data-view', view);
      if (!grade) return;
      if (box.getAttribute('data-grade') !== grade) box.setAttribute('data-grade', grade);

      gnames.forEach(function (n) { setText(n, 'Grade ' + grade); });

      var n = Math.max(0, Math.round(Number(payload && payload.counts && payload.counts[grade]) || 0));
      setText(countN, String(n));
      setText(countRest, (n === 1 ? ' phone' : ' phones') + ' in Grade ' + grade);

      var place = placeOf(payload, grade);
      setText(headGrade, 'GRADE ' + grade);
      headAt.hidden = !place;
      if (place) setText(headN, ordinal(place));
      box.classList.toggle('is-leading', place === 1);

      var split = splitOf(payload, grade);
      var top = Math.max(split.boost, split.sabotage, split.shield);
      ACTIONS.forEach(function (a) {
        var v = votes[a];
        var share = split.total ? split[a] / split.total : 0;
        v.bar.style.transform = 'scaleX(' + share.toFixed(3) + ')';
        v.btn.classList.toggle('is-top', split.total > 0 && split[a] === top);
        v.btn.setAttribute('aria-label', LABELS[a] + ', ' + split[a] + (split[a] === 1 ? ' vote' : ' votes'));
      });
      paintPick();

      if (phase === 'finished') renderFinish(place);
    }

    function renderFinish(place) {
      var winner = payload && payload.winner != null ? gradeOf(payload.winner) : null;
      var won = winner === grade;
      box.classList.toggle('is-won', won);
      setText(medalN, place ? ordinal(place) : '');
      setText(resultEl, place ? 'Grade ' + grade + ' finished ' + ordinal(place) : 'The race is over');
      setText(winnerEl, winner && !won ? 'Grade ' + winner + ' won the race.' : '');
      var order = GRADES.filter(function (g) { return placeOf(payload, g); })
        .sort(function (a, b) { return placeOf(payload, a) - placeOf(payload, b); });
      podiumEl.hidden = order.length < 2;
      podiumEl.innerHTML = order.map(function (g) {
        return '<li data-grade="' + g + '"' + (g === grade ? ' class="is-you"' : '') + '>' +
          '<span>' + ordinal(placeOf(payload, g)) + '</span><b>' + g + '</b></li>';
      }).join('');
    }

    function paintPick() {
      ACTIONS.forEach(function (a) {
        var on = picked === a;
        votes[a].btn.classList.toggle('is-picked', on);
        votes[a].btn.setAttribute('aria-pressed', String(on));
      });
    }

    /* ----------------------------------------------------------- votes, locks */

    function clearPick(fired) {
      if (!picked) return;
      var btn = votes[picked].btn;
      picked = null;
      paintPick();
      if (fired) {
        btn.classList.add('is-fired');
        r.timeout(function () { btn.classList.remove('is-fired'); }, 650);
      }
    }

    // A lock happened at reins-clock time `at`: a vote cast before it has now fired.
    function locked(at) { if (picked && votedAt <= at) clearPick(true); }

    // Read the hint's countdown: a jump back up, or the grade's tallies resetting to zero, means a lock.
    function readLock(pl) {
      var next = pl && Number(pl.nextLockIn);
      if (!(next >= 0) || !isFinite(next)) return;
      var total = splitOf(pl, grade).total;
      var remaining = lockAt < 0 ? -1 : Math.max(0, lockAt - clock);
      var jumped = remaining >= 0 && next > remaining + 1;
      var reset = prevTotal > 0 && total === 0;
      if (jumped || reset) locked(clock - Math.max(0, WINDOW - next));
      lockAt = clock + next;
      prevTotal = total;
    }

    function vote(action) {
      if (phase !== 'racing' || !grade) return;
      picked = action;
      votedAt = clock;
      paintPick();
      quiet(r.send('sled-vote', { action: action, grade: grade }));
      buzz(12);
    }

    /* ------------------------------------------------------------------ reins */

    function sideFor(beat) { return ((beat + parity) & 1) === 0 ? 'L' : 'R'; }

    function pull(side) {
      if (!grade || !REINS_PHASES[phase]) return;
      var t = clock + Math.min(0.1, Math.max(0, (performance.now() - wallAtFrame) / 1000));
      rh.pull(side, t);
      // Line the flashing pads up with this player's own pattern: the nearest beat belongs to this side.
      if (sideFor(Math.round(t / T)) !== side) parity ^= 1;
      pullUntil[side] = clock + 0.13;
      paintPads();
      buzz(7);
    }

    function paintPads() {
      ['L', 'R'].forEach(function (s) {
        var pulled = clock < pullUntil[s];
        pads[s].classList.toggle('is-pulled', pulled);
        pads[s].classList.toggle('is-cue', clock < cueUntil[s]);
        box.classList.toggle('is-pull-' + s, pulled);
      });
    }

    /* ------------------------------------------------------------------ input */

    Array.prototype.forEach.call(box.querySelectorAll('.sgr-grade'), function (btn) {
      r.on(btn, 'click', function () {
        if (grade) return;
        grade = btn.getAttribute('data-grade');
        sendAcc = 0;
        if (phase === 'racing') readLock(payload);
        render();
      });
    });

    ACTIONS.forEach(function (a) {
      r.on(votes[a].btn, 'click', function () { vote(a); });
    });

    ['L', 'R'].forEach(function (s) {
      r.on(pads[s], 'pointerdown', function (e) {
        if (e.button > 0) return;
        e.preventDefault();
        pull(s);
      }, { passive: false });
      // Keyboard (Enter / Space) arrives as a click with no pointer behind it.
      r.on(pads[s], 'click', function (e) { if (e.detail === 0) pull(s); });
    });

    r.on(box, 'contextmenu', function (e) { e.preventDefault(); });

    /* ------------------------------------------------------------------ hints */

    r.onPhase(function (p, pl) {
      var before = phase;
      phase = phaseOf(p);
      if (pl) { payload = pl; setTempo(pl.bpm); }
      if (phase === 'racing' && grade) {
        if (before !== 'racing') { clearPick(false); lockAt = -1; prevTotal = 0; }
        readLock(pl);
      } else if (phase !== 'racing') {
        clearPick(false);
        lockAt = -1;
        prevTotal = 0;
      }
      render();
    });

    /* ------------------------------------------------------------------ frame */

    r.frame(function (dt) {
      dt = Number(dt);
      if (!(dt > 0)) return;
      clock += Math.min(dt, 0.5);
      wallAtFrame = performance.now();

      var active = !!grade && REINS_PHASES[phase] === true;
      var beat = Math.floor(clock / T);
      if (beat !== lastBeat) {
        lastBeat = beat;
        if (active) { beatUntil = clock + 0.09; cueUntil[sideFor(beat)] = clock + 0.12; }
      }

      var score = rh.score(clock);
      if (!active) { sendAcc = 0; return; }

      // Reins score once a second, even 0: it is also this phone's heartbeat.
      sendAcc += dt;
      if (sendAcc >= 1) {
        sendAcc = sendAcc >= 2 ? 0 : sendAcc - 1;
        quiet(r.send('sled-reins', { rhythm: Math.round(score * 1000) / 1000, grade: grade }));
      }

      paintPads();
      bellEl.classList.toggle('is-beat', clock < beatUntil);

      meter += (score - meter) * Math.min(1, dt * 6);
      var m = Math.round(meter * 100);
      if (m !== shownMeter) {
        shownMeter = m;
        meterFg.style.strokeDashoffset = String(100 - m);
        meterFg.style.opacity = m > 0 ? '1' : '0';
      }

      var streak = rh.streak();
      if (streak !== shownStreak) {
        if (streak > shownStreak && shownStreak >= 0 && streak > 0) popUntil = clock + 0.12;
        shownStreak = streak;
        setText(streakN, String(streak));
        streakEl.classList.toggle('is-hot', streak >= 4);
        streakEl.classList.toggle('is-cold', streak === 0);
      }
      streakEl.classList.toggle('is-pop', clock < popUntil);

      if (phase === 'racing') {
        if (picked && lockAt >= 0 && clock >= lockAt && votedAt < lockAt) clearPick(true);
        var rem = lockAt < 0 ? WINDOW : Math.max(0, lockAt - clock);
        setText(nextEl, rem > 0 ? 'Next move in ' + Math.max(1, Math.ceil(rem - 1e-3)) + 's' : 'Moves locked');
        clockEl.classList.toggle('is-soon', rem > 0 && rem <= 1);
        var ring = Math.round(Math.min(1, rem / WINDOW) * 200) / 2;
        if (ring !== shownRing) {
          shownRing = ring;
          ringFg.style.strokeDashoffset = String(100 - ring);
          ringFg.style.opacity = ring > 0 ? '1' : '0';
        }
      }
    });

    if (phase === 'racing' && grade) readLock(payload);
    render();
  }

  window.__NOEL_REMOTES = window.__NOEL_REMOTES || {};
  window.__NOEL_REMOTES['sled-grand-prix'] = { mount: mount, createRhythm: createRhythm };
})();
