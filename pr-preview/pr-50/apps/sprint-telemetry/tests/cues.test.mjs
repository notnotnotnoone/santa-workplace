/*
 * apps/sprint-telemetry/tests/cues.test.mjs
 * The cue engine: the clicker's brain. Run: node --test apps/sprint-telemetry/tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const ACTS = [{ id: 'a', cues: 3 }, { id: 'b', cues: 2 }];

function engine(acts = ACTS) {
  const { STX } = loadClassic(['cues.js']);
  return STX.createCueEngine(acts);
}

// Plain copy: the state comes from another VM realm, so deepEqual would trip on its prototype.
const at = (cues) => ({ ...cues.state() });

test('starts at the first cue of the first act', () => {
  assert.deepEqual(at(engine()), { act: 0, cue: 0, id: 'a' });
});

test('next() walks cues, then crosses into the next act', () => {
  const c = engine();
  assert.equal(c.next(), true);
  assert.equal(c.next(), true);
  assert.deepEqual(at(c), { act: 0, cue: 2, id: 'a' });
  assert.equal(c.next(), true);
  assert.deepEqual(at(c), { act: 1, cue: 0, id: 'b' });
  assert.equal(c.next(), true);
  assert.deepEqual(at(c), { act: 1, cue: 1, id: 'b' });
});

test('next() returns false at the very end and leaves the state alone', () => {
  const c = engine();
  for (let i = 0; i < 4; i++) c.next();
  let fired = 0;
  c.onChange(() => fired++);
  assert.equal(c.next(), false);
  assert.deepEqual(at(c), { act: 1, cue: 1, id: 'b' });
  assert.equal(fired, 0);
});

test('prev() crosses back into the last cue of the previous act', () => {
  const c = engine();
  c.goto(1, 0);
  assert.equal(c.prev(), true);
  assert.deepEqual(at(c), { act: 0, cue: 2, id: 'a' });
});

test('prev() returns false at the very start', () => {
  const c = engine();
  let fired = 0;
  c.onChange(() => fired++);
  assert.equal(c.prev(), false);
  assert.deepEqual(at(c), { act: 0, cue: 0, id: 'a' });
  assert.equal(fired, 0);
});

test('onChange reports the direction: 1 forward, -1 back', () => {
  const c = engine();
  const seen = [];
  c.onChange((s, dir) => seen.push([s.act, s.cue, dir]));
  c.next();
  c.prev();
  assert.deepEqual(seen, [[0, 1, 1], [0, 0, -1]]);
});

test('replay() fires onChange with dir 0 and the same state', () => {
  const c = engine();
  c.next();
  const seen = [];
  c.onChange((s, dir) => seen.push({ s: { ...s }, dir }));
  c.replay();
  assert.deepEqual(seen, [{ s: { act: 0, cue: 1, id: 'a' }, dir: 0 }]);
  assert.deepEqual(at(c), { act: 0, cue: 1, id: 'a' });
});

test('mashing: 20 rapid next() calls end on the last cue and fire exactly 4 changes', () => {
  const c = engine();
  let fired = 0;
  c.onChange(() => fired++);
  for (let i = 0; i < 20; i++) c.next();
  assert.deepEqual(at(c), { act: 1, cue: 1, id: 'b' });
  assert.equal(fired, 4);
});

test('goto() jumps and fires; out-of-range targets are clamped', () => {
  const c = engine();
  const seen = [];
  c.onChange((s, dir) => seen.push([s.act, s.cue, dir]));
  c.goto(1, 1);
  assert.deepEqual(at(c), { act: 1, cue: 1, id: 'b' });
  c.goto(0, 99);
  assert.deepEqual(at(c), { act: 0, cue: 2, id: 'a' });
  c.goto(-3, -1);
  assert.deepEqual(at(c), { act: 0, cue: 0, id: 'a' });
  assert.deepEqual(seen, [[1, 1, 1], [0, 2, -1], [0, 0, -1]]);
});

test('onChange returns an unsubscribe', () => {
  const c = engine();
  let fired = 0;
  const off = c.onChange(() => fired++);
  c.next();
  off();
  c.next();
  assert.equal(fired, 1);
});

test('state() is a snapshot: mutating it does not move the engine', () => {
  const c = engine();
  const s = c.state();
  s.act = 1;
  s.cue = 1;
  assert.deepEqual(at(c), { act: 0, cue: 0, id: 'a' });
});

test('acts with zero or missing cues are treated as one cue; an empty show is inert', () => {
  const c = engine([{ id: 'x', cues: 0 }, { id: 'y' }]);
  assert.equal(c.next(), true);
  assert.deepEqual(at(c), { act: 1, cue: 0, id: 'y' });
  assert.equal(c.next(), false);

  const none = engine([]);
  assert.equal(none.state(), null);
  assert.equal(none.next(), false);
  assert.equal(none.prev(), false);
  let fired = 0;
  none.onChange(() => fired++);
  none.replay();
  none.goto(0, 0);
  assert.equal(fired, 0);
});
