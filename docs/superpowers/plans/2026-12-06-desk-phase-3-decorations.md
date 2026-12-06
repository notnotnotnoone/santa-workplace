# Desk Phase 3a: Shared Style, Model Pipeline and the Table Decorations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, show Jeramy the named screenshots, ask the named question, and wait.

**Goal:** Santa's desk gets its first real, chunky Christmas Decorations (a steaming mug, a small tree, a snow globe with drifting snow, piles of presents, a letter with a feather pen and ink pot), made in Blender and loaded through shared materials, so the desk starts to look like Santa is busy wrapping presents.

**Architecture:** `core/desk3d/style.js` owns every desk colour and caches one shared material per name. Blender Python scripts (`tools/models/<name>.py`) build each model; `tools/models.mjs` runs Blender headless and wraps the `.glb` into a committed classic script `core/desk3d/models/<name>.js` that registers it with `core/desk3d/models.js`, which parses it with `THREE.GLTFLoader` and swaps in the shared materials. `core/desk3d/decorations.js` places the Decorations, falls back to code-built placeholders, and runs the two small effects (steam, snow) on the scene's frame loop.

**Tech Stack:** Three.js 0.187 (vendored global `THREE`, with `GLTFLoader` and `RoundedBoxGeometry`), classic-script JS, headless Blender (Python, `bpy`, `mathutils.bvhtree`), Node (`tools/models.mjs`), the Playwright check (`tools/check.mjs`).

**Spec:** [docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md](../specs/2026-12-05-desk-phase-3-style-design.md) (Daniel's look) plus Jeramy's decisions below. This plan replaces the order of tasks 3.1 to 3.4 in [2026-12-05-desk-phase-3-style-pass.md](2026-12-05-desk-phase-3-style-pass.md): Decorations come first; the warm timber room, the light strings and the App Objects follow in later plans.

## Jeramy's decisions (2026-12-06)

- Do the table Decorations first: a coffee mug with steam, a small Christmas tree on the table, a snow globe with snow floating inside, presents, and a sheet of paper with a feather pen.
- Lots of wrapping paper with the App Objects scattered on it comes later, with the App Objects (how much it covers is still open).
- Later, maybe: a grab with Santa's glove (phase 7, the arm) and Santa writing on the paper when the desk opens (phase 4). Not in this plan, but the letter sits where a writing animation can be seen.

## Global Constraints

- Everything runs from a double-clicked `index.html`: no network, no CDNs, no module imports. Generated model files are classic scripts.
- Medium-poly, chunky, rounded, slightly exaggerated shapes with soft bevels; never low-poly, never photoreal. Shading baked into vertex colours (greyscale occlusion), hue from the shared palette; no textures on models. No cartoon outlines, no cel banding.
- Palette: classic multicolour (deep timber, red and cream accents, gold, pine green). Starting hexes are in Task 1; tune at the checkpoint.
- Decorations may animate (steam, drifting snow) but never respond to the visitor: no `userData.slotId`, never picked, no label.
- Reduced motion: steam and snow hold still. Nothing moves while the scene is stopped (an App is open).
- Each model `<= 6000` triangles; all Decorations together `<= 24000` triangles and `<= 40` meshes; each generated `core/desk3d/models/<name>.js` `<= 400 KB`.
- The Outside, the window opening (`NOEL.desk3d.opening`), `apps/**` and `core/desk3d/outside*.js` are not edited.
- `NOEL.desk3d.PLACEHOLDER` and `NOEL.desk3d.material` keep working (phase 2's clock, barometer, inspect and Toys read them).
- The room's own colours stay as they are in this plan (the room restyle is the next plan).
- Blender: `BLENDER` env var, else `/Applications/Blender.app/Contents/MacOS/Blender` (5.1.0 on Jeramy's Mac), else Daniel's `C:\projects\tools\blender\blender-5.3.0-windows-x64\blender.exe`. The repo pins 5.3.0; the PR says the models were made with 5.1.0.
- Commits go on branch `desk/phase-3` in the worktree `.claude/worktrees/desk-phase-3`. Never push without Jeramy's yes.

## Review Focus

1. **A model file is broken or missing:** that Decoration falls back (code-built tree or presents, nothing for the others), one `console.warn` starting `[NOEL] model <name>`, never a console error. *(Task 2, Task 3)*
2. **Someone edits a model script but forgets `npm run models`:** the check fails with "run npm run models". *(Task 2)*
3. **Reduced motion:** steam and snow positions do not change at all. *(Task 3, Task 4)*
4. **An App is opened, then put down:** steam and snow freeze while it is open and carry on without a jump. *(Task 3)*
5. **Every Spot filled (`FULL_ROSTER`):** no Decoration hides any Object or label from the Seat. *(Task 3, Task 4)*

---

### Task 1: Shared style module

**Files:**
- Create: `core/desk3d/style.js`
- Modify: `core/desk3d/desk3d.js` (the `PLACEHOLDER` table moves into `style.js`; `NOEL.desk3d.PLACEHOLDER` becomes the same object as `style.palette`), `core/desk3d/objects.js` (`material()` becomes `style.material`), `core/desk3d/room.js` (materials and light colours from `style`), `index.html` (script tag for `style.js` right after `desk3d.js`)
- Test: `tools/check.mjs` (3d branch, core-only, after the layout test)

**Interfaces:**
- Produces:
  - `NOEL.desk3d.style.palette: { [name: string]: string }` (hex). Every old `PLACEHOLDER` key with its old value, plus: `bulbRed '#c8323a'`, `bulbGold '#e8b84a'`, `bulbGreen '#3f8f4e'`, `bulbBlue '#3a6fc4'`, `wire '#2b2b2b'`, `snow '#f7f9fc'`, `brass '#c9a24a'`, `cream '#f0e6d2'`, `red '#b3262e'`, `timber '#6e4529'`, `pine '#2f6b3f'`, `gold '#d9a640'`, `coffee '#4a2a1a'`, `steam '#f4efe6'`, `glass '#dfeef5'`, `giftRed '#b8323a'`, `giftCream '#efe4cc'`, `giftGreen '#3e6e4a'`, `letter '#f1e6cc'`, `ink '#232a3a'`, `quill '#f4f1ea'`.
  - `NOEL.desk3d.style.material(name: string, opts?: { vertexColors?: boolean }): THREE.MeshStandardMaterial`: cached by `name` plus `opts.vertexColors`; colour from `palette[name]`; unknown name: `console.warn('[NOEL] style: no colour "' + name + '"')` once and the `app` colour. A `PRESET` table in the same file gives per-name extras: `glass: { transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }`, `coffee: { roughness: 0.25 }`; default `roughness: 0.7, metalness: 0`.
  - `NOEL.desk3d.style.register(name: string, material: THREE.Material): THREE.Material` (for materials made elsewhere, such as the effects' point materials) and `NOEL.desk3d.style.isShared(material: THREE.Material): boolean`.
  - `NOEL.desk3d.material === NOEL.desk3d.style.material` (keeps clock, barometer, inspect and Toy code working).

- [ ] **Step 1: Branch and tools.** The worktree and branch already exist. Run `npm ci` in the worktree once (the check needs Playwright).
- [ ] **Step 2: Write the failing test** `Desk style` in the 3d branch (core-only):
  - every key listed above is in `style.palette`; `NOEL.desk3d.PLACEHOLDER === NOEL.desk3d.style.palette`;
  - `style.material('wall') === style.material('wall')`; `style.material('wall', { vertexColors: true }) !== style.material('wall')`; `style.material('glass').transparent === true`;
  - `NOEL.desk3d.material('app') === style.material('app')` and `style.isShared(style.material('app'))`.
- [ ] **Step 3: Run** `npm run check`. Expected: `✗ Desk style … NOEL.desk3d.style is undefined`.
- [ ] **Step 4: Implement** `style.js` and the three edits. `room.js` uses `style.material(...)` for its meshes and `style.palette` for its light colours; values unchanged.
- [ ] **Step 5: Run** `npm run check`. Expected: PASS, and `.check/` screenshots of the 3D desk look the same as before.
- [ ] **Step 6: Commit** `Desk 3D: shared style module (palette and one material per name)`.

---

### Task 2: Model pipeline and the first model (the mug)

**Files:**
- Create: `tools/models.mjs`, `tools/models/common.py`, `tools/models/mug.py`, `core/desk3d/models.js`, `core/desk3d/models/mug.js` (generated, committed)
- Modify: `package.json` (script `"models": "node tools/models.mjs"`), `index.html` (`models.js` after `style.js`, then `models/mug.js`), `tools/check.mjs`

**Interfaces:**
- Consumes: `style.material`, `style.palette`.
- Produces:
  - `NOEL.desk3d.models.register(name: string, glbBase64: string, meta: { source: string, sha256: string, blender: string }): void`, `.has(name): boolean`, `.names(): string[]`, `.meta(name): meta | null`, `.load(name): Promise<THREE.Group>`. `load` decodes base64 to an `ArrayBuffer`, calls `new THREE.GLTFLoader().parse(buffer, '', ok, fail)`, and gives every mesh `style.material(<its glTF material name>, { vertexColors: !!mesh.geometry.attributes.color })`, disposing the loader's own material. A rejection carries the reason; callers warn.
  - `node tools/models.mjs [name ...]` (all scripts when none given) runs `<blender> -b --factory-startup --python tools/models/<name>.py -- <tmp>.glb`, then writes `core/desk3d/models/<name>.js` as one line of comment (`/* Generated by tools/models.mjs from tools/models/<name>.py. Do not edit. */`) and one `NOEL.desk3d.models.register(...)` call. `sha256` = SHA-256 hex of the bytes of `tools/models/common.py` followed by the bytes of `tools/models/<name>.py`. `blender` = the version Blender prints. It prints each model's triangle count and file size.
  - `node tools/models.mjs --self-test` builds one `rounded_box` through `common.py`, exports it to a temp `.glb`, checks the file starts with `glTF`, and exits 0.
  - `tools/models/common.py`: `reset()`, `mat(name) -> bpy.types.Material` (material named after a palette key), `rounded_box(name, size, bevel, material)`, `lathe(name, profile: list[(r, z)], segments, material)`, `bake_ao(objects, rays=32, distance=0.06, floor=0.6)`, `export_glb(path)`. Models are built in metres, standing on z = 0, centred on x = y = 0, front facing Blender −Y (it becomes +z, toward the Seat).
  - `bake_ao`: one `mathutils.bvhtree.BVHTree` over all `objects` in world space; per vertex, `rays` cosine-weighted hemisphere rays around the vertex normal from a fixed seed (`random.Random(7)`), occlusion = hit fraction within `distance`; stores `floor + (1 - floor) * (1 - occlusion)` as greyscale in a `FLOAT_COLOR`, `POINT` attribute named `Color`, made active. Deterministic.
  - `export_glb`: selected meshes only, `export_format='GLB'`, `export_yup=True`, `export_apply=True`, `export_normals=True`, `export_materials='EXPORT'`, `export_vertex_color='ACTIVE'`, no cameras or lights.

- [ ] **Step 1: Write the failing tests** in the 3d branch (core-only), named `Desk models`:
  - for each `tools/models/*.py` except `common.py`: `NOEL.desk3d.models.has(name)`; `models.meta(name).sha256` equals the hash computed in Node as above (on mismatch: `fail('models', name + ' is stale: run npm run models')`); the generated `.js` is `<= 400 * 1024` bytes;
  - `await NOEL.desk3d.models.load('mug')` gives a group whose triangle count is `<= 6000`, whose every mesh material passes `style.isShared`, and whose meshes carry a `color` attribute.
  - A separate page, named `Model fallback`: `page.route('**/core/desk3d/models/mug.js', r => r.fulfill({ contentType: 'text/javascript', body: 'NOEL.desk3d.models.register("mug", "AAAA", { source: "x", sha256: "x", blender: "x" });' }))`, load `?desk=3d`; `models.load('mug')` rejects, and the page logs no console errors.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk models … NOEL.desk3d.models is undefined`.
- [ ] **Step 3: Implement** `core/desk3d/models.js`.
- [ ] **Step 4: Implement** `tools/models.mjs` and `tools/models/common.py`, then run `node tools/models.mjs --self-test`. Expected: exit 0.
- [ ] **Step 5: Write `tools/models/mug.py`:** a chunky cream mug (`cream`), about 0.095 m tall and 0.04 m radius, thick rounded rim, a red band (`red`) round the middle, a fat rounded handle on the right, coffee (`coffee`) a little below the rim. Lathe body, torus-like handle, `bake_ao`, export.
- [ ] **Step 6: Generate and verify.** `npm run models -- mug`, then `npm run check`. Expected: PASS.
- [ ] **Step 7: Commit** `Desk 3D: Blender model pipeline and the mug`.

---

### Task 3: Decorations on the desk, with steam on the mug

**Files:**
- Create: `core/desk3d/decorations.js`
- Modify: `core/desk3d/objects.js` (keep `tree()` and `presents()` as `NOEL.desk3d.placeholderTree()` / `NOEL.desk3d.placeholderPresents()`; remove its `buildDecorations`), `core/desk3d/desk3d.js` (mount builds the Decorations, registers their frame, adds `_debug.decorations`, `_debug.fx` and `NOEL.desk3d.decorationsReady`), `index.html` (`decorations.js` after `objects.js`), `tools/check.mjs`

**Interfaces:**
- Consumes: `models.has/load`, `style.material/register`, `placeholderTree()`, `placeholderPresents()`, `scene.onFrame`.
- Produces:
  - `NOEL.desk3d.buildDecorations(scene: THREE.Scene): { ready: Promise<void>, frame(dt: number): void, debug(): DecorationInfo[], fx(): { steam: number[], snow: number[] } }` where `DecorationInfo = { name: string, model: boolean, at: [number, number, number], triangles: number, meshes: number }`. `ready` resolves once every model has loaded or fallen back (never rejects).
  - A `DECORATIONS` table at the top of `decorations.js`: `{ name, model, at: [x, y, z], rotY, scale?, fx? }`, `y` the surface it stands on (desk 0.75, sill 0.84). Starting places for this task: `mug` at `[0.66, 0.75, 0.40]`, `rotY -0.4`, `fx: 'steam'`; `presents` at the two side Spots (`sideLeft`, `sideRight`, their `x, z, rotY`), using the placeholder until Task 4 adds the model.
  - Every Decoration's meshes get `userData.decoration = name`; none gets `userData.slotId`.
  - `fx().steam`: each steam puff's current height above the cup (m).
  - `NOEL.desk3d._debug.decorationOutlines(): { name: string, points: [number, number][], near: number, far: number }[]`: each Decoration's screen outline from the resting view, measured like `_debug.layout` measures Objects (bounding-box corners of every mesh, in CSS px; depth range along the view).
  - Steam: one `THREE.Points` of 8 puffs on a soft round canvas sprite, material registered as `steam`, `transparent`, `depthWrite: false`. Each puff lives 2.6 s, rises 0.11 m from the coffee, sways ±0.012 m, grows 0.025 to 0.06 m, fades in then out (peak opacity 0.35); puffs start evenly staggered. Reduced motion (`matchMedia('(prefers-reduced-motion: reduce)')`): three puffs drawn at fixed heights, never moving.
  - On a model failure: `console.warn('[NOEL] model ' + name + ' failed: ' + reason)`, then the placeholder (tree, presents) or nothing.

- [ ] **Step 1: Write the failing tests** in the 3d branch (core-only), named `Desk decorations`:
  - after `await NOEL.desk3d.decorationsReady`: `_debug.decorations()` has `mug` with `model === true`; no mesh with `userData.decoration` has `userData.slotId`;
  - the mug's centre, projected from the resting view, is inside the viewport (both viewports);
  - overlap with `FULL_ROSTER`: add each Decoration's outline (the same `onScreen` measure the layout debug uses, exposed as `_debug.decorationOutlines()` returning `{ name, points, near, far }[]` from the resting view) to the existing full-desk test; a Decoration may overlap an Object or label only if it lies wholly behind it (`deco.near >= other.far`), otherwise `fail('layout @ ' + vp.name, name + ' hides ' + other)`;
  - totals: sum of `triangles <= 24000`, sum of `meshes <= 40`;
  - motion: two reads of `_debug.fx().steam` 1.5 s apart differ by more than 0.002 for some puff.
  - New block with `browser.newContext({ reducedMotion: 'reduce' })`, named `Desk decorations, reduced motion`: two reads 1.5 s apart are identical.
  - In the existing pick-up walkthrough, after the App opens: two reads of `fx().steam` 0.5 s apart are identical; after Put down, a read 0.5 s later differs from the frozen value by no more than 0.03 per puff (no jump).
  - In `Model fallback`: `_debug.decorations()` shows `mug` with `model === false`, and exactly one console warning starting `[NOEL] model mug`.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk decorations … _debug.decorations is not a function`.
- [ ] **Step 3: Implement** `decorations.js` and the edits in `objects.js` and `desk3d.js`.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS. Look at `.check/` 3d screenshots: the mug sits front-right with steam.
- [ ] **Step 5: CHECKPOINT: the mug.** Show the 3d laptop and projector screenshots. Ask Jeramy: "Is this the right chunky look for the mug and the steam before I make the rest?"
- [ ] **Step 6: Commit** `Desk 3D: Decorations module and the steaming mug`.

---

### Task 4: The tree, the snow globe, the presents, and the letter with the feather pen

**Files:**
- Create: `tools/models/tree.py`, `tools/models/snow-globe.py`, `tools/models/presents.py`, `tools/models/letter.py`, their generated `core/desk3d/models/<name>.js`
- Modify: `core/desk3d/decorations.js` (table rows and the snow effect), `index.html` (the four model scripts after `models/mug.js`), `tools/check.mjs`

**Interfaces:**
- Consumes: Task 3's `DECORATIONS` table and `fx()`.
- Produces: `fx().snow`: each flake's current height inside the globe (m). Table rows (starting places; tune from screenshots, keeping the Task 3 overlap test green):
  - `tree` at `[0.70, 0.75, -0.56]`, `rotY -0.2` (back right, between the back-row Spots);
  - `snow-globe` on the sill at `[0.62, 0.84, -1.0]`, `fx: 'snow'`;
  - `presents` on `sideLeft` and `sideRight` (one model, the two rows turned differently);
  - `letter` at `[-0.62, 0.75, 0.38]`, `rotY 0.25` (front left, in plain view, for a later writing animation).
- Models (built like the mug: chunky, soft bevels, `bake_ao`):
  - **tree:** about 0.32 m tall, three fat rounded tiers (`pine`), a timber pot (`timber`), a gold star (`gold`), about ten baubles (`red`, `gold`).
  - **snow-globe:** a glass sphere (`glass`) of radius 0.055 on a timber base (`timber`, about 0.035 m tall) with a brass rim (`brass`); inside, a tiny pine (`pine`) on a snow mound (`snow`).
  - **presents:** four rounded boxes of different sizes, two stacked, in `giftRed`, `giftCream` and `giftGreen`, ribbon bands and fat bows in `gold`.
  - **letter:** a slightly curled sheet (`letter`, about 0.15 × 0.21 m), a round ink pot (`ink`), and a curved feather quill (`quill`) resting across the sheet with its tip in the pot.
  - Snow: one `THREE.Points` of 36 flakes (size 0.004 m, material registered as `snowFlakes`, colour `snow`) inside a sphere of 0.8 × the glass radius, drifting down at 0.012 m/s while slowly swirling round the globe's axis (0.25 rad/s) and rising again from the bottom when they reach the mound. Reduced motion: flakes still, resting low in the globe.

- [ ] **Step 1: Extend the tests** in `Desk decorations`: `tree`, `snow-globe`, `presents` and `letter` each appear with `model === true`; `tree`, `snow-globe` and `letter` centres are inside the viewport from the resting view; snow moves (some flake by more than 0.002 in 1.5 s); in the reduced-motion block, snow is identical across 1.5 s; the totals still hold.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk decorations … tree is missing`.
- [ ] **Step 3: Write the four model scripts** and run `npm run models`.
- [ ] **Step 4: Add the rows and the snow effect** to `decorations.js`; place them from screenshots.
- [ ] **Step 5: Run** `npm run check`. Expected: PASS.
- [ ] **Step 6: CHECKPOINT: the desk with all its Decorations.** Show the 3d laptop and projector screenshots and a screenshot with the head turned right. Ask Jeramy: "Is anything too big, too small, crowded or in the wrong place?"
- [ ] **Step 7: Commit** `Desk 3D: tree, snow globe, presents and the letter`.

---

### Task 5: Finish

- [ ] **Step 1: Whole-branch review** of `origin/main..desk/phase-3` against this plan and Daniel's spec.
- [ ] **Step 2: Run** `npm run check` and `npm run pack`. Expected: PASS, `dist/` builds.
- [ ] **Step 3: Hand test:** open `index.html?desk=3d` from disk; turn the head both ways; open and put down an App; watch the steam and snow.
- [ ] **Step 4: Ask Jeramy** whether to push `desk/phase-3` and open a PR. The PR description says: core files touched (`core/desk3d/**`, `tools/**`, `index.html`, `package.json`), models made with Blender 5.1.0 (repo pins 5.3.0), and the order change from Daniel's plan (Decorations first).
