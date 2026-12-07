/* Claus Street: the Market Engine. Pure and DOM-free: an instant-fill liquidity pool per ticker, 2-second
 * OHLCV candles, share portfolios, 20-second leveraged options, the leaderboard, and the crowd-event wire
 * that turns real trades into headlines. Driven entirely by tick(dt) and the order calls, with an injected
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
  const OPTION_LENGTHS = [10, 20, 45];
  const STOP_LEVELS = [0, 0.05, 0.1, 0.2];
  const MAX_ORDERS = 4;          // resting limit orders per trader
  const OPTION_HEDGE = 0.4;      // share of leveraged notional pushed into the pool when an option opens
  const OPTION_CAP = 8;          // a contract never pays more than 8x its stake
  const LIQUIDATE_AT = -0.95;
  const MAX_OPTIONS = 2;
  const LEVERAGES = [2, 5, 10];
  const WIRE_GAP = 2.5;          // seconds between headlines
  const WINDOW = 6;              // seconds for squeeze / dump detection

  const fmtMoney = v => '$' + Math.round(v).toLocaleString('en-US');
  const pct = v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';

  function create(opts) {
    const data = opts.data;
    const rng = opts.rng || Math.random;
    const t0 = opts.epoch || 0;                 // ms timestamp of the session's first candle
    const offline = opts.offline !== false;
    const squeezeMin = opts.squeezeMin || (offline ? 4 : 10);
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
    const orders = [];
    let nextOrder = 1;
    let wire = [];
    let wireClock = 0;
    let lastPrint = null;
    let leaderId = null;
    let leaderCooldown = 0;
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
      return BASE_DEPTH * tk.def.depth * Math.max(1, traders.size / 12);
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

    function netWorth(id) {
      const tr = traders.get(id);
      if (!tr) return 0;
      let w = tr.cash;
      for (const t in tr.holdings) w += tr.holdings[t].qty * tickers[t].price;
      options.forEach(o => { if (o.trader === id && o.status === 'open') w += optionValue(o).value; });
      return w;
    }

    function guard(tr, now, auto) {
      if (!tr) return 'unknown trader';
      if (session.phase === 'closed') return 'closed';
      if (!auto && now - tr.lastOrder < COOLDOWN) return 'cooldown';
      return null;
    }

    /* ---------------------------------------------------------------- orders */

    /* A size is either a share of cash / shares (pct, 0..1) or a dollar amount (value). Null means invalid. */
    function sizeOf(req) {
      if (req.value != null) {
        const v = Number(req.value);
        return v > 0 && Number.isFinite(v) ? { value: v } : null;
      }
      const p = Number(req.pct);
      return p > 0 && p <= 1 ? { pct: p } : null;
    }

    function trade(traderId, req) { return execute(traderId, req, null); }

    /* `auto` names what fired an order the trader set up earlier ('limit' or 'stop'): it skips the cooldown. */
    function execute(traderId, req, auto) {
      const tr = traders.get(traderId);
      const err = guard(tr, time, auto);
      if (err) return { ok: false, reason: err };
      const tk = tickers[req && req.ticker];
      if (!tk) return { ok: false, reason: 'ticker' };
      const size = sizeOf(req);
      if (!size) return { ok: false, reason: 'size' };
      const side = req.kind;
      if (side !== 'buy' && side !== 'sell') return { ok: false, reason: 'kind' };

      const roundTrip = tr.lastSide[tk.id] && tr.lastSide[tk.id].side !== side && time - tr.lastSide[tk.id].t < 3;
      let value, qty, fill;
      if (side === 'buy') {
        value = size.value != null ? Math.min(size.value, tr.cash) : tr.cash * size.pct;
        if (value < 1) return { ok: false, reason: 'cash' };
        const slip = value >= MEGA_ORDER || roundTrip ? SLIP : 0;
        fill = tk.price * (1 + slip);
        qty = value / fill;
        const h = tr.holdings[tk.id] || { qty: 0, avg: 0 };
        h.avg = (h.qty * h.avg + qty * fill) / (h.qty + qty);
        h.qty += qty;
        tr.holdings[tk.id] = h;
        tr.cash -= value;
      } else {
        const h = tr.holdings[tk.id];
        if (!h || h.qty <= 1e-9) return { ok: false, reason: 'shares' };
        qty = size.value != null ? Math.min(h.qty, size.value / tk.price) : size.pct >= 0.999 ? h.qty : h.qty * size.pct;
        if (h.qty - qty < 1e-6) qty = h.qty;
        const slip = qty * tk.price >= MEGA_ORDER || roundTrip ? SLIP : 0;
        fill = tk.price * (1 - slip);
        value = qty * fill;
        tr.realized += (fill - h.avg) * qty;
        h.qty -= qty;
        if (h.qty <= 1e-6) delete tr.holdings[tk.id];
        tr.cash += value;
      }
      if (tr.cash < 0) tr.cash = 0;
      tr.lastOrder = time;
      tr.lastSide[tk.id] = { side, t: time };

      const before = tk.price;
      impact(tk, value, side === 'buy' ? 1 : -1);
      record(tk, side, value, tr);
      events.push({ type: 'fill', trader: tr.id, side, ticker: tk.id, qty, price: fill, value, move: tk.price / before - 1, auto });

      const worth = netWorth(tr.id);
      if ((value >= MEGA_ORDER || (value >= 1500 && value >= 0.4 * worth)) && time - (tr.lastWhale || -99) > 12) {
        tr.lastWhale = time;
        pushWire('whale', 2, tk.id, side === 'buy'
          ? `WHALE ALERT: @${tr.handle} just dropped ${fmtMoney(value)} into ${tk.def.name.toUpperCase()} (${tk.id})`
          : `WHALE ALERT: @${tr.handle} just dumped ${fmtMoney(value)} of ${tk.def.name.toUpperCase()} (${tk.id})`);
      }
      if (value >= 600 && (!lastPrint || value >= lastPrint.value || time - lastPrint.t > 4)) {
        lastPrint = { t: time, value, text: `@${tr.handle} ${side === 'buy' ? 'bought' : 'sold'} ${fmtMoney(value)} of ${tk.id} at $${fill.toFixed(2)}`, ticker: tk.id };
      }
      return { ok: true, side, ticker: tk.id, qty, price: fill, value };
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
      const secs = req.secs == null ? OPTION_SECONDS : Number(req.secs);
      if (OPTION_LENGTHS.indexOf(secs) < 0) return { ok: false, reason: 'length' };
      const tp = req.takeProfit == null ? 0 : Number(req.takeProfit);
      const sl = req.stopLoss == null ? 0 : Number(req.stopLoss);
      if (!(tp >= 0 && tp <= OPTION_CAP - 1) || !(sl >= 0 && sl < -LIQUIDATE_AT)) return { ok: false, reason: 'auto' };
      let stake = Number(req.stake);
      if (!(stake > 0) || !Number.isFinite(stake)) return { ok: false, reason: 'stake' };
      stake = Math.min(stake, tr.cash);
      if (stake < 1) return { ok: false, reason: 'cash' };

      tr.cash -= stake;
      tr.lastOrder = time;
      const hedge = stake * lev * OPTION_HEDGE;
      impact(tk, hedge, dir === 'call' ? 1 : -1);
      record(tk, dir === 'call' ? 'buy' : 'sell', hedge, tr);
      const o = {
        id: 'c' + nextContract++, trader: tr.id, ticker: tk.id, dir, stake, lev,
        entry: tk.price, opened: time, secs, expires: time + secs, tp, sl, status: 'open', payout: 0, pnl: 0
      };
      options.push(o);
      events.push({ type: 'option-open', contract: o });
      if (stake * lev >= 30000 && time - (tr.lastWhale || -99) > 12) {
        tr.lastWhale = time;
        pushWire('whale', 2, tk.id, `WHALE ALERT: @${tr.handle} opened ${fmtMoney(stake * lev)} of ${lev}x ${tk.id} ${dir === 'call' ? 'CALLS' : 'PUTS'}`);
      }
      return { ok: true, contract: o };
    }

    /* ---------------------------------------------------------------- limit orders & stop-losses */

    function placeLimit(traderId, req) {
      const tr = traders.get(traderId);
      if (!tr) return { ok: false, reason: 'unknown trader' };
      if (session.phase === 'closed') return { ok: false, reason: 'closed' };
      const tk = tickers[req && req.ticker];
      if (!tk) return { ok: false, reason: 'ticker' };
      const side = req.kind;
      if (side !== 'buy' && side !== 'sell') return { ok: false, reason: 'kind' };
      const price = Number(req.price);
      if (!(price > 0) || !Number.isFinite(price)) return { ok: false, reason: 'price' };
      const size = sizeOf(req);
      if (!size) return { ok: false, reason: 'size' };
      if (side === 'sell' && !tr.holdings[tk.id]) return { ok: false, reason: 'shares' };
      if (orders.filter(o => o.trader === traderId).length >= MAX_ORDERS) return { ok: false, reason: 'orders' };
      const o = Object.assign({ id: 'o' + nextOrder++, trader: traderId, ticker: tk.id, side, price, placed: time }, size);
      orders.push(o);
      return { ok: true, order: o };
    }

    function cancelLimit(traderId, id) {
      const i = orders.findIndex(o => o.id === id && o.trader === traderId);
      if (i < 0) return { ok: false, reason: 'order' };
      orders.splice(i, 1);
      return { ok: true };
    }

    function setStop(traderId, ticker, level) {
      const tr = traders.get(traderId);
      const h = tr && tr.holdings[ticker];
      if (!h) return { ok: false, reason: 'shares' };
      level = Number(level);
      if (STOP_LEVELS.indexOf(level) < 0) return { ok: false, reason: 'stop' };
      h.stop = level;
      return { ok: true };
    }

    function stepOrders() {
      if (session.phase === 'closed') return;
      orders.slice().forEach(o => {
        const p = tickers[o.ticker].price;
        if (o.side === 'buy' ? p > o.price : p < o.price) return;
        orders.splice(orders.indexOf(o), 1);
        const r = execute(o.trader, { kind: o.side, ticker: o.ticker, pct: o.pct, value: o.value }, 'limit');
        if (!r.ok) events.push({ type: 'order-failed', order: o, reason: r.reason });
      });
      traders.forEach(tr => {
        Object.keys(tr.holdings).forEach(id => {
          const h = tr.holdings[id];
          if (h && h.stop && tickers[id].price <= h.avg * (1 - h.stop)) execute(tr.id, { kind: 'sell', ticker: id, pct: 1 }, 'stop');
        });
      });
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
        else if (o.tp && v.value - o.stake >= o.tp * o.stake) settle(o, 'target');
        else if (o.sl && v.value - o.stake <= -o.sl * o.stake) settle(o, 'stopped');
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

    /* ---------------------------------------------------------------- idle drift */

    function drift(dt) {
      order.forEach(id => {
        const tk = tickers[id];
        tk.buyPress *= Math.exp(-dt / 6);
        tk.sellPress *= Math.exp(-dt / 6);
        if (session.phase === 'closed') return;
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
      orders.length = 0;
      order.forEach(id => {
        const tk = tickers[id];
        tk.open = tk.price; tk.anchor = tk.def.base; tk.hi = tk.price; tk.lo = tk.price;
      });
      leaderId = null;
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
      drift(dt);
      settleOptions(false);
      stepOrders();
      detect(dt);
      stepSession();
      pumpWire(dt);
    }

    function drain() { return events.splice(0, events.length); }

    pushWire('session', 4, null, data.COPY.headlines.open);

    return {
      tick, drain, addTrader, removeTrader, trade, openOption, cashOut, placeLimit, cancelLimit, setStop,
      orders: traderId => orders.filter(o => o.trader === traderId),
      startSession, freeTrade, clock, leaderboard, summary, stats, candles, contracts, netWorth,
      trader: id => traders.get(id),
      price: id => tickers[id].price,
      ids: () => order.slice(),
      time: () => time,
      traderCount: () => traders.size,
      constants: { CANDLE_SECONDS, OPTION_SECONDS, OPTION_LENGTHS, MAX_OPTIONS, MAX_ORDERS, LEVERAGES, STOP_LEVELS }
    };
  }

  return { create };
})();
