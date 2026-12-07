# Desk Phase 6: Phones (short design)

Approved by Jeremy on 2026-12-06 ("Yes, go"). This implements §7 of the
[3D desk design](2026-12-04-3d-desk-design.md) and phase 6 of its phase table.

## Why

People will open the site on phones, including the judges and the audience. Today a phone gets the laptop view
squeezed to fit. A phone held sideways is also wider than the 760 px phone cutoff, so the desk treats it like a small
laptop and lets laptop-only Apps open on it.

## What a visitor gets

**Phone held upright.** A card fills the screen. It shows a small phone drawing that turns sideways, with "Turn your
phone sideways". The desk behind it pauses, and so does the opening: the lamp clicks on only once the phone is
sideways, so nobody misses it. On Android the card also has a "Full screen" button, which hides the browser bar and
locks the phone sideways. iPhones allow neither, so they show no button.

**Phone held sideways: the map view.**
- The camera looks down at the desk from 50°, framed so the whole desk top fits the screen whatever its shape, with the
  whole window across the top of the screen. The window shows the same picture as on a laptop: ice, ocean and sky.
- The camera doesn't follow the finger. It sways slowly on its own, and holds still under reduced motion.
- Labels are always fully inked, since there's no hover on touch.
- Tapping:
  - A Toy or Gadget is Inspected.
  - An App is picked up if its slot says `mobile: true`. Otherwise the usual "Best on a laptop" card shows.
  - The snow globe and the snacks work as they do on a laptop.
  - A tap that lands just beside a small Object still counts.
- The roll call plays as on the laptop. Phones stay silent as before, until the boombox is switched on.

**Mobile Apps** run sideways, full screen. The card covers them while the phone is held upright.

## Decisions

- **What counts as a phone:** a touch screen with no hover whose short side is 500 px or less, in either direction.
  `?phone=1` forces phone mode, for trying it on a laptop. `NOEL.fullscreen.isPhone()` is true for that, or for the
  old narrow-window rule, so laptop-only Apps are blocked on sideways phones and nothing changes for narrow laptop
  windows.
- **The map view shows the window too (changed after Jeremy's first look, 2026-12-06: "can you try adding like the
  window and the outside snow"), then again ("I want it to look exactly like the one in normal computer window").**
  §7's 75° view left the window off the top of the screen, and a 55° view showed only its lower half, which was all sky.
  The view then looked down at 40°, and at 50° after "make it tilt down more". It fits:
  - the desk top: x −1.2 to 1.2 m, z −0.6 to 0.6 m;
  - tall things at the back, up to 1.15 m high, and at the front, up to 0.95 m high;
  - the whole window: x ±1.3 m, from the sill at 0.84 m up to 1.56 m.

  It keeps a 5% margin, with a 55° vertical field of view. That puts the camera about 2.55 m up, under the 3 m walls.
  The desk shows at about 175 px a metre on a 390 px tall phone: a third smaller than the 75° view, which was 257.
- **Phones are drawn at their screen's full sharpness** (up to 3×), the desk, Inspect and the Outside alike. Laptops stay
  held to 1.5× for old laptops' 60fps; on a phone that looked blurry ("why is it so blurry").
- **The phone's window shows the laptop's picture.** On a laptop the Outside is the window's part of a picture the size
  of the screen, so a window at the top of a phone's screen would show only sky. On a phone it is the window's part of
  the Seat's view on a 16:9 laptop instead, made as wide as the phone's window and squashed to its height (seen from
  above, the window looks squatter than from the Seat).
- **The newer design wins over the concept note.** The camera is locked; you can't swipe along the desk.
- **Drinks look the same at the mouth on both views.** The glass and the mug are tipped by the extra angle the map view
  looks down. The cookie already follows the view.
- **The Outside isn't drawn while the window is off screen.** In the map view it is on screen, so phones draw it, and
  its degrade ladder steps it down on a slow phone.
- **Browser hygiene:**
  - `viewport-fit=cover` is added when the 3D desk mounts, so the safe areas work.
  - The page is `100dvh` tall, with `overscroll-behavior: none`.
  - `touch-action: none` on the scene in phone mode stops pinch and double-tap zoom.

## Not in this phase

- Swiping along the desk.
- A phone-specific Inspect.
- Sound changes.
- The arm (phase 7).

## Left to the builder

- The card's exact look, within the tokens and the desk's style.
- The timing of the sway.
- How far beside an Object a tap still counts.
