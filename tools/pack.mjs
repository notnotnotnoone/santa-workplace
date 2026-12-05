#!/usr/bin/env node
/*
 * tools/pack.mjs: copies the runtime files into dist/: the submission folder and what Pages serves.
 * `--submit` first checks that every slot in core/manifest.js has a built apps/<id>/app.js,
 * and refuses (exit 1, dist/ untouched) if any Object is still unbuilt.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const RUNTIME = ['index.html', 'core', 'apps', 'vendor', 'assets'];

if (process.argv.includes('--submit')) {
  const manifest = fs.readFileSync(path.join(ROOT, 'core', 'manifest.js'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  const slotIds = [...manifest.matchAll(/\bid\s*:\s*['"`]([a-z0-9-]+)['"`]/g)].map((m) => m[1]);
  const unbuilt = slotIds.filter((id) => !fs.existsSync(path.join(ROOT, 'apps', id, 'app.js')));
  if (unbuilt.length) {
    console.log(`Not ready to submit. Unbuilt Objects: ${unbuilt.join(', ')}`);
    process.exit(1);
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
for (const entry of RUNTIME) {
  const from = path.join(ROOT, entry);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(DIST, entry), { recursive: true });
}
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
console.log(`Packed ${RUNTIME.filter((e) => fs.existsSync(path.join(ROOT, e))).join(', ')} → dist/`);
