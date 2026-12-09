/*
 * apps/sprint-telemetry/ex6-shipped.js
 * Exhibit 06, What Shipped: every pull request since the Feature Wall's audit, in plain words, newest first.
 * Hand-kept from the GitHub pull requests (titles, descriptions and diff sizes), Dec 7 to Dec 8.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  /* who: telemetry ids. kind: app, core, desk, telemetry, fix. */
  var SHIPPED = [
    { pr: 105, when: 'Dec 8', who: ['jeremy'], kind: 'core', title: 'Handoff #105: the foyer front door, carols everywhere and a dozen fixes',
      body: 'Signing in is now the desk\'s front door: a card lists every name this laptop has seen, so a returning visitor taps their name to come back, and each visitor is greeted by name. Kiosk mode no longer gets stuck on: ?kiosk=0 really turns it off, and "Still here?" only appears after a full minute with no input and nothing the visitor is watching moving; any mouse movement dismisses it at once. The Boombox\'s carols play on under every App, with a small now-playing bar at the top to skip or stop. The snow globe can be grabbed and shaken. The hover glow is softer, and the window view is sharper and slides with the head instead of jumping. Santa Tracker runs fully offline on the Wishlist Globe\'s own wishes, Claus Street\'s market engine learns shorting and leverage, ClausBook gets seven new wallpapers and a Wallpapers window, and Polar Observatory gets a real loading screen.' },
    { pr: 106, when: 'Dec 8', who: ['daniel'], kind: 'app', open: true, title: 'Elfdeed: realistic counts and a much bigger feed',
      body: 'Elfdeed inside ClausBook gets believable numbers and far more posts, jobs and inbox messages, so it reads like a real busy site.' },
    { pr: 104, when: 'Dec 8', who: ['daniel'], kind: 'app', open: true, title: 'Sleddit: realistic upvotes and a much bigger feed',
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
      body: 'This page: five exhibits under polar night, every number read live from the tracker.' }
  ];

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
    section.innerHTML =
      '<header class="st-ex-head">' +
        '<p class="st-eyebrow">06 · What Shipped</p>' +
        '<h2 class="st-h">' + SHIPPED.length + ' pull requests. <em>' + merged + ' merged in two days.</em></h2>' +
        '<p class="st-lede">Everything since the Feature Wall\'s audit, newest first, in plain words: what a visitor would notice, and why it changed.</p>' +
      '</header>' +
      '<div class="st-ships" data-stop>' + rows + '</div>';
    return null;
  };
})();
