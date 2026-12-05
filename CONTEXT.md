# Santa's Workplace

A virtual Santa's computer: the visitor sits at Santa's desk under the northern lights, and the things on
the desk are the apps.

## Language

### The scene

**Desk**:
The home screen: a 3D scene of Santa's desk, seen from Santa's chair at eye height.
_Avoid_: Desktop, landing page, home

**Seat**:
The fixed viewpoint the visitor looks from. The visitor never leaves the **Seat**; the head only turns a few degrees.
_Avoid_: Orbit, free camera

**Sky**:
The aurora night seen through the large opening across the **Desk**, where an opponent would sit in a card game.
_Avoid_: Window (that word means an app's window), wallpaper, background

**Blotter**:
The printed and hand-drawn surface of the **Desk**, carrying a handwritten label beside each **Object**.
_Avoid_: Board, mat, table top

**Spot**:
A hand-placed position on the **Desk** that one **Object** claims. Spots vary in size: 8 for **Apps**, smaller ones between them for **Toys** and **Gadgets**, and big side spots.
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
- A **Desk** holds many **Objects** and many **Decorations**; the roster lists only **Objects**.
- **Toys** and **Gadgets** are **Inspected**; **Apps** are **Picked up**. Nothing is both.

## Flagged ambiguities

- "Window" was used for both the opening onto the aurora and an app's window. Resolved: the opening is the
  **Sky**; "window" means only an app's window.
- "Toy side / App side / both" was an early model where one **Object** could be played in place and also
  picked up. Resolved: dropped. Each **Object** is one kind, and the old "both" is now a **Gadget**.
