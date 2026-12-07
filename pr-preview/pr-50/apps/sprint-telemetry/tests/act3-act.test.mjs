// Act III's pure helpers (act3.js): the stopwatch runs the real session clock, the → key lands on beats, the
// error line splits around its cause, and the receipt reads its numbers from STX.ACT3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const win = loadClassic(['act3-session.js', 'act3-check.js', 'act3.js']);
const A = win.STX.ACT3;
const act = win.STX.acts.act3;
const T = act._test;

test('act3 registers two cues', () => {
  assert.equal(act.id, 'act3');
  assert.equal(act.cues, 2);
  assert.equal(typeof act.mount, 'function');
});

test('fmtClock pads hours, minutes and seconds', () => {
  assert.equal(T.fmtClock(0), '00:00:00');
  assert.equal(T.fmtClock(6325.9), '01:45:25');
  assert.equal(T.fmtClock(NaN), '00:00:00');
});

test('the stopwatch hits each beat on its real time and stops on the real duration', () => {
  const keys = T.clockKeys(A);
  const start = Date.parse(A.startedAt);
  const total = (Date.parse(A.endedAt) - start) / 1000;
  assert.equal(T.realSecondsAt(keys, 0), 0);
  for (const kind of ['read', 'write', 'fail', 'look', 'review']) {
    const beat = A.beats.find((b) => b.kind === kind);
    assert.ok(Math.abs(T.realSecondsAt(keys, T.AT[kind]) - (Date.parse(beat.t) - start) / 1000) < 1e-6, kind);
  }
  assert.ok(Math.abs(T.realSecondsAt(keys, T.AT.pass) - total) < 1e-6);
  assert.ok(Math.abs(T.realSecondsAt(keys, T.AT.end + 5) - total) < 1e-6);
  assert.equal(T.fmtClock(T.realSecondsAt(keys, T.AT.end)).slice(0, 5), '01:45');
  // never runs backwards
  let prev = -1;
  for (let t = 0; t <= T.AT.end; t += 0.05) {
    const v = T.realSecondsAt(keys, t);
    assert.ok(v >= prev);
    prev = v;
  }
});

test('the sequence is about 18 seconds and the beats are in order', () => {
  const order = ['task', 'read', 'write', 'fail', 'look', 'review', 'pass', 'end'].map((k) => T.AT[k]);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(T.AT.end >= 17 && T.AT.end <= 19.5);
});

test('stepTarget: playing jumps to the next beat start, paused to the next beat fully drawn, then the end', () => {
  assert.equal(T.stepTarget(0.5, false), T.AT.read);
  assert.ok(Math.abs(T.stepTarget(0.5, true) - (T.AT.write - 0.02)) < 1e-9);
  assert.equal(T.stepTarget(T.AT.review + 0.5, false), T.AT.end);
  assert.equal(T.stepTarget(T.AT.review + 0.5, true), T.AT.end);
});

test('the error line splits around its quoted cause, and the fix file is the next fix line', () => {
  const fail = A.beats.find((b) => b.kind === 'fail');
  const parts = T.splitError(fail.error);
  assert.equal(parts.before + parts.ident + parts.after, fail.error);
  assert.equal(parts.ident, "'uL'");
  assert.equal(T.fixFileAfter(fail.lines, fail.lines.indexOf(fail.error)), 'earth.js');
});

test('the receipt reads its numbers from STX.ACT3', () => {
  const g = T.receiptGroups(A);
  assert.deepEqual(Array.from(g, (x) => x.n), ['1', String(A.minutes), String(A.steps), String(A.humanTouches)]);
  assert.deepEqual(Array.from(g, (x) => x.label), ['PROMPT', 'MIN', 'STEPS', 'HUMAN TOUCHES']);
  assert.deepEqual(Array.from(T.receiptGroups(null), (x) => x.n), ['1', '—', '—', '—']);
});

test('the markup shows the real error text and no APPROVED stamp', () => {
  const html = T.build(A);
  assert.ok(html.includes('undeclared identifier'));
  assert.ok(html.includes('SUB-AGENT: REVIEWER'));
  assert.ok(!/APPROVED/i.test(html));
  assert.ok(html.includes('act3-browser.png'));
  for (const w of ['READING', 'WRITING', 'TESTING', 'LOOKING', 'DELEGATING', 'PASSED']) assert.ok(html.includes(w), w);
});
