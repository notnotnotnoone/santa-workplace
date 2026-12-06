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
