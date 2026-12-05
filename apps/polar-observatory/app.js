/*
 * apps/polar-observatory/app.js: Polar Observatory (issue #2), build steps 1 to 4.
 *
 * 1. Pick up the telescope and you are at the North Pole, looking straight up: Polaris overhead and the whole
 *    December 2026 sky wheeling around it. Drag to look around (with inertia), scroll or pinch to zoom, hover or
 *    click a star or constellation to read about it.
 * 2. Save the current view as a framed star-map poster (PNG), with place, coordinates, date and an optional title.
 * 3. The sky reacts to world.weather: snow hazes it, a blizzard rolls storm clouds across the lens. The Optical
 *    Chart Overlay etches constellation lines and coordinate ticks onto the eyepiece glass, crisp through cloud.
 * 4. A time scrubber along the bottom, with quick jumps (Now, Solstice, Christmas Eve) and play/pause.
 *
 * Star and constellation data: catalog.js (licences and credits in its header), loaded once with a classic
 * <script> tag so it works from file://. Colours come from the palette in app.css through ctx.token().
 * Core owns Escape and the top-left corner (putting the App down): this app binds neither.
 */
(function () {
  'use strict';

  var ID = 'polar-observatory';
  var D2R = Math.PI / 180;
  var R2D = 180 / Math.PI;
  var HOUR = 3600000;

  var LATITUDE = 90;            // the North Pole
  var LONGITUDE = 0;
  var PLACE = 'North Pole';
  var TIME_LAPSE = 360;         // playing: one turn of the sky in about four minutes
  var FOV_MIN = 25;
  var FOV_MAX = 105;
  var FOV_START = 96;
  var CORNER = { w: 80, h: 64 }; // core's put-down control lives here
  var DEC_START = Date.UTC(2026, 11, 1);
  var DEC_END = Date.UTC(2027, 0, 1);
  var SOLSTICE = Date.UTC(2026, 11, 21, 20, 50);   // December solstice 2026, 20:50 UTC
  var CHRISTMAS_EVE = Date.UTC(2026, 11, 24, 22, 0);

  var CONSTELLATION_NAMES = {
    And: 'Andromeda', Ant: 'Antlia', Aps: 'Apus', Aql: 'Aquila', Aqr: 'Aquarius', Ara: 'Ara', Ari: 'Aries',
    Aur: 'Auriga', Boo: 'Boötes', CMa: 'Canis Major', CMi: 'Canis Minor', CVn: 'Canes Venatici',
    Cae: 'Caelum', Cam: 'Camelopardalis', Cap: 'Capricornus', Car: 'Carina', Cas: 'Cassiopeia',
    Cen: 'Centaurus', Cep: 'Cepheus', Cet: 'Cetus', Cha: 'Chamaeleon', Cir: 'Circinus', Cnc: 'Cancer',
    Col: 'Columba', Com: 'Coma Berenices', CrA: 'Corona Australis', CrB: 'Corona Borealis', Crt: 'Crater',
    Cru: 'Crux', Crv: 'Corvus', Cyg: 'Cygnus', Del: 'Delphinus', Dor: 'Dorado', Dra: 'Draco',
    Equ: 'Equuleus', Eri: 'Eridanus', For: 'Fornax', Gem: 'Gemini', Gru: 'Grus', Her: 'Hercules',
    Hor: 'Horologium', Hya: 'Hydra', Hyi: 'Hydrus', Ind: 'Indus', LMi: 'Leo Minor', Lac: 'Lacerta',
    Leo: 'Leo', Lep: 'Lepus', Lib: 'Libra', Lup: 'Lupus', Lyn: 'Lynx', Lyr: 'Lyra', Men: 'Mensa',
    Mic: 'Microscopium', Mon: 'Monoceros', Mus: 'Musca', Nor: 'Norma', Oct: 'Octans', Oph: 'Ophiuchus',
    Ori: 'Orion', Pav: 'Pavo', Peg: 'Pegasus', Per: 'Perseus', Phe: 'Phoenix', Pic: 'Pictor',
    PsA: 'Piscis Austrinus', Psc: 'Pisces', Pup: 'Puppis', Pyx: 'Pyxis', Ret: 'Reticulum',
    Scl: 'Sculptor', Sco: 'Scorpius', Sct: 'Scutum', Ser: 'Serpens', Sex: 'Sextans', Sge: 'Sagitta',
    Sgr: 'Sagittarius', Tau: 'Taurus', Tel: 'Telescopium', TrA: 'Triangulum Australe', Tri: 'Triangulum',
    Tuc: 'Tucana', UMa: 'Ursa Major', UMi: 'Ursa Minor', Vel: 'Vela', Vir: 'Virgo', Vol: 'Volans',
    Vul: 'Vulpecula'
  };

  var STAR_NOTES = {
    Polaris: 'The North Star. From the North Pole it hangs almost exactly overhead, and the whole sky turns around it.',
    Sirius: 'The brightest star in the night sky, and one of the nearest stars to the Sun.',
    Canopus: 'The second-brightest star in the sky, a giant that southern sailors steered by.',
    Arcturus: 'An orange giant, the brightest star north of the celestial equator.',
    Vega: 'A young white star. It was the pole star 12,000 years ago and will be again.',
    Capella: 'Looks like one golden star, but it is two giant stars orbiting each other.',
    Rigel: "A blue supergiant at Orion's foot, tens of thousands of times brighter than the Sun.",
    Procyon: 'A nearby yellow-white star with a tiny white dwarf companion.',
    Betelgeuse: "A red supergiant so large it would swallow Jupiter's orbit. One day it will explode.",
    Aldebaran: 'The red eye of Taurus, an orange giant about forty times wider than the Sun.',
    Antares: 'A red supergiant whose name means "rival of Mars", for its colour.',
    Pollux: 'The brighter of the Gemini twins: an orange giant with a planet of its own.',
    Castor: 'Looks like one star, but it is a family of six stars bound together.',
    Deneb: 'One of the most luminous stars you can see without a telescope, and one of the farthest.',
    Altair: 'Spins so fast that it bulges at its equator.',
    Regulus: 'The heart of Leo, spinning so quickly it is close to flying apart.',
    Spica: 'Two hot blue stars orbiting so closely that they pull each other into egg shapes.',
    Mirfak: 'The brightest star of Perseus, at the heart of a loose cluster of young stars.',
    Algol: 'The demon star. Every 2.9 days a companion passes in front of it and it fades.',
    Kochab: 'One of the two guardians of the pole, at the end of the Little Dipper.',
    Dubhe: 'With Merak, one of the two pointers: follow them from the Big Dipper to Polaris.',
    Merak: 'With Dubhe, one of the two pointers: follow them from the Big Dipper to Polaris.',
    Mizar: 'Has a faint companion, Alcor, that people once used as an eyesight test.',
    Alkaid: "The end of the Big Dipper's handle.",
    Thuban: 'The pole star when the pyramids were built, about 4,700 years ago.',
    Schedir: "The brightest star in Cassiopeia's W, an orange giant.",
    Caph: "One end of Cassiopeia's W.",
    Alderamin: "It will be the pole star in about 5,000 years, as Earth's axis slowly wobbles.",
    Elnath: "The tip of the bull's horn, shared by Taurus and Auriga.",
    Alnilam: "The middle star of Orion's belt.",
    Alnitak: "The eastern star of Orion's belt.",
    Mintaka: "The western star of Orion's belt.",
    Bellatrix: "Orion's shoulder.",
    Alcyone: 'The brightest star of the Pleiades cluster.',
    Mira: 'A pulsing red giant that fades from view and comes back about every eleven months.',
    Acrux: 'The foot of the Southern Cross.',
    'Rigil Kent': 'Alpha Centauri, the nearest star system to the Sun, 4.4 light-years away.',
    'Rigel Kent': 'Alpha Centauri, the nearest star system to the Sun, 4.4 light-years away.',
    Hadar: 'One of the two pointers to the Southern Cross.',
    Achernar: 'Spins so fast that it is flattened into an egg shape.',
    Fomalhaut: 'A lonely bright star in the southern sky, circled by a ring of dust.'
  };

  var CLASS_NOTES = {
    O: 'A hot blue star, far hotter than the Sun.',
    B: 'A hot blue-white star, far hotter than the Sun.',
    A: 'A white star, hotter than the Sun.',
    F: 'A yellow-white star, a little hotter than the Sun.',
    G: 'A yellow star, much like the Sun.',
    K: 'An orange star, cooler than the Sun.',
    M: 'A cool red star.'
  };

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December'];

  /* ------------------------------------------------------------------ astronomy */

  function julian(ms) { return ms / 86400000 + 2440587.5; }
  function wrap360(x) { x %= 360; return x < 0 ? x + 360 : x; }

  /* Greenwich mean sidereal time, degrees. */
  function gmst(jd) { return wrap360(280.46061837 + 360.98564736629 * (jd - 2451545)); }

  /* Low-precision Sun and Moon (Astronomical Almanac formulas, good to a fraction of a degree). */
  function sun(jd) {
    var d = jd - 2451545;
    var g = (357.529 + 0.98560028 * d) * D2R;
    var q = 280.459 + 0.98564736 * d;
    var lon = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
    var eps = (23.439 - 0.00000036 * d) * D2R;
    return {
      lon: lon,
      ra: Math.atan2(Math.cos(eps) * Math.sin(lon), Math.cos(lon)),
      dec: Math.asin(Math.sin(eps) * Math.sin(lon))
    };
  }

  function moon(jd) {
    var T = (jd - 2451545) / 36525;
    var s = function (a, b) { return Math.sin((a + b * T) * D2R); };
    var lon = (218.32 + 481267.881 * T + 6.29 * s(134.9, 477198.85) - 1.27 * s(259.2, -413335.38) +
      0.66 * s(235.7, 890534.23) + 0.21 * s(269.9, 954397.7) - 0.19 * s(357.5, 35999.05) -
      0.11 * s(186.6, 966404.05)) * D2R;
    var lat = (5.13 * s(93.3, 483202.03) + 0.28 * s(228.2, 960400.87) - 0.28 * s(318.3, 6003.18) -
      0.17 * s(217.6, -407332.2)) * D2R;
    var eps = 23.439 * D2R;
    return {
      lon: lon,
      ra: Math.atan2(Math.sin(lon) * Math.cos(eps) - Math.tan(lat) * Math.sin(eps), Math.cos(lon)),
      dec: Math.asin(Math.sin(lat) * Math.cos(eps) + Math.cos(lat) * Math.sin(eps) * Math.sin(lon))
    };
  }

  function moonPhase(jd) {
    var m = moon(jd);
    var su = sun(jd);
    var cosE = Math.sin(su.dec) * Math.sin(m.dec) + Math.cos(su.dec) * Math.cos(m.dec) * Math.cos(su.ra - m.ra);
    var lit = (1 - cosE) / 2;
    var waxing = wrap360((m.lon - su.lon) * R2D) < 180;
    var name;
    if (lit < 0.03) name = 'New moon';
    else if (lit > 0.97) name = 'Full moon';
    else if (Math.abs(lit - 0.5) < 0.04) name = waxing ? 'First quarter moon' : 'Last quarter moon';
    else name = (waxing ? 'Waxing ' : 'Waning ') + (lit < 0.5 ? 'crescent' : 'gibbous');
    return { moon: m, sun: su, lit: lit, waxing: waxing, name: name };
  }

  /* Unit vector (x east, y north, z up) for an RA/Dec in radians, local sidereal time in degrees. */
  function horizon(ra, dec, lstDeg, out) {
    var phi = LATITUDE * D2R;
    var H = lstDeg * D2R - ra;
    var cd = Math.cos(dec);
    var sd = Math.sin(dec);
    var cH = Math.cos(H);
    out[0] = -cd * Math.sin(H);
    out[1] = Math.cos(phi) * sd - Math.sin(phi) * cd * cH;
    out[2] = Math.sin(phi) * sd + Math.cos(phi) * cd * cH;
    return out;
  }

  /* ------------------------------------------------------------------ small helpers */

  function parseColour(str) {
    str = (str || '').trim();
    var m = /^#([0-9a-f]{3,8})$/i.exec(str);
    if (m) {
      var h = m[1];
      if (h.length <= 4) h = h.split('').map(function (c) { return c + c; }).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
        h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    m = /^rgba?\(([^)]+)\)$/i.exec(str);
    if (m) {
      var p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    return [255, 255, 255, 1];
  }

  function css(c, alpha) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' +
      (alpha === undefined ? c[3] : alpha) + ')';
  }

  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1]; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function formatDate(ms) {
    var d = new Date(ms);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' +
      pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' UTC';
  }

  function formatLatitude(lat) {
    var a = Math.abs(lat);
    var deg = Math.floor(a);
    var min = Math.round((a - deg) * 60);
    return deg + '°' + pad(min) + '′ ' + (lat >= 0 ? 'N' : 'S');
  }

  /* Seeded random, so the storm clouds look the same every time. */
  function rng(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* ------------------------------------------------------------------ icons (inline SVG, no emoji) */

  function icon(path) { return '<svg viewBox="0 0 14 14" aria-hidden="true">' + path + '</svg>'; }
  var ICON_PAUSE = icon('<path d="M4.5 2.5v9M9.5 2.5v9"/>');
  var ICON_PLAY = icon('<path d="M4 2.5l7 4.5-7 4.5z"/>');
  var ICON_ZENITH = icon('<circle cx="7" cy="7" r="4.5"/><path d="M7 1v2.5M7 10.5V13M1 7h2.5M10.5 7H13"/>');
  var ICON_CHART = icon('<circle cx="7" cy="7" r="5.5"/><path d="M3.5 9.5l2.5-3 2.5 1.5 2-3"/><circle cx="3.5" cy="9.5" r=".6"/><circle cx="6" cy="6.5" r=".6"/><circle cx="8.5" cy="8" r=".6"/><circle cx="10.5" cy="5" r=".6"/>');
  var ICON_POSTER = icon('<rect x="2.5" y="1.5" width="9" height="11" rx=".5"/><circle cx="7" cy="6" r="2.6"/><path d="M4.5 10.5h5"/>');

  /* ------------------------------------------------------------------ the app */

  NOEL.registerApp({
    id: 'polar-observatory',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });

      var touch = !!ctx.env.touch;
      var calm = !!ctx.env.reducedMotion;
      if (touch) root.classList.add('is-touch');
      root.tabIndex = 0;

      root.innerHTML =
        '<canvas class="po-sky" role="img" aria-label="The night sky above the North Pole, turning around Polaris"></canvas>' +
        '<div class="po-vignette" aria-hidden="true"></div>' +
        '<div class="po-plate">' +
          '<p class="po-place">' + PLACE + ' <span class="po-num">' + formatLatitude(LATITUDE) + '</span></p>' +
          '<p class="po-time"></p>' +
          '<div class="po-moon"><canvas width="56" height="56" aria-hidden="true"></canvas><p class="po-moon-text"></p></div>' +
          '<p class="po-badge" hidden>Low visibility: blizzard</p>' +
          '<div class="po-controls">' +
            '<button type="button" class="po-btn po-zenith" aria-label="Look straight up" title="Look straight up" hidden>' + ICON_ZENITH + '</button>' +
            '<button type="button" class="po-btn po-chart" aria-pressed="false" aria-label="Optical chart overlay" title="Optical chart overlay (O)">' + ICON_CHART + '</button>' +
            '<button type="button" class="po-btn po-poster" aria-label="Save a star-map poster" title="Save a star-map poster">' + ICON_POSTER + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="po-bottom">' +
          '<p class="po-hint"></p>' +
          '<div class="po-scrub">' +
            '<div class="po-scrub-row">' +
              '<button type="button" class="po-btn po-play"></button>' +
              '<div class="po-jumps" role="group" aria-label="Jump to a night">' +
                '<button type="button" class="po-jump" data-jump="now">Now</button>' +
                '<button type="button" class="po-jump" data-jump="solstice">Solstice<span class="po-jump-date">, 21 Dec</span></button>' +
                '<button type="button" class="po-jump" data-jump="eve">Christmas Eve<span class="po-jump-date">, 24 Dec</span></button>' +
              '</div>' +
            '</div>' +
            '<div class="po-track">' +
              '<input type="range" min="0" max="1440" step="1" value="0" aria-label="Time of night">' +
              '<div class="po-track-labels" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="po-readout" aria-live="polite"></div>' +
        '<div class="po-sheet" role="dialog" aria-label="Star-map poster" hidden>' +
          '<h3>Star-map poster</h3>' +
          '<p class="po-sheet-lede">The sky as you see it now, framed with the place and the date.</p>' +
          '<label class="po-field"><span>Title, if you want one</span>' +
            '<input type="text" maxlength="42" spellcheck="false" placeholder="The sky over the North Pole"></label>' +
          '<img class="po-preview" alt="Your star-map poster" hidden>' +
          '<p class="po-sheet-msg" aria-live="polite"></p>' +
          '<div class="po-sheet-actions">' +
            '<button type="button" class="po-text-btn po-cancel">Cancel</button>' +
            '<button type="button" class="po-text-btn po-save">Save poster</button>' +
          '</div>' +
        '</div>' +
        '<p class="po-error" hidden>The star catalogue is missing, so the sky is empty. Put catalog.js back in apps/polar-observatory/ and open the observatory again.</p>';

      var $ = function (sel) { return root.querySelector(sel); };
      var canvas = $('.po-sky');
      var screenG = canvas.getContext('2d');
      var g = screenG;                     // the context being drawn into (the screen, or a poster)
      var timeEl = $('.po-time');
      var zenithBtn = $('.po-zenith');
      var chartBtn = $('.po-chart');
      var posterBtn = $('.po-poster');
      var playBtn = $('.po-play');
      var badgeEl = $('.po-badge');
      var moonCanvas = $('.po-moon canvas');
      var moonTextEl = $('.po-moon-text');
      var hintEl = $('.po-hint');
      var scrubEl = $('.po-scrub');
      var rangeEl = $('.po-track input');
      var labelEls = root.querySelectorAll('.po-track-labels span');
      var readout = $('.po-readout');
      var sheet = $('.po-sheet');
      var titleInput = $('.po-sheet input');
      var previewImg = $('.po-preview');
      var sheetMsg = $('.po-sheet-msg');
      var saveBtn = $('.po-save');
      var cancelBtn = $('.po-cancel');
      var errorEl = $('.po-error');

      hintEl.textContent = touch
        ? 'Drag to look around, pinch to zoom, tap a star.'
        : 'Drag to look around, scroll to zoom, click a star.';

      /* Palette, read once from the .app-polar-observatory rule. */
      var C = {};
      ['sky', 'sky-horizon', 'ground', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice', 'amber', 'cloud']
        .forEach(function (n) { C[n] = parseColour(ctx.token('--obs-' + n)); });
      var FONT_DISPLAY = ctx.token('--font-display') || 'serif';
      var FONT_MONO = ctx.token('--font-mono') || 'monospace';

      /* ---------------------------------------------------------------- state */
      var W = 0;
      var H = 0;
      var dpr = 1;
      var view = { az: 180, alt: 90, fov: FOV_START, fovTarget: FOV_START, vAz: 0, vAlt: 0 };
      var playing = !calm;
      var skyMs = nowInDecember();
      var scrubTarget = null;            // eased target while the scrubber is dragged
      var interacted = false;
      var startedAt = Date.now();
      var hover = null;                  // { kind: 'star'|'figure', i }
      var picked = null;
      var lst = 0;
      var phase = null;
      var moonVec = [0, 0, 0];
      var chartOn = false;
      var chartMix = 0;
      var weather = 'clear';
      var haze = 0;                      // 0..1, snow
      var storm = 0;                     // 0..1, blizzard
      var t = 0;                         // seconds since mount, for drifting cloud and snow
      var posterOpen = false;
      var posterUrl = null;

      function nowInDecember() {
        var n = Date.now();
        return n >= DEC_START && n < DEC_END ? n : CHRISTMAS_EVE;
      }

      /* The scrubber covers one night: noon UTC to noon UTC (at the Pole in December it is dark all day). */
      function nightStart(ms) {
        var d = new Date(ms);
        var noon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
        return ms >= noon ? noon : noon - 24 * HOUR;
      }
      var night = nightStart(skyMs);

      /* ---------------------------------------------------------------- star sprites (by B-V colour) */
      var SPRITES = 9;
      var SPR = 64;
      var sprites = [];
      for (var k = 0; k < SPRITES; k++) {
        var tt = k / (SPRITES - 1);
        var col = tt < 0.35 ? mix(C.ice, C.ivory, tt / 0.35) : mix(C.ivory, C.amber, (tt - 0.35) / 0.65);
        var sc = document.createElement('canvas');
        sc.width = sc.height = SPR;
        var sg = sc.getContext('2d');
        var grad = sg.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
        grad.addColorStop(0, css(mix(col, C.ivory, 0.75), 1));
        grad.addColorStop(0.12, css(col, 0.95));
        grad.addColorStop(0.3, css(col, 0.28));
        grad.addColorStop(1, css(col, 0));
        sg.fillStyle = grad;
        sg.fillRect(0, 0, SPR, SPR);
        sprites.push(sc);
      }

      /* ---------------------------------------------------------------- storm cloud layers (pre-rendered once) */
      function makeClouds(seed, light) {
        var cw = 1024, ch = 512;
        var c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        var cg = c.getContext('2d');
        var r = rng(seed);
        var tone = mix(C.cloud, C.muted, light);
        for (var i = 0; i < 150; i++) {
          var x = r() * cw, y = r() * ch, rad = 40 + r() * 150;
          var a = 0.12 + r() * 0.3;
          for (var dx = -cw; dx <= cw; dx += cw) {     // wrap horizontally so the layer tiles
            var gr = cg.createRadialGradient(x + dx, y, 0, x + dx, y, rad);
            gr.addColorStop(0, css(tone, a));
            gr.addColorStop(1, css(tone, 0));
            cg.fillStyle = gr;
            cg.fillRect(x + dx - rad, y - rad, rad * 2, rad * 2);
          }
        }
        return c;
      }
      var clouds = [makeClouds(7, 0.08), makeClouds(23, 0.22)];

      var flakes = [];
      var fr = rng(42);
      for (var f0 = 0; f0 < 140; f0++) flakes.push({ x: fr(), y: fr(), r: 0.6 + fr() * 1.6, s: 0.4 + fr() * 0.8, p: fr() * 6.28 });

      /* ---------------------------------------------------------------- catalogue */
      var cat = null;
      var N = 0;
      var raA, decA, magA, sinDec, cosDec, sprIdx, radA;
      var px, py, pz, pAlt;
      var figureOf = null;               // star index -> figure index
      var figures = [];

      function useCatalog(c) {
        if (!alive) return;
        if (!c || !c.stars || !c.stars.length) { errorEl.hidden = false; return; }
        cat = c;
        N = c.stars.length;
        raA = new Float32Array(N); decA = new Float32Array(N); magA = new Float32Array(N);
        sinDec = new Float32Array(N); cosDec = new Float32Array(N); sprIdx = new Uint8Array(N);
        radA = new Float32Array(N);
        px = new Float32Array(N); py = new Float32Array(N); pz = new Float32Array(N); pAlt = new Float32Array(N);
        figureOf = new Int16Array(N).fill(-1);
        for (var i = 0; i < N; i++) {
          var s = c.stars[i];
          raA[i] = s[0] * D2R;
          decA[i] = s[1] * D2R;
          magA[i] = s[2];
          sinDec[i] = Math.sin(decA[i]);
          cosDec[i] = Math.cos(decA[i]);
          sprIdx[i] = Math.round(clamp((s[3] + 0.3) / 1.9, 0, 1) * (SPRITES - 1));
        }
        figures = c.constellations.map(function (f, fi) {
          var members = {};
          f[3].forEach(function (pl) { pl.forEach(function (i) { members[i] = true; if (figureOf[i] < 0) figureOf[i] = fi; }); });
          var list = Object.keys(members).map(Number);
          var brightest = list.reduce(function (b, i) { return magA[i] < magA[b] ? i : b; }, list[0]);
          return { abbr: f[0], name: f[1], note: f[2], lines: f[3], members: list, brightest: brightest, lx: 0, ly: 0, lv: false };
        });
      }

      if (window.POLAR_OBSERVATORY_CATALOG) {
        useCatalog(window.POLAR_OBSERVATORY_CATALOG);
      } else {
        var script = document.createElement('script');
        script.src = 'apps/' + ID + '/catalog.js';
        script.onload = function () { useCatalog(window.POLAR_OBSERVATORY_CATALOG); };
        script.onerror = function () { useCatalog(null); };
        root.appendChild(script);
      }

      /* ---------------------------------------------------------------- projection (stereographic) */
      var cam = { f: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0], S: 1, cx: 0, cy: 0 };

      function updateCamera() {
        var a = view.alt * D2R;
        var z = view.az * D2R;
        var ca = Math.cos(a), sa = Math.sin(a), cz = Math.cos(z), sz = Math.sin(z);
        cam.f[0] = ca * sz; cam.f[1] = ca * cz; cam.f[2] = sa;
        cam.r[0] = cz; cam.r[1] = -sz; cam.r[2] = 0;
        cam.u[0] = -sz * sa; cam.u[1] = -cz * sa; cam.u[2] = ca;
        cam.S = (Math.min(W, H) / 2) / (2 * Math.tan(view.fov * D2R / 4));
        cam.cx = W / 2;
        cam.cy = H / 2;
      }

      var P = { x: 0, y: 0, z: 0 };
      function project(v) {
        var x = v[0] * cam.r[0] + v[1] * cam.r[1] + v[2] * cam.r[2];
        var y = v[0] * cam.u[0] + v[1] * cam.u[1] + v[2] * cam.u[2];
        var z = v[0] * cam.f[0] + v[1] * cam.f[1] + v[2] * cam.f[2];
        var k = 2 / (1 + Math.max(z, -0.95));
        P.x = cam.cx + x * k * cam.S;
        P.y = cam.cy - y * k * cam.S;
        P.z = z;
        return P;
      }

      var tmp = [0, 0, 0];
      function projectRaDec(ra, dec) { return project(horizon(ra, dec, lst, tmp)); }

      /* ---------------------------------------------------------------- sizing */
      ctx.onResize(function (size) {
        W = Math.max(1, size.width);
        H = Math.max(1, size.height);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        draw();
      });

      /* ---------------------------------------------------------------- time and the scrubber */
      var lastTimeText = '';
      var lastMoonText = '';
      var lastMoonKey = '';

      function setNight(ms) {
        night = nightStart(ms);
        for (var i = 0; i < labelEls.length; i++) {
          var d = new Date(night + i * 6 * HOUR);
          labelEls[i].textContent = pad(d.getUTCHours()) + ':00';
        }
        var a = new Date(night), b = new Date(night + 24 * HOUR);
        rangeEl.setAttribute('aria-valuetext', 'Night of ' + a.getUTCDate() + ' to ' + b.getUTCDate() + ' ' + MONTHS[b.getUTCMonth()]);
      }
      setNight(skyMs);

      function syncTimeUi() {
        var text = formatDate(skyMs);
        if (text !== lastTimeText) {
          timeEl.textContent = text;
          lastTimeText = text;
          if (scrubTarget === null) rangeEl.value = String(Math.round((skyMs - night) / 60000));
        }
        var moonText = phase.name + ', ' + Math.round(phase.lit * 100) + '% lit. ' +
          (phase.moon.dec * R2D > 0.5 ? Math.round(phase.moon.dec * R2D) + '° up' : 'Below the horizon');
        if (moonText !== lastMoonText) { moonTextEl.textContent = moonText; lastMoonText = moonText; }
        var key = Math.round(phase.lit * 50) + (phase.waxing ? 'w' : 'n');
        if (key !== lastMoonKey) { lastMoonKey = key; drawMoonIcon(); }
      }

      function setPlaying(on) {
        playing = on;
        playBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
        playBtn.setAttribute('aria-label', on ? 'Pause the turning sky' : 'Let the sky turn');
        playBtn.title = on ? 'Pause (Space)' : 'Play (Space)';
      }
      setPlaying(playing);

      function jumpTo(ms) {
        skyMs = ms;
        scrubTarget = null;
        setNight(ms);
        canvas.classList.remove('is-jumping');
        void canvas.offsetWidth;                      // restart the short fade
        if (!calm) canvas.classList.add('is-jumping');
        markJumps();
      }

      function markJumps() {
        var now = nowInDecember();
        root.querySelectorAll('.po-jump').forEach(function (b) {
          var target = b.dataset.jump === 'now' ? now : b.dataset.jump === 'solstice' ? SOLSTICE : CHRISTMAS_EVE;
          b.setAttribute('aria-pressed', String(nightStart(target) === night));
        });
      }
      markJumps();

      root.querySelectorAll('.po-jump').forEach(function (b) {
        ctx.on(b, 'click', function () {
          firstTouch();
          var j = b.dataset.jump;
          jumpTo(j === 'now' ? nowInDecember() : j === 'solstice' ? SOLSTICE : CHRISTMAS_EVE);
        });
      });

      ctx.on(rangeEl, 'input', function () {
        firstTouch();
        scrubTarget = night + Number(rangeEl.value) * 60000;
        if (calm) { skyMs = scrubTarget; scrubTarget = null; }
      });
      ctx.on(playBtn, 'click', function () { setPlaying(!playing); firstTouch(); });

      /* ---------------------------------------------------------------- weather and the chart overlay */
      function setWeather(w) {
        weather = w || 'clear';
        var bliz = weather === 'blizzard';
        badgeEl.hidden = !bliz;
        chartBtn.classList.toggle('is-suggested', bliz && !chartOn);
        canvas.setAttribute('aria-label', 'The night sky above the North Pole, turning around Polaris' +
          (bliz ? ', hidden behind blizzard clouds' : weather === 'snow' ? ', softened by falling snow' : ''));
        if (calm) { haze = weather === 'snow' ? 1 : bliz ? 0.6 : 0; storm = bliz ? 1 : 0; }
      }
      setWeather(ctx.state.get('world.weather'));
      ctx.state.watch('world.weather', function (now) { setWeather(now); });

      function setChart(on) {
        chartOn = on;
        chartBtn.setAttribute('aria-pressed', String(on));
        chartBtn.classList.toggle('is-suggested', weather === 'blizzard' && !on);
        if (calm) chartMix = on ? 1 : 0;
      }
      ctx.on(chartBtn, 'click', function () { setChart(!chartOn); firstTouch(); });

      /* ---------------------------------------------------------------- drawing */
      function strokeCurve(sample, count) {
        var pen = false;
        for (var i = 0; i <= count; i++) {
          var p = sample(i);
          if (p.z < -0.2) { pen = false; continue; }
          if (!pen) { g.moveTo(p.x, p.y); pen = true; } else g.lineTo(p.x, p.y);
        }
      }

      function circleThrough(a, b, c) {
        var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
        if (Math.abs(d) < 1e-6) return null;
        var a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
        var x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
        var y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
        return { x: x, y: y, r: Math.hypot(a.x - x, a.y - y) };
      }

      var horizonCircle = null;
      function drawBackground() {
        // The horizon is a circle in this projection; the ground is everything outside it.
        var pts = [0, 120, 240].map(function (az) {
          var p = project([Math.sin(az * D2R), Math.cos(az * D2R), 0]);
          return { x: p.x, y: p.y };
        });
        var hc = circleThrough(pts[0], pts[1], pts[2]);
        horizonCircle = hc;
        var zen = project([0, 0, 1]);
        if (hc && [[0, 0], [W, 0], [0, H], [W, H]].every(function (c) {
          return Math.hypot(c[0] - hc.x, c[1] - hc.y) < hc.r * 0.72;
        })) {
          g.fillStyle = css(C.sky, 1);            // horizon far off-screen: the sky is one even colour here
          g.fillRect(0, 0, W, H);
          return;
        }
        g.fillStyle = css(C.ground, 1);
        g.fillRect(0, 0, W, H);
        if (!hc) return;
        var gr = g.createRadialGradient(zen.x, zen.y, 0, hc.x, hc.y, hc.r);
        gr.addColorStop(0, css(C.sky, 1));
        gr.addColorStop(0.72, css(C.sky, 1));
        gr.addColorStop(1, css(C['sky-horizon'], 1));
        g.beginPath();
        g.arc(hc.x, hc.y, hc.r, 0, Math.PI * 2);
        g.fillStyle = gr;
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = css(C.brass, 0.28);
        g.stroke();
      }

      function drawGrid(colour, alpha) {
        g.beginPath();
        var decs = [80, 70, 60, 50, 40, 30, 20, 10, 0, -10, -20, -30];
        decs.forEach(function (dec) {
          strokeCurve(function (i) { return projectRaDec(i * 4 * D2R, dec * D2R); }, 90);
        });
        for (var h = 0; h < 24; h++) {
          strokeCurve(function (i) { return projectRaDec(h * 15 * D2R, (-30 + i * 3) * D2R); }, 39);
        }
        g.lineWidth = 0.75;
        g.strokeStyle = css(colour, alpha);
        g.stroke();
      }

      function drawHourRing(poleDist, colour, alpha) {
        // An engraved hour circle around the celestial pole, as on a polar telescope's finder.
        var fade = clamp(1 - (poleDist - 12) / 14, 0, 1) * alpha;
        if (fade <= 0) return;
        var pole = projectRaDec(0, Math.PI / 2);
        var cx = pole.x, cy = pole.y;
        var R = Math.min(W, H) * 0.44;
        g.save();
        g.globalAlpha = fade;
        g.lineWidth = 1;
        g.strokeStyle = css(colour, 0.5);
        g.beginPath();
        g.arc(cx, cy, R, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(cx, cy, R - 14, 0, Math.PI * 2);
        g.strokeStyle = css(colour, 0.22);
        g.stroke();
        g.font = '10px ' + FONT_MONO;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = css(colour, 0.75);
        g.beginPath();
        for (var m = 0; m < 144; m++) {
          var p = projectRaDec((m / 6) * 15 * D2R, 85 * D2R);
          var ang = Math.atan2(p.y - cy, p.x - cx);
          var major = m % 6 === 0;
          var len = major ? 10 : (m % 3 === 0 ? 6 : 3.5);
          var c = Math.cos(ang), s = Math.sin(ang);
          g.moveTo(cx + c * R, cy + s * R);
          g.lineTo(cx + c * (R - len), cy + s * (R - len));
          if (major && (m / 6) % 2 === 0) g.fillText((m / 6) + 'h', cx + c * (R + 13), cy + s * (R + 13));
        }
        g.strokeStyle = css(colour, 0.6);
        g.stroke();
        g.restore();
      }

      function starRadius(mag) {
        var zoom = Math.pow(FOV_START / view.fov, 0.35);
        return clamp(0.55 + (4.6 - mag) * 0.62, 0.45, 4.8) * zoom;
      }

      function projectStars() {
        var phi = LATITUDE * D2R, sp = Math.sin(phi), cp = Math.cos(phi);
        var lstR = lst * D2R;
        for (var i = 0; i < N; i++) {
          var Hh = lstR - raA[i];
          var cH = Math.cos(Hh);
          tmp[0] = -cosDec[i] * Math.sin(Hh);
          tmp[1] = cp * sinDec[i] - sp * cosDec[i] * cH;
          tmp[2] = sp * sinDec[i] + cp * cosDec[i] * cH;
          pAlt[i] = tmp[2];
          var p = project(tmp);
          px[i] = p.x; py[i] = p.y; pz[i] = p.z;
          radA[i] = starRadius(magA[i]);
        }
      }

      function visible(i) {
        return pz[i] > -0.2 && pAlt[i] > -0.01 && px[i] > -40 && px[i] < W + 40 && py[i] > -40 && py[i] < H + 40;
      }

      /* Constellation figures. style: 'brass' (normal) or 'chart' (etched on the glass, over the cloud). */
      function drawFigures(focus, style, alpha) {
        var gap = 5;
        var chart = style === 'chart';
        for (var f = 0; f < figures.length; f++) {
          var fig = figures[f];
          var lit = focus === f;
          g.beginPath();
          var sx = 0, sy = 0, n = 0;
          for (var l = 0; l < fig.lines.length; l++) {
            var pl = fig.lines[l];
            for (var j = 1; j < pl.length; j++) {
              var a = pl[j - 1], b = pl[j];
              if (!(pz[a] > -0.2 && pz[b] > -0.2 && pAlt[a] > -0.01 && pAlt[b] > -0.01)) continue;
              var dx = px[b] - px[a], dy = py[b] - py[a];
              var len = Math.hypot(dx, dy);
              if (len < gap * 2.5) continue;
              var ux = dx / len, uy = dy / len;
              g.moveTo(px[a] + ux * gap, py[a] + uy * gap);
              g.lineTo(px[b] - ux * gap, py[b] - uy * gap);
            }
          }
          if (chart) {
            g.lineWidth = lit ? 1.6 : 1.2;
            g.strokeStyle = css(C.ice, (lit ? 1 : 0.85) * alpha);
          } else {
            g.lineWidth = lit ? 1.5 : 1;
            g.strokeStyle = css(C.brass, (lit ? 0.95 : 0.3) * alpha);
          }
          g.stroke();
          if (chart) {
            // Small engraved rings on the figure's stars, so the shape reads even when the stars are hidden.
            g.beginPath();
            for (var m0 = 0; m0 < fig.members.length; m0++) {
              var si = fig.members[m0];
              if (!visible(si)) continue;
              g.moveTo(px[si] + 2.6, py[si]);
              g.arc(px[si], py[si], 2.6, 0, Math.PI * 2);
            }
            g.lineWidth = 1;
            g.strokeStyle = css(C.ice, 0.8 * alpha);
            g.stroke();
          }
          for (var m = 0; m < fig.members.length; m++) {
            var i = fig.members[m];
            if (visible(i)) { sx += px[i]; sy += py[i]; n++; }
          }
          fig.lv = n >= 2;
          if (fig.lv) { fig.lx = sx / n; fig.ly = sy / n; }
        }
        if (view.fov > 30 || chart) {
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          for (var q = 0; q < figures.length; q++) {
            var fg = figures[q];
            if (!fg.lv) continue;
            var on = focus === q;
            g.font = 'italic ' + (on ? 16 : 13) + 'px ' + FONT_DISPLAY;
            g.fillStyle = chart ? css(C.ice, (on ? 1 : 0.8) * alpha) : (on ? css(C.ivory, 0.95 * alpha) : css(C.muted, 0.5 * alpha));
            g.fillText(fg.name, fg.lx, fg.ly + 18);
          }
        }
      }

      function drawStars(hazeK, stormK) {
        for (var i = N - 1; i >= 0; i--) {
          if (!visible(i)) continue;
          var r = radA[i];
          var low = clamp(pAlt[i] / 0.12, 0.25, 1);                 // dimmer near the horizon
          var faint = clamp((magA[i] - 1.2) / 2.6, 0, 1);            // 0 for the brightest stars, 1 for the faintest
          var a = clamp((5 - magA[i]) / 3, 0.35, 1) * low;
          a *= 1 - hazeK * faint * 0.85;                             // snow hides the faint stars first
          a *= 1 - stormK * (0.55 + 0.4 * faint);                    // cloud hides almost everything
          if (a < 0.02) continue;
          var size = r * 7;
          g.globalAlpha = a;
          g.drawImage(sprites[sprIdx[i]], px[i] - size / 2, py[i] - size / 2, size, size);
        }
        g.globalAlpha = 1;
      }

      function drawMoonDisc(c2, x, y, r, lit, angle) {
        c2.save();
        c2.translate(x, y);
        c2.rotate(angle);
        c2.beginPath();
        c2.arc(0, 0, r, 0, Math.PI * 2);
        c2.fillStyle = css(C['sky-horizon'], 1);
        c2.fill();
        c2.lineWidth = Math.max(1, r * 0.06);
        c2.strokeStyle = css(C.brass, 0.35);
        c2.stroke();
        if (lit > 0.01) {
          c2.beginPath();
          c2.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
          var rx = r * Math.abs(2 * lit - 1);
          if (lit >= 0.5) c2.ellipse(0, 0, rx, r, 0, Math.PI / 2, Math.PI * 1.5, false);
          else c2.ellipse(0, 0, rx, r, 0, Math.PI / 2, -Math.PI / 2, true);
          c2.closePath();
          c2.fillStyle = css(C.ivory, 0.95);
          c2.fill();
        }
        c2.restore();
      }

      function drawMoonIcon() {
        var m = moonCanvas.getContext('2d');
        m.clearRect(0, 0, 56, 56);
        drawMoonDisc(m, 28, 28, 24, phase.lit, phase.waxing ? 0 : Math.PI);
      }

      function drawMoon(dim) {
        if (!phase) return;
        horizon(phase.moon.ra, phase.moon.dec, lst, moonVec);
        if (moonVec[2] < -0.005) return;
        var p = project(moonVec);
        if (p.z < -0.2) return;
        var x = p.x, y = p.y;
        // The lit side points along the great circle toward the Sun.
        var su = phase.sun;
        var cosC = Math.sin(su.dec) * Math.sin(phase.moon.dec) + Math.cos(su.dec) * Math.cos(phase.moon.dec) * Math.cos(su.ra - phase.moon.ra);
        var cc = Math.acos(clamp(cosC, -1, 1));
        var a = Math.sin(0.98 * cc) / Math.sin(cc || 1e-6), b = Math.sin(0.02 * cc) / Math.sin(cc || 1e-6);
        var mv = [Math.cos(phase.moon.dec) * Math.cos(phase.moon.ra), Math.cos(phase.moon.dec) * Math.sin(phase.moon.ra), Math.sin(phase.moon.dec)];
        var sv = [Math.cos(su.dec) * Math.cos(su.ra), Math.cos(su.dec) * Math.sin(su.ra), Math.sin(su.dec)];
        var w = [a * mv[0] + b * sv[0], a * mv[1] + b * sv[1], a * mv[2] + b * sv[2]];
        var q = projectRaDec(Math.atan2(w[1], w[0]), Math.asin(clamp(w[2], -1, 1)));
        var angle = Math.atan2(q.y - y, q.x - x);
        var r = Math.max(9, 0.26 * D2R * cam.S * 2);
        g.save();
        g.globalAlpha = 1 - dim;
        var glow = g.createRadialGradient(x, y, r * 0.8, x, y, r * 4);
        glow.addColorStop(0, css(C.ivory, 0.12 * phase.lit));
        glow.addColorStop(1, css(C.ivory, 0));
        g.fillStyle = glow;
        g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
        drawMoonDisc(g, x, y, r, phase.lit, angle);
        g.font = 'italic 13px ' + FONT_DISPLAY;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillStyle = css(C.muted, 0.8);
        g.fillText('Moon', x + r + 8, y);
        g.restore();
      }

      function drawSnow(amount, stormK) {
        // Fine snow drifting across the lens; faster and streakier in a blizzard.
        if (amount < 0.02) return;
        g.save();
        g.fillStyle = css(C.ivory, 1);
        var speed = 0.03 + stormK * 0.22;
        for (var i = 0; i < flakes.length; i++) {
          var fl = flakes[i];
          var y = calm ? fl.y : (fl.y + t * speed * fl.s) % 1;
          var x = calm ? fl.x : ((fl.x + Math.sin(t * 0.6 + fl.p) * 0.01 + t * stormK * 0.12 * fl.s) % 1 + 1) % 1;
          g.globalAlpha = amount * (0.25 + 0.3 * fl.s);
          var sx = x * W, sy = y * H;
          if (stormK > 0.3) g.fillRect(sx, sy, fl.r * (1 + stormK * 5), fl.r * 0.8);
          else { g.beginPath(); g.arc(sx, sy, fl.r, 0, Math.PI * 2); g.fill(); }
        }
        g.restore();
      }

      function drawWeather() {
        if (haze > 0.01) {
          // An icy veil, thicker toward the horizon.
          g.fillStyle = css(C.muted, 0.06 * haze);
          g.fillRect(0, 0, W, H);
          if (horizonCircle) {
            var hc = horizonCircle;
            var gr = g.createRadialGradient(hc.x, hc.y, hc.r * 0.55, hc.x, hc.y, hc.r * 1.02);
            gr.addColorStop(0, css(C.muted, 0));
            gr.addColorStop(1, css(C.muted, 0.2 * haze));
            g.fillStyle = gr;
            g.fillRect(0, 0, W, H);
          }
        }
        if (storm > 0.01) {
          g.fillStyle = css(C.cloud, 0.55 * storm);
          g.fillRect(0, 0, W, H);
          for (var i = 0; i < clouds.length; i++) {
            var layer = clouds[i];
            var scale = Math.max(W / layer.width, H / layer.height) * (i ? 1.5 : 1.15);
            var lw = layer.width * scale, lh = layer.height * scale;
            var off = calm ? 0 : (t * (i ? 34 : 18)) % lw;
            g.globalAlpha = storm * (i ? 0.75 : 0.95);
            for (var x = -off; x < W; x += lw) g.drawImage(layer, x, (H - lh) / 2, lw, lh);
          }
          g.globalAlpha = 1;
        }
        drawSnow(Math.max(haze * 0.8, storm), storm);
      }

      function drawMarker(i, strong) {
        var r = Math.max(radA[i] * 2.2, 7);
        g.beginPath();
        g.arc(px[i], py[i], r, 0, Math.PI * 2);
        g.lineWidth = 1;
        g.strokeStyle = css(C.brass, strong ? 0.95 : 0.7);
        g.stroke();
        if (!strong) {
          var s = cat.stars[i];
          g.font = '15px ' + FONT_DISPLAY;
          g.textAlign = 'left';
          g.textBaseline = 'middle';
          g.fillStyle = css(C.ivory, 0.9);
          g.fillText(s[5] || s[6], px[i] + r + 7, py[i]);
        }
      }

      function drawReticle() {
        var x = W / 2, y = H / 2, a = 9, gap = 4;
        g.beginPath();
        g.moveTo(x - a - gap, y); g.lineTo(x - gap, y);
        g.moveTo(x + gap, y); g.lineTo(x + a + gap, y);
        g.moveTo(x, y - a - gap); g.lineTo(x, y - gap);
        g.moveTo(x, y + gap); g.lineTo(x, y + a + gap);
        g.lineWidth = 1;
        g.strokeStyle = css(C.brass, 0.45);
        g.stroke();
      }

      function focusFigure() {
        var sel = picked || hover;
        if (!sel) return -1;
        if (sel.kind === 'figure') return sel.i;
        return figureOf ? figureOf[sel.i] : -1;
      }

      /* The sky itself. Shared by the screen and the poster (the poster asks for a clear sky). */
      function drawSky(poster) {
        updateCamera();
        lst = wrap360(gmst(julian(skyMs)) + LONGITUDE);
        var hz = poster ? 0 : haze, st = poster ? 0 : storm;
        drawBackground();
        drawGrid(C.grid, 0.32 * (1 - st * 0.7));
        var pole = horizon(0, Math.PI / 2, lst, [0, 0, 0]);
        var poleDist = Math.acos(clamp(pole[0] * cam.f[0] + pole[1] * cam.f[1] + pole[2] * cam.f[2], -1, 1)) * R2D;
        drawHourRing(poleDist, C.brass, 1 - st * 0.75);
        var focus = poster ? -1 : focusFigure();
        if (cat) {
          projectStars();
          drawFigures(focus, 'brass', 1 - st * 0.85);
          drawStars(hz, st);
        }
        drawMoon(st * 0.8);
        if (poster) return;
        drawWeather();
        if (chartMix > 0.01) {
          drawGrid(C.ice, 0.3 * chartMix);
          drawHourRing(poleDist, C.ice, chartMix);
          if (cat) drawFigures(focus, 'chart', chartMix);
        }
        if (cat) {
          if (picked && picked.kind === 'star' && visible(picked.i)) drawMarker(picked.i, true);
          if (hover && hover.kind === 'star' && (!picked || picked.i !== hover.i || picked.kind !== 'star')) drawMarker(hover.i, false);
        }
        drawReticle();
      }

      function draw() {
        if (!W || !H) return;
        g = screenG;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        phase = moonPhase(julian(skyMs));
        drawSky(false);
        placeReadout();
        syncTimeUi();
      }

      /* ---------------------------------------------------------------- readout */
      var readoutKey = '';
      function starInfo(i) {
        var s = cat.stars[i];
        var name = s[5] || s[6];
        var con = CONSTELLATION_NAMES[s[7]] || s[7];
        var alt = Math.asin(clamp(pAlt[i], -1, 1)) * R2D;
        return {
          title: name,
          sub: (s[5] ? s[6] + ' in ' : 'In ') + con,
          rows: [
            ['Distance', s[4] ? s[4].toLocaleString('en-US') + ' light-years' : 'not measured'],
            ['Magnitude', (s[2] > 0 ? '+' : '') + s[2].toFixed(2)],
            ['Above the horizon', Math.round(alt) + '°']
          ],
          note: STAR_NOTES[s[5]] || CLASS_NOTES[s[8]] || 'A star of the December sky.'
        };
      }

      function figureInfo(f) {
        var fig = figures[f];
        var b = cat.stars[fig.brightest];
        return {
          title: fig.name,
          sub: 'Constellation',
          rows: [
            ['Brightest star', b[5] || b[6]],
            ['Stars in the figure', String(fig.members.length)]
          ],
          note: fig.note
        };
      }

      function fillReadout(info) {
        readout.innerHTML = '<h3>' + esc(info.title) + '</h3><p class="po-sub">' + esc(info.sub) + '</p><dl>' +
          info.rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') +
          '</dl><p class="po-note">' + esc(info.note) + '</p>';
      }

      function anchorOf(sel) {
        if (sel.kind === 'star') return visible(sel.i) ? { x: px[sel.i], y: py[sel.i], r: Math.max(radA[sel.i] * 2.2, 7) } : null;
        var fig = figures[sel.i];
        return fig.lv ? { x: fig.lx, y: fig.ly, r: 24 } : null;
      }

      function placeReadout() {
        if (!picked || !cat || posterOpen) { if (readout.classList.contains('is-open')) readout.classList.remove('is-open'); return; }
        var key = picked.kind + picked.i;
        if (key !== readoutKey) {
          readoutKey = key;
          fillReadout(picked.kind === 'star' ? starInfo(picked.i) : figureInfo(picked.i));
          readout.classList.remove('is-tracking');
        }
        var a = anchorOf(picked);
        if (!a) { readout.classList.remove('is-open'); return; }
        if (picked.kind === 'star') {
          // Keep the height row live while the sky turns.
          var dd = readout.querySelectorAll('dd')[2];
          var h = Math.round(Math.asin(clamp(pAlt[picked.i], -1, 1)) * R2D) + '°';
          if (dd && dd.textContent !== h) dd.textContent = h;
        }
        var w = readout.offsetWidth, hgt = readout.offsetHeight;
        var bottomReserve = scrubEl.offsetHeight + 28;
        var right = a.x + a.r + 16 + w < W - 12;
        var x = right ? a.x + a.r + 16 : a.x - a.r - 16 - w;
        var y = a.y - 24;
        x = clamp(x, 12, Math.max(12, W - w - 12));
        y = clamp(y, 12, Math.max(12, H - hgt - bottomReserve));
        if (x < CORNER.w + 8 && y < CORNER.h + 8) y = CORNER.h + 8; // never cover core's put-down corner
        readout.style.setProperty('--x', Math.round(x) + 'px');
        readout.style.setProperty('--y', Math.round(y) + 'px');
        readout.style.setProperty('--origin', (right ? 'left' : 'right') + ' top');
        if (!readout.classList.contains('is-open')) {
          readout.classList.add('is-open');
          ctx.timeout(function () { if (picked) readout.classList.add('is-tracking'); }, 200);
        }
      }

      /* ---------------------------------------------------------------- picking */
      function segDist(x, y, ax, ay, bx, by) {
        var dx = bx - ax, dy = by - ay;
        var u = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return Math.hypot(x - (ax + u * dx), y - (ay + u * dy));
      }

      function pick(x, y) {
        if (!cat) return null;
        var best = -1, bestD = Infinity;
        var reach = touch ? 26 : 14;
        for (var i = 0; i < N; i++) {
          if (!visible(i)) continue;
          var d = Math.hypot(px[i] - x, py[i] - y) - radA[i] * 0.5 - (magA[i] < 1.5 ? 4 : 0);
          if (d < bestD) { bestD = d; best = i; }
        }
        if (best >= 0 && bestD < reach) return { kind: 'star', i: best };
        var segReach = touch ? 14 : 7;
        for (var f = 0; f < figures.length; f++) {
          var lines = figures[f].lines;
          for (var l = 0; l < lines.length; l++) {
            for (var j = 1; j < lines[l].length; j++) {
              var a = lines[l][j - 1], b = lines[l][j];
              if (!(visible(a) && visible(b))) continue;
              if (segDist(x, y, px[a], py[a], px[b], py[b]) < segReach) return { kind: 'figure', i: f };
            }
          }
        }
        return null;
      }

      function same(a, b) { return a === b || (a && b && a.kind === b.kind && a.i === b.i); }

      /* ---------------------------------------------------------------- poster (step 2) */
      var PW = 1800, PH = 2400;

      function renderPoster(title) {
        var pc = document.createElement('canvas');
        pc.width = PW; pc.height = PH;
        var pg = pc.getContext('2d');
        pg.fillStyle = css(C.sky, 1);
        pg.fillRect(0, 0, PW, PH);
        // Double brass frame.
        pg.strokeStyle = css(C.brass, 0.9);
        pg.lineWidth = 3;
        pg.strokeRect(56, 56, PW - 112, PH - 112);
        pg.strokeStyle = css(C.brass, 0.4);
        pg.lineWidth = 1.5;
        pg.strokeRect(74, 74, PW - 148, PH - 148);

        // The map: the current view, drawn into a circle.
        var R = 690, cx = PW / 2, cy = 900;
        var keepW = W, keepH = H;
        var L = Math.min(W, H);
        var kScale = (2 * R) / L;
        pg.save();
        pg.beginPath();
        pg.arc(cx, cy, R, 0, Math.PI * 2);
        pg.clip();
        g = pg; W = L; H = L;
        pg.setTransform(kScale, 0, 0, kScale, cx - R, cy - R);
        try { drawSky(true); } finally { g = screenG; W = keepW; H = keepH; }
        pg.restore();
        pg.setTransform(1, 0, 0, 1, 0, 0);

        // Bezel with degree ticks.
        pg.beginPath();
        pg.arc(cx, cy, R, 0, Math.PI * 2);
        pg.lineWidth = 4;
        pg.strokeStyle = css(C.brass, 0.95);
        pg.stroke();
        pg.beginPath();
        pg.arc(cx, cy, R + 30, 0, Math.PI * 2);
        pg.lineWidth = 1.5;
        pg.strokeStyle = css(C.brass, 0.45);
        pg.stroke();
        pg.beginPath();
        for (var d = 0; d < 360; d += 2) {
          var len = d % 30 === 0 ? 26 : d % 10 === 0 ? 16 : 8;
          var c = Math.cos(d * D2R), s = Math.sin(d * D2R);
          pg.moveTo(cx + c * (R + 4), cy + s * (R + 4));
          pg.lineTo(cx + c * (R + 4 + len), cy + s * (R + 4 + len));
        }
        pg.lineWidth = 2;
        pg.strokeStyle = css(C.brass, 0.7);
        pg.stroke();

        // Words.
        pg.textAlign = 'center';
        pg.textBaseline = 'alphabetic';
        pg.fillStyle = css(C.ivory, 1);
        pg.font = '96px ' + FONT_DISPLAY;
        pg.fillText(title || 'The sky over the ' + PLACE, cx, 1810, PW - 260);
        pg.fillStyle = css(C.brass, 1);
        pg.font = '38px ' + FONT_MONO;
        pg.fillText(PLACE + ', ' + formatLatitude(LATITUDE), cx, 1910, PW - 260);
        pg.fillStyle = css(C.muted, 1);
        pg.fillText(formatDate(skyMs), cx, 1972, PW - 260);
        pg.font = 'italic 40px ' + FONT_DISPLAY;
        pg.fillText(phase.name + ', ' + Math.round(phase.lit * 100) + '% lit', cx, 2050, PW - 260);
        pg.font = '22px ' + FONT_DISPLAY;
        pg.fillStyle = css(C.muted, 0.8);
        pg.fillText('Stars: johanley/star-catalog (CC0). Constellation lines: d3-celestial, © Olaf Frohn (BSD-3-Clause).', cx, 2265, PW - 260);
        return pc;
      }

      function fileName() {
        var d = new Date(skyMs);
        return 'polar-observatory-' + d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
          '-' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '.png';
      }

      function setPosterUrl(url) {
        if (posterUrl) URL.revokeObjectURL(posterUrl);
        posterUrl = url;
      }
      ctx.cleanup(function () { setPosterUrl(null); });

      var wasPlaying = false;
      function openPoster() {
        if (posterOpen) return;
        posterOpen = true;
        picked = null;
        hover = null;
        wasPlaying = playing;
        setPlaying(false);                 // hold the sky still while the poster is made
        sheet.hidden = false;
        previewImg.hidden = true;
        sheetMsg.textContent = '';
        saveBtn.textContent = 'Save poster';
        cancelBtn.textContent = 'Cancel';
        saveBtn.disabled = false;
        if (!touch) titleInput.focus({ preventScroll: true });
      }

      function closePoster() {
        if (!posterOpen) return;
        posterOpen = false;
        sheet.hidden = true;
        if (wasPlaying) setPlaying(true);
        root.focus({ preventScroll: true });
      }

      function saved(message) {
        if (!alive) return;
        sheetMsg.textContent = message;
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save again';
        cancelBtn.textContent = 'Done';
        ctx.events.emit('desk:notify', { title: 'Poster saved', body: PLACE + ', ' + formatDate(skyMs) });
      }

      function savePoster() {
        if (saveBtn.disabled) return;
        saveBtn.disabled = true;
        sheetMsg.textContent = 'Making your poster…';
        var title = titleInput.value.trim();
        ctx.timeout(function () {                 // let the message paint before the heavy render
          if (!alive) return;
          var pc = renderPoster(title);
          pc.toBlob(function (blob) {
            if (!alive) return;
            if (!blob) { sheetMsg.textContent = 'This browser could not make the image. Try again in another browser.'; saveBtn.disabled = false; return; }
            var url = URL.createObjectURL(blob);
            setPosterUrl(url);
            previewImg.src = url;
            previewImg.hidden = false;
            var name = fileName();
            var file = null;
            try { file = new File([blob], name, { type: 'image/png' }); } catch (err) { file = null; }
            if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
              // iPhone and iPad: the share sheet offers Save Image.
              navigator.share({ files: [file], title: title || 'Star map' }).then(function () {
                saved('Saved. Choose Save Image in the share sheet to keep it in Photos.');
              }, function () {
                if (!alive) return;
                sheetMsg.textContent = 'Press and hold the poster to save it to Photos.';
                saveBtn.disabled = false;
              });
              return;
            }
            var link = document.createElement('a');
            link.href = url;
            link.download = name;
            link.click();
            saved(touch ? 'Saved as ' + name + '. If nothing downloaded, press and hold the poster to save it.' : 'Saved as ' + name + '.');
          }, 'image/png');
        }, 30);
      }

      ctx.on(posterBtn, 'click', function () { firstTouch(); openPoster(); });
      ctx.on(cancelBtn, 'click', closePoster);
      ctx.on(saveBtn, 'click', savePoster);
      ctx.on(titleInput, 'keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); savePoster(); } });

      /* ---------------------------------------------------------------- pointer controls */
      function firstTouch() {
        if (interacted) return;
        interacted = true;
        hintEl.classList.add('is-gone');
      }

      var goZenith = false;
      var pointers = {};
      var drag = null;   // { id, x, y, startX, startY, t, moved }
      var pinch = null;  // { d, fov }

      ctx.on(zenithBtn, 'click', function () { goZenith = true; view.vAz = 0; view.vAlt = 0; firstTouch(); });

      function pointerCount() { return Object.keys(pointers).length; }

      ctx.on(canvas, 'pointerdown', function (e) {
        if (posterOpen) return;
        root.focus({ preventScroll: true });
        firstTouch();
        if (pointerCount() >= 2) return; // ignore a third finger
        pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
        if (pointerCount() === 1) {
          drag = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t: performance.now(), moved: false };
          view.vAz = 0; view.vAlt = 0;
          goZenith = false;
        } else {
          var ids = Object.keys(pointers);
          var a = pointers[ids[0]], b = pointers[ids[1]];
          pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, fov: view.fovTarget };
          drag = null;
        }
      });

      ctx.on(canvas, 'pointermove', function (e) {
        var rect = canvas.getBoundingClientRect();
        var lx = e.clientX - rect.left, ly = e.clientY - rect.top;
        if (pointers[e.pointerId]) { pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY; }
        if (pinch && pointerCount() === 2) {
          var ids = Object.keys(pointers);
          var a = pointers[ids[0]], b = pointers[ids[1]];
          var d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
          view.fovTarget = clamp(pinch.fov * pinch.d / d, FOV_MIN, FOV_MAX);
          view.fov = view.fovTarget;
          return;
        }
        if (drag && drag.id === e.pointerId) {
          var now = performance.now();
          var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5) {
            drag.moved = true;
            canvas.classList.add('is-dragging');
            hover = null;
          }
          if (drag.moved) {
            var dt = Math.max(1, now - drag.t) / 1000;
            var dAz = panAz(dx), dAlt = dy * degPerPx();
            view.az = wrap360(view.az + dAz);
            view.alt = clamp(view.alt + dAlt, 5, 90);
            // Smoothed release velocity, degrees per second.
            view.vAz = view.vAz * 0.6 + (dAz / dt) * 0.4;
            view.vAlt = view.vAlt * 0.6 + (dAlt / dt) * 0.4;
          }
          drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
          return;
        }
        if (e.pointerType === 'mouse' && !posterOpen) {
          var h = pick(lx, ly);
          if (!same(h, hover)) hover = h;
          canvas.classList.toggle('is-pointing', !!h);
        }
      });

      function endPointer(e) {
        if (!pointers[e.pointerId]) return;
        delete pointers[e.pointerId];
        if (pinch) {
          if (pointerCount() < 2) pinch = null;
          drag = null;
          view.vAz = 0; view.vAlt = 0;
          return;
        }
        if (drag && drag.id === e.pointerId) {
          canvas.classList.remove('is-dragging');
          if (!drag.moved && e.type === 'pointerup') {
            var rect = canvas.getBoundingClientRect();
            picked = pick(e.clientX - rect.left, e.clientY - rect.top);
          }
          if (calm || performance.now() - drag.t > 90) { view.vAz = 0; view.vAlt = 0; }
          drag = null;
        }
      }
      ctx.on(canvas, 'pointerup', endPointer);
      ctx.on(canvas, 'pointercancel', endPointer);
      ctx.on(canvas, 'pointerleave', function (e) {
        if (e.pointerType === 'mouse' && !drag) { hover = null; canvas.classList.remove('is-pointing'); }
      });

      ctx.on(canvas, 'wheel', function (e) {
        e.preventDefault();
        if (posterOpen) return;
        firstTouch();
        var step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        view.fovTarget = clamp(view.fovTarget * Math.exp(step * 0.0012), FOV_MIN, FOV_MAX);
      }, { passive: false });

      function degPerPx() { return view.fov / Math.min(W, H); }
      function panAz(dx) {
        // Near the zenith a sideways drag twists the eyepiece; nearer the horizon it turns you around.
        return -dx * degPerPx() / Math.max(Math.cos(view.alt * D2R), 0.55);
      }

      // Keyboard (only while the observatory has focus, never while typing). Escape is core's: never handled here.
      ctx.on(root, 'keydown', function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey || posterOpen) return;
        var tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        var step = view.fov * 0.04;
        var used = true;
        switch (e.key) {
          case 'ArrowLeft': view.az = wrap360(view.az - step / Math.max(Math.cos(view.alt * D2R), 0.55)); break;
          case 'ArrowRight': view.az = wrap360(view.az + step / Math.max(Math.cos(view.alt * D2R), 0.55)); break;
          case 'ArrowUp': view.alt = clamp(view.alt + step, 5, 90); break;
          case 'ArrowDown': view.alt = clamp(view.alt - step, 5, 90); break;
          case '+': case '=': view.fovTarget = clamp(view.fovTarget / 1.15, FOV_MIN, FOV_MAX); break;
          case '-': case '_': view.fovTarget = clamp(view.fovTarget * 1.15, FOV_MIN, FOV_MAX); break;
          case 'o': case 'O': setChart(!chartOn); break;
          case ' ': if (e.target === root) setPlaying(!playing); else used = false; break;
          default: used = false;
        }
        if (used) { e.preventDefault(); goZenith = false; firstTouch(); }
      });

      /* ---------------------------------------------------------------- loop */
      ctx.frame(function (dt) {
        dt = Math.min(dt, 0.05);
        t += dt;
        if (scrubTarget !== null) {
          // Ease toward the scrubber so dragging it feels smooth rather than steppy.
          skyMs += (scrubTarget - skyMs) * (1 - Math.exp(-dt * 14));
          if (Math.abs(scrubTarget - skyMs) < 20000) { skyMs = scrubTarget; scrubTarget = null; }
        } else if (playing) {
          skyMs += dt * 1000 * TIME_LAPSE;
          if (skyMs >= night + 24 * HOUR) skyMs -= 24 * HOUR;   // loop the same night
        }
        if (!calm) {
          var wk = 1 - Math.exp(-dt * 1.6);
          haze += ((weather === 'snow' ? 1 : weather === 'blizzard' ? 0.6 : 0) - haze) * wk;
          storm += ((weather === 'blizzard' ? 1 : 0) - storm) * wk;
          chartMix += ((chartOn ? 1 : 0) - chartMix) * (1 - Math.exp(-dt * 10));
        }
        if (!drag && !pinch) {
          if (Math.abs(view.vAz) > 0.01 || Math.abs(view.vAlt) > 0.01) {
            view.az = wrap360(view.az + view.vAz * dt);
            view.alt = clamp(view.alt + view.vAlt * dt, 5, 90);
            if (view.alt === 90 || view.alt === 5) view.vAlt = 0;
            var decay = Math.exp(-dt * 3.2);
            view.vAz *= decay; view.vAlt *= decay;
          }
          if (goZenith) {
            var k2 = 1 - Math.exp(-dt * 6);
            view.alt += (90 - view.alt) * k2;
            view.fovTarget += (FOV_START - view.fovTarget) * k2;
            if (90 - view.alt < 0.05) { view.alt = 90; goZenith = false; }
          }
        }
        view.fov += (view.fovTarget - view.fov) * (1 - Math.exp(-dt * 12));
        zenithBtn.hidden = view.alt > 88 && Math.abs(view.fov - FOV_START) < 12;
        if (!interacted && Date.now() - startedAt > 9000) { interacted = true; hintEl.classList.add('is-gone'); }
        draw();
      });

      phase = moonPhase(julian(skyMs));
      syncTimeUi();
    }
  });
})();
