# Santa's Workplace

A virtual Santa's computer: the visitor sits at Santa's desk under the northern lights, and the things on
the desk are the apps.

## Language

### The scene

**Desk**:
The home screen: a 3D scene of Santa's desk, seen from Santa's chair at eye height.
_Avoid_: Desktop, landing page, home

**Seat**:
The fixed viewpoint the visitor looks from. The visitor never leaves the **Seat**; the head follows the mouse, calm across the middle of the screen and ramping to about ±30° at the edges.
_Avoid_: Orbit, free camera

**Cabin**:
Santa's A-frame cabin at the North Pole (the one in the Polar Observatory). The room around the **Desk** is the inside of it.
_Avoid_: Room, office, workshop (the workshop is a separate building in the North Pole)

**Outside**:
Everything the framed window in the back wall shows: the observatory's North Pole as seen from the **Cabin** (snow, sea, ice, lantern, wildlife and the **Sky** above them).
_Avoid_: Backdrop, background, scenery, wallpaper

**Sky**:
The aurora, stars and moon overhead, the upper part of the **Outside**.
_Avoid_: Wallpaper, background, the window view

**Blotter**:
The printed and hand-drawn surface of the **Desk**, carrying a handwritten label beside each **Object**.
_Avoid_: Board, mat, table top

**Spot**:
A hand-placed position on the **Desk** that one **Object** claims. Spots vary in size: 8 for **Apps**, smaller ones between them for **Toys** and **Gadgets**, and big side spots that hold **Decorations** only.
_Avoid_: Slot (that word is the roster entry in code), position, cell

### Things on the desk

**Object**:
One interactive thing on the **Desk**, and one entry in the roster. Every **Object** is exactly one of: **Toy**, **Gadget** or **App**.
_Avoid_: Icon, item, launcher, slot

**Toy**:
An **Object** you **Inspect** and fiddle with for fun (shake the snow globe). It has no lasting function.
_Avoid_: Widget, mini-app, toy side

**Gadget**:
An **Object** you **Inspect** that does something real while you hold it (the boombox plays carols, the barometer sets the weather). A **Toy** with a real function, never connected to an **App**.
_Avoid_: Both, hybrid, functional toy, instrument

**App**:
An **Object** you **Pick up**: a full-screen experience built around one central feature, often with audience participation.
_Avoid_: Program, window, app side

**Decoration**:
A static thing on or around the **Desk** that sets the scene. It may animate (steam, a flicker) but never responds to the visitor. Not an **Object**, not in the roster.
_Avoid_: Prop, filler, scenery object

### What the visitor does

**Inspect**:
Clicking a **Toy** or **Gadget**: Santa lifts it close in front of the **Seat**, still in 3D, to turn it over and play with it.
_Avoid_: Open, zoom, play in place

**Pick up**:
Clicking an **App**: Santa lifts its **Object**, and the screen fades into the **App**, which takes the whole screen. Only one at a time.
_Avoid_: Launch, open a window

**Put down**:
Ending an **Inspect** or a **Pick up**: Santa sets the **Object** back on its **Spot**. A picked-up **App** stops.
_Avoid_: Minimize, close window

## Relationships

- The visitor plays **Santa**: the **Desk**, the **Seat** and every **Object** are Santa's own.
- The **Desk** stands inside the **Cabin**; the window in the **Cabin**'s wall shows the **Outside**, and the **Sky** is the top of it.
- A **Desk** holds many **Objects** and many **Decorations**; the roster lists only **Objects**.
- **Toys** and **Gadgets** are **Inspected**; **Apps** are **Picked up**. Nothing is both.

## Flagged ambiguities

- "Window" was used for both the opening onto the aurora and an app's window. Resolved: the framed window in the
  back wall is a real window, and what it shows is the **Sky**. On the 3D desk Apps fill the screen, so they have
  no window; say **App**.
- "Sky" was used for the whole window view (the 3D desk spec's "the Sky follows `world.weather`", the PLACEHOLDER
  stamp) and for the aurora night alone. Resolved: **Outside** is the whole view through the window; **Sky** is only
  the aurora, stars and moon overhead.
- "Toy side / App side / both" was an early model where one **Object** could be played in place and also
  picked up. Resolved: dropped. Each **Object** is one kind, and the old "both" is now a **Gadget**.
