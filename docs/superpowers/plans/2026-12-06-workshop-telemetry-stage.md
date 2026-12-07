# Workshop Telemetry 5-Act Stage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `apps/sprint-telemetry/` as a clicker-driven, warm-cream, five-act stage play whose every number comes from `telemetry-data.js`.

**Architecture:** One full-screen 2D canvas (ASCII backdrop + act visuals) under a DOM text layer, both owned by `app.js`. Pure logic (data adapter, cue engine, Act III script) lives in small classic scripts tested with `node --test`; each act is its own script + CSS file behind one shared act interface, so acts can be built in parallel. GSAP (vendored, global `gsap`) times DOM motion.

**Tech Stack:** Vanilla classic scripts (no import/export), Canvas 2D, GSAP 3.15.1 (`vendor/gsap`), `ctx.audio` for sound, Node's built-in test runner, Playwright (already a dev dependency) for the smoke test.

**Spec:** `docs/superpowers/specs/2026-12-06-workshop-telemetry-stage-design.md` (approved 2026-12-06). Read it first; this plan does not repeat the choreography.

## Global Constraints

- Runs from a double-clicked `index.html` (`file://`) and `index.html?desk=3d`. No `import`/`export` in shipped files, no `fetch`/XHR, no network, no web fonts, no CDNs.
- No `new AudioContext`; sound only through `ctx.audio.context` → `ctx.audio.output`. Sound **off by default**; `M` toggles.
- Every listener/timer/loop via `ctx.on`, `ctx.frame`, `ctx.timeout`, `ctx.interval`, `ctx.onResize`, `ctx.cleanup`. Every GSAP tween/timeline is killed in `ctx.cleanup`.
- Every CSS selector starts with `.app-sprint-telemetry`. Raw colours only as custom properties on the `.app-sprint-telemetry` rule at the top of `app.css`. Canvas colours read via `ctx.token('--…')`. No emoji (inline SVG).
- Palette: cream stage `#F7F5F0`, obsidian ink, graphite ASCII; accents gold, emerald, coral-red only on dramatic beats. **No dark mode.**
- Keys: `Space`/`→` next cue, `←` previous cue, `R` replay current beat, `M` sound, `Escape` closes Receipts and calls `e.preventDefault()` **only** when Receipts was open.
- Full screen at any size: 1920×1080, 1280×800, 1024×768 and a small window must all lay out. Back-row readable: no stage text under 28px at 1280×800 except the Receipts drawer.
- A presenter talks over the show: stage copy is sparse, no explanatory captions.
- Never invent numbers. Missing data shows `—`. All runtime numbers come from `STX.buildShow(window.SANTA_TELEMETRY)`.
- Constants (verbatim from spec): baseline `2850` tokens / `59` lines / `9277` chars; Harry Potter series `1,440,000` tokens; `0.75` words/token; `250` words/printed page; `0.1 mm` per sheet; words-written uses **output tokens only**.
- Slot `sprint-telemetry` unchanged in `core/manifest.js`. Do not touch `telemetry/`, `telemetry-data.js`, `data/`, other apps, or core.
- Never name a file `stage.js` or `stage.css` (those names belong to the `stage-live` branch).
- One global namespace: `window.STX` (created by the first loaded script: `window.STX = window.STX || {}`).
- `reducedMotion`: big camera moves become cuts/fades; ASCII is still.

## Review Focus

1. **Presenter mashes the clicker** (fast `Space`×20, `←` across act boundaries, `R` mid-tween): no stacked timelines, no half-drawn act left on screen, cue state always matches what is visible. → cue engine tests (Task 1) + smoke test mashing (Task 11).
2. **Window resized or projector aspect changes mid-act** (16:9 → 4:3): canvas re-fits at device pixel ratio, nothing clipped off-screen, camera framing recomputed. → each act's `resize()` + smoke test resizes (Task 11).
3. **App closed mid-animation** (put down on the 3D desk during the book flood): every GSAP tween killed, frame loop stops, sound silent, no console errors. → smoke test closes mid-Act I (Task 11).
4. **Teammates re-run the tracker and the numbers grow** (e.g. 5,000 books, 2 million websites, 40 sessions at the freeze, a person with no stats): visuals cap their draw count and still read; adapter never yields `NaN`. → adapter tests with scaled and stripped data (Task 2).
5. **Escape on the 3D desk** with Receipts closed must put the app down; with Receipts open it only closes Receipts. → smoke test (Task 11).

## File Map (all under `apps/sprint-telemetry/`)

| File | Responsibility |
| --- | --- |
| `app.js` | mount, script/CSS loading, layers, keys, resize, Receipts pill, phone poster switch, stage-live seam comment, cleanup |
| `app.css` | palette block + stage shell, HUD-free base type |
| `cues.js` | pure cue engine |
| `data.js` | pure adapter `buildShow`, `busiestMoment`, `validateAct3` |
| `names.js` | display names, signature apps, PR → app table |
| `model-scores.js` | editable OVR table (all `null` to start) |
| `baseline.js` | Daniel's prompt + ChatGPT page string |
| `act3-session.js` | hand-checked real event script |
| `ascii.js` | living ASCII backdrop |
| `sfx.js` | tiny synth cues |
| `receipts.js` + `receipts.css` | judges' drawer |
| `act0.js`…`act4.js` + `act0.css`…`act4.css` | one act each (act4 includes the closing poster) |
| `phone.js` + `phone.css` | still poster for phones |
| `act3-browser.png` | still capture of Wishlist Globe for Act III |
| `tests/*.test.mjs`, `tests/load.mjs`, `tests/smoke.mjs` | node tests + Playwright smoke |

Delete: `charts.js`, `components.js`, old `app.js`, old `app.css`.

## Shared Interfaces (every task relies on these exact names)

```js
// cues.js
STX.createCueEngine(acts /* [{ id: string, cues: number }] */) -> {
  state() -> { act: number, cue: number, id: string },   // act index, cue index within act
  next() -> boolean, prev() -> boolean, replay() -> void, // false when clamped at either end
  goto(actIndex, cue) -> void,
  onChange(fn(state, dir /* 1 | -1 | 0 */)) -> unsubscribe
}

// data.js
STX.buildShow(T /* window.SANTA_TELEMETRY */, extras /* { names, scores } */) -> Show
STX.busiestMoment(sessions /* Show.sessions */) -> { t: number, sessions: Session[], humans: number } | null
STX.validateAct3(script) -> string[]   // [] when valid; else human-readable problems

// Show (all numbers finite or null; times are ms since epoch)
{ baseline: { tokens: 2850, lines: 59, chars: 9277 },
  total, websites,                    // websites = Math.round(total / 2850)
  books, booksExact,                  // Math.round(highlights.harryPotter.seriesRead)
  readingYears, wordsWritten, printedPages, stackMeters, apiValueUSD,
  chaosSparks,                        // highlights.peakSimultaneousSwarm.agents
  checks: { passed, failed },
  sprint: { start, end },
  people: Person[],                   // fixed order daniel, jeramy, gretsky, kherion
  sessions: Session[],                // { id, person, start, end, title, isSubagent, parentId }
  milestones: Milestone[],            // { t, type: 'commit'|'pr_merged', person, prNumber|null, app|null }
  freeze,                             // busiestMoment(sessions)
  models: Model[],                    // top 5 by fileEdits: { id, name, rank, fileEdits, editShare, costUSD, ovr|null, ovrSource|null }
  directorLeverage: { wordsTyped, aiTokensPerWord, linesPerWord },
  receipts: [{ group, label, value, basis }],
  flags: [{ person, reasons: string[] }] }

// Person
{ id, name, hasStats, commits, prsMerged, linesAdded, activeHours,
  tokens|null, apiUSD|null, topModel|null, wordsTyped|null, linesPerWord|null, signatureApp|null }

// Act modules (act0.js … act4.js)
STX.acts.actN = {
  id: 'actN', cues: <number>,
  mount(layer /* HTMLElement */, api) -> {
    enter(cue, dir), frame(dt, t), resize(w, h), destroy()
  }
}
// api, built once by app.js:
{ ctx, show, gsap, g /* CanvasRenderingContext2D */, ascii, sfx,
  camera /* { x, y, zoom, to(x, y, zoom, seconds) } applied by app.js before act.frame */,
  track(tweenOrTimeline) -> same   // app.js kills tracked tweens on cue change + cleanup
}

// ascii.js
STX.createAscii(g, readToken) -> { setMode(name /* 'breathe'|'stretch'|'flow'|'frost'|'calm' */),
  ripple(x, y, strength), dim(rects /* [{x,y,w,h}] */), draw(dt, t, w, h) }

// sfx.js
STX.createSfx(audio /* ctx.audio */) -> { enabled, toggle() -> boolean, thud(), chime(), bass(), bright() }
```

Script load order in `app.js`: `telemetry-data.js`, `cues.js`, `names.js`, `model-scores.js`, `baseline.js`, `act3-session.js`, `data.js`, `ascii.js`, `sfx.js`, `receipts.js`, `act0.js`…`act4.js`, `phone.js`. CSS files loaded as `<link>` with ids `stx-css-<name>`, removed on cleanup.

---

### Task 1: Clean slate, test harness, cue engine, app shell

**Files:**
- Delete: `apps/sprint-telemetry/charts.js`, `components.js`
- Create: `apps/sprint-telemetry/cues.js`, `tests/load.mjs`, `tests/cues.test.mjs`
- Replace: `apps/sprint-telemetry/app.js`, `app.css`

**Interfaces:** Produces `STX.createCueEngine` and the `api` object / act loop described above. `app.js` tolerates any `STX.acts.actN` being absent (skips it) so later tasks can land one act at a time.

- [ ] **Step 1: Write `tests/load.mjs`**: `loadClassic(files: string[], extraGlobals = {}) -> window`. Runs each file with `vm.runInNewContext` in one shared context whose `window === globalThis`.
- [ ] **Step 2: Write failing `tests/cues.test.mjs`** with acts `[{id:'a',cues:3},{id:'b',cues:2}]`:
  - starts at `{act:0,cue:0,id:'a'}`
  - `next()` ×2 → `{0,2}`; `next()` → `{1,0,'b'}`; `next()` → `{1,1}`; `next()` returns `false` at the end and state is unchanged
  - `prev()` from `{1,0}` → `{0,2}`; `prev()` at `{0,0}` returns `false`
  - `replay()` fires `onChange` with `dir === 0` and the same state
  - 20 rapid `next()` calls end at `{1,1}` and fire `onChange` exactly 4 times (the mashing case)
- [ ] **Step 3:** `node --test apps/sprint-telemetry/tests/` → FAIL (`createCueEngine` undefined).
- [ ] **Step 4: Implement `cues.js`.**
- [ ] **Step 5:** `node --test apps/sprint-telemetry/tests/` → PASS.
- [ ] **Step 6: New `app.js` shell:** `NOEL.registerApp({ id: 'sprint-telemetry', mount })`. It loads the scripts in order with a `loadClassicScript(src)` promise helper (reuse the old app's approach), builds a cream root with a DPR-aware `<canvas>` and a DOM layer, a camera, the frame loop (clear → camera transform → `ascii.draw` → `act.frame`), keys per Global Constraints, and an `onChange` that kills tracked tweens and calls the act's `enter`. Phone (`ctx.env.phone`): call `STX.phone.mount(root, show)` instead and skip the stage. Add the stage-live seam comment block: the Act 0 cue 2 hold (crowd guessing) and the Act IV poster cue (GEM vs SLOP room), plus how `stage.js` can attach later via `ctx.events`. Do **not** load `stage.js`.
- [ ] **Step 7: New `app.css`:** the palette block (cream, ink, graphite, gold, emerald, coral-red, plus soft tints) and the stage shell. No dark-mode media query.
- [ ] **Step 8:** `npm run check -- --app sprint-telemetry` → PASS (blank cream stage on both desks). Confirm the check ignores `tests/*.mjs`. If it does not, move the tests to `tools/tests/sprint-telemetry/` and note it in the PR.
- [ ] **Step 9: Commit** `Workshop Telemetry: clean slate, cue engine, stage shell`.

### Task 2: Data adapter, names, model scores

**Files:** Create `data.js`, `names.js`, `model-scores.js`, `tests/data.test.mjs`.

**Interfaces:** Produces `STX.buildShow`, `STX.busiestMoment`, `STX.NAMES`, `STX.MODEL_SCORES`.

- `names.js` content, decided:
  - `models`: `claude-opus-5-5` → `Claude Opus 5.5`, `claude-sonnet-5-5` → `Claude Sonnet 5.5`, `claude-haiku-5-5` → `Claude Haiku 5.5`, `gemini-4-hydrogen-medium` → `Gemini 4 Hydrogen Medium`, `gemini-4-neon-high` → `Gemini 4 Neon High`, `gemini-4-neon-medium` → `Gemini 4 Neon Medium`, `gemini-4-hydrogen-xhigh` → `Gemini 4 Hydrogen XHigh`, `gemini-4-hydrogen-tiered-high` → `Gemini 4 Hydrogen Tiered High`. Unknown ids fall back to the raw id.
  - `signatureApps`: `jeramy` → `Polar Observatory`, `gretsky` → `Wishlist Globe`, `kherion` → `Santa Tracker`, `daniel` → `3D Desk`.
  - `prApps` (from real PR titles): `10` → `Polar Observatory`, `21` → `Wishlist Globe`, `16` → `Santa Tracker`, `19` → `3D Desk`, `28` → `The Outside`, `13` → `Workshop Telemetry`.
- `model-scores.js`: every model id above → `{ score: null, source: '', checked: '' }`, with a header comment telling Daniel how to fill it from the Artificial Analysis Intelligence Index.

- [ ] **Step 1: Write failing `tests/data.test.mjs`.** Load the real `telemetry-data.js` + `names.js` + `model-scores.js` + `data.js` via `loadClassic`. Assert:
  - `show.baseline` deep-equals `{tokens:2850,lines:59,chars:9277}`
  - `show.total === 924248816`; `show.websites === Math.round(924248816/2850)`; `show.books === 642`
  - `show.wordsWritten === 4022686*0.75`; `show.printedPages === show.wordsWritten/250`; `show.stackMeters` ≈ `show.printedPages*0.0001` (±1e-9)
  - `show.people.map(p=>p.id)` deep-equals `['daniel','jeramy','gretsky','kherion']`; Kherion `hasStats === false`, `tokens === null`, `commits === 15`
  - `show.models.length === 5`; `show.models[0].id === 'claude-opus-5-5'`, `rank === 1`; every `ovr === null`
  - `show.freeze.sessions.length === 8`, `show.freeze.humans === 3`
  - milestones with `prNumber === 21` have `app === 'Wishlist Globe'`
  - **stripped data:** `buildShow({meta:{},scale:{},highlights:{},swarm:{},credits:{}}, extras)` does not throw; every number in the result is finite or `null` (walk the object recursively, no `NaN`/`Infinity`); `freeze === null`
  - **scaled data:** with `scale.totalTokens` ×10 and the `seriesRead` ×10, `books === 6418` and `websites` is still finite
  - `receipts` contains an entry whose `label` mentions the AI-hours vs human-hours ratio, and one for the 11-step peak with its `basis` string
  - `flags` lists `daniel` and `gretsky`
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement `buildShow`, `busiestMoment` in `data.js`, plus `names.js` and `model-scores.js`.** `busiestMoment`: for each session start `s`, count sessions with `start ≤ s+1ms ≤ end`; keep the first maximum; `humans` = distinct persons. `prNumber` parsed from labels like `PR #21`. `editShare = fileEdits / sum(all models' fileEdits)`. Person AI fields are `null` when `hasStats` is false. `linesPerWord = linesAdded / wordsTyped` when `wordsTyped > 0`, else `null`.
- [ ] **Step 4:** run → PASS.
- [ ] **Step 5: Commit** `Workshop Telemetry: data adapter and editable name/score tables`.

### Task 3: Baseline page and Act III real session script

**Files:** Create `baseline.js`, `act3-session.js`; add `validateAct3` to `data.js`; create `tests/act3.test.mjs`, `tests/baseline.test.mjs`.

**Interfaces:** Produces `STX.BASELINE = { prompt, html }` and `STX.ACT3` (shape below); `STX.validateAct3`.

```js
STX.ACT3 = {
  source: 'Claude Code · Wishlist Globe rebuild · 2026-12-06',
  task: '<the opening task line, shortened, no paths>',
  startedAt: '<ISO, first agent step after the 17:01 human answer>',
  endedAt: '<ISO, final ALL CHECKS PASSED moment>',
  minutes, steps, filesEdited, humanTouches: 0,
  beats: [ // exactly 6, in this order of kind:
    { kind: 'task' }, { kind: 'read' }, { kind: 'write' }, { kind: 'fail' }, { kind: 'look' }, { kind: 'review' }
  ] // each beat: { kind, t: ISO, label, lines: string[] /* ≤6 short real snippets: file names, command, error text */ }
}
```

- [ ] **Step 1: Baseline.** Get the page with `gh issue view 40 --json body --jq .body`. Take the HTML inside the `<details>` code fence verbatim, delete **only** the `@import url('https://fonts.googleapis.com/…')` line, and store it as a JS string. `prompt` = `gimme a html christmas website, dont ask qeustions.` (typo kept).
- [ ] **Step 2: Failing `tests/baseline.test.mjs`:** `html` contains `Let it be<br><em>Christmas.</em>`, contains no `googleapis`, no `@import` and no `http://` or `https://`, starts with `<!DOCTYPE html>` and ends with `</html>` (trimmed). `prompt` equals the exact string above.
- [ ] **Step 3: Extract Act III** with a one-off script kept in the session scratchpad, not committed. Source: `~/.claude/projects/-Users-jeremy--gemini-antigravity-scratch-santa-workplace--claude-worktrees-wishlist-globe/7a23a963-7884-47d0-8345-5eecbceb31dd.jsonl`. Start after the `AskUserQuestion` answer (~17:01 UTC); end at the last passing check after the reviewer agent (~18:51 UTC). Count `steps` = tool calls in that window and `filesEdited` = distinct edited files. `minutes` = wall-clock minutes. Beats:
  - **read:** early `Read`s of core files
  - **write:** a real `Write`/`Edit` of a `apps/wishlist-globe/*.js` file
  - **fail:** the ~18:16:53 `net::ERR_FILE_NOT_FOUND` result. Before using it, confirm it was followed by app edits (~18:16:59–18:19:32) and a passing re-run. If not, use the reviewer-raised fix instead.
  - **look:** the ~18:46 browser preview
  - **review:** the ~18:47 "Review Wishlist Globe rebuild" agent and the 18:51 `PASS`

  Strip local paths down to repo-relative paths. Include no prompt text beyond the shortened task line.
- [ ] **Step 4: Failing `tests/act3.test.mjs`:** `validateAct3(STX.ACT3)` returns `[]`. `validateAct3` must report problems for: beats not exactly the 6 kinds in order; any `t` outside `[startedAt, endedAt]` or out of order; `humanTouches !== 0`; any line containing `/Users/` or `/private/`; `minutes`/`steps` not positive integers.
- [ ] **Step 5:** implement `validateAct3` and both data files → tests PASS.
- [ ] **Step 6: Capture `act3-browser.png`.** Open `index.html#app=wishlist-globe` (from `main` once it has Wishlist Globe, otherwise the `.claude/worktrees/wishlist-globe` build) at 1600×1000 and save a PNG of at most 300 KB.
- [ ] **Step 7: Commit** `Workshop Telemetry: ChatGPT baseline and real Act III session script`.

### Task 4: Living ASCII backdrop and sound

**Files:** Create `ascii.js`, `sfx.js`. Wire both in `app.js`.

**Interfaces:** `STX.createAscii`, `STX.createSfx` as in Shared Interfaces.

- [ ] **Step 1: Implement `ascii.js`.**
  - It draws a monospace character grid in graphite at low alpha, with cells about 14 px at 1280 wide.
  - The glyphs are restricted to ` .:-=+*#%@` plus a few box strokes.
  - Field behaviour per mode:
    - `breathe`: slow noise
    - `stretch`: cells elongate radially from the centre
    - `flow`: the field drifts upward
    - `frost`: frozen, cooler alpha
    - `calm`: lower amplitude
  - `ripple(x,y,s)` adds a decaying ring.
  - `dim(rects)` lowers alpha to ≤0.04 under text blocks.
  - Pre-render glyphs to an atlas once per resize. No per-cell `fillText` per frame.
  - Under `reducedMotion`, draw a static field once per resize.
- [ ] **Step 2: Implement `sfx.js`.** It creates oscillator/noise nodes on demand into `audio.output`, and every source is `stop()`ped and released. `enabled` starts `false` and `toggle()` persists through `ctx.store` key `sound`.
  - `thud`: low sine drop about 0.25 s
  - `chime`: two soft sine partials
  - `bass`: about 55 Hz for 0.4 s
  - `bright`: rising triad
- [ ] **Step 3: Verify.** Open `file:///…/index.html#app=sprint-telemetry` in the browser pane. Look at the backdrop and call each mode through `javascript_tool` for debugging only. Measure fps with a 4× CPU throttle at 1920×1080 and require at least 55 average. Check that `M` toggles sound and that the console shows no errors.
- [ ] **Step 4:** `npm run check -- --app sprint-telemetry` → PASS.
- [ ] **Step 5: Commit** `Workshop Telemetry: living ASCII backdrop and sound cues`.

### Task 5: Receipts drawer and phone poster

**Files:** Create `receipts.js`, `receipts.css`, `phone.js`, `phone.css`. Wire both in `app.js` (corner pill, `Escape`).

**Interfaces:**
- `STX.receipts.mount(root, show, api) -> { open(), close(), isOpen() }`
- `STX.phone.mount(root, show) -> void`

- [ ] **Step 1: Build the Receipts drawer.**
  - It is a right-side drawer of plain tables grouped by `show.receipts[].group`.
  - It shows every `basis` string and the constants.
  - It shows the model roster with an OVR column ("unverified" when `null`).
  - It shows the people table with the `needsRerun` reasons and the `meta.history` un-squash numbers.
  - It is the only place with small type (≥14px).
  - It is opened by a quiet corner pill that is always present. `Escape` closes it, with `preventDefault` only then.
- [ ] **Step 2: Build the phone poster.** It is a single still cream poster showing the three biggest numbers (`total`, `books`, `apiValueUSD`) and a Receipts button that opens the same drawer full-width.
- [ ] **Step 3: Verify in the browser pane.**
  - The drawer opens and closes with the pill and with `Escape`.
  - On `?desk=3d`, `Escape` with the drawer closed puts the app down.
  - The mobile preset shows the poster.
- [ ] **Step 4:** check → PASS. **Commit** `Workshop Telemetry: receipts drawer and phone poster`.

### Tasks 6–10: The five acts

Each act task has the same shape:

**Files:** `actN.js` + `actN.css` only. No edits to shared files. If a shared change is needed, stop and report it.

**Interfaces:** Consumes `api`, `show`, `ascii`, `sfx` and `camera` exactly as specified. Produces `STX.acts.actN` with the declared `cues` count.

**Steps:**
1. Choreograph the cues per the spec section for that act. Use the `frontend-design` and `emil-design-eng` skills for the look and motion.
2. Every tween goes through `api.track`.
3. `enter(cue, dir)` must render the **settled end state** of that cue instantly when `dir === -1` and under `reducedMotion`.
4. Verify in the browser pane:
   - Step through every cue forward, backward and with replay.
   - Screenshot at 1920×1080 and at 1024×768.
   - Hold ≥55 fps average under a 4× CPU throttle on the heaviest cue.
   - The console shows no errors.
   - The network log shows no non-`file:` requests.
5. Run `npm run check -- --app sprint-telemetry` and require PASS.
6. Commit as `Workshop Telemetry: Act N <name>`.

Per-act decisions, beyond the spec:

- **Task 6 (Act 0), 3 cues: type → render + stamp → shrink to square.**
  - The ChatGPT page renders in `<iframe sandbox srcdoc>` from `STX.BASELINE.html`. Use `sandbox="allow-scripts"`, because the page's snow and countdown need scripts. It has no same-origin access and runs no network.
  - Cue 2's square stays perfectly still until the next click. This is the stage-live hold.
- **Task 7 (Act I), 5 cues: galaxy pull-back → total lands → book flood (1, then 5, then all) → zoom-out monument → reality trio.**
  - Draw the galaxy as a density field. At most 60,000 drawn points; past that, a point stands for more websites and Receipts says so.
  - Books are generic seven-spine box silhouettes with no logos. At most 1,500 drawn; past that, use stacked blocks with a count.
  - The stack meter uses `show.stackMeters` against a 1.7 m human silhouette.
- **Task 8 (Act II), 5 cues: chaos gag → three buildings → speedrun (play/pause + scrubber) → bullet-time freeze → hold.**
  - The 30 s speedrun maps `sprint.start..end` linearly onto 30 s.
  - Scrubber dragging goes through `ctx.on`.
  - Station order: Daniel, Jeremy, Gretsky, Kherion.
  - The freeze uses `show.freeze`. Headline: `${n} AI SESSIONS · 1 SECOND · ${h} HUMANS`. If `show.freeze` is `null`, skip the freeze cue's headline.
- **Task 9 (Act III), 2 cues: auto-play POV sequence (~18 s) → final receipt.**
  - `Space` during the sequence pauses or resumes it, and `→` steps to the next beat.
  - HUD shutter words: `READING` · `WRITING` · `TESTING` · `LOOKING` · `DELEGATING` · `PASSED`.
  - The final receipt reads `1 PROMPT · ${minutes} MIN · ${steps} STEPS · 0 HUMAN TOUCHES`.
  - Use `vendor/caveat` only for the red-marker circle label.
  - The `fail` beat shows the real error text from `STX.ACT3`.
  - The browser beat shows `act3-browser.png`.
  - Act III needs `Space` to pause, so it receives keys first. `app.js` asks the active act through an optional `act.key(e) -> boolean` and skips the cue engine when that returns `true`. Add this optional hook to `app.js` in this task. It is the one allowed shared edit; say so in the commit.
- **Task 10 (Act IV), 3 cues: AI lineup cards → 4 director cards with one-word shockwave → closing poster.**
  - Cards are bold collector-card layouts on cream, not dashboard tiles.
  - The OVR badge shows `—` with a tiny "unverified" note when `ovr === null`.
  - The poster leaves the lower-right third empty, for stage-live's GEM vs SLOP.

Acts 6–10 touch disjoint files, so they can be built in parallel once Tasks 1–5 are merged. The Task 9 `app.js` key hook is the only exception: land it first or alone.

### Task 11: Whole-show verification, smoke test, review, PR

**Files:** Create `tests/smoke.mjs`.

- [ ] **Step 1: Write `tests/smoke.mjs`** (Playwright, chromium). It opens `file://…/index.html#app=sprint-telemetry` and `index.html?desk=3d#app=sprint-telemetry` and must:
  - Press `Space` through every cue to the end, asserting that the cue state reaches the last act.
  - Mash `Space`×20 then `ArrowLeft`×20, with no console errors.
  - Resize 1920×1080 → 1024×768 mid-Act I, with no errors and the canvas size matching the viewport × DPR.
  - Open Receipts and press `Escape`: the app is still open. Press `Escape` again on `?desk=3d`: the app is put down.
  - Close the app during the book flood: no errors over the next 2 s.
  - Record all requests: none may have a scheme other than `file:` or `data:`/`blob:`.

  Run it with `node apps/sprint-telemetry/tests/smoke.mjs`; it exits 0 on success.
- [ ] **Step 2:** `node --test apps/sprint-telemetry/tests/` → PASS. Run `node apps/sprint-telemetry/tests/smoke.mjs` → exit 0. Run `npm run check -- --app sprint-telemetry` → PASS, and look at `.check/sprint-telemetry-3d-laptop.png` and `-3d-projector.png`.
- [ ] **Step 3: Full read-through with your own eyes.** Go through the whole show at 1920×1080 and 1024×768 and confirm every number matches `show` / Receipts.
- [ ] **Step 4: Independent review.** Use `superpowers:requesting-code-review`, with one reviewer for the code and one for the visuals from screenshots of every cue. Fix the findings.
- [ ] **Step 5: Push and open the PR.**
  - Push `app/telemetry-stage` and open a PR to `main` with `Closes #40`.
  - The description lists the spec's calls that differ from the issue: the words-written stack, the busiest-moment freeze, the real-failure Act III beat, and OVR left for Daniel.
  - It also says that `stage.js` on `stage-live` must be re-wired to the new app.
  - It says the Act IV OVR table is waiting on Daniel.
  - It says this PR rewrites Daniel's app, by his handoff.
  - Push and PR only with Jeremy's OK.
