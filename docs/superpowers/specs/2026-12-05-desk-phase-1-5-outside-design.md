# Phase 1.5: the Outside

**Status:** design approved in conversation, awaiting Daniel's read of this doc · **Date:** 2026-12-05 · **Submission:** Tuesday 2026-12-08
**Words:** [CONTEXT.md](../../../CONTEXT.md) is the glossary; this doc uses its terms exactly (**Cabin**, **Outside**, **Sky**).
**Parent design:** [2026-12-04-3d-desk-design.md](2026-12-04-3d-desk-design.md). This phase sits between phase 1 (the desk stands) and phase 2 (the desk works).

## 1. What we're building

The window in the back wall shows the **Outside**: the Polar Observatory's North Pole as seen from inside Santa's **Cabin**, the A-frame already modelled in that app. The room around the **Desk** is the inside of that Cabin, and the window is one of its panes. Anyone who has seen the lit Cabin window in the Polar Observatory app has looked at this Desk from outside.

This replaces the temporary "PLACEHOLDER" stamp (`skyStamp()` in `core/desk3d/room.js`) that phase 1 left in the window, and fulfils the parent design's "until the Sky is overhauled" note (§3). Like the rest of the 3D desk it sits behind `?desk=3d`; today's desk is untouched.

## 2. Decisions

| Decision | Choice | Rejected |
| --- | --- | --- |
| What the window shows | The observatory's **full** North Pole (snow, sea, ice, lantern, wildlife, **Sky**) | Sky only; a baked panorama |
| Where the window sits | Inside Santa's **Cabin** | The app's own eye on the rise; a new building |
| Words | **Outside** = whole window view; **Sky** = aurora, stars and moon overhead; **Cabin** = the room | Widening "Sky" to mean everything |
| Code sharing | The desk loads `apps/polar-observatory/world3d.js` and `arctic-assets.js` **in place**, one shared copy | Forking into core; moving into core |
| Performance priority | The **Outside degrades first**; the desk stays at 60fps | Full quality always; one device test at load |
| Stars | **Made-up** procedural stars | Real catalog stars; full observatory sky parity |

**Known gap, accepted:** because the stars are made-up and the observatory's own stars live inside its `app.js` (a 2D canvas script tied to its window, not loadable alone), the window and the observatory show different skies. Everything else (aurora, sea, ice, light) is the same code and matches.

## 3. How the Outside is built

### Source
- The desk loads `world3d.js` and `arctic-assets.js` from `apps/polar-observatory/` after the desk first shows, and builds the world one piece per frame the way the app does.
- `create()` in `world3d.js` gains **add-only options**: a target canvas, a size, a camera supplied by the desk, and a viewpoint at the Cabin window. With none set, the app behaves exactly as before. The PR says plainly that it touches Jeramy's file, and he is told.
- By convention the desk uses only those two files' public globals (`POLAR_OBSERVATORY_WORLD3D`, `POLAR_OBSERVATORY_ARCTIC`) and `create()` options, nothing internal.

### Drawing
- The Outside draws to its own canvas (or canvases) **behind** the transparent desk canvas, as the Sky does today, and is fitted to the window's on-screen box every frame (as `fitSkyToWindow()` does now). The wall and frame crop it.
- **Camera: rotation-only.** It copies the Seat's head yaw and pitch, and its focal length comes from the Seat camera's, scaled by `OUTSIDE.zoom` (0.7: a deliberate cheat, because a real window here only spans about 14 degrees of sky, too little to show sea and aurora together; Daniel ruled a believable view beats a faithful one). The world is hundreds of metres away, so a full portal projection would add cost for almost no visible parallax. Which way the window faces (the azimuth) is chosen at checkpoint 1.5.2 from screenshots.
- It renders at the window's on-screen pixel size, device pixel ratio capped at 1.

### What the desk adds itself
- **Stars:** a small procedural star field in the Outside.
- **Moon:** a plain disc at a fixed phase, placed where the world's moonlight already comes from, so the water highlights make sense.
- **Weather** (the Outside follows `world.weather`, so the 3D desk does not regress from today's Sky):
  - aurora strength: clear 1.0, snow 0.6, blizzard 0.18 (the numbers `core/aurora.js` uses now);
  - mist: denser in snow and blizzard, through the world's own mist and fog controls (add-only setters where none exist);
  - falling snow: a thin layer, the lowest priority; only haze ships if it threatens the budget.

### Staying fast
- **Degrade ladder**, Outside first, desk never: full → reduced resolution at about 30fps → no wildlife and simpler water → a frozen still.
- It steps down when the desk's own frame time stays over budget for about 2 seconds. It **never steps back up** on its own, so it cannot flicker. A software renderer (the world's `world.software` flag) starts at the lowest level.
- The Outside is **paused while an App is open or the tab is hidden**, and resumes on Put down, as the Sky does today. Teardown disposes every geometry, texture, render target and context.

### Fallback
If WebGL, the world build, or the check fails, the old `core/aurora.js` canvas shows in the window with **no stamp**. The old 2D desk keeps using `core/aurora.js` unchanged until phase 3 deletes it.

## 4. Steps and checkpoints

Tiers follow the parent design's A–D table.

| Step | CP | Claude Code | Antigravity |
| --- | --- | --- | --- |
| 1.5.1 Plumbing: load in place, add-only `create()` options, fitted canvas, head-following camera, delete the stamp, fall back to the old aurora | | Sonnet 5.5 · high | Hydrogen · High |
| 1.5.2 Framing and look: pick the viewpoint and azimuth; tune exposure so the Outside reads through the window next to the placeholder room, and on a projector | **CP: the Outside from the Cabin window** (direction, sea against sky, crop) | Opus 5.5 · xhigh | Neon · Extra |
| 1.5.3 Made-up stars, moon, weather response | **CP: clear, snow and blizzard side by side** | Opus 5.5 · high | Neon · High |
| 1.5.4 Degrade ladder, pause while an App is open, dispose, check budgets, doc rewording | | Sonnet 5.5 · high | Hydrogen · High |

Main agent: Opus 5.5 · high (Claude Code) or Neon · High selected directly (Antigravity), as for phases 1–7. The branch is cut from `origin/main`, which already has phase 1 (#19) and the observatory (#10).

## 5. Checks

`npm run check` runs headless on a software renderer, so it drives the Outside at the lowest ladder level. It checks:
- no console errors, and no leaks after Put down and after closing the desk;
- the desk screenshots (`.check/<id>-3d-*.png`) show the Outside, not the stamp;
- proxy budgets for the Outside: render size, draw calls and triangles;
- that the Polar Observatory app itself still passes `npm run check -- --app polar-observatory` unchanged.

Real 60fps is tested by hand on a school laptop and the projector, as the parent design requires.

## 6. Done when

- `index.html?desk=3d` shows the North Pole through the window, turning with the head, with no PLACEHOLDER.
- Changing the weather changes the Outside.
- Opening an App stops the Outside; putting it down resumes it.
- `npm run check` passes and the Polar Observatory app is unchanged.
- It has been hand-tested at 60fps on a school laptop and the projector.

## 7. Risks

- **Frame rate** on old laptops and the projector: the degrade ladder, and the hand test.
- **WebGL contexts:** the world uses two (world and aurora) plus the desk's one; fine for browsers, but dispose must be exact.
- **Load size:** about 220 KB of extra scripts and maps, loaded lazily behind the opening.
- **Merge conflicts:** Jeramy keeps editing `world3d.js`, so the edits stay small, add-only and flagged to him.
- **Deadline:** Tuesday 2026-12-08. If time runs out, stop after 1.5.2: the Outside is already on screen and the fallback covers the rest.

## 8. Out of scope

The Cabin interior (placeholder walls until the style pass), real constellations, star names and trails, changing the Seat's framing (the window itself was made about 3x bigger during the build, at Daniel's request: 1.24 m by 0.48 m became 2.6 m by 0.72 m, about 3.6:1; `ROOM.window` in `core/desk3d/room.js`), and the lamp opening and roll call (phase 4).
