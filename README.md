<div align="center">

# Santa's Workplace

**Sit at Santa's 3D desk under the northern lights — every object you pick up opens a full interactive app.**

[![Play Live](https://img.shields.io/badge/play_live-GitHub_Pages-c62828?style=flat&logo=githubpages&logoColor=white)](https://notnotnotnoone.github.io/santa-workplace/)
[![Stack: Plain HTML/CSS/JS](https://img.shields.io/badge/stack-HTML_%2F_CSS_%2F_JS-1e293b)](#architecture)
[![Zero Build](https://img.shields.io/badge/build-zero_dependencies_offline-2e7d32)](#run-locally)

[Play Online](https://notnotnotnoone.github.io/santa-workplace/) · [The Desk Apps](#the-desk-apps) · [Architecture](#architecture) · [Run Locally](#run-locally)

<br />

<img src="./assets/readme/desk-3d-mug.gif" width="100%" alt="Santa's 3D desk: look around with the mouse, pick up the coffee mug, and drink it in three gulps" />

<sub>Look around with the mouse. The coffee is drinkable — and so are the cookies, milk, and candy canes.</sub>

</div>

---

## The Desk Apps

Pick up any of the five objects on the desk to launch a full-screen app — or inspect the **boombox** gadget to play carols. Every app also supports direct deep links (e.g. `index.html#app=wishlist-globe`).

| Desk Object | App | What You Can Do | Mobile |
|---|---|---|---|
| **Telescope** | **Polar Observatory** | Explore the December 2026 night sky over the North Pole with 764 stars, a time scrubber, and star-map poster export. | Yes |
| **Ticker** | **Workshop Telemetry** | Interactive exhibits reconstructing the sprint that built this desk from real AI session logs. | Yes |
| **Atlas** | **Santa Tracker** | Vote where Santa flies next and watch him race across a shared Earth. | Desktop |
| **Book** | **Wishlist Globe** | Zoom from 16,000 km down to a single doorstep, read the letter, and grant the wish. | Desktop |
| **Laptop** | **ClausBook** | Santa's personal computer with a full parody web inside: *Elfdeed*, *Sleddit*, *Elfipedia*, and *Claus Street*. | Desktop |

---

## Architecture

- **One cohesive OS:** Every app reads shared design tokens from [`core/tokens.css`](core/tokens.css) so the entire desk feels like a single machine. Raw hardcoded colors anywhere else fail automated checks.
- **100% offline & zero-build:** Double-click `index.html` from a local folder and everything works over `file://` — no bundler, no CDN, no `fetch`. All third-party libraries are vendored locally in `vendor/`.
- **Built for walk-up play:** Designed for unattended kiosk/Chromebook demos where a stranger walks up with no presenter. Every app is held to a **5-second rule** — something must move and invite a click immediately.

---

## Run Locally

**Just want to explore?** Open [`https://notnotnotnoone.github.io/santa-workplace/`](https://notnotnotnoone.github.io/santa-workplace/) or clone the repo and double-click `index.html`.

**Running automated checks & packaging:**

```bash
git clone https://github.com/notnotnotnoone/santa-workplace.git
cd santa-workplace
npm install
npx playwright install chromium
```

```bash
npm run check -- --app clausbook   # verify one app (screenshots saved to .check/)
npm run check                      # verify entire OS: classic + 3D desks, laptop + projector
npm run pack -- --submit           # package release (verifies every desk slot has an app)
```

For contribution guidelines and project rules, see [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`constitution.md`](constitution.md).

---

## Credits

Built in a week across **130+ pull requests** by **Daniel** (owner/core), **Jeremy** (3D desk), **Gretsky** (Wishlist Globe), and **Kherion** (Santa Tracker).
