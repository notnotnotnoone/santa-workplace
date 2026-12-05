# Design & Taste Guide (for Humans)

Everything about how **Santa's Workplace** should look and feel, in plain English.

---

## 1. The Vibe: Northern Lights & Quiet Warmth

Imagine sitting at Santa's desk at night under a huge polar sky.

- **Awe first:** Vast polar night, soft desaturated aurora curtains, near-black glass, crisp snowlight type, a faint drafting grid, and light print grain.
- **Quiet warmth second:** Warm lamplight (`--gold`), a serif display wordmark, and subtle contour-band ridges.
- **One cohesive OS:** Every app lives inside Daniel's window/desk chrome and reads the same CSS tokens, so the whole desk feels like one deliberate product — never a random collection of student pages.

---

## 2. Anti-Slop List (Kill on Sight)

If you see any of these in a spec or build, cut them immediately:

- **Purple gradients** or neon SaaS hero backgrounds.
- **Stock card-and-badge grids** (generic SaaS dashboard layouts).
- **Emoji in the UI** — always use crisp inline SVG instead.
- **Red & green Christmas clichés** (tacky candy-cane gradients, loud Santa clipart).
- **Walls of text** or **"click to enter" splash screens**.

---

## 3. Win the First 5 Seconds

Judges and students form an opinion immediately:

- **On load, something moves, reacts, and invites a click.** No static dead air.
- **Award-worthy beats big.** One tight, tactile, 60fps experience beats three half-baked panels.
- **Every app stands on its own.** Even opened directly (`index.html#app=<id>`), it should feel strong enough to win the competition solo.

---

## 4. Handpicked Elements (Soft Rule: ~10% from High-Quality Libraries, Human-Picked)

Aim for **roughly ~10% of your app** to come from high-quality component libraries in [resources/README.md](README.md) (Fancy Components, React Bits, 21st.dev, Damir's thread, etc.), **handpicked by you (the human, never the agent)**, with **exact placement** for each element.

**Polish over clutter:** subtle craft details count—don't bolt on loud animations just for the sake of it:
- Easing curves, spring micro-transitions, and focus rings
- Hover states, tactile buttons, magnetic hovers, or custom sliders/dials
- Text reveals, kinetic typography, or shader/aurora backgrounds
- Glass panels, border beams, or grain/halftone overlays

> **Fair warning:** This is a **soft rule, not a hard quota**—but picking elements is **your job, not the agent's**. Agents on this repo are instructed to port and wire up what you pick, and to get **mildly annoyed** and point you back to `resources/README.md` if you skimp on handpicking elements or leave out where they go. They **will** let you off the hook if you have a good enough excuse (like a pure 3D/canvas experience or deliberate minimalist restraint).

---

## 5. Plain-English Token Cheat Sheet

Apps **never** use raw `#hex`, `rgb()`, or `hsl()` colors in their CSS (the automated check will fail). Use the role-named variables from [`core/tokens.css`](../core/tokens.css) — when Daniel tunes the desk, every app updates automatically.

| Token | What it's for |
| --- | --- |
| `--desk` | Deep night background behind everything |
| `--surface` | Main app window / sheet body |
| `--surface-raised` | Cards, inputs, elevated panels inside an app |
| `--surface-sunken` | Wells, tracks, recessed areas, code blocks |
| `--line` | Hairline borders and dividers |
| `--ink`, `--ink-muted`, `--ink-faint` | Primary snowlight text, secondary text, subtle labels |
| `--ink-inverse` | Dark text placed on `--accent` or light fills |
| `--accent`, `--accent-ink`, `--accent-soft` | Glacier cyan signature accent (one per-app focal color) |
| `--gold` | Warm lamplight for highlights, stars, foil, and warmth |
| `--success`, `--warning`, `--danger` | Status feedback only |
| `--font-display`, `--font-body`, `--font-mono` | Editorial serif display, clean UI sans, crisp monospace |
| `--gradient-harbor-dawn`, `--gradient-fuji-morning`, `--gradient-tottori-dunes` | Signature print-like gradients (pair with grain/halftone, never flat fills) |
| `--ease-out`, `--dur-fast`, `--dur`, `--dur-slow` | Shared motion curves and timings (respects reduced motion) |

*Canvas / WebGL apps:* read colors at runtime with `ctx.token('--accent')`.

---

## 6. Copy-Paste Porting Prompt

When you find a React / Tailwind / Framer Motion component on Fancy Components, React Bits, or 21st.dev, paste this to your agent:

> Port this component into zero-dependency vanilla HTML, scoped CSS (every selector starting with `.app-<id>`), and classic JS (no React, no Tailwind CDN, no `import`/`export`, no `fetch`). Replace all colors, fonts, spacing, and timings with variables from `core/tokens.css`. Save any reusable version in `resources/elements/` or wire it straight into `apps/<id>/`.
