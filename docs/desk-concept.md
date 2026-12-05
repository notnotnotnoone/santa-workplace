# The new Desk (concept)

> **TEMPORARY DOC. THE NEW DESK IS NOT BUILT YET.**
> This explains where the project is heading. The Desk, Toys and Picking up don't exist in the code today.
> The one exception: the **App design rules** near the bottom are in effect now.
> It will be replaced by the real docs (constitution, AGENTS.md, CONTRIBUTING.md) once Daniel approves the design.
> Until then, **the rest of today's rules and `npm run check` still apply.**

## The idea in one minute

Today the home screen is a 2D desk with app windows floating on it. We are rebuilding it as a **3D scene of
Santa's desk**, seen from Santa's chair. **You are Santa.**

Words we use (please use them exactly, in issues, specs and PRs):

| Word | Meaning |
| --- | --- |
| **Desk** | The home screen: a 3D scene of Santa's desk, seen from Santa's chair at eye height. |
| **Seat** | The fixed viewpoint. You never leave the chair. Your head follows the mouse a few degrees. No walking around, no orbit camera. |
| **Sky** | The aurora night, seen through a large opening across the desk. Today's aurora moves here. |
| **Blotter** | The printed or hand-drawn desk surface, with a handwritten label beside each Object. |
| **Object** | One thing on the Desk, and one entry in the roster (`core/manifest.js`). An Object has a **Toy** side, an **App** side, or both. |
| **Toy** | The side you play with **in place on the Desk**, in 3D, without leaving it. |
| **App** | The side you **Pick up**: a full-screen experience built around one central feature, often with audience participation. |
| **Pick up** | Opening an App. Santa lifts the Object, inspects it, and the screen fades into the App, which fills the whole screen. Only one App at a time. |
| **Put down** | Closing an App. The Object goes back on the Blotter and the App stops. |
| **Decoration** | A static thing on or around the Desk that sets the scene. It may animate (steam, a flicker) but never responds to the visitor. Not in the roster; Daniel's job. |
| **Spot** | A hand-placed position on the Desk that one Object claims. |

**Example with both sides: a boombox.** On the Desk you turn its dials to change the carol (that is the
**Toy**). Pick it up and you get the full music player (that is the **App**).

An Object can also be only a Toy or only an App.

## The layout (placeholders only)

There are **8 App spots**, with smaller **Toy spots** between them, and Decorations around the edges.

```
   Decoration                                   Decoration
        Object 1   Toy 1   Object 2   Toy 2   Object 3 ...
        ...  Toy 3   Object 4  ...  Object 5 ...  Toy 4
        Object 6   Toy 5   Object 7   Toy 6   Object 8
   Decoration                                   Decoration
```

**Which Object goes in which Spot is not decided.** Don't assume a position for your Object, and don't
design around one. Empty Spots on submission day mean a quick layout redo, so ideas that get built matter
more than where they sit.

Phones: the Desk will adapt (closer camera, swipe along the desk, tap a Toy to play with it up close).
Apps run on phones only if their slot says `mobile: true`, exactly as today.

## What you can do right now

### The App side: keep building

**The App system still works.** An App is still `NOEL.registerApp({ id, mount(root, ctx) })`, drawing into
its own `root` through `ctx`. Keep building exactly as `AGENTS.md` says. Only the frame around your App
changes: full screen instead of a floating window.

So design for **full screen at any size**:

- Size everything from `ctx.onResize`, not from fixed pixel numbers.
- Don't rely on the `size` field in the manifest. It will go away.
- Don't depend on the window's title bar or close button. In the new Desk the player puts the Object down
  instead.

### Describe your Object

In your plan and spec, fill in the new **Object** section: what it physically is on Santa's desk, roughly
how big, which sides it has, and what its Toy side does. Daniel builds the 3D model from your description.
Models are medium-poly with placeholder colours until a final style pass, so don't worry about how it looks
in 3D.

### The Toy side: pitch it, don't build it

You can pitch a Toy (in the idea, plan and spec). **Don't build it yet**: there is no Toy API. When it
exists, this doc and the real docs will say so.

## App design rules (in effect now)

These apply to every App from now on. They replace the old style rules.

- **Every app looks different from every other app.** Its look comes from its Object: an app looks like the
  inside of the thing you picked up.
- **Colours.** The shared variables in `core/tokens.css` are the default starting point. An app may define its
  own palette **once, at the top of its `app.css`, as custom properties on the `.app-<id>` rule**. That is the
  only place raw colours (`#hex`, `rgb()`, `hsl()`...) are allowed; everything else uses variables. Canvas and
  WebGL apps read them with `ctx.token('--name')` as before (it reads the app root, which carries `.app-<id>`).
- **Discouraged, not banned:** the generic SaaS/dashboard look (cards and badges), and red/green Christmas
  clichés. It is the builder's call; say why in the PR.
- **Still required (the floor):**
  - no emoji in the UI (use inline SVG);
  - no purple-gradient slop;
  - something moves and invites a click in the first five seconds;
  - 60fps on an old laptop;
  - every selector scoped under `.app-<id>`;
  - core owns the shared moments: the pick-up transition and the put-down control. Apps never draw their own.
- **The Desk's own colour scheme and style aren't chosen yet** (final style pass, Daniel). Apps don't depend on
  it. The northern-lights direction in the constitution now describes the Desk, not the Apps.

`npm run check` enforces the colour rule (raw colours only in a `.app-<id>` palette block) once the separate
check PR lands; until then, keep raw colours to that one block anyway.
