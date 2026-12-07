/*
 * apps/sprint-telemetry/tests/data.test.mjs
 * The data adapter: every number the show puts on stage comes through STX.buildShow.
 * Run: node --test 'apps/sprint-telemetry/tests/*.test.mjs'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const FILES = ['telemetry-data.js', 'names.js', 'model-scores.js', 'data.js'];

function load() {
  const win = loadClassic(FILES);
  const STX = win.STX;
  const T = win.SANTA_TELEMETRY;
  const extras = { names: STX.NAMES, scores: STX.MODEL_SCORES };
  return { STX, T, extras, show: STX.buildShow(T, extras) };
}

// Plain copy: objects come from another VM realm, so deepEqual would trip on their prototypes.
const plain = (v) => JSON.parse(JSON.stringify(v));
const clone = (v) => JSON.parse(JSON.stringify(v));

// Walk everything: numbers must be finite, nothing may be undefined. Returns the bad paths.
function badValues(v, path = 'show', out = []) {
  if (v === undefined) out.push(path + ' is undefined');
  else if (typeof v === 'number' && !Number.isFinite(v)) out.push(path + ' = ' + v);
  else if (Array.isArray(v)) v.forEach((x, i) => badValues(x, path + '[' + i + ']', out));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) badValues(v[k], path + '.' + k, out);
  return out;
}

test('exports the adapter and the two editable tables', () => {
  const { STX } = load();
  assert.equal(typeof STX.buildShow, 'function');
  assert.equal(typeof STX.busiestMoment, 'function');
  assert.equal(typeof STX.NAMES, 'object');
  assert.equal(typeof STX.MODEL_SCORES, 'object');
});

test('names.js holds the decided display names, signature apps and PR apps', () => {
  const { STX } = load();
  assert.deepEqual(plain(STX.NAMES.models), {
    'claude-opus-5-5': 'Claude Opus 5.5',
    'claude-sonnet-5-5': 'Claude Sonnet 5.5',
    'claude-haiku-5-5': 'Claude Haiku 5.5',
    'gemini-4-hydrogen-medium': 'Gemini 4 Hydrogen Medium',
    'gemini-4-neon-high': 'Gemini 4 Neon High',
    'gemini-4-neon-medium': 'Gemini 4 Neon Medium',
    'gemini-4-hydrogen-xhigh': 'Gemini 4 Hydrogen XHigh',
    'gemini-4-hydrogen-tiered-high': 'Gemini 4 Hydrogen Tiered High'
  });
  assert.deepEqual(plain(STX.NAMES.signatureApps), {
    jeramy: 'Polar Observatory', gretsky: 'Wishlist Globe', kherion: 'Santa Tracker', daniel: '3D Desk'
  });
  assert.deepEqual(plain(STX.NAMES.prApps), {
    10: 'Polar Observatory', 21: 'Wishlist Globe', 16: 'Santa Tracker', 19: '3D Desk', 28: 'The Outside',
    13: 'Workshop Telemetry'
  });
});

test('model-scores.js starts every model empty (no guessed OVR)', () => {
  const { STX } = load();
  const ids = Object.keys(STX.NAMES.models);
  assert.deepEqual(Object.keys(STX.MODEL_SCORES).sort(), ids.slice().sort());
  for (const id of ids) assert.deepEqual(plain(STX.MODEL_SCORES[id]), { score: null, source: '', checked: '' });
});

test('baseline constants and the scale numbers', () => {
  const { show } = load();
  assert.deepEqual(plain(show.baseline), { tokens: 2850, lines: 59, chars: 9277 });
  assert.equal(show.total, 924248816);
  assert.equal(show.websites, Math.round(924248816 / 2850));
  assert.equal(show.books, 642);
  assert.ok(Math.abs(show.booksExact - 641.8394555555556) < 1e-9);
});

test('words written use output tokens only, printed at 250 words a page, 0.1 mm a sheet', () => {
  const { show } = load();
  assert.equal(show.wordsWritten, 4022686 * 0.75);
  assert.equal(show.printedPages, show.wordsWritten / 250);
  assert.ok(Math.abs(show.stackMeters - show.printedPages * 0.0001) < 1e-9);
});

test('headline highlights pass through', () => {
  const { show, T } = load();
  assert.equal(show.readingYears, T.highlights.readingYears.value);
  assert.equal(show.apiValueUSD, T.highlights.equivalentApiValueUSD.value);
  assert.equal(show.chaosSparks, 11);
  assert.deepEqual(plain(show.checks), { passed: 173, failed: 13 });
  assert.equal(show.sprint.start, Date.parse(T.meta.sprintStart));
  assert.equal(show.sprint.end, Date.parse(T.meta.sprintEnd));
  assert.deepEqual(plain(show.directorLeverage), {
    wordsTyped: 27969,
    aiTokensPerWord: 4022686 / 27969, // output tokens only, not the tracker's figure (which counts thinking)
    linesPerWord: T.highlights.directorLeverage.linesPerHumanWord
  });
});

test('people: fixed order, Kherion shows only git numbers', () => {
  const { show } = load();
  assert.deepEqual(plain(show.people.map((p) => p.id)), ['daniel', 'jeramy', 'gretsky', 'kherion']);
  const k = show.people.find((p) => p.id === 'kherion');
  assert.equal(k.hasStats, false);
  assert.equal(k.tokens, null);
  assert.equal(k.apiUSD, null);
  assert.equal(k.topModel, null);
  assert.equal(k.wordsTyped, null);
  assert.equal(k.linesPerWord, null);
  assert.equal(k.commits, 15);
  assert.equal(k.signatureApp, 'Santa Tracker');
  const j = show.people.find((p) => p.id === 'jeramy');
  assert.equal(j.name, 'Jeremy');
  assert.equal(j.hasStats, true);
  assert.equal(j.tokens, 676131228);
  assert.equal(j.wordsTyped, 3608);
  assert.equal(j.linesPerWord, 9121 / 3608);
  assert.equal(j.topModel, 'Claude Opus 5.5');
  assert.equal(j.signatureApp, 'Polar Observatory');
});

test('models: top five by file edits, ranked, OVR empty until Daniel fills it', () => {
  const { show } = load();
  assert.equal(show.models.length, 5);
  assert.equal(show.models[0].id, 'claude-opus-5-5');
  assert.equal(show.models[0].rank, 1);
  assert.equal(show.models[0].name, 'Claude Opus 5.5');
  assert.deepEqual(plain(show.models.map((m) => m.rank)), [1, 2, 3, 4, 5]);
  assert.deepEqual(plain(show.models.map((m) => m.id)), [
    'claude-opus-5-5', 'gemini-4-hydrogen-medium', 'gemini-4-neon-high', 'gemini-4-neon-medium', 'claude-sonnet-5-5'
  ]);
  for (const m of show.models) {
    assert.equal(m.ovr, null);
    assert.equal(m.ovrSource, null);
  }
  assert.equal(show.models[0].editShare, 361 / (361 + 145 + 44 + 25 + 22 + 3));
});

test('a filled-in score shows as OVR with its source; unknown ids keep their raw id', () => {
  const { STX, T, extras } = load();
  const data = clone(T);
  data.highlights.modelMvp.roster.push({ model: 'mystery-1', provider: 'x', tokens: 1, costUSD: 0, fileEdits: 9999 });
  const scores = { ...extras.scores, 'claude-opus-5-5': { score: 70, source: 'https://example.org', checked: '2026-12-07' } };
  const show = STX.buildShow(data, { names: extras.names, scores });
  assert.equal(show.models[0].id, 'mystery-1');
  assert.equal(show.models[0].name, 'mystery-1');
  const opus = show.models.find((m) => m.id === 'claude-opus-5-5');
  assert.equal(opus.ovr, 70);
  assert.equal(opus.ovrSource, 'https://example.org');
});

test('freeze: the busiest moment of named sessions', () => {
  const { show } = load();
  assert.equal(show.freeze.sessions.length, 8);
  assert.equal(show.freeze.humans, 3);
  assert.equal(new Date(show.freeze.t).toISOString().slice(0, 16), '2026-12-05T19:48');
});

test('busiestMoment keeps the first maximum and counts distinct humans', () => {
  const { STX } = load();
  const s = (id, person, start, end) => ({ id, person, start, end });
  // Two sessions are open at t=11 and again at t=51: the first one wins.
  const m = STX.busiestMoment([s('a', 'x', 0, 100), s('b', 'y', 10, 20), s('c', 'x', 50, 60)]);
  assert.equal(m.t, 11);
  assert.deepEqual(plain(m.sessions.map((x) => x.id)), ['a', 'b']);
  assert.equal(m.humans, 2);
  const same = STX.busiestMoment([s('a', 'x', 0, 100), s('c', 'x', 50, 60)]);
  assert.equal(same.t, 51);
  assert.deepEqual(plain(same.sessions.map((x) => x.id)), ['a', 'c']);
  assert.equal(same.humans, 1);
  assert.equal(STX.busiestMoment([]), null);
  assert.equal(STX.busiestMoment(null), null);
});

test('sessions and milestones are shaped and in time order', () => {
  const { show, T } = load();
  assert.equal(show.sessions.length, T.swarm.sessions.length);
  const s0 = show.sessions[0];
  assert.deepEqual(Object.keys(s0).sort(), ['end', 'id', 'isSubagent', 'parentId', 'person', 'start', 'title'].sort());
  for (let i = 1; i < show.sessions.length; i++) assert.ok(show.sessions[i - 1].start <= show.sessions[i].start);
  assert.equal(show.milestones.length, T.swarm.milestones.length);
  for (let i = 1; i < show.milestones.length; i++) assert.ok(show.milestones[i - 1].t <= show.milestones[i].t);
  const merged = show.milestones.filter((m) => m.prNumber === 21);
  assert.ok(merged.length > 0);
  for (const m of merged) {
    assert.equal(m.type, 'pr_merged');
    assert.equal(m.app, 'Wishlist Globe');
  }
  const commit = show.milestones.find((m) => m.type === 'commit');
  assert.equal(commit.prNumber, null);
  assert.equal(commit.app, null);
});

test('galaxy and book caps, each explained in Receipts', () => {
  const { show } = load();
  assert.deepEqual(plain(show.galaxy), { dotCap: 60000, websitesPerDot: Math.max(1, Math.ceil(show.websites / 60000)) });
  assert.equal(show.galaxy.websitesPerDot, 6);
  assert.equal(show.bookCap, 1500);
  assert.ok(show.receipts.some((r) => /60,000/.test(r.value + r.label + r.basis) && /dot/i.test(r.label + r.basis)));
  assert.ok(show.receipts.some((r) => /1,500/.test(r.value + r.label + r.basis) && /block/i.test(r.label + r.basis)));
});

test('receipts: every row is shaped, grouped, and covers every highlight basis', () => {
  const { show, T } = load();
  const groups = ['Scale', 'Swarm', 'Code', 'Models', 'People', 'Method'];
  for (const r of show.receipts) {
    assert.ok(groups.includes(r.group), 'unknown group ' + r.group);
    assert.equal(typeof r.label, 'string');
    assert.equal(typeof r.value, 'string');
    assert.equal(typeof r.basis, 'string');
  }
  for (const [key, h] of Object.entries(T.highlights)) {
    if (h && typeof h.basis === 'string') {
      assert.ok(show.receipts.some((r) => r.basis === h.basis), 'missing basis for highlights.' + key);
    }
  }
});

test('receipts: constants, token breakdown, roster, people, rerun reasons, history', () => {
  const { STX, show, T } = load();
  const all = show.receipts.map((r) => r.label + ' | ' + r.value + ' | ' + r.basis).join('\n');
  for (const needle of ['1,440,000', '0.75', '250', '0.1 mm', '2,850', '9,277']) assert.ok(all.includes(needle), needle);
  const tokenRows = show.receipts.filter((r) => r.group === 'Scale').map((r) => r.label.toLowerCase());
  for (const k of ['input', 'cache write', 'cache write (1 h)', 'cache read', 'output', 'thinking']) {
    assert.ok(tokenRows.some((l) => l.includes(k)), 'token breakdown ' + k);
  }
  const modelRows = show.receipts.filter((r) => r.group === 'Models');
  for (const m of T.highlights.modelMvp.roster) {
    const name = STX.NAMES.models[m.model];
    const row = modelRows.find((r) => r.label.includes(name));
    assert.ok(row, 'roster row ' + name);
    assert.ok(/OVR/.test(row.value) && /unverified/.test(row.value), 'OVR unverified on ' + name);
  }
  for (const p of ['Daniel', 'Jeremy', 'Gretsky', 'Kherion']) {
    assert.ok(show.receipts.some((r) => r.group === 'People' && r.label.includes(p)), 'people row ' + p);
  }
  for (const p of T.meta.people) for (const reason of p.rerunReasons) {
    assert.ok(show.receipts.some((r) => r.basis === reason || r.value === reason), 'rerun reason ' + reason);
  }
  for (const k of ['commitsSeen', 'commitsCounted', 'squashCopiesDropped']) {
    assert.ok(all.includes(String(T.meta.history[k])), 'history ' + k);
  }
  assert.ok(/squash/i.test(all));
});

test('receipts: AI-hours vs human-hours ratio and the 11-step peak with its basis', () => {
  const { show, T } = load();
  const ratio = show.receipts.find((r) => /AI-hours vs human-hours/i.test(r.label));
  assert.ok(ratio, 'ratio row');
  assert.ok(ratio.value.includes('0.65'));
  assert.equal(ratio.basis, T.highlights.humanToAiLeverage.basis);
  const peak = show.receipts.find((r) => /11-step peak/i.test(r.label));
  assert.ok(peak, 'peak row');
  assert.ok(peak.value.includes('11'));
  assert.equal(peak.basis, T.highlights.peakSimultaneousSwarm.basis);
});

test('flags list the people who need to re-run, with reasons', () => {
  const { show } = load();
  const ids = show.flags.map((f) => f.person);
  assert.ok(ids.includes('daniel'));
  assert.ok(ids.includes('gretsky'));
  assert.ok(!ids.includes('jeramy'));
  for (const f of show.flags) assert.ok(f.reasons.length > 0);
});

test('the real data yields no NaN, Infinity or undefined anywhere', () => {
  const { show } = load();
  assert.deepEqual(badValues(show), []);
});

test('stripped data: no throw, every number finite or null, no freeze', () => {
  const { STX, extras } = load();
  const show = STX.buildShow({ meta: {}, scale: {}, highlights: {}, swarm: {}, credits: {} }, extras);
  assert.deepEqual(badValues(show), []);
  assert.equal(show.freeze, null);
  assert.equal(show.total, null);
  assert.equal(show.books, null);
  assert.deepEqual(plain(show.people.map((p) => p.id)), ['daniel', 'jeramy', 'gretsky', 'kherion']);
  assert.deepEqual(plain(show.models), []);
  assert.deepEqual(plain(show.baseline), { tokens: 2850, lines: 59, chars: 9277 });
  assert.equal(show.bookCap, 1500);
  assert.equal(show.galaxy.dotCap, 60000);
  // Totally missing data and missing extras too.
  assert.deepEqual(badValues(STX.buildShow(undefined)), []);
  assert.deepEqual(badValues(STX.buildShow(null, {})), []);
});

test('scaled data (teammates re-run, numbers grow): books and websites still sane', () => {
  const { STX, T, extras } = load();
  const data = clone(T);
  data.scale.totalTokens *= 10;
  data.highlights.harryPotter.seriesRead *= 10;
  const show = STX.buildShow(data, extras);
  assert.equal(show.books, 6418);
  assert.ok(Number.isFinite(show.websites));
  assert.equal(show.galaxy.websitesPerDot, Math.max(1, Math.ceil(show.websites / 60000)));
  assert.deepEqual(badValues(show), []);
});

test('director leverage: the stage figure is output tokens x 0.75 / words typed, with a Receipts row', () => {
  const { show, T, STX, extras } = load();
  const row = show.receipts.find((r) => r.label === 'Words of AI work per human word (Act IV)');
  assert.ok(row, 'Receipts explains the Act IV figure');
  assert.equal(row.group, 'People');
  assert.equal(row.value, '108');
  assert.match(row.basis, /4,022,686/);
  assert.match(row.basis, /27,969/);
  const t = clone(T);
  delete t.highlights.directorLeverage.humanWordsTyped;
  assert.equal(STX.buildShow(t, extras).directorLeverage.aiTokensPerWord, null);
  const t2 = clone(T);
  delete t2.scale.tokenBreakdown.output;
  const s2 = STX.buildShow(t2, extras);
  assert.equal(s2.directorLeverage.aiTokensPerWord, null);
  assert.equal(s2.receipts.find((r) => r.label === 'Words of AI work per human word (Act IV)').value, '—');
});

test('Act III gets a Swarm Receipts row when its session script is loaded', () => {
  assert.equal(load().show.receipts.some((r) => /Act III/.test(r.label)), false);
  const win = loadClassic(['telemetry-data.js', 'names.js', 'model-scores.js', 'act3-session.js', 'data.js']);
  const show = win.STX.buildShow(win.SANTA_TELEMETRY, { names: win.STX.NAMES, scores: win.STX.MODEL_SCORES });
  const row = show.receipts.find((r) => r.label === 'One prompt, hands off (Act III)');
  assert.ok(row);
  assert.equal(row.group, 'Swarm');
  assert.equal(row.value,
    '1 prompt · 105 min · 353 steps · 0 human touches · 2026-12-06 17:06 UTC → 2026-12-06 18:51 UTC');
  assert.match(row.basis, /116 min · 391 tool calls/);
  assert.match(row.basis, /setup question/);
});

test('chaos sparks: the draw cap is data, and Receipts says when the real peak is over it', () => {
  const { show, T, STX, extras } = load();
  assert.equal(show.chaosSparkCap, 40);
  const label = 'Chaos sparks drawn (Act II)';
  assert.equal(show.receipts.find((r) => r.label === label).value, '40 at most · real peak 11');
  const big = clone(T);
  big.highlights.peakSimultaneousSwarm.agents = 120;
  assert.equal(STX.buildShow(big, extras).receipts.find((r) => r.label === label).value,
    '40 at most · real peak 120 · 40 drawn');
  const none = clone(T);
  delete none.highlights.peakSimultaneousSwarm;
  delete none.scale.peakSimultaneousAgents;
  const s = STX.buildShow(none, extras);
  assert.equal(s.chaosSparks, null);
  assert.equal(s.receipts.find((r) => r.label === label).value, '40 at most · real peak —');
});
