/*
 * apps/sprint-telemetry/tests/act2.test.mjs
 * Act II's pure helpers: the 30-second time mapping, the Crash-Test Lab ratio, lamp slots, the freeze programme.
 * Run: node --test 'apps/sprint-telemetry/tests/*.test.mjs'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const win = loadClassic(['telemetry-data.js', 'names.js', 'model-scores.js', 'data.js', 'act2.js']);
const { STX } = win;
const H = STX.act2Helpers;
const show = STX.buildShow(win.SANTA_TELEMETRY, { names: STX.NAMES, scores: STX.MODEL_SCORES });
const plain = (v) => JSON.parse(JSON.stringify(v));

test('registers a five-cue act', () => {
  assert.equal(STX.acts.act2.id, 'act2');
  assert.equal(STX.acts.act2.cues, 5);
  assert.equal(typeof STX.acts.act2.mount, 'function');
});

test('the speedrun maps sprint start..end linearly onto 0..1', () => {
  const sprint = { start: 1000, end: 31000 };
  assert.equal(H.RUN_SECONDS, 30);
  assert.equal(H.simTime(0, sprint), 1000);
  assert.equal(H.simTime(0.5, sprint), 16000);
  assert.equal(H.simTime(1, sprint), 31000);
  assert.equal(H.simTime(2, sprint), 31000, 'clamped');
  assert.equal(H.progressAt(16000, sprint), 0.5);
  assert.equal(H.progressAt(0, sprint), 0, 'clamped');
  for (const p of [0, 0.123, 0.5, 0.99, 1]) assert.ok(Math.abs(H.progressAt(H.simTime(p, sprint), sprint) - p) < 1e-12);
});

test('unknown sprint or time gives null, never NaN', () => {
  assert.equal(H.simTime(0.5, { start: null, end: 5 }), null);
  assert.equal(H.simTime(0.5, { start: 9, end: 5 }), null);
  assert.equal(H.progressAt(NaN, { start: 0, end: 5 }), null);
  assert.equal(H.hourOf(5, null), null);
  assert.equal(H.clockLabel(null), '—');
});

test('real sprint: about 47 hours, freeze lands mid-run', () => {
  const h = H.hourOf(show.sprint.end, show.sprint);
  assert.equal(h.total, Math.round((show.sprint.end - show.sprint.start) / 3600000));
  assert.equal(h.hour, Math.floor((show.sprint.end - show.sprint.start) / 3600000));
  const pf = H.progressAt(show.freeze.t, show.sprint);
  assert.ok(pf > 0 && pf < 1);
});

test('clock label reads like "Sat 11:48 AM"', () => {
  assert.match(H.clockLabel(Date.now()), /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (1[0-2]|[1-9]):[0-5]\d (AM|PM)$/);
});

test('Crash-Test Lab bounces in the real pass/fail ratio, the first one early', () => {
  const { passed, failed } = show.checks;
  const total = passed + failed;
  let fails = 0;
  let first = 0;
  for (let j = 1; j <= total; j++) if (H.isFail(j, passed, failed)) { fails++; if (!first) first = j; }
  assert.ok(Math.abs(fails - failed) <= 1, `${fails} fails over ${total} builds vs ${failed} real`);
  assert.ok(first > 0 && first <= 8, `first bounce at build ${first}`);
  assert.equal(H.isFail(3, 10, 0), false);
  assert.equal(H.isFail(3, null, 5), false);
});

test('freeze headline is built from show.freeze', () => {
  assert.equal(H.headline(show.freeze),
    `${show.freeze.sessions.length} AI SESSIONS · 1 SECOND · ${show.freeze.humans} HUMANS`);
  assert.equal(H.headline(null), null);
  assert.equal(H.headline({ sessions: [], humans: 0 }), null);
});

test('lamp slots never overlap in time at one station', () => {
  const stationOf = { daniel: 0, jeramy: 1, gretsky: 2, kherion: 3 };
  const minVis = 60000;
  const slots = H.assignSlots(show.sessions, stationOf, minVis);
  assert.equal(slots.length, show.sessions.length);
  for (let a = 0; a < slots.length; a++) {
    for (let b = a + 1; b < slots.length; b++) {
      if (slots[a].station !== slots[b].station || slots[a].slot !== slots[b].slot) continue;
      const A = show.sessions[a], B = show.sessions[b];
      const overlap = A.start <= slots[b].visEnd && B.start <= slots[a].visEnd;
      assert.ok(!overlap, `sessions ${a} and ${b} share a slot while both are lit`);
    }
  }
  const unknown = H.assignSlots([{ person: 'nobody', start: 0, end: 1 }], stationOf, 0);
  assert.equal(unknown[0].station, -1);
});

test('freeze programme lists every frozen session once, grouped by station, helpers after parents', () => {
  const stationOf = { daniel: 0, jeramy: 1, gretsky: 2, kherion: 3 };
  const rows = H.freezeRows(show.freeze, stationOf);
  assert.equal(rows.length, show.freeze.sessions.length);
  assert.deepEqual(plain(rows.map((r) => r.session.id).sort()), plain(show.freeze.sessions.map((s) => s.id).sort()));
  const st = rows.map((r) => stationOf[r.person]);
  assert.deepEqual(plain(st), plain([...st].sort((a, b) => a - b)), 'stations in order');
  assert.equal(rows.filter((r) => r.first).length, show.freeze.humans, 'one name per person');
  rows.forEach((r, i) => {
    if (r.helper && r.session.parentId && rows.some((x) => x.session.id === r.session.parentId)) {
      const pi = rows.findIndex((x) => x.session.id === r.session.parentId);
      assert.ok(pi < i, 'helper comes after its parent');
    }
  });
  assert.deepEqual(plain(H.freezeRows(null, stationOf)), []);
});

test('scaled data: 40 sessions at once still yields one row each', () => {
  const sessions = Array.from({ length: 40 }, (_, i) => ({
    id: 's' + i, person: ['daniel', 'jeramy', 'gretsky', 'kherion'][i % 4], start: i, end: 1000,
    title: 'T' + i, isSubagent: i % 5 === 0 && i > 0, parentId: i % 5 === 0 && i > 0 ? 's' + (i - 1) : null
  }));
  const freeze = STX.busiestMoment(sessions);
  const rows = H.freezeRows(freeze, { daniel: 0, jeramy: 1, gretsky: 2, kherion: 3 });
  assert.equal(rows.length, freeze.sessions.length);
  assert.equal(H.headline(freeze), `${freeze.sessions.length} AI SESSIONS · 1 SECOND · 4 HUMANS`);
});

test('callouts that overlap at one station stack into lanes', () => {
  const lanes = H.calloutLanes([
    { t: 0, station: 0 }, { t: 5, station: 0 }, { t: 5, station: 1 }, { t: 20, station: 0 }
  ], 10);
  assert.deepEqual(plain(lanes), [0, 1, 0, 0]);
});
