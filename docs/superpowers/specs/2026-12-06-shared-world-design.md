# One World: Wishlist Globe + Santa Tracker (design)

Date: 2026-12-06 · Creative direction: Daniel · Apps: `apps/wishlist-globe/` (book) and `apps/santa-tracker/` (atlas)

## Why

Two overhauls are running at once: the Wishlist Globe redesign (`app/wishlist-globe-redesign`) and the Santa
Tracker "Practice Flight" (`app/santa-tracker-practice-flight`). Each one builds its own night globe and its
own town. Daniel wants them connected for two reasons:

1. **No double work.** One Earth, built once.
2. **Consistency.** The two apps should feel like the same universe, because they are.

## The decision

**Two apps, one world, one story.**

- **Two apps** stay on the desk as two objects (book and atlas), each with its own crowd moment. They are
  not merged.
- **One world:** both apps render the same Earth (globe, night lights, real cities, streets, houses).
- **One story:** the crowd fills the world with wishes in Wishlist Globe, then Santa Tracker delivers them.

## The story (on the projector)

1. **Wishlist Globe first.** Students send wishes from their phones (already designed on `stage/core`:
   `stage:wish` with text, city, lat/lon and a bronze/silver/gold tier after the AI check). Each wish lands as
   a light at its city. The presenter's "Live Wishes" tray flies the globe to the best ones.
2. **Santa Tracker second. Three rounds, about 1:45 total.**
   - **Vote (~15 s):** open vote, students pick *any* city. A live "Top picks" board ranks the most popular.
     Cities that already hold classmates' wishes get a small head start. Top city wins.
   - **Journey (10–20 s, flight + drop together):** the sleigh flies there fast, then the camera dives from
     space into that **real city's** streets. The bundle bursts into tons of mini presents that rain onto
     rooftops. Wish lights across the city flip to gold in a wave from where the presents land.
   - **Five stamps:** five of the best wishes (gold tier first) appear as cards, one after another, each
     stamped **"Approved"**: avatar, name, wish. The first card gets a full beat; the next four come fast
     (about half a second each), like Santa finding his rhythm.
   - If the city has fewer than five wishes, fill the stack from the nearest cities first, then from the
     pretend wishes. There are always five cards.
   - Pull back up to space, straight into the next vote. After round 3 it keeps looping.
3. **Back in Wishlist Globe afterwards**, the delivered cities glow gold and their letters read "Granted".

## Offline (judges, double-clicked `file://`, no phones)

The exact same story runs on the pretend wishes (today in `apps/wishlist-globe/data-wishes.js`). Neither app
ever looks empty, and no network code runs.

## Goals

- One shared Earth that both apps load; neither app keeps its own copy.
- Wishlist Globe keeps working exactly as it does now after the move (no visual regression).
- The wish → vote → delivery → gold loop works with phones (Stage Live) and offline (pretend wishes).
- Santa Tracker's drop happens in the real city, using the shared world's zoom.

## Non-goals

- Merging the two apps into one.
- Rebuilding the Stage Live crowd system; this design only adds to it.
- Phone support for the desk apps themselves (`mobile: false` stays on both).

## Anti-goals (failure even if it works)

- The two apps look like two different globes (different lights, colours, city style).
- Judges feel they saw the same app twice. The Globe is about *sending* wishes; the Tracker is about
  *delivering* them.
- The five stamps drag. If it feels slow, speed up the stamps, don't cut the dive.
- Any regression or stutter in Wishlist Globe caused by the move.

## Constraints (from the repo)

- Apps may not touch each other's files, globals or storage. Shared code must live in one shared place that
  both apps load (see Approaches). Cross-app data goes only through `core/contract.js`, **add-only**, where
  every state key has exactly one owner.
- Usual app rules: classic scripts, `ctx.*` for everything, palette only at the top of each `app.css`,
  colours in WebGL via `ctx.token(...)`, no emoji, full screen at any size, 60 fps on an old laptop.
- Stage Live (`stage:wish`, `stage:tracker-vote`, `stage:mode-hint`, `apps/<id>/remote.js`) lives on
  `stage/core`, not yet on `main`. Build against those signals and simulate them with `?devcrowd=1`.
- Desk object, owner and blurb lines in `core/manifest.js` stay as they are unless Daniel says otherwise.

## Approaches considered

- **A. Shared world in one common place (chosen).** Move Wishlist Globe's Earth (today `geo.js`, `earth.js`,
  `town.js`, world/place data, plus whatever the zoom needs) into one shared location that both apps load.
  Built once, guaranteed consistent. Costs a careful move first.
- **B. Tracker borrows the Globe's files directly.** Fastest, but breaks the rule that apps never touch each
  other's files or globals, and the Tracker would break whenever the Globe changes.
- **C. Two copies.** Each app keeps its own Earth. Brings back the double work and the two drift apart.

The Globe's Earth wins over the Tracker's because it already does real cities and a smooth zoom from space
down to a doorstep, which is exactly what the Tracker's new "drop into the real city" needs. The Tracker's
own `world.js` globe and generic `town.js` are retired. Its sleigh/reindeer models, flight logic, vote loop
and tests are worth keeping.

## How the two apps talk (decided)

```
 Phones ──wish──▶  Stage Live core
                        │  keeps the running list of approved wishes
                        ▼
              ┌──── shared wish list ─────────┐
              ▼                               ▼
        Wishlist Globe                   Santa Tracker
     shows them as lights          vote head start + five stamps
              ▲                               │
              └──── delivered cities ◀────────┘
```

- **The live wish list is owned by core (Stage Live), not by the Globe**, because the Tracker is usually
  opened after the Globe is closed. Core already plans post-show wish persistence, so this sits next to it.
- **Delivered cities are owned by `santa-tracker`.** The Globe watches it and turns those wishes gold.
- Both are new, add-only state keys in `core/contract.js`. Offline, both apps fall back to the pretend wishes,
  which move into the shared world so the Tracker can use them too.

## Work split (two chats, no collisions)

1. **Wishlist Globe chat goes first:** move the Earth into the shared place, keep the Globe identical, add the
   gold "Granted" look for delivered cities.
2. **Santa Tracker chat builds on top of it** once the shared world exists: open vote with Top picks, wish
   head start, journey + real-city drop, five stamps, writes delivered cities.
3. **The two contract keys** get added by whichever chat reaches them first; the other just uses them.
   Neither chat edits the other app's folder.

## Left to the builders

- Exact location and shape of the shared world (e.g. a project-owned classic library under `vendor/`, or a
  folder under `core/`), how it's loaded, and what each app configures (camera, lights, effects).
- Exact names and shapes of the two contract keys.
- How big the vote head start is (small: it should nudge, never decide).
- How "best five" is picked beyond "gold tier first", and how the stamps look.
- How the Tracker's existing plan (`docs/superpowers/plans/2026-12-06-santa-tracker-practice-flight.md`) is
  reworked: its 3-card vote and generic town are superseded by this design.

## My calls (Daniel can overrule)

- The Globe's Earth is the shared base, not the Tracker's.
- The live wish list lives in core; delivered cities belong to the Tracker.
- Globe chat goes first; Tracker chat waits for the shared world.
- Stamp word is "Approved" on the Tracker cards; the Globe's letters read "Granted" afterwards.
