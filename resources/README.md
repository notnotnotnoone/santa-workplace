# Resources Hub

Everything you need to design, spec, and build for **Santa's Workplace** — written for both humans and agents.

## How this repo is organized

- **Root (`/`)**: Dual-use project files ([README.md](../README.md), [CONTRIBUTING.md](../CONTRIBUTING.md), [constitution.md](../constitution.md), [AGENTS.md](../AGENTS.md), [CONTEXT.md](../CONTEXT.md)).
- **`docs/`**: Technical, agent-facing templates, brainstorm logs, and specs.
- **`resources/` (you are here)**: Skimmable human guides, curated component libraries, skill pack install links, and stored UI elements.

---

## Guides (for humans)

- **[Design & Taste Guide](design-for-humans.md)** — The visual look, anti-slop rules, token cheat sheet, and the **handpicked elements** soft rule.
- **[How We Work](how-we-work.md)** — Plain-English guide to the 5-stage app workflow, the 3D Desk vocabulary, and open competition questions.
- **[Stored Elements](elements/README.md)** — Where saved element references and ported vanilla HTML/CSS/JS blocks live.

---

## Curated Component & Element Libraries

Browse these yourself (human-picked, never agent-picked) so roughly **~10% of each app** comes from high-quality library elements (interactions, text reveals, shaders, buttons, hover states, transitions, micro-interactions), with **exact placement** for each:

- **Damir's Curated Component Thread** — https://x.com/heydamir/status/2127852614994075657  
  Curated UI and component inspiration thread.
- **Fancy Components** — https://www.fancycomponents.dev/docs/introduction  
  Micro-interactions, motion primitives, and playful UI blocks.
- **React Bits** — https://reactbits.dev/get-started/index  
  Animated UI components, text effects, and interactive backgrounds.
- **21st.dev** — https://21st.dev  
  High-craft UI components (referenced in [constitution.md §6](../constitution.md)).
  **Uiverse** -- https://uiverse.io/
  Ui elements nativly built in HTML/CSS/JS, use whenever you want simpler elements with no porting step, less usage + time but a tighter libary

> **Porting rule:** This project runs from a double-clicked `index.html` with **no build step**. Any component you pick from these sites must be ported to zero-dependency vanilla HTML/CSS/JS using variables from `core/tokens.css` (no React, no Tailwind CDN, no `import`/`export`). See [Design & Taste Guide](design-for-humans.md) for the **handpicked elements** soft rule and a copy-paste porting prompt.

---

## Skill Packs (GitHub Install Links)

Install these into your coding agent so specs, plans, and UI craft stay consistent across the team. *(Keep them installed locally via their GitHub repos — don't copy skill files into this repo.)*

### Workflow & Planning
- **Superpowers** *(required: it drives specs and plans)* — https://github.com/obra/superpowers  
  Structured brainstorming, Socratic spec writing, planning, and verification.
  ```sh
  npx skills add obra/superpowers --skill superpowers --agent claude-code
  # or in Claude Code:
  /plugin install superpowers@claude-plugins-official
  ```
- **Grill Me** — https://github.com/mattpocock/skills  
  Stress-tests ideas and plans one question at a time (`grill-me`, `grill-with-docs`).
  ```sh
  npx skills add https://github.com/mattpocock/skills --skill grill-me
  ```
- **Prompter** — https://github.com/Terryc21/prompter  
  Evaluates rough prompts and rewrites them for clarity before running them.

### Design & Taste
- **Taste (`taste-skill`)** — https://github.com/Leonxlnx/taste-skill  
  Anti-slop UI taste and visual craft (`design-taste-frontend`).
  ```sh
  npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
  ```
- **Emil Design Eng** — https://github.com/emilkowalski/skills  
  UI polish, spring physics, easing curves, and micro-interactions (`emil-design-eng`).
  ```sh
  npx skills add emilkowalski/skills
  ```
- **Frontend Design** — https://github.com/anthropics/skills  
  Distinctive, intentional frontend design (`frontend-design`).
