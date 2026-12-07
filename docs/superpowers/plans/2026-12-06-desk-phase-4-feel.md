# Desk Phase 4: Feel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, show Jeramy the named screenshots (and a short screen recording where motion matters), ask the named question, wait for the answer.

**Goal:** The 3D desk (`?desk=3d`) feels alive: Objects lift and their labels ink on hover, the lamp clicks on and the Objects call the roll in the first seconds, picking up an App floats and turns it into the lamplight before the App fills the screen, and Inspect lands with a spring and a blur that grows with the lift.

**Architecture:** One shared "liveliness" module (`core/desk3d/feel.js`) owns each Object's lift and its label's ink as eased values, driven every frame; hover (picking.js), keyboard focus (keyboard.js) and the roll call all just set targets on it. The opening (`core/desk3d/opening.js`) is one GSAP timeline over a black DOM veil, the room lights and the window canvases. The pick-up (`core/desk3d/pickup.js`) is one GSAP timeline that moves the Object in the desk scene, then calls `NOEL.open`. Every timeline skips by jumping to its end.

**Tech Stack:** vendored global `THREE` and `gsap`, classic-script JS, the Playwright check (`tools/check.mjs`).

**Spec:** [2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) §5 (Opening, Hover, Keyboard, Pick up, Put down, Inspect), §9 (reduced motion), §11 phase 4 (steps 4.1–4.5).

**Depends on:** phase 2 (merged). Branch `desk/phase-4` from `main` (`cf2d03a`). **Merges after phase 3** (`desk/phase-3`): phase 3 moves colours into `core/desk3d/style.js` but keeps `NOEL.desk3d.PLACEHOLDER` and `NOEL.desk3d.material` as names, so this plan uses only those. Expect small conflicts in `room.js`, `index.html` and `tools/check.mjs`; resolve by keeping both sides. Feel values get a quick retune once phase 3's real models land.

## Decisions (confirm with Jeramy at the first checkpoint)

1. **A click during the opening skips it and still counts.** The opening jumps to its end and the same click picks up / Inspects whatever it hit. Keys likewise (Tab during the opening skips and moves focus). Instant response beats a wasted click.
2. **Labels ink by colour, not just opacity.** Label canvases are drawn in white and tinted by the material colour: pencil = `PLACEHOLDER.pencil` at opacity 0.8, ink = `PLACEHOLDER.label` at opacity 1. (Multiplying a dark texture can't make it lighter, so tinting a white one is the only way to get a true pencil-to-ink change.)
3. **After the roll call the labels relax back to pencil.** Each one inks, holds briefly, and fades back, so the desk ends at rest.
4. **The pick-up goes up and toward the lamp** (front-left, `ROOM.lamp.at`), turns once (one full turn about its own up axis), and the black dip starts during the last third of the turn. First pick-up of the visit 1.1 s; later ones 0.55 s.
5. **Put down plays the pick-up backwards, short:** as the App fades, the Object starts at its lifted pose and settles onto its Spot with a small spring (0.45 s).
6. **New check passes live in `tools/check-feel.mjs`**, called from `tools/check.mjs` with one line, so phase 3's edits to `check.mjs` conflict as little as possible.

## Global Constraints

- Runs from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no `fetch`/XHR, no network. (`tools/*.mjs` are Node and may use `import`.)
- The classic desk is untouched: nothing here changes `core/desk.js` or `core/windows.js`.
- `core/contract.js` does not change. Apps change nothing.
- No raw colours outside `NOEL.desk3d.PLACEHOLDER`; CSS uses `core/tokens.css` variables.
- Feel on the desk = weight, springiness, instant response. **No screen shake, no particle bursts.** Decorations never react.
- **Reduced motion:** the opening is one plain fade (no lamp click, no roll call); hover inks the label with no lift; pick-up and put down are today's plain fades; Inspect has no lift spring.
- **Deep links (`#app=<id>`) skip** the opening and the pick-up.
- 60fps on an old laptop: `feel.js` allocates nothing per frame and only touches Objects whose values are still moving.
- Words exactly as CONTEXT.md: Object, Toy, Gadget, App, Decoration, Inspect, Pick up, Put down, Seat, Spot, Blotter.

## Review Focus

1. **Clicking fast during the opening or a pick-up**: one click skips and acts once; a second click mid-pick-up never opens two Apps or leaves an Object floating. *(Tasks 2, 4: tests "click skips and picks", "double click picks once")*
2. **Hover and keyboard focus on the same Object at once, then one of them leaves**: the Object stays lifted and inked while either still holds it. *(Task 1: test "hover and focus share")*
3. **Putting the App down with Back or Escape while the pick-up is still playing**: the Object lands back on its Spot, nothing stays black. *(Task 4: test "Back mid pick-up")*
4. **An Object that is Inspected while lifted by hover** (Toys/Gadgets): Inspect takes it from its lifted pose and puts it back at rest height, not lifted forever. *(Task 5: test "Inspect after hover")*
5. **Search or keyboard Enter picking up an App** gets the same float-and-turn as a click. *(Task 4: test "Enter picks up with the float")*

---

### Task 1: Hover lift, label ink, playable parts giving (step 4.1)

**Model:** Opus 5.5 · xhigh. **Ends in CHECKPOINT: hover.**

**Files:**
- Create: `core/desk3d/feel.js`, `tools/check-feel.mjs`
- Modify: `core/desk3d/labels.js` (white text, tinted material), `core/desk3d/picking.js` (hover sets feel targets), `core/desk3d/keyboard.js` (focus uses feel instead of its own opacity code), `core/desk3d/desk3d.js` (enable feel; `_debug.feel`), `index.html` (load `feel.js` after `picking.js`), `tools/check.mjs` (one line: `await runFeelChecks({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, booted, fail, sleep })` before `await browser.close()`, skipped when `ONLY`)

**Interfaces:**
- Produces `NOEL.desk3d.feel`:
  - `enable(sceneApi, objectsApi)` — called from `desk3d.js` right after `enableKeyboard`.
  - `hold(id: string, who: 'hover'|'focus'|'roll', on: boolean)` — an Object is lifted and inked while any holder holds it.
  - `pulse(id: string, seconds: number)` — lift and ink, then let go after `seconds` (used by the roll call).
  - `rest(id: string)` — snap lift and ink to rest at once (pick-up and Inspect take the Object from here).
  - `state(id) -> { lift: number /* 0..1 */, ink: number /* 0..1 */, holders: string[] }`
- Values: `FEEL = { lift: 0.006 /* m */, spring: { stiffness: 260, damping: 18 } /* slight overshoot */, inkIn: 0.12 /* s */, inkOut: 0.35, giveAngle: 0.06 /* rad, a dial turns a hair */ }`.
- A playable part "gives": while its Object is hovered, the first playable part (definition order) eases `rotation.y` by `FEEL.giveAngle` and back on leave. Placeholder boxes have no parts and only lift.
- Lift is applied as an offset on top of the Object's rest `position.y` (stored once as `userData.restY`), so nothing else's idea of where the Object stands changes.
- `labels.js`: add `chalk: '#ffffff'` to `PLACEHOLDER` in `desk3d.js` (raw colours live only there) and fill the text with it; the label material starts at `color = PLACEHOLDER.pencil`, `opacity 0.8`. `feel.js` lerps `material.color` from pencil to `PLACEHOLDER.label` and opacity 0.8 → 1 by `ink`.
- Under reduced motion `lift` stays 0; ink still changes.

- [ ] **Step 1: Write the failing check** in `tools/check-feel.mjs`, pass "Hover": load `?desk=3d&test=1` at 1366×768, wait for the opening to be done if it exists (`NOEL.desk3d._debug.opening ? NOEL.desk3d._debug.opening() === 'done' : true`), move the mouse to `screenPoint('test-toy')`, poll until `NOEL.desk3d._debug.feel('test-toy')` has `lift > 0.9 && ink > 0.9`; check the Object's world y rose by 0.005–0.008 m; move away and poll until `lift < 0.05 && ink < 0.05`. Hover the desk top (a point with no Object): no Object's `holders` is non-empty. Hover the windowsill clock: still nothing held (Decorations never react). Screenshot `.check/feel-hover.png` while hovered.
- [ ] **Step 2: Add test "hover and focus share"**: press Tab until `NOEL.desk3d.keyboard.focused() === 'test-toy'`, hover it, move the mouse away: `holders` is `['focus']` and `ink > 0.9`. Escape: holders empty.
- [ ] **Step 3: Run** `npm run check` — expect FAIL in "Hover" (`_debug.feel` is not a function).
- [ ] **Step 4: Implement `feel.js`, the label tint, and wire picking/keyboard.** Spring per Object integrated in the scene's frame fn (semi-implicit Euler, dt capped at 1/30); ink eased exponentially with `inkIn`/`inkOut` time constants. Keep a list of "moving" Objects so idle frames do no work.
- [ ] **Step 5: Run** `npm run check` — expect the "Hover" pass and every existing 3D pass (keyboard's `labelInked` now reads `feel.state(id).ink > 0.9`) to PASS.
- [ ] **Step 6: Commit** `Desk 3D phase 4: hover lift, label ink, parts give`.
- [ ] **Step 7: CHECKPOINT: hover.** Show `.check/feel-hover.png` and a 5 s recording of hovering three Objects. Ask: "Is the lift big enough to notice but still small, and does pencil-to-ink read clearly? Also confirm decisions 1–6 at the top of the plan."

### Task 2: The lamp clicks on (step 4.2)

**Model:** Opus 5.5 · xhigh. **Ends in CHECKPOINT: the opening.**

**Files:**
- Create: `core/desk3d/opening.js`
- Modify: `core/desk3d/room.js` (export lights: `NOEL.desk3d.lights = { hemisphere, lamp, fill, base: { hemisphere, lamp, fill } }`), `core/desk3d/desk3d.js` (start the opening in `mount`; `_debug.opening`), `core/boot.js` (a deep link calls `NOEL.desk3d.opening.skip()` before `NOEL.open`), `core/shell.css` (`.desk3d__veil`), `index.html`, `tools/check-feel.mjs`, `tools/check.mjs` (existing 3D passes that screenshot or click right after boot wait for `_debug.opening() === 'done'` first; add a `openingDone(page)` helper next to `booted`)

**Interfaces:**
- Produces `NOEL.desk3d.opening`: `start(el, sceneApi)`, `skip()`, `phase() -> 'lamp'|'roll'|'done'`, `onDone(fn)` (fn runs at once if already done).
- Timeline (seconds from mount): `0–0.25` black; `0.25` the lamp "clicks": lamp intensity jumps to 55% of base; `0.25–0.85` lamp eases to 100% (`power2.out`); `0.3–1.5` hemisphere and fill rise from 15% to 100%; `0.35–1.5` the veil's opacity 1 → 0 with a radial mask centred on the lamp's screen point (warm light spills from front-left); `0.6–1.5` `.desk__sky` and `.desk__outside` opacity 0 → 1. Total 1.5 s.
- Skip: any `pointerdown` or `keydown` on window (capture phase, never `preventDefault`), and `skip()`. Skipping jumps the timeline to its end (`tl.progress(1)`) and also ends the roll call.
- Reduced motion: lights at base, a 0.4 s plain veil fade, no roll call.
- The veil is a DOM `div.desk3d__veil` above the scene canvas, `pointer-events: none` so the skip click reaches the scene.

- [ ] **Step 1: Write the failing check** "Opening": fresh page `?desk=3d`; within 300 ms of `is-booted`, `_debug.opening()` is `'lamp'`, the veil's computed opacity is > 0.5 and `NOEL.desk3d.lights.lamp.intensity` is below `lights.base.lamp`. Then poll until `'done'`: veil gone (`hidden` or opacity 0), lights at base. Screenshot `.check/feel-opening-early.png` at ~0.5 s and `.check/feel-opening-done.png`.
- [ ] **Step 2: Add test "click skips and picks"**: new page `?desk=3d&test=1`; as soon as `screenPoint('test-toy')` is known and the opening is not done, click it: `_debug.opening()` becomes `'done'` within one frame and `_debug.inspect().open` becomes true.
- [ ] **Step 3: Add test "deep link skips"**: `?desk=3d#app=<first built app>` → `_debug.opening() === 'done'` immediately after boot and the App is open.
- [ ] **Step 4: Add test "reduced motion opening"**: context with `reducedMotion: 'reduce'` → done within 0.6 s, lamp never below base.
- [ ] **Step 5: Run** `npm run check` — expect the new passes to FAIL.
- [ ] **Step 6: Implement `opening.js`, the lights export, the veil, the boot skip, and the `openingDone` waits in existing passes.**
- [ ] **Step 7: Run** `npm run check` — expect PASS everywhere.
- [ ] **Step 8: Commit** `Desk 3D phase 4: the lamp clicks on`.
- [ ] **Step 9: CHECKPOINT: the opening.** Show both screenshots and a recording of a fresh load. Ask: "Does the lamp click feel like a lamp switching on, and is 1.5 s right?"

### Task 3: The roll call (step 4.3)

**Model:** Opus 5.5 · xhigh. **Ends in CHECKPOINT: lamp plus roll call together (the first five seconds).**

**Files:**
- Modify: `core/desk3d/opening.js` (roll phase), `core/desk3d/desk3d.js` (tell the opening when Objects exist: `NOEL.desk3d.opening.objectsReady(objectsApi)` after `enableKeyboard`), `tools/check-feel.mjs`

**Interfaces:**
- Consumes `feel.pulse(id, seconds)` (Task 1), `opening` (Task 2).
- Roll call starts when the lamp phase is done **and** the Objects exist (whichever is later). Order: Objects sorted by their resting screen x, left to right (`_debug.screenPoint(id, true)` logic, done internally with `scene.restCamera()`). Total `ROLL.total = 1.0` s: Object *i* starts at `i * (ROLL.total - ROLL.hold) / max(1, n - 1)`, each `pulse(id, ROLL.hold)` with `ROLL.hold = 0.28` s. Decorations never take part.
- `phase()` is `'roll'` during it, `'done'` after the last pulse lets go.

- [ ] **Step 1: Write the failing check** "Roll call": fresh `?desk=3d&test=1`; record, by polling `_debug.feel(id).holders.includes('roll')` every animation frame inside the page (`requestAnimationFrame` loop in `page.evaluate` collecting first-seen timestamps), the order Objects first join the roll; assert it matches their order by `screenPoint(id, true).x`; assert the whole roll lasts 0.8–1.4 s; after `'done'` every Object's `lift < 0.05`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement the roll phase.**
- [ ] **Step 4: Run** `npm run check` — expect PASS.
- [ ] **Step 5: Commit** `Desk 3D phase 4: the roll call`.
- [ ] **Step 6: CHECKPOINT: the first five seconds.** Show a recording of a fresh load at 1366×768 with the real roster and with `&test=1`. Ask: "Do the first five seconds win you over? Is the roll call too fast, too slow, or just right?"

### Task 4: Float-and-turn pick-up and its reverse (step 4.4)

**Model:** Opus 5.5 · xhigh. **Ends in CHECKPOINT: pick-up and put-down motion.**

**Files:**
- Create: `core/desk3d/pickup.js`
- Modify: `core/desk3d/picking.js` and `core/desk3d/keyboard.js` (`activate`: Apps go through `NOEL.desk3d.pickUp`), `core/desk3d/desk3d.js` (`pauseWhileOpen(false)` calls `pickup.putDown()` before `scene.start()`; `_debug.pickup`), `core/shell.css` (`.desk3d__dip`), `index.html`, `tools/check-feel.mjs`

**Interfaces:**
- Produces `NOEL.desk3d.pickUp(id: string)` and `NOEL.desk3d.pickup = { putDown(), skip(), state() -> { phase: 'idle'|'lifting'|'opening'|'landing', id: string|null, quick: boolean } }`.
- `pickUp(id)`: ignored while not `'idle'` (Review Focus 1). `feel.rest(id)`, then a GSAP timeline on the Object's group: position to `lerp(spot, ROOM.lamp.at, 0.35)` raised to `y = 1.05`, a full turn `rotation.y += 2π`, scale ×1.15; `.desk3d__dip` (black DOM layer over the scene) opacity 0 → 1 over the last 35%. Durations `PICKUP = { full: 1.1, quick: 0.55, land: 0.45 }`; `quick` after the first completed pick-up of the visit. On complete: `NOEL.open(id)`, then reset the Object's transform to its lifted end pose (kept for `putDown`). Skip (any click or key while lifting, or `skip()`): `tl.progress(1)`.
- `putDown()`: if an Object was picked up, the dip fades 1 → 0 and the Object eases from its lifted pose back to its Spot with `back.out(1.4)` over `PICKUP.land`; phase `'landing'` then `'idle'`. If the App was opened any other way (deep link, Forward, `NOEL.open` from elsewhere) there is nothing to land and it returns at once.
- Back or Escape while `'lifting'` (Review Focus 3): the timeline is killed, the dip cleared, the Object snapped to its Spot, phase `'idle'`; no App opens.
- Reduced motion: `pickUp` calls `NOEL.open(id)` straight away (today's plain fade); `putDown` does nothing.

- [ ] **Step 1: Write the failing check** "Pick up": `?desk=3d&test=1`, opening done, click `test-app`: poll `_debug.pickup().phase === 'lifting'`, screenshot `.check/feel-pickup-mid.png` mid-way; then `NOEL.isRunning('test-app')`; Escape → phase `'landing'` then `'idle'`, `test-app`'s group back at its Spot (position within 1 mm, rotation within 0.01 rad of the rest). Second pick-up: `quick === true`.
- [ ] **Step 2: Add tests** "double click picks once" (two clicks 50 ms apart on `test-app` → exactly one `app:opened` event, counted with `NOEL.events.on`), "Back mid pick-up" (click, then `page.goBack()` / Escape during `'lifting'` → no App open, Object at its Spot, `.desk3d__dip` opacity 0), "Enter picks up with the float" (Tab to `test-app`, Enter → phase `'lifting'`), "reduced motion pick-up" (phase never `'lifting'`, App opens).
- [ ] **Step 3: Run** — expect FAIL.
- [ ] **Step 4: Implement `pickup.js` and route clicks, Enter and search through it.**
- [ ] **Step 5: Run** `npm run check` — expect PASS, including every App's existing 3D pass (they open through `NOEL.open` / deep links, which skip).
- [ ] **Step 6: Commit** `Desk 3D phase 4: float-and-turn pick-up`.
- [ ] **Step 7: CHECKPOINT: pick-up and put-down motion.** Show `.check/feel-pickup-mid.png` and a recording: first pick-up, put down, second (quick) pick-up. Ask: "Does it feel like Santa lifting it into the lamplight? Is the quick one quick enough?"

### Task 5: Inspect spring and blur polish; reduced-motion versions (step 4.5)

**Model:** Opus 5.5 · high. No checkpoint; a short summary at the end of the phase.

**Files:**
- Modify: `core/desk3d/inspect.js`, `core/shell.css` (`.inspect__dim` blur driven by a custom property), `tools/check-feel.mjs`

**Interfaces:**
- Lift arrives with a spring: ease `back.out(1.25)` for `INSPECT.lift` instead of `power3.out`; lowering keeps `power2.inOut`.
- The blur grows with the lift: `inspect.js` sets `--inspect-blur` on `.inspect` from 0 to `7px` following the tween's `t` (and back on lower); `.inspect__dim { backdrop-filter: blur(var(--inspect-blur, 7px)) }`. Opacity transition unchanged.
- `open(id)` calls `feel.rest(id)` first so a hovered Object is lifted from rest height (Review Focus 4); `teardown` leaves it at rest (feel's lift 0).
- Reduced motion: no spring (instant pose, as today), blur set to 7px at once.

- [ ] **Step 1: Write the failing checks** "Inspect after hover" (hover `test-toy` until lifted, click, Escape, wait for `deskShown`: its world y equals its rest y within 0.5 mm and `feel.state('test-toy').lift < 0.05`) and "Inspect blur grows" (sample `getComputedStyle(.inspect).getPropertyValue('--inspect-blur')` at open and after `settled`: first < 3px, last = 7px).
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — whole thing, expect PASS. Look at every `.check/*-3d-*.png` for anything black or mid-animation.
- [ ] **Step 5: Commit** `Desk 3D phase 4: Inspect spring and growing blur`.
- [ ] **Step 6: Hand test** on this Mac at 1366×768 in Chrome: hover, opening, pick-up, Inspect, all with DevTools' FPS meter; note any frame drops in the PR. Then a whole-branch review (superpowers:requesting-code-review) before asking Jeramy about a PR (target `main`, after phase 3; the PR notes the core files touched).
