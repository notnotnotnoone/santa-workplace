#!/usr/bin/env node
/**
 * Bundles `stage-server/public/` phone remote shell assets into `stage-server/src/remote-assets.js`
 * so Cloudflare Workers serve the exact same HTML/CSS/JS with zero Node fs imports and zero drift.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.resolve(__dirname, '../public');
const TARGET_FILE = path.resolve(__dirname, '../src/remote-assets.js');

function toSafeJsLiteral(raw) {
  return JSON.stringify(raw)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildRemoteAssetsModule() {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.css'), 'utf8');
  const helpersJs = fs.readFileSync(path.join(PUBLIC_DIR, 'shell-helpers.js'), 'utf8');
  const js = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.js'), 'utf8');

  return [
    '/**',
    ' * Static Cloudflare Worker bundle assets for the phone remote shell.',
    ' * Generated from `stage-server/public/` by `stage-server/scripts/sync-remote-assets.mjs`.',
    ' * Zero Node-only imports so this runs cleanly in Cloudflare Workers.',
    ' */',
    '',
    `export const REMOTE_HTML = ${toSafeJsLiteral(html)};`,
    '',
    `export const REMOTE_CSS = ${toSafeJsLiteral(css)};`,
    '',
    `export const REMOTE_HELPERS_JS = ${toSafeJsLiteral(helpersJs)};`,
    '',
    `export const REMOTE_JS = ${toSafeJsLiteral(js)};`,
    ''
  ].join('\n');
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCli) {
  const checkOnly = process.argv.includes('--check');
  const nextContent = buildRemoteAssetsModule();

  if (checkOnly) {
    const existing = fs.existsSync(TARGET_FILE) ? fs.readFileSync(TARGET_FILE, 'utf8') : '';
    if (existing !== nextContent) {
      console.error('[sync-remote-assets] stage-server/src/remote-assets.js is out of sync with stage-server/public/');
      process.exit(1);
    }
    console.log('[sync-remote-assets] remote-assets.js matches stage-server/public/ verbatim.');
  } else {
    fs.writeFileSync(TARGET_FILE, nextContent, 'utf8');
    console.log('[sync-remote-assets] Updated stage-server/src/remote-assets.js from stage-server/public/');
  }
}
