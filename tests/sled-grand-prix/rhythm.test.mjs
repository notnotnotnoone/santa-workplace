import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

load('remote.js');
const { createRhythm } = window.__NOEL_REMOTES['sled-grand-prix'];

const pulls = (rh, gap, n, sides = ['L', 'R']) => {
  for (let i = 0; i < n; i++) rh.pull(sides[i % sides.length], i * gap);
  return (n - 1) * gap;
};

test('steady alternation at 120 bpm scores high', () => {
  const rh = createRhythm({ bpm: 120 });
  const t = pulls(rh, 0.5, 7);
  assert.ok(rh.score(t) >= 0.85); assert.ok(rh.streak() >= 5);
});
test('slightly off still counts', () => {
  const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 0.55, 7)) >= 0.6);
});
test('mashing scores low', () => {
  const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 0.1, 20)) <= 0.2);
});
test('same side scores low', () => {
  const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 0.5, 7, ['L'])) <= 0.2);
});
test('dragging scores low', () => {
  const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 1.0, 5)) <= 0.35);
});
test('idle fades to zero', () => {
  const rh = createRhythm({ bpm: 120 }); const t = pulls(rh, 0.5, 7);
  assert.equal(rh.score(t + 3), 0); assert.equal(rh.streak(), 0);
});
test('junk sides are ignored', () => {
  const rh = createRhythm({ bpm: 120 }); rh.pull('X', 0); assert.equal(rh.score(0), 0);
});
