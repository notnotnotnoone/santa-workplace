/*
 * apps/sprint-telemetry/tests/act1.test.mjs
 * Act I's pure helpers: draw caps, the book pyramid, the flood timeline, the galaxy and the stage numbers.
 * Run: node --test 'apps/sprint-telemetry/tests/*.test.mjs'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

function load() {
  const win = loadClassic(['telemetry-data.js', 'names.js', 'model-scores.js', 'data.js', 'act1.js']);
  const STX = win.STX;
  const show = STX.buildShow(win.SANTA_TELEMETRY, { names: STX.NAMES, scores: STX.MODEL_SCORES });
  return { STX, H: STX.act1Helpers, show };
}

test('act1 registers five cues', () => {
  const { STX } = load();
  assert.equal(STX.acts.act1.id, 'act1');
  assert.equal(STX.acts.act1.cues, 5);
  assert.equal(typeof STX.acts.act1.mount, 'function');
});

test('galaxy dots respect the cap from data.js and cover every website', () => {
  const { H, show } = load();
  const p = H.galaxyPlan(show.websites, show.galaxy);
  assert.ok(p.dots <= show.galaxy.dotCap);
  assert.ok(p.dots * p.perDot >= show.websites);
  // two million websites: still capped
  const big = H.galaxyPlan(2000000, { dotCap: 60000, websitesPerDot: Math.ceil(2000000 / 60000) });
  assert.ok(big.dots <= 60000);
  assert.equal(H.galaxyPlan(null, show.galaxy).dots, 0);
});

test('website tally starts at 1 and ends on the real count', () => {
  const { H, show } = load();
  const p = H.galaxyPlan(show.websites, show.galaxy);
  assert.equal(H.websiteTally(1, p.dots, show.websites), 1);
  assert.equal(H.websiteTally(p.dots, p.dots, show.websites), show.websites);
  assert.ok(H.websiteTally(p.dots - 1, p.dots, show.websites) < show.websites);
  assert.equal(H.websiteTally(5, p.dots, null), null);
});

test('book plan: one per box set up to the cap, blocks past it, real count at the end', () => {
  const { H, show } = load();
  const p = H.bookPlan(show.books, show.bookCap);
  assert.deepEqual({ ...p }, { units: show.books, perUnit: 1, singles: show.books });
  const big = H.bookPlan(5000, 1500);
  assert.ok(big.units <= 1500);
  assert.equal(big.singles, 6);
  assert.ok(6 + (big.units - 6) * big.perUnit >= 5000);
  assert.equal(H.booksTally(big.units, big, 5000), 5000);
  assert.equal(H.booksTally(6, big, 5000), 6);
  assert.ok(H.booksTally(big.units - 1, big, 5000) < 5000);
  assert.equal(H.bookPlan(null, 1500).units, 0);
  assert.equal(H.bookPlan(0, 1500).units, 0);
});

test('pyramid: 1, then 5 more make a 3-high pyramid, slots never repeat, rows sit on rows', () => {
  const { H } = load();
  for (const n of [1, 2, 6, 15, 642, 1500]) {
    const p = H.pyramidOrder(n);
    assert.equal(p.offsets.length, n);
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      const key = p.rowOf[i] + ':' + p.offsets[i];
      assert.ok(!seen.has(key), 'duplicate slot ' + key);
      seen.add(key);
      // every box above the floor rests on the two boxes below it, which landed earlier
      if (p.rowOf[i] > 0) {
        assert.ok(seen.has((p.rowOf[i] - 1) + ':' + (p.offsets[i] - 0.5)), 'unsupported ' + key);
        assert.ok(seen.has((p.rowOf[i] - 1) + ':' + (p.offsets[i] + 0.5)), 'unsupported ' + key);
      }
    }
  }
  const six = H.pyramidOrder(6);
  assert.deepEqual([...six.rowOf], [0, 0, 0, 1, 1, 2]);
  assert.equal(six.rows, 3);
});

test('flood timeline: ascending, one alone, five slams, then the rest', () => {
  const { H, show } = load();
  const tl = H.floodTimeline(show.books, 0.5);
  for (let i = 1; i < show.books; i++) {
    assert.ok(tl.land[i] >= tl.land[i - 1], 'land order at ' + i);
    assert.ok(tl.land[i] - tl.fall[i] >= tl.land[i - 1] - tl.fall[i - 1] - 1e-6, 'start order at ' + i);
  }
  assert.ok(tl.land[1] - tl.land[0] > 0.5);
  assert.ok(tl.land[6] - tl.land[5] > 0.8, 'a breath before the flood');
  assert.ok(tl.end < 12, 'the flood cue stays short');
  assert.equal(H.landedBy(tl.land, tl.end), show.books);
  assert.equal(H.landedBy(tl.land, 0), 0);
});

test('galaxy is deterministic, sorted outward, and keeps a clear eye for the square', () => {
  const { H } = load();
  const a = H.makeGalaxy(5000, 7);
  const b = H.makeGalaxy(5000, 7);
  assert.deepEqual([...a.x.slice(0, 50)], [...b.x.slice(0, 50)]);
  for (let i = 1; i < a.r.length; i++) assert.ok(a.r[i] >= a.r[i - 1]);
  assert.ok(a.r[0] >= a.hub - 1e-6);
  assert.equal(H.countWithin(a.r, a.r[99]), 100);
});

test('stage numbers: words line, square size, alpha colours', () => {
  const { H, show } = load();
  assert.deepEqual({ ...H.wordsLine(show.wordsWritten) }, { big: '3.0', unit: 'million words' });
  assert.deepEqual({ ...H.wordsLine(null) }, { big: '—', unit: 'words' });
  assert.equal(H.fmtInt(924248816), '924,248,816');
  assert.equal(H.fmtInt(null), '—');
  assert.equal(H.squareSize(), 14); // Act 0's held square (act0.js SQUARE_PX)
  assert.equal(H.withAlpha('#F7F5F0', 0), 'rgba(247,245,240,0)');
  assert.equal(H.withAlpha('rgba(22, 21, 26, 0.16)', 0), 'rgba(22,21,26,0)');
});
