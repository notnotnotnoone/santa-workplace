# How We Work (Human Guide)

A skimmable, plain-English version of the project's docs. For exact technical rules and templates, see [`docs/`](../docs/), [`constitution.md`](../constitution.md), and [`AGENTS.md`](../AGENTS.md).

---

## 1. The Five Stages of an App

Every app lives in **one GitHub issue** from first idea to merge. The issue's `stage:*` label shows where it is:

1. **Idea (`stage:idea`) — You:** File an *App idea* issue (3–5 paragraphs: what it is, the 5-second wow, how it feels, how it connects to the desk). No code yet.
2. **Brief (`stage:brief`) — Daniel:** Replies on your issue with direction, look & feel, connections, and scope. (Template: [`docs/templates/brief.md`](../docs/templates/brief.md))
3. **Spec (`stage:spec`) — You + Agent:** Use **Superpowers** (`obra/superpowers`) with your agent (`superpowers:brainstorming`, required) to turn Daniel's brief into a consistent spec comment, listing the **human-picked elements** you chose from [`resources/README.md`](README.md) (aim for ~10% of the app from high-quality libraries, with **exact placement** for each, or a good reason if fewer fits). Daniel approves (`stage:approved`) or asks for edits (`stage:changes`). (Template: [`docs/templates/spec.md`](../docs/templates/spec.md))
4. **Build (`stage:building`) — You + Agent:** Only start after `stage:approved`.
   - Open a small **Slot PR** (`slot/<id>`) adding your line to `core/manifest.js` (plus any add-only contract keys or `vendor/` libs).
   - Once merged, open your **App PR** (`app/<id>`) building inside `apps/<id>/`.
5. **Final Pass (`stage:final-pass`) — Daniel:** Design sync, polish, and merge to `main`.

Words: **Brief** = Daniel's direction comment. **Spec** = the builder's design comment. **Plan** = the agent's private step-by-step build list (superpowers). Before building, your agent writes that plan with `superpowers:writing-plans`; it stays private to the build unless you want to share it.

---

## 2. Desk Vocabulary (Speak the Same Language)

Use these exact words in issues, briefs, and specs (full glossary in [`CONTEXT.md`](../CONTEXT.md)):

- **Desk**: The 3D home screen seen from Santa's chair at eye height. *(Not "desktop" or "landing page".)*
- **Seat**: The fixed camera viewpoint. Your head turns a few degrees with the mouse, never orbiting around the table.
- **Sky**: The polar night and aurora visible across the Desk. *(Not "window" or "background".)*
- **Blotter**: The printed/hand-drawn surface on the Desk with handwritten labels beside each Object.
- **Spot**: A placed position on the Desk for an Object.
- **Object**: Any interactive thing on the Desk — always one of three kinds:
  - **Toy**: You **Inspect** it (lifted close in 3D) and fiddle with it for fun. No lasting function.
  - **Gadget**: You **Inspect** it and it does something real (e.g., barometer sets weather, boombox plays music). Never opens an App.
  - **App**: You **Pick it up** and it opens full-screen around one central feature.
- **Decoration**: Non-interactive scenery on or around the Desk (flicker, steam, clock).
- **Inspect / Pick up / Put down**: Clicking a Toy/Gadget **Inspects** it; clicking an App **Picks it up**; closing returns it (**Put down**).

---

## 3. Hard Technical Rules (Short Version)

- **Must work from a double-clicked `index.html` (`file://`):** No build step, no `import`/`export`, no `fetch`/XHR, no CDNs, no external fonts or images at runtime.
- **Libraries:** Put classic/UMD builds in `vendor/<name>/` (with license).
- **Cleanup:** Register all listeners, timers, and animation frames through `ctx` so closing an app leaves zero leaks.
- **Check before PR:** Run `npm run check -- --app <id>` and inspect screenshots in `.check/`.

---

## 4. Open Competition Questions

We're confirming a few logistics with the judges (draft email in [`docs/judges-email.md`](../docs/judges-email.md)):
- How judges open the entry (double-clicked `index.html` vs. hosted link) and whether there's a folder size limit.
- Exact submission deadline and whether rubric items (nav, form, About) are required.
- Rules around local JS libraries, AI coding tools, and live QR audience participation during the top-8 presentation.
