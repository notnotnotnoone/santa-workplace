# Remove the Weather System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Completely remove the `world.weather` system and planned 3D windowsill barometer across all apps, core, automated checks, and active docs, leaving a crisp, clear Arctic night sky everywhere.

**Architecture:** Remove weather consumers first (each of the three apps), then remove `world.weather` from `core/contract.js`, `core/aurora.js`, `core/desk.js`, `core/shell.css`, and migrate `tools/check.mjs` to a self-contained probe state key, and finally scrub active docs and 3D desk plans. Ordering consumers before core ensures `npm run check` passes cleanly after every single task.

**Tech Stack:** Vanilla classic JS (no ES modules, runs from `file://`), CSS custom properties, WebGL / Three.js, Node.js + Playwright (`tools/check.mjs`).

## Global Constraints

- Runs from a double-clicked `index.html` (`file://`): classic scripts only, no `import`/`export`, no `fetch`/XHR, no CDNs, no network calls.
- CSS rules in apps: every selector scoped under `.app-<id>`; raw colours only in the top palette block on `.app-<id>`.
- Do NOT waste time restyling the classic 2D desk (`core/desk.js`, `core/shell.css`) — it is being replaced by the 3D desk shortly; only strip its weather UI, snow loop, and `world.weather` calls so `npm run check` passes cleanly.
- Keep `NOEL.state` / `ctx.state` machinery working in `core/noel.js`; only remove the `'world.weather'` key from `core/contract.js`.
- Keep Polar Observatory's calm night breeze + ocean surf soundscape, stars, constellations, aurora, daylight cycle, meteors, star trails, optical chart overlay, poster export, and 3D Arctic island intact.
- Leave historical brainstorm notes (`docs/superpowers/specs/2026-12-04-3d-desk-brainstorm-notes.md`) untouched.
- Spec reference: `docs/superpowers/specs/2026-12-05-remove-weather-system-design.md`.

---

### Task 1: Remove weather system from Polar Observatory

**Files:**
- Modify: `apps/polar-observatory/app.js`
- Modify: `apps/polar-observatory/world3d.js`
- Modify: `apps/polar-observatory/app.css`

**Interfaces:**
- Consumes: `ctx` app API (drops `ctx.state.get('world.weather')` and `ctx.state.watch('world.weather', ...)`)
- Produces: `world.render(s)` in `apps/polar-observatory/world3d.js` no longer reads `s.storm` or `s.haze` (uses fixed clear-sky fog `0.00045` and `mistU.value = 1`).

- [ ] **Step 1: Remove weather tokens and suggested-chart styling from `apps/polar-observatory/app.css`**

Delete line 18 (`--obs-cloud: rgba(14, 23, 39, 0.78);`) and lines 327-331:
```css
.app-polar-observatory .po-chart.is-suggested {
  border-color: var(--obs-ice);
  color: var(--obs-ice);
  box-shadow: 0 0 0 4px var(--obs-ice-dim);
}
```

- [ ] **Step 2: Remove `s.storm` and `s.haze` fog/mist multipliers from `apps/polar-observatory/world3d.js`**

Update lines 2041 and 2055-2056 in `apps/polar-observatory/world3d.js`:
```js
    /* s: as above, plus moonDir (east-north-up unit vector), moonLit. */
    world.render = function (s) {
      aim(s, renderer, 2);
      var a = s.aurora, t = s.t;
      hemi.intensity = 0.48 + 0.08 * a;
      var act = auroraActivity(t);
      auroraLight.intensity = 0.12 * a * act;                    // green bounce on the snow follows the display
      var moonUp = s.moonDir && s.moonDir[2] > 0.01;
      if (moonUp) {
        moonLight.position.copy(toT(s.moonDir)).multiplyScalar(100);
        moonLight.intensity = 0.15 + 1.1 * s.moonLit;
      } else {
        moonLight.intensity = 0;
      }
      scene.fog.density = 0.00045;
      mistU.value = 1;
```

- [ ] **Step 3: Remove weather state, clouds, snow, and wind scaling from `apps/polar-observatory/app.js`**

Make the following targeted edits in `apps/polar-observatory/app.js`:

1. Update header comment (lines 8-9) to remove the `world.weather` bullet:
```js
 * 3. The Optical Chart Overlay etches constellation lines and coordinate ticks onto the eyepiece glass.
```
2. Delete the `rng(seed)` helper (lines 258-264 — only used for clouds and flakes in `app.js`; `world3d.js` has its own `rng`).
3. Remove `'cloud'` from the end of line 402 (keep all other tokens on lines 402-406 untouched):
```js
      ['sky', 'sky-horizon', 'ground', 'day', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice', 'amber',
```
4. Remove `weather`, `haze`, and `storm` variables (lines 425-427). Keep `var t = 0;` (used by adaptive 3D quality at lines 2223-2225) and update its comment to `// seconds since mount, for adaptive 3D quality`.
5. Delete `makeClouds(...)`, `clouds`, `flakes`, and `fr` (lines 474-499).
6. Simplify `showPlace()` (lines 700-705):
```js
      function showPlace() {
        coordsEl.textContent = formatCoords(sky.lat, sky.lon);
        titleInput.placeholder = 'The sky over ' + (sky.location === 'pole' ? 'the North Pole' : sky.place);
        canvas.setAttribute('aria-label', 'The night sky above ' + (sky.location === 'pole' ? 'the North Pole, turning around Polaris' : sky.place));
      }
```
7. Simplify the badge / chart section (lines 735-761) — remove `setWeather`, `ctx.state.get('world.weather')`, `ctx.state.watch('world.weather', ...)`, and `.is-suggested`:
```js
      /* ---------------------------------------------------------------- the chart overlay and daylight badge */
      function syncBadge() {
        var text = daylight > 0.6 ? 'Daylight here: the stars are hidden' : '';
        if (badgeEl.textContent !== text) badgeEl.textContent = text;
        badgeEl.hidden = !text;
      }
      syncBadge();

      function setChart(on) {
        chartOn = on;
        chartBtn.setAttribute('aria-pressed', String(on));
        if (calm) chartMix = on ? 1 : 0;
      }
      ctx.on(chartBtn, 'click', function () { setChart(!chartOn); firstTouch(); });
```
8. Simplify `drawStars(dayK)` (lines 1050-1066):
```js
      function drawStars(dayK) {
        for (var i = N - 1; i >= 0; i--) {
          if (!visible(i)) continue;
          var r = radA[i];
          var low = clamp(pAlt[i] / 0.12, 0.25, 1);                 // dimmer near the horizon
          var faint = clamp((magA[i] - 1.2) / 2.6, 0, 1);            // 0 for the brightest stars, 1 for the faintest
          var a = clamp((5 - magA[i]) / 3, 0.35, 1) * low;
          a *= 1 - dayK * (0.8 + 0.2 * faint);                       // sunlight washes the stars out
          if (a < 0.02) continue;
          var size = r * 7;
          g.globalAlpha = a;
          g.drawImage(sprites[sprIdx[i]], px[i] - size / 2, py[i] - size / 2, size, size);
        }
        g.globalAlpha = 1;
      }
```
9. Simplify `drawMoon()` (lines 1098-1130): drop the `dim` parameter and `g.globalAlpha = 1 - dim;`.
10. Delete `drawSnow()` and `drawWeather()` completely (lines 1132-1177).
11. Simplify `drawSun()` (lines 1203-1226): drop the `dim` parameter and `g.globalAlpha = 1 - dim * 0.85;`.
12. In meteor spawning (line 1326): change `if (calm || weather !== 'clear' || daylight > 0.3 || posterOpen) return;` to:
```js
        if (calm || daylight > 0.3 || posterOpen) return;
```
13. Simplify `auroraStrength(poster)` (lines 1364-1369):
```js
      /* Strongest at the Pole, faint in the south; dimmed by daylight. */
      function auroraStrength(poster) {
        var latK = clamp((Math.abs(sky.lat) - 30) / 50, 0.15, 1);
        if (poster) return latK;
        return latK * (1 - daylight * 0.95);
      }
```
14. In `state3d(strength, curtains)` (line 1549): remove `storm: storm, haze: haze,`:
```js
      function state3d(strength, curtains) {
        return {
          r: cam.r, u: cam.u, f: cam.f, S: cam.S, W: W, H: H, insetB: insetB, dpr: dpr, quality: quality3d, t: auroraT,
          aurora: strength, curtains: curtains, moonDir: moonVec, moonLit: phase ? phase.lit : 0,
          calm: calm, eve: isEve()
        };
      }
```
15. In `drawWorld3d` (line 1576): change `hz.addColorStop(0.45, css(veil, 0.55 * (1 - storm * 0.5)));` to:
```js
        hz.addColorStop(0.45, css(veil, 0.55));
```
16. In `drawSky(poster)` (lines 1583-1632): remove `var hz = ...`, `st`, and `drawWeather()`, and update the calls:
```js
        if (cat) {
          projectStars();
          drawFigures(focus, 'brass', 1);
          if (!poster && trailsOn) {
            advanceTrails();
            renderTrails();
            g.save();
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.globalAlpha = 1 - daylight;
            g.drawImage(trailCanvas, 0, 0);
            g.restore();
          }
          drawStars(poster ? 0 : daylight);
        }
        drawSun();
        drawMoon();
        if (!poster) drawMeteors();
        if (!poster && world3dOk('ready') && sky.lat > 80) {
          if (worldIn < 1) drawWorld(aur, daylight);
          drawWorld3d(aur, curtains, worldIn);
        } else drawWorld(aur, poster ? 0 : daylight);
        if (poster) return;
```
17. In `startSound()` (lines 2001-2010): remove `setWind(true);` and delete `function setWind(now) { ... }` (and drop unused `wf: wf, wg: wg,` from the `sound` object; `wf.frequency.value = 420` and `wg.gain.value = 0.1` are already set on lines 1978-1980).
18. In the frame loop (lines 2253-2258): remove the `haze` and `storm` easing lines:
```js
        if (!calm) {
          chartMix += ((chartOn ? 1 : 0) - chartMix) * (1 - Math.exp(-dt * 10));
        }
```

- [ ] **Step 4: Run Polar Observatory check and grep verification**

Run:
```bash
npm run check -- --app polar-observatory
git grep -n -i "world\.weather\|setWeather\|drawWeather\|is-suggested\|obs-cloud" apps/polar-observatory/
```
Expected: `npm run check -- --app polar-observatory` exits 0 with zero errors; `git grep` returns no matches.

- [ ] **Step 5: Commit**

```bash
git add apps/polar-observatory/app.js apps/polar-observatory/world3d.js apps/polar-observatory/app.css
git commit -m "Remove weather system from Polar Observatory"
```

---

### Task 2: Remove weather system from Wishlist Globe

**Files:**
- Modify: `apps/wishlist-globe/app.js:420-475,1042-1072,1386-1400`
- Modify: `apps/wishlist-globe/app.css:124-133`

**Interfaces:**
- Consumes: `ctx` app API (drops `ctx.state.get('world.weather')` and `ctx.state.watch('world.weather', ...)`)
- Produces: Clean Wishlist Globe HUD without `.wg-weather-pill` and scene without snow particle mesh.

- [ ] **Step 1: Remove `.wg-weather-pill` rule from `apps/wishlist-globe/app.css`**

Delete lines 124-132:
```css
.app-wishlist-globe .wg-weather-pill {
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--wg-glass-bg);
  border: 1px solid var(--wg-glass-border);
  font-size: 0.74rem;
  color: var(--wg-ink-muted);
  letter-spacing: 0.01em;
}
```

- [ ] **Step 2: Remove weather pill, snow particles, and `world.weather` watcher from `apps/wishlist-globe/app.js`**

1. Delete line 427 (`'<div class="wg-weather-pill">North Pole sky: clear</div>' +`) and line 471 (`var weatherPillEl = root.querySelector('.wg-weather-pill');`).
2. Delete lines 1042-1071 (the `/* Weather-reactive ambient snow particles */` block through `ctx.state.watch('world.weather', applyWeather);`).
3. Delete lines 1386-1398 (the `/* Ambient snow particles when weather is snow/blizzard */` block inside `ctx.frame`).

- [ ] **Step 3: Run Wishlist Globe check and grep verification**

Run:
```bash
npm run check -- --app wishlist-globe
git grep -n -i "weather\|snowMat\|snowGeo\|snowCount" apps/wishlist-globe/
```
Expected: `npm run check -- --app wishlist-globe` exits 0 with zero errors; `git grep` returns no matches.

- [ ] **Step 4: Commit**

```bash
git add apps/wishlist-globe/app.js apps/wishlist-globe/app.css
git commit -m "Remove weather pill and snow particles from Wishlist Globe"
```

---

### Task 3: Remove weather system from Workshop Telemetry

**Files:**
- Modify: `apps/sprint-telemetry/app.js:592-596`
- Modify: `apps/sprint-telemetry/components.js:385-456,544-547,587,619`

**Interfaces:**
- Consumes: `comp.createGradientASCII(el, ctx)`
- Produces: `createGradientASCII` and `createGradientASCIIFallback` return `{ setScrollPaper: ... }` (without `setWeather`).

- [ ] **Step 1: Remove `setWeather` calls and watcher from `apps/sprint-telemetry/app.js`**

Replace lines 592-595:
```js
        // Full-viewport vivid GradientASCII background (scroll-morphed across all 5 exhibits)
        var asciiApi = comp.createGradientASCII(root.querySelector('.st-bg-ascii'), ctx);
```

- [ ] **Step 2: Replace `weatherCfg` / `setWeather` with fixed constants in `apps/sprint-telemetry/components.js`**

1. Replace line 387 (`var weatherCfg = ...`) and delete `function setWeather(mode) { ... }` (lines 397-401) with:
```js
    var asciiCfg = { speed: 0.55, flow: 0.48, flicker: 0.14, opacity: 0.96 };
```
2. Update the four `weatherCfg.*` reads (lines 425, 426, 454, 546) to `asciiCfg.*`.
3. Update both return statements:
   - Line 587: `return { setScrollPaper: setScrollPaper };`
   - Line 619: `return { setScrollPaper: function (top) { scrollPx = top || 0; } };`

- [ ] **Step 3: Run Workshop Telemetry check and grep verification**

Run:
```bash
npm run check -- --app sprint-telemetry
git grep -n -i "weather" apps/sprint-telemetry/
```
Expected: `npm run check -- --app sprint-telemetry` exits 0 with zero errors; `git grep` returns no matches.

- [ ] **Step 4: Commit**

```bash
git add apps/sprint-telemetry/app.js apps/sprint-telemetry/components.js
git commit -m "Remove weather hook from Workshop Telemetry"
```

---

### Task 4: Remove `world.weather` from core and update `tools/check.mjs`

**Files:**
- Modify: `core/contract.js`
- Modify: `core/aurora.js`
- Modify: `core/desk.js`
- Modify: `core/shell.css`
- Modify: `tools/check.mjs`

**Interfaces:**
- Consumes: Clean apps (Tasks 1–3) that no longer read or watch `world.weather`.
- Produces: `core/contract.js` declares `state: {}` (no `world.weather`); `NOEL.aurora.mount(canvas)` renders at constant full intensity `1.0`; `tools/check.mjs` tests `ctx.state.watch` lifecycle using a self-declared `'check.probe'` key and uses `'Music Box'` in `FULL_ROSTER`.

- [ ] **Step 1: Remove `world.weather` from `core/contract.js`**

Update `NOEL.declare` in `core/contract.js`:
```js
NOEL.declare({
  state: {
    // Declare shared state keys here as needed (owner, default, doc, and optional values/type).
  },

  events: {
    'app:opened': {
      from: ['core'],
      payload: '{ id: string }',
      doc: 'A window for app `id` was opened.'
    },
    'app:closed': {
      from: ['core'],
      payload: '{ id: string }',
      doc: 'A window for app `id` was closed.'
    },
    'desk:notify': {
      payload: '{ title: string, body?: string }',
      doc: 'Show a toast on the desk. Any app may emit. Keep it short and rare.'
    }
  }
});
```

- [ ] **Step 2: Remove weather dimming from `core/aurora.js`**

1. Line 4 header comment: drop `Dims with world.weather.`
2. Line 18 shader uniform: remove `uniform float uIntensity;`
3. Line 68 shader line: change `col += aur * uIntensity * (1.0 + 0.9 * near);` to:
```js
    '  col += aur * (1.0 + 0.9 * near);',
```
4. Delete line 95 (`var INTENSITY = { clear: 1.0, snow: 0.6, blizzard: 0.18 };`).
5. Line 116 uniform list: remove `'uIntensity'`.
6. Delete lines 135-136 (`var intensity = ...`, `var targetIntensity = ...`).
7. In `draw(now)`: delete `intensity += ...` (line 147) and `gl.uniform1f(u.uIntensity, intensity);` (line 152).
8. Delete lines 200-203 (`NOEL.state.watch('world.weather', ...);`).

- [ ] **Step 3: Strip weather buttons and snowfall loop from `core/desk.js` (minimal cleanup)**

1. Line 3 header comment: drop `snowfall,`.
2. Delete lines 10-14 (`var WEATHER = [...]`).
3. Delete line 34 (`'<div class="topbar__weather" role="group" aria-label="Weather"></div>' +`) and line 43 (`mountWeather(desk.querySelector('.topbar__weather'));`).
4. Delete `function mountWeather(group) { ... }` (lines 222-240).
5. In `mountFx` (lines 288-455):
   - Update comment on line 288 to `/* ------------------------------------------------------------------ fx: sparks, shooting stars */`.
   - Delete `flakes`, `target`, `wind`, `COUNTS`, `WIND`, `flake(anywhere)`, and `setWeather(value)`.
   - On line 376, replace `if (NOEL.state.get('world.weather') !== 'blizzard') shootingStar();` with `shootingStar();`.
   - Delete the `// snow` loop (lines 382-397).
   - On line 438, change `if (!flakes.length && !sparks.length && !stars.length && !ambient)` to `if (!sparks.length && !stars.length && !ambient)`.
   - Delete lines 452-453 (`setWeather(...)` and `NOEL.state.watch('world.weather', setWeather);`).

- [ ] **Step 4: Remove unused weather CSS from `core/shell.css`**

1. Delete line 195 (`.topbar__weather { display: flex; gap: var(--space-1); }`).
2. Delete lines 206-221 (`.chip`, `.chip:hover`, `.chip[aria-pressed="true"]`).
3. Delete line 761 (`.chip { padding: var(--space-1) var(--space-2); font-size: var(--text-xs); }`).

- [ ] **Step 5: Update `tools/check.mjs` self-test and `FULL_ROSTER`**

1. Line 242: change `['Boombox', 'gadget'], ['Barometer', 'gadget'],` to:
```js
  ['Boombox', 'gadget'], ['Music Box', 'gadget'],
```
2. Lines 510-560 (kernel self-test): declare a temporary `'check.probe'` state key and watch/toggle it instead of `'world.weather'`:
```js
      const base = NOEL._debug.subscriptions();
      const hits = { watch: 0, event: 0, frame: 0, resize: 0 };
      NOEL.declare({ state: { 'check.probe': { owner: 'core', default: 'a', values: ['a', 'b'] } } });
      NOEL.defineSlots([{ id: 'check-kind-default', title: 'k', owner: 'core' }]);
      const def = NOEL.slots().find((s) => s.id === 'check-kind-default');
      if (!def || def.kind !== 'app') out.push(`a slot without kind should default to 'app' (got ${def && def.kind})`);
      NOEL.defineSlots([{ id: 'check-probe', title: 'Check probe', owner: 'core', size: [320, 220] }]);
      NOEL.registerApp({
        id: 'check-probe',
        mount(root, ctx) {
          root.textContent = 'probe';
          ctx.state.watch('check.probe', () => hits.watch++);
          ctx.events.on('desk:notify', () => hits.event++);
          ctx.frame(() => hits.frame++);
          ctx.onResize(() => hits.resize++);
          ctx.on(window, 'resize', () => {});
          ctx.interval(() => {}, 1000);
          ctx.store.set('k', { a: 1 });
          if (!ctx.store.get('k', null) || ctx.store.get('k', null).a !== 1) out.push('ctx.store round-trip failed');
          ctx.store.remove('k');
          if (NOEL.audio._debug.outputs() !== 0) out.push('an audio output existed before any app asked for one');
          if (NOEL.audio.master !== null) out.push('an AudioContext existed before any app asked for one');
          const a = ctx.audio;
          if (!(a.context instanceof AudioContext)) out.push('ctx.audio.context is not an AudioContext');
          if (a.output.context !== a.context) out.push('ctx.audio.output is not on the shared context');
          if (ctx.audio !== a) out.push('ctx.audio is not stable across reads');
          if (NOEL.audio._debug.outputs() !== 1) out.push('ctx.audio did not create exactly one output');
        },
      });
      const before = NOEL.state.get('check.probe');
      const title = document.title;
      NOEL.open('check-probe');
      if (NOEL.host === NOEL.fullscreen) {
        if (!document.querySelector('.stage .app-check-probe')) out.push('the App did not open in the full-screen stage');
        if (document.title !== "Check probe · Santa's Workplace") out.push(`document.title is "${document.title}" while open`);
      }
      NOEL.state.set('check.probe', before === 'b' ? 'a' : 'b');
      NOEL.events.emit('desk:notify', { title: 'Kernel self-test', body: 'Ignore me.' });
      // At least 300 ms, then up to 3 s for two frames: the 3D desk draws only a few fps in headless software WebGL.
      const t0 = performance.now();
      const since = () => performance.now() - t0;
      while (since() < 3000 && (since() < 300 || hits.frame < 2 || hits.resize < 1)) await wait(50);
      if (hits.watch !== 1) out.push(`ctx.state.watch fired ${hits.watch}x (expected 1)`);
      if (hits.event !== 1) out.push(`ctx.events.on fired ${hits.event}x (expected 1)`);
      if (hits.frame < 2) out.push('ctx.frame did not run');
      if (hits.resize < 1) out.push('ctx.onResize did not fire');
      NOEL.close('check-probe');
      NOEL.state.set('check.probe', before);
```

- [ ] **Step 6: Run full site check**

Run:
```bash
npm run check
```
Expected: Exits 0 with zero errors across classic and 3D desks, all viewports, all three apps, and kernel self-tests.

- [ ] **Step 7: Commit**

```bash
git add core/contract.js core/aurora.js core/desk.js core/shell.css tools/check.mjs
git commit -m "Remove world.weather from core and migrate check probe"
```

---

### Task 5: Scrub active docs, templates, and 3D desk plans + final verification

**Files:**
- Modify: `AGENTS.md`
- Modify: `CONTEXT.md`
- Modify: `docs/desk-concept.md`
- Modify: `resources/how-we-work.md`
- Modify: `.github/ISSUE_TEMPLATE/1-app-idea.yml`
- Modify: `docs/templates/brief.md`
- Modify: `docs/superpowers/specs/2026-12-04-3d-desk-design.md`
- Modify: `docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md`
- Modify: `docs/superpowers/plans/2026-12-05-desk-phase-3-style-pass.md`

**Interfaces:**
- Consumes: Final post-removal core/app behavior from Tasks 1–4.
- Produces: Active docs and 3D desk specs/plans with zero references to `world.weather` or the cancelled barometer.

- [ ] **Step 1: Update team guides and templates**

1. `AGENTS.md` (lines 118-120): replace the `world.weather` snippet with a generic example:
```js
    // Shared state: read anything declared in core/contract.js, set only keys you own, watch for changes
    const value = ctx.state.get('some.key');
    ctx.state.watch('some.key', (now, before) => { /* react */ });
```
2. `CONTEXT.md` (line 41): change `(the boombox plays carols, the barometer sets the weather)` to `(the boombox plays carols)`.
3. `docs/desk-concept.md` (line 29): change `(the boombox plays carols; the barometer sets the weather)` to `(the boombox plays carols)`.
4. `resources/how-we-work.md` (line 28): change `like the barometer` to `like the boombox`.
5. `.github/ISSUE_TEMPLATE/1-app-idea.yml` (line 26): change `(weather, notifications, other apps, audience phones)` to `(notifications, other apps, audience phones)`.
6. `docs/templates/brief.md` (line 11): change `other apps, the weather, notifications, audience` to `other apps, notifications, audience`.

- [ ] **Step 2: Remove barometer and `world.weather` from active 3D desk design & phase-3 docs**

1. `docs/superpowers/specs/2026-12-04-3d-desk-design.md`:
   - Line 40: delete `- The Sky follows \`world.weather\` (clear / snow / blizzard) as today.` (and on line 37, change `Snow and shooting stars move into the Sky.` to `Shooting stars move into the Sky.`).
   - Line 54: change `a windowsill row (Decorations such as the clock, plus the barometer)` to `a windowsill row (Decorations such as the clock)`.
   - Line 64: delete `- **Weather chips → the barometer**, a core-owned **Gadget** that sets \`world.weather\`.`
   - Line 75: change `(barometer sets the weather, boombox plays carols)` to `(boombox plays carols)`.
   - Line 84: change `(the barometer, the boombox, the test Objects)` to `(the boombox, the test Objects)`.
   - Line 245 (Phase 2 table row): drop `barometer sets the weather;`.
   - Line 321 (step 2.2 table row): drop `; the barometer driving \`world.weather\`` and update the checkpoint to `CP: the test Gadget knob (reads clearly, turns cleanly)`.
2. `docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md` (line 63): change `Inspect, the barometer, the clock and search` to `Inspect, the clock and search`.
3. `docs/superpowers/plans/2026-12-05-desk-phase-3-style-pass.md` (line 36): change `(Inspect, barometer, clock, search)` to `(Inspect, clock, search)`.

*(Leave `docs/superpowers/specs/2026-12-04-3d-desk-brainstorm-notes.md` untouched as historical record.)*

- [ ] **Step 3: Run repo-wide grep, full check, and pack build**

Run:
```bash
git grep -n -i "world\.weather\|topbar__weather\|wg-weather-pill\|barometer" -- ':!vendor/**' ':!docs/superpowers/specs/2026-12-04-3d-desk-brainstorm-notes.md' ':!docs/superpowers/specs/2026-12-05-remove-weather-system-design.md' ':!docs/superpowers/plans/2026-12-05-remove-weather-system.md'
npm run check
npm run pack
```
Expected:
- `git grep` returns zero matches.
- `npm run check` exits 0 with zero errors.
- `npm run pack` builds `dist/` cleanly with exit code 0.

- [ ] **Step 4: Commit**

```bash
git add AGENTS.md CONTEXT.md docs/desk-concept.md resources/how-we-work.md .github/ISSUE_TEMPLATE/1-app-idea.yml docs/templates/brief.md docs/superpowers/specs/2026-12-04-3d-desk-design.md docs/superpowers/specs/2026-12-05-desk-phase-3-style-design.md docs/superpowers/plans/2026-12-05-desk-phase-3-style-pass.md
git commit -m "Remove weather and barometer references from active docs and plans"
```
