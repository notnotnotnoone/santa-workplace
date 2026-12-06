# Desk phase 3: the style pass (direction)

Status: draft for Daniel's approval. Written 2026-12-05 during phase 1.5 and phase 2. Refines phase 3 of
[the 3D desk design](2026-12-04-3d-desk-design.md); where they differ, this file wins for phase 3.

## Intent

The desk is a jolly, cosy, brightly lit Christmas cabin room. Judges should feel awe and real shock at how
good it looks, and it should feel like the inside of the world already seen through the window.

Why this direction: the Outside (phase 1.5) is the Polar Observatory's world and is staying exactly as it is.
That world is medium-poly with realistic-leaning lighting (shiny snow, ice and water). The desk has to look
like it belongs to the same place. The earlier "dim lamplight" idea was dropped because Daniel wants the room
jolly and well lit, which also helps legibility on a projector.

## The look (decided by Daniel)

- **Jolly and cosy, semi-cartoony.** Chunky, rounded, slightly exaggerated shapes with soft bevels. Still
  medium-poly, never low-poly, never photoreal.
- **Lit like the Outside.** The same kind of lighting and material response as the Observatory world
  (approach 1 below): no cartoon banding and no ink outlines on the desk.
- **Well lit.** The room is bright and warm; nothing important sits in shadow.
- **Christmas lights everywhere.** Strings over the window, along the walls, along the desk edge, and wrapped
  round the lamp.
- **Palette: classic multicolour.** Deep timber walls, red and cream accents, cream-and-red presents and mug,
  and the old-fashioned bulb string of red, gold, green and blue. This is the desk's own palette. The
  "no red/green clichés" guidance applies to Apps, not to the desk.
- **The window and the Outside are untouched.** The window frame and sill are part of the room's look
  (timber frame, snow on the sill, lights over the top).

## Goals

- The first view of the desk wins the "shock" test on a school laptop and on the gym projector.
- One change in one place restyles everything: all desk geometry uses core's shared materials and lights, so
  phase 2's Toys and Gadgets (built in parallel) pick the style up without edits.
- The look is finished enough that phase 3 is the first submittable state of the 3D desk.

## Non-goals

- No change to the Outside, the Observatory app, or any App's own look.
- No photorealism, no cartoon outlines, no cel shading on the desk.
- No new motion design (hover, opening, roll call, pick-up are phase 4).
- No more 2D mockups: the look is judged only in screenshots of the real desk.

## Anti-goals (a failure even if it technically works)

- The desk looks like a default Three.js scene with orange boxes recoloured.
- The room clashes with the window, like a cartoon room around a realistic painting.
- The lights are so many or so bright that the Objects and their labels lose legibility, or the frame rate
  drops on an old laptop.
- It reads as a cluttered Christmas shop rather than one cosy room.

## Constraints

- Everything runs from a double-clicked `index.html`: no network, no CDNs, no web fonts, no module imports.
- Medium-poly shapes; shading baked into vertex colours, not textures; light bevels (from the main design).
- Models are made headless in Blender (`tools/models/<name>.py` to `.glb` to a committed `.js`); the desk
  swaps in the shared materials at load.
- 60fps on an old laptop. The risks are shadows, glow and the aurora at projector resolution, not model size.
- Core currently holds every desk colour and light in one table (`PLACEHOLDER` in `core/desk3d/desk3d.js`)
  and builds the room in `core/desk3d/room.js`. Phase 3 replaces the table with real shared materials and
  lighting in that code.
- Phase 2 runs in parallel and touches Inspect, the barometer, the clock and search, so phase 3 must keep its
  edits to the materials/lighting/room code and new model files, and merge after phase 2's structural work.

## Approaches considered

1. **Chunky shapes, lit the same way as the Outside. Chosen by Daniel.** Safest match for the window and no
   visible seam; least likely on its own to cause "shock", which is why the lights, colour and finish work
   carry the wow.
2. **Cartoon shading on the desk only** (banded light, soft ink outlines). Most distinctive, but it creates a
   hard seam at the window between a cartoon room and a realistic world.
3. **Chunky shapes plus glowing bulbs plus one shared colour grade over desk and Outside.** Recommended
   alternative; not chosen. Costs more tuning and risks the glow slowing a school laptop. It stays available
   as a late finishing option if approach 1 looks flat in screenshots (see the open point below).

Also dropped earlier: the five directions from the brainstorm notes (shin-hanga, lamplight, drafting table,
carved ice, paper theatre) and a dim, moody lamplit room.

## My calls (Claude's, not yet confirmed by Daniel)

- **Bulbs are one instanced mesh** with emissive material and a cheap additive halo sprite each, not real
  lights. A handful of real warm lights (lamp, a couple of string "pools") do the actual lighting. No full-screen
  bloom pass unless a screenshot proves it is needed.
- **A gentle, slow twinkle** on the bulbs gives the "something moves in the first five seconds" feeling. It is
  steady (no twinkle) under reduced motion. Anything livelier (light chase, lamp opening) is phase 4.
- **Projector look** is mostly a lighter exposure and a lift of the darkest tones, since the room is already
  well lit.
- **Window dressing:** timber frame, snow on the sill, a string of lights over the top; the stocking and
  wreath from the sketch are small Decorations on the wall, built by Daniel with the rest.
- **Step 3.1 changes:** the "two or three style studies" step is replaced by "build the chosen room on the
  empty desk" (materials, lights, window frame, wall, floor, desk top).

## Phase 3 steps (replaces 3.1 to 3.5 in the main design)

| Step | CP | Model tier |
| --- | --- | --- |
| 3.1 Shared materials and lighting in this look: wall, floor, desk, window frame and sill, the lamp's warm light | CP: the empty room next to the placeholders and the Outside | A |
| 3.2 The light strings: bulb instancing, glow, twinkle, placement | CP: the room with its lights | A |
| 3.3 Blender pipeline (script to `.glb` to `.js`) and the first styled App Object | CP: first Object next to the placeholders | A |
| 3.4 The remaining App Objects and the Decorations (tree, presents, stocking, wreath, lamp, mug, globe) | CP: the whole desk restyled | A |
| 3.5 Details pass (Blotter art, wear, small Decorations) and the projector look | | A |

## Left to the builder

Exact colours, bevel sizes, bulb count and spacing, how many real lights the budget allows, how App Objects
are scaled to the chunky look, and the Blotter and label restyle.

## Open point

If approach 1 reads flat in the real-desk screenshots at checkpoint 3.2, Daniel decides whether to step up to
approach 3 (shared colour grade) rather than the builder deciding alone.
