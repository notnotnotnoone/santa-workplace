# Strategic Grade Sled Grand Prix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `apps/sled-grand-prix` on `stage/minigames` (branched off `origin/stage-live`) as a 3rd-person Mario Kart-style 3D downhill sleigh race for Grades 9–12, supporting both live crowd events (`stage:sled-action`) and offline solo/judge play, plus a hidden `?devcrowd=1` simulator.

**Architecture:** Classic-script app (`NOEL.registerApp({ id: 'sled-grand-prix', ... })`) using the global `THREE` library from `vendor/three/three.js`. The 3D scene renders a winding downhill snowy mountain track under northern lights with 4 color-trimmed wooden-and-brass sleighs, snow spray, flying snowballs, aurora shields, boost flames, and a Mario Kart-style chase camera. All timers, resize, audio (`ctx.audio`), keyboard/pointer listeners, and cleanup register through `ctx.*`.

**Tech Stack:** Vanilla JS (classic IIFE, no `import`/`export`), Three.js (`window.THREE`), Web Audio via `ctx.audio`, scoped CSS under `.app-sled-grand-prix`.

**Spec:** Approved design in `sled-grand-prix-design.md` (and `docs/stage-live-plan.md` Section 6.3).

## Global Constraints
- Branch `stage/minigames` off `origin/stage-live`; never touch `main` or other apps.
- Runs 100% offline from `file://` (`index.html`), zero network calls, zero raw `addEventListener`/`requestAnimationFrame`/`AudioContext`.
- Keep top-left `150x64` clear of interactive UI (reserved for Core's Put Down button).
- Scoped CSS under `.app-sled-grand-prix`, colors defined once as custom properties at top of `app.css`.
- `npm run check -- --app sled-grand-prix` must pass with zero errors.

---

### Task 1: Register the App Slot in `core/manifest.js`
- [ ] Add `{ id: 'sled-grand-prix', title: 'Sled Grand Prix', owner: 'gretsky', kind: 'app', object: 'trophy', size: [1120, 700], blurb: 'Mario Kart-style downhill sleigh race for Grades 9–12.', mobile: true }` to `core/manifest.js`.

### Task 2: Build Scoped Styling (`apps/sled-grand-prix/app.css`)
- [ ] Define palette custom properties once on `.app-sled-grand-prix` (midnight snow sky, aurora teal/green, warm lantern gold, and Grade 9 sky-blue, Grade 10 emerald, Grade 11 gold, Grade 12 crimson).
- [ ] Style full-bleed canvas, top HUD (offset from top-left `150x64`), grade rank pills, bottom action callout ticker, solo-mode start/grade-picker overlay, solo action bar (Boost/Sabotage/Shield + steering hint), podium overlay, and hidden `?devcrowd=1` simulator drawer.

### Task 3: Build 3D Downhill Track, Sleighs & Mario Kart Chase Cam (`apps/sled-grand-prix/app.js`)
- [ ] Create Three.js WebGLRenderer (with graceful 2D canvas fallback if WebGL is unavailable) sized via `ctx.onResize`.
- [ ] Build winding downhill mountain spline/track with snowy banks, pine trees, glowing wooden lantern posts, mid-course jump ramps, northern lights sky backdrop, and a glowing Finish arch.
- [ ] Build 4 distinct 3D wooden-and-brass sleighs with grade-colored trim, runner sparks, boost flames, aurora shield dome mesh, and pooled snowballs/snow spray particles.
- [ ] Implement Mario Kart-style chase camera: behind the player's sleigh in solo mode (with drift tilt, boost FOV pull-back, hit shake) and behind the lead pack in crowd mode.

### Task 4: Wire Race Simulation, `stage:sled-action`, Solo Mode, Audio & `?devcrowd=1`
- [ ] Listen to `stage:sled-action` (`boost`, `sabotage`, `shield`) with auto-targeting of 1st place (or 2nd if 1st fires), team-size scaling, comeback rubber-banding, and live callout ticker.
- [ ] Implement Solo/Judge mode: pick Grade 9–12, steer left/right (`ArrowLeft`/`ArrowRight` or `A`/`D` + touch/on-screen steer buttons), trigger Boost/Sabotage/Shield with cooldowns, and race 3 AI sleds.
- [ ] Add subtle Web Audio sleigh bells / boost whoosh / shield chime / snowball thud via `ctx.audio` (with mute toggle and clean `ctx.cleanup`).
- [ ] Add hidden `?devcrowd=1` simulator panel to fire 50–300 simulated phone bursts for stress-testing at 60fps.

### Task 5: Verify Offline & Run `npm run check`
- [ ] Run `npm run check -- --app sled-grand-prix` and inspect `.check/` screenshots.
- [ ] Verify no console errors, clean unmount/cleanup, and smooth 60fps.
