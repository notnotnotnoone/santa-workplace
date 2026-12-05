# AGENTS.md

You are working in **Santa's Workplace**: a virtual Santa's computer (a desk full of apps under the northern
lights), built as a plain HTML/CSS/JS folder for a school competition. **Read [constitution.md](constitution.md)
before anything else.** It is the law; this file is the operating manual. Humans new to GitHub: read
[CONTRIBUTING.md](CONTRIBUTING.md).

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
2. **Plan** (Daniel): a plan comment on the issue. It is direction, not a spec.
3. **Spec** (you + your agent): read the plan, write the spec as a comment using
   [docs/templates/spec.md](docs/templates/spec.md), label `stage:spec`, and wait. Daniel approves
   (`stage:approved`) or sends it back (`stage:changes`; read the comments and revise).
4. **Build**: only after `stage:approved`.
5. **Final pass** (Daniel): design sync, polish, merge.

## Building an approved app

1. `gh issue view <N> --comments`: the issue, the plan and the approved spec are your brief.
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
    ctx.cleanup(() => { /* anything else, e.g. close an AudioContext */ });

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
- **Phones:** your app only runs on a phone if its slot says `mobile: true`; otherwise phones show a
  "best on a laptop" card. If yours is mobile, it opens as a full-screen sheet: design for touch
  (`ctx.env.touch`), and never make the laptop version worse to fit the phone.
- Your app is reachable directly at `index.html#app=<id>`.

## Hard rules (from the constitution)

- **Must run from a double-clicked `index.html`:** no `import`/`export`, no `fetch`/XHR, no CDNs, no
  network, no web fonts from the internet. Libraries go in `vendor/` (ask Daniel). Data lives in `.js` files.
  Workers, AudioWorklets and WASM come from inline source via Blob URLs.
- **Style:** use only the variables in `core/tokens.css`. No raw colours (`#hex`, `rgb()`, `hsl()`...) in
  app CSS. Every selector starts with `.app-<id>`. No emoji in the UI; use inline SVG.
- **The look:** northern lights, a vast polar night, awe first, quiet nostalgic warmth (lamplight `--gold`).
  Not a SaaS dashboard: no generic cards-and-badges layout, no purple gradients, no red/green Christmas
  clichés.
- **Quality bar:** it would win the competition on its own. Something moves and invites a click within
  the first five seconds. 60fps on an old laptop.
- **Resources & handpicked elements (soft rule):** see [resources/README.md](resources/README.md) for curated component
  libraries, stored elements, and skill packs (`superpowers` is recommended for consistent specs and
  plans in issues) and [resources/design-for-humans.md](resources/design-for-humans.md) for the full
  design/taste guide. Aim for **roughly ~10% of each app** to come from high-quality component
  libraries (including subtle craft details like hover states, transitions, borders, and text reveals,
  not loud clutter), ported to zero-dependency vanilla HTML/CSS/JS using `core/tokens.css`, with
  **exact placement** for each element. **The human handpicks the elements, never the agent**—do not
  pick or invent library elements on the human's behalf. This is a soft rule, not a hard quota: if a
  human skips picking elements or brings barely any, get mildly annoyed (dry, lightly exasperated, still
  helpful), point them to `resources/design-for-humans.md` and `resources/README.md` to browse and
  pick their own—**and let it go if they give a good enough excuse** (for example, a pure 3D/canvas
  experience or deliberate minimalist restraint).

## Commands

```sh
npm install                       # once (installs Playwright for the check)
npx playwright install chromium   # once, if the browser is missing
npm run check                     # whole OS
npm run check -- --app <id>       # just your app
npm run pack                      # builds dist/, the folder that gets submitted and deployed
```
