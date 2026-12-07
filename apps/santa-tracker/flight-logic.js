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

  const BANDS = [null, [2500, 6500], [7000, Infinity]];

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

    take(free().slice(0, 6));
    BANDS.slice(1).forEach(([lo, hi]) => {
      const left = free();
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

  root.santaTrackerLogic = {
    NORTH_POLE, countdown, cityId, toCities, distanceKm, pickOptions, createTally
  };
})(typeof window !== 'undefined' ? window : globalThis);
