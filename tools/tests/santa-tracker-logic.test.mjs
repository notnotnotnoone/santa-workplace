// Unit tests for apps/santa-tracker/flight-logic.js. Run: node --test tools/tests/santa-tracker-logic.test.mjs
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
for (const file of ['flight-logic.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'apps', 'santa-tracker', file), 'utf8'), sandbox, { filename: file });
}
const L = sandbox.santaTrackerLogic;

const plain = value => JSON.parse(JSON.stringify(value));

test('countdown', () => {
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 6, 14))), { kind: 'days', days: 18 });
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 23, 23, 59))), { kind: 'days', days: 1 });
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 24, 0, 1))), { kind: 'tonight' });
  assert.deepEqual(plain(L.countdown(new Date(2026, 11, 25))), { kind: 'days', days: 364 });
  assert.deepEqual(plain(L.countdown(new Date(2027, 0, 1))), { kind: 'days', days: 357 });
  assert.deepEqual(plain(L.countdown(new Date(2027, 2, 14, 12))), { kind: 'days', days: 285 });
});

test('director sequence and timings', () => {
  const seen = [];
  const d = L.createDirector({ onPhase: (p, r) => seen.push(p + r) });
  const step = (secs, speed) => { for (let t = 0; t < secs; t += 0.05) d.update(0.05, speed); };
  step(3.01); assert.equal(d.phase, 'vote'); assert.equal(d.round, 1);
  step(15.05); assert.equal(d.phase, 'lock');
  step(1.55); assert.equal(d.phase, 'fly');
  step(10.05); assert.equal(d.phase, 'drop');
  step(8.05); assert.equal(d.phase, 'stamps');
  step(6.25); assert.equal(d.phase, 'vote'); assert.equal(d.round, 2);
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

test('governor steps down under slow frames and never back up (no resize churn)', () => {
  const g = L.createGovernor({ levels: 3 });
  let level = 2;
  for (let i = 0; i < 200; i++) level = g.sample(0.033);
  assert.ok(level < 2);
  const low = level;
  for (let i = 0; i < 1500; i++) level = g.sample(0.008);
  assert.equal(level, low);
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

const HUMAN = [
  { id: 'w1', city: 'x', tier: 'bronze', at: 1 }, { id: 'w2', city: 'x', tier: 'gold', at: 2 },
  { id: 'w3', city: 'x', tier: 'silver', at: 3 }, { id: 'w4', city: 'near', tier: 'gold', at: 4 }
];
const LETTERS = [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }, { id: 'l4' }, { id: 'l5' }];

test('deliveryFive: human wishes from the city by tier, then the Wish Globe letters', () => {
  const five = plain(L.deliveryFive('x', HUMAN, LETTERS)).map(w => w.id);
  assert.deepEqual(five, ['w2', 'w3', 'w1', 'l1', 'l2']);
});

test('deliveryFive: the visitor\'s own wish comes first, even from another city', () => {
  const five = plain(L.deliveryFive('x', HUMAN, LETTERS, 'w4')).map(w => w.id);
  assert.deepEqual(five, ['w4', 'w2', 'w3', 'w1', 'l1']);
});

test('deliveryFive: no human wishes means five letters, no repeats', () => {
  const five = plain(L.deliveryFive('x', [], LETTERS.concat(LETTERS)));
  assert.equal(five.length, 5);
  assert.equal(new Set(five.map(w => w.id)).size, 5);
});

test('pickLetters: distinct, stable, within range', () => {
  const a = plain(L.pickLetters(12, 150, i => i * 7919 + 3));
  assert.equal(a.length, 12);
  assert.equal(new Set(a).size, 12);
  assert.ok(a.every(k => k >= 0 && k < 150));
  assert.deepEqual(plain(L.pickLetters(12, 150, i => i * 7919 + 3)), a);
  assert.deepEqual(plain(L.pickLetters(5, 3, () => 1)).sort(), [0, 1, 2]);
  assert.deepEqual(plain(L.pickLetters(4, 0, () => 1)), []);
});

test('formatCount', () => {
  assert.equal(L.formatCount(0), '0');
  assert.equal(L.formatCount(999), '999');
  assert.equal(L.formatCount(1000), '1,000');
  assert.equal(L.formatCount(1234567.4), '1,234,567');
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

test('flightSecondsFor: short hops are quick, long hauls cap at 10 s', () => {
  assert.equal(L.flightSecondsFor(0), 4);
  assert.ok(L.flightSecondsFor(1500) > 4 && L.flightSecondsFor(1500) < 7);
  assert.equal(L.flightSecondsFor(20000), 10);
  assert.ok(L.flightSecondsFor(8000) > L.flightSecondsFor(3000));
});

test('stamps phase holds long enough to read the last card', () => {
  assert.ok(L.TIMINGS.stamps >= 6);
});
