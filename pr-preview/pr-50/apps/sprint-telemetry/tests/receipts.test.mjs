/*
 * apps/sprint-telemetry/tests/receipts.test.mjs
 * The Receipts drawer's pure helpers: value formatting, grouping and re-run flag merging. The drawer's DOM is checked
 * in the browser (npm run check, Task 11 smoke test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const { STX } = loadClassic(['receipts.js']);
const R = STX.receipts;

test('values: numbers grouped, missing shown as an em dash, never NaN', () => {
  assert.equal(R.fmtValue(924248816), '924,248,816');
  assert.equal(R.fmtValue(0.65), '0.65');
  assert.equal(R.fmtValue('11 steps'), '11 steps');
  assert.equal(R.fmtValue(null), '—');
  assert.equal(R.fmtValue(undefined), '—');
  assert.equal(R.fmtNum(NaN), '—');
  assert.equal(R.fmtNum(Infinity), '—');
});

test('groups follow the show order, unknown groups go last in first-seen order', () => {
  const rows = [
    { group: 'Method', label: 'm' }, { group: 'Zeta', label: 'z' }, { group: 'Scale', label: 's1' },
    { group: 'Alpha', label: 'a' }, { group: 'Scale', label: 's2' }, { group: 'Swarm', label: 'w' }, null
  ];
  const groups = R.groupRows(rows);
  assert.deepEqual([...groups.map((g) => g.group)], ['Scale', 'Swarm', 'Method', 'Zeta', 'Alpha']);
  assert.deepEqual([...groups[0].rows.map((r) => r.label)], ['s1', 's2']);
  assert.equal(R.groupRows(undefined).length, 0);
});

test('re-run flags with the same reasons merge into one entry', () => {
  const people = [{ id: 'daniel', name: 'Daniel' }, { id: 'gretsky', name: 'Gretsky' }, { id: 'kherion', name: 'Kherion' }];
  const merged = R.mergeFlags([
    { person: 'daniel', reasons: ['a', 'b'] },
    { person: 'gretsky', reasons: ['a', 'b'] },
    { person: 'kherion', reasons: ['c'] }
  ], people);
  assert.equal(merged.length, 2);
  assert.deepEqual([...merged[0].names], ['Daniel', 'Gretsky']);
  assert.deepEqual([...merged[1].names], ['Kherion']);
  assert.equal(R.mergeFlags(null, null).length, 0);
});
