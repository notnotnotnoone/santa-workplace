import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, advance, racing, assertClose } from './load.mjs';

load('race.js');

test('no phones crawl at base speed', () => {
  const r = racing(); advance(r, 10);
  assertClose(r.sleds['9'].progress, 10 / 40, 0.005);
});

test('sabotage hits the leader; the leader hits 2nd', () => {
  const r = racing();
  r.sleds['12'].progress = 0.5; r.sleds['11'].progress = 0.4;
  r.vote('a', '9', 'sabotage'); r.vote('b', '12', 'sabotage');
  const ev = advance(r, 5.7);
  assert.ok(ev.some(e => e.type === 'snowball' && e.from === '9' && e.to === '12'));
  assert.ok(ev.some(e => e.type === 'hit' && e.grade === '11' && e.from === '12'));
});

test('same-lock shield blocks, then expires after 3 s', () => {
  const r = racing();
  r.sleds['12'].progress = 0.5; r.vote('a', '12', 'shield'); r.vote('b', '9', 'sabotage');
  const ev = advance(r, 5.7);
  assert.ok(ev.some(e => e.type === 'blocked' && e.grade === '12' && e.from === '9'));
  assert.equal(r.sleds['12'].slowT, 0);
  advance(r, 2.4);
  assert.equal(r.sleds['12'].shieldT, 0);
});

test('boost pulls ahead', () => {
  const r = racing(); r.vote('a', '9', 'boost'); advance(r, 6.6);
  assert.ok(r.sleds['9'].progress > r.sleds['10'].progress);
});

test('finish, standings, winner and end 8 s after first finisher', () => {
  const r = racing();
  r.sleds['10'].progress = 0.999;
  const ev = advance(r, 0.2);
  assert.deepEqual(ev.find(e => e.type === 'finish'), { type: 'finish', grade: '10', place: 1 });
  assert.equal(r.winner(), '10');
  advance(r, 8.1);
  assert.equal(r.phase, 'finished');
  assert.equal(r.standings()[0], '10');
});

test('reset keeps the grade lock', () => {
  const r = racing(); r.reins('a', '9', 1); r.reset();
  assert.equal(r.phase, 'lobby');
  assert.equal(r.sleds['9'].progress, 0);
  assert.equal(r.reins('a', '10', 1), false);
});

test('hint payload', () => {
  const r = racing(); const h = r.hintPayload();
  assert.deepEqual(Object.keys(h).sort(), ['bpm', 'counts', 'nextLockIn', 'places', 'tallies', 'winner']);
  assert.equal(h.bpm, 120); assert.equal(h.winner, null);
});

test('a huge frame gap is clamped', () => {
  const r = racing(); const t = r.time; r.step(10);
  assertClose(r.time - t, 0.1, 1e-9);
});
