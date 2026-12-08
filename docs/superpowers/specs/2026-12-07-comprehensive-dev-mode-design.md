# Comprehensive Dev Mode (`?dev=1`) Design Spec

**Date:** 2026-12-07
**Status:** Approved for planning
**Scope:** Zero-overhead, `?dev=1`-gated in-browser developer & QA HUD for Santa's Workplace (tuned for the Wonderville foyer Chromebook pivot, offline `file://` grading compliance, uncapped FPS stutter detection, and live Backend / 3-Model AI Shield inspection).

---

## 1. Goals & Non-Goals

### Goals
- **Zero impact when off:** Unless `?dev=1` is present in `location.search`, no dev scripts, stylesheets, hooks, or DOM nodes are loaded or executed.
- **Catch Chromebook stutters on fast laptops:** Measure both actual FPS and per-frame work headroom ("Effective Uncapped FPS") plus provide an optional **Uncapped Loop** toggle so hidden 200→60 FPS drops (which become ~60→10 FPS on weak school Chromebooks) surface immediately.
- **Full Backend & AI Checker visibility:** Inspect live relay/hotspot connection state, raw network traffic, 3-model AI Shield telemetry, run test strings through the AI checker or offline fallback directly from the HUD, and mock latency/verdicts without burning quota.
- **Chromebook viewport & foyer QA:** Preview 1366×648 Chromebook and 390×844 phone viewports, highlight top-left `150×64` `← Put down` button collisions, auto-detect horizontal overflow (e.g. 4px wiggles), and fast-forward foyer idle timers (`?kiosk=1`).
- **Submission safety radar:** Catch console/`[NOEL]` errors, forbidden network requests in offline mode, app open/close subscription leaks, and stray UI emojis.
- **100% `file://` compatible:** Classic scripts only, no ES modules, no `fetch` of local assets, no external CDNs, no raw emojis in the Dev HUD itself, and clean pass on `npm run check`.

### Non-Goals
- No automated CLI test runner (stays strictly an in-browser `?dev=1` HUD).
- No keyboard shortcut activation when `?dev=1` is absent (URL flag only, so judges and foyer visitors cannot trigger it accidentally).
- No modifications to individual apps required — the Dev HUD observes and controls through `window.NOEL`, DOM/WebGL/network instrumentation, and optional auto-detected foyer/backend hooks.

---

## 2. Architecture & File Layout

All dev code lives isolated under `core/dev/`, with a minimal gate in `core/boot.js`:

| File | Purpose |
| --- | --- |
| `core/boot.js` | 5-line gate: if `new URLSearchParams(location.search).get('dev') === '1'`, injects `core/dev/dev.css` and `core/dev/dev.js` (which sequentially loads the modules below). |
| `core/dev/dev.css` | Scoped under `.noel-dev` with its own custom-property palette at the top. High `z-index` (above 3D desk and fullscreen apps), `pointer-events: none` on the wrapper so collapsed/overlay elements never block clicks. |
| `core/dev/dev.js` | Bootstrapper & shell: loads the 6 module scripts in order, renders the draggable bottom-right status pill and collapsible 6-tab drawer, handles `` ` `` (backtick) toggle while `?dev=1` is active, and exposes `window.NOEL_DEV` namespace. Never intercepts `Escape` from apps. |
| `core/dev/dev-perf.js` | **Perf & Uncapped FPS Engine** (Tab 1) |
| `core/dev/dev-screen.js` | **Screen & Collision Checker** (Tab 2) |
| `core/dev/dev-backend.js` | **Backend & AI Checker Inspector** (Tab 3) |
| `core/dev/dev-foyer.js` | **Foyer & State Simulator** (Tab 4) |
| `core/dev/dev-desk.js` | **Desk, Apps & Audio Shortcuts** (Tab 5) |
| `core/dev/dev-radar.js` | **Submission Health Radar** (Tab 6) |

### Isolation & Compatibility Guarantees
- `core/dev/dev.js` runs **only** when `?dev=1`. Normal `index.html`, `index.html?desk=3d`, `index.html?kiosk=1`, and `npm run check` never execute a single line of `core/dev/*`.
- All UI icons inside `.noel-dev` use crisp inline SVGs (zero raw emojis).
- All modules degrade gracefully if optional PR #92/#93 hooks (foyer visitor sign-in, kiosk idle timer, online relay/AI Shield client) are not yet merged on the current branch — showing clear status ("Offline / Not mounted yet") and still supporting mock/simulation controls.

---

## 3. Detailed Module Specifications

### 3.1 Shell & Status Pill (`core/dev/dev.js`)
- **Collapsed Pill (default on load):** Docked bottom-right (`right: 12px; bottom: 12px`, draggable to any corner). Displays:
  - Live **Actual FPS** and **Headroom FPS** (e.g. `60 / 240*`)
  - **Stutter indicator dot** (green = smooth, amber = headroom drop >2.5× or frame >16.7ms, red = hitch >50ms)
  - Compact badge counters for **Errors** and **Network calls** (when non-zero)
- **Expanded Drawer:** 420px wide docked panel (resizable height, scrollable body) with 6 tabs: `Perf`, `Screen`, `Backend`, `Foyer`, `Desk`, `Radar`.
- **Keyboard:** Backtick (`` ` ``) toggles expand/collapse (ignored when focus is in an `<input>`, `<textarea>`, or `[contenteditable]`). `Escape` is never swallowed so app put-down and dialog behavior remain 100% authentic.

### 3.2 Perf & Uncapped FPS Engine (`core/dev/dev-perf.js`)
- **Dual FPS & Work-Time Measurement:**
  - Instruments `window.requestAnimationFrame` on `?dev=1` boot to measure both wall-clock frame interval (`Actual FPS`) and total JS + WebGL callback execution time per frame (`workMs`).
  - Computes **Headroom / Effective Uncapped FPS** = `Math.round(1000 / Math.max(workMs, 0.25))`, smoothed over a short window alongside instantaneous min/peak.
  - **Chromebook Stutter Detector:** Tracks a rolling baseline of `workMs`. Flags a **Chromebook Stutter Warning** whenever `workMs` jumps >2.5× above baseline or exceeds `12ms` (e.g., 4ms → 16ms = 250 → 62 effective FPS, displaying estimated Chromebook equivalent `~15 FPS` using a configurable 4× multiplier).
- **Uncapped Loop Mode Toggle:**
  - When toggled ON, replaces the VSync-bound `requestAnimationFrame` callback driver with a tight `MessageChannel` pump so `ctx.frame` and the 3D desk render loop run uncapped as fast as CPU/GPU allow (showing real 200+ FPS and making 200 → 60 FPS drops unmistakable).
  - Includes a 1-click **"Copy Chrome VSync-Off Flags"** button (`chrome --disable-frame-rate-limit --disable-gpu-vsync`) for optional compositor-level uncapped testing.
- **Rolling 120-Frame Sparkline & Hitch Log:**
  - Compact `<canvas>` bar chart colored green (<8ms), amber (8–16.7ms), red (>16.7ms).
  - Automatic **App Open/Close Hitch Timer:** Hooks `NOEL.open` / `app:opened` / `app:closed` and logs the exact wall-clock + longest-frame hitch in ms for every open and close (e.g., `wishlist-globe open: 312ms max frame`).
- **WebGL & Chromebook Stress:**
  - Displays active `<canvas>` count, WebGL context count, and (when Three.js renderer is accessible via `NOEL.desk3d`) draw calls, triangles, geometries, and textures.
  - **"Chromebook Feel" Simulator Toggle:** Optional toggle that adds calibrated per-frame main-thread drag (`0ms` / `4ms` / `8ms` / `12ms`) so testers can physically feel how responsive clicks and animations stay on a slower Chromebook.

### 3.3 Screen & Collision Checker (`core/dev/dev-screen.js`)
- **Viewport Presets:**
  - `Full` (native window), `Chromebook (1366×648)`, `Phone (390×844)`.
  - Applies a centered framed container around `#desk` (auto-scaled to fit if the host window is smaller than 1366×648, with a clear scale indicator like `1366×648 @ 90%`) and dispatches resize events so `ctx.onResize` and Three.js cameras respond realistically.
- **Top-Left Safe-Corner Overlay (`150×64`):**
  - Toggles a translucent red dashed overlay at `(0, 0, 150px, 64px)` marking core's `← Put down` safe zone.
  - Automatically scans visible interactive elements (`button`, `a`, `[role="button"]`, `input`) inside the active `.app-root` and lists any colliding element with its selector/text and overlap dimensions.
- **Horizontal Overflow Alarm:**
  - Checks `document.documentElement.scrollWidth > clientWidth` and active `.app-root` `scrollWidth > clientWidth` every 500ms (and on resize).
  - Highlights overflowing elements with an outline and displays exact overflow pixels (e.g., `+4px overflow on .po-header`).

### 3.4 Backend & AI Checker Inspector (`core/dev/dev-backend.js`)
- **Connection & Relay Panel:**
  - Displays current environment (`file:// Offline` vs `HTTP/HTTPS`), detected relay/backend endpoint (if configured via `NOEL` / foyer/stage modules), connection state (`Offline` / `Connected` / `Reconnecting` / `Error`), last ping in ms, and connected clients count when available.
- **3-Model AI Shield Telemetry:**
  - Displays active AI model name, fallback chain status, live state (`Idle` / `Checking` / `Rate-Limited` / `Offline`), and counters: **Screened**, **Allowed**, **Ask to Change**, **Banned**, **Avg Latency (ms)**.
  - **Live Verdict Feed:** Rolling list of moderation results showing input preview, model used, latency (ms), verdict (`allow` / `ask_to_change` / `ban`), and tier (`Bronze` / `Silver` / `Gold`).
  - Auto-hooks into any live moderation client exposed on `window` / `NOEL` (or intercepts relay `/moderate` / `/wish` HTTP & WebSocket messages) so it works automatically when PR #92 merges.
- **Built-In AI Checker Test Sandbox:**
  - Input field + mode selector (`Wish` / `Username`) + 1-click preset chips (`Clean Wish`, `Gibberish`, `Naughty`, `Long Text`).
  - Sends through the active online AI moderation endpoint if connected, or through the local offline word guard / mock engine if offline, printing the full structured verdict, tier, model name, and latency in ms.
- **Mock & Override Controls:**
  - Toggle **Mock Mode** (intercepts moderation/sync calls locally in `?dev=1` without hitting real APIs):
    - Simulated mode: `Offline` / `Online`
    - Simulated latency: `0ms` / `600ms` / `2500ms`
    - Forced verdict: `Auto` / `Allow (Gold)` / `Allow (Silver)` / `Allow (Bronze)` / `Ask to Change` / `Ban` / `Server Error`
- **Raw Network Log:**
  - Captures every `fetch`, `XMLHttpRequest`, and `WebSocket` event (method/type, URL, status, duration in ms, truncated response preview) with Clear & Copy buttons.

### 3.5 Foyer & State Simulator (`core/dev/dev-foyer.js`)
- **Foyer Kiosk & Idle Controls:**
  - Shows whether `?kiosk=1` is active, with a 1-click reload link to toggle `?kiosk=1` (preserving `?dev=1`).
  - **Trigger 30s "Still here?"** and **Trigger 90s Auto Sign-Out** buttons: invokes foyer idle hooks if present, or dispatches a documented custom event (`noel:dev-idle-trigger`) and shows clear status if the foyer module isn't on this branch yet.
- **Shared State & Event Injector:**
  - Live JSON tree of all declared `NOEL.contract().state` keys (`wishes.live`, `tracker.delivered`, plus any newly added foyer keys).
  - 1-click buttons:
    - **Inject Test Wish** (Bronze / Silver / Gold, random shared-world city) → appends to `wishes.live` (core-owned)
    - **Emit `stage:status`** / **`stage:tracker-vote`** / **`desk:notify`** (open/core-allowed events)
    - Read-only live inspection for app-owned keys (e.g. `tracker.delivered`) so contract ownership rules are never violated
- **Storage & Walk-Up Reset:**
  - Lists all `noel:*` keys in `localStorage` with byte sizes.
  - **Reset Current App Storage** and **Full Fresh Walk-Up Reset** (clears all `noel:*` `localStorage` + `sessionStorage` keys and optionally reloads).

### 3.6 Desk, Apps & Audio Shortcuts (`core/dev/dev-desk.js`)
- **Instant App Switcher:** Buttons for every slot in `NOEL.slots()` showing status (`ready`, `planned`, `broken`, `running`). Clicking an app skips the 3D lamp intro (`NOEL.desk3d.opening.skip()`) and opens it immediately; includes **Close All / Put Down**.
- **Desk Mode & Fallback Testing:**
  - 1-click switch between `3D Desk` and `Classic Desk` (preserving `?dev=1`).
  - **Simulate 3D Fallback:** Sets `sessionStorage['noel.desk3dFailed'] = '1'` and reloads to verify graceful fallback to Classic Desk; **Clear Fallback Flag** removes it and reloads 3D.
- **Audio & Carols:**
  - Displays shared audio mixer state (initialized / suspended / muted).
  - Quick **Toggle Mute** and **Skip Carol / Jump Clock (+30s)** buttons (using `NOEL.desk3d` sound/carol debug hooks when present).

### 3.7 Submission Health Radar (`core/dev/dev-radar.js`)
- **Live Error & Warning Feed:** Wraps `console.error`, `window.onerror`, and `unhandledrejection` to capture every `[NOEL]` contract violation and runtime crash with timestamp, source, and message. Includes **Copy Report** (formats a clean Markdown summary of perf, errors, network calls, leaks, and collisions).
- **Offline Network Guard:** When running on `file://` (or when "Offline Guard" toggle is ON), any `fetch`, `XHR`, or `WebSocket` call increments the red pill badge and logs a high-priority violation with the exact URL and stack preview.
- **App Open/Close Leak Detector:** Snapshots `NOEL._debug.subscriptions()` on `app:opened` and compares on `app:closed`. Flags any positive delta (leaked state watcher or event listener) in red.
- **Stray UI Emoji Scanner:** Walks visible text nodes inside the active `.app-root` (excluding `.noel-dev`), matches Unicode emoji ranges (`\p{Extended_Pictographic}`), and lists any offending element + snippet so zero raw emojis slip into submission.

---

## 4. Verification Plan

1. **Zero-Impact Check:** Open `index.html` and `index.html?desk=3d` *without* `?dev=1` — confirm `window.NOEL_DEV` is `undefined`, zero `core/dev/*` requests/tags exist, and `npm run check` passes completely.
2. **`file://` Disk Check:** Open `index.html?dev=1` directly from disk — verify all 6 tabs load with zero console errors, zero network calls, and zero raw emojis inside `.noel-dev`.
3. **Feature Smoke Tests:**
   - Toggle **Uncapped Loop** and **Chromebook Feel** → confirm FPS jumps uncapped and stutter graph/warnings respond immediately.
   - Open an app, toggle **1366×648 Chromebook frame**, **Safe-Corner Overlay**, and **Overflow Alarm** → confirm collisions/overflows are detected accurately.
   - Run **AI Test Box** in Mock Mode (Gold, Ask to Change, Ban, 2500ms latency) and verify the verdict feed & stats update cleanly.
   - Open & close apps → verify hitch timing and subscription leak check report cleanly.
   - Click **Copy Report** → verify clean Markdown summary copies to clipboard.
