# Grade Sled Grand Prix: whole-grade redesign

Date: 2026-12-06. Branch: `stage/minigames` (PR #45, base `stage-live`, never `main`).
Builds on Gretsky's WIP first pass (`aa8c688`) and Daniel's two comments on PR #45, plus
`docs/stage-live-plan.md` §4 and §6.3.

## Intent

A 25-30 second race at the live school assembly. Four sleds, one per grade (9, 10, 11, 12), race down a
snowy North Pole mountain at night on the gym projector. **Nobody steers and nobody owns a sled.** Each grade
drives its sled together from 300-500 phones: they **vote** on the sled's next move, and they **pull the
reindeer reins in rhythm** to give it speed. The point is a whole-grade shouting match where the grade that
cooperates best wins, not the grade with the most phones or the fastest thumbs.

The same app must also be good alone (a judge or a website visitor with no phones connected): then the player
runs their whole grade against three computer grades.

Why the rework: the first pass is a Mario Kart game for one driver (arrow-key steering, a camera behind "your"
sled, every phone tap firing its own move). Daniel's second PR comment and Jeramy both want the grade to drive
as a group.

## Goals

- A grade controls its sled only through group votes and group rhythm.
- All four sleds readable from the back row of a dim gym, all the time.
- Strategic and chaotic, not mindless: mashing loses, cooperating wins.
- A phone screen (`remote.js` + `remote.css`) that a student understands in two seconds.
- A complete offline solo mode.
- A hidden `?devcrowd=1` simulator that fakes 50-300 phones and previews the phone screen.
- 60fps on an old laptop.

## Non-goals

- Steering of any kind, on the big screen or the phone.
- A camera that follows one sled.
- Per-person cooldown buttons that fire moves directly (the first pass's model).
- Individual scores or leaderboards. The grade is the unit.
- The 30-Second Ornament Tree (separate PR), the Santa Tracker co-pilot, Present Packing Panic.
- Anything in Core: relay, QR, hotkeys, moderation, the phone shell itself.

## Anti-goals (failure even if it works)

- A bigger grade wins just because it has more phones.
- Mashing the reins beats keeping the beat.
- The live race is nudged: no catch-up help, no fake votes, no fake crowd on stage. Catch-up help exists in
  solo mode only.
- A viewer in the back row cannot tell which sled is which grade, or who is leading.
- Emoji anywhere on the big screen, purple-gradient slop, generic dashboard cards.

## Constraints

From `constitution.md`, `AGENTS.md`, `docs/desk-concept.md` and the stage-live plan:

- Runs from a double-clicked `index.html`: no network, no `fetch`, no import/export. three.js from
  `vendor/three/` (already used by the first pass).
- Everything through `ctx.*` (listeners, frames, timers, resize, cleanup); sound only through `ctx.audio`.
- CSS scoped to `.app-sled-grand-prix`; raw colours only in the palette block at the top of `app.css`.
- Full screen at any size; top-left 150x64 kept clear for Core's Put down control; Escape left to Core.
- `npm run check -- --app sled-grand-prix` passes on both desks.
- Phone screens live in the app folder as `remote.js` + `remote.css` and register on
  `window.__NOEL_REMOTES['sled-grand-prix'] = { mount }`, the same way Workshop Telemetry and Candy Grams do.

## Approaches considered

1. **Rework Gretsky's 3D race (picked by Jeramy).** Keep the 3D mountain, pines, lanterns, falling snow and the
   snowball and shield effects. Rewrite the race rules, camera, HUD and screens around voting and reins.
   Rebuild the sleds properly. Biggest wow at the assembly and reuses what works; the 3D readability problem
   (far sleds look small) is solved with a wide camera, side-by-side lanes and big grade labels.
2. **Side-on 2D race.** A painted side view with four stacked lanes. Easiest to read and lightest to run,
   but throws away Gretsky's 3D work and loses the night-mountain drama Daniel asked for.
3. **Fresh 3D from scratch.** Dropped: the mountain, trees and effects already work, and the race rules have
   to be rewritten either way.

## The race (decided)

### Phases

`lobby` -> `countdown` (3 s) -> `racing` (about 28 s) -> `finished` -> back to `lobby`.

### Votes

- A vote window runs every **5 seconds** for all four grades at once, and all four lock at the same moment.
  Over a race that is about five or six moves per grade.
- Choices: **Boost**, **Sabotage**, **Shield**.
- Each person's latest vote in the window counts; they can change it until it locks.
- Tie: the move that reached the top count first wins.
- No votes in a grade's window: nothing fires for that grade.
- **Boost:** a speed surge with a glowing snow-spark trail.
- **Sabotage:** a snowball (or ice patch) hits the grade in 1st place; if the voting grade is in 1st, it hits
  2nd. A clear hit reaction and a slowdown.
- **Shield:** an aurora dome for about 3 seconds that blocks incoming snowballs; they glance off harmlessly with
  a spark (no bounce-back). *Builder's call:* because all moves fire at the lock, a Shield only meets snowballs
  thrown in that same round, so it is a guess ("they'll throw at us this time"). Only the leader (and 2nd, when
  the leader throws) is ever targeted, so Shield is the front-runners' dilemma: protect or push ahead. The
  grades behind never need it. That is intended.
- At each lock, every grade's vote split flashes briefly beside its sled, then the moves fire with a callout
  ("Grade 10 voted Sabotage: snowball on Grade 12!", "Grade 11's shield blocked Grade 9's snowball!").

### Reins (speed)

- A steady sleigh-bell beat at a fixed tempo. Players pull **left and right in turn, in rhythm**.
- *Builder's call (no shared clock):* each phone scores how **steady and alternating** the pulls are, close to
  the target tempo, as a **rhythm score from 0 to 1**. Mashing, dragging, uneven or same-side pulls drop it.
  The phone's pulse runs at the same tempo but is not synced to the projector, and it doesn't need to be:
  pulling (or chanting) along with the gym's bells scores well because the tempo matches, so the reins need
  no shared clock from Core.
- A grade's speed comes from the **average** rhythm of **all** its phones, never the total (decided by
  Jeramy). Every phone in the grade with the sled screen open counts, and a phone that isn't pulling counts as
  zero. So speed is the grade's *share* of good pulling: grade size gives no advantage, but getting the whole
  grade pulling does ("Grade 10, everyone pull!"). A grade with no phones slides at a basic speed. *Builder's call:* with only a handful of phones the average is smoothed toward basic
  speed so a tiny grade doesn't jump around.
- On the big screen, a grade's rhythm shows as the strength of its spark trail plus a small rhythm meter.

### Solo mode (no phones connected)

- The player is the whole grade. Start screen: four grade banners; click one.
- Votes: the same 5-second windows. Three big buttons for the player's grade, or keys **1 / 2 / 3**. The pick
  fires when the window locks; skipping a window is fine.
- Reins: **Left / Right arrow** keys in turn on the big screen's beat. A streak meter fills; mashing breaks it.
- The computer runs the other three grades: it votes sensibly and keeps rhythm with believable mistakes, and it
  gets a little catch-up help when behind so races end close but are winnable. This help is solo only.
- Finish: photo finish, podium crowning the winning grade, **Race Again**, and a way to switch grade.

### Live mode (assembly)

- Live mode is on while Core reports `stage:status { active: true }`; otherwise the app is in solo mode.
  *Builder's call:* any incoming `stage:sled-reins` or `stage:sled-action` also switches it to live, in case the
  app opened after Stage Mode was turned on (Core is also asked to re-send status when an app opens).
- *Builder's call (grade lock):* the big screen locks each `userId` to the first grade it sees from them for
  the rest of the show; later events from that person under another grade are ignored. This stops someone
  hopping to a rival grade to drag its average down mid-show.
- **Lobby:** four starting gates, one per grade, each with a live phone count ("Grade 9 · 84 phones").
  Phones practise the reins while they wait.
- **Start:** the presenter presses Core's existing Reveal hotkey (`stage:reveal { appId: 'sled-grand-prix' }`).
  No admin buttons on the projector.
- **After the finish:** the podium shows until the presenter presses Reveal again, which returns to the lobby.
  The next Reveal starts the next race.
- The live race is never helped or nudged.

### Phone screen (`remote.js`)

```
┌────────────────────────┐
│ GRADE 11 · 2nd place   │
│ Next move in 3s    ◔   │
│ [BOOST] [SABO] [SHIELD]│  tap to vote; bars show
│  ████░   █░░    ██░    │  how your grade is voting
│                        │
│    ╲              ╱    │
│    (L)    ♪     (R)    │  pull the reins on the beat
│        streak x4       │
└────────────────────────┘
```

- Votes and reins on screen together; thumbs work the reins, a tap changes the vote any time before the lock.
- No grade on the phone yet: it asks "Which grade are you racing for?" (9 / 10 / 11 / 12) first. Staff pick a
  grade to help.
- `lobby`: "Waiting for the race", the grade's phone count, and practice reins.
- `racing`: as sketched.
- `finished`: the result for their grade ("Grade 11 finished 2nd").
- The phone plays no sound; the beat is shown visually (a pulse). Big touch targets (at least 48 px), portrait
  first, works one-handed.

## Big-screen look (decided)

- Gretsky's mountain, pines, lanterns, falling snow, northern lights and finish arch stay and get polished.
- **Four fixed lanes side by side.** Sleds do not steer; they keep their lane with a little sway and lean.
- **Wide "broadcast" camera** that frames the whole pack and widens as the gap grows, so 1st and 4th are always
  both in shot.
- **Sleds rebuilt:** curved wood and brass, grade-coloured trim, and a large grade number plate or banner that
  stays readable at a distance (for example, a label that always faces the camera).
- **HUD:** a big standings strip (1st to 4th), the vote countdown, the callout banner, per-grade rhythm meters,
  and the vote-split flashes at each lock. Icons for the three moves are inline SVG.
- **Back-row test:** at 1920x1080 scaled down to a quarter, you can still tell which sled is which grade and
  who is leading.

## Contract

- **Listens to:** `stage:status`, `stage:reveal` (only when `appId === 'sled-grand-prix'`), `stage:sled-action`,
  and the new `stage:sled-reins`.
- **`stage:sled-action` is now a vote.** Payload unchanged (`{ grade, action, targetGrade?, userId }`);
  `targetGrade` is ignored because Sabotage always targets the leader. Only the `doc` string in
  `core/contract.js` changes, to say it is a vote.
- **New, add-only: `stage:sled-reins`** `{ grade: '9'|'10'|'11'|'12', rhythm: number (0-1), userId: string }`.
  Each phone with the sled screen open sends its rhythm score about once a second in the lobby and while
  racing (never one event per pull; `rhythm: 0` when idle), so 300 phones are about 300 small events a second.
  It doubles as a heartbeat: the lobby's per-grade phone counts are the phones heard from in the last 3 seconds.
- **Emits `stage:mode-hint`** `{ appId: 'sled-grand-prix', phase, payload }` on every phase change and about once
  a second while racing. `payload` carries what phones need: places per grade, each grade's current vote split,
  seconds to the next lock, the beat tempo, and the winner when finished.
- **Owns no state keys.** No `ctx.store` needed.

### Remote contract (what Core's phone shell hands `remote.js`)

Same shape as Workshop Telemetry's, with these additions:

- `r.onPhase(fn)` calls `fn(phase, payload)`: the payload from `stage:mode-hint` is passed through.
- `r.send('sled-vote', { action, grade })` becomes `stage:sled-action`.
- `r.send('sled-reins', { rhythm, grade })` becomes `stage:sled-reins`.
- `grade` is included so a phone that picked its grade on this screen still counts when the shell has none.

### For Daniel (Core) to confirm

These are needed from Core and will be raised with Daniel; the app is built against them now and tested with
the simulator:

1. Relay `stage:sled-reins` from phones (about one per phone per second, lobby and racing).
2. Pass the `stage:mode-hint` payload through to phones, about once a second while racing.
3. Accept a grade sent by the phone screen when the person skipped Core's grade picker or chose Staff. If
   Core's picker has a grade 9-12, that one wins and the phone screen skips its own picker.
4. Reveal is the start and reset key for this app.
5. Re-send `stage:status` when an app opens, so an app opened mid-show knows Stage Mode is on (Workshop
   Telemetry has the same gap).

## Hidden simulator (`?devcrowd=1`)

Only with `?devcrowd=1` in the URL. It can: toggle Stage Mode; fake a chosen number of phones (50-300) with an
**uneven split across grades** (to prove the average-not-total rule); set each grade's rhythm skill and vote
leanings; send Reveal; and open the phone screen in a phone frame for a chosen grade, wired to the same events.

## Slot

`core/manifest.js` line for `sled-grand-prix` changes its blurb (no more "Mario Kart-style") and sets
`mobile: false`: phones at the assembly use the phone screen, and the full race needs a big screen. Object
stays `trophy`. This is the builder's call; Daniel can flip it.

## Files

All in `apps/sled-grand-prix/`:

- `app.js`: mount, phases, HUD, solo input, event wiring.
- `race.js`: the race rules with no drawing (vote windows, tallies, moves, reins averaging, speeds, computer
  grades), so they can be tested on their own.
- `world.js`: the three.js mountain, sleds, effects and camera.
- `remote.js` + `remote.css`: the phone screen.
- `devcrowd.js`: the simulator and phone preview, loaded only under `?devcrowd=1`.
- `app.css`: palette at the top.

Exceptions outside the folder: `core/contract.js` (add `stage:sled-reins`, reword the `stage:sled-action` doc)
and `core/manifest.js` (the slot line). The old plan `docs/superpowers/plans/2026-12-06-sled-grand-prix.md`
is replaced by a new plan.

## Handpicked elements

Pending Jeramy's picks from `resources/README.md`. The app is mostly a 3D scene, so a few picks for the phone
buttons, the vote bars and the podium are enough.

## Done means

- [ ] Nobody steers anywhere; no camera follows one sled.
- [ ] All four sleds and their grade labels are in frame for the whole race, and pass the back-row test.
- [ ] Votes lock every 5 s for all grades; ties, empty windows and vote changes behave as above.
- [ ] Boost, Sabotage (leader, or 2nd if you lead) and Shield (blocks for about 3 s) each look unmistakable.
- [ ] Speed follows average rhythm over all of a grade's phones: in the simulator, a grade with 30 good phones
      beats a grade with 150 mashing phones, and a grade where everyone pulls beats an equal-sized grade where
      half sit idle.
- [ ] Solo: pick a grade, vote with buttons or 1/2/3, reins with Left/Right, win or lose against three computer
      grades, Race Again.
- [ ] Live: lobby counts, Reveal starts, podium, Reveal returns to lobby; no catch-up help.
- [ ] Phone screen works one-handed in portrait, with grade pick, lobby, racing and finished states.
- [ ] Simulator: 300 phones at once at 60fps on an old laptop.
- [ ] Something moves and invites a click within five seconds of opening.
- [ ] `npm run check -- --app sled-grand-prix` passes on both desks; no network, no emoji, raw colours only in
      the palette.

## Risks and cut line

Risks: phone rhythm feel across different phones; Core relay load from reins; 3D readability; time before
the assembly.

Dropped first, in order: (1) rider detail on the sleds; (2) extra sound beyond the beat and the hits; (3) the
vote-split flashes beside each sled (the standings strip keeps a compact version); (4) the ice-patch variant of
Sabotage (snowball only). Never cut: votes, reins with average-not-total, all four sleds in frame, the phone
screen, solo mode, the simulator.

## Left to the builder

Beat tempo and exact rhythm scoring; race length tuning within 25-30 s; speed and effect numbers; the computer
grades' behaviour; grade colours (distinct in a dim gym, not a red/green Christmas pairing); the sled model and
riders; the camera's exact path; sound design; HUD layout details.
