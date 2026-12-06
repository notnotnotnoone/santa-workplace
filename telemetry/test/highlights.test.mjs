import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHighlights, peakWindow, sessionBuckets } from '../lib/highlights.mjs';
import { emptyTokenBreakdown } from '../lib/metrics.mjs';

test('peak 60-minute burn slides over 5-minute buckets', () => {
  const b = {
    '2026-12-05T10:00:00.000Z': { tokens: 10, costUSD: 1 },
    '2026-12-05T10:55:00.000Z': { tokens: 20, costUSD: 2 },
    '2026-12-05T11:00:00.000Z': { tokens: 30, costUSD: 3 },
    '2026-12-05T13:00:00.000Z': { tokens: 40, costUSD: 4 },
  };
  assert.deepEqual(peakWindow(b), { tokens: 50, costUSD: 5, start: '2026-12-05T10:55:00.000Z' });
});

test('old files without buckets spread tokens over their working time', () => {
  const s = { totalTokens: 120, costUSD: 12, workingTurns: [['2026-12-05T10:00:00.000Z', '2026-12-05T10:15:00.000Z']] };
  const out = sessionBuckets(s);
  assert.equal(Object.keys(out).length, 3);
  assert.equal(Math.round(Object.values(out).reduce((a, x) => a + x.tokens, 0)), 120);
  assert.deepEqual(sessionBuckets({ ...s, includedInParent: true }), {});
});

test('highlights stay finite with no data at all', () => {
  const h = computeHighlights({
    tokenBreakdown: emptyTokenBreakdown(), totalTokens: 0, costUSD: 0, agentComputeHours: 0, buckets: {}, sessions: [], contributors: [],
    git: { files: [], commits: [], totalLinesAdded: 0, totalLinesDeleted: 0, survivingLines: 0 }, modelRoster: [], fileModelEdits: new Map(), peak: { peak: 0, peakAt: null },
  });
  assert.doesNotMatch(JSON.stringify(h), /NaN|Infinity/);
  assert.equal(h.humanToAiLeverage.value, 0);
  assert.equal(h.longestAutonomousRun, null);
});
