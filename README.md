<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Santa's Workplace — sit at Santa's desk under the northern lights, pick up an object and it becomes a full app">
</p>

# Santa's Workplace

> Sit at Santa's desk under the northern lights. Every object you pick up becomes a full app.

**Live:** https://notnotnotnoone.github.io/santa-workplace/ — **Run it locally:** double-click `index.html`. No build step. Plain HTML/CSS/JS. Works from `file://` offline.

<p align="center">
  <img src="./assets/readme/desk.png" width="100%" alt="The desk: aurora sky, wordmark, dock of apps, search and clock">
</p>

*The desk. Click the sky. Pick something up. 129 PRs in one week.*

<p align="center">
  <img src="./assets/readme/desk-flythrough.gif" width="100%" alt="Flythrough: sweep the aurora, open search, pick up the Wishlist Globe from the dock, zoom, put it back down">
</p>

*Flythrough: sweep the sky → `Ctrl+K` search → pick up Wishlist Globe from the dock → zoom → `Esc` puts it down.*

<p align="center">
  <img src="./assets/readme/desk-3d.png" width="100%" alt="3D desk preview: the same desk as a 3D scene from the chair">
</p>

*3D desk preview (`?desk=3d`, first pass). Same sky, same objects — the boombox gadget lives here.*

Deep links: `index.html#app=wishlist-globe` opens an app directly. 3D preview: `index.html?desk=3d`. Foyer kiosk: `?kiosk=1`.

## Proof first — it moves

You are Santa. Something moves, reacts, and invites a click in the first 5 seconds — or the PR doesn't merge.

### Wishlist Globe — 16,000 km to a doorstep

<p align="center">
  <img src="./assets/readme/wishlist-zoom.gif" width="100%" alt="Wishlist Globe: scroll from Earth orbit down through cities to one kid's glowing doorstep">
</p>

Scroll Globe → Cities → Towns → Streets → Doorstep. City lights, skylines, blooming kid clusters, cozy houses. 150 built-in letters + live human wishes on gold pins. Leave a wish and it moves into a real house with your name painted on the mailbox.

<p align="center">
  <img src="./assets/readme/wishlist-globe.png" width="100%" alt="Wishlist Globe app open on the desk">
</p>

### Polar Observatory — drag the December sky

<p align="center">
  <img src="./assets/readme/polar-drag.gif" width="100%" alt="Polar Observatory: drag with inertia across the December 2026 night sky">
</p>

Pick up the telescope: Polaris overhead, the whole December 2026 sky wheeling. Drag with inertia, scroll to zoom, hover a star to read it. Time scrubber (Now / Solstice / Christmas Eve) + framed star-map poster export. 6 stands: Pole, Vancouver, New York, London, Tokyo, Sydney. 764 stars, 24 constellations, Geminids. GPU aurora + Blender-baked arctic world; 2D fallback with no WebGL.

<p align="center">
  <img src="./assets/readme/polar-observatory.png" width="100%" alt="Polar Observatory app open on the desk">
</p>

### ClausBook — the login types itself

<p align="center">
  <img src="./assets/readme/clausbook-login.gif" width="100%" alt="ClausBook: frosted login types Santa's password by itself, then the desktop fades in">
</p>

Santa's laptop, Claus OS X “Snow Reindeer”: frosted login → 10 wallpapers, glass Dock with magnification, Aqua windows, Dashboard widgets. Sleighfari browser with every parody site — `claus.np` (Apple), `elfdeed.np` (Indeed/LinkedIn), `sleddit.np` (Reddit), `elfipedia.np` (Wikipedia), `claus-street.np` (Robinhood live trading floor). Real redirects, autocomplete, Top Sites, Workshop IT firewall page.

<p align="center">
  <img src="./assets/readme/clausbook.png" width="100%" alt="ClausBook desktop open on the desk">
</p>

### Santa Tracker — vote the route, watch it fly

<p align="center">
  <img src="./assets/readme/tracker-flight.gif" width="100%" alt="Santa Tracker flight: surprise city, race in, burst, stamps">
</p>

<p align="center">
  <img src="./assets/readme/santa-tracker-still.png" width="100%" alt="Santa Tracker practice flight over the shared Earth">
</p>

Practice flight on the same shared Earth as the Globe. Pick a city → Santa races there → dives in → present burst → wish-lights turn gold → 5 wishes stamped “Approved”. Chromebook-budget rendering (pixel ratio capped at 1.5, shaders compiled once).

### Workshop Telemetry — the receipts

<p align="center">
  <img src="./assets/readme/telemetry-scroll.gif" width="100%" alt="Workshop Telemetry: scrolling the live exhibits">
</p>

<p align="center">
  <img src="./assets/readme/sprint-telemetry-still.png" width="100%" alt="Workshop Telemetry: the hackathon sprint told in live exhibits">
</p>

One weekend of AI-built software in live exhibits — Scale, Parallel Sessions, Every Action, Codebase, Lineup, What Shipped. Every number reads live from `telemetry/` (Claude Code + Antigravity + Codex logs, git/GitHub, honest pricing). Presenter mode + Space. This is how the desk got built in a week.

Gadget on the desk: **Boombox** — inspect it, turn the dials, the carol really changes. A Toy with a function, never connected to an app.

## What it is

A virtual Santa's computer. 5 apps + 1 gadget on a desk under the aurora, each looking like the inside of the object you picked up:

| Object | App | Owner | Mobile |
|---|---|---|---|
| telescope | Polar Observatory | Jeremy | yes |
| ticker | Workshop Telemetry | Daniel | yes |
| atlas | Santa Tracker | Kherion | no |
| book | Wishlist Globe | Gretsky | no |
| computer | ClausBook | Daniel | no |
| boombox | Boombox (gadget) | core | — |

Core owns the chrome: desk, aurora shader, pick-up transition, Put-down control, dock, search (`Ctrl/⌘K`), toasts, deep links. Apps paint only inside their own root.

## Why this isn't another student site

* **One cohesive OS, not 5 pages.** Every app reads `core/tokens.css` (glacier `--accent`, lamplight `--gold`, snowlight ink). Restyle the desk, every app follows. Raw colors outside one palette block fail `npm run check`.
* **No build, no network, no excuses.** Classic `<script>` only. No `import`/`export`, no `fetch`, no CDNs, no web fonts. Libraries vendored (`three`, `gsap`, `zzfx`, `klinecharts`, `caveat`). Opens from a folder on a laptop with zero internet.
* **Single-player walk-up is the product.** Wonderville has no stage show — winners run on school Chromebooks (1366×648) on a foyer table. A stranger with no presenter must be hooked solo. Hotspot sync + AI moderation amplify it; offline it just works.
* **Foyer-proofed.** `?kiosk=1` “Still here?” + auto sign-out. One visitor identity (name + optional 4-digit PIN, never a password) shared across apps.
* **129 PRs.** Meet → branch `app/<id>` → build in `apps/<id>/` → `npm run check -- --app <id>` → PR → live preview → merge → live. Taste beats soup. Slop dies on sight.

## How to use it

```sh
# play it
double-click index.html
# file:// is the real test. npx serve . works too.

# build with it (one-time, 10 min)
gh repo clone notnotnotnoone/santa-workplace
cd santa-workplace
npm install
npx playwright install chromium
```

```sh
npm run check -- --app clausbook   # one app (screenshots land in .check/)
npm run check                      # whole OS: classic + 3D, laptop + projector,
                                   # console errors, NOEL violations, network, overflow, leaks
npm run pack                       # runtime (index.html + core + apps + vendor) to dist/
npm run pack -- --submit           # refuse unless every slot has apps/<id>/app.js
```

Builder vocabulary: Desk / Seat / Cabin / Outside / Sky / Blotter / Spot / Object (Toy = Inspect for fun, Gadget = Inspect with function, App = Pick up full-screen) / Decoration / Inspect / Pick up / Put down. Specs: `CONTEXT.md`, `constitution.md`, `AGENTS.md`. New here? `CONTRIBUTING.md`.

## Limits, honestly

* 3D desk (`?desk=3d`) is a first pass — apps must be full-screen at any size via `ctx.onResize`, never rely on manifest `size`. Escape puts the object down.
* Top-left 150×64 belongs to core. Keep out.
* Phones are laptop-first. Don't squeeze desktop UI.
* `core/contract.js` is add-only. One owner per key (`wishes.live`, `visitor.name`, `foyer.*`, `tracker.delivered`). Undeclared access fails check.
* Built for a 9th-grade CS Christmas comp (sole judge Mr. E, Top 4 → Wonderville foyer, 2 non-AI + 2 AI). Submission was an offline folder.

## Who built it

Daniel (owner / core / merges + ClausBook + Telemetry) · Jeremy (heaviest 3D + Observatory) · Gretsky (Globe) · Kherion (Tracker). Four friends in one Meet. High bar, low ceremony.
