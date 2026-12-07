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

  const TIMINGS = Object.freeze({ intro: 3, vote: 15, lock: 1.5, fly: 10, drop: 10 });
  const NEXT = { intro: 'vote', vote: 'lock', lock: 'fly', fly: 'drop', drop: 'vote' };

  function createDirector({ timings = TIMINGS, onPhase }) {
    let phase = 'intro';
    let round = 0;
    let elapsed = 0;
    const advance = () => {
      phase = NEXT[phase];
      if (phase === 'vote') round += 1;
      if (onPhase) onPhase(phase, round);
    };
    const director = {
      get phase() { return phase; },
      get round() { return round; },
      get progress() { return Math.min(1, elapsed / timings[phase]); },
      update(dt, speed = 1) {
        elapsed += dt * (phase === 'fly' ? speed : 1);
        while (elapsed >= timings[phase]) {
          elapsed -= timings[phase];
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

  root.santaTrackerLogic = {
    NORTH_POLE, TIMINGS, countdown, cityId, toCities, distanceKm, pickOptions, createTally,
    createDirector, boostMultiplier, createGovernor
  };
})(typeof window !== 'undefined' ? window : globalThis);
