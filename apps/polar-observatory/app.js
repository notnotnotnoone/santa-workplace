/*
 * apps/polar-observatory/app.js: Polar Observatory (issue #2), build step 1.
 *
 * Pick up the telescope and you are at the North Pole, looking straight up: Polaris overhead and the whole
 * December 2026 sky wheeling around it. Drag to look around (with inertia), scroll or pinch to zoom, hover or
 * click a star or constellation to read about it.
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

  var LATITUDE = 90;            // the North Pole
  var LONGITUDE = 0;
  var TIME_LAPSE = 360;         // idle wheeling: one turn of the sky in about four minutes
  var FOV_MIN = 25;
  var FOV_MAX = 105;
  var FOV_START = 96;
  var CORNER = { w: 80, h: 64 }; // core's put-down control lives here
  var FALLBACK_TIME = Date.UTC(2026, 11, 24, 22, 0, 0); // Christmas Eve, if opened outside December 2026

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

  /* ------------------------------------------------------------------ colour helpers (values come from tokens) */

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

  /* ------------------------------------------------------------------ the app */

  var ICON_PAUSE = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M4.5 2.5v9M9.5 2.5v9"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5l7 4.5-7 4.5z"/></svg>';
  var ICON_ZENITH = '<svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M7 1v2.5M7 10.5V13M1 7h2.5M10.5 7H13"/></svg>';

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
          '<p class="po-place">North Pole <span class="po-num">90° N</span></p>' +
          '<p class="po-time"></p>' +
          '<div class="po-controls">' +
            '<button type="button" class="po-btn po-zenith" aria-label="Look straight up" hidden>' + ICON_ZENITH + '</button>' +
            '<button type="button" class="po-btn po-spin"></button>' +
          '</div>' +
        '</div>' +
        '<div class="po-moon"><canvas width="72" height="72" aria-hidden="true"></canvas><div><p class="po-moon-name"></p><p class="po-sub po-moon-sub"></p></div></div>' +
        '<p class="po-hint"></p>' +
        '<div class="po-readout" aria-live="polite"></div>' +
        '<p class="po-error" hidden>The star catalogue is missing, so the sky is empty. Put catalog.js back in apps/polar-observatory/ and open the observatory again.</p>';

      var canvas = root.querySelector('.po-sky');
      var g = canvas.getContext('2d');
      var timeEl = root.querySelector('.po-time');
      var spinBtn = root.querySelector('.po-spin');
      var zenithBtn = root.querySelector('.po-zenith');
      var moonCanvas = root.querySelector('.po-moon canvas');
      var moonNameEl = root.querySelector('.po-moon-name');
      var moonSubEl = root.querySelector('.po-moon-sub');
      var hintEl = root.querySelector('.po-hint');
      var readout = root.querySelector('.po-readout');
      var errorEl = root.querySelector('.po-error');

      hintEl.textContent = touch
        ? 'Drag to look around, pinch to zoom, tap a star.'
        : 'Drag to look around, scroll to zoom, click a star.';

      /* Palette, read once from the .app-polar-observatory rule. */
      var C = {};
      ['sky', 'sky-horizon', 'ground', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice', 'amber']
        .forEach(function (n) { C[n] = parseColour(ctx.token('--obs-' + n)); });
      var FONT_DISPLAY = ctx.token('--font-display') || 'serif';
      var FONT_MONO = ctx.token('--font-mono') || 'monospace';

      /* ---------------------------------------------------------------- view state */
      var W = 0;
      var H = 0;
      var dpr = 1;
      var view = { az: 180, alt: 90, fov: FOV_START, fovTarget: FOV_START, vAz: 0, vAlt: 0 };
      var spinning = !calm;
      var spinOffset = 0;                // ms of sky time added by the time-lapse
      var baseTime = Date.now();
      var inDecember = function (t) { return t >= Date.UTC(2026, 11, 1) && t < Date.UTC(2027, 0, 1); };
      if (!inDecember(baseTime)) baseTime = FALLBACK_TIME;
      var startedAt = Date.now();
      var interacted = false;
      var hover = null;                  // { kind: 'star'|'figure', i }
      var picked = null;
      var lst = 0;
      var phase = null;
      var moonVec = [0, 0, 0];
      var moonScreen = { x: 0, y: 0, r: 0, visible: false };

      /* ---------------------------------------------------------------- star sprites (by B-V colour) */
      var SPRITES = 9;
      var SPR = 64;
      var sprites = [];
      for (var k = 0; k < SPRITES; k++) {
        var t = k / (SPRITES - 1);
        var col = t < 0.35 ? mix(C.ice, C.ivory, t / 0.35) : mix(C.ivory, C.amber, (t - 0.35) / 0.65);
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

      /* ---------------------------------------------------------------- time */
      function skyTime() { return baseTime + (Date.now() - startedAt) + spinOffset; }

      var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
        'October', 'November', 'December'];
      function pad(n) { return n < 10 ? '0' + n : '' + n; }
      var lastTimeText = '';
      function showTime(ms) {
        var d = new Date(ms);
        var text = d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' +
          pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' UTC';
        if (text !== lastTimeText) { timeEl.textContent = text; lastTimeText = text; }
      }

      function refreshMoon() {
        phase = moonPhase(julian(baseTime + (Date.now() - startedAt)));
        var alt = phase.moon.dec * R2D; // at the pole, altitude equals declination
        moonNameEl.textContent = phase.name + ', ' + Math.round(phase.lit * 100) + '% lit';
        moonSubEl.textContent = alt > 0.5
          ? Math.round(alt) + '° above the horizon'
          : 'Below the horizon tonight';
        drawMoonIcon();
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
        m.clearRect(0, 0, 72, 72);
        drawMoonDisc(m, 36, 36, 30, phase.lit, phase.waxing ? 0 : Math.PI);
      }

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

      function drawBackground() {
        // The horizon is a circle in this projection; the ground is everything outside it.
        var pts = [0, 120, 240].map(function (az) {
          var p = project([Math.sin(az * D2R), Math.cos(az * D2R), 0]);
          return { x: p.x, y: p.y };
        });
        var hc = circleThrough(pts[0], pts[1], pts[2]);
        var zen = project([0, 0, 1]);
        if (hc && [[0, 0], [W, 0], [0, H], [W, H]].every(function (c) {
          return Math.hypot(c[0] - hc.x, c[1] - hc.y) < hc.r * 0.72;
        })) {
          g.fillStyle = css(C.sky, 1);            // horizon far off-screen: the sky is one even colour here
          g.fillRect(0, 0, W, H);
          return hc;
        }
        g.fillStyle = css(C.ground, 1);
        g.fillRect(0, 0, W, H);
        if (!hc) return null;
        var grad = g.createRadialGradient(zen.x, zen.y, 0, hc.x, hc.y, hc.r);
        grad.addColorStop(0, css(C.sky, 1));
        grad.addColorStop(0.72, css(C.sky, 1));
        grad.addColorStop(1, css(C['sky-horizon'], 1));
        g.beginPath();
        g.arc(hc.x, hc.y, hc.r, 0, Math.PI * 2);
        g.fillStyle = grad;
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = css(C.brass, 0.28);
        g.stroke();
        return hc;
      }

      function drawGrid() {
        g.beginPath();
        var decs = [80, 70, 60, 50, 40, 30, 20, 10, 0, -10, -20, -30];
        decs.forEach(function (dec) {
          strokeCurve(function (i) { return projectRaDec(i * 4 * D2R, dec * D2R); }, 90);
        });
        for (var h = 0; h < 24; h++) {
          strokeCurve(function (i) { return projectRaDec(h * 15 * D2R, (-30 + i * 3) * D2R); }, 39);
        }
        g.lineWidth = 0.75;
        g.strokeStyle = css(C.grid, 0.32);
        g.stroke();
      }

      function drawHourRing(poleDist) {
        // An engraved hour circle around the celestial pole, as on a polar telescope's finder.
        var alpha = clamp(1 - (poleDist - 12) / 14, 0, 1);
        if (alpha <= 0) return;
        var pole = projectRaDec(0, Math.PI / 2);
        var cx = pole.x, cy = pole.y;
        var R = Math.min(W, H) * 0.44;
        g.save();
        g.globalAlpha = alpha;
        g.lineWidth = 1;
        g.strokeStyle = css(C.brass, 0.5);
        g.beginPath();
        g.arc(cx, cy, R, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(cx, cy, R - 14, 0, Math.PI * 2);
        g.strokeStyle = css(C.brass, 0.22);
        g.stroke();
        g.font = '10px ' + FONT_MONO;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.beginPath();
        for (var m = 0; m < 144; m++) {
          var p = projectRaDec((m / 6) * 15 * D2R, 85 * D2R);
          var ang = Math.atan2(p.y - cy, p.x - cx);
          var major = m % 6 === 0;
          var len = major ? 10 : (m % 3 === 0 ? 6 : 3.5);
          var c = Math.cos(ang), s = Math.sin(ang);
          g.moveTo(cx + c * R, cy + s * R);
          g.lineTo(cx + c * (R - len), cy + s * (R - len));
          if (major && (m / 6) % 2 === 0) {
            g.fillStyle = css(C.brass, 0.75);
            g.fillText((m / 6) + 'h', cx + c * (R + 13), cy + s * (R + 13));
          }
        }
        g.strokeStyle = css(C.brass, 0.6);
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

      function drawFigures(focus) {
        var gap = 5;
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
          g.lineWidth = lit ? 1.5 : 1;
          g.strokeStyle = lit ? css(C.brass, 0.95) : css(C.brass, 0.3);
          g.stroke();
          for (var m = 0; m < fig.members.length; m++) {
            var i = fig.members[m];
            if (visible(i)) { sx += px[i]; sy += py[i]; n++; }
          }
          fig.lv = n >= 2;
          if (fig.lv) { fig.lx = sx / n; fig.ly = sy / n; }
        }
        if (view.fov > 30) {
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          for (var q = 0; q < figures.length; q++) {
            var fg = figures[q];
            if (!fg.lv) continue;
            var on = focus === q;
            g.font = 'italic ' + (on ? 16 : 13) + 'px ' + FONT_DISPLAY;
            g.fillStyle = on ? css(C.ivory, 0.95) : css(C.muted, 0.5);
            g.fillText(fg.name, fg.lx, fg.ly + 18);
          }
        }
      }

      function drawStars() {
        for (var i = N - 1; i >= 0; i--) {
          if (!visible(i)) continue;
          var r = radA[i];
          var low = clamp(pAlt[i] / 0.12, 0.25, 1);       // dimmer near the horizon
          var size = r * 7;
          g.globalAlpha = clamp((5 - magA[i]) / 3, 0.35, 1) * low;
          g.drawImage(sprites[sprIdx[i]], px[i] - size / 2, py[i] - size / 2, size, size);
        }
        g.globalAlpha = 1;
      }

      function drawMoon() {
        if (!phase) return;
        horizon(phase.moon.ra, phase.moon.dec, lst, moonVec);
        moonScreen.visible = moonVec[2] > -0.005;
        if (!moonScreen.visible) return;
        var p = project(moonVec);
        if (p.z < -0.2) { moonScreen.visible = false; return; }
        var x = p.x, y = p.y;
        // Lit side points along the great circle toward the Sun.
        var su = phase.sun;
        var t = 0.02;
        var cosC = Math.sin(su.dec) * Math.sin(phase.moon.dec) + Math.cos(su.dec) * Math.cos(phase.moon.dec) * Math.cos(su.ra - phase.moon.ra);
        var cc = Math.acos(clamp(cosC, -1, 1));
        var a = Math.sin((1 - t) * cc) / Math.sin(cc || 1e-6), b = Math.sin(t * cc) / Math.sin(cc || 1e-6);
        var mv = [Math.cos(phase.moon.dec) * Math.cos(phase.moon.ra), Math.cos(phase.moon.dec) * Math.sin(phase.moon.ra), Math.sin(phase.moon.dec)];
        var sv = [Math.cos(su.dec) * Math.cos(su.ra), Math.cos(su.dec) * Math.sin(su.ra), Math.sin(su.dec)];
        var w = [a * mv[0] + b * sv[0], a * mv[1] + b * sv[1], a * mv[2] + b * sv[2]];
        var q = projectRaDec(Math.atan2(w[1], w[0]), Math.asin(clamp(w[2], -1, 1)));
        var angle = Math.atan2(q.y - y, q.x - x);
        var r = Math.max(9, 0.26 * D2R * cam.S * 2);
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
        moonScreen.x = x; moonScreen.y = y; moonScreen.r = r;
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

      function draw() {
        if (!W || !H) return;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        updateCamera();
        lst = wrap360(gmst(julian(skyTime())) + LONGITUDE);
        drawBackground();
        drawGrid();
        var pole = horizon(0, Math.PI / 2, lst, [0, 0, 0]);
        var poleDist = Math.acos(clamp(pole[0] * cam.f[0] + pole[1] * cam.f[1] + pole[2] * cam.f[2], -1, 1)) * R2D;
        drawHourRing(poleDist);
        if (cat) {
          projectStars();
          drawFigures(focusFigure());
          drawStars();
        }
        drawMoon();
        if (cat) {
          if (picked && picked.kind === 'star' && visible(picked.i)) drawMarker(picked.i, true);
          if (hover && hover.kind === 'star' && (!picked || picked.i !== hover.i || picked.kind !== 'star')) drawMarker(hover.i, false);
        }
        drawReticle();
        placeReadout();
      }

      /* ---------------------------------------------------------------- readout */
      var readoutKey = '';
      function starInfo(i) {
        var s = cat.stars[i];
        var name = s[5] || s[6];
        var con = CONSTELLATION_NAMES[s[7]] || s[7];
        var alt = Math.asin(clamp(pAlt[i], -1, 1)) * R2D;
        var rows = [
          ['Distance', s[4] ? s[4].toLocaleString('en-US') + ' light-years' : 'not measured'],
          ['Magnitude', (s[2] > 0 ? '+' : '') + s[2].toFixed(2)],
          ['Above the horizon', Math.round(alt) + '°']
        ];
        return {
          title: name,
          sub: (s[5] ? s[6] + ' in ' : 'In ') + con,
          rows: rows,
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

      function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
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
        if (!picked || !cat) { if (readout.classList.contains('is-open')) readout.classList.remove('is-open'); return; }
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
        var right = a.x + a.r + 16 + w < W - 12;
        var x = right ? a.x + a.r + 16 : a.x - a.r - 16 - w;
        var y = a.y - 24;
        x = clamp(x, 12, Math.max(12, W - w - 12));
        y = clamp(y, 12, Math.max(12, H - hgt - 84));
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

      function segDist(x, y, ax, ay, bx, by) {
        var dx = bx - ax, dy = by - ay;
        var t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      }

      function same(a, b) { return a === b || (a && b && a.kind === b.kind && a.i === b.i); }

      /* ---------------------------------------------------------------- controls */
      function setSpin(on) {
        spinning = on;
        spinBtn.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
        spinBtn.setAttribute('aria-label', on ? 'Pause the turning sky' : 'Let the sky turn');
      }
      setSpin(spinning);

      function firstTouch() {
        if (interacted) return;
        interacted = true;
        hintEl.classList.add('is-gone');
      }

      ctx.on(spinBtn, 'click', function () { setSpin(!spinning); firstTouch(); });
      ctx.on(zenithBtn, 'click', function () { goZenith = true; view.vAz = 0; view.vAlt = 0; firstTouch(); });

      var goZenith = false;
      var pointers = {};
      var drag = null;   // { id, x, y, startX, startY, t, moved }
      var pinch = null;  // { d, fov }

      function pointerCount() { return Object.keys(pointers).length; }

      ctx.on(canvas, 'pointerdown', function (e) {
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
        if (e.pointerType === 'mouse') {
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
            var hit = pick(e.clientX - rect.left, e.clientY - rect.top);
            picked = hit;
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
        firstTouch();
        var step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        view.fovTarget = clamp(view.fovTarget * Math.exp(step * 0.0012), FOV_MIN, FOV_MAX);
      }, { passive: false });

      function degPerPx() { return view.fov / Math.min(W, H); }
      function panAz(dx) {
        // Near the zenith a sideways drag twists the eyepiece; nearer the horizon it turns you around.
        return -dx * degPerPx() / Math.max(Math.cos(view.alt * D2R), 0.55);
      }

      // Keyboard (only while the observatory has focus). Escape is core's: never handled here.
      ctx.on(root, 'keydown', function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        var step = view.fov * 0.04;
        var used = true;
        switch (e.key) {
          case 'ArrowLeft': view.az = wrap360(view.az - step / Math.max(Math.cos(view.alt * D2R), 0.55)); break;
          case 'ArrowRight': view.az = wrap360(view.az + step / Math.max(Math.cos(view.alt * D2R), 0.55)); break;
          case 'ArrowUp': view.alt = clamp(view.alt + step, 5, 90); break;
          case 'ArrowDown': view.alt = clamp(view.alt - step, 5, 90); break;
          case '+': case '=': view.fovTarget = clamp(view.fovTarget / 1.15, FOV_MIN, FOV_MAX); break;
          case '-': case '_': view.fovTarget = clamp(view.fovTarget * 1.15, FOV_MIN, FOV_MAX); break;
          case ' ': if (e.target === root) setSpin(!spinning); else used = false; break;
          default: used = false;
        }
        if (used) { e.preventDefault(); goZenith = false; firstTouch(); }
      });

      /* ---------------------------------------------------------------- loop */
      ctx.frame(function (dt) {
        dt = Math.min(dt, 0.05);
        if (spinning) spinOffset += dt * 1000 * (TIME_LAPSE - 1);
        if (!drag && !pinch) {
          if (Math.abs(view.vAz) > 0.01 || Math.abs(view.vAlt) > 0.01) {
            view.az = wrap360(view.az + view.vAz * dt);
            view.alt = clamp(view.alt + view.vAlt * dt, 5, 90);
            if (view.alt === 90 || view.alt === 5) view.vAlt = 0;
            var decay = Math.exp(-dt * 3.2);
            view.vAz *= decay; view.vAlt *= decay;
          }
          if (goZenith) {
            var k = 1 - Math.exp(-dt * 6);
            view.alt += (90 - view.alt) * k;
            view.fovTarget += (FOV_START - view.fovTarget) * k;
            if (90 - view.alt < 0.05) { view.alt = 90; goZenith = false; }
          }
        }
        view.fov += (view.fovTarget - view.fov) * (1 - Math.exp(-dt * 12));
        zenithBtn.hidden = view.alt > 88 && Math.abs(view.fov - FOV_START) < 12;
        if (!interacted && Date.now() - startedAt > 9000) { interacted = true; hintEl.classList.add('is-gone'); }
        showTime(skyTime());
        draw();
      });

      refreshMoon();
      ctx.interval(refreshMoon, 60000);
      showTime(skyTime());
    }
  });
})();
