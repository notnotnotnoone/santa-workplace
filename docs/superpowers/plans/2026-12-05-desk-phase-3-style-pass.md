# Desk Phase 3: The Style Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, show Daniel the named screenshots, ask the named question, and wait for his answer before the next step.

**Goal:** The 3D desk becomes a jolly, cosy, brightly lit Christmas cabin room: chunky medium-poly shapes lit like the Outside, Christmas lights strung everywhere, every Object and Decoration restyled, good enough to submit to judges.

**Architecture:** One new module (`style.js`) owns every colour, shared material and the lighting rig, so a restyle is one change in one place. A second (`lights.js`) builds the light strings (instanced glowing bulbs, a few real lights). A third (`models.js`) loads Blender-made models that are committed as `.js` files, swapping in the shared materials. The Outside, the window's opening and the Observatory app are not touched.

**Tech Stack:** Three.js (vendored global `THREE`, including `GLTFLoader` and `RoundedBoxGeometry`), plain classic-script JS, headless Blender 5.3 (Python scripts), Node (`tools/models.mjs`), the Playwright check.

**Main agent:** Claude Code: Opus 5.5 · high. Antigravity: Gemini 4 Neon · High selected directly. Subagents use each task's "Model" line.

**Spec:** [docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md](../specs/2026-12-05-desk-phase-3-style-design.md) (parent: [2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) §8, §11). **Depends on:** phase 1.5 merged to `origin/main`. Phase 2 runs in parallel; phase 3 merges after phase 2's structural work.

## Before you start (any machine)

- Phase 1.5 (the Outside) is merged to `origin/main`. If it is not, stop and ask Daniel.
- `npm install` and `npx playwright install chromium` have been run (the check needs them).
- The Superpowers plugin is installed (AGENTS.md requires it).
- Tasks 3 to 5 need a portable Blender 5.3.0 (the version this repo pins; download it from blender.org). Set the `BLENDER` environment variable to its `blender.exe`. Only `npm run models` needs it; `npm run check` does not, because the generated model files are committed. Daniel's own copy is at `C:\projects\tools\blender\blender-5.3.0-windows-x64\blender.exe`.
- Daniel reviews every pull request (this plan edits `core/desk3d/**`, which AGENTS.md lists as his area; the PR description says so).

## Global Constraints

- Everything runs from a double-clicked `index.html`: no network, no CDNs, no web fonts, no module imports. Generated model files are classic scripts.
- Medium-poly shapes, never low-poly, never photoreal. Shading baked into vertex colours, not textures; light bevels. No cartoon outlines and no cel banding on the desk.
- Lit like the Outside: the same kind of lighting and material response (soft, slightly shiny, warm and cold), never a flat unlit look.
- Palette: classic multicolour. Deep timber walls, red and cream accents, bulbs of red, gold, green and blue.
- Well lit: nothing important sits in shadow. Legible from the Seat and on the projector.
- 60fps on an old laptop. The risks are shadows, glow and the aurora at projector resolution, not model size.
- The Outside, the window's opening (`NOEL.desk3d.opening`), `apps/polar-observatory/**` and `core/desk3d/outside*.js` are not edited.
- All desk geometry uses core's shared materials and lights, so phase 2's Toys and Gadgets pick the style up without edits.
- Reduced motion: the bulbs are steady. No new motion beyond the slow twinkle (livelier effects are phase 4).
- The look is judged only in screenshots of the real desk (`.check/desk-3d-laptop.png`, `.check/desk-3d-projector.png`), never in Blender renders and never in 2D mockups.
- Words are exactly CONTEXT.md's: **Desk**, **Seat**, **Cabin**, **Outside**, **Blotter**, **Spot**, **Object**, **Decoration**.
- Edits stay in materials, lighting, room and model code plus new model files, so phase 2 (Inspect, barometer, clock, search) does not conflict. `NOEL.desk3d.PLACEHOLDER` stays as an alias until phase 2 has merged.

## Review Focus

1. **A model fails to parse or its script's hash is stale:** that Object shows its placeholder box, one `console.warn`, never an error or a missing Object. *(Task 3)*
2. **Reduced motion:** every bulb holds one steady brightness; nothing flickers. *(Task 2)*
3. **A 4:3 window (1024×768), and the head turned to ±30°:** every Object's centre is still above the brightness floor. *(Task 1)*
4. **Every Spot filled (the full roster plus six Toys):** draw calls and triangles stay inside the budget; unregistered Objects stay placeholders. *(Task 4)*
5. **An App opened and put down:** the bulbs freeze while the scene is stopped and resume without a jump. *(Task 2)*

---

### Task 1: Style module, shared materials, lighting rig, the warm timber room

**Model:** Opus 5.5 · xhigh (Antigravity: Neon · Extra)

**Files:**
- Create: `core/desk3d/style.js`
- Modify: `core/desk3d/desk3d.js` (`PLACEHOLDER` becomes an alias; `_debug` additions), `core/desk3d/room.js`, `core/desk3d/scene.js` (tone mapping and exposure), `core/desk3d/blotter.js`, `core/desk3d/labels.js`, `core/desk3d/objects.js` (colours and materials only), `index.html` (script tag for `style.js` after `desk3d.js`), `.gitignore` (add `.superpowers/`)
- Test: `tools/check.mjs` (3d branch, after the Outside checks)

**Interfaces:**
- Produces:
  - `NOEL.desk3d.style.palette`: `{ [name: string]: string }` (hex). Keeps every old `PLACEHOLDER` key, plus `bulbRed, bulbGold, bulbGreen, bulbBlue, wire, snow, brass, cream, red`.
  - `NOEL.desk3d.style.material(name: string, opts?: { vertexColors?: boolean }): THREE.MeshStandardMaterial`: cached by `name` plus `opts`; the colour comes from `palette[name]`.
  - `NOEL.desk3d.style.register(name: string, material: THREE.Material): THREE.Material`
  - `NOEL.desk3d.style.isShared(material: THREE.Material): boolean`
  - `NOEL.desk3d.style.rig`: `{ exposure: number, hemisphere: number, lamp: { at, intensity, decay }, pools: { at: [x, y, z], intensity: number, decay: number }[] }`
  - `_debug.sampleLuma(points: [number, number][]): number[]` (CSS px in; 0 to 1 brightness of what the screen shows, out), `_debug.unsharedMaterials(): string[]`, `_debug.lightCount(): number`, `_debug.stats(): { calls: number, triangles: number }`.
- `NOEL.desk3d.PLACEHOLDER` keeps the same keys and values as `style.palette` (phase 2 may still read it).

- [ ] **Step 1: Branch.** This plan and its spec are already in the repo (branch `docs/phase-3-style`; Daniel merges it first). Then `git fetch && git switch -c desk/phase-3 origin/main` (or `git worktree add ../santa_workplace-phase3 -b desk/phase-3 origin/main` to keep another checkout free). Add `.superpowers/` to `.gitignore` and `git commit -am "Chore: ignore .superpowers"`.

- [ ] **Step 2: Write the failing tests** in the 3d branch of `tools/check.mjs`, named `Desk style`:
  - `NOEL.desk3d.style.palette` has every key listed above, and `NOEL.desk3d.PLACEHOLDER.desk === NOEL.desk3d.style.palette.desk`.
  - `style.material('wall') === style.material('wall')` and `style.material('wall', { vertexColors: true }) !== style.material('wall')`.
  - `NOEL.desk3d._debug.unsharedMaterials()` is `[]` (every mesh except those with `userData.label` uses a registered material; the Blotter registers its own as `'blotter'`).
  - `NOEL.desk3d.opening` deep-equals `{ x: [-1.3, 1.3], y: [0.84, 1.56], z: -1.1 }`.
  - `_debug.lightCount() <= 6`.
  - Brightness: constants `LUMA_FLOOR = { object: 0.30, deskMean: 0.35, deskMin: 0.18 }` at the top of the check. At each viewport and also at 1024×768, with the head at rest and after a 30° turn, `sampleLuma` at every Object's `screenPoint` is `>= object`; over a 4×3 grid spanning x 10% to 90% and y 55% to 95% of the viewport, the mean is `>= deskMean` and every point `>= deskMin`.

- [ ] **Step 3: Run to see them fail.** `npm run check`. Expected: `✗ Desk style: NOEL.desk3d.style is undefined`.

- [ ] **Step 4: Implement `style.js`** with the palette (classic multicolour; deep timber `wall`, honey-brown `desk`, cream `paper`, red `red`, and so on), the material cache, and `rig`. Replace every `NOEL.desk3d.PLACEHOLDER[...]` use in `room.js`, `blotter.js`, `labels.js` and `objects.js` with `style.material(...)`/`style.palette`; `desk3d.js` exports `PLACEHOLDER: NOEL.desk3d.style.palette`-equivalent (an alias built after `style.js` loads). Build lights from `style.rig` in `room.js`; set `renderer.toneMapping` and `toneMappingExposure = style.rig.exposure` in `scene.js` (start with `THREE.ACESFilmicToneMapping`; keep whichever reads best at the checkpoint). Chunk the room: rounded `RoundedBoxGeometry` for the desk, sill and frame, timber planks on the wall and floor (a drawn texture like the Blotter's, or merged boxes, builder's call; adding `BufferGeometryUtils` means editing `tools/vendor/three-entry.mjs` and running `npm run vendor`), snow along the sill. `_debug` additions read from the scene's renderer (`renderer.info.render`) and `gl.readPixels` after one synchronous `renderer.render`.

- [ ] **Step 5: Run to verify.** `npm run check`. Expected: `PASS`. Then `git diff --stat origin/main -- apps core/desk3d/outside.js core/desk3d/outside-sky.js core/desk3d/outside-math.js` prints nothing.

- [ ] **Step 6: CHECKPOINT: the empty room.** Show `.check/desk-3d-laptop.png` and `.check/desk-3d-projector.png`. Ask Daniel: "Is the room right (jolly, cosy, well lit, belongs with the Outside) before I string the lights?"

- [ ] **Step 7: Commit.** `git add core index.html tools/check.mjs && git commit -m "Desk 3D: shared style module, warm timber room, lighting rig"`

---

### Task 2: The light strings

**Model:** Opus 5.5 · xhigh (Antigravity: Neon · Extra)

**Files:**
- Create: `core/desk3d/lights.js`
- Modify: `core/desk3d/desk3d.js` (`mount()` builds the lights and registers `frame`; `_debug.lights`, `_debug.bulbLevels`), `core/desk3d/style.js` (`rig.pools`), `index.html` (script tag after `style.js`), `tools/check.mjs`

**Interfaces:**
- Consumes: `style.palette.bulb*`, `style.material`, `scene.onFrame(fn)`.
- Produces:
  - `NOEL.desk3d.buildLights(scene: THREE.Scene): { frame(dt: number): void, debug(): { bulbs: number, zones: { window: number, wall: number, desk: number, lamp: number }, meshes: number } }`
  - `NOEL.desk3d._debug.lights(): { bulbs: number, zones: { window: number, wall: number, desk: number, lamp: number }, meshes: number }`
  - `NOEL.desk3d._debug.bulbLevels(): number[]` (each bulb's current brightness, 0 to 1).
- Zones, with starting positions in metres (tune from screenshots): `window`, a swag above the opening from x -1.36 to 1.36 at y 1.60 sagging 0.12; `wall`, a swag on each side of the window between the wall's top and the opening; `desk`, a string along the desk's back edge (z -0.58) between the Objects and the wall; `lamp`, two bulbs round the lamp's stem (anchored at the lamp Decoration in Task 4; until then at `rig.lamp.at`'s x and z).

- [ ] **Step 1: Write the failing tests** in the 3d branch of `tools/check.mjs`, named `Desk lights`:
  - `_debug.lights().bulbs >= 60`, every zone count is `> 0`, and `meshes <= 8`.
  - Not reduced motion: over 1.5 s of frames, at least one bulb's level changes by `> 0.02`, and no bulb's level changes by `> 0.15` between consecutive 100 ms samples (slow, not strobing).
  - With `page.emulateMedia({ reducedMotion: 'reduce' })` and a reload: no bulb's level changes by `> 0.001` over 1.5 s.
  - Open then put down an App (the existing flow in the check): `bulbLevels()` read before opening and just after `running()` is false are equal within `0.001`; after Put down they change by at most `0.15` per 100 ms.
  - `_debug.stats()` with every Spot filled (`FULL_ROSTER`): `calls <= 150` and `triangles <= 300000`, as constants `BUDGET` at the top of the check (a phase 3 proxy; phase 2.5's budgets replace them when merged).

- [ ] **Step 2: Run to see them fail.** `npm run check`. Expected: `✗ Desk lights: NOEL.desk3d._debug.lights is not a function`.

- [ ] **Step 3: Implement `buildLights`.** Bulbs: one `THREE.InstancedMesh` of chunky bulb shapes with an emissive shared material and per-instance colour cycling red, gold, green, blue; halos: one `THREE.Points` with an additive radial-gradient canvas texture, per-bulb colour and size; wires: thin tube per string in `style.palette.wire`. Brightness per bulb: a slow sine with a per-bulb phase and period of 3 to 7 s, between 0.8 and 1; under `matchMedia('(prefers-reduced-motion: reduce)')` it is a constant 1. `frame(dt)` does nothing while the scene is stopped (the loop does not call it) and uses the clamped `dt`. Real lights: at most two warm point lights at the window swag and the desk string, added to the scene; keep the total at or under 6.

- [ ] **Step 4: Run to verify.** `npm run check`. Expected: `PASS`. Check `git diff --stat origin/main -- apps core/desk3d/outside*.js` is empty.

- [ ] **Step 5: CHECKPOINT: the room with its lights.** Show both screenshots. Ask Daniel: "Is this jolly and well lit, or does it read flat or crowded? If it reads flat, shall I add the shared colour grade over the desk and Outside (approach 3 in the spec)?" Wait for the answer; if yes, add it as a new task before Task 3 and stop.

- [ ] **Step 6: Commit.** `git add core index.html tools/check.mjs && git commit -m "Desk 3D: Christmas light strings with a slow twinkle"`

---

### Task 3: Blender pipeline, model loader, the first styled Object (the telescope)

**Model:** Steps 1 to 7 plumbing: Sonnet 5.5 · high (Antigravity: Hydrogen · High). Steps 8 to 10 the Object: Opus 5.5 · xhigh (Antigravity: Neon · Extra).

**Files:**
- Create: `tools/models.mjs`, `tools/models/common.py`, `tools/models/telescope.py`, `core/desk3d/models.js`, `core/desk3d/models/telescope.js` (generated, committed)
- Modify: `core/desk3d/objects.js`, `core/desk3d/desk3d.js` (`_debug.objects` gains `model`), `index.html` (`models.js`, then `models/telescope.js`, both before `objects.js`), `package.json` (script `"models": "node tools/models.mjs"`), `tools/check.mjs`

**Interfaces:**
- Produces:
  - `NOEL.desk3d.models`: `{ register(name: string, glbBase64: string, meta: { source: string, sha256: string }): void, has(name: string): boolean, names(): string[], meta(name: string): { source: string, sha256: string } | null, load(name: string): Promise<THREE.Group> }`. `load` parses with `THREE.GLTFLoader.parse` and gives each mesh `style.material(<Blender material name>, { vertexColors: true })`, falling back to `style.material('app', { vertexColors: true })` with a `console.warn` for an unknown name.
  - `node tools/models.mjs [name ...]`: runs Blender (`process.env.BLENDER` or `C:\projects\tools\blender\blender-5.3.0-windows-x64\blender.exe`) with `-b --factory-startup --python tools/models/<name>.py -- <out.glb>` for each script (all when none given), then writes `core/desk3d/models/<name>.js` containing one `NOEL.desk3d.models.register(...)` call, with `sha256` the hash of the `.py` file's bytes.
  - `node tools/models.mjs --self-test`: builds one `chunky_box` through `common.py`, exports it and exits 0 (proves the Blender path works before any model script exists).
  - `tools/models/common.py`: `chunky_box(name, size, bevel)`, `bake_vertex_colours(obj, ramp)`, `export_glb(path)`; each model script is `build(): None` then `export_glb(sys.argv[-1])`.
  - `_debug.objects()` entries gain `model: boolean`.
- Fit rule: a model is scaled uniformly to fit inside its placeholder box (`min(w/bw, h/bh, d/bd)`), centred on the Spot, standing on the desk. The placeholder box stays in `objects.meshes` as the invisible click target (`material.visible = false`); every model mesh also gets `userData.slotId`.

- [ ] **Step 1: Confirm the exporter's option names.** Run `blender -b --factory-startup --python-expr "import bpy; print(sorted(bpy.ops.export_scene.gltf.get_rna_type().properties.keys()))"` and note the vertex-colour options Blender 5.3 offers; use them in `export_glb`.

- [ ] **Step 2: Write the failing tests** in the 3d branch of `tools/check.mjs`, named `Desk models`:
  - `NOEL.desk3d.models.has('telescope')`; `models.meta('telescope').sha256` equals the SHA-256 of `tools/models/telescope.py` computed in Node (a stale model fails with "run `npm run models`").
  - After load, the roster entry `polar-observatory` has `model === true` in `_debug.objects()`, and its meshes' world bounding box lies inside its placeholder box (within 1 mm).
  - Its mesh triangle count is `<= 6000` (medium-poly), and `_debug.unsharedMaterials()` is still `[]`.
  - Clicking the Object at its `screenPoint` still picks `polar-observatory` (the existing pick test passes unchanged).
  - A pass named `Model fallback`: `page.route('**/core/desk3d/models/telescope.js', r => r.fulfill({ contentType: 'text/javascript', body: 'NOEL.desk3d.models.register("telescope", "AAAA", { source: "x", sha256: "x" });' }))`: the Object shows its placeholder (`model === false`), there is one `console.warn` starting `[NOEL] model telescope`, and no console errors.

- [ ] **Step 3: Run to see them fail.** `npm run check`. Expected: `✗ Desk models: NOEL.desk3d.models is undefined`.

- [ ] **Step 4: Implement `models.js`** (base64 to `ArrayBuffer`, `GLTFLoader.parse`, material swap) and the `objects.js` change: after `buildObjects`, for each assignment whose `slot.object` has a registered model, `load` it, fit it to the box, add it to the scene, set `userData.model = true` on the box; on rejection, `console.warn('[NOEL] model <name> failed: ' + message)` and leave the placeholder.

- [ ] **Step 5: Implement `tools/models.mjs`** and the `package.json` script as described under Interfaces; print each model's triangle count and the output size.

- [ ] **Step 6: Implement `tools/models/common.py`** with the three helpers: `chunky_box` makes a beveled box (bevel 0.02 to 0.05 of the shortest side), `bake_vertex_colours` writes baked ambient-occlusion shading and the palette hue into the active colour layer, `export_glb` exports `.glb` with vertex colours.

- [ ] **Step 7: Run to verify the plumbing.** Run `npm run models -- telescope` once the script from step 8 exists; until then `node tools/models.mjs --self-test` builds a `chunky_box` and exits 0.

- [ ] **Step 8: Write `tools/models/telescope.py`**: a chunky brass telescope on a timber tripod, small enough to read as the Polar Observatory's Object, using the palette's `brass`, `wall` and `cream` names as Blender material names.

- [ ] **Step 9: Generate, run, verify.** `npm run models -- telescope`, then `npm run check`. Expected: `PASS`; `.check/desk-3d-laptop.png` shows the telescope next to the other placeholder boxes.

- [ ] **Step 10: CHECKPOINT: the first Object.** Show both screenshots. Ask Daniel: "Is the telescope the right chunky look, next to the placeholders, before I make the rest?"

- [ ] **Step 11: Commit.** `git add core tools package.json index.html && git commit -m "Desk 3D: Blender model pipeline and the styled telescope"`

---

### Task 4: The remaining Objects and the Decorations

**Model:** Opus 5.5 · xhigh (Antigravity: Neon · Extra)

**Files:**
- Create: `tools/models/ticker.py`, `tools/models/atlas.py`, `tools/models/lamp.py`, `tools/models/globe.py`, `tools/models/mug.py`, `tools/models/tree.py`, `tools/models/presents.py`, `tools/models/stocking.py`, `tools/models/wreath.py`, and their generated `core/desk3d/models/<name>.js`
- Modify: `core/desk3d/layout.js` (Decoration Spots `lamp`, `globe`, `mug`, each `decoration: true`), `core/desk3d/objects.js` (`buildDecorations` loads models, replacing the code-built tree and presents), `core/desk3d/lights.js` (lamp zone anchors at the lamp's Spot), `core/desk3d/style.js` (`rig.lamp.at` follows the lamp's Spot), `core/desk3d/desk3d.js` (`_debug.decorations`), `index.html`, `tools/check.mjs`

**Interfaces:**
- Produces: `NOEL.desk3d._debug.decorations(): { name: string, model: boolean, spot: string | null, wall: boolean }[]`. Each Decoration mesh has `userData.decoration = name` and no `userData.slotId` (never clickable).
- Starting places: the wreath and the stocking on the back wall beside the window (x -1.62 and 1.62, y 1.3), the globe on the sill, the tree and the presents on the existing side Spots, the lamp, the mug and any further Decorations on new Decoration Spots found from screenshots.

- [ ] **Step 1: Write the failing tests** in the 3d branch of `tools/check.mjs`, named `Desk decorations`:
  - Every roster Object whose `object` has a script in `tools/models/` has `model === true`; every model's triangle count is `<= 6000`.
  - `_debug.decorations()` has entries for `lamp, globe, mug, tree, presents, stocking, wreath`, each `model === true`; none is picked by clicking at its screen position (the pick returns nothing or the Object behind it).
  - With every Spot filled (`FULL_ROSTER`) at the Seat's resting view, the screen outline of each Decoration on the desk does not overlap any App or Toy outline or label (the layout check's `hull` and `gap`, same threshold as its Object-versus-Object test).
  - `_debug.stats()` with `FULL_ROSTER` stays inside `BUDGET`.
  - The lamp's `rig.lamp.at` x and z equal the lamp Spot's.

- [ ] **Step 2: Run to see them fail.** `npm run check`. Expected: `✗ Desk decorations: _debug.decorations is not a function`.

- [ ] **Step 3: Write the nine model scripts**, one chunky Blender script each, in the same look as the telescope: the ticker (Workshop Telemetry), the atlas (Santa Tracker), a stout brass lamp with a red shade and the globe, mug, tree, presents, stocking and wreath from the approved sketch. Run `npm run models`.

- [ ] **Step 4: Implement the code changes** listed under Files, including the Decoration Spots. Place Decorations from screenshots, not by calculation; keep the back-row sightlines the layout comments describe.

- [ ] **Step 5: Run to verify.** `npm run check`. Expected: `PASS`; `git diff --stat origin/main -- apps core/desk3d/outside*.js` is empty.

- [ ] **Step 6: CHECKPOINT: the whole desk restyled.** Show both screenshots. Ask Daniel: "Is the whole desk right, and is anything crowded, missing or too bright?"

- [ ] **Step 7: Commit.** `git add core tools index.html && git commit -m "Desk 3D: styled App Objects and Decorations"`

---

### Task 5: Details pass, the projector look, docs, alias cleanup

**Model:** Opus 5.5 · xhigh (Antigravity: Neon · Extra)

**Files:**
- Modify: `core/desk3d/blotter.js` (restyled art), `core/desk3d/labels.js` (ink colour), `core/desk3d/style.js` (`style.projector: boolean`, set from `?look=projector`), `core/desk3d/scene.js`, `core/desk3d/desk3d.js` (when `style.projector` is set, raise the Outside's brightness through the existing `NOEL.desk3d._debug.tuneOutside({ brightness })`; `outside.js` itself is not edited), `docs/desk-concept.md` (the lines saying the desk's style is not chosen), `tools/check.mjs`

**Interfaces:**
- Consumes: `style.rig.exposure`, `_debug.tuneOutside(patch)`, `_debug.sampleLuma`.
- Produces: `NOEL.desk3d.style.projector: boolean`, true when the page URL has `look=projector`; then `rig.exposure` is raised and the darkest tones lifted.

- [ ] **Step 1: Write the failing tests** in the 3d branch of `tools/check.mjs`, named `Desk projector look`:
  - Loading `?desk=3d&look=projector` makes `style.projector === true`, the desk's `sampleLuma` mean over the 4×3 grid is at least `0.05` higher than without the flag, and the Outside canvas's computed `filter` contains a `brightness(` factor greater than `1`.
  - Without the flag, `style.projector === false` and the Outside's filter is unchanged from `OUTSIDE.brightness`.
  - The Blotter's registered material is in `style.isShared`, and `NOEL.desk3d.PLACEHOLDER` (if it still exists) equals the palette.

- [ ] **Step 2: Run to see them fail.** `npm run check`. Expected: `✗ Desk projector look: style.projector is undefined`.

- [ ] **Step 3: Implement** the projector flag; restyle the Blotter (warm paper, hand-drawn doodles and a ruled margin in the palette, replacing the pencil corner), label ink, wear and small Decorations (candy canes or stacked cards, builder's call); update the two sentences in `docs/desk-concept.md` that say the desk's style isn't chosen. Do not edit `constitution.md` §6; tell Daniel in the PR that it still says "not chosen yet".

- [ ] **Step 4: Remove the alias only if safe.** Run `git fetch && git grep -n "PLACEHOLDER" origin/main -- core apps`. If only `desk3d.js` mentions it, delete the alias and the `PLACEHOLDER` key test; otherwise leave it and say so in the PR.

- [ ] **Step 5: Run to verify.** `npm run check` then `npm run pack -- --submit`. Expected: `PASS`; `--submit` builds `dist/` (no dev placeholders remain for the three current Objects).

- [ ] **Step 6: Hand test.** On a school laptop and on the gym projector, open `?desk=3d` and `?desk=3d&look=projector`: 60fps, legible labels, nothing too dark or blown out. Report the results to Daniel.

- [ ] **Step 7: Commit.** `git add core docs tools && git commit -m "Desk 3D: details pass, projector look, docs"` and open the PR (`Closes` nothing; link the spec). The PR description says what is outside the default path (edits to `core/desk3d/**`, a new `?look=projector` flag, `.gitignore`).
