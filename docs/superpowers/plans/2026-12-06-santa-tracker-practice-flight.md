# Santa Tracker: Practice Flight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `apps/santa-tracker/` as the Practice Flight: a crowd-voted, vote → fly → drop loop on one continuous 3D night globe, with a dive from orbit into a tiny town where a present bundle lands.

**Architecture:** Pure game logic (countdown, city choices, vote tally, phase director, boost, quality governor) lives in one browser-and-Node classic script with unit tests. A THREE scene module owns the globe, sleigh, trail, falling presents and camera; a town module owns the procedural town and the drop. `app.js` is thin glue: it loads the helpers, runs the director every frame, draws the DOM overlay (banner, city cards, vote bars, countdown, counter) and talks to Stage Live only through `ctx.events`.

**Tech Stack:** Vanilla classic scripts, THREE 0.187 (`vendor/three/three.js`, global `THREE`), GSAP optional (`vendor/gsap`), Node's built-in `node --test` for logic tests, `npm run check` (Playwright) for the app.

**Spec:** `docs/superpowers/specs/2026-12-06-santa-tracker-practice-flight-design.md`

## Global Constraints

- Runs from double-clicked `index.html` (`file://`): no `import`/`export`, no `fetch`/XHR, no network, no CDNs.
- All listeners, frames, timers and cleanup through `ctx.*`; sound only through `ctx.audio`; never create an AudioContext.
- Raw colours only in the palette block at the top of `app.css` on `.app-santa-tracker`; WebGL colours via `ctx.token('--name')`; every selector scoped under `.app-santa-tracker`. No emoji (inline SVG only).
- Full screen at any size via `ctx.onResize`. Any Escape use calls `e.preventDefault()`. `mobile: false` stays.
- Timings: vote **15 s**, fly **10 s** at 1x speed, drop **10 s**. First vote visible within **5 s** of opening.
- Countdown copy: Dec 1–23 "N days to Christmas Eve"; Dec 24 "Tonight's the night"; otherwise count to the next Christmas Eve. Visitor's local date.
- Phone event (already on `stage/core`): `stage:tracker-vote` `{ kind: "detour"|"boost", choice?: string, userId: string }`. `choice` = city id. One vote per `userId` per round, latest wins. Boost speed effect capped.
- App tells phones the phase with `stage:mode-hint` `{ appId: 'santa-tracker', phase, payload? }` on every phase change only.
- All user-facing strings in `apps/santa-tracker/copy.js` (Neon may polish later).
- Removed: history slider, city dropdown, "watch city", 24 h schedule, time zones, ETAs.

## Review Focus

1. **Window resized or desk switched mid-dive** → canvas, camera and city cards re-fit with no stretch or stranded labels. (Task 4 and Task 6 resize checks.)
2. **App closed mid-flight or mid-drop, then reopened** → no leftover frame loops, sounds or WebGL contexts; the loop restarts cleanly from the intro. (Task 8 close-and-reopen check.)
3. **Votes for a city from a previous round, unknown ids, or a burst of 300 votes in one frame** → ignored or tallied without jank. (Task 1 tally tests, Task 7 burst simulation.)
4. **Phones connect or disconnect mid-round** (`stage:status` flips) → the bars appear or hide without resetting the round. (Task 7.)
5. **Slow laptop** → the governor lowers quality instead of dropping below about 45 fps. (Task 2 governor tests, Task 8 throttled check.)

---

## File Structure

| File | Responsibility |
| --- | --- |
| `apps/santa-tracker/flight-logic.js` | **Create.** Pure logic, global `santaTrackerLogic`. No DOM, no THREE. Loads in the browser and in Node. |
| `apps/santa-tracker/copy.js` | **Create.** Global `santaTrackerCopy`: every visible string. |
| `apps/santa-tracker/world.js` | **Create.** Global `createSantaTrackerWorld`: renderer, globe, city lights, option markers, sleigh, trail, falling presents, camera rig. |
| `apps/santa-tracker/town.js` | **Create.** Global `createSantaTrackerTown`: procedural town group and the drop animation. |
| `apps/santa-tracker/crowd.js` | **Create.** Global `mountSantaTrackerCrowd`: `?devcrowd=1` simulator panel. |
| `apps/santa-tracker/remote.js` | **Create.** Phone screen, registers `window.__NOEL_REMOTES['santa-tracker']`. |
| `apps/santa-tracker/app.js` | **Rewrite.** Loader, director wiring, DOM overlay, input, events, sound. |
| `apps/santa-tracker/app.css` | **Rewrite.** Palette block plus overlay styles for projector legibility. |
| `apps/santa-tracker/models.js` | **Keep/extend.** Sleigh and reindeer reused; house model may feed the town. |
| `apps/santa-tracker/atlas-data.js`, `route-data.js` | **Keep.** Land shapes and city names and coordinates (notes ignored). |
| `core/contract.js` | **Modify (add-only).** Add `stage:status`, `stage:tracker-vote`, `stage:mode-hint` byte-identical to `origin/stage/core`. |
| `core/manifest.js` | **Modify.** Update the blurb only: "Help Santa test-fly his route: vote where he goes next." |
| `tools/tests/santa-tracker-logic.test.mjs` | **Create.** Node unit tests for `flight-logic.js`. |

Test harness pattern (top of the test file): read `apps/santa-tracker/flight-logic.js`, run it with `vm.runInNewContext(src, sandbox)` where `sandbox.window = sandbox`, then `const L = sandbox.santaTrackerLogic`. `flight-logic.js` therefore ends with `(typeof window !== 'undefined' ? window : globalThis).santaTrackerLogic = { ... }`.

Run all logic tests: `node --test tools/tests/`

---

### Task 1: Countdown, city choices and vote tally

**Files:**
- Create: `apps/santa-tracker/flight-logic.js`
- Test: `tools/tests/santa-tracker-logic.test.mjs`

**Interfaces:**
- Produces (on `santaTrackerLogic`):
  - `countdown(date: Date) -> { kind: 'days', days: number } | { kind: 'tonight' }`
  - `cityId(name: string) -> string` (lowercase ASCII slug: `'Ho Chi Minh City' -> 'ho-chi-minh-city'`, `'Nouméa' -> 'noumea'`)
  - `toCities(route: Array<[name, lat, lon, ...]>) -> Array<{ id, name, lat, lon }>`
  - `distanceKm(a: {lat,lon}, b: {lat,lon}) -> number` (great circle, Earth radius 6371)
  - `pickOptions(cities, from: {lat,lon}, visited: Set<string>, rand: () => number) -> [near, mid, far]`
  - `createTally(optionIds: string[]) -> { vote(userId, choice) -> boolean, counts() -> Record<id, number>, total() -> number, winner(rand, presenterPick?: string) -> string }`
  - `NORTH_POLE = { id: 'north-pole', name: 'North Pole', lat: 90, lon: 0 }`

- [ ] **Step 1: Write the failing tests**

```js
test('countdown', () => {
  assert.deepEqual(L.countdown(new Date(2026, 11, 6, 14)), { kind: 'days', days: 18 });
  assert.deepEqual(L.countdown(new Date(2026, 11, 23, 23, 59)), { kind: 'days', days: 1 });
  assert.deepEqual(L.countdown(new Date(2026, 11, 24, 0, 1)), { kind: 'tonight' });
  assert.deepEqual(L.countdown(new Date(2026, 11, 25)), { kind: 'days', days: 364 });
  assert.deepEqual(L.countdown(new Date(2027, 0, 1)), { kind: 'days', days: 357 });
  assert.deepEqual(L.countdown(new Date(2027, 2, 14, 12)), { kind: 'days', days: 285 }); // across a DST change
});
test('cityId', () => {
  assert.equal(L.cityId('Ho Chi Minh City'), 'ho-chi-minh-city');
  assert.equal(L.cityId('Nouméa'), 'noumea');
});
test('pickOptions: three distinct unvisited cities, near < mid < far', () => {
  const cities = L.toCities(santaTrackerRoute); // load route-data.js into the same sandbox
  const from = cities.find(c => c.id === 'tokyo');
  const visited = new Set(['tokyo', 'osaka']);
  const opts = L.pickOptions(cities, from, visited, seeded(1));
  assert.equal(new Set(opts.map(o => o.id)).size, 3);
  opts.forEach(o => assert.ok(!visited.has(o.id)));
  const d = opts.map(o => L.distanceKm(from, o));
  assert.ok(d[0] < d[1] && d[1] < d[2]);
});
test('pickOptions: fewer than 3 unvisited resets the pool but never offers the current city', () => {
  const cities = L.toCities(santaTrackerRoute);
  const from = cities[0];
  const visited = new Set(cities.slice(0, -2).map(c => c.id));
  const opts = L.pickOptions(cities, from, visited, seeded(2));
  assert.equal(opts.length, 3);
  assert.ok(!opts.some(o => o.id === from.id));
});
test('tally: latest vote wins, unknown choices ignored', () => {
  const t = L.createTally(['a', 'b', 'c']);
  assert.equal(t.vote('u1', 'a'), true);
  t.vote('u1', 'b');
  assert.equal(t.vote('u2', 'zzz'), false);
  assert.deepEqual(t.counts(), { a: 0, b: 1, c: 0 });
  assert.equal(t.total(), 1);
});
test('tally: winner, ties and no votes', () => {
  const t = L.createTally(['a', 'b', 'c']);
  t.vote('u1', 'a'); t.vote('u2', 'b');
  assert.equal(t.winner(() => 0, 'b'), 'b');          // tie -> presenter pick among leaders
  assert.ok(['a', 'b'].includes(t.winner(() => 0.99))); // tie -> random among leaders
  t.vote('u3', 'a');
  assert.equal(t.winner(() => 0, 'c'), 'a');          // clear leader beats presenter pick
  const empty = L.createTally(['a', 'b', 'c']);
  assert.equal(empty.winner(() => 0, 'c'), 'c');      // no votes -> presenter pick
});
test('tally: 300 votes in a burst', () => {
  const t = L.createTally(['a', 'b', 'c']);
  for (let i = 0; i < 300; i++) t.vote('u' + i, ['a', 'b', 'c'][i % 3]);
  assert.equal(t.total(), 300);
});
```

`seeded(n)` is a tiny deterministic PRNG helper defined in the test file (mulberry32).

- [ ] **Step 2: Run tests, verify they fail**

Run: `node --test tools/tests/`
Expected: FAIL (`santaTrackerLogic` undefined).

- [ ] **Step 3: Implement the Task 1 functions in `flight-logic.js`**

`countdown`: compare local calendar days (`new Date(y, m, d)`), round the day difference with `Math.round` so DST hours don't shift it. `pickOptions` bands: **near** is a random pick from the 6 nearest unvisited cities. **mid** is a random pick with distance in [2500, 6500) km. **far** is a random pick with distance ≥ 7000 km. If a band is empty, take the unvisited city closest to that band's range from those not already chosen. Exclude the city at `from` (distance < 1 km) at all times. Then sort the three by distance.

- [ ] **Step 4: Run tests, verify they pass**

Run: `node --test tools/tests/`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/santa-tracker/flight-logic.js tools/tests/santa-tracker-logic.test.mjs
git commit -m "Santa Tracker: countdown, city choices and vote tally logic"
```

---

### Task 2: Phase director, boost and quality governor

**Files:**
- Modify: `apps/santa-tracker/flight-logic.js`
- Test: `tools/tests/santa-tracker-logic.test.mjs`

**Interfaces:**
- Produces:
  - `TIMINGS = { intro: 3, vote: 15, lock: 1.5, fly: 10, drop: 10 }` (seconds)
  - `boostMultiplier(tapsLastSecond: number) -> number`: `1 + 0.6 * (1 - exp(-taps / 12))`, so 0 → 1, capped below 1.6
  - `createDirector({ timings = TIMINGS, onPhase }) -> { update(dt, speed = 1), closeVote(), skip(), phase: string, progress: number (0..1), round: number }`
    - Phase order: `intro → vote → lock → fly → drop → vote → …`; `round` increments on entering `vote` (first vote is round 1).
    - `speed` scales only the `fly` phase.
    - `closeVote()` jumps from `vote` to `lock`; no-op otherwise. `skip()` ends the current phase.
    - `onPhase(phase, round)` fires once per phase entry, including the first `intro` on creation.
  - `createGovernor({ levels = 3 }) -> { sample(dtSeconds) -> number /* level 0..levels-1, starts at levels-1 */ }`. Drop a level when the mean frame time is > 22 ms over the last 2 s. Raise a level when it is < 14 ms over the last 6 s. Wait 3 s after any change before changing again.

- [ ] **Step 1: Write the failing tests**

```js
test('director sequence and timings', () => {
  const seen = [];
  const d = L.createDirector({ onPhase: (p, r) => seen.push(p + r) });
  const step = (secs, speed) => { for (let t = 0; t < secs; t += 0.05) d.update(0.05, speed); };
  step(3.01); assert.equal(d.phase, 'vote'); assert.equal(d.round, 1);
  step(15.05); assert.equal(d.phase, 'lock');
  step(1.55); assert.equal(d.phase, 'fly');
  step(10.05); assert.equal(d.phase, 'drop');
  step(10.05); assert.equal(d.phase, 'vote'); assert.equal(d.round, 2);
  assert.deepEqual(seen, ['intro0', 'vote1', 'lock1', 'fly1', 'drop1', 'vote2']);
});
test('boost shortens the flight', () => {
  const d = L.createDirector({ onPhase() {} });
  d.skip(); d.skip(); d.skip(); assert.equal(d.phase, 'fly');
  for (let t = 0; t < 7; t += 0.05) d.update(0.05, 1.5);
  assert.equal(d.phase, 'drop');
});
test('closeVote and skip', () => {
  const d = L.createDirector({ onPhase() {} });
  d.closeVote(); assert.equal(d.phase, 'intro');
  d.skip(); d.closeVote(); assert.equal(d.phase, 'lock');
});
test('boostMultiplier', () => {
  assert.equal(L.boostMultiplier(0), 1);
  assert.ok(L.boostMultiplier(10) > 1.2);
  assert.ok(L.boostMultiplier(1000) < 1.6);
});
test('governor steps down under slow frames and back up', () => {
  const g = L.createGovernor({ levels: 3 });
  let level = 2;
  for (let i = 0; i < 120; i++) level = g.sample(0.033);
  assert.ok(level < 2);
  for (let i = 0; i < 1500; i++) level = g.sample(0.008);
  assert.equal(level, 2);
});
```

- [ ] **Step 2: Run tests, verify they fail** — `node --test tools/tests/` → new tests FAIL.
- [ ] **Step 3: Implement the Task 2 functions in `flight-logic.js`**
- [ ] **Step 4: Run tests, verify they pass** — `node --test tools/tests/` → all PASS.
- [ ] **Step 5: Commit** — `git commit -m "Santa Tracker: phase director, boost and quality governor"`

---

### Task 3: The night globe and the sleigh

**Files:**
- Create: `apps/santa-tracker/world.js`
- Rewrite: `apps/santa-tracker/app.css` (palette block now; overlay styles grow in Task 4)
- Modify: `apps/santa-tracker/models.js` (only if the sleigh needs a lighter or prettier build)

**Interfaces:**
- Consumes: `santaTrackerAtlas` (countries and coastlines), `createSantaTrackerModels(ink)`, `ink` object built in `app.js` from `ctx.token('--atlas-*')`.
- Produces: `createSantaTrackerWorld(canvas, { atlas, cities, ink, reducedMotion }) -> world` with:
  - `world.resize(width, height, pixelRatio)` (pixelRatio already capped by caller to ≤ 1.75)
  - `world.render(dt, t)`
  - `world.setQuality(level: 0|1|2)`
  - `world.setOptions(cities: Array<{id,lat,lon}>)` glowing pulsing markers; `world.highlight(id | null)`
  - `world.screenPoint(city: {lat,lon}) -> { x, y, visible }` in CSS pixels, for DOM cards
  - `world.idleAt(city)`: sleigh bobbing above `city` (North Pole at start), orbit camera framing it
  - `world.dispose()`: frees geometries, materials, textures, renderer

Look and feel, decided by the spec: a night-side globe; land is drawn from atlas data (a canvas texture is fine) with warm city-light dots for every city in `cities`; a soft atmosphere rim; a slow aurora shimmer near the pole; the sleigh and reindeer bob. Stylised low-poly with instancing for the lights. Level 0 quality has no atmosphere shader extras and half-density stars.

- [ ] **Step 1: Build `world.js` with the interface above.** Temporarily mount it from `app.js`, idling at `NORTH_POLE`.
- [ ] **Step 2: Verify by eye.** Open `index.html#app=santa-tracker` and `index.html?desk=3d#app=santa-tracker` (Playwright or browser pane screenshot). Expected: a lit night globe and the bobbing sleigh above the pole; motion within 5 s; resizing the window refits with no stretching.
- [ ] **Step 3: Run the app check** — `npm run check -- --app santa-tracker` → PASS. Look at the `.check/santa-tracker-*.png` screenshots.
- [ ] **Step 4: Commit** — `git commit -m "Santa Tracker: night globe and sleigh"`

---

### Task 4: The vote loop on screen (offline)

**Files:**
- Create: `apps/santa-tracker/copy.js`
- Rewrite: `apps/santa-tracker/app.js`
- Modify: `apps/santa-tracker/app.css`
- Modify: `core/manifest.js` (blurb line only)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces in `app.js` (internal, used by Tasks 5–8):
  - `state = { director, tally, options, current /* city */, visited: Set, presenterPick, presents: number, phones: number, boostTaps: number[] }`
  - `enterPhase(phase, round)`: the single place each phase starts (picks options on `vote`, resolves the winner on `lock`, starts flight on `fly`, starts drop on `drop`) and emits `stage:mode-hint`
  - `copy.js`: `santaTrackerCopy = { banner(countdown) -> string, vote: 'Where should Santa fly next?', voteHintPhones: 'Vote on your phone', voteHintOffline: 'Click a city or press 1, 2 or 3', locked(name) -> string, flying(name) -> string, delivered: 'Presents delivered', boost: 'Boost!' }`. `banner` returns `"Practice Flight · 18 days to Christmas Eve"` or `"Practice Flight · Tonight's the night"`.

Overlay (DOM over the canvas, projector-sized type; scale off the shorter screen side):
- Top banner: `copy.banner(countdown(new Date()))`.
- During `vote`: three city cards anchored near their globe markers via `world.screenPoint` (fall back to a bottom row if a point isn't visible), each with name, vote bar and percent; a countdown ring; the hint line (phones or offline wording, from `state.phones > 0`).
- During `lock`: the winning card grows and glows; the others fade.
- Presents counter, bottom corner, ticking.

Input (all through `ctx.on`): click/tap a card or keys `1`–`3` set `presenterPick` and highlight it. `Enter` calls `director.closeVote()`. `N` calls `director.skip()`. No Escape handling.

Phone hint on each phase: `ctx.events.emit('stage:mode-hint', { appId: 'santa-tracker', phase, payload })`. Payload for `vote` is `{ round, options: [{ id, name }] }`, for `fly` it is `{ round, to: { id, name } }`, and otherwise `{ round }`. **This event is not on `main` yet**, so this task also adds the three contract entries below to `core/contract.js` after `desk:notify`, copied byte for byte from `git show origin/stage/core:core/contract.js` (the comment line plus `stage:status`, `stage:tracker-vote`, `stage:mode-hint`).

Until Task 5 and Task 6 exist, `fly` and `drop` just hold the camera on the destination so the loop runs end to end.

- [ ] **Step 1: Write `copy.js`, add the contract entries, update the manifest blurb, rewrite `app.js` and `app.css`.**
- [ ] **Step 2: Run logic tests** — `node --test tools/tests/` → PASS (unchanged).
- [ ] **Step 3: Verify by eye.** Open `index.html#app=santa-tracker`. Expected: the banner reads "Practice Flight · 18 days to Christmas Eve" on 2026-12-06. The first vote appears by 5 s. Clicking a card highlights it. Enter locks it and the loop advances. N skips. Resize the window mid-vote and the cards follow their markers.
- [ ] **Step 4: Run the full check (contract changed)** — `npm run check` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Santa Tracker: vote loop, overlay and Stage Live contract keys"`

---

### Task 5: The fast flight and falling presents

**Files:**
- Modify: `apps/santa-tracker/world.js`, `apps/santa-tracker/app.js`

**Interfaces:**
- Produces on `world`:
  - `world.startFlight(from, to)`: builds the arc. Altitude rises with distance.
  - `world.updateFlight(p: number /* 0..1 eased by caller */, boost: number /* multiplier */)`: places the sleigh and runs a chase camera behind and above it. A glittering trail grows, flaring with `boost`. About every 0.15 s a small present tumbles off, falls to the surface and twinkles out. All presents are pooled (no allocation per frame) and the pool size scales with quality.
  - `world.arrive()`: the sleigh slows over the destination.
- `app.js`: `fly` progress = `director.progress`, eased. The speed passed to `director.update` is `boostMultiplier(boostTaps in the last 1 s)`. The presents counter climbs during `fly`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify by eye.** Pick a far city and fly. Expected: the chase reads clearly as fast, presents visibly drop along the path, and there are no hitches at the end of the arc. Fly across the date line (e.g. Tokyo → Honolulu if present, or any ±180° crossing) and check the arc takes the short way.
- [ ] **Step 3: Run the app check** — `npm run check -- --app santa-tracker` → PASS.
- [ ] **Step 4: Commit** — `git commit -m "Santa Tracker: fast flight with falling presents"`

---

### Task 6: The dive and the town drop (the money shot)

**Files:**
- Create: `apps/santa-tracker/town.js`
- Modify: `apps/santa-tracker/world.js`, `apps/santa-tracker/app.js`

**Interfaces:**
- Produces: `createSantaTrackerTown(THREE, ink, seed: number) -> { group: THREE.Group, play(p: number /* 0..1 over the drop */), reset(seed: number), dispose() }`
  - A tiny snowy town: cottages with snowy roofs and warm windows, a square with a tree, snow on the ground, varied by seed. Instanced where it helps.
  - `play(p)` choreography: the bundle falls (0–0.25), its parachute opens (0.25–0.45), it bursts (≈0.5), and gifts bounce onto roofs and streets with real little bounces (0.5–0.8) while windows light one by one. It settles by 0.9.
- On `world`:
  - `world.beginDrop(city)`: places the town on the globe surface at `city`, oriented to the surface normal and tiny relative to the globe, then starts the camera dive.
  - `world.updateDrop(p)`: one continuous camera path, orbit → down to the town at dusk-level framing (0–0.3), hold on the drop (0.3–0.85), pull back up to orbit (0.85–1). It calls `town.play`. A floating city-name title sits over the town.
  - `world.endDrop()` resets and hides the town for reuse.
  - With `reducedMotion`: replace the dive and pull-back with a cross-fade to the town framing and back, plus slow pans.
- `app.js`: `drop` progress drives `world.updateDrop`. The counter jumps by a big playful amount when the bundle bursts. `state.current` becomes the destination after the drop.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify by eye at three sizes.** Use laptop size, a projector-like 1920×1080 and a narrow window. Expected: the dive is continuous with no cut, the town reads as a town, the burst and bounces feel physical, and the pull-back flows straight into the next vote. Resize mid-dive and it refits.
- [ ] **Step 3: Verify reduced motion.** Emulate `prefers-reduced-motion: reduce`. Expected: cross-fades with no dive.
- [ ] **Step 4: Run the app check** — `npm run check -- --app santa-tracker` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Santa Tracker: dive into the town and the big present drop"`

---

### Task 7: Phone votes, boost, crowd simulator and phone screen

**Files:**
- Create: `apps/santa-tracker/crowd.js`, `apps/santa-tracker/remote.js`
- Modify: `apps/santa-tracker/app.js`, `apps/santa-tracker/app.css`

**Interfaces:**
- `app.js` listens through `ctx.events.on`:
  - `stage:tracker-vote`: `detour` with `choice` → `state.tally.vote(userId, choice)`, only during `vote`. `boost` → push `performance.now()` into `state.boostTaps`, only during `fly` (prune entries older than 1 s each frame). Ignore anything else.
  - `stage:status`: `state.phones = active ? connectedCount : 0`. Bars and the phone hint show when `phones > 0` and hide otherwise, **without** resetting the round.
- Vote bars animate smoothly toward their counts (lerp per frame; DOM writes at most once per frame).
- Boost feedback: the trail flares (Task 5 `boost` param) and a small "Boost!" ripple shows with a live tap count.
- `crowd.js`: `mountSantaTrackerCrowd(root, ctx, { emit })` runs only when `?devcrowd=1`. It shows a small panel: "phones: N" slider (0–400, emits `stage:status`), "vote burst" (emits N random `detour` votes for current options), "boost storm" (emits boost taps at about 20/s for 3 s). Every emit goes through `ctx.events.emit` so the real path is exercised.
- `remote.js` (phone, classic IIFE, no `ctx`; follow the contract comment at the top of `origin/stage/core:apps/sprint-telemetry/remote.js`): registers `window.__NOEL_REMOTES['santa-tracker'] = { mount(el, r) }`.
  - `vote`: three big city buttons from `r.payload.options`. Tapping sends `r.send('tracker-vote', { kind: 'detour', choice: id })` and marks the choice; it can be changed.
  - `fly`: one huge "Boost!" button that sends `{ kind: 'boost' }` per tap, with a tactile press animation.
  - Other phases: "Watch the big screen". Re-render on `r.onPhase`. Use `r.on`/`r.timeout` only. Scope styles under `.app-santa-tracker` (inline `<style>` inside the mount or classes from `app.css` per the sprint-telemetry pattern).

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify with the simulator.** Open `index.html?devcrowd=1#app=santa-tracker`. Expected: setting phones to 300 shows the bars mid-round with no reset. A vote burst of 300 animates the bars without a frame hitch. A boost storm visibly speeds and flares the sleigh and the flight ends early. Setting phones back to 0 hides the bars.
- [ ] **Step 3: Verify the phone screen in isolation.** Load `remote.js` in a scratch page (scratchpad, not in the repo) with a fake `r` and click through the vote, fly and idle phases.
- [ ] **Step 4: Run the app check** — `npm run check -- --app santa-tracker` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Santa Tracker: phone votes, boost, crowd simulator and phone screen"`

---

### Task 8: Sound, governor, polish and PR

**Files:**
- Modify: `apps/santa-tracker/app.js`, `apps/santa-tracker/world.js`, `apps/santa-tracker/app.css`

**Interfaces:**
- Sound via `ctx.audio` (synthesised, quiet by default): a soft tick in the last 3 s of a vote, a chime on lock, a whoosh under the flight (pitch rises with boost), a parachute "fwump" and a sparkly burst on the drop. Stop every source in `ctx.cleanup`.
- Governor: each frame `world.setQuality(governor.sample(dt))` when the level changes.
- Cleanup: `ctx.cleanup(() => world.dispose())`.

- [ ] **Step 1: Implement sound and governor wiring.**
- [ ] **Step 2: Close-and-reopen check.** Open the tracker, close it mid-flight, reopen it, and repeat 3 times. Expected: no console errors, no doubled sounds, and it restarts at the intro.
- [ ] **Step 3: Throttled check.** In Playwright/Chromium, apply 4x CPU throttling. Expected: the governor drops quality and motion stays smooth.
- [ ] **Step 4: Judge pass.** Run a full 2-minute loop at 1920×1080 on `?desk=3d`, offline and with `?devcrowd=1`. Expected: something moves by 5 s, 3 complete rounds in about 2 minutes, text is legible from across a room, and no dead buttons.
- [ ] **Step 5: Final checks** — `node --test tools/tests/` → PASS; `npm run check` → PASS.
- [ ] **Step 6: Commit and open the PR.** The PR body mentions the `core/contract.js` add-only keys (copied from `stage/core`), the manifest blurb change, and that `remote.js` becomes active once Stage Live merges.
