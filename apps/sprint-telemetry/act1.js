/*
 * apps/sprint-telemetry/act1.js
 * Act I, "The Scale Explosion & The Book Flood". Five cues:
 *
 *   0  galaxy     Act 0's lone square multiplies while the camera pulls back into a spiral galaxy of squares, one
 *                 for every copy of that website (show.websites; past show.galaxy.dotCap a dot stands for
 *                 show.galaxy.websitesPerDot websites, and Receipts says so).
 *   1  total      The real token total rolls in on reels, with "≈ N× that website" under it.
 *   2  flood      A clean floor. One seven-book box set drops, five more slam into a little pyramid, a breath,
 *                 then the rest pour in up to show.books while the camera pulls back.
 *   3  monument   The camera backs right off to show the whole monument; the stamp lands.
 *   4  trio       The monument steps aside for three real-world readings: nonstop reading time, the words the AI
 *                 wrote printed as a paper stack beside a 1.7 m person, and the public-price value.
 *
 * Drawing: the galaxy, floor and books are on the shared canvas, in world units under api.camera. Words are DOM.
 * The galaxy is baked into two offscreen images per resize (whole disc, and the inner third at 3x detail); while
 * only a few thousand squares are out, they are drawn one by one. Box sets are pre-rendered sprites (a few sizes).
 *
 * Camera: this act writes api.camera.x / y / zoom itself (app.js still applies it before frame()). Its moves zoom
 * on a log scale and keep the floor anchored on screen, which camera.to's straight zoom tween cannot do for a
 * 9x pull-back. Every move is a cut under reduced motion.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};
  STX.acts = STX.acts || {};

  /* ------------------------------------------------------------------ pure helpers (tested in tests/act1.test.mjs) */

  var SPINE_SHARES = [0.105, 0.115, 0.125, 0.17, 0.2, 0.165, 0.12]; // seven books, thin to thick, no art
  var BOX_W = 130;   // one box set, world units (front view: seven spines in a slipcase)
  var BOX_H = 100;
  var GALAXY_R = 270; // galaxy radius in dot sizes when every dot is drawn (60,000-ish)
  var GALAXY_FULL = 54000;
  var SQUARE = 1;     // "that website" is one of the dots (it is drawn in ink with Act 0's gold glow)
  var HANDOFF_PX = 14; // Act 0 holds a 14 px ink square at the stage centre (act0.js SQUARE_PX); Act I starts there

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function fmtInt(v) {
    return isNum(v) ? Math.round(v).toLocaleString('en-US') : '—';
  }

  /* How many dots the galaxy draws, and how many websites one dot stands for. */
  function galaxyPlan(websites, galaxy) {
    var cap = galaxy && isNum(galaxy.dotCap) && galaxy.dotCap > 0 ? galaxy.dotCap : 60000;
    var per = galaxy && isNum(galaxy.websitesPerDot) && galaxy.websitesPerDot >= 1 ? galaxy.websitesPerDot : 1;
    if (!isNum(websites) || websites < 1) return { dots: 0, perDot: per };
    return { dots: Math.max(1, Math.min(cap, Math.ceil(websites / per))), perDot: per };
  }

  /* The tally under the galaxy: 1 while only the first square is out, the real count once every dot is. */
  function websiteTally(shown, dots, websites) {
    if (!isNum(websites) || dots < 1) return null;
    if (shown >= dots) return Math.round(websites);
    if (shown <= 1) return 1;
    return Math.max(1, Math.min(Math.round(websites) - 1, Math.round(shown * websites / dots)));
  }

  /*
   * Box sets to draw. Up to the cap, one per box set. Past it, the first six stay single (the "1, then 5" beat)
   * and every later unit is a block standing for perUnit box sets; the counter still shows the real count.
   */
  function bookPlan(books, cap) {
    cap = isNum(cap) && cap >= 12 ? Math.floor(cap) : 1500;
    if (!isNum(books) || books < 1) return { units: 0, perUnit: 1, singles: 0 };
    books = Math.round(books);
    if (books <= cap) return { units: books, perUnit: 1, singles: books };
    var per = Math.ceil((books - 6) / (cap - 6));
    return { units: 6 + Math.ceil((books - 6) / per), perUnit: per, singles: 6 };
  }

  /* Box sets landed so far -> the number on the counter. */
  function booksTally(landed, plan, books) {
    if (!plan.units || !isNum(books)) return null;
    if (landed >= plan.units) return Math.round(books);
    if (landed <= plan.singles) return landed;
    return Math.min(Math.round(books) - 1, plan.singles + (landed - plan.singles) * plan.perUnit);
  }

  /*
   * A brick pyramid (each row one box narrower, offset by half a box), filled as growing odd pyramids: first the
   * single box, then the 5 that make a 3-high pyramid, then 9 more, and so on, bottom-up within each new shell.
   * Returns slot offsets (in box widths from the centre) and rows (0 = on the floor), in fill order.
   */
  function pyramidOrder(units) {
    var out = { width: 0, rows: 0, offsets: [], rowOf: [], minO: 0, maxO: 0 };
    if (!(units > 0)) return out;
    var w = 1;
    while (w * (w + 1) / 2 < units) w += 2;
    out.width = w;
    for (var s = 1; s <= w && out.offsets.length < units; s += 2) {
      for (var r = 0; r < s && out.offsets.length < units; r++) {
        var n = s - r;
        var o = (n - 1) / 2;
        // New in this shell: both ends of every row, and the single box on top.
        var ends = n === 1 ? [0] : [-o, o];
        for (var e = 0; e < ends.length && out.offsets.length < units; e++) {
          out.offsets.push(ends[e]);
          out.rowOf.push(r);
        }
      }
    }
    for (var i = 0; i < out.offsets.length; i++) {
      if (out.offsets[i] < out.minO) out.minO = out.offsets[i];
      if (out.offsets[i] > out.maxO) out.maxO = out.offsets[i];
      if (out.rowOf[i] + 1 > out.rows) out.rows = out.rowOf[i] + 1;
    }
    return out;
  }

  /*
   * Landing times (seconds from the cue's start) for every unit: one alone, five slams, a breath, then a flood that
   * speeds up (time ~ u^0.55, so gaps shrink). Returns { land, fall, end, floodStart }.
   */
  function floodTimeline(units, start) {
    start = start || 0;
    var land = new Float32Array(units);
    var fall = new Float32Array(units);
    var t0 = start + 0.95;
    if (units > 0) { land[0] = t0; fall[0] = 0.62; }
    var slamStart = t0 + 0.95;
    for (var k = 1; k < Math.min(6, units); k++) {
      land[k] = slamStart + (k - 1) * 0.3;
      fall[k] = 0.4;
    }
    var floodStart = slamStart + 4 * 0.3 + 1.05;
    var m = units - 6;
    var dur = m > 0 ? 3.4 * Math.sqrt(Math.min(1, m / 300)) + 0.4 : 0;
    for (var j = 0; j < m; j++) {
      land[6 + j] = floodStart + dur * Math.pow((j + 1) / m, 0.55);
      fall[6 + j] = 0.5;
    }
    var last = units ? land[units - 1] : start;
    return { land: land, fall: fall, end: last + 0.35, floodStart: floodStart, floodDur: dur };
  }

  /* How many units have landed by clock c (land[] is ascending). */
  function landedBy(land, c) {
    var lo = 0;
    var hi = land.length;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (land[mid] <= c) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  /* Small seeded random source, so the galaxy is the same picture every show. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /*
   * The galaxy: `count` dots (1 world unit each) in a two-armed log spiral with a soft disc and a clear eye where
   * "that website" sits. Sorted by distance from the centre, so "the first n" is always a growing disc.
   * Returns { x, y, r, tone (0 dark .. 2 light), radius, hub }.
   */
  function makeGalaxy(count, seed) {
    var R = Math.max(26, GALAXY_R * Math.sqrt(Math.max(1, count) / GALAXY_FULL));
    var hub = Math.max(SQUARE * 3, R * 0.02);
    var rand = rng(seed || 20261206);
    function gauss() {
      var u = Math.max(1e-9, rand());
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
    }
    var xs = new Float32Array(count);
    var ys = new Float32Array(count);
    var rs = new Float32Array(count);
    var tones = new Uint8Array(count);
    var b = 2.6; // log-spiral winding (pitch ~21 degrees)
    for (var i = 0; i < count; i++) {
      var kind = rand();
      var r;
      var th;
      var tone;
      if (kind < 0.1) {          // soft bulge around the eye
        r = hub + R * 0.28 * Math.sqrt(rand());
        th = rand() * Math.PI * 2;
        tone = rand() < 0.5 ? 0 : 1;
      } else if (kind < 0.3) {   // faint disc between the arms
        r = hub + (R - hub) * Math.sqrt(rand());
        th = rand() * Math.PI * 2;
        tone = rand() < 0.25 ? 1 : 2;
      } else {                   // the two arms
        r = hub + (R - hub) * Math.pow(rand(), 0.62);
        var arm = rand() < 0.5 ? 0 : Math.PI;
        var spread = 0.34 * (1 - 0.45 * r / R);
        th = arm + b * Math.log(r / hub) + gauss() * spread;
        r *= 1 + gauss() * 0.04;
        var c = rand();
        tone = c < 0.55 ? 0 : (c < 0.85 ? 1 : 2);
      }
      r = Math.max(hub, Math.min(R * 1.02, r));
      xs[i] = r * Math.cos(th);
      ys[i] = r * Math.sin(th);
      rs[i] = r;
      tones[i] = tone;
    }
    var order = new Uint32Array(count);
    for (var k = 0; k < count; k++) order[k] = k;
    order.sort(function (p, q) { return rs[p] - rs[q]; });
    var out = { x: new Float32Array(count), y: new Float32Array(count), r: new Float32Array(count),
      tone: new Uint8Array(count), radius: R, hub: hub };
    for (var m = 0; m < count; m++) {
      var o = order[m];
      out.x[m] = xs[o];
      out.y[m] = ys[o];
      out.r[m] = rs[o];
      out.tone[m] = tones[o];
    }
    return out;
  }

  /* First index whose radius is above rf (radii ascending). */
  function countWithin(radii, rf) {
    var lo = 0;
    var hi = radii.length;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (radii[mid] <= rf) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  /* Act 0 hands over a square of this size (CSS px) at the stage centre; Act I starts from the same square. */
  function squareSize() {
    return HANDOFF_PX;
  }

  function wordsLine(words) {
    if (!isNum(words)) return { big: '—', unit: 'words' };
    if (words >= 1e6) return { big: (Math.round(words / 1e5) / 10).toFixed(1), unit: 'million words' };
    return { big: fmtInt(words), unit: 'words' };
  }

  /* A token colour with a new alpha (for gradients that fade to nothing without going grey). */
  function withAlpha(color, a) {
    var c = String(color || '').trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    var r, gr, b;
    if (m) {
      var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
      r = parseInt(h.slice(0, 2), 16); gr = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    } else {
      m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
      if (!m) return 'transparent';
      r = +m[1]; gr = +m[2]; b = +m[3];
    }
    return 'rgba(' + r + ',' + gr + ',' + b + ',' + a + ')';
  }

  function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  STX.act1Helpers = {
    galaxyPlan: galaxyPlan, websiteTally: websiteTally, bookPlan: bookPlan, booksTally: booksTally,
    pyramidOrder: pyramidOrder, floodTimeline: floodTimeline, landedBy: landedBy, makeGalaxy: makeGalaxy,
    countWithin: countWithin, squareSize: squareSize, wordsLine: wordsLine, fmtInt: fmtInt, withAlpha: withAlpha
  };

  /* ------------------------------------------------------------------------------------------------ the act */

  var HUMAN_SVG =
    '<svg class="stx1-human" viewBox="0 0 40 170" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' +
    '<circle cx="20" cy="11" r="10"/>' +
    '<rect x="16.5" y="19" width="7" height="8" rx="2"/>' +
    '<rect x="8" y="25" width="24" height="64" rx="7"/>' +
    '<rect x="1.5" y="27" width="6" height="58" rx="3"/>' +
    '<rect x="32.5" y="27" width="6" height="58" rx="3"/>' +
    '<rect x="9" y="80" width="10.5" height="90" rx="4.5"/>' +
    '<rect x="20.5" y="80" width="10.5" height="90" rx="4.5"/>' +
    '</svg>';

  function mount(layer, api) {
    var ctx = api.ctx;
    var show = api.show || {};
    var gsap = api.gsap;
    var g = api.g;
    var cam = api.camera;
    var reduced = !!(ctx.env && ctx.env.reducedMotion);
    var tok = function (name, fallback) {
      var v = '';
      try { v = ctx.token(name); } catch (e) { v = ''; }
      return v || fallback;
    };
    var C = {
      ink: tok('--stx-ink', 'transparent'),
      inkSoft: tok('--stx-ink-soft', 'transparent'),
      cream: tok('--stx-cream', 'transparent'),
      creamDeep: tok('--stx-cream-deep', 'transparent'),
      graphite: tok('--stx-graphite', 'transparent'),
      gold: tok('--stx-gold', 'transparent'),
      goldSoft: tok('--stx-gold-soft', 'transparent'),
      shadow: tok('--stx-shadow', 'transparent')
    };
    C.goldClear = withAlpha(C.gold, 0);
    C.shadowClear = withAlpha(C.shadow, 0);
    C.inkClear = withAlpha(C.ink, 0);
    C.ink45 = withAlpha(C.ink, 0.45);
    C.goldGlow = withAlpha(C.gold, 0.34);
    var STEP_ALPHA = [1, 0.5, 0.14, 0.02]; // the galaxy's fade-out steps, inner to outer

    /* The square's gold glow, in stage pixels: 46 px out from the square's edge circle. The edge circle is the
       square's on-screen half (zoom / 2: HANDOFF_PX / 2 at the hand-off, smaller as the galaxy opens), so one
       gradient is made per half-pixel of it, once, and reused every frame after (about 15 in all). A square bigger
       than that (only with tiny data) gets a fresh gradient past GLOW_CACHE_MAX instead of growing the cache. */
    var GLOW_PX = 46;
    var GLOW_CACHE_MAX = 4 * GLOW_PX; // half-pixel steps kept
    var glowCache = {};
    function glowGradient(innerPx) {
      var k = Math.max(0, Math.round(innerPx * 2));
      var grad = k <= GLOW_CACHE_MAX ? glowCache[k] : null;
      if (!grad) {
        grad = g.createRadialGradient(0, 0, k / 2, 0, 0, GLOW_PX);
        if (k <= GLOW_CACHE_MAX) glowCache[k] = grad;
        grad.addColorStop(0, C.goldGlow);
        grad.addColorStop(0.3, C.goldSoft);
        grad.addColorStop(1, C.goldClear);
      }
      return grad;
    }

    /* ---- data */
    var gp = galaxyPlan(show.websites, show.galaxy);
    var bp = bookPlan(show.books, show.bookCap);
    var pyr = pyramidOrder(bp.units);
    var FLOOD_AT = 0.5; // the galaxy fades for half a second before the floor appears
    var tl = floodTimeline(bp.units, FLOOD_AT);
    var gal = gp.dots ? makeGalaxy(gp.dots) : null;
    var y0s = new Float32Array(bp.units);
    // Per box: how long it falls, how high it starts, its tilt and drift (the first six fall clean and straight).
    var J = { fall: new Float32Array(bp.units), lift: new Float32Array(bp.units),
      rot: new Float32Array(bp.units), drift: new Float32Array(bp.units) };
    (function () {
      var rand = rng(642);
      for (var i = 0; i < bp.units; i++) {
        var loose = i >= 6;
        J.fall[i] = loose ? 0.8 + rand() * 0.7 : 1;
        J.lift[i] = loose ? rand() * 0.6 : 0;
        J.rot[i] = loose ? (rand() - 0.5) * 0.5 : 0;
        J.drift[i] = loose ? (rand() - 0.5) * 1.6 : 0;
      }
    })();
    var websitesTxt = fmtInt(show.websites);
    var booksTxt = fmtInt(show.books);

    /* ---- DOM */
    var root = document.createElement('div');
    root.className = 'stx1';
    var totalTxt = fmtInt(show.total);
    var reels = '';
    for (var ci = 0; ci < totalTxt.length; ci++) {
      var ch = totalTxt.charAt(ci);
      if (ch >= '0' && ch <= '9') {
        reels += '<span class="stx1-reel"><span class="stx1-strip" data-d="' + ch + '">' +
          '<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span>' +
          '<span>7</span><span>8</span><span>9</span><span>0</span><span>1</span><span>2</span><span>3</span>' +
          '<span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span></span></span>';
      } else {
        reels += '<span class="stx1-sep">' + ch + '</span>';
      }
    }
    var years = isNum(show.readingYears) ? (Math.round(show.readingYears * 10) / 10).toFixed(1) : '—';
    var words = wordsLine(show.wordsWritten);
    var usd = isNum(show.apiValueUSD) ? '$' + fmtInt(show.apiValueUSD) : '—';
    var meters = isNum(show.stackMeters) ? show.stackMeters : null;

    root.innerHTML =
      '<div class="stx1-tally"><span class="stx1-tally-num">1</span><span class="stx1-x">×</span></div>' +
      '<div class="stx1-total" aria-label="' + totalTxt + ' tokens">' +
        '<div class="stx1-total-num">' + reels + '</div>' +
        '<div class="stx1-total-unit">tokens</div>' +
        '<div class="stx1-total-sub">≈ ' + websitesTxt + '× that website</div>' +
      '</div>' +
      '<div class="stx1-count"><span class="stx1-count-num">0</span><span class="stx1-x">×</span></div>' +
      '<div class="stx1-stamp"><div class="stx1-stamp-in">' +
        '<span class="stx1-stamp-num">' + booksTxt + '×</span>' +
        '<span class="stx1-stamp-word">Harry Potter</span>' +
      '</div></div>' +
      '<div class="stx1-trio">' +
        '<div class="stx1-fig">' +
          '<div class="stx1-scene">' +
            '<div class="stx1-person">' + HUMAN_SVG + '<span class="stx1-person-h">1.7 m</span></div>' +
            '<div class="stx1-pile"><div class="stx1-clip"><div class="stx1-paper"></div></div><span class="stx1-meter">' +
              (meters === null ? '—' : '0.00 m') + '</span></div>' +
          '</div>' +
          '<div class="stx1-fact stx1-fact--words"><span class="stx1-big">' + words.big + '</span> ' +
            '<span class="stx1-unit">' + words.unit + '</span><span class="stx1-say">the AI wrote, printed</span></div>' +
        '</div>' +
        '<div class="stx1-facts">' +
          '<div class="stx1-fact stx1-fact--years"><span class="stx1-big">' + years + '</span> ' +
            '<span class="stx1-unit">years</span><span class="stx1-say">of nonstop reading</span></div>' +
          '<div class="stx1-fact stx1-fact--usd"><span class="stx1-big">' + usd + '</span>' +
            '<span class="stx1-say">at public list prices</span></div>' +
        '</div>' +
      '</div>';
    layer.appendChild(root);

    var el = {
      tally: root.querySelector('.stx1-tally'),
      tallyNum: root.querySelector('.stx1-tally-num'),
      total: root.querySelector('.stx1-total'),
      strips: Array.prototype.slice.call(root.querySelectorAll('.stx1-strip')),
      unit: root.querySelector('.stx1-total-unit'),
      sub: root.querySelector('.stx1-total-sub'),
      count: root.querySelector('.stx1-count'),
      countNum: root.querySelector('.stx1-count-num'),
      stamp: root.querySelector('.stx1-stamp'),
      stampIn: root.querySelector('.stx1-stamp-in'),
      trio: root.querySelector('.stx1-trio'),
      scene: root.querySelector('.stx1-scene'),
      person: root.querySelector('.stx1-person'),
      pile: root.querySelector('.stx1-pile'),
      paper: root.querySelector('.stx1-paper'),
      meter: root.querySelector('.stx1-meter'),
      words: root.querySelector('.stx1-fact--words'),
      years: root.querySelector('.stx1-fact--years'),
      usd: root.querySelector('.stx1-fact--usd')
    };

    /* ---- state: everything frame() draws is a function of this */
    var S = {
      cue: -1,
      view: { z: 1, fx: 0, fy: 0 },   // camera as screen anchors: zoom, screen x of world x=0, screen y of world y=0
      galMode: false,                 // true: the camera follows the galaxy pull-back (q)
      q: 0,                           // galaxy pull-back progress 0..1
      galAlpha: 0,
      floor: 0,                       // floor line drawn 0..1
      floorTuck: 0,                   // 1: the floor only runs under the monument (cue 4, so scales never mix)
      clock: 0,                       // seconds into the book timeline
      sounds: false,                  // landing thuds/ripples fire only while the flood plays forward
      lastLanded: 0,
      lastThud: -1,
      lastRipple: -1,
      tallyShown: '',
      countShown: '',
      pileH: 0                        // 0..1 of the paper stack shown
    };
    var W = 0;
    var H = 0;
    var dpr = 1;
    var F = {};             // framings for this size
    var bakes = null;       // galaxy images
    var bakeKey = '';
    var rebakeIn = 0;       // seconds until a settled resize re-bakes the galaxy (counted down in frame)
    var sprites = [];       // box-set sprites, largest first
    var blockSprites = [];
    var mine = [];          // this act's own tweens, so a resize can settle mid-cue

    function own(tw) {
      if (!tw) return tw;
      mine.push(tw);
      return api.track(tw);
    }
    function killMine() {
      mine.splice(0).forEach(function (tw) { if (tw && tw.kill) tw.kill(); });
    }

    /* ---- sprites */
    function makeSprite(px, block) {
      var c = document.createElement('canvas');
      var w = Math.max(4, Math.round(px));
      var h = Math.max(3, Math.round(px * BOX_H / BOX_W));
      c.width = w;
      c.height = h;
      var s = c.getContext('2d');
      var rad = Math.max(0.5, w * 0.018);
      s.fillStyle = C.ink;
      roundRect(s, 0, 0, w, h, rad);
      s.fill();
      var rim = h * 0.05;
      var side = w * 0.03;
      if (block) {
        // A block that stands for several box sets: stacked edges, no spines.
        s.fillStyle = C.inkSoft;
        s.fillRect(side, rim, w - side * 2, h - rim * 2);
        s.globalAlpha = 0.45;
        s.fillStyle = C.creamDeep;
        for (var b = 1; b < 4; b++) s.fillRect(side, rim + (h - rim * 2) * b / 4, w - side * 2, Math.max(1, h * 0.012));
        s.globalAlpha = 1;
        return c;
      }
      var x = side;
      var inner = w - side * 2;
      var tops = [0.05, 0.035, 0.05, 0.03, 0.045, 0.035, 0.05];
      for (var i = 0; i < 7; i++) {
        var sw = inner * SPINE_SHARES[i];
        var top = rim + h * (tops[i] - 0.03);
        s.fillStyle = i % 2 ? C.ink : C.inkSoft;
        s.fillRect(x, top, sw, h - rim - top);
        // tonal variation so seven books read as seven books
        s.globalAlpha = [0.03, 0.11, 0.17, 0.05, 0.13, 0.0, 0.21][i];
        s.fillStyle = C.cream;
        s.fillRect(x, top, sw, h - rim - top);
        // two thin bands and a blank title line: a spine, without any real cover art
        s.globalAlpha = 0.42;
        s.fillStyle = C.creamDeep;
        s.fillRect(x + sw * 0.12, top + h * 0.1, sw * 0.76, Math.max(1, h * 0.018));
        s.fillRect(x + sw * 0.12, h - rim - h * 0.13, sw * 0.76, Math.max(1, h * 0.018));
        s.globalAlpha = 0.22;
        roundRect(s, x + sw * 0.4, top + h * 0.24, sw * 0.2, h * 0.38, sw * 0.1);
        s.fill();
        s.globalAlpha = 0.5;
        s.fillStyle = C.ink;
        if (i > 0) s.fillRect(x - Math.max(0.5, w * 0.002), top, Math.max(1, w * 0.004), h - rim - top);
        s.globalAlpha = 1;
        x += sw;
      }
      s.globalAlpha = 0.16;
      s.fillStyle = C.cream;
      s.fillRect(rad, 0, w - rad * 2, Math.max(1, h * 0.012));
      s.globalAlpha = 1;
      return c;
    }
    function roundRect(s, x, y, w, h, r) {
      s.beginPath();
      s.moveTo(x + r, y);
      s.arcTo(x + w, y, x + w, y + h, r);
      s.arcTo(x + w, y + h, x, y + h, r);
      s.arcTo(x, y + h, x, y, r);
      s.arcTo(x, y, x + w, y, r);
      s.closePath();
    }
    [1024, 384, 128, 48, 20].forEach(function (px) {
      sprites.push(makeSprite(px, false));
      if (bp.perUnit > 1) blockSprites.push(makeSprite(px, true));
    });
    function spriteFor(list, devicePx) {
      for (var i = list.length - 1; i >= 0; i--) if (list[i].width >= devicePx * 0.9) return list[i];
      return list[0];
    }

    /* ---- galaxy bakes */
    function bake(half, scale) {
      var P = Math.min(2048, Math.max(64, Math.ceil(half * 2 * scale)));
      var c = document.createElement('canvas');
      c.width = P;
      c.height = P;
      var s = c.getContext('2d');
      var k = P / (half * 2);
      var d = Math.max(0.9, k);
      var alphas = [0.92, 0.62, 0.34];
      s.fillStyle = C.ink;
      for (var tone = 0; tone < 3; tone++) {
        s.globalAlpha = alphas[tone];
        s.beginPath();
        for (var i = 0; i < gal.x.length; i++) {
          if (gal.tone[i] !== tone) continue;
          var x = gal.x[i];
          var y = gal.y[i];
          if (x < -half || x > half || y < -half || y > half) continue;
          s.rect((x - 0.5 + half) * k, (y - 0.5 + half) * k, d, d);
        }
        s.fill();
      }
      return { canvas: c, half: half };
    }
    function rebake() {
      bakeKey = W + 'x' + H + '@' + dpr;
      warm = true;
      if (!gal || !W || !H) { bakes = null; return; }
      var z1 = F.galaxyZ;
      bakes = [bake(gal.radius * 1.04 + 2, z1 * dpr), bake(gal.radius / 3, z1 * 3 * dpr)];
    }

    /* ---- framings for this stage size */
    function computeFrames() {
      var m = Math.min(W, H);
      var sq = squareSize();
      F.square = sq;
      if (gal) {
        F.galaxyZ = (0.43 * Math.min(H, W * 0.72)) / gal.radius;
        F.galaxyZ0 = sq / SQUARE; // exactly Act 0's square at the hand-off, even when the galaxy is tiny
      }
      var monW = (pyr.maxO - pyr.minO + 1) * BOX_W || BOX_W;
      var monH = (pyr.rows || 1) * BOX_H;
      var monCx = (pyr.minO + pyr.maxO) / 2 * BOX_W;
      F.mon = { w: monW, h: monH, cx: monCx };
      function fit(bw, bh, boxW, boxH, cxScreen, floorScreen, cx) {
        var z = Math.min(boxW / bw, boxH / bh);
        return { z: z, fx: cxScreen - (cx || 0) * z, fy: floorScreen };
      }
      // one box alone, big; the three-high pyramid; the whole monument; backed right off; stepped aside.
      F.a = fit(BOX_W, BOX_H, W * 0.3, m * 0.3, W / 2, H * 0.7, 0);
      F.b = fit(BOX_W * 3, BOX_H * 3, W * 0.56, H * 0.42, W / 2, H * 0.74, 0);
      F.c = fit(monW, monH, W * 0.84, H * 0.54, W / 2, H * 0.8, monCx);
      var dz = F.c.z * 0.74;
      F.d = { z: dz, fx: W * (W / H < 1.5 ? 0.33 : 0.37) - monCx * dz, fy: H * 0.8 };
      F.e = fit(monW, monH, W * 0.3, H * 0.5, W * 0.2, H * 0.8, monCx);
      F.galaxy = { z: F.galaxyZ || 1, fx: W / 2, fy: H / 2 };
      placeStamp();
    }

    function placeStamp() {
      if (!F.d) return;
      var right = F.d.fx + (F.mon.cx + F.mon.w / 2) * F.d.z;
      var top = F.d.fy - F.mon.h * F.d.z;
      var x = right + (W - right) * 0.5;
      var half = (el.stamp.offsetWidth || 0) * 0.52 + W * 0.03; // keep the (tilted) stamp clear of the edge
      if (half > 0) x = Math.min(x, W - half);
      el.stamp.style.left = Math.round(x) + 'px';
      el.stamp.style.top = Math.round(top + (F.d.fy - top) * 0.32) + 'px';
    }

    /* ---- camera */
    function applyView(v) {
      if (!(v.z > 0) || !W) return;
      cam.zoom = v.z;
      cam.x = (W / 2 - v.fx) / v.z;
      cam.y = (H / 2 - v.fy) / v.z;
    }
    var camTween = null;
    function camTo(target, seconds, ease, delay) {
      if (camTween) { camTween.kill(); camTween = null; }
      if (!gsap || reduced || !(seconds > 0)) {
        if (delay > 0 && gsap && !reduced) {
          camTween = own(gsap.delayedCall(delay, function () { setView(target); }));
          return;
        }
        setView(target);
        return;
      }
      var from = null;
      var p = { t: 0 };
      camTween = own(gsap.to(p, {
        t: 1, duration: seconds, delay: delay || 0, ease: ease || 'power3.inOut',
        onStart: function () { from = { z: S.view.z, fx: S.view.fx, fy: S.view.fy }; },
        onUpdate: function () {
          if (!from) from = { z: S.view.z, fx: S.view.fx, fy: S.view.fy };
          var t = p.t;
          S.view.z = Math.exp(Math.log(from.z) + (Math.log(target.z) - Math.log(from.z)) * t);
          S.view.fx = from.fx + (target.fx - from.fx) * t;
          S.view.fy = from.fy + (target.fy - from.fy) * t;
          applyView(S.view);
        }
      }));
    }
    function setView(v) {
      if (!v) return;
      S.view.z = v.z;
      S.view.fx = v.fx;
      S.view.fy = v.fy;
      applyView(S.view);
    }

    /* ---- galaxy pull-back, as a function of q */
    function galaxyAt(q) {
      var e = easeInOutCubic(clamp01(q));
      var z = F.galaxyZ * Math.pow(F.galaxyZ0 / F.galaxyZ, 1 - e);
      var s = Math.pow(clamp01(q), 2.5);
      var rf = gal.hub + (gal.radius * 1.03 - gal.hub) * s;
      return { z: z, rf: q >= 1 ? Infinity : rf };
    }

    /* ---- DOM helpers */
    function show_(node, on) {
      if (!gsap) { node.style.opacity = on ? '1' : '0'; return; }
      gsap.set(node, { opacity: on ? 1 : 0 });
    }
    function resetMotion() {
      if (!gsap) return;
      gsap.set([el.unit, el.sub, el.years, el.words, el.usd], { y: 0 });
      gsap.set(el.stampIn, { scale: 1, rotation: -4 });
    }
    function setReels(done) {
      el.strips.forEach(function (st) {
        var d = +st.getAttribute('data-d');
        if (gsap) gsap.set(st, { yPercent: -(done ? 10 + d : d) * 5, opacity: 1 });
        else st.style.transform = 'translateY(' + (-(10 + d) * 5) + '%)';
      });
      Array.prototype.forEach.call(el.total.querySelectorAll('.stx1-sep'), function (n) { n.style.opacity = ''; });
      if (gsap) gsap.set(el.total.querySelectorAll('.stx1-sep'), { opacity: 1 });
    }
    function setPile(f) {
      S.pileH = f;
      var full = el.pileFull || 0;
      el.pile.style.height = Math.round(full * f) + 'px';
      if (meters !== null) el.meter.textContent = (meters * f).toFixed(2) + ' m';
    }
    function layoutScene() {
      // Person and paper share one scale: the taller of the two fills the scene.
      var hBox = el.scene.clientHeight;
      if (!hBox) return;
      var tallest = Math.max(1.7, meters || 0) * 1.04;
      var px = hBox / tallest;  // pixels per metre
      el.person.style.height = Math.round(1.7 * px) + 'px';
      el.person.style.width = Math.round(1.7 * px * 40 / 170) + 'px';
      el.pileFull = meters === null ? 0 : Math.round(meters * px);
      el.paper.style.height = el.pileFull + 'px';
      el.pile.style.width = Math.max(10, Math.round(0.216 * px)) + 'px'; // a letter-size sheet edge-on, to scale
      setPile(S.pileH);
    }

    function boxOf(node) {
      var x = 0;
      var y = 0;
      var n = node;
      while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      return { x: x, y: y, w: node.offsetWidth, h: node.offsetHeight };
    }
    function pad(b, p) { return { x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2 }; }
    function updateDim(cue) {
      var list = [];
      if (cue === 0) list.push(pad(boxOf(el.tally), 12));
      if (cue === 1) list.push(pad(boxOf(el.total), 24));
      if (cue === 2) list.push(pad(boxOf(el.count), 12));
      if (cue === 3) list.push(pad(boxOf(el.stamp), 16));
      if (cue === 4) list.push(pad(boxOf(el.trio), 16));
      api.ascii.dim(list);
    }

    /* ---- settled end states (also the start point of the next cue) */
    function settle(cue) {
      killMine();
      camTween = null;
      if (!F.galaxy && W && H) computeFrames();
      resetMotion();
      S.cue = cue;
      S.sounds = false;
      var galaxyCue = cue <= 1;
      S.galMode = galaxyCue && !!gal;
      S.q = 1;
      S.galAlpha = galaxyCue ? (cue === 1 ? 0.2 : 1) : 0;
      S.floor = galaxyCue ? 0 : 1;
      S.floorTuck = cue === 4 ? 1 : 0;
      S.clock = galaxyCue ? 0 : tl.end + 1;
      S.lastLanded = galaxyCue ? 0 : bp.units;
      for (var i = 0; i < y0s.length; i++) y0s[i] = NaN;
      if (galaxyCue) setView(F.galaxy);
      else setView(cue === 2 ? F.c : cue === 3 ? F.d : F.e);
      show_(el.tally, cue === 0);
      show_(el.total, cue === 1);
      show_(el.unit, cue === 1);
      show_(el.sub, cue === 1);
      setReels(true);
      show_(el.count, cue === 2);
      show_(el.stamp, cue === 3);
      show_(el.stampIn, cue === 3);
      [el.trio, el.years, el.words, el.usd, el.scene].forEach(function (n) { show_(n, cue === 4); });
      setPile(cue === 4 ? 1 : 0);
      el.tallyNum.textContent = websitesTxt;
      el.countNum.textContent = booksTxt;
      api.ascii.setMode(cue === 1 || cue === 4 ? 'calm' : 'breathe');
      updateDim(cue);
    }

    /* ---- forward choreography, one per cue */
    function play(cue) {
      if (!gsap) { settle(cue); return; }
      if (cue > 0) settle(cue - 1); else settle(0);
      S.cue = cue;
      var T = own(gsap.timeline());
      if (cue === 0) {
        if (!gal) { settle(0); return; }
        S.q = 0;
        show_(el.tally, false);
        el.tallyNum.textContent = '1';
        api.ascii.setMode('stretch');
        T.to(S, { q: 1, duration: 5.4, ease: 'none' }, 0);
        T.to(el.tally, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 0.5);
        T.call(function () { api.ascii.setMode('breathe'); updateDim(0); }, null, 5.0);
      } else if (cue === 1) {
        setReels(false);
        show_(el.total, true);
        updateDim(1);
        show_(el.unit, false);
        show_(el.sub, false);
        api.ascii.setMode('calm');
        T.to(el.tally, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 0);
        T.to(S, { galAlpha: 0.2, duration: 0.9, ease: 'power2.inOut' }, 0);
        el.strips.forEach(function (st, k) {
          var d = +st.getAttribute('data-d');
          T.fromTo(st, { yPercent: -d * 5, opacity: 0 }, {
            yPercent: -(10 + d) * 5, opacity: 1, duration: 1.25, ease: 'power4.out'
          }, 0.12 + k * 0.055);
        });
        T.fromTo(el.total.querySelectorAll('.stx1-sep'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.3);
        T.fromTo(el.unit, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 1.0);
        T.fromTo(el.sub, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 1.35);
      } else if (cue === 2) {
        S.clock = 0;
        S.lastLanded = 0;
        S.sounds = true;
        S.floor = 0;
        el.countNum.textContent = bp.units ? '0' : booksTxt;
        show_(el.count, false);
        api.ascii.setMode('breathe');
        api.ascii.dim([]);
        T.to(el.total, { opacity: 0, duration: 0.35, ease: 'power2.out' }, 0);
        T.to(S, { galAlpha: 0, duration: 0.45, ease: 'power2.in' }, 0);
        T.call(function () { S.galMode = false; setView(F.a); }, null, FLOOD_AT - 0.02);
        T.to(S, { floor: 1, duration: 0.7, ease: 'power3.out' }, FLOOD_AT);
        T.to(S, { clock: tl.end + 1, duration: tl.end + 1, ease: 'none' }, 0);
        if (bp.units) {
          T.to(el.count, { opacity: 1, duration: 0.4, ease: 'power2.out' }, tl.land[0]);
          T.call(function () { updateDim(2); }, null, tl.land[0]);
        }
        if (bp.units > 1) camTo(F.b, 0.75, 'power3.inOut', tl.land[0] + 0.3);
        if (bp.units > 6) {
          T.call(function () { camTo(F.c, tl.floodDur + 0.5, 'power2.inOut'); }, null, tl.floodStart - 0.35);
        } else if (bp.units) {
          T.call(function () { camTo(F.c, 0.9, 'power3.inOut'); }, null, tl.end);
        }
      } else if (cue === 3) {
        camTo(F.d, 1.5, 'power3.inOut');
        T.to(el.count, { opacity: 0, duration: 0.4, ease: 'power2.out' }, 0.5);
        T.set(el.stamp, { opacity: 1 }, 1.1);
        T.fromTo(el.stampIn, { opacity: 0, scale: 1.45, rotation: -9 },
          { opacity: 1, scale: 1, rotation: -4, duration: 0.24, ease: 'power3.in' }, 1.1);
        T.call(function () {
          var b = boxOf(el.stamp);
          api.ascii.ripple(b.x + b.w / 2, b.y + b.h / 2, 0.9);
          api.sfx.thud();
          updateDim(3);
        }, null, 1.34);
      } else if (cue === 4) {
        api.ascii.setMode('calm');
        T.to(el.stamp, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 0);
        camTo(F.e, 1.2, 'power3.inOut');
        T.to(S, { floorTuck: 1, duration: 1.0, ease: 'power3.inOut' }, 0.1);
        T.set([el.trio], { opacity: 1 }, 0);
        T.call(function () { updateDim(4); }, null, 0.4);
        T.fromTo(el.years, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 0.7);
        T.fromTo(el.scene, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 1.2);
        var pile = { f: 0 };
        T.to(pile, { f: 1, duration: 1.8, ease: 'power2.inOut', onUpdate: function () { setPile(pile.f); } }, 1.45);
        T.fromTo(el.words, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 1.7);
        T.fromTo(el.usd, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 3.2);
      }
    }

    /* ---- first frame after mount or resize: touch every image once, invisibly, so no cue stalls on an upload */
    var warm = true;
    function warmUp() {
      warm = false;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 0.004;
      sprites.concat(blockSprites).forEach(function (c) { g.drawImage(c, 0, 0, 1, 1); });
      if (bakes) bakes.forEach(function (b) { g.drawImage(b.canvas, 0, 0, 1, 1); });
      g.restore();
    }

    /* ---- per-frame drawing (inside the camera transform) */

    /* The growth front is soft: squares fade in over the outer part of the disc instead of a hard circle. */
    var maskCanvas = null;
    function drawGalaxy() {
      if (!gal || S.galAlpha <= 0.001) return;
      var rf = galaxyAt(S.q).rf;
      var all = rf === Infinity;
      var inner = all ? Infinity : rf * 0.78;
      var outer = all ? Infinity : rf * 1.2;
      var m = all ? gal.r.length : countWithin(gal.r, outer);
      var alphas = [0.92, 0.62, 0.34];
      if (m > 0 && (m <= 2400 || !bakes)) {
        // few enough to draw one by one: one path per (tone, fade step), so only a dozen fills
        g.save();
        g.fillStyle = C.ink;
        for (var tone = 0; tone < 3; tone++) {
          for (var step = 0; step < 4; step++) {
            var any = false;
            g.beginPath();
            for (var i = 0; i < m; i++) {
              if (gal.tone[i] !== tone) continue;
              var r = gal.r[i];
              var f = r <= inner ? 1 : 1 - (r - inner) / (outer - inner);
              var st = f >= 0.875 ? 0 : f >= 0.5 ? 1 : f >= 0.2 ? 2 : 3;
              if (st !== step) continue;
              g.rect(gal.x[i] - 0.5, gal.y[i] - 0.5, 1, 1);
              any = true;
            }
            if (!any) continue;
            g.globalAlpha = S.galAlpha * alphas[tone] * STEP_ALPHA[step];
            g.fill();
          }
        }
        g.restore();
      } else if (m > 0) {
        var b = !all && outer <= bakes[1].half * 0.98 ? bakes[1] : bakes[0];
        if (all) {
          maskCanvas = null;
          g.save();
          g.globalAlpha = S.galAlpha;
          g.drawImage(b.canvas, -b.half, -b.half, b.half * 2, b.half * 2);
          g.restore();
        } else {
          drawMasked(b, inner, outer);
        }
      }
      // "That website": the one square everything started from, in ink with Act 0's gold ring and glow,
      // which stay the same size on screen so it is always findable.
      var z = cam.zoom;
      var size = SQUARE;
      var px = 1 / z; // one stage pixel in world units
      g.save();
      g.globalAlpha = Math.min(1, S.galAlpha * (S.cue === 1 ? 3.5 : 1));
      g.save();
      g.scale(px, px); // the glow is drawn in stage pixels
      g.fillStyle = glowGradient(size * 0.5 * z);
      g.fillRect(-GLOW_PX, -GLOW_PX, GLOW_PX * 2, GLOW_PX * 2);
      g.restore();
      var half = size / 2;
      g.fillStyle = C.ink;
      roundRect(g, -half, -half, size, size, size * 3 / 14);
      g.fill();
      g.strokeStyle = C.gold;
      g.lineWidth = px;
      roundRect(g, -half - px / 2, -half - px / 2, size + px, size + px, size * 3 / 14 + px / 2);
      g.stroke();
      g.restore();
    }

    function drawMasked(b, inner, outer) {
      var cw = g.canvas.width;
      var ch = g.canvas.height;
      var z = cam.zoom;
      var sx = W / 2 - cam.x * z;
      var sy = H / 2 - cam.y * z;
      var rs = outer * z + 2;
      var x0 = Math.max(0, Math.floor((sx - rs) * dpr));
      var y0 = Math.max(0, Math.floor((sy - rs) * dpr));
      var x1 = Math.min(cw, Math.ceil((sx + rs) * dpr));
      var y1 = Math.min(ch, Math.ceil((sy + rs) * dpr));
      var rw = x1 - x0;
      var rh = y1 - y0;
      if (rw <= 0 || rh <= 0) return;
      // One mask canvas per stage size (made once, so the pull-back never waits on a new canvas).
      if (!maskCanvas || maskCanvas.width !== cw || maskCanvas.height !== ch) {
        maskCanvas = document.createElement('canvas');
        maskCanvas.width = cw;
        maskCanvas.height = ch;
      }
      var mg = maskCanvas.getContext('2d');
      mg.setTransform(1, 0, 0, 1, 0, 0);
      mg.globalCompositeOperation = 'source-over';
      mg.globalAlpha = 1;
      mg.clearRect(0, 0, rw, rh);
      mg.setTransform(dpr * z, 0, 0, dpr * z, dpr * sx - x0, dpr * sy - y0);
      mg.drawImage(b.canvas, -b.half, -b.half, b.half * 2, b.half * 2);
      mg.globalCompositeOperation = 'destination-in';
      var grad = mg.createRadialGradient(0, 0, inner, 0, 0, outer);
      grad.addColorStop(0, C.ink);
      grad.addColorStop(0.45, C.ink45);
      grad.addColorStop(1, C.inkClear);
      mg.fillStyle = grad;
      mg.fillRect(-outer, -outer, outer * 2, outer * 2);
      mg.globalCompositeOperation = 'source-over';
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = S.galAlpha;
      g.drawImage(maskCanvas, 0, 0, rw, rh, x0, y0, rw, rh);
      g.restore();
    }

    function drawBooks() {
      if (S.floor <= 0.001) return;
      var z = cam.zoom;
      var halfW = W / 2 / z;
      var left = cam.x - halfW;
      var right = cam.x + halfW;
      var viewTop = cam.y - H / 2 / z;
      // the floor: a hairline drawn out from the middle
      var fl = S.floor;
      g.save();
      g.fillStyle = C.ink;
      g.globalAlpha = 0.85;
      var lw = 1.25 / z;
      var cx = F.mon.cx;
      var half = Math.max(cx - left, right - cx) * fl;
      half += (F.mon.w * 0.62 - half) * S.floorTuck;
      g.fillRect(cx - half, -lw / 2, half * 2, lw);
      g.restore();

      var c = S.clock;
      if (!bp.units) return;
      var landed = landedBy(tl.land, c);
      fireLandings(landed);
      var devW = BOX_W * z * dpr;
      var spr = spriteFor(sprites, devW);
      var bspr = blockSprites.length ? spriteFor(blockSprites, devW) : spr;

      // a soft contact shadow under the landed bottom row
      var lo = Infinity;
      var hi = -Infinity;
      for (var i = 0; i < landed; i++) {
        if (pyr.rowOf[i] !== 0) continue;
        if (pyr.offsets[i] < lo) lo = pyr.offsets[i];
        if (pyr.offsets[i] > hi) hi = pyr.offsets[i];
      }
      if (hi >= lo) {
        g.save();
        var sh = BOX_H * 0.09;
        var grad = g.createLinearGradient(0, 0, 0, sh);
        grad.addColorStop(0, C.shadow);
        grad.addColorStop(1, C.shadowClear);
        g.fillStyle = grad;
        g.globalAlpha = 0.7;
        g.fillRect((lo - 0.62) * BOX_W, 0, (hi - lo + 1.24) * BOX_W, sh);
        g.restore();
      }

      // A hair of cream between box sets, so the monument reads as bricks. Landed boxes snap to whole device
      // pixels with a whole-pixel gap, so a far-off monument never shimmers with sub-pixel seams.
      var gw = BOX_W * 0.965;
      var gh = BOX_H * 0.955;
      var a = dpr * z;
      var ox = dpr * (W / 2 - cam.x * z);
      var oy = dpr * (H / 2 - cam.y * z);
      var devH = BOX_H * a;
      var gapX = devW < 9 ? 0 : Math.max(1, Math.round(devW * 0.035));
      var gapY = devH < 9 ? 0 : Math.max(1, Math.round(devH * 0.045));
      for (var k = 0; k < bp.units; k++) {
        var L = tl.land[k];
        var f = tl.fall[k] * J.fall[k];
        if (c < L - f) continue;
        var slotX = pyr.offsets[k] * BOX_W;
        var slotBottom = -pyr.rowOf[k] * BOX_H;
        var img = k >= bp.singles ? bspr : spr;
        if (c < L) {
          // falling: gravity on y, a little sideways drift and tilt that settle exactly on landing
          if (isNaN(y0s[k])) {
            y0s[k] = Math.min(slotBottom - BOX_H * 3.5, viewTop - BOX_H * 0.2 - J.lift[k] * H / z);
          }
          var e = (c - (L - f)) / f;
          var rest = 1 - e;
          var by = y0s[k] + (slotBottom - y0s[k]) * e * e;
          var bx = slotX + J.drift[k] * BOX_W * rest * rest;
          g.save();
          g.translate(bx, by - gh / 2);
          g.rotate(J.rot[k] * rest * rest);
          g.drawImage(img, -gw / 2, -gh / 2, gw, gh);
          g.restore();
          continue;
        }
        if (c < L + 0.16 && S.sounds) {
          var u = (c - L) / 0.16;
          var sy = 1 - 0.06 * (1 - u) * (1 - u); // a short press into the pile, no bounce
          var hh = gh * sy;
          var ww = gw * (1 + (1 - sy) * 0.4);
          g.drawImage(img, slotX - ww / 2, slotBottom - hh, ww, hh);
          continue;
        }
        var dl = Math.round(a * (slotX - BOX_W / 2) + ox);
        var dr = Math.round(a * (slotX + BOX_W / 2) + ox) - gapX;
        var dt = Math.round(a * (slotBottom - BOX_H) + oy) + gapY;
        var db = Math.round(a * slotBottom + oy);
        g.drawImage(img, (dl - ox) / a, (dt - oy) / a, (dr - dl) / a, (db - dt) / a);
      }
    }

    function fireLandings(landed) {
      if (landed <= S.lastLanded) { S.lastLanded = landed; return; }
      if (S.sounds) {
        var c = S.clock;
        var k = landed - 1; // the newest one this frame
        var cx = W / 2 + (pyr.offsets[k] * BOX_W - cam.x) * cam.zoom;
        var cy = H / 2 + (-pyr.rowOf[k] * BOX_H - cam.y) * cam.zoom;
        if (k < 6) {
          api.ascii.ripple(cx, cy, k === 0 ? 1 : 0.7);
          api.sfx.thud();
          S.lastThud = c;
          S.lastRipple = c;
        } else {
          if (c - S.lastRipple > 0.12) { api.ascii.ripple(cx, cy, 0.32); S.lastRipple = c; }
          var early = c - tl.floodStart < 1.1;
          if ((early && c - S.lastThud > 0.16) || landed === bp.units) { api.sfx.thud(); S.lastThud = c; }
        }
      }
      S.lastLanded = landed;
    }

    function updateCounters() {
      if (S.cue === 0 && gal) {
        var st = galaxyAt(S.q);
        var n = st.rf === Infinity ? gal.r.length : countWithin(gal.r, st.rf);
        var tally = websiteTally(Math.max(1, n), gp.dots, show.websites);
        var t = tally === null ? '—' : fmtInt(tally);
        if (t !== S.tallyShown) { el.tallyNum.textContent = t; S.tallyShown = t; }
      }
      if (S.cue === 2 && S.sounds) {
        var landed = landedBy(tl.land, S.clock);
        var b = booksTally(landed, bp, show.books);
        var bt = b === null ? '—' : fmtInt(b);
        if (bt !== S.countShown) { el.countNum.textContent = bt; S.countShown = bt; }
      }
    }

    return {
      enter: function (cue, dir) {
        S.tallyShown = '';
        S.countShown = '';
        if (dir === -1 || reduced || !gsap) {
          settle(cue);
          if (reduced && dir !== -1 && gsap) {
            own(gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' }));
          }
          return;
        }
        play(cue);
      },
      frame: function (dt) {
        if (!W || !H) return;
        if (rebakeIn > 0) {
          rebakeIn -= Math.min(dt || 0, 0.1);
          if (rebakeIn <= 0 && bakes) rebake();
        }
        if (!S.galMode) {
          applyView(S.view);
        } else if (gal) {
          var st = galaxyAt(S.q);
          setView({ z: st.z, fx: W / 2, fy: H / 2 });
          applyView(S.view);
        }
        // app.js set the camera transform from the old values this frame; re-apply with the fresh ones.
        g.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom, dpr * (W / 2 - cam.x * cam.zoom),
          dpr * (H / 2 - cam.y * cam.zoom));
        if (warm) warmUp();
        drawGalaxy();
        drawBooks();
        updateCounters();
      },
      resize: function (w, h) {
        var changed = Math.abs(w - W) > 1 || Math.abs(h - H) > 1;
        W = w;
        H = h;
        dpr = g.canvas.width / Math.max(1, w) || 1;
        computeFrames();
        layoutScene();
        var key = W + 'x' + H + '@' + dpr;
        if (!bakes) rebake();
        else if (key !== bakeKey) rebakeIn = 0.14; // wait for the resize to settle, then bake once
        else rebakeIn = 0;
        if (changed && S.cue >= 0) settle(S.cue);
      },
      destroy: function () {
        killMine();
        api.ascii.dim([]);
        bakes = null;
        sprites = [];
        blockSprites = [];
      }
    };
  }

  STX.acts.act1 = { id: 'act1', cues: 5, mount: mount };
})();
