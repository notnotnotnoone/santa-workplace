/* Santa Tracker: pure game logic (no DOM, no THREE). Loads in the browser and in Node tests. */
(function (root) {
  'use strict';

  const EARTH_KM = 6371;
  const RAD = Math.PI / 180;
  const DAY_MS = 86400000;
  const NORTH_POLE = Object.freeze({ id: 'north-pole', name: 'North Pole', lat: 90, lon: 0 });

  /* ---------------------------------------------------------- countdown */

  function countdown(date) {
    const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    let eve = new Date(date.getFullYear(), 11, 24);
    if (today.getTime() === eve.getTime()) return { kind: 'tonight' };
    if (today > eve) eve = new Date(date.getFullYear() + 1, 11, 24);
    return { kind: 'days', days: Math.round((eve - today) / DAY_MS) };
  }

  /* ------------------------------------------------------------- cities */

  function distanceKm(a, b) {
    const dLat = (b.lat - a.lat) * RAD;
    const dLon = (b.lon - a.lon) * RAD;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }


  /* Seconds of flight for a hop: quick hops stay quick, the longest hauls cap at 10 s (before boost). */
  function flightSecondsFor(km) {
    return 4 + 6 * Math.pow(Math.min(1, Math.max(0, km) / 12000), 0.6);
  }

  /* ----------------------------------------------------------- director */

  const TIMINGS = Object.freeze({ intro: 3, vote: 15, lock: 1.5, fly: 10, drop: 8, stamps: 6.2 });
  const NEXT = { intro: 'vote', vote: 'lock', lock: 'fly', fly: 'drop', drop: 'stamps', stamps: 'vote' };

  function createDirector({ timings = TIMINGS, onPhase }) {
    let phase = 'intro';
    let round = 0;
    let elapsed = 0;
    let flightSeconds = timings.fly;
    const length = name => (name === 'fly' ? flightSeconds : timings[name]);
    const advance = () => {
      phase = NEXT[phase];
      if (phase === 'vote') round += 1;
      if (onPhase) onPhase(phase, round);
    };
    const director = {
      get phase() { return phase; },
      get round() { return round; },
      get progress() { return Math.min(1, elapsed / length(phase)); },
      get flightSeconds() { return flightSeconds; },
      setFlightSeconds(seconds) { flightSeconds = Math.min(10, Math.max(4, seconds)); },
      update(dt, speed = 1) {
        elapsed += dt * (phase === 'fly' ? speed : 1);
        while (elapsed >= length(phase)) {
          elapsed -= length(phase);
          advance();
        }
      },
      closeVote() { if (phase === 'vote') director.skip(); },
      skip() { elapsed = 0; advance(); }
    };
    if (onPhase) onPhase(phase, round);
    return director;
  }

  function boostMultiplier(tapsLastSecond) {
    return 1 + 0.58 * (1 - Math.exp(-Math.max(0, tapsLastSecond) / 12)); // stays under 1.6x
  }

  /* ----------------------------------------------------------- governor */

  /* Picture quality that only ever steps DOWN (like Wishlist Globe): every change resizes the drawing buffer,
   * which costs a hitch, so a borderline laptop must never bounce up and down. Starts at the top level and drops
   * one level when the last ~1.5 s averaged slower than ~42 fps. */
  function createGovernor({ levels = 3 } = {}) {
    let level = levels - 1;
    let sum = 0, n = 0;
    return {
      get level() { return level; },
      sample(dt) {
        if (!(dt > 0) || dt > 0.25) return level; // tab switches and stalls say nothing about the GPU
        sum += dt; n++;
        if (n >= 90) {
          if (level > 0 && sum / n > 0.024) level -= 1;
          sum = 0; n = 0;
        }
        return level;
      }
    };
  }

  /* ---------------------------------------------------------- open vote */

  const HEAD_START = 0.5;
  const HEAD_START_CAP = 3;

  function createOpenTally(cityIds, wishCounts = {}) {
    const known = new Set(cityIds);
    const votes = new Map();       // userId -> cityId
    const count = new Map();       // cityId -> votes
    const reached = new Map();     // cityId -> order in which it last reached its current score
    let tick = 0;
    const bonus = id => HEAD_START * Math.min(HEAD_START_CAP, wishCounts[id] || 0);
    const score = id => (count.get(id) || 0) + bonus(id);
    const bump = (id, delta) => {
      count.set(id, (count.get(id) || 0) + delta);
      if (delta > 0) reached.set(id, ++tick);
    };
    const leaders = n => {
      // Only cities with votes or a head start can lead; fill the rest in list order.
      const live = new Set([...count.keys(), ...Object.keys(wishCounts).filter(id => known.has(id) && wishCounts[id] > 0)]);
      const rows = [...live].map(id => ({ id, votes: count.get(id) || 0, score: score(id) }));
      rows.sort((a, b) => b.score - a.score || (reached.get(a.id) || Infinity) - (reached.get(b.id) || Infinity));
      for (const id of cityIds) {
        if (rows.length >= n) break;
        if (!live.has(id)) rows.push({ id, votes: 0, score: 0 });
      }
      return rows.slice(0, n);
    };
    return {
      vote(userId, cityId) {
        if (!userId || !known.has(cityId)) return false;
        const key = String(userId);
        const before = votes.get(key);
        if (before === cityId) return true;
        if (before) bump(before, -1);
        votes.set(key, cityId);
        bump(cityId, 1);
        return true;
      },
      score,
      leaders,
      total: () => votes.size,
      winner(rand, presenterPick) {
        const top = leaders(cityIds.length);
        const best = top.length ? top[0].score : 0;
        const tied = top.filter(r => r.score === best).map(r => r.id);
        if (presenterPick && known.has(presenterPick) && (best === 0 || tied.includes(presenterPick))) return presenterPick;
        if (best === 0) return cityIds[Math.floor(rand() * cityIds.length) % cityIds.length];
        return tied[Math.floor(rand() * tied.length) % tied.length];
      }
    };
  }

  /* ------------------------------------------------------------- stamps */

  const TIER_RANK = { gold: 0, silver: 1, bronze: 2 };
  const byQuality = (a, b) =>
    (TIER_RANK[a.tier] ?? 2) - (TIER_RANK[b.tier] ?? 2) || (b.at || 0) - (a.at || 0);

  /* The five wishes stamped "Approved" in a city: the visitor's own wish first (when Santa flew there for it),
   * then the human-written wishes from that city (best tier, newest first), then the Wish Globe's handwritten
   * letters for that city. Never repeats, never more than five. */
  function deliveryFive(cityId, human, letters, firstId) {
    const out = [];
    const seen = new Set();
    const add = list => {
      for (const w of list) {
        if (out.length >= 5) return;
        if (!w || seen.has(w.id)) continue;
        seen.add(w.id);
        out.push(w);
      }
    };
    if (firstId) add(human.filter(w => w.id === firstId));
    add(human.filter(w => w.city === cityId).sort(byQuality));
    add(letters);
    return out;
  }

  /* n different letter numbers out of total (the Wish Globe's 150 handwritten letters), picked by a seeded
   * hash so a city always gets the same letters. hash(i) returns a non-negative integer for slot i. */
  function pickLetters(n, total, hash) {
    const out = [];
    if (!(total > 0)) return out;
    const used = new Set();
    for (let i = 0; i < Math.min(n, total); i++) {
      let k = Math.abs(Math.floor(hash(i))) % total;
      while (used.has(k)) k = (k + 1) % total;
      used.add(k);
      out.push(k);
    }
    return out;
  }

  /* 1234567 -> "1,234,567" without Intl (it runs every frame while the counter climbs). */
  function formatCount(value) {
    const s = String(Math.max(0, Math.round(value)));
    let out = '';
    for (let i = 0; i < s.length; i++) {
      if (i && (s.length - i) % 3 === 0) out += ',';
      out += s[i];
    }
    return out;
  }

  root.santaTrackerLogic = {
    createOpenTally, deliveryFive, pickLetters, formatCount,
    NORTH_POLE, TIMINGS, countdown, distanceKm, flightSecondsFor,
    createDirector, boostMultiplier, createGovernor
  };
})(typeof window !== 'undefined' ? window : globalThis);
