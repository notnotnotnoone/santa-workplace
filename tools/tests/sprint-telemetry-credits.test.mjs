// Unit tests for apps/sprint-telemetry/credits.js. Run: node --test tools/tests/sprint-telemetry-credits.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = {};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'apps', 'sprint-telemetry', 'credits.js'), 'utf8'), sandbox, { filename: 'credits.js' });
const C = sandbox.__ST.credits;
const plain = (v) => JSON.parse(JSON.stringify(v));

const sample = [
  { id: 'a', outlined: ['daniel'], executed: ['daniel'] },
  { id: 'b', outlined: ['daniel'], executed: ['jeremy'], handoff: true },
  { id: 'c', outlined: ['gretsky', 'daniel'], executed: ['jeremy', 'gretsky'], handoff: true }
];

test('tally counts each person once per feature on each track', () => {
  assert.deepEqual(plain(C.tally(sample)), {
    total: 3,
    outlined: { daniel: 3, gretsky: 1 },
    executed: { daniel: 1, jeremy: 2, gretsky: 1 },
    handoffs: 2
  });
});

test('tally of nothing is all zero, never NaN', () => {
  assert.deepEqual(plain(C.tally([])), { total: 0, outlined: {}, executed: {}, handoffs: 0 });
  assert.deepEqual(plain(C.tally(undefined)), { total: 0, outlined: {}, executed: {}, handoffs: 0 });
});

test('touches: a person is in a feature if they outlined or executed it', () => {
  assert.equal(C.touches(sample[1], 'jeremy'), true);
  assert.equal(C.touches(sample[1], 'daniel'), true);
  assert.equal(C.touches(sample[1], 'gretsky'), false);
});

test('steering: words per 1M tokens, higher means more words per token', () => {
  const pts = C.steering([
    { id: 'x', tokens: 2e6, promptWords: 100, githubWords: 50, docsWords: 50 },
    { id: 'y', tokens: 0, promptWords: 10, githubWords: 0, docsWords: 0 }
  ]);
  assert.deepEqual(plain(pts), [
    { id: 'x', tokens: 2e6, words: 200, perM: 100 },
    { id: 'y', tokens: 0, words: 10, perM: null }
  ]);
});

test('teamPerM is total words over total tokens', () => {
  assert.equal(C.teamPerM([{ tokens: 1e6, words: 300 }, { tokens: 3e6, words: 100 }]), 100);
  assert.equal(C.teamPerM([]), 0);
});
