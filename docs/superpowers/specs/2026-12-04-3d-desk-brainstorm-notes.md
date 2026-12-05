# 3D Desk overhaul: brainstorm notes (full detail, working draft)

A complete log of the 2026-12-04 brainstorm between Daniel and Claude, written so the work can continue
with zero chat history. It becomes the design doc once the brainstorm ends. The glossary lives in
[CONTEXT.md](../../../CONTEXT.md); use its words exactly.

Legend: **(D)** = Daniel decided. **(C)** = Claude's call, written in unless Daniel objects.
**(open)** = not settled.

---

## 0. How to work with Daniel (process notes)

- Daniel is the creative director. His vision beats any earlier design or proposal (global CLAUDE.md).
- **Prompt rewriting is on** (`CLAUDE.local.md`, the `prompter` skill). Daniel asked explicitly: his messages
  are often unclear, so rewrite any message that would come out clearer (answers to questions included),
  show it as "**Rewritten prompt:**", and wait for his "yes" before acting. Skip only when the message is
  already clear.
- Ask **one question at a time**, each with a recommended answer and real trade-offs.
- He likes text sketches and simple SVG diagrams, and asked for them. He wants lists in their thought-out
  form: when asked for 20 rushed options he replaced it with "5 more thought-out ones".
- **Don't underestimate agents.** Code is free (constitution §2). Rate things on taste and outcome, not effort.
- He got burned out late in the session ("whatever bro"). When he hands over a call, take the recommended
  pick and mark it **(C)**.
- Misreadings that happened. Don't repeat them:
  1. "Orbit" meant the **seated look-around**, not a camera circling the table.
  2. "Theme" meant the **visual style inside apps** (colours, animation effort, look), not a story premise.
  3. OS ideas didn't have to use the "apps are objects" metaphor. He still chose the desk/table.
  4. "Too perfect" meant the **layout drawing** was too grid-like and symmetrical.
  5. "Both" never meant "a Toy that opens an App". The old "both" is a **Gadget**: a Toy with a real function.
     No App is ever attached to a Toy or Gadget.
  6. Toys are **not played in place on the desk**. Clicking a Toy **Inspects** it (lifted close, still 3D).
- Merging PRs: `main` needs an approving review, and GitHub won't let Daniel approve his own PRs. Claude's
  attempt at `gh pr merge --admin` was blocked by the auto-mode safety classifier. Daniel merges himself
  (`gh pr merge N --squash --admin --delete-branch`) unless he adds a permission rule.

---

## 1. Why, and the constraints

- **What:** overhaul the home screen. The current first pass (2D aurora sky, wordmark, top bar, dock, Ctrl+K
  search, floating windows) becomes a **3D scene of Santa's desk**, where the things on the desk are the apps.
  Daniel: "I want to almost completely overhaul this … a stylized Santa's table, with the apps all being
  individual items … rendered in 3D, clicking into the specific object will open the app."
- **Why:** win the first five seconds (constitution §2.4), awe first, then quiet nostalgic warmth. This is
  the thing judges and the whole school see.
- **When:** submission Tuesday **2026-12-08**. The brainstorm happened 2026-12-04.
- **Hard constraints (constitution §5):**
  - must run from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`,
    no `fetch`/XHR, no CDN, no network;
  - libraries live in `vendor/` as classic/UMD builds;
  - textures are generated in code or embedded as data URIs;
  - 60fps on an old school laptop, plus a projector.
- **Consequence:** no separate 3D model files can be loaded, so every Object is **built in code** (or its
  model is packed inside a `.js` file). Daniel: "code crafted was the direction anyways." **(D)**
- **What the overhaul doesn't break:** apps only talk to the core through `ctx` (`NOEL.registerApp({ id,
  mount(root, ctx) })`) and never depend on desk internals, so the desk can be rebuilt freely. App code
  written today mostly survives (see §9).
- The manifest already had an `object` field per slot ("drives future launcher art"), so this direction was
  planned from day one.

---

## 2. The scene

### Camera: the Seat **(D)**
- First-person, **seated at eye height**, looking down across the desk.
- Framing reference: a screenshot of a seated card-table horror game (the table fills the lower two-thirds,
  the room rises behind, objects lie on a printed table surface). Use **only its camera and framing**: no
  theme, no art style. Daniel: "kinda like [that game], but OBVIOUSLY not that theme. and the artstyle can
  also change."
- The **head follows the mouse a few degrees.** You never leave the chair. No orbit, no swivel, no walking.
- Rejected options: *Swivel* (turn to face side walls: more to build and make beautiful), *Full orbit*
  (turntable camera: you see the backs of objects and lose "I'm sitting here").
- Benefit: only the side of the room you face has to exist, and every object always faces you.

### You are Santa **(D)**
- It's Santa's desk and Santa's chair. Across the table there's **no opponent**: a large opening onto the
  polar night, the **Sky**.
- The Sky **reuses today's aurora shader** (`core/aurora.js`) as the view through the opening. Daniel:
  "yes exactly."

### Blotter **(D)**
- The desk surface is printed and hand-drawn (like a desk blotter or a hand-drawn North Pole map), with a
  **handwritten label beside each Object**. That answers "what is this thing?" without a dock or tooltips.
  Daniel: "yes, sure."

### The old top bar folds into the room **(D: "i agree with fold it in")**
- Specifics **(C)**:
  - **Weather** (Clear / Snow / Blizzard chips) becomes a **barometer**: a core-owned **Gadget** that sets
    `world.weather`. Change it and the Sky changes.
  - **Clock** becomes a **Decoration** showing the visitor's real time.
  - **Search** (Ctrl/Cmd+K, `/`) stays as an **invisible keyboard shortcut**: a quiet panel, type, and Santa
    picks up / inspects the chosen Object. Risk: nobody discovers it. Optional fix: a small hint written on
    the blotter.

### The opening (first five seconds) **(D: "Lamp click-on", 2026-12-04 after the break)**
- **The lamp clicks on.** Black screen, soft click, warm light spills across the desk, then the
  aurora fades up through the opening. About 1.5 s. Any click skips it, `#app=<id>` deep links skip it,
  reduced motion gets a simple fade.
- It also hides the 3D scene's load and compile time.
- Rejected / alternatives:
  - *Already lit*: no intro; fastest, but no "you've arrived" moment.
  - *Sitting down*: the camera starts behind the chair and sits; most cinematic, but too long and tiresome
    by the third visit.
- Note: browsers block audio before the first interaction, so the click sound can't play on first load
  (see §6).
- Constitution rule still applies: something moves immediately, no "click to enter" splash.

---

## 3. Things on the desk

### Kinds **(D)**
- **Object**: one interactive thing on the desk, and one roster entry (`core/manifest.js`). Every Object is
  **exactly one** of:
  - **Toy**: you **Inspect** it and fiddle with it for fun (shake the snow globe). No lasting function.
  - **Gadget**: you Inspect it and it does **something real** (the boombox plays carols and sets the site's
    ambient music; the barometer sets the weather). A Toy with real functionality. **Never connected to
    an App.** Daniel asked for a better name than "both". Claude picked "Gadget", runner-up "Instrument".
  - **App**: you **Pick up**, and it goes full screen: a full-fledged app around one central feature,
    possibly complex, often with audience participation (QR phones, constitution §9).
- **Decoration**: static scene-setting, may animate (steam, flicker) but **never responds** to the visitor.
  Not an Object, not in the roster. Daniel wants **a lot** of them.
- Toys and Gadgets are the **phone-friendly** part (see §7).
- History: an earlier model had "Toy side / App side / both" on one Object. Fully dropped.

### Spots and layout **(D)**
- **8 App spots.** Smaller **Toy/Gadget spots** between them.
- **Big side spots** on the left and right edges of the desk that can hold a big Toy, Gadget or Decoration.
- **Sizes vary.** "Don't make every app and toy the same; a toy could be as big as an app."
- **Hand-placed and lived-in**: uneven spacing, slight angles, clusters, Decorations tucked between and
  around, like a real working desk. Never a grid ("too perfect" was rejected).
- **Placeholder names only** (Object 1–8, Toy 1, Toy 2…). "Don't work out exactly what goes where yet."
- **Don't have to fill every spot.** Empty spots on submission day mean a quick layout redo.
- Spatial zones from the latest sketch:
  - the Sky band at the back;
  - a windowsill row with Decorations (clock, others) and the barometer Gadget;
  - the desk itself with the big side spots, the lamp Decoration at front-left, a Decoration at front-right,
    Apps and Toys scattered across, Decorations between;
  - the Seat at the front.
- **Placement rule (C):** from the Seat, back-row things look smaller and get hidden, so tall things go at
  the back and low things at the front.
- Earlier ideas parked (not decided, don't assume): a telescope on the windowsill for Jeramy's Observatory,
  a hero spot in the centre, an open blotter centre.

### Who builds what **(D)**
- **App Objects ("hybrid"):** the teammate describes the Object in the spec (what it is, rough size, look),
  and **Daniel builds the 3D model**. Keeps the models consistent for the style pass.
- **Toys and Gadgets:** the teammate builds **the entire thing**, model and behaviour.
- **Decorations:** Daniel.
- Rejected:
  - "Each app ships its own object from shared materials" (Claude's original pick, for App Objects);
  - "Daniel builds whole Toys".
- Implication (C): Toy/Gadget code runs **inside the shared desk scene**, so one slow or buggy Toy drags down
  the whole desk. It needs a performance budget the check enforces, and must use shared materials so the
  style pass still restyles it.

### Unbuilt Objects **(D: "just make it a dev thing")**
- A roster entry whose code or model doesn't exist yet shows a **dev-only plain placeholder box with its
  name**. No polish.
- **(C)** `npm run pack` refuses to build the submission folder while any placeholder remains.
- Rejected: wrapped present with gift tag, dust sheet, empty spot.

---

## 4. Interaction

### Hover **(D)**
- The Object **lifts a few millimetres** off the blotter, its **handwritten label inks** from faint pencil
  to dark ink, and the cursor changes.
- A playable part gives slightly (a dial turns a hair).
- Decorations never react, which is how you tell Objects from scenery.
- Rejected: glowing outline (video-gamey, fights the mood), lamp light leaning toward the object (costly,
  confusing).

### Pick up an App **(D)**
- Daniel's idea: **Santa's arm** (in the Santa outfit) grabs the Object, inspects it, then it fades to black
  into the App. Simpler version: the Object floats toward the centre, then fades to black, then the App.
- **(C) details:**
  - The arm is a red sleeve, white fur cuff and **leather mitten, no fingers** (fingers are where code-built
    3D falls apart).
  - Sequence: the arm reaches in from the lower right, the mitten closes on the Object, lifts it into the
    lamplight, turns it once, dip to black, the App fills the screen.
  - **Build in layers:** the float-and-turn version first, then the arm added on top of the same motion.
    Nothing is thrown away.
  - Full version on first open, quicker afterwards, any click/key skips; `#app=<id>` deep links skip it;
    reduced motion gets a plain fade.
- **Only one App at a time. Putting it down closes and stops it (D: "yes").** Consequence noted: an App's
  music stops when it's put down. That's why music lives in the boombox Gadget (§6).
- **App appears as a flat full-screen page (C, not objected to):** the App is normal HTML filling the
  screen, and the transition does the illusion. Heavy 3D apps may render their own matching model so the
  hand-off has no cut.
- Rejected: apps living fully inside the 3D world (every app becomes a 3D project, text unreadable on a
  projector, breaks the app contract); keeping floating windows.

### Put down **(D: "escape + back, but make it clear: getting someone to click the back button is not the
usual process for websites")**
- **(C) design:**
  - On every pick-up, a top-left label reads **"← Put down  Esc"** for about 3 s, then shrinks to a **faint
    arrow that never fully disappears** and brightens when the mouse moves near it.
  - **Escape** and the **browser Back button** also work, as bonuses.
  - On phones the arrow stays fully visible.
- **Core owns this control.** Apps never draw their own.
- The reverse animation: the Object goes back on its spot (and the arm withdraws).

### Inspect a Toy or Gadget **(D: "yes, that works")**
- Clicking a Toy or Gadget: Santa lifts it **close in front of the Seat, still 3D**. The desk stays visible
  behind it, **dimmed and out of focus**.
- **Drag the body:** it turns over in Santa's mittens and **springs back** to its best angle on release.
- **Click or drag a playable part:** that part works. Hovering a playable part makes it give.
- **The builder marks which parts are playable.**
- Put down the same way (Escape, Back, arrow).

---

## 5. Look and build

### Geometry and colour **(D)**
- **Medium-poly** geometry (Daniel: "no not low poly. MEDIUM poly"), because agents do it well.
- **Flat placeholder test colours** (e.g. orange) until a **final style pass**. The art style is decided
  last. "Building this entire major change in layers, and maybe we do the style pass as a final."

### Aesthetics explored (none chosen; reference for the style pass)
All built in code. The "agent ceiling" means how likely an agent's version comes out stunning: weak spots
are organic shapes built from primitives and judging subtle light from screenshots.
1. **Shin-hanga in motion**: a living woodblock snow-night print (flat colour bands, ink keylines, paper
   fibre, slight misregistration, stepped aurora, motion kept printlike). Fit: strongest (matches the
   Harbor dawn / Fuji morning tokens). Projector: excellent. Cheap. Agent ceiling very high.
2. **Lamplight and aurora**: a dark room, one brass lamp, a huge window; warm inside vs cold outside;
   dust motes. Closest to the constitution's words. Weak on projectors (crushed darks; needs a projector
   mode). Agent ceiling medium (props must be good).
3. **Santa's drafting table**: glowing cyan linework on night-blue paper, gold handwritten annotations,
   objects ink in solid on hover, contour-line aurora. Cheapest; agent ceiling very high; risk: cold and
   engineered.
4. **Carved ice and starlight**: translucent edge-lit ice refracting the aurora, frost, light from within.
   Most awe; weak warmth (fix: a candle trapped in ice); agent ceiling medium-low (easily looks plastic).
5. **Paper theatre**: layered backlit cut paper with parallax. Warm and handmade; agent ceiling high;
   reads 2.5D.

An earlier list of 20 quick looks was replaced by these five at Daniel's request. Others on it: faceted
low-poly, claymation, papercraft, engraving, cel-shaded, tilt-shift miniature, brass instruments, cozy cabin,
Nordic minimal, snow globe, open-sky desk, ski poster, gouache, voxel, chiaroscuro, shadow theatre.

### App design rules **(D, merged in PRs #3 and #4)**
- **Every app looks different from every other app** (Daniel: "I want every app to be different").
- An app **looks like the inside of its Object** (C principle, accepted).
- **Colours:** the `core/tokens.css` variables are the default. An app may define its own palette once as
  custom properties on the `.app-<id>` rule at the top of `app.css`. `npm run check` allows raw colours only
  there (PR #4).
- **SaaS / dashboard look and red/green clichés:** discouraged, not banned (Daniel: "that should go. it
  should be discouraged").
- **Floor (D: yes):**
  - no emoji in the UI;
  - no purple-gradient slop;
  - something moves in the first five seconds;
  - 60fps;
  - selectors scoped under `.app-<id>`;
  - core owns the shared moments (pick-up transition, put-down control).
- **The desk's own colour scheme isn't chosen** (final style pass). Apps don't depend on it.

### Design skills **(D)**
AGENTS.md tells agents to ask their human whether to install three public skills, pinned to exact repos
(lookalike copies exist):
- `frontend-design` (anthropics/skills) for taste;
- `emil-design-eng` (emilkowalski/skills) for motion and polish;
- `game-feel` (gamedev-skills/awesome-gamedev-agent-skills, `skills/disciplines/game-feel`) for Toys,
  Gadgets and game Apps.

House rule: on the desk, feel means weight, springiness and instant response; no screen shake or particle
explosions on the desk.

### Tech **(C, Daniel handed over the how)**
- **Three.js vendored locally** in `vendor/` as a classic/UMD build (modern Three.js ships modules only, so
  either use a release that still ships a classic build or bundle once into one classic file). Keep its
  licence.
- **Layered build:**
  1. placeholder medium-poly geometry, Seat camera, Sky through the opening, Blotter labels;
  2. hover, Pick up / Put down, Inspect;
  3. the arm;
  4. sound;
  5. phone adaptation;
  6. the style pass last.

---

## 6. Sound **(C; Daniel: "whatever bro")**

- Browsers block sound until the first click or key, so the opening is silent. A soft **room tone** (wind,
  faint crackle) fades in after the first interaction.
- **Small physical desk sounds** (lift, ink, put-down thump): short, quiet, never stacking (a new one
  replaces the old).
- **The boombox Gadget is the single source of ambient music for the whole site (D).** Only one music source
  at a time; music dips the room tone to about half.
- **Music keeps playing quietly from the boombox's spot after it's put down,** until turned off (C pick;
  alternative: putting it down stops it).
- **Picking up an App** fades the whole desk (room tone, boombox) out over about 0.5 s and pauses it.
  Putting the App down resumes it.
- **One core mixer:** add `ctx.audio` (add-only contract change) as every app's audio output. The check
  rejects apps that create their own `AudioContext`. This is what makes the fade-outs and a global mute
  work. Do it **before** any app writes audio code (Jeramy is building now).
- **500 phones in the gym (D raised it):**
  - the stage controller page is silent;
  - the desk is **silent on phones until someone deliberately turns the boombox on**;
  - only the projector laptop makes sound in the gym.

---

## 7. Phones **(C, not objected to; details still open)**

- **Keep the desk, adapted.** Speed isn't the problem; the tall, narrow screen is.
  - The camera sits closer and looks down more steeply; swipe sideways to slide along the desk.
  - Tap a Toy/Gadget to Inspect it (Daniel's own "click into the toys" compromise).
  - Apps run on phones only if their slot says `mobile: true`; otherwise the "best on a laptop" card.
- Skipping the desk on phones was rejected (it would lose the project's identity).
- Never weaken the laptop experience (constitution §7).
- During the assembly, phones are controllers, so the phone desk matters mostly for students browsing
  afterwards.
- **(open)** Details still to brainstorm.

---

## 8. Placeholders **(D)**

Daniel originally asked for "4 placeholder apps". They're deliberately boring test Objects that prove the
system before real work lands, then get deleted:
1. **An App**: pick up, a simple full-screen page that fills any size.
2. **A Toy**: Inspect, one playable part with some give.
3. **A Gadget**: Inspect, a knob that changes something real on the desk.
4. **A big Toy** in a side spot, to test the large sizes.

Plain medium-poly shapes in placeholder colours.

---

## 9. Implications for the core (for the plan)

- `core/windows.js` (floating windows) gives way to full-screen Apps and core's put-down control. The
  window chrome, title bar, maximize, drag and cascade go away.
- `core/desk.js` (top bar, dock, palette, fx canvas) gives way to the 3D desk. Snow and shooting stars can
  live in the Sky.
- **Manifest slot fields:** `size` goes away; add the **kind** (`toy` / `gadget` / `app`) and the **spot**.
  `object` and `mobile` stay.
- **Contract (add-only):**
  - `ctx.audio`;
  - a Toy/Gadget API (named parts, part click/drag events, part animation, its own frame loop, a
    performance budget);
  - possibly an event for Inspect / put-down.

  `ctx.window.setTitle` and `ctx.window.close` need a sensible meaning in full screen (e.g. the title
  feeds the put-down label or the tab title; close means put down).
- **Deep links** `#app=<id>` keep working and skip the opening and pick-up animations.
- **`tools/check.mjs`:**
  - opens Objects through the new flow;
  - keeps file://, network, leak, contract and overflow checks;
  - adds a Toy performance budget and the `AudioContext` ban;
  - `pack` refuses placeholders.
- **The full rewrite** of constitution / AGENTS / CONTRIBUTING happens after this design is approved (today
  they carry temporary banners pointing to `docs/desk-concept.md`).

---

## 10. Other OS ideas considered (rejected in favour of the desk)

- **Virtual computer on the desk:** a CRT or laptop in the 3D room; click it and the screen becomes today's
  OS.
- **Rolltop desk with cubbyholes:** scales to 12+, small objects.
- **Walk-around workshop room:** immersive, easy to get lost, most to build.
- **North Pole village:** buildings are apps; toy-like, less "Santa's computer".
- **Sleigh cockpit:** gauges are apps; gimmicky, locks the app shape.
- **Constellation sky:** apps are constellations in a pan/zoom sky.
- **Powers of ten:** a continuous zoom from orbit down to the desk.
- **Channels:** full-screen apps flipped like TV.
- **Windowed desktop done brilliantly:** today's model, polished.
- **Orbit:** apps orbit the North Star.

---

## 11. Repo and team state at time of writing

- **Merged:** PR #3 (stopgap docs: `docs/desk-concept.md`, banners in constitution / AGENTS / CONTRIBUTING,
  Object idea template, Object sections in the plan/spec templates, app design rules, design skills); PR #4
  (check allows the `.app-<id>` palette block).
- **Open:** PR #5 (Toy / Gadget / App replaces the old "sides" model across the docs and templates). Daniel
  merges with the owner override.
- **Issue #2** (Jeramy, "Winter Night-Sky Observatory", an App: a night-sky viewer and star-map poster maker,
  reacts to the weather, says it works on phones):
  - Claude posted a fast-track comment (Jeramy writes the plan and spec, Daniel reviews each).
  - A later fork session reviewed his plan (approve once a few things change) and posted a comment
    superseding that: Jeramy self-approves the spec and goes straight to the slot and app PRs; Daniel
    reviews only the PRs.
- **Sessions:**
  - `desk-docs-stopgap` (`local_35ab024b-…`) did PRs #3, #4 and #5.
  - The fork "Landing page redesign brainstorm (fork)" (`local_57d248be-…`) handled Jeramy's plan review.
- **Uncommitted in Daniel's checkout:** `CONTEXT.md`, this file, and `CLAUDE.local.md` (personal,
  git-excluded via `.git/info/exclude`).
- **Team** (constitution §3): Daniel (owner, sole reviewer, builds the desk), Jeramy (heaviest apps),
  Gretsky, Kherion.

---

## 12. Still to do

1. ~~The opening~~: decided, lamp click-on (§2).
2. ~~Phone desk details~~: decided (§13).
3. ~~Build approach~~: decided, phases reordered (§13).
4. Design doc written: [2026-12-04-3d-desk-design.md](2026-12-04-3d-desk-design.md). Run the builder check,
   bring back only Daniel's questions, get approval.
5. Then the implementation plan (superpowers:writing-plans), then build phase by phase.

---

## 13. Decisions after the break (second half of 2026-12-04)

### Process
- **(D)** Write to this notes file only at the end of a brainstorm, not after every decision.
- **(D)** Be enthusiastic and funny: "that's the best anti-burnout method".
- Daniel usually brainstorms 5-6 hours before docs. Claude's view, accepted: past this point the open
  questions (feel, 75° framing, the style) are settled faster by building, and Tuesday is close.

### Opening
- **(D)** Lamp click-on (details §2).
- **(D: "sure")** **Roll call** right after the lamp: each Object lifts a few millimetres in turn and its label
  inks in, left to right, about 1 s. Shows every tappable thing. Any click skips it. Rejected: labels only
  (the desk reads as a picture), dots by each Object (UI marker fights the hand-drawn look).

### Phones (replaces the swipe idea in §7)
- **(D)** **Sideways only.** A website can't rotate the phone, so held upright it shows a "turn your phone
  sideways" card with a rotating-phone drawing. **Exception:** the audience controller pages stay upright.
- **(D)** **Android:** the card has a **tap to go full screen** (hides the browser bar, locks sideways).
  iPhone Safari allows neither, so accept the slim bar there.
- **(D)** **Map view at about 75° down** from horizontal (not straight down). The whole desk fits a
  sideways phone.
- **(D)** **Camera locked, with a slow idle sway** (breathing). No look-around on phones.
- **(D)** Labels are always fully inked on phones (no hover). The roll call teaches what's tappable.
- **(C)** Apps with `mobile: true` also run sideways on phones.
- **(C)** Mobile-browser hygiene: `100dvh`, `env(safe-area-inset-*)`, `touch-action`,
  `overscroll-behavior: none`, no double-tap zoom on the scene.
- Rejected: PWA / home-screen install (nobody installs in a gym; doesn't work from `file://`).

### Phases (replaces the layer order in §5) **(D: "this order is a lot better")**
- **Each phase works by itself.** Whatever phase is finished on Tuesday gets submitted.
- Only phase 1 sits behind a flag (`#desk=3d`). Once it reaches parity with today's desk, it becomes the
  default and the old desk is deleted.
- Order: 1 the desk works → 2 style pass → 3 feel → 4 sound → 5 phones → 6 the arm.
- Why: with the style pass last, a deadline mid-build would submit orange boxes.
- **(D)** Style pass = about 90% Daniel's decisions, then Daniel (with his agent) builds every App's Object
  and its details.

### Libraries **(C, Daniel agreed by moving on)**
- **Three.js (latest)**, bundled once with esbuild into one classic `vendor/three/three.js` defining `THREE`
  plus the add-ons used (the classic build was removed in r161). esbuild runs only when updating.
- **GSAP 3.13+** (free since April 2025, ships a classic build) for the lamp, roll call, pick-up and arm
  sequences; skipping jumps a timeline to its end.
- **ZzFX** for desk sounds generated in code.
- **An embedded open-licence handwritten font** (e.g. Caveat) in a `.js` file, drawn onto textures.
- Skipped: camera-controls (no classic build), troika-three-text (fetches fonts), pmndrs postprocessing
  (modules only), physics engines, Spline.
- **(D)** Kenney models dropped ("it's for game dev, and I don't like it"). Element sites (Poly Haven etc.)
  dropped as too different from his vision. Don't base the style on downloaded packs.

### Making Objects: Blender **(D)**
- **Portable Blender 5.3.0, headless**, at `C:\projects\tools\blender\blender-5.3.0-windows-x64\blender.exe`.
  Checksum verified. A `portable` folder sits next to the exe so settings stay inside it. A 121-byte cache
  file exists in `%APPDATA%\Blender Foundation` from the smoke test; Daniel: "ehh, it's 121 bytes".
- Agents write **Blender Python scripts kept in the repo** (e.g. `tools/models/<name>.py`). Blender runs
  them with `-b --factory-startup` and exports `.glb`, which gets embedded in a `.js` file and loaded with
  `GLTFLoader.parse` (works from disk).
- Gains: bevels, boolean cuts, baked shading (moderate for hard-surface Objects, large for organic ones).
- Rules: bake shading into **vertex colours, not textures**; swap in the shared materials at load; light
  bevels; judge models in the real desk, never in Blender renders; pin the Blender version in the scripts.
- Who uses it: Daniel's App Objects, Decorations, the arm. **Toys stay in Three.js code**. Daniel expects
  teammates won't build Toys; if they do, they get Blender too.
- Cost estimate given: roughly 10-30% more tokens per Object at first, about even later. Performance is
  driven by shadows, the Inspect blur and the aurora at projector resolution, not model file size.

### Defaults written into the design **(C, Daniel: "write it up")**
- **Keyboard:** Tab moves through the Objects (label inks as if hovered), Enter picks up or Inspects, Escape
  puts down.
- **While an App is open,** the desk stops drawing.
- **Reduced motion:** lamp, roll call and pick-up become plain fades; head-follow and sway off.
- **Projector:** a slightly brighter desk look.
