/* Claus Street: the offline Bot Floor. Twelve North Pole elf desks with their own habits (momentum chaser, carrot
 * hoarder, 10x degen intern, value whale...) and one grandma who buys and goes to knit send ordinary orders into the
 * engine. There are no surprise stampedes: the crowd only piles in when an Insider Tip goes public (pileIn), so a
 * visitor who read the tip first is already in. No DOM. Exposes window.ClausStreetBots.create(engine, data, rng);
 * call step(dt) every frame. */
window.ClausStreetBots = (() => {
  function create(engine, data, rng) {
    rng = rng || Math.random;
    const between = (a, b) => a + rng() * (b - a);
    const pick = list => list[Math.floor(rng() * list.length)];
    const ids = engine.ids();

    const bots = data.BOTS.map(def => {
      engine.addTrader({ id: def.id, name: def.name, handle: def.handle, desk: def.desk, bot: true });
      return { def, wait: between(0.4, def.pace[1]), entered: {} };
    });
    const byId = new Map(bots.map(b => [b.def.id, b]));

    const queue = []; // scheduled crowd orders: { at, bot, req }
    let clock = 0;

    /* One snapshot of every ticker's stats (price, change, buy/sell pressure, activity) per round of moves. */
    function look() {
      const out = {};
      ids.forEach(id => { out[id] = engine.stats(id); });
      return out;
    }

    const held = (bot, id) => {
      const tr = engine.trader(bot.def.id);
      return tr && tr.holdings[id] ? tr.holdings[id] : null;
    };
    const cash = bot => engine.trader(bot.def.id).cash;
    const gain = (bot, id) => {
      const h = held(bot, id);
      return h ? engine.price(id) / h.avg - 1 : 0;
    };
    const size = bot => between(bot.def.size[0], bot.def.size[1]);
    const buy = (bot, id, share) => engine.trade(bot.def.id, { kind: 'buy', ticker: id, pct: Math.min(1, share) });
    const sell = (bot, id, share) => engine.trade(bot.def.id, { kind: 'sell', ticker: id, pct: Math.min(1, share) });
    const option = (bot, id, dir, lev, share) =>
      engine.openOption(bot.def.id, { ticker: id, dir, lev, stake: Math.max(100, cash(bot) * share) });
    const holdingIds = bot => Object.keys(engine.trader(bot.def.id).holdings);

    const brains = {
      momentum(bot, m) {
        const hot = ids.slice().sort((a, b) => m[b].activity * Math.sign(m[b].buyShare - 0.5) - m[a].activity * Math.sign(m[a].buyShare - 0.5))[0];
        const losers = holdingIds(bot).filter(id => m[id].buyShare < 0.42 || gain(bot, id) < -0.04 || gain(bot, id) > 0.08);
        if (losers.length) return sell(bot, losers[0], 1);
        if (m[hot].buyShare > 0.55 && cash(bot) > 300) return buy(bot, hot, size(bot));
        if (rng() < 0.3) return buy(bot, pick(ids), size(bot) * 0.5);
      },
      hoarder(bot, m) {
        const id = 'CRRT';
        if (gain(bot, id) > 0.14 && rng() < 0.6) return sell(bot, id, 0.5);
        if (m[id].buyShare < 0.5 || rng() < 0.35) return buy(bot, id, size(bot));
      },
      degen(bot, m) {
        const id = rng() < 0.6 ? pick(bot.def.favs) : ids.slice().sort((a, b) => m[b].activity - m[a].activity)[0];
        const dir = m[id].buyShare >= 0.5 ? 'call' : 'put';
        if (cash(bot) < 200) {
          const h = holdingIds(bot);
          if (h.length) return sell(bot, pick(h), 1);
          return;
        }
        const flip = dir === 'call' ? 'put' : 'call';
        return option(bot, id, rng() < 0.25 ? flip : dir, rng() < 0.7 ? 10 : 5, size(bot));
      },
      whale(bot, m) {
        for (const id of holdingIds(bot)) if (gain(bot, id) > 0.05) return sell(bot, id, 1);
        const dip = ids.slice().sort((a, b) => m[a].price / data.TICKERS.find(t => t.id === a).base - m[b].price / data.TICKERS.find(t => t.id === b).base)[0];
        const ratio = m[dip].price / data.TICKERS.find(t => t.id === dip).base;
        if (ratio < 0.97 && cash(bot) > 1000) return buy(bot, dip, size(bot));
        if (rng() < 0.25 && cash(bot) > 1000) return buy(bot, pick(bot.def.favs), size(bot) * 0.6);
      },
      contrarian(bot, m) {
        for (const id of holdingIds(bot)) if (m[id].buyShare > 0.6 || gain(bot, id) > 0.05) return sell(bot, id, 1);
        const cold = ids.slice().sort((a, b) => m[a].buyShare - m[b].buyShare)[0];
        if (m[cold].buyShare < 0.45) return buy(bot, cold, size(bot));
        if (rng() < 0.3) return buy(bot, pick(ids), size(bot) * 0.5);
      },
      scalper(bot) {
        const h = holdingIds(bot);
        if (h.length && rng() < 0.65) return sell(bot, pick(h), 1);
        return buy(bot, pick(ids), size(bot));
      },
      doom(bot, m) {
        const mood = ids.reduce((s, id) => s + m[id].change, 0) / ids.length;
        if (mood < 0.005 || rng() < 0.3) return buy(bot, 'COAL', size(bot));
        if (held(bot, 'COAL')) return sell(bot, 'COAL', 0.5);
      },
      swing(bot, m) {
        const id = rng() < 0.7 ? pick(bot.def.favs) : pick(ids);
        if (rng() < 0.55) return option(bot, id, m[id].buyShare >= 0.5 ? 'call' : 'put', rng() < 0.5 ? 2 : 5, size(bot));
        const h = holdingIds(bot);
        if (h.length && rng() < 0.5) return sell(bot, pick(h), 1);
        return buy(bot, id, size(bot));
      },
      maxi(bot) {
        const g = gain(bot, 'WRAP');
        if (held(bot, 'WRAP') && (g > 0.12 || g < -0.08)) return sell(bot, 'WRAP', 1);
        if (cash(bot) > 500 && rng() < 0.6) return buy(bot, 'WRAP', rng() < 0.3 ? 1 : size(bot));
      },
      holder(bot) {
        if (cash(bot) > 400) return buy(bot, pick(bot.def.favs), size(bot));
      }
    };

    /* A tip just went public: a crowd of elves (never Grandma) piles in the way the news points. Up: they buy, and
     * take profit a little later. Down: anyone holding dumps, and the option desks pile into puts. */
    function pileIn(id, dir) {
      const crowd = bots.filter(b => !b.def.grandma).sort(() => rng() - 0.5).slice(0, 5 + Math.floor(rng() * 3));
      if (dir > 0) {
        crowd.forEach((bot, i) => queue.push({ at: clock + 0.25 + i * between(0.3, 0.6), bot, req: { kind: 'buy', ticker: id, pct: between(0.25, 0.55) } }));
        const at = clock + between(10, 16);
        crowd.slice(0, 4).forEach((bot, i) => queue.push({ at: at + i * between(0.4, 0.8), bot, req: { kind: 'sell', ticker: id, pct: 1 } }));
      } else {
        bots.forEach(bot => { if (!bot.def.grandma && held(bot, id)) queue.push({ at: clock + 0.2 + rng() * 1.6, bot, req: { kind: 'sell', ticker: id, pct: 1 } }); });
        crowd.slice(0, 3).forEach((bot, i) => queue.push({ at: clock + 0.4 + i * between(0.4, 0.7), bot, req: { kind: 'put', ticker: id } }));
      }
    }

    function step(dt) {
      const phase = engine.clock().phase;
      if (phase === 'closed') return;
      clock += dt;
      const hurry = phase === 'power' ? 0.65 : 1;

      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i];
        if (q.at > clock) continue;
        queue.splice(i, 1);
        if (q.req.kind === 'put') option(q.bot, q.req.ticker, 'put', rng() < 0.5 ? 10 : 5, 0.3);
        else engine.trade(q.bot.def.id, q.req);
      }

      let market = null;
      bots.forEach(bot => {
        bot.wait -= dt;
        if (bot.wait > 0) return;
        bot.wait = between(bot.def.pace[0], bot.def.pace[1]) * hurry;
        market = market || look();
        const brain = brains[bot.def.style];
        if (brain) brain(bot, market);
      });
    }

    function dispose() {
      queue.length = 0;
      bots.forEach(b => engine.removeTrader(b.def.id));
    }

    return { step, dispose, pileIn };
  }

  return { create };
})();
