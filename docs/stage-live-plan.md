# Stage Live — Audience Interactivity Plan & Team Handoff

> **Branch:** `stage-live` (branched off `origin/main` so `main` stays 100% clean, offline, and judge-ready for Tuesday's submission).
> **Rule #1:** Never push live/experimental audience code to `main`. All live audience work happens on sub-branches off `stage-live` and merges back into `stage-live`.

---

## 1. Plain-English Crash Course: What Is a GitHub Branch & How Are We Working?

If you've never used GitHub branches before, think of it like this:

- **`main` = Our Clean Final Poster Board (DO NOT TOUCH for audience features).**
  This is what we submit to the judges on Tuesday. It must open offline from a double-click (`index.html`) with zero internet and zero bugs.
- **`stage-live` = Our Shared Sandbox Table for Live Audience Mode.**
  It starts as an exact copy of `main`, and it's where all of our live assembly/QR audience features live together. If the judges say "no live features" or Wi-Fi dies, `main` is completely untouched.
- **Your Personal Branch = Your Own Copy of `stage-live`.**
  Instead of everyone editing the same files at the same time and overwriting each other's work, each person makes their own branch off `stage-live`:
  - **Core (You):** `stage/core`
  - **Jeramy (Main Stage Apps):** `stage/core-apps`
  - **Gretsky (Bonus Minigames):** `stage/minigames`

**You do NOT need to memorize Git commands.** Your AI agent already knows Git. Just paste your handoff message below into Claude — it already tells your agent which branch to pull, which branch to create, and how to stay out of everyone else's files.

When your feature works and looks great, your agent opens a Pull Request targeting **`stage-live`** (NOT `main`).

---

## 2. How Everyone Works in Parallel Before Core Is Done ("The Shared Plug")

Jeramy and Gretsky do **not** have to wait for Core (`stage/core`) to be finished before building.

1. **Everyone agrees on the Shared Plug (Section 4 below):** A tiny, fixed list of named signals (e.g. `stage:wish`, `stage:telemetry-guess`, `stage:reveal`, `stage:shooting-star`, `stage:candy-gram`, `stage:sled-action`, `stage:ornament-place`).
2. **Build with a Hidden Dev Simulator:** Every app listens to those exact signals and includes a **dev-only test panel** (only visible when `?devcrowd=1` is in the URL — completely invisible in normal mode and offline judging!) that fires realistic fake bursts of 50–300 simulated phones locally.
3. **Zero-Rewrite Hookup:** Once Core (`stage/core`) is ready, it pipes real phones into those exact same signals. Every app lights up live immediately with zero rewrites.

---

## 3. Strict Separation of Concerns & Phased Rollout

| Owner | Branch | Owns | Must NOT Touch |
| --- | --- | --- | --- |
| **Core (You)** | `stage/core` | The Shared Plug contract (`core/contract.js` add-only), secret presenter hotkeys (QR toggle, Reveal, Kill-Switch, Show's Over redirect), phone remote shell (instant join, shuffleable shape avatar, optional grade, sticky typing, auto-follow), free-tier realtime relay, batched AI moderation (`[Model Name] is checking your message for inappropriate content...`), post-show Wishlist persistence | Individual app visuals, minigame rules, or other people's `apps/<id>/` folders |
| **Jeramy** | `stage/core-apps` | The load-bearing, high-wow stage features & visual polish: **Wishlist Globe** live hook + gold-ring spotlight tray, **Workshop Telemetry** (token-guess slider → bubble map → closest winner reveal → AI GEM vs. AI SLOP custom-icon cannon + honest chess eval bar), **Virtual Candy Grams** (new Desk app: grade-colored friend-group constellation + central Santa star for anonymous grams + saveable phone keepsake cards + offline elf demo), **Polar Observatory** color-selectable swipe-up shooting stars | Core relay, QR overlay, AI backend, `stage/minigames` |
| **Gretsky** | `stage/minigames` | Self-contained, low-risk crowd minigames (awesome if merged, zero risk to the main demo if cut or switched off): **30-Second Giant Ornament Tree** (preset shapes + colors, troll-proof), **Strategic Grade Sled Grand Prix** (Grade 9/10/11/12 sleds with Boost / Sabotage / Shield actions), plus optional bonus **Santa Tracker** crowd co-pilot & **Present Packing Panic** (grade competition) | Core relay, QR overlay, AI backend, Jeramy's main-stage apps |

### Implementation Phases (Build Order)
- **Phase 0 (Day 1 — First 30 min, Core):** Publish the Shared Plug signal definitions on `stage-live` so all branches share identical signal names.
- **Phase 1 (Parallel):**
  - Core builds the phone remote shell, presenter hotkeys, realtime relay, and batched AI moderation service.
  - Jeramy builds Wave 1 (**Wishlist Globe**, **Workshop Telemetry**, **Polar Observatory** shooting stars) with `?devcrowd=1` local simulator.
  - Gretsky builds **30-Second Giant Ornament Tree** and **Strategic Grade Sled Grand Prix** with `?devcrowd=1` local simulator.
- **Phase 2 (Parallel):**
  - Core wires post-show Wishlist persistence + Show's Over redirect + end-to-end stress test (300+ simulated phones).
  - Jeramy builds **Virtual Candy Grams** constellation app (offline elf demo + live grade-colored physics constellation) and does a full 60fps back-row-readability polish pass.
  - Gretsky builds optional **Santa Tracker** co-pilot / **Present Packing Panic** if Wave 1 minigames are spotless.
- **Phase 3 (Integration on `stage-live`):** Merge `stage/core` → `stage/core-apps` → `stage/minigames` into `stage-live`, test on real phones over Wi-Fi, verify `npm run check` passes 100% offline, and rehearse hotkeys.

---

## 4. The Shared Plug (Signal Contract Between Core & Apps)

All apps receive live crowd events through `ctx.events.on(...)` (add-only keys declared in `core/contract.js` on `stage-live`). Apps **never** make network calls directly — Core owns the single optional Stage Mode connection.

### Core → Apps (Inbound Live Events)
- `stage:status` — `{ active: boolean, connectedCount: number }`
  Fired when Stage Mode is turned on, off (Kill-Switch), or crowd count updates.
- `stage:reveal` — `{ appId: string }`
  Fired when the presenter presses the secret **Reveal** hotkey on the presentation laptop.
- `stage:wish` — `{ id: string, userId: string, username: string, avatar: object, grade?: string, text: string, city: string, lat: number, lon: number, score: number, tier: 'bronze'|'silver'|'gold', isEdit: boolean }`
  Fired after the batched AI checker approves a new or edited wish.
- `stage:telemetry-guess` — `{ userId: string, username: string, avatar: object, grade?: string, guess: number }`
  Fired when a phone locks in its exact token-count guess.
- `stage:telemetry-react` — `{ side: 'gem'|'slop', icon: string, userId: string }`
  Fired on each spammable custom-icon reaction tap after Reveal.
- `stage:shooting-star` — `{ color: string, angle?: number, power?: number, userId: string }`
  Fired when a phone swipes up in Polar Observatory.
- `stage:candy-gram` — `{ id: string, fromUserId: string|null, fromUsername: string|null, fromGrade?: string, toUserId: string, toUsername: string, toGrade?: string, anonymous: boolean }`
  Fired after AI moderation approves a Candy Gram (note: **never** includes private message text on the big screen; when `anonymous: true`, `fromUserId` is `null` and the arc originates from the central Santa star).
- `stage:candy-user` — `{ userId: string, username: string, avatar: object, grade?: string }`
  Fired when a participant joins the Candy Grams starfield.
- `stage:sled-action` — `{ grade: '9'|'10'|'11'|'12', action: 'boost'|'sabotage'|'shield', targetGrade?: '9'|'10'|'11'|'12', userId: string }`
  Fired during the Strategic Grade Sled Grand Prix.
- `stage:ornament-place` — `{ shape: string, color: string, x: number, y: number, userId: string }`
  Fired during the 30-Second Giant Ornament Tree.
- `stage:tracker-vote` — `{ kind: 'detour'|'boost', choice?: string, userId: string }`
  Fired during Santa Tracker Crowd Co-Pilot.

### Apps → Core (Phone Remote Mode Sync)
- Core watches `app:opened` / `app:closed` automatically to switch phones to the matching remote layout (respecting **sticky typing** if a user is mid-input).
- `stage:mode-hint` — `{ appId: string, phase: string, payload?: object }`
  Optional hint an app can emit when its internal phase changes (e.g., Telemetry moving from `guess` to `react`, or Sled Race `lobby` → `racing` → `finished`).

### Where App Phone Screens Live
- Put each app's phone controller screen right inside its own folder as **`apps/<id>/remote.js`** + **`apps/<id>/remote.css`** so builders can preview and polish them locally in a phone frame (`?devcrowd=1`), and Core's phone remote shell can mount them directly with zero duplicate work.

---

## 5. Non-Negotiable Taste & Rules ("Do NOT Build" List)

Every human and agent on `stage-live` must obey these hard boundaries:

1. **100% Offline-Safe for Judges:** When `index.html` is double-clicked without triggering Stage Mode, zero network calls fire, zero QR codes show, and every new app has a complete offline experience.
2. **Explicit AI Flex on Phones:** When checking text (Wishlist or Candy Grams), phones explicitly display **"[Model Name] is checking your message for inappropriate content..."** (e.g., *"Gemini Flash is checking your message for inappropriate content..."* or whichever fast model Core uses) before revealing their result / bronze-to-gold ring.
3. **No Raw Emojis on the Big Screen:** Use crisp custom inline SVG icons (per `constitution.md`).
4. **Honest Votes Only:** Never rig AI GEM vs. AI SLOP; let the chess eval bar gently spring back toward center over time instead.
5. **Explicitly Cut — Do NOT Add:**
   - No live camera selfies (shuffleable geometric shape avatars only).
   - No fake-crowd simulation on stage (use the silent Kill-Switch if Wi-Fi fails; dev simulator is strictly `?devcrowd=1` only).
   - No Desk Blackout minigame.
   - No Naughty or Nice Tribunal.
   - No Coldplay phone lightshow.
   - No weather system / Shake-to-Blizzard.
   - No pity-bot Candy Gram for people who got 0.

---

## 6. Ready-to-Use Team & Agent Handoffs

### 6.1 Group Chat / Google Meet Update (For Humans)

> **Yo everyone — quick game plan for Live Audience Interactivity (read this before touching anything!)**
>
> We're building a live phone-controller mode for the assembly so 300+ people in the gym can scan a QR code and interact with our apps on the big screen in real time. Because Tuesday's judging submission has to stay 100% clean and offline, we're keeping all live audience work completely separate from `main`.
>
> **30-Second Crash Course: What is a GitHub branch? (Zero stress)**
> - Think of **`main`** as our **clean final poster board** for Tuesday's judges. Nobody puts live/experimental audience code on `main`.
> - Think of **`stage-live`** as our **shared sandbox table** for live audience mode. It's already live on GitHub right now as an exact copy of `main`, plus our shared plan in `docs/stage-live-plan.md`.
> - Think of **your personal branch** as **your own copy of `stage-live`** so we never overwrite each other's files.
> - **You do NOT need to learn Git commands.** Your Claude agent already knows Git. Just tell Claude to pull `stage-live` and follow your section in `docs/stage-live-plan.md` — it will make your personal branch and open a PR back into `stage-live` (never `main`) when you're done.
>
> **How we work at the same time before Core is finished:**
> We agreed on a tiny list of shared signals ("The Shared Plug" in `docs/stage-live-plan.md`). While I build the Core phone server + AI moderation, Jeramy and Gretsky build their apps listening to those exact signals, with a hidden `?devcrowd=1` test button so you can simulate 100–300 fake phones locally on your own laptop today. The second Core is done, real phones plug straight into those exact same signals with zero rewrites.
>
> **Who owns what:**
> - **Core (`stage/core`):** The Core system — QR hotkey, Reveal/Kill-Switch/Show's-Over hotkeys, the phone remote shell, live server for 300+ phones, batched AI moderation (`"[Model Name] is checking your message for inappropriate content..."`), and saving Wishlists for the main site after the show.
> - **Jeramy (`stage/core-apps`):** The main-stage showcase features & polish — Wishlist Globe live gold-ring tray, Workshop Telemetry token-guess bubble map + AI GEM/SLOP chess bar, Virtual Candy Grams friend-group constellation, and Polar Observatory color-selectable shooting stars.
> - **Gretsky (`stage/minigames`):** Standalone whole-school crowd minigames — 30-Second Giant Ornament Tree, Strategic Grade Sled Grand Prix (Grade 9–12), plus bonus Santa Tracker crowd co-pilot / Present Packing Panic if there's time.
>
> **Golden rule:** Everything must stay 100% offline-safe and invisible when `index.html` is double-clicked for judges.

---

### 6.2 Handoff for Jeramy's Claude (`stage/core-apps`)

**Setup & Git Instructions (Do this first):**
1. Fetch `origin`, check out `stage-live`, and create your own branch off it: `git switch -c stage/core-apps origin/stage-live`.
2. Read `AGENTS.md`, `constitution.md`, `docs/desk-concept.md`, and `docs/stage-live-plan.md` before doing anything.
3. **Never touch `main`.** When finished, open a Pull Request targeting **`stage-live`**. Do not modify Core server/QR/AI plumbing or Gretsky's minigames.

**Your Mission:**
You own the high-wow, load-bearing **main-stage crowd features and visual polish** for Santa's Workplace. Because Core (`stage/core`) is being built in parallel, wire every feature strictly to the **Shared Plug** events documented in Section 4 (`ctx.events.on(...)` / `ctx.events.emit(...)`). Never make direct network calls from apps.

**Mandatory Dev Testing Requirement:**
Build a clean, hidden dev-only simulator panel that ONLY appears when `?devcrowd=1` is in the URL (completely invisible in normal mode and offline judging). It must let us fire realistic bursts of 50–300 simulated phones for every feature below so you can test and visually polish everything to 60fps right now without waiting for Core.

**Build & Polish in Priority Order:**

1. **Wishlist Globe (`apps/wishlist-globe`) — Live Audience Hook + Gold Spotlight Tray:**
   - Listen to `stage:wish`. Real audience wishes are visually distinct from pre-loaded NPCs via their **geometric shape avatar** and a **bronze-to-gold ring** based on their AI quality score (`tier: 'bronze' | 'silver' | 'gold'`).
   - Add a sleek, collapsible **"Live Wishes" spotlight side tray** sorted with Gold-ring wishes at the top so presenters on stage can effortlessly click the best audience wishes (and smoothly fly/spin the globe to their city, defaulting to Vancouver without overlapping blob chaos).
   - Handle edited wishes (`isEdit: true`) smoothly in place once approved.
   - Also build the matching **Wishlist phone controller view** (clean, big fail-proof mobile UI: wish text box, city picker defaulting to Vancouver, Canada, edit button capped at 3 edits with cooldown, and the explicit AI flex state: **`"[Model Name] is checking your message for inappropriate content..."`** before revealing their Bronze/Silver/Gold ring).

2. **Workshop Telemetry (`apps/sprint-telemetry`) — Two-Beat Reveal + AI GEM vs. AI SLOP:**
   - **Beat 1 (Locked Mystery when Stage Mode is active):** Mask the real total token count on the big screen. Listen to `stage:telemetry-guess` and animate a live **bubble map** grouping guesses into clean, contiguous ranges (e.g. `<5M`, `5M–20M`, `20M–40M`, `40M–60M`, `60M–100M`, `100M–500M`, `500M+` — pick clean ranges that fit the real sprint total).
   - **Beat 2 (Triggered by `stage:reveal`):** Dramatically reveal the real token count, highlight the winning bubble, and **crown the single closest guesser** (avatar + username + their exact guess). Emit `stage:mode-hint` so phones automatically flip from Guess mode to React mode.
   - **AI GEM vs. AI SLOP Reaction Cannon & Chess Eval Bar:** Listen to `stage:telemetry-react`. Launch spammable floating **custom inline SVG icons** (NO raw emojis — custom positive/AI GEM icons vs. negative/AI SLOP icons) Kahoot-style across the screen, driving a live vertical **chess-style evaluation bar** on the edge. **Never rig the bar** — keep it 100% honest, and make it gently spring/decay back toward center over a few seconds so bursts of spam move it dramatically without pinning it forever.
   - Build the matching **Workshop Telemetry phone controller views** (Beat 1: smooth exact-number slider/input to lock in a guess; Beat 2: huge spammable AI GEM vs. AI SLOP buttons + custom icon buttons).

3. **Polar Observatory (`apps/polar-observatory`) — Color-Selectable Shooting Stars:**
   - Listen to `stage:shooting-star`. Each event launches a gorgeous glowing shooting star in the sender's chosen color across the northern lights sky, subtly rippling the aurora. Must stay silky 60fps even when 100 phones swipe at once.
   - Build the matching **Observatory phone controller view**: a crisp color selector + giant satisfying swipe-up slingshot pad.

4. **Virtual Candy Grams (New Desk App: `apps/candy-grams`) — Live Friend-Group Constellation:**
   - Register as a Desk App (Desk Object: a **wax-sealed Candy Gram box**).
   - **Offline Judge Mode (Zero Network):** Must look jaw-dropping on its own when `index.html` is double-clicked — run a pre-seeded North Pole elf-network constellation that self-organizes and lets judges hover/explore clusters.
   - **Live Assembly Mode:** Listen to `stage:candy-user` and `stage:candy-gram`. Starts as an unorganized swirling starfield of 300–500 glowing stars color-coded by grade (Grade 9 / 10 / 11 / 12 / Staff).
   - As Candy Grams arrive (limit 3 per person), directional outgoing/incoming ribbon arcs shoot across the screen and **physically pull connected people into real friend-group clusters**, visually revealing how grades separate and bridge together.
   - **Anonymous Grams Rule:** When `anonymous: true`, the arc MUST radiate out from a **glowing Santa star in the center** of the screen (never from the sender's star) so anonymity is never leaked on the projector.
   - **Privacy & Readability:** Never display private Candy Gram text on the big screen. Unconnected stars stay unnamed in the starry backdrop; active clusters reveal geometric shape avatars and usernames only on hover/zoom.
   - Build the matching **Candy Grams phone controller view**: pick a recipient from joined users, write a note (up to 3 total), toggle "Send Anonymously," see the explicit AI flex (`"[Model Name] is checking your message for inappropriate content..."`), and receive incoming Candy Grams as a gorgeous **popup keepsake card** they can read and save as an image.

**Taste & Hard Rules (Do NOT violate):**
- Own the craft and visual polish: readable from the back row of a dim school gym, 60fps on an old laptop, zero raw emojis on the big screen, zero purple-gradient slop, zero generic SaaS dashboards, all CSS scoped under `.app-<id>` with raw colors only in the top palette block, `npm run check` passing offline.
- **Do NOT build:** Camera selfies, fake-crowd stage mode, Desk blackout, Naughty/Nice tribunal, weather/blizzard effects, phone lightshow, pity-bot for 0 candy grams, or rigged votes.

---

### 6.3 Handoff for Gretsky's Claude (`stage/minigames`)

**Setup & Git Instructions (Do this first):**
1. Fetch `origin`, check out `stage-live`, and create your own branch off it: `git switch -c stage/minigames origin/stage-live`.
2. Read `AGENTS.md`, `constitution.md`, `docs/desk-concept.md`, and `docs/stage-live-plan.md` before doing anything.
3. **Never touch `main`.** When finished, open a Pull Request targeting **`stage-live`**. Do not modify Core server/QR/AI plumbing or Jeramy's apps (`wishlist-globe`, `sprint-telemetry`, `polar-observatory`, `candy-grams`).

**Your Mission:**
You own the **standalone, high-energy whole-school crowd minigames**. Every minigame you build is completely self-contained so it can be toggled on/off cleanly. Wire everything strictly to the **Shared Plug** events in Section 4 (`ctx.events.on(...)` / `ctx.events.emit(...)`). Never make direct network calls from apps.

**Mandatory Dev Testing Requirement:**
Include a hidden dev-only simulator panel that ONLY appears when `?devcrowd=1` is in the URL (invisible in normal mode and offline judging) so you can fire 50–300 simulated phone actions locally and verify everything runs at 60fps.

**Build in Priority Order:**

1. **Strategic Grade Sled Grand Prix (New Desk App: `apps/sled-grand-prix`):**
   - **Concept:** Four racing sleds — **Grade 9, Grade 10, Grade 11, and Grade 12** — sprint across a dramatic snowy North Pole mountain track in a chaotic 25–30 second race readable from the back row of a gym.
   - **Strategic & Chaotic (NOT mindless tapping):** Listen to `stage:sled-action`. On their phones, each student plays for their grade with **3 big tactile cooldown buttons**:
     - **BOOST:** Speed burst + snow-spark trail for your grade's sled.
     - **SABOTAGE:** Lob a snowball / drop an ice patch onto the leading (or chosen rival) grade's sled to slow them down with a fun hit animation.
     - **SHIELD:** Brief aurora dome around your grade's sled that blocks incoming sabotage and deflects it.
   - Show live callouts/feed flashes ("Grade 11 shielded Grade 9's snowball!"), a dramatic finish line photo-finish celebration crowning the winning Grade, and a clean rematch button.
   - **Offline Judge Mode:** Works 100% offline when `index.html` is double-clicked (interactive solo/AI-racer demo so judges can pick a grade and play right away).
   - Build the matching **phone controller view** (huge fail-proof Boost / Sabotage / Shield buttons with clear cooldown rings + live position indicator).

2. **30-Second Giant Ornament Tree (New Desk App: `apps/ornament-tree`):**
   - **Concept:** A lush, dramatic dark evergreen tree on the big screen. In 30 seconds, 300 students decorate it together into a glowing masterpiece.
   - **Troll-proof by design:** Listen to `stage:ornament-place`. **NO freehand pixel drawing.** Phones pick from **preset festive ornament shapes** (star, glass bauble, icicle, mini-gift, bell, snowflake — all crisp custom inline SVGs, zero raw emojis) + a curated color palette, then tap a spot on the tree silhouette to hang it with a satisfying sparkle/swing animation and live ornament counter.
   - **Offline Judge Mode:** Works 100% offline — judges can decorate the tree directly with mouse clicks and trigger a "light up the tree" sparkle showcase.
   - Build the matching **phone controller view** (shape picker, color picker, tap-to-hang tree silhouette, short cooldown so it feels snappy without lagging).

3. **Bonus (Only if #1 and #2 are spotless & passing `npm run check`):**
   - **Santa Tracker Crowd Co-Pilot (`apps/santa-tracker`):** Listen to `stage:tracker-vote` so the crowd can vote on Santa's next detour city and tap together to trigger a sleigh turbo boost.
   - **Present Packing Panic:** A 45-second conveyor-belt race where grades compete to pack the most presents onto Santa's sleigh before takeoff.

**Taste & Hard Rules:**
- 60fps on an old laptop, readable from the back row, zero raw emojis on the big screen (inline SVG only), zero purple-gradient slop, all CSS scoped under `.app-<id>` with raw colors only in the top palette block, `npm run check` passing offline.
- **Do NOT build:** Camera selfies, fake-crowd stage mode, Desk blackout, Naughty/Nice tribunal, weather/blizzard effects, or phone lightshow.

---

### 6.4 Strict Core Implementation Plan (`stage/core`)

**Setup & Git Instructions (Do this first):**
1. Fetch `origin`, check out `stage-live`, and create your own branch off it: `git switch -c stage/core origin/stage-live`.
2. Read `AGENTS.md`, `constitution.md`, `docs/desk-concept.md`, and `docs/stage-live-plan.md` first.
3. **Never touch `main`.** Merge into `stage-live` only.

**Your Mission:**
You own the entire **Core Audience Interactivity Engine** — the Shared Plug contract, presenter hotkeys, phone remote shell, lightweight free-tier realtime backend capable of surviving 300–500 simultaneous phones on school Wi-Fi, batched AI moderation, and post-show Wishlist persistence.

**Strict Phased Implementation Plan:**

1. **Step 1 — Publish the Shared Plug Contract (`core/contract.js`, add-only):**
   - Declare every `stage:*` event listed in Section 4 (`stage:status`, `stage:reveal`, `stage:wish`, `stage:telemetry-guess`, `stage:telemetry-react`, `stage:shooting-star`, `stage:candy-gram`, `stage:candy-user`, `stage:sled-action`, `stage:ornament-place`, `stage:tracker-vote`, `stage:mode-hint`).
   - Ensure `npm run check` still passes 100% offline with zero network calls when Stage Mode is inactive.

2. **Step 2 — Presenter-Only Stage Controls (Zero Admin UI on Projector):**
   - Everything in Santa's Workplace stays **100% offline and invisible** on normal load (`file://` or web) until the presenter activates Stage Mode via secret keyboard shortcut.
   - Implement secret presenter hotkeys on the presentation laptop:
     - **QR Toggle:** Smoothly show/hide a clean, scannable QR code + short readable link (for laptop users) overlay.
     - **Reveal:** Emits `stage:reveal` for the active app (drives Workshop Telemetry Beat 1 → Beat 2).
     - **Silent Kill-Switch:** Instantly hides the QR, closes the live socket, and returns every app to clean offline mode. **NO fake-crowd simulation on stage.**
     - **Show's Over Redirect:** Sends a broadcast telling all connected phones to smoothly redirect to the main Santa's Workplace website after the assembly.
   - Automatically broadcast active app switches (`app:opened`, `app:closed`, `stage:mode-hint`) to connected phones.

3. **Step 3 — Lightweight Phone Remote Shell (Built for 300–500 Phones on Free Hosting):**
   - **Instant Drop-In (Zero Signup Wall):** Scanning the QR immediately drops the user onto the active app's big fail-proof buttons.
   - **Identity & Banning:** Silently assign a persistent device ID/cookie (used for AI ban enforcement), generate a shuffleable **geometric shape avatar**, and offer an optional **Grade selector** (9 / 10 / 11 / 12 / Staff).
   - **Auto-Follow + Sticky Typing:** Automatically reorganize/switch the phone layout to match whatever app is open on the projector — **EXCEPT** if the user is actively typing a Wish or Candy Gram, hold their screen until they submit or cancel so nobody loses a mid-sentence wish.
   - **Username Efficiency:** Ask for a username only the first time they submit text (Wish, Telemetry Guess, or Candy Gram) and validate username + message together in the same AI call.
   - Host cleanly on a free-tier platform with lightweight payloads, rate limiting/throttling for spammable reactions, and graceful reconnection if school Wi-Fi hiccups.

4. **Step 4 — Batched AI Moderation & Quality Scoring (Explicit Flex):**
   - Queue incoming text submissions (Wishlist wishes, Wishlist edits, Candy Grams, and first-time usernames) and flush to a fast, cheap AI model whenever the queue hits **5 messages OR 1.5 seconds**, whichever comes first.
   - On the user's phone during the ~1s check, **explicitly flex the live AI** with a slick status display: **`"[Model Name] is checking your message for inappropriate content..."`** (using the actual model name).
   - AI returns three possible verdicts + a quality score:
     - **Allow + Quality Score:** Maps to **Bronze / Silver / Gold** ring tier for Wishlist Globe (Gold highlights the best/most creative wishes for presenters to click on stage).
     - **Ask to Change:** For low-effort gibberish/spam (e.g. `deifb`, keyboard smash — NOT short valid wishes like `"an xbox"`), prompt them cleanly to try again.
     - **Ban:** Blocks their device ID immediately from further submissions.
   - Enforce edit caps on Wishlist edits (max 3 edits, 15s cooldown) and always re-run moderation before updating the live globe.
   - For Candy Grams: enforce a strict **limit of 3 sent per device ID**, strip private text from the big-screen `stage:candy-gram` broadcast, strip `fromUserId` when `anonymous: true`, and deliver the private keepsake card directly to the recipient's phone.

5. **Step 5 — Post-Show Wishlist Persistence & Stress Test:**
   - Save all AI-approved Wishlists so visitors browsing the main website after the showcase can see everyone's wishes on the Wishlist Globe.
   - Run a local load test simulating 300+ concurrent phones (burst wishes, reaction spam, simultaneous star swipes) to verify zero server crash and smooth throttling before merging with Jeramy and Gretsky on `stage-live`.
