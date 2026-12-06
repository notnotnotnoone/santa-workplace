# Stage Live — How the Core Audience System Works

This document explains how **Stage Live** connects 300–500 audience phones in a school gym to Santa's Workplace on the projector — while keeping `index.html` **100% offline-safe and invisible** for judges.

---

## 1. Big Picture (Zero Network Until Presenter Activates)

```text
  [300–500 Audience Phones]                 [Cloudflare Worker + Durable Object]               [Presenter Laptop (index.html)]
  stage-server/public/shell.js   <--WS-->   stage-server/src/stage-room-do.js     <--WS-->     core/stage.js  +  core/stage-qr.js
  (mounts apps/<id>/remote.js)              (SQLite + WebSocket Hibernation)                   (100% dormant until Alt+Shift+Q)
                                                     |                                                   |
                                           5-msg / 1.5s smoothing queue                      NOEL.events.emit('stage:*')
                                           1 student per request (parallel)                              |
                                                     v                                                   v
                                        OpenRouter Decisions API (System One)                [Desk Apps: apps/<id>/app.js]
                                        baseten/bison-1 -> liquid/d1.3-ultra                 (listen via ctx.events.on only;
                                        -> typesafe/jev-1.14 (fail-closed)                    ZERO network calls in apps!)
```

### Key Design Guarantees
- **Dormant offline by default:** When `index.html` opens normally (double-clicked `file://` or web), `core/stage.js` creates **zero** WebSockets, **zero** timers, **zero** network requests, and **zero** visible UI.
- **Apps never talk to the network:** Every Desk app listens strictly to declared `stage:*` events in `core/contract.js` via `ctx.events.on(...)` and optionally hints its internal phase via `ctx.events.emit('stage:mode-hint', ...)`.
- **Single source of truth for room logic:** `stage-server/src/room-engine.js` runs identically inside the Cloudflare Durable Object (`stage-room-do.js` + SQLite) and the local Node dev/load-test server (`local-dev-server.mjs`).

---

## 2. Presenter Bridge & Secret Hotkeys (`core/`)

| File | Responsibility |
| --- | --- |
| `core/stage.js` | Classic IIFE script (no `import`/`export`/`fetch`/`XHR`). Listens for secret chords, manages presenter WebSocket + reconnects, syncs `app:opened` / `app:closed` / `stage:mode-hint` to phones, and pipes inbound crowd events straight into `NOEL.events.emit(...)`. |
| `core/stage-qr.js` | Pure-JS ISO/IEC 18004 QR encoder (Byte mode, ECC Level M, Versions 1–10, GF(256) Reed-Solomon, crisp `<svg>` output). Works 100% offline with zero external QR image APIs. |
| `core/stage.css` | Scoped `.stage-qr*` and `.stage-cfg*` styles for the high-contrast projector QR card and presenter-only setup modal. |

### Secret Presenter Hotkeys (Zero Admin UI on the Projector)
Matched by physical `e.code` so they work identically on Windows and macOS:

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+Q` | **Activate Stage Mode + Toggle QR Overlay.** First press connects the presenter socket (or opens setup if no server URL is saved) and shows the scannable QR code + short link + live phone count. Subsequent presses hide/show the QR without dropping connections. |
| `Alt+Shift+R` | **Reveal.** Emits `stage:reveal` for the active app locally and relays it to connected phones (drives Workshop Telemetry Beat 1 → Beat 2). |
| `Alt+Shift+K` | **Silent Kill-Switch.** Instantly hides QR/setup overlays, tells the server to disconnect all phones (`4000`), closes the presenter socket with no reconnect, and emits `stage:status { active: false, connectedCount: 0 }`. Zero toasts, zero fake-crowd simulation. |
| `Alt+Shift+O` | **Show's Over Redirect.** Broadcasts `shows_over` with the configured main site URL so every connected phone smoothly redirects after the assembly. |
| `Alt+Shift+C` | **Presenter Setup Modal.** Configure WebSocket URL, phone join URL, admin token, and Show's Over redirect URL (stored in `localStorage['noel:stage:config']`). |
| `Esc` | Closes an open QR overlay or setup modal (calls `e.preventDefault()` so the 3D desk doesn't put down the active app). |

**Zero-click stage launch via URL params:**
Open the presentation laptop with:
```text
index.html?desk=3d&stage=wss://<your-worker>.workers.dev/ws&stageToken=<admin-token>
```
Still stays completely dormant until you press `Alt+Shift+Q` on stage.

---

## 3. How the Realtime Relay Works (`stage-server/`)

1. **Cloudflare Workers + SQLite Durable Objects (`WebSocket Hibernation`):**
   - `GET /ws?role=presenter&token=...` authenticates with constant-time comparison against `STAGE_ADMIN_TOKEN` (fails closed with `401` if missing/wrong).
   - `GET /ws?role=phone&deviceId=...` lets 300–500 phones drop in instantly with no signup wall.
   - WebSocket Hibernation keeps 300–500 connections open without burning idle CPU, persisting bans, profiles, approved wishes, Candy Grams, and active room state in embedded SQLite (`SqliteDoStorage`).
2. **Fast Path vs. Moderated Path:**
   - **Fast-path interactive actions** (`telemetry-react`, `shooting-star`, `sled-action`, `ornament-place`, `tracker-vote`, and `telemetry-guess` once username is approved) are validated, rate-limited per device (`rate-limit.js`), and forwarded directly to presenters.
   - **Free-text submissions** (`wish_submit`, `wish_edit`, `candy_gram_send`, and first-time usernames) go through the **System One AI Moderation Queue**.
3. **Abuse & Privacy Rules Enforced Server-Side:**
   - **Wishlist edits:** Max **3 edits** per device with a **15-second cooldown**; every edit is re-moderated before updating the globe (`isEdit: true`).
   - **Candy Grams:** Strict cap of **3 sent** per device ID; private message `text` is **never** sent to the projector (`stage:candy-gram`); `anonymous: true` sets `fromUserId: null`, `fromUsername: null`, and omits `fromGrade` on both the big screen and the recipient's keepsake card; recipient validity & ban status are re-checked post-moderation before delivery.
   - **Post-Show Wishlist Persistence:** Approved wishes are stored in SQLite (sorted Gold → Silver → Bronze, newest first) and exposed via `GET /api/wishes` (JSON) and `GET /api/wishes.js` (`window.__NOEL_STAGE_WISHES = [...]`, XSS-escaped for offline bundling).

---

## 4. Batched System One AI Moderation (`moderation.js` + `moderation-queue.js`)

- **Endpoint:** `POST https://openrouter.ai/api/alpha/decisions`
- **Model Cascade:** `baseten/bison-1` (primary) → `liquid/d1.3-ultra` (fallback) → `typesafe/jev-1.14` (secondary) on network/HTTP/timeout errors.
- **Burst Smoothing + Prompt-Injection Isolation:** Submissions buffer up to **5 messages OR 1.5 seconds** (whichever hits first), then flush in parallel (`Promise.allSettled`) with **1 student per API request** — never concatenating multiple students into one prompt.
- **Single-Pass Typed Questions:**
  - `verdict` (`choice`: `allow` | `ask_to_change` | `ban`) — checks username + text together; allows short genuine wishes (`"an xbox"`), flags harmless keyboard smash (`"deifb"`) as `ask_to_change`, and bans slurs/NSFW/bullying/offensive usernames immediately.
  - `quality` (`score`, 3 levels: `0–2`) — sent on Wishlist submissions/edits only.
- **Fail-Closed Thresholds:**
  - Any error, timeout, missing verdict, or HTTP-200 `type: "refusal"` on `verdict` → **`ask_to_change`** (never fails open; safety refusals do not retry).
  - `P(ban) >= 0.30` → **`ban`** (device ID immediately persisted as banned).
  - `P(allow) < 0.80` → **`ask_to_change`**.
  - Otherwise → **`allow`**.
  - **Wishlist Ring Tier:** Gold requires **`P(allow) >= 0.95` AND top quality band (`2`)**; Silver = mid band (`1`) or top band with `P(allow) < 0.95`; Bronze = default (`0`).

---

## 5. Phone Remote Shell & `apps/<id>/remote.js` Hook

The phone remote shell (`stage-server/public/index.html`, `shell.js`, `shell.css`, synced to `stage-server/src/remote-assets.js`) is intentionally **barebones and structural** so frontend styling can be polished independently:

- **Auto-Follow + Sticky Typing:** Automatically switches screens when the presenter changes apps or emits `stage:mode-hint`, **except** while a student is mid-draft (`isTyping === true`), holding their screen with a non-destructive switch banner until they submit or cancel.
- **~1.5s AI Flex Hold + Calibrated Receipt:** Even though System One responds in ~150ms, the phone holds `"[Model Name] is checking your message for inappropriate content..."` for at least `1500ms` so students can read the AI flex, then shows the real `latencyMs`, calibrated `P(allow)%`, ring tier, batch size, and model name.
- **Mounting App-Owned Remotes (`apps/<id>/remote.js`):**
  When an app provides `apps/<id>/remote.js` registering `window.__NOEL_REMOTES[appId] = { mount(el, r) }`, the shell mounts it inside an element with class `app-<appId>` and passes:
  - `r.appId`, `r.user` (`{ userId, username, avatar, grade }`), `r.phase`, `r.reducedMotion`
  - `r.onPhase(fn)`, `r.send(kind, payload)`
  - `r.on`, `r.frame`, `r.timeout`, `r.cleanup` (auto-disposed on screen switch)
  - Core extensions: `r.setTyping(bool)`, `r.onModeration(fn)`, `r.onCandyInbox(fn)`, `r.onUsers(fn)`, `r.modelName`, `r.minHoldMs`.

---

## 6. Quick Commands

See [`stage-server/README.md`](../stage-server/README.md) for full deployment instructions.

```sh
cd stage-server
npm test                      # 58 unit, integration, QR & static checks
npm run loadtest              # 320-phone full assembly stress test
npm run dev                   # local Node relay + phone shell on :8787
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put STAGE_ADMIN_TOKEN
npx wrangler deploy           # deploy to Cloudflare Workers + SQLite DO
```
