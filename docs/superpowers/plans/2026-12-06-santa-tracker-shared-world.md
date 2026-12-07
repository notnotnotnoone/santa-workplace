# Santa Tracker on the Shared World: Implementation Plan (rework)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Daniel chose native execution). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Turn the Practice Flight into the delivery half of the shared story. An open vote for any city with a live "Top picks" board feeds a 10–20 s journey into the real city, where presents rain onto the rooftops. Five "Approved" wish stamps follow, and delivered cities are written for the Globe.

**Spec:** `docs/superpowers/specs/2026-12-06-shared-world-design.md` (binding). It supersedes the 3-card vote and generic town in `docs/superpowers/specs/2026-12-06-santa-tracker-practice-flight-design.md`, whose remaining rules still apply (practice-flight framing, countdown, offline presenter control, phone boost, reduced motion, performance).

**Supersedes:** Tasks 7–8 of `docs/superpowers/plans/2026-12-06-santa-tracker-practice-flight.md`. Tasks 1–6 there are built (commits up to `6b86b97`).

**Blocked on:** the Wishlist Globe chat moving the Earth into a shared place. **Do not start Task 9 or later until it sends the branch and commit.** Tasks 7–8 do not touch the Earth and may start earlier.

## Global Constraints

- All rules from the first plan still hold: `file://`, classic scripts, `ctx.*` only, palette at the top of `app.css`, `ctx.token` for WebGL colours, no emoji, full screen at any size, Escape uses `preventDefault`.
- **Never edit `apps/wishlist-globe/`.** Use only the shared world and `core/contract.js`.
- Contract changes are add-only. Two new state keys, agreed with the Globe chat, which adds them on `app/wishlist-globe-redesign` (reuse exactly):
  - `tracker.delivered`: owner `santa-tracker`, default `[]`, items `{ city /* shared-world city id */, lat, lon, at, round? }`. Always set a new array (state compares with Object.is). No duplicate cities.
  - `wishes.live`: owner `core`, default `[]`, items `{ id, username, avatar?, text, city, lat, lon, tier, at? }`. Offline it stays `[]`, so use the pretend wishes.
- Shared world: `core/world/`, classic scripts, global `window.NoelWorld` (details at handoff).
- Round timing (3 rounds ≈ 1:45): vote **15 s** · lock **1.5 s** · journey **10–20 s** (flight scales with distance, drop ≈ 8 s) · stamps ≈ **4.5 s** (first card 2.5 s, then four at 0.5 s).
- Head start: a city's vote score is `votes + 0.5 × min(wishCount, 3)`. That is at most +1.5, so it nudges but never decides once real votes arrive.
- Best five: wishes for the city ranked gold > silver > bronze, newest first. If fewer than five, fill from the nearest cities by distance, then from the pretend wishes. Always exactly five.
- Offline: pretend wishes from the shared world; the presenter votes by clicking the globe (snaps to the nearest city) or pressing Enter to close the vote.

## Interfaces to confirm at handoff (from the Globe chat)

Write the real names here before Task 9:
- How the shared Earth is loaded and created (e.g. `createNoelEarth(canvas, opts)`) and what the app configures.
- Its scene/camera access for overlays (sleigh, trail, presents, bursts), or an overlay hook.
- City lookup (list of cities with lat/lon) and the **zoom from space to a city's streets** (`flyTo(city, …)` or equivalent, plus progress control).
- Wish lights: how to read wishes per city and how to flip a light to gold.
- Pretend wishes: where they live now and their shape (today: templates in `apps/wishlist-globe/data-wishes.js` assigned to cities at runtime, no tier → treat as bronze).

---

### Task 7: Open-vote and stamp logic (no Earth needed)

**Files:** Modify `apps/santa-tracker/flight-logic.js`, `tools/tests/santa-tracker-logic.test.mjs`.

**Produces:**
- `createOpenTally(cityIds: string[], wishCounts: Record<id, number>) -> { vote(userId, cityId) -> boolean, score(id) -> number, leaders(n) -> Array<{ id, votes, score }>, total() -> number, winner(rand, presenterPick?) -> string }`. Leaders are sorted by score, then by who reached that score first.
- `bestFive(cityId, cities, wishes: Array<{ city, tier?, at? }>, pretend: Array<object>) -> wish[5]`.
- Director phases become `intro → vote → lock → fly → drop → stamps → vote`. `fly` duration is passed per round (`setFlightSeconds(s)`, clamped to 4–10 s). `TIMINGS.stamps = 4.5`.

**Tests (write first, watch fail):**
- Head start breaks a tie but a single real vote outweighs a 3-wish city's head start plus nothing else: `votes 2 vs 1 + 1.5 bonus`.
- Unknown city ids are ignored. Revoting moves a vote. 300 votes over 100 cities stay fast (< 20 ms for `leaders(5)`).
- `bestFive`: gold before silver before bronze. Fills from the nearest city before a farther one. Fills with pretend wishes when the world is empty. Always returns 5 and never repeats a wish.
- Director: the stamps phase follows drop, and the per-round flight seconds are respected.
- Run: `node --test tools/tests/santa-tracker-logic.test.mjs` → all PASS. Commit.

### Task 8: Contract keys and delivered cities

**Files:** Modify `core/contract.js` (only if the Globe chat hasn't already added the keys; then reuse theirs exactly), `apps/santa-tracker/app.js`.

- After each drop, `ctx.state.set('tracker.delivered', [...prev, entry])` (no duplicate city ids).
- Read `wishes.live` with a watch. When it is empty, use the pretend wishes.
- Verify: full `npm run check` (core changed). The only allowed failure is the pre-existing job-board one. Commit.

### Task 9: Move onto the shared Earth (after handoff)

**Files:** Rewrite `apps/santa-tracker/app.js` (world creation), create `apps/santa-tracker/overlay.js` (sleigh, trail, falling presents, burst particles in the shared scene), delete `apps/santa-tracker/world.js`, `town.js`, `atlas-data.js` if unused. Keep `models.js`.

- Port from `world.js`: sleigh constant-screen sizing, chase camera, trail, sparkles, present pool, quality levels.
- Verify by eye (screenshots via a Playwright script, the 2D desk and `?desk=3d`): the Tracker globe is indistinguishable in style from the Globe's. Opening is moving within 5 s. App check passes. Commit.

### Task 10: Open vote with Top picks

**Files:** `apps/santa-tracker/app.js`, `app.css`, `copy.js`.

- Side board (right side, projector-sized): "Top picks", 5 rows with city name, a smooth bar, the vote count, and a small wish-light marker when the head start applies. Rows reorder with a FLIP animation. The leader's beacon pulses on the globe, and the top 3 show beacons.
- Presenter: click the globe → nearest city (within about 400 km of the click, else ignored) counts as the presenter pick, highlighted on the board. Enter closes the vote, N skips.
- Hints: "Vote for any city on your phone" vs "Click anywhere on the globe".
- Verify with `?devcrowd=1` bursts: reorders are smooth and there is no frame hitch at 300 votes. Commit.

### Task 11: Journey and real-city drop

**Files:** `apps/santa-tracker/app.js`, `overlay.js`.

- Flight as today (chase cam, boost), flight seconds from distance.
- Drop: the shared world's zoom dives into the real city. The bundle falls with a parachute, then bursts into **tons of mini presents** (instanced, about 300 at quality 2, about 100 at quality 0) that rain and bounce on the real rooftops. Wish lights flip gold in a wave outward from the landing point (via the shared world's light API).
- Pull back up into the next vote. Reduced motion: cross-fades instead of the dive.
- Verify: contact-sheet screenshots of the full journey at 960×600 and 1920×1080. No whiteouts (keep particle sizes in world units at town scale). Commit.

### Task 12: Five "Approved" stamps

**Files:** `apps/santa-tracker/app.js`, `app.css`, `copy.js`.

- Cards from `bestFive`: avatar, name (or "A kid in {city}" for pretend wishes), and the wish text, then a red "Approved" stamp that thunks in with a slight rotation and squash. The first card holds for 2.5 s; the next four land 0.5 s apart in a fanned stack. They clear as the camera pulls back.
- Verify by eye: readable from across a room, and it does not drag (if in doubt, shorten the stamps, never the dive). Commit.

### Task 13: Phone screen, boost and crowd simulator

**Files:** create `apps/santa-tracker/remote.js` and `crowd.js`.

- Phone `vote`: a search box plus a scrollable city list from `r.payload.cities` ([{ id, name }], current city excluded). Cities with wishes are marked. Tap to vote; the vote can be changed. Phone `fly`: a huge Boost button. Other phases: "Watch the big screen".
- `?devcrowd=1` panel: phones count (emits `stage:status`), vote burst over random cities weighted toward wish cities, boost storm, and an "add 20 fake wishes" button that emits `stage:wish`.
- Verify the phone screen in a scratch page with a fake `r`. App check passes. Commit.

### Task 14: Sound, polish, final review, PR

- Sound via `ctx.audio` (tick, lock chime, whoosh with boost pitch, parachute, burst sparkle, stamp thunk). Governor wired. Close and reopen 3× mid-journey with no leaks. 4× CPU throttle stays smooth. Do a full 1:45 judge run offline and with devcrowd.
- `node --test …` and `npm run check` (only the pre-existing job-board failure allowed). Then a fresh whole-branch review, one fix pass, and the PR (mention the contract keys, the retired files, and that `remote.js` activates with Stage Live).

## Review Focus

1. Tracker opened with the Globe never opened this session → wishes still come from `wishes.live` or the pretend wishes. It never looks empty.
2. The same city wins twice across rounds → `tracker.delivered` has no duplicates, and the Globe stays gold.
3. A city with zero wishes in an empty room → five stamps still appear (nearest-city and pretend fill).
4. Hundreds of votes spread over dozens of cities in one second → the board stays smooth with no reorder jitter.
5. Resize or desk switch mid-dive → the shared camera and overlay stay in sync.
