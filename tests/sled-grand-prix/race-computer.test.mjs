import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, advance, racing, soloRacing } from './load.mjs';

load('race.js');

test('computer grades vote and pull in solo', () => {
  const r = soloRacing('9');
  const locks = advance(r, 25.1).filter(e => e.type === 'lock' && e.grade !== '9');
  assert.ok(locks.filter(e => e.action).length >= 12);
  for (const g of ['10', '11', '12']) assert.ok(r.targetRhythm(g) >= 0.25 && r.targetRhythm(g) <= 1);
});

test('the player grade is never computer-driven', () => {
  const r = soloRacing('9');
  const locks = advance(r, 25.1).filter(e => e.type === 'lock' && e.grade === '9');
  assert.ok(locks.every(e => e.action === null));
  assert.equal(r.targetRhythm('9'), 0);
});

test('catch-up help only when behind the player', () => {
  const r = soloRacing('9');
  r.sleds['9'].progress = 0.6; r.sleds['10'].progress = 0.2; advance(r, 1);
  assert.ok(r.targetRhythm('10') >= r.computerSkill('10')); // +0.15 help covers the worst -0.15 wobble
});

test('live mode has no computer at all', () => {
  const r = racing();
  const locks = advance(r, 25.1).filter(e => e.type === 'lock');
  assert.ok(locks.every(e => e.action === null));
  assert.equal(r.targetRhythm('10'), 0);
});
