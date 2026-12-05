## Spec (builder)

Brief being followed: (link the brief comment)

**What it does.** The behaviours, screen by screen or state by state.

**Interactions.** Mouse, keyboard, touch. What each does. Empty, loading and error states.

**Object.** What it physically is on Santa's desk, and what it looks like. Rough size (a Toy can be as big as
an App). What kind it is: App, Toy or Gadget (exactly one). For a Toy or Gadget: what it does when you Inspect it
(pitch only: Toys and Gadgets aren't built yet) and that you build the whole thing, model and behaviour.
For an App: notes for Daniel, who builds the 3D model.

**Visuals.** Layout, motion, which tokens. Canvas/WebGL notes if any.

**Handpicked elements.** List the elements you're pulling from [resources/README.md](../../resources/README.md) (aim for roughly ~10% of the app coming from high-quality libraries, **handpicked by the human**—never the agent—with **exact placement** for each, or a good reason why fewer fits the app; see [resources/design-for-humans.md](../../resources/design-for-humans.md)). Note how each is ported to vanilla HTML/CSS/JS with tokens.

**Contract.** State keys and events it reads, owns, emits, listens to. New ones needed (add-only):
exact names and shapes.

**Libraries.** Anything to add under `vendor/` (classic or UMD builds only, license included), or "none".

**Slot.** `id`, title, kind (App / Toy / Gadget), `mobile` flag (`false` by default; matches the brief). If the brief approved `mobile: true`, spell out the phone/touch layout explicitly — no squeezed desktop UI.

**Files.** Everything lives in `apps/<id>/`. List any exceptions.

**Done means.** The checklist I will test against, including the five-second wow and 60fps.

**Risks and cut line.** What could slip, and what gets dropped first.

_Next: label the issue `stage:spec` and tag Daniel. I approve (`stage:approved`) or send it back (`stage:changes`)._
