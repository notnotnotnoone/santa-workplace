#!/usr/bin/env node
/*
 * tools/check.mjs: the quality gate. Daniel-owned.
 *
 *   npm run check                 whole OS
 *   npm run check -- --app <id>   one app
 *
 * Static: no import/export/fetch, no app-made AudioContext (apps use ctx.audio), app folder shape, raw colours only in the app's palette block, CSS scoped to .app-<id>,
 * and on the 3D desk only sound.js, carols.js and boombox.js make sound sources or connect to the master bus.
 * Runtime: loads index.html over file:// in headless Chromium at laptop + projector sizes, on the classic
 * desk and the 3D desk (?desk=3d), self-tests the kernel, opens every app (full screen on the 3D desk, where it also
 * picks up an Object and puts it down with Escape and Back, follows a #app deep link, and checks the glow, the snacks and
 * the snow globe), and fails on console errors, uncaught exceptions,
 * [NOEL] contract violations, network requests, page overflow and cleanup leaks. A last pass loads ?desk=3d
 * with WebGL switched off and expects a quiet fallback to the classic desk. Last, tools/check-carols.mjs checks the boombox carols
 * (whole-OS runs only) and writes .check/carol-jingle-bells.wav.
 * --app <id> is the light run: it tests that one App, full screen on the 3D desk only, and skips everything that
 * tests core itself (the classic desk, the kernel self-test, the Outside's world, layout and pick-up passes).
 * Screenshots land in .check/.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runFeelChecks } from './check-feel.mjs';
import { runCarolsChecks } from './check-carols.mjs';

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

/*
 * Desk sound rule: on the desk only sound.js (the buses, room tone and desk sounds), carols.js (the music-box voice) and
 * boombox.js make sound sources or reach the master bus. Everything else goes through NOEL.desk3d.sound.
 */
const DESK_SOUND_FILES = ['core/desk3d/sound.js', 'core/desk3d/carols.js', 'core/desk3d/boombox.js'];
const DESK_SOUND_RULE = /\.\s*(createOscillator|createBufferSource)\s*\(|\.\s*connect\s*\(\s*NOEL\s*\.\s*audio\s*\.\s*master\b/;
for (const code of ['ac.createOscillator()', 'ctx.createBufferSource ()', 'g.connect(NOEL.audio.master)', 'x.connect( NOEL.audio.master )']) {
  if (!DESK_SOUND_RULE.test(code)) fail('check', `desk sound rule misses: ${code}`);
}
for (const code of ['ac.createGain()', 'g.connect(bus.sfx)', 'NOEL.audio.master.gain']) {
  if (DESK_SOUND_RULE.test(code)) fail('check', `desk sound rule wrongly flags: ${code}`);
}
for (const file of [...walk(path.join(ROOT, 'core', 'desk3d')), path.join(ROOT, 'core', 'desk.js')]) {
  if (!file.endsWith('.js') || DESK_SOUND_FILES.includes(rel(file))) continue;
  const src = stripJsComments(fs.readFileSync(file, 'utf8'));
  if (DESK_SOUND_RULE.test(src)) fail(rel(file), 'makes sound itself; desk sound lives in sound.js, carols.js and boombox.js (use NOEL.desk3d.sound)');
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
const DESKS = [{ name: 'classic', query: '?desk=classic' }, { name: '3d', query: '?desk=3d' }]; // the 3D desk is the default (boot.js)
/*
 * The Outside's budget at the frozen ladder level (software WebGL): measured 2026-12-06 after the Polar Observatory
 * wildlife expansion (#27) at 134 draw calls and 211 834 triangles, times 1.25 and rounded up.
 */
const OUTSIDE_BUDGET_CALLS = 170;
const OUTSIDE_BUDGET_TRIANGLES = 265000;
/* A roster that fills every App and Toy Spot on the 3D desk (8 Apps, 4 Toys, 2 Gadgets), to check the full layout. */
const FULL_ROSTER = [
  ['Polar Observatory', 'app'], ['Sleigh Sim', 'app'], ['Naughty or Nice', 'app'], ['Letters to Santa', 'app'],
  ['Elf Radio', 'app'], ['Reindeer Racer', 'app'], ['Toy Workshop', 'app'], ['Cocoa Lab', 'app'],
  ['Snow Globe', 'toy'], ['Spinning Top', 'toy'], ['Jack-in-the-box', 'toy'], ['Yo-yo', 'toy'],
  ['Boombox', 'gadget', 'toy1'], ['Music Box', 'gadget'], // the real boombox (boombox.js) on its own Spot; the rest stand in
].map(([title, kind, spot]) => Object.assign({ id: title.toLowerCase().replace(/\W+/g, '-'), title, owner: 'check', kind }, spot ? { spot } : {}));
/* Every colour name the desk's style palette must have (core/desk3d/style.js): phase 2's placeholder look, then the Decorations'. */
const STYLE_PLACEHOLDER_KEYS = [
  'desk', 'wall', 'sill', 'frame', 'floor', 'app', 'toy', 'gadget', 'label', 'chalk', 'paper', 'rule', 'pencil', 'skyLight',
  'groundLight', 'lamp', 'fillLight', 'tree', 'trunk', 'present1', 'present2', 'ribbon', 'focus', 'speaker', 'chrome',
];
const STYLE_DECORATION_KEYS = [
  'bulbRed', 'bulbGold', 'bulbGreen', 'bulbBlue', 'wire', 'snow', 'brass', 'cream', 'red', 'timber', 'pine', 'gold',
  'coffee', 'steam', 'glass', 'giftRed', 'giftCream', 'giftGreen', 'letter', 'ink', 'quill',
];
/* The Blender models' budgets: per model, and per generated file (core/desk3d/models/<name>.js). */
const MODEL_TRIANGLES = 8000;
const MODEL_FILE_BYTES = 400 * 1024;
const MODELS_SRC = path.join(ROOT, 'tools', 'models');
const MODELS_OUT = path.join(ROOT, 'core', 'desk3d', 'models');

/*
 * Every Blender model script (tools/models/<name>.py, besides the shared common.py) with the sha256 its generated
 * model must carry: SHA-256 of common.py's bytes followed by the script's (as tools/models.mjs writes it).
 */
function modelSources() {
  if (!fs.existsSync(MODELS_SRC)) return [];
  const common = fs.readFileSync(path.join(MODELS_SRC, 'common.py'));
  return fs.readdirSync(MODELS_SRC).filter((f) => f.endsWith('.py') && f !== 'common.py').sort().map((f) => ({
    name: f.slice(0, -3),
    sha256: crypto.createHash('sha256').update(common).update(fs.readFileSync(path.join(MODELS_SRC, f))).digest('hex'),
  }));
}

/* The Decorations made in code from paper (core/desk3d/paper.js): every other piece in PLACES is a Blender model. */
const PAPER_GOODS = ['wrapping-roll', 'wrapping-sheet', 'offcut', 'kids-letters', 'santas-list', 'gift-tag'];
/* The paper goods lying on the desk: they count as flat (they never make way), however high a corner or stack rises. */
const LIES_FLAT = ['wrapping-sheet', 'offcut', 'kids-letters', 'gift-tag'];

/* Each piece's name in decorations.js's PLACES, once per copy, in order. */
function decorationPlaces() {
  const src = stripJsComments(fs.readFileSync(path.join(ROOT, 'core', 'desk3d', 'decorations.js'), 'utf8'));
  const block = src.match(/var PLACES = \[([\s\S]*?)\n\s*\];/);
  return block ? [...block[1].matchAll(/\bname:\s*'([^']+)'/g)].map((m) => m[1]) : [];
}

/* --app tests one App full screen, so it only needs the 3D desk (the classic desk is on its way out). */
const RUNS = (ONLY ? DESKS.filter((d) => d.name === '3d') : DESKS).flatMap((desk) => VIEWPORTS.map((vp, vi) => ({ desk, vp, vi })));
const INDEX_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Screen geometry for the layout check. The convex hull of some points (monotone chain). */
function hull(points) {
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (pts) => pts.reduce((h, q) => {
    while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
    h.push(q);
    return h;
  }, []);
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return half(sorted).slice(0, -1).concat(half([...sorted].reverse()).slice(0, -1));
}

/* The gap between two convex outlines (px; negative when they overlap), measured across their edges. */
function gap(a, b) {
  let widest = -Infinity;
  for (const poly of [a, b]) {
    poly.forEach(([x1, y1], i) => {
      const [x2, y2] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const along = (pts) => pts.map(([x, y]) => (x * (y2 - y1) - y * (x2 - x1)) / len);
      const sa = along(a);
      const sb = along(b);
      widest = Math.max(widest, Math.min(...sb) - Math.max(...sa), Math.min(...sa) - Math.max(...sb));
    });
  }
  return widest;
}

const browser = await chromium.launch();
let summary = { registered: [], planned: [] };

/* Collects console errors, uncaught exceptions, failed loads and network requests on a page. */
async function watchPage(page) {
  const errors = [];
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
  return errors;
}

const booted = (page) => page
  .waitForFunction(() => document.documentElement.classList.contains('is-booted'), null, { timeout: 15000 })
  .then(() => true, () => false);

/* The 3D desk's opening (the lamp clicking on) is over, so screenshots and clicks see the settled desk. Polls: headless frames are slow. */
const openingDone = (page) => page
  .waitForFunction(() => NOEL.desk3d._debug.opening() === 'done', null, { timeout: 120000 })
  .then(() => true, () => false);

for (const { desk, vp, vi } of RUNS) {
  const where = `${desk.name} desk @ ${vp.name}`;
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = await watchPage(page);
  const flush = (at) => { errors.splice(0).forEach((e) => fail(at, e)); };

  await page.goto(INDEX_URL + desk.query);
  if (!(await booted(page))) {
    fail(where, 'never finished booting (is-booted not set within 15s)');
    flush(where);
    await page.close();
    continue;
  }
  const vendor = await page.evaluate(() => ({
    three: typeof THREE === 'object' && typeof THREE.WebGLRenderer === 'function',
    addons: ['RoundedBoxGeometry', 'GLTFLoader', 'EffectComposer', 'RenderPass', 'BokehPass', 'OutputPass', 'RoomEnvironment']
      .filter((n) => typeof (window.THREE && THREE[n]) !== 'function'),
    gsap: typeof gsap === 'object' && typeof gsap.timeline === 'function',
    font: typeof NOEL_FONTS === 'object' && /^data:font\/woff2;base64,/.test(NOEL_FONTS.caveat || ''),
    zzfx: typeof ZZFX === 'object' && typeof ZZFX.buildSamples === 'function',
  }));
  if (!vendor.three) fail(`vendor @ ${where}`, 'THREE is not loaded');
  if (vendor.addons.length) fail(`vendor @ ${where}`, `THREE is missing add-ons: ${vendor.addons.join(', ')}`);
  if (!vendor.gsap) fail(`vendor @ ${where}`, 'gsap is not loaded');
  if (!vendor.font) fail(`vendor @ ${where}`, 'NOEL_FONTS.caveat is not a woff2 data URL');
  if (!vendor.zzfx) fail(`vendor @ ${where}`, 'ZZFX.buildSamples is not loaded (vendor/zzfx)');

  if (desk.name === '3d') {
    if (!(await openingDone(page))) fail(where, 'the opening never finished');
    const d3 = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const has = !!(NOEL.desk3d && NOEL.desk3d._debug);
      const f0 = has ? NOEL.desk3d._debug.frames() : 0;
      await wait(500);
      return {
        has,
        canvas: !!document.querySelector('canvas.desk3d__scene'),
        sky: !!document.querySelector('canvas.desk__sky.is-live'),
        advancing: has && NOEL.desk3d._debug.frames() > f0,
        classicChrome: !!document.querySelector('.topbar, .dock'),
      };
    });
    if (!d3.has || !d3.canvas) fail(where, 'the 3D desk did not mount');
    if (!d3.sky) fail(where, 'the Sky (aurora canvas) is not live behind the scene');
    if (!d3.advancing) fail(where, 'the scene is not rendering frames');
    if (d3.classicChrome) fail(where, 'classic desk chrome (top bar/dock) is showing on the 3D desk');

    // Handwritten labels: fontReady always resolves; the embedded Caveat must actually load, then the labels exist.
    await page.evaluate(() => NOEL.desk3d.fontReady);
    const labels = await page.evaluate(() => ({
      promise: NOEL.desk3d.fontReady instanceof Promise,
      checked: document.fonts.check('500 20px Caveat'),
      loaded: [...document.fonts].some((f) => f.family === 'Caveat' && f.status === 'loaded'),
      texts: NOEL.desk3d._debug.labels ? NOEL.desk3d._debug.labels() : [],
      titles: NOEL.slots().map((s) => s.title),
    }));
    if (!labels.promise) fail(where, 'NOEL.desk3d.fontReady is not a Promise');
    if (!labels.checked || !labels.loaded) fail(where, 'the embedded Caveat font (500) did not load');
    const unlabelled = labels.titles.filter((t) => !labels.texts.includes(t));
    if (unlabelled.length) {
      fail(where, `roster entries with no label on the Blotter: ${unlabelled.join(', ')} (labels: ${labels.texts.join(', ') || 'none'})`);
    }

    // The Outside (core-only: an App can't change it, and building its world is the slowest part of the check):
    // the PLACEHOLDER stamp's colours are gone, and the observatory's world loads and goes live.
    if (!ONLY) {
    const stamp = await page.evaluate(() => ({
      fill: NOEL.desk3d.PLACEHOLDER.stampFill,
      edge: NOEL.desk3d.PLACEHOLDER.stampEdge,
    }));
    if (stamp.fill !== undefined || stamp.edge !== undefined) fail(where, 'NOEL.desk3d.PLACEHOLDER.stampFill/stampEdge still exist (the stamp is removed)');
    try {
      await page.waitForFunction(() => ['live', 'fallback'].includes(NOEL.desk3d._debug.outside().state), null, { timeout: 90000 });
      const outside = await page.evaluate(() => NOEL.desk3d._debug.outside());
      if (outside.state !== 'live' || outside.reason !== null) fail(where, `the Outside is ${outside.state} (reason: ${outside.reason}); expected live`);
      // The check's headless browser draws with software WebGL, so the Outside starts at the frozen level, 3.
      if (outside.level !== 3) fail(where, `the Outside is at ladder level ${outside.level} on software WebGL; expected 3`);
    } catch (err) {
      fail(where, `the Outside never went live or fell back: ${String(err && err.message).split('\n')[0]}`);
    }

    }

    // Outside math (core-only): the direction basis and the pinhole projection.
    if (!ONLY) {
      const math = await page.evaluate(() => {
        const m = NOEL.desk3d.outsideMath;
        if (!m) return null;
        const b = m.basisOf(40, 10);
        const behind = b.f.map((x) => -x);
        return {
          north: m.basisOf(0, 0).f, east: m.basisOf(90, 0).f, up: m.basisOf(0, 90).f,
          upIsRxF: [b.r[1] * b.f[2] - b.r[2] * b.f[1], b.r[2] * b.f[0] - b.r[0] * b.f[2], b.r[0] * b.f[1] - b.r[1] * b.f[0]]
            .map((x, i) => Math.abs(x - b.u[i]) < 1e-9).every(Boolean),
          centre: m.projectDir(b.f, b, 800, 400, 300),
          behind: m.projectDir(behind, b, 800, 400, 300),
        };
      });
      const near = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
      if (!math) fail(where, 'NOEL.desk3d.outsideMath does not exist');
      else {
        if (!near(math.north, [0, 1, 0])) fail(where, `outsideMath.basisOf(0, 0).f should be [0,1,0] (got ${JSON.stringify(math.north)})`);
        if (!near(math.east, [1, 0, 0])) fail(where, `outsideMath.basisOf(90, 0).f should be [1,0,0] (got ${JSON.stringify(math.east)})`);
        if (!near(math.up, [0, 0, 1])) fail(where, `outsideMath.basisOf(0, 90).f should be [0,0,1] (got ${JSON.stringify(math.up)})`);
        if (!math.upIsRxF) fail(where, 'outsideMath.basisOf: u should be r x f');
        if (!near(math.centre, [400, 300])) fail(where, `outsideMath.projectDir of the forward direction should land on the centre (got ${JSON.stringify(math.centre)})`);
        if (math.behind !== null) fail(where, 'outsideMath.projectDir of a direction behind the camera should be null');
      }
    }

    // The Outside's degrade ladder (core-only, pure): after 2 s of slow frames it steps down one level, a frame counts
    // for at most 50 ms (so one pause, like a shader compile, adds little, but a machine under 20 fps still steps down),
    // it climbs back once frames are fast for 5 s (but not after only 1.5 s), and a start at the frozen level stays there.
    if (!ONLY) {
      const lad = await page.evaluate(() => {
        const mk = NOEL.desk3d.createLadder;
        if (typeof mk !== 'function') return null;
        // Feeds n frames of dt seconds; returns the level after them and when (seconds in) it first changed.
        const run = (l, n, dt) => {
          const start = l.level();
          let t = 0;
          let at = null;
          for (let i = 0; i < n; i++) {
            t += dt;
            if (l.sample(dt) !== start && at === null) at = t;
          }
          return { level: l.level(), at };
        };
        const slow = run(mk({ startLevel: 0 }), 130, 0.025);
        const fast = run(mk({ startLevel: 0 }), 200, 0.010);
        const two = mk({ startLevel: 0 });
        for (let i = 0; i < 2000 && two.level() < 2; i++) two.sample(0.025);
        const reached = two.level();
        const back = run(two, 300, 0.005);
        const hitches = run(mk({ startLevel: 0 }), 40, 0.5);
        // A laptop just holding 19 ms frames, with two 100 ms pauses (the scene clamps longer ones to 100 ms) in its window.
        const pauses = mk({ startLevel: 0 });
        pauses.sample(0.1); pauses.sample(0.1);
        for (let i = 0; i < 110; i++) pauses.sample(0.019);
        const frozen = run(mk({ startLevel: 3 }), 300, 0.05);
        const frozenFast = run(mk({ startLevel: 3 }), 2000, 0.005);
        const climb = mk({ startLevel: 0 });
        for (let i = 0; i < 2000 && climb.level() < 1; i++) climb.sample(0.025);
        const climbed = run(climb, 360, 1 / 60); // 6 s at 60 fps
        return { slow, fast, reached, back, hitches, pauses: pauses.level(), frozen, frozenFast, climbed, spec0: mk({ startLevel: 0 }).spec(), spec3: mk({ startLevel: 3 }).spec() };
      });
      if (!lad) fail(where, 'NOEL.desk3d.createLadder does not exist');
      else {
        if (lad.slow.level !== 1) fail(where, `130 frames of 25 ms should step the ladder from 0 to 1 (got ${lad.slow.level})`);
        if (!(lad.slow.at >= 2 - 1e-6)) fail(where, `the ladder stepped down after ${lad.slow.at} s of slow frames; expected 2 s or more`);
        if (lad.fast.level !== 0) fail(where, `200 frames of 10 ms should keep the ladder at 0 (got ${lad.fast.level})`);
        if (lad.reached !== 2 || lad.back.level !== 2) fail(where, `after dropping to 2 the ladder should stay there for 1.5 s of fast frames (reached ${lad.reached}, then ${lad.back.level})`);
        if (lad.climbed.level !== 0) fail(where, `after dropping to 1, 6 s of 60 fps frames should climb the ladder back to 0 (got ${lad.climbed.level})`);
        if (lad.frozenFast.level !== 3) fail(where, `a ladder started at 3 should never climb above it (got ${lad.frozenFast.level})`);
        if (lad.hitches.level !== 1) fail(where, `2 s of 500 ms frames (counted as 50 ms each) should step the ladder to 1 (got ${lad.hitches.level})`);
        if (lad.pauses !== 0) fail(where, `two 100 ms pauses among 19 ms frames should not step the ladder down (got ${lad.pauses})`);
        if (lad.frozen.level !== 3) fail(where, `a ladder started at 3 should stay at 3 (got ${lad.frozen.level})`);
        if (JSON.stringify(lad.spec0) !== JSON.stringify({ quality: 1, every: 1, calm: false })) fail(where, `level 0 spec is ${JSON.stringify(lad.spec0)}`);
        if (JSON.stringify(lad.spec3) !== JSON.stringify({ quality: 0.7, every: 0, calm: true })) fail(where, `level 3 spec is ${JSON.stringify(lad.spec3)}`);
      }
    }

    // The Outside is drawn: its canvas is live and covers the window, stays under the megapixel budget, and is not flat.
    const drawn = await page.evaluate(() => {
      const canvas = document.querySelector('.desk__outside');
      const box = canvas.getBoundingClientRect();
      const win = NOEL.desk3d._debug.windowRect ? NOEL.desk3d._debug.windowRect() : null;
      const size = NOEL.desk3d._debug.outside().size;
      let sd = null;
      try {
        const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; // the whole buffer (the middle can be plain sky)
        const lum = [];
        for (let i = 0; i < px.length; i += 64) lum.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
        const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
        sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length);
      } catch (e) { sd = null; }
      return {
        live: canvas.classList.contains('is-live'),
        box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
        win: win && { left: win.left, top: win.top, right: win.left + win.width, bottom: win.top + win.height },
        area: size[0] * size[1], sd,
      };
    });
    if (!drawn.live) fail(where, 'the Outside canvas is not live (.desk__outside has no is-live class)');
    if (!drawn.win) fail(where, 'NOEL.desk3d._debug.windowRect does not exist');
    else if (drawn.box.left > drawn.win.left + 0.5 || drawn.box.top > drawn.win.top + 0.5 || drawn.box.right < drawn.win.right - 0.5 || drawn.box.bottom < drawn.win.bottom - 0.5) {
      fail(where, `the Outside canvas ${JSON.stringify(drawn.box)} does not cover the window ${JSON.stringify(drawn.win)}`);
    }
    if (!(drawn.area > 0) || drawn.area > 1600000) fail(where, `the Outside buffer is ${drawn.area} px; expected 1..1600000`);
    if (!(drawn.sd > 3)) fail(where, `the Outside is flat (luminance deviation ${drawn.sd}; expected > 3)`);
    // The Outside's cost at the frozen level: its draw calls and triangles stay inside the measured budget.
    {
      const cost = await page.evaluate(() => { const o = NOEL.desk3d._debug.outside(); return { calls: o.calls, triangles: o.triangles }; });
      console.log(`  Outside @ ${vp.name}: ${cost.calls} draw calls, ${cost.triangles} triangles`);
      if (!(cost.calls <= OUTSIDE_BUDGET_CALLS)) fail(where, `the Outside makes ${cost.calls} draw calls; the budget is ${OUTSIDE_BUDGET_CALLS}`);
      if (!(cost.triangles <= OUTSIDE_BUDGET_TRIANGLES)) fail(where, `the Outside draws ${cost.triangles} triangles; the budget is ${OUTSIDE_BUDGET_TRIANGLES}`);
    }

    // The Outside's framing, for a person to look at: the resting view and the head turned to each side.
    for (const [name, x] of [['rest', vp.width / 2], ['left', 2], ['right', vp.width - 2]]) {
      await page.mouse.move(x, vp.height / 2);
      await sleep(1000);
      await page.screenshot({ path: path.join(OUT, `outside-${name}-${vp.name}.png`) });
    }
    await page.mouse.move(vp.width / 2, vp.height / 2);
    await sleep(1000);

    // The Outside follows the head: pointer to the right edge turns the head right, which looks to a higher azimuth.
    // (Software-GL frames at the projector's size are slow, so a fixed wait is not enough: wait for the azimuth to settle,
    // both for the resting view (the head is still coming back from the last screenshot) and for the turn.)
    const settleAz = async () => {
      let last = null, steady = 0;
      for (let i = 0; i < 30 && steady < 3; i++) {
        await sleep(500);
        const now = await page.evaluate(() => NOEL.desk3d._debug.outside().azimuth);
        steady = last !== null && Math.abs(now - last) < 0.05 ? steady + 1 : 0;
        last = now;
      }
      return last;
    };
    const az0 = await settleAz();
    await page.mouse.move(vp.width - 2, vp.height / 2);
    const az1 = await settleAz();
    const turned = ((az1 - az0 + 540) % 360) - 180; // wrap-safe
    if (turned < 15 || turned > 35) fail(where, `the Outside turned ${turned.toFixed(1)} degrees with the head at the right edge; expected 15 to 35`);
    // At the head's extremes (the pointer in each corner) the window is at its largest on screen, and the Outside must
    // still cover all of it: no strip of the paused Sky showing through.
    for (const [cx, cy] of [[2, 2], [vp.width - 2, 2], [2, vp.height - 2], [vp.width - 2, vp.height - 2]]) {
      await page.mouse.move(cx, cy);
      await sleep(1500);
      const cover = await page.evaluate(() => {
        const box = document.querySelector('.desk__outside').getBoundingClientRect();
        const win = NOEL.desk3d._debug.windowRect();
        return { box: [box.left, box.top, box.right, box.bottom], win: [win.left, win.top, win.left + win.width, win.top + win.height] };
      });
      const { box, win } = cover;
      if (box[0] > win[0] + 1 || box[1] > win[1] + 1 || box[2] < win[2] - 1 || box[3] < win[3] - 1) {
        fail(where, `with the pointer at (${cx}, ${cy}) the Outside canvas [${box.map(Math.round)}] does not cover the window [${win.map(Math.round)}]`);
      }
    }
    await page.mouse.move(vp.width / 2, vp.height / 2);
    await sleep(1000);

    // The still level (software WebGL here) holds still while the head moves, and draws again once the head is at rest.
    {
      const paints = () => page.evaluate(() => NOEL.desk3d._debug.outside().paints);
      await page.mouse.move(vp.width / 2, vp.height / 2);
      await sleep(2500);
      const p0 = await paints();
      for (let i = 0; i < 25; i++) { await page.mouse.move(vp.width * (0.25 + 0.02 * i), vp.height * 0.45); await sleep(80); }
      const p1 = await paints();
      if (typeof p0 !== 'number' || p1 - p0 > 1) fail(where, `the still level drew ${p1 - p0} times while the head was moving; expected at most once`);
      await page.waitForFunction((n) => NOEL.desk3d._debug.outside().paints > n, p1, { timeout: 20000 })
        .catch(() => fail(where, 'the still level did not draw again once the head came to rest'));
      await page.mouse.move(vp.width / 2, vp.height / 2);
      await sleep(1000);
    }

    // The Sky's stars. Software-GL frames are slow at the projector's size, so every wait is generous.
    {
      const read = () => page.evaluate(() => {
        const o = NOEL.desk3d._debug.outside();
        return { stars: o.stars };
      });
      // How the window looks: the mean and spread of the Outside canvas's luminance (sampled as the flatness test does).
      const look = () => page.evaluate(() => {
        const canvas = document.querySelector('.desk__outside');
        const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        const lum = [];
        for (let i = 0; i < px.length; i += 64) lum.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
        const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
        return { mean, sd: Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length) };
      });
      await sleep(1000);
      const clear0 = await read();
      if (!(clear0.stars > 20)) fail(where, `the Outside drew ${clear0.stars} stars; expected more than 20`);
      const shoot = async (name) => {
        if (vp.name === 'laptop') await page.screenshot({ path: path.join(OUT, `outside-${name}.png`) });
      };
      await shoot('clear');
      const clearLook = await look();
      // The still level (software WebGL here) draws its picture once: that picture must be the finished world, so
      // drawing it again (tuneOutside with nothing to change forces a redraw) leaves it as it was.
      await page.evaluate(() => NOEL.desk3d._debug.tuneOutside({}));
      const clearAgain = await look();
      if (Math.abs(clearAgain.mean - clearLook.mean) > 2) fail(where, `the Outside's picture changed when drawn again (brightness ${clearLook.mean.toFixed(1)}, then ${clearAgain.mean.toFixed(1)}); the still was drawn before the world was ready`);
    }

    // One Object per roster entry on a Spot.
    const missing = await page.evaluate(() => {
      const objs = NOEL.desk3d._debug.objects();
      return NOEL.slots().map((s) => s.id).filter((id) => !objs.some((o) => o.id === id));
    });
    if (missing.length) fail(`3d desk @ ${vp.name}`, `roster entries with no Object: ${missing.join(', ')}`);

    // Every Object rests on screen (Task 4 clicks it at its resting screen point).
    const offScreen = await page.evaluate(() => NOEL.desk3d._debug.objects().filter((o) => {
      const p = NOEL.desk3d._debug.screenPoint(o.id, true); // from the resting view, not wherever the head is now
      return !p || p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight;
    }).map((o) => o.id));
    if (offScreen.length) fail(where, `Objects off screen in the resting view: ${offScreen.join(', ')}`);

    // Core-only (skipped with --app, like the kernel self-test): the layout rules, the full-desk overlap test, the
    // pick-up walkthrough and the head hold. An --app run still boots the 3D desk and opens the App on it below.
    if (!ONLY) {
      // Layout: assignSpots honours, reassigns and overflows as specified.
      const lay = await page.evaluate(() => {
        const errs = [];
        const orig = console.error;
        console.error = (m) => errs.push(String(m));
        const fake = (o) => Object.assign({ title: o.id, owner: 'core', kind: 'app' }, o);
        const a = NOEL.desk3d.assignSpots([fake({ id: 'a', spot: 'app3' }), fake({ id: 'b', spot: 'app3' }), fake({ id: 'c', spot: 'nowhere' })]);
        const many = NOEL.desk3d.assignSpots(Array.from({ length: 9 }, (_, i) => fake({ id: 'm' + i })));
        console.error = orig;
        return {
          a: a.map((x) => x.slot.id + ':' + x.spot),
          manyCount: many.length,
          errs,
        };
      });
      if (lay.a[0] !== 'a:app3') fail('layout', `a slot with a free named Spot should get it (got ${lay.a[0]})`);
      if (lay.a.length !== 3 || lay.a[1].endsWith(':app3')) fail('layout', 'a duplicate Spot claim should be auto-assigned elsewhere');
      if (lay.manyCount !== 8) fail('layout', `9 Apps should fill the 8 App Spots and leave one out (got ${lay.manyCount})`);
      const layErrs = lay.errs.filter((e) => e.startsWith('[NOEL]')).length;
      if (layErrs !== 3) fail('layout', `expected 3 [NOEL] errors (duplicate, unknown, overflow), got ${layErrs}`);

      // The side Spots hold Decorations: naming one is an error, and Toys overflow rather than spill onto them.
      const deco = await page.evaluate(() => {
        const errs = [];
        const orig = console.error;
        console.error = (m) => errs.push(String(m));
        const toy = (id, spot) => ({ id, title: id, owner: 'core', kind: 'toy', spot });
        const got = NOEL.desk3d.assignSpots([toy('s', 'sideLeft'), ...Array.from({ length: 6 }, (_, i) => toy('t' + i))]);
        console.error = orig;
        return { spots: got.map((x) => x.spot), errs: errs.filter((e) => e.startsWith('[NOEL]')).length };
      });
      if (deco.spots.length !== 6 || deco.spots.some((s) => !s.startsWith('toy'))) {
        fail('layout', `7 Toys should fill the 6 toy Spots and never a side Spot (got ${deco.spots.join(', ')})`);
      }
      if (deco.errs !== 2) fail('layout', `expected 2 [NOEL] errors (side Spot named, overflow), got ${deco.errs}`);

      // The full desk from the Seat (every App and Toy Spot filled, resting view): every Object and label on screen,
      // and none within CLEAR px of another, except an Object behind a label (it can't hide it) or a label's own
      // Object (the label lies in front of it). Outlines are the convex hulls of their bounding-box corners.
      const full = await page.evaluate((roster) => NOEL.desk3d._debug.layout(roster), FULL_ROSTER);
      const CLEAR = 4;
      const seen = [];
      const name = (o) => (o.text ? `label "${o.text}"` : `${o.id} (${o.spot})`);
      const items = [...full.objects, ...full.labels].map((o) => Object.assign(o, { outline: hull(o.points) }));
      if (full.objects.length !== FULL_ROSTER.length) seen.push(`${full.objects.length} of ${FULL_ROSTER.length} Objects placed`);
      for (const o of items) {
        const xs = o.points.map((q) => q[0]);
        const ys = o.points.map((q) => q[1]);
        if (Math.min(...xs) < 0 || Math.min(...ys) < 0 || Math.max(...xs) > vp.width || Math.max(...ys) > vp.height) {
          seen.push(`${name(o)} is off screen`);
        }
      }
      const ownId = (label) => FULL_ROSTER.find((s) => s.title === label.text).id;
      items.forEach((a, i) => items.slice(i + 1).forEach((b) => {
        const [label, other] = a.text ? [a, b] : [b, a];
        if (label.text && !other.text && (other.id === ownId(label) || other.near >= label.far)) return;
        const g = gap(a.outline, b.outline);
        if (g < CLEAR) seen.push(`${name(a)} and ${name(b)} are ${g < 0 ? 'overlapping' : `only ${g.toFixed(1)} px apart`}`);
      }));
      seen.forEach((s) => fail(`layout @ ${vp.name}`, s));

      // Desk style (once per run): one palette and one shared material per colour name. Phase 2's PLACEHOLDER and
      // material() are the same objects, so the clock, barometer, Inspect and Toys keep working, and the placeholder
      // look keeps Three's matte default so the desk looks as it did.
      if (vi === 0) {
        const style = await page.evaluate((keys) => {
          const s = NOEL.desk3d.style;
          if (!s) return null;
          const m = s.material;
          const warns = [];
          const orig = console.warn;
          console.warn = (msg) => warns.push(String(msg));
          const unknown = [m('noSuchColour'), m('noSuchColour')];
          console.warn = orig;
          const own = new THREE.MeshBasicMaterial();
          return {
            missing: keys.all.filter((k) => !/^#[0-9a-f]{6}$/i.test(s.palette[k])),
            sameTable: NOEL.desk3d.PLACEHOLDER === s.palette,
            cached: m('wall') === m('wall'),
            vertexColors: m('wall', { vertexColors: true }) !== m('wall') && m('wall', { vertexColors: true }).vertexColors === true,
            glass: m('glass').transparent === true,
            alias: NOEL.desk3d.material === m && NOEL.desk3d.material('app') === m('app'),
            shared: s.isShared(m('app')) && !s.isShared(own),
            registered: s.register('checkOwn', own) === own && s.isShared(own),
            matte: keys.placeholder.filter((k) => m(k).roughness !== 1 || m(k).metalness !== 0),
            unknown: {
              warns: warns.filter((w) => w === '[NOEL] style: no colour "noSuchColour"').length,
              sameMaterial: unknown[0] === unknown[1],
              appColour: unknown[0].color.equals(m('app').color),
            },
          };
        }, { all: [...STYLE_PLACEHOLDER_KEYS, ...STYLE_DECORATION_KEYS], placeholder: STYLE_PLACEHOLDER_KEYS });
        if (!style) fail('Desk style', 'NOEL.desk3d.style is undefined');
        else {
          if (style.missing.length) fail('Desk style', `style.palette has no hex colour for: ${style.missing.join(', ')}`);
          if (!style.sameTable) fail('Desk style', 'NOEL.desk3d.PLACEHOLDER should be the very same object as style.palette');
          if (!style.cached) fail('Desk style', "style.material('wall') should return the same material every time");
          if (!style.vertexColors) fail('Desk style', "style.material('wall', { vertexColors: true }) should be its own material, with vertexColors on");
          if (!style.glass) fail('Desk style', "style.material('glass') should be transparent");
          if (!style.alias) fail('Desk style', 'NOEL.desk3d.material should be style.material');
          if (!style.shared) fail('Desk style', 'style.isShared should be true for style.material(...) and false for a material made elsewhere');
          if (!style.registered) fail('Desk style', 'style.register(name, material) should return the material and make it shared');
          if (style.matte.length) fail('Desk style', `the placeholder look should stay matte (roughness 1, metalness 0): ${style.matte.join(', ')}`);
          if (style.unknown.warns !== 1) fail('Desk style', `an unknown colour name should warn once (warned ${style.unknown.warns} times)`);
          if (!style.unknown.sameMaterial || !style.unknown.appColour) fail('Desk style', 'an unknown colour name should get one material in the app colour');
        }
      }

      // Desk models (once per run): every Blender model script has its generated model registered, made from the
      // scripts as they are now (else: run npm run models) and small enough. Each model loads within its triangle
      // budget, every mesh with a shared material named after a palette colour and its baked shading (vertex colours).
      if (vi === 0) {
        const sources = modelSources();
        const models = await page.evaluate(async (names) => {
          const m = NOEL.desk3d.models;
          if (!m) return null;
          const style = NOEL.desk3d.style;
          const out = [];
          for (const name of names) {
            const got = { name, has: m.has(name), sha256: m.has(name) ? m.meta(name).sha256 : null };
            out.push(got);
            if (!got.has) continue;
            try {
              const group = await m.load(name);
              Object.assign(got, { meshes: 0, triangles: 0, unshared: [], unknown: [], uncoloured: [] });
              group.traverse((o) => {
                if (!o.isMesh) return;
                const g = o.geometry;
                const colour = o.material.name;
                got.meshes++;
                got.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
                if (!style.isShared(o.material)) got.unshared.push(colour);
                if (!Object.prototype.hasOwnProperty.call(style.palette, colour)) got.unknown.push(colour);
                if (!g.attributes.color) got.uncoloured.push(colour);
              });
            } catch (err) {
              got.error = String((err && err.message) || err);
            }
          }
          return out;
        }, sources.map((s) => s.name));
        if (!models) fail('Desk models', 'NOEL.desk3d.models is undefined');
        else {
          for (const got of models) {
            const file = path.join(MODELS_OUT, `${got.name}.js`);
            if (!got.has) {
              fail('Desk models', `there is no model "${got.name}": run npm run models (and load ${rel(file)} in index.html)`);
              continue;
            }
            if (got.sha256 !== sources.find((s) => s.name === got.name).sha256) fail('models', got.name + ' is stale: run npm run models');
            const bytes = fs.existsSync(file) ? fs.statSync(file).size : 0;
            if (bytes > MODEL_FILE_BYTES) fail('Desk models', `${rel(file)} is ${Math.ceil(bytes / 1024)} KB; the budget is ${MODEL_FILE_BYTES / 1024} KB`);
            if (got.error) {
              fail('Desk models', `${got.name} did not load: ${got.error}`);
              continue;
            }
            if (!got.meshes) fail('Desk models', `${got.name} has no meshes`);
            if (got.triangles > MODEL_TRIANGLES) fail('Desk models', `${got.name} has ${got.triangles} triangles; the budget is ${MODEL_TRIANGLES}`);
            if (got.unshared.length) fail('Desk models', `${got.name} has meshes without a shared material: ${got.unshared.join(', ')}`);
            if (got.unknown.length) fail('Desk models', `${got.name} has materials named after no palette colour: ${got.unknown.join(', ')}`);
            if (got.uncoloured.length) fail('Desk models', `${got.name} has meshes without baked shading (no color attribute): ${got.uncoloured.join(', ')}`);
          }
        }
      }

      // Desk decorations: the pieces in decorations.js's PLACES (the mug, tree, snow globe, presents and the letter's
      // ink pot and quill are Blender models) are never clickable, and none hides any part of an Object or its name
      // from the Seat, with this roster or with every Spot filled. Raised pieces make way for the Objects on taken Spots
      // (flat ones may lie under them), the budget holds, the steam floats and the snow drifts. The main pieces and the
      // hiding test run at both sizes; the rest once per run.
      try {
        const MAIN = ['mug', 'tree', 'snow-globe', 'letter']; // on the desk with this roster, in view from the Seat
        const deco = await page.evaluate(async (names) => {
          await NOEL.desk3d.decorationsReady;
          const pieces = NOEL.desk3d._debug.decorations();
          const at = {}; // where each stands, seen from the resting view
          names.forEach((name) => {
            const piece = pieces.find((p) => p.name === name);
            at[name] = piece ? NOEL.desk3d._debug.project(piece.at, true) : null;
          });
          return { pieces, at };
        }, MAIN);
        for (const name of MAIN) {
          const piece = deco.pieces.find((p) => p.name === name);
          if (!piece) {
            fail('Desk decorations', `there is no ${name}`);
            continue;
          }
          if (piece.model !== true) fail('Desk decorations', `${name} has no model (it is not its Blender model)`);
          if (piece.shown !== true) fail('Desk decorations', `the ${name} is not on the desk with this roster`);
          const p = deco.at[name];
          if (!p || p.x < 0 || p.y < 0 || p.x > vp.width || p.y > vp.height) {
            fail(`Desk decorations @ ${vp.name}`, `the ${name} is off screen in the resting view (${JSON.stringify(p)})`);
          }
        }
        // The presents stand on the side Spots, which only Decorations use: they never make way (the rays guard them).
        const presents = deco.pieces.filter((p) => p.name === 'presents');
        if (presents.length !== 2 || presents.some((p) => p.shown !== true)) {
          fail('Desk decorations', `both piles of presents should be on the side Spots with this roster (${JSON.stringify(presents.map((p) => p.shown))})`);
        }
        if (presents.some((p) => p.model !== true)) {
          fail('Desk decorations', `presents has no model: both piles should be their Blender model (${JSON.stringify(presents.map((p) => p.model))})`);
        }
        // Santa's busy desk: every piece in PLACES has a builder and is made with this roster (then shown, or making
        // way), as often as PLACES lists it; all but the paper goods are their Blender model. The wrapping roll keeps
        // its place beside the App on app3 (it makes way only for one on app5 or a Toy on toy3).
        if (vi === 0) {
          const roll = deco.pieces.filter((p) => p.name === 'wrapping-roll');
          if (!roll.length || roll.some((p) => p.shown !== true)) {
            fail('Desk decorations', `the wrapping roll is not on the desk with this roster (${JSON.stringify(roll.map((p) => p.shown))})`);
          }
          const places = decorationPlaces();
          if (!places.length) fail('Desk decorations', 'could not read the piece names in decorations.js PLACES');
          const wanted = {};
          places.forEach((name) => { wanted[name] = (wanted[name] || 0) + 1; });
          for (const [name, count] of Object.entries(wanted)) {
            const built = deco.pieces.filter((p) => p.name === name);
            if (!built.length) {
              fail('Desk decorations', `${name} is missing (it has no builder)`);
              continue;
            }
            if (built.some((p) => p.built !== true)) {
              fail('Desk decorations', `${name} is missing (its builder made nothing: ${built.filter((p) => p.built !== true).length} of ${built.length})`);
            }
            if (built.length !== count) fail('Desk decorations', `${name}: ${built.length} built of the ${count} in PLACES`);
            if (!PAPER_GOODS.includes(name) && built.some((p) => p.model !== true)) {
              fail('Desk decorations', `${name} has no model: every copy should be its Blender model (${JSON.stringify(built.map((p) => p.model))})`);
            }
          }
        }
        for (const [roster, which] of [[null, 'this roster'], [FULL_ROSTER, 'every Spot filled']]) {
          const rays = await page.evaluate((r) => NOEL.desk3d._debug.occlusion(r || NOEL.slots()), roster);
          const hidden = {};
          rays.forEach((r) => { const k = `${r.target} hidden by ${r.by}`; hidden[k] = (hidden[k] || 0) + 1; });
          Object.entries(hidden).forEach(([k, n]) => fail(`Desk decorations @ ${vp.name}`, `with ${which}: ${k} (${n} of its rays)`));
        }
        if (vi === 0) {
          const once = await page.evaluate(async (full) => {
            const d3 = NOEL.desk3d;
            const top = (g) => { // a piece's highest point above where it stands (its meshes only)
              const box = new THREE.Box3();
              g.updateMatrixWorld(true);
              g.traverse((o) => { if (o.isMesh) box.expandByObject(o); });
              return box.max.y - g.position.y;
            };
            const key = (name, at) => `${name} at ${at.map((v) => v.toFixed(3)).join(',')}`;
            // Built off-scene with this roster: every mesh carries its piece's name, and none can be picked.
            const real = new THREE.Scene();
            await d3.buildDecorations(real).ready;
            const unnamed = [];
            const pickable = [];
            real.traverse((o) => {
              if (!o.isMesh) return;
              if (!o.userData.decoration) unnamed.push(o.parent ? o.parent.type : o.type);
              if (o.userData.slotId !== undefined) pickable.push(o.userData.decoration);
            });
            // The flat pieces (under 1.2 cm tall), measured here with no Objects at all, so every piece is shown.
            const all = new THREE.Scene();
            await d3.buildDecorations(all, []).ready;
            const flat = all.children.filter((g) => top(g) < 0.012).map((g) => key(g.userData.decoration, g.position.toArray()));
            // Every Spot filled: the raised pieces on taken Spots make way; the flat ones stay.
            const made = d3.buildDecorations(new THREE.Scene(), full);
            await made.ready;
            const pieces = made.debug();
            const fx0 = d3._debug.fx();
            await new Promise((r) => setTimeout(r, 1500));
            return {
              unnamed, pickable, pieces,
              flatHidden: flat.filter((k) => !pieces.some((p) => p.shown && key(p.name, p.at) === k)),
              live: d3._debug.decorations(),
              fx0, fx1: d3._debug.fx(),
            };
          }, FULL_ROSTER);
          if (once.unnamed.length) fail('Desk decorations', `meshes without userData.decoration: ${once.unnamed.join(', ')}`);
          if (once.pickable.length) fail('Desk decorations', `Decoration meshes with a slotId (they would pick): ${once.pickable.join(', ')}`);
          const fullMug = once.pieces.find((p) => p.name === 'mug');
          if (!fullMug || fullMug.shown !== false) fail('Desk decorations', 'with every Spot filled the mug should make way for the Toys (shown false)');
          const fullPresents = once.pieces.filter((p) => p.name === 'presents');
          if (fullPresents.length !== 2 || fullPresents.some((p) => p.shown !== true)) {
            fail('Desk decorations', `with every Spot filled both piles of presents should stay on the side Spots (${JSON.stringify(fullPresents.map((p) => p.shown))})`);
          }
          if (once.flatHidden.length) fail('Desk decorations', `flat pieces left out with every Spot filled: ${once.flatHidden.join('; ')}`);
          const flatAway = once.pieces.filter((p) => LIES_FLAT.includes(p.name) && p.shown !== true);
          if (flatAway.length) {
            fail('Desk decorations', `paper lying on the desk left out with every Spot filled: ${flatAway.map((p) => `${p.name} at ${p.at.join(',')}`).join('; ')}`);
          }
          const shown = once.live.filter((p) => p.shown);
          const triangles = shown.reduce((n, p) => n + p.triangles, 0);
          const meshes = shown.reduce((n, p) => n + p.meshes, 0);
          if (triangles > 60000) fail('Desk decorations', `the Decorations draw ${triangles} triangles; the budget is 60000`);
          if (meshes > 80) fail('Desk decorations', `the Decorations have ${meshes} meshes; the budget is 80`);
          if (once.fx0.steam.length > 16) fail('Desk decorations', `the steam has ${once.fx0.steam.length} wisps; the budget is 16`);
          if (!once.fx0.steam.length) fail('Desk decorations', 'the mug has no steam');
          else if (!once.fx0.steam.some((h, i) => Math.abs(h - once.fx1.steam[i]) > 0.002)) fail('Desk decorations', 'the steam did not move in 1.5 s');
          if (!once.fx0.snow.length) fail('Desk decorations', 'the snow globe has no snow');
          else if (!once.fx0.snow.some((h, i) => Math.abs(h - once.fx1.snow[i]) > 0.002)) fail('Desk decorations', 'the snow did not move in 1.5 s');
        }
      } catch (err) {
        fail('Desk decorations', String(err && err.message).split('\n')[0]);
      }

      // Pick up: clicking an Object opens its App full screen and the desk stops drawing; Escape and Back put it down.
      // While the App is open the steam holds still; after Put down it carries on from there (no jump by the time the
      // App was open).
      const id = await page.evaluate(() => NOEL.slots()[0].id);
      const pt = await page.evaluate((i) => NOEL.desk3d._debug.screenPoint(i), id);
      await page.mouse.click(pt.x, pt.y);
      // The click picks it up: the Object floats into the lamplight first (pickup.js), timed by frames, so poll.
      await page.waitForFunction((i) => NOEL.isRunning(i), id, { timeout: 120000 }).catch(() => {});
      const opened = await page.evaluate((i) => ({
        running: NOEL.isRunning(i),
        stage: !!document.querySelector('.stage .putdown'),
        hash: location.hash,
        paused: !NOEL.desk3d._debug.running(),
        outside: NOEL.desk3d._debug.outside().running,
      }), id);
      if (!opened.running || !opened.stage) fail(`3d desk @ ${vp.name}`, 'clicking an Object did not open it full screen with a Put down control');
      if (opened.hash !== '#app=' + id) fail(`3d desk @ ${vp.name}`, `hash should be #app=${id} (got ${opened.hash})`);
      if (!opened.paused) fail(`3d desk @ ${vp.name}`, 'the desk kept drawing while an App was open');
      if (opened.outside !== false) fail(`3d desk @ ${vp.name}`, 'the Outside kept running while an App was open');
      const fx = () => page.evaluate(() => (NOEL.desk3d._debug.fx ? NOEL.desk3d._debug.fx() : null));
      const fxOpen = await fx();
      await sleep(500);
      const fxStill = await fx();
      if (!fxOpen) fail(`3d desk @ ${vp.name}`, 'NOEL.desk3d._debug.fx does not exist');
      else if (JSON.stringify(fxStill) !== JSON.stringify(fxOpen)) fail(`3d desk @ ${vp.name}`, 'the steam moved while an App was open');
      await sleep(1200); // open 2 s in all
      await page.keyboard.press('Escape');
      await sleep(300);
      if (await page.evaluate((i) => NOEL.isRunning(i), id)) fail(`3d desk @ ${vp.name}`, 'Escape did not put the App down');
      await sleep(200);
      // (the first frame after a restart has dt 0, and a loaded machine can take a while over the next: wait for it)
      if (fxOpen) await page.waitForFunction((t) => NOEL.desk3d._debug.fx().time > t, fxOpen.time, { timeout: 10000 }).catch(() => {});
      const fxDown = await fx();
      const ran = fxOpen && fxDown ? fxDown.time - fxOpen.time : NaN;
      if (fxOpen && !(ran > 0 && ran <= 1)) fail(`3d desk @ ${vp.name}`, `0.5 s after Put down the effects' clock had run ${ran.toFixed(3)} s; expected more than 0, at most 1 (carry on, no jump)`);
      await sleep(100);
      if (!(await page.evaluate(() => NOEL.desk3d._debug.outside().running))) fail(`3d desk @ ${vp.name}`, 'the Outside did not resume after Put down');
      await page.evaluate((i) => NOEL.open(i), id);
      await page.goBack();
      await sleep(300);
      if (!page.url().startsWith(INDEX_URL)) {
        fail(`3d desk @ ${vp.name}`, 'Back left the desk instead of putting the App down');
        await page.goto(INDEX_URL + desk.query);
        await booted(page);
      } else {
        if (await page.evaluate((i) => NOEL.isRunning(i), id)) fail(`3d desk @ ${vp.name}`, 'Back did not put the App down');
        if (!(await page.evaluate(() => NOEL.desk3d._debug.running()))) fail(`3d desk @ ${vp.name}`, 'the desk did not resume after Put down');
      }

      // After Put down with the top-left arrow the head holds the centre (no swing toward the arrow) until the pointer
      // moves; then it follows again (checkpoint d).
      await page.evaluate((i) => NOEL.open(i), id);
      const arrow = await page.locator('.stage .putdown').boundingBox();
      const ax = arrow.x + arrow.width / 2;
      const ay = arrow.y + arrow.height / 2;
      await page.mouse.move(ax, ay);
      const fBefore = await page.evaluate(() => NOEL.desk3d._debug.frames());
      await page.mouse.click(ax, ay);
      // Motion is timed by frames (software WebGL at projector size can take seconds per frame), so wait on frames rather than a short sleep.
      await page.waitForFunction((f) => NOEL.desk3d._debug.frames() >= f + 2, fBefore, { timeout: 30000 }).catch(() => {});
      const held = await page.evaluate(() => NOEL.desk3d._debug.headYaw());
      if (Math.abs(held) > 3) fail(`3d desk @ ${vp.name}`, `the head swung ${held.toFixed(1)}° after Put down; it should hold the centre until the pointer moves`);
      await page.mouse.move(ax + 100, ay);
      const resumed = await page.waitForFunction((h) => Math.abs(NOEL.desk3d._debug.headYaw() - h) >= 1, held, { timeout: 30000 }).then(() => true, () => false);
      if (!resumed) fail(`3d desk @ ${vp.name}`, 'head-follow did not resume after the pointer moved 100 px');
    }
  }

  await sleep(2600); // let the sky fade in
  if (desk.name === '3d') { // a put-down Object has landed (a landing never shows half done in the picture)
    await page.waitForFunction(() => !NOEL.desk3d._debug.pickup || NOEL.desk3d._debug.pickup().phase === 'idle', null, { timeout: 30000 }).catch(() => {});
  }

  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth > innerWidth,
    y: document.documentElement.scrollHeight > innerHeight,
  }));
  if (overflow.x || overflow.y) fail(where, 'page overflows the viewport');
  await page.screenshot({ path: path.join(OUT, `desk-${desk.name}-${vp.name}.png`) });
  flush(where);

  // Disposing the Outside (core-only, after the desk's screenshot): its canvas goes, the Sky takes the window back, the
  // desk keeps drawing, and a second dispose is harmless.
  if (desk.name === '3d' && !ONLY) {
    const gone = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      if (typeof NOEL.desk3d._debug.disposeOutside !== 'function') return null;
      NOEL.desk3d._debug.disposeOutside();
      NOEL.desk3d._debug.disposeOutside();
      const f0 = NOEL.desk3d._debug.frames();
      // (software WebGL at the projector's size can take several seconds over a frame once the Sky's aurora is back)
      for (let i = 0; i < 300 && NOEL.desk3d._debug.frames() <= f0; i++) await wait(100);
      return {
        state: NOEL.desk3d._debug.outside().state,
        canvas: !!document.querySelector('.desk__outside'),
        sky: !!document.querySelector('.desk__sky.is-live'),
        advancing: NOEL.desk3d._debug.frames() > f0,
      };
    });
    if (!gone) fail(where, 'NOEL.desk3d._debug.disposeOutside does not exist');
    else {
      if (gone.state !== 'disposed') fail(where, `after disposeOutside the Outside is ${gone.state}; expected disposed`);
      if (gone.canvas) fail(where, 'the .desk__outside canvas is still there after disposeOutside');
      if (!gone.sky) fail(where, 'the Sky is not live behind the window after disposeOutside');
      if (!gone.advancing) fail(where, 'the desk stopped drawing after disposeOutside');
    }
    flush(where);
  }

  summary = await page.evaluate(() => ({
    registered: NOEL._debug.registered(),
    planned: NOEL.slots().filter((s) => s.status === 'planned').map((s) => s.id),
  }));

  /* Kernel self-test, once per desk */
  if (vi === 0 && !ONLY) {
    const problems = await page.evaluate(async () => {
      const out = [];
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const base = NOEL._debug.subscriptions();
      const hits = { watch: 0, event: 0, frame: 0, resize: 0 };
      NOEL.declare({ state: { 'check.probe': { owner: 'core', default: 'a', values: ['a', 'b'] } } });
      NOEL.defineSlots([{ id: 'check-kind-default', title: 'k', owner: 'core' }]);
      const def = NOEL.slots().find((s) => s.id === 'check-kind-default');
      if (!def || def.kind !== 'app') out.push(`a slot without kind should default to 'app' (got ${def && def.kind})`);
      NOEL.defineSlots([{ id: 'check-probe', title: 'Check probe', owner: 'core', size: [320, 220] }]);
      NOEL.registerApp({
        id: 'check-probe',
        mount(root, ctx) {
          root.textContent = 'probe';
          ctx.state.watch('check.probe', () => hits.watch++);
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
      const before = NOEL.state.get('check.probe');
      const title = document.title;
      NOEL.open('check-probe');
      if (NOEL.host === NOEL.fullscreen) {
        if (!document.querySelector('.stage .app-check-probe')) out.push('the App did not open in the full-screen stage');
        if (document.title !== "Check probe · Santa's Workplace") out.push(`document.title is "${document.title}" while open`);
      }
      NOEL.state.set('check.probe', before === 'b' ? 'a' : 'b');
      NOEL.events.emit('desk:notify', { title: 'Kernel self-test', body: 'Ignore me.' });
      // At least 300 ms, then up to 3 s for two frames: the 3D desk draws only a few fps in headless software WebGL.
      const t0 = performance.now();
      const since = () => performance.now() - t0;
      while (since() < 3000 && (since() < 300 || hits.frame < 2 || hits.resize < 1)) await wait(50);
      if (hits.watch !== 1) out.push(`ctx.state.watch fired ${hits.watch}x (expected 1)`);
      if (hits.event !== 1) out.push(`ctx.events.on fired ${hits.event}x (expected 1)`);
      if (hits.frame < 2) out.push('ctx.frame did not run');
      if (hits.resize < 1) out.push('ctx.onResize did not fire');
      NOEL.close('check-probe');
      NOEL.state.set('check.probe', before);
      const frames = hits.frame;
      await wait(150);
      if (hits.frame !== frames) out.push('ctx.frame kept running after close');
      if (hits.watch !== 1) out.push('ctx.state.watch fired after close');
      if (NOEL._debug.subscriptions() !== base) out.push('subscriptions leaked after close');
      if (NOEL._debug.running().length) out.push('window still tracked as running after close');
      if (document.title !== title) out.push(`document.title not restored after close (got "${document.title}")`);
      if (NOEL.audio._debug.outputs() !== 0) out.push('audio output leaked after close');
      return out;
    });
    const kernel = `kernel @ ${desk.name} desk`;
    problems.forEach((p) => fail(kernel, p));

    // An App that handles Escape itself (preventDefault) keeps it: the full-screen host must not close it, whether
    // the App listens in the capture phase on document or (the documented way) with ctx.on(window, 'keydown', ...).
    if (desk.name === '3d') {
      const probes = [
        { id: 'check-escape-capture', how: 'a capture listener on document' },
        { id: 'check-escape-window', how: 'a ctx.on(window) listener' },
      ];
      for (const probe of probes) {
        await page.evaluate((pid) => {
          window.__escapeSeen = 0;
          NOEL.defineSlots([{ id: pid, title: 'Escape probe', owner: 'core' }]);
          NOEL.registerApp({
            id: pid,
            mount(root, ctx) {
              root.textContent = 'escape probe';
              const handle = (e) => { if (e.key === 'Escape') { e.preventDefault(); window.__escapeSeen++; } };
              if (pid.endsWith('capture')) ctx.on(document, 'keydown', handle, true);
              else ctx.on(window, 'keydown', handle);
            },
          });
          NOEL.open(pid);
        }, probe.id);
        await page.keyboard.press('Escape');
        await sleep(150);
        const kept = await page.evaluate((pid) => ({ running: NOEL.isRunning(pid), seen: window.__escapeSeen }), probe.id);
        if (!kept.running || kept.seen !== 1) {
          fail(kernel, `Escape closed an App that handled it with preventDefault in ${probe.how} (running: ${kept.running}, App saw the key ${kept.seen}x)`);
        }
        await page.evaluate((pid) => { NOEL.close(pid); delete window.__escapeSeen; }, probe.id);
        await sleep(150);
      }
    }

    // The contract must reject undeclared names.
    const mark = errors.length;
    await page.evaluate(() => {
      NOEL.defineSlots([{ id: 'check-bad-kind', title: 'x', owner: 'core', kind: 'widget' }]);
      NOEL.defineSlots([{ id: 'check-bad-spot', title: 'x', owner: 'core', spot: 'app 1' }]);
    });
    await page.evaluate(() => { NOEL.events.emit('check:undeclared'); NOEL.state.get('check.undeclared'); });
    const raised = errors.splice(mark).filter((e) => e.startsWith('[NOEL]')).length;
    if (raised !== 4) fail(kernel, `contract enforcement raised ${raised} errors (expected 4)`);
    flush(kernel);
  }

  /* Every registered app */
  for (const id of summary.registered) {
    if (ONLY && id !== ONLY) continue;
    const at = `${id} @ ${where}`;
    const base = await page.evaluate(() => NOEL._debug.subscriptions());
    await page.evaluate((appId) => NOEL.open(appId), id);
    await sleep(1200);
    const size = await page.evaluate((appId) => {
      const root = document.querySelector('.app-' + appId);
      return root ? { w: root.clientWidth, h: root.clientHeight, staged: !!root.closest('.stage') } : null;
    }, id);
    if (!size || !size.w || !size.h) fail(at, 'app root has no size after open');
    else if (desk.name === '3d' && !size.staged) fail(at, 'did not open through the full-screen host');
    await page.screenshot({ path: path.join(OUT, `${id}-${desk.name}-${vp.name}.png`) });
    await page.evaluate((appId) => NOEL.close(appId), id);
    await sleep(200);
    const after = await page.evaluate(() => NOEL._debug.subscriptions());
    if (after !== base) fail(at, `leaked ${after - base} state/event subscriptions after close (use ctx.*)`);
    if (desk.name === '3d' && (await page.evaluate(() => !!document.querySelector('.stage:not(.is-leaving)')))) {
      fail(at, 'the full-screen stage is still up after close');
    }
    flush(at);
  }

  await page.close();
}

/*
 * A deep link on the 3D desk: #app=<id> opens it full screen; the Put down control compacts after 3 s and brightens
 * near the pointer; Back returns to the desk (?desk=3d, nothing open), not out of the site; Forward picks the App up
 * again; after a reload while it is open, one Back still returns to the desk.
 */
if (!ONLY && slotIds.length) {
  const where = '3d desk deep link';
  const id = slotIds[0];
  const page = await browser.newPage({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d#app=' + id);
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    const open = await page.evaluate((i) => NOEL.isRunning(i) && !!document.querySelector('.stage .putdown'), id);
    if (!open) fail(where, `loading #app=${id} did not open it full screen`);
    else {
      await sleep(3300);
      if (!(await page.evaluate(() => document.querySelector('.putdown').classList.contains('is-compact')))) {
        fail(where, 'the Put down control did not compact after 3 s');
      }
      const box = await page.locator('.putdown').boundingBox();
      await page.mouse.move(box.x + box.width + 100, box.y + box.height / 2);
      const near = await page.evaluate(() => document.querySelector('.putdown').classList.contains('is-near'));
      await page.mouse.move(box.x + box.width + 400, box.y + 400);
      const far = await page.evaluate(() => document.querySelector('.putdown').classList.contains('is-near'));
      if (!near || far) fail(where, 'the compact Put down control should brighten only within 160 px of the pointer');
    }
    // Playwright's goBack bypasses Chrome's history intervention, which may skip the script-added #app entry when the
    // visitor presses Back before interacting with the page. Test Back after a deep link by hand in real Chrome.
    await page.goBack();
    await sleep(300);
    if (!page.url().startsWith(INDEX_URL)) fail(where, 'Back left the desk instead of putting the App down');
    else {
      const back = await page.evaluate((i) => ({ running: NOEL.isRunning(i), search: location.search, hash: location.hash }), id);
      if (back.running) fail(where, 'Back did not put the deep-linked App down');
      if (back.search !== '?desk=3d' || back.hash) {
        fail(where, `Back should return to the bare desk at ?desk=3d (got "${back.search}${back.hash}")`);
      }
      // Forward onto the App's entry picks it up again (no ghost #app URL over the bare desk).
      await page.goForward();
      await sleep(300);
      const fwd = await page.evaluate((i) => ({ running: NOEL.isRunning(i), hash: location.hash }), id);
      if (!fwd.running || fwd.hash !== '#app=' + id) fail(where, `Forward should pick the App up again (running: ${fwd.running}, hash "${fwd.hash}")`);
      // A reload while it is open keeps one entry: a single Back still returns to the bare desk.
      const len = await page.evaluate(() => history.length);
      await page.reload();
      if (!(await booted(page))) fail(where, 'never finished booting after a reload');
      else {
        if (!(await page.evaluate((i) => NOEL.isRunning(i), id))) fail(where, 'a reload while the App was open did not reopen it');
        await page.goBack(); // bypasses Chrome's skip-on-back (see the first Back above)
        await sleep(300);
        const again = page.url().startsWith(INDEX_URL) && (await page.evaluate((i) => ({ running: NOEL.isRunning(i), hash: location.hash, len: history.length }), id));
        if (!again || again.running || again.hash || again.len !== len) {
          fail(where, `after a reload, one Back should return to the bare desk (got ${JSON.stringify(again)}, history length was ${len})`);
        }
      }
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await page.close();
}

/*
 * The Polar Observatory's world3d.js add-only options (the desk's Outside): s.eye, s.crop, world.cabin,
 * world.hideCabin, world.stats, world.mapsReady. A legacy call (none of them set) must still return a canvas of the asked size.
 */
if (!ONLY) {
  const where = 'world3d add-only options';
  const page = await browser.newPage({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const errors = await watchPage(page);
  try {
    await page.goto(INDEX_URL + '?desk=classic');
    if (!(await booted(page))) fail(where, 'the classic desk never finished booting (is-booted not set within 15s)');
    else {
      await page.addScriptTag({ path: path.join(ROOT, 'apps/polar-observatory/arctic-assets.js') });
      await page.addScriptTag({ path: path.join(ROOT, 'apps/polar-observatory/world3d.js') });
      const r = await page.evaluate(() => {
        const out = { problems: [] };
        const bad = (m) => out.problems.push(m);
        // The palette: the same names app.js reads, values from the .app-polar-observatory rule.
        const probe = document.createElement('div');
        probe.className = 'app-polar-observatory';
        document.body.appendChild(probe);
        const cs = getComputedStyle(probe);
        const parse = (str) => {
          str = (str || '').trim();
          let m = /^#([0-9a-f]{3,8})$/i.exec(str);
          if (m) {
            let h = m[1];
            if (h.length <= 4) h = h.split('').map((c) => c + c).join('');
            return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
          }
          m = /^rgba?\(([^)]+)\)$/i.exec(str);
          if (m) {
            const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
            return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
          }
          return [255, 255, 255, 1];
        };
        const C = {};
        ['sky', 'sky-horizon', 'ground', 'day', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice', 'amber', 'cloud',
          'aurora', 'aurora-cyan', 'aurora-deep', 'snow', 'snow-far', 'moonlight', 'pbr-snow', 'pbr-snow-shade',
          'ocean', 'ocean-scatter', 'ice-glacier', 'ice-band', 'ice-crevice', 'ice-deep', 'bear-fur', 'bear-nose', 'pine',
          'pine-trunk', 'lantern', 'rock', 'hat-red', 'hat-trim', 'timber', 'timber-dark', 'whale', 'tusk', 'fox', 'owl',
          'reindeer', 'reindeer-pale', 'antler', 'smoke', 'lighthouse', 'gift-a', 'gift-b', 'gift-c']
          .forEach((n) => { C[n] = parse(cs.getPropertyValue('--obs-' + n)); });
        probe.remove();

        let world;
        try {
          world = window.POLAR_OBSERVATORY_WORLD3D.create(window.THREE, { colours: C, font: 'serif', layout: { openAz: 235 } });
          for (let i = 0; i < 400 && !world.ready && !world.failed; i++) world.step();
        } catch (err) {
          bad('creating the world threw: ' + (err && err.message));
          return out;
        }
        if (world.failed !== false || world.ready !== true) {
          bad(`the world did not build (ready ${world.ready}, failed ${world.failed}, ${world.error && world.error.message})`);
          return out;
        }
        const finite = (v) => typeof v === 'number' && isFinite(v);
        if (!world.cabin || !finite(world.cabin.az)) bad('world.cabin.az is not a finite number');
        let eye = null;
        if (!world.cabin || typeof world.cabin.toWorld !== 'function') bad('world.cabin.toWorld is not a function');
        else {
          eye = world.cabin.toWorld([3.2, 2.45, -2.15]);
          if (!Array.isArray(eye) || eye.length !== 3 || !eye.every(finite)) bad(`world.cabin.toWorld([3.2, 2.45, -2.15]) is not three finite numbers (${JSON.stringify(eye)})`);
        }
        const base = () => ({
          r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0], S: 1000, W: 300, H: 120, insetB: 0, dpr: 1, quality: 1,
          aurora: 1, t: 1, curtains: [],
        });
        const size = (label, s) => {
          try {
            const c = world.render(s);
            if (!c || c.width !== 300 || c.height !== 120) bad(`${label}: expected a 300x120 canvas, got ${c && c.width}x${c && c.height}`);
          } catch (err) {
            bad(`${label} threw: ${err && err.message}`);
          }
        };
        size('a legacy render (no eye, no crop)', base());
        if (eye) {
          const s = Object.assign(base(), { eye, crop: { fullW: 1280, fullH: 720, x: 400, y: 200 } });
          size('a render with eye and crop', s);
          if (typeof world.hideCabin !== 'function') bad('world.hideCabin is not a function');
          else {
            world.hideCabin(true);
            size('a render with eye and crop after hideCabin(true)', s);
            world.hideCabin(false);
          }
        }
        if (typeof world.stats !== 'function') bad('world.stats is not a function');
        else {
          const st = world.stats();
          if (!st || !(st.calls > 0)) bad(`world.stats().calls should be > 0 after a render (got ${JSON.stringify(st)})`);
          // world.mapsReady(): whether the baked snow maps have finished loading (the desk's still picture waits for them).
          if (typeof world.mapsReady !== 'function' || typeof world.mapsReady() !== 'boolean') bad('world.mapsReady() should exist and return a boolean');
        }
        world.dispose();
        return out;
      });
      r.problems.forEach((p) => fail(where, p));
    }
  } catch (err) {
    fail(where, `the check itself failed: ${err && err.message}`);
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await page.close();
}

/* The 3D desk without WebGL: boot falls back to the classic desk, quietly (console.warn, never an error). */
if (!ONLY) {
  const where = 'no-WebGL 3d desk';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  let warned = false;
  page.on('console', (m) => { if (m.type() === 'warning' && m.text().startsWith('[NOEL] WebGL unavailable')) warned = true; });
  // Only WebGL is switched off: a real WebGL-less browser still has 2D canvas (the classic desk's fx needs it).
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/i.test(type) ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.goto(INDEX_URL + '?desk=3d');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else if (!(await page.evaluate(() => !!document.querySelector('.topbar')))) {
    fail(where, 'did not fall back to the classic desk (no top bar)');
  } else if (!warned) fail(where, 'never tried the 3D desk (no "[NOEL] WebGL unavailable" warning)');
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * The Outside without its world: world3d.js fails to load, so the Outside falls back to the aurora, quietly
 * (console.warn, never an error), and the Sky stays live behind the window.
 */
if (!ONLY) {
  const where = 'Outside fallback';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  let warned = false;
  page.on('console', (m) => { if (m.type() === 'warning' && m.text().startsWith('[NOEL] Outside unavailable')) warned = true; });
  await page.route('**/apps/polar-observatory/world3d.js', (r) => r.abort());
  await page.goto(INDEX_URL + '?desk=3d');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      await page.waitForFunction(() => ['live', 'fallback'].includes(NOEL.desk3d._debug.outside().state), null, { timeout: 30000 });
      const r = await page.evaluate(() => ({
        state: NOEL.desk3d._debug.outside().state,
        skyLive: !!document.querySelector('.desk__sky')?.classList.contains('is-live'),
        outsideLive: !!document.querySelector('.desk__outside')?.classList.contains('is-live'),
      }));
      if (r.state !== 'fallback') fail(where, `expected the Outside to fall back, it is ${r.state}`);
      if (!warned) fail(where, 'no "[NOEL] Outside unavailable" warning');
      if (!r.skyLive) fail(where, 'the Sky (aurora) is not live behind the window after the fallback');
      if (r.outsideLive) fail(where, 'the Outside canvas is live after the fallback (a blank window would cover the Sky)');
    } catch (err) {
      fail(where, `the Outside never settled: ${String(err && err.message).split('\n')[0]}`);
    }
  }
  // The aborted world3d.js request is the point of this pass, and watchPage reports every failed file: request.
  errors.filter((e) => !/^failed to load file:.*\/apps\/polar-observatory\/world3d\.js$/.test(e)).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * Broken model files: core/desk3d/models/mug.js, tree.js and ink-quill.js register bytes that are not a model.
 * Loading one rejects with a reason, and the Decorations warn once for each: the mug is left out (it has no stand-in),
 * the tree's code-made stand-in takes its place, and the letter keeps its sheet without the ink pot and quill. Nothing
 * logs a console error.
 */
if (!ONLY) {
  const where = 'Model fallback';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  const BROKEN = ['mug', 'tree', 'ink-quill'];
  const warnings = Object.fromEntries(BROKEN.map((name) => [name, 0]));
  page.on('console', (m) => {
    if (m.type() !== 'warning') return;
    BROKEN.forEach((name) => { if (m.text().startsWith(`[NOEL] model ${name} `)) warnings[name]++; });
  });
  for (const name of BROKEN) {
    await page.route(`**/core/desk3d/models/${name}.js`, (r) => r.fulfill({
      contentType: 'text/javascript',
      body: `NOEL.desk3d.models.register(${JSON.stringify(name)}, "AAAA", { source: "x", sha256: "x", blender: "x" });`,
    }));
  }
  await page.goto(INDEX_URL + '?desk=3d');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    const r = await page.evaluate(() => {
      const m = NOEL.desk3d.models;
      if (!m) return null;
      const served = !!m.meta('mug') && m.meta('mug').sha256 === 'x';
      return m.load('mug').then(
        () => ({ served, rejected: false }),
        (err) => ({ served, rejected: true, reason: String((err && err.message) || err || '') }),
      );
    });
    if (!r) fail(where, 'NOEL.desk3d.models is undefined');
    else if (!r.served) fail(where, 'the broken core/desk3d/models/mug.js was not the one loaded');
    else if (!r.rejected) fail(where, "models.load('mug') resolved for a broken model; it should reject");
    else if (!r.reason) fail(where, "models.load('mug') rejected without a reason");
    try {
      const pieces = await page.evaluate(async () => {
        await NOEL.desk3d.decorationsReady;
        return NOEL.desk3d._debug.decorations();
      });
      await sleep(200); // let the page's console messages arrive
      const piece = (name) => pieces.find((p) => p.name === name);
      const mug = piece('mug');
      if (!mug) fail(where, '_debug.decorations() has no mug');
      else if (mug.model !== false) fail(where, 'the broken mug still shows as a model (model should be false)');
      const tree = piece('tree');
      if (!tree) fail(where, '_debug.decorations() has no tree');
      else if (tree.model !== false || tree.shown !== true || !tree.triangles) {
        fail(where, `the broken tree's stand-in should be on the desk instead (${JSON.stringify(tree)})`);
      }
      const letter = piece('letter');
      if (!letter) fail(where, '_debug.decorations() has no letter');
      else if (letter.model !== false || letter.shown !== true || !letter.triangles) {
        fail(where, `without its ink pot and quill the letter's sheet should still be on the desk (${JSON.stringify(letter)})`);
      }
      BROKEN.forEach((name) => {
        if (warnings[name] !== 1) fail(where, `expected exactly one console warning starting "[NOEL] model ${name}"; got ${warnings[name]}`);
      });
    } catch (err) {
      fail(where, String(err && err.message).split('\n')[0]);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * The Decorations under reduced motion: the steam and the snow hold still while the desk keeps drawing.
 */
if (!ONLY) {
  const where = 'Desk decorations, reduced motion';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      const read = () => page.evaluate(() => ({ fx: NOEL.desk3d._debug.fx(), frames: NOEL.desk3d._debug.frames() }));
      await page.evaluate(() => NOEL.desk3d.decorationsReady);
      const before = await read();
      await sleep(1500);
      const after = await read();
      if (!before.fx.steam.length) fail(where, 'the mug has no steam');
      else if (JSON.stringify(after.fx.steam) !== JSON.stringify(before.fx.steam)) fail(where, 'the steam moved under reduced motion; it should hold still');
      if (!before.fx.snow.length) fail(where, 'the snow globe has no snow');
      else if (JSON.stringify(after.fx.snow) !== JSON.stringify(before.fx.snow)) fail(where, 'the snow moved under reduced motion; it should hold still');
      if (!(after.frames > before.frames)) fail(where, 'the desk drew no frames in 1.5 s');
    } catch (err) {
      fail(where, String(err && err.message).split('\n')[0]);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * Inspect (phase 2): ?desk=3d&test=1 adds the dev test Objects. Clicking the test Toy lifts it in front of the Seat
 * (the desk behind keeps drawing, dimmed); dragging its body turns it and it springs back on release; Escape and
 * Back put it down, leaving no history entry behind.
 */
if (!ONLY) {
  const where = 'Inspect';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d&test=1');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      await page.waitForFunction(() => NOEL.desk3d._debug.objects().some((o) => o.id === 'test-toy'), null, { timeout: 15000 });
      if (!(await openingDone(page))) fail(where, 'the opening never finished');
      const insp = () => page.evaluate(() => NOEL.desk3d._debug.inspect());
      // Motion is timed by frames, and the headless browser draws slowly (the live Outside makes frames take seconds on CI): poll, with a long limit, rather than sleeping.
      const until = (fn) => page.waitForFunction(fn, null, { timeout: 120000 }).then(() => true, () => false);
      const pt = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-toy'));
      const before = await page.evaluate(() => history.length);
      await page.mouse.click(pt.x, pt.y);
      const lifted = await until(() => NOEL.desk3d._debug.inspect().settled);
      let s = await insp();
      if (!s || !s.open || s.id !== 'test-toy') fail(where, `clicking the test Toy did not Inspect it (${JSON.stringify(s)})`);
      else {
        if (!lifted) fail(where, 'the Object never finished lifting');
        if (!s.deskHidden) fail(where, 'the Object still shows at its Spot while it is Inspected');
        if (!(await page.evaluate(() => NOEL.desk3d._debug.running()))) fail(where, 'the desk stopped drawing during Inspect (it should stay, dimmed)');
        await page.screenshot({ path: path.join(OUT, 'inspect-lift.png') });
        // Drag the body: it turns; on release it springs back to its best angle.
        await page.mouse.move(s.point.x, s.point.y);
        await page.mouse.down();
        await page.mouse.move(s.point.x + 140, s.point.y + 40, { steps: 8 });
        await sleep(100);
        const turned = await insp();
        if (turned.turned < 0.5) fail(where, `dragging the body barely turned it (${turned.turned.toFixed(2)} rad)`);
        await page.screenshot({ path: path.join(OUT, 'inspect-turned.png') });
        await page.mouse.up();
        // It stays where it was left: once any flick has coasted to a stop it must not drift back to its best angle.
        await until(() => !NOEL.desk3d._debug.inspect().coasting);
        const rested = await insp();
        await sleep(1500);
        const later = await insp();
        if (later.turned < 0.3) fail(where, `the Object went back toward its best angle after release (${later.turned.toFixed(2)} rad); it should stay where it is left`);
        if (Math.abs(later.turned - rested.turned) > 0.01) fail(where, 'the Object kept moving after it should have come to rest');
        await page.keyboard.press('Escape');
        await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);
        s = await insp();
        if (s.open) fail(where, 'Escape did not put the Object down');
        if (!s.deskShown) fail(where, 'the Object did not return to its Spot after Put down');
        if (!page.url().startsWith(INDEX_URL) || (await page.evaluate(() => !!history.state))) fail(where, 'Put down left a history entry behind');
        // Back puts it down too, and stays on the desk.
        const pt2 = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-toy'));
        for (let tries = 0; tries < 3 && !(await insp()).open; tries++) {
          await page.mouse.click(pt2.x, pt2.y);
          await until(() => NOEL.desk3d._debug.inspect().open);
        }
        await until(() => NOEL.desk3d._debug.inspect().settled);
        if (!(await insp()).open) { fail(where, 'could not Inspect the test Toy a second time'); throw new Error('stopped: nothing to put down with Back'); }
        await page.goBack();
        await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);
        if ((await insp()).open) fail(where, 'Back did not put the Object down');
        if (!page.url().startsWith(INDEX_URL)) fail(where, 'Back left the desk');
        if ((await page.evaluate(() => history.length)) > before + 1) fail(where, 'Inspect grew the history');
      }
    } catch (err) {
      fail(where, `${String(err && err.message).split('\n')[0]}`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * Jeremy's fixes: everything you can pick up glows once the opening is over; the snow globe, the cookies, the milk
 * and the mug answer a click (when they are on the desk); a cookie is eaten (one fewer on the plate, crumbs thrown);
 * the milk goes down a third; the snow globe lifts into Inspect and puts down again.
 */
if (!ONLY) {
  const where = 'Desk glow and snacks';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      if (!(await openingDone(page))) fail(where, 'the opening never finished');
      await page.evaluate(() => NOEL.desk3d.decorationsReady);
      // Timed by frames, which are slow headless: poll with a long limit rather than sleeping.
      const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120000 }).then(() => true, () => false);
      const id = await page.evaluate(() => NOEL.slots()[0].id);
      const lit = await until((i) => { const g = NOEL.desk3d.glow.state(i); return !!g && g.strength > 0; }, id);
      if (!lit) fail(where, `the glow round ${id} never lit (${JSON.stringify(await page.evaluate((i) => NOEL.desk3d.glow.state(i), id))})`);
      const usable = await page.evaluate(() => {
        const shown = NOEL.desk3d._debug.decorations().filter((p) => p.shown).map((p) => p.name);
        return ['snow-globe', 'cookies', 'milk', 'mug'].filter((n) => shown.includes(n)).map((n) => [n, NOEL.desk3d.pieces.has(n)]);
      });
      usable.filter(([, has]) => !has).forEach(([n]) => fail(where, `the ${n} is on the desk but does nothing when clicked`));
      const has = (n) => usable.some(([m, ok]) => m === n && ok);
      if (has('cookies')) {
        if (!(await page.evaluate(() => NOEL.desk3d.pieces.use('cookies')))) fail(where, 'clicking the cookies did not start eating one');
        const ate = await until(() => { const s = NOEL.desk3d.treats.state(); return s.busy === null && s.cookies === 3; });
        const st = await page.evaluate(() => NOEL.desk3d.treats.state());
        if (!ate) fail(where, `a cookie was not eaten (${JSON.stringify(st)})`);
        if (!(st.crumbs.resting + st.crumbs.flying > 0)) fail(where, `eating a cookie threw no crumbs (${JSON.stringify(st.crumbs)})`);
      }
      if (has('milk')) {
        if (!(await page.evaluate(() => NOEL.desk3d.pieces.use('milk')))) fail(where, 'clicking the milk did not start drinking it');
        const drank = await until(() => NOEL.desk3d.treats.state().busy === null);
        const milk = await page.evaluate(() => NOEL.desk3d.treats.state().milk);
        if (!drank || Math.abs(milk - 2 / 3) > 1e-3) fail(where, `a sip of milk should leave two thirds (got ${milk})`);
      }
      if (has('snow-globe')) {
        await page.evaluate(() => NOEL.desk3d.pieces.use('snow-globe'));
        const held = await until(() => { const s = NOEL.desk3d.inspect.state(); return s.open && s.id === 'snow-globe'; });
        if (!held) fail(where, `clicking the snow globe did not lift it (${JSON.stringify(await page.evaluate(() => NOEL.desk3d.inspect.state()))})`);
        await page.evaluate(() => NOEL.desk3d.inspect.close());
        if (!(await until(() => !NOEL.desk3d.inspect.state().open))) fail(where, 'the snow globe did not go back down');
      }
    } catch (err) {
      fail(where, `${String(err && err.message).split('\n')[0]}`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * The Outside under reduced motion: it starts at the frozen level (one still picture).
 */
if (!ONLY) {
  const where = 'Outside reduced motion';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      await page.waitForFunction(() => ['live', 'fallback'].includes(NOEL.desk3d._debug.outside().state), null, { timeout: 90000 });
      const before = await page.evaluate(() => NOEL.desk3d._debug.outside());
      if (before.level !== 3) fail(where, `the Outside is at ladder level ${before.level} under reduced motion; expected 3`);
      // Drawn once, the still can be sharp: under reduced motion the buffer is at least as wide as the window on screen.
      const win = await page.evaluate(() => NOEL.desk3d._debug.windowRect().width);
      if (!(before.size[0] >= win * 0.95)) fail(where, `under reduced motion the Outside is drawn ${before.size[0]} px wide for a window ${Math.round(win)} px wide; expected full sharpness`);
    } catch (err) {
      fail(where, `the Outside never settled: ${String(err && err.message).split('\n')[0]}`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * Gadgets (phase 2): the test Gadget's lever clicks into a notch on release. It goes through Inspect and its
 * playable-part events.
 */
if (!ONLY) {
  const where = 'Gadgets';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d&test=1');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      const until = (fn) => page.waitForFunction(fn, null, { timeout: 120000 }).then(() => true, () => false);
      await page.waitForFunction(() => NOEL.desk3d._debug.objects().some((o) => o.id === 'test-gadget'), null, { timeout: 15000 });
      if (!(await openingDone(page))) fail(where, 'the opening never finished');
      const open = async (id, lift) => {
        const p = await page.evaluate((i) => NOEL.desk3d._debug.screenPoint(i), id);
        await page.mouse.click(p.x, p.y - lift); // the click lands on the Object, a little above where it stands
        await until(() => NOEL.desk3d._debug.inspect().settled);
        return (await page.evaluate(() => NOEL.desk3d._debug.inspect())).id === id;
      };
      const partPoint = (name, at) => page.evaluate(([n, a]) => NOEL.desk3d.inspect.partPoint(n, a), [name, at]);
      const close = async () => {
        await page.keyboard.press('Escape');
        await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);
      };

      // The test Gadget: dragging the lever and letting go clicks it into a notch.
      if (!(await open('test-gadget', 8))) fail(where, 'clicking the test Gadget did not Inspect it');
      else {
        const foot = await partPoint('lever', [0, 0.025, 0]);
        await page.mouse.move(foot.x, foot.y);
        await page.mouse.down();
        for (let i = 1; i <= 8; i++) { await page.mouse.move(foot.x - 15 * i, foot.y); await sleep(250); }
        await page.mouse.up();
        for (let i = 0; i < 20 && (await page.evaluate(() => NOEL.desk3d.testGadgetNotch)) === undefined; i++) await sleep(150);
        const notch = await page.evaluate(() => NOEL.desk3d.testGadgetNotch);
        if (notch !== 2) fail(where, `releasing the test Gadget's lever should click it into the last notch (got ${notch})`);
      }
      await close();
      const lever = await page.evaluate(() => NOEL.desk3d._debug.group('test-gadget').userData.notch.angle);
      if (lever < 0.4) fail(where, `the test Gadget's lever went back to ${lever.toFixed(2)} rad when it was put down; it should stay in its notch`);
    } catch (err) {
      fail(where, `${String(err && err.message).split('\n')[0]}`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * Keyboard, search and the clock (phase 2): Tab walks the Objects in layout order and Shift+Tab walks back; Enter
 * Inspects or picks up the focused one; Escape puts it down and then clears the focus. Ctrl+K and / open the search
 * panel; Enter on a match opens that Object; Escape closes only the panel. The windowsill clock shows the real time.
 */
if (!ONLY) {
  const where = 'Keyboard and search';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=3d&test=1');
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    try {
      const until = (fn) => page.waitForFunction(fn, null, { timeout: 120000 }).then(() => true, () => false);
      await page.waitForFunction(() => NOEL.desk3d.keyboard && NOEL.desk3d._debug.objects().some((o) => o.id === 'test-toy'), null, { timeout: 15000 });
      if (!(await openingDone(page))) fail(where, 'the opening never finished');
      const kb = () => page.evaluate(() => ({ focused: NOEL.desk3d.keyboard.focused(), ring: NOEL.desk3d.keyboard.ringVisible(), inked: NOEL.desk3d.keyboard.labelInked() }));
      const insp = () => page.evaluate(() => NOEL.desk3d._debug.inspect());

      // The clock shows the visitor's real time (the hands follow Date within a minute).
      const clock = await page.evaluate(() => ({ shown: NOEL.desk3d._debug.clock(), h: new Date().getHours() % 12, m: new Date().getMinutes() }));
      if (!clock.shown) fail(where, 'there is no clock on the desk');
      else if (clock.shown.h !== clock.h || Math.abs(clock.shown.m - clock.m) > 1) fail(where, `the clock shows ${clock.shown.h}:${clock.shown.m}, the time is ${clock.h}:${clock.m}`);

      // Tab walks the layout order.
      const order = await page.evaluate(() => NOEL.desk3d.keyboard.order());
      const spots = await page.evaluate(() => Object.keys(NOEL.desk3d.SPOTS));
      const bySpot = await page.evaluate(() => NOEL.desk3d._debug.objects().map((o) => [o.id, o.spot]));
      const expected = bySpot.sort((a, b) => spots.indexOf(a[1]) - spots.indexOf(b[1])).map((o) => o[0]);
      if (JSON.stringify(order) !== JSON.stringify(expected)) fail(where, `Tab order is ${order.join(', ')}; the layout order is ${expected.join(', ')}`);
      await page.keyboard.press('Tab');
      await until(() => NOEL.desk3d.keyboard.labelInked()); // the label inks over a few frames (feel.js)
      let s = await kb();
      if (s.focused !== order[0] || !s.ring || !s.inked) fail(where, `the first Tab should focus ${order[0]} with its outline and inked label (${JSON.stringify(s)})`);
      await page.keyboard.press('Tab');
      if ((await kb()).focused !== order[1]) fail(where, 'the second Tab did not move to the next Object');
      await page.keyboard.press('Shift+Tab');
      if ((await kb()).focused !== order[0]) fail(where, 'Shift+Tab did not go back one Object');

      // Enter Inspects the focused Toy; Escape puts it down and keeps the focus; a second Escape clears it.
      for (let i = 0; i < order.length && (await kb()).focused !== 'test-toy'; i++) await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await until(() => NOEL.desk3d._debug.inspect().settled);
      if (!(await insp()).open || (await insp()).id !== 'test-toy') fail(where, 'Enter on the focused test Toy did not Inspect it');
      await page.keyboard.press('Escape');
      await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);
      if ((await kb()).focused !== 'test-toy') fail(where, 'the focus was lost when the Object was put down');
      await page.keyboard.press('Escape');
      if ((await kb()).focused !== null) fail(where, 'Escape with nothing open did not clear the focus');

      // Search: Ctrl+K, type, Enter.
      const panel = () => page.evaluate(() => ({ open: NOEL.desk3d.search.isOpen(), results: NOEL.desk3d.search.results() }));
      await page.keyboard.press('Control+k');
      if (!(await panel()).open) fail(where, 'Ctrl+K did not open the search panel');
      await page.keyboard.type('gadget');
      const found = await panel();
      if (JSON.stringify(found.results) !== '["test-gadget"]') fail(where, `searching "gadget" listed ${JSON.stringify(found.results)}`);
      await page.screenshot({ path: path.join(OUT, 'search-panel.png') });
      await page.keyboard.press('Escape');
      s = await panel();
      if (s.open) fail(where, 'Escape did not close the search panel');
      if ((await insp()).open) fail(where, 'Escape in the search panel also opened or kept something open');
      await page.keyboard.press('/');
      if (!(await panel()).open) fail(where, '/ did not open the search panel');
      await page.keyboard.type('gadget');
      await page.keyboard.press('Enter');
      await until(() => NOEL.desk3d._debug.inspect().settled);
      if ((await insp()).id !== 'test-gadget' || (await panel()).open) fail(where, 'Enter on the "gadget" match did not Inspect the test Gadget');
      await page.keyboard.press('Escape');
      await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);

      // Search an App: Enter picks it up; Escape puts it down.
      await page.keyboard.press('Control+k');
      await page.keyboard.type('polar');
      await page.keyboard.press('Enter');
      await until(() => NOEL.isRunning('polar-observatory'));
      if (!(await page.evaluate(() => NOEL.isRunning('polar-observatory')))) fail(where, 'Enter on "polar" did not pick the Polar Observatory up');
      await page.keyboard.press('Escape');
      await until(() => !NOEL.isRunning('polar-observatory'));
      if (await page.evaluate(() => NOEL.isRunning('polar-observatory'))) fail(where, 'Escape did not put the Polar Observatory down');
    } catch (err) {
      fail(where, `${String(err && err.message).split('\n')[0]}`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

/*
 * A deep link to an App on the 3D desk: nothing builds the Outside's world while the App covers the desk (the scene is
 * stopped); after Put down it goes live.
 */
if (!ONLY) {
  const where = 'Outside deep link';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  const first = slotIds.find((id) => appIds.includes(id));
  await page.goto(INDEX_URL + '?desk=3d#app=' + first);
  if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
  else {
    await sleep(3000);
    const during = await page.evaluate((i) => ({ open: NOEL.isRunning(i), state: NOEL.desk3d._debug.outside().state }), first);
    if (!during.open) fail(where, `#app=${first} did not open the App`);
    if (during.state !== 'loading') fail(where, `the Outside is ${during.state} while ${first} covers the desk; expected loading`);
    await page.keyboard.press('Escape');
    try {
      await page.waitForFunction(() => NOEL.desk3d._debug.outside().state === 'live', null, { timeout: 90000 });
    } catch (err) {
      fail(where, `the Outside did not go live after Put down (it is ${await page.evaluate(() => NOEL.desk3d._debug.outside().state)})`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}

if (!ONLY) await runFeelChecks({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, booted, fail, sleep });
if (!ONLY) await (await import('./check-sound.mjs')).runSoundChecks({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, booted, fail, sleep, firstApp: slotIds.find((id) => appIds.includes(id)) });
if (!ONLY) await runCarolsChecks({ browser, INDEX_URL, OUT, watchPage, booted, fail });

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
