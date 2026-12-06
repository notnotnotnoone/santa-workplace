# The 3D Desk: design

**Status:** draft for Daniel's approval · **Date:** 2026-12-04 · **Submission:** Tuesday 2026-12-08
**Words:** [CONTEXT.md](../../../CONTEXT.md) is the glossary; this doc uses its terms exactly.
**Why each decision was made, and what was rejected:**
[2026-12-04-3d-desk-brainstorm-notes.md](2026-12-04-3d-desk-brainstorm-notes.md).

## 1. What we're building

The home screen becomes a **3D scene of Santa's desk**, seen from Santa's chair at eye height. The aurora
night is seen through a framed window in the back wall. The things on the desk are the apps: click one and Santa
lifts it. This replaces today's 2D desk (aurora wallpaper, top bar, dock, Ctrl+K palette, floating windows).

Goal: win the first five seconds (constitution §2.4). Awe first, then quiet nostalgic warmth.

## 2. Hard constraints

- Runs from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no
  `fetch`/XHR, no CDN, no network. Libraries live in `vendor/` as classic builds with their licences.
- Every model is either built in code or exported from Blender and **embedded in a `.js` file**. No separate
  model, texture, font or audio files are loaded at runtime.
- 60fps on an old school laptop, and readable on a projector.
- Apps keep talking to the core only through `ctx`. App code written today keeps working (§10).

## 3. The scene

### Seat (camera)
- First person, seated at eye height, looking down across the desk. Framing like a seated card-table game:
  the desk fills the lower two-thirds, the Sky rises behind it.
- On laptops the head follows the mouse (eased): a gentle sway across the middle 70% of the screen, ramping to
  about ±30° yaw and ±8° pitch at the edges so both ends of the desk can be seen. After Put down it holds centre
  until the pointer moves. Reduced motion keeps the head still and widens the view instead. No orbit, no walking.
- On phones: see §7.

### Sky
- A framed window in the back wall shows the aurora: wall visible around it, a windowsill along its bottom.
  Reuse today's shader (`core/aurora.js`), fitted to the window. Snow and shooting stars move into the Sky.
- Until phase 1.5 (the Outside, which brings in Jeramy's Polar Observatory North Pole), the 3D desk stamps a
  temporary "PLACEHOLDER" across it. From phase 1.5 the window shows the **Outside** (the whole North Pole seen from
  Santa's **Cabin**), not just the Sky; see [2026-12-05-desk-phase-1-5-outside-design.md](2026-12-05-desk-phase-1-5-outside-design.md).
- The window view follows `world.weather` (clear / snow / blizzard) as today.

### Blotter
- The desk surface is printed and hand-drawn (desk blotter or hand-drawn North Pole map).
- **Each Object has a handwritten label beside it**, faint pencil at rest, dark ink on hover or focus. They are larger and darker than first
  planned so they read on a 1366×768 laptop.
- Labels use an embedded open-licence handwritten font (e.g. Caveat), drawn onto canvas textures.

### Layout and Spots
- **8 App Spots**, smaller **Toy/Gadget Spots** between them, and **big side Spots** (`sideLeft`, `sideRight`)
  at the far ends of the desk that hold **static Decorations only** (placeholder: a Christmas tree and a stack of
  presents); roster Objects are never placed there. Sizes vary: a Toy can be as big as an App.
- Hand-placed and lived-in: uneven spacing, slight angles, clusters. **Never a grid.**
- Tall things at the back, low things at the front, so nothing hides another from the Seat.
- Zones from back to front: the Sky; a windowsill row (Decorations such as the clock, plus the barometer);
  the desk (side Spots, the lamp Decoration front-left, a Decoration front-right, Objects scattered with
  Decorations between them); the Seat.
- Spot positions live in one layout table in core, named by placeholder (`app1`…`app8`, `toy1`…,
  `sideLeft`, `sideRight`). Which Object sits where is decided later. Empty Spots are fine; the layout gets
  a quick redo before submission.
- **Lots of Decorations.** They may animate (steam, flicker) but never respond, which is how a visitor tells
  them apart from Objects.

### The old top bar, folded into the room
- **Weather chips → the barometer**, a core-owned **Gadget** that sets `world.weather`.
- **Clock → a Decoration** showing the visitor's real time.
- **Search (Ctrl/Cmd+K, `/`)** stays as an invisible keyboard shortcut: a quiet panel, type a name, Enter,
  and Santa picks up or Inspects that Object. A small hint is written on the Blotter.

## 4. Things on the desk

| Kind | Click does | Purpose | Who builds the model | Who builds the behaviour |
| --- | --- | --- | --- | --- |
| **App** | Pick up → full screen | One central feature, often audience participation | Daniel (from the teammate's description in the spec) | The teammate, as today's app |
| **Toy** | Inspect | Fiddle for fun, no lasting function | The builder (whole thing) | The builder |
| **Gadget** | Inspect | Does something real (barometer sets the weather, boombox plays carols) | The builder (whole thing) | The builder |
| **Decoration** | Nothing | Sets the scene; may animate | Daniel | Daniel |

- Every Object is exactly one kind. A Gadget is never connected to an App.
- **Unbuilt Objects:** a roster entry with no model or code yet shows a **plain dev placeholder box with its
  name**. Only the submission build (`npm run pack -- --submit`) refuses while any placeholder remains.
  Plain `npm run pack` (used by the deploy workflow and PR previews) still builds, so previews never break
  while a model is pending.
- **The Toy/Gadget API stays internal to core for now.** Before Tuesday only core builds Toys and Gadgets
  (the barometer, the boombox, the test Objects). If a teammate starts a Toy, the API gets documented,
  frozen as add-only and enforced by the check at that point.
- **The boombox** is built by core (Daniel's side) in phase 5.

## 5. Interaction

### Opening (first seconds)
1. **The lamp clicks on.** Black screen, warm light spills across the desk, the aurora fades up through the
   window. About 1.5 s. It also covers scene load and shader compile time.
2. **Roll call.** Each Object lifts a few millimetres in turn and its label inks in, left to right, about
   1 s. It teaches what's clickable.
- Any click or key skips both. `#app=<id>` deep links skip both. Reduced motion: one plain fade.
- Browsers block sound before the first interaction, so the opening is silent (§6).
- Something moves immediately. No "click to enter" splash.

### Hover (laptop)
- The Object lifts a few millimetres, its label inks from pencil to ink, the cursor changes.
- A playable part gives slightly (a dial turns a hair).
- Decorations never react.

### Keyboard
- **Tab** moves through Objects in layout order (the focused one behaves as hovered), **Enter** picks up or
  Inspects, **Escape** puts down. Search as in §3.

### Pick up (Apps)
- Phase 1: a plain fade into the App.
- Phase 4: the Object floats up into the lamplight, turns once, dips to black, the App fills the screen.
- Phase 7: **Santa's arm** (red sleeve, white fur cuff, leather mitten, no fingers) reaches in from the lower
  right and does the same lift and turn. Same motion as phase 4, with the arm added on top.
- Full animation on first pick-up, a quicker one afterwards. Any click or key skips it. Deep links skip it.
  Reduced motion: plain fade.
- **One App at a time.** The App is normal HTML filling the screen; the transition makes the illusion. A
  heavy 3D App may render its own matching model so the hand-off has no cut.
- **While an App is open, the desk stops drawing**, so the App gets the whole machine.

### Put down
- On every pick-up, a top-left label reads **"← Put down  Esc"** for about 3 s, then shrinks to a faint
  arrow that never fully disappears and brightens when the pointer comes near. On phones it stays fully
  visible.
- **Escape** and the **browser Back button** also put down.
- **Core owns this control.** Apps never draw their own.
- Putting an App down closes and stops it; the Object returns to its Spot (the arm withdraws in phase 7).
- `ctx.window.close()` means put down. `ctx.window.setTitle()` sets the browser tab title.

### Inspect (Toys and Gadgets)
- Santa lifts the Object close in front of the Seat, still 3D. The desk stays visible behind it, dimmed and
  blurred.
- **Drag the body** to turn it over, any way. It stays where you leave it (a flick coasts a moment, then friction
  stops it). Putting it down and picking it up again starts from its best angle. What you did to it (a needle, a
  knob) stays when it goes back on its Spot.
- **Click or drag a playable part** to work it. The builder marks which parts are playable.
- Put down the same way as an App (Escape, Back, the arrow).
- On the desk, "feel" means weight, springiness and instant response. No screen shake or particle
  explosions on the desk.

## 6. Sound

- **One core mixer.** New contract entry `ctx.audio`: the only way an App, Toy or Gadget makes sound. The
  check rejects code that creates its own `AudioContext`. `ctx.audio` and the ban land **in phase 0**, before
  any app writes audio code; the rest of this section is phase 5.
- After the first click or key, a soft **room tone** (wind, faint crackle) fades in.
- **Desk sounds** (lift, ink, put-down thump) are short, quiet, and never stack: a new one replaces the old.
  Generated in code with ZzFX.
- **The boombox Gadget is the only source of ambient music for the whole site.** One music source at a
  time. Music dips the room tone to about half. Music keeps playing quietly from the boombox's Spot after
  it's put down, until it's turned off.
- **Picking up an App** fades the desk's sound out over about 0.5 s and pauses it; putting the App down
  resumes it.
- **Phones are silent** until someone deliberately turns the boombox on. The stage controller page is
  silent. Only the projector laptop makes sound in the gym.

## 7. Phones

- **Sideways only.** Held upright, the phone shows a "turn your phone sideways" card with a small rotating
  phone drawing. **On Android the card has a tap to go full screen**, which hides the browser bar and locks
  the phone sideways. iPhone Safari allows neither, so iPhones keep a slim bar.
- **Exception:** the audience controller pages stay upright. They are a separate hosted page
  (constitution §9), not part of this site, so the desk doesn't need to route them.
- **Map view:** the camera looks down at about 75° from horizontal, so the whole desk fits a sideways phone.
- **Camera locked**, with a slow idle sway. No look-around.
- Labels are always fully inked (no hover on touch). Tap a Toy or Gadget to Inspect it. Tap an App to pick
  it up if its roster entry says `mobile: true`, otherwise show the "best on a laptop" card. Mobile Apps
  run sideways too.
- Browser hygiene: `100dvh`, `env(safe-area-inset-*)`, `touch-action` on the scene,
  `overscroll-behavior: none`, no double-tap zoom on the scene.
- Never make the laptop experience worse to suit phones.

## 8. Look and making Objects

### Look
- **Medium-poly** geometry. **Flat placeholder colours** (e.g. orange) until the style pass.
- **The style pass** (phase 3): about 90% Daniel's decisions; then Daniel, with his agent, builds every App's
  Object and its details. Five explored directions are kept in the notes for reference. None is chosen yet.
- All Objects use **shared materials** owned by core, so a restyle is one change in one place.

### Making Objects
- **Blender, headless and portable** (5.3.0, at `C:\projects\tools\blender\`), for Daniel's App Objects,
  Decorations and the arm:
  - agents write Blender Python scripts kept in the repo (`tools/models/<name>.py`), pinned to Blender 5.3;
  - Blender runs them with `-b --factory-startup` and exports `.glb`;
  - a small tool wraps each `.glb` into a `.js` file (`models/<name>.js` or similar) that registers it with
    core; the desk loads it with `GLTFLoader.parse`. The generated `.js` is committed, so nobody needs
    Blender to run the site;
  - shading is baked into **vertex colours, not textures**; bevels stay light;
  - at load, the desk **swaps in the shared materials**;
  - models are judged in screenshots of the real desk, never in Blender renders.
- **Toys and Gadgets** built by teammates are built in **Three.js code** with the shared materials. If a
  teammate builds one, they may use Blender too.

### App design rules (already merged, unchanged)
- Every App looks different from every other App, and looks like the inside of its Object.
- Colours: tokens by default; an App may define its own palette once on its `.app-<id>` rule.
- SaaS/dashboard looks and red/green clichés are discouraged, not banned.
- Floor: no emoji in the UI, no purple-gradient slop, something moves in the first five seconds, 60fps,
  selectors scoped under `.app-<id>`, core owns the shared moments.

## 9. Tech

- **Three.js (latest)**, bundled once with esbuild into a single classic `vendor/three/three.js` that defines
  `THREE` and includes the add-ons used (rounded boxes, `GLTFLoader`, post-processing for the Inspect blur,
  room lighting). esbuild becomes a dev dependency; it runs only when Three.js is updated.
- **GSAP 3.13+** classic build for the opening, roll call, pick-up and arm sequences. Skipping jumps a
  timeline to its end.
- **ZzFX** for desk sounds.
- **Performance:** the risks are shadows, the Inspect blur and the aurora at projector resolution, not model
  size. The automated check runs without a GPU, so it enforces **proxy budgets** (draw calls, triangles,
  render-target resolution) rather than frame time. Real 60fps is tested **by hand on a school laptop and the
  projector** before each phase merges.
- **Reduced motion:** the opening, roll call and pick-up become plain fades; head-follow and sway are off.
- **Projector:** a slightly brighter desk look, since projectors crush dark colours.
- **Deep links:** `#app=<id>` opens that App directly (skipping the opening and pick-up). Back returns to the
  desk once the visitor has interacted with the page; before any interaction Chrome may skip script-added
  entries and leave the site. Inspect deep links are not needed.

## 10. Core changes

- **`core/windows.js`** (floating windows) gives way to the full-screen App host and core's put-down control.
  Title bar, maximize, drag and cascade go away.
- **`core/desk.js`** (top bar, dock, palette, fx canvas) gives way to the 3D desk.
- **Manifest slot fields:** drop `size`; add `kind` (`app` / `toy` / `gadget`) and `spot` (a layout name).
  `id`, `title`, `owner`, `object`, `blurb`, `mobile` stay.
- **Contract (add-only):**
  - `ctx.audio`, the mixer output (§6);
  - a **Toy/Gadget API**: register a model with named parts, mark parts playable, part click/drag events,
    part animation, a frame loop that runs only while Inspected or visible, and a performance budget;
  - events for Inspect and put-down if Apps or Gadgets need them.
- **`tools/check.mjs`:** opens Objects through the new flow (pick up / Inspect); keeps the `file://`,
  network, leak, contract and overflow checks; adds the proxy performance budgets (§9) and the
  `AudioContext` ban.
- **`tools/pack.mjs`:** gains a `--submit` mode that refuses to build while any dev placeholder remains.
- **Docs:** the full rewrite of constitution / AGENTS / CONTRIBUTING happens after this design is approved.
  Until then they carry banners pointing to `docs/desk-concept.md`.

## 11. Phases

**Each phase works by itself**, and from phase 3 on, whatever phase is finished on Tuesday is what gets
submitted. Phases 1 and 2 alone are not good enough for judges (placeholder colours, placeholder boxes), so
today's desk remains the fallback until phase 3 is done.

| # | Phase | Done when |
| --- | --- | --- |
| 0 | **Groundwork** | `ctx.audio` plus the check's `AudioContext` ban; manifest fields `kind` and `spot` (the old desk ignores them); `npm run pack -- --submit`; Three.js and GSAP bundled into `vendor/`. Nothing visible changes. |
| 1 | **The desk stands** | 3D scene, Seat, Sky through the opening, Blotter labels, layout table, placeholder boxes from the manifest. Pick up opens any registered App full screen with a plain fade; Put down works; deep links. Behind `?desk=3d`. |
| 1.5 | **The Outside** | The window shows the Polar Observatory's North Pole from inside Santa's Cabin, in place of the PLACEHOLDER stamp; follows `world.weather`; degrades before the desk does; the observatory app is unchanged. Design: [phase 1.5 doc](2026-12-05-desk-phase-1-5-outside-design.md). Behind `?desk=3d`. |
| 2 | **The desk works** | Inspect plus the internal Toy/Gadget API; barometer sets the weather; clock; search; Tab/Enter/Escape; the four test Objects; the check opens Objects through the new flow. Phones get the laptop view scaled to fit. **Parity with today's desk.** |
| 3 | **Style pass** | The real look. Daniel's App Objects and Decorations built in Blender. From here on it's good enough to submit to judges. Can start as soon as phase 1 lands. |
| 4 | **Feel** | Hover lift and ink, the lamp opening, the roll call, float-and-turn pick-up, Inspect springs and blur. |
| 5 | **Sound** | Room tone, desk sounds, the boombox (on top of phase 0's `ctx.audio`). |
| 6 | **Phones** | Sideways card with the Android full-screen tap, 75° map view, idle sway, inked labels. |
| 7 | **The arm** | Santa's sleeve and mitten on the pick-up and put-down motion. |

- During phases 1–3 the 3D desk sits behind a flag (`index.html?desk=3d`) and today's desk stays the
  default. When phase 3 is done, the 3D desk becomes the default and the old desk code is deleted.
- Apps work on both desks during that window, because Apps only use `ctx`.
- **Parallel tracks.** Daniel's style pass (3) starts once phase 1 lands, alongside phase 2. Once phase 2 lands,
  phases 4–6 are built in parallel sessions (their own worktrees) on the placeholder shapes. Phase 7 waits for
  the real mitten model. Everything **merges in phase order**, so the style pass lands before feel, sound and
  phones; feel values may get a quick retune once real models arrive.

### Steps, checkpoints and models

**Checkpoints.** Inside each phase, the building agent **stops and calls Daniel over** at the moments where a
wrong direction would waste the rest of the phase: about four per phase (none in phase 0, two in phase 6),
never for mechanical work. At each checkpoint the agent shows screenshots of the real desk (or tells Daniel
exactly what to open and listen to) and asks one specific question, e.g. "Is this framing right before I
place Objects?". On "yes" it carries on; on "no" it adjusts before going further. The end of a phase is not a
checkpoint: it merges once the check passes.

**Models.** The more a step decides how things look or feel, the stronger the model. Four tiers:

| Tier | Use for | Claude Code (`/model`, `/effort`) | Antigravity (model, thinking level) |
| --- | --- | --- | --- |
| **A** | Looks and feel: framing, composition, materials, motion, models | Opus 5.5 · xhigh | Gemini 4 Neon · Extra (High where Extra isn't offered) |
| **B** | Visible but less taste-critical: UI controls, interaction flows, sound taste | Opus 5.5 · high | Gemini 4 Neon · High |
| **C** | Logic and plumbing: routing, APIs, check rules | Sonnet 5.5 · high | Gemini 4 Hydrogen · High |
| **D** | Mechanical: fields, flags, small config | Haiku 5.5 · medium | Gemini 4 Hydrogen · Low |

Antigravity's lineup changes often: run `agy models` to confirm what your plan offers. Paid Antigravity plans
also offer Claude Opus 5.5 as a partner model; use it for tier A if Neon's results look off.

**Main agent (orchestrator).** Each phase runs in **one session**. That session's main agent reads the plan,
hands each step to a fresh subagent on the step's model (superpowers:subagent-driven-development), has a fresh
reviewer check it, and talks to Daniel at checkpoints. The main agent does little building itself, but it judges
reviews and screenshots, so it needs taste wherever a phase has visual checkpoints.

| Phase | Claude Code main agent | Antigravity main agent |
| --- | --- | --- |
| 0 | Sonnet 5.5 · high | **Orchestrator** mode (default: Neon plans, Hydrogen executes) |
| 1–7 | Opus 5.5 · high | **Gemini 4 Neon · High, selected directly** (not Orchestrator); switch the model to each step's pick as you go |

Why not Antigravity's Orchestrator everywhere: it runs a fixed pairing (Neon plans, the faster Hydrogen executes)
and its thinking level can't be changed, so tier A steps would be built by Hydrogen. That's fine for phase 0's
plumbing, not for anything judged by how it looks. Orchestrator is Antigravity's built-in version of the same
main-agent-plus-workers pattern, so nothing else in this plan needs to change for it.

Each table lists the steps in order. **CP** marks a checkpoint at the end of that step.

**Phase 0: Groundwork** (no checkpoints; a short summary at the end)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 0.1 Bundle Three.js (plus add-ons) and GSAP into classic files in `vendor/` | | Sonnet 5.5 · high | Hydrogen · High |
| 0.2 `ctx.audio` and the check's `AudioContext` ban | | Sonnet 5.5 · high | Hydrogen · High |
| 0.3 Manifest fields `kind` and `spot`; `npm run pack -- --submit` | | Haiku 5.5 · medium | Hydrogen · Low |

**Phase 1: The desk stands** (4 checkpoints)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 1.1 Scene shell: renderer, Seat camera, head-follow, desk slab, the opening with the Sky behind it | CP: the empty scene from the Seat (framing, proportions, Sky) | Opus 5.5 · xhigh | Neon · Extra |
| 1.2 Placeholder lighting, the Blotter surface, the embedded font, labels | CP: Blotter and labels (legible from the Seat and on a projector?) | Opus 5.5 · xhigh | Neon · Extra |
| 1.3 Layout table, hand-placed Spots, placeholder boxes from the manifest | CP: the layout (lived-in, not a grid?) | Opus 5.5 · xhigh | Neon · Extra |
| 1.4 Picking, the full-screen App host with a plain fade, the Put down control | CP: a pick-up / put-down walkthrough | Opus 5.5 · high | Neon · High |
| 1.5 Deep links, the `?desk=3d` flag, both desks side by side, check passes | | Sonnet 5.5 · high | Hydrogen · High |

**Phase 2: The desk works** (4 checkpoints)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 2.1 Internal Toy/Gadget API; Inspect with the test Toy (lift, drag-to-turn, spring back, dim and blur) | CP: Inspect feel | Opus 5.5 · xhigh | Neon · Extra |
| 2.2 Test Gadget knob; the barometer driving `world.weather` | CP: the barometer (reads clearly, the Sky reacts) | Opus 5.5 · high | Neon · High |
| 2.3 Clock Decoration, search panel, Tab/Enter/Escape focus | CP: search panel and keyboard focus | Opus 5.5 · high | Neon · High |
| 2.4 Big Toy in a side Spot, test App, parity pass against today's desk | CP: parity walkthrough | Sonnet 5.5 · high | Hydrogen · High |
| 2.5 Check opens Objects through the new flow; proxy performance budgets | | Sonnet 5.5 · high | Hydrogen · High |

**Phase 3: Style pass** (4 checkpoints; Daniel decides, agents execute)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 3.1 Two or three quick style studies on the empty desk | CP: pick the direction | Opus 5.5 · xhigh | Neon · Extra |
| 3.2 Shared materials and lighting in the chosen style | CP: the whole desk in the new materials | Opus 5.5 · xhigh | Neon · Extra |
| 3.3 Blender pipeline (script → `.glb` → `.js`) and the first styled App Object | CP: first Object next to the placeholders | Opus 5.5 · xhigh | Neon · Extra |
| 3.4 The remaining App Objects and the Decorations | CP: the whole desk restyled | Opus 5.5 · xhigh | Neon · Extra |
| 3.5 Details pass (Blotter art, ink, wear, small Decorations) and the projector look | | Opus 5.5 · xhigh | Neon · Extra |

**Phase 4: Feel** (4 checkpoints)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 4.1 Hover lift, label ink, playable parts giving | CP: hover | Opus 5.5 · xhigh | Neon · Extra |
| 4.2 The lamp click-on opening | CP: the opening | Opus 5.5 · xhigh | Neon · Extra |
| 4.3 The roll call | CP: lamp plus roll call together (the first five seconds) | Opus 5.5 · xhigh | Neon · Extra |
| 4.4 Float-and-turn pick-up and its reverse | CP: pick-up and put-down motion | Opus 5.5 · xhigh | Neon · Extra |
| 4.5 Inspect spring and blur polish; reduced-motion versions | | Opus 5.5 · high | Neon · High |

**Phase 5: Sound** (4 checkpoints)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 5.1 Room tone after the first interaction | CP: listen to the room tone | Opus 5.5 · high | Neon · High |
| 5.2 Desk sounds (lift, ink, thump) with ZzFX | CP: listen to the desk sounds | Opus 5.5 · high | Neon · High |
| 5.3 The boombox Gadget: model and controls | CP: the boombox look and controls | Opus 5.5 · xhigh | Neon · Extra |
| 5.4 Carols, ducking, App pick-up fade, silent phones | CP: the full mix | Opus 5.5 · high | Neon · High |
| 5.5 Global mute; check rules for sound | | Sonnet 5.5 · high | Hydrogen · High |

**Phase 6: Phones** (2 checkpoints)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 6.1 The 75° view and idle sway on a sideways phone | CP: on a real phone | Opus 5.5 · xhigh | Neon · Extra |
| 6.2 Touch: tap to pick up / Inspect, inked labels, roll call on phones | | Opus 5.5 · high | Neon · High |
| 6.3 The turn-sideways card and the Android full-screen tap | CP: the card, on iPhone and Android | Opus 5.5 · xhigh | Neon · Extra |
| 6.4 Browser hygiene; sideways mobile Apps; the "best on a laptop" card | | Sonnet 5.5 · high | Hydrogen · High |

**Phase 7: The arm** (4 checkpoints)

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 7.1 Mitten, cuff and sleeve modelled in Blender | CP: the model, before animation | Opus 5.5 · xhigh | Neon · Extra |
| 7.2 Reach, grip and lift on pick-up | CP: one full pick-up | Opus 5.5 · xhigh | Neon · Extra |
| 7.3 Mittens holding a Toy during Inspect | CP: Inspect with the mittens | Opus 5.5 · xhigh | Neon · Extra |
| 7.4 Put down and withdraw; the quick and skipped versions | CP: a full cycle, first and repeat visits | Opus 5.5 · xhigh | Neon · Extra |
| 7.5 Reduced motion; performance budget | | Sonnet 5.5 · high | Hydrogen · High |

## 12. Placeholder Objects

Four deliberately boring test Objects that prove the system, deleted once real ones land:
1. **An App:** pick up → a simple full-screen page that fills any size.
2. **A Toy:** Inspect, one playable part with some give.
3. **A Gadget:** Inspect, a knob that changes something real on the desk.
4. **A big Toy** in a side Spot, to test large sizes.

Plain medium-poly shapes in placeholder colours.

## 13. Out of scope

- Choosing which Object sits on which Spot.
- Choosing the final art style (phase 3's job).
- Apps living inside the 3D world; floating windows; orbit or walk-around cameras.
- Downloaded model packs (Kenney etc.) as the basis of the look.
- PWA / home-screen install.
