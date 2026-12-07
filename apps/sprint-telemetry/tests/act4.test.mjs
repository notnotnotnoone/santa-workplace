/*
 * apps/sprint-telemetry/tests/act4.test.mjs
 * Act IV's pure helpers and scene markup, against the real show data and stripped data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const win = loadClassic(['telemetry-data.js', 'names.js', 'model-scores.js', 'baseline.js', 'data.js', 'act4.js']);
const STX = win.STX;
const H = STX.act4Helpers;
const show = STX.buildShow(win.SANTA_TELEMETRY, { names: STX.NAMES, scores: STX.MODEL_SCORES });

test('registers act4 with three cues', () => {
  assert.equal(STX.acts.act4.id, 'act4');
  assert.equal(STX.acts.act4.cues, 3);
  assert.equal(typeof STX.acts.act4.mount, 'function');
});

test('splits model names into brand and model', () => {
  assert.deepEqual({ ...H.splitName('Claude Opus 5.5') }, { brand: 'Claude', model: 'Opus 5.5' });
  assert.deepEqual({ ...H.splitName('Gemini 4 Hydrogen Medium') }, { brand: 'Gemini 4', model: 'Hydrogen Medium' });
  assert.deepEqual({ ...H.splitName('solo') }, { brand: '', model: 'solo' });
  assert.equal(H.splitName(null).model, '—');
});

test('formats shares, dollars and short counts honestly', () => {
  assert.equal(H.fmtShare(0.6016666), '60%');
  assert.equal(H.fmtShare(0.0733), '7.3%');
  assert.equal(H.fmtShare(0.04), '4%');
  assert.equal(H.fmtShare(null), '—');
  assert.equal(H.fmtUSD(297.27), '$297');
  assert.equal(H.fmtUSD(0.42), '$0.42');
  assert.equal(H.fmtUSD(null), '—');
  assert.equal(H.fmtShort(676131228), '676M');
  assert.equal(H.fmtShort(30910822), '30.9M');
  assert.equal(H.fmtShort(1.24e9), '1.2B');
  assert.equal(H.fmtShort(null), '—');
  assert.equal(H.fmtOne(16.745), '16.7');
});

test('the MVP stands in the middle of the lineup', () => {
  assert.deepEqual([...H.lineupOrder(5)], [4, 2, 1, 3, 5]);
  assert.deepEqual([...H.lineupOrder(1)], [1]);
  assert.deepEqual([...H.lineupOrder(0)], []);
});

test('tally marks: one per edit today, a shared scale when edits grow', () => {
  assert.equal(H.editsPerTick(show.models), 1);
  assert.equal(H.editsPerTick([{ fileEdits: 5000 }, { fileEdits: 10 }]), 11);
  const marks = (H.tickPath(361).match(/M/g) || []).length;
  assert.equal(marks, 361);
  assert.equal(H.tickPath(99999).match(/M/g).length, 480); // capped to the field
  assert.equal(H.tickPath(0), '');
});

test('words of AI work per human word use output tokens x 0.75', () => {
  assert.equal(H.aiWordsPerWord(show.directorLeverage), Math.round(show.directorLeverage.aiTokensPerWord * 0.75));
  assert.equal(H.aiWordsPerWord(show.directorLeverage), 108); // 4,022,686 output tokens x 0.75 / 27,969 words
  assert.equal(H.aiWordsPerWord({ aiTokensPerWord: null }), null);
  assert.equal(H.aiWordsPerWord(null), null);
});

test('lines per word become literal code lines and rings', () => {
  const b = H.barsFor(2.53);
  assert.equal(b.per, 1);
  assert.deepEqual([...b.bars].map((v) => Math.round(v * 100) / 100), [1, 1, 0.53]);
  assert.deepEqual([...H.barsFor(0.93).bars].map((v) => Math.round(v * 100) / 100), [0.93]);
  assert.equal(H.barsFor(null).bars.length, 0);
  assert.ok(H.barsFor(40).bars.length <= 6);
  assert.equal(H.ringsFor(2.53), 3);
  assert.equal(H.ringsFor(0.93), 1);
  assert.equal(H.ringsFor(null), 0);
  assert.equal(H.ringsFor(30), 4);
});

test('the human word comes from the Act 0 prompt', () => {
  assert.equal(H.humanWord(STX.BASELINE), 'gimme');
  assert.equal(H.humanWord(null), 'go');
});

test('lineup cards show every model with OVR unverified when null', () => {
  const html = H.lineupScene(show);
  assert.equal((html.match(/class="stx-a4-slot/g) || []).length, show.models.length);
  for (const m of show.models) {
    if (m.ovr === null) assert.match(html, /unverified/);
  }
  assert.match(html, /\$297/);
  assert.match(html, /of compute/);
  assert.match(html, /60%/);
  assert.match(html, /MVP/);
  assert.doesNotMatch(html, /NaN|undefined/);
});

test('director cards: people without stats show dashes, never zero, and no shockwave', () => {
  const html = H.directorsScene(show);
  assert.equal((html.match(/class="stx-a4-dc[ "]/g) || []).length, show.people.length);
  const kherion = html.split('data-person="kherion"')[1].split('data-person=')[0];
  assert.match(kherion, /is-nostats|stx-a4-shock" data-rings="0"/);
  assert.match(kherion, /data-rings="0"/);
  assert.doesNotMatch(kherion, /stx-a4-bar"/);
  assert.doesNotMatch(kherion, />0<\/span><span class="stx-a4-stat-l">tokens/);
  assert.match(html, /stx-a4-ch">g<\/span><span class="stx-a4-ch">i</);
  assert.doesNotMatch(html, /NaN|undefined/);
});

test('poster shows the three biggest numbers', () => {
  const html = H.posterScene(show);
  assert.match(html, new RegExp(show.total.toLocaleString('en-US')));
  assert.match(html, new RegExp('>' + show.books + '<'));
  assert.match(html, /\$357/);
});

test('scenes survive a missing show', () => {
  for (const fn of [H.lineupScene, H.directorsScene, H.posterScene]) {
    const html = fn(null);
    assert.doesNotMatch(html, /NaN|undefined/);
  }
});
