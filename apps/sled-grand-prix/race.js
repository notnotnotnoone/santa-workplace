/*
 * apps/sled-grand-prix/race.js
 * The race rules, with no drawing: phases, 5-second grade votes, reins, moves.
 * Classic script; exposes window.__NOEL_SGP_RACE. Tested under Node in tests/sled-grand-prix/.
 */
(function () {
  'use strict';

  var GRADES = ['9', '10', '11', '12'];
  var ACTIONS = ['boost', 'sabotage', 'shield'];
  var VOTE_EVERY = 5;
  var COUNTDOWN = 3;
  var BPM = 120;
  var EPS = 1e-6;
  var HEARTBEAT = 3;      // a phone counts while heard from in the last 3 s
  var LIVE_PRIOR = 2;     // live average includes 2 phantom idle phones
  var SMOOTH = 0.6;       // seconds for a grade's rhythm to follow its target
  var BASE_RATE = 1 / 40; // progress per second with no rhythm
  var FULL_RATE = 1 / 24; // progress per second at perfect rhythm
  var BOOST = { mult: 1.4, time: 1.5 };
  var HIT = { mult: 0.5, time: 1.5 };
  var SHIELD_TIME = 3;
  var FLIGHT = 0.6;       // snowball flight, seconds
  var END_AFTER_FIRST = 8;
  var MAX_RACE = 45;
  var MAX_DT = 0.1;
  var CPU = { skillMin: 0.55, skillSpan: 0.25, wobble: 0.15, help: 0.15, behindBy: 0.04 };

  function isGrade(g) { return GRADES.indexOf(g) !== -1; }
  function isAction(a) { return ACTIONS.indexOf(a) !== -1; }
  function isUser(u) { return typeof u === 'string' && u.length > 0; }
  function emptySplit() { return { boost: 0, sabotage: 0, shield: 0 }; }

  function createRace(opts) {
    opts = opts || {};
    var race = {
      mode: opts.mode === 'solo' ? 'solo' : 'live',
      playerGrade: opts.playerGrade || null,
      phase: 'lobby',
      time: 0,
      raceTime: 0
    };
    var countdownLeft = 0;
    var nextLock = VOTE_EVERY;
    var ballots = {};   // grade -> { userId: action }
    var counts = {};    // grade -> split
    var reachedAt = {}; // grade -> { action: time its count last went up }
    var userGrade = {}; // userId -> the first grade seen from them (kept for the show)
    var phones = {};    // grade -> { userId: { rhythm, at } }
    race.sleds = {};
    GRADES.forEach(function (g) {
      phones[g] = {};
      race.sleds[g] = { rhythm: 0 };
    });
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    // Solo only: the three grades the player isn't racing are run by the computer.
    var cpu = {};
    if (race.mode === 'solo') {
      GRADES.forEach(function (g) {
        if (g === race.playerGrade) return;
        cpu[g] = { skill: CPU.skillMin + rng() * CPU.skillSpan, wobble: 0, nextWobble: 0 };
      });
    }
    var snowballs = [];  // { from, to, landAt }
    var firstFinishAt = null;
    var finishedCount = 0;

    function resetSleds() {
      GRADES.forEach(function (g) {
        var s = race.sleds[g];
        s.progress = 0; s.boostT = 0; s.slowT = 0; s.shieldT = 0;
        s.finished = false; s.finishTime = 0; s.place = 0;
      });
      snowballs = [];
      firstFinishAt = null;
      finishedCount = 0;
    }
    resetSleds();

    function clearVotes() {
      GRADES.forEach(function (g) {
        ballots[g] = {};
        counts[g] = emptySplit();
        reachedAt[g] = { boost: 0, sabotage: 0, shield: 0 };
      });
    }
    clearVotes();

    function setPhase(p, out) {
      race.phase = p;
      out.push({ type: 'phase', phase: p });
    }

    function winnerOf(g) {
      var best = null;
      ACTIONS.forEach(function (a) {
        var n = counts[g][a];
        if (n <= 0) return;
        if (!best || n > counts[g][best] || (n === counts[g][best] && reachedAt[g][a] < reachedAt[g][best])) best = a;
      });
      return best;
    }

    function lockVotes(out) {
      var picked = {};
      GRADES.forEach(function (g) {
        var split = { boost: counts[g].boost, sabotage: counts[g].sabotage, shield: counts[g].shield };
        picked[g] = winnerOf(g);
        out.push({ type: 'lock', grade: g, action: picked[g], split: split });
      });
      clearVotes();
      var live = GRADES.filter(function (g) { return picked[g] && !race.sleds[g].finished; });
      // Shields go up first, so a shield voted this round meets this round's snowballs.
      live.forEach(function (g) {
        if (picked[g] !== 'shield') return;
        race.sleds[g].shieldT = SHIELD_TIME;
        out.push({ type: 'shield', grade: g });
      });
      live.forEach(function (g) {
        if (picked[g] !== 'boost') return;
        race.sleds[g].boostT = BOOST.time;
        out.push({ type: 'boost', grade: g });
      });
      var order = race.standings();
      live.forEach(function (g) {
        if (picked[g] !== 'sabotage') return;
        // The leader, or 2nd when the thrower leads.
        var to = order.filter(function (x) { return x !== g && !race.sleds[x].finished; })[0];
        if (!to) return;
        snowballs.push({ from: g, to: to, landAt: race.time + FLIGHT });
        out.push({ type: 'snowball', from: g, to: to });
      });
    }

    function land(out) {
      snowballs = snowballs.filter(function (b) {
        if (race.time < b.landAt - EPS) return true;
        var t = race.sleds[b.to];
        if (t.finished) return false;
        if (t.shieldT > 0) {
          out.push({ type: 'blocked', grade: b.to, from: b.from });
        } else {
          t.slowT = Math.max(t.slowT, HIT.time);
          out.push({ type: 'hit', grade: b.to, from: b.from });
        }
        return false;
      });
    }

    function move(dt, out) {
      GRADES.forEach(function (g) {
        var s = race.sleds[g];
        s.boostT = Math.max(0, s.boostT - dt);
        s.slowT = Math.max(0, s.slowT - dt);
        s.shieldT = Math.max(0, s.shieldT - dt);
        if (s.finished) return;
        var rate = BASE_RATE + (FULL_RATE - BASE_RATE) * s.rhythm;
        if (s.boostT > 0) rate *= BOOST.mult;
        if (s.slowT > 0) rate *= HIT.mult;
        s.progress += rate * dt;
        if (s.progress >= 1) {
          s.progress = 1;
          s.finished = true;
          s.finishTime = race.raceTime;
          s.place = ++finishedCount;
          if (firstFinishAt === null) firstFinishAt = race.raceTime;
          out.push({ type: 'finish', grade: g, place: s.place });
        }
      });
    }

    function maybeEnd(out) {
      var done = finishedCount === GRADES.length ||
        (firstFinishAt !== null && race.raceTime - firstFinishAt >= END_AFTER_FIRST - EPS) ||
        race.raceTime >= MAX_RACE;
      if (!done) return;
      race.standings().forEach(function (g, i) { race.sleds[g].place = i + 1; });
      setPhase('finished', out);
    }

    race.standings = function () {
      return GRADES.slice().sort(function (a, b) {
        var sa = race.sleds[a], sb = race.sleds[b];
        if (sa.finished && sb.finished) return sa.place - sb.place;
        if (sa.finished !== sb.finished) return sa.finished ? -1 : 1;
        return sb.progress - sa.progress;
      });
    };

    race.winner = function () {
      for (var i = 0; i < GRADES.length; i++) if (race.sleds[GRADES[i]].place === 1 && race.sleds[GRADES[i]].finished) return GRADES[i];
      return race.phase === 'finished' ? race.standings()[0] : null;
    };

    race.reset = function () {
      race.phase = 'lobby';
      race.raceTime = 0;
      countdownLeft = 0;
      nextLock = VOTE_EVERY;
      clearVotes();
      resetSleds();
    };

    race.hintPayload = function () {
      var places = {}, tallies = {};
      race.standings().forEach(function (g, i) { places[g] = i + 1; });
      GRADES.forEach(function (g) { tallies[g] = race.tally(g); });
      return { places: places, tallies: tallies, nextLockIn: race.nextLockIn(), bpm: BPM, counts: race.phoneCounts(), winner: race.winner() };
    };

    race.start = function () {
      if (race.phase !== 'lobby') return;
      countdownLeft = COUNTDOWN;
      race.phase = 'countdown';
    };

    function claim(userId, grade) {
      if (!isUser(userId) || !isGrade(grade)) return false;
      if (userGrade[userId] && userGrade[userId] !== grade) return false;
      userGrade[userId] = grade;
      return true;
    }

    function heard(g) {
      var list = [];
      Object.keys(phones[g]).forEach(function (u) {
        var p = phones[g][u];
        if (race.time - p.at <= HEARTBEAT + EPS) list.push(p);
      });
      return list;
    }

    race.reins = function (userId, grade, rhythm) {
      if (typeof rhythm !== 'number' || rhythm !== rhythm) return false;
      if (!claim(userId, grade)) return false;
      phones[grade][userId] = { rhythm: Math.max(0, Math.min(1, rhythm)), at: race.time };
      return true;
    };

    race.phoneCounts = function () {
      var out = {};
      GRADES.forEach(function (g) { out[g] = heard(g).length; });
      return out;
    };

    function cpuRhythm(g) {
      var c = cpu[g];
      var player = race.sleds[race.playerGrade];
      var behind = player && player.progress - race.sleds[g].progress > CPU.behindBy;
      return Math.max(0, Math.min(1, c.skill + c.wobble + (behind ? CPU.help : 0)));
    }

    function cpuVotes() {
      var leader = race.standings()[0];
      Object.keys(cpu).forEach(function (g) {
        var r = rng();
        var a = g === leader ? (r < 0.4 ? 'shield' : 'boost') : (r < 0.45 ? 'sabotage' : (r < 0.9 ? 'boost' : 'shield'));
        race.vote('cpu-' + g, g, a);
      });
    }

    race.computerSkill = function (grade) { return cpu[grade] ? cpu[grade].skill : 0; };

    race.targetRhythm = function (grade) {
      if (cpu[grade]) return cpuRhythm(grade);
      var list = heard(grade);
      if (!list.length) return 0;
      var sum = list.reduce(function (acc, p) { return acc + p.rhythm; }, 0);
      return sum / (list.length + (race.mode === 'live' ? LIVE_PRIOR : 0));
    };

    race.vote = function (userId, grade, action) {
      if (race.phase !== 'racing' || !isAction(action) || !claim(userId, grade)) return false;
      var prev = ballots[grade][userId];
      if (prev === action) return true;
      if (prev) counts[grade][prev] -= 1;
      ballots[grade][userId] = action;
      counts[grade][action] += 1;
      reachedAt[grade][action] = race.time;
      return true;
    };

    race.tally = function (grade) {
      var c = counts[grade] || emptySplit();
      return { boost: c.boost, sabotage: c.sabotage, shield: c.shield };
    };

    race.nextLockIn = function () {
      return race.phase === 'racing' ? Math.max(0, nextLock - race.raceTime) : VOTE_EVERY;
    };

    race.step = function (dt) {
      var out = [];
      dt = Math.max(0, Math.min(MAX_DT, dt || 0));
      race.time += dt;
      Object.keys(cpu).forEach(function (g) {
        var c = cpu[g];
        if (race.time < c.nextWobble) return;
        c.wobble = (rng() * 2 - 1) * CPU.wobble; // the believable mistakes
        c.nextWobble = race.time + 1;
      });
      GRADES.forEach(function (g) {
        var s = race.sleds[g];
        s.rhythm += (race.targetRhythm(g) - s.rhythm) * Math.min(1, dt / SMOOTH);
      });
      if (race.phase === 'countdown') {
        countdownLeft -= dt;
        if (countdownLeft <= EPS) {
          race.raceTime = 0;
          nextLock = VOTE_EVERY;
          setPhase('racing', out);
        }
      } else if (race.phase === 'racing') {
        race.raceTime += dt;
        land(out);
        move(dt, out);
        if (race.raceTime >= nextLock - EPS) {
          nextLock += VOTE_EVERY;
          cpuVotes();
          lockVotes(out);
        }
        maybeEnd(out);
      }
      return out;
    };

    return race;
  }

  window.__NOEL_SGP_RACE = { createRace: createRace, GRADES: GRADES, VOTE_EVERY: VOTE_EVERY, COUNTDOWN: COUNTDOWN, BPM: BPM };
})();
