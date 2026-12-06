import test from 'node:test';
import assert from 'node:assert/strict';
import { codexUsageToTokens } from '../lib/codex.mjs';
import { sumTokens } from '../lib/metrics.mjs';

test('OpenAI usage: cached is inside input and reasoning inside output, so nothing doubles', () => {
  const { tokens, totalOnly } = codexUsageToTokens({ input: 1000, cacheRead: 800, output: 300, thinking: 100, cacheWrite: 0, total: 1300 });
  assert.equal(totalOnly, false);
  assert.deepEqual(tokens, { input: 200, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 800, output: 200, thinking: 100 });
  assert.equal(sumTokens(tokens), 1300);
});

test('total-only usage is flagged as an estimate', () => {
  const { tokens, totalOnly } = codexUsageToTokens({ input: 0, cacheRead: 0, output: 0, thinking: 0, cacheWrite: 0, total: 5000 });
  assert.equal(totalOnly, true);
  assert.equal(sumTokens(tokens), 5000);
});
