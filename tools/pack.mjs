#!/usr/bin/env node
/*
 * tools/pack.mjs: copies the runtime files into dist/: the submission folder and what Pages serves.
 * `--submit` first checks that every slot in core/manifest.js has a built apps/<id>/app.js,
 * and refuses (exit 1, dist/ untouched) if any Object is still unbuilt.
 */
import crypto from 'node:crypto';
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
  // Gadgets and toys (like the Boombox) are built into core, so only App slots need an apps/<id>/app.js.
  const slotIds = manifest.split('\n')
    .filter((line) => !/\bkind\s*:\s*['"`](?:gadget|toy)['"`]/.test(line))
    .map((line) => line.match(/\bid\s*:\s*['"`]([a-z0-9-]+)['"`]/)?.[1])
    .filter(Boolean);
  const unbuilt = slotIds.filter((id) => !fs.existsSync(path.join(ROOT, 'apps', id, 'app.js')));
  if (unbuilt.length) {
    console.log(`Not ready to submit. Unbuilt Objects: ${unbuilt.join(', ')}`);
    process.exit(1);
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
// Team notes (briefs, READMEs) inside apps/ and core/ stay out of the submitted folder; vendor/ keeps its licences.
const shipped = (src) => !(src.endsWith('.md') && !src.split(path.sep).includes('vendor'));
for (const entry of RUNTIME) {
  const from = path.join(ROOT, entry);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(DIST, entry), { recursive: true, filter: shipped });
}
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

// Versioned files: the site is served with a 10-minute browser cache per file, so right after a deploy a returning
// browser could mix old cached scripts with new ones and break (a blank page). dist/index.html asks for each of its
// scripts and stylesheets as <file>?v=<its own hash>, and sets window.NOEL_BUILD (a hash of everything) for the Apps'
// files (core/noel.js), so every deploy loads as one matching set. The source index.html stays as it is.
const hashOf = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12);
const indexPath = path.join(DIST, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = html.replace(/(<script src="|<link rel="stylesheet" href=")([^"?#:]+\.(?:js|css))"/g, (all, head, file) => {
  const full = path.join(DIST, file);
  return fs.existsSync(full) ? `${head}${file}?v=${hashOf(fs.readFileSync(full))}"` : all;
});
const build = crypto.createHash('sha256');
(function walk(dir) {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else build.update(name).update(fs.readFileSync(full));
  }
})(DIST);
html = html.replace('<main id="desk"', `<script>window.NOEL_BUILD = '${build.digest('hex').slice(0, 12)}';</script>\n  <main id="desk"`);
fs.writeFileSync(indexPath, html);
console.log(`Packed ${RUNTIME.filter((e) => fs.existsSync(path.join(ROOT, e))).join(', ')} → dist/`);
