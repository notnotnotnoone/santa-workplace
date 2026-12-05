## Spec (builder)

Plan being followed: (link the plan comment)

**What it does.** The behaviours, screen by screen or state by state.

**Interactions.** Mouse, keyboard, touch. What each does. Empty, loading and error states.

**Visuals.** Layout, motion, which tokens. Canvas/WebGL notes if any.

**Handpicked elements.** List the elements you're pulling from [resources/README.md](../../resources/README.md) (aim for roughly ~10% of the app coming from high-quality libraries, **handpicked by the human**—never the agent—with **exact placement** for each, or a good reason why fewer fits the app; see [resources/design-for-humans.md](../../resources/design-for-humans.md)). Note how each is ported to vanilla HTML/CSS/JS with tokens.

**Contract.** State keys and events it reads, owns, emits, listens to. New ones needed (add-only):
exact names and shapes.

**Libraries.** Anything to add under `vendor/` (classic or UMD builds only, license included), or "none".

**Slot.** `id`, title, size, `mobile` flag. Matches the plan.

**Files.** Everything lives in `apps/<id>/`. List any exceptions.

**Done means.** The checklist I will test against, including the five-second wow and 60fps.

**Risks and cut line.** What could slip, and what gets dropped first.

_Next: label the issue `stage:spec` and tag Daniel. I approve (`stage:approved`) or send it back (`stage:changes`)._
