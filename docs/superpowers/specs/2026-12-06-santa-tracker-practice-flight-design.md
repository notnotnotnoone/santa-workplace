# Santa Tracker: The Practice Flight (design)

Date: 2026-12-06 · Creative direction: Daniel · App: `apps/santa-tracker/` (object: atlas)

## Why

Today the tracker is a flat world map with Santa crawling along a fixed 130-city, 24-hour route pinned to
Christmas Eve 2026. Three problems:

1. **Nothing happens.** It's a map you watch. There is no 5-second wow, and no reason for the room to care.
2. **The date makes no sense.** We present in early December, so Santa delivering presents "live" is odd.
3. **It's below the bar** of the other apps: a tangle of features (history slider, city dropdown, "watch
   city", 24h schedule) with no central moment.

## The idea

**Santa's Practice Flight.** The visitor *is* Santa at his desk (see `docs/desk-concept.md`). This app is his
rehearsal before the real night: the audience helps Santa test-fly a route. A countdown to Christmas Eve
("Practice Flight · 18 days to Christmas Eve") makes it make sense on any date. The audience **votes where
Santa flies next**. He flies there fast, scattering presents on the way, and at the destination a big bundle
drops into a little town.

## The experience (about 2 minutes, about 3 rounds)

The tracker is up on the projector for about **2 minutes**, so plan around **3 rounds of about 40 seconds**.
The drop is the moment people remember; every one must be spectacular.

1. **Opening.** A night-side 3D globe with lit-up cities. Santa's sleigh waits above the North Pole.
   Something moves within 5 seconds: the aurora, twinkling city lights, the sleigh bobbing.
2. **Vote (~15 s).** Three glowing city cards appear (on the globe and in a panel). Live vote bars fill as
   phone votes arrive. Countdown ring. Mix: one nearby option and one far-flung wild card.
3. **Fly (~10 s, much faster than today).** The winner locks in with a flourish. The camera chases the sleigh
   along an arc over the globe. A sparkly trail; small presents tumble off and fall to the land and sea below.
   **Boost** taps from phones make the trail flare and the sleigh lunge.
4. **The drop (~10 s), the money shot.** One continuous move: the camera dives from orbit down into a tiny
   snowy 3D town as it gets dark. A big bundle falls, its parachute opens, it bursts, and glowing gifts
   bounce onto rooftops and streets while windows light up one by one. A "Presents delivered" counter ticks
   up. Then the camera pulls back up to space, straight into the next vote.

After round 3 (or whenever the presenter moves on) the loop simply keeps going. There is no end screen
required. If a natural "practice complete" beat falls out of the build, fine.

## Goals

- One jaw-dropping, continuous 3D experience: the orbit → town dive is the signature move.
- Audience participation through the existing Stage Live phone system.
- Works perfectly offline (double-clicked `file://`, no phones) for judges.
- Readable from the back of a gym on a projector: big type, few words.

## Non-goals

- No real-time Santa schedule, time zones, ETAs, history scrubbing, "watch my city", or city dropdown.
  All of that goes.
- No phone support for the desk app itself (`mobile: false` stays).
- No network code in the app (Stage Live core handles that).

## Anti-goals (failure even if it works)

- A flat map with sparkles: the drop must feel like presents landing *in a town*, not a dot glowing.
- Hard cuts that break the "we're flying there" feeling.
- Cluttered panels, tiny text, dashboard vibes.
- Stutters on an old laptop. 60 fps target; scale effects down rather than drop frames.

## Constraints (from the repo)

- All the usual app rules: classic scripts, `ctx.*` for everything, palette only at the top of `app.css` on
  `.app-santa-tracker`, colours in WebGL via `ctx.token(...)`, no emoji, scoped CSS, full screen at any size
  via `ctx.onResize`, and `e.preventDefault()` on any Escape use.
- THREE is already available (the current app uses it). Map data (`atlas-data.js`, Natural Earth, public
  domain) and the sleigh, reindeer and house models (`models.js`) exist and may be reused or replaced.
- **Stage Live** lives on branch `stage/core` (not yet on `main`). It already declares
  `stage:tracker-vote` with payload `{ kind: "detour"|"boost", choice?: string, userId: string }`, rate
  limits it on the server, and relays it to the desk. It also declares `stage:mode-hint`
  (`{ appId, phase, payload? }`) for apps to tell phones what phase they're in, and supports an app-owned
  phone screen at `apps/<id>/remote.js` (see `core/STAGE-README.md` on that branch). Other apps simulate the
  crowd offline with a `?devcrowd=1` dev panel (see `apps/sprint-telemetry/stage.js` on that branch).

## Approaches considered

- **A. Polish the existing flat map.** Add vote cards, a faster flight, falling presents and a zoom-in burst.
  Quickest, but the drop stays a dot on a map. Rejected: fails the main anti-goal.
- **B. One continuous 3D world. (Chosen by Daniel.)** A real 3D night globe; the camera chases the sleigh
  and dives from orbit into a tiny 3D town for the drop, then pulls back. Most wow, fits the 3D desk. Most
  work, and the old feature tangle is removed.
- **C. Globe plus a cutaway town illustration.** Cheaper than B, but the cut breaks continuity. Rejected.

## Decided

- Approach B: one continuous 3D scene, orbit → town dive → back to orbit.
- Practice-flight framing with a countdown to Christmas Eve, computed from today's date.
- Vote → fly → drop loop, about 3 rounds in 2 minutes (vote ~15 s, fly ~10 s, drop ~10 s).
- Presents fall along the way; a big bundle drops at the town.
- Santa is much faster than today.
- Phone votes come in through the existing `stage:tracker-vote` event (detour = city choice, boost = speed).

## Proposed calls (Claude's, open to correction)

- **Offline / no phones:** the presenter picks by clicking a city card, and voting still counts down so the
  rhythm is the same. Number keys 1–3 work too.
- **Choices:** three cities per round, chosen so the route keeps moving around the world (one nearby, one
  medium, one far-flung wild card), never repeating a city in a session. Start from the North Pole.
- **Ties / zero votes:** highest votes wins; a tie or no votes picks the presenter-clicked card or, failing
  that, a random one among the leaders.
- **Phone screen:** add `apps/santa-tracker/remote.js` showing the three current cities as big tap targets
  plus a "Boost!" button during the flight. The tracker tells phones the options via `stage:mode-hint`
  (`phase: "vote"`, `payload: { options: [...] }`, then `phase: "fly"`).
- **Contract on `main`:** `stage:tracker-vote` and `stage:mode-hint` aren't on `main` yet. Add them to
  `core/contract.js` add-only, **byte-identical** to the `stage/core` definitions, so the branches merge
  cleanly. Include a `?devcrowd=1` crowd simulator like the other stage apps, so it can be tested without
  the server.
- **Vote rules:** `choice` is the city id from the options the tracker sent. One vote per `userId` per
  round; a new vote replaces the old one. Each boost tap counts, with its speed effect capped (the server
  already limits it to 2 per second per phone).
- **Phone sync:** the tracker emits `stage:mode-hint` itself on every phase change. The Stage Live server
  stores the latest hint payload and sends it to phones that join mid-round, so no periodic re-send is needed.
- **Closing a vote early:** the countdown always runs, but the presenter can press Enter to close voting
  now (handy offline after clicking a card) and N to skip to the next phase.
- **Performance:** cap the pixel ratio and include a simple adaptive-quality governor (fewer particles,
  lower effects when frames run long). Stylised low-poly look with instancing; no external post-processing
  unless added to `vendor/` as a classic build with its license.
- **Date edge cases:** use the visitor's local date. Dec 1–23: "N days to Christmas Eve". Dec 24:
  "Tonight's the night". Dec 25 onward and other months: count to next Christmas Eve. The "Practice Flight"
  wording is approved by Daniel; Neon may polish the copy later, so keep strings in one place.
- **Reduced motion:** keep the loop, but replace the dive and chase camera with gentle cross-fades and slow
  pans.
- **City list:** reuse the names and coordinates in `route-data.js` (drop the old schedule notes).
- **Town:** one stylised, procedural little town (snowy roofs, warm windows, a tree in the square) reused
  for every destination, with small variations by seed and a floating city-name title. No per-city
  landmarks.
- **Counter:** "Presents delivered" is playful and big, not realistic.

## Left to the builder

Everything about how: scene structure, globe rendering, camera choreography, particle and present physics,
town generation, performance budget, sound (via `ctx.audio` only), file layout inside `apps/santa-tracker/`,
and how much of `models.js` and `atlas-data.js` to keep. Feel free to rip out the existing `app.js`.

## Done looks like

- Double-click `index.html` → open the tracker (also on `?desk=3d`) → within 5 s something is moving and the
  first vote is up. Click a card → the sleigh streaks off, presents fall, the camera dives into a town, the
  bundle bursts, then back up and the next vote starts.
- With `?devcrowd=1`, simulated votes and boosts visibly drive the bars and the sleigh.
- `npm run check -- --app santa-tracker` passes (and the full `npm run check` if `core/contract.js` changed).
- Smooth on an ordinary laptop, readable on a projector.
