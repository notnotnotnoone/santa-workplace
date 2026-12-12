# Santa's Workplace

Sit at Santa's desk under the northern lights. Every object you pick up becomes a full app.

**Play it:** https://notnotnotnoone.github.io/santa-workplace/. Or double-click `index.html` from the repo. No build step, plain HTML/CSS/JS, works from `file://` offline.

<p align="center">
  <img src="./assets/readme/desk-3d-mug.gif" width="100%" alt="The 3D desk: look around Santa's desk, then click the coffee mug and drink it in three gulps">
</p>

*The 3D desk. Looking around is the mouse. The coffee is drinkable. So are the cookies, the milk, and the candy canes.*

## The apps

Five objects on the desk, each one a full-screen app. One line each, from `core/manifest.js`:

* **Polar Observatory** (telescope), the December 2026 night sky over the North Pole, 764 stars, time scrubber, star-map poster export. Works on phones.
* **Workshop Telemetry** (ticker), the weekend this desk got built, told in live exhibits generated from our real AI logs. Works on phones.
* **Santa Tracker** (atlas), vote where Santa flies next, watch him race there on the shared Earth.
* **Wishlist Globe** (book), scroll from 16,000 km down to one kid's doorstep, read the letter, grant the wish.
* **ClausBook** (computer), Santa's laptop, with a parody web inside: elfdeed, sleddit, elfipedia, claus-street.

Plus a **boombox** gadget that plays carols when you inspect it. Deep link straight into any app: `index.html#app=wishlist-globe`.

## Why it holds together

Every app reads the same tokens in `core/tokens.css`, so the desk looks like one machine instead of five student pages. Raw colors anywhere else fail the automated check.

It runs from a double-clicked folder with zero internet. That was the actual grading setup: Mr. E opens `index.html` on his laptop. No build, no CDN, no `fetch`. Libraries live in `vendor/`.

It is built for one stranger walking up alone. The winning sites sit on school Chromebooks on a foyer table while crowds walk past, so each app has to hook someone with no presenter explaining anything. The 5-second rule is enforced by review: if nothing moves and invites a click, the PR does not merge.

## Building with it

```sh
gh repo clone notnotnotnoone/santa-workplace
cd santa-workplace
npm install
npx playwright install chromium
```

```sh
npm run check -- --app clausbook   # one app, screenshots land in .check/
npm run check                      # whole OS: classic + 3D desks, laptop + projector
npm run pack -- --submit           # refuse to package unless every slot has an app
```

Talk through the idea in the Meet, branch off `main`, build in `apps/<id>/`, open a PR. Every PR gets a live preview link. Issues are optional. Full loop: `CONTRIBUTING.md`. Law: `constitution.md`.

130+ PRs in about a week, by Daniel (owner/core), Jeremy (3D), Gretsky (globe), Kherion (tracker). Four friends in one Meet.
