# The hands-off guide (issue #110)

Nobody stands next to the laptop when a judge tries Santa's Workplace, so the desk and every App quietly explain
themselves. It is all core code (`core/guide.js`, `core/guide-copy.js`, styles at the end of `core/shell.css`); Apps
need no code to take part.

## What a visitor gets

- **Welcome line**: once per laptop, near the bottom, after the opening and the sign-in door. Fades by itself, or the
  instant they click or press a key.
- **Corner buttons** (next to Mute): **Rate** and **?**. `?` (or the `?` key) opens the **Workshop Guide**: every App
  with a Visited tick and a one-click jump, plus the quick keys.
- **Hover cards**: rest the pointer on any App, the Boombox, the snow globe, cookies, milk, mug or candy cane and a card
  shows the title, a Visited mark, the visitor's star rating, a one-line hook and the action cue.
- **Inside every App**: the first time it opens, a small "How to use" card slides into the bottom-left corner (what it
  is, 2-3 things to try, Got it). It leaves on the first real click or key after a short grace beat, or after about
  11 seconds. A `?` pill brings it back; a **Rate** pill rates that App (1-5 stars + heart) and links to the note box.
  Both pills sit beside Core's Put down control.
- **Guestbook**: GitHub star link, overall stars + heart, a stars-and-heart row per App, and a one-line note.
  Notes pass the foyer word guard (`NOEL.foyer._guard`).
- **One nudge**: after two Apps have been visited and the visitor is back on the desk.

Automated browsers skip the unprompted parts (welcome, auto "How to use" cards, nudge). Add `?guide=1` to force them.

## Adding or changing words

Everything a visitor reads lives in `core/guide-copy.js`: `apps[id]` (`hook`, `what`, `tries`), `pieces`, `keys`. A new
App gets a card the moment its id has an entry there. No emoji; the guide draws its own inline SVG.

## Ratings and notes: saved here, sent if you plug in a database

Everything is saved in `localStorage` (`noel:guide:v1`) the moment it is pressed, so the Guestbook always feels alive
offline. To also collect answers from every visitor, set `ENDPOINT` at the top of `core/guide.js` (https only), or open
the desk once with `?guestbook=https://your.endpoint` (remembered on that laptop; `?guestbook=off` forgets it).

Each answer is sent with `navigator.sendBeacon` as a small `text/plain` JSON body, only when the visitor presses
something. There is no network activity on load, hover or app open, and no `fetch`/`XMLHttpRequest`, so `npm run check`
stays happy. Shapes:

```json
{ "v": 1, "kind": "rating", "target": "overall | <app id>", "stars": 0, "liked": false, "visitor": "", "at": 0 }
{ "v": 1, "kind": "note", "name": "", "text": "", "from": "desk | <app id>", "visitor": "", "at": 0 }
```

A Google Apps Script web app (`doPost(e)` reads `e.postData.contents`) or any small serverless function works; the
reply is ignored.

## Workshop Telemetry

`apps/sprint-telemetry/plaques.js` adds a "Why this matters" plaque under each exhibit's heading (with one-click "Try it"
chips that scroll to a real control and press it), hover-to-explain terms, and a quiet navigation cue in the top bar.
All numbers come from the same model as the charts.
