# Santa's Workplace — Constitution

> **Heads-up: the desk is being rebuilt as a 3D scene (not built yet).** Read [docs/desk-concept.md](docs/desk-concept.md).
> Interim rule: **Apps go ahead, but must work full screen at any size** (no reliance on the window frame or the
> manifest `size`). **Toys and Gadgets can be pitched, not built.** This notice is temporary. The **App design rules** in that doc are in effect now.

The law of this repo. Every human and every agent works under it. Distilled from the
2026-12-04 meta-brainstorm (Daniel keeps the transcript locally in `docs/reference/`, which is not published)
and the grilling session that followed. Only Daniel amends it.

> Working name: **Santa's Workplace**. Public name: TBD.

---

## 1. The mission

- **Event:** school Christmas web competition. Judged first; the **top 8 present live in front of
  the whole school**.
- **Submission:** Tuesday **2026-12-08** (exact time TBD). The team is locked in for the weekend.
- **Deliverable:** a plain folder of HTML/CSS/JS.
- **Competition:** ~11 weeks of intro HTML/CSS. Almost nobody else uses JavaScript.
- **Product:** a virtual **Santa's computer**: a desk full of apps under the northern lights. Every app
  should be good enough to win on its own, and the apps are connected to each other.

## 2. First principles

1. **Code is free.** Frontier agents execute whatever is specced: setup, `git`/`gh`, refactors,
   browser testing. Never plan around "is this hard to code".
2. **The real bottlenecks** are the only things worth engineering for:
   - **Taste:** restraint, anti-slop, one cohesive product, not feature soup.
   - **The game of telephone:** intent lost between Daniel's head, an issue, and parallel agents.
   - **Cohesion and review speed:** Daniel is the single quality gate.
   - **Single points of failure:** any app can slip, so nothing load-bearing depends on one person's app.
3. **Award-worthy beats big.** Design and usability outweigh raw novelty. One polished app beats
   three loud ones. Kill generic AI Christmas slop on sight (purple gradients, emoji, clutter;
   red/green clichés are discouraged, see §6).
4. **Win the first five seconds.** On load, something moves, reacts, and invites a click. No walls of
   text, no "click to enter" splash.
5. **Your review attention sets the pace, not hours.** The clock is Daniel's review bandwidth and the team's
   rate limits, not lines of code.

## 3. People and roles

| Who | Role |
| --- | --- |
| **Daniel** (repo owner) | Owns the core, the look, and the roster. **Sole reviewer.** Writes the **brief** for every app, approves or returns every spec, does the final design pass and merges. Works on the desk whenever the review queue is empty. |
| **Jeramy** | Builds apps. Has the most AI capacity, so gets the heaviest apps (3D, simulations, games). |
| **Gretsky** | Builds apps. |
| **Kherion** | Builds apps. Starts with self-contained apps that nothing else depends on. |

The team is four people who know each other, so the rules favour trust and speed over bureaucracy: the
safety net is the check, the preview link, and Daniel's review, not a wall of permissions.
Everyone can pitch ideas and write specs (see [CONTRIBUTING.md](CONTRIBUTING.md)).

**Reject or hijack.** A pull request merges at 100% or not at all. Daniel either leaves a
precise review comment (the author's agent reads it with `gh` and fixes it) or checks out the branch and
finishes it personally. Nothing below the bar lands on `main`.

## 4. How the work flows (hub and spoke)

### The life of an app: five stages

One GitHub issue per app, from pitch to merge. Its **stage label** says where it is.

| # | Stage | Who | What happens | Label |
| --- | --- | --- | --- | --- |
| 1 | **Idea** | teammate | Files an *App idea*: 3-5 paragraphs, no code. | `stage:idea` |
| 2 | **Brief** | Daniel | Writes the **brief** as a comment: direction, the wow, look and feel, connections, scope. Not a spec. [Template](docs/templates/brief.md). | `stage:brief` |
| 3 | **Spec** | teammate | Writes the **spec** as a comment, with their agent, from the brief. Daniel approves it or sends it back. [Template](docs/templates/spec.md). | `stage:spec` → `stage:approved` / `stage:changes` |
| 4 | **Build** | teammate | A **slot PR** (manifest line, any contract additions, vendor libs), then the **app PR** on `app/<id>`. | `stage:building` |
| 5 | **Final pass** | Daniel | Design sync and polish, possibly taking the branch over, then merge. | `stage:final-pass` |

Specs are written with `superpowers:brainstorming`, and before building the agent writes a private superpowers plan (`superpowers:writing-plans`); superpowers is required. Nothing is built before its spec is approved. If a spec keeps bouncing, Daniel may rewrite it.

### Rules of the flow

- **`main` is the shared source of truth.** Agents never coordinate across unmerged branches. They only ever
  "talk" through what is already merged on `main`.
- **No human paraphrasing.** A teammate's agent reads the issue (`gh issue view N --comments`) and the
  code on `main` itself. Humans only point it at the issue.
- **Apps live in `apps/<id>/`**, one branch per app (`app/<id>`).
- **Nothing is forbidden. Some things are discouraged.** Teammates may edit **anything** in the repo,
  including the core, tokens, contract, `.github/`, this constitution and other people's apps, if they
  decide it is worth it. Their agents should **prefer the default path** and **say so in the PR description
  when they step outside it**:
  - stay inside `apps/<id>/`;
  - add their own slot line to `core/manifest.js` in a small slot PR once the spec is approved;
  - keep contract changes **add-only** (renaming or reshaping breaks merged apps);
  - add libraries to `vendor/<name>/` as classic or UMD builds, license kept;
  - put core or tooling fixes in a **separate `core/<topic>` PR** that does one thing, never bundled with an app;
  - leave the look (`core/tokens.css`, the desk chrome and its feel), `constitution.md`, `AGENTS.md` and
    `.github/**` to Daniel, and ask first when in doubt.
- **The safety net never moves.** Everything lands through a pull request that passes `npm run check` and is
  approved by Daniel, who may ask for an out-of-bounds change to be reworked, split, or dropped.

## 5. Technical law

### 5.1 Runs from a double-click

The judges might open `index.html` straight from a folder (`file://`). It must work that way **and** on a
hosted URL.

- **No build step.** Classic `<script>` tags only: no ES modules, no `import`/`export`.
- **No `fetch`/XHR** of local files. Data lives in `.js` files.
- **No network at runtime.** No CDNs, no web fonts from Google, no remote images. Libraries are
  saved into `vendor/` as classic or UMD builds (bundled once if upstream only ships modules).
- **Workers, AudioWorklets, WASM** are created from inline source or bytes (Blob URLs), never from a
  separate file.
- **Images used as WebGL textures or drawn on a canvas you export** must be generated in code or embedded
  as data URIs.
- **The one exception:** the stage QR system (see §9) may reach its own hosted server when online and
  must degrade silently when offline.

### 5.2 The contract (how apps talk)

- `core/contract.js` declares **every** shared state key and **every** event. Each state key has
  exactly **one owner**.
- Apps read state, watch state, set **only the keys they own**, emit and listen to declared events,
  all through the `ctx` handed to `mount()`. Anything undeclared logs a `[NOEL]` error and fails
  `npm run check`.
- **Only Daniel edits the contract**, and **changes only ever add things**: never rename or reshape something an
  app already uses.
- Apps never touch other apps' DOM, globals, or storage.

### 5.3 The app shape

- An app is `apps/<id>/app.js` + `apps/<id>/app.css`, registered with
  `NOEL.registerApp({ id, mount(root, ctx) })`.
- Every resource (listeners, timers, animation frames, observers) goes through `ctx` so closing the
  window cleans up everything. `npm run check` verifies nothing is left behind.
- The API reference and a full example are in [AGENTS.md](AGENTS.md).

## 6. The look

- **Direction: northern lights, for the desk.** The desk's own colour scheme and style are not chosen yet (final
  style pass, Daniel), and apps never depend on them; this direction describes the desk, not the apps. A vast polar night with soft, desaturated aurora curtains, near-black
  glass, clean white type, a faint drafting grid, and light print grain. **Awe first**, then a quiet
  nostalgic warmth (lamplight `--gold`, a serif wordmark, contour-band ridges). It must feel
  genuinely awe-inspiring, **never like a SaaS template**.
- **References** (pick selectively, never all at once): a dark aurora product hero (soft teal curtains,
  restrained glass panels), and print gradients: *Harbor dawn*, *Fuji morning* (contour bands),
  *Tottori dunes* (mezzotint grain), the last three available as `--gradient-*` tokens.
- **The desk is a first pass.** Daniel develops it over time; apps never depend on its internals.
- **The core owns all chrome and the shared moments:** the desk, launchers, toasts, the pick-up transition and
  the put-down control. Apps paint **only inside their root** and never draw their own.
- **Every app looks different from every other app.** Its look comes from its Object: an app looks like the
  inside of the thing you picked up.
- **Colours.** The role-named variables in `core/tokens.css` (`--surface`, `--ink`, `--accent`,
  `--font-display`, ...) are the default starting point. An app may define **its own palette once, at the top of
  its `app.css`, as custom properties on the `.app-<id>` rule**. That is the **only** place raw colour values
  (`#hex`, `rgb()`, `hsl()`...) are allowed (checked); everything else uses variables.
- Canvas and WebGL apps read colours at runtime with `ctx.token('--name')` (it reads the app root, which
  carries `.app-<id>`, so it sees your palette).
- **Discouraged, not banned:** the generic SaaS/dashboard look (cards and badges) and red/green Christmas
  clichés. It is the builder's call; say why in the PR.
- **The floor (still required):** no emoji in the UI (use inline SVG); no purple-gradient slop; something moves
  and invites a click in the first five seconds; 60fps on an old laptop.
- **21st.dev components** are ported to zero-dependency vanilla HTML/CSS/JS, wired to the style variables, and
  kept in `core/ui/` (owned by Daniel, reusable by everyone).
- All CSS in an app is scoped under `.app-<id>` (checked).

## 7. Phones and the audience

- **The laptop is the real experience. Never weaken it for phones.**
- On a phone the desk becomes the **pocket version**: the same sky, a scrollable dock, and every app as a
  full-screen sheet. A one-time notice says it's built for big screens.
- **Phone support is laptop-first by default (`mobile: false`):** `mobile: true` is rare, opt-in, and
  requires Daniel's explicit sign-off in the Brief plus a real phone/touch layout in the Spec. Only ask for it
  if the app is genuinely effortless with touch (simple tap/drag/pinch, no cramped toolbars or heavy typing).
  Otherwise phones get a polished "best on a laptop" card. No squeezed layouts.
- **Deep links:** `index.html#app=<id>` opens an app directly, so a link or QR code can drop someone
  straight into one app.
- **Audience phones are controllers, not viewers** (see §9): during the assembly they act on the big
  screen; afterward the public site and repo let students explore on their own laptops.

## 8. Quality gates

- **`npm run check`** loads the real `index.html` over `file://` in headless Chromium at laptop and
  projector sizes, opens every app, and fails on: console errors, uncaught exceptions, `[NOEL]`
  contract violations, any network request, page overflow, cleanup leaks, raw colours outside an app's palette
  block, unscoped selectors in app CSS, `import`/`export`/`fetch` anywhere. It saves screenshots to `.check/`.
- **`main` is protected:** changes arrive only through pull requests, need Daniel's approval, and `check` must pass.
- **Every pull request gets a live preview** (`/pr-preview/pr-N/` on GitHub Pages), so a review takes
  ten seconds on a phone.
- **Feature freeze:** before submission Daniel calls a freeze. After it, only fixes, polish, and testing on a slow
  laptop by double-clicking. Anything not merged is dropped from the submission.

## 9. The stage (top 8)

Built last. It only matters once the project is in the top 8.

- **QR audience participation:** a static QR image in the folder points at a hosted controller page;
  the OS connects to the realtime server when online.
- **Fake-crowd fallback:** a hidden hotkey simulates the crowd if the auditorium Wi-Fi dies. No one
  can tell.
- **Choreographed demo:** zero dead air, readable from the back row.

## 10. Open questions

- Public name of the product.
- How judges actually open it (assume double-click until told otherwise).
- When the top-8 presentation happens, and whether stage features must be in the submitted folder.
- Any rubric checklist items (nav, form, about section...) to cover quietly.
- Whether audience participation, libraries and AI tools are allowed. Questions drafted in
  [docs/judges-email.md](docs/judges-email.md).
