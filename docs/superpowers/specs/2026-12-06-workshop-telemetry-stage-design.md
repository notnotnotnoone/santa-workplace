# Workshop Telemetry: the 5-Act Stage (design)

Issue #40 (Daniel's handoff). Builder: Jeremy + Claude. Date: 2026-12-06.
Branch: `app/telemetry-stage` off `main` at `80716d9` (after #41 merged the new telemetry data).

## Intent

Rebuild `apps/sprint-telemetry/` from scratch as a short, clicker-driven stage play for the school
assembly: a projector, ~1,000 high schoolers, plus the competition judges. The aim is to make the
weekend's real numbers *feel* huge and true. It should look like an Apple keynote film on warm
cream paper, not a developer dashboard. The old build (dark cyan-on-navy chart panels) is the
anti-example. Every number shown is real, comes from `telemetry-data.js`, and has its working
in a quiet "Receipts" drawer for judges.

## Goals

- **A presenter talks over the show and clicks through it (Jeremy's call).** The screen stays
  sparse: big numbers and very few words per beat, no explanatory captions. Auto-playing parts
  (the speedrun, Act III) pause on a click.

- Five acts (0 to IV) on one continuous full-screen stage, advanced cue by cue with `Space` / `→`
  (works with a wireless presenter clicker), `←` back, `R` replay the beat, `M` sound on/off,
  `Escape` closes Receipts (otherwise the 3D desk puts the app down).
- Readable from the back row: big type, few words per beat, high contrast on cream.
- Every visual is shaped by the real data (book count, galaxy multiplier, stack height, tower
  height, swarm size, rankings, people cards), while the timing and comedy are hand-choreographed.
- Living graphite ASCII backdrop that reacts to each act (ripples, stretches, flows, freezes).
- 60fps on an old school laptop; works from a double-clicked `index.html` (`file://`) and on
  `index.html?desk=3d`, full screen at any size and aspect (projector 16:9, 16:10, 4:3).

## Non-goals

- No live crowd features on `main` (phone guessing, bubble map, GEM/SLOP cannon). Those live on
  `stage-live` (`apps/sprint-telemetry/stage.js`). This build only leaves room for them (see "Stage-live seam").
- No change to the tracker (`telemetry/`) or the data format.
- No full phone version of the show (see Phones).

## Anti-goals (a failure even if it works)

- Dark mode, dashboard cards/badges, tiny labels, chart panels on the main stage.
- Childish or cringe jokes; preachy kickers; dev jargon on stage (git squash, cache hits, file trees).
- Any number that is invented, rounded up dishonestly, or randomly generated. Act III must be a
  real session's real events, not a made-up "typical" agent.
- Any network request (fonts, CDNs, the ChatGPT page's Google Fonts import).

## Constraints

- Project law: `constitution.md`, `AGENTS.md`. Classic scripts only, no `fetch`, no network, no
  raw `AudioContext` (use `ctx.audio`), all listeners/timers/loops through `ctx`, every selector
  starts with `.app-sprint-telemetry`, raw colours only as custom properties at the top of `app.css`,
  no emoji (inline SVG instead).
- Slot stays `sprint-telemetry` in `core/manifest.js` (owner `daniel`, `mobile: true`). No manifest
  change is planned.
- On the 3D desk, call `e.preventDefault()` on Escape only when Receipts is open.
- Must pass `npm run check -- --app sprint-telemetry` (both desks).

## Approaches considered

- **A. Flat drawing canvas for visuals + real web text on top (chosen).** One full-screen 2D canvas
  draws the ASCII backdrop, the galaxy, book flood, skyline and swarm. All words and numbers
  (chat window, stamps, cards, Receipts) are normal DOM text above it, timed with the vendored
  GSAP. Camera moves are zoom/scale on the canvas. Sharpest text, safest 60fps, fits the flat
  letterpress look.
- **B. Full Three.js 3D.** More spectacular fly-outs over a 3D book monument, but text in 3D is
  blurry or fiddly, the ASCII backdrop is harder, it reads "game" not "keynote", and it is the
  riskiest on old laptops. Rejected.
- **C. Plain DOM + CSS animation only.** Simplest, but cannot move hundreds of books or
  hundreds of thousands of squares smoothly. Rejected.

Jeremy picked A.

## Look

- Palette (defined once on `.app-sprint-telemetry`): warm cream stage around `#F7F5F0`, obsidian
  ink, graphite for ASCII, and three accents used only on dramatic beats: gold, emerald, coral-red.
  No dark mode.
- Type: system/serif stacks already available offline (and `vendor/caveat` only if a hand-marker
  moment needs it, e.g. Act III's red-ink circle). No web fonts.
- ASCII backdrop: a low-contrast character field drawn on the canvas, breathing slowly. Reactions:
  ripple outward on a book slam, stretch during the galaxy pull-back, flow upward during the
  speedrun, lock still ("frost") during the bullet-time freeze, calm on the closing poster. It
  never fights text: it dims behind any text block.
- Motion: eased, weighty, never bouncy-cute. Reduced motion (`ctx.env.reducedMotion`) swaps
  big camera moves for cuts/fades and stills the ASCII.
- Sound (off by default, `M` toggles): small tactile synth cues through `ctx.audio` only: a soft
  thud for book drops, a chime for MERGED stamps, a low thud for the Act III failure, a bright
  tone for ALL CHECKS PASSED.

## The show (cue by cue)

All numbers below are today's data (schema 1.1.0, generated 2026-12-06). They are computed at
run time, never typed in, so they update when teammates re-run `telemetry/run`.

### Act 0: "One Normal Prompt"

1. A clean chat window types Daniel's real prompt verbatim, typo kept:
   `gimme a html christmas website, dont ask qeustions.`
2. The real ChatGPT Free page (stored verbatim from the issue as a JS string, with only the Google
   Fonts `@import` line removed) renders inside a sandboxed `iframe srcdoc` preview. Receipt
   stamp: `~2,850 TOKENS`. This is a fixed constant measured by Daniel and stated in issue #40
   (59 lines, 9,277 characters, HTML + chat wrapper); Receipts shows it with that basis. It is the
   divisor for Act I's multiplier.
3. Next cue: the whole chat shrinks into one small glowing square alone in the middle of the cream
   stage, and holds. **This is the stage-live pause point** (crowd guessing slots in here).

### Act I: "The Scale Explosion & The Book Flood"

1. **1 square → the galaxy.** The square multiplies as the camera pulls back into a field of
   `totalTokens ÷ 2,850` squares (today about **324,000**), landing on the real total
   (**924,248,816 tokens**) and `≈ 324,000× that website`. Drawn as a density field (points/tiles),
   not 324,000 DOM nodes.
2. **Book flood.** Clean floor → 1 Harry Potter 7-book box set drops (thud, ASCII ripple) → 5 slam
   and stack → pause → the rest flood in up to the real count (`highlights.harryPotter.seriesRead`,
   today **642**) while the camera zooms far out to show the monument. Stamp: `642× HARRY POTTER`.
   Box sets are drawn as simple generic spines (no copyrighted cover art or logos).
3. **Reality trio** beside the monument:
   - **Nonstop reading:** `highlights.readingYears` (today **5.3 years**, 24/7, no sleep).
   - **Words the AI wrote, printed (changed from the issue, Jeremy's call):** the issue's printed
     *code* stack is only ~760 pages (~4 cm), which reads tiny next to a person. Instead print the
     words the AI actually wrote: `output tokens × 0.75 words/token` (today ~**3.0 million words**),
     at 250 words per printed page and 0.1 mm per sheet, giving roughly a **1.2 m** stack, shown
     climbing beside a human silhouette for scale. Output tokens only (thinking excluded) so the
     claim is conservative. Constants and the math go in Receipts.
   - **Equivalent public API value:** `highlights.equivalentApiValueUSD` (today **$357**), labelled
     "at public list prices".

### Act II: "The North Pole AI Studio"

1. **2-second chaos gag:** 11 unnamed agent sparks (the real peak, `peakSimultaneousSwarm.agents`)
   collide in the middle with red error sparks: no rules.
2. **Three skyline buildings** drop onto the horizon, bold silhouettes:
   - **The Courthouse** (`constitution.md` + `AGENTS.md`): golden "RULES LOADED" beams snap the
     sparks into formation.
   - **The Crash-Test Lab** (`npm run check` + browser checks): builds go in, green passes, the
     occasional red bounce zips back for a fix. Pass/fail ratio from `credits.githubSummary`
     check runs (today 173 passed, 13 failed).
   - **GitHub Tower** (PRs, reviews, merges): crates hauled up, `MERGED` stamps, the tower grows
     with each real merged PR (`swarm.milestones` of type `pr_merged`).
3. **Playable 30-second speedrun** (Play/Pause + draggable scrubber) of the real sprint
   (`meta.sprintStart` → `sprintEnd`, ~47 hours, compressed to 30 s), across 4 human stations
   (Daniel, Jeremy, Gretsky, Kherion). Agent sessions (`swarm.sessions`) light up at their real
   times at their person's station; helper agents fork off their parent; real commits/merges
   (`swarm.milestones`) pulse. Callouts for app milestones (Polar Observatory, Wishlist Globe,
   Santa Tracker, 3D Desk, The Outside) come from a hand-checked table in `names.js` (PR number →
   app name), filled from the real PR titles on GitHub (`gh pr list`), because the data only labels
   merges "PR #N". (Builder's call.)
4. **Bullet-time freeze (Jeremy's call):** freeze at the moment the most *named* agent sessions
   were open at once (computed from `swarm.sessions` start/end; today 2026-12-05 ~19:48 UTC: 8
   sessions, including 2 helper agents, across 3 people: Jeremy, Daniel, Gretsky). Time slows and
   stops, ASCII frosts, every one of those sessions fans out with its real title. Headline:
   `N AI SESSIONS · 1 SECOND · H HUMANS`, both numbers counted from the data at run time. The
   tracker's `peakSimultaneousSwarm` (11 overlapping work steps) is not used on stage, because only
   4 named sessions from 2 people were running at that second; it stays in Receipts with its basis.
   The chaos gag's 11 sparks are unnamed and use that peak figure as-is.

### Act III: "Through The Agent's Eyes"

**The chosen session (Jeremy's call):** the Wishlist Globe rebuild, 2026-12-06, Jeremy's Claude
Code session. It is also the team's longest hands-off run (`highlights.longestAutonomousRun`:
116 active minutes, 391 tool calls, 11 files edited). Its local log has a real version of every
beat:
reading files, writing code, a helper agent writing data, check runs, a browser look at the app,
and a reviewer helper agent at the end.

**Honesty rules for this act:**
- The agent asked one setup question at 17:01 UTC and the human answered it at **17:06 UTC**
  (17:06:19; this spec first said ~17:01, which was the question, not the answer). The stopwatch starts
  at the agent's next step **after** that answer (17:06:29) and stops when the final
  `npm run check -- --app wishlist-globe` printed PASS (18:51:55), so `HUMAN TOUCHES: 0` is literally
  true for everything shown.
- Every check run in that session passed (`npm run check` never failed). So the "red crash" beat
  uses a **real failure that did happen**, and must not show a fake `npm run check FAIL`.
  *As built (after extraction):* the beat is a shader that would not compile in the agent's own browser
  test at 18:00 UTC (`'uL' : undeclared identifier`). The agent added the missing line in `earth.js`;
  the re-run surfaced a second one (`'uSnow'`), fixed in `town.js`; the 18:13 tour then rendered every
  view with no shader errors. The file-not-found error this spec first named was **not used**: the log
  shows it was never fixed (the agent judged it harmless, an asset from another unmerged app), so it
  fails the "followed by a fix and a passing re-check" test.
- The stopwatch, steps and minutes in the final receipt come from the extracted session
  (`act3-session.js`), starting after the human's answer, so they will be slightly smaller than the
  `longestAutonomousRun` highlight. Receipts shows both and says why they differ. (Builder's call.)
  *As built:* the receipt reads **105 min · 353 steps** (319 tool calls by the agent + 34 by its
  helper agents) against the highlight's 116 active min · 391 calls, which run from the opening prompt
  (16:58) to the next human message and also count the setup question and the checks after PASS. Both
  are in Receipts (Swarm group), with that reason.
- The raw log is on Jeremy's computer (`~/.claude/projects/…wishlist-globe/7a23a963….jsonl`,
  confirmed present).
- The event script is extracted once from the local log into `apps/sprint-telemetry/act3-session.js`
  (a small hand-checked list: each beat cites its real timestamp, action and short label; no
  private paths or prompt text beyond the opening task line). The raw log is not shipped.

**The six POV cuts** (auto-play as one ~18 s sequence; `Space` pauses/steps):
HUD: ticking stopwatch (`00:00` → real duration), `HUMAN TOUCHES: 0`, big bottom shutter word
(`READING` · `WRITING` · `TESTING` · `LOOKING` · `DELEGATING` · `PASSED`).
1. **Envelope drop:** the task card slides in and pins; stopwatch starts.
2. **Speed-reading:** oversized file sheets fan past as a scan bar sweeps (real files it read).
3. **Living draft:** one big code sheet where lines snap into place (real file it wrote).
4. **Red crash & self-fix:** the real error flashes coral-red with a bass thud; `HUMAN TOUCHES: 0`
   pulses; red-marker circle on the cause; rewrite; re-run passes.
5. **Browser vision:** a browser viewport inside the POV shows the real Wishlist Globe (a fresh
   still capture of the shipped app, saved as an image file in the app folder; builder's call); a viewfinder focuses →
   `VISUAL CHECK: OK`. *As built:* the beat is the agent's real look at 18:13 UTC: it opened and judged
   the screenshots from its own headless-browser tour. (Its 18:46 try in the built-in browser did not
   show the app, so it is not used.)
6. **Split-screen coworker:** vision splits; `SUB-AGENT: REVIEWER` slides in and scans → the real final
   check PASS → emerald `ALL CHECKS PASSED` → HUD melts to the quiet receipt
   `1 PROMPT · 105 MIN · 353 STEPS · 0 HUMAN TOUCHES`, numbers from the real session.
   *As built:* the reviewer is shown being sent (18:47) and reading, with **no `APPROVED` stamp**: its
   real verdict ("Ready to merge? With fixes.") arrived at 18:59, after the window closed, and asked
   for fixes, so an approval would be invented.

### Act IV: "The Starting Lineup & The 4 Directors"

1. **AI starting lineup:** five model cards ranked `#1 MVP` → `#5` by file edits credited
   (`highlights.modelMvp`, same rule as the tracker). Each card: rank, an "OVR" badge from the
   Artificial Analysis Intelligence Index, price, and `% of file edits`. Today's top five:
   Claude Opus 5.5, Gemini 4 Hydrogen Medium, Gemini 4 Neon High, Gemini 4 Neon Medium,
   Claude Sonnet 5.5. Friendly display names come from a small name table.
   - **OVR scores are not in the data and must not be guessed.** They live in an editable table
     `apps/sprint-telemetry/model-scores.js` (model id → score, source URL, date checked). Empty
     entries show `OVR —` with a tiny "unverified" note. Daniel fills them in before assembly day.
2. **The 4 directors:** one card per person from `credits.contributors`: tokens directed, API
   value, commits, active hours, signature app, #1 model, plus a **"1 human word" shockwave**:
   one typed word expanding into `X` words of AI work (per person: lines written per word typed,
   from `linesAdded ÷ humanWordsTyped`; team headline from `directorLeverage`).
   Signature app comes from a small editable map (person → app name).
   "Has AI stats" is decided by `meta.people[].hasStats` (the data stores zeros, not nulls). A person
   without stats (today Kherion) shows only their real git numbers; AI numbers show as `—`, never 0
   or a guess. People flagged `needsRerun` (today Daniel and Gretsky) show their current numbers on
   stage with no mark; the flag and reasons appear only in Receipts. They are expected to re-run
   before assembly day. (Builder's call.)
3. **Closing poster:** a calm, clean poster over breathing ASCII with the three biggest numbers,
   generous empty space (stage-live's GEM vs SLOP cannon goes here), and a small corner
   `Receipts` pill.

### Receipts drawer (judges)

Opens from a quiet corner pill at any time (and on the poster). Plain tables and every `basis`
string from `highlights`, the constants used, the token breakdown, the model roster, the people
table, re-run flags from `meta.people`, the un-squash history numbers (`meta.history`), and the
moved-off-stage stats (e.g. AI-hours vs human-hours 0.65, cache hit rate, most battle-tested
file). This is the only place dev detail lives.

## Stage-live seam

`stage-live` currently loads `stage.js` from the old `app.js` and calls
`window.__NOEL_ST_STAGE.mount(root, ctx, { realTotal })`. The new build keeps that seam small:
- On `main`, nothing loads `stage.js` (the file does not exist there; no 404s).
- The new `app.js` exposes the moments stage-live needs, documented in a comment block: the Act 0
  pause cue (stage-live masks the total and shows its bubble map there) and the closing poster
  (room for GEM vs SLOP). Re-wiring `stage.js` to the new app happens on `stage/core-apps` later,
  not in this PR.

## Phones

The slot is `mobile: true`. On a phone the app shows a single, beautiful still poster (the
closing poster's key numbers + Receipts), not the five-act show. It does not change the laptop
version.

## Files (builder's call, recorded here)

Remove `charts.js`, `components.js`, the old `app.js`/`app.css`. New:
- `app.js`: mount, cue engine (keys, clicker, back, replay), act loader, cleanup.
- `stage-*.js` per act + `ascii.js` (backdrop) + `data.js` (one adapter that reads
  `window.SANTA_TELEMETRY` and returns every number the show uses, with safe fallbacks).
- `baseline.js` (the ChatGPT page as a string), `act3-session.js`, `model-scores.js`,
  `names.js` (display names, signature apps).
- `app.css`.
- Keep `telemetry-data.js` and `data/` untouched.

## Verification

- `file://` double-click and `?desk=3d`, full screen at 1920×1080, 1280×800, 1024×768, plus a
  small window.
- 60fps check in a throttled browser (CPU 4× slowdown) on the heaviest beats (galaxy, flood, speedrun).
- Zero network requests (checked in the browser's network log), zero console errors.
- `npm run check -- --app sprint-telemetry` passes; look at both desk screenshots.
- Independent review agent on code and on visuals before the PR.

## Left to the builder

Exact choreography timings, easing, ASCII character set and density, card layouts, how the
galaxy is drawn, the speedrun's visual language, sound design details, and the split of work
across helper agents.

## Handpicked elements (soft rule)

`AGENTS.md` asks for ~10% handpicked library details chosen by the human. Jeremy has not picked
any yet; this is a near-pure canvas/stage piece, so this may be a fair exception. Ask once.
