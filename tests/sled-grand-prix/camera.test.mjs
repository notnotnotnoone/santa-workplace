// Runs the real world.js camera and project() with a stand-in renderer (no browser, no WebGL),
// over whole races with big gaps, and checks every sled stays in frame every frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load, mulberry32 } from './load.mjs';

const ROOT = new URL('../../', import.meta.url);
globalThis.window = globalThis;
globalThis.self = globalThis;
const ctx2d = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => '' : (k === 'roundRect' ? undefined : ctx2d)),
  apply: () => ctx2d, set: () => true
});
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }),
  createElementNS: () => ({ style: {} })
};
vm.runInThisContext(fs.readFileSync(new URL('vendor/three/three.js', ROOT), 'utf8') + ';globalThis.THREE=THREE;');
globalThis.THREE = Object.assign({}, globalThis.THREE);
THREE.WebGLRenderer = class {
  constructor() { this.domElement = { className: '', parentNode: null }; }
  getContext() { return {}; } setPixelRatio() {} setSize() {} render() {} dispose() {} forceContextLoss() {}
};
load('race.js');
load('world.js');

const G = ['9', '10', '11', '12'];
const palette = new Proxy({}, { get: () => '#88aacc' });
const DT = 1 / 30;

// Returns how many frames each grade spent out of frame while racing.
function liveRace(size, rhythms, opts = {}) {
  const w = window.__NOEL_SGP_WORLD.createWorld({ appendChild() {} }, { palette, reducedMotion: false });
  w.resize(size[0], size[1]);
  const race = window.__NOEL_SGP_RACE.createRace({ mode: 'live' });
  race.start();
  const out = {};
  let send = 1;
  for (let i = 0; i < 60 / DT && race.phase !== 'finished'; i++) {
    send += DT;
    if (send >= 1) {
      send = 0;
      G.forEach((g, gi) => { if (rhythms[gi] != null) for (let p = 0; p < 10; p++) race.reins(g + '-' + p, g, rhythms[gi]); });
    }
    if (race.phase === 'racing' && opts.boostLeader) race.vote('b', G[0], 'boost');
    race.step(DT);
    w.render({ phase: race.phase, time: race.time, sleds: race.sleds }, DT);
    if (race.phase === 'racing') G.forEach(g => { if (!w.project(g).visible) out[g] = (out[g] || 0) + 1; });
  }
  w.dispose();
  return out;
}

function soloRace(size, playerRhythm) {
  const w = window.__NOEL_SGP_WORLD.createWorld({ appendChild() {} }, { palette });
  w.resize(size[0], size[1]);
  const race = window.__NOEL_SGP_RACE.createRace({ mode: 'solo', playerGrade: '9', rng: mulberry32(3) });
  race.start();
  const out = {};
  for (let i = 0; i < 60 / DT && race.phase !== 'finished'; i++) {
    race.reins('you', '9', playerRhythm);
    race.step(DT);
    w.render({ phase: race.phase, time: race.time, sleds: race.sleds }, DT);
    if (race.phase === 'racing') G.forEach(g => { if (!w.project(g).visible) out[g] = (out[g] || 0) + 1; });
  }
  w.dispose();
  return out;
}

test('live: a spread-out field (1.0/0.8/0.6/0.4) stays in frame at 1920x1080', () => {
  assert.deepEqual(liveRace([1920, 1080], [1, 0.8, 0.6, 0.4]), {});
});

test('live: a grade with no phones at all stays in frame, even with the leader boosting (900x1200)', () => {
  assert.deepEqual(liveRace([900, 1200], [1, 0.9, 0.9, null], { boostLeader: true }), {});
});

test('solo: a player who never pulls the reins still sees their own sled (1366x768)', () => {
  assert.deepEqual(soloRace([1366, 768], 0), {});
});

test('the order on screen matches the race order', () => {
  const w = window.__NOEL_SGP_WORLD.createWorld({ appendChild() {} }, { palette });
  w.resize(1920, 1080);
  const sleds = {};
  [0.9, 0.6, 0.3, 0.05].forEach((p, i) => { sleds[G[i]] = { progress: p, rhythm: 0, boostT: 0, slowT: 0, shieldT: 0, finished: false }; });
  for (let i = 0; i < 90; i++) w.render({ phase: 'racing', time: i * DT, sleds }, DT);
  const y = G.map(g => w.project(g).y);
  // Further down the track = further from the camera = higher on screen (smaller y).
  assert.ok(y[0] < y[1] && y[1] < y[2] && y[2] < y[3], 'screen order ' + y.join(', '));
  w.dispose();
});
