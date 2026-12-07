// Unit tests for apps/santa-tracker/flight-logic.js. Run: node --test tools/tests/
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
for (const file of ['route-data.js', 'flight-logic.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'apps', 'santa-tracker', file), 'utf8'), sandbox, { filename: file });
}
const L = sandbox.santaTrackerLogic;
const santaTrackerRoute = vm.runInContext('santaTrackerRoute', sandbox);

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const plain = value => JSON.parse(JSON.stringify(value));

test('countdown', () => {
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 6, 14))), { kind: 'days', days: 18 });
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 23, 23, 59))), { kind: 'days', days: 1 });
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 24, 0, 1))), { kind: 'tonight' });
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 25))), { kind: 'days', days: 364 });
  assert.deepEqual(plain(L.countdown(new Date(2027, 0, 1))), { kind: 'days', days: 357 });
  assert.deepEqual(plain(L.countdown(new Date(2027, 2, 14, 12))), { kind: 'days', days: 285 });
});

test('cityId', () => {
  assert.equal(L.cityId('Ho Chi Minh City'), 'ho-chi-minh-city');
  assert.equal(L.cityId('Nouméa'), 'noumea');
});

test('pickOptions: three distinct unvisited cities, near < mid < far', () => {
  const cities = L.toCities(santaTrackerRoute);
  const from = cities.find(c => c.id === 'tokyo');
  const visited = new Set(['tokyo', 'osaka']);
  for (let s = 1; s < 20; s++) {
    const opts = L.pickOptions(cities, from, visited, seeded(s));
    assert.equal(new Set(opts.map(o => o.id)).size, 3);
    opts.forEach(o => assert.ok(!visited.has(o.id)));
    const d = opts.map(o => L.distanceKm(from, o));
    assert.ok(d[0] < d[1] && d[1] < d[2]);
  }
});

test('pickOptions: from the North Pole', () => {
  const cities = L.toCities(santaTrackerRoute);
  const opts = L.pickOptions(cities, L.NORTH_POLE, new Set(), seeded(3));
  assert.equal(new Set(opts.map(o => o.id)).size, 3);
});

test('pickOptions: fewer than 3 unvisited resets the pool but never offers the current city', () => {
  const cities = L.toCities(santaTrackerRoute);
  const from = cities[0];
  const visited = new Set(cities.slice(0, -2).map(c => c.id));
  const opts = L.pickOptions(cities, from, visited, seeded(2));
  assert.equal(opts.length, 3);
  assert.ok(!opts.some(o => o.id === from.id));
});

test('tally: latest vote wins, unknown choices ignored', () => {
  const t = L.createTally(['a', 'b', 'c']);
  assert.equal(t.vote('u1', 'a'), true);
  t.vote('u1', 'b');
  assert.equal(t.vote('u2', 'zzz'), false);
  assert.deepEqual(plain(t.counts()), { a: 0, b: 1, c: 0 });
  assert.equal(t.total(), 1);
});

test('tally: winner, ties and no votes', () => {
  const t = L.createTally(['a', 'b', 'c']);
  t.vote('u1', 'a'); t.vote('u2', 'b');
  assert.equal(t.winner(() => 0, 'b'), 'b');
  assert.ok(['a', 'b'].includes(t.winner(() => 0.99)));
  t.vote('u3', 'a');
  assert.equal(t.winner(() => 0, 'c'), 'a');
  const empty = L.createTally(['a', 'b', 'c']);
  assert.equal(empty.winner(() => 0, 'c'), 'c');
  assert.ok(['a', 'b', 'c'].includes(empty.winner(() => 0.5)));
});

test('tally: 300 votes in a burst', () => {
  const t = L.createTally(['a', 'b', 'c']);
  for (let i = 0; i < 300; i++) t.vote('u' + i, ['a', 'b', 'c'][i % 3]);
  assert.equal(t.total(), 300);
});

test('director sequence and timings', () => {
  const seen = [];
  const d = L.createDirector({ onPhase: (p, r) => seen.push(p + r) });
  const step = (secs, speed) => { for (let t = 0; t < secs; t += 0.05) d.update(0.05, speed); };
  step(3.01); assert.equal(d.phase, 'vote'); assert.equal(d.round, 1);
  step(15.05); assert.equal(d.phase, 'lock');
  step(1.55); assert.equal(d.phase, 'fly');
  step(10.05); assert.equal(d.phase, 'drop');
  step(10.05); assert.equal(d.phase, 'stamps');
  step(4.55); assert.equal(d.phase, 'vote'); assert.equal(d.round, 2);
  assert.deepEqual(seen, ['intro0', 'vote1', 'lock1', 'fly1', 'drop1', 'stamps1', 'vote2']);
});

test('director progress runs 0..1 within a phase', () => {
  const d = L.createDirector({ onPhase() {} });
  d.update(1.5);
  assert.ok(Math.abs(d.progress - 0.5) < 1e-9);
});

test('boost shortens the flight', () => {
  const d = L.createDirector({ onPhase() {} });
  d.skip(); d.skip(); d.skip(); assert.equal(d.phase, 'fly');
  for (let t = 0; t < 7; t += 0.05) d.update(0.05, 1.5);
  assert.equal(d.phase, 'drop');
});

test('closeVote and skip', () => {
  const d = L.createDirector({ onPhase() {} });
  d.closeVote(); assert.equal(d.phase, 'intro');
  d.skip(); d.closeVote(); assert.equal(d.phase, 'lock');
});

test('boostMultiplier', () => {
  assert.equal(L.boostMultiplier(0), 1);
  assert.ok(L.boostMultiplier(10) > 1.2);
  assert.ok(L.boostMultiplier(1000) < 1.6);
});

test('governor steps down under slow frames and back up', () => {
  const g = L.createGovernor({ levels: 3 });
  let level = 2;
  for (let i = 0; i < 120; i++) level = g.sample(0.033);
  assert.ok(level < 2);
  for (let i = 0; i < 1500; i++) level = g.sample(0.008);
  assert.equal(level, 2);
});

test('governor ignores a single long frame (tab switch)', () => {
  const g = L.createGovernor({ levels: 3 });
  let level = g.sample(2.5);
  for (let i = 0; i < 60; i++) level = g.sample(0.016);
  assert.equal(level, 2);
});

/* ---------------- shared world: open vote, stamps ---------------- */

test('open tally: head start nudges but real votes decide', () => {
  const t = L.createOpenTally(['a', 'b', 'c'], { b: 5 });
  assert.equal(t.score('b'), 1.5);                  // capped at 3 wishes x 0.5
  t.vote('u1', 'a'); t.vote('u2', 'a');
  assert.equal(t.winner(() => 0), 'a');             // 2 votes beat a 1.5 head start
  const tie = L.createOpenTally(['a', 'b'], { b: 1 });
  tie.vote('u1', 'a'); tie.vote('u2', 'b');
  assert.equal(tie.winner(() => 0), 'b');           // head start breaks a tie
});

test('open tally: revote, unknown ids, presenter pick when empty', () => {
  const t = L.createOpenTally(['a', 'b', 'c'], {});
  t.vote('u1', 'a'); t.vote('u1', 'b');
  assert.equal(t.vote('u2', 'nope'), false);
  assert.deepEqual(plain(t.leaders(1)).map(r => [r.id, r.votes]), [['b', 1]]);
  assert.equal(t.total(), 1);
  const empty = L.createOpenTally(['a', 'b', 'c'], {});
  assert.equal(empty.winner(() => 0, 'c'), 'c');
});

test('open tally: leaders sorted by score, earliest to reach it first', () => {
  const t = L.createOpenTally(['a', 'b', 'c', 'd'], {});
  t.vote('u1', 'c'); t.vote('u2', 'b'); t.vote('u3', 'b'); t.vote('u4', 'a');
  const ids = plain(t.leaders(3)).map(r => r.id);
  assert.deepEqual(ids, ['b', 'c', 'a']);
});

test('open tally: 300 votes over 100 cities stays fast', () => {
  const ids = Array.from({ length: 100 }, (_, i) => 'c' + i);
  const t = L.createOpenTally(ids, {});
  const start = performance.now();
  for (let i = 0; i < 300; i++) { t.vote('u' + i, ids[(i * 7) % 100]); t.leaders(5); }
  assert.ok(performance.now() - start < 200);
  assert.equal(t.leaders(5).length, 5);
});

const W3 = [
  { id: 'w1', city: 'x', tier: 'bronze', at: 1 }, { id: 'w2', city: 'x', tier: 'gold', at: 2 },
  { id: 'w3', city: 'x', tier: 'silver', at: 3 }, { id: 'w4', city: 'near', tier: 'gold', at: 4 },
  { id: 'w5', city: 'far', tier: 'gold', at: 5 }
];
const CITIES = [{ id: 'x', lat: 0, lon: 0 }, { id: 'near', lat: 0, lon: 5 }, { id: 'far', lat: 0, lon: 90 }];
const PRETEND = [{ id: 'p1', city: 'far' }, { id: 'p2', city: 'far' }, { id: 'p3', city: 'far' }, { id: 'p4' }, { id: 'p5' }];

test('bestFive: tier order, then nearest city, then pretend', () => {
  const five = plain(L.bestFive('x', CITIES, W3, PRETEND)).map(w => w.id);
  assert.deepEqual(five, ['w2', 'w3', 'w1', 'w4', 'w5']);
});

test('bestFive: newest first within a tier', () => {
  const ws = [{ id: 'a', city: 'x', tier: 'gold', at: 1 }, { id: 'b', city: 'x', tier: 'gold', at: 9 }];
  assert.deepEqual(plain(L.bestFive('x', CITIES, ws, PRETEND)).slice(0, 2).map(w => w.id), ['b', 'a']);
});

test('bestFive: empty world fills with pretend, always five, no repeats', () => {
  const five = plain(L.bestFive('x', CITIES, [], PRETEND));
  assert.equal(five.length, 5);
  assert.equal(new Set(five.map(w => w.id)).size, 5);
});

test('director: stamps follow drop, per-round flight seconds', () => {
  const seen = [];
  const d = L.createDirector({ onPhase: p => seen.push(p) });
  d.skip(); d.skip();                 // vote, lock
  d.setFlightSeconds(5);
  d.skip();                           // fly
  for (let t = 0; t < 5.05; t += 0.05) d.update(0.05);
  assert.equal(d.phase, 'drop');
  d.skip();
  assert.equal(d.phase, 'stamps');
  d.skip();
  assert.equal(d.phase, 'vote');
  d.setFlightSeconds(99);
  assert.equal(d.flightSeconds, 10);
  d.setFlightSeconds(1);
  assert.equal(d.flightSeconds, 4);
});
