# Santa's Workplace — Constitution

> **Heads-up (2026-12-07): Wonderville Foyer Pivot is in effect.** Read [docs/foyer-pivot.md](docs/foyer-pivot.md).
> There is **no** whole-school stage presentation at Wonderville — winning sites run on **school Chromebooks in the
> Kay Meek Centre foyer** (plus our own laptop + mice). **Single-player walk-up on a Chromebook (~1366×648, zero
> lag spikes)** is now the primary experience; live phone/crowd stage code is reserved for the **in-class demo**.
>
> **3D desk note:** Read [docs/desk-concept.md](docs/desk-concept.md).
> Interim rule: **Apps go ahead, but must work full screen at any size** (no reliance on the window frame or the
> manifest `size`). **Toys and Gadgets can be pitched, not built.** The **App design rules** in that doc are in effect now.

The law of this repo. Every human and every agent works under it. Distilled from the
2026-12-04 meta-brainstorm (Daniel keeps the transcript locally in `docs/reference/`, which is not published)
and the grilling session that followed. Only Daniel amends it.

> Working name: **Santa's Workplace**. Public name: TBD.

---

## 1. The mission

- **Event:** 9th-grade CS Christmas web competition (sole judge: Mr. E). **Top 4 websites** (2 non-AI, **2 AI**)
  are showcased at **Wonderville** (last Thursday before Christmas, Kay Meek Centre).
- **Venue reality (amended 2026-12-07):** **No Wonderville stage presentation.** The 4 winners run on **school
  Chromebooks on a table in the Kay Meek foyer** (Daniel is adding his own laptop + mice for multi-laptop traffic,
  using a phone hotspot when available with offline as fallback). Live phone/crowd demos are reserved for our
  **in-class CS presentation**. See [docs/foyer-pivot.md](docs/foyer-pivot.md).
- **Submission:** Tuesday **2026-12-08**. Delivered as a plain offline folder of HTML/CSS/JS run straight from
  disk (`file://`) on Mr. E's laptop.
- **Competition:** intro HTML/CSS (flexbox + 2024 free-ChatGPT prompt demos).
- **Product:** a virtual **Santa's computer**: a desk full of apps under the northern lights. Every app
  must shine **single-player on a school Chromebook** on its own, and connect together into one living world.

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
| **Daniel** (repo owner) | Owns the core, the overall cohesion, and merges. Reviews PRs, does final polish passes, and coordinates the vision. |
| **Jeremy** | Builds apps and heavy 3D work (largest AI capacity). |
| **Gretsky** | Builds apps. |
| **Kherion** | Builds apps. |

The team is four friends sitting in the same Google Meet, so the rules favour **trust, vibes, and speed** over
bureaucracy: the safety net is `npm run check`, the live PR preview link, and a quick review — not a wall of
permissions or paperwork.

**High bar, low friction.** A PR merges when it feels genuinely great and passes the check. Daniel either leaves
quick feedback (or talks it through in the Meet) or hops on the branch to finish a polish pass.

## 4. How the work flows (vibes + good habits)

No mandatory GitHub issues, `stage:*` labels, or separate Slot PRs. Talk through the idea in the Meet, make sure
the 5-second wow is clear, and start building. Issues and Superpowers specs/plans are **optional tools** — use
them for big handoffs or complex multi-part builds whenever they help, skip them whenever they just slow you down.

### The habits that keep us fast

- **Align before prompting.** Know what the cool moment is before burning tokens.
- **`main` is the shared source of truth.** Branch off up-to-date `main` (`app/<id>`), add your slot line to
  `core/manifest.js` (plus any add-only `core/contract.js` keys or `vendor/` libs) in the **same PR**, and build
  inside `apps/<id>/`.
- **Nothing is forbidden; communicate when stepping outside your folder.** Teammates can edit anything in the repo
  if it makes the project better — just keep `core/contract.js` **add-only** (renaming breaks merged apps), mention
  out-of-folder edits in your PR description, and give a quick heads-up in the Meet before touching someone else's
  app or the desk look.
- **Verify with your own eyes.** Double-click `index.html` (`file://`) and try `?desk=3d`. Run the check only
  when it can catch something: `npm run check -- --app <id>` after app code changes, the full `npm run check` after
  core/tools changes, nothing for words, pictures or docs. Everything lands via PR + live preview + review.
- **Pass heavy execution via Compute Handoff.** Don't sit idle waiting for rate limits to reset or fight a
  weaker model's bad taste. Brainstorm the vibe & 5-second wow, tell your agent to package a **Compute
  Handoff** with intent and taste *only* — zero technical babysitting (see [AGENTS.md](AGENTS.md)) — and let
  Jeremy's frontier model own the heavy reasoning, architecture, and craft.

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
- **Changes to the contract are add-only:** never rename or reshape something an app already uses.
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
- **Phone support is laptop-first by default (`mobile: false`):** only flip `mobile: true` if the app is
  genuinely effortless with touch (simple tap/drag/pinch, no cramped toolbars or heavy typing).
  Otherwise phones get a polished "best on a laptop" card. No squeezed layouts.
- **Deep links:** `index.html#app=<id>` opens an app directly, so a link or QR code can drop someone
  straight into one app.
- **Audience phones are reserved for the in-class demo** (see §9): in the Wonderville foyer, visitors walk up
  directly to Chromebooks/laptops solo (no phone scan required), while optional hotspot sync ties our foyer laptops
  together asynchronously. Afterward, the hosted link lets students explore and sign back in at home.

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

## 9. Foyer Kiosk & In-Class Stage (amended 2026-12-07)

Wonderville is **foyer Chromebooks** (no main-stage presentation); live phone interactivity is reserved for the
**in-class CS demo**.

- **Single-player first (foyer + offline):** Every app must be genuinely fun for one stranger walking up alone with
  no presenter. Offline mode (`file://`) stays 100% network-free and simply disables cross-laptop syncing.
- **Optional foyer kiosk mode (`?kiosk=1`):** Friendly idle "Still here?" prompt + clean auto sign-out back to the
  glowing desk so abandoned laptops stay magnetic without ever interrupting offline grading.
- **Optional hotspot sync & live AI moderation flex:** When online in the foyer, laptops share live human wishes
  (with explicit AI moderation + live AI Shield stats) and the All-Day Wolf of Wonderville leaderboard.
- **In-class phone crowd mode (`stage-live`):** Keep declared `stage:*` hooks in `core/contract.js` intact so the
  site can accept phone controller signals during the classroom presentation; phone UI work happens separately.

## 10. Resolved & open questions

- **Resolved (2026-12-07):**
  - *Judging:* Offline folder opened directly on Mr. E's laptop (`file://`).
  - *AI policy:* Explicitly allowed — 4 winners total (**2 non-AI, 2 AI**).
  - *Wonderville format:* **4 school Chromebooks in the Kay Meek Centre foyer** (no stage presentation; last
    Thursday before Christmas). See [docs/foyer-pivot.md](docs/foyer-pivot.md).
- **Still open:**
  - Public name of the product.
  - Exact date of the in-class showcase & whether post-submission Wonderville polish is officially allowed (assumed
    yes for the foyer laptops we help set up).
