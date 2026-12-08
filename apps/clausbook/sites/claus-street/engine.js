/* Claus Street: the Market Engine. Pure and DOM-free: an instant-fill liquidity pool per ticker, 2-second
 * OHLCV candles, share positions (long or short, 1x to 10x on margin, with a liquidation rule), 20-second
 * leveraged options, the leaderboard, and the crowd-event wire that turns real trades into headlines. Driven entirely by tick(dt) and the order calls, with an injected
 * rng, so the same inputs always give the same market. Exposes window.ClausStreetEngine.create(). */
window.ClausStreetEngine = (() => {
  const CANDLE_SECONDS = 2;
  const MAX_CANDLES = 900;
  const BASE_DEPTH = 240000;     // $ of notional that moves a depth-1 ticker by 100% (before clamps)
  const ORDER_CLAMP = 0.045;     // one order never moves a price more than 4.5%
  const PRICE_FLOOR = 0.5;
  const SLIP = 0.0015;           // on mega orders and quick round-trips
  const MEGA_ORDER = 4000;
  const COOLDOWN = 0.35;         // seconds between one trader's orders
  const OPTION_SECONDS = 20;
  const OPTION_HEDGE = 0.4;      // share of leveraged notional pushed into the pool when an option opens
  const OPTION_CAP = 8;          // a contract never pays more than 8x its stake
  const LIQUIDATE_AT = -0.95;
  const MAX_OPTIONS = 2;
  const LEVERAGES = [2, 5, 10];
  const SHARE_LEVERAGES = [1, 2, 5, 10];
  const KEEP = 0.1;              // a margin trade is closed by the floor when only 10% of its margin is left
  const CALL_AT = 0.4;           // ...and gets a margin-call warning when it falls under 40%
  const CALL_CLEAR = 0.6;        // the warning re-arms once it recovers above 60%
  // Share orders. One position per ticker per trader: buy/sell work a long, short/cover work a short.
  const KINDS = {
    buy: { side: 'long', open: true, dir: 1 },
    sell: { side: 'long', open: false, dir: -1 },
    short: { side: 'short', open: true, dir: -1 },
    cover: { side: 'short', open: false, dir: 1 }
  };
  const WIRE_GAP = 2.5;          // seconds between headlines
  const WINDOW = 6;              // seconds for squeeze / dump detection

  const fmtMoney = v => '$' + Math.round(v).toLocaleString('en-US');
  const pct = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';

  function create(opts) {
    const data = opts.data;
    const rng = opts.rng || Math.random;
    const t0 = opts.epoch || 0;                 // ms timestamp of the session's first candle
    const offline = opts.offline !== false;
    const squeezeMin = opts.squeezeMin || (offline ? 5 : 10);
    const depthScale = opts.depthScale || 1;   // >1 = a calmer floor: ordinary orders move prices less (news shocks are unaffected)
    const dumpPct = opts.dumpPct || (offline ? 0.055 : 0.07);
    const sessionSeconds = opts.sessionSeconds || data.SESSION_SECONDS;
    const powerSeconds = opts.powerSeconds || data.POWER_HOUR_SECONDS;

    let time = 0;
    const tickers = {};
    const order = [];
    const traders = new Map();
    const options = [];
    const events = [];
    let nextContract = 1;
    let wire = [];
    let wireClock = 0;
    let lastPrint = null;
    let leaderId = null;
    let leaderCooldown = 0;
    const shocks = [];         // news moves in flight: the floor hearing an Insider Tip
    const session = { phase: 'open', start: 0, free: false, closedAt: 0, number: 1 };

    /* ---------------------------------------------------------------- tickers */

    data.TICKERS.forEach(def => {
      const tk = {
        id: def.id, def, price: def.base, open: def.base, anchor: def.base,
        candles: [], cur: null, idx: 0,
        recent: [],          // trades in the last 30 s: { t, side, value, trader }
        samples: [],         // { t, price } every 0.5 s for the last 8 s
        buyPress: 0, sellPress: 0,
        hi: def.base, lo: def.base,
        lastTrade: -99, lastMicro: 0, squeezeCool: 0, dumpCool: 0
      };
      seedHistory(tk);
      tickers[def.id] = tk;
      order.push(def.id);
    });

    /* A pre-market random walk that lands exactly on the base price, so the chart is full on frame one. */
    function seedHistory(tk) {
      const n = opts.history || 140;
      const raw = [];
      let p = 1;
      for (let i = 0; i < n; i++) {
        const o = p;
        const drift = (rng() - 0.5) * 0.012 * tk.def.vol + Math.sin(i / 9) * 0.0012;
        const c = Math.max(0.2, o * (1 + drift));
        const h = Math.max(o, c) * (1 + rng() * 0.004 * tk.def.vol);
        const l = Math.min(o, c) * (1 - rng() * 0.004 * tk.def.vol);
        raw.push({ o, h, l, c, v: 800 + rng() * 5200 * tk.def.depth });
        p = c;
      }
      const k = tk.def.base / p;
      for (let i = 0; i < n; i++) {
        const r = raw[i];
        tk.candles.push({
          timestamp: t0 + (i - n) * CANDLE_SECONDS * 1000,
          open: r.o * k, high: r.h * k, low: r.l * k, close: r.c * k, volume: Math.round(r.v)
        });
      }
      tk.idx = 0;
      tk.cur = { timestamp: t0, open: tk.def.base, high: tk.def.base, low: tk.def.base, close: tk.def.base, volume: 0 };
    }

    function depthOf(tk) {
      return BASE_DEPTH * depthScale * tk.def.depth * Math.max(1, traders.size / 12);
    }

    function setPrice(tk, p) {
      p = Math.max(PRICE_FLOOR, p);
      if (!Number.isFinite(p)) return;
      tk.price = p;
      const c = tk.cur;
      c.close = p;
      if (p > c.high) c.high = p;
      if (p < c.low) c.low = p;
      if (session.phase !== 'closed') {
        if (p > tk.hi) tk.hi = p;
        if (p < tk.lo) tk.lo = p;
      }
    }

    function impact(tk, value, sign) {
      const d = Math.min(ORDER_CLAMP, value / depthOf(tk));
      setPrice(tk, tk.price * (1 + sign * d));
    }

    function rollCandles() {
      const idx = Math.floor(time / CANDLE_SECONDS);
      order.forEach(id => {
        const tk = tickers[id];
        while (tk.idx < idx) {
          tk.candles.push(tk.cur);
          if (tk.candles.length > MAX_CANDLES) tk.candles.shift();
          tk.idx++;
          const p = tk.price;
          tk.cur = { timestamp: t0 + tk.idx * CANDLE_SECONDS * 1000, open: p, high: p, low: p, close: p, volume: 0 };
        }
      });
    }

    /* ---------------------------------------------------------------- traders */

    function addTrader(info) {
      if (traders.has(info.id)) return traders.get(info.id);
      const tr = {
        id: info.id, name: info.name, handle: info.handle, desk: info.desk || '', bot: !!info.bot,
        cash: data.START_CASH, holdings: {}, lastOrder: -99, lastSide: {}, realized: 0
      };
      traders.set(info.id, tr);
      return tr;
    }

    function removeTrader(id) { traders.delete(id); }

    function optionValue(o) {
      const tk = tickers[o.ticker];
      let move = (tk.price - o.entry) / o.entry;
      if (o.dir === 'put') move = -move;
      const pnl = o.stake * o.lev * move;
      return { pnl, value: Math.min(o.stake * OPTION_CAP, Math.max(0, o.stake + pnl)) };
    }

    /* A share position: { side: 'long'|'short', qty, avg, lev, margin }. `margin` is the cash you put in; the rest
     * of the position (lev - 1 times as much) is borrowed. Its equity is margin plus profit, and it is what the
     * position adds to your net worth. A plain 1x long is just owning shares: equity = qty * price, no liquidation. */
    const sideOf = h => (h.side === 'short' ? -1 : 1);
    const onMargin = h => h.side === 'short' || h.lev > 1;
    const equityOf = (h, price) => h.margin + sideOf(h) * h.qty * (price - h.avg);
    /* The price where equity falls to KEEP of the margin: avg -/+ 90% of the margin spread over the shares.
     * For a fresh position that is a 90%/lev move against you (10x: 9%, 5x: 18%, 2x: 45%, 1x short: +90%). */
    const liqOf = h => (onMargin(h) ? Math.max(0, h.avg - sideOf(h) * (1 - KEEP) * h.margin / h.qty) : null);

    function netWorth(id) {
      const tr = traders.get(id);
      if (!tr) return 0;
      let w = tr.cash;
      for (const t in tr.holdings) w += Math.max(0, equityOf(tr.holdings[t], tickers[t].price));
      options.forEach(o => { if (o.trader === id && o.status === 'open') w += optionValue(o).value; });
      return w;
    }

    function viewOf(h, id) {
      const price = tickers[id].price;
      const eq = equityOf(h, price);
      const liq = liqOf(h);
      return {
        ticker: id, side: h.side, qty: h.qty, avg: h.avg, lev: h.lev, margin: h.margin, levered: onMargin(h),
        equity: Math.max(0, eq), pnl: eq - h.margin, ret: (eq - h.margin) / h.margin, value: h.qty * price,
        liq, toLiq: liq == null ? null : Math.abs(price - liq) / price,
        health: onMargin(h) ? Math.max(0, Math.min(1, (eq / h.margin - KEEP) / (1 - KEEP))) : 1,
        call: !!h.call, opened: h.opened
      };
    }

    function position(traderId, id) {
      const tr = traders.get(traderId);
      const h = tr && tr.holdings[id];
      return h ? viewOf(h, id) : null;
    }

    function positions(traderId) {
      const tr = traders.get(traderId);
      if (!tr) return [];
      return order.filter(id => tr.holdings[id]).map(id => viewOf(tr.holdings[id], id));
    }

    function guard(tr, now) {
      if (!tr) return 'unknown trader';
      if (session.phase === 'closed') return 'closed';
      if (now - tr.lastOrder < COOLDOWN) return 'cooldown';
      return null;
    }

    /* ---------------------------------------------------------------- orders */

    /* Your own orders move the market for everyone else, but never pay you: when a trader's order pushes a price, that
     * trader's own position and open options on the ticker are re-based by the same move. So buying in four chunks
     * cannot pump your first chunk, and a big order cannot mark itself up. */
    function push(tk, value, dir, tr) {
      const before = tk.price;
      impact(tk, value, dir);
      const after = tk.price;
      if (!tr || after === before) return;
      const h = tr.holdings[tk.id];
      if (h) h.avg += after - before;
      options.forEach(o => { if (o.trader === tr.id && o.ticker === tk.id && o.status === 'open') o.entry *= after / before; });
    }

    const VERB = { buy: 'bought', sell: 'sold', short: 'shorted', cover: 'covered' };

    /* req: { kind: 'buy'|'sell'|'short'|'cover', ticker, pct, lev }. Opening kinds (buy, short) put `pct` of your cash
     * in as margin at `lev` (adding to a position keeps its leverage); closing kinds (sell, cover) close `pct` of it. */
    function trade(traderId, req) {
      const tr = traders.get(traderId);
      const err = guard(tr, time);
      if (err) return { ok: false, reason: err };
      const tk = tickers[req && req.ticker];
      if (!tk) return { ok: false, reason: 'ticker' };
      const share = Number(req.pct);
      if (!(share > 0 && share <= 1)) return { ok: false, reason: 'size' };
      if (!Object.prototype.hasOwnProperty.call(KINDS, req.kind)) return { ok: false, reason: 'kind' };
      const k = KINDS[req.kind];
      const h = tr.holdings[tk.id];
      if (h && h.side !== k.side) return { ok: false, reason: h.side }; // 'long' / 'short': close the other side first

      const flow = k.dir > 0 ? 'buy' : 'sell';
      const last = tr.lastSide[tk.id];
      const roundTrip = !!last && last.side !== flow && time - last.t < 3;
      const before = tk.price;
      let qty, fill, notional, margin, lev, pnl = 0, back = 0, closed = false;
      if (k.open) {
        lev = h ? h.lev : (req.lev == null ? 1 : Number(req.lev));
        if (SHARE_LEVERAGES.indexOf(lev) < 0) return { ok: false, reason: 'leverage' };
        margin = tr.cash * share;
        if (margin < 1) return { ok: false, reason: 'cash' };
        notional = margin * lev;
        const slip = notional >= MEGA_ORDER || roundTrip ? SLIP : 0;
        push(tk, notional, k.dir, tr);
        fill = tk.price * (1 + k.dir * slip);
        qty = notional / fill;
        const pos = h || { side: k.side, qty: 0, avg: 0, lev, margin: 0, opened: time, call: false };
        pos.avg = (pos.qty * pos.avg + qty * fill) / (pos.qty + qty);
        pos.qty += qty;
        pos.margin += margin;
        tr.holdings[tk.id] = pos;
        tr.cash -= margin;
      } else {
        if (!h || h.qty <= 1e-9) return { ok: false, reason: k.side === 'long' ? 'shares' : 'noshort' };
        lev = h.lev;
        const frac = share >= 0.999 ? 1 : share;
        qty = h.qty * frac;
        notional = qty * before;
        const slip = notional >= MEGA_ORDER || roundTrip ? SLIP : 0;
        fill = before * (1 + k.dir * slip);
        margin = h.margin * frac;
        pnl = sideOf(h) * qty * (fill - h.avg);
        back = Math.max(0, margin + pnl);
        tr.realized += pnl;
        tr.cash += back;
        if (frac >= 1 || h.qty - qty <= 1e-6) { delete tr.holdings[tk.id]; closed = true; }
        else { h.qty -= qty; h.margin -= margin; }
        push(tk, notional, k.dir, tr);
      }
      if (tr.cash < 0) tr.cash = 0;
      tr.lastOrder = time;
      tr.lastSide[tk.id] = { side: flow, t: time };

      record(tk, flow, notional, tr);
      events.push({ type: 'fill', trader: tr.id, side: req.kind, flow, ticker: tk.id, qty, price: fill, value: notional, margin, lev, pnl, back, closed, move: tk.price / before - 1 });

      const worth = netWorth(tr.id);
      const levTag = lev > 1 ? ` at ${lev}x` : '';
      if ((notional >= MEGA_ORDER || (notional >= 1500 && notional >= 0.4 * worth)) && time - (tr.lastWhale || -99) > 12) {
        tr.lastWhale = time;
        const what = `${tk.def.name.toUpperCase()} (${tk.id})`;
        pushWire('whale', 2, tk.id, {
          buy: `WHALE ALERT: @${tr.handle} just dropped ${fmtMoney(notional)} into ${what}${levTag}`,
          sell: `WHALE ALERT: @${tr.handle} just dumped ${fmtMoney(notional)} of ${what}`,
          short: `WHALE ALERT: @${tr.handle} just shorted ${fmtMoney(notional)} of ${what}${levTag}`,
          cover: `WHALE ALERT: @${tr.handle} just covered a ${fmtMoney(notional)} ${tk.id} short`
        }[req.kind]);
      }
      if (notional >= 600 && (!lastPrint || notional >= lastPrint.value || time - lastPrint.t > 4)) {
        lastPrint = { t: time, value: notional, text: `@${tr.handle} ${VERB[req.kind]} ${fmtMoney(notional)} of ${tk.id}${levTag} at $${fill.toFixed(2)}`, ticker: tk.id };
      }
      return { ok: true, side: req.kind, ticker: tk.id, qty, price: fill, value: notional, margin, lev, pnl, back, closed };
    }

    /* Every tick: a margin trade whose equity is down to KEEP of its margin is closed by the floor at the market
     * price, and you get back what is left (never less than zero: your loss stops at what you put in). Crossing
     * CALL_AT first raises a margin call so the player sees it coming. Frozen while the market is closed. */
    function checkMargin() {
      if (session.phase === 'closed') return;
      traders.forEach(tr => {
        for (const id in tr.holdings) {
          const h = tr.holdings[id];
          if (!onMargin(h)) continue;
          const tk = tickers[id];
          const eq = equityOf(h, tk.price);
          if (eq <= KEEP * h.margin + 1e-9) { liquidate(tr, tk, h, eq); continue; }
          if (!h.call && eq <= CALL_AT * h.margin) {
            h.call = true;
            events.push({ type: 'margin-call', trader: tr.id, ticker: id, side: h.side, lev: h.lev, liq: liqOf(h), price: tk.price });
          } else if (h.call && eq > CALL_CLEAR * h.margin) {
            h.call = false;
          }
        }
      });
    }

    function liquidate(tr, tk, h, eq) {
      const price = tk.price;
      const back = Math.max(0, eq);
      tr.cash += back;
      tr.realized += back - h.margin;
      delete tr.holdings[tk.id];
      // the floor sells a long out / buys a short back, which moves the price: a short squeeze can cascade
      const dir = h.side === 'short' ? 1 : -1;
      const notional = h.qty * price;
      push(tk, notional, dir, tr);
      record(tk, dir > 0 ? 'buy' : 'sell', notional, tr);
      events.push({ type: 'liquidated', trader: tr.id, ticker: tk.id, side: h.side, lev: h.lev, qty: h.qty, margin: h.margin, back, price });
      const lost = h.margin - back;
      if (lost >= 1000 && (h.lev >= 5 || lost >= 2500)) {
        pushWire('liquidation', 3, tk.id, h.side === 'short'
          ? `SHORT SQUEEZE: @${tr.handle} got force-covered on ${h.lev}x ${tk.id} (${fmtMoney(lost)} gone)`
          : `LIQUIDATED: @${tr.handle} got sold out of ${h.lev}x ${tk.id} (${fmtMoney(lost)} gone)`);
      }
    }

    function record(tk, side, value, tr) {
      tk.recent.push({ t: time, side, value, trader: tr.id });
      tk.cur.volume += Math.round(value);
      tk.lastTrade = time;
      if (side === 'buy') tk.buyPress += value; else tk.sellPress += value;
    }

    function openOption(traderId, req) {
      const tr = traders.get(traderId);
      const err = guard(tr, time);
      if (err) return { ok: false, reason: err };
      const tk = tickers[req && req.ticker];
      if (!tk) return { ok: false, reason: 'ticker' };
      const dir = req.dir;
      if (dir !== 'call' && dir !== 'put') return { ok: false, reason: 'dir' };
      const lev = Number(req.lev);
      if (LEVERAGES.indexOf(lev) < 0) return { ok: false, reason: 'leverage' };
      const active = options.filter(o => o.trader === traderId && o.status === 'open').length;
      if (active >= MAX_OPTIONS) return { ok: false, reason: 'max' };
      let stake = Number(req.stake);
      if (!(stake > 0) || !Number.isFinite(stake)) return { ok: false, reason: 'stake' };
      stake = Math.min(stake, tr.cash);
      if (stake < 1) return { ok: false, reason: 'cash' };

      tr.cash -= stake;
      tr.lastOrder = time;
      const hedge = stake * lev * OPTION_HEDGE;
      push(tk, hedge, dir === 'call' ? 1 : -1, tr);
      record(tk, dir === 'call' ? 'buy' : 'sell', hedge, tr);
      const o = {
        id: 'c' + nextContract++, trader: tr.id, ticker: tk.id, dir, stake, lev,
        entry: tk.price, opened: time, expires: time + OPTION_SECONDS, status: 'open', payout: 0, pnl: 0
      };
      options.push(o);
      events.push({ type: 'option-open', contract: o });
      if (stake * lev >= 30000 && time - (tr.lastWhale || -99) > 12) {
        tr.lastWhale = time;
        pushWire('whale', 2, tk.id, `WHALE ALERT: @${tr.handle} opened ${fmtMoney(stake * lev)} of ${lev}x ${tk.id} ${dir === 'call' ? 'CALLS' : 'PUTS'}`);
      }
      return { ok: true, contract: o };
    }

    function settle(o, status) {
      const tr = traders.get(o.trader);
      const v = optionValue(o);
      o.pnl = v.pnl;
      o.payout = status === 'liquidated' ? 0 : v.value;
      o.status = status;
      o.closed = time;
      if (tr) {
        tr.cash += o.payout;
        tr.realized += o.payout - o.stake;
      }
      events.push({ type: 'option-settle', contract: o });
      if (status === 'liquidated' && o.lev >= 5 && o.stake >= 1000 && tr) {
        pushWire('liquidation', 3, o.ticker, `LIQUIDATED: @${tr.handle} just vaporized ${fmtMoney(o.stake)} on ${o.lev}x ${o.ticker} ${o.dir === 'call' ? 'CALLS' : 'PUTS'}`);
      }
      if (status !== 'liquidated' && o.payout - o.stake >= 2500 && tr) {
        pushWire('payday', 1, o.ticker, `PAYDAY: @${tr.handle} cashed ${fmtMoney(o.payout)} on ${o.lev}x ${o.ticker} ${o.dir === 'call' ? 'CALLS' : 'PUTS'} (+${fmtMoney(o.payout - o.stake)})`);
      }
    }

    function cashOut(traderId, contractId) {
      const o = options.find(c => c.id === contractId && c.trader === traderId && c.status === 'open');
      if (!o) return { ok: false, reason: 'contract' };
      settle(o, 'cashed');
      return { ok: true, contract: o };
    }

    function settleOptions(final) {
      options.forEach(o => {
        if (o.status !== 'open') return;
        const v = optionValue(o);
        if (v.pnl <= LIQUIDATE_AT * o.stake) settle(o, 'liquidated');
        else if (final || time >= o.expires) settle(o, 'expired');
      });
      // keep the list short: settled contracts older than a minute are history
      for (let i = options.length - 1; i >= 0; i--) {
        if (options[i].status !== 'open' && time - options[i].closed > 60) options.splice(i, 1);
      }
    }

    /* ---------------------------------------------------------------- the wire */

    function pushWire(kind, priority, ticker, text) {
      wire.push({ kind, priority, ticker, text, t: time });
      if (wire.length > 24) {
        wire.sort((a, b) => b.priority - a.priority || b.t - a.t);
        wire.length = 16;
      }
    }

    function pumpWire(dt) {
      wireClock -= dt;
      if (wireClock > 0) return;
      wire = wire.filter(w => time - w.t < 12 || w.priority >= 3);
      if (!wire.length) {
        if (lastPrint && time - lastPrint.t < 6) {
          events.push({ type: 'headline', kind: 'print', priority: 0, ticker: lastPrint.ticker, text: lastPrint.text });
          lastPrint = null;
          wireClock = WIRE_GAP;
        }
        return;
      }
      wire.sort((a, b) => b.priority - a.priority || a.t - b.t);
      const w = wire.shift();
      events.push({ type: 'headline', kind: w.kind, priority: w.priority, ticker: w.ticker, text: w.text });
      wireClock = WIRE_GAP;
    }

    function detect(dt) {
      order.forEach(id => {
        const tk = tickers[id];
        tk.recent = tk.recent.filter(r => time - r.t < 30);
        if (!tk.samples.length || time - tk.samples[tk.samples.length - 1].t >= 0.5) {
          tk.samples.push({ t: time, price: tk.price });
          if (tk.samples.length > 20) tk.samples.shift();
        }
        tk.squeezeCool -= dt;
        tk.dumpCool -= dt;
        const buyers = new Set();
        tk.recent.forEach(r => { if (r.side === 'buy' && time - r.t < WINDOW) buyers.add(r.trader); });
        if (buyers.size >= squeezeMin && tk.squeezeCool <= 0) {
          const ch = tk.price / tk.open - 1;
          pushWire('squeeze', 3, id, `${tk.def.word} SQUEEZE: ${buyers.size} ${offline ? 'desks' : 'traders'} piling into ${id} (${pct(ch)})`);
          events.push({ type: 'squeeze', ticker: id, count: buyers.size });
          tk.squeezeCool = 30;
        }
        let top = tk.price;
        tk.samples.forEach(s => { if (time - s.t <= WINDOW && s.price > top) top = s.price; });
        const drop = tk.price / top - 1;
        if (drop <= -dumpPct && tk.dumpCool <= 0) {
          pushWire('dump', 3, id, `SELL-OFF: ${id} plunges ${pct(drop)} as traders stampede for the exits`);
          events.push({ type: 'dump', ticker: id, drop });
          tk.dumpCool = 20;
        }
      });

      leaderCooldown -= dt;
      const board = leaderboard();
      if (board.length && board[0].id !== leaderId) {
        const prev = leaderId;
        leaderId = board[0].id;
        if (prev && leaderCooldown <= 0 && time - session.start > 10 && board[0].worth > data.START_CASH) {
          pushWire('leader', 2, null, `NEW WOLF OF CLAUS STREET: @${board[0].handle} takes #1 at ${fmtMoney(board[0].worth)} (${pct(board[0].ret)})`);
          events.push({ type: 'leader', trader: board[0].id });
          leaderCooldown = 8;
        }
      }
    }

    /* ---------------------------------------------------------------- news shocks */

    /* The floor hears a rumor: the price runs `size` (0.12 = 12%) in `sign` direction over `seconds`, fast at first
     * and easing out, with the volume and buy/sell pressure of a real stampede. Most of the move sticks: fair value
     * (the anchor) shifts too, then relaxes back toward base over a minute or two. */
    function shock(id, sign, size, seconds) {
      const tk = tickers[id];
      if (!tk || !(size > 0) || session.phase === 'closed') return;
      shocks.push({ tk, side: sign > 0 ? 'buy' : 'sell', log: Math.log(1 + size) * (sign > 0 ? 1 : -1), dur: seconds || 3, t: 0, f: 0 });
      tk.anchor *= 1 + (sign > 0 ? 1 : -1) * size * 0.55;
    }

    function stepShocks(dt) {
      for (let i = shocks.length - 1; i >= 0; i--) {
        const s = shocks[i];
        s.t = Math.min(s.dur, s.t + dt);
        const f = 1 - Math.pow(1 - s.t / s.dur, 3);
        const d = f - s.f;
        s.f = f;
        setPrice(s.tk, s.tk.price * Math.exp(s.log * d));
        const notional = depthOf(s.tk) * Math.abs(s.log) * d;
        s.tk.recent.push({ t: time, side: s.side, value: notional, trader: 'floor' });
        s.tk.cur.volume += Math.round(notional);
        s.tk.lastTrade = time;
        if (s.side === 'buy') s.tk.buyPress += notional; else s.tk.sellPress += notional;
        if (s.t >= s.dur) shocks.splice(i, 1);
      }
    }

    /* ---------------------------------------------------------------- idle drift */

    function drift(dt) {
      order.forEach(id => {
        const tk = tickers[id];
        tk.buyPress *= Math.exp(-dt / 6);
        tk.sellPress *= Math.exp(-dt / 6);
        if (session.phase === 'closed') return;
        tk.anchor *= Math.exp(Math.log(tk.def.base / tk.anchor) * dt / 100);
        if (offline) {
          // the floor drifts gently back toward fair value so a long free-trade session never runs away
          const gap = Math.log(tk.anchor / tk.price);
          if (Math.abs(gap) > 0.02) setPrice(tk, tk.price * Math.exp(gap * 0.004 * dt));
        }
        if (time - tk.lastTrade > 1.2 && time - tk.lastMicro > 0.5) {
          tk.lastMicro = time;
          setPrice(tk, tk.price * (1 + (rng() - 0.5) * 0.001 * tk.def.vol));
        }
      });
    }

    /* ---------------------------------------------------------------- session */

    function phaseFor(elapsed) {
      if (session.free) return 'free';
      if (elapsed >= sessionSeconds) return 'closed';
      if (elapsed >= sessionSeconds - powerSeconds) return 'power';
      return 'open';
    }

    function stepSession() {
      if (session.phase === 'closed' && !session.free) return;
      const next = phaseFor(time - session.start);
      if (next === session.phase) return;
      session.phase = next;
      if (next === 'power') {
        pushWire('session', 4, null, data.COPY.headlines.power);
        events.push({ type: 'session', phase: 'power' });
      } else if (next === 'closed') {
        settleOptions(true);
        session.closedAt = time;
        pushWire('session', 4, null, data.COPY.headlines.close);
        events.push({ type: 'session', phase: 'closed', summary: summary() });
      }
    }

    function startSession() {
      settleOptions(true);
      session.start = time;
      session.free = false;
      session.phase = 'open';
      session.number++;
      traders.forEach(tr => { tr.cash = data.START_CASH; tr.holdings = {}; tr.realized = 0; tr.lastSide = {}; });
      order.forEach(id => {
        const tk = tickers[id];
        tk.open = tk.price; tk.anchor = tk.def.base; tk.hi = tk.price; tk.lo = tk.price;
      });
      leaderId = null;
      shocks.length = 0;
      wire = [];
      pushWire('session', 4, null, data.COPY.headlines.open);
      events.push({ type: 'session', phase: 'open' });
    }

    function freeTrade() {
      session.free = true;
      session.phase = 'free';
      pushWire('session', 4, null, data.COPY.headlines.freeTrade);
      events.push({ type: 'session', phase: 'free' });
    }

    function clock() {
      const elapsed = time - session.start;
      return {
        phase: session.phase,
        free: session.free,
        elapsed,
        left: session.free ? null : Math.max(0, sessionSeconds - elapsed),
        number: session.number
      };
    }

    /* ---------------------------------------------------------------- reads */

    function leaderboard() {
      const rows = [];
      traders.forEach(tr => {
        const worth = netWorth(tr.id);
        rows.push({ id: tr.id, name: tr.name, handle: tr.handle, desk: tr.desk, bot: tr.bot, worth, ret: worth / data.START_CASH - 1 });
      });
      rows.sort((a, b) => b.worth - a.worth);
      return rows;
    }

    function summary() {
      const board = leaderboard();
      let wild = null;
      order.forEach(id => {
        const tk = tickers[id];
        const swing = tk.hi / tk.lo - 1;
        if (!wild || swing > wild.swing) wild = { ticker: id, name: tk.def.name, swing, change: tk.price / tk.open - 1 };
      });
      return { board, wolf: board[0], bagholder: board[board.length - 1], wild };
    }

    function stats(id) {
      const tk = tickers[id];
      let vol24 = 0;
      let vol10 = 0;
      tk.recent.forEach(r => {
        if (time - r.t < 24) vol24 += r.value;
        if (time - r.t < 10) vol10 += r.value;
      });
      let ago = tk.price;
      for (let i = tk.samples.length - 1; i >= 0; i--) { if (time - tk.samples[i].t >= 10) { ago = tk.samples[i].price; break; } }
      const press = tk.buyPress + tk.sellPress;
      return {
        id, price: tk.price, open: tk.open, change: tk.price / tk.open - 1,
        vol24, buyShare: press > 1 ? tk.buyPress / press : 0.5,
        activity: vol10 / depthOf(tk) + Math.abs(tk.price / ago - 1) * 3,
        hi: tk.hi, lo: tk.lo
      };
    }

    function candles(id) {
      const tk = tickers[id];
      return tk.candles.concat([tk.cur]);
    }

    function contracts(traderId) {
      return options.filter(o => o.trader === traderId).map(o => {
        if (o.status !== 'open') return o;
        const v = optionValue(o);
        return Object.assign({}, o, { pnl: v.pnl, value: v.value, left: Math.max(0, o.expires - time) });
      });
    }

    function tick(dt) {
      if (!(dt > 0)) return;
      dt = Math.min(dt, 0.25);
      time += dt;
      rollCandles();
      stepShocks(dt);
      drift(dt);
      checkMargin();
      settleOptions(false);
      detect(dt);
      stepSession();
      pumpWire(dt);
    }

    function drain() { return events.splice(0, events.length); }

    pushWire('session', 4, null, data.COPY.headlines.open);

    return {
      tick, drain, addTrader, removeTrader, trade, openOption, cashOut, shock, pushWire,
      startSession, freeTrade, clock, leaderboard, summary, stats, candles, contracts, netWorth, position, positions,
      trader: id => traders.get(id),
      price: id => tickers[id].price,
      ids: () => order.slice(),
      time: () => time,
      traderCount: () => traders.size,
      constants: { CANDLE_SECONDS, OPTION_SECONDS, MAX_OPTIONS, LEVERAGES, SHARE_LEVERAGES, KEEP, CALL_AT }
    };
  }

  return { create };
})();
