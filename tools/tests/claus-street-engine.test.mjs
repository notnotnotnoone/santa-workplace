// Unit tests for apps/claus-street/engine.js, bots.js and tips.js. Run: node --test tools/tests/claus-street-engine.test.mjs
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
for (const file of ['data.js', 'engine.js', 'bots.js', 'tips.js']) {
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

test('an insider tip counts down, then moves its tickers the way the rumor points', () => {
  const rng = seeded(5);
  const e = sandbox.ClausStreetEngine.create({ data: D, rng, epoch: 0, depthScale: 1.8 });
  e.addTrader({ id: 'you', name: 'You', handle: 'you' });
  const bots = sandbox.ClausStreetBots.create(e, D, rng);
  const tips = sandbox.ClausStreetTips.create(e, bots, D, rng, {});
  let live = null;
  const checked = [];
  for (let i = 0; i < 1200 && checked.length < 4; i++) {
    e.tick(0.1); bots.step(0.1); tips.step(0.1); e.drain();
    for (const ev of tips.drain()) {
      if (ev.type === 'tip') {
        live = ev.tip;
        assert.ok(['FLASH', 'RUMOR', 'WHISPER'].includes(live.tag));
        assert.ok(live.total >= 6 && live.total <= 16);
        if (checked.length === 0) assert.ok(live.lvl <= 4.5, 'the first tip of a session is an easy one');
      }
      if (ev.type === 'tip-public') {
        const before = Object.fromEntries(ev.tip.moves.map(m => [m.t, e.price(m.t)]));
        for (let k = 0; k < 30; k++) { e.tick(0.1); bots.step(0.1); tips.step(0.1); e.drain(); }
        for (const m of ev.tip.moves) assert.ok(m.dir * Math.log(e.price(m.t) / before[m.t]) > 0.04, `${m.t} moved the right way`);
        checked.push(ev.tip);
      }
    }
  }
  assert.ok(checked.length >= 3);
  for (const r of D.RUMORS) assert.ok(D.TIP_SECONDS[r.lvl], `level ${r.lvl} has a head start`);
  assert.equal(D.BOTS.length, 13);
  assert.equal(D.BOTS.filter(b => b.grandma).length, 1);
});
