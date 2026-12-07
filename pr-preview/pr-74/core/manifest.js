/*
 * core/manifest.js: the app roster. Daniel-owned.
 *
 * The roster grows one app at a time: register the slot here on `main` FIRST,
 * then open the issue. App branches never edit this file.
 *
 * Slot fields:
 *   id      kebab-case; the app lives in apps/<id>/ and registers with this id
 *   title   window title and launcher label
 *   owner   who builds it
 *   object  what it is on Santa's desk (radio, ledger, globe...): drives future launcher art
 *   kind    app (Pick up, full screen; the default) | toy | gadget (Inspect). Toys and
 *           gadgets are not built yet; the desk reads this to decide how an Object is shown
 *   spot    optional layout name, such as app1 or toy3 (sideLeft and sideRight hold Decorations).
 *           Omit it and the desk picks the first free Spot of the right size
 *   size    initial window size [width, height]. Classic desk only, going away
 *   blurb   one line for the dock tooltip, search, and the "still in the workshop" card
 *   mobile  false by default (phones get a "best on a laptop" card). Set true ONLY with
 *           Daniel's sign-off in the Brief when the app is genuinely effortless with touch
 *           and has an explicit phone layout in its Spec (no squeezed desktop UI)
 *
 * A slot whose apps/<id>/app.js does not exist yet shows as "still in the workshop".
 *
 * Example:
 *   { id: 'sleigh-sim', title: 'Sleigh Sim', owner: 'jeremy', object: 'globe',
 *     size: [960, 600], blurb: 'Fly the route before Christmas Eve.', mobile: false }
 */
NOEL.defineSlots([
  { id: 'polar-observatory', title: 'Polar Observatory', owner: 'jeremy', kind: 'app', object: 'telescope', size: [1040, 680], blurb: "Santa's view of the December night sky, with Polaris overhead.", mobile: true },
  { id: 'sprint-telemetry', title: 'Workshop Telemetry', owner: 'daniel', kind: 'app', object: 'ticker', size: [1120, 720], blurb: 'The hackathon sprint unrolled into five live telemetry exhibits.', mobile: true },
  { id: 'santa-tracker', title: 'Santa Tracker', owner: 'kherion', kind: 'app', object: 'atlas', blurb: 'Help Santa test-fly his route: vote where he goes next.', mobile: false },
  { id: 'wishlist-globe', title: 'Wishlist Globe', owner: 'gretsky', kind: 'app', object: 'book', size: [1080, 700], blurb: "Zoom from the whole Earth down to one kid's doorstep, read their letter to Santa, and grant the wish.", mobile: false },
  { id: 'storefront', title: 'Storefront', owner: 'daniel', kind: 'app', object: 'laptop', blurb: 'A classic storefront web page, Santa edition: browse, pick a finish, fill the bag.', mobile: false },
  { id: 'job-board', title: 'Elfdeed', owner: 'daniel', kind: 'app', object: 'monitor', blurb: 'A job search site for North Pole elves: search, filter, save and apply.', mobile: false },
  { id: 'claus-street', title: 'Claus Street', owner: 'daniel', kind: 'app', object: 'quote-terminal', blurb: 'North Pole Stock Exchange: a live crowd-driven trading floor for Claus, Elfdeed, Sleigh Air and holiday commodities.', mobile: false },
  { id: 'elfipedia', title: 'Elfipedia', owner: 'jeremy', kind: 'app', object: 'laptop', spot: 'sill1', blurb: 'The Free North Pole Encyclopedia (That Santa Technically Reviews): rabbit holes, edit wars and a very angry mod bot.', mobile: false }
]);
