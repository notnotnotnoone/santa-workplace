#!/usr/bin/env node
/* tools/pack.mjs: copies the runtime files into dist/: the submission folder and what Pages serves. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const RUNTIME = ['index.html', 'core', 'apps', 'vendor', 'assets'];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
for (const entry of RUNTIME) {
  const from = path.join(ROOT, entry);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(DIST, entry), { recursive: true });
}
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
console.log(`Packed ${RUNTIME.filter((e) => fs.existsSync(path.join(ROOT, e))).join(', ')} → dist/`);
