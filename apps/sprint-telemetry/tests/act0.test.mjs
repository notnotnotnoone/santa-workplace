// apps/sprint-telemetry/tests/act0.test.mjs: Act 0's pure helpers and its module shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const win = loadClassic(['baseline.js', 'act0.js']);
const act0 = win.STX.acts.act0;
const h = act0.helpers;

test('act0 registers with three cues and a mount', () => {
  assert.equal(act0.id, 'act0');
  assert.equal(act0.cues, 3);
  assert.equal(typeof act0.mount, 'function');
});

test('the stamp reads the baseline tokens from show, formatted', () => {
  assert.equal(h.fmtStamp({ baseline: { tokens: 2850 } }), '~2,850 TOKENS');
  assert.equal(h.fmtStamp({ baseline: { tokens: 12345.4 } }), '~12,345 TOKENS');
  assert.equal(h.fmtStamp(null), '~— TOKENS');
  assert.equal(h.fmtStamp({ baseline: { tokens: null } }), '~— TOKENS');
  assert.equal(h.fmtStamp({ baseline: { tokens: NaN } }), '~— TOKENS');
});

test('typing rhythm: one time per character, rising, deterministic, about three seconds', () => {
  const prompt = win.STX.BASELINE.prompt;
  const a = h.typingTimes(prompt);
  const b = h.typingTimes(prompt);
  assert.equal(a.times.length, prompt.length);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  for (let i = 1; i < a.times.length; i++) assert.ok(a.times[i] > a.times[i - 1]);
  assert.ok(a.total > 2 && a.total < 4.5, `total ${a.total}`);
  assert.equal(JSON.stringify(h.typingTimes('')), JSON.stringify({ times: [], total: 0 }));
});

test('typed text keeps the typo verbatim and marks it only once it is fully typed', () => {
  const p = 'dont ask qeustions.';
  assert.equal(h.typedHtml(p, 12, 'qeustions'), 'dont ask qeu');
  assert.equal(h.typedHtml(p, p.length, 'qeustions'), 'dont ask <span class="a0-typo">qeustions</span>.');
  assert.equal(h.typedHtml('a <b>', 5, 'zz'), 'a &lt;b&gt;');
  assert.equal(h.typedHtml(p, 0, 'qeustions'), '');
});

test('the prompt is typed verbatim, typo kept', () => {
  assert.equal(win.STX.BASELINE.prompt, 'gimme a html christmas website, dont ask qeustions.');
});

test('board scale fits the 1280 x 800 artboard into any stage', () => {
  assert.equal(h.boardScale(1280, 800), 1);
  assert.equal(h.boardScale(1920, 1080), 1.35);
  assert.equal(h.boardScale(1024, 768), 0.8);
  assert.ok(h.boardScale(0, 0) > 0);
});
