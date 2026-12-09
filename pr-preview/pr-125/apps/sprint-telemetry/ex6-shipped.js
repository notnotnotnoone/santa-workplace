/*
 * apps/sprint-telemetry/ex6-shipped.js
 * Exhibit 06, What Shipped: every pull request since the Feature Wall's audit, in plain words, newest first.
 * Hand-kept from the GitHub pull requests (titles, descriptions and diff sizes), Dec 6 to Dec 8.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  /* who: telemetry ids. kind: app, core, desk, telemetry, fix. */
  var SHIPPED = [
{ pr: 122, when: 'Dec 8', who: ['daniel'], kind: 'fix', title: 'Final pass before submission',
      body: 'A "Just look around" button now waves the sign-in card away until the next visitor. "Still here?" no longer gets blocked by tiny flickers like the ClausBook flip clock, and the Put down, help and Rate buttons stay clear of the app titles and menu bar on a Chromebook screen. The unfinished stage show is no longer offered, and team notes stay out of the submitted folder.' },
    { pr: 121, when: 'Dec 8', who: ['daniel'], kind: 'desk', title: 'Telescope looks out the window; glow hides behind things',
      body: 'The telescope now points up and out through the window instead of at the wall, and the three presents on the right side of the desk are gone. The yellow glow no longer shows through things standing in front of an Object, and every App floats up, spins once and fades into the App again.' },
    { pr: 119, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Big telescope and huge Christmas tree on the floor',
      body: 'The telescope now stands tall on the floor behind the right end of the desk, still looking out the window, and a huge Christmas tree stands on the floor to the left. The window is wider and taller to match.' },
    { pr: 118, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Better tea towel pick-up and wiping',
      body: 'The tea towel now lifts off the desk and shakes open into a cloth. It presses flat on the glass to rub the fog away, leaving a clear trail, then flies back and folds up when put down.' },
    { pr: 117, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Zoom into an App; foggy window and tea towel',
      body: 'Clicking an App now zooms the camera straight in on it, then fades to black as the App opens, and putting it down zooms back out. The window is fogged up, and a glowing striped tea towel by the cookies lets you rub a clear patch that slowly mists over again.' },
    { pr: 116, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Computer tilted so you see a bit of its back',
      body: 'The old computer is turned a little to the right so part of its back shows, and the bow and candy cane are nudged out of its way.' },
    { pr: 115, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Old computer back, cookies at the front, brighter glow',
      body: 'ClausBook is the old computer again, bigger and turned so you see its side. The cookies and milk sit at the front edge, the Wishlist Globe moved to the back middle so it is easy to spot, the Polar Observatory is bigger, and the pick-up glow is much brighter.' },
    { pr: 114, when: 'Dec 8', who: ['jeremy'], kind: 'core', title: 'Hands-off guide for walk-up visitors',
      body: 'Visitors now get a welcome line on the desk, help and Rate buttons in the corner, hover cards on every Object and a short how-to card the first time each App opens. There is also a guestbook to leave a note in, and plaques on the Workshop Telemetry exhibits.' },
    { pr: 113, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Centred computer, wider keyboard, wider window',
      body: 'ClausBook\'s computer moved to the middle of the desk and grew, the keyboard is about 40% wider, and the Polar Observatory moved to the back right, turned to face the window. The window is wider too.' },
    { pr: 112, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'ClausBook: a full-size computer on the desk',
      body: 'ClausBook\'s computer now stands about two and a half times bigger on its own larger spot, moved forward from the back edge so it is easier to see and click.' },
    { pr: 111, when: 'Dec 8', who: ['jeremy'], kind: 'app', title: 'ClausBook: Claus Street moves inside',
      body: 'Claus Street is now a website inside ClausBook\'s browser, with its own Dock icon, and ClausBook takes over the quote-terminal model on the desk. The old computer model was retired for now.' },
    { pr: 108, when: 'Dec 8', who: ['jeremy'], kind: 'app', title: 'Claus Street: shorting and leverage buttons',
      body: 'The trading ticket now has keys for buy or cover, sell or short, leverage up to 10 times, and close, with a key strip always showing at the top. Positions show long or short, leverage, the price where you would be wiped out and a health bar, and margin calls and liquidations pop up as alerts.' },
    { pr: 107, when: 'Dec 8', who: ['jeremy'], kind: 'core', title: 'Handoff #105: the foyer front door, carols everywhere and a dozen fixes',
      body: 'Signing in is now the desk\'s front door: a card lists every name this laptop has seen, so a returning visitor taps their name to come back, and each visitor is greeted by name. Kiosk mode no longer gets stuck on: ?kiosk=0 really turns it off, and "Still here?" only appears after a full minute with no input and nothing the visitor is watching moving; any mouse movement dismisses it at once. The Boombox\'s carols play on under every App, with a small now-playing bar at the top to skip or stop. The snow globe can be grabbed and shaken. The hover glow is softer, and the window view is sharper and slides with the head instead of jumping. Santa Tracker runs fully offline on the Wishlist Globe\'s own wishes, Claus Street\'s market engine learns shorting and leverage, ClausBook gets seven new wallpapers and a Wallpapers window, and Polar Observatory gets a real loading screen.' },
    { pr: 106, when: 'Dec 8', who: ['daniel'], kind: 'app', title: 'Elfdeed: realistic counts and a much bigger feed',
      body: 'Elfdeed inside ClausBook gets believable numbers and far more posts, jobs and inbox messages, so it reads like a real busy site.' },
    { pr: 104, when: 'Dec 8', who: ['daniel'], kind: 'app', title: 'Sleddit: realistic upvotes and a much bigger feed',
      body: 'The Reddit parody\'s vote counts now look real, and the feed is much longer, so scrolling it keeps paying off.' },
    { pr: 103, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Sharper App models; ClausBook becomes a teal computer',
      body: 'All six App models on the 3D desk were rebuilt in Blender with crisp edges and lots of small detail: rivets and knurled knobs on the telescope, gears in the ticker\'s dome, a compass rose on the atlas, stamped envelopes in the wishlist book. ClausBook became a late-90s teal all-in-one computer with drilled speakers, a puck mouse and cables. Every model stays under 8,000 triangles.' },
    { pr: 101, when: 'Dec 8', who: ['jeremy'], kind: 'app', title: 'Claus Storefront: all 36 highlight cards',
      body: 'The last Claus TV+ slide and the remaining product highlight cards landed, so every one of the 36 cards in the store is finished.' },
    { pr: 102, when: 'Dec 8', who: ['jeremy'], kind: 'fix', title: 'Cookie files renamed past ad blockers',
      body: 'Ad blockers were hiding the desk\'s cookie models because of their file names. They were renamed, so the snack plate shows up for everyone.' },
    { pr: 100, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Santa eats the candy canes',
      body: 'Click either candy cane and Santa eats it in four bites from the straight end, with red and white shards, before it pops back. Both canes glow so visitors find them.' },
    { pr: 99, when: 'Dec 8', who: ['daniel'], kind: 'core', title: 'Dev mode (?dev=1)',
      body: 'A hidden developer panel with six tabs: real and uncapped frame rate, a Chromebook-size screen check, the foyer and kiosk simulator, AI Shield numbers, desk shortcuts and a submission radar. It loads nothing at all unless ?dev=1 is in the address.' },
    { pr: 98, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Real models for the six App Objects',
      body: 'The orange placeholder boxes on the desk were replaced by Blender models: a telescope, a ticker, an atlas, a book, a computer and a quote terminal, each fitted to its spot.' },
    { pr: 92, when: 'Dec 8', who: ['daniel'], kind: 'core', title: 'Wonderville foyer pivot',
      body: 'The desk was reshaped for four Chromebooks in a theatre foyer: visitor sign-in with an optional 4-digit PIN, Claus Street Insider Tips with an elves-hear-it countdown and an all-day Wolf of Wonderville board, and a Leave a Wish guestbook on the Wishlist Globe with a mailbox in your name.' },
    { pr: 96, when: 'Dec 8', who: ['daniel'], kind: 'core', title: 'Foyer server room',
      body: 'The live server learned a foyer role, so foyer laptops share one visitor list, one guestbook and one board. Names and wishes go through AI moderation, PINs are stored as salted hashes and five wrong tries lock a name for ten minutes.' },
    { pr: 93, when: 'Dec 8', who: ['jeremy'], kind: 'fix', title: 'Lighter Globe and Observatory for Chromebooks',
      body: 'Two small settings make the Wishlist Globe and the Polar Observatory draw fewer pixels on a school Chromebook, cutting lag spikes.' },
    { pr: 95, when: 'Dec 8', who: ['daniel'], kind: 'core', title: 'The foyer pivot, written down',
      body: 'The new rules for everyone: single-player walk-up first, Chromebook at 1366×648, no lag spikes, kiosk-proof, and phone code saved for the class demo.' },
    { pr: 88, when: 'Dec 8', who: ['jeremy'], kind: 'fix', title: 'No blank screen from old saved data',
      body: 'If the site fails to start, it recovers one step per reload: clear old saved data, then try the classic desk, then show a Try again message. Held Objects like the globe and the boombox stay still when dragged.' },
    { pr: 97, when: 'Dec 8', who: ['jeremy'], kind: 'desk', title: 'Santa\'s arm switched off for now',
      body: 'The animated arm is parked until it looks right, so the desk stays clean.' },
    { pr: 86, when: 'Dec 8', who: ['jeremy'], kind: 'fix', title: 'Never a blank screen after a deploy',
      body: 'Every deployed file now carries its own version tag, so a browser can never mix an old script with new ones after a quick run of deploys.' },
    { pr: 85, when: 'Dec 7', who: ['jeremy'], kind: 'fix', title: 'Fall back to the classic desk when 3D can\'t run',
      body: 'No fast graphics, an early error, no boot in 15 seconds, too few frames or a lost graphics context: the site switches to the classic desk by itself instead of showing nothing.' },
    { pr: 84, when: 'Dec 7', who: ['jeremy'], kind: 'desk', title: 'The 3D desk is the default',
      body: 'Opening the site now lands on the 3D desk; ?desk=classic keeps the flat one.' },
    { pr: 54, when: 'Dec 7', who: ['jeremy'], kind: 'desk', title: '3D desk phases 3 to 7',
      body: 'Fifteen Blender decorations make a busy desk; hover lifts and inks labels; the lamp clicks on for a roll call; picking up an App floats it into the lamplight; a room tone, desk sounds and five synthesised carols on a new boombox; a phone map view; and Santa\'s arm in mittens.' },
    { pr: 87, when: 'Dec 8', who: ['daniel'], kind: 'fix', title: 'Claus store buttons un-squashed',
      body: 'Buttons in the Claus store inside ClausBook no longer squash at smaller window sizes.' },
    { pr: 82, when: 'Dec 7', who: ['daniel'], kind: 'telemetry', title: 'Telemetry: the stage show, as a preview',
      body: 'The five-act stage show opens from the top bar under a clear "not finished" banner, without changing the aurora exhibits.' },
    { pr: 79, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: Feature Wall and Steering Map',
      body: 'Exhibit 05 counts every feature as outlined or executed per person, and maps how many human words steered each million AI tokens.' },
    { pr: 78, when: 'Dec 7', who: ['daniel'], kind: 'app', title: 'ClausBook: Claus OS X',
      body: 'Santa\'s computer as a glassy late-90s desktop: a self-typing login, wallpapers, a magnifying Dock, widgets and the Sleighfari browser hosting every parody site: the Claus store, Elfdeed, Sleddit and Elfipedia.' },
    { pr: 75, when: 'Dec 7', who: ['daniel'], kind: 'fix', title: 'Smoother Tracker and Globe',
      body: '900 presents burst onto the rooftops in three waves, and diving into a city now holds 60 frames a second on a normal laptop.' },
    { pr: 64, when: 'Dec 7', who: ['daniel'], kind: 'app', title: 'Claus Street: the North Pole Stock Exchange',
      body: 'A live trading floor of six North Pole tickers, elf bot desks, a news wire, options and a Closing Bell, already trading when you pick it up.' },
    { pr: 62, when: 'Dec 7', who: ['daniel'], kind: 'fix', title: 'Wishlist Globe: no city lag, and a paper airplane',
      body: 'City streets stopped rebuilding every frame (11 to 60 fps), and sending a wish folds the kid\'s letter into a paper dart that flies to the workshop.' },
    { pr: 60, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: the aurora redesign',
      body: 'This page: five exhibits under polar night, every number read live from the tracker.' },
    { pr: 90, when: 'Dec 8', who: ['daniel'], kind: 'telemetry', title: 'Telemetry: Outlined and Executed look different',
      body: 'The Outlined swatch looked the same as Executed. It now shows the blueprint grid, in both the Feature Wall key and the track labels.' },
    { pr: 83, when: 'Dec 7', who: ['daniel'], kind: 'telemetry', title: 'Telemetry: arrow key hint on the stage show',
      body: 'The stage show banner now tells you the right arrow goes forward and the left arrow goes back.' },
    { pr: 81, when: 'Dec 7', who: ['jeremy'], kind: 'fix', title: 'Telemetry: Steering Map loads again',
      body: 'The Steering Map exhibit was failing to load and showing "could not load". It now redraws itself properly when the window changes size.' },
    { pr: 76, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: builder cards recounted',
      body: 'The builder cards showed the Dec 6 audit. They now count the code that is really on the main branch, and the commit and pull request totals come live from the tracker.' },
    { pr: 73, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: fresh numbers for Jeremy',
      body: 'Jeremy\'s AI usage was re-counted to include the day\'s work, which nudged the team total up to about 1.97 billion tokens.' },
    { pr: 72, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: Sleddit joins "who led each project"',
      body: 'Daniel\'s Sleddit now shows in the project list, striped as not merged yet. Across all twelve projects, Daniel and Jeremy each led six.' },
    { pr: 70, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: who led each project',
      body: 'A new block on the line-up exhibit splits each project\'s code by author and says who led it, with unfinished pull requests striped and counted separately from merged work.' },
    { pr: 66, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: efficiency numbers stay live',
      body: '"Tokens per surviving line" and "tokens per word typed" were typed in by hand and went stale after every tracker run. They are now worked out live from the real numbers.' },
    { pr: 65, when: 'Dec 7', who: ['jeremy'], kind: 'telemetry', title: 'Telemetry: fresh numbers for Jeremy',
      body: 'Jeremy re-ran the tracker, which more than doubled his counted AI usage, to about 1.55 billion tokens, and lifted the team total to about 1.93 billion.' },
    { pr: 61, when: 'Dec 7', who: ['gretsky'], kind: 'app', title: 'Claus store: fallback pictures and readable slide text',
      body: 'Missing product pictures now fall back to real product photos, and the Claus TV+ slides and shelf cards get a soft dark fade so white text stays easy to read over photos.' }
  ];

  /* Planned and not shipped yet. status: next (being worked on or queued), later, idea. */
  var PLANNED = [];
  var STATUS = { next: 'Up next', later: 'Later', idea: 'Idea' };

  var KIND = { app: 'App', core: 'Core', desk: '3D desk', telemetry: 'Telemetry', fix: 'Fix' };

  ST.ex.shipped = function (section, ctx, M) {
    var L = ST.lib;
    function name(id) { var p = M.person ? M.person(id) : null; return L.esc((p && p.name) || id); }
    var merged = SHIPPED.filter(function (s) { return !s.open; }).length;
    var rows = SHIPPED.map(function (s) {
      return '<article class="st-ship st-ship--' + s.kind + (s.open ? ' is-open' : '') + '">' +
        '<header><span class="st-ship-pr">#' + s.pr + '</span><span class="st-ship-kind">' + KIND[s.kind] + '</span>' +
        (s.open ? '<span class="st-ship-open">Open</span>' : '') + '<span class="st-ship-when">' + s.when + '</span></header>' +
        '<h3>' + L.esc(s.title) + '</h3><p>' + L.esc(s.body) + '</p>' +
        '<footer>' + s.who.map(function (id) { return '<span><i class="st-dot" style="background:var(--st-p-' + id + ')"></i>' + name(id) + '</span>'; }).join('') + '</footer>' +
      '</article>';
    }).join('');
    var plans = PLANNED.map(function (s) {
      return '<article class="st-ship st-ship--' + s.kind + ' is-plan">' +
        '<header><span class="st-ship-kind">' + KIND[s.kind] + '</span><span class="st-ship-open">' + STATUS[s.status] + '</span></header>' +
        '<h3>' + L.esc(s.title) + '</h3><p>' + L.esc(s.body) + '</p>' +
        '<footer>' + (s.who.length ? s.who.map(function (id) { return '<span><i class="st-dot" style="background:var(--st-p-' + id + ')"></i>' + name(id) + '</span>'; }).join('') : '<span>Unassigned</span>') + '</footer>' +
      '</article>';
    }).join('');
    section.innerHTML =
      '<header class="st-ex-head">' +
        '<p class="st-eyebrow">06 · What Shipped</p>' +
        '<h2 class="st-h">' + SHIPPED.length + ' pull requests. <em>' + merged + ' merged in three days.</em></h2>' +
        '<p class="st-lede">Everything since the Feature Wall\'s audit, newest first, in plain words: what a visitor would notice, and why it changed.</p>' +
      '</header>' +
      '<div class="st-ships" data-stop>' + rows + '</div>' +
      (PLANNED.length ? '<header class="st-ex-head st-plan-head"><p class="st-eyebrow">Planned</p><h2 class="st-h">' + PLANNED.length + ' things <em>still to come.</em></h2>' +
        '<p class="st-lede">What the team plans to build next, in plain words.</p></header>' +
        '<div class="st-ships" data-stop>' + plans + '</div>' : '');
    return null;
  };
})();
