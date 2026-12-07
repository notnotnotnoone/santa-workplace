/*
 * apps/sprint-telemetry/tests/act3.test.mjs
 * Act III's real session script (act3-session.js) and its honesty check (act3-check.js).
 * Run: node --test 'apps/sprint-telemetry/tests/*.test.mjs'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const { STX } = loadClassic(['act3-session.js', 'act3-check.js']);
const KINDS = ['task', 'read', 'write', 'fail', 'look', 'review'];

// A plain deep copy (the script lives in another VM realm), safe to break in each test.
const copy = () => JSON.parse(JSON.stringify(STX.ACT3));
const problems = (s) => Array.from(STX.validateAct3(s));

test('the shipped script passes its own check', () => {
  assert.deepEqual(problems(STX.ACT3), []);
});

test('the script is the Wishlist Globe session, measured from after the human answer to the final PASS', () => {
  const s = STX.ACT3;
  assert.equal(s.source, 'Claude Code · Wishlist Globe rebuild · 2026-12-06');
  assert.equal(s.startedAt, '2026-12-06T17:06:29.570Z');
  assert.equal(s.endedAt, '2026-12-06T18:51:55.494Z');
  assert.equal(s.minutes, Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000));
  assert.equal(s.humanTouches, 0);
  assert.ok(Number.isInteger(s.steps) && s.steps > 0);
  assert.ok(Number.isInteger(s.filesEdited) && s.filesEdited > 0);
  assert.equal(typeof s.task, 'string');
  assert.ok(!/[/\\]/.test(s.task), 'task line has no paths');
});

test('six beats in the fixed order, each with short real lines', () => {
  const beats = Array.from(STX.ACT3.beats);
  assert.deepEqual(beats.map((b) => b.kind), KINDS);
  for (const b of beats) {
    assert.equal(typeof b.label, 'string');
    assert.ok(b.lines.length >= 1 && b.lines.length <= 6, `${b.kind}: 1-6 lines`);
    for (const line of b.lines) assert.ok(line.length <= 60, `${b.kind}: "${line}" is over 60 chars`);
  }
});

test('the fail beat carries the real error text, and it is also on screen', () => {
  const fail = STX.ACT3.beats[3];
  assert.equal(fail.error, "ERROR: 0:141: 'uL' : undeclared identifier");
  assert.ok(fail.lines.includes(fail.error));
});

test('reports beats that are not exactly the six kinds in order', () => {
  const swapped = copy();
  [swapped.beats[1], swapped.beats[2]] = [swapped.beats[2], swapped.beats[1]];
  swapped.beats[1].t = swapped.beats[2].t; // keep times ordered so only the kind order is wrong
  assert.ok(problems(swapped).some((p) => /kind/i.test(p)));

  const short = copy();
  short.beats.pop();
  assert.ok(problems(short).length > 0);

  const long = copy();
  long.beats.push({ ...long.beats[5] });
  assert.ok(problems(long).length > 0);

  const none = copy();
  delete none.beats;
  assert.ok(problems(none).length > 0);
});

test('reports a beat time before the start, after the end, or out of order', () => {
  const early = copy();
  early.beats[0].t = '2026-12-06T17:01:21.278Z';
  assert.ok(problems(early).some((p) => /outside|before|after/i.test(p)));

  const late = copy();
  late.beats[5].t = '2026-12-06T18:59:55.855Z';
  assert.ok(problems(late).some((p) => /outside|before|after/i.test(p)));

  const shuffled = copy();
  shuffled.beats[4].t = shuffled.beats[2].t;
  assert.ok(problems(shuffled).some((p) => /order/i.test(p)));

  const junk = copy();
  junk.beats[2].t = 'yesterday';
  assert.ok(problems(junk).length > 0);
});

test('reports start/end times that are missing or backwards', () => {
  const backwards = copy();
  [backwards.startedAt, backwards.endedAt] = [backwards.endedAt, backwards.startedAt];
  assert.ok(problems(backwards).length > 0);

  const missing = copy();
  delete missing.endedAt;
  assert.ok(problems(missing).length > 0);
});

test('reports any human touch', () => {
  for (const n of [1, '0', undefined, null]) {
    const s = copy();
    s.humanTouches = n;
    assert.ok(problems(s).some((p) => /human/i.test(p)), `humanTouches = ${n}`);
  }
});

test('reports private local paths anywhere in the script', () => {
  const users = copy();
  users.beats[1].lines[0] = '/Users/jeremy/.gemini/antigravity/scratch/core/noel.js';
  assert.ok(problems(users).some((p) => /path/i.test(p)));

  const priv = copy();
  priv.beats[3].lines[0] = '$ node /private/tmp/claude-501/x/shoot.cjs';
  assert.ok(problems(priv).some((p) => /path/i.test(p)));

  const inLabel = copy();
  inLabel.beats[4].label = 'Reads /private/tmp/shot.png';
  assert.ok(problems(inLabel).some((p) => /path/i.test(p)));
});

test('reports minutes or steps that are not positive whole numbers', () => {
  for (const [key, bad] of [['minutes', 0], ['minutes', 105.4], ['minutes', '105'], ['steps', -3], ['steps', NaN], ['steps', undefined]]) {
    const s = copy();
    s[key] = bad;
    assert.ok(problems(s).some((p) => p.includes(key)), `${key} = ${bad}`);
  }
});

test('reports too many or too long lines', () => {
  const many = copy();
  many.beats[0].lines = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.ok(problems(many).length > 0);

  const wide = copy();
  wide.beats[0].lines[0] = 'x'.repeat(61);
  assert.ok(problems(wide).length > 0);
});

test('never throws, even on junk', () => {
  for (const junk of [null, undefined, 42, 'act3', [], {}]) {
    const out = problems(junk);
    assert.ok(out.length > 0);
  }
});
