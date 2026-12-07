# Desk Phase 0: Groundwork Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lay the invisible foundations for the 3D desk: vendored Three.js, GSAP and the handwritten font; the `ctx.audio` mixer with its `AudioContext` ban; the manifest's `kind`/`spot` fields; and a submission-only pack mode that refuses unbuilt Objects.

**Architecture:** Third-party code is bundled once by a dev-only script (`npm run vendor`) into classic files under `vendor/`, committed, and loaded by `index.html` before the core. Audio gets one shared core mixer (`core/audio.js`) that every app reaches through a lazy `ctx.audio` getter. Nothing the visitor sees changes.

**Tech Stack:** Plain classic-script JS, Node 22 dev tools, esbuild (dev only), Playwright (existing check).

**Main agent:** Claude Code: Sonnet 5.5 · high. Antigravity: Orchestrator mode. (Subagents use each task's "Model" line.)

**Spec:** [docs/superpowers/specs/2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) (§6, §9, §10, §11 phase 0)

## Global Constraints

- Must run from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no `fetch`/XHR, no CDN, no network at runtime.
- Libraries live in `vendor/<name>/` as classic builds **with their licence file**.
- `core/contract.js` and the `ctx` API are **add-only**: never rename or reshape what exists.
- The check (`npm run check`) must pass at the end of every task.
- Code changes go through a PR (the check runs in CI); Daniel merges. Docs-only edits may go straight to `main`.
- Model per task: see the "Model" line on each task (from the design doc's phase 0 table).

## Review Focus

1. **The vendor bundle is loaded but unused by the old desk:** booting the classic desk must still pass with zero console errors (Three.js prints a console warning on duplicate imports; there must be exactly one copy).
2. **An app that never touches `ctx.audio`** must not create an `AudioContext` (browsers warn when one is created before a gesture, and it wastes resources).
3. **An app that uses `ctx.audio` and is closed** must leave no connected output node behind (leak), and audio from it must stop immediately.
4. **`OfflineAudioContext` in an app** (offline rendering, e.g. generating a sound buffer) is legitimate and must not trip the ban.
5. **A slot without `kind`** (every existing slot today) defaults to `'app'` with no error; a slot with an invalid `kind` or a malformed `spot` raises a `[NOEL]` error.

Each is pinned by a test in the owning task below.

---

### Task 1: Vendor Three.js, GSAP and the Caveat font

**Model:** Claude Sonnet 5.5 · high / Antigravity Gemini 4 Hydrogen · High

**Files:**
- Create: `tools/vendor.mjs`, `tools/vendor/three-entry.mjs`
- Create (generated, committed): `vendor/three/three.js`, `vendor/three/LICENSE`, `vendor/gsap/gsap.min.js`, `vendor/gsap/LICENSE.txt`, `vendor/caveat/caveat.js`, `vendor/caveat/OFL.txt`
- Modify: `package.json` (devDependencies, `"vendor"` script), `index.html` (script tags), `tools/check.mjs` (vendor assertions)

**Interfaces:**
- Produces (globals, available before `core/noel.js` runs):
  - `THREE`: the full `three` namespace **plus** `THREE.RoundedBoxGeometry`, `THREE.GLTFLoader`, `THREE.EffectComposer`, `THREE.RenderPass`, `THREE.BokehPass`, `THREE.OutputPass`, `THREE.RoomEnvironment`.
  - `gsap`: GSAP 3.13+ core (`gsap.to`, `gsap.timeline`).
  - `NOEL_FONTS.caveat`: a `data:font/woff2;base64,...` URL string (Caveat, latin subset, weight 500). `NOEL_FONTS` is a plain global object because it loads before `NOEL` exists.

- [ ] **Step 1: Add the failing check**

In `tools/check.mjs`, right after the `is-booted` wait and before the overflow check, add (runs on every viewport):

```js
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
```

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL with `vendor @ laptop: THREE is not loaded` (and the gsap and font lines).

- [ ] **Step 3: Install the dev dependencies, pinned exactly**

Run: `npm install --save-dev --save-exact esbuild three gsap @fontsource/caveat`
Expected: `package.json` gains the four packages with exact versions; `gsap` is 3.13 or later.

- [ ] **Step 4: Write `tools/vendor/three-entry.mjs`**

`export * from 'three';` plus one named re-export per add-on in the Interfaces list, from `three/addons/...` (e.g. `export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';`, `GLTFLoader` from `loaders/`, `EffectComposer`/`RenderPass`/`BokehPass`/`OutputPass` from `postprocessing/`, `RoomEnvironment` from `environments/`).

- [ ] **Step 5: Write `tools/vendor.mjs`**

A Node ESM script (dev tool, so `import` is fine here) that:
- bundles the entry with esbuild's JS API: `bundle: true, format: 'iife', globalName: 'THREE', minify: true, target: 'es2019', outfile: 'vendor/three/three.js'`, and prepends a one-line banner comment naming the `three` version from its `package.json`;
- copies `node_modules/three/LICENSE` → `vendor/three/LICENSE`;
- copies `node_modules/gsap/dist/gsap.min.js` → `vendor/gsap/gsap.min.js`, and the licence file shipped in the `gsap` package → `vendor/gsap/LICENSE.txt` (if the package ships none, write a file containing the licence name and `https://gsap.com/standard-license`);
- reads `node_modules/@fontsource/caveat/files/caveat-latin-500-normal.woff2`, base64-encodes it and writes `vendor/caveat/caveat.js` as `window.NOEL_FONTS = window.NOEL_FONTS || {}; NOEL_FONTS.caveat = 'data:font/woff2;base64,<...>';` with a header comment (font name, OFL, source package and version);
- copies the font's OFL licence from the `@fontsource/caveat` package → `vendor/caveat/OFL.txt`;
- prints the size of each output file.

Add `"vendor": "node tools/vendor.mjs"` to `package.json` scripts.

- [ ] **Step 6: Generate the vendor files**

Run: `npm run vendor`
Expected: the six vendor files exist; `vendor/three/three.js` starts with the banner and contains no line starting with `import` or `export`.

- [ ] **Step 7: Load them first in `index.html`**

Add, above `core/noel.js` and below the existing comment:

```html
  <script src="vendor/three/three.js"></script>
  <script src="vendor/gsap/gsap.min.js"></script>
  <script src="vendor/caveat/caveat.js"></script>
```

- [ ] **Step 8: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS, with zero console errors on both viewports (Review Focus 1).

- [ ] **Step 9: Commit**

```bash
git add tools/vendor.mjs tools/vendor/three-entry.mjs vendor package.json package-lock.json index.html tools/check.mjs
git commit -m "Vendor Three.js, GSAP and the Caveat font as classic builds"
```

---

### Task 2: `ctx.audio` and the `AudioContext` ban

**Model:** Claude Sonnet 5.5 · high / Antigravity Gemini 4 Hydrogen · High

**Files:**
- Create: `core/audio.js`
- Modify: `core/noel.js` (`createCtx`), `index.html` (load `core/audio.js` after `core/manifest.js`), `tools/check.mjs` (static rule, rule self-test, kernel self-test), `AGENTS.md` (contract example)

**Interfaces:**
- Produces `NOEL.audio` (core only):
  - `NOEL.audio.context(): AudioContext`: the single shared context, created on first call, never before.
  - `NOEL.audio.master: GainNode | null`: the master bus (null until the context exists); later phases duck it.
  - `NOEL.audio.outputFor(id: string): { output: GainNode, dispose(): void }`: a per-app gain node connected to the master; `dispose()` ramps it to 0 over 30 ms, then disconnects it.
  - `NOEL.audio._debug.outputs(): number`: count of live per-app outputs.
  - The context is resumed on the first `pointerdown` or `keydown` anywhere (one-time listeners on `window`).
- Produces `ctx.audio` (apps): a **lazy getter** on `ctx`; first access calls `NOEL.audio.outputFor(id)` and registers its `dispose` with the ctx's cleanup. Returns `{ context: AudioContext, output: GainNode }`. Apps connect their nodes to `ctx.audio.output`.

- [ ] **Step 1: Add the failing tests**

In `tools/check.mjs`:

1. Add an app-only static rule (applied to files under `apps/` only, not `core/`):

```js
const APP_JS_RULES = [
  [/(?<!Offline)\b(webkit)?AudioContext\s*\(/, 'creates its own AudioContext; use ctx.audio (one shared mixer)'],
];
```

2. Right after the rules are defined, a self-test of the rule (Review Focus 4):

```js
const [audioRule] = APP_JS_RULES[0];
if (!audioRule.test('const a = new AudioContext();')) fail('check', 'AudioContext rule misses new AudioContext()');
if (!audioRule.test('new window.webkitAudioContext()')) fail('check', 'AudioContext rule misses webkitAudioContext');
if (audioRule.test('new OfflineAudioContext(1, 44100, 44100)')) fail('check', 'AudioContext rule wrongly flags OfflineAudioContext');
```

3. In the kernel self-test probe's `mount`, add (Review Focus 2 and 3):

```js
if (NOEL.audio._debug.outputs() !== 0) out.push('an audio output existed before any app asked for one');
const a = ctx.audio;
if (!(a.context instanceof AudioContext)) out.push('ctx.audio.context is not an AudioContext');
if (a.output.context !== a.context) out.push('ctx.audio.output is not on the shared context');
if (ctx.audio !== a) out.push('ctx.audio is not stable across reads');
if (NOEL.audio._debug.outputs() !== 1) out.push('ctx.audio did not create exactly one output');
```

and after `NOEL.close('check-probe')` and the existing 150 ms wait:

```js
if (NOEL.audio._debug.outputs() !== 0) out.push('audio output leaked after close');
```

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL in `kernel` (`NOEL.audio` is undefined).

- [ ] **Step 3: Implement `core/audio.js`**

Classic IIFE defining `NOEL.audio` per the Interfaces block. Use `window.AudioContext || window.webkitAudioContext`. Header comment in the style of the other core files (purpose, Daniel-owned, "the only AudioContext in the OS").

- [ ] **Step 4: Add the `ctx.audio` getter in `core/noel.js`**

In `createCtx`, after the `ctx` object literal, `Object.defineProperty(ctx, 'audio', { get, enumerable: true })` where `get` creates the output on first access only while `alive`, caches it, and `track`s its `dispose`. Add `<script src="core/audio.js"></script>` to `index.html` after `core/manifest.js`.

- [ ] **Step 5: Wire the static rule**

Apply `APP_JS_RULES` in the existing static loop only when the file is under `apps/`. Update the file's header comment to mention the ban.

- [ ] **Step 6: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 7: Document it for app builders**

In `AGENTS.md`'s contract example, add after `ctx.cleanup(...)`:

```js
    // Sound: the one shared mixer. Never create your own AudioContext (the check rejects it).
    const osc = ctx.audio.context.createOscillator();
    osc.connect(ctx.audio.output);   // stops and disconnects automatically when the app closes
```

and remove the "e.g. close an AudioContext" hint from the `ctx.cleanup` comment.

- [ ] **Step 8: Commit**

```bash
git add core/audio.js core/noel.js index.html tools/check.mjs AGENTS.md
git commit -m "Add ctx.audio: one shared mixer, and ban app-made AudioContexts"
```

---

### Task 3: Manifest `kind` and `spot`, and `pack --submit`

**Model:** Claude Haiku 5.5 · medium / Antigravity Gemini 4 Hydrogen · Low

**Files:**
- Modify: `core/noel.js` (`defineSlots`), `core/manifest.js` (header docs, the existing slot), `tools/pack.mjs`, `tools/check.mjs` (kernel self-test)

**Interfaces:**
- Produces on every slot object: `slot.kind: 'app' | 'toy' | 'gadget'` (default `'app'`) and `slot.spot: string | undefined` (a layout name such as `app1`, `toy3`, `sideLeft`; `/^[a-zA-Z][a-zA-Z0-9]*$/`). Phase 1's layout reads these.
- `size` stays accepted (the classic desk still uses it until phase 3); mark it deprecated in the header.
- Produces `node tools/pack.mjs --submit`: exits 1 and lists every slot id whose `apps/<id>/app.js` is missing; plain `node tools/pack.mjs` behaves exactly as today.

- [ ] **Step 1: Add the failing tests**

In the kernel self-test (Review Focus 5), before the probe is defined:

```js
NOEL.defineSlots([{ id: 'check-kind-default', title: 'k', owner: 'core' }]);
const def = NOEL.slots().find((s) => s.id === 'check-kind-default');
if (!def || def.kind !== 'app') out.push(`a slot without kind should default to 'app' (got ${def && def.kind})`);
```

and outside the evaluate, extend the existing "contract must reject" block so it also expects errors for a bad kind and a bad spot:

```js
await page.evaluate(() => {
  NOEL.defineSlots([{ id: 'check-bad-kind', title: 'x', owner: 'core', kind: 'widget' }]);
  NOEL.defineSlots([{ id: 'check-bad-spot', title: 'x', owner: 'core', spot: 'app 1' }]);
});
```

with the expected `[NOEL]` count raised from 2 to 4.

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL (`kind` undefined; enforcement raised 2 errors, expected 4).

- [ ] **Step 3: Validate and default in `defineSlots`**

`kind` defaults to `'app'`; any other value than `app`/`toy`/`gadget` → `fail('slot "<id>" has kind "<kind>"; use app, toy or gadget')` and the slot is skipped. A `spot` that doesn't match the pattern → `fail(...)` and the slot is skipped.

- [ ] **Step 4: Update `core/manifest.js`**

Header: document `kind` (`app` = Pick up, full screen; `toy` / `gadget` = Inspect) and `spot` (optional layout name; omitted means the desk picks the first free Spot of the right size); mark `size` as "classic desk only, going away". Add `kind: 'app'` to the `polar-observatory` line (no `spot`: placement is decided later).

- [ ] **Step 5: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 6: Add `--submit` to `tools/pack.mjs`**

Before copying: if `process.argv` includes `--submit`, read slot ids from `core/manifest.js` with the same regex `tools/check.mjs` uses (`/\bid\s*:\s*['"`]([a-z0-9-]+)['"`]/g` on the comment-stripped source), and if any `apps/<id>/app.js` is missing, print `Not ready to submit. Unbuilt Objects: <ids>` and `process.exit(1)` without touching `dist/`.

- [ ] **Step 7: Verify both modes**

Run: `node tools/pack.mjs --submit`
Expected: exit code 1, `Not ready to submit. Unbuilt Objects: polar-observatory` (true while Jeremy's app is unmerged).

Run: `node tools/pack.mjs`
Expected: `Packed index.html, core, vendor → dist/` (now including `vendor`), exit 0.

- [ ] **Step 8: Commit**

```bash
git add core/noel.js core/manifest.js tools/pack.mjs tools/check.mjs
git commit -m "Add slot kind and spot, and a submit-only pack mode"
```

---

## After the last task

Push the branch (`desk/phase-0`), open a PR titled "Desk phase 0: groundwork", and once CI's check passes, tell Daniel in one short summary what landed (no checkpoint in this phase). Daniel merges.
