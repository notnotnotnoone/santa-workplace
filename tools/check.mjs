#!/usr/bin/env node
/*
 * tools/check.mjs: the quality gate. Daniel-owned.
 *
 *   npm run check                 whole OS
 *   npm run check -- --app <id>   one app
 *
 * Static: no import/export/fetch, no app-made AudioContext (apps use ctx.audio), app folder shape, raw colours only in the app's palette block, CSS scoped to .app-<id>.
 * Runtime: loads index.html over file:// in headless Chromium at laptop + projector sizes,
 * self-tests the kernel, opens every app, and fails on console errors, uncaught exceptions,
 * [NOEL] contract violations, network requests, page overflow and cleanup leaks.
 * Screenshots land in .check/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.check');
const argv = process.argv.slice(2);
const ONLY = argv.includes('--app') ? argv[argv.indexOf('--app') + 1] : null;

const failures = [];
const fail = (where, message) => failures.push(`${where}: ${message}`);
const rel = (p) => path.relative(ROOT, p).replaceAll('\\', '/');

/* ------------------------------------------------------------------ static */

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

function stripJsComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
}

function stripCssComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '');
}

const JS_RULES = [
  [/^\s*(import|export)\s/m, 'uses ES module syntax (import/export); classic scripts only'],
  [/\bimport\s*\(/, 'uses dynamic import(); classic scripts only'],
  [/\bfetch\s*\(/, 'uses fetch(); breaks on file://. Put data in a .js file'],
  [/\bXMLHttpRequest\b/, 'uses XMLHttpRequest; breaks on file://'],
];

/* Applied to files under apps/ only: core/audio.js owns the one AudioContext in the OS. */
const APP_JS_RULES = [
  [/(?<!Offline)\b(webkit)?AudioContext\s*\(/, 'creates its own AudioContext; use ctx.audio (one shared mixer)'],
  // Aliasing the constructor (const AC = window.AudioContext; new AC()) would dodge the rule above.
  [/\bwebkitAudioContext\b|\b(window|globalThis|self)\s*\.\s*AudioContext\b|\[\s*['"`](webkit)?AudioContext['"`]\s*\]/, 'reaches for the AudioContext constructor; use ctx.audio (one shared mixer)'],
  [/\bNOEL\s*\.\s*audio\b/, 'uses NOEL.audio directly; apps use ctx.audio (core owns the mixer)'],
];

/* Self-test of the rule above, so a regex slip cannot silently let apps through. */
const [audioRule] = APP_JS_RULES[0];
if (!audioRule.test('const a = new AudioContext();')) fail('check', 'AudioContext rule misses new AudioContext()');
if (!audioRule.test('new window.webkitAudioContext()')) fail('check', 'AudioContext rule misses webkitAudioContext');
if (audioRule.test('new OfflineAudioContext(1, 44100, 44100)')) fail('check', 'AudioContext rule wrongly flags OfflineAudioContext');
const flagsApp = (code) => APP_JS_RULES.some(([re]) => re.test(code));
for (const code of [
  'new (window.AudioContext || window.webkitAudioContext)()',
  'const AC = window.AudioContext;',
  'new window.webkitAudioContext()',
  'const AC = globalThis.AudioContext; new AC()',
  "new window['AudioContext']()",
  'NOEL.audio.context()',
  "NOEL . audio.outputFor('x')",
]) if (!flagsApp(code)) fail('check', `AudioContext rules miss: ${code}`);
for (const code of [
  'new OfflineAudioContext(1, 44100, 44100)',
  'new webkitOfflineAudioContext(1, 1, 44100)',
  'ctx.audio.context.createGain()',
  'const c = ctx.audio.context;',
]) if (flagsApp(code)) fail('check', `AudioContext rules wrongly flag: ${code}`);

const appsDirPrefix = path.join(ROOT, 'apps') + path.sep;
for (const file of [...walk(path.join(ROOT, 'core')), ...walk(path.join(ROOT, 'apps'))]) {
  if (!file.endsWith('.js')) continue;
  const src = stripJsComments(fs.readFileSync(file, 'utf8'));
  for (const [re, message] of JS_RULES) if (re.test(src)) fail(rel(file), message);
  if (file.startsWith(appsDirPrefix)) {
    for (const [re, message] of APP_JS_RULES) if (re.test(src)) fail(rel(file), message);
  }
}

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (/type=["']module["']/.test(indexHtml)) fail('index.html', 'uses type="module"');
if (/(src|href)=["']https?:/.test(indexHtml)) fail('index.html', 'loads something from the network');

/* Selectors of a stylesheet (top level and inside @media/@supports; keyframe steps skipped). */
function selectorsOf(css) {
  const out = [];
  const stack = [];
  let buf = '';
  for (const ch of css) {
    if (ch === '{') {
      const pre = buf.trim();
      buf = '';
      const top = stack[stack.length - 1];
      if (pre.startsWith('@')) stack.push(/^@(-[a-z]+-)?keyframes/.test(pre) ? 'keyframes' : 'at');
      else if (top === 'keyframes') stack.push('step');
      else if (top === 'rule') stack.push('rule'); // nested rule inside an already-scoped one
      else { out.push(pre); stack.push('rule'); }
    } else if (ch === '}') { stack.pop(); buf = ''; }
    else if (ch === ';') buf = '';
    else buf += ch;
  }
  return out;
}

function splitSelectorList(list) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

/*
 * Raw colours in an app's CSS. They are allowed in exactly one place: as the value of a custom property
 * (`--name: <colour>`) inside a rule whose selector is exactly `.app-<id>` (the app's palette block).
 * Everywhere else they are violations. Returns [{ line, text }] (1-based lines).
 */
function rawColourViolations(css, id) {
  const palette = `.app-${id}`;
  const out = [];
  const stack = []; // selector text of each open block ('' for at-rules)
  let buf = '';
  let line = 1;
  let startLine = 1;
  let paren = 0;
  let quote = '';
  const flush = () => {
    const decl = buf.trim();
    if (decl && RAW_COLOUR.test(decl)) {
      const inPalette = stack[stack.length - 1] === palette && /^--[\w-]+\s*:/.test(decl);
      if (!inPalette) out.push({ line: startLine, text: decl });
    }
    buf = '';
  };
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\n') line++;
    if (!buf.trim() && !/\s/.test(ch)) startLine = line;
    if (quote) {
      buf += ch;
      if (ch === '\\') buf += css[++i] ?? '';
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue; }
    if (ch === '(') paren++;
    if (ch === ')') paren = Math.max(0, paren - 1);
    if (paren === 0 && ch === '{') {
      const pre = buf.trim();
      stack.push(pre.startsWith('@') ? '' : pre);
      buf = '';
    } else if (paren === 0 && ch === ';') flush();
    else if (paren === 0 && ch === '}') { flush(); stack.pop(); }
    else buf += ch;
  }
  flush();
  return out;
}

const appsDir = path.join(ROOT, 'apps');
const appIds = fs.existsSync(appsDir)
  ? fs.readdirSync(appsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
  : [];

const manifestSrc = stripJsComments(fs.readFileSync(path.join(ROOT, 'core', 'manifest.js'), 'utf8'));
const slotIds = [...manifestSrc.matchAll(/\bid\s*:\s*['"`]([a-z0-9-]+)['"`]/g)].map((m) => m[1]);

for (const id of appIds) {
  if (ONLY && id !== ONLY) continue;
  const dir = path.join(appsDir, id);
  if (!slotIds.includes(id)) fail(`apps/${id}`, 'has no slot in core/manifest.js. Daniel registers slots on main first');
  const js = path.join(dir, 'app.js');
  const css = path.join(dir, 'app.css');
  if (!fs.existsSync(js)) { fail(`apps/${id}`, 'missing app.js'); continue; }
  if (!fs.existsSync(css)) fail(`apps/${id}`, 'missing app.css (required, even if small)');

  const jsSrc = stripJsComments(fs.readFileSync(js, 'utf8'));
  if (!/NOEL\.registerApp\s*\(/.test(jsSrc)) fail(`apps/${id}/app.js`, 'never calls NOEL.registerApp()');
  else if (!new RegExp(`id\\s*:\\s*['"\`]${id}['"\`]`).test(jsSrc)) {
    fail(`apps/${id}/app.js`, `registerApp id must be '${id}' (matching the folder)`);
  }

  for (const file of walk(dir).filter((f) => f.endsWith('.css'))) {
    const src = stripCssComments(fs.readFileSync(file, 'utf8'));
    for (const { line, text } of rawColourViolations(src, id)) {
      fail(`${rel(file)}:${line}`, `raw colour outside the palette block. Raw colours are only allowed as custom properties (--name: <colour>) inside the rule \`.app-${id} { ... }\` (your palette, once, at the top of app.css); everywhere else use var(--name) → ${text}`);
    }
    const scope = new RegExp(`^\\.app-${id}(?![\\w-])`);
    for (const list of selectorsOf(src)) {
      for (const sel of splitSelectorList(list)) {
        if (!scope.test(sel)) fail(rel(file), `selector "${sel}" must start with .app-${id}`);
      }
    }
  }
}

/* ------------------------------------------------------------------ runtime */

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(2);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'projector', width: 1920, height: 1080 },
];
const INDEX_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
let summary = { registered: [], planned: [] };

for (const [vi, vp] of VIEWPORTS.entries()) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = [];
  const flush = (where) => { errors.splice(0).forEach((e) => fail(where, e)); };

  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`uncaught ${e.name}: ${e.message}`));
  page.on('requestfailed', (r) => {
    const url = r.url();
    const m = url.match(/\/apps\/([a-z0-9-]+)\/app\.js$/);
    if (m && !fs.existsSync(path.join(appsDir, m[1], 'app.js'))) return; // planned slot, not built yet
    if (!url.startsWith('file:')) return; // reported by the route handler
    errors.push(`failed to load ${url}`);
  });
  await page.route(/^(https?|wss?):/, (route) => {
    errors.push(`network request (must be offline-safe): ${route.request().url()}`);
    return route.abort();
  });

  await page.goto(INDEX_URL);
  try {
    await page.waitForFunction(() => document.documentElement.classList.contains('is-booted'), null, { timeout: 15000 });
  } catch {
    fail(`desk @ ${vp.name}`, 'never finished booting (is-booted not set within 15s)');
    flush(`desk @ ${vp.name}`);
    await page.close();
    continue;
  }
  const vendor = await page.evaluate(() => ({
    three: typeof THREE === 'object' && typeof THREE.WebGLRenderer === 'function',
    addons: ['RoundedBoxGeometry', 'GLTFLoader', 'EffectComposer', 'RenderPass', 'BokehPass', 'OutputPass', 'RoomEnvironment']
      .filter((n) => typeof (window.THREE && THREE[n]) !== 'function'),
    gsap: typeof gsap === 'object' && typeof gsap.timeline === 'function',
    font: typeof NOEL_FONTS === 'object' && /^data:font\/woff2;base64,/.test(NOEL_FONTS.caveat || ''),
  }));
  if (!vendor.three) fail(`vendor @ ${vp.name}`, 'THREE is not loaded');
  if (vendor.addons.length) fail(`vendor @ ${vp.name}`, `THREE is missing add-ons: ${vendor.addons.join(', ')}`);
  if (!vendor.gsap) fail(`vendor @ ${vp.name}`, 'gsap is not loaded');
  if (!vendor.font) fail(`vendor @ ${vp.name}`, 'NOEL_FONTS.caveat is not a woff2 data URL');

  await sleep(2600); // let the sky fade in

  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth > innerWidth,
    y: document.documentElement.scrollHeight > innerHeight,
  }));
  if (overflow.x || overflow.y) fail(`desk @ ${vp.name}`, 'page overflows the viewport');
  await page.screenshot({ path: path.join(OUT, `desk-${vp.name}.png`) });
  flush(`desk @ ${vp.name}`);

  summary = await page.evaluate(() => ({
    registered: NOEL._debug.registered(),
    planned: NOEL.slots().filter((s) => s.status === 'planned').map((s) => s.id),
  }));

  /* Kernel self-test, once */
  if (vi === 0 && !ONLY) {
    const problems = await page.evaluate(async () => {
      const out = [];
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const base = NOEL._debug.subscriptions();
      const hits = { watch: 0, event: 0, frame: 0, resize: 0 };
      NOEL.defineSlots([{ id: 'check-kind-default', title: 'k', owner: 'core' }]);
      const def = NOEL.slots().find((s) => s.id === 'check-kind-default');
      if (!def || def.kind !== 'app') out.push(`a slot without kind should default to 'app' (got ${def && def.kind})`);
      NOEL.defineSlots([{ id: 'check-probe', title: 'Check probe', owner: 'core', size: [320, 220] }]);
      NOEL.registerApp({
        id: 'check-probe',
        mount(root, ctx) {
          root.textContent = 'probe';
          ctx.state.watch('world.weather', () => hits.watch++);
          ctx.events.on('desk:notify', () => hits.event++);
          ctx.frame(() => hits.frame++);
          ctx.onResize(() => hits.resize++);
          ctx.on(window, 'resize', () => {});
          ctx.interval(() => {}, 1000);
          ctx.store.set('k', { a: 1 });
          if (!ctx.store.get('k', null) || ctx.store.get('k', null).a !== 1) out.push('ctx.store round-trip failed');
          ctx.store.remove('k');
          if (NOEL.audio._debug.outputs() !== 0) out.push('an audio output existed before any app asked for one');
          if (NOEL.audio.master !== null) out.push('an AudioContext existed before any app asked for one');
          const a = ctx.audio;
          if (!(a.context instanceof AudioContext)) out.push('ctx.audio.context is not an AudioContext');
          if (a.output.context !== a.context) out.push('ctx.audio.output is not on the shared context');
          if (ctx.audio !== a) out.push('ctx.audio is not stable across reads');
          if (NOEL.audio._debug.outputs() !== 1) out.push('ctx.audio did not create exactly one output');
        },
      });
      const before = NOEL.state.get('world.weather');
      NOEL.open('check-probe');
      NOEL.state.set('world.weather', before === 'snow' ? 'clear' : 'snow');
      NOEL.events.emit('desk:notify', { title: 'Kernel self-test', body: 'Ignore me.' });
      await wait(300);
      if (hits.watch !== 1) out.push(`ctx.state.watch fired ${hits.watch}x (expected 1)`);
      if (hits.event !== 1) out.push(`ctx.events.on fired ${hits.event}x (expected 1)`);
      if (hits.frame < 2) out.push('ctx.frame did not run');
      if (hits.resize < 1) out.push('ctx.onResize did not fire');
      NOEL.close('check-probe');
      NOEL.state.set('world.weather', before);
      const frames = hits.frame;
      await wait(150);
      if (hits.frame !== frames) out.push('ctx.frame kept running after close');
      if (hits.watch !== 1) out.push('ctx.state.watch fired after close');
      if (NOEL._debug.subscriptions() !== base) out.push('subscriptions leaked after close');
      if (NOEL._debug.running().length) out.push('window still tracked as running after close');
      if (NOEL.audio._debug.outputs() !== 0) out.push('audio output leaked after close');
      return out;
    });
    problems.forEach((p) => fail('kernel', p));

    // The contract must reject undeclared names.
    const mark = errors.length;
    await page.evaluate(() => {
      NOEL.defineSlots([{ id: 'check-bad-kind', title: 'x', owner: 'core', kind: 'widget' }]);
      NOEL.defineSlots([{ id: 'check-bad-spot', title: 'x', owner: 'core', spot: 'app 1' }]);
    });
    await page.evaluate(() => { NOEL.events.emit('check:undeclared'); NOEL.state.get('check.undeclared'); });
    const raised = errors.splice(mark).filter((e) => e.startsWith('[NOEL]')).length;
    if (raised !== 4) fail('kernel', `contract enforcement raised ${raised} errors (expected 4)`);
    flush('kernel');
  }

  /* Every registered app */
  for (const id of summary.registered) {
    if (ONLY && id !== ONLY) continue;
    const where = `${id} @ ${vp.name}`;
    const base = await page.evaluate(() => NOEL._debug.subscriptions());
    await page.evaluate((appId) => NOEL.open(appId), id);
    await sleep(1200);
    const size = await page.evaluate((appId) => {
      const root = document.querySelector('.app-' + appId);
      return root ? { w: root.clientWidth, h: root.clientHeight } : null;
    }, id);
    if (!size || !size.w || !size.h) fail(where, 'app root has no size after open');
    await page.screenshot({ path: path.join(OUT, `${id}-${vp.name}.png`) });
    await page.evaluate((appId) => NOEL.close(appId), id);
    await sleep(200);
    const after = await page.evaluate(() => NOEL._debug.subscriptions());
    if (after !== base) fail(where, `leaked ${after - base} state/event subscriptions after close (use ctx.*)`);
    flush(where);
  }

  await page.close();
}

await browser.close();

/* ------------------------------------------------------------------ report */

if (ONLY && !appIds.includes(ONLY)) fail(ONLY, `no folder apps/${ONLY}/`);

console.log(`\nSanta's Workplace check${ONLY ? ` (app: ${ONLY})` : ''}`);
console.log(`  apps registered: ${summary.registered.join(', ') || 'none'}`);
if (summary.planned.length) console.log(`  still in the workshop: ${summary.planned.join(', ')}`);
console.log(`  screenshots: ${rel(OUT)}/`);

if (failures.length) {
  console.log(`\nFAIL (${failures.length})`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log('\nPASS');
