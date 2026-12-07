// Runs app.js's mount / put-down and live-mode switching against a pretend desk (no browser).
// The pretend ctx.cleanup never runs its callbacks, like core/noel.js today (guarded by `alive`,
// which dispose() clears first), so these tests prove the app tears itself down through unmount().
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const APP = new URL('../../apps/sled-grand-prix/', import.meta.url);
globalThis.window = globalThis;
globalThis.location = { search: '' };

// A forgiving stand-in for any DOM element: every property is another element, calls return elements.
function fakeEl(extra = {}) {
  const store = Object.assign({}, extra);
  return new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k in store) return store[k];
      if (k === 'length') return 0;
      if (k === 'style' || k === 'classList' || k === 'dataset') return (store[k] = fakeEl());
      return fakeEl();
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return fakeEl(); }
  });
}

// Scripts app.js asks for: run the real rules files, stub the 3D world and sound.
const pending = [];
let worlds = [];
globalThis.document = {
  createElement: () => fakeEl(),
  head: { appendChild(s) { pending.push(s); } }
};
function runFile(f) { vm.runInThisContext(fs.readFileSync(new URL(f, APP), 'utf8'), { filename: f }); }
function finishLoading() {
  pending.splice(0).forEach(s => {
    const f = s.src.split('/').pop();
    if (f === 'race.js' || f === 'remote.js') runFile(f);
    if (f === 'world.js') window.__NOEL_SGP_WORLD = {
      createWorld() {
        const w = { disposed: 0, resize() {}, render() {}, effect() {}, project: () => ({ x: 0, y: 0, visible: true }), dispose() { w.disposed++; } };
        worlds.push(w);
        return w;
      }
    };
    if (f === 'sound.js') window.__NOEL_SGP_SOUND = { createSound: () => new Proxy({}, { get: () => () => {} }) };
    s.onload();
  });
}
const tick = () => new Promise(r => setTimeout(r, 0));

let app = null;
globalThis.NOEL = { registerApp(def) { app = def; } };
runFile('app.js');

function mountApp() {
  const attrs = {};
  const root = fakeEl({ setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k] });
  const handlers = {};
  const ctx = {
    token: () => '#88aacc', on() {}, frame() {}, interval() {}, timeout() {}, onResize() {},
    cleanup() {},                                    // like core today: never runs
    events: { on(n, fn) { (handlers[n] = handlers[n] || []).push(fn); }, emit() {} },
    env: { reducedMotion: false }, audio: { context: { state: 'suspended' }, output: {} },
    window: { setTitle() {} }, store: { get: (k, d) => d, set() {} }
  };
  app.mount(root, ctx);
  return { mode: () => attrs['data-mode'], fire: (n, p) => (handlers[n] || []).forEach(fn => fn(p)) };
}

test('put down while the files are still loading: the race never starts', async () => {
  worlds = [];
  mountApp();
  assert.equal(typeof app.unmount, 'function');
  app.unmount();
  finishLoading();
  await tick();
  assert.equal(worlds.length, 0);
});

test('put down after it started: the 3D scene is thrown away', async () => {
  worlds = [];
  mountApp();
  await tick();
  assert.equal(worlds.length, 1);
  app.unmount();
  assert.equal(worlds[0].disposed, 1);
});

test('Stage Mode sent before the files finish loading is remembered', async () => {
  const a = mountApp();
  a.fire('stage:status', { active: true, connectedCount: 0 });
  await tick();
  assert.equal(a.mode(), 'live');
  app.unmount();
});

test('Stage Mode off stays off when a phone keeps talking', async () => {
  const a = mountApp();
  await tick();
  a.fire('stage:status', { active: true });
  assert.equal(a.mode(), 'live');
  a.fire('stage:status', { active: false });
  assert.equal(a.mode(), 'solo');
  a.fire('stage:sled-reins', { grade: '9', rhythm: 1, userId: 'p1' });
  a.fire('stage:sled-action', { grade: '9', action: 'boost', userId: 'p1' });
  assert.equal(a.mode(), 'solo');
  app.unmount();
});

test('a phone talking before any Stage status switches to live (opened mid-show)', async () => {
  const a = mountApp();
  await tick();
  a.fire('stage:sled-reins', { grade: '10', rhythm: 0.5, userId: 'p2' });
  assert.equal(a.mode(), 'live');
  app.unmount();
});

test('junk from a phone does not switch to live', async () => {
  const a = mountApp();
  await tick();
  a.fire('stage:sled-reins', { grade: '13', rhythm: 1, userId: 'p3' });
  a.fire('stage:sled-action', { grade: '9', action: 'boost' });
  assert.equal(a.mode(), 'solo');
  app.unmount();
});
