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
      GRADES.forEach(function (g) {
        var split = { boost: counts[g].boost, sabotage: counts[g].sabotage, shield: counts[g].shield };
        out.push({ type: 'lock', grade: g, action: winnerOf(g), split: split });
      });
      clearVotes();
    }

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

    race.targetRhythm = function (grade) {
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
      race.time += dt;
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
        if (race.raceTime >= nextLock - EPS) {
          nextLock += VOTE_EVERY;
          lockVotes(out);
        }
      }
      return out;
    };

    return race;
  }

  window.__NOEL_SGP_RACE = { createRace: createRace, GRADES: GRADES, VOTE_EVERY: VOTE_EVERY, COUNTDOWN: COUNTDOWN, BPM: BPM };
})();
