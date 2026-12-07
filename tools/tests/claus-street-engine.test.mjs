// Unit tests for apps/claus-street/engine.js and bots.js. Run: node --test tools/tests/claus-street-engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = {};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const file of ['data.js', 'engine.js', 'bots.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'apps', 'claus-street', file), 'utf8'), sandbox, { filename: file });
}
const D = sandbox.CLAUS_STREET_DATA;

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function market(seed = 7) {
  const e = sandbox.ClausStreetEngine.create({ data: D, rng: seeded(seed), epoch: 0 });
  e.addTrader({ id: 'you', name: 'You', handle: 'you' });
  return e;
}

const wait = (e, seconds) => { for (let t = 0; t < seconds; t += 0.1) e.tick(0.1); };

test('the chart is full on frame one and lands on the base price', () => {
  const e = market();
  for (const t of D.TICKERS) {
    const c = e.candles(t.id);
    assert.ok(c.length > 100);
    assert.equal(e.price(t.id), t.base);
  }
});

test('buying spends cash, tracks the average price, and moves the price up', () => {
  const e = market();
  const before = e.price('CRRT');
  const r = e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: 0.5 });
  assert.ok(r.ok);
  assert.equal(e.trader('you').cash, 5000);
  assert.ok(e.price('CRRT') > before);
  wait(e, 1);
  const p2 = e.price('CRRT');
  e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: 1 });
  const h = e.trader('you').holdings.CRRT;
  const expected = (r.qty * r.price + 5000) / (r.qty + 5000 / (p2 * (1 + 0.0015)));
  assert.ok(Math.abs(h.avg - expected) < 1e-9);
  assert.equal(e.trader('you').cash, 0);
});

test('one order never moves a price more than 4.5%', () => {
  const e = market();
  const before = e.price('WRAP');
  e.trade('you', { kind: 'buy', ticker: 'WRAP', pct: 1 });
  assert.ok(e.price('WRAP') / before - 1 <= 0.045 + 1e-12);
});

test('orders are validated and rate-limited', () => {
  const e = market();
  assert.equal(e.trade('you', { kind: 'buy', ticker: 'NOPE', pct: 0.5 }).reason, 'ticker');
  assert.equal(e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: 2 }).reason, 'size');
  assert.equal(e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: NaN }).reason, 'size');
  assert.equal(e.trade('you', { kind: 'sell', ticker: 'CRRT', pct: 0.5 }).reason, 'shares');
  assert.ok(e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: 0.1 }).ok);
  assert.equal(e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: 0.1 }).reason, 'cooldown');
  assert.equal(e.openOption('you', { ticker: 'CRRT', dir: 'call', lev: 3, stake: 100 }).reason, 'cooldown');
  wait(e, 0.5);
  assert.equal(e.openOption('you', { ticker: 'CRRT', dir: 'call', lev: 3, stake: 100 }).reason, 'leverage');
});

test('selling everything clears the position and never leaves negative cash', () => {
  const e = market();
  e.trade('you', { kind: 'buy', ticker: 'COAL', pct: 1 });
  wait(e, 1);
  e.trade('you', { kind: 'sell', ticker: 'COAL', pct: 1 });
  const me = e.trader('you');
  assert.equal(me.holdings.COAL, undefined);
  assert.ok(me.cash > 0 && Number.isFinite(me.cash));
});

test('a 10x option against the move liquidates to zero', () => {
  const e = market();
  const r = e.openOption('you', { ticker: 'WRAP', dir: 'put', lev: 10, stake: 2000 });
  assert.ok(r.ok);
  assert.equal(e.trader('you').cash, 8000);
  for (let i = 0; i < 6; i++) {
    e.addTrader({ id: 'b' + i, name: 'B', handle: 'b' + i });
    e.trade('b' + i, { kind: 'buy', ticker: 'WRAP', pct: 1 });
  }
  e.tick(0.1);
  const c = e.contracts('you')[0];
  assert.equal(c.status, 'liquidated');
  assert.equal(c.payout, 0);
  assert.equal(e.trader('you').cash, 8000);
});

test('cash out pays stake plus profit, capped at 8x', () => {
  const e = market();
  e.openOption('you', { ticker: 'CRRT', dir: 'call', lev: 2, stake: 1000 });
  const entry = e.contracts('you')[0].entry;
  wait(e, 1);
  const now = e.price('CRRT');
  const r = e.cashOut('you', e.contracts('you')[0].id);
  assert.ok(r.ok);
  const expected = Math.min(8000, Math.max(0, 1000 + 1000 * 2 * (now - entry) / entry));
  assert.ok(Math.abs(r.contract.payout - expected) < 1e-9);
  assert.equal(e.cashOut('you', r.contract.id).reason, 'contract');
});

test('options expire on their own after 20 seconds', () => {
  const e = market();
  e.openOption('you', { ticker: 'SLGH', dir: 'put', lev: 2, stake: 500 });
  wait(e, 21);
  assert.equal(e.contracts('you')[0].status, 'expired');
});

test('a full bot session stays sane and closes with a summary', () => {
  const rng = seeded(11);
  const e = sandbox.ClausStreetEngine.create({ data: D, rng, epoch: 0 });
  e.addTrader({ id: 'you', name: 'You', handle: 'you' });
  const bots = sandbox.ClausStreetBots.create(e, D, rng);
  let closed = null;
  for (let i = 0; i < 3100; i++) {
    e.tick(0.1);
    bots.step(0.1);
    for (const ev of e.drain()) if (ev.type === 'session' && ev.phase === 'closed') closed = ev.summary;
  }
  assert.equal(e.clock().phase, 'closed');
  assert.ok(closed && closed.wolf && closed.bagholder && closed.wild);
  for (const id of e.ids()) assert.ok(Number.isFinite(e.price(id)) && e.price(id) >= 0.5);
  for (const r of e.leaderboard()) assert.ok(Number.isFinite(r.worth) && r.worth >= 0);
  assert.equal(e.trade('you', { kind: 'buy', ticker: 'CRRT', pct: 0.5 }).reason, 'closed');
  e.startSession();
  assert.equal(e.clock().phase, 'open');
  assert.equal(e.trader('you').cash, D.START_CASH);
  bots.dispose();
  assert.equal(e.traderCount(), 1);
});

test('orders can be sized in dollars, capped by cash or shares held', () => {
  const e = market();
  assert.ok(e.trade('you', { kind: 'buy', ticker: 'CLAUS', value: 1200 }).ok);
  assert.equal(e.trader('you').cash, 8800);
  wait(e, 0.5);
  const r = e.trade('you', { kind: 'sell', ticker: 'CLAUS', value: 500 });
  assert.ok(r.ok && Math.abs(r.qty * e.price('CLAUS') - 500) < 30);
  wait(e, 0.5);
  e.trade('you', { kind: 'sell', ticker: 'CLAUS', value: 1e9 });
  assert.equal(e.trader('you').holdings.CLAUS, undefined);
  wait(e, 0.5);
  assert.equal(e.trade('you', { kind: 'buy', ticker: 'CLAUS', value: -5 }).reason, 'size');
  e.trade('you', { kind: 'buy', ticker: 'CLAUS', value: 1e9 });
  assert.equal(e.trader('you').cash, 0);
});

test('a limit buy rests until the price falls to it, then fills', () => {
  const e = market();
  const target = e.price('ELFD') * 0.98;
  const r = e.placeLimit('you', { kind: 'buy', ticker: 'ELFD', price: target, value: 1000 });
  assert.ok(r.ok);
  assert.equal(e.orders('you').length, 1);
  wait(e, 0.2);
  assert.equal(e.trader('you').holdings.ELFD, undefined);
  // push the price down hard with put hedges until the limit is reached
  for (let i = 0; e.price('ELFD') > target && i < 20; i++) {
    e.addTrader({ id: 'p' + i, name: 'P', handle: 'p' + i });
    e.openOption('p' + i, { ticker: 'ELFD', dir: 'put', lev: 10, stake: 10000 });
  }
  e.tick(0.1);
  assert.ok(e.trader('you').holdings.ELFD);
  assert.equal(e.orders('you').length, 0);
  assert.ok(Math.abs(e.trader('you').cash - 9000) < 1e-6);
});

test('limit orders are validated and capped at four', () => {
  const e = market();
  assert.equal(e.placeLimit('you', { kind: 'sell', ticker: 'CRRT', price: 30, pct: 1 }).reason, 'shares');
  assert.equal(e.placeLimit('you', { kind: 'buy', ticker: 'CRRT', price: -1, pct: 1 }).reason, 'price');
  for (let i = 0; i < 4; i++) assert.ok(e.placeLimit('you', { kind: 'buy', ticker: 'CRRT', price: 1, pct: 0.1 }).ok);
  assert.equal(e.placeLimit('you', { kind: 'buy', ticker: 'CRRT', price: 1, pct: 0.1 }).reason, 'orders');
  assert.ok(e.cancelLimit('you', e.orders('you')[0].id).ok);
  assert.equal(e.orders('you').length, 3);
});

test('a stop-loss sells the whole position once the price drops far enough', () => {
  const e = market();
  e.trade('you', { kind: 'buy', ticker: 'WRAP', pct: 0.5 });
  assert.equal(e.setStop('you', 'WRAP', 0.07).reason, 'stop');
  assert.ok(e.setStop('you', 'WRAP', 0.05).ok);
  for (let i = 0; e.trader('you').holdings.WRAP && i < 20; i++) {
    e.addTrader({ id: 'p' + i, name: 'P', handle: 'p' + i });
    e.openOption('p' + i, { ticker: 'WRAP', dir: 'put', lev: 10, stake: 10000 });
    e.tick(0.1);
  }
  assert.equal(e.trader('you').holdings.WRAP, undefined);
  assert.ok(e.trader('you').cash > 9000);
});

test('options take a length and can cash themselves out at a target', () => {
  const e = market();
  assert.equal(e.openOption('you', { ticker: 'SLGH', dir: 'call', lev: 2, stake: 500, secs: 30 }).reason, 'length');
  wait(e, 0.5);
  assert.ok(e.openOption('you', { ticker: 'SLGH', dir: 'call', lev: 10, stake: 1000, secs: 45, takeProfit: 0.5 }).ok);
  assert.equal(e.contracts('you')[0].expires - e.contracts('you')[0].opened, 45);
  for (let i = 0; e.contracts('you')[0].status === 'open' && i < 20; i++) {
    e.addTrader({ id: 'c' + i, name: 'C', handle: 'c' + i });
    e.trade('c' + i, { kind: 'buy', ticker: 'SLGH', pct: 0.3 });
    e.tick(0.1);
  }
  const c = e.contracts('you')[0];
  assert.equal(c.status, 'target');
  assert.ok(c.payout >= 1500);
});

test('a cut-loss option closes itself before liquidation', () => {
  const e = market();
  e.openOption('you', { ticker: 'COAL', dir: 'call', lev: 5, stake: 1000, stopLoss: 0.5 });
  for (let i = 0; e.contracts('you')[0].status === 'open' && i < 20; i++) {
    e.addTrader({ id: 'd' + i, name: 'D', handle: 'd' + i });
    e.openOption('d' + i, { ticker: 'COAL', dir: 'put', lev: 2, stake: 2000 });
    e.tick(0.1);
  }
  const c = e.contracts('you')[0];
  assert.equal(c.status, 'stopped');
  assert.ok(c.payout > 0 && c.payout <= 500);
});
