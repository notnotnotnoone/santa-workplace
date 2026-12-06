# Remove the Weather System: Design

**Date:** 2026-12-05
**Status:** Approved for implementation
**Branch:** `remove_weather_system`

## 1. Problem & Goal

The `world.weather` system (`clear` / `snow` / `blizzard`) was added in the very first draft of Santa's Workplace and survived out of inertia without serving a real purpose. Visually it drops plain white dots onto the 2D desk, hides the Polar Observatory's stars, adds an uninformative `"North Pole sky: clear"` pill to Wishlist Globe, and adds an unnoticeable wave-speed tweak to Workshop Telemetry. On the upcoming 3D desk, it also creates extra Phase 2 work (a windowsill barometer Gadget nobody asked for).

**Goal:** Perform a full clean sweep (**Approach A**) that removes the weather system completely across core, the three existing apps, the automated check, and active documentation/plans — leaving a crisp, clear Arctic night sky everywhere (northern lights, stars, shooting stars, and click sparks; zero falling snow particles).

## 2. Decisions & Scope

- **Full removal, no replacement.** Remove `world.weather` from `core/contract.js` rather than hiding or stubbing it. Keep `NOEL.state` / `ctx.state` machinery intact in `core/noel.js` so future shared state keys still work when needed.
- **Pure crisp Arctic night.** No permanent ambient snowfall on the desk or inside apps. Keep the aurora at full intensity (`1.0`), keep shooting stars and click sparks on the classic desk, and keep Polar Observatory's calm night breeze + ocean surf soundscape and horizon mist.
- **Minimal touch on the classic 2D desk.** The 2D landing page (`core/desk.js`, `core/shell.css`) is scheduled to be replaced by the 3D desk very soon. Do not spend effort restyling or polishing the 2D desk; only remove its weather UI, snow particle loop, and `world.weather` reads/watches so `npm run check` stays green until the 2D desk is deleted.
- **Clean all three existing apps.** Remove dead weather hooks, UI elements, and visual/audio storm code from `polar-observatory`, `wishlist-globe`, and `sprint-telemetry`.
- **Cancel the 3D desk barometer.** Remove the barometer Gadget and `world.weather` requirements from active docs and the 3D desk design/plans so neither teammates nor future agents accidentally build it. Leave historical dated brainstorm notes (`docs/superpowers/specs/2026-12-04-3d-desk-brainstorm-notes.md`) untouched as historical record.
- **Coordinate with open branches.** Because `world.weather` is removed outright, any unmerged teammate branch (e.g., `santa-tracker`) that reads or watches `world.weather` will log a `[NOEL]` undeclared-state error on merge; announce the removal with a one-line heads-up in the team Meet.

## 3. Component-by-Component Design

### 3.1 Core (`core/contract.js`, `core/aurora.js`, `core/desk.js`, `core/shell.css`)
- **`core/contract.js`**: Remove `'world.weather'` from `NOEL.declare({ state: { ... } })`, leaving `state: {}` (with a brief comment explaining that shared state keys can be declared here as needed). Keep all existing `events` (`app:opened`, `app:closed`, `desk:notify`).
- **`core/aurora.js`**: Remove the `INTENSITY` weather map, `targetIntensity` / `intensity` smoothing, the `NOEL.state.get('world.weather')` / `NOEL.state.watch('world.weather', ...)` calls, and the `uIntensity` shader uniform (multiply `aur` by `1.0` directly, i.e., `col += aur * (1.0 + 0.9 * near);`). Update header comment.
- **`core/desk.js`** (minimal cleanup for green check):
  - Remove `WEATHER` array, `<div class="topbar__weather" ...></div>` markup, `mountWeather()` function, and `mountWeather(...)` call.
  - In `mountFx`: remove `flakes`, `target`, `wind`, `COUNTS`, `WIND`, `flake()`, `setWeather()`, the snow render loop, and `NOEL.state.get/watch('world.weather')`. Unconditionally allow shooting stars (`shootingStar()` without checking weather).
- **`core/shell.css`**: Remove `.topbar__weather` and `.chip` rules (including the mobile `.chip` rule) since weather chips were their sole consumer.

### 3.2 Apps
- **`apps/polar-observatory/`** (`app.js`, `world3d.js`, `app.css`):
  - Keep everything that makes the observatory shine: star catalogue, constellations, GPU/2D aurora, daylight cycle, Moon & Sun, meteors, star trails, optical chart overlay (`chartBtn`), poster export, 3D Arctic island + snowy owl + polar bear + horizon mist, and the gentle wind + ocean waves + star chime audio.
  - Remove weather state and storm visuals/audio: `weather`, `haze`, `storm`, `rng()` helper (only used for clouds and flakes in `app.js`), `makeClouds()`, `clouds`, `flakes`, `setWeather()`, `ctx.state.get/watch('world.weather')`, `drawSnow()`, `drawWeather()`, `setWind()` (the base wind filter `420 Hz` and gain `0.1` are already initialized in `startSound()`), storm/haze dimming factors in `drawStars()`, `auroraStrength()`, `drawFigures()`, `drawSun()`, `drawMoon()`, `drawWorld3d()`, trail alpha, and `state3d()`.
  - Simplify `syncBadge()` to only show `'Daylight here: the stars are hidden'` when `daylight > 0.6`.
  - Simplify `showPlace()` aria-label (no weather suffix) and `setChart()` (remove `.is-suggested` toggle).
  - Remove unused `--obs-cloud` token and `.po-chart.is-suggested` CSS rule from `apps/polar-observatory/app.css` and `'cloud'` from the token list in `apps/polar-observatory/app.js`.
  - In `apps/polar-observatory/world3d.js`: fix `scene.fog.density = 0.00045` and `mistU.value = 1` (removing `s.storm` and `s.haze` multipliers) and update the `world.render` comment.
- **`apps/wishlist-globe/`** (`app.js`, `app.css`):
  - Remove `<div class="wg-weather-pill">North Pole sky: clear</div>` from DOM template, `weatherPillEl` variable, and `.app-wishlist-globe .wg-weather-pill` CSS rule.
  - Remove the ambient snow particle geometry/material/mesh (`snowCount`, `snowPos`, `snowGeo`, `snowMat`), `currentWeather`, `applyWeather()`, `ctx.state.get/watch('world.weather')`, and the per-frame snow animation block.
- **`apps/sprint-telemetry/`** (`app.js`, `components.js`):
  - In `apps/sprint-telemetry/app.js`: remove `asciiApi.setWeather(...)` and `ctx.state.watch('world.weather', ...)`.
  - In `apps/sprint-telemetry/components.js`: replace mutable `weatherCfg` / `setWeather()` with fixed clear-mode constants (`speed = 0.55`, `flow = 0.48`, `flicker = 0.14`, `opacity = 0.96`), and remove `setWeather` from the returned API of both `createGradientASCII` and `createGradientASCIIFallback`.

### 3.3 Automated Check (`tools/check.mjs`)
- **Kernel self-test (`check.mjs:510-565`)**: Because `world.weather` no longer exists in `core/contract.js`, declare a temporary self-test state key inside the probe (`NOEL.declare({ state: { 'check.probe': { owner: 'core', default: 'a', values: ['a', 'b'] } } })`) and watch/toggle `'check.probe'` instead of `'world.weather'`. This preserves full regression coverage of `ctx.state.watch` delivery and post-close subscription cleanup.
- **3D full-roster layout test (`check.mjs:242`)**: Rename the dummy `['Barometer', 'gadget']` entry in `FULL_ROSTER` to `['Music Box', 'gadget']` so the 14-spot layout check still validates 8 Apps, 4 Toys, and 2 Gadgets without referencing the cancelled barometer.

### 3.4 Active Documentation & Templates
Update active docs so future teammates and AI agents do not reference `world.weather` or plan a barometer:
- `AGENTS.md`: Update the `NOEL.registerApp` code snippet to show a generic example (`ctx.state.get('...')` / `ctx.state.watch('...', ...)`) rather than `world.weather`.
- `CONTEXT.md`: Update the **Gadget** definition example (drop `the barometer sets the weather`; keep the boombox example).
- `docs/desk-concept.md`: Update the **Gadget** table row (drop `the barometer sets the weather`).
- `resources/how-we-work.md`: Update the **Object** bullet example (replace `like the barometer` with `like the boombox`).
- `.github/ISSUE_TEMPLATE/1-app-idea.yml` and `docs/templates/brief.md`: Remove `weather` from the cross-app connections prompt hints.
- `docs/superpowers/specs/2026-12-04-3d-desk-design.md`, `docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md`, and `docs/superpowers/plans/2026-12-05-desk-phase-3-style-pass.md`: Remove the barometer Gadget and `world.weather` references from Phase 2 scope, windowsill notes, and parallel-work notes.

## 4. Verification & Error Handling

- **Zero undeclared-state errors:** `NOEL` logs `[NOEL]` errors whenever any code reads, writes, or watches an undeclared state key, and `npm run check` fails on any console error.
- **Full automated check:** Run `npm run check` (covers both classic and 3D desks at laptop `1366x768` and projector `1920x1080`, all registered apps, leak probe, contract checks, and `file://` compliance).
- **Repo-wide grep check:** Verify zero remaining occurrences of `world.weather`, `topbar__weather`, `wg-weather-pill`, or active `barometer` references outside historical brainstorm notes and this removal spec/plan.
- **Build check:** Run `npm run pack` to confirm the distributable bundle builds cleanly.
