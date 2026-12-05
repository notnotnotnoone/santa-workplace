# The new Desk (concept)

> **TEMPORARY DOC. THE NEW DESK IS NOT BUILT YET.**
> This explains where the project is heading. The Desk, Toys, Gadgets and Picking up don't exist in the code today.
> The one exception: the **App design rules** near the bottom are in effect now.
> It will be replaced by the real docs (constitution, AGENTS.md, CONTRIBUTING.md) once Daniel approves the design.
> Until then, **the rest of today's rules and `npm run check` still apply.**
>
> Phase 1 preview: open `index.html?desk=3d`. Apps open full screen there; nothing changes for app code, with one catch:
> On the 3D desk, Escape puts your App down. If your App uses Escape (including a native `<dialog>`), call
> `e.preventDefault()` in your `ctx.on(window, 'keydown', …)` handler. `npm run check` opens every App on both desks
> (screenshots `.check/<id>-3d-laptop.png` and `<id>-3d-projector.png`).

## The idea in one minute

Today the home screen is a 2D desk with app windows floating on it. We are rebuilding it as a **3D scene of
Santa's desk**, seen from Santa's chair. **You are Santa.**

Words we use (please use them exactly, in issues, specs and PRs):

| Word | Meaning |
| --- | --- |
| **Desk** | The home screen: a 3D scene of Santa's desk, seen from Santa's chair at eye height. |
| **Seat** | The fixed viewpoint. You never leave the chair. Your head follows the mouse. No walking around, no orbit camera. |
| **Sky** | The aurora night, seen through a framed window in the back wall. Today's aurora moves here. |
| **Blotter** | The printed or hand-drawn desk surface, with a handwritten label beside each Object. |
| **Object** | One interactive thing on the Desk, and one entry in the roster (`core/manifest.js`). Every Object is exactly **one** of: Toy, Gadget or App. Nothing is both. |
| **Toy** | An Object you **Inspect** and fiddle with for fun (shake the snow globe). No lasting function. |
| **Gadget** | An Object you **Inspect** that does something real while you hold it (the boombox plays carols; the barometer sets the weather). A Toy with a real function, **never connected to an App**. |
| **App** | An Object you **Pick up**: a full-screen experience built around one central feature, often with audience participation. |
| **Inspect** | Clicking a Toy or Gadget. Santa lifts it close in front of the Seat, still in 3D, to turn it over and play with it. |
| **Pick up** | Opening an App. Santa lifts the Object, looks it over, and the screen fades into the App, which fills the whole screen. Only one App at a time. |
| **Put down** | Ends an Inspect or a Pick up. The Object goes back on its Spot; a picked-up App stops. |
| **Decoration** | A static thing on or around the Desk that sets the scene. It may animate (steam, a flicker) but never responds to the visitor. Not in the roster; Daniel's job. |
| **Spot** | A hand-placed position on the Desk that one Object claims. Spots come in different sizes. |

**Example of a Gadget: a boombox.** You Inspect it and turn its dials, and the carol that plays really
changes. That is all it is: a Gadget. It is not also an App.

## The layout (placeholders only)

There are **8 Spots for Apps**. Between them are **smaller Spots for Toys and Gadgets**. At the sides are
**big Spots** that hold static Decorations only (never roster Objects).
Decorations also go around the edges.

```
   Decoration                                           Decoration
   Big spot   Object 1   Toy 1   Object 2   Toy 2   Object 3 ...   Big spot
              ...  Toy 3   Object 4  ...  Object 5 ...  Toy 4
              Object 6   Toy 5   Object 7   Toy 6   Object 8
   Decoration                                           Decoration
```

(Each "Toy n" spot can hold a Toy or a Gadget.)

**Which Object goes in which Spot is not decided.** Don't assume a position for your Object, and don't
design around one. Empty Spots on submission day mean a quick layout redo, so ideas that get built matter
more than where they sit.

Phones: the Desk will adapt (closer camera, swipe along the desk, tap a Toy or Gadget to Inspect it up close).
Apps run on phones only if their slot says `mobile: true`, exactly as today.

## What you can do right now

### Building an App: keep building

**The App system still works.** An App is still `NOEL.registerApp({ id, mount(root, ctx) })`, drawing into
its own `root` through `ctx`. Keep building exactly as `AGENTS.md` says. Only the frame around your App
changes: full screen instead of a floating window.

So design for **full screen at any size**:

- Size everything from `ctx.onResize`, not from fixed pixel numbers.
- Don't rely on the `size` field in the manifest. It will go away.
- Don't depend on the window's title bar or close button. In the new Desk the player puts the Object down
  instead.

### Describe your Object

In your idea, brief and spec, say what kind of Object it is (App, Toy or Gadget) and fill in the **Object**
section: what it physically is on Santa's desk and roughly how big.

- **App:** you describe the Object and **Daniel builds the 3D model**. Models are medium-poly with placeholder
  colours until a final style pass, so don't worry about how it looks in 3D.
- **Toy or Gadget:** you build the **entire thing**, 3D model and behaviour. Say what it does when you Inspect it.

### Toys and Gadgets: pitch them, don't build them

You can pitch a Toy or a Gadget (in the idea, brief and spec). **Don't build one yet**: there is no Toy/Gadget
API. When it exists, this doc and the real docs will say so.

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

`npm run check` enforces the colour rule: raw colours only inside the `.app-<id>` palette block.
