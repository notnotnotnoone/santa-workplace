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
- The camera looks down at the desk from about 75°, framed so the whole desk top fits the screen whatever its shape.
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
- **The map view fits the desk top, not the windowsill.** Nothing you can use stands on the sill, and leaving it out
  makes everything about 30% bigger. The view fits:
  - the desk top: x −1.2 to 1.2 m, z −0.6 to 0.6 m;
  - tall things at the back, up to 1.15 m high, and at the front, up to 0.95 m high.

  It keeps a 5% margin, with a 45° vertical field of view. That puts the camera about 2.5 m up, under the 3 m walls.
- **The newer design wins over the concept note.** The camera is locked; you can't swipe along the desk.
- **Drinks look the same at the mouth on both views.** The glass and the mug are tipped by the extra angle the map view
  looks down. The cookie already follows the view.
- **The Outside isn't drawn while the window is off screen.** That is always the case in the map view, so it saves the
  phone's battery.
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
