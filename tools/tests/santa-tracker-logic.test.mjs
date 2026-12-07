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
