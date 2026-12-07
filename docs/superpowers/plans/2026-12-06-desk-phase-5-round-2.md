# Desk Phase 5 Fixes, Round 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jeremy's notes after his hand test: the snow globe's dots become real snowflakes, and the cookie is eaten bite by bite in first person instead of shrinking.

**Architecture:** The snow stays one `THREE.Points` (decorations.js); its sprite becomes an atlas of four six-armed flakes, and two per-flake attributes (`flake`: which drawing, `turn`: its spin) reach the stock points shader through `onBeforeCompile`, which rotates `gl_PointCoord` and picks the atlas cell. The cookie being eaten is swapped, in place, for a cookie built in code exactly as tools/models/cookies.py builds it (an extruded outline with a bevel, chips from the same seeded random), whose outline can lose bites; treats.js moves it between a "show" pose and a "bite" pose in front of Santa's face.

**Tech Stack:** Three.js r187 (vendor), classic scripts on `NOEL.desk3d`, node vm harness tests in the scratchpad (no browser runs: Jeremy tests by hand).

**Spec:** none written; Jeremy's words (2026-12-06): "replace these dots with like actual snow flakes"; "don't make it just shrink ... 1st person perspective ... move the cookie closer to the mouth and bite it and a bit is gone and move hand backward so people can see the part where it is done and then do the whole thing again ... the crumbs are good". Reference: first-person eating mods (First Bite: "eaten bite by bite", "crunchy food crunches", "eating takes a little longer so you can actually see it"). My calls: no hand is drawn (Santa's arm is phase 7; the cookie moves as if held); four flake drawings; four bites, the fourth takes the rest.

## Global Constraints

- No network, no import/export, colours only from core/desk3d/style.js (texture drawn white, tinted by the palette's `snow`).
- Nothing allocates per frame in the new frame code; geometry for every bite stage is built when the cookie is picked up.
- Reduced motion: nothing flies or bobs and no crumbs; bites still appear (in place on the plate) with their sounds; flakes don't spin.
- Crumbs, milk and coffee behave as now.

## Review Focus

- The swap from the plate's cookie to the built one must not jump: same place, same turn and tilt, same size (r 0.03 + bevel, 0.0118 thick), same chips. Test: the built cookie's bounding box matches the split model cookie's within 2 mm.
- A bite must never cut through the cookie's middle into a second piece (outline stays one star-shaped loop). Test: every outline radius > 0 and the outline has no repeated angle.
- An App opened mid-bite: frames pause, the bite sequence resumes from where it was. Test: sequence driven only by onFrame dt (as round 1).
- The held cookie never crosses the camera's near plane (0.05 m). Test: its nearest point stays > 0.07 m from the eye through the whole sequence.
- The flakes still fade in and out exactly as before (alpha in the colour attribute). Test: `values()` and `storm()` unchanged (round 1 tests).

---

### Task 1: Snowflakes in the globe

**Files:** Modify `core/desk3d/decorations.js` (SNOW, flakeMaterial, snow()). Test: scratchpad `snow.test.js`.

- [ ] **Step 1: Failing tests:** the snow geometry has a `flake` attribute (1 per point, values 0..3, all four used) and a `turn` attribute; after `update` at t = 0 and t = 1 s every drifting flake's `turn` has changed (and not under reduced motion); storm flakes spin faster than drifting ones right after `stir()`; the material's `onBeforeCompile` on a stock points shader leaves no `#include <map_particle_fragment>` and declares `turn`/`flake` attributes; the flake texture is 128 px (a 2×2 atlas).
- [ ] **Step 2: Run; FAIL. Step 3: implement:** `SNOW.size` 0.004 → 0.0055; `SNOW.spin` [0.4, 1.2] rad/s for drifting flakes (each its own, either way); storm flakes turn with their whirl (`f.spin * whirl`, the same as `phi`). Atlas: 128 px canvas, cells of 64 px, each a six-armed flake within radius 27 px drawn in white with round caps: (0) stellar: arms + two pairs of side branches; (1) plate: arms + a hexagon at half radius; (2) fern: arms + three short branch pairs; (3) star: six thick arms + a centre dot. `onBeforeCompile` adds `attribute float flake; attribute float turn; varying float vFlake; varying float vTurn;`, sets them after `#include <color_vertex>`, and replaces `#include <map_particle_fragment>` with: rotate `gl_PointCoord - 0.5` by `vTurn`, clamp to the cell, `uv = (cell + p) * 0.5` with y flipped for the canvas; then the stock `map` / `alphaMap` lines with that `uv`. `customProgramCacheKey` returns `'snowFlakes'`.
- [ ] **Step 4: PASS (snow, globe, glow tests). Step 5: Commit** `Desk 3D: real snowflakes in the snow globe`.

### Task 2: The cookie, bite by bite

**Files:** Create `core/desk3d/cookie.js` (the bite-able cookie); modify `core/desk3d/treats.js` (the cookie sequence), `index.html` (script before treats.js). Test: scratchpad `treats.test.js` (+ `cookie.test.js`).

**Interfaces:**
- Produces `NOEL.desk3d.cookie = { LAYOUT, outline(bites) → [[x, y]...], build(entry, bitesList) → { group, stages: [BufferGeometry ×4], chipsLeft: [[bool]] }, match(splitMeshes) → [layout index per split cookie] }`.
- `outline(bites)`: bites `[{ angle, dist, r }]` in the model's outline plane (Blender XY; three local (x, 0, −y)). 72 directions round the cookie; radius R = 0.03, cut by each bite circle (centre at `dist` along `angle`, radius `r · (1 + 0.07 cos(6π s))`, s along the bite's arc: the model's tooth marks), nearest entry wins.
- Cookie geometry: `ExtrudeGeometry` of that outline, depth 0.0118 − 2 × 0.0028, bevel 0.0028 (thickness and size), 2 bevel segments; centred on its thickness; rotated so the outline lies in local xz and the faces point ±y. Vertex colours: top 0.95, side 0.8, bottom 0.55, bite walls 1.1 (fresh inside), × 0.62 for the darker cookie. Chips: LatheGeometry of CHIP profile `[(0.0044, −0.0008), (0.0033, 0.0011), (0, 0.0017)]`, 5 sides, colour 0.22 × 0.9, at the model's spots (Park-Miller seeds 40–43, 7 per cookie, spread 0.7, the model's skip rules), each hidden once a bite covers it (within its bite radius + 0.003).
- LAYOUT (the model's): `[dark, bitten, at, turn, tilt]`: `(false, false, (−0.024, ON, 0.012), 0.3, (0, 0))`, `(true, false, (0.026, ON, 0.006), 1.2, (0, 0))`, `(false, false, (0, ON, −0.03), 2.0, (0, 0))`, `(false, true, (0.004, ON + 0.0105, −0.004), −2.37, (0.1, −0.12))`; ON 0.0099; the bitten one has the model's bite (angle 0.5, dist R, r 0.012). Placed at `at`, Euler (tilt.x, turn, tilt.z, 'YXZ'), centre raised thick/2.

- [ ] **Step 1: Failing tests:** `outline([])` is 72 points at radius 0.03; one bite at the top makes the area smaller and every radius > 0; three bites smaller again, still one loop; the built stage-0 cookie for each LAYOUT entry, placed, matches the split model cookie's world bounding box within 2 mm; `match()` pairs each split cookie with its LAYOUT entry. Sequence (treats.test.js, replacing the shrink checks): on `use('cookies')` the plate's cookie hides and the held cookie shows in its place; at the show pose it is 0.17–0.23 m from the eye, at each bite 0.09–0.13 m, never under 0.07 m; munch ×4, bite stages 1, 2, 3 then gone, then a burp; crumbs > 20 and some resting on the desk; chips under a bite hidden; reduced motion: it stays on the plate (y < 0.8), the stages still advance, no crumbs.
- [ ] **Step 2: Run; FAIL. Step 3: implement.** Poses in camera space (`[right, up, ahead]`, orientation = camera quaternion × rotX(θ) × rotY(roll)): **show** `[0.012, −0.05, 0.2]`, θ = π/2 − 0.2, a gentle 0.004 m bob and a ±0.12 rad roll sway while shown; **bite** `[0, −0.06, 0.115]`, θ = π/2 + 0.55 (its top edge leans into the mouth). Timeline after the 0.45 s lift (arcing up 0.05 sin πu): show 0.2 s, then each bite: approach 0.24 s (ease in-out), the bite on arrival (`munch` at rate 0.9–1.15, the next stage, 9 crumbs from the bitten edge, an 0.08 squash unless reduced), linger 0.08 s, back 0.3 s (ease out), show 0.32 s; the fourth approach ends with the rest gone (18 crumbs), `burp` 0.35 s later. Bites in screen angles (90° is up): `[{90°, R, 0.4R}, {52°, R, 0.42R}, {118°, 0.8R, 0.5R}]`; roll = 0, or for the already-bitten cookie, 150° − 0.5 rad so its old bite shows at the upper left. Reduced motion: the held cookie stays in the plate's place; bites at the same times.
- [ ] **Step 4: PASS (all scratchpad suites, both motion settings). Step 5: Commit** `Desk 3D: Santa eats a cookie bite by bite, in first person`.

### Task 3: Check and review

- [ ] **Step 1:** tools/check.mjs: the cookie check waits for the longer sequence (it already polls `busy === null`; nothing to change unless a fixed wait assumes 3 s).
- [ ] **Step 2:** Whole-branch review of this round by a fresh reviewer (no browser runs); fix Critical/Important with TDD.
