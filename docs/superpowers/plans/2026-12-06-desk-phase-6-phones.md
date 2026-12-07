# Desk Phase 6: Phones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a phone, the 3D desk becomes a sideways map view. The phone held upright shows a turn-sideways card, with a
full-screen tap on Android. Labels are inked, taps pick things up, and laptop-only Apps show "Best on a laptop".

**Architecture:**
- **`core/desk3d/phone.js` (new)** decides whether this is a phone and whether it's held upright, and owns the turn
  card.
- **`scene.js`** gains a second resting view, the map view, worked out from the screen's shape. It sways gently.
- **`desk3d.js`** connects them:
  - The desk pauses while the card is up.
  - The opening holds until the phone is sideways.
  - Labels ink on phones.
  - The Outside isn't drawn while the window is off screen.

**Tech Stack:** Three.js r187 (vendor), classic scripts on `NOEL.desk3d`. Tests run in the node vm harness in the
scratchpad. There are no browser runs: Jeremy tests by hand, with no review or check at the end
(memory: feedback-no-end-tests).

**Spec:** [docs/superpowers/specs/2026-12-06-desk-phase-6-phones-design.md](../specs/2026-12-06-desk-phase-6-phones-design.md)
(short design, approved by Jeremy 2026-12-06). It implements §7 of
[the 3D desk design](../specs/2026-12-04-3d-desk-design.md).

## Global Constraints

- No network, no import/export. Colours come from tokens in CSS, or from style.js in 3D.
- The laptop experience doesn't change. Anything with a fine pointer or hover never gets the map view, inked labels,
  the card or `touch-action: none`, whatever the window's size.
- Phone means:
  - `(hover: none) and (pointer: coarse)` with a short side of 500 px or less, in either direction;
  - or `?phone=1` in the URL.
- Map view:
  - pitch 75°, vertical FOV 45°, margin 5% of the half-screen;
  - it fits the points x ∈ {−1.2, 1.2} × (z −0.6 and z 0.6 at y 0.75, z −0.6 at y 1.15, z 0.6 at y 0.95);
  - it is centred vertically.
- Sway: yaw ±0.5°, pitch ±0.3°, periods 13 s and 17 s, starting from 0. None under reduced motion.
- Nothing allocates per frame in frame code.

## Review Focus

1. **A laptop in a narrow window** (no touch) keeps the Seat view, pencil labels and no card. Tests: `phone.test`
   ("a narrow laptop window is not a phone") and `view.test`.
2. **A sideways phone (844 × 390, touch)** counts as a phone for laptop-only Apps, so it gets "Best on a laptop". Test:
   `phone.test` ("fullscreen.isPhone is true sideways").
3. **The site loads upright:** the lamp waits for sideways, and the failsafe never ends it early. Test: `opening.test`.
4. **A tap just beside a small Toy** still picks it on touch, but never with a mouse. Test: `picking.test`.
5. **The App is put down (Back) while the card is up:** the desk stays paused behind the card. This lives in
   desk3d.js, which the harness can't mount, so it's covered by the check's phone block (which is not run).

---

### Task 1: Phone or not, and the map view

**Files:**
- Create: `core/desk3d/phone.js`, with its script tag in `index.html` right after `core/desk3d/desk3d.js`.
- Modify: `core/fullscreen.js` (`isPhone`) and `core/desk3d/scene.js`.
- Tests (scratchpad): `phone.test.js`, `view.test.js`, and a `media` option for `harness.js`
  (matchMedia answers per query).

**Interfaces:**
- **`NOEL.desk3d.phone`** provides `{ is(): boolean, portrait(): boolean, onChange(fn): void }`. `fn` runs when
  `is()` or `portrait()` changes, on matchMedia change and on resize.
- **`NOEL.desk3d.mapView(aspect: number, out?)`** returns `{ position: THREE.Vector3, pitch: number /* radians,
  negative */, fov: number /* degrees */ }`.
- **`NOEL.desk3d.sway(t: number, out?)`** returns `{ yaw, pitch }` in radians.
- **The scene API** gains:
  - `view(): 'seat' | 'map'`;
  - `viewTilt(): number`, which is the map's pitch minus the Seat's resting pitch in radians, and 0 on the Seat;
  - `resize()`, which is exposed so phone changes can re-view.
  - `headRange()` is `{ yaw: 0, pitch: 0 }` in the map view.

- [ ] **Step 1: Failing tests.**
  - `phone.test`:
    - a touch screen at 844 × 390 is a phone, and so is one at 390 × 844;
    - a touch tablet at 1024 × 768 isn't;
    - a narrow laptop window (700 × 900, hover) isn't;
    - `?phone=1` is;
    - `portrait()` follows height > width;
    - `fullscreen.isPhone is true sideways` (844 × 390, touch) while the old narrow query is false.
  - `view.test`, for aspects 844/390, 844/340, 932/430, 2.0 and 1.78:
    - every fit point projects inside ±0.951;
    - the tightest edge is within 0.01 of 0.95;
    - the pitch is −75° ± 0.01°;
    - the camera stays below 2.95 m;
    - the window's bottom edge (0, 0.84, −1.1) projects above the top of the screen (y > 1).
  - `sway`:
    - `sway(0)` is 0;
    - |yaw| ≤ 0.5° and |pitch| ≤ 0.3° over 0–40 s;
    - it isn't constant.
- [ ] **Step 2: Run them.** They FAIL (`NOEL.desk3d.phone` / `mapView` undefined).
- [ ] **Step 3: Implement.**
  - **`phone.js`:** the query string is in Global Constraints.
  - **`fullscreen.isPhone()`:** `phoneQuery.matches || NOEL.desk3d.phone.is()` (guarded).
  - **`scene.js`:**
    - Add `SEAT.map`.
    - `mapView` places the camera at pitch 75° and finds the distance by bisection (60 steps, 0.3–20 m). It re-centres
      the target in z until the fit is vertically centred: 8 passes, ×0.25 of the off-centre.
    - `resize()` picks the view from `phone.is()`.
    - In the map view, `followHead` sets base + `sway(t)`, with `t` summed from dt and 0 under reduced motion.
    - `restCamera()` uses the current view's base pose.
- [ ] **Step 4: Run them.** They PASS, and the existing suites still pass.
- [ ] **Step 5: Commit** `Desk 3D: phones get a map view of the whole desk`.

### Task 2: Touch: inked labels, forgiving taps, drinks at the mouth

**Files:**
- Modify: `core/desk3d/feel.js` (`inkAlways`), `core/desk3d/picking.js` (the tap ring) and `core/desk3d/treats.js`
  (`mouth` adds `viewTilt`).
- Tests (scratchpad): `feel.test.js` (new) and `picking.test.js`, plus `treats-phone.test.js` (new).

**Interfaces:**
- Consumes `sceneApi.viewTilt()` (Task 1), only if it is a function; otherwise 0.
- Produces `NOEL.desk3d.feel.inkAlways(on: boolean)`.

- [ ] **Step 1: Failing tests.**
  - `feel.test`:
    - after `inkAlways(true)` and 1 s of frames, every label's ink is 1 and its opacity 1;
    - a hover released keeps it at 1, and so does `rest(id)`;
    - `inkAlways(false)` returns to pencil within 2 s.
  - `picking.test`:
    - a `touch` click 20 px beside the app box picks it;
    - the same as `mouse` picks nothing;
    - a touch click on empty desk 60 px from anything picks nothing.
  - `treats-phone.test`: the glass at the mouth, relative to the camera, matches the laptop's within 0.01 rad when the
    camera is pitched −75° and `viewTilt` is (−75° − Seat pitch).
- [ ] **Step 2: Run them.** They FAIL.
- [ ] **Step 3: Implement.**
  - **The tap ring:** remember the `pointerType` of the last `pointerdown` on the canvas. A click that misses, from
    touch, tries rings of 14 and 26 px in 8 directions; the first hit wins.
- [ ] **Step 4: Run them.** They PASS, with all suites green.
- [ ] **Step 5: Commit** `Desk 3D: touch picks forgivingly; labels inked on phones`.

### Task 3: The turn-sideways card, the pause, and browser hygiene

**Files:**
- Modify:
  - `core/desk3d/phone.js` (`mountCard`)
  - `core/desk3d/opening.js` (`hold`)
  - `core/desk3d/desk3d.js` (wiring, the Outside skip, `_debug.view`)
  - `core/shell.css` (the card, `.desk--phone`, `100dvh`, `overscroll-behavior`)
  - `tools/check.mjs` (a "Desk on phones" block, which is not run)
- Tests (scratchpad): `opening.test.js` (new) and `phone.test.js` (the card logic).

**Interfaces:**
- **`phone.mountCard(deskEl, onRest(up: boolean))`** returns `{ up(): boolean }`.
  - The card is a `.desk3d__turn` element. It is shown iff `is() && portrait()`.
  - It has a "Full screen" button only when `document.fullscreenEnabled` and `screen.orientation.lock` exist. The
    button calls `requestFullscreen({ navigationUI: 'hide' })`, then `screen.orientation.lock('landscape')`, with
    errors swallowed.
- **`NOEL.desk3d.opening.hold(on: boolean)`:** while it is held, the failsafe is cleared and doesn't re-arm. Releasing
  it re-arms the stall wait, if the opening isn't done.

- [ ] **Step 1: Failing tests.**
  - `opening.test`: with fake timers, starting held and advancing 60 s of wall clock (no frames) never ends the
    opening. Released, it ends by the failsafe only after its stall time.
  - `phone.test`: `cardWanted()` is true only for a phone held upright.
- [ ] **Step 2: Run them.** They FAIL.
- [ ] **Step 3: Implement.**
  - **`desk3d.js`:**
    - `deskRuns(on)` starts or stops the scene, the Sky and the Outside.
    - The 'running' hook stops them when an App opens. On put down, it starts them again only if the card isn't up.
    - The card's `onRest(up)` pauses or resumes the desk and holds or releases the opening, unless an App is open.
    - The `desk--phone` class follows `phone.is()`, along with `feel.inkAlways(phone.is())` and `scene.resize()`.
    - `viewport-fit=cover` is appended to the viewport meta at mount.
    - `fitSkyToWindow` skips `outside.frame` when the window's rectangle is fully off screen.
  - **CSS:**
    - The card is the desk colour, centred, with a 56 px phone outline (inline SVG) that turns −90° in a 2.4 s loop,
      held still under reduced motion.
    - The title "Turn your phone sideways" is in the display font, with "Santa's desk is wide." in muted ink below.
    - The button uses `--accent`.
- [ ] **Step 4: Run them.** They PASS, with all suites green.
- [ ] **Step 5: Commit** `Desk 3D: turn-sideways card, Android full screen, phone hygiene`.
