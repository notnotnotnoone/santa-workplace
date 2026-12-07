/*
 * apps/sprint-telemetry/tests/ascii.test.mjs
 * The backdrop's pure helpers, and the sound cues against a fake audio graph.
 * Run: node --test 'apps/sprint-telemetry/tests/*.test.mjs'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const { STX } = loadClassic(['ascii.js', 'sfx.js']);
const A = STX.asciiInternals;

test('cells are about 14 px at 1280 wide, scale with the stage, never under 9 px', () => {
  assert.equal(A.cellSize(1280).cw, 14);
  assert.equal(A.cellSize(1920).cw, 21);
  assert.equal(A.cellSize(400).cw, 9);
  assert.ok(A.cellSize(1280).ch > A.cellSize(1280).cw);
});

test('glyphs stay inside the allowed set and get heavier with intensity', () => {
  assert.equal(A.GLYPHS, ' .:-=+*#%@');
  assert.equal(A.glyphFor(0), 0);
  assert.equal(A.glyphFor(-1), 0);
  assert.equal(A.glyphFor(NaN), 0);
  assert.equal(A.glyphFor(1), 9);
  assert.equal(A.glyphFor(5), 9);
  let last = 0;
  for (let v = 0.01; v <= 1; v += 0.01) {
    const gi = A.glyphFor(v);
    assert.ok(gi >= last && gi >= 1 && gi <= 9);
    last = gi;
  }
});

test('alpha stays low, and a dimmed cell sits at or under 0.04', () => {
  assert.ok(A.LEVELS.every((a) => a > 0 && a <= 0.3));
  assert.ok(A.LEVELS[A.DIM_MAX_LEVEL] <= 0.04);
  assert.equal(A.levelFor(1, 1), A.LEVELS.length - 1);
  assert.ok(A.levelFor(1, 0.72) < A.LEVELS.length - 1, 'frost alpha is lower');
  assert.equal(A.levelFor(0, 1), 0);
});

test('strokes lie along the radius from the centre', () => {
  // ids: 10 ─, 11 │, 12 ╲, 13 ╱
  assert.equal(A.strokeFor(1, 0), 10);
  assert.equal(A.strokeFor(-1, 0), 10);
  assert.equal(A.strokeFor(0, 1), 11);
  assert.equal(A.strokeFor(0, -1), 11);
  assert.equal(A.strokeFor(1, 1), 12);   // down-right
  assert.equal(A.strokeFor(-1, -1), 12); // up-left
  assert.equal(A.strokeFor(1, -1), 13);  // up-right
});

test('noise is smooth, bounded and repeatable', () => {
  for (let i = 0; i < 500; i++) {
    const x = i * 0.37;
    const y = i * 0.11;
    const v = A.fbm(x, y, i * 0.05);
    assert.ok(v >= 0 && v <= 1);
    assert.equal(v, A.fbm(x, y, i * 0.05));
    assert.ok(Math.abs(A.noise3(x, y, 0) - A.noise3(x + 0.001, y, 0)) < 0.01);
  }
});

test('every mode exists', () => {
  assert.deepEqual(Object.keys(A.MODES).sort(), ['breathe', 'calm', 'flow', 'frost', 'stretch']);
  assert.equal(A.MODES.frost[1], 0, 'frost is frozen');
  assert.ok(A.MODES.calm[0] < A.MODES.breathe[0], 'calm is lower amplitude');
});

test('dim rects accept {x,y,w,h} and DOMRect-like boxes, and drop junk', () => {
  const out = A.normRects([{ x: 1, y: 2, w: 3, h: 4 }, { left: 5, top: 6, width: 7, height: 8 }, null, { x: 0, y: 0, w: 0, h: 5 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(out)), [{ x: 1, y: 2, w: 3, h: 4 }, { x: 5, y: 6, w: 7, h: 8 }]);
  assert.equal(A.normRects(null).length, 0);
});

/* ------------------------------------------------------------------ sound, against a fake audio graph */

function fakeAudio() {
  const made = [];
  const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = (kind) => {
    const n = { kind, connected: [], disconnected: false, connect(to) { this.connected.push(to); }, disconnect() { this.disconnected = true; } };
    made.push(n);
    return n;
  };
  const source = (kind) => Object.assign(node(kind), {
    started: null, stopped: null, frequency: param(),
    start(t) { this.started = t; }, stop(t) { this.stopped = t; }
  });
  const context = {
    state: 'running', currentTime: 1, sampleRate: 8000,
    createOscillator: () => source('osc'),
    createBufferSource: () => source('buffer'),
    createGain: () => Object.assign(node('gain'), { gain: param() }),
    createBiquadFilter: () => Object.assign(node('filter'), { frequency: param() }),
    createBuffer: (ch, frames, rate) => ({ sampleRate: rate, getChannelData: () => new Float32Array(frames) })
  };
  const output = node('output');
  return { audio: { context, output }, made };
}

function fakeStore() {
  const data = {};
  return { data, get: (k, f) => (k in data ? data[k] : f), set: (k, v) => { data[k] = v; } };
}

test('sound starts off and stays silent until toggled', () => {
  const { audio, made } = fakeAudio();
  const sfx = STX.createSfx(audio);
  assert.equal(sfx.enabled, false);
  sfx.thud(); sfx.chime(); sfx.bass(); sfx.bright();
  assert.equal(made.filter((n) => n.kind === 'osc').length, 0);
});

test('toggle returns the new state and persists it under "sound"', () => {
  const { audio } = fakeAudio();
  const store = fakeStore();
  const sfx = STX.createSfx(audio, store);
  assert.equal(sfx.toggle(), true);
  assert.equal(sfx.enabled, true);
  assert.equal(store.data.sound, true);
  assert.equal(sfx.toggle(), false);
  assert.equal(store.data.sound, false);
  assert.equal(STX.createSfx(fakeAudio().audio, { get: () => true, set() {} }).enabled, true, 'restores a saved on');
});

test('without a store the toggle still works, in memory', () => {
  const sfx = STX.createSfx(fakeAudio().audio);
  assert.equal(sfx.toggle(), true);
  assert.equal(sfx.enabled, true);
});

test('every cue schedules stop() on every source and releases its nodes when it ends', () => {
  const { audio, made } = fakeAudio();
  const sfx = STX.createSfx(audio);
  sfx.toggle();
  sfx.thud(); sfx.chime(); sfx.bass(); sfx.bright();
  const sources = made.filter((n) => n.kind === 'osc' || n.kind === 'buffer');
  assert.equal(sources.length, 2 + 2 + 2 + 3);
  for (const s of sources) {
    assert.ok(s.started != null && s.stopped > s.started, 'stop scheduled after start');
    assert.ok(s.stopped - s.started < 1.5, 'short');
  }
  // Every gain ends in ctx.audio.output.
  for (const gNode of made.filter((n) => n.kind === 'gain')) assert.ok(gNode.connected.includes(audio.output));
  sources.forEach((s) => s.onended());
  assert.ok(made.filter((n) => n.kind !== 'output').every((n) => n.disconnected), 'all nodes released');
});

test('the bass lasts about 0.4 s', () => {
  const { audio, made } = fakeAudio();
  const sfx = STX.createSfx(audio);
  sfx.toggle();
  sfx.bass();
  const osc = made.filter((n) => n.kind === 'osc');
  assert.ok(Math.abs(osc[0].stopped - osc[0].started - 0.42) < 0.03);
});

test('mashing caps the voices', () => {
  const { audio, made } = fakeAudio();
  const sfx = STX.createSfx(audio);
  sfx.toggle();
  for (let i = 0; i < 100; i++) sfx.bright();
  assert.ok(made.filter((n) => n.kind === 'osc').length <= 26);
});

test('no audio, no crash', () => {
  const sfx = STX.createSfx(null);
  sfx.toggle();
  sfx.thud(); sfx.chime(); sfx.bass(); sfx.bright();
  assert.equal(sfx.enabled, true);
});

/* ------------------------------------------------------------------ the backdrop, against a fake canvas */

function fakeCanvasWorld() {
  const log = { fillText: 0, fieldBlits: [], stageBlits: 0 };
  const ctx2d = (owner) => new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillText') return () => { log.fillText++; };
      if (k === 'drawImage') return (...a) => { if (owner.isField) log.fieldBlits.push(a); };
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  let made = 0;
  const document = {
    createElement() {
      const c = { width: 0, height: 0, isField: false };
      made++;
      // The atlas is made after the field (buildGrid, then buildAtlas): the field is the first canvas per resize.
      c.isField = made % 2 === 1;
      c.getContext = () => ctx2d(c);
      return c;
    }
  };
  const stage = new Proxy({}, { get(t, k) { if (k === 'drawImage') return () => { log.stageBlits++; }; return k in t ? t[k] : () => {}; }, set(t, k, v) { t[k] = v; return true; } });
  return { log, document, stage };
}

function backdrop(opts) {
  const world = fakeCanvasWorld();
  const win = loadClassic(['ascii.js'], { document: world.document, devicePixelRatio: 1 });
  const ascii = win.STX.createAscii(world.stage, (n) => (n === '--stx-mono' ? 'monospace' : 'gray'), opts);
  return { ascii, log: world.log };
}

test('glyphs are rendered once per resize; frames only blit', () => {
  const { ascii, log } = backdrop();
  ascii.draw(1 / 60, 0, 1280, 800);
  const first = log.fillText;
  assert.ok(first > 0);
  for (let i = 0; i < 30; i++) ascii.draw(1 / 60, i / 60, 1280, 800);
  assert.equal(log.fillText, first, 'no fillText per frame');
  assert.equal(log.stageBlits, 31, 'one blit of the field per frame');
  ascii.draw(1 / 60, 1, 1024, 768);
  assert.ok(log.fillText > first, 're-rendered after a resize');
});

test('every mode draws without errors, and ripples come and go', () => {
  const { ascii, log } = backdrop();
  for (const m of ['breathe', 'stretch', 'flow', 'frost', 'calm', 'nonsense']) {
    ascii.setMode(m);
    ascii.ripple(640, 400, 1);
    ascii.ripple(null, null);
    ascii.ripple(NaN, 3, 1);
    for (let i = 0; i < 20; i++) ascii.draw(1 / 30, i, 1280, 800);
  }
  assert.equal(ascii.mode, 'calm');
  assert.ok(log.fieldBlits.length > 0);
});

test('under a dimmed rect, every glyph drawn uses an alpha of 0.04 or less', () => {
  const { ascii, log } = backdrop();
  const rect = { x: 300, y: 300, w: 600, h: 150 };
  ascii.draw(1 / 60, 0, 1280, 800);
  ascii.dim([rect]);
  for (let i = 0; i < 90; i++) ascii.draw(1 / 60, i / 60, 1280, 800); // let the fade settle
  log.fieldBlits.length = 0;
  ascii.ripple(600, 375, 1); // even a slam under the text stays quiet
  for (let i = 0; i < 60; i++) ascii.draw(1 / 60, i / 60, 1280, 800);
  const L = A.LEVELS.length;
  let checked = 0;
  for (const [, sx, sy, sw, sh, dx, dy] of log.fieldBlits) {
    const cxp = dx + sw / 2;
    const cyp = dy + sh / 2;
    // Well inside the rect (the dim pads it, so the edges are covered too).
    if (cxp < rect.x + 20 || cxp > rect.x + rect.w - 20 || cyp < rect.y + 20 || cyp > rect.y + rect.h - 20) continue;
    const level = Math.round(sy / sh) % L;
    assert.ok(A.LEVELS[level] <= 0.04, `level ${level} under text`);
    checked++;
  }
  assert.ok(checked > 0, 'some cells under the rect were redrawn');
});

test('reduced motion paints a still field once, then only blits it', () => {
  const { ascii, log } = backdrop({ reducedMotion: true });
  ascii.draw(1 / 60, 0, 1280, 800);
  const painted = log.fieldBlits.length;
  assert.ok(painted > 0);
  ascii.ripple(640, 400, 1);
  for (let i = 0; i < 30; i++) ascii.draw(1 / 60, i / 60, 1280, 800);
  assert.equal(log.fieldBlits.length, painted, 'nothing repainted while still');
  ascii.setMode('calm');
  ascii.draw(1 / 60, 1, 1280, 800);
  assert.ok(log.fieldBlits.length >= painted, 'a mode change repaints once');
  const after = log.fieldBlits.length;
  ascii.draw(1 / 60, 1, 1280, 800);
  assert.equal(log.fieldBlits.length, after);
});
