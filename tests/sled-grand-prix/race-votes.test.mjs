import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, advance, racing } from './load.mjs';

load('race.js');
const { createRace } = window.__NOEL_SGP_RACE;

test('countdown then racing', () => {
  const r = createRace({ mode: 'live' }); r.start();
  assert.equal(r.phase, 'countdown'); advance(r, 3.05); assert.equal(r.phase, 'racing');
});

test('latest vote per person counts', () => {
  const r = racing(); r.vote('a', '9', 'boost'); r.vote('a', '9', 'shield');
  assert.deepEqual(r.tally('9'), { boost: 0, sabotage: 0, shield: 1 });
});

test('locks every 5 s and fires the winner, then clears', () => {
  const r = racing(); r.vote('a', '9', 'boost'); r.vote('b', '9', 'boost'); r.vote('c', '9', 'shield');
  const lock = advance(r, 5.05).find(e => e.type === 'lock' && e.grade === '9');
  assert.deepEqual(lock, { type: 'lock', grade: '9', action: 'boost', split: { boost: 2, sabotage: 0, shield: 1 } });
  assert.deepEqual(r.tally('9'), { boost: 0, sabotage: 0, shield: 0 });
});

test('tie goes to the move that reached the top count first', () => {
  const r = racing();
  advance(r, 1); r.vote('a', '9', 'boost'); advance(r, 1); r.vote('b', '9', 'shield');
  advance(r, 1); r.vote('c', '9', 'shield'); advance(r, 1); r.vote('d', '9', 'boost');
  assert.equal(advance(r, 1.05).find(e => e.type === 'lock' && e.grade === '9').action, 'shield');
});

test('empty window fires nothing', () => {
  assert.equal(advance(racing(), 5.05).find(e => e.type === 'lock' && e.grade === '10').action, null);
});

test('votes outside racing and junk are ignored', () => {
  const r = createRace({ mode: 'live' });
  assert.equal(r.vote('a', '9', 'boost'), false); // lobby
  const q = racing();
  assert.equal(q.vote('a', '13', 'boost'), false);
  assert.equal(q.vote('a', '9', 'dance'), false);
  assert.equal(q.vote(undefined, '9', 'boost'), false);
});
