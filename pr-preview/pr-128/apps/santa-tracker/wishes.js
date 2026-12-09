/* Santa Tracker: the wish book. Every wish the Tracker shows is a Wishlist Globe wish:
 *   - human-written wishes ('wishes.live': foyer visitors who used "Leave a wish", and phones in class), each one
 *     living in the same real house the Globe gives it (picked from the wish id, exactly like the Globe does);
 *   - the Globe's 150 handwritten letters (core/world/data-wishes.js), read by the same kids in the same houses
 *     the Globe shows, through the shared world's own letter code (places.wishFor).
 * No made-up wishes. Offline the human list is just this laptop's visitors.
 *
 * createSantaTrackerWishes({ ctx, places, geo, logic }) -> {
 *   human()            human wishes, oldest first, each with `city` = a shared-world city id
 *   counts()           { cityId: number of human wishes }
 *   onChange(fn)       called after 'wishes.live' changes
 *   mineFor(name)      the visitor's own foyer wish, or null
 *   stampsFor(city, first)     the five wishes stamped "Approved" there
 *   lightsFor(city, firstId)   [{ lat, lon, mine }] the wish lights that turn gold at the drop
 * } */
function createSantaTrackerWishes({ ctx, places, geo, logic }) {
  const WORLD = window.NoelWorld || {};
  const curated = (WORLD.WISHES && WORLD.WISHES.curated) || [];
  const TOTAL = curated.length;

  /* ------------------------------------------------------------ human-written wishes */

  let human = [];
  let counts = {};
  const listeners = [];

  // The same city the Wishlist Globe puts a wish in (guestbook.js cityOf).
  const cityOf = w => places.cityFor(w.city, w.lat, w.lon, 250) || places.cityFor('vancouver');

  function read(list) {
    human = (Array.isArray(list) ? list : []).filter(w =>
      w && !w.pretend && typeof w.lat === 'number' && typeof w.lon === 'number' && w.text).map(w => {
      const c = cityOf(w);
      return c ? Object.assign({}, w, { city: c.id, cityName: c.name, country: c.country }) : null;
    }).filter(Boolean);
    counts = {};
    human.forEach(w => { counts[w.city] = (counts[w.city] || 0) + 1; });
    listeners.forEach(fn => fn());
  }
  read(ctx.state.get('wishes.live'));
  ctx.state.watch('wishes.live', read);

  function mineFor(name) {
    if (!name) return null;
    const key = String(name).toLowerCase();
    let mine = null;
    human.forEach(w => { if (w.source === 'foyer' && String(w.username).toLowerCase() === key) mine = w; });
    return mine;
  }

  /* ------------------------------------------------------------ houses (the Globe's own picks) */

  const houseCache = new Map();

  /* Walk a city's kid tree with a seeded coin, exactly like Wishlist Globe's guestbook.js kidFor(). */
  function walk(city, seed) {
    if (!geo.land.ready) return null;
    let node;
    try { node = places.rootOf(city); } catch (error) { return null; }
    const rnd = geo.rng(geo.hash(seed));
    for (let guard = 0; guard < 24 && node; guard++) {
      const ch = places.children(node);
      if (!ch || !ch.length) return null;
      if (ch[0].leaf) return ch[Math.floor(rnd() * ch.length)];
      let r = rnd() * node.count, i;
      for (i = 0; i < ch.length; i++) { r -= ch[i].count; if (r <= 0) break; }
      node = ch[Math.min(i, ch.length - 1)];
    }
    return null;
  }

  /* Where a human wish lives: the same house the Globe paints the visitor's name on. */
  function houseOf(w) {
    const hit = houseCache.get(w.id);
    if (hit) return hit;
    const city = places.cityFor(w.city);
    const kid = city ? walk(city, 'guest:' + w.id) : null;
    if (!kid) return { lat: w.lat, lon: w.lon };
    const at = { lat: kid.lat, lon: kid.lon };
    houseCache.set(w.id, at);
    return at;
  }

  /* ------------------------------------------------------------ the Globe's handwritten letters */

  const letterCache = new Map();

  function letterCount(city) {
    return Math.max(3, Math.min(12, Math.round(3 + 9 * Math.sqrt((city.kids || 0) / 300000))));
  }

  /* The letters read in a city: real kids (same names and houses as on the Globe), each holding one of the 150
   * handwritten letters, rendered by the shared world's letter code. Before the land map is ready the kids are
   * placeholders in the city centre (same names list), and nothing is cached. */
  function lettersFor(city) {
    const hit = letterCache.get(city.id);
    if (hit) return hit;
    const ready = geo.land.ready;
    const n = letterCount(city);
    const picks = logic.pickLetters(n, TOTAL, i => geo.hash('tracker-letter:' + city.id + '#' + i));
    const seen = new Set();
    const out = [];
    picks.forEach((index, i) => {
      let kid = ready ? walk(city, 'tracker-kid:' + city.id + '#' + i) : null;
      if (kid && seen.has(kid.id)) kid = walk(city, 'tracker-kid:' + city.id + '#' + i + 'b');
      if (!kid || seen.has(kid.id)) {
        const seed = geo.hash('tracker-kid:' + city.id + '#' + i);
        const rnd = geo.rng(seed);
        kid = {
          id: 'tracker/' + city.id + '#' + i, name: places.nameFor(city.names, seed),
          place: city.name, country: city.country,
          lat: city.lat + (rnd() - 0.5) * 0.06, lon: city.lon + (rnd() - 0.5) * 0.06
        };
      }
      seen.add(kid.id);
      const store = { v: 1, claims: {}, order: [kid.id], stars: {}, opened: 0 };
      store.claims[kid.id] = index;
      const letter = places.wishFor(kid, store);
      out.push({
        id: 'letter:' + city.id + '#' + index,
        letter: true, index,
        username: kid.name, age: letter.age,
        items: letter.items || [], note: letter.note || '',
        city: city.id, cityName: city.name, country: city.country,
        lat: kid.lat, lon: kid.lon
      });
    });
    if (ready) letterCache.set(city.id, out);
    return out;
  }

  /* ------------------------------------------------------------ what a drop shows */

  /* first: the visitor's own wish object (or null), always stamped first even before 'wishes.live' catches up */
  function stampsFor(city, first) {
    let list = human;
    if (first && !human.some(w => w.id === first.id)) {
      const c = cityOf(first);
      list = [Object.assign({}, first, c ? { city: c.id, cityName: c.name, country: c.country } : {})].concat(human);
    }
    return logic.deliveryFive(city.id, list, TOTAL ? lettersFor(city) : [], first && first.id);
  }

  function lightsFor(city, firstId) {
    const own = human.filter(w => w.city === city.id).map(w => {
      const at = houseOf(w);
      return { lat: at.lat, lon: at.lon, mine: w.id === firstId };
    });
    const letters = TOTAL ? lettersFor(city).map(w => ({ lat: w.lat, lon: w.lon, mine: false })) : [];
    return own.concat(letters);
  }

  ctx.cleanup(() => { houseCache.clear(); letterCache.clear(); listeners.length = 0; });

  return {
    human: () => human,
    counts: () => counts,
    onChange: fn => { listeners.push(fn); },
    mineFor,
    stampsFor,
    lightsFor,
    total: TOTAL
  };
}
