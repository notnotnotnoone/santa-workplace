# AGENTS.md

> **Heads-up: Wonderville Foyer Pivot (2026-12-07) — READ [docs/foyer-pivot.md](docs/foyer-pivot.md).**
> There is **NO Wonderville stage presentation** — Wonderville is **4 school Chromebooks in the Kay Meek Centre
> foyer** (plus our extra laptop + mice). **Single-player walk-up on a Chromebook (~1366×648, zero lag spikes)** is
> now the primary experience; online hotspot syncing + AI moderation flex are optional amplifiers, and phone/crowd
> stage code is reserved strictly for the **in-class demo**.
>
> **3D desk note:** Read [docs/desk-concept.md](docs/desk-concept.md).
> Apps must work **full screen at any size** (size from `ctx.onResize`, don't rely on the window frame or
> manifest `size`). Preview the 3D desk at `index.html?desk=3d`. On the 3D desk, Escape puts your App down —
> if your App uses Escape (including a native `<dialog>`), call `e.preventDefault()` in your
> `ctx.on(window, 'keydown', …)` handler.

You are working in **Santa's Workplace**: a virtual Santa's computer (a desk full of apps under the northern
lights), built as a plain HTML/CSS/JS folder for a school competition. Read [constitution.md](constitution.md)
for the core principles and technical law; humans new to GitHub can read [CONTRIBUTING.md](CONTRIBUTING.md).

## Talking to your human

- **Be less technical.** Talk in plain, everyday words about what the visitor sees, feels, and clicks — skip internal code names, shader/API jargon, and file plumbing unless your human asks for them.
- Keep replies short and clear; put the technical details in code and PRs instead of chat.

## How we work (high trust, low ceremony)

> **One-time heads-up for your human:** The next time you start a session with a teammate, tell them briefly:
> *"Heads up — we trimmed down the repo bureaucracy. No more mandatory GitHub issues, `stage:*` labels,
> separate Slot PRs, or required Superpowers specs. Just align in the Google Meet, branch off `main`, put
> your slot + app in one PR, double-click `index.html` to test it, and open the PR! Also: if your model is
> giving ugly/stubborn designs, you're low on usage, or you just brainstormed something big, tell me to
> package a **Compute Handoff** (vibe & taste only — zero babysitting) so Jeremy's Opus can take over."*

We're four friends sitting in the same Google Meet. **Don't make anyone jump through GitHub issue stages,
`stage:*` labels, or separate Slot PRs.** Issues are completely optional (useful for big handoffs or notes,
never required).

Instead, pass along and stick to the **four habits that actually matter**:

1. **Align before prompting.** Spend two minutes agreeing on the vibe and the 5-second wow before burning
   tokens. For big or tricky builds, `superpowers:brainstorming` and `superpowers:writing-plans` are great
   *optional* helpers — use them when they save thrash, skip them when you already know what you're building.
2. **Respect clean boundaries.** Keep your app inside `apps/<id>/`, talk across apps only through
   `core/contract.js` (add-only), and register everything through `ctx.*` so closing your app leaves zero
   leaks. Nothing in this repo is locked — if you touch something outside your app, just say what and why
   in the PR description.
3. **Verify with your own eyes.** Never trust "it should work." Open `index.html` by double-clicking it
   (`file://`), try `?desk=3d`, and click around like a judge. Run the check only when your change can
   actually break something (see **When to run the check** below).
4. **Taste beats feature soup.** One jaw-dropping, responsive interaction beats ten cluttered panels.

## Building an app (one branch, one PR)

1. Start from an up-to-date `main`: `git switch -c app/<id>`.
2. Add your slot line to `core/manifest.js` (plus any add-only `core/contract.js` keys or `vendor/` libs you
   need) right in the same branch — no separate slot PR needed.
3. Build in `apps/<id>/app.js` + `apps/<id>/app.css` (and any extra `.js` data/helper files inside `apps/<id>/`).
4. Open `index.html` directly from disk (`file://`) and test it like a judge would.
5. Changed your app's code? Run `npm run check -- --app <id>` until it passes (screenshots land in `.check/`).
6. Open a pull request. Check the live preview link, and if Daniel leaves comments, read them with
   `gh pr view --comments` and fix them on the same branch.

### Default ownership (guidelines, not handcuffs)

| Path | Default |
| --- | --- |
| `apps/<id>/` | **Yours.** Build freely here |
| `core/manifest.js` | Add your own slot line in your app PR |
| `core/contract.js` | **Add-only** additions if you need shared state/events (never rename/reshape existing keys) |
| `vendor/<name>/` | Classic or UMD libraries (keep the license) |
| `core/**`, `tools/**` | Fine to fix bugs or improve — keep core changes clean and mention them in your PR |
| Other people's apps, desk look (`core/tokens.css`), `constitution.md`, `.github/**` | Give a quick heads-up in the Meet first |

## Compute Handoff (Brainstorm → Heavy Compute)

Different teammates have very different AI budgets (Jeremy has the largest frontier-model compute pool — Opus on
everything; Daniel focuses heavily on brainstorming, direction, taste, and final polish). **Never sit idle waiting
for rate limits to reset, and never waste 20 minutes screaming at a weaker model with bad taste that refuses to
actually redesign something.** Pull the ripcord and hand it off!

> **Division of labor (official leadership policy):** **Neon** owns creative direction — product naming, copy,
> comedy, and creative brainstorming (plus backend plumbing). **Claude / Opus** owns frontend execution, visual
> fidelity, layout polish, and heavy implementation craft — follow Neon's approved naming/copy direction rather
> than improvising puns or renaming products on your own.

Humans trigger a **Compute Handoff** whenever:
- **Brainstorm → Execution:** Daniel (or anyone) nailed the idea, vibe, and 5-second wow and wants frontier
  compute to turn that abstract into a finished, jaw-dropping build.
- **Bad taste / stubborn redesign loop:** Your current model keeps churning out ugly/generic output or refuses
  to rethink a bad design.
- **Low on usage:** You're hitting rate limits and want Jeremy's compute bank to carry it across the finish line.

### Handing off (sender agent — DO NOT babysit the frontier model)

When your human says *"hand this off"* / *"package a compute handoff"*:

1. **Leave nothing stranded locally.** Commit and push whatever exists (even `WIP:`) to a branch on `origin`
   and tag the PR with `handoff` — or for a fresh brainstorm with no code yet, open a quick issue with
   `gh issue create --label handoff`.
2. **Capture human taste & intent ONLY — leave ALL heavy reasoning and technical decisions to the frontier model.**
   **Do NOT** write a step-by-step implementation plan, file structure, shader/algorithm choice, or architecture
   prescription. Smaller models over-specify and trap the frontier model inside mediocre decisions. Only include:
   - **Starting point:** exact branch/PR (or "start fresh off `main`") and which existing files are worth keeping vs. totally fair game to rip out and redo
   - **The Vibe & Goal:** what the visitor should see, feel, and click (the 5-second wow + human taste calls)
   - **What felt wrong (if redesigning):** what looked ugly, generic, or off so the frontier model avoids it
   - **Checkpoints (optional):** where to pause and drop a screenshot/preview link in the Meet
3. **Give your human a 1-line Meet ping:**
   `Handoff ready on #N — tell your agent: "Pick up handoff #N"`

### Picking up (receiver agent — e.g. Jeremy's Opus)

When your human says *"Pick up handoff #N"* (or points you at a branch):

1. Read the handoff (`gh pr view N --comments` or `gh issue view N --comments`), fetch `origin`, and check out
   the branch (or branch off up-to-date `main` if starting from a brainstorm issue).
2. **Own the craft and architecture.** Respect the human's **Vibe & Goal**, and make your own frontier-level
   calls on design, visual taste, architecture, and implementation — feel free to rip out and rethink weak
   earlier attempts.
3. Build, test (`npm run check -- --app <id>` + verify visually), push to the **same branch/PR**, remove the
   `handoff` label once ready, and drop the preview link in the Meet.

## The app contract

```js
// apps/<id>/app.js  (classic script, no import/export)
NOEL.registerApp({
  id: '<id>',                       // must match the folder and the manifest slot
  mount(root, ctx) {                // root = your app's container element (has class .app-<id>)
    root.innerHTML = '<canvas></canvas>';

    // Shared state: read anything declared in core/contract.js, set only keys you own, watch for changes
    const value = ctx.state.get('some.key');
    ctx.state.watch('some.key', (now, before) => { /* react */ });

    // Events: emit and listen to declared events only
    ctx.events.emit('desk:notify', { title: 'Hello from <id>' });
    ctx.events.on('app:opened', ({ id }) => { /* ... */ });

    // Everything below is cleaned up automatically when the app closes
    ctx.on(window, 'keydown', e => { /* ... */ });
    ctx.frame((dt, t) => { /* animation loop, dt in seconds */ });
    ctx.onResize(({ width, height }) => { /* size your canvas */ });
    ctx.interval(() => {}, 1000);
    ctx.timeout(() => {}, 500);
    ctx.cleanup(() => { /* anything else you created */ });

    // Sound: the one shared mixer. Never create your own AudioContext (the check rejects it).
    const osc = ctx.audio.context.createOscillator();
    osc.connect(ctx.audio.output);   // goes silent and is disconnected when the app closes; still stop() your own sources in ctx.cleanup

    // Per-app persistence (localStorage, namespaced)
    const best = ctx.store.get('best', 0);
    ctx.store.set('best', best + 1);

    // Colours for canvas/WebGL: read tokens, never hard-code
    const accent = ctx.token('--accent');

    ctx.window.setTitle('Sleigh Sim: Level 2');

    // Environment snapshot: ctx.env.phone, ctx.env.touch, ctx.env.reducedMotion
    if (ctx.env.reducedMotion) { /* calm the motion down */ }
  }
});
```

- Shared state keys and events live in `core/contract.js`. Anything undeclared logs a `[NOEL]` error and fails `npm run check`.
- Never use raw `addEventListener` on `window`/`document`, `requestAnimationFrame` loops, or timers outside `ctx`: they leak when the app closes, and the check catches it.
- Never touch another app's DOM, globals, or storage, or the desk chrome.
- **Phones:** `mobile: false` (laptop-only) is the default — phones show a "best on a laptop" card. Only set `mobile: true` if it's genuinely effortless with touch (no squeezed desktop UI), and never make the laptop version worse to fit a phone.
- Direct deep link: `index.html#app=<id>` (or `index.html?desk=3d#app=<id>`).

## Hard rules (what `npm run check` and judges care about)

- **Runs from a double-clicked `index.html` (`file://`):** no `import`/`export`, no `fetch`/XHR, no CDNs, no network calls, no web fonts from the internet. Data lives in `.js` files; libraries go in `vendor/` as classic/UMD builds; Workers/AudioWorklets/WASM use inline Blob URLs.
- **CSS rules:** `core/tokens.css` is the default starting point. You can define your own palette **once, at the top of `app.css`, as custom properties on `.app-<id>`** — the only place raw colours (`#hex`, `rgb()`, `hsl()`...) are allowed. Everything else uses CSS variables (or `ctx.token('--name')` in canvas/WebGL). Scope every selector under `.app-<id>`.
- **The vibe & floor:** Every app should look like the inside of its Object and feel award-worthy on its own. Something moves and invites a click in the first 5 seconds. 60fps on an old laptop. No emoji in the UI (use inline SVG), no purple-gradient slop, and let core own the pick-up / put-down chrome.

## Optional inspiration & skills

Use these whenever they help elevate the craft — zero pressure:

- **Curated libraries & taste guide:** [resources/README.md](resources/README.md) and [resources/design-for-humans.md](resources/design-for-humans.md) (if the human picks elements they love, port them cleanly to vanilla HTML/CSS/JS).
- **Optional design skills:**
  - `frontend-design` ([anthropics/skills](https://github.com/anthropics/skills) → `skills/frontend-design`) for distinctive looks
  - `emil-design-eng` ([emilkowalski/skills](https://github.com/emilkowalski/skills) → `skills/emil-design-eng`) for motion and UI polish
  - `game-feel` ([gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) → `skills/disciplines/game-feel`) for tactile weight and game juice

## Commands

### When to run the check

The check opens a hidden browser and is heavy on the computer, so only run what your change needs:

| You changed | Run |
| --- | --- |
| Words, prices, pictures or docs only (e.g. an app's `copy.js`, `img/`, `*.md`) | Nothing. Just look at it in the browser |
| Your app's code (`app.js`, `app.css`, helper `.js` files) or its manifest line | `npm run check -- --app <id>` (light: just your App, full screen on the 3D desk) |
| `core/**`, `tools/**`, `index.html`, `vendor/**` | `npm run check` (the full run, including the desk itself) |

An app can't break the 3D desk, so the app check never tests the desk's own scenery.

```sh
npm install                       # once (installs Playwright for the check)
npx playwright install chromium   # once, if the browser is missing
npm run check                     # whole OS (only after core/tools changes)
npm run check -- --app <id>       # just your app (only after code changes)
npm run pack                      # builds dist/, the folder that gets submitted and deployed
```
