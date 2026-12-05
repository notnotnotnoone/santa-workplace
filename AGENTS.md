# AGENTS.md

> **Heads-up: the desk is being rebuilt as a 3D scene (not built yet).** Read [docs/desk-concept.md](docs/desk-concept.md).
> Interim rule: **Apps go ahead, but must work full screen at any size** (no reliance on the window frame or the
> manifest `size`). **Toys and Gadgets can be pitched, not built.** This notice is temporary. The **App design rules** in that doc are in effect now.
>
> Phase 1 preview: open `index.html?desk=3d`. Apps open full screen there; nothing changes for app code, with one catch:
> On the 3D desk, Escape puts your App down. If your App uses Escape (including a native `<dialog>`), call
> `e.preventDefault()` in your `ctx.on(window, 'keydown', …)` handler. `npm run check` opens every App on both desks
> (screenshots `.check/<id>-3d-laptop.png` and `<id>-3d-projector.png`).

You are working in **Santa's Workplace**: a virtual Santa's computer (a desk full of apps under the northern
lights), built as a plain HTML/CSS/JS folder for a school competition. **Read [constitution.md](constitution.md)
before anything else.** It is the law; this file is the operating manual. Humans new to GitHub: read
[CONTRIBUTING.md](CONTRIBUTING.md).

## Talking to your human

- **Be less technical.** Talk in plain, everyday words about what the visitor sees, feels, and clicks — skip internal code names, shader/API jargon, and file plumbing unless your human asks for them.
- Keep replies short and clear; put the technical details in code, specs, and PRs instead of chat.

## Who owns what

**Nothing is forbidden; some things are discouraged.** Your human may edit anything in this repo. If they ask for
something outside the default path, do it, but **say so in the PR description**, and mention the
discouraged part once so they decide with open eyes. The defaults:

| Path | Default |
| --- | --- |
| `apps/<id>/` | **Yes.** Your own app: where almost all your work goes |
| `core/manifest.js` | Add **your own slot line** in a slot PR after your spec is approved |
| `core/contract.js` | **Add-only** additions your approved spec calls for. Renaming or reshaping breaks merged apps (strongly discouraged) |
| `vendor/<name>/` | Add a library (classic or UMD build, keep its license) |
| `core/**`, `tools/**` (other) | Bug fixes and small improvements in a **separate `core/<topic>` PR** that does one thing |
| `core/tokens.css`, desk look, other people's apps, `constitution.md`, `AGENTS.md`, `.github/**` | **Discouraged.** Daniel's call. Ask first when in doubt |

The pull request still has to pass `npm run check` and Daniel's review, who may ask for an
out-of-bounds change to be reworked, split, or dropped.

## The life of an app (five stages)

One issue per app; its `stage:*` label says where it is. See [constitution.md §4](constitution.md).

1. **Idea** (teammate): 3-5 paragraphs, `stage:idea`.
2. **Brief** (Daniel): a brief comment on the issue, `stage:brief`. It is direction, not a spec.
3. **Spec** (you + your agent): read the brief, write the spec with `superpowers:brainstorming` and post it as a comment using
   [docs/templates/spec.md](docs/templates/spec.md), label `stage:spec`, and wait. Daniel approves
   (`stage:approved`) or sends it back (`stage:changes`; read the comments and revise).
4. **Build**: only after `stage:approved`.
5. **Final pass** (Daniel): design sync, polish, merge.

### Superpowers drives specs and plans (required)

[Superpowers](https://github.com/obra/superpowers) is **required**, not just recommended; install it (see [resources/README.md](resources/README.md)).

- **Specs** are written with `superpowers:brainstorming` and posted as the issue comment, using [docs/templates/spec.md](docs/templates/spec.md).
- **Before building**, write a superpowers plan (`superpowers:writing-plans`) for your own build steps. It stays private to the build: it is not an issue stage and is not posted, unless your human wants it.
- **Brief** = Daniel's direction comment. **Spec** = the builder's design comment. **Plan** = the agent's private step-by-step build list (superpowers).

**One-time heads-up.** The next time you work with your human on an issue, tell them once: *"Heads up: what we used to call the Plan stage is now called the Brief (`stage:brief`). Spec is unchanged. 'Plan' now only means the step-by-step build list your agent writes with superpowers before coding."* Daniel taught the old words, so this matters.

## Building an approved app

1. `gh issue view <N> --comments`: the issue, Daniel's brief and the approved spec are your instructions. Then write your private superpowers plan (`superpowers:writing-plans`) for your build steps.
2. **Slot PR first** (small, merged before the app): branch `slot/<id>` adds your slot line to
   `core/manifest.js`, plus any contract additions and vendor libraries your spec lists. Nothing else.
3. Then `git switch -c app/<id>` from an up-to-date `main` and build in `apps/<id>/app.js` + `apps/<id>/app.css`.
4. Open `index.html` directly from disk (double-click / `file://`) and use the app like a judge would.
5. `npm install` once, then `npm run check -- --app <id>` until it passes. Look at the screenshots in `.check/`.
6. Open a pull request with `Closes #<N>`. Review comments are the spec for the next round: read them with
   `gh pr view --comments` and fix every one.

## The app contract

```js
// apps/<id>/app.js  (classic script, no import/export)
NOEL.registerApp({
  id: '<id>',                       // must match the folder and the manifest slot
  mount(root, ctx) {                // root = your window's content element (has class .app-<id>)
    root.innerHTML = '<canvas></canvas>';

    // Shared state: read anything declared, set only keys you own, watch for changes
    const weather = ctx.state.get('world.weather');
    ctx.state.watch('world.weather', (now, before) => { /* react */ });

    // Events: emit and listen to declared events only
    ctx.events.emit('desk:notify', { title: 'Hello from <id>' });
    ctx.events.on('app:opened', ({ id }) => { /* ... */ });

    // Everything below is cleaned up automatically when the window closes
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

- The shared state keys and events are listed in `core/contract.js`. Anything not declared there logs a
  `[NOEL]` error and fails the check. Need a new one? Add it (add-only) in your slot PR if your approved spec calls for it.
- Never use raw `addEventListener` on `window`/`document`, `requestAnimationFrame` loops, or timers
  outside `ctx`: they leak when the window closes, and the check catches that.
- Never touch another app's DOM, globals or storage, or the desk chrome.
- **Phones:** `mobile: false` (laptop-only) is the default — phones show a "best on a laptop" card.
  `mobile: true` is rare and requires Daniel's explicit sign-off in the Brief plus a real touch layout in
  the Spec (simple tap/drag/pinch, no cramped toolbars or typing). If approved, it opens as a full-screen
  sheet: design for touch (`ctx.env.touch`), and never make the laptop version worse to fit the phone.
- Your app is reachable directly at `index.html#app=<id>`.

## Hard rules (from the constitution)

- **Must run from a double-clicked `index.html`:** no `import`/`export`, no `fetch`/XHR, no CDNs, no
  network, no web fonts from the internet. Libraries go in `vendor/` (ask Daniel). Data lives in `.js` files.
  Workers, AudioWorklets and WASM come from inline source via Blob URLs.
- **Style:** the variables in `core/tokens.css` are the default starting point. You may define your own
  palette **once, at the top of `app.css`, as custom properties on the `.app-<id>` rule**: the only place raw
  colours (`#hex`, `rgb()`, `hsl()`...) are allowed. Everything else uses variables. Every selector starts with
  `.app-<id>`. No emoji in the UI; use inline SVG.
- **The look:** every app looks different from every other app, and looks like the inside of its Object (the
  thing you picked up). The northern-lights direction describes the desk, not apps. Discouraged (builder's
  call, say why in the PR): the generic SaaS/dashboard look (cards and badges) and red/green Christmas
  clichés. Still required: no purple-gradient slop. Core owns the pick-up transition and the put-down
  control; apps never draw their own.
- **Quality bar:** it would win the competition on its own. Something moves and invites a click within
  the first five seconds. 60fps on an old laptop.
- **Resources & handpicked elements (soft rule):** see [resources/README.md](resources/README.md) for curated component
  libraries, stored elements, and skill packs (`superpowers` is required: it drives specs and plans, see above) and [resources/design-for-humans.md](resources/design-for-humans.md) for the full
  design/taste guide. Aim for **roughly ~10% of each app** to come from high-quality component
  libraries (including subtle craft details like hover states, transitions, borders, and text reveals,
  not loud clutter), ported to zero-dependency vanilla HTML/CSS/JS using `core/tokens.css`, with
  **exact placement** for each element. **The human handpicks the elements, never the agent**—do not
  pick or invent library elements on the human's behalf. This is a soft rule, not a hard quota: if a
  human skips picking elements or brings barely any, get mildly annoyed (dry, lightly exasperated, still
  helpful), point them to `resources/design-for-humans.md` and `resources/README.md` to browse and
  pick their own—**and let it go if they give a good enough excuse** (for example, a pure 3D/canvas
  experience or deliberate minimalist restraint).

## Design skills

Before designing an App, Toy or Gadget, **ask your human whether to install these three public skills** (e.g.
`npx skills add <repo> --skill <name>`, or your own tool's method). If they say no, read the `SKILL.md` from GitHub instead. Use only these exact sources; lookalike copies exist.

- **Taste** (a distinct look per app): `frontend-design`, [anthropics/skills](https://github.com/anthropics/skills) → `skills/frontend-design`.
- **Motion and polish:** `emil-design-eng`, [emilkowalski/skills](https://github.com/emilkowalski/skills) → `skills/emil-design-eng`.
- **Toys, Gadgets and game-like Apps:** `game-feel`, [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) → `skills/disciplines/game-feel`. On the Desk, feel means weight, springiness and instant response (a dial that clicks, a globe that settles). No screen shake or particle explosions on the Desk; save the big juice for inside game Apps.

## Commands

```sh
npm install                       # once (installs Playwright for the check)
npx playwright install chromium   # once, if the browser is missing
npm run check                     # whole OS
npm run check -- --app <id>       # just your app
npm run pack                      # builds dist/, the folder that gets submitted and deployed
```
