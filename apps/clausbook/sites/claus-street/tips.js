/* Claus Street: Insider Tips. Instead of surprise stampedes, a breaking North Pole rumor lands on the visitor's
 * wire with a head start: a live countdown until the elves hear it. At 0s it goes PUBLIC ON THE FLOOR, the price
 * runs the way the rumor points (engine.shock) and the elf desks pile in (bots.pileIn). Reading the clue right
 * and getting in early is the skill. No DOM. Exposes window.ClausStreetTips.create(engine, bots, data, rng, opts);
 * call step(dt) every frame and drain() for { type: 'tip' | 'tip-public' | 'tip-done' | 'tip-cancel', tip }. */
window.ClausStreetTips = (() => {
  const FIRST_WAIT = 5;          // seconds after the opening bell before the first tip
  const PUBLIC_HOLD = 5.5;       // how long the PUBLIC card stays up
  const GAP = [8, 14];           // quiet seconds between tips
  const SHOCK_SECONDS = 2.6;

  function create(engine, bots, data, rng, opts) {
    rng = rng || Math.random;
    opts = opts || {};
    const between = (a, b) => a + rng() * (b - a);
    const all = data.RUMORS.map((_, i) => i);
    let bag = Array.isArray(opts.bag) ? opts.bag.filter(i => i >= 0 && i < all.length) : [];
    let phase = 'idle';
    let wait = FIRST_WAIT;
    let tip = null;
    let serial = 0;
    let count = 0;
    const events = [];

    function shuffle(list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    }

    /* A shuffled bag that survives between sessions (saved through opts.save), so a returning visitor keeps getting
     * rumors they have not seen. The first tip of a session is always an easy one, to teach the loop. */
    function draw() {
      if (!bag.length) bag = shuffle(all.slice());
      let at = 0;
      if (count === 0) {
        const easy = bag.findIndex(i => data.RUMORS[i].lvl <= 4.5);
        if (easy >= 0) at = easy;
      }
      const pick = bag.splice(at, 1)[0];
      if (opts.save) opts.save(bag.slice());
      return pick;
    }

    function launch() {
      const rumor = data.RUMORS[draw()];
      const level = data.TIP_LEVELS.find(l => rumor.lvl <= l.max) || data.TIP_LEVELS[data.TIP_LEVELS.length - 1];
      const total = data.TIP_SECONDS[rumor.lvl] || 10;
      tip = {
        id: ++serial, text: rumor.text, lvl: rumor.lvl, tag: level.tag, style: data.RUMOR_STYLES[rumor.style] || '',
        moves: rumor.moves.map(m => ({ t: m.t, dir: m.dir })), total, left: total, move: level.move, first: count === 0
      };
      count++;
      phase = 'live';
      events.push({ type: 'tip', tip });
    }

    function reveal() {
      const paired = tip.moves.length > 1;
      tip.moves.forEach(m => {
        engine.shock(m.t, m.dir, tip.move * (paired ? 0.85 : 1) * between(0.9, 1.15), SHOCK_SECONDS);
        bots.pileIn(m.t, m.dir);
      });
      const said = tip.moves.map(m => `${m.t} ${m.dir > 0 ? 'UP' : 'DOWN'}`).join(', ');
      engine.pushWire('tip', 3, tip.moves[0].t, `PUBLIC ON THE FLOOR: ${tip.text} (${said})`);
      tip.left = 0;
      phase = 'public';
      wait = PUBLIC_HOLD;
      events.push({ type: 'tip-public', tip });
    }

    function step(dt) {
      const c = engine.clock();
      if (c.phase === 'closed') {
        if (phase === 'live') events.push({ type: 'tip-cancel', tip });
        if (phase !== 'idle') { phase = 'idle'; tip = null; }
        return;
      }
      if (phase === 'idle') {
        wait -= dt;
        // never start a tip that could not finish before the closing bell
        if (wait <= 0 && (c.left == null || c.left > 22)) launch();
      } else if (phase === 'live') {
        tip.left = Math.max(0, tip.left - dt);
        if (tip.left <= 0) reveal();
      } else if (phase === 'public') {
        wait -= dt;
        if (wait <= 0) {
          events.push({ type: 'tip-done', tip });
          phase = 'idle';
          tip = null;
          wait = between(GAP[0], GAP[1]) * (c.phase === 'power' ? 0.7 : 1);
        }
      }
    }

    /* A fresh opening bell: forget the old tip, start counting again, first tip shortly. */
    function restart() {
      if (phase === 'live') events.push({ type: 'tip-cancel', tip });
      phase = 'idle';
      tip = null;
      count = 0;
      wait = FIRST_WAIT;
    }

    return {
      step, restart,
      drain: () => events.splice(0, events.length),
      current: () => tip,
      phase: () => phase,
      count: () => count
    };
  }

  return { create };
})();
