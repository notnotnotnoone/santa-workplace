# How We Work (Human Guide)

A skimmable, plain-English version of the project's docs. For the full technical details, see [`constitution.md`](../constitution.md) and [`AGENTS.md`](../AGENTS.md).

---

## 1. The Loop (Fast & Vibes-First)

We're sitting in the same Google Meet, so we skip formal GitHub issue stages and separate Slot PRs:

1. **Pitch it in the Meet:** align on the idea and the 5-second wow.
2. **Branch & build:** cut `app/<id>` from up-to-date `main`, add your slot line to `core/manifest.js`, and build inside `apps/<id>/`. (Use [resources/README.md](README.md) or Superpowers whenever they help — totally optional.)
3. **Test with your own eyes:** double-click `index.html` (and try `?desk=3d`) and run `npm run check -- --app <id>`.
4. **Open a PR:** eyeball the live preview link, tweak anything that feels off, and merge to `main`.
5. **Compute Handoff (anytime):** Finished brainstorming an abstract, running low on AI limits, or stuck on a hard problem? Tell your agent *"Package a compute handoff for this"* — it pushes everything cleanly with the `handoff` label so Jeramy's heavy-compute agent can pick it up in one line (*"Pick up handoff #N"*).

---

## 2. Desk Vocabulary (Handy Reference)

Full glossary in [`CONTEXT.md`](../CONTEXT.md) — helpful when talking about the 3D desk:

- **Desk**: The 3D home screen seen from Santa's chair at eye height.
- **Seat**: The fixed camera viewpoint (gentle head-follow with the mouse, no free-orbit).
- **Sky / Outside**: The polar night and aurora visible through the cabin window behind the Desk.
- **Blotter**: The desk surface with handwritten labels beside each Object.
- **Spot**: A placed position on the Desk for an Object.
- **Object**: Any interactive thing on the Desk — a **Toy** (Inspect for fun), **Gadget** (Inspect and it does something real, like the barometer), or **App** (Pick up into a full-screen experience).
- **Decoration**: Non-interactive scenery on or around the Desk.

---

## 3. The Four Guardrails That Actually Matter

- **Must work from a double-clicked `index.html` (`file://`):** No build step, no `import`/`export`, no `fetch`/XHR, no CDNs, no external fonts or images at runtime. Classic/UMD libraries go in `vendor/<name>/`.
- **Clean boundaries:** Keep app code in `apps/<id>/`, keep `core/contract.js` add-only, and register listeners/timers/frames through `ctx.*` so closing an app leaves zero leaks.
- **Verify locally:** Run `npm run check -- --app <id>` and actually click through your app.
- **Taste:** Win the first 5 seconds, no emoji in UI (use inline SVG), no purple-gradient slop, 60fps on a school laptop.

---

## 4. Open Competition Questions

Tracking logistics for the judges in [`docs/judges-email.md`](../docs/judges-email.md):
- How judges open the entry (double-clicked `index.html` vs. hosted link) and whether there's a folder size limit.
- Exact submission deadline and whether rubric items (nav, form, About) are required.
- Rules around local JS libraries, AI coding tools, and live QR audience participation during the top-8 presentation.
