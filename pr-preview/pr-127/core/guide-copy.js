/*
 * core/guide-copy.js: every word the hands-off guide says (issue #110). Classic script, loaded before core/guide.js.
 * Nobody stands next to the laptop when a judge tries the desk, so the desk and every App quietly explain themselves.
 * Keep it plain English, short and warm. No emoji (the guide draws its own inline SVG).
 *
 *   apps[id]   what: one crisp sentence  ·  tries: 2-3 short "Try this" lines  ·  hook: the one-liner on the desk tooltip
 *              cue: the tooltip's action line
 *   pieces[n]  the desk treats (snow globe, cookies, milk, mug, candy cane): hook + cue
 *   keys       the quick controls on the Workshop Guide
 */
(function () {
  'use strict';

  var apps = {
    'polar-observatory': {
      hook: 'Santa\'s live December night sky from the North Pole.',
      what: 'Santa\'s live December night sky from 90°N, with Polaris right overhead.',
      tries: [
        'Drag the sky to look around, and scroll to zoom',
        'Click any star or object to inspect it',
        'Toggle constellations, the aurora, or the time'
      ]
    },
    'sprint-telemetry': {
      hook: 'How four students and AI built this whole desk in one weekend.',
      what: 'Five live exhibits that show how four students and their AI agents built this entire OS in one weekend.',
      tries: [
        'Scroll through all the exhibits, or jump with the chapter rail',
        'Play with the charts: pull back the zoom-out, click a spotlight, replay the weekend',
        'Click Presenter, then glide with the Space bar'
      ]
    },
    'santa-tracker': {
      hook: 'Test-fly Santa\'s route and vote where the sleigh goes next.',
      what: 'Live flight command for Santa\'s test run across the globe.',
      tries: [
        'Follow Santa\'s route and live telemetry',
        'Vote on detours, or boost the sleigh',
        'Delivered cities glow gold back in Wishlist Globe'
      ]
    },
    'wishlist-globe': {
      hook: 'Zoom to a kid\'s doorstep, read their letter, grant the wish.',
      what: 'Zoom from space down to a kid\'s doorstep, read their letter, and grant their wish.',
      tries: [
        'Drag to spin the Earth, and scroll to zoom in',
        'Click any glowing pin to open a letter',
        'Grant wishes and watch delivered cities light up gold'
      ]
    },
    'clausbook': {
      hook: 'Santa\'s laptop: Claus OS X and every North Pole website.',
      what: 'Santa\'s own laptop, running Claus OS X and the whole North Pole web.',
      tries: [
        'Open apps and the Sleighfari browser from the dock',
        'Open Claus Street from the dock and trade on the North Pole Stock Exchange',
        'Explore North Pole websites and Santa\'s files'
      ]
    },
    'boombox': {
      hook: 'Plays carols for the whole desk.',
      cue: 'Click to inspect'
    }
  };

  var pieces = {
    'snow-globe': { title: 'Snow globe', hook: 'A tiny North Pole that remembers every shake.', cue: 'Click to shake' },
    'cookies': { title: 'Cookies', hook: 'Still warm. Santa will not say no.', cue: 'Click to take a bite' },
    'milk': { title: 'Glass of milk', hook: 'The other half of the cookie rule.', cue: 'Click to sip' },
    'towel': { title: 'Tea towel', hook: 'The window keeps fogging up.', cue: 'Click, then rub the window' },
    'mug': { title: 'Hot cocoa', hook: 'Steaming, and a little too hot to rush.', cue: 'Click to sip' },
    'candy-cane': { title: 'Candy cane', hook: 'Peppermint, for emergencies.', cue: 'Click to bite' }
  };

  var keys = [
    { k: 'Click', d: 'pick an object up' },
    { k: 'Esc', d: 'set it back down' },
    { k: '/', d: 'search the desk' },
    { k: 'M', d: 'mute or unmute' },
    { k: '?', d: 'open this guide' }
  ];

  NOEL.guideCopy = {
    apps: apps,
    pieces: pieces,
    keys: keys,
    whisper: 'Welcome to Santa’s Desk. Hover any object to preview, click to pick it up, press <kbd>Esc</kbd> to set it back down.',
    nudge: 'Enjoying Santa’s Desk? Rate your favourites, leave a note, or star us on GitHub.',
    github: 'https://github.com/notnotnotnoone/santa-workplace',
    githubLine: 'Built by 4 students — a GitHub star makes our day.'
  };
})();
