/*
 * apps/polar-observatory/app.js: Polar Observatory (issue #2), build steps 1 to 5.
 *
 * 1. Pick up the telescope and you are at the North Pole, looking straight up: Polaris overhead and the whole
 *    December 2026 sky wheeling around it. Drag to look around (with inertia), scroll or pinch to zoom, hover or
 *    click a star or constellation to read about it.
 * 2. Save the current view as a framed star-map poster (PNG), with place, coordinates, date and an optional title.
 * 3. The Optical Chart Overlay etches constellation lines and coordinate ticks onto the eyepiece glass.
 * 4. A time scrubber along the bottom, with quick jumps (Now, Solstice, Christmas Eve) and play/pause.
 * 5. Five more places to stand (Vancouver, New York, London, Tokyo, Sydney), Star Trails drawn on their own
 *    off-screen layer, and occasional Geminid meteors in clear skies.
 *
 * Around it all: northern lights drawn on the GPU, and at the Pole a real 3D world under an open sky (world3d.js):
 * snow hills and pressure ridges, an open bay of the Arctic Ocean with icebergs and pack ice, a polar bear on a floe,
 * pines on a far ridge and the lantern of Santa's workshop. Its snow maps were made in Blender and baked
 * (arctic-assets.js, source/arctic.blender.py); everything else is generated in code. You open looking out over it;
 * the grid and hour ring only appear with the Optical chart overlay. Where WebGL is missing, the aurora and the
 * ground fall back to the 2D drawing in this file.
 *
 * Sky time lives in ONE object, `sky` (time, sidereal time / rotation around the pole, observer, playing), so
 * core can later share it through the contract without untangling the app.
 *
 * Star and constellation data: catalog.js (licences and credits in its header), loaded once with a classic
 * <script> tag so it works from file://. Colours come from the palette in app.css through ctx.token().
 * Core owns the top-left corner and Escape (putting the App down; on the 3D desk its "Put down" control can be as
 * wide as 150 px, so nothing of ours ever enters the top-left 150 x 64). The one exception: Escape while the poster
 * sheet is open closes just the sheet, with preventDefault so neither desk also puts the App down.
 */
(function () {
  'use strict';

  var ID = 'polar-observatory';
  var D2R = Math.PI / 180;
  var R2D = 180 / Math.PI;
  var HOUR = 3600000;

  /* Where Santa can stand. utc = the local clock's offset from UTC in December. */
  var LOCATIONS = [
    { id: 'pole', name: 'North Pole', lat: 90, lon: 0, utc: 0 },
    { id: 'vancouver', name: 'Vancouver', lat: 49.2827, lon: -123.1207, utc: -8 },
    { id: 'new-york', name: 'New York', lat: 40.7128, lon: -74.006, utc: -5 },
    { id: 'london', name: 'London', lat: 51.5074, lon: -0.1278, utc: 0 },
    { id: 'tokyo', name: 'Tokyo', lat: 35.6762, lon: 139.6503, utc: 9 },
    { id: 'sydney', name: 'Sydney', lat: -33.8688, lon: 151.2093, utc: 11 }
  ];
  var GEMINID_RADIANT = { ra: 113 * D2R, dec: 32.5 * D2R };   // near Castor
  var GEMINIDS_FROM = Date.UTC(2026, 11, 4);
  var GEMINIDS_TO = Date.UTC(2026, 11, 20);
  var GEMINIDS_PEAK = Date.UTC(2026, 11, 14, 7);
  var TIME_LAPSE = 360;         // playing: one turn of the sky in about four minutes
  var FOV_MIN = 25;
  var FOV_MAX = 95;
  var FOV_START = 70;           // a natural outdoor field of view (vertical, across the shorter side): no fisheye dome
  var ALT_MIN = -25;            // look down at the snow in front of you; 90 is straight up
  var AZ_OPEN = 235;            // you open facing out to sea over the bear and the icebergs (world3d.js keeps this way clear)
  var ALT_OPEN = 20;            // ...looking out and up: the island falling to the sea below, the aurora overhead. Also where
                                // "look down to the horizon" settles.
  var NEAR = 0.02;              // anything closer to the eye plane than this is behind you
  var CORNER = { w: 150, h: 64 }; // core's put-down control lives here ("<- Put down Esc" on the 3D desk)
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

  /* Unit vector (x east, y north, z up) for an RA/Dec in radians, local sidereal time and latitude in degrees. */
  function horizon(ra, dec, lstDeg, latDeg, out) {
    var phi = latDeg * D2R;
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

  /* A time on the local clock of a place (utc = offset in hours). */
  function formatDate(ms, utc) {
    var d = new Date(ms + (utc || 0) * 3600000);
    var zone = !utc ? 'UTC' : 'UTC' + (utc > 0 ? '+' : '−') + Math.abs(utc);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' +
      pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' ' + zone;
  }

  function formatAngle(v, pos, neg) {
    var a = Math.abs(v);
    var deg = Math.floor(a);
    var min = Math.round((a - deg) * 60);
    if (min === 60) { deg++; min = 0; }
    return deg + '°' + pad(min) + '′ ' + (v >= 0 ? pos : neg);
  }

  function formatCoords(lat, lon) {
    if (lat >= 89.999) return formatAngle(90, 'N', 'S');
    return formatAngle(lat, 'N', 'S') + ', ' + formatAngle(lon, 'E', 'W');
  }

  function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* ------------------------------------------------------------------ icons (inline SVG, no emoji) */

  function icon(path) { return '<svg viewBox="0 0 14 14" aria-hidden="true">' + path + '</svg>'; }
  var ICON_PAUSE = icon('<path d="M4.5 2.5v9M9.5 2.5v9"/>');
  var ICON_PLAY = icon('<path d="M4 2.5l7 4.5-7 4.5z"/>');
  var ICON_ZENITH = icon('<circle cx="7" cy="7" r="4.5"/><path d="M7 1v2.5M7 10.5V13M1 7h2.5M10.5 7H13"/>');
  var ICON_HORIZON = icon('<path d="M1.5 10.5h11M7 2v5.5M4.6 5.2L7 7.6l2.4-2.4"/>');
  var ICON_CHART = icon('<circle cx="7" cy="7" r="5.5"/><path d="M3.5 9.5l2.5-3 2.5 1.5 2-3"/><circle cx="3.5" cy="9.5" r=".6"/><circle cx="6" cy="6.5" r=".6"/><circle cx="8.5" cy="8" r=".6"/><circle cx="10.5" cy="5" r=".6"/>');
  var ICON_TRAILS = icon('<path d="M2.5 7a4.5 4.5 0 0 1 4.5-4.5M4.5 7A2.5 2.5 0 0 1 7 4.5M11.5 7A4.5 4.5 0 0 1 7 11.5"/><circle cx="7" cy="7" r=".8"/>');
  var ICON_CHEVRON = '<svg class="po-chevron" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3"/></svg>';
  var ICON_SOUND_OFF = icon('<path d="M2.5 5.2h2.2L8 2.5v9L4.7 8.8H2.5z"/><path d="M10 5.3l2.6 3.4M12.6 5.3L10 8.7"/>');
  var ICON_SOUND_ON = icon('<path d="M2.5 5.2h2.2L8 2.5v9L4.7 8.8H2.5z"/><path d="M10 5a2.6 2.6 0 0 1 0 4M11.4 3.3a5 5 0 0 1 0 7.4"/>');
  var ICON_POSTER = icon('<rect x="2.5" y="1.5" width="9" height="11" rx=".5"/><circle cx="7" cy="6" r="2.6"/><path d="M4.5 10.5h5"/>');

  /*
   * The loading screen, shown while the 3D world loads and builds: the night sky wheeling around Polaris, seen
   * through a brass eyepiece whose ring fills with the real build progress. Plain SVG turned by CSS (on the
   * compositor, so it keeps moving while the main thread builds the world), with fixed pseudo-random stars so
   * it looks the same every time. Colours come from the palette through CSS classes.
   */
  var LOADING_HTML = (function () {
    var seed = 20261224;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    function f(x) { return x.toFixed(2); }

    // The wide field: points scattered over a disc (so turning it never shows an edge), clear of the eyepiece.
    var field = '';
    for (var i = 0; i < 120; i++) {
      var r = 15 + Math.sqrt(rnd()) * 85;
      var a = rnd() * Math.PI * 2;
      var tone = rnd();
      var cls = tone < 0.16 ? 'po-load-star is-ice' : tone > 0.88 ? 'po-load-star is-amber' : 'po-load-star';
      var size = rnd();
      field += '<circle class="' + cls + '" cx="' + f(Math.cos(a) * r) + '" cy="' + f(Math.sin(a) * r) +
        '" r="' + f(0.07 + size * size * 0.2) + '" opacity="' + f(0.3 + rnd() * 0.6) + '"/>';
    }

    // Inside the eyepiece: short star trails around Polaris, each with a brighter head (three stacked dashes).
    // pathLength 360 makes dash lengths degrees; the head leads, since the sky turns anticlockwise around the pole.
    var trails = '';
    for (var k = 0; k < 11; k++) {
      var tr = 8 + k * 3.45;
      var len = 26 + rnd() * 58;
      var start = rnd() * 360;
      [[1, 0.22], [0.55, 0.3], [0.18, 0.75]].forEach(function (layer) {
        var l = len * layer[0];
        trails += '<circle class="po-load-trail" cx="60" cy="60" r="' + f(tr) + '" pathLength="360" stroke-dasharray="' +
          f(l) + ' ' + f(360 - l) + '" stroke-dashoffset="' + f(-start) + '" opacity="' + f(layer[1]) + '"/>';
      });
    }

    // The eyepiece bezel: a tick every 10 degrees, longer at the quarters.
    var ticks = '';
    for (var d = 0; d < 360; d += 10) {
      var q = d % 90 === 0;
      var ca = Math.cos(d * Math.PI / 180), sa = Math.sin(d * Math.PI / 180);
      var r0 = 57, r1 = q ? 60.5 : 59;
      ticks += '<line x1="' + f(60 + ca * r0) + '" y1="' + f(60 + sa * r0) + '" x2="' + f(60 + ca * r1) +
        '" y2="' + f(60 + sa * r1) + '"' + (q ? ' class="is-quarter"' : '') + '/>';
    }

    // Each turning group carries an invisible full circle (po-load-ghost) so its box is centred on Polaris and
    // CSS turns it around the eyepiece's centre.
    return '<div class="po-load-sky" aria-hidden="true">' +
        '<div class="po-load-aurora"></div>' +
        '<svg class="po-load-field" viewBox="-100 -100 200 200">' + field + '</svg>' +
      '</div>' +
      '<div class="po-load-center">' +
        '<div class="po-load-scope" role="progressbar" aria-label="Loading the sky" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
          '<svg viewBox="-2 -2 124 124" aria-hidden="true">' +
            '<circle class="po-load-glass" cx="60" cy="60" r="54"/>' +
            '<g class="po-load-trails"><circle class="po-load-ghost" cx="60" cy="60" r="54"/>' + trails + '</g>' +
            '<g class="po-load-ticks">' + ticks + '</g>' +
            '<circle class="po-load-track" cx="60" cy="60" r="54"/>' +
            '<circle class="po-load-arc" cx="60" cy="60" r="54" pathLength="100" transform="rotate(-90 60 60)"/>' +
            '<g class="po-load-head"><circle class="po-load-ghost" cx="60" cy="60" r="58"/>' +
              '<circle class="po-load-head-glow" cx="60" cy="6" r="3.2"/><circle class="po-load-head-dot" cx="60" cy="6" r="1.3"/></g>' +
            '<g class="po-load-polaris"><circle class="po-load-ghost" cx="60" cy="60" r="7"/>' +
              '<circle class="po-load-polaris-glow" cx="60" cy="60" r="5"/>' +
              '<path class="po-load-polaris-star" d="M60 53.5L61 59 66.5 60 61 61 60 66.5 59 61 53.5 60 59 59z"/></g>' +
          '</svg>' +
        '</div>' +
        '<p class="po-load-text">Opening the dome</p>' +
      '</div>';
  })();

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

      /*
       * Sky time and the observer: the single source of truth for "what sky is this". Everything that draws or
       * labels the sky reads it from here, so core can later publish it through the contract as it is.
       *   time      ms since 1970 (UTC), the moment being shown
       *   lst       local sidereal time, degrees: how far the sky has turned (the rotation around Polaris)
       *   lat, lon  the observer, degrees (they glide during a location change)
       *   place, utc, location   the chosen preset's name, clock offset and id
       *   playing   whether the sky is turning on its own (time-lapse)
       */
      var sky = {
        time: nowInDecember(),
        lst: 0,
        lat: LOCATIONS[0].lat,
        lon: LOCATIONS[0].lon,
        place: LOCATIONS[0].name,
        utc: LOCATIONS[0].utc,
        location: LOCATIONS[0].id,
        playing: !calm
      };

      root.innerHTML =
        '<canvas class="po-sky" role="img" aria-label="The night sky above the North Pole, turning around Polaris"></canvas>' +
        '<div class="po-vignette" aria-hidden="true"></div>' +
        '<div class="po-plate">' +
          '<div class="po-place"><label class="po-where"><span class="po-sr">Where Santa stands</span><select>' +
            LOCATIONS.map(function (l) { return '<option value="' + l.id + '">' + l.name + '</option>'; }).join('') +
            '</select>' + ICON_CHEVRON + '</label><span class="po-num po-coords"></span></div>' +
          '<p class="po-time"></p>' +
          '<div class="po-moon"><canvas width="56" height="56" aria-hidden="true"></canvas><p class="po-moon-text"></p></div>' +
          '<p class="po-badge" hidden></p>' +
          '<div class="po-controls">' +
            '<button type="button" class="po-btn po-look" aria-label="Look straight up" title="Look straight up">' + ICON_ZENITH + '</button>' +
            '<button type="button" class="po-btn po-trails" aria-pressed="false" aria-label="Star trails" title="Star trails (T)">' + ICON_TRAILS + '</button>' +
            '<button type="button" class="po-btn po-chart" aria-pressed="false" aria-label="Optical chart overlay" title="Optical chart overlay (O)">' + ICON_CHART + '</button>' +
            '<button type="button" class="po-btn po-poster" aria-label="Save a star-map poster" title="Save a star-map poster">' + ICON_POSTER + '</button>' +
            '<button type="button" class="po-btn po-sound" aria-pressed="false" aria-label="Sound" title="Sound: off">' + ICON_SOUND_OFF + '</button>' +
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
            '<input type="text" maxlength="42" spellcheck="false" placeholder=""></label>' +
          '<img class="po-preview" alt="Your star-map poster" hidden>' +
          '<p class="po-sheet-msg" aria-live="polite"></p>' +
          '<div class="po-sheet-actions">' +
            '<button type="button" class="po-text-btn po-cancel">Cancel</button>' +
            '<button type="button" class="po-text-btn po-save">Save poster</button>' +
          '</div>' +
        '</div>' +
        '<p class="po-error" hidden>The star catalogue is missing, so the sky is empty. Put catalog.js back in apps/polar-observatory/ and open the observatory again.</p>' +
        '<div class="po-loading' + (calm ? ' is-calm' : '') + '" role="status" aria-live="polite" aria-busy="true" data-progress="0">' +
          LOADING_HTML + '</div>';

      var $ = function (sel) { return root.querySelector(sel); };
      var canvas = $('.po-sky');
      var screenG = canvas.getContext('2d');
      var g = screenG;                     // the context being drawn into (the screen, or a poster)
      var timeEl = $('.po-time');
      var lookBtn = $('.po-look');
      var chartBtn = $('.po-chart');
      var trailsBtn = $('.po-trails');
      var whereSelect = $('.po-where select');
      var coordsEl = $('.po-coords');
      var posterBtn = $('.po-poster');
      var soundBtn = $('.po-sound');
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
      var loadingEl = $('.po-loading');
      var loadingDone = false;
      var loadingGaveUp = false;           // the safety net below: never keep the sky covered for long
      var loadingShown = 0;                // the progress on screen, which only ever moves forward
      var loadingAt = Date.now();
      var assetsFailed = false;
      var loadScope = $('.po-load-scope');
      var loadArc = $('.po-load-arc');
      var loadHead = $('.po-load-head');
      var loadText = $('.po-load-text');
      function syncLoading(instant) {
        if (loadingDone || !loadingEl) return;
        var done = !!(assetsFailed || loadingGaveUp || !window.THREE || (world3d && (world3d.ready || world3d.failed)));
        // The two scripts are the first fifth of the ring, building the 3D world the rest.
        var ratio = done ? 1 : world3d ? 0.2 + 0.8 * clamp(world3d.progress || 0, 0, 1) : assets3d * 0.1;
        if (ratio > loadingShown) {
          loadingShown = ratio;
          loadingEl.dataset.progress = ratio.toFixed(2);
          loadArc.style.strokeDashoffset = (100 - ratio * 100).toFixed(2);
          loadHead.style.transform = 'rotate(' + (ratio * 360).toFixed(1) + 'deg)';
          loadScope.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
        }
        if (!done) return;
        loadingDone = true;
        // Done before the first paint (no WebGL at all, say): skip the screen entirely rather than flash it.
        var cut = instant || Date.now() - loadingAt < 120;
        if (cut) loadingEl.classList.add('is-instant');
        loadText.textContent = 'The sky is open';
        loadingEl.setAttribute('aria-busy', 'false');
        loadingEl.classList.add('is-done');
        // Once the reveal has played, take the screen out of the page so its layers and animations are freed.
        var el = loadingEl;
        ctx.timeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, cut ? 0 : 1600);
      }
      ctx.timeout(function () { loadingGaveUp = true; syncLoading(false); }, 15000);

      hintEl.textContent = touch
        ? 'Drag to look around and down at the ice, pinch to zoom, tap a star.'
        : 'Drag to look around and down at the ice, scroll to zoom, click a star.';

      /* Palette, read once from the .app-polar-observatory rule. */
      var C = {};
      ['sky', 'sky-horizon', 'ground', 'day', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice', 'amber',
        'aurora', 'aurora-cyan', 'aurora-deep', 'snow', 'snow-far', 'moonlight', 'pbr-snow', 'pbr-snow-shade',
        'ocean', 'ocean-scatter', 'ice-glacier', 'ice-band', 'ice-crevice', 'ice-deep', 'bear-fur', 'bear-nose', 'pine',
        'pine-trunk', 'lantern', 'rock', 'hat-red', 'hat-trim', 'timber', 'timber-dark', 'whale', 'tusk', 'fox', 'owl',
        'reindeer', 'reindeer-pale', 'antler', 'smoke', 'lighthouse', 'gift-a', 'gift-b', 'gift-c']
        .forEach(function (n) { C[n] = parseColour(ctx.token('--obs-' + n)); });
      var FONT_DISPLAY = ctx.token('--font-display') || 'serif';
      var FONT_MONO = ctx.token('--font-mono') || 'monospace';

      /* ---------------------------------------------------------------- state */
      var W = 0;
      var H = 0;
      var dpr = 1;
      var view = { az: AZ_OPEN, alt: ALT_OPEN, fov: FOV_START, fovTarget: FOV_START, vAz: 0, vAlt: 0 };
      var scrubTarget = null;            // eased target while the scrubber is dragged
      var interacted = false;
      var startedAt = Date.now();
      var hover = null;                  // { kind: 'star'|'figure', i }
      var picked = null;
      var phase = null;
      var moonVec = [0, 0, 0];
      var chartOn = false;
      var chartMix = 0;
      var t = 0;                         // seconds since mount, for adaptive 3D quality
      var auroraT = 0;                   // the aurora's own clock (stands still under reduced motion)
      var posterOpen = false;
      var posterUrl = null;
      var daylight = 0;                  // 0 night .. 1 full day, from the Sun's altitude
      var sunVec = [0, 0, 0];
      var trailsOn = false;
      var meteors = [];
      var nextMeteor = 3;
      var move = null;                   // a location change in progress
      var insetB = 0;                    // height of the time bar area: the eyepiece centres in the sky above it

      function nowInDecember() {
        var n = Date.now();
        return n >= DEC_START && n < DEC_END ? n : CHRISTMAS_EVE;
      }

      /* The scrubber covers one night: local noon to local noon (at the Pole in December it is dark all day). */
      function nightStart(ms) {
        var off = sky.utc * HOUR;
        var d = new Date(ms + off);
        var noon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12) - off;
        return ms >= noon ? noon : noon - 24 * HOUR;
      }
      var night = nightStart(sky.time);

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

      /* Classic <script> tags, loaded once: they work from file:// with no fetch. done(true) once the global exists. */
      function loadScript(file, globalName, done) {
        if (window[globalName]) { done(true); return; }
        var script = document.createElement('script');
        script.src = 'apps/' + ID + '/' + file;
        script.onload = function () { if (alive) done(!!window[globalName]); };
        script.onerror = function () { if (alive) done(false); };
        root.appendChild(script);
      }
      loadScript('catalog.js', 'POLAR_OBSERVATORY_CATALOG', function (ok) { useCatalog(ok ? window.POLAR_OBSERVATORY_CATALOG : null); });
      var assets3d = 0;                  // world3d.js and arctic-assets.js: 2 when both are in
      loadScript('world3d.js', 'POLAR_OBSERVATORY_WORLD3D', function (ok) { if (ok) assets3d++; else assetsFailed = true; buildSoon(); syncLoading(false); });
      loadScript('arctic-assets.js', 'POLAR_OBSERVATORY_ARCTIC', function (ok) { if (ok) assets3d++; else assetsFailed = true; buildSoon(); syncLoading(false); });
      // Start the 3D world the moment both scripts are in, rather than waiting for the next frame. Without a GPU
      // (software WebGL, where every frame is slow) build all of it right away so the island is there at once.
      function buildSoon() {
        if (assets3d < 2) return;
        ctx.timeout(function () {                       // after mount has finished setting everything up
          if (!alive || world3d) return;
          startWorld3d();
          if (!world3d) { syncLoading(true); return; }
          world3d.step();
          syncLoading(false);
          if (!world3d.software) return;
          while (!world3d.ready && !world3d.failed) world3d.step();
          quality3d = 0.5;
          worldIn = 1;
          syncLoading(true);
        }, 0);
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
        cam.S = (Math.min(W, H) / 2) / Math.tan(view.fov * D2R / 2);   // focal length in pixels
        cam.cx = W / 2;
        cam.cy = (H - insetB) / 2;
      }

      var P = { x: 0, y: 0, z: 0 };
      function project(v) {
        var x = v[0] * cam.r[0] + v[1] * cam.r[1] + v[2] * cam.r[2];
        var y = v[0] * cam.u[0] + v[1] * cam.u[1] + v[2] * cam.u[2];
        var z = v[0] * cam.f[0] + v[1] * cam.f[1] + v[2] * cam.f[2];
        var k = 1 / Math.max(z, NEAR);                 // perspective: straight lines stay straight
        P.x = cam.cx + x * k * cam.S;
        P.y = cam.cy - y * k * cam.S;
        P.z = z;
        return P;
      }

      var tmp = [0, 0, 0];
      function projectRaDec(ra, dec) { return project(horizon(ra, dec, sky.lst, sky.lat, tmp)); }

      /* ---------------------------------------------------------------- sizing */
      ctx.onResize(function (size) {
        W = Math.max(1, size.width);
        H = Math.max(1, size.height);
        dpr = Math.min(window.devicePixelRatio || 1, 1.5); // 1.5 at most: Chromebook GPUs
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        insetB = Math.min(H * 0.3, scrubEl.offsetHeight + 24);
        trailCanvas.width = canvas.width;
        trailCanvas.height = canvas.height;
        trailKey = '';
        draw();
      });

      /* ---------------------------------------------------------------- time and the scrubber */
      var lastTimeText = '';
      var lastMoonText = '';
      var lastMoonKey = '';

      function setNight(ms) {
        night = nightStart(ms);
        var off = sky.utc * HOUR;
        for (var i = 0; i < labelEls.length; i++) {
          var d = new Date(night + off + i * 6 * HOUR);
          labelEls[i].textContent = pad(d.getUTCHours()) + ':00';
        }
        var a = new Date(night + off), b = new Date(night + off + 24 * HOUR);
        rangeEl.setAttribute('aria-valuetext', 'Night of ' + a.getUTCDate() + ' to ' + b.getUTCDate() + ' ' + MONTHS[b.getUTCMonth()]);
      }
      setNight(sky.time);

      function syncTimeUi() {
        var text = formatDate(sky.time, sky.utc);
        if (text !== lastTimeText) {
          timeEl.textContent = text;
          lastTimeText = text;
          if (scrubTarget === null) rangeEl.value = String(Math.round((sky.time - night) / 60000));
        }
        var moonAlt = Math.asin(clamp(moonVec[2], -1, 1)) * R2D;
        var moonText = phase.name + ', ' + Math.round(phase.lit * 100) + '% lit. ' +
          (moonAlt > 0.5 ? Math.round(moonAlt) + '° up' : 'Below the horizon');
        if (moonText !== lastMoonText) { moonTextEl.textContent = moonText; lastMoonText = moonText; }
        var key = Math.round(phase.lit * 50) + (phase.waxing ? 'w' : 'n');
        if (key !== lastMoonKey) { lastMoonKey = key; drawMoonIcon(); }
        syncBadge();
      }

      function setPlaying(on) {
        sky.playing = on;
        playBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
        playBtn.setAttribute('aria-label', on ? 'Pause the turning sky' : 'Let the sky turn');
        playBtn.title = on ? 'Pause (Space)' : 'Play (Space)';
      }
      setPlaying(sky.playing);

      function jumpTo(ms) {
        sky.time = ms;
        scrubTarget = null;
        setNight(ms);
        clearTrails();
        canvas.classList.remove('is-jumping');
        void canvas.offsetWidth;                      // restart the short fade
        if (!calm) canvas.classList.add('is-jumping');
        markJumps();
      }

      /* Jump targets on the local clock. At the Pole the solstice is its exact moment (20:50 UTC). */
      /* The night on the time bar is Christmas Eve's (the sleigh is out). */
      function isEve() { return night === nightStart(jumpTarget('eve')); }

      function jumpTarget(kind) {
        if (kind === 'now') return nowInDecember();
        if (sky.location === 'pole') return kind === 'solstice' ? SOLSTICE : CHRISTMAS_EVE;
        return Date.UTC(2026, 11, kind === 'solstice' ? 21 : 24, 22, 0) - sky.utc * HOUR;
      }

      function markJumps() {
        root.querySelectorAll('.po-jump').forEach(function (b) {
          b.setAttribute('aria-pressed', String(nightStart(jumpTarget(b.dataset.jump)) === night));
        });
      }
      markJumps();

      root.querySelectorAll('.po-jump').forEach(function (b) {
        ctx.on(b, 'click', function () {
          firstTouch();
          jumpTo(jumpTarget(b.dataset.jump));
        });
      });

      ctx.on(rangeEl, 'input', function () {
        firstTouch();
        scrubTarget = night + Number(rangeEl.value) * 60000;
        if (calm) { sky.time = scrubTarget; scrubTarget = null; }
      });
      ctx.on(playBtn, 'click', function () { setPlaying(!sky.playing); firstTouch(); });

      /* ---------------------------------------------------------------- locations (step 5) */
      function sunAltitude(ms, lat, lon) {
        var su = sun(julian(ms));
        var v = horizon(su.ra, su.dec, wrap360(gmst(julian(ms)) + lon), lat, [0, 0, 0]);
        return Math.asin(clamp(v[2], -1, 1)) * R2D;
      }

      function showPlace() {
        coordsEl.textContent = formatCoords(sky.lat, sky.lon);
        titleInput.placeholder = 'The sky over ' + (sky.location === 'pole' ? 'the North Pole' : sky.place);
        canvas.setAttribute('aria-label', 'The night sky above ' + (sky.location === 'pole' ? 'the North Pole, turning around Polaris' : sky.place));
      }

      function goTo(id) {
        var loc = LOCATIONS.filter(function (l) { return l.id === id; })[0];
        if (!loc || loc.id === sky.location) return;
        var dLon = ((loc.lon - sky.lon + 540) % 360) - 180;            // the short way round
        move = { t: 0, dur: calm ? 0 : 1.8, lat0: sky.lat, lon0: sky.lon, lat1: loc.lat, lon1: sky.lon + dLon };
        sky.location = loc.id;
        sky.place = loc.name;
        sky.utc = loc.utc;
        whereSelect.value = loc.id;
        // A city might be in daylight at this moment: show it at 10 pm local instead, and say so on the clock.
        if (sunAltitude(sky.time, loc.lat, loc.lon) > -10) {
          var local = new Date(sky.time + loc.utc * HOUR);
          var tonight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 22) - loc.utc * HOUR;
          sky.time = tonight;
          scrubTarget = null;
        }
        setNight(sky.time);
        markJumps();
        goAlt = 90;
        view.vAz = 0; view.vAlt = 0;
        clearTrails();
        picked = null;
        if (calm) { sky.lat = loc.lat; sky.lon = loc.lon; move = null; }
        showPlace();
      }

      ctx.on(whereSelect, 'change', function () { firstTouch(); goTo(whereSelect.value); });

      /* ---------------------------------------------------------------- the chart overlay and daylight badge */
      function syncBadge() {
        var text = daylight > 0.6 ? 'Daylight here: the stars are hidden' : '';
        if (badgeEl.textContent !== text) badgeEl.textContent = text;
        badgeEl.hidden = !text;
      }
      syncBadge();

      function setChart(on) {
        chartOn = on;
        chartBtn.setAttribute('aria-pressed', String(on));
        if (calm) chartMix = on ? 1 : 0;
      }
      ctx.on(chartBtn, 'click', function () { setChart(!chartOn); firstTouch(); });

      /* ---------------------------------------------------------------- star trails (an off-screen layer)
       * Trails live in sky coordinates, not screen pixels. trailSpanDeg is how far the sky has turned since the
       * trails were switched on (it only grows while the sky is playing, up to TRAIL_SPAN_MAX). Each bright star's
       * trail is the arc of its own declination circle that it swept through in that span, so it is projected
       * through the same camera as the stars and stays locked to them when you pan or zoom. */
      var TRAIL_SPAN_MAX = 55;
      var TRAIL_SEGS = 14;
      var TRAIL_MAG = 3.3;
      var trailCanvas = document.createElement('canvas');
      var trailG = trailCanvas.getContext('2d');
      var trailKey = '';
      var trailSpanDeg = 0;
      var trailLastLst = null;
      var trailStars = null;             // star indexes, grouped by colour bucket
      var trailPts = null;               // projected arc points: x, y, ok for every star and segment end
      var trailInks = [];
      for (var ti = 0; ti < SPRITES; ti++) {
        var tk = ti / (SPRITES - 1);
        trailInks.push(css(tk < 0.35 ? mix(C.ice, C.ivory, tk / 0.35) : mix(C.ivory, C.amber, (tk - 0.35) / 0.65), 1));
      }

      function clearTrails() {
        trailSpanDeg = 0;
        trailLastLst = null;
        trailKey = '';
        trailG.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
      }

      function setTrails(on) {
        trailsOn = on;
        trailsBtn.setAttribute('aria-pressed', String(on));
        clearTrails();
        if (on && !sky.playing && !calm) setPlaying(true);   // trails need the sky to turn
      }
      ctx.on(trailsBtn, 'click', function () { setTrails(!trailsOn); firstTouch(); });

      /* Grow the span by however far the sky turned since last frame (forward only, and only while playing). */
      function advanceTrails() {
        if (!trailsOn) return;
        if (trailLastLst !== null && sky.playing && !move && scrubTarget === null) {
          var d = ((sky.lst - trailLastLst + 540) % 360) - 180;
          if (d > 0 && d < 30) trailSpanDeg = Math.min(TRAIL_SPAN_MAX, trailSpanDeg + d);
        }
        trailLastLst = sky.lst;
      }

      /* Project every trail arc through the current camera. Redrawn only when the sky or the camera changed. */
      function renderTrails() {
        if (!trailStars) {
          trailStars = [];
          for (var bkt = 0; bkt < SPRITES; bkt++) trailStars.push([]);
          for (var si = 0; si < N; si++) if (magA[si] <= TRAIL_MAG) trailStars[sprIdx[si]].push(si);
          trailPts = new Float32Array(N * (TRAIL_SEGS + 1) * 3);
        }
        var key = [sky.lst.toFixed(4), view.az.toFixed(3), view.alt.toFixed(3), view.fov.toFixed(3), sky.lat.toFixed(3),
          W, H, dpr, trailSpanDeg.toFixed(3)].join(',');
        if (key === trailKey) return;
        trailKey = key;
        trailG.setTransform(1, 0, 0, 1, 0, 0);
        trailG.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
        if (trailSpanDeg < 0.05) return;

        var phi = sky.lat * D2R, sp = Math.sin(phi), cp = Math.cos(phi);
        var lstR = sky.lst * D2R, span = trailSpanDeg * D2R;
        var v = [0, 0, 0];
        for (var b = 0; b < SPRITES; b++) {
          var list = trailStars[b];
          for (var n = 0; n < list.length; n++) {
            var i = list[n];
            for (var k = 0; k <= TRAIL_SEGS; k++) {
              // Where the star was span*(k/SEGS) ago: same declination, hour angle smaller by that much.
              var Hh = lstR - raA[i] - span * (k / TRAIL_SEGS);
              var cH = Math.cos(Hh);
              v[0] = -cosDec[i] * Math.sin(Hh);
              v[1] = cp * sinDec[i] - sp * cosDec[i] * cH;
              v[2] = sp * sinDec[i] + cp * cosDec[i] * cH;
              var o = (i * (TRAIL_SEGS + 1) + k) * 3;
              var pp = project(v);
              trailPts[o] = pp.x; trailPts[o + 1] = pp.y;
              trailPts[o + 2] = v[2] > -0.005 && pp.z > NEAR ? 1 : 0;
            }
          }
        }

        // One stroke per colour bucket per segment ring: the alpha tapers toward the tail.
        trailG.setTransform(dpr, 0, 0, dpr, 0, 0);
        trailG.lineCap = 'round';
        trailG.lineWidth = 1.25;
        for (var seg = 0; seg < TRAIL_SEGS; seg++) {
          trailG.globalAlpha = 0.6 * Math.pow(1 - (seg + 0.5) / TRAIL_SEGS, 1.3);
          for (var b2 = 0; b2 < SPRITES; b2++) {
            var lst2 = trailStars[b2];
            if (!lst2.length) continue;
            trailG.beginPath();
            for (var m = 0; m < lst2.length; m++) {
              var o1 = (lst2[m] * (TRAIL_SEGS + 1) + seg) * 3, o2 = o1 + 3;
              if (!trailPts[o1 + 2] || !trailPts[o2 + 2]) continue;
              trailG.moveTo(trailPts[o1], trailPts[o1 + 1]);
              trailG.lineTo(trailPts[o2], trailPts[o2 + 1]);
            }
            trailG.strokeStyle = trailInks[b2];
            trailG.stroke();
          }
        }
        trailG.globalAlpha = 1;
        trailG.setTransform(1, 0, 0, 1, 0, 0);
      }

      /* ---------------------------------------------------------------- drawing */
      function strokeCurve(sample, count) {
        var pen = false;
        for (var i = 0; i <= count; i++) {
          var p = sample(i);
          if (p.z < NEAR) { pen = false; continue; }
          if (!pen) { g.moveTo(p.x, p.y); pen = true; } else g.lineTo(p.x, p.y);
        }
      }

      /* With no roll, the horizon is a level line across the screen. Its height comes from how far you look up. */
      var horizonY = 0;
      function horizonAt() {
        var t = Math.tan(clamp(view.alt, -89.5, 89.5) * D2R);
        return cam.cy + t * cam.S;
      }
      /* Screen height of the point straight ahead at a given altitude (deg), for vertical gradients. */
      function yAtAlt(alt) {
        var d = clamp(view.alt - alt, -89.5, 89.5);
        return cam.cy + Math.tan(d * D2R) * cam.S;
      }

      function skyColour(k) { return k > 0.01 ? css(mix(C.sky, C.day, k), 1) : css(C.sky, 1); }
      function drawBackground(dayK) {
        horizonY = horizonAt();
        var top = skyColour(dayK);
        if (horizonY > H + 0.6 * H) {                  // looking well up: one even night sky
          g.fillStyle = top;
          g.fillRect(0, 0, W, H);
          return;
        }
        var gr = g.createLinearGradient(0, yAtAlt(35), 0, horizonY);
        gr.addColorStop(0, top);
        gr.addColorStop(1, css(dayK > 0.01 ? mix(C['sky-horizon'], C.day, dayK) : C['sky-horizon'], 1));
        g.fillStyle = gr;
        g.fillRect(0, 0, W, H);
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
        var R = Math.min(W, H - insetB) * 0.44;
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
        var phi = sky.lat * D2R, sp = Math.sin(phi), cp = Math.cos(phi);
        var lstR = sky.lst * D2R;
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
        return pz[i] > NEAR && pAlt[i] > -0.01 && px[i] > -40 && px[i] < W + 40 && py[i] > -40 && py[i] < H + 40;
      }

      /* Constellation figures. style: 'brass' (normal) or 'chart' (etched on the glass). */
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
              if (!(pz[a] > NEAR && pz[b] > NEAR && pAlt[a] > -0.01 && pAlt[b] > -0.01)) continue;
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

      function drawStars(dayK) {
        for (var i = N - 1; i >= 0; i--) {
          if (!visible(i)) continue;
          var r = radA[i];
          var low = clamp(pAlt[i] / 0.12, 0.25, 1);                 // dimmer near the horizon
          var faint = clamp((magA[i] - 1.2) / 2.6, 0, 1);            // 0 for the brightest stars, 1 for the faintest
          var a = clamp((5 - magA[i]) / 3, 0.35, 1) * low;
          a *= 1 - dayK * (0.8 + 0.2 * faint);                       // sunlight washes the stars out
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

      function drawMoon() {
        if (!phase) return;
        horizon(phase.moon.ra, phase.moon.dec, sky.lst, sky.lat, moonVec);
        if (moonVec[2] < -0.005) return;
        var p = project(moonVec);
        if (p.z < NEAR) return;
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

      function focusFigure() {
        var sel = picked || hover;
        if (!sel) return -1;
        if (sel.kind === 'figure') return sel.i;
        return figureOf ? figureOf[sel.i] : -1;
      }

      function drawSun() {
        horizon(phase.sun.ra, phase.sun.dec, sky.lst, sky.lat, sunVec);
        if (sunVec[2] < -0.01) return;
        var p = project(sunVec);
        if (p.z < NEAR) return;
        var r = Math.max(11, 0.27 * D2R * cam.S * 2);
        g.save();
        var glow = g.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 6);
        glow.addColorStop(0, css(C.amber, 0.45));
        glow.addColorStop(1, css(C.amber, 0));
        g.fillStyle = glow;
        g.fillRect(p.x - r * 6, p.y - r * 6, r * 12, r * 12);
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.fillStyle = css(mix(C.amber, C.ivory, 0.6), 1);
        g.fill();
        g.font = 'italic 13px ' + FONT_DISPLAY;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillStyle = css(C.ivory, 0.85);
        g.fillText('Sun', p.x + r + 8, p.y);
        g.restore();
      }

      /* Meteors: short streaks along great circles leading away from their radiant. */
      function spawnMeteor() {
        var geminid = sky.time >= GEMINIDS_FROM && sky.time < GEMINIDS_TO;
        var rad = geminid ? GEMINID_RADIANT : { ra: Math.random() * Math.PI * 2, dec: Math.asin(Math.random() * 2 - 1) };
        var R = [Math.cos(rad.dec) * Math.cos(rad.ra), Math.cos(rad.dec) * Math.sin(rad.ra), Math.sin(rad.dec)];
        // Meteors fly out from the radiant in every direction; pick one whose path crosses the part of the sky
        // being looked at (the view centre, turned from the observer's frame into sky coordinates).
        var phi = sky.lat * D2R, f = cam.f;
        var cDec = Math.asin(clamp(Math.sin(phi) * f[2] + Math.cos(phi) * f[1], -1, 1));
        var cRa = sky.lst * D2R - Math.atan2(-f[0], Math.cos(phi) * f[2] - Math.sin(phi) * f[1]);
        var Cv = [Math.cos(cDec) * Math.cos(cRa), Math.cos(cDec) * Math.sin(cRa), Math.sin(cDec)];
        var dot = Cv[0] * R[0] + Cv[1] * R[1] + Cv[2] * R[2];
        var D = [Cv[0] - dot * R[0], Cv[1] - dot * R[1], Cv[2] - dot * R[2]];
        var len = Math.hypot(D[0], D[1], D[2]);
        if (len < 0.05) {                                           // looking straight at the radiant: any direction
          D = [R[1], -R[0], 0];
          len = Math.hypot(D[0], D[1], D[2]) || 1;
        }
        D = [D[0] / len, D[1] / len, D[2] / len];
        var spin = (Math.random() - 0.5) * 80 * D2R;                // spread the paths, about 40 degrees either way
        var X = [R[1] * D[2] - R[2] * D[1], R[2] * D[0] - R[0] * D[2], R[0] * D[1] - R[1] * D[0]];
        D = [D[0] * Math.cos(spin) + X[0] * Math.sin(spin), D[1] * Math.cos(spin) + X[1] * Math.sin(spin), D[2] * Math.cos(spin) + X[2] * Math.sin(spin)];
        var toCentre = Math.acos(clamp(dot, -1, 1));
        var a0 = Math.max(6 * D2R, toCentre - (5 + Math.random() * 30) * D2R);
        meteors.push({ R: R, D: D, a0: a0, a1: a0 + (9 + Math.random() * 14) * D2R, life: 0, dur: 0.55 + Math.random() * 0.45 });
      }

      var mv3 = [0, 0, 0];
      function meteorPoint(m, ang) {
        var c = Math.cos(ang), s2 = Math.sin(ang);
        var x = c * m.R[0] + s2 * m.D[0], y = c * m.R[1] + s2 * m.D[1], z = c * m.R[2] + s2 * m.D[2];
        horizon(Math.atan2(y, x), Math.asin(clamp(z, -1, 1)), sky.lst, sky.lat, mv3);
        if (mv3[2] < 0) return null;
        var p = project(mv3);
        return p.z < NEAR ? null : { x: p.x, y: p.y };
      }

      function drawMeteors() {
        for (var i = 0; i < meteors.length; i++) {
          var m = meteors[i];
          var wished = m.flare !== undefined;
          var k = wished ? m.kf : m.life / m.dur;
          var head = m.a0 + (m.a1 - m.a0) * k;
          var hp = meteorPoint(m, head);
          var tp = meteorPoint(m, Math.max(m.a0, head - 11 * D2R));
          if (!hp || !tp) continue;
          var fade = Math.sin(Math.PI * clamp(k, 0, 1));
          if (wished) {                                          // a wish: it flares warm gold, then fades
            var fk = m.flare / 1.6, glow = Math.max(0, 1 - fk);
            g.save();
            g.globalCompositeOperation = 'lighter';
            var halo = g.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, 10 + 26 * Math.min(1, fk * 3));
            halo.addColorStop(0, css(C.amber, 0.8 * glow));
            halo.addColorStop(1, css(C.amber, 0));
            g.fillStyle = halo;
            g.fillRect(hp.x - 40, hp.y - 40, 80, 80);
            var tr = g.createLinearGradient(tp.x, tp.y, hp.x, hp.y);
            tr.addColorStop(0, css(C.brass, 0));
            tr.addColorStop(1, css(C.amber, glow));
            g.beginPath();
            g.moveTo(tp.x, tp.y);
            g.lineTo(hp.x, hp.y);
            g.lineCap = 'round';
            g.lineWidth = 2.6;
            g.strokeStyle = tr;
            g.stroke();
            g.restore();
            continue;
          }
          g.save();
          g.lineCap = 'round';
          for (var pass = 0; pass < 2; pass++) {                // a soft glow, then the bright core
            var gr = g.createLinearGradient(tp.x, tp.y, hp.x, hp.y);
            gr.addColorStop(0, css(pass ? C.ivory : C.ice, 0));
            gr.addColorStop(1, css(pass ? C.ivory : C.ice, (pass ? 1 : 0.35) * fade));
            g.beginPath();
            g.moveTo(tp.x, tp.y);
            g.lineTo(hp.x, hp.y);
            g.lineWidth = pass ? 1.8 : 6;
            g.strokeStyle = gr;
            g.stroke();
          }
          g.beginPath();
          g.arc(hp.x, hp.y, 2.2, 0, Math.PI * 2);
          g.fillStyle = css(C.ivory, fade);
          g.fill();
          g.restore();
        }
      }

      function updateMeteors(dt) {
        for (var i = meteors.length - 1; i >= 0; i--) {
          var mm = meteors[i];
          mm.life += dt;
          if (mm.flare !== undefined) { mm.flare += dt; if (mm.flare > 1.6) meteors.splice(i, 1); }
          else if (mm.life > mm.dur) meteors.splice(i, 1);
        }
        // Only in clear, dark skies, and never when the visitor asked for less motion.
        if (calm || daylight > 0.3 || posterOpen) return;
        nextMeteor -= dt;
        if (nextMeteor > 0) return;
        spawnMeteor();
        var geminid = sky.time >= GEMINIDS_FROM && sky.time < GEMINIDS_TO;
        var peak = geminid ? Math.exp(-Math.pow((sky.time - GEMINIDS_PEAK) / (2.5 * 24 * HOUR), 2)) : 0;
        var mean = geminid ? 9 - 6 * peak : 22;          // seconds between meteors: busier near the 14 December peak
        nextMeteor = mean * (0.5 + Math.random());
      }

      /* ---------------------------------------------------------------- northern lights
       * Curtains hang in the observer's frame (azimuth and altitude), not among the stars: a sharp bright emerald
       * lower edge, slow folds and fine vertical rays, fading up through glacier cyan into night blue. The live sky
       * draws them on the GPU (world3d.js: ribbon meshes and a shader, added onto the sky behind the stars). The 2D
       * strips below are only for the poster (drawn once, so they may take their time and soften) and for machines
       * without WebGL (coarser, no blur). */
      var auroraCanvas = document.createElement('canvas');
      var auroraG = auroraCanvas.getContext('2d');
      var auroraSoft = document.createElement('canvas');      // the same layer, blurred (where canvas filters exist)
      var auroraSoftG = auroraSoft.getContext('2d');
      // At the Pole the curtains run right round the sky, stacked from low over the sea up to a corona around
      // Polaris; world3d.js decides with noise where each one is lit at any moment. ph seeds each curtain's noise.
      var CURTAINS_POLE = [
        { az0: 0, az1: 360, base: 11, amp: 4, height: 34, bright: 1, ph: 1.3 },
        { az0: 0, az1: 360, base: 24, amp: 6, height: 30, bright: 0.95, ph: 4.1 },
        { az0: 0, az1: 360, base: 40, amp: 7, height: 24, bright: 0.85, ph: 7.7 },
        { az0: 0, az1: 360, base: 57, amp: 3, height: 17, bright: 0.75, ph: 2.9 },
        { az0: 0, az1: 360, base: 70, amp: 1.8, height: 12, bright: 0.6, ph: 9.4 }
      ];

      function lowCurtains() {
        var c = sky.lat >= 0 ? 0 : 180;   // toward the nearer pole, low over the horizon
        return [
          { az0: c - 75, az1: c + 75, base: 6, amp: 3, height: 22, bright: 1, ph: 1 },
          { az0: c - 45, az1: c + 55, base: 13, amp: 4, height: 16, bright: 0.6, ph: 3 }
        ];
      }

      /* Strongest at the Pole, faint in the south; dimmed by daylight. */
      function auroraStrength(poster) {
        var latK = clamp((Math.abs(sky.lat) - 30) / 50, 0.15, 1);
        if (poster) return latK;
        return latK * (1 - daylight * 0.95);
      }

      function hz(az, alt, out) {
        var a = alt * D2R, z = az * D2R;
        out[0] = Math.cos(a) * Math.sin(z);
        out[1] = Math.cos(a) * Math.cos(z);
        out[2] = Math.sin(a);
        return out;
      }

      var hv = [0, 0, 0];
      function screenAt(az, alt) {
        var p = project(hz(az, alt, hv));
        // Shapes on the horizon and in the aurora only use points within about 78 degrees of where you look:
        // still off-screen at any zoom, but never so far to the side that a polygon gets flung across the sky.
        return { x: p.x, y: p.y, ok: p.z > 0.2 };
      }

      function drawAurora(strength, curtains, soft) {
        if (strength < 0.02) return;
        var sc = soft ? 2 : 3, step = soft ? 1 : 2.5, rayK = soft ? 2.3 : 0.9;
        var cw = Math.max(1, Math.ceil(W / sc)), ch = Math.max(1, Math.ceil(H / sc));
        if (auroraCanvas.width !== cw || auroraCanvas.height !== ch) {
          auroraCanvas.width = auroraSoft.width = cw;
          auroraCanvas.height = auroraSoft.height = ch;
        }
        var ag = auroraG;
        ag.setTransform(1, 0, 0, 1, 0, 0);
        ag.clearRect(0, 0, cw, ch);
        ag.setTransform(1 / sc, 0, 0, 1 / sc, 0, 0);
        ag.globalCompositeOperation = 'lighter';
        var tt = auroraT;
        for (var ci = 0; ci < curtains.length; ci++) {
          var c = curtains[ci];
          var prevB = null, prevT = null, prevI = 0;
          for (var az = c.az0; az <= c.az1 + 0.001; az += step) {
            var u = (az - c.az0) / (c.az1 - c.az0);
            var edge = clamp(Math.min(u, 1 - u) / 0.16, 0, 1);
            edge = edge * edge * (3 - 2 * edge);
            var wave = Math.sin(az * 0.07 + tt * 0.22 + c.ph) + 0.5 * Math.sin(az * 0.19 - tt * 0.37 + c.ph * 2);
            var bAlt = c.base + c.amp * wave;
            var fold = 0.5 + 0.5 * Math.sin(az * 0.85 + tt * 1.1 + c.ph * 3);
            fold = 0.4 + 0.6 * fold * fold;                       // slow folds: brighter sheets between darker ones
            // Fine rays: a few degrees apart, drifting slowly sideways, sharpened so most strips are dim between them.
            var ray = 0.5 + 0.5 * Math.sin(az * rayK + 1.7 * Math.sin(az * 0.31 + tt * 0.4 + c.ph) + tt * 0.15);
            ray = ray * ray * ray;
            var tAlt = Math.min(88, bAlt + c.height * (0.62 + 0.24 * Math.sin(az * 0.11 + tt * 0.29 + c.ph) + 0.3 * ray));
            var I = strength * c.bright * edge * fold * (0.45 + 0.75 * ray);
            var B = screenAt(az, bAlt), T = screenAt(az, tAlt);
            if (prevB && prevB.ok && B.ok && prevT.ok && T.ok && I + prevI > 0.01) {
              var minX = Math.min(prevB.x, B.x, prevT.x, T.x), maxX = Math.max(prevB.x, B.x, prevT.x, T.x);
              var minY = Math.min(prevB.y, B.y, prevT.y, T.y), maxY = Math.max(prevB.y, B.y, prevT.y, T.y);
              if (maxX > 0 && minX < W && maxY > 0 && minY < H) {
                var a = (I + prevI) / 2;
                // Run the gradient square to this strip's own hem (not straight up the screen), so the bright lower
                // edge follows a slanting curtain smoothly instead of breaking into steps from strip to strip.
                var mx = (prevB.x + B.x) / 2, my = (prevB.y + B.y) / 2;
                var tx = (prevT.x + T.x) / 2 - mx, ty = (prevT.y + T.y) / 2 - my;
                var ex = B.x - prevB.x, ey = B.y - prevB.y, el = Math.hypot(ex, ey);
                if (el > 0.5) {
                  var nx = -ey / el, ny = ex / el, d = tx * nx + ty * ny;
                  if (Math.abs(d) > 1) { tx = nx * d; ty = ny * d; }
                }
                var gr = ag.createLinearGradient(mx, my, mx + tx, my + ty);
                gr.addColorStop(0, css(C.aurora, 0));
                gr.addColorStop(0.035, css(C.aurora, 0.78 * a));     // the sharp bright lower hem
                gr.addColorStop(0.2, css(C.aurora, 0.4 * a));
                gr.addColorStop(0.5, css(C['aurora-cyan'], 0.19 * a));
                gr.addColorStop(0.8, css(C['aurora-deep'], 0.08 * a));
                gr.addColorStop(1, css(C['aurora-deep'], 0));
                ag.fillStyle = gr;
                ag.beginPath();
                ag.moveTo(prevB.x, prevB.y);
                ag.lineTo(B.x, B.y);
                ag.lineTo(T.x, T.y);
                ag.lineTo(prevT.x, prevT.y);
                ag.closePath();
                ag.fill();
              }
            }
            prevB = B; prevT = T; prevI = I;
          }
        }
        ag.globalCompositeOperation = 'source-over';
        var layer = auroraCanvas;
        if (soft) {                                              // the poster only: one blur, once
          auroraSoftG.setTransform(1, 0, 0, 1, 0, 0);
          auroraSoftG.clearRect(0, 0, cw, ch);
          auroraSoftG.filter = 'blur(1px)';
          auroraSoftG.drawImage(auroraCanvas, 0, 0);
          auroraSoftG.filter = 'none';
          layer = auroraSoft;
        }
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.drawImage(layer, 0, 0, W, H);
        g.restore();
      }

      /* ---------------------------------------------------------------- the 2D horizon (fallback without WebGL)
       * Laid out in degrees of azimuth and altitude and projected through the same camera as the sky. */

      /* The far edge of the sea ice: a low, gentle line (degrees above the horizon). */
      function lowRidge(az) {
        var r = az * D2R;
        return 0.18 + 0.1 * Math.sin(r * 3 + 0.4) + 0.06 * Math.sin(r * 7 + 1.3);
      }
      function cityRidge(az) {
        var r = az * D2R;
        return 1.4 + 0.8 * Math.sin(r * 2 + 1) + 0.4 * Math.sin(r * 9 + 0.2);
      }
      /* A band from a ridge line down to bottomAlt, filled, with an optional rim of light along its top. */
      function drawBand(topFn, bottomAlt, step, from, to, fill, rim, rimAlpha) {
        var runs = [], run = [];
        for (var az = from; az <= to + 0.001; az += step) {
          var top = screenAt(az, topFn(az)), bot = screenAt(az, typeof bottomAlt === 'function' ? bottomAlt(az) : bottomAlt);
          if (top.ok && bot.ok) run.push([top, bot]);
          else if (run.length) { runs.push(run); run = []; }
        }
        if (run.length) runs.push(run);
        for (var r = 0; r < runs.length; r++) {
          var pts = runs[r];
          if (pts.length < 2) continue;
          g.beginPath();
          g.moveTo(pts[0][0].x, pts[0][0].y);
          for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0].x, pts[i][0].y);
          for (var j = pts.length - 1; j >= 0; j--) g.lineTo(pts[j][1].x, pts[j][1].y);
          g.closePath();
          g.fillStyle = fill;
          g.fill();
          if (rim && rimAlpha > 0.01) {
            g.beginPath();
            g.moveTo(pts[0][0].x, pts[0][0].y);
            for (var k = 1; k < pts.length; k++) g.lineTo(pts[k][0].x, pts[k][0].y);
            g.lineWidth = 1;
            g.strokeStyle = css(rim, rimAlpha);
            g.stroke();
          }
        }
      }

      function drawWorld(strength, dayK) {
        if (yAtAlt(10) > H + 10) return;               // the horizon and everything on it is below the view
        var pole = sky.lat > 80;
        var dayMix = function (col, k) { return dayK > 0.01 ? mix(col, C.day, dayK * (k || 0.45)) : col; };
        // The ground: snow, faintly lit by the aurora near the horizon, darkening toward your feet.
        var near = dayMix(mix(pole ? C.snow : C['snow-far'], C.aurora, (pole ? 0.06 : 0.02) * strength));
        var hy = Math.max(-10, horizonY);
        if (hy < H + 10) {
          var gr = g.createLinearGradient(0, horizonY, 0, Math.max(horizonY + 1, yAtAlt(-35)));
          gr.addColorStop(0, css(near, 1));
          gr.addColorStop(0.55, css(mix(near, C.ground, 0.3), 1));
          gr.addColorStop(1, css(dayMix(mix(near, C.ground, 0.55)), 1));
          g.fillStyle = gr;
          g.fillRect(-10, hy, W + 20, H + 10 - hy);
        }
        if (!pole) {
          drawBand(cityRidge, -1, 1, 0, 360, css(dayMix(mix(C['snow-far'], C.ground, 0.5)), 1), C.muted, 0.08);
          return;
        }
        drawBand(lowRidge, -0.6, 1, 0, 360, css(dayMix(C['snow-far']), 1), C.aurora, 0.12 * strength + 0.03);
      }

      /* ---------------------------------------------------------------- the 3D world (world3d.js + Blender assets) */
      var world3d = null;
      var worldIn = 0;                   // 0..1: the 3D world fades in over the 2D horizon when it is ready
      function startWorld3d() {
        if (world3d || assets3d < 2 || !alive || !window.THREE) return;
        world3d = window.POLAR_OBSERVATORY_WORLD3D.create(window.THREE, {
          colours: C,
          font: FONT_DISPLAY,
          layout: { openAz: AZ_OPEN }
        });
      }
      ctx.cleanup(function () { if (world3d) world3d.dispose(); world3d = null; });

      function world3dOk(part) { return !!(world3d && world3d[part] && !world3d.failed); }
      function state3d(strength, curtains) {
        return {
          r: cam.r, u: cam.u, f: cam.f, S: cam.S, W: W, H: H, insetB: insetB, dpr: dpr, quality: quality3d, t: auroraT,
          aurora: strength, curtains: curtains, moonDir: moonVec, moonLit: phase ? phase.lit : 0,
          calm: calm, eve: isEve()
        };
      }

      /* The GPU aurora, added onto the sky (behind the grid, constellations and stars). */
      function drawAurora3d(strength, curtains) {
        if (strength < 0.02) return;
        var frame = world3d.renderAurora(state3d(strength, curtains));
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.drawImage(frame, 0, 0, W, H);
        g.restore();
      }

      function drawWorld3d(strength, curtains, alpha) {
        // Looking up, the ground is out of view: skip the GPU work, unless the snowy owl is crossing the sky.
        if (yAtAlt(12) > H + 10 && (calm || !world3d.skyBusy(auroraT, isEve()))) return;
        g.save();
        g.globalAlpha = alpha;
        g.drawImage(world3d.render(state3d(strength, curtains)), 0, 0, W, H);
        g.restore();
        // A soft band of haze where the ice meets the sky, so the horizon melts away as it does in the Arctic.
        var band = Math.max(18, cam.S * Math.tan(1.6 * D2R));
        var hz = g.createLinearGradient(0, horizonY - band, 0, horizonY + band * 1.4);
        var veil = mix(C['sky-horizon'], C.moonlight, 0.22);
        hz.addColorStop(0, css(veil, 0));
        hz.addColorStop(0.45, css(veil, 0.55));
        hz.addColorStop(1, css(veil, 0));
        g.fillStyle = hz;
        g.fillRect(0, horizonY - band, W, band * 2.4);
      }

      /* The sky itself. Shared by the screen and the poster (the poster asks for a clear sky). */
      function drawSky(poster) {
        updateCamera();
        sky.lst = wrap360(gmst(julian(sky.time)) + sky.lon);
        drawBackground(poster ? 0 : daylight);
        var aur = auroraStrength(poster);
        var curtains = sky.lat > 80 ? CURTAINS_POLE : lowCurtains();
        if (!poster && world3dOk('auroraReady')) drawAurora3d(aur, curtains);
        else drawAurora(aur, curtains, poster);
        var pole = horizon(0, sky.lat >= 0 ? Math.PI / 2 : -Math.PI / 2, sky.lst, sky.lat, [0, 0, 0]);
        var poleDist = Math.acos(clamp(pole[0] * cam.f[0] + pole[1] * cam.f[1] + pole[2] * cam.f[2], -1, 1)) * R2D;
        if (poster) {
          // Outdoors there is no grid or ring in the sky (the Optical chart overlay adds them). The poster is a chart.
          drawGrid(C.grid, 0.32);
          drawHourRing(poleDist, C.brass, 1);
        }
        var focus = poster ? -1 : focusFigure();
        if (cat) {
          projectStars();
          drawFigures(focus, 'brass', 1);
          if (!poster && trailsOn) {
            advanceTrails();
            renderTrails();
            g.save();
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.globalAlpha = 1 - daylight;
            g.drawImage(trailCanvas, 0, 0);
            g.restore();
          }
          drawStars(poster ? 0 : daylight);
        }
        drawSun();
        drawMoon();
        if (!poster) drawMeteors();
        if (!poster && world3dOk('ready') && sky.lat > 80) {
          if (worldIn < 1) drawWorld(aur, daylight);
          drawWorld3d(aur, curtains, worldIn);
        } else drawWorld(aur, poster ? 0 : daylight);
        if (poster) return;
        if (chartMix > 0.01) {
          drawGrid(C.ice, 0.3 * chartMix);
          drawHourRing(poleDist, C.ice, chartMix);
          if (cat) drawFigures(focus, 'chart', chartMix);
        }
        if (cat) {
          if (picked && picked.kind === 'star' && visible(picked.i)) drawMarker(picked.i, true);
          if (hover && hover.kind === 'star' && (!picked || picked.i !== hover.i || picked.kind !== 'star')) drawMarker(hover.i, false);
        }
      }

      function draw() {
        if (!W || !H) return;
        g = screenG;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        phase = moonPhase(julian(sky.time));
        horizon(phase.sun.ra, phase.sun.dec, wrap360(gmst(julian(sky.time)) + sky.lon), sky.lat, sunVec);
        daylight = clamp((Math.asin(clamp(sunVec[2], -1, 1)) * R2D + 12) / 16, 0, 1);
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
        var bottomReserve = insetB + 4;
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

      /* Wish on a shooting star: a click on or close to a passing meteor makes it flare gold. */
      function wishAt(x, y) {
        for (var i = 0; i < meteors.length; i++) {
          var m = meteors[i];
          if (m.flare !== undefined) continue;
          var k = m.life / m.dur, head = m.a0 + (m.a1 - m.a0) * k;
          var hp = meteorPoint(m, head), tp = meteorPoint(m, Math.max(m.a0, head - 11 * D2R));
          if (!hp || !tp || segDist(x, y, tp.x, tp.y, hp.x, hp.y) > (touch ? 40 : 28)) continue;
          m.flare = 0;
          m.kf = k;
          ctx.events.emit('desk:notify', { title: 'Make a wish.', body: 'A shooting star over ' + sky.place });
          chime(1.2);
          return true;
        }
        return false;
      }

      /* The polar bears in their Santa hats: a click on a mother and she stops, looks at you and nods. */
      function bearAt(x, y) {
        if (!world3dOk('ready') || sky.lat <= 80) return false;
        var hit = world3d.pick(x / W * 2 - 1, 1 - y / H * 2);
        if (!hit) return false;
        world3d.pokeBear(hit);
        chime(0.6);
        return true;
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
        var keepInset = insetB;
        g = pg; W = L; H = L; insetB = 0;
        pg.setTransform(kScale, 0, 0, kScale, cx - R, cy - R);
        try { drawSky(true); } finally { g = screenG; W = keepW; H = keepH; insetB = keepInset; }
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
        pg.fillText(title || titleInput.placeholder, cx, 1810, PW - 260);
        pg.fillStyle = css(C.brass, 1);
        pg.font = '38px ' + FONT_MONO;
        pg.fillText(sky.place + ', ' + formatCoords(sky.lat, sky.lon), cx, 1910, PW - 260);
        pg.fillStyle = css(C.muted, 1);
        pg.fillText(formatDate(sky.time, sky.utc), cx, 1972, PW - 260);
        pg.font = 'italic 40px ' + FONT_DISPLAY;
        pg.fillText(phase.name + ', ' + Math.round(phase.lit * 100) + '% lit', cx, 2050, PW - 260);
        pg.font = '22px ' + FONT_DISPLAY;
        pg.fillStyle = css(C.muted, 0.8);
        pg.fillText('Stars: johanley/star-catalog (CC0). Constellation lines: d3-celestial, © Olaf Frohn (BSD-3-Clause).', cx, 2265, PW - 260);
        return pc;
      }

      function fileName() {
        var d = new Date(sky.time + sky.utc * HOUR);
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
        wasPlaying = sky.playing;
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
        // A brief "Saved" on the button itself: the 3D desk has no toasts yet, so the sheet confirms it too.
        saveBtn.textContent = 'Saved';
        saveBtn.classList.add('is-saved');
        ctx.timeout(function () {
          saveBtn.classList.remove('is-saved');
          saveBtn.textContent = 'Save again';
        }, 1800);
        cancelBtn.textContent = 'Done';
        chime(0.8);
        ctx.events.emit('desk:notify', { title: 'Poster saved', body: sky.place + ', ' + formatDate(sky.time, sky.utc) });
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

      /* ---------------------------------------------------------------- sound (off until asked for)
       * Everything is synthesised on the desk's shared mixer (ctx.audio: core owns the one AudioContext; an app
       * never makes its own): soft polar wind from filtered noise, slow faint waves, and a
       * glass chime when you pick a star, make a wish or greet the bear. Off by default and on every open; it is
       * only touched once you press the button. Every source is stopped and disconnected in ctx.cleanup. */
      var sound = null, fading = [], soundOn = false;
      function noiseBuffer(ac, seconds, deep) {
        var n = Math.floor(ac.sampleRate * seconds), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0), last = 0;
        for (var i = 0; i < n; i++) {
          var white = Math.random() * 2 - 1;
          last = deep ? (last + 0.02 * white) / 1.02 : last * 0.9 + white * 0.1;
          d[i] = last * (deep ? 3.2 : 1.8);
        }
        return buf;
      }
      function startSound() {
        var ac = ctx.audio.context, out = ctx.audio.output, all = [], sources = [];
        if (ac.state === 'suspended' && ac.resume) ac.resume().catch(function () {});
        function node(n) { all.push(n); return n; }
        function src(n) { sources.push(n); return node(n); }
        var master = node(ac.createGain());
        master.gain.value = 0;
        master.connect(out);
        // Wind: soft noise through a wandering band-pass filter, its loudness breathing slowly.
        var wind = src(ac.createBufferSource());
        wind.buffer = noiseBuffer(ac, 6, false);
        wind.loop = true;
        var wf = node(ac.createBiquadFilter());
        wf.type = 'bandpass'; wf.Q.value = 0.8; wf.frequency.value = 420;
        var wg = node(ac.createGain());
        wg.gain.value = 0.1;
        var sweep = src(ac.createOscillator()), sweepDepth = node(ac.createGain());
        sweep.frequency.value = 0.07; sweepDepth.gain.value = 160;
        sweep.connect(sweepDepth); sweepDepth.connect(wf.frequency);
        var gust = src(ac.createOscillator()), gustDepth = node(ac.createGain());
        gust.frequency.value = 0.045; gustDepth.gain.value = 0.05;
        gust.connect(gustDepth); gustDepth.connect(wg.gain);
        wind.connect(wf); wf.connect(wg); wg.connect(master);
        // Waves: deep noise, low-passed, washing in and out every nine seconds or so.
        var sea = src(ac.createBufferSource());
        sea.buffer = noiseBuffer(ac, 7, true);
        sea.loop = true;
        var vf = node(ac.createBiquadFilter());
        vf.type = 'lowpass'; vf.frequency.value = 520;
        var vg = node(ac.createGain());
        vg.gain.value = 0.05;
        var swell = src(ac.createOscillator()), swellDepth = node(ac.createGain());
        swell.frequency.value = 0.11; swellDepth.gain.value = 0.045;
        swell.connect(swellDepth); swellDepth.connect(vg.gain);
        sea.connect(vf); vf.connect(vg); vg.connect(master);
        sources.forEach(function (n) { n.start(); });
        sound = { ac: ac, master: master, all: all, sources: sources };
        master.gain.setTargetAtTime(0.9, ac.currentTime, 0.4);
      }
      function silence(s) {
        s.sources.forEach(function (n) { try { n.stop(); } catch (err) { /* already stopped */ } });
        s.all.forEach(function (n) { try { n.disconnect(); } catch (err) { /* already gone */ } });
      }
      function stopSound(fade) {
        if (!sound) return;
        var s = sound;
        sound = null;
        if (!fade) { silence(s); return; }
        fading.push(s);
        s.master.gain.setTargetAtTime(0, s.ac.currentTime, 0.12);
        ctx.timeout(function () { silence(s); fading.splice(fading.indexOf(s), 1); }, 700);
      }
      ctx.cleanup(function () { stopSound(false); fading.forEach(silence); fading = []; });
      function chime(level) {                                    // a small glass bell: three bright partials
        if (!sound) return;
        var ac = sound.ac, t0 = ac.currentTime, f = [1318.5, 1568, 1760, 2093][Math.floor(Math.random() * 4)];
        [[1, 0.09], [2.76, 0.035], [5.4, 0.014]].forEach(function (pp) {
          var o = ac.createOscillator(), gg = ac.createGain();
          o.frequency.value = f * pp[0];
          gg.gain.setValueAtTime(0, t0);
          gg.gain.linearRampToValueAtTime(pp[1] * level, t0 + 0.008);
          gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
          o.connect(gg);
          gg.connect(sound.master);
          sound.all.push(o, gg);
          o.start(t0);
          o.stop(t0 + 2.5);
        });
      }
      function setSound(on) {
        soundOn = on;
        soundBtn.setAttribute('aria-pressed', String(on));
        soundBtn.innerHTML = on ? ICON_SOUND_ON : ICON_SOUND_OFF;
        soundBtn.title = on ? 'Sound: on' : 'Sound: off';
        if (on) startSound(); else stopSound(true);
      }
      ctx.on(soundBtn, 'click', function () { setSound(!soundOn); firstTouch(); });
      ctx.on(cancelBtn, 'click', closePoster);
      ctx.on(saveBtn, 'click', savePoster);
      ctx.on(titleInput, 'keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); savePoster(); } });

      /* ---------------------------------------------------------------- pointer controls */
      function firstTouch() {
        if (interacted) return;
        interacted = true;
        hintEl.classList.add('is-gone');
      }

      var goAlt = null;   // a glide to this altitude (90: Polaris overhead, ALT_OPEN: the ice), or null
      var pointers = {};
      var drag = null;   // { id, x, y, startX, startY, t, moved }
      var pinch = null;  // { d, fov }

      ctx.on(lookBtn, 'click', function () {
        goAlt = view.alt > 45 ? ALT_OPEN : 90;
        view.vAz = 0; view.vAlt = 0;
        firstTouch();
      });
      /* The button offers the other view: the horizon while you face the sky, Polaris while you face the ice. */
      var lookDown = false;              // you open looking out, so the button first offers Polaris overhead
      function markLook() {
        var down = view.alt > 45;
        if (down === lookDown) return;
        lookDown = down;
        var label = down ? 'Look down to the horizon' : 'Look straight up';
        lookBtn.innerHTML = down ? ICON_HORIZON : ICON_ZENITH;
        lookBtn.setAttribute('aria-label', label);
        lookBtn.title = label;
      }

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
          goAlt = null;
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
            view.alt = clamp(view.alt + dAlt, ALT_MIN, 90);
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
            var rect = canvas.getBoundingClientRect(), cx = e.clientX - rect.left, cy = e.clientY - rect.top;
            if (wishAt(cx, cy) || bearAt(cx, cy)) picked = null;
            else {
              picked = pick(cx, cy);
              if (picked) chime(1);
            }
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
        // First person: a sideways drag always turns you round where you stand.
        return -dx * degPerPx();
      }

      // Escape while the poster sheet is open closes only the sheet. Capture phase on window, so it runs before the
      // classic desk's listener (document, bubble); the 3D desk decides after the key's dispatch and sees
      // preventDefault. With no sheet open Escape is left alone, and core puts the App down.
      ctx.on(window, 'keydown', function (e) {
        if (e.key !== 'Escape' || e.isComposing || !posterOpen) return;
        e.preventDefault();
        closePoster();
      }, true);

      // Keyboard (only while the observatory has focus, never while typing). Escape is core's, apart from the above.
      ctx.on(root, 'keydown', function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey || posterOpen) return;
        var tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        var step = view.fov * 0.04;
        var used = true;
        switch (e.key) {
          case 'ArrowLeft': view.az = wrap360(view.az - step); break;
          case 'ArrowRight': view.az = wrap360(view.az + step); break;
          case 'ArrowUp': view.alt = clamp(view.alt + step, ALT_MIN, 90); break;
          case 'ArrowDown': view.alt = clamp(view.alt - step, ALT_MIN, 90); break;
          case '+': case '=': view.fovTarget = clamp(view.fovTarget / 1.15, FOV_MIN, FOV_MAX); break;
          case '-': case '_': view.fovTarget = clamp(view.fovTarget * 1.15, FOV_MIN, FOV_MAX); break;
          case 'o': case 'O': setChart(!chartOn); break;
          case 't': case 'T': setTrails(!trailsOn); break;
          case ' ': if (e.target === root) setPlaying(!sky.playing); else used = false; break;
          default: used = false;
        }
        if (used) { e.preventDefault(); goAlt = null; firstTouch(); }
      });

      /* ---------------------------------------------------------------- loop */
      /* Adaptive 3D resolution: if frames run slow (an old laptop, a busy GPU), the 3D layers render with fewer
       * pixels until 60 fps holds again, then step back up when there is room. The sky's own canvas is unchanged. */
      var quality3d = 1, frameAvg = 1 / 60, qualityAt = 0;
      function adaptQuality(dt) {
        if (!world3d || !world3d.ready || dt <= 0 || dt > 0.1) return;
        frameAvg += (dt - frameAvg) * 0.05;
        if (t - qualityAt < 1.5) return;
        if (frameAvg > 1 / 52 && quality3d > 0.55) { quality3d = Math.max(0.55, quality3d - 0.15); qualityAt = t; }
        else if (frameAvg < 1 / 58.5 && quality3d < 1 && t - qualityAt > 6) { quality3d = Math.min(1, quality3d + 0.1); qualityAt = t; }
      }

      ctx.frame(function (dt) {
        dt = Math.min(dt, 0.05);
        t += dt;
        adaptQuality(dt);
        if (!calm) auroraT += dt;
        if (!world3d) startWorld3d();
        if (world3d && !world3d.ready && !world3d.failed) {
          // Build the 3D world in a few big slices right at open (about 40 ms a frame for the first moments, so it
          // is all there within a handful of frames), then in small ones if anything is left.
          var b0 = performance.now(), opening = Date.now() - startedAt < 2500;
          do { world3d.step(); } while (!world3d.ready && !world3d.failed && performance.now() - b0 < (opening ? 40 : 10));
          // Without a GPU (software WebGL) the 3D layers start at half resolution.
          if (world3d.software && quality3d === 1) quality3d = 0.5;
          // Ready at once: show it at once. Ready later: fade it in over the 2D horizon.
          if (world3d.ready) worldIn = calm || Date.now() - startedAt < 1500 ? 1 : 0;
        }
        syncLoading(false);
        if (worldIn < 1) worldIn = Math.min(1, worldIn + dt / 0.5);
        if (scrubTarget !== null) {
          // Ease toward the scrubber so dragging it feels smooth rather than steppy.
          sky.time += (scrubTarget - sky.time) * (1 - Math.exp(-dt * 14));
          if (Math.abs(scrubTarget - sky.time) < 20000) { sky.time = scrubTarget; scrubTarget = null; }
        } else if (sky.playing) {
          sky.time += dt * 1000 * TIME_LAPSE;
          if (sky.time >= night + 24 * HOUR) sky.time -= 24 * HOUR;   // loop the same night
        }
        if (!calm) {
          chartMix += ((chartOn ? 1 : 0) - chartMix) * (1 - Math.exp(-dt * 10));
        }
        if (!drag && !pinch) {
          if (Math.abs(view.vAz) > 0.01 || Math.abs(view.vAlt) > 0.01) {
            view.az = wrap360(view.az + view.vAz * dt);
            view.alt = clamp(view.alt + view.vAlt * dt, ALT_MIN, 90);
            if (view.alt === 90 || view.alt === ALT_MIN) view.vAlt = 0;
            var decay = Math.exp(-dt * 3.2);
            view.vAz *= decay; view.vAlt *= decay;
          }
          if (goAlt !== null) {
            var k2 = calm ? 1 : 1 - Math.exp(-dt * 5);    // reduced motion: cut straight to the view
            view.alt += (goAlt - view.alt) * k2;
            view.fovTarget += (FOV_START - view.fovTarget) * k2;
            if (Math.abs(goAlt - view.alt) < 0.05) { view.alt = goAlt; goAlt = null; }
          }
        }
        if (move) {
          move.t += dt;
          var mk = move.dur ? easeInOut(clamp(move.t / move.dur, 0, 1)) : 1;
          sky.lat = move.lat0 + (move.lat1 - move.lat0) * mk;
          sky.lon = wrap360(move.lon0 + (move.lon1 - move.lon0) * mk + 180) - 180;
          coordsEl.textContent = formatCoords(sky.lat, sky.lon);
          if (mk >= 1) { move = null; showPlace(); clearTrails(); }
        }
        view.fov += (view.fovTarget - view.fov) * (1 - Math.exp(-dt * 12));
        markLook();
        if (!interacted && Date.now() - startedAt > 9000) { interacted = true; hintEl.classList.add('is-gone'); }
        draw();
        updateMeteors(dt);
      });

      whereSelect.value = sky.location;
      showPlace();
      phase = moonPhase(julian(sky.time));
      syncTimeUi();
    }
  });
})();
