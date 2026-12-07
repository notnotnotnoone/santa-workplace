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

  function cityId(name) {
    return String(name).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function toCities(route) {
    return route.map(([name, lat, lon]) => ({ id: cityId(name), name, lat, lon }));
  }

  function distanceKm(a, b) {
    const dLat = (b.lat - a.lat) * RAD;
    const dLon = (b.lon - a.lon) * RAD;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }


  function pickOptions(cities, from, visited, rand) {
    const here = cities.filter(c => distanceKm(from, c) >= 1);
    let pool = here.filter(c => !visited.has(c.id));
    if (pool.length < 3) pool = here;
    const ranked = pool.map(c => ({ c, d: distanceKm(from, c) })).sort((a, b) => a.d - b.d);
    const chosen = [];
    const take = list => {
      const pick = list[Math.floor(rand() * list.length) % list.length];
      chosen.push(pick);
      return pick;
    };
    const free = () => ranked.filter(r => !chosen.includes(r));

    const near = take(free().slice(0, 6));
    // Bands sit relative to the nearest hop, so a start far from everything (the Pole) still spreads out.
    const bands = [[near.d + 2000, near.d + 6000], [Math.max(7000, near.d + 6500), Infinity]];
    bands.forEach(([lo, hi]) => {
      const spaced = free().filter(r => chosen.every(c => distanceKm(c.c, r.c) > 1500));
      const left = spaced.length ? spaced : free();
      const inBand = left.filter(r => r.d >= lo && r.d < hi);
      if (inBand.length) take(inBand);
      else {
        const gap = r => (r.d < lo ? lo - r.d : r.d >= hi ? r.d - hi : 0);
        take([left.reduce((best, r) => (gap(r) < gap(best) ? r : best))]);
      }
    });
    return chosen.sort((a, b) => a.d - b.d).map(r => r.c);
  }

  /* -------------------------------------------------------------- tally */

  function createTally(optionIds) {
    const ids = optionIds.slice();
    const votes = new Map();
    const counts = () => {
      const out = {};
      ids.forEach(id => { out[id] = 0; });
      votes.forEach(id => { out[id] += 1; });
      return out;
    };
    return {
      vote(userId, choice) {
        if (!userId || !ids.includes(choice)) return false;
        votes.set(String(userId), choice);
        return true;
      },
      counts,
      total: () => votes.size,
      winner(rand, presenterPick) {
        const c = counts();
        const top = Math.max(...ids.map(id => c[id]));
        const leaders = ids.filter(id => c[id] === top);
        if (presenterPick && leaders.includes(presenterPick)) return presenterPick;
        return leaders[Math.floor(rand() * leaders.length) % leaders.length];
      }
    };
  }

  /* ----------------------------------------------------------- director */

  const TIMINGS = Object.freeze({ intro: 3, vote: 15, lock: 1.5, fly: 10, drop: 10, stamps: 4.5 });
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

  function createGovernor({ levels = 3 } = {}) {
    let level = levels - 1;
    let samples = [];   // frame times in seconds since the last change
    let span = 0;       // seconds covered by samples
    const mean = window => {
      let sum = 0, n = 0;
      for (let i = samples.length - 1; i >= 0 && sum < window; i--) { sum += samples[i]; n++; }
      return n ? sum / n : 0;
    };
    const change = to => { level = to; samples = []; span = 0; };
    return {
      sample(dt) {
        if (!(dt > 0) || dt > 0.25) return level; // tab switches and stalls say nothing about the GPU
        samples.push(dt);
        span += dt;
        if (span > 8) span -= samples.shift();
        if (span >= 3 && level > 0 && mean(2) > 0.022) change(level - 1);
        else if (span >= 6 && level < levels - 1 && mean(6) < 0.014) change(level + 1);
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

  function bestFive(cityId, cities, wishes, pretend) {
    const home = cities.find(c => c.id === cityId);
    const where = new Map(cities.map(c => [c.id, c]));
    const out = [];
    const seen = new Set();
    const add = list => {
      for (const w of list) {
        if (out.length >= 5) return;
        if (seen.has(w.id)) continue;
        seen.add(w.id);
        out.push(w);
      }
    };
    add(wishes.filter(w => w.city === cityId).sort(byQuality));
    if (out.length < 5 && home) {
      const others = wishes.filter(w => w.city !== cityId).map(w => {
        const c = where.get(w.city) || (Number.isFinite(w.lat) ? w : null);
        return { w, d: c ? distanceKm(home, c) : Infinity };
      });
      others.sort((a, b) => a.d - b.d || byQuality(a.w, b.w));
      add(others.map(o => o.w));
    }
    add(pretend.filter(w => w.city === cityId));
    add(pretend);
    return out;
  }

  root.santaTrackerLogic = {
    createOpenTally, bestFive,
    NORTH_POLE, TIMINGS, countdown, cityId, toCities, distanceKm, pickOptions, createTally,
    createDirector, boostMultiplier, createGovernor
  };
})(typeof window !== 'undefined' ? window : globalThis);
