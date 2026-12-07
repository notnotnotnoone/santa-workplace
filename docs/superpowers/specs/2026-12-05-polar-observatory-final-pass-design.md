# Polar Observatory — Final Review Pass Design

**Date:** 2026-12-05
**Branch:** `app/polar-observatory-final-pass` (from `origin/main`)
**Scope:** `apps/polar-observatory/world3d.js`, `apps/polar-observatory/app.js`, `apps/polar-observatory/app.css`

## Goal

Polish Jeremy's **Polar Observatory** app (`apps/polar-observatory/`) for final review with four targeted improvements:
1. Expand the island's wildlife by duplicating existing animal models (with shared geometries/materials) and adding cute Christmas hats to more ground animals.
2. Keep the snowy owls continuously visible in the world via a perch-and-fly cycle instead of toggling them invisible mid-sky.
3. Add a clean `"PLACEHOLDER"` full-screen loading overlay wired to the real 3D build lifecycle so a custom loading animation can be dropped in later.
4. Optimize rendering and per-frame work with zero visual downgrade plus a `1.5` HiDPI DPR cap on the 3D scene.

## Constraints (Constitution & AGENTS.md)

- Changes stay strictly inside `apps/polar-observatory/`.
- Classic scripts only (no `import`/`export`, no `fetch`, no network).
- All CSS scoped under `.app-polar-observatory`; raw colours only inside the `.app-polar-observatory` palette block (reuse existing `--hat-red`, `--hat-trim`, `--bg`, `--ink`, etc.).
- All listeners, timers, animation frames, and GPU resources cleaned up through `ctx` / `world.dispose()`.
- Loading overlay must auto-dismiss on `world3d.ready` / `world3d.failed` with no "click to enter" splash (Constitution §2.4) and must clear cleanly for `npm run check` screenshots.

---

## 1. Shared Animal Assets, Expanded Wildlife & Christmas Hats (`world3d.js`)

### Shared Geometry & Material Cache
Refactor `makeHat()`, `makeBear()`, `makeFox()`, `makeReindeer()`, and `makeOwl()` to cache their procedural `BufferGeometry` lofts, primitives, and `MeshStandardMaterial`s once per `world3d` instance (tracked in `owned` so `world.dispose()` releases everything cleanly). Each animal instance only creates lightweight `THREE.Group` / `THREE.Mesh` wrappers and animated pivots (`head`, `legs`, `tail`, `wings`, `body`).

### Wildlife Population & Hats
- **Polar bears (4 total — 2 mother+cub pairs):**
  - **Front pair (existing):** Mother bear (`makeBear(true)`, Santa hat, clickable) + cub (`makeBear(true)` with scaled cub hat) on `BEAR_C` (`OPEN - 6`, dist `46`, radii `13 × 5`).
  - **Coastal pair (new):** Second mother bear (`makeBear(true)`, Santa hat, also clickable) + cub (`makeBear(false)`) on a second coastal loop (`OPEN + 26`, dist `62`, radii `11 × 4.5`, phase-offset so the two pairs move independently).
  - `world.pick(x, y)` checks both mother bears' bounding spheres; `world.pokeBear(which)` (defaulting to whichever mother was clicked) lets either mother stop, turn toward the viewer, nod, and puff frost.
- **Arctic foxes (3 total):**
  - **Fox 1 (existing):** Right coastal rise (`OPEN + 52`, dist `30`, radii `14 × 4`, weave `1.0`) — wearing a scaled Santa hat on `head`.
  - **Fox 2 (new):** Left coastal rise (`OPEN - 38`, dist `38`, radii `12 × 3.8`, weave `0.9`, phase-offset) — wearing a scaled Santa hat on `head`.
  - **Fox 3 (new):** Cabin trail / pine edge (`BACK + 8`, dist `36`, radii `10 × 3.5`, weave `0.8`, phase-offset) — no hat.
- **Reindeer (7 total):**
  - Expand `HERD` from 3 to 7 entries spread around the snowy hills and pine clearing, avoiding the cabin (`dist > 13`), trail (`trailDist > 4`), and sea coast (`r < coastR - 6`). Because `pines()` already reads `HERD` to keep trees 7 m away from every reindeer home, the new reindeer automatically get clear grazing space.
  - 3 of the 7 reindeer wear scaled Santa hats nestled between their antlers on `head`.
- **Snowy owls (3 total):**
  - 1 original + 2 duplicates, all always visible (`visible = true`), driven by the perch-and-fly system below.

---

## 2. Always-Visible Perch-and-Fly Snowy Owls (`world3d.js`)

### Landmark Perches
Collect exact world-space perch positions (`{ x, y, z, yaw }`) during the `front()`, `behind()`, and `pines()` build steps:
1. **Pier lantern cap** (out front in the opening sea view).
2. **Signpost top knob** (`sign`).
3. **Cabin roof ridge (2 perches):** front gable peak and back ridge (clear of chimney smoke).
4. **Tall pine treetops (3–4 perches):** selected from `pines()` `spots` at `(sp[0], world.heightAt(sp[0], sp[1]) - 0.3 + topY * sp[2], sp[1])` spaced around the clearing.

### Deterministic Perch-and-Fly Cycle
- Remove the old `OWL_START / OWL_EVERY / OWL_LEN` visibility toggle; all 3 owls stay `visible = true` at all times.
- Assign each owl a disjoint/staggered ordered route of perches and cycle period (`~18–22 s` per leg: `~11–14 s` perched + `~6–8 s` in flight) engineered so no two owls occupy the same perch at the same time.
- **Perched state:** Owl sits on the perch coordinate; wings fold neatly against its sides (`wings[0].rotation.x ≈ -1.15`, `wings[1].rotation.x ≈ 1.15`); gentle breathing scale/bob and slow periodic head/body look-around.
- **Flight state:** Smooth cubic ease-in-out horizontal interpolation from perch A to perch B with a parabolic vertical lift (`+8` to `+14 m` above `Math.max(A.y, B.y)`) so owls clear all pines and the cabin roof. Heading aligns to the horizontal travel tangent (`faceAz`), with gentle pitch into climb/descent, active wingbeats during climb/cruise, gliding on approach, and smooth wing fold on touchdown.
- **Reduced motion (`calm`):** All 3 owls remain visibly perched on their starting landmarks.
- **`world.skyBusy(t, eve)`:** Returns `true` when any owl is currently in flight (so looking straight up renders flying owls) or when `eve` is active; returns `false` when all owls are perched low and `eve` is inactive.

---

## 3. Placeholder Loading Screen (`app.js`, `app.css`)

- Add a `.po-loading` overlay inside the app's `root` element in `app.js` containing centered text `"PLACEHOLDER"` (and a `data-progress` attribute updated with `0..1` build progress so a future custom loading animation can hook in cleanly without rewriting lifecycle wiring).
- Styled in `app.css` strictly under `.app-polar-observatory .po-loading` using existing CSS custom properties (`--bg`, `--ink`, `--font-mono` / `--font-display`).
- **Lifecycle:**
  - Visible immediately on `mount()` (covers the 2D-to-3D build phase).
  - Updated as `world3d.step()` advances through its build steps (expose `world.progress` returning `next / steps.length`).
  - Auto-dismisses (adds `.is-done`, fades out over `250ms` or instantly under `reducedMotion`, then hides `pointer-events: none; visibility: hidden`) as soon as `world3d.ready` or `world3d.failed` becomes true.
  - On software WebGL (used by `npm run check`), `buildSoon()` finishes all steps synchronously and immediately dismisses `.po-loading` so screenshots capture the live 3D scene.

---

## 4. Performance Optimizations (`world3d.js`, `app.js`)

1. **Shared animal & hat geometries/materials:** Eliminates duplicate loft geometry builds and reduces material/program switches across all 14+ wildlife instances and hats.
2. **HiDPI DPR cap (`1.5`):** Change `aim(s, renderer, 2)` to `aim(s, renderer, 1.5)` in `world.render()`, cutting fragment shader fill by ~44% on Retina/2× screens with negligible visual difference.
3. **Throttle offscreen `aurMap` reflection pass:** Track a frame counter (`aurMapFrame`); re-render `aurMap` on frame 0 and every 3rd frame thereafter (~20 Hz at 60 fps), since aurora curtains drift slowly.
4. **Skip `bobFloes(t)` when sea is out of view:** Check `s.f[2]` (camera forward up-component) — when looking steeply upward so the horizon/sea is below the viewport, skip rebuilding floe `InstancedMesh` matrices.
5. **Eliminate per-frame allocations & redundant matrix updates:**
   - Replace allocating array returns in `animate(s)` hot paths (`walkLoop`, `loopPoint`, `teamAt`) with preallocated scratch arrays/vectors.
   - Only call `bear.group.updateMatrixWorld(true)` when a bear is poked or actively breathing frost, and at most once per bear per frame.

---

## 5. Verification Plan

- Run `npm run check -- --app polar-observatory` and verify 0 console errors, 0 contract violations, 0 raw-color/unscoped-CSS violations, 0 cleanup leaks, and clean pass on both laptop and projector viewports.
- Inspect `.check/` screenshots to confirm the loading overlay dismissed cleanly, bears/foxes/reindeer with Christmas hats are visible and grounded, and the perched/flying snowy owls look natural.
