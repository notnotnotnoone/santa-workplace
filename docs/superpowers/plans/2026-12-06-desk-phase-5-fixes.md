# Desk phase 5 fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jeremy's four fixes on the 3D desk: a sharp view out the window, a yellow glow around everything you can pick up, a snow globe you can pick up and shake, and Minecraft-style eating and drinking (with crumbs) for the cookies, the milk and the coffee.

**Architecture:** Branch `desk/phase-5-fixes` from `desk/phase-5` (phases 3, 4 and 5 merged). The window fix is in `outside.js` / `outside-ladder.js`. The glow is a screen-space pass after the desk's render (mask, blur, composite) in a new `glow.js`. The globe, cookies, milk and mug stay Decorations (no slotId, so the check's "Decorations never pick" rule holds); `picking.js` routes a hit on an interactive piece (by `userData.decoration`) to a small registry, `NOEL.desk3d.pieces`. The globe is lifted by Inspect (a new `inspect.openPiece`), tapped to shake. The snacks are animated in the desk scene itself by a new `treats.js`.

**Tech Stack:** Classic scripts, Three.js 0.187 (vendor/three), ZzFX parameter lists (vendor/zzfx), no build step.

**Spec:** Jeremy's request in chat on 2026-12-06 (he opted out of the design questions: "ok fix it"). The calls made for him, told to him in chat: the glow is always on, breathing softly, brighter under the pointer; the globe lifts like the boombox and shakes on a tap while held; one cookie per click, a third of a drink per click; an empty plate, glass or mug refills itself a few seconds later; a small burp after each cookie.

## Global Constraints

- Must run from a double-clicked `index.html`: no import/export, no fetch, no network. New files are classic scripts with an IIFE, `'use strict'`, attaching to `NOEL.desk3d`, and a `<script>` tag in `index.html` in load order.
- Every colour comes from `core/desk3d/style.js`'s palette (new names: `glow: '#ffd23f'`, `crumb: '#b07a45'`). No raw colours anywhere else.
- No new AudioContext; desk sounds are ZzFX parameter lists in `sound.js`'s `SFX`, played with `NOEL.desk3d.sound.play`.
- Reduced motion: no breathing glow, no shake jiggle, no flying snacks (the drink or cookie still goes down / disappears, with its sound), no swirling snow.
- Decorations never get a `userData.slotId` (the check fails if they do).
- 60 fps on an old laptop: the glow's blur runs at a quarter of the drawing buffer; crumbs are one InstancedMesh (max 160); nothing allocates per frame.
- No browser tests (`npm run check`, `?desk=3d`, Playwright) while building. Node harness tests in the scratchpad only. One `npm run check` at the very end, after Jeremy says OK.
- Header comment style: every file starts with a comment that says what it is and how it works, in the desk's plain prose; new constants are in a top table with a comment per value, like the existing files.

## Review Focus

- An App opening (search, keyboard, deep link) while a snack is at Santa's mouth: the desk stops drawing; when it is put down the snack must finish its move, not jump or stick. Test: treats sequence is driven only by `dt` from `scene.onFrame` (pausing the frames pauses it; resuming carries on).
- Clicking another piece or Object while a snack is in the air: ignored (one at a time), never a second sequence. Test: `treats.use` returns false while busy.
- A glass or mug clicked while empty (or while refilling): nothing happens (`use` returns false); it refills on its own after `TREATS.refill` seconds on the desk. Test: level never goes below 0 or above 1, and `use` on an empty glass returns false.
- Window resized, or moved to a screen with another devicePixelRatio: the Outside's buffer key includes the DPR, so it resizes. Test: `sizeBuffer` key contains `devicePixelRatio`.
- A slow moment (loading, another app busy) steps the window down; it must come back to sharp once frames are fast again, but not flicker. Test: ladder recovery after `RECOVER` s of fast frames, doubling each time, at most `MAX_UPS` times, never above its start level.

---

### Task 1: A sharp view out the window

**Files:**
- Modify: `core/desk3d/outside.js` (OUTSIDE table, `sizeBuffer`, the still's sharpness, a warm-up grace before the ladder samples)
- Modify: `core/desk3d/outside-ladder.js` (step back up)
- Modify: `tools/check.mjs` (ladder test and the buffer bound)
- Test: scratchpad node harness `ladder.test.js`

**Interfaces:**
- Produces: `NOEL.desk3d.createLadder(opts)` unchanged in shape; it now also steps back up.

- [ ] **Step 1: Write the failing test** (node harness loading `outside-ladder.js`):
  - 130 frames of 25 ms from 0 → level 1, first change at ≥ 2 s (unchanged).
  - Drop to 2 with 25 ms frames, then 300 frames of 5 ms → still 2 (unchanged: 1.5 s is under RECOVER).
  - Drop to 1, then 6 s of 16.7 ms frames → back to 0.
  - Second recovery needs 10 s: drop to 1, recover (6 s), drop again (2.5 s of 25 ms), then 6 s of 16.7 ms → still 1; 5 more s → 0.
  - After `MAX_UPS` (3) recoveries it stays down.
  - Started at 3: 300 frames of 5 ms → still 3.
- [ ] **Step 2: Run it; expect the recovery cases to fail.** `node <scratchpad>/ladder.test.js`
- [ ] **Step 3: Implement** in `outside-ladder.js`: constants `FAST = 0.0175` (s, a mean under this is a fast window), `RECOVER = 5` (s of fast frames before stepping up, doubled after each step up), `MAX_UPS = 3`. `floor = startLevel` (never above it). A step down clears the up-accumulator and vice versa. Level 1's quality goes from 0.6 to 0.75. Update the header comment ("it climbs back once frames are fast again, slower each time, at most three times, so it cannot flicker").
- [ ] **Step 4: Run it; expect PASS.**
- [ ] **Step 5: outside.js.** `OUTSIDE.maxMegapixels: 1.6`; new `OUTSIDE.maxDpr: 2`; `size.k = Math.min(Math.min(devicePixelRatio || 1, OUTSIDE.maxDpr), Math.sqrt(OUTSIDE.maxMegapixels * 1e6 / (bw * bh))) * quality` (k already means buffer pixels per CSS pixel, so `crop` and `s.S` follow); the size key gains `'@' + devicePixelRatio`. `sharpStill = reduceMotion.matches || !world.software`. New `OUTSIDE.grace: 3` (s): after going live and after every resume the ladder isn't sampled for this long (shader compiles and model loads are not the Outside's fault). Update the header and the comments on the changed lines.
- [ ] **Step 6: check.mjs.** Ladder comment says it climbs back; add the recovery assertions from Step 1 (6 s of 16.7 ms frames from level 1 → 0; started at 3 stays 3; level 1 spec quality 0.75 is not asserted). The buffer bound `800000` becomes `1600000` with the message's range.
- [ ] **Step 7: `node --check` both files; commit** `Desk 3D: a sharp view out the window (full pixel density, and the ladder climbs back)`.

### Task 2: The yellow glow

**Files:**
- Modify: `core/desk3d/style.js` (palette `glow`)
- Modify: `core/desk3d/scene.js` (`onAfterRender(fn)`: functions run after `renderer.render` each frame, with `dt`)
- Create: `core/desk3d/glow.js`
- Modify: `core/desk3d/picking.js` (hover holds the glow; pieces)
- Modify: `core/desk3d/desk3d.js` (wiring), `index.html` (script tag after `picking.js`)
- Test: scratchpad node harness `glow.test.js` (the pure strength logic)

**Interfaces:**
- Produces `NOEL.desk3d.glow`:
  - `enable(sceneApi)`: builds the passes, registers `onAfterRender`.
  - `add(key, root)`: every mesh under `root` joins layer `GLOW.layer` (5) and gets the entry's strength in the mask; idempotent per key.
  - `hover(key, on)`, `quiet(key, on)` (quiet: no glow, e.g. while a snack is at the mouth), `state(key)` → `{ strength, hover, quiet }` or null.
  - `level(entry, t, reduced)` pure: `quiet` → 0; else hover → `GLOW.hover` (1); else `GLOW.rest` (0.5) ± `GLOW.breathe` (0.15) × sin(2π t / `GLOW.period` (2.4 s)), no breathing when reduced; eased toward its goal with time constant `GLOW.ease` (0.12 s).
  - Keys: an Object's slot id; a piece's `'piece:' + name`.
- An entry glows only while its root is in the desk's scene (`root.parent === scene` or an ancestor is): Inspect and the pick-up float take it away, so no glow follows them. The glow fades in after `NOEL.desk3d.opening.onDone`.

- [ ] **Step 1: Failing test:** `level` for hover (→1 after 1 s), quiet (→0), rest stays within 0.35..0.65 over 5 s, reduced rest is exactly 0.5.
- [ ] **Step 2: Run; FAIL.**
- [ ] **Step 3: Implement glow.js.** The pass, after the desk's render each frame (skipped when no entry is above 0.01):
  1. Mask: `camera.layers.set(GLOW.layer)`, `scene.overrideMaterial = mask` (a ShaderMaterial writing `vec4(strength, 0, 0, 1)`; each glowing mesh's `onBeforeRender` sets `mask.uniforms.strength` and `mask.uniformsNeedUpdate = true`, chaining any existing `onBeforeRender`), into a half-size RGBA8 target cleared to 0; then restore the camera's layers, `overrideMaterial`, the render target and the clear colour/alpha.
  2. Blur: two 9-tap Gaussian passes (horizontal, vertical) into quarter-size targets, `GLOW.spread` (1.6) texels per tap.
  3. Composite: a full-screen triangle, `autoClear` off, `alpha = clamp(blur.r * GLOW.gain (2.2), 0, 1) * (1 - mask.a)`; colour `palette.glow` (linear, `#include <colorspace_fragment>`), blending custom: colour ONE, ONE (additive light), alpha ONE, ONE_MINUS_SRC_ALPHA (so it shows over the see-through window).
  Targets are resized when the drawing buffer size changes (read once per frame into a reused Vector2). `dispose` isn't needed (the desk lives as long as the page).
- [ ] **Step 4: Run; PASS. `node --check`.**
- [ ] **Step 5: Wire it.** `scene.js` `onAfterRender`. `desk3d.js`: `glow.enable(scene)` after `createScene`; after the Objects: `objects.meshes.forEach(m => glow.add(m.userData.slotId, m))`. `picking.js`: `setHover` also calls `glow.hover(id, on)`. Pieces come in Task 3.
- [ ] **Step 6: Commit** `Desk 3D: a soft yellow glow round everything you can pick up`.

### Task 3: Pieces you can use (the glue)

**Files:**
- Modify: `core/desk3d/decorations.js` (`piece(name)` on the returned api: the shown group for that name, first copy, or null; kept in a private map, never in `debug()`'s objects)
- Modify: `core/desk3d/picking.js`
- Modify: `core/desk3d/desk3d.js`

**Interfaces:**
- Produces `NOEL.desk3d.pieces`: `{ add(name, use) , has(name), use(name) → bool }` (defined in `picking.js`). `use()` returns false when it couldn't (busy). Picking: a hit whose `userData.decoration` is registered hovers `'piece:' + name` (pointer cursor, glow) and a click calls `pieces.use(name)`. A hit on an Object behaves as before.
- Consumes: `glow.add/hover` (Task 2).
- `desk3d.js`, once `decorations.ready` and the Objects exist: for each of `'snow-globe'`, `'cookies'`, `'milk'`, `'mug'` that is shown, `glow.add('piece:' + name, decorations.piece(name))`; then `NOEL.desk3d.globe.enable(scene, decorations)` and `NOEL.desk3d.treats.enable(scene, decorations)` (Tasks 4, 5).

- [ ] **Step 1:** Implement `piece(name)` and the registry; picking routes as above. `node --check`.
- [ ] **Step 2: Commit** with Task 4 (no visible change alone).

### Task 4: The snow globe

**Files:**
- Modify: `core/desk3d/inspect.js` (`openPiece(id, group, def, title)`; a tap on the held thing calls `def.tap(inst)`)
- Modify: `core/desk3d/decorations.js` (the snow's storm and the globe's shaker)
- Create: `core/desk3d/globe.js`
- Modify: `core/desk3d/sound.js` (`shake`)
- Modify: `index.html`
- Test: scratchpad `snow.test.js`

**Interfaces:**
- `inspect.openPiece(id, group, def, title) → bool`: Inspect's open with `inst = { group, def, parts: {} }`, no slot, no `feel.rest`; `state().id` is `id`. `open(id)` is refactored onto the same internals; behaviour for Toys and Gadgets is unchanged.
- Tap: pointer up within 350 ms and under 6 px from its down, on a `'turn'` drag → `def.tap(inst)` if it exists (no flick).
- The globe's effect (`globeSnow`) returns, besides `name/update/values`, `stir()` and `shaker` (a Group holding the model's meshes and the snow, so a jiggle moves glass and snow together). `decorations.piece('snow-globe').userData.snow` is that effect.
- `NOEL.desk3d.globe.enable(sceneApi, decorations)`: registers `pieces.add('snow-globe', ...)` → `inspect.openPiece('snow-globe', group, def, 'Snow globe')` with `def = { parts: {}, best: [0.15, 0, 0], tap, frame, settle }`. `tap`: `snow.stir()`, `sound.play('shake')`, starts a jiggle. `frame(dt)`: the jiggle on `shaker`: x offset `GLOBE.jiggle` (0.008 m) and roll `GLOBE.roll` (0.18 rad) × sin(2π `GLOBE.rate` (7 Hz) τ) × e^(−τ/`GLOBE.decay` (0.18 s)); `settle()`: shaker back to identity.
- Snow storm: `SNOW.storm` table: `count: 80` extra flakes (indices after the 36 drifting ones, so `values()` still reads only those), thrown to random points in the glass's top two thirds, swirling at 3..7 rad/s that decays with `swirlDecay: 1.2` /s, falling at up to 2.5× the drift speed as the swirl dies; each fades out at the mound; the 36 drifting flakes fade to 30% while the storm is up and back as it settles. Reduced motion: the storm flakes appear where they are thrown and fade over 2 s without moving.

- [ ] **Step 1: Failing test** (harness, `decorations.js` loaded with the real snow-globe model): after `stir()`, storm flakes' alpha > 0 and their mean height is above the drift's; after 8 s of updates every storm alpha is 0; `values().length === 36` throughout.
- [ ] **Step 2: Run; FAIL. Step 3: implement. Step 4: PASS.**
- [ ] **Step 5:** `sound.js` `SFX.shake`: a glassy swish (noise shape, short tremolo): `[0.3, 0.05, 900, 0.03, 0.12, 0.25, 4, 0, 0, 0, 0, 0, 0, 1.5, 0, 0, 0, 0.6, 0, 0.35]`; add to `SFX_NAMES`. Header lists the new sounds.
- [ ] **Step 6: Commit** (with Task 3) `Desk 3D: pick up the snow globe and shake it`.

### Task 5: Cookies, milk and coffee

**Files:**
- Create: `core/desk3d/treats.js`
- Modify: `core/desk3d/sound.js` (`munch`, `gulp`, `burp`, `pop`; `play(name, opts)` with `opts.rate`)
- Modify: `core/desk3d/style.js` (palette `crumb`)
- Modify: `index.html`
- Test: scratchpad `treats.test.js` (cookie split on the real model, fill maths, crumb landing)

**Interfaces:**
- `NOEL.desk3d.treats`: `enable(sceneApi, decorations)` (registers `cookies`, `milk`, `mug` with `pieces`), `use(name) → bool`, `state()` → `{ busy, cookies, milk, coffee, crumbs: { flying, resting } }` for the check.
- `splitCookies(mesh) → [{ mesh, top }] | null` (exposed as `treats._split` for the test): union-find islands on the `frame` mesh's index; big islands (x size > 0.04 m) grouped by xz centre (within 6 mm) are cookies (expect 4, else null and a console.warn: the cookies then stay a plain Decoration); each cookie's top cap is its highest-centroid island other than its rim (the island with the most vertices); a least-squares plane y = a·x + b·z + c through the top cap; each chip (small island) goes to the cookie within 0.034 m in xz whose top plane is nearest its lowest point. One mesh per cookie, its geometry re-centred on its centroid, the shared `frame` vertex-colour material; the `frame` mesh is removed. Eaten top first (highest), then nearest the Seat.
- Fill: `fillMilk(level)`: milk vertices above `MILK.base` (0.0108) scale toward it in y by `level`, and in radius by `wall(newY) / wall(y)` with `wall(y) = 0.0332 + (y − 0.0108) × 0.003 / 0.0972` (tools/models/milk.py's profile); level 0 hides the milk. `fillCoffee(level)`: the coffee disc's y from `COFFEE.top` (0.1476) down to `COFFEE.bottom` (0.024), radius scaled to 0.0562/0.0572 below the top; an inner wall (one LatheGeometry, r 0.0566 from y 0.022 to 0.1465 plus its floor, `cream` cloned DoubleSide, registered `mugInside`) is added once so the lowered coffee never shows a hole. Steam hidden while the mug is at the mouth.
- Sequence (times in `TREATS`, all driven by the scene's `dt`, capped at 1/20 s):
  - `lift` 0.42 s from the desk to the mouth (camera space `[side, drop, -distance]`: cookie `[0.02, -0.055, 0.2]`, milk `[0.03, -0.07, 0.3]`, mug `[0.04, -0.085, 0.34]`), arcing up `0.05 sin(πt)`, slerped to face the Seat (camera yaw) tipped toward it (`tilt`: cookie 1.25 rad, milk 0.95, mug 0.9); `sound.play('lift')`.
  - Cookie `munch` 1.3 s: munches at 0.1, 0.42, 0.74, 1.06 s: `play('munch', { rate: 0.9..1.15 })`, a burst of 9 crumbs (16 on the last), the cookie scales 1 → 0.78 → 0.56 → 0.32 → 0 with a quick squash; bob `0.007 sin(2π·3.1 t)`. Then `play('burp')` 0.25 s later. The plate refills after `TREATS.refill` (4 s) once all four are gone: each cookie pops back 0.25 s apart, scale 0 → 1 with `back.out` overshoot, `play('pop')`.
  - Drink `sip` 1.25 s: gulps at 0.15, 0.55, 0.95 s (`play('gulp', { rate: 0.95..1.08 })`), level eases down by 1/3; bob as above; `down` 0.45 s back to its exact desk pose; `play('thump')`. Empty: refills over 1.2 s after `TREATS.refill` s on the desk.
  - Glow is `quiet` for the piece from lift until it is back (cookie: until the next cookie is ready).
  - Reduced motion: nothing flies; the munches/gulps play in place and the cookie/level changes at once.
- Crumbs: one InstancedMesh (`TREATS.crumbs.max` 160) of a jittered IcosahedronGeometry(1, 0), material shared `crumb` with per-instance colour (cookie 1, 0.8, 0.62; chip 0.25), `raycast` a no-op. Spawn at the cookie's edge with velocity camera-forward (flattened) × 1.2..1.8 m/s + up 0.2..0.6 + sideways ±0.4, spin; gravity 9.8. A crumb landing inside the desk top (|x| < 1.2, −0.6 < z < 0.6) rests at y 0.75 + its half size (one bounce at 0.25); one that misses falls away and is freed below y 0.3. Over the max, the oldest resting crumb is reused.
- Sounds (ZzFX lists, tuned by ear later): `munch [0.5, 0.2, 240, 0, 0.03, 0.06, 4, 1.5, 0, 0, 0, 0, 0, 7, 0, 0.2]`, `gulp [0.45, 0.05, 160, 0.01, 0.04, 0.08, 0, 1.2, 10]`, `burp [0.35, 0.05, 85, 0.02, 0.12, 0.14, 2, 1.6, -1, 0, 0, 0, 0, 0.6, 14]`, `pop [0.18, 0, 1300, 0, 0.01, 0.07, 0, 2, 0, 0, 400, 0.03]`.

- [ ] **Step 1: Failing tests:** split of the real cookies model gives 4 cookies; the top one is eaten first; together they hold every `frame` triangle (830 vertices' triangles accounted for, none twice); each of the 4 has 3 big islands; chips per cookie match the model (2, 1, 4, 7 by the xz centres in the harness print). `fillMilk(1)` leaves positions unchanged; `fillMilk(0.5)` puts the top at 0.0108 + 0.5 × (top − 0.0108) and no vertex outside `wall(y)`. A crumb spawned at the mouth with forward 1.5 m/s lands with z inside the desk.
- [ ] **Step 2: Run; FAIL. Step 3: implement. Step 4: PASS. `node --check`.**
- [ ] **Step 5: Commit** `Desk 3D: eat the cookies and drink the milk and coffee, with crumbs`.

### Task 6: The check, a review, and one test

**Files:**
- Modify: `tools/check.mjs` (3D desk, core-only block)

- [ ] **Step 1:** Add checks: `NOEL.desk3d.glow.state(<first app id>)` exists and is above 0 once the opening is done; `pieces.has` is true for every shown one of the four; `pieces.use('cookies')` → after 3 s `treats.state().cookies === 3` and `crumbs.resting + crumbs.flying > 0`; `pieces.use('milk')` → after 3 s milk is 2/3; `pieces.use('snow-globe')` → `inspect.state().open && id === 'snow-globe'`, then `inspect.close()`.
- [ ] **Step 2:** A whole-branch review by a fresh reviewer (no browser runs).
- [ ] **Step 3:** Ask Jeremy; on his yes run `npm run check -- ` once, look at `.check/*-3d-*.png`; fix anything; commit.
