# Desk Phase 2: The Desk Works Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax. **CHECKPOINT** steps mean: stop, show Daniel the named screenshots, ask the named question, wait for the answer.

**Goal:** The 3D desk (`?desk=3d`) does everything today's desk does: Toys and Gadgets Inspect, the barometer sets the weather, a clock shows the time, search and Tab/Enter/Escape work, phones get the laptop view scaled to fit, and `npm run check` opens Objects through the new flow. **Parity with today's desk.**

**Architecture:** An internal Toy/Gadget API in `core/desk3d/objectapi.js` (not in `core/contract.js`; it stays internal to core until a teammate builds a Toy). An **Inspect** host (`core/desk3d/inspect.js`) lifts one Object in front of the Seat, dims and blurs the desk, lets the visitor turn it and work its playable parts, and puts down through the same control as Apps. `picking.js` branches on the roster `kind`. Core-owned Objects (barometer, clock) and four **dev test Objects** live in `core/desk3d/` and `core/desk3d/testobjects.js`.

**Tech Stack:** vendored global `THREE`, vendored GSAP, plain classic-script JS, the Playwright check.

**Main agent:** Claude Code: Opus 5.5 · high. Subagents use each task's "Model" line (from the parent design §11).

**Spec:** parent design [2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) §3-§5, §7, §10, §11 (phase 2). **Depends on:** phase 1.5. Branch `desk/phase-2` is cut from `desk/phase-1-5`; rebase onto `main` once 1.5 merges. Merge order stays 1, 1.5, 2.

## Decisions to confirm with Daniel before Task 1

1. **Dev test Objects only appear with `?desk=3d&test=1`**, never in the real roster, so previews and the submission never show them. The check loads that URL for its Inspect and keyboard passes.
2. **The barometer and the clock are real** (always shown): the barometer is a core Gadget on the windowsill row, the clock a Decoration.
3. **Inspect blur:** try a CSS `backdrop-filter`/`filter: blur()` on the desk canvas under a second transparent canvas holding the lifted Object. Only move to post-processing if that misses 60fps by hand. (The parent design lists post-processing; this is cheaper and keeps `vendor/three` unchanged.)
4. **Phones in phase 2** get the laptop view scaled to fit, nothing more (the sideways card, 75° map view and idle sway are phase 6). Tap a Toy or Gadget to Inspect.

## Global Constraints

- Runs from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no `fetch`/XHR, no network. No separate model, texture or font files.
- The old desk keeps working; nothing here changes `core/desk.js` or `core/windows.js` behaviour.
- `core/contract.js` changes are add-only and only if needed (expected: none; the Inspect events below are optional, add them only if a Gadget needs them).
- Units are metres; desk top at y 0.75. Flat placeholder colours come from `NOEL.desk3d.PLACEHOLDER`; no raw colours elsewhere.
- Feel on the desk means weight, springiness, instant response. No shake, no particle bursts.
- Reduced motion: lift and spring-back become plain fades or instant moves; no head sway.
- Words are exactly CONTEXT.md's: **Object, Toy, Gadget, App, Decoration, Inspect, Pick up, Put down, Seat, Spot**.

## Review Focus

1. **Escape ownership:** App open vs Inspect open vs search open: one Escape closes only the topmost thing, and an App that calls `preventDefault` keeps its Escape. *(Tasks 1, 3)*
2. **Inspect while the Outside, scene and Sky are running:** the desk keeps drawing (dimmed) while Inspecting, and stops drawing when an App opens from search while Inspecting. *(Tasks 1, 3)*
3. **Weather flipped fast from the barometer:** `world.weather` settles on the last click; the Sky/Outside follow. *(Task 2)*
4. **Back button and deep links** with Inspect open: Back puts down; `#app=<id>` still skips straight to the App; no history entry is left behind. *(Task 1)*
5. **Leaks:** open and put down each test Object 20 times: no growth in geometries, textures or listeners. *(Task 5)*

---

### Task 1: Toy/Gadget API and Inspect with the test Toy

**Model:** Opus 5.5 · xhigh (judges the feel). **Ends in CHECKPOINT: Inspect feel.**

**Files:**
- Create: `core/desk3d/objectapi.js`, `core/desk3d/inspect.js`, `core/desk3d/testobjects.js`
- Modify: `core/desk3d/picking.js` (branch on kind), `core/desk3d/objects.js` (build real Objects from the API when a slot has one; keep placeholder boxes otherwise), `core/fullscreen.js` (share the Put down control), `core/boot.js` and `index.html` (script order), `core/desk3d/desk3d.js`
- Test: `tools/check.mjs` (new 3D block, Task 5 finishes it)

**Interfaces:**
- `NOEL.desk3d.defineObject(id, { build(THREE, materials) -> { group, parts }, parts: { name: { playable: bool, onPress(ctx), onDrag(ctx, dx, dy), onRelease(ctx) } }, frame(dt, t) })`. `frame` runs only while the Object is Inspected or visible.
- `NOEL.desk3d.inspect.open(id)`, `.close()`, `.current()`.
- Inspect drag: dragging the body turns it over; on release it springs back to its best angle (critically damped spring, no overshoot).

- [ ] **Step 1: Failing check.** In `tools/check.mjs` add a block that loads `?desk=3d&test=1`, clicks the test Toy, and expects `NOEL.desk3d._debug.inspect()` to report `{ open: true, id: 'test-toy' }`, then Escape reports `{ open: false }`. Run `npm run check`; expect FAIL.
- [ ] **Step 2: API registry** (`objectapi.js`): `defineObject`, `getObject`, validation that logs `[NOEL]` errors for an unknown part name or a non-boolean `playable`.
- [ ] **Step 3: Test Toy** in `testobjects.js`: a rounded box with one playable knob; registered only when `location.search` has `test=1`.
- [ ] **Step 4: Inspect host** (`inspect.js`): lift the mesh to a spot in front of the Seat (GSAP), dim and blur the desk (decision 3), drag-to-turn with spring back, Escape/Back/arrow put down, keyboard `preventDefault` rules from `fullscreen.js`.
- [ ] **Step 5: Picking** branches: `kind: 'app'` keeps `NOEL.open`; `toy`/`gadget` call `NOEL.desk3d.inspect.open`.
- [ ] **Step 6: Reduced motion:** lift is a plain fade, spring back is instant.
- [ ] **Step 7: Run** `npm run check`; expect the Step 1 block to PASS and everything else unchanged. Commit.
- [ ] **CHECKPOINT: Inspect feel.** Screenshots `.check/inspect-lift.png`, `inspect-turned.png`. Ask: *"Does the lift, the turn and the spring back feel like holding something with weight, and is the dimmed desk behind it right?"*

---

### Task 2: Test Gadget knob and the barometer

**Model:** Opus 5.5 · high. **Ends in CHECKPOINT: the barometer.**

**Files:**
- Create: `core/desk3d/barometer.js`
- Modify: `core/desk3d/testobjects.js` (test Gadget with a knob), `core/desk3d/layout.js` (add a `sill` Spot row, tall at the back, if the layout table lacks one), `core/desk3d/desk3d.js`

**Interfaces:**
- The barometer is a core Gadget on the windowsill row. Inspecting it shows a needle and a dial with three marks; clicking or dragging the dial calls `NOEL.state.set('world.weather', 'clear' | 'snow' | 'blizzard')`. It watches `world.weather` so the needle follows changes from elsewhere.

- [ ] **Step 1: Failing check:** Inspect the barometer, click the "snow" mark, expect `NOEL.state.get('world.weather') === 'snow'`.
- [ ] **Step 2: Test Gadget knob** proves the playable-part API (drag turns the knob, release keeps its position).
- [ ] **Step 3: Barometer model and behaviour.**
- [ ] **Step 4: Run** `npm run check`; PASS. Commit.
- [ ] **CHECKPOINT: the barometer.** Screenshots of each of the three settings with the Outside behind. Ask: *"Does the barometer read clearly at laptop and projector sizes, and does the Sky reacting make it obvious what it does?"*

---

### Task 3: Clock Decoration, search panel, Tab/Enter/Escape

**Model:** Opus 5.5 · high. **Ends in CHECKPOINT: search panel and keyboard focus.**

**Files:**
- Create: `core/desk3d/clock.js`, `core/desk3d/search.js`
- Modify: `core/desk3d/picking.js` (a focus ring order shared with hover), `core/desk3d/blotter.js` (the small "Ctrl K" hint), `core/shell.css` (search panel under `.desk--3d`)

**Interfaces:**
- Clock: a static Decoration on the sill showing the visitor's real time (canvas texture, redrawn once a minute).
- Search: `Ctrl/Cmd+K` and `/` open a quiet panel; typing filters the roster by title and blurb; Enter picks up or Inspects the first match; Escape closes. Reuses the classic desk's matching logic (read `core/desk.js` lines ~190-220; copy the matcher, do not import).
- Keyboard: Tab moves through Objects in layout order (focused behaves as hovered, with a visible outline of the label inking in), Enter picks up or Inspects, Escape puts down.

- [ ] **Step 1: Failing checks:** Tab three times focuses the third Object in layout order; Enter opens it; Ctrl+K then typing "baro" then Enter Inspects the barometer.
- [ ] **Step 2: Clock Decoration** and its once-a-minute redraw (via the scene's frame fn, not a timer outside core).
- [ ] **Step 3: Focus order** and Enter.
- [ ] **Step 4: Search panel** with Escape handling that never double-fires with Inspect or an App.
- [ ] **Step 5: Run** `npm run check`; PASS. Commit.
- [ ] **CHECKPOINT: search panel and keyboard focus.** Screenshots of the panel open and a focused Object. Ask: *"Is the search panel quiet enough, and is it clear which Object has keyboard focus?"*

---

### Task 4: Big Toy in a side Spot, test App, parity pass

**Model:** Sonnet 5.5 · high. **Ends in CHECKPOINT: parity walkthrough.**

**Files:**
- Modify: `core/desk3d/testobjects.js` (big test Toy sized to a large Spot; a test App registered under `test=1` that opens a trivial full-screen page), `core/desk3d/layout.js` (a Toy-size Spot as large as an App, if none exists), `docs/superpowers/plans/` (the parity table below, ticked as you go)

**Parity table** (each row: today's desk behaviour, where it lives on the 3D desk):

| Today | 3D desk |
| --- | --- |
| Open any App from the dock | Click its Object |
| Ctrl+K palette | Search panel (Task 3) |
| Weather chips | Barometer (Task 2) |
| Clock in the top bar | Clock Decoration (Task 3) |
| Escape closes the window | Escape puts down |
| Deep link `#app=<id>` | Same, skips the opening |
| "Still in the workshop" card for a slot with no app code | Same card inside the full-screen host |
| Phone "best on a laptop" card | Same (phase 6 redoes it sideways) |
| Phones: laptop view | Scaled to fit; tap a Toy or Gadget to Inspect |

**Where the big Toy goes (a change from the design doc's table):** the design says side Spots hold Decorations only, so the big test Toy takes an App-sized Spot (`spot: 'app8'`), which the design allows ("a Toy can be as big as an App").

**Parity results.** Written after building. Nothing here was run in a browser by an agent, because the full check overloaded Daniel's computer; each row says how it is covered.

| Row | Status |
| --- | --- |
| Open any App | Covered by the existing check's pick-up walkthrough (passed before this task); the new test App opens the same way |
| Search | Checked in `tools/check.mjs` (Keyboard and search block, passed at `a6be476`) |
| Weather | Checked (Gadgets block). The needle keeping its place on the sill (`424fdde`) is written and **not yet run** |
| Clock | Checked at `a6be476` (the wall clock) |
| Escape | Checked. The test App also keeps its own Escape for its dialog (`preventDefault`): **not yet run** |
| Deep link | Existing check (passed) |
| "Still in the workshop" card | **Not tested on the 3D desk.** Santa Tracker has no code, so picking it up should show the card (same `NOEL.open` path as the classic desk) |
| "Best on a laptop" card | **Not tested.** The test App has `mobile: false`, so at phone width it should show the card (same path as the classic desk) |
| Phone view | **Not tested.** The scene keeps its framing at narrow widths (existing code). Tapping a Toy or Gadget is a normal click, so Inspect opens. `touch-action: manipulation` stops double-tap zoom |

- [x] **Step 1:** Built the big Toy and the test App (`core/desk3d/testobjects.js`); core can now register an App itself (`core/noel.js`).
- [x] **Step 2: Phones:** no camera work needed; `touch-action: manipulation` on the scene.
- [ ] **Step 3:** The rows marked not tested still need one hand test (or the check) before the phase merges.
- [ ] **CHECKPOINT: parity walkthrough.** Walk the table with Daniel on screen. Ask: *"Is there anything today's desk does that this one doesn't yet?"*

---

### Task 5: The check opens Objects through the new flow; proxy budgets

**Model:** Sonnet 5.5 · high. No checkpoint.

**Files:**
- Modify: `tools/check.mjs` (finish the 3D block started in Task 1)

- [ ] **Step 1:** `npm run check` on `?desk=3d&test=1` opens each Toy and Gadget (click, assert Inspect state, Escape, assert closed), picks up the test App and puts it down, runs Tab/Enter/Escape and the search, and fails on any `[NOEL]` console error, `AudioContext` creation, network request or leaked listener after 20 open/close cycles of each Object.
- [ ] **Step 2: Proxy budgets:** add draw-call and triangle counts to `NOEL.desk3d._debug` and fail the check above fixed ceilings (set them from the measured values at the end of Task 4 plus 25% headroom, written into the check with a comment saying so).
- [ ] **Step 3:** Hand test 60fps on the school laptop and projector with Inspect open (blur) and note the result in the PR; this part is not automatable.
- [ ] **Step 4: Run** `npm run check` and `npm run pack`; both pass. Open the PR (`desk/phase-2` into `desk/phase-1-5` until 1.5 merges, then retarget `main`), listing every deviation from the parent design (decision 3 above in particular).
