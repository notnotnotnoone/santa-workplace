import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, advance, racing, assertClose } from './load.mjs';

load('race.js');
const { createRace } = window.__NOEL_SGP_RACE;

test('grade lock', () => {
  const r = racing(); r.reins('a', '9', 1);
  assert.equal(r.vote('a', '10', 'boost'), false);
  assert.equal(r.reins('a', '10', 1), false);
});

test('phones drop out after 3 s of silence', () => {
  const r = racing();
  ['a', 'b', 'c'].forEach(u => r.reins(u, '9', 0.5));
  assert.equal(r.phoneCounts()['9'], 3);
  advance(r, 3.1);
  assert.equal(r.phoneCounts()['9'], 0);
});

test('live average counts everyone, idle as zero, with a 2-phone prior', () => {
  const r = racing();
  for (let i = 0; i < 5; i++) r.reins('p' + i, '9', 1);
  for (let i = 0; i < 5; i++) r.reins('q' + i, '9', 0);
  assertClose(r.targetRhythm('9'), 5 / 12);
  r.reins('solo', '10', 1); assertClose(r.targetRhythm('10'), 1 / 3);
  assert.equal(r.targetRhythm('11'), 0);
});

test('solo mode has no prior', () => {
  const r = createRace({ mode: 'solo', playerGrade: '11' });
  r.start(); advance(r, 3.05); r.reins('you', '11', 0.8);
  assertClose(r.targetRhythm('11'), 0.8);
});

test('clamps and rejects junk', () => {
  const r = racing();
  r.reins('a', '9', 5); assertClose(r.targetRhythm('9'), 1 / 3);
  assert.equal(r.reins('b', '9', NaN), false);
  assert.equal(r.reins('c', '13', 0.5), false);
  assert.equal(r.reins(undefined, '9', 0.5), false);
});

test('smoothed rhythm follows the target', () => {
  const r = racing();
  for (let s = 0; s < 3; s++) {
    for (let i = 0; i < 8; i++) r.reins('p' + i, '9', 1);
    advance(r, 1);
  }
  assertClose(r.sleds['9'].rhythm, 8 / 10, 0.03);
});
