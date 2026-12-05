# The new Desk (concept)

> **TEMPORARY DOC. THE NEW DESK IS NOT BUILT YET.**
> This explains where the project is heading. Nothing described here exists in the code today.
> It will be replaced by the real docs (constitution, AGENTS.md, CONTRIBUTING.md) once Daniel approves the design.
> Until then, **today's rules and `npm run check` still apply.**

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

## Direction for later (not in effect yet)

> **Not in effect yet: today's rules and `npm run check` still apply.** These are only where we are heading,
> so you can avoid painting yourself into a corner.

- An App should look like the **inside of its Object**.
- Every App should look different from every other App.
- The shared colour scheme becomes a loose starting point instead of a strict rule.
- The "SaaS look" goes from banned to discouraged.

Until the real docs say otherwise, keep using the tokens in `core/tokens.css` and keep passing the check.
