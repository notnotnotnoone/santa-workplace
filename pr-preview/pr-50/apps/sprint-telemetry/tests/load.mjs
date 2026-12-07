/*
 * apps/sprint-telemetry/tests/load.mjs
 * Test helper: runs the app's classic scripts (no import/export) in one shared VM context, the way the browser
 * runs them from index.html. Inside the context `window === globalThis`, so `window.STX = window.STX || {}` works.
 *
 *   const win = loadClassic(['cues.js']);       // paths are relative to apps/sprint-telemetry/
 *   win.STX.createCueEngine(...)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadClassic(files, extraGlobals = {}) {
  const sandbox = vm.createContext({ console, ...extraGlobals });
  vm.runInContext('globalThis.window = globalThis;', sandbox);
  for (const file of files) {
    const full = path.isAbsolute(file) ? file : path.join(APP_DIR, file);
    vm.runInNewContext(fs.readFileSync(full, 'utf8'), sandbox, { filename: full });
  }
  return sandbox;
}
