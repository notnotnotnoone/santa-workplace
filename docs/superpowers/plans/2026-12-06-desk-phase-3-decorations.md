# Desk Phase 3a: Shared Style, Model Pipeline and Santa's Busy Desk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, show Jeramy the named screenshots, ask the named question, and wait.

**Goal:** Santa's desk looks like Santa is busy wrapping presents and writing: a big steaming mug, a miniature tree, a snow globe, piles of presents, a letter with a feather quill, and a messy spread of wrapping paper, ribbon, letters, Santa's list and snacks, all loaded through shared materials and fast enough for an old laptop.

**Architecture:** `core/desk3d/style.js` (done) owns every colour and one shared material per name. Chunky solid pieces are Blender models: `tools/models/<name>.py` → `tools/models.mjs` runs Blender headless → a committed classic script `core/desk3d/models/<name>.js` registers the `.glb` with `core/desk3d/models.js`, which parses it with `THREE.GLTFLoader` and swaps in the shared materials. Printed paper goods are built in code by `core/desk3d/paper.js` with small code-drawn canvas prints. `core/desk3d/decorations.js` holds the PLACES table, builds every piece, hides raised pieces whose Spot an Object has taken, and runs the steam and snow on the frame loop.

**Tech Stack:** Three.js 0.187 (vendored global `THREE`, with `GLTFLoader` and `RoundedBoxGeometry`), classic-script JS, headless Blender (Python, `bpy`, `mathutils.bvhtree`), Node (`tools/models.mjs`), the Playwright check (`tools/check.mjs`).

**Spec:** [docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md](../specs/2026-12-05-desk-phase-3-style-design.md) (Daniel's look) plus Jeramy's decisions below. **Visual spec: the approved preview** (git-ignored, on this machine): `.superpowers/sdd/2026-12-06-desk-phase-3-decorations/preview/stand-ins.js` (every piece's shape, colours, prints, the `PLACES` table, the steam and snow code) and its shots in `preview/shots/` (`desk-rest.png` is the approved view). The real pieces match the stand-ins' look and places; they are lighter, with soft baked shading. This plan replaces the order of tasks 3.1 to 3.4 in [2026-12-05-desk-phase-3-style-pass.md](2026-12-05-desk-phase-3-style-pass.md); the warm timber room, the light strings and the App Objects follow in later plans.

## Jeramy's decisions (2026-12-06)

- Decorations first. After seeing the preview: everything bigger except the tree (a miniature); the steam floats ("really, really good": keep the preview's steam exactly); the desk is messy so Santa looks like he is working hard; the snow globe sits on the desk, bigger, in the back-right corner beside the tree.
- Approved view: `preview/shots/desk-rest.png`.
- Later, maybe: a grab with Santa's glove (phase 7, the arm) and Santa writing on the letter when the desk opens (phase 4). Not in this plan.

## Global Constraints

- Everything runs from a double-clicked `index.html`: no network, no CDNs, no module imports, no image files. Generated model files are classic scripts.
- Chunky, rounded, slightly exaggerated shapes with soft bevels; never low-poly, never photoreal. Blender models carry soft occlusion shading as greyscale vertex colours; their hue comes from the shared palette.
- Decorations may animate (steam, drifting snow) but never respond to the visitor: no `userData.slotId`, never picked, no label.
- Reduced motion: steam and snow hold still. Nothing moves while the scene is stopped (an App is open).
- No Decoration may hide any part of an Object or its handwritten label from the Seat, with the real roster or with every Spot filled (`FULL_ROSTER`).
- Budget, with the real roster: all Decorations together `<= 60000` triangles and `<= 80` meshes, plus `<= 16` steam sprites; each Blender model `<= 8000` triangles (merge pieces per material inside a model); each generated `core/desk3d/models/<name>.js` `<= 400 KB`.
- The Outside, the window opening (`NOEL.desk3d.opening`), `apps/**` and `core/desk3d/outside*.js` are not edited. `NOEL.desk3d.PLACEHOLDER` and `NOEL.desk3d.material` keep working.
- The room's own colours stay as they are (the room restyle is the next plan).
- Blender: `BLENDER` env var, else `/Applications/Blender.app/Contents/MacOS/Blender` (5.1.0 on Jeramy's Mac), else Daniel's `C:\projects\tools\blender\blender-5.3.0-windows-x64\blender.exe`. The repo pins 5.3.0; the PR says the models were made with 5.1.0.
- Commits go on branch `desk/phase-3` in the worktree `.claude/worktrees/desk-phase-3`. Never push without Jeramy's yes.
- The check has a known load-sensitive flake in the Polar Observatory put-down chain (it also fails on the base commit under heavy load). Compare a failure against the base before blaming a change; never "fix" it in this plan.

## Review Focus

1. **A model file is broken or missing:** that piece falls back (code-built tree or presents, nothing for the others), one `console.warn` starting `[NOEL] model <name>`, never a console error. *(Task 2, Task 3)*
2. **Someone edits a model script but forgets `npm run models`:** the check fails with "run npm run models". *(Task 2)*
3. **A new App lands on a Spot where clutter lies** (Polar Expedition is coming): raised clutter on that Spot disappears, and nothing hides the new Object or its name. *(Task 3)*
4. **Reduced motion, or an App opened then put down:** steam and snow hold still, then carry on without a jump. *(Task 3, Task 4)*
5. **An old laptop:** the budget holds with the real roster. *(Task 3, Task 5)*

---

### Task 1: Shared style module — DONE (commit ee061af)

`NOEL.desk3d.style.palette`, `style.material(name, { vertexColors })` (cached, PRESET table), `style.register(name, material)`, `style.isShared(material)`; `NOEL.desk3d.PLACEHOLDER === style.palette`; `NOEL.desk3d.material === style.material`. Old keys keep roughness 1; Decoration keys roughness 0.6.

---

### Task 2: Model pipeline and the first model (the mug)

**Files:**
- Create: `tools/models.mjs`, `tools/models/common.py`, `tools/models/mug.py`, `core/desk3d/models.js`, `core/desk3d/models/mug.js` (generated, committed)
- Modify: `package.json` (script `"models": "node tools/models.mjs"`), `index.html` (`models.js` after `style.js`, then `models/mug.js`), `core/desk3d/style.js` (palette retune below), `tools/check.mjs`

**Interfaces:**
- Consumes: `style.material`, `style.palette`, `style.isShared`.
- Produces:
  - `NOEL.desk3d.models.register(name: string, glbBase64: string, meta: { source: string, sha256: string, blender: string }): void`, `.has(name): boolean`, `.names(): string[]`, `.meta(name): meta | null`, `.load(name): Promise<THREE.Group>`. `load` decodes base64 to an `ArrayBuffer`, calls `new THREE.GLTFLoader().parse(buffer, '', ok, fail)`, and gives every mesh `style.material(<its glTF material name>, { vertexColors: !!mesh.geometry.attributes.color })`, disposing the loader's own material. A rejection carries the reason; callers warn.
  - `node tools/models.mjs [name ...]` (all scripts when none given) runs `<blender> -b --factory-startup --python tools/models/<name>.py -- <tmp>.glb`, then writes `core/desk3d/models/<name>.js`: one comment line (`/* Generated by tools/models.mjs from tools/models/<name>.py. Do not edit. */`) and one `NOEL.desk3d.models.register(...)` call. `sha256` = SHA-256 hex of the bytes of `tools/models/common.py` followed by the bytes of `tools/models/<name>.py`; `blender` = the version Blender prints. It prints each model's triangle count and file size.
  - `node tools/models.mjs --self-test` builds one `rounded_box` through `common.py`, exports it to a temp `.glb`, checks the file starts with `glTF`, and exits 0.
  - `tools/models/common.py`: `reset()`, `mat(name) -> bpy.types.Material` (named after a palette key), `rounded_box(name, size, bevel, material)`, `lathe(name, profile: list[(r, z)], segments, material)`, `merge_by_material(objects) -> list[Object]`, `bake_ao(objects, rays=32, distance=0.06, floor=0.6)`, `export_glb(path)`. Each model script starts with `sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))` then `from common import *`. Models are built in metres, standing on z = 0, centred on x = y = 0, front facing Blender −Y (it becomes +z, toward the Seat).
  - `bake_ao`: one `mathutils.bvhtree.BVHTree` over all `objects` in world space; per vertex, `rays` cosine-weighted hemisphere rays around the vertex normal from a fixed seed (`random.Random(7)`), occlusion = hit fraction within `distance`; stores `floor + (1 - floor) * (1 - occlusion)` as greyscale in a `FLOAT_COLOR`, `POINT` attribute named `Color`, made active. Deterministic.
  - `export_glb`: selected meshes only, `export_format='GLB'`, `export_yup=True`, `export_apply=True`, `export_normals=True`, `export_materials='EXPORT'`, `export_vertex_color='ACTIVE'`, no cameras or lights.
  - Palette retune (the preview showed gold and brass as bronze, creams as grey): `gold '#e8b84a'` and `brass '#d9b25a'` with PRESET `{ roughness: 0.45, metalness: 0.12 }`; `cream '#f6ecda'`. Keys and the test's key list are unchanged.

- [ ] **Step 1: Write the failing tests** in the 3d branch (core-only), named `Desk models`:
  - for each `tools/models/*.py` except `common.py`: `NOEL.desk3d.models.has(name)`; `models.meta(name).sha256` equals the hash computed in Node as above (on mismatch: `fail('models', name + ' is stale: run npm run models')`); the generated `.js` is `<= 400 * 1024` bytes;
  - `await NOEL.desk3d.models.load('mug')` gives a group of `<= 8000` triangles whose every mesh material passes `style.isShared` and whose meshes carry a `color` attribute.
  - A separate page, named `Model fallback`: `page.route('**/core/desk3d/models/mug.js', r => r.fulfill({ contentType: 'text/javascript', body: 'NOEL.desk3d.models.register("mug", "AAAA", { source: "x", sha256: "x", blender: "x" });' }))`, load `?desk=3d`; `models.load('mug')` rejects, and the page logs no console errors.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk models … NOEL.desk3d.models is undefined`.
- [ ] **Step 3: Implement** `core/desk3d/models.js` and the palette retune.
- [ ] **Step 4: Implement** `tools/models.mjs` and `tools/models/common.py`, then run `node tools/models.mjs --self-test`. Expected: exit 0.
- [ ] **Step 5: Write `tools/models/mug.py`** to match the preview's mug (`mug` in stand-ins.js): chunky cream mug (`cream`) 0.171 m tall, radius 0.074, thick rounded rim, a red band (`red`) round the middle, a fat rounded handle reaching 0.126 m from the middle, coffee (`coffee`) a little below the rim. Merge by material, `bake_ao`, export.
- [ ] **Step 6: Generate and verify.** `npm run models -- mug`, then `npm run check`. Expected: PASS.
- [ ] **Step 7: Commit** `Desk 3D: Blender model pipeline and the mug`.

---

### Task 3: The Decorations module: PLACES, making way for Objects, the real mug with its floating steam

**Files:**
- Create: `core/desk3d/decorations.js`
- Modify: `core/desk3d/objects.js` (keep `tree()` and `presents()` as `NOEL.desk3d.placeholderTree()` / `NOEL.desk3d.placeholderPresents()`; remove its `buildDecorations`), `core/desk3d/desk3d.js` (mount builds the Decorations, registers their frame, adds `_debug.decorations`, `_debug.fx`, `_debug.occlusion` and `NOEL.desk3d.decorationsReady`), `index.html` (`decorations.js` after `objects.js`), `tools/check.mjs`

**Interfaces:**
- Consumes: `models.has/load`, `style.material/register`, `placeholderTree()`, `placeholderPresents()`, `NOEL.desk3d.assignSpots`, `NOEL.desk3d.SPOTS`, `NOEL.slots()`, `scene.onFrame`.
- Produces:
  - `NOEL.desk3d.buildDecorations(scene: THREE.Scene, slots?: Slot[]): { ready: Promise<void>, frame(dt: number): void, debug(): DecorationInfo[], fx(): { steam: number[], snow: number[] } }` where `DecorationInfo = { name: string, model: boolean, shown: boolean, at: [number, number, number], triangles: number, meshes: number }`. `slots` defaults to `NOEL.slots()`. `ready` resolves once every piece has loaded or fallen back (never rejects).
  - A `PLACES` table at the top of `decorations.js`, copied from the preview's `PLACES` (same names, places, turns and options, including the snow globe's final place beside the tree). A piece whose builder does not exist yet (Tasks 4 and 5 add them) is skipped silently, except `tree` and `presents`, which use the placeholders until Task 4.
  - **Making way:** a piece is *flat* when its top is under 0.012 m above its surface (sheets, offcuts, tags, the list, the letter sheet); every other piece is *raised*. A raised piece is not built when its top-view footprint (its world-space bounding box in x and z, plus 0.03 m) overlaps the zone of a Spot taken in `assignSpots(slots)`: the Spot's footprint rectangle turned by its `rotY`, extended 0.14 m toward the Seat to cover its label. Flat pieces are always built.
  - Every Decoration mesh gets `userData.decoration = name`; none gets `userData.slotId`.
  - **Steam:** port the preview's `STEAM` table and `steam()` from stand-ins.js unchanged (13 soft wisps, about 4.6 s each, slow lingering rise, sideways wander and curl, still under reduced motion), but drive it from `frame(dt)` instead of `onBeforeRender`, so it stops while the scene is stopped. Its sprite materials register as `steamPuffs` (never under a palette key). `fx().steam`: each wisp's current height above the coffee (m).
  - Making way needs each raised piece's real footprint, so it is decided once the piece has loaded: `ready` resolves after every piece is either added or left out, and `debug().shown` is final only after `ready`.
  - `NOEL.desk3d._debug.occlusion(slots: Slot[]): Promise<{ target: string, by: string }[]>`: builds the Objects, labels and Decorations for `slots` off-scene (waiting for the Decorations' `ready`), casts a 5 × 5 grid of rays from the resting camera through each Object's and label's screen outline, and lists every ray whose first hit is a Decoration (`by`) instead of that Object or label (`target`). Disposes everything it built.
  - On a model failure: `console.warn('[NOEL] model ' + name + ' failed: ' + reason)`, then the placeholder (tree, presents) or nothing.

- [ ] **Step 1: Write the failing tests** in the 3d branch (core-only), named `Desk decorations`:
  - after `await NOEL.desk3d.decorationsReady`: `_debug.decorations()` has `mug` with `model === true` and `shown === true`; no mesh with `userData.decoration` has `userData.slotId`;
  - the mug's centre, projected from the resting view, is inside the viewport (both viewports);
  - `_debug.occlusion(NOEL.slots())` and `_debug.occlusion(FULL_ROSTER)` are both `[]` (on failure list each `target` hidden `by`);
  - making way: `const d = NOEL.desk3d.buildDecorations(new THREE.Scene(), FULL_ROSTER); await d.ready;` then `d.debug()` shows `mug` with `shown === false` (it lies on Toy Spots), and every flat piece built so far stays `shown === true`;
  - totals over shown pieces with the real roster: `triangles <= 60000`, `meshes <= 80`;
  - motion: two reads of `_debug.fx().steam` 1.5 s apart differ by more than 0.002 for some wisp.
  - New block with `browser.newContext({ reducedMotion: 'reduce' })`, named `Desk decorations, reduced motion`: two reads 1.5 s apart are identical.
  - In the existing pick-up walkthrough, after the App opens: two reads of `fx().steam` 0.5 s apart are identical; after Put down, a read 0.5 s later differs from the frozen value by no more than 0.03 per wisp.
  - In `Model fallback`: `_debug.decorations()` shows `mug` with `model === false`, and exactly one console warning starting `[NOEL] model mug`.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk decorations … _debug.decorations is not a function`.
- [ ] **Step 3: Implement** `decorations.js` and the edits in `objects.js` and `desk3d.js`.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS. Look at the 3d screenshots in `.check/`: the Blender mug with its steam where the preview had it.
- [ ] **Step 5: CHECKPOINT: the real mug.** Show the 3d laptop screenshot next to `preview/shots/desk-rest.png`. Ask Jeramy: "Is the Blender mug right before I make the rest the same way?"
- [ ] **Step 6: Commit** `Desk 3D: Decorations module, making way for Objects, the steaming mug`.

---

### Task 4: The main set: tree, snow globe, presents, the letter

**Files:**
- Create: `tools/models/tree.py`, `tools/models/snow-globe.py`, `tools/models/presents.py`, `tools/models/ink-quill.py`, their generated `core/desk3d/models/<name>.js`, `core/desk3d/paper.js`
- Modify: `core/desk3d/decorations.js` (builders, the snow effect), `index.html` (`paper.js` after `style.js`; the model scripts after `models/mug.js`), `tools/check.mjs`

**Interfaces:**
- Consumes: Task 3's `PLACES`, `fx()`, builders.
- Produces:
  - `NOEL.desk3d.paper`: `{ print(kind: 'dots' | 'stripes' | 'stars' | 'candy' | 'handwriting' | 'list', opts?): THREE.CanvasTexture` (cached per kind and options, colours from `style.palette`), `sheet(opts: { size: [w, d], print, curl?, back? }): THREE.Mesh` }. Paper materials register through `style.register` as `paper:<kind>`. Port the prints and the curl from stand-ins.js.
  - Models matching the preview: **tree** (unchanged miniature: 0.33 m tall, three scalloped pine tiers, ten red and gold baubles, a gold star, a timber pot); **snow-globe** (the preview's final size and place beside the tree: timber base, brass rim, glass, a tiny pine on a snow mound); **presents** (the preview's two towers as two variants, `variant` 0 and 1, of one model script exporting two named root objects, or two scripts `presents-a`/`presents-b`, builder's call); **ink-quill** (the ink pot with its brass collar, and the feather quill). The letter sheet is `paper.sheet` with the `handwriting` print, at the letter's place.
  - Snow: port the preview's flakes, driven from `frame(dt)`, material registered as `snowFlakes`; `fx().snow`: each flake's height inside the globe; still under reduced motion.

- [ ] **Step 1: Extend the tests** in `Desk decorations`: `tree`, `snow-globe`, `presents` and `letter` appear with `model === true` and `shown === true` with the real roster; `tree`, `snow-globe` and `letter` centres are inside the viewport from the resting view; snow moves (some flake by more than 0.002 in 1.5 s); in the reduced-motion block, snow is identical across 1.5 s; occlusion and totals still hold.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk decorations … tree has no model`.
- [ ] **Step 3: Write the four model scripts**, run `npm run models`, write `paper.js`, wire the builders.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: CHECKPOINT: the main set.** Show the 3d laptop screenshot and a head-turned-left one next to the preview's. Ask Jeramy: "Do the tree, snow globe, presents and letter look right?"
- [ ] **Step 6: Commit** `Desk 3D: tree, snow globe, presents and the letter`.

---

### Task 5: The busy desk

**Files:**
- Create: Blender scripts and generated models for `ribbon-spool`, `curly-ribbon`, `scissors`, `tape`, `crumpled-paper`, `cookies` (plate and cookies, one bitten), `milk`, `candy-cane`, `pencil`, `bow`
- Modify: `core/desk3d/paper.js` (wrapping roll, wrapping sheets, offcuts, kids' letters stack, Santa's list scroll, gift tags), `core/desk3d/decorations.js` (builders), `index.html`, `tools/check.mjs`

**Interfaces:**
- Consumes: `paper.print/sheet`, the model pipeline, `PLACES`.
- Produces: every remaining `PLACES` row built to match the preview. Paper goods (`wrapping-roll`, `wrapping-sheet`, `offcut`, `kids-letters`, `santas-list`, `gift-tag`) are code-built in `paper.js`; the rest are Blender models. Options in `PLACES` (`colour`, `seed`, `print`, `variant`, `onEdge`, `radius`, `points`, `edge`, `string`) mean what they mean in stand-ins.js. A model used several times (spools, pencils, crumpled paper, bows, candy canes) is loaded once and cloned; per-copy colour options pick another shared material by name.

- [ ] **Step 1: Extend the tests**: every `PLACES` name has a builder and appears in `_debug.decorations()` with the real roster, Blender pieces with `model === true`; occlusion (real roster and `FULL_ROSTER`) is `[]`; totals hold.
- [ ] **Step 2: Run** `npm run check`. Expected: `✗ Desk decorations … santas-list is missing`.
- [ ] **Step 3: Build** the paper goods and the Blender pieces; `npm run models`.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: CHECKPOINT: Santa's busy desk.** Show the 3d laptop and projector screenshots and both head-turned views next to the preview's. Ask Jeramy: "Is this the busy desk you wanted?"
- [ ] **Step 6: Commit** `Desk 3D: Santa's busy desk (wrapping, letters, list, snacks)`.

---

### Task 6: Finish

- [ ] **Step 1: Whole-branch review** of `origin/main..desk/phase-3` against this plan and Daniel's spec.
- [ ] **Step 2: Run** `npm run check` and `npm run pack`. Expected: PASS, `dist/` builds.
- [ ] **Step 3: Hand test:** open `index.html?desk=3d` from disk; turn the head both ways; open and put down an App; watch the steam and snow.
- [ ] **Step 4: Ask Jeramy** whether to push `desk/phase-3` and open a PR. The PR description says: core files touched (`core/desk3d/**`, `tools/**`, `index.html`, `package.json`), models made with Blender 5.1.0 (repo pins 5.3.0), the order change from Daniel's plan (Decorations first), the busy-desk direction, and that raised clutter makes way when an Object takes its Spot.
