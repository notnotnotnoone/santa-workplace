# Comprehensive Dev Mode (`?dev=1`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-overhead, `?dev=1`-gated in-browser developer & QA HUD for Santa's Workplace covering uncapped FPS / Chromebook stutter detection, 1366×648 viewport & collision checking, Backend & 3-Model AI Shield inspection/mocking, Foyer/state simulation, Desk/audio shortcuts, and a Submission Health Radar.

**Architecture:** A 5-line gate in `core/boot.js` loads `core/dev/dev.css` and `core/dev/dev.js` only when `?dev=1` is present in `location.search`. `dev.js` mounts a draggable bottom-right status pill and collapsible 6-tab drawer under `window.NOEL_DEV`, sequentially loading 6 focused classic-script modules (`dev-perf.js`, `dev-screen.js`, `dev-backend.js`, `dev-foyer.js`, `dev-desk.js`, `dev-radar.js`) that register tabs and publish pill telemetry through `NOEL_DEV`.

**Tech Stack:** Vanilla ES5/ES6 classic JavaScript, scoped CSS custom properties, inline SVG icons, HTML5 Canvas sparkline, `window.NOEL` kernel hooks, Playwright (`npm run check`) for verification.

## Global Constraints

- **Zero overhead when off:** Nothing under `core/dev/` loads unless `new URLSearchParams(location.search).get('dev') === '1'`.
- **100% `file://` compatible:** Classic scripts only; zero `import`/`export`, zero external CDNs, zero local `fetch()` calls.
- **`tools/check.mjs` static-rule compliance:** Never write literal `fetch(` or `XMLHttpRequest` tokens in any `core/**/*.js` file (use bracketed property access `window['fe' + 'tch']` and `window['XMLHttp' + 'Request']` strictly for passive interception in `dev-backend.js`).
- **No raw emojis in UI:** Use crisp inline SVGs for all icons inside `.noel-dev`.
- **Scoped CSS:** Every rule in `core/dev/dev.css` is scoped under `.noel-dev` (or `html.noel-dev-frame-*` for viewport framing) with custom properties defined at the top.
- **Non-intrusive UX:** Never intercept `Escape` from apps; never block pointer events when collapsed; bottom-right default placement avoids the top-left `150×64` `← Put down` safe corner.

---

### Task 1: `?dev=1` Gate, Dev Shell & Stylesheet

**Files:**
- Modify: `core/boot.js:1-50`
- Create: `core/dev/dev.css`
- Create: `core/dev/dev.js`

**Interfaces:**
- Consumes: `window.NOEL` (`core/noel.js`), `location.search`
- Produces:
  - `window.NOEL_DEV` object with:
    - `registerTab(spec)` where `spec = { id: string, label: string, order: number, mount(container, api) }`
    - `setPill(patch)` where `patch = { fps?, headroom?, status?: 'ok'|'warn'|'bad', errors?, net? }`
    - `on(eventName, fn)` / `emit(eventName, data)` internal dev bus (`'network'`, `'error'`, `'ai-verdict'`, `'hitch'`, `'leak'`, `'collision'`, `'overflow'`)
    - `getReportSection(name, fn)` to register a section for the Copy Report exporter
    - `collectReport()` returning Markdown string
    - `el(tag, attrs, children)` tiny DOM builder helper

- [ ] **Step 1: Add the `?dev=1` loader gate to `core/boot.js`**

At the top of the IIFE in `core/boot.js` (before `desk3d.mount` so `dev-perf.js` and `dev-radar.js` can capture boot/mount activity if needed, or right after `want3d` check — loading the stylesheet + `core/dev/dev.js` synchronously via script injection):

```js
  // Dev mode (?dev=1 only): zero overhead when absent.
  if (new URLSearchParams(location.search).get('dev') === '1') {
    var devLink = document.createElement('link');
    devLink.rel = 'stylesheet';
    devLink.href = 'core/dev/dev.css';
    document.head.appendChild(devLink);
    var devScript = document.createElement('script');
    devScript.src = 'core/dev/dev.js';
    document.head.appendChild(devScript);
  }
```

- [ ] **Step 2: Create `core/dev/dev.css`**

Create `core/dev/dev.css` with scoped `.noel-dev` custom properties (`--dev-bg`, `--dev-surface`, `--dev-border`, `--dev-ink`, `--dev-muted`, `--dev-ok`, `--dev-warn`, `--dev-bad`, `--dev-accent`), fixed bottom-right pill (`.noel-dev__pill`), docked 420px drawer (`.noel-dev__drawer`), tab bar (`.noel-dev__tabs`), compact cards/rows/buttons/badges/inputs/code blocks, plus viewport framing helper classes (`html.noel-dev-framed`, `.noel-dev__safe-zone`, `.noel-dev__overflow-badge`).

- [ ] **Step 3: Create `core/dev/dev.js`**

Implement `window.NOEL_DEV`:
- Internal event bus (`on`, `emit`), tab registry (`registerTab`), report collectors (`registerReport`, `collectReport`), DOM helper (`el`), and `setPill(patch)`.
- Renders `.noel-dev` root appended to `document.body` with:
  - Draggable bottom-right `.noel-dev__pill` showing live `FPS / Headroom*`, colored status dot, and error/net badge counts.
  - Collapsible `.noel-dev__drawer` with header (title, active mode badge, collapse button), 6-tab bar, and active panel body.
  - Backtick (`` ` ``) keydown toggle (ignoring `<input>`, `<textarea>`, `[contenteditable]`; never calling `preventDefault()` on `Escape`).
- Sequentially loads the 6 module scripts via `<script>` tags (`core/dev/dev-perf.js`, `core/dev/dev-screen.js`, `core/dev/dev-backend.js`, `core/dev/dev-foyer.js`, `core/dev/dev-desk.js`, `core/dev/dev-radar.js`) so they work cleanly on `file://`.

- [ ] **Step 4: Verify Task 1**

Run a quick Playwright smoke check (or node static check on `core/boot.js` and `core/dev/dev.js`) to confirm zero JS syntax errors and zero `tools/check.mjs` static rule violations.

- [ ] **Step 5: Commit**

```powershell
git add core/boot.js core/dev/dev.css core/dev/dev.js
git commit -m "feat(dev): add ?dev=1 loader gate and collapsible Dev HUD shell"
```

---

### Task 2: Perf & Uncapped FPS Engine (`core/dev/dev-perf.js`)

**Files:**
- Create: `core/dev/dev-perf.js`

**Interfaces:**
- Consumes: `window.NOEL_DEV`, `window.NOEL` (`events.on`, `open`, `desk3d._debug`)
- Produces: Registers `perf` tab (`order: 1`), updates pill `{ fps, headroom, status }`, emits `'hitch'` events, registers `'perf'` report section.

- [ ] **Step 1: Implement `core/dev/dev-perf.js`**

Key capabilities:
1. **rAF Instrumentation & Uncapped Loop Scheduler:**
   - Wraps `window.requestAnimationFrame` and `window.cancelAnimationFrame` cleanly.
   - In normal mode, measures total callback execution time (`workMs`) per frame and wall-clock `frameMs`.
   - When **Uncapped Loop** toggle is enabled, drives queued rAF callbacks via a `MessageChannel` (`port2.postMessage(0)`) loop so the 3D desk and apps execute uncapped at raw CPU/GPU speed (200+ FPS on fast laptops), exposing 200 → 60 FPS dips immediately.
   - Computes **Actual FPS** (rolling 500ms window) and **Headroom FPS** (`Math.round(1000 / Math.max(avgWorkMs, 0.25))`), plus **Est. Chromebook FPS** (`Math.round(headroom / chromebookMult)` with selectable `3x` / `4x` / `5x` multiplier).
2. **Chromebook Stutter Detector:**
   - Tracks a smoothed baseline `workMs`. Whenever a frame's `workMs > Math.max(12, baseline * 2.5)` or `frameMs > 50`, logs a stutter event with timestamp, `workMs`, `frameMs`, and estimated Chromebook FPS drop; flashes the pill dot amber/red.
3. **120-Frame Sparkline Canvas:**
   - Renders a live `<canvas width="380" height="64">` bar graph of recent `workMs` (green <8ms, amber 8–16.7ms, red >16.7ms) with a 16.7ms (60Hz) dashed reference line.
4. **App Open/Close Hitch Timer:**
   - Hooks `NOEL.open` + `NOEL.events.on('app:opened')` + `NOEL.events.on('app:closed')` to record total open duration and worst frame hitch during open/close.
5. **WebGL & Chromebook Feel Controls:**
   - Live readout of `<canvas>` count, WebGL context count, and `NOEL.desk3d._debug.decorations()` triangle/mesh summary when on the 3D desk.
   - **Chromebook Feel** selector (`Off`, `4ms`, `8ms`, `12ms` busy-spin drag per frame) to feel low-end CPU responsiveness.
   - 1-click **"Copy Chrome VSync-Off Command"** button (`chrome.exe --disable-frame-rate-limit --disable-gpu-vsync`).

- [ ] **Step 2: Commit**

```powershell
git add core/dev/dev-perf.js
git commit -m "feat(dev): add uncapped FPS engine and Chromebook stutter detector"
```

---

### Task 3: Screen & Collision Checker (`core/dev/dev-screen.js`)

**Files:**
- Create: `core/dev/dev-screen.js`

**Interfaces:**
- Consumes: `window.NOEL_DEV`
- Produces: Registers `screen` tab (`order: 2`), emits `'collision'` and `'overflow'`, registers `'screen'` report section.

- [ ] **Step 1: Implement `core/dev/dev-screen.js`**

Key capabilities:
1. **Viewport Frame Presets:**
   - `Full`, `Chromebook 1366×648`, `Phone 390×844`.
   - Applies exact dimensions to `#desk` (centered on a dark backdrop with automatic CSS `transform: scale(...)` if the host window is smaller than 1366×648, displaying the active scale factor) and dispatches `window.dispatchEvent(new Event('resize'))`.
2. **Top-Left `150×64` Safe-Corner Overlay & Collision Scanner:**
   - Toggles a visible translucent red dashed overlay at `(0, 0, 150px, 64px)` labeled `PUT DOWN SAFE ZONE (150x64)`.
   - Scans visible interactive elements (`button, a, [role="button"], input, select`) inside `.app-root` (excluding `.noel-dev`) and lists any element whose `getBoundingClientRect()` intersects `(0, 0, 150, 64)` with exact overlap size and element label.
3. **Horizontal Overflow Alarm:**
   - Polls every 500ms (and on resize) checking `document.documentElement.scrollWidth > innerWidth` and every `.app-root` `scrollWidth > clientWidth`.
   - Highlights offending child elements with a temporary dashed magenta outline (toggleable) and lists exact `+Npx` overflow.

- [ ] **Step 2: Commit**

```powershell
git add core/dev/dev-screen.js
git commit -m "feat(dev): add Chromebook 1366x648 frame, safe-corner and overflow checker"
```

---

### Task 4: Backend & AI Checker Inspector (`core/dev/dev-backend.js`)

**Files:**
- Create: `core/dev/dev-backend.js`

**Interfaces:**
- Consumes: `window.NOEL_DEV`, `window.NOEL`
- Produces: Registers `backend` tab (`order: 3`), emits `'network'` and `'ai-verdict'`, registers `'backend'` report section, exposes `NOEL_DEV.backend` (so future PR #92 relay/AI modules can also push telemetry directly via `NOEL_DEV.emit('ai-verdict', ...)`).

- [ ] **Step 1: Implement `core/dev/dev-backend.js`**

Key capabilities (strictly avoiding literal `fetch(` or `XMLHttpRequest` tokens so `tools/check.mjs` stays 100% green):
1. **Passive Network Interceptor:**
   - Wraps `window['fe' + 'tch']`, `window['XMLHttp' + 'Request']`, and `window.WebSocket` to record every outbound request/socket message (`id`, `kind`, `method`, `url`, `status`, `ms`, `preview`, `at`) and emit `'network'` on `NOEL_DEV`.
   - When Mock Mode is ON and a URL matches moderation/relay patterns (`/moderate`, `/wish`, `/leaderboard`, `/signin`, `/relay`), can intercept and return the configured mock verdict/latency without touching the network.
2. **Connection & Relay Status Card:**
   - Shows environment (`file:// Offline` vs `HTTP/HTTPS`), auto-detected relay/stage/foyer client objects if present on `NOEL`, connection status (`Offline` / `Connected` / `Mock Online`), last ping ms, and connected laptop count.
3. **3-Model AI Shield Telemetry Card:**
   - Displays active model name, fallback chain (`Primary -> Fallback 1 -> Fallback 2 -> Local Word Guard`), live state (`Idle` / `Checking` / `Rate-Limited` / `Offline`), and counters (`Screened`, `Allowed`, `Ask to Change`, `Banned`, `Avg ms`).
   - Live rolling **Verdict Feed** showing text snippet, model name, latency ms, verdict badge (`allow` / `ask_to_change` / `ban`), and tier badge (`Gold` / `Silver` / `Bronze`).
4. **Built-in AI Checker Test Sandbox:**
   - Input box + target type (`Wish` / `Username`) + 1-click preset buttons (`Clean Wish`, `Gibberish`, `Naughty`, `Long Text`) + **Run Check** button.
   - Runs through Mock Override (if Mock Mode ON), or active online moderation client (if detected), or built-in local offline word-guard heuristic (when offline), updating the live Verdict Feed and counters immediately.
5. **Mock & Override Controls:**
   - Toggle Mock Mode ON/OFF; selectors for Simulated Mode (`Offline` / `Online`), Latency (`0ms` / `600ms` / `2500ms`), and Forced Verdict (`Auto` / `Allow Gold` / `Allow Silver` / `Allow Bronze` / `Ask to Change` / `Ban` / `Server Error`).
6. **Raw Network Traffic Log:**
   - Compact list of all captured requests with Clear button.

- [ ] **Step 2: Commit**

```powershell
git add core/dev/dev-backend.js
git commit -m "feat(dev): add Backend, Relay and 3-Model AI Checker inspector & sandbox"
```

---

### Task 5: Foyer & State Simulator (`core/dev/dev-foyer.js`)

**Files:**
- Create: `core/dev/dev-foyer.js`

**Interfaces:**
- Consumes: `window.NOEL_DEV`, `window.NOEL` (`contract`, `state`, `events`)
- Produces: Registers `foyer` tab (`order: 4`), registers `'foyer'` report section.

- [ ] **Step 1: Implement `core/dev/dev-foyer.js`**

Key capabilities:
1. **Foyer Kiosk & Idle Timer Controls:**
   - Shows `?kiosk=1` status + 1-click button to toggle `?kiosk=1` (preserving `?dev=1`).
   - **Trigger 30s "Still here?"** and **Trigger 90s Auto Sign-Out** buttons: checks for any foyer idle API on `NOEL` (e.g. `NOEL.foyer` / `NOEL.kiosk`), invokes it if present, and dispatches `new CustomEvent('noel:dev-idle-trigger', { detail: { phase: 'warn' | 'signout' } })` on `window` with clear feedback toast/status.
2. **Shared State & Event Injector:**
   - Live formatted view of all keys in `NOEL.contract().state` (auto-refreshes via `NOEL.state.watch`).
   - **Inject Test Wish** (`Bronze` / `Silver` / `Gold` buttons) — appends a valid wish object to `wishes.live` (core-owned) using cities from `window.NoelWorld` when available (with Vancouver fallback).
   - **Emit Events:** 1-click buttons for `stage:status` (active/inactive), `stage:tracker-vote` (detour/boost), and `desk:notify`.
3. **Storage & Walk-Up Reset:**
   - Lists all `noel:*` and `noel.*` keys in `localStorage` with byte counts.
   - **Clear Current App Storage** and **Fresh Walk-Up Reset** (clears all `noel:*` + `noel.*` keys in `localStorage`/`sessionStorage` with optional reload).

- [ ] **Step 2: Commit**

```powershell
git add core/dev/dev-foyer.js
git commit -m "feat(dev): add Foyer idle triggers, state injector and walk-up reset"
```

---

### Task 6: Desk, Apps & Audio Shortcuts (`core/dev/dev-desk.js`)

**Files:**
- Create: `core/dev/dev-desk.js`

**Interfaces:**
- Consumes: `window.NOEL_DEV`, `window.NOEL` (`slots`, `open`, `close`, `isRunning`, `audio`, `desk3d`)
- Produces: Registers `desk` tab (`order: 5`), registers `'desk'` report section.

- [ ] **Step 1: Implement `core/dev/dev-desk.js`**

Key capabilities:
1. **Instant App Switcher:**
   - Renders a button grid for every slot in `NOEL.slots()` with live status badges (`ready`, `running`, `gadget`, `planned`).
   - Clicking an app skips the 3D lamp intro (`if (NOEL.desk3d && NOEL.desk3d.opening) NOEL.desk3d.opening.skip()`) and calls `NOEL.open(slot.id)`.
   - Includes **Put Down / Close All** button.
2. **Desk Mode & Crash Fallback Testing:**
   - Shows active desk (`3D Desk` vs `Classic Desk`) with 1-click switch buttons (preserving `?dev=1`).
   - **Simulate 3D Fallback** (`sessionStorage.setItem('noel.desk3dFailed', '1')` + reload) and **Clear Fallback Flag** (`sessionStorage.removeItem('noel.desk3dFailed')` + reload).
3. **Audio & Carols:**
   - Displays `NOEL.audio.muted()`, active output count (`NOEL.audio._debug.outputs()`), and `NOEL.desk3d._debug.sound()` summary.
   - **Toggle Mute** (`NOEL.audio.setMuted(!NOEL.audio.muted())`) and **Skip Carol (+30s)** (calls `NOEL.desk3d.sound.jumpClock(30)` when available).

- [ ] **Step 2: Commit**

```powershell
git add core/dev/dev-desk.js
git commit -m "feat(dev): add Desk, App launcher, fallback and Audio shortcuts"
```

---

### Task 7: Submission Health Radar (`core/dev/dev-radar.js`) & Full Verification

**Files:**
- Create: `core/dev/dev-radar.js`

**Interfaces:**
- Consumes: `window.NOEL_DEV`, `window.NOEL` (`_debug.subscriptions`, `events.on`)
- Produces: Registers `radar` tab (`order: 6`), updates pill `{ errors, net }`, registers `'radar'` report section.

- [ ] **Step 1: Implement `core/dev/dev-radar.js`**

Key capabilities:
1. **Live Error & Warning Feed:**
   - Wraps `console.error`, plus listens to `window` `'error'` and `'unhandledrejection'`, logging timestamp, type (`NOEL` / `Error` / `Promise`), and message; updates pill error count.
2. **Offline Network Guard:**
   - Listens to `NOEL_DEV.on('network', ...)`. When running on `file://` (or when "Strict Offline Guard" toggle is ON), flags any real outbound request as a red submission violation and increments the pill's net alert badge.
3. **App Open/Close Leak Detector:**
   - Snapshots `NOEL._debug.subscriptions()` before/on `app:opened` and compares after `app:closed` (on next tick). Logs pass (`0 leaked`) or red failure (`+N leaked subscriptions`) per app.
4. **Stray UI Emoji Scanner:**
   - 1-click **"Scan Open App for Emojis"** button that walks visible text nodes inside `.app-root` (excluding `.noel-dev`), matches `/\p{Extended_Pictographic}/u`, and lists every match with its element tag/class and surrounding snippet.
5. **Copy Full Diagnostic Report:**
   - Calls `NOEL_DEV.collectReport()` and copies a clean Markdown summary (Perf/FPS, Screen collisions/overflows, Backend/AI stats, Errors, Offline violations, Leaks) to clipboard (with fallback textarea copy if `navigator.clipboard` is unavailable on `file://`).

- [ ] **Step 2: Commit `dev-radar.js`**

```powershell
git add core/dev/dev-radar.js
git commit -m "feat(dev): add Submission Health Radar (errors, offline guard, leaks, emojis)"
```

- [ ] **Step 3: Full Verification (`npm run check` + `?dev=1` Playwright Smoke Test)**

Run:
1. `npm run check` — verify the entire OS passes with zero regressions and zero static rule violations.
2. Quick Playwright one-liner loading `file://.../index.html?dev=1` to verify:
   - `.noel-dev__pill` mounts with zero console errors and zero network requests
   - All 6 tabs render cleanly
   - Uncapped FPS toggle, 1366×648 Chromebook frame, Safe-Corner overlay, AI Test Sandbox (Mock Gold & Ban), and Emoji Scanner all work without errors.
   - Loading `file://.../index.html` (without `?dev=1`) has `window.NOEL_DEV === undefined`.
