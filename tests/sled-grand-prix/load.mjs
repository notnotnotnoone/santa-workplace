// Test helpers for the Sled Grand Prix rules. The app files are classic scripts,
// so they run in this context and expose themselves on window (= globalThis here).
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const APP = new URL('../../apps/sled-grand-prix/', import.meta.url);

export function load(file) {
  globalThis.window = globalThis;
  vm.runInThisContext(fs.readFileSync(new URL(file, APP), 'utf8'), { filename: file });
}

// Step the race in 50 ms frames; returns every event fired.
export function advance(race, secs) {
  const out = [];
  const n = Math.round(secs / 0.05);
  for (let i = 0; i < n; i++) out.push(...race.step(0.05));
  return out;
}

export function racing(opts = { mode: 'live' }) {
  const r = window.__NOEL_SGP_RACE.createRace(opts);
  r.start();
  advance(r, 3.05);
  return r;
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function soloRacing(grade, seed = 7) {
  return racing({ mode: 'solo', playerGrade: grade, rng: mulberry32(seed) });
}

export function assertClose(actual, expected, tol = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} is not within ${tol} of ${expected}`);
}
