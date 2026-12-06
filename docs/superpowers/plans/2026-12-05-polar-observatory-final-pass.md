# Polar Observatory Final Review Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand Polar Observatory's wildlife with shared-asset duplicates and Christmas hats, keep snowy owls continuously visible via perch-and-fly cycles, add a `"PLACEHOLDER"` loading overlay wired to the 3D build lifecycle, and optimize rendering/per-frame work.

**Architecture:** All changes live inside `apps/polar-observatory/` (`world3d.js`, `app.js`, `app.css`). Procedural animal/hat geometries and materials are cached once per `world3d` instance; landmark perches are collected during scene construction for deterministic owl flights; rendering optimizations throttle offscreen reflections, cap DPR at `1.5`, skip offscreen floe updates, and remove per-frame allocations; `app.js` mounts a `.po-loading` overlay that auto-dismisses when `world3d.ready` or `world3d.failed`.

**Tech Stack:** Classic vanilla JS (ES5/ES6 compatible, no modules), Three.js (UMD in `vendor/`), CSS custom properties, Playwright verification via `npm run check -- --app polar-observatory`.

## Global Constraints

- Stay strictly inside `apps/polar-observatory/` (`world3d.js`, `app.js`, `app.css`).
- No `import`/`export`, no `fetch`/XHR, no external network requests.
- All CSS selectors scoped under `.app-polar-observatory`; raw colour literals only inside the `.app-polar-observatory` palette block.
- Every listener, timer, animation frame, and GPU resource cleaned up via `ctx` / `world.dispose()`.
- Loading overlay must auto-dismiss on `world3d.ready` / `world3d.failed` (no click-to-enter splash) and clear cleanly for `npm run check`.

---

### Task 1: Shared Animal & Hat Cache + Expanded Ground Wildlife

**Files:**
- Modify: `apps/polar-observatory/world3d.js:338-343,416,745-827,998-1113,1481-1490,1737-1771,1790-1882`
- Modify: `apps/polar-observatory/app.js:1748-1755`

**Interfaces:**
- Produces: cached `getHatAssets()`, `getBearAssets()`, `getFoxAssets()`, `getReindeerAssets()`, `getOwlAssets()`; `makeHat(scale, pos, rotZ)`; `makeBear(hat)`; `makeFox(hat)`; `makeReindeer(hat)`; `world.pick(x, y)` returning `'bear:0'` / `'bear:1'` / `null`; `world.pokeBear(which)`.

- [ ] **Step 1:** Add shared asset cache helpers inside `create()` in `apps/polar-observatory/world3d.js` so `makeHat`, `makeBear`, `makeFox`, `makeReindeer`, and `makeOwl` reuse `BufferGeometry` and `MeshStandardMaterial` instances (all registered with `keep()`).
- [ ] **Step 2:** Update `makeHat(scale, pos, rotZ)`, `makeFox(hat)`, and `makeReindeer(hat)` so cute scaled Christmas hats mount cleanly on both mother bears, the front cub, 2 of 3 foxes, and 3 of 7 reindeer (tucked between antlers).
- [ ] **Step 3:** Expand `HERD` from 3 to 7 reindeer spots (clear of cabin, trail, and coast), spawn 2 polar bear pairs (`bearPairs`: front pair + second coastal pair at `OPEN + 26`, dist `62`), and 3 arctic foxes (`foxes`: right rise, left coastal rise, cabin/pine edge).
- [ ] **Step 4:** Update `world.pick(x, y)` and `world.pokeBear(which)` to support clicking either mother bear, and update `bearAt()` in `apps/polar-observatory/app.js` to pass the picked bear id.
- [ ] **Step 5:** Run `npm run check -- --app polar-observatory` and commit.

---

### Task 2: Always-Visible Perch-and-Fly Snowy Owls

**Files:**
- Modify: `apps/polar-observatory/world3d.js:338-343,1491-1772,1803-1896`

**Interfaces:**
- Consumes: `makeOwl()` from Task 1.
- Produces: `perches` array collected in `pines()`, `front()`, and `behind()`; 3 always-visible `owls` with deterministic perch-and-fly routes; updated `world.skyBusy(t, eve)`.

- [ ] **Step 1:** Collect exact world-space landmark perches (`{ x, y, z, yaw }`) during `pines()` (4 tall pine treetops), `front()` (pier lantern cap), and `behind()` (signpost top knob + 2 cabin roof ridge points clear of chimney smoke).
- [ ] **Step 2:** Spawn 3 snowy owls in `wildlife()`, all `visible = true` permanently (removed from the `hidden` compile list), each assigned a staggered non-colliding perch route and leg timing (`~11–14 s` perched + `~6–8 s` flying).
- [ ] **Step 3:** Implement deterministic perch-and-fly animation in `animate(s)`: folded wings + breathing + look-around while perched; smooth cubic horizontal ease + parabolic vertical lift (`+8..14 m` clearance) + tangent heading + climb flap / approach glide while flying; visibly perched on starting landmarks under `calm`.
- [ ] **Step 4:** Update `world.owlAt(t)` and `world.skyBusy(t, eve)` to check whether any of the 3 owls is currently mid-flight.
- [ ] **Step 5:** Run `npm run check -- --app polar-observatory` and commit.

---

### Task 3: Performance Optimizations

**Files:**
- Modify: `apps/polar-observatory/world3d.js:338-343,1814-1988,2041-2084`

**Interfaces:**
- Consumes: `world.render(s)` and `animate(s)` from Tasks 1–2.

- [ ] **Step 1:** Change `aim(s, renderer, 2)` to `aim(s, renderer, 1.5)` in `world.render()`.
- [ ] **Step 2:** Add `aurMapFrame = 0` counter so `aurMap` only re-renders when `aurMapFrame++ % 3 === 0` (always rendered on frame 0).
- [ ] **Step 3:** Skip `bobFloes(t)` in `world.render(s)` when `s.f[2] > 0.42` (looking steeply upward with sea out of view).
- [ ] **Step 4:** Eliminate per-frame array allocations in `animate(s)` by using scratch 2-element/4-element arrays in `loopPointInto`, `walkLoop`, and `teamAtInto`, and only call `updateMatrixWorld(true)` once per bear pair when poked or actively breathing frost.
- [ ] **Step 5:** Run `npm run check -- --app polar-observatory` and commit.

---

### Task 4: Placeholder Loading Screen + Verification

**Files:**
- Modify: `apps/polar-observatory/world3d.js:333,1990-2002`
- Modify: `apps/polar-observatory/app.js:317-396,552-565,2228-2246`
- Modify: `apps/polar-observatory/app.css:75-110`

**Interfaces:**
- Produces: `world.progress` (`0..1`) in `world3d.js`; `.po-loading` overlay with `"PLACEHOLDER"` text and `data-progress` attribute in `app.js` / `app.css`.

- [ ] **Step 1:** Expose `world.progress = 0` on `world` in `world3d.js`, updated to `next / steps.length` inside `world.step()`.
- [ ] **Step 2:** Add `<div class="po-loading" role="status" aria-live="polite" data-progress="0"><span class="po-loading-text">PLACEHOLDER</span></div>` to `root.innerHTML` in `app.js`, and style `.app-polar-observatory .po-loading` in `app.css` using `--obs-sky`, `--obs-ivory`, and `--font-display`.
- [ ] **Step 3:** Add `syncLoading()` in `app.js` that updates `data-progress` and adds `.is-done` (fading out over `250ms`, or instant under `calm` / software WebGL) as soon as `world3d.ready` or `world3d.failed` is true (or if script loading fails). Call it from `buildSoon()` and `ctx.frame()`.
- [ ] **Step 4:** Run `npm run check -- --app polar-observatory`, inspect `.check/` screenshots at laptop & projector sizes, and commit.
