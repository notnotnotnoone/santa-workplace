# Grade Sled Grand Prix (whole-grade) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `apps/sled-grand-prix` so each grade drives its sled together (5-second votes + reins rhythm), with a solo mode, a live assembly mode, a phone screen and a `?devcrowd=1` simulator.

**Architecture:** The race rules live in `race.js` with no drawing, so they run under Node tests. `world.js` draws them with three.js, reusing Gretsky's mountain, pines, lanterns and effects. `app.js` wires race, world, HUD, keys, sound and Core's `stage:*` events. The phone screen (`remote.js`) also carries the rhythm scorer that solo mode reuses.

**Tech Stack:** Vanilla classic scripts, three.js 0.187 (global `THREE`, loaded by `index.html`), Web Audio through `ctx.audio`, Node 25 `node --test` for the rules.

**Spec:** `docs/superpowers/specs/2026-12-06-sled-grand-prix-design.md` (read it first; this plan argues from it).

## Global Constraints

- Branch `stage/minigames` (PR #45, base `stage-live`). Never `main`. Never push without Jeramy's OK.
- Classic scripts only: no `import`/`export`, no `fetch`/XHR, no network. `THREE` is already global.
- Only `ctx.*` for listeners, frames, timers, resize and cleanup; sound only via `ctx.audio`; never create an `AudioContext`.
- CSS selectors all start with `.app-sled-grand-prix`; raw colours only as custom properties in the palette block at the top of `app.css`. WebGL colours are read with `ctx.token('--sgp-…')`, never hard-coded in JS.
- Top-left 150×64 stays clear; full screen at any size; Escape is never intercepted.
- No emoji; icons are inline SVG.
- Extra app files expose one global each: `window.__NOEL_SGP_RACE`, `__NOEL_SGP_WORLD`, `__NOEL_SGP_SOUND`, `__NOEL_SGP_DEVCROWD`. The phone screen registers `window.__NOEL_REMOTES['sled-grand-prix']`.
- Pinned values: grades `'9','10','11','12'`; vote window `5` s; countdown `3` s; shield `3` s; snowball flight `0.6` s; heartbeat window `3` s; phones send reins every `1` s; beat `120` bpm; mode-hint every `1` s; live prior `2` phantom idle phones.
- The live race gets no catch-up help and no computer input. Both exist in solo mode only.
- 60fps on an old laptop; device pixel ratio capped at `1.5`.
- Rules tests live in `tests/sled-grand-prix/`, outside the app folder so `npm run pack` never ships them. Run: `node --test tests/sled-grand-prix/`.
- Handpicked elements: if Jeramy has picked elements from `resources/README.md`, port them at the placement he names (vanilla, tokens); otherwise list them as pending in the PR.

## Review Focus

1. **Put down mid-race, then pick up again, three times:** no console errors, no WebGL context warnings, sound stops, and the race starts clean. Pinned in Task 6, Step 6.
2. **Odd window sizes (1366×768, 1920×1080, 900×1200 portrait):** all four sleds stay in frame for the whole race. Pinned in Task 6, Step 6.
3. **Kill-Switch mid-race (`stage:status { active: false }`):** the app drops back to the solo start screen with no live HUD left behind. Pinned in Task 7, Step 6.
4. **Junk from phones (grade `'13'`, unknown action, `rhythm: NaN` or `5`, missing `userId`):** ignored or clamped, never a crash. Pinned in Task 1 and Task 2 tests.
5. **A background tab resuming with a huge frame gap:** no skipped votes or teleporting sleds. Pinned in Task 3 (`step` clamps `dt`).

---

### Task 1: Race rules: phases and votes

**Files:**
- Create: `apps/sled-grand-prix/race.js`
- Create: `tests/sled-grand-prix/load.mjs`, `tests/sled-grand-prix/race-votes.test.mjs`

**Interfaces:**
- Produces: `window.__NOEL_SGP_RACE = { createRace, GRADES, VOTE_EVERY, COUNTDOWN, BPM }`.
- `createRace({ mode: 'solo'|'live', playerGrade?: string, rng?: () => number }) → race`
- `race.phase: 'lobby'|'countdown'|'racing'|'finished'`; `race.time` (seconds since creation); `race.raceTime` (seconds since racing began).
- `race.start()`: lobby → countdown; racing begins after `COUNTDOWN`.
- `race.step(dt) → Event[]`; Event shapes are defined across Tasks 1-3. This task: `{ type: 'phase', phase }`, `{ type: 'lock', grade, action: 'boost'|'sabotage'|'shield'|null, split: { boost, sabotage, shield } }`.
- `race.vote(userId, grade, action) → boolean` (true when counted).
- `race.tally(grade) → { boost, sabotage, shield }`; `race.nextLockIn() → seconds`.
- Test helper `load(file)` (sets `globalThis.window = globalThis`, then runs the app file with `vm.runInThisContext`) and `advance(race, secs)` (calls `race.step(0.05)` in a loop and returns all events).

- [ ] **Step 1: Write the failing tests** in `race-votes.test.mjs`:

```js
test('countdown then racing', () => {
  const r = createRace({ mode: 'live' }); r.start();
  assert.equal(r.phase, 'countdown'); advance(r, 3.05); assert.equal(r.phase, 'racing');
});
test('latest vote per person counts', () => {
  const r = racing(); r.vote('a', '9', 'boost'); r.vote('a', '9', 'shield');
  assert.deepEqual(r.tally('9'), { boost: 0, sabotage: 0, shield: 1 });
});
test('locks every 5 s and fires the winner, then clears', () => {
  const r = racing(); r.vote('a','9','boost'); r.vote('b','9','boost'); r.vote('c','9','shield');
  const lock = advance(r, 5.05).find(e => e.type === 'lock' && e.grade === '9');
  assert.deepEqual(lock, { type: 'lock', grade: '9', action: 'boost', split: { boost: 2, sabotage: 0, shield: 1 } });
  assert.deepEqual(r.tally('9'), { boost: 0, sabotage: 0, shield: 0 });
});
test('tie goes to the move that reached the top count first', () => {
  const r = racing();
  advance(r, 1); r.vote('a','9','boost'); advance(r, 1); r.vote('b','9','shield');
  advance(r, 1); r.vote('c','9','shield'); advance(r, 1); r.vote('d','9','boost');
  assert.equal(advance(r, 1.05).find(e => e.type === 'lock' && e.grade === '9').action, 'shield');
});
test('empty window fires nothing', () => {
  assert.equal(advance(racing(), 5.05).find(e => e.type === 'lock' && e.grade === '10').action, null);
});
test('votes outside racing and junk are ignored', () => {
  const r = createRace({ mode: 'live' });
  assert.equal(r.vote('a','9','boost'), false);            // lobby
  const q = racing();
  assert.equal(q.vote('a','13','boost'), false);
  assert.equal(q.vote('a','9','dance'), false);
  assert.equal(q.vote(undefined,'9','boost'), false);
});
```

(`racing()` = `createRace({ mode: 'live' })`, `start()`, `advance(r, 3.05)`.)

- [ ] **Step 2: Run to see them fail.** Run: `node --test tests/sled-grand-prix/`. Expected: FAIL, `__NOEL_SGP_RACE` undefined.
- [ ] **Step 3: Implement phases and votes in `race.js`.** Tie-break: keep `reachedAt[grade][action]`, set to `race.time` whenever that action's count goes up. At a lock, among the actions with the highest count above 0, pick the smallest `reachedAt`. Locks happen at `raceTime` 5, 10, 15, 20, 25… while racing.
- [ ] **Step 4: Run tests.** Expected: all PASS.
- [ ] **Step 5: Commit** `race.js` and the tests: `git commit -m "Sled: race rules for phases and grade votes"`.

### Task 2: Race rules: phones, grade lock and reins averaging

**Files:**
- Modify: `apps/sled-grand-prix/race.js`
- Create: `tests/sled-grand-prix/race-reins.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces: `race.reins(userId, grade, rhythm) → boolean` (rhythm clamped to 0-1; NaN rejected). `race.phoneCounts() → { '9': n, … }` (phones heard within 3 s). `race.targetRhythm(grade)` (instant). `race.sleds[grade].rhythm` (smoothed). Grade lock: first grade seen per `userId`, kept across `reset()`; `vote` and `reins` under another grade return false.

- [ ] **Step 1: Write the failing tests:**

```js
test('grade lock', () => { const r = racing(); r.reins('a','9',1);
  assert.equal(r.vote('a','10','boost'), false); assert.equal(r.reins('a','10',1), false); });
test('phones drop out after 3 s of silence', () => { const r = racing();
  ['a','b','c'].forEach(u => r.reins(u,'9',0.5)); assert.equal(r.phoneCounts()['9'], 3);
  advance(r, 3.1); assert.equal(r.phoneCounts()['9'], 0); });
test('live average counts everyone, idle as zero, with a 2-phone prior', () => { const r = racing();
  for (let i = 0; i < 5; i++) r.reins('p'+i,'9',1);
  for (let i = 0; i < 5; i++) r.reins('q'+i,'9',0);
  assertClose(r.targetRhythm('9'), 5/12);
  r.reins('solo','10',1); assertClose(r.targetRhythm('10'), 1/3);
  assert.equal(r.targetRhythm('11'), 0); });
test('solo mode has no prior', () => { const r = createRace({ mode: 'solo', playerGrade: '11' });
  r.start(); advance(r, 3.05); r.reins('you','11',0.8); assertClose(r.targetRhythm('11'), 0.8); });
test('clamps and rejects junk', () => { const r = racing();
  r.reins('a','9',5); assertClose(r.targetRhythm('9'), 1/3);
  assert.equal(r.reins('b','9',NaN), false); assert.equal(r.reins('c','13',0.5), false); });
test('smoothed rhythm follows the target', () => { const r = racing();
  for (let s = 0; s < 3; s++) { r.reins('a','9',1); r.reins('b','9',1); r.reins('c','9',1); r.reins('d','9',1); r.reins('e','9',1); r.reins('f','9',1); r.reins('g','9',1); r.reins('h','9',1); advance(r, 1); }
  assertClose(r.sleds['9'].rhythm, 8/10, 0.03); });
```

- [ ] **Step 2: Run to see them fail.** `node --test tests/sled-grand-prix/` → FAIL.
- [ ] **Step 3: Implement.** Live target = `sum(rhythm of phones heard ≤ 3 s ago) / (n + 2)`, and `0` when `n = 0`; solo uses `/ n`. Smoothing per step: `rhythm += (target − rhythm) · min(1, dt / 0.6)`.
- [ ] **Step 4: Run tests.** Expected: all PASS (Task 1 too).
- [ ] **Step 5: Commit:** `git commit -m "Sled: grade lock, phone heartbeat and average-of-everyone reins"`.

### Task 3: Race rules: movement, moves, finish and phone hint

**Files:**
- Modify: `apps/sled-grand-prix/race.js`
- Create: `tests/sled-grand-prix/race-moves.test.mjs`

**Interfaces:**
- Consumes: Tasks 1-2.
- Produces: `race.sleds[g] = { progress 0-1, rhythm, boostT, slowT, shieldT, finished, finishTime, place }`; `race.standings() → grade[]` (finished by time, then by progress); `race.winner() → grade|null`; `race.reset()` (→ lobby, zero progress and tallies, lock map kept); `race.hintPayload() → { places: {g: 1-4}, tallies: {g: split}, nextLockIn, bpm: 120, counts: {g: n}, winner }`. New events: `{type:'boost', grade}`, `{type:'shield', grade}`, `{type:'snowball', from, to}`, `{type:'hit', grade, from}`, `{type:'blocked', grade, from}`, `{type:'finish', grade, place}`.
- Pinned numbers: progress per second = `1/40 + (1/24 − 1/40) · rhythm`; Boost ×1.4 for 1.5 s; hit ×0.5 for 1.5 s; snowball lands 0.6 s after the lock; a shield set at a lock is active before that lock's snowballs land; the race ends when all four finish, 8 s after the first finisher, or at raceTime 45. `step(dt)` clamps `dt` to 0.1.

- [ ] **Step 1: Write the failing tests:**

```js
test('no phones crawl at base speed', () => { const r = racing(); advance(r, 10);
  assertClose(r.sleds['9'].progress, 10/40, 0.005); });
test('sabotage hits the leader; the leader hits 2nd', () => { const r = racing();
  r.sleds['12'].progress = 0.5; r.sleds['11'].progress = 0.4;
  r.vote('a','9','sabotage'); r.vote('b','12','sabotage');
  const ev = advance(r, 5.7);
  assert.ok(ev.some(e => e.type === 'snowball' && e.from === '9' && e.to === '12'));
  assert.ok(ev.some(e => e.type === 'hit' && e.grade === '11' && e.from === '12')); });
test('same-lock shield blocks, then expires after 3 s', () => { const r = racing();
  r.sleds['12'].progress = 0.5; r.vote('a','12','shield'); r.vote('b','9','sabotage');
  const ev = advance(r, 5.7);
  assert.ok(ev.some(e => e.type === 'blocked' && e.grade === '12' && e.from === '9'));
  assert.equal(r.sleds['12'].slowT, 0); advance(r, 2.4); assert.equal(r.sleds['12'].shieldT, 0); });
test('boost pulls ahead', () => { const r = racing(); r.vote('a','9','boost'); advance(r, 6.6);
  assert.ok(r.sleds['9'].progress > r.sleds['10'].progress); });
test('finish, standings, winner and end 8 s after first finisher', () => { const r = racing();
  r.sleds['10'].progress = 0.999; const ev = advance(r, 0.2);
  assert.deepEqual(ev.find(e => e.type === 'finish'), { type: 'finish', grade: '10', place: 1 });
  assert.equal(r.winner(), '10'); advance(r, 8.1); assert.equal(r.phase, 'finished');
  assert.equal(r.standings()[0], '10'); });
test('reset keeps the grade lock', () => { const r = racing(); r.reins('a','9',1); r.reset();
  assert.equal(r.phase, 'lobby'); assert.equal(r.sleds['9'].progress, 0); assert.equal(r.reins('a','10',1), false); });
test('hint payload', () => { const r = racing(); const h = r.hintPayload();
  assert.deepEqual(Object.keys(h).sort(), ['bpm','counts','nextLockIn','places','tallies','winner']);
  assert.equal(h.bpm, 120); assert.equal(h.winner, null); });
test('a huge frame gap is clamped', () => { const r = racing(); const t = r.time; r.step(10);
  assertClose(r.time - t, 0.1, 1e-9); });
```

- [ ] **Step 2: Run to see them fail.** → FAIL.
- [ ] **Step 3: Implement** with the pinned numbers. Order at a lock: shields, then boosts, then sabotage throws (their targets come from `standings()` at the lock).
- [ ] **Step 4: Run tests.** Expected: all PASS.
- [ ] **Step 5: Commit:** `git commit -m "Sled: movement, boost/sabotage/shield, finish and phone hint"`.

### Task 4: Race rules: computer grades (solo only)

**Files:**
- Modify: `apps/sled-grand-prix/race.js`
- Create: `tests/sled-grand-prix/race-computer.test.mjs`

**Interfaces:**
- Consumes: Tasks 1-3. In `mode: 'solo'` the three grades other than `playerGrade` are computer-run inside `step`; nothing new is exported.
- Behaviour: skill `0.55 + rng()·0.25`; each second the rhythm wobbles ±0.15 (the mistakes); +0.15 while more than 0.04 progress behind the player. Votes once per window: if leading, shield 40% / boost 60%; otherwise sabotage 45% / boost 45% / shield 10%.

- [ ] **Step 1: Write the failing tests** (use a seeded `rng`, e.g. mulberry32 in the test file):

```js
test('computer grades vote and pull in solo', () => { const r = soloRacing('9');
  const locks = advance(r, 25.1).filter(e => e.type === 'lock' && e.grade !== '9');
  assert.ok(locks.filter(e => e.action).length >= 12);
  for (const g of ['10','11','12']) assert.ok(r.targetRhythm(g) >= 0.25 && r.targetRhythm(g) <= 1); });
test('the player grade is never computer-driven', () => { const r = soloRacing('9');
  const locks = advance(r, 25.1).filter(e => e.type === 'lock' && e.grade === '9');
  assert.ok(locks.every(e => e.action === null)); assert.equal(r.targetRhythm('9'), 0); });
test('catch-up help only when behind the player', () => { const r = soloRacing('9');
  r.sleds['9'].progress = 0.6; r.sleds['10'].progress = 0.2; advance(r, 1);
  assert.ok(r.targetRhythm('10') >= r.computerSkill('10')); });  // +0.15 help covers the worst -0.15 wobble
test('live mode has no computer at all', () => { const r = racing();
  const locks = advance(r, 25.1).filter(e => e.type === 'lock');
  assert.ok(locks.every(e => e.action === null)); assert.equal(r.targetRhythm('10'), 0); });
```

(`race.computerSkill(grade)` is exposed for this test only.)

- [ ] **Step 2: Run to see them fail.** → FAIL.
- [ ] **Step 3: Implement** the computer grades in `step`, guarded by `mode === 'solo'`.
- [ ] **Step 4: Run tests.** Expected: all PASS.
- [ ] **Step 5: Commit:** `git commit -m "Sled: computer-run rival grades for solo mode"`.

### Task 5: The 3D world

**Files:**
- Create: `apps/sled-grand-prix/world.js` (ported from the first-pass `app.js`: `trackCenterX`, `trackSlopeY`, `isOnRamp`, `createSleighTexture`, `createSnowTexture`, `buildCraftedSleigh`, `buildRealisticPine`, and the scene in `init3D`)

**Interfaces:**
- Produces: `window.__NOEL_SGP_WORLD.createWorld(host, { palette, reducedMotion }) → world | null` (null when WebGL is unavailable). `palette` holds CSS colour strings read by `app.js` with `ctx.token`: `sky, snow, aurora, gold, wood, brass, g9, g10, g11, g12`.
- `world.resize(w, h)`; `world.render(view, dt)` where `view = { phase, time, sleds }` (the `race.sleds` shape); `world.effect(event)` for the Task 3 events; `world.project(grade) → { x, y, visible }` in CSS pixels; `world.dispose()`.
- Mapping: `z = 8 + progress · (760 − 20)`; lane `x = trackCenterX(z) + (i − 1.5) · 4.2`.

- [ ] **Step 1: Port the mountain.** Track, snow texture, stars, aurora ribbons, finish arch and falling snow. Pines and lantern posts become `InstancedMesh`es (the first pass adds hundreds of separate meshes). Drop the boost pads and the ramps' steering role. Colours come from `palette`.
- [ ] **Step 2: Rebuild the sleds.** Curved runners (`TubeGeometry` along a curve), wood body, brass trim, grade-coloured accents, a Santa rider from the first pass, and a large grade-number banner as a camera-facing `Sprite` from a canvas texture. Sleds keep their lane with sway and lean only.
- [ ] **Step 3: Effects and camera.** Spark trail whose strength follows `rhythm` (brighter while `boostT > 0`); snowball arc from thrower to target over 0.6 s; hit wobble and snow puff; aurora dome while `shieldT > 0`; glance spark on `blocked`. Wide "broadcast" camera above and behind the pack's middle: its distance grows with the gap between 1st and 4th (`clamp(14 + gapZ · 0.9, 14, 60)`) and with narrow aspect ratios, so all four stay in frame. Reduced motion: no camera sway, slower snow. Device pixel ratio `min(devicePixelRatio, 1.5)`. `dispose()` frees every geometry, material and texture, then `renderer.forceContextLoss()`.
- [ ] **Step 4: Verify it parses and passes the static check.** Run `node --check apps/sled-grand-prix/world.js` and `npm run check -- --app sled-grand-prix`. Expected: no errors. The world is seen on screen for the first time in Task 6, Step 6, which also pins Review Focus 2.
- [ ] **Step 5: Commit:** `git commit -m "Sled: 3D mountain, rebuilt sleds, effects and broadcast camera"`.

### Task 6: Big screen, solo mode

**Files:**
- Rewrite: `apps/sled-grand-prix/app.js`, `apps/sled-grand-prix/app.css`
- Create: `apps/sled-grand-prix/sound.js`
- Create: `apps/sled-grand-prix/remote.js` (the rhythm scorer only; the phone UI comes in Task 8)
- Create: `tests/sled-grand-prix/rhythm.test.mjs`

**Interfaces:**
- Consumes: `__NOEL_SGP_RACE`, `__NOEL_SGP_WORLD`.
- Produces: `window.__NOEL_REMOTES['sled-grand-prix'] = { mount, createRhythm }` (`mount` is a stub until Task 8). `createRhythm({ bpm = 120 }) → { pull(side: 'L'|'R', t), score(t) → 0-1, streak() → int }`. `window.__NOEL_SGP_SOUND.createSound(ctx) → { bell(), boost(), hit(), shield(), glance(), fanfare(), setMuted(bool), stop() }`.

- [ ] **Step 1: Write the failing rhythm tests:**

```js
const pulls = (rh, gap, n, sides = ['L','R']) => { for (let i = 0; i < n; i++) rh.pull(sides[i % sides.length], i * gap); return (n - 1) * gap; };
test('steady alternation at 120 bpm scores high', () => { const rh = createRhythm({ bpm: 120 });
  const t = pulls(rh, 0.5, 7); assert.ok(rh.score(t) >= 0.85); assert.ok(rh.streak() >= 5); });
test('slightly off still counts', () => { const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 0.55, 7)) >= 0.6); });
test('mashing scores low', () => { const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 0.1, 20)) <= 0.2); });
test('same side scores low', () => { const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 0.5, 7, ['L'])) <= 0.2); });
test('dragging scores low', () => { const rh = createRhythm({ bpm: 120 }); assert.ok(rh.score(pulls(rh, 1.0, 5)) <= 0.35); });
test('idle fades to zero', () => { const rh = createRhythm({ bpm: 120 }); const t = pulls(rh, 0.5, 7);
  assert.equal(rh.score(t + 3), 0); assert.equal(rh.streak(), 0); });
test('junk sides are ignored', () => { const rh = createRhythm({ bpm: 120 }); rh.pull('X', 0); assert.equal(rh.score(0), 0); });
```

- [ ] **Step 2: Run to see them fail.** → FAIL.
- [ ] **Step 3: Implement `createRhythm` in `remote.js`.** `T = 60 / bpm`. Keep the last 6 pulls within 3 s. Each consecutive pair scores `q = 0` if both pulls are on the same side, else `max(0, 1 − |interval − T| / (0.5·T))`. The score is the mean `q`, or 0 with fewer than 2 pulls. Fade: when `t − lastPull > 1.5·T`, multiply by `max(0, 1 − (gap − 1.5·T) / 1.5)`. Streak counts consecutive pairs with `q ≥ 0.6`, and resets when a pair scores lower or the score fades to 0.
- [ ] **Step 4: Run tests.** Expected: all PASS.
- [ ] **Step 5: Build solo mode in `app.js`, `app.css` and `sound.js`.**
  - `mount`: load `race.js`, `world.js`, `sound.js` and `remote.js` once (a `loadClassicScript` promise cache, as in `apps/sprint-telemetry/app.js`), then build the screen. Without WebGL, show four HTML progress lanes with grade labels; the rules still run.
  - **Start overlay:** four grade banners over the live 3D scene (snow, aurora, sleds idling at the gates), so something moves in the first five seconds. A click creates `createRace({ mode: 'solo', playerGrade })` and calls `start()`.
  - **HUD:** standings strip (top centre, clear of the 150×64 corner); vote countdown ring; one rhythm meter per grade; the callout banner; a beat pulse; sound toggle (top right, unmuted by default).
  - **Solo panel:** Boost / Sabotage / Shield buttons with inline SVG icons and keycaps 1 / 2 / 3; a reins hint with ← / → keycaps and a streak meter.
  - **Input:** `ctx.on(window, 'keydown')` handles 1/2/3 → `race.vote('you', playerGrade, action)` and ArrowLeft/ArrowRight → `rhythm.pull('L'|'R', race.time)`. Ignore `e.repeat`; leave Escape alone. Every frame, `race.reins('you', playerGrade, rhythm.score(race.time))`.
  - **Frame loop:** `ctx.frame` runs `race.step(dt)`. Events go to `world.effect`, the callouts and the sounds. Then `world.render`. `bell()` on each 120 bpm beat while racing.
  - **Callout copy (exact):** `Grade 9 voted Boost!` · `Grade 10 voted Sabotage: snowball on Grade 12!` · `Grade 11's shield blocked Grade 9's snowball!` · `Grade 12 raised a shield!` · `Grade 11 wins!`
  - **Podium:** places 1-4, **Race Again** (same grade) and **Switch Grade** (back to the start overlay).
  - **`app.css`:** palette block first (night sky, snow, aurora, lantern gold, wood, brass, and four grade colours that stay distinct in a dim gym without a red/green Christmas pairing), then everything via `var(--sgp-…)`.
  - **Reduced motion:** callouts fade instead of sliding, no beat-pulse scaling.
- [ ] **Step 6: Verify (Review Focus 1 and 2).** At 1366×768, 1920×1080 and 900×1200, run a solo race and sample `world.project(g).visible` for all four grades every 0.5 s. Expected: always true, and the banners are readable in screenshots. Run `npm run check -- --app sled-grand-prix`: PASS, then look at `.check/sled-grand-prix*.png`. Open `index.html#app=sled-grand-prix` from disk and play a solo race: steady arrows win, mashing loses, 1/2/3 and the buttons vote, Race Again and Switch Grade work. Put the app down mid-race and pick it up again three times: no console errors, no WebGL warnings, no sound left playing.
- [ ] **Step 7: Commit:** `git commit -m "Sled: solo race on the big screen with votes, reins and podium"`.

### Task 7: Live mode, contract and the crowd simulator

**Files:**
- Modify: `core/contract.js` (add-only), `apps/sled-grand-prix/app.js`, `apps/sled-grand-prix/app.css`
- Create: `apps/sled-grand-prix/devcrowd.js`

**Interfaces:**
- Consumes: Tasks 1-6.
- Produces: contract entry `'stage:sled-reins': { payload: '{ grade: "9"|"10"|"11"|"12", rhythm: number, userId: string }', doc: 'A phone\'s reins rhythm score (0-1) for its grade in Grade Sled Grand Prix, about once a second in the lobby and while racing.' }`. The `stage:sled-action` `doc` becomes `'A phone\'s vote for its grade\'s next move in Grade Sled Grand Prix (latest vote per person per 5-second window counts).'` and its payload stays unchanged. `window.__NOEL_SGP_DEVCROWD.mount(root, ctx, host)`, where `host = { appId, isLive(), onHint(fn) → off, race() }`.

- [ ] **Step 1: Add the contract entries** above. Run `npm run check -- --app sled-grand-prix`. Expected: PASS.
- [ ] **Step 2: Wire live mode in `app.js`.**
  - `stage:status` → `setLive(active)`. `stage:sled-reins` and `stage:sled-action` call `setLive(true)` first if needed, then `race.reins` / `race.vote(userId, grade, action)`.
  - `setLive(true)`: new `createRace({ mode: 'live' })`, a lobby with four starting gates showing `Grade 9 · 84 phones` from `race.phoneCounts()`, and no solo panel.
  - `setLive(false)`: throw the live race away and show the solo start overlay.
  - `stage:reveal` with `appId === 'sled-grand-prix'`: lobby → `start()`; finished → `reset()`; ignored otherwise.
  - Emit `stage:mode-hint { appId: 'sled-grand-prix', phase, payload: race.hintPayload() }` on every phase change and every 1 s (`ctx.interval`) while live.
  - At each lock, flash every grade's vote split as three small bars beside its sled (`world.project`), in both live and solo modes.
- [ ] **Step 3: Build `devcrowd.js`** (loaded only with `?devcrowd=1`; the panel docks at the bottom right).
  - Stage on/off.
  - Phones 0-300, with an even or uneven split (uneven = 150 / 30 / 60 / 60).
  - Per-grade skill slider (mean rhythm), a "mashers" toggle that sends rhythm ≤ 0.15, and a vote leaning (random / boost / sabotage / shield).
  - A Reveal button and an FPS readout.
  - Fake phones fire the real `ctx.events` (`stage:sled-reins` every 1 s, staggered; votes at random times in each window), so they take exactly the live path.
- [ ] **Step 4: Verify fairness and load.** With `index.html?devcrowd=1#app=sled-grand-prix`: uneven split, Grade 9's 150 phones as mashers and Grade 10's 30 at skill 0.9 → Grade 10 wins. Then 300 phones at full blast: the FPS readout holds about 60 on this laptop.
- [ ] **Step 5: Verify the show loop.** Stage on → lobby counts rise; Reveal → 3-2-1 → race → podium; Reveal → lobby; Reveal → next race. No catch-up help: with equal skill everywhere, finish order follows the votes.
- [ ] **Step 6: Verify the Kill-Switch (Review Focus 3).** Turn Stage off mid-race. Expected: solo start overlay, no gates, vote flashes or live HUD left, no console errors. Then send one `stage:sled-reins` from the panel. Expected: it switches back to live.
- [ ] **Step 7: Commit:** `git commit -m "Sled: live assembly mode, stage:sled-reins and the crowd simulator"`.

### Task 8: Phone screen and phone preview

**Files:**
- Modify: `apps/sled-grand-prix/remote.js` (add `mount`), `apps/sled-grand-prix/devcrowd.js` (phone preview)
- Create: `apps/sled-grand-prix/remote.css`

**Interfaces:**
- Consumes: `createRhythm` (Task 6) and `host.onHint` (Task 7).
- Remote contract, written as the header comment of `remote.js`:
  - `r.user { userId, username, avatar, grade? }`, `r.phase`, `r.payload` (the latest hint payload).
  - `r.onPhase(fn(phase, payload))`, called on every hint.
  - `r.send('sled-vote', { action, grade })` → `stage:sled-action`; `r.send('sled-reins', { rhythm, grade })` → `stage:sled-reins`.
  - `r.on`, `r.frame`, `r.timeout`, `r.cleanup` (tracked); `r.reducedMotion`.
  - Needs `app.css` (palette) and `remote.css`. The mount element sits inside `.app-sled-grand-prix`.

- [ ] **Step 1: Build `mount(el, r)`.**
  - **Grade picker:** shown when `r.user.grade` is not 9-12. Copy: `Which grade are you racing for?` and four big buttons.
  - **`lobby`:** `Waiting for the race`, `{n} phones in Grade {g}`, and practice reins.
  - **`racing`:** the spec's sketch. Header `GRADE {g} · {place}` (1st/2nd/3rd/4th); `Next move in {s}s` with a ring; three vote buttons (inline SVG) showing this grade's split bars from the payload; two rein pads where a pointerdown on the left/right pad is a pull; a free-running beat pulse at 120 bpm; `streak x{n}`.
  - **`finished`:** `Grade {g} finished {place}`.
  - Every 1 s (through `r.frame`) in lobby and racing, `r.send('sled-reins', { rhythm: score, grade })`. A vote tap calls `r.send('sled-vote', { action, grade })` and highlights the choice until the lock.
  - Portrait first, touch targets ≥ 48 px, one-handed, no sound.
- [ ] **Step 2: Build the phone preview in `devcrowd.js`.** A phone frame with a grade select (including "none" to test the picker). It mounts `__NOEL_REMOTES['sled-grand-prix'].mount` with a fake `r` wired to `host.onHint` and `ctx.events.emit`, following `apps/sprint-telemetry/stage.js`.
- [ ] **Step 3: Verify.** With `?devcrowd=1`, open the phone preview, pick a grade, start a race with Reveal, vote and pull. Expected: the big screen's tallies and that grade's rhythm meter respond; the place and countdown on the phone match the big screen within about 1 s; the finished state shows. `npm run check -- --app sled-grand-prix`: PASS.
- [ ] **Step 4: Commit:** `git commit -m "Sled: phone screen with votes, reins and grade picker"`.

### Task 9: Slot, final checks and PR notes

**Files:**
- Modify: `core/manifest.js` (the `sled-grand-prix` line only)

- [ ] **Step 1: Update the slot line** to `{ id: 'sled-grand-prix', title: 'Sled Grand Prix', owner: 'gretsky', kind: 'app', object: 'trophy', size: [1120, 700], blurb: 'Four grades, four sleds: vote on moves and pull the reins together to win.', mobile: false }`.
- [ ] **Step 2: Full checks.** Run `node --test tests/sled-grand-prix/` (Expected: all PASS) and `npm run check` (Expected: PASS on both desks). Look at `.check/sled-grand-prix-3d-laptop.png` and `-3d-projector.png`.
- [ ] **Step 3: Back-row test.** Take a 1920×1080 race screenshot, scale it to 480×270 and look. Expected: you can tell which sled is which grade, and who leads.
- [ ] **Step 4: Spec "Done means" walk-through.** Tick each item in the spec against the running app.
- [ ] **Step 5: Commit** `git commit -m "Sled: slot for the whole-grade race"`, then draft the PR #45 description: what changed, files outside the app folder (`core/contract.js`, `core/manifest.js`, `tests/`), the five Core asks from the spec, and handpicked elements (picked or pending). Do not push until Jeramy says so.
