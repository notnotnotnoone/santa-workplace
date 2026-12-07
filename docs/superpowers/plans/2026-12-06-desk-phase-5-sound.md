# Desk Phase 5: Sound Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **CHECKPOINT** steps mean: stop, let Jeramy listen (a short recording with sound, or the live page), ask the named question, wait for the answer.

**Goal:** The 3D desk sounds like a warm cabin: a soft room tone after the first click, small desk sounds for lifting, inking and setting down, and a boombox Gadget that plays carols, all through the one core mixer, with a global mute.

**Architecture:** A desk sound module (`core/desk3d/sound.js`) owns three buses on `NOEL.audio.master`: room tone, desk sounds and music. Room tone and carols are synthesized in code (no audio files at all); desk sounds are ZzFX sample buffers built once and played through the shared context. The boombox is a core Gadget built with the Toy/Gadget API (`objectapi.js`) whose parts drive a small carol sequencer (`core/desk3d/carols.js`).

**Tech Stack:** Web Audio through `NOEL.audio` (phase 0), ZzFX's sample builder (MIT, vendored), vendored `THREE`/`gsap`, the Playwright check.

**Spec:** [2026-12-04-3d-desk-design.md](../specs/2026-12-04-3d-desk-design.md) §6 (Sound), §4 (the boombox), §11 phase 5 (steps 5.1–5.5).

**Depends on:** phase 4 (Feel). **Stacked:** branch `desk/phase-5` is rebased onto `desk/phase-4` before Task 1, so desk sounds hook into phase 4's moments (hover ink, pick-up lift, landing). Merge order stays 3, 4, 5; once 4 merges, retarget this PR to `main`.

## Decisions (confirm with Jeramy at the first checkpoint)

1. **No audio files.** Room tone (wind and a faint fire crackle) and the carols are generated in code; carols are public-domain tunes (Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, Silent Night, O Christmas Tree) played by a soft music-box voice. Small, offline, nothing to license.
2. **ZzFX is ported, not imported.** Only its sample builder (`buildSamples`) goes into `vendor/zzfx/zzfx.js` as a classic script defining `ZZFX.buildSamples`, with its MIT licence; the library's own `AudioContext` is left out (one context only, the check bans others).
3. **The boombox sits on Toy Spot `toy1`** (`spot: 'toy1'` in its slot) unless the layout says a different small Spot is free; it is `owner: 'core'`, `kind: 'gadget'`.
4. **Boombox controls:** a big play/stop key, a next-carol key, and a volume knob (drag). Keys go down and spring back; the knob clicks in 8 detents.
5. **Global mute:** `M` on the desk, plus a small speaker glyph in the bottom-right corner (faint like the Put down arrow, brighter near the pointer). Remembered across visits (`localStorage` key `noel.muted`). It mutes everything, Apps included (`NOEL.audio.master`).
6. **Phones:** no room tone and no desk sounds; only the boombox makes sound there, and only after someone turns it on.

## Global Constraints

- Runs from a double-clicked `index.html` (`file://`): classic scripts only, no `fetch`/XHR, no network, **no audio files**.
- **One `AudioContext`:** everything goes through `NOEL.audio.context()` / `NOEL.audio.master`. No context is created before the visitor's first click or key.
- Browsers block sound before the first interaction: **the opening is silent** (§6).
- Desk sounds are short, quiet, and **never stack**: a new one stops the one playing.
- **One music source at a time** (the boombox). Music dips the room tone to **about half** (gain × 0.5).
- **Picking up an App fades the desk's sound out over about 0.5 s and pauses it**; putting the App down resumes it. Apps' own sound is untouched.
- Music keeps playing quietly from the boombox's Spot after it's put down, until it's turned off.
- `core/contract.js` does not change. The classic desk stays silent and untouched.
- No raw colours outside `NOEL.desk3d.PLACEHOLDER`; CSS uses tokens.

## Review Focus

1. **The first gesture is an App deep link or a click on an App:** room tone must not start under the App; it starts when the App is put down. *(Task 1: test "no tone under an App")*
2. **Mute pressed before any sound exists:** nothing ever plays until unmuted, including the room tone fading in later. *(Task 5: test "mute first")*
3. **Turning the boombox on, then picking up an App, then putting it down:** the carol resumes where it paused, not from the start and not twice. *(Task 4: test "carol survives an App")*
4. **Fast hovering across many Objects:** at most one desk sound voice at any moment. *(Task 2: test "never stack")*
5. **Tab hidden / laptop asleep:** the sequencer doesn't burst-schedule a pile of notes when the tab comes back. *(Task 4: test "no burst after hidden")*

---

### Task 1: The desk's buses and the room tone (step 5.1)

**Model:** Opus 5.5 · high. **Ends in CHECKPOINT: listen to the room tone.**

**Files:**
- Create: `core/desk3d/sound.js`, `tools/check-sound.mjs`
- Modify: `core/desk3d/desk3d.js` (`NOEL.desk3d.sound.enable(scene)` in `mount`; `pauseWhileOpen` calls `sound.pause()` / `sound.resume()`; `_debug.sound`), `index.html` (load `sound.js` after the other `core/desk3d/` files, before `boot.js`), `tools/check.mjs` (one line calling `runSoundChecks(...)`, as phase 4's `check-feel.mjs`)

**Interfaces:**
- Produces `NOEL.desk3d.sound`:
  - `enable(sceneApi)` — arms a one-time listener for the first `pointerdown`/`keydown`; until then, no context.
  - `buses() -> { room: GainNode, sfx: GainNode, music: GainNode, desk: GainNode }` (`desk` holds room + sfx + music and is what pause/resume fades; all are created lazily on the first gesture).
  - `pause()` (ramp `desk` to 0 over `SOUND.appFade = 0.5` s, then suspend nothing: the context stays running for Apps), `resume()` (ramp back over 0.5 s).
  - `state() -> { started: boolean, room: number /* current gain */, paused: boolean, phone: boolean }`.
- Room tone: a 4 s looped brown-noise buffer through a lowpass (`380 Hz`) with a slow gust LFO (0.07 Hz, ±30% gain), plus crackle: a 6 s looped buffer of sparse random clicks (≈3 per second, decaying 4 ms bursts) through a bandpass at 2.2 kHz. Levels `SOUND = { room: 0.09, crackle: 0.035, fadeIn: 3 /* s */ }`.
- If an App is open at the first gesture (Review Focus 1), the room tone waits until `pauseWhileOpen(false)`.
- Phones (`NOEL.fullscreen.isPhone()` or `(pointer: coarse)` without a fine pointer): `started` stays false (decision 6).

- [ ] **Step 1: Write the failing check** "Room tone" in `tools/check-sound.mjs`: load `?desk=3d`; before any input `_debug.sound().started === false` and `NOEL.audio.master === null`; press a key; poll until `started` and `room > 0.8 * 0.09`; click the first built App's Object (or `NOEL.open`), wait 0.7 s: `paused` and `room`-to-desk gain `< 0.01` (read `buses().desk.gain.value`); Escape; poll until `desk.gain.value > 0.9`.
- [ ] **Step 2: Add test "no tone under an App"**: `?desk=3d#app=<first>`; click inside the App; `started` may be true but `buses().desk.gain.value < 0.01` until Escape.
- [ ] **Step 3: Run** `npm run check` — expect FAIL.
- [ ] **Step 4: Implement `sound.js` (buses, room tone, pause/resume) and wire it in.**
- [ ] **Step 5: Run** — expect PASS.
- [ ] **Step 6: Commit** `Desk 3D phase 5: room tone`.
- [ ] **Step 7: CHECKPOINT: listen to the room tone.** Open `index.html?desk=3d`, click, listen 20 s with headphones and on laptop speakers. Ask: "Cosy cabin, or hiss? Louder, quieter, or right? Also confirm decisions 1–6."

### Task 2: Desk sounds with ZzFX (step 5.2)

**Model:** Opus 5.5 · high. **Ends in CHECKPOINT: listen to the desk sounds.**

**Files:**
- Create: `vendor/zzfx/zzfx.js` (port of ZzFX 1.4.0 `buildSamples`, classic script, `window.ZZFX = { buildSamples }`), `vendor/zzfx/LICENSE.txt`
- Modify: `core/desk3d/sound.js` (`play`), `core/desk3d/feel.js` (ink-in calls `sound.play('ink')` when a hover, not the roll call, starts inking), `core/desk3d/pickup.js` (`'lift'` at the start, `'thump'` when landing settles), `core/desk3d/inspect.js` (`'lift'` on open, `'thump'` when lowered), `index.html`, `tools/check-sound.mjs`, `tools/check.mjs` (`vendor` pass: `typeof ZZFX.buildSamples === 'function'`)

**Interfaces:**
- `NOEL.desk3d.sound.play(name: 'lift'|'ink'|'thump')`: one `AudioBufferSourceNode` voice at a time on `sfx`; a new call stops the current one (10 ms fade) first. Buffers are built once, on the first gesture, from these ZzFX parameter lists (tune at the checkpoint):
  - `lift: [0.25, 0, 220, 0.01, 0.06, 0.12, 0, 0.6, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0.6]` (a soft rising whoosh),
  - `ink: [0.08, 0, 1800, 0, 0.02, 0.04, 4, 0.2, 0, 0, 0, 0, 0, 0.6]` (a tiny pencil scratch),
  - `thump: [0.35, 0, 90, 0, 0.02, 0.09, 1, 2, -2]` (a felt-padded thunk).
- `sfx` gain `0.6`. Silent before the first gesture, while paused, on phones, and under mute.
- `_debug.sound()` gains `voices: number` (sources currently playing on `sfx`) and `last: string|null`.

- [ ] **Step 1: Write the failing checks** "Desk sounds" (after a key press, hover `test-toy` on `?desk=3d&test=1`: `last === 'ink'`; click it: `last === 'lift'`; Escape and wait for `deskShown`: `last === 'thump'`) and "never stack" (sweep the mouse across every Object 5 times in 1 s while sampling `voices` every frame: max ≤ 1).
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Port ZzFX's builder into `vendor/zzfx/`; implement `play`; add the three hook calls.**
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `Desk 3D phase 5: desk sounds`.
- [ ] **Step 6: CHECKPOINT: listen to the desk sounds.** Hover, pick up, put down, Inspect. Ask: "Do they feel like paper and wood, quiet enough to never get annoying?"

### Task 3: The boombox Gadget: model and controls (step 5.3)

**Model:** Opus 5.5 · xhigh. **Ends in CHECKPOINT: the boombox look and controls.**

**Files:**
- Create: `core/desk3d/boombox.js`
- Modify: `core/manifest.js` (core slot `{ id: 'boombox', title: 'Boombox', owner: 'core', kind: 'gadget', spot: 'toy1', object: 'boombox', blurb: 'Plays carols for the whole desk.' }`), `core/desk3d/desk3d.js` (`PLACEHOLDER` gains `speaker`, `chrome` colours), `index.html`, `tools/check-sound.mjs`

**Interfaces:**
- `NOEL.desk3d.defineObject('boombox', { build, parts: { play, next, volume }, best, frame, settle })` per `objectapi.js`. Medium-poly, about 0.24 × 0.13 × 0.07 m: rounded body, two speaker grilles (cones with a ring), a carry handle, a cassette window, and on top the `play` key, `next` key and `volume` knob.
- Parts: `play` and `next` are pressed (`onPress` moves the key down 3 mm, `onRelease` springs it back); `volume` turns with `onDrag` (`dx * 0.02` rad), snapping to 8 detents between −135° and +135°.
- Produces `boombox` control state on `group.userData`: `{ on: boolean, volume: 0..1 /* default 0.6 */, track: number }`, and emits through `NOEL.desk3d.boombox = { onChange(fn), state() }` so Task 4's player can listen. No sound in this task.
- While playing (from Task 4), the speaker cones pulse slightly (`frame`, only while Inspected; on the desk the boombox is a still Object).

- [ ] **Step 1: Write the failing check** "Boombox": on `?desk=3d` (real roster) `_debug.objects()` includes `{ id: 'boombox', kind: 'gadget' }`; click it → Inspect opens; press `play` via `NOEL.desk3d.inspect.partPoint('play', [0,0,0])` → `boombox.state().on === true`; press again → `false`; drag `volume` 60 px right → `volume` rose by a detent step (1/7); screenshot `.check/boombox.png`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement the model and controls.**
- [ ] **Step 4: Run** `npm run check` — expect PASS (the layout and overflow passes must still pass with the new Object on `toy1`).
- [ ] **Step 5: Commit** `Desk 3D phase 5: the boombox`.
- [ ] **Step 6: CHECKPOINT: the boombox look and controls.** Show `.check/boombox.png` and a recording of working its keys and knob. Ask: "Does it look like a boombox Santa would own, and do the keys feel clicky?"

### Task 4: Carols, ducking, App pick-up fade, silent phones (step 5.4)

**Model:** Opus 5.5 · high. **Ends in CHECKPOINT: the full mix.**

**Files:**
- Create: `core/desk3d/carols.js`
- Modify: `core/desk3d/sound.js` (music bus, ducking, boombox panning), `core/desk3d/boombox.js` (cones pulse), `tools/check-sound.mjs`

**Interfaces:**
- `NOEL.desk3d.carols = { list: [{ title, bpm, notes: [[midi|null, beats], ...] }], player: { play(i), stop(), next(), position() -> { track, beat } } }`. Five public-domain carols (decision 1), melody plus a simple bass line, each 30–60 s, then the next one.
- Voice: a music-box tone per note (sine + quiet 2nd/3rd harmonics, 2 ms attack, exponential decay ~0.9 s) on `music`. Scheduling: a lookahead scheduler on `setInterval(25 ms)` scheduling notes up to 0.12 s ahead; it **never schedules more than 0.25 s of notes per tick** and, if the clock jumped (tab was hidden), resyncs to "now" instead of catching up (Review Focus 5).
- Ducking: while `player` is playing, `room` gain ramps to `SOUND.room * 0.5` over 0.8 s, and back when it stops.
- On the desk (not Inspected) music plays at volume × 0.6 through a `StereoPannerNode` set from the boombox Spot's resting screen x (−1..1 × 0.6); while Inspected, centred at full volume.
- `sound.pause()` (App picked up) also pauses the sequencer at its current beat; `resume()` continues from that beat (Review Focus 3).
- Phones: the boombox's `on` starts the context and music; room tone and desk sounds stay off (decision 6).

- [ ] **Step 1: Write the failing checks** "Carols" (Inspect the boombox, press play: within 1 s `carols.player.position().beat > 0`, `buses().room.gain.value` falls to ≈ 0.045; put down: music still playing; press play again later: stops, room back to 0.09), "carol survives an App" (play, open an App, wait 1 s: `position()` unchanged; put down: it advances again from there, and only one note is scheduled per beat: count scheduled notes in `_debug.sound().scheduled` over 2 s ≈ expected), "no burst after hidden" (play; in the page, fake a 10 s clock jump via `_debug.sound().jumpClock(10)`; the next tick schedules ≤ 0.25 s of notes).
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement the carols, the sequencer, ducking, panning and pause/resume.**
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `Desk 3D phase 5: carols and the mix`.
- [ ] **Step 6: CHECKPOINT: the full mix.** Listen live: room tone, desk sounds, boombox on, Inspect and put down, pick up an App and put it down. Ask: "Is the balance right, and is the music-box voice Christmassy rather than cheap?"

### Task 5: Global mute; check rules for sound (step 5.5)

**Model:** Sonnet 5.5 · high (use Opus if the Sonnet alias is unavailable here). No checkpoint; a short summary at the end of the phase.

**Files:**
- Create: `core/desk3d/mute.js`
- Modify: `core/audio.js` (add `setMuted(on: boolean)` and `muted()`: master gain 0/1 with a 60 ms ramp, applied as soon as the context exists if set earlier), `core/shell.css` (`.desk3d__mute`), `index.html`, `tools/check-sound.mjs`, `tools/check.mjs` (static rule: core desk files other than `sound.js`, `carols.js` and `boombox.js` must not call `createOscillator`, `createBufferSource` or `.connect(NOEL.audio.master`)

**Interfaces:**
- `NOEL.audio.setMuted(on)`, `NOEL.audio.muted()`; the stored value (`localStorage['noel.muted']`, read in try/catch) is applied at load.
- `.desk3d__mute` button bottom-right with an inline SVG speaker (and a slash when muted), `aria-pressed`, `aria-label="Mute sound"`; `M` toggles it on the desk when nothing is open and focus isn't in a text field.

- [ ] **Step 1: Write the failing checks** "Mute" (press `M`: `NOEL.audio.muted() === true`, button `aria-pressed="true"`; reload: still muted; press `M`: unmuted) and "mute first" (fresh context, press `M` before anything, then click: room tone starts but `NOEL.audio.master.gain.value === 0`).
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement mute and the static rule.**
- [ ] **Step 4: Run** `npm run check` — whole thing, expect PASS.
- [ ] **Step 5: Commit** `Desk 3D phase 5: global mute and sound rules`.
- [ ] **Step 6: Hand test** on this Mac: full visit with sound, then the projector laptop if possible; a whole-branch review (superpowers:requesting-code-review); ask Jeramy before any push or PR (the PR notes `vendor/zzfx`, `core/manifest.js` and `core/audio.js` as core files touched).
