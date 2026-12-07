# Desk Phase 1.5: The Outside Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, show Daniel the named screenshots, ask the named question, and wait for his answer before the next step.

**Goal:** The window in the 3D desk's back wall shows the Polar Observatory's North Pole as seen from inside Santa's Cabin, replacing the PLACEHOLDER stamp, following `world.weather`, and degrading before the desk does.

**Architecture:** A new `NOEL.desk3d.mountOutside` module loads the observatory's `world3d.js` and `arctic-assets.js` in place and drives them from the desk's frame loop. The world's state-driven API (`world.render(s)` and `world.renderAurora(s)` return their own canvases) is composited onto a 2D canvas behind the transparent desk canvas, sized to the window and fed the Seat's head angles. Three small add-only options in `world3d.js` (an eye position, a crop, the cabin's pose) are the only change to Jeremy's code. The old `core/aurora.js` canvas is the fallback.

**Tech Stack:** Three.js (vendored global `THREE`), the observatory's `world3d.js`, plain classic-script JS, the Playwright check.

**Main agent:** Claude Code: Opus 5.5 · high. Antigravity: Gemini 4 Neon · High selected directly. Subagents use each task's "Model" line.

**Spec:** [docs/superpowers/specs/2026-12-05-desk-phase-1-5-outside-design.md](../specs/2026-12-05-desk-phase-1-5-outside-design.md) (parent: [2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) §3, §9, §11). **Depends on:** phase 1 (#19) and the observatory (#10), both on `origin/main`.

## Deviations from the spec, on purpose

The spec was written before the world's API was read. Two things change, both flagged in the PR:
- **`create()` takes no camera or canvas.** The world builds its own renderers and takes the camera as per-frame state (`s.r/u/f`, `s.S`, `s.W/H`). So the add-only options are per-frame `s.eye` and `s.crop`, plus `world.cabin` and `world.hideCabin()`; not `create()` options.
- **Ladder level 2 ("no wildlife, simpler water") becomes "the world's own `calm` flag, lowest resolution".** `calm: true` stops the wildlife walking; a second water shader is not built (YAGNI). Revisit only if the hand test says the desk drops below 60fps at level 2.

## Global Constraints

- Runs from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no `fetch`/XHR, no CDN, no network. No separate model, texture, font or audio files load at runtime.
- 60fps on an old school laptop and readable on a projector. The Outside degrades first; the desk stays at 60fps.
- Reduced motion: the Outside renders as a still.
- The desk uses only `POLAR_OBSERVATORY_WORLD3D` and `POLAR_OBSERVATORY_ARCTIC` and the `create()`/state options, nothing internal. The observatory app's behaviour with no new options set is unchanged.
- Edits to `apps/polar-observatory/world3d.js` are **add-only** and the PR says so (AGENTS.md: other people's apps are discouraged territory). Tell Jeremy.
- No raw colours in new code: read the observatory palette (`--obs-*` custom properties of `.app-polar-observatory`).
- Units are metres; the world is y up, north = −z, east = +x.
- Words are exactly CONTEXT.md's: **Outside**, **Sky**, **Cabin**.
- Branch `desk/phase-1-5` is cut from `origin/main` (Task 1, step 1). Do not build on `desk/phase-1`.

## Review Focus

1. **The observatory's scripts fail to load or the world fails to build** (404, blocked, a missing palette name): the window shows the old aurora with no stamp, one `console.warn`, never an error or a blank window. *(Task 2)*
2. **Resize** between 1366×768 and 1920×1080, and head turns to ±30°: the buffer stays inside the 0.8-megapixel budget and always covers the window's on-screen box. *(Tasks 3, 6)*
3. **Weather flipped quickly** (clear → blizzard → snow → clear in under a second): the Outside follows without a pop, allocates nothing per change, and settles on the last value. *(Task 5)*
4. **Opening the Polar Observatory App itself** from the desk (two worlds alive): no errors, the desk's Outside is paused, and it resumes on Put down. *(Task 6)*
5. **Reduced motion, and a `#app=<id>` deep link:** reduced motion draws one still (level 3) and redraws only on weather or resize; a deep link builds no world while an App covers the desk. *(Task 6)*

---

### Task 1: Add-only options in `world3d.js`

**Model:** Sonnet 5.5 · high (Antigravity: Hydrogen · High)

**Files:**
- Modify: `apps/polar-observatory/world3d.js` (`aim()` near line 2003, the `behind()` build step near line 1606, plus new `world.stats`)
- Test: `tools/check.mjs` (core-only section, i.e. skipped with `--app`; name the block `world3d add-only options`)

**Interfaces:**
- Produces, all optional and ignored when absent:
  - state field `s.eye: [x, y, z]`: the camera position in world coordinates (default `[0, 0, 0]`).
  - state field `s.crop: { fullW: number, fullH: number, x: number, y: number }` (CSS px): render only the `s.W × s.H` rectangle at `(x, y)` of a notional `fullW × fullH` image whose focal length is `s.S`; overrides `s.insetB`.
  - `world.cabin: { az: number, toWorld(local: [x, y, z]): [x, y, z] }`, set by the `behind()` step. `az` is the azimuth in degrees the cabin's door side faces; `local` is in the cabin's own frame (+x out through the door, y up).
  - `world.hideCabin(hidden: boolean): void`, toggles the visibility of the timber A-frame group built in `behind()`.
  - `world.stats(): { calls: number, triangles: number }` from the last `world.render()`.

- [ ] **Step 1: Switch to a clean branch** with `git switch -c desk/phase-1-5 origin/main`. The uncommitted docs from the planning session (CONTEXT.md, both specs, this plan) carry over; commit them first: `git add CONTEXT.md docs && git commit -m "Docs: phase 1.5 (the Outside) design and plan"`.

- [ ] **Step 2: Write the failing test.** In `tools/check.mjs`, in the core-only block, load a classic-desk page, inject `apps/polar-observatory/arctic-assets.js` then `world3d.js` with `page.addScriptTag`, build the palette from a `div.app-polar-observatory` (the same name list as `app.js` lines 401–405; values via `getComputedStyle`), create the world, call `world.step()` until `world.ready || world.failed`, and assert:
  - `world.failed === false` and `world.ready === true`
  - `world.cabin.az` is finite and `world.cabin.toWorld([3.2, 2.45, -2.15])` is three finite numbers
  - a legacy `world.render(s)` (no `eye`, no `crop`; `W: 300, H: 120, dpr: 1, quality: 1`, basis facing north: `r:[1,0,0] u:[0,0,1] f:[0,1,0]`, `S: 1000`, `aurora: 1, storm: 0, haze: 0, t: 1`, `curtains: []`) returns a canvas of exactly 300×120
  - the same call with `eye: world.cabin.toWorld([3.2, 2.45, -2.15])` and `crop: { fullW: 1280, fullH: 720, x: 400, y: 200 }` returns a canvas of exactly 300×120 and does not throw, also after `world.hideCabin(true)`
  - `world.stats().calls > 0`
  Report failures with `fail('world3d add-only options', …)`.

- [ ] **Step 3: Run it to see it fail.** Run: `npm run check`. Expected: `✗ world3d add-only options: …` (`world.cabin` is undefined); everything else as before.

- [ ] **Step 4: Implement the five additions** in `world3d.js`, each guarded so absent options behave exactly as today.
  - In `aim(s, rnd, maxDpr)`: `camera.position.fromArray(s.eye || [0,0,0])`; when `s.crop` is set, use `camera.fov = 2 * atan((fullH / 2) / s.S) / D2R`, `camera.aspect = fullW / fullH`, `camera.setViewOffset(fullW, fullH, x, y, s.W, s.H)` in place of the `insetB` branch.
  - In `behind()`: keep the cabin group, call `cabin.updateMatrixWorld(true)` after it is placed, and set `world.cabin` using `cabin.localToWorld` and `faceAz`'s azimuth `(CABIN_AZ + 180) % 360`.
  - `world.hideCabin` sets that group's `visible`. It is needed because the pane frames are solid boxes that block a camera inside.
  - `world.stats` reads `renderer.info.render.calls` and `.triangles`.

- [ ] **Step 5: Run to verify it passes.** Run: `npm run check` then `npm run check -- --app polar-observatory`. Expected: both end with `PASS`; the observatory's own screenshots in `.check/` look as before.

- [ ] **Step 6: Commit.** `git add apps/polar-observatory/world3d.js tools/check.mjs && git commit -m "Polar Observatory: add-only eye, crop and cabin options for the desk's Outside"`

---

### Task 2: The Outside module: load, palette, fallback, stamp removed

**Model:** Sonnet 5.5 · high (Antigravity: Hydrogen · High)

**Files:**
- Create: `core/desk3d/outside.js`
- Modify: `core/desk3d/desk3d.js` (mount, `fitSkyToWindow`, `pauseWhileOpen`, `PLACEHOLDER`), `core/desk3d/room.js` (delete `skyStamp()` and `ROOM.stamp`), `core/shell.css` (`.desk__outside`), `index.html` (script tag after `picking.js`)
- Test: `tools/check.mjs` (3d branch, after the `fontReady` check near line 350)

**Interfaces:**
- Produces:
  - `NOEL.desk3d.mountOutside(el: HTMLElement, scene: Scene, sky: AuroraHandle): OutsideHandle`
  - `OutsideHandle = { frame(rect: {left, top, width, height}, dt: number): void, pause(): void, resume(): void, dispose(): void, debug(): OutsideDebug }`
  - `OutsideDebug = { state: 'loading' | 'live' | 'fallback' | 'disposed', reason: string | null, level: 0|1|2|3, running: boolean, size: [number, number], azimuth: number, altitude: number, aurora: number, storm: number, haze: number, calls: number, triangles: number, stars: number, flakes: number }` (fields not yet meaningful are `0`)
  - `NOEL.desk3d._debug.outside(): OutsideDebug | null`
- `frame` is called every frame by the scene (it replaces nothing; it is called next to `sky.frame(rect)`).

- [ ] **Step 1: Write the failing tests** in the 3d branch of `tools/check.mjs`:
  - `NOEL.desk3d.PLACEHOLDER.stampFill` and `.stampEdge` are `undefined` (the stamp's colours are gone).
  - `NOEL.desk3d._debug.outside()` is non-null, and `waitForFunction(() => ['live','fallback'].includes(NOEL.desk3d._debug.outside().state), null, { timeout: 90000 })` resolves; the state is `live` and `reason` is `null`.
  - A new pass (copy the no-WebGL pass's shape near line 705, name it `Outside fallback`): `page.route('**/apps/polar-observatory/world3d.js', r => r.abort())`, load `?desk=3d`, expect state `fallback`, a `console.warn` starting `[NOEL] Outside unavailable`, no console errors, and `document.querySelector('.desk__sky').classList.contains('is-live')`.

- [ ] **Step 2: Run to see them fail.** Run: `npm run check`. Expected: failures naming `stampFill` and `outside()` (`NOEL.desk3d._debug.outside is not a function`).

- [ ] **Step 3: Implement.** In `outside.js`:
  - `mountOutside` appends script tags for `apps/polar-observatory/arctic-assets.js` then `world3d.js` (skip any whose global already exists), builds the palette `C` (name → `[r,g,b]` 0–255) from a hidden `div.app-polar-observatory` using the same name list as `app.js` lines 401–405 (comment: keep in step), and creates the world with `create(THREE, { colours: C, font: <the `--font-display` value from `getComputedStyle(document.documentElement)`, else 'serif'>, layout: {} })` once both globals exist.
  - A missing name or `world.failed` goes to `fallback`.
  - `frame()` steps the build with `world.step()` for about 10 ms per frame until `world.ready`; with `world.software` it builds everything at once.
  - Any failure sets `fallback`, calls `console.warn('[NOEL] Outside unavailable; using the aurora', reason)`, and leaves `sky` running.
  - `frame()` draws nothing yet; `live` is set when `world.ready`.
  - In `desk3d.js`: `mount()` adds `<canvas class="desk__outside" aria-hidden="true"></canvas>` after `.desk__sky`, calls `mountOutside(el, scene, sky)` after the Sky mounts, and `fitSkyToWindow` also calls `outside.frame(rect, dt)`; `pauseWhileOpen` calls `outside.pause()` / `outside.resume()`; delete the two `stamp*` entries; export `_debug.outside`.
  - `shell.css`: `.desk__outside { position: absolute; pointer-events: none; opacity: 0; transition: opacity 1.2s var(--ease-out); }` and `.desk__outside.is-live { opacity: 1; }`.

- [ ] **Step 4: Run to verify.** Run: `npm run check`. Expected: `PASS`; the 3d screenshots now show a bare window (Sky only), no PLACEHOLDER stamp.

- [ ] **Step 5: Commit.** `git add core index.html tools/check.mjs && git commit -m "Desk 3D: Outside module loads the observatory world; stamp removed; falls back to the aurora"`

---

### Task 3: Draw the Outside in the window

**Model:** Sonnet 5.5 · high (Antigravity: Hydrogen · High)

**Files:**
- Create: `core/desk3d/outside-math.js`, `core/desk3d/outside-sky.js`
- Modify: `core/desk3d/outside.js`, `core/desk3d/desk3d.js` (shared `windowRect`), `index.html` (script tags for the two new files, before `outside.js`)
- Test: `tools/check.mjs`

**Interfaces:**
- Consumes: Task 1's `s.eye`, `s.crop`, `world.cabin`, `world.hideCabin`, `world.stats`; Task 2's handle and `OutsideDebug`.
- Produces:
  - `NOEL.desk3d.windowRect(camera: THREE.Camera, out: Rect): Rect`, the window's on-screen bounding box in CSS px, allocation-free (extracted from `fitSkyToWindow`, which now calls it).
  - `NOEL.desk3d.outsideMath.basisOf(azDeg: number, altDeg: number): { r: number[3], u: number[3], f: number[3] }` (east-north-up, `f` forward, `r` right, `u = r × f`).
  - `NOEL.desk3d.outsideMath.projectDir(dir: number[3], basis, S: number, cx: number, cy: number): [number, number] | null` (`null` when behind the camera).
  - `NOEL.desk3d.outsideSky.draw(g: CanvasRenderingContext2D, view, aim, t: number): void` where `view = { w, h, cropX, cropY, fullW, fullH, S }`; this task draws only a vertical night gradient from the palette's `sky` to `sky-horizon`.
  - `NOEL.desk3d._debug.windowRect(): Rect`.
- Constants (one table, top of `outside.js`): `OUTSIDE = { eyeLocal: [3.2, 2.45, -2.15], azOffset: 0, altOffset: 6, margin: 1.3, maxMegapixels: 0.8 }`.

- [ ] **Step 1: Write the failing tests** in `tools/check.mjs`:
  - **Math** (core-only): `basisOf(0, 0).f` ≈ `[0,1,0]`; `basisOf(90, 0).f` ≈ `[1,0,0]`; `basisOf(0, 90).f` ≈ `[0,0,1]`; `projectDir(basisOf(40,10).f, basisOf(40,10), 800, 400, 300)` ≈ `[400, 300]`; a direction opposite `f` returns `null`.
  - **Drawn** (3d branch, after `live`): `.desk__outside` has class `is-live`; its bounding box contains `_debug.windowRect()`; `_debug.outside().size` has area ≤ 800 000 at both viewports; reading the canvas centre 40×40 px with `getImageData` gives a luminance standard deviation > 3 (it is not flat).
  - **Head** (3d branch, at rest then `page.mouse.move(vp.width - 2, vp.height / 2)` and a 1 s wait): `_debug.outside().azimuth` has grown by between 15 and 35 degrees (turning right looks to a higher azimuth).

- [ ] **Step 2: Run to see them fail.** Run: `npm run check`. Expected: failures on `outsideMath` and `is-live`.

- [ ] **Step 3: Implement the three pieces.**
  - **`outside-math.js`**: the two pure functions above.
  - **Aim**: in `frame`, the Outside direction comes from `scene.camera.rotation` against `scene.restCamera().rotation`: `az = world.cabin.az + OUTSIDE.azOffset − (yaw − restYaw)·180/π`, `alt = OUTSIDE.altOffset + (pitch − restPitch)·180/π`.
  - **Buffer and crop**: the buffer is fixed at `ceil(restRect × margin)` (from `scene.restCamera()` through `windowRect`), scaled down to fit `maxMegapixels`; the canvas is positioned over the window's centre by `transform: translate`. `S = (innerHeight / 2) / tan(scene.camera.fov / 2)`. Each frame call `world.hideCabin(true)` once, `renderAurora(s)` onto the 2D canvas with `globalCompositeOperation = 'lighter'`, then `render(s)` over it. The state `s` is `{ r, u, f, S, W, H, dpr: 1, quality: 1, t, aurora: 1, curtains: CURTAINS (the five full-circle constants copied from app.js lines 1349–1353, with a source comment), storm: 0, haze: 0, moonDir: [0,0,0], moonLit: 0, calm: false, eye: world.cabin.toWorld(OUTSIDE.eyeLocal), crop }`.
  - **Go-live**: when the first frame draws, add `is-live` and call `sky.pause()`.
  - **Debug**: fill the remaining `OutsideDebug` fields (`size`, `azimuth`, `altitude`, `calls`, `triangles` from `world.stats()`).

- [ ] **Step 4: Run to verify.** Run: `npm run check`. Expected: `PASS`. Open `.check/desk-3d-laptop.png`: the North Pole is in the window.

- [ ] **Step 5: Commit.** `git add core index.html tools/check.mjs && git commit -m "Desk 3D: draw the Outside in the window, following the head"`

---

### Task 4: Framing and look (checkpoint)

**Model:** Opus 5.5 · xhigh (Antigravity: Neon · Extra). A looks step: Daniel decides.

**Files:**
- Modify: `core/desk3d/outside.js` (the `OUTSIDE` table and a brightness setting), `core/desk3d/desk3d.js` (`_debug.tuneOutside`), `tools/check.mjs` (three framing screenshots)

**Interfaces:**
- Consumes: the `OUTSIDE` table (Task 3).
- Produces: `NOEL.desk3d._debug.tuneOutside(patch: Partial<typeof OUTSIDE>): void` (a live tuning knob; kept as a debug hook) and an `OUTSIDE.brightness: number` (default `1`) applied as `filter: brightness()` on `.desk__outside`.

- [ ] **Step 1: Add the knob and the screenshots.** Implement `tuneOutside` (it merges `patch` into `OUTSIDE` and forces a redraw) and `brightness`. In the check's 3d branch, after `live`, save `.check/outside-rest.png`, `.check/outside-left.png` and `.check/outside-right.png` (pointer at the left edge, centre, right edge; 1 s wait each).

- [ ] **Step 2: Explore four to six candidates** with `tuneOutside` in a headed run (`npx playwright test` is not used; open `index.html?desk=3d` and use the console): vary `azOffset` (the cabin faces `world.cabin.az`; try ±40° so the lantern, the bear's slope, the sea and the aurora each lead), `altOffset` (0–15°) and `eyeLocal` (the left pane at z = −2.15, the right at 2.15, 2.4–3.6 m back). Judge only in screenshots of the real desk. Aim: sea and aurora both visible in a window about 2.6:1, nothing cropped awkwardly at ±30° head turns, and no cabin timber or door glow in the way.

- [ ] **Step 3: CHECKPOINT.** Show Daniel the best two candidates' `outside-rest/left/right` screenshots (laptop and 1920×1080) and ask: "Is this the right view from the Cabin window (direction, sea against sky, crop)?" Wait for his answer; adjust until yes.

- [ ] **Step 4: Bake the chosen values** into `OUTSIDE` and set `brightness` (try 1.0–1.2 on the projector size; projectors crush dark colours). Run `npm run check`; expected `PASS`.

- [ ] **Step 5: Commit.** `git add core tools/check.mjs && git commit -m "Desk 3D: frame the Outside from the Cabin window"`

---

### Task 5: Stars, moon, weather (checkpoint)

**Model:** Opus 5.5 · high (Antigravity: Neon · High)

**Files:**
- Modify: `core/desk3d/outside-sky.js`, `core/desk3d/outside.js`, `tools/check.mjs` (weather screenshots)

**Interfaces:**
- Consumes: `outsideSky.draw(g, view, aim, t)` (Task 3), `outsideMath.projectDir`.
- Produces: `outsideSky.draw(g, view, aim, t, weather: { aurora: number, storm: number, haze: number })`, and `OutsideDebug.stars` / `.flakes` as the counts drawn this frame.
- Constants: `WEATHER = { clear: { aurora: 1.0, storm: 0, haze: 0 }, snow: { aurora: 0.6, storm: 0, haze: 1 }, blizzard: { aurora: 0.18, storm: 1, haze: 0.6 } }` (aurora from `core/aurora.js` `INTENSITY`; haze and storm from the observatory's `setWeather`); ease rate `1.5` per second.

- [ ] **Step 1: Write the failing tests** in the 3d branch:
  - `_debug.outside().stars` > 20 once live.
  - Set `world.weather` to `blizzard` (`NOEL.state.set`), wait 3 s: `aurora` within 0.03 of 0.18, `storm` > 0.95, `haze` within 0.05 of 0.6; back to `clear`, wait 3 s: `aurora` within 0.03 of 1, `storm` < 0.05.
  - Flip `clear → blizzard → snow → clear` in one `page.evaluate`, wait 3 s: ends at the `clear` values, and `world.stats().calls` is unchanged from before the flips (nothing allocated or added).

- [ ] **Step 2: Run to see them fail.** Run: `npm run check`. Expected: failures on `stars` and the weather values.

- [ ] **Step 3: Implement.**
  - **Stars**: 400 made-up stars with a fixed seed (a small integer hash RNG in `outside-sky.js`), directions in altitude −5° to 90°, brightness skewed toward faint, drawn each frame as 1–2 px `fillRect`s in the palette's `ivory`, with a slow per-star twinkle from `t`. They are sky-locked: projected with `projectDir`.
  - **Moon**: a disc with direction `world.cabin.az + 25°`, altitude 22°; pass the same direction as `moonDir` (ENU, via `basisOf(...).f`) with `moonLit: 0.6` into the world state; draw the disc in the palette's `moonlight`.
  - **Weather**: ease the current values toward `WEATHER[world.weather]` by `1 − exp(−1.5·dt)` each frame, feed them to the world state (`aurora`, `storm`, `haze`) and to `draw`.
  - **Snow layer, last and optional**: 90 flakes (×2.5 in `blizzard`, ×1 in `snow`, none in `clear`) falling at a speed scaled by the weather, drawn as 1 px squares on the 2D layer. Drop it if Task 6's budget fails.

- [ ] **Step 3b: Add weather screenshots** to the check: `.check/outside-clear.png`, `outside-snow.png`, `outside-blizzard.png` (3 s wait after each change).

- [ ] **Step 4: Run to verify.** Run: `npm run check`. Expected: `PASS`.

- [ ] **Step 5: CHECKPOINT.** Show Daniel the three weather screenshots and ask: "Do clear, snow and blizzard read clearly through the window?" Wait; adjust the `WEATHER` numbers or snow density if not.

- [ ] **Step 6: Commit.** `git add core tools/check.mjs && git commit -m "Desk 3D: made-up stars, moon and weather for the Outside"`

---

### Task 6: Degrade ladder, pause, dispose, budgets, docs

**Model:** Sonnet 5.5 · high (Antigravity: Hydrogen · High)

**Files:**
- Create: `core/desk3d/outside-ladder.js`
- Modify: `core/desk3d/outside.js`, `core/desk3d/desk3d.js` (`_debug.disposeOutside`, header comment), `core/desk3d/room.js` (header comment), `index.html` (script tag before `outside.js`), `tools/check.mjs`, `docs/superpowers/specs/2026-12-05-desk-phase-1-5-outside-design.md` (Status line)

**Interfaces:**
- Consumes: the handle, `OutsideDebug` (Tasks 2–3).
- Produces:
  - `NOEL.desk3d.createLadder(opts: { startLevel: 0|1|2|3 }): { sample(dt: number): number, spec(): { quality: number, every: number, calm: boolean }, level(): number }`. `sample(dt)` takes a frame's seconds and returns the current level; the Outside multiplies buffer size by `spec().quality`, draws every `every`-th frame (`0` = draw once, redraw only on weather or resize), and passes `calm`.
  - Constants: `LEVELS = [{quality:1,every:1,calm:false},{quality:0.6,every:2,calm:false},{quality:0.4,every:3,calm:true},{quality:0.4,every:0,calm:true}]`; steps down one level when the mean frame time over a 2 s window exceeds `20` ms; ignores frames over 100 ms; never steps up.
  - `NOEL.desk3d._debug.disposeOutside(): void`.

- [ ] **Step 1: Write the failing tests** in `tools/check.mjs`:
  - **Ladder** (core-only, pure): 130 frames of 0.025 s from `startLevel: 0` → level 1 after at least 2 s and not before; 200 frames of 0.010 s → stays 0; after dropping to 2, 300 frames of 0.005 s → still 2; frames of 0.5 s are ignored; `startLevel: 3` stays 3.
  - **Start level**: with `world.software` (the check's headless GPU) `_debug.outside().level` is `3`.
  - **Budgets** (3d branch, live): `size` area ≤ 800 000; `calls` and `triangles` ≤ the constants `OUTSIDE_BUDGET_CALLS` and `OUTSIDE_BUDGET_TRIANGLES` in the check (set in step 4 from the measured values × 1.25).
  - **Pause**: while an App is open (the existing pick-up walkthrough, near line 450), `_debug.outside().running === false`; after Put down `true`.
  - **Dispose**: `_debug.disposeOutside()` → `state === 'disposed'`, no `.desk__outside` canvas, no console errors, the desk still advances frames, and calling it twice is harmless.
  - **Reduced motion**: a page opened with Playwright's `reducedMotion: 'reduce'` context option reports level `3`; setting `world.weather` still changes `aurora` (a redraw happens).
  - **Deep link**: loading `?desk=3d#app=<first registered app>` leaves `_debug.outside().state` at `loading` while the App is open (the scene is stopped, so no frame steps the world build), then reaches `live` after Put down.

- [ ] **Step 2: Run to see them fail.** Run: `npm run check`. Expected: failures on `createLadder`, `level`, and `disposeOutside`.

- [ ] **Step 3: Implement.**
  - **Ladder**: `outside-ladder.js` as specified.
  - **Start level**: `3` when `world.software` or `matchMedia('(prefers-reduced-motion: reduce)').matches`, else `0`; the Outside samples the ladder with the scene's `dt`.
  - **Frozen level**: level 3 draws once and again only when the weather target changes or on resize.
  - **Pause**: `pause()` sets `running = false` and clears the ladder window; `resume()` sets it back.
  - **Dispose**: `dispose()` calls `world.dispose()`, removes the canvas, and sets `state = 'disposed'`; make `disposeOutside` call it and be idempotent.
  - **Docs**: update the header comments in `desk3d.js` and `room.js` ("the Sky canvas" → the Outside), and set the phase 1.5 doc's Status to `built`.

- [ ] **Step 4: Measure and pin the budgets.** Run `npm run check` once; read the logged `calls` and `triangles` at level 3; set `OUTSIDE_BUDGET_CALLS` and `OUTSIDE_BUDGET_TRIANGLES` to those values × 1.25 (rounded up) with a comment giving the measured numbers and the date. If `calls` or `triangles` blow past what the desk's own budget allows (ask Daniel), drop the snow layer first.

- [ ] **Step 5: Run to verify.** Run: `npm run check` and `npm run check -- --app polar-observatory`. Expected: both `PASS`. The second also confirms the observatory app itself is unchanged and that opening it from the 3D desk raises no errors (Review Focus 4).

- [ ] **Step 6: HAND TEST, ask Daniel to do it.** On a school laptop and on the projector: the desk holds 60fps with the Outside live (level 0 or 1); head turns to both edges look right; weather changes; open the Polar Observatory App from the desk, then Put down (watch for stutter and memory with two worlds alive; if it is bad, the fallback is to dispose the Outside while that App is open and rebuild on Put down). Record the result in the PR.

- [ ] **Step 7: Commit and open the PR.** `git add core index.html tools docs && git commit -m "Desk 3D: Outside degrade ladder, pause, dispose and budgets"`. The PR description must say: it touches `apps/polar-observatory/world3d.js` add-only (list the five additions and that Jeremy has been told); the two deviations above; the hand-test result; and that `core/aurora.js` stays as the fallback and for the classic desk.
