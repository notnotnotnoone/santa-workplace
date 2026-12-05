# Desk Phase 1: The Desk Stands Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, show Daniel the named screenshots, ask the named question, and wait for his answer before the next step.

**Goal:** A 3D desk behind a flag: the Seat camera looking across a placeholder desk at the aurora through a large opening, a Blotter with handwritten labels, a placeholder box on a hand-placed Spot for every roster entry, and Apps that open full screen with a plain fade and close with core's Put down control.

**Architecture:** The 3D desk is a set of classic scripts under `core/desk3d/`, mounted by `core/boot.js` instead of the classic desk when the page URL carries `?desk=3d`. The aurora keeps running on its own canvas **behind** a transparent Three.js canvas; the room's back wall has a hole, so the Sky shows through the opening with no shader changes. Apps open in a new full-screen host (`core/fullscreen.js`) that has the same API as `core/windows.js`, so `core/noel.js` just asks whichever host is active.

**Tech Stack:** Three.js (vendored in phase 0, global `THREE`), the Caveat font (`NOEL_FONTS.caveat`), plain classic-script JS, Playwright check.

**Main agent:** Claude Code: Opus 5.5 · high. Antigravity: Gemini 4 Neon · High selected directly, not Orchestrator (its fixed executor is the faster Hydrogen, which would build the visual tasks). Subagents use each task's "Model" line.

**Spec:** [docs/superpowers/specs/2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) (§3, §4, §5 Pick up / Put down, §9, §10, §11 phase 1). **Depends on:** phase 0 merged.

## Global Constraints

- Must run from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no `fetch`/XHR, no network.
- The classic desk stays the default and must keep passing the check unchanged. The 3D desk only appears with `?desk=3d`.
- **Deviation from the spec, on purpose:** the flag is the query string `?desk=3d`, not `#desk=3d`, because the hash already carries `#app=<id>` and is rewritten on every pick-up. A query string survives that.
- Apps talk to the core only through `ctx`. No app changes are needed.
- Medium-poly shapes, **flat placeholder colours** (one `PLACEHOLDER` colour table in `core/desk3d/desk3d.js`, marked "replaced in the style pass").
- Units are metres. The desk surface is at `y = 0.75`.
- 60fps on an old laptop: no shadows, no post-processing, `renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))`.
- Reduced motion: no head-follow.
- Model per task: see each task's "Model" line (from the design doc's phase 1 table).

## Review Focus

1. **WebGL unavailable** (old GPU, blocked driver): `?desk=3d` falls back to the classic desk with a `console.warn` (not an error), never a blank screen.
2. **Resizing** from a 1366×768 laptop to a 1920×1080 projector, or a narrow phone: the canvas always fills the viewport, the camera aspect follows, the page never overflows.
3. **An App that uses Escape itself** (calls `preventDefault()` on the keydown): Escape must not put it down.
4. **Back button after a deep link** (`?desk=3d#app=<id>` opened directly): Back returns to the desk, not off the site, once the visitor has interacted with the page; before any interaction Chrome may skip script-added entries and leave the site (the check's `goBack` bypasses that, so test it by hand in real Chrome). Back with no App open leaves the page normally.
5. **Roster vs layout mismatches:** a slot naming a Spot that doesn't exist, two slots claiming the same Spot, or more Apps than App Spots. Each raises one `[NOEL]` error naming the slot (so the check fails and Daniel fixes the roster), and the desk still renders everything it can.

Each is pinned by a test in the owning task below.

---

### Task 1: Desk switch and scene shell

**Model:** Claude Opus 5.5 · xhigh / Antigravity Gemini 4 Neon · Extra

**Files:**
- Create: `core/desk3d/scene.js`, `core/desk3d/room.js`, `core/desk3d/desk3d.js`
- Modify: `core/boot.js`, `core/aurora.js` (return a handle), `index.html`, `core/shell.css`, `tools/check.mjs`

**Interfaces:**
- Produces `NOEL.desk3d.createScene(canvas: HTMLCanvasElement): Scene` in `scene.js`, where `Scene` is
  `{ renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, onFrame(fn: (dt: number) => void): void, start(): void, stop(): void, running(): boolean, frames(): number }`.
  It throws if WebGL can't be created.
- Produces `NOEL.desk3d.buildRoom(scene: THREE.Scene): void` in `room.js`.
- Produces `NOEL.desk3d.mount(el: HTMLElement): boolean` in `desk3d.js`: returns `false` (after `console.warn`) when WebGL is unavailable, so boot can fall back.
- Produces `NOEL.desk3d._debug = { frames(): number, running(): boolean }` (extended by later tasks).
- Changes `NOEL.aurora.mount(canvas)` to return `{ pause(): void, resume(): void }` (no-op handle when WebGL is missing). The classic desk ignores the return value.

**Starting values** (tuned at the checkpoint):
- Desk slab: `2.4 × 0.06 × 1.2`, top at `y = 0.75`, centred at `x = 0`, front edge at `z = +0.6`.
- Seat: eye at `(0, 1.25, 1.05)`, looking at `(0, 0.70, -0.25)`, vertical FOV 50°.
- Head-follow: ±4° yaw and ±2° pitch from the pointer position, eased with `1 - Math.exp(-6 * dt)`; off under reduced motion.
- Back wall at `z = -1.1`, spanning `x ∈ [-2.4, 2.4]`, `y ∈ [0, 3]`, with a rectangular hole (the opening) `x ∈ [-1.7, 1.7]`, `y ∈ [0.95, 2.7]`; a windowsill ledge `3.5 × 0.04 × 0.18` along the bottom of the hole. Side walls and a floor close the room; everything outside the hole is opaque.
- Lighting: `HemisphereLight` (cool sky, dark ground, 0.5) plus one warm `PointLight` at the future lamp position `(-0.9, 1.25, 0.2)`.

- [ ] **Step 1: Add the failing check**

In `tools/check.mjs`, turn the runtime loop into a loop over desks × viewports: `const DESKS = [{ name: 'classic', query: '' }, { name: '3d', query: '?desk=3d' }];`, navigating to `INDEX_URL + desk.query`, naming screenshots `desk-<desk>-<viewport>.png` and failure locations `<desk> desk @ <viewport>`. Run the kernel self-test once per desk. Then, for the 3D desk only, after boot:

```js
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
if (!d3.has || !d3.canvas) fail(`3d desk @ ${vp.name}`, 'the 3D desk did not mount');
if (!d3.sky) fail(`3d desk @ ${vp.name}`, 'the Sky (aurora canvas) is not live behind the scene');
if (!d3.advancing) fail(`3d desk @ ${vp.name}`, 'the scene is not rendering frames');
if (d3.classicChrome) fail(`3d desk @ ${vp.name}`, 'classic desk chrome (top bar/dock) is showing on the 3D desk');
```

Also add a third pass for Review Focus 1: a page launched with WebGL disabled (`browser.newContext()` + `page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = function () { return null; }; })`) loading `?desk=3d` must boot, show `.topbar` (classic fallback), and log zero console errors.

If WebGL fails to start in headless CI Chromium, launch with `chromium.launch({ args: ['--enable-unsafe-swiftshader'] })`.

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL with `3d desk @ laptop: the 3D desk did not mount`.

- [ ] **Step 3: Implement `scene.js`**

`createScene` per the Interfaces: `antialias: true, alpha: true`, clear alpha 0, `outputColorSpace = THREE.SRGBColorSpace`, its own `requestAnimationFrame` loop that calls every `onFrame` fn then renders, and resizes renderer and camera from `innerWidth`/`innerHeight` on `resize`. Head-follow lives here (Seat values above), reading pointer position from a `pointermove` listener on `window`.

- [ ] **Step 4: Implement `room.js`**

`buildRoom` per the starting values. The wall's hole: a `THREE.Shape` for the wall with a `THREE.Path` hole, through `THREE.ShapeGeometry`. Every material is `MeshStandardMaterial` with a colour from `NOEL.desk3d.PLACEHOLDER` (defined in `desk3d.js`; load order in Step 6).

- [ ] **Step 5: Implement `desk3d.js` and the switch**

`desk3d.js` defines `NOEL.desk3d.PLACEHOLDER` (e.g. `{ desk: '#c8743a', wall: '#3a3f4a', sill: '#8a6a4a', floor: '#22252c', app: '#f08a3c', toy: '#3cb4a8', gadget: '#e8c547', label: '#2a2a33' }`) and `mount(el)`:
`el.innerHTML = '<canvas class="desk__sky" aria-hidden="true"></canvas><canvas class="desk3d__scene"></canvas>'`, mounts the aurora on the first canvas (keep its handle), tries `createScene` on the second (catch → `console.warn('[NOEL] WebGL unavailable; using the classic desk')`, clear `el`, return `false`), builds the room, starts, returns `true`.

`core/boot.js`: if `new URLSearchParams(location.search).get('desk') === '3d'` and `NOEL.desk3d.mount(el)` returns `true`, skip `NOEL.desk.mount(el)`; otherwise mount the classic desk. `core/shell.css`: `.desk3d__scene { position: absolute; inset: 0; width: 100%; height: 100%; display: block; z-index: 1; }`.

- [ ] **Step 6: Load the scripts**

In `index.html`, after `core/desk.js` and before `core/boot.js`: `core/desk3d/desk3d.js`, `core/desk3d/scene.js`, `core/desk3d/room.js` (later tasks append theirs after `room.js`). `desk3d.js` creates the `NOEL.desk3d` namespace and `PLACEHOLDER`; the others attach to it; `mount` only runs from boot, after all have loaded.

- [ ] **Step 7: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS on all passes (classic, 3D, no-WebGL).

- [ ] **Step 8: Commit**

```bash
git add core/desk3d core/boot.js core/aurora.js core/shell.css index.html tools/check.mjs
git commit -m "3D desk behind ?desk=3d: Seat camera, room, Sky through the opening"
```

- [ ] **Step 9: CHECKPOINT (a): the empty scene from the Seat**

Show Daniel `.check/desk-3d-laptop.png` and `.check/desk-3d-projector.png`, and tell him to open `index.html?desk=3d` himself and move the mouse. Ask: **"Is this framing right (desk proportions, how much Sky shows through the opening, how far the head turns) before I put anything on the desk?"** Apply his changes to the starting values, re-run the check, commit, and only then continue.

---

### Task 2: Blotter, embedded font and labels

**Model:** Claude Opus 5.5 · xhigh / Antigravity Gemini 4 Neon · Extra

**Files:**
- Create: `core/desk3d/blotter.js`, `core/desk3d/labels.js`
- Modify: `core/desk3d/desk3d.js` (mount builds the Blotter, waits for the font), `index.html`, `tools/check.mjs`

**Interfaces:**
- Produces `NOEL.desk3d.fontReady: Promise<void>` in `labels.js`: loads `NOEL_FONTS.caveat` through `new FontFace('Caveat', 'url(' + NOEL_FONTS.caveat + ')', { weight: '500' })`, adds it to `document.fonts`. Resolves even if loading fails (labels then use the fallback `cursive`), so the desk never hangs.
- Produces `NOEL.desk3d.makeLabel(text: string, opts?: { width?: number }): THREE.Mesh` in `labels.js`: a flat plane lying on the Blotter (`rotation.x = -Math.PI / 2`, `y = 0.751`), `width` in metres (default `0.22`), height from the text's aspect, drawn on a 2D canvas at 256 px per 0.1 m in Caveat with colour `PLACEHOLDER.label`, transparent background, material `MeshBasicMaterial({ transparent: true, opacity: 0.6 })` (pencil; inking comes in phase 4). `mesh.userData.label = text`.
- Produces `NOEL.desk3d.buildBlotter(scene: THREE.Scene): THREE.Mesh` in `blotter.js`: a blotter sheet `1.9 × 0.9` on the desk (`y = 0.7505`), with a canvas texture: a plain paper tone, a ruled margin, and a corner drawn in pencil (placeholder art; the style pass replaces it).
- Extends `_debug` with `labels(): string[]` (text of every label mesh in the scene).

- [ ] **Step 1: Add the failing check**

For the 3D desk: `await page.evaluate(() => NOEL.desk3d.fontReady)`, then assert `document.fonts.check('500 20px Caveat')` is true and that `_debug.labels()` includes `'test label'` (see Step 4).

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL (`fontReady` undefined).

- [ ] **Step 3: Implement `labels.js` and `blotter.js`** per the Interfaces.

- [ ] **Step 4: Place one temporary label for the checkpoint**

In `mount`, after `fontReady`, build the Blotter and place one temporary label reading `test label` at the desk centre. (Task 3 replaces it with real labels and deletes this line.)

- [ ] **Step 5: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add core/desk3d index.html tools/check.mjs
git commit -m "Blotter and handwritten labels in the embedded Caveat font"
```

- [ ] **Step 7: CHECKPOINT (b): Blotter and labels**

Show Daniel `.check/desk-3d-laptop.png` and `.check/desk-3d-projector.png`. Ask: **"Is the handwritten label readable from the Seat, and on the projector size, before I write one beside every Object?"** Adjust size, weight or opacity as he says, re-run, commit.

---

### Task 3: Layout table and placeholder Objects

**Model:** Claude Opus 5.5 · xhigh / Antigravity Gemini 4 Neon · Extra

**Files:**
- Create: `core/desk3d/layout.js`, `core/desk3d/objects.js`
- Modify: `core/desk3d/desk3d.js`, `index.html`, `tools/check.mjs`

**Interfaces:**
- Produces `NOEL.desk3d.SPOTS` in `layout.js`: an object keyed by Spot name, each `{ x: number, z: number, rotY: number, size: 'app' | 'small' | 'side', footprint: [width: number, depth: number] }`. Names: `app1`…`app8`, `toy1`…`toy6`, `sideLeft`, `sideRight`. Hand-placed: uneven spacing, `rotY` within ±0.25 rad, clusters, tall-at-back. Footprints vary within a size (Apps roughly `0.20–0.34` wide; small `0.10–0.18`; side `0.40–0.55`).
- Produces `NOEL.desk3d.assignSpots(slots: Slot[]): Array<{ slot: Slot, spot: string }>` in `layout.js`, a pure function:
  - a slot with a valid, unclaimed `spot` gets it;
  - a slot with an unknown `spot`, or one already claimed, raises `[NOEL] slot "<id>" ...` and is auto-assigned;
  - auto-assignment: `kind: 'app'` → first free `app*` Spot; `toy`/`gadget` → first free `toy*`, then `side*`;
  - no free Spot left → `[NOEL] slot "<id>" has no free Spot` and the slot is left out.
  - errors go through `console.error` looked up at call time (the check temporarily replaces it to count them).
- Produces `NOEL.desk3d.buildObjects(scene: THREE.Scene, assignments): ObjectsApi` in `objects.js`, where `ObjectsApi = { meshes: THREE.Object3D[], byId(id: string): THREE.Object3D | null }`. Each Object is a `RoundedBoxGeometry` placeholder sized to its Spot's footprint, height `0.08–0.22` (taller toward the back), colour `PLACEHOLDER[slot.kind]`, `userData.slotId = slot.id`, with its label (`makeLabel(slot.title)`) in front of it (`z + depth / 2 + 0.05`, same `rotY`).
- Extends `_debug` with `objects(): Array<{ id: string, spot: string, kind: string }>` and `screenPoint(id: string): { x: number, y: number } | null` (the Object's centre projected to CSS pixels).

- [ ] **Step 1: Add the failing check**

For the 3D desk (Review Focus 5):

```js
const lay = await page.evaluate(() => {
  const ids = NOEL.slots().map((s) => s.id);
  const objs = NOEL.desk3d._debug.objects();
  const errs = [];
  const orig = console.error;
  console.error = (m) => errs.push(String(m));
  const fake = (o) => Object.assign({ title: o.id, owner: 'core', kind: 'app' }, o);
  const a = NOEL.desk3d.assignSpots([fake({ id: 'a', spot: 'app3' }), fake({ id: 'b', spot: 'app3' }), fake({ id: 'c', spot: 'nowhere' })]);
  const many = NOEL.desk3d.assignSpots(Array.from({ length: 9 }, (_, i) => fake({ id: 'm' + i })));
  console.error = orig;
  return {
    missing: ids.filter((id) => !objs.some((o) => o.id === id)),
    a: a.map((x) => x.slot.id + ':' + x.spot),
    manyCount: many.length,
    errs,
  };
});
if (lay.missing.length) fail(`3d desk @ ${vp.name}`, `roster entries with no Object: ${lay.missing.join(', ')}`);
if (lay.a[0] !== 'a:app3') fail('layout', `a slot with a free named Spot should get it (got ${lay.a[0]})`);
if (lay.a.length !== 3 || lay.a[1].endsWith(':app3')) fail('layout', 'a duplicate Spot claim should be auto-assigned elsewhere');
if (lay.manyCount !== 8) fail('layout', `9 Apps should fill the 8 App Spots and leave one out (got ${lay.manyCount})`);
if (lay.errs.filter((e) => e.startsWith('[NOEL]')).length !== 3) fail('layout', `expected 3 [NOEL] errors (duplicate, unknown, overflow), got ${lay.errs.length}`);
```

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL (`assignSpots` undefined).

- [ ] **Step 3: Implement `layout.js`** (table and `assignSpots`) per the Interfaces.

- [ ] **Step 4: Implement `objects.js`**; in `mount`, after the font and Blotter, call `buildObjects(scene, assignSpots(NOEL.slots()))` and remove Task 2's temporary label. Wire `_debug.objects` and `_debug.screenPoint`.

- [ ] **Step 5: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add core/desk3d index.html tools/check.mjs
git commit -m "Hand-placed Spots and a placeholder Object per roster entry"
```

- [ ] **Step 7: CHECKPOINT (c): the layout**

Temporarily (do not commit) add dev slots to fill every Spot: 8 Apps, 4 Toys, 2 Gadgets, 1 big Toy in `sideLeft`. Screenshot laptop and projector. Show Daniel. Ask: **"Does the layout feel hand-placed and lived-in, not like a grid, and does anything hide anything else from the Seat?"** Apply his moves to `SPOTS`, remove the dev slots, re-run, commit.

---

### Task 4: Pick up, full-screen host and Put down

**Model:** Claude Opus 5.5 · high / Antigravity Gemini 4 Neon · High

**Files:**
- Create: `core/fullscreen.js`, `core/desk3d/picking.js`
- Modify: `core/noel.js` (use the active host), `core/boot.js`, `core/desk3d/desk3d.js`, `core/shell.css`, `index.html`, `tools/check.mjs`

**Interfaces:**
- Produces `NOEL.fullscreen` in `core/fullscreen.js`, the same shape as `NOEL.windows`:
  `{ init(el: HTMLElement): void, create(opts: { id, title, onClose }): { el, body, setTitle(t: string), focus(), close() }, isPhone(): boolean }`.
  - `create` shows a full-viewport `.stage` (z-index above the scene) fading in from opacity 0 over 240 ms (`--ease-out`), with `body` filling it. One at a time: `create` while one is open closes the old one first.
  - `setTitle(t)` sets `document.title` to `t + " · Santa's Workplace"`; closing restores the original title.
  - **Put down control** inside `.stage`: a `button.putdown` top-left reading `← Put down` with `<kbd>Esc</kbd>`; after 3000 ms it gets class `is-compact` (arrow only, opacity 0.35), brightening to 1 when the pointer is within 160 px of it. Under `(pointer: coarse)` it never compacts. Clicking it closes.
  - **Escape** (on `document`, ignored if `e.defaultPrevented`) closes.
  - **Back:** `create` calls `history.pushState({ noelApp: id }, '', '#app=' + id)`; a `popstate` while open closes without touching history; any other close calls `history.back()` if `history.state && history.state.noelApp === id`.
- Changes `core/noel.js`: `open()` and `ctx.env.phone` use `NOEL.host` (set by boot: `NOEL.windows` for the classic desk, `NOEL.fullscreen` for the 3D desk) instead of `NOEL.windows` directly; `NOEL.host` defaults to `NOEL.windows`.
- Produces `NOEL.desk3d.enablePicking(sceneApi, objectsApi): void` in `picking.js`: raycasts on `pointermove` (at most once per frame) to set `cursor: pointer` over an Object, and on `click` calls `NOEL.open(userData.slotId)`.
- While an App is open, the desk stops drawing: `desk3d.js` listens to the `running` hook and calls `scene.stop()` / aurora `pause()` when anything is running, `start()` / `resume()` when nothing is.
- `core/boot.js`: the existing `#app` deep-link handler and its `replaceState` hooks apply to the classic desk only. On the 3D desk, a load with `#app=<id>` does `history.replaceState(null, '', location.pathname + location.search)` and then `NOEL.open(id)` (which pushes), so Back returns to the desk (Review Focus 4).

- [ ] **Step 1: Add the failing check**

For the 3D desk, using the first id in `NOEL.slots()` (today `polar-observatory`, which opens the "still in the workshop" card until its app merges):

```js
const id = await page.evaluate(() => NOEL.slots()[0].id);
const pt = await page.evaluate((i) => NOEL.desk3d._debug.screenPoint(i), id);
await page.mouse.click(pt.x, pt.y);
await sleep(400);
const opened = await page.evaluate((i) => ({
  running: NOEL.isRunning(i),
  stage: !!document.querySelector('.stage .putdown'),
  hash: location.hash,
  paused: !NOEL.desk3d._debug.running(),
}), id);
if (!opened.running || !opened.stage) fail(`3d desk @ ${vp.name}`, 'clicking an Object did not open it full screen with a Put down control');
if (opened.hash !== '#app=' + id) fail(`3d desk @ ${vp.name}`, `hash should be #app=${id} (got ${opened.hash})`);
if (!opened.paused) fail(`3d desk @ ${vp.name}`, 'the desk kept drawing while an App was open');
await page.keyboard.press('Escape');
await sleep(300);
if (await page.evaluate((i) => NOEL.isRunning(i), id)) fail(`3d desk @ ${vp.name}`, 'Escape did not put the App down');
await page.evaluate((i) => NOEL.open(i), id);
await page.goBack();
await sleep(300);
if (await page.evaluate((i) => NOEL.isRunning(i), id)) fail(`3d desk @ ${vp.name}`, 'Back did not put the App down');
if (!(await page.evaluate(() => NOEL.desk3d._debug.running()))) fail(`3d desk @ ${vp.name}`, 'the desk did not resume after Put down');
```

Plus Review Focus 3, in the kernel self-test on the 3D desk: a probe app that calls `ctx.on(document, 'keydown', (e) => { if (e.key === 'Escape') e.preventDefault(); }, true)`; pressing Escape must leave it running.

Plus Review Focus 4: load `INDEX_URL + '?desk=3d#app=' + id` in a fresh page; assert it is running; `page.goBack()`; assert it is no longer running and `location.search === '?desk=3d'`.

- [ ] **Step 2: Run the check to verify it fails**

Run: `npm run check`
Expected: FAIL (`screenPoint` click does nothing; no `.stage`).

- [ ] **Step 3: Implement `core/fullscreen.js`** per the Interfaces, with its CSS in `core/shell.css` (`.stage`, `.putdown`, `.putdown.is-compact`, `kbd` styling from tokens; no raw colours, matching the existing shell style).

- [ ] **Step 4: Switch hosts in `core/noel.js` and `core/boot.js`**; in `desk3d.js`, `NOEL.fullscreen.init(el)` and set `NOEL.host = NOEL.fullscreen` on a successful mount.

- [ ] **Step 5: Implement `picking.js`** and the stop/resume on the `running` hook.

- [ ] **Step 6: Run the check to verify it passes**

Run: `npm run check`
Expected: PASS, including every registered app opening and closing through the full-screen host with no leaks, on both desks.

- [ ] **Step 7: Commit**

```bash
git add core/fullscreen.js core/desk3d core/noel.js core/boot.js core/shell.css index.html tools/check.mjs
git commit -m "Pick up opens Apps full screen; Put down with the arrow, Escape or Back"
```

- [ ] **Step 8: CHECKPOINT (d): pick-up and put-down walkthrough**

Screenshot: the desk; an App open with the full Put down label; the same App 4 s later with the compact arrow. Tell Daniel to try it himself: click an Object, wait, press Escape; click again, use the browser's Back button. Ask: **"Does picking up and putting down feel clear, and is the Put down arrow findable without being in the way?"** Apply changes, re-run, commit.

---

### Task 5: Finish: deep links, both desks, docs

**Model:** Claude Sonnet 5.5 · high / Antigravity Gemini 4 Hydrogen · High

**Files:**
- Modify: `tools/check.mjs` (only if anything is still uncovered), `docs/desk-concept.md`, `AGENTS.md`

- [ ] **Step 1: Verify the whole check on a clean tree**

Run: `npm run check`
Expected: PASS on all three passes (classic, 3D, no-WebGL), screenshots `desk-classic-*.png` and `desk-3d-*.png` in `.check/`.

- [ ] **Step 2: Verify from disk by hand**

Open `index.html` by double-click: the classic desk, unchanged. Open `index.html?desk=3d` (paste the file URL with `?desk=3d` into the address bar): the 3D desk; click an Object, Put down, Back. No console errors in DevTools.

- [ ] **Step 3: Tell teammates how to see it**

In `docs/desk-concept.md`, under its "not built yet" banner, add one line: "Phase 1 preview: open `index.html?desk=3d`. Apps open full screen there; nothing changes for app code." Add the same line under AGENTS.md's banner.

- [ ] **Step 4: Commit and open the PR**

```bash
git add docs/desk-concept.md AGENTS.md
git commit -m "Point teammates at the ?desk=3d preview"
git push -u origin desk/phase-1
```

Open a PR titled "Desk phase 1: the desk stands", listing the four checkpoints and Daniel's answers. Once CI passes, Daniel merges.
