/*
 * core/desk3d/paper.js: the desk's printed paper, made in code. Daniel-owned.
 * Loads right after style.js and attaches NOEL.desk3d.paper. print(kind, opts) draws a print on a small canvas in the
 * palette's colours, as the approved preview drew them: the wrapping papers ('dots', 'stripes', 'stars', 'candy') and
 * Santa's 'list' repeat as tiles; 'handwriting' is a whole written page, and 'list-head', 'tag' and 'kids' (every face
 * of the kids' letters in one canvas) are the other goods' faces. opts swap the print's colours (palette names) or its
 * seed. sheet({ size, print, printOpts, curl, back, shade }) is a sheet of it lying on the desk.
 * goods[name](opts) makes one of Santa's paper goods for the busy desk ('wrapping-roll', 'wrapping-sheet', 'offcut',
 * 'kids-letters', 'santas-list', 'gift-tag'), as the preview's stand-ins built them (stand-ins.js), options and all:
 * a THREE.Group holding one mesh, with one draw group per material, on y = 0 at its own centre, facing +z (the Seat).
 * Every print has one material, shared through style.register as 'paper:<kind>' (with other options, a name of its
 * own: 'paper:<kind>:<option>=<value>,...'), the plain back seen where a sheet curls is 'paper:back:<colour>', and plain
 * paper seen from the front (a roll's ends, the list's blank end and roll) is 'paper:plain:<colour>'. The goods' other
 * bits (a roll's card core, the list's rods, a tag's string) are style.material's. They are made once and kept, with
 * their textures, so building a piece again (the occlusion test, the making-way test) makes nothing new; none is ever
 * disposed. A sheet's or a good's geometry is its own. Paper materials multiply in their mesh's vertex colours (a sheet
 * and a good always have them: their shading).
 * Units are metres. A sheet lies on y = 0 at its middle, the top of its print toward -z (away from the Seat).
 */
(function () {
  'use strict';

  var style = NOEL.desk3d.style;

  var PAPER = {
    lift: 0.0011,     // a sheet lies this far above its surface (the Blotter is at +0.0005)
    grid: 0.0075,     // about this far between a curled or shaded sheet's points, so both are smooth (a plain one is 2 triangles)
    roughness: 0.62,
    tilePx: 256,      // a wrapping print's canvas, one tile
    pagePx: 512,      // a written page's canvas width (its height follows the page)
    anisotropy: 8
  };

  /* Seeded random, so every load (and every screenshot) is the same. */
  function random(seed) {
    return function () {
      seed = seed * 16807 % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function smooth(a, b, x) {
    var t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }

  /*
   * The kids' letters (stand-ins.js kidsLetters): a messy stack of envelopes and loose letters, a few opened. Every face
   * is printed in one canvas, `ppm` px per metre, packed in shelves `width` px wide (ATLAS below), so the whole stack is
   * one material.
   */
  var MAIL = {
    envelope: [0.17, 0.11],
    sheet: [0.15, 0.19],  // a loose letter
    out: [0.14, 0.12],    // the letter half out of an opened envelope
    thick: 0.0022,        // an envelope
    step: 0.0028,         // each piece lies this much higher than the one below
    flap: 0.06,           // an opened envelope's flap, folded back
    edge: 0.82,           // an envelope's edges, a little darker than its face
    ppm: 1280, width: 1024, pad: 6, swatch: 16,
    stack: [ // bottom to top: [envelope colour, or 'sheet' for a loose letter; front up; opened; at [x, z]; turn]
      ['giftRed', true, false, [0.0, 0.0], 0.15],
      ['cream', true, false, [0.028, -0.014], -0.3],
      ['sheet', false, false, [-0.02, 0.022], 0.42],
      ['giftGreen', false, true, [0.034, 0.028], 0.05],
      ['letter', true, false, [-0.05, -0.022], -0.6],
      ['sheet', false, false, [0.055, 0.01], -0.25],
      ['bulbBlue', true, true, [-0.012, 0.038], 0.75]
    ]
  };

  /*
   * Where each face of the stack lies in its canvas: faces (in stack order: each piece, then the letter out of it if it
   * is opened, then a plain swatch per envelope colour for edges and flaps), each with rect [x, y, w, h] in px.
   */
  var ATLAS = (function () {
    var faces = [];
    var colours = [];
    MAIL.stack.forEach(function (it, i) {
      var loose = it[0] === 'sheet';
      faces.push({ key: 'item' + i, item: i, size: loose ? MAIL.sheet : MAIL.envelope });
      if (it[2]) faces.push({ key: 'out' + i, item: i, out: true, size: MAIL.out });
      if (!loose && colours.indexOf(it[0]) < 0) colours.push(it[0]);
    });
    colours.forEach(function (c) { faces.push({ key: 'swatch:' + c, colour: c }); });
    var P = MAIL.pad;
    var x = 0, y = 0, shelf = 0;
    var byKey = Object.create(null);
    faces.forEach(function (f) {
      var w = f.size ? Math.ceil(f.size[0] * MAIL.ppm) : MAIL.swatch;
      var h = f.size ? Math.ceil(f.size[1] * MAIL.ppm) : MAIL.swatch;
      if (x + w + 2 * P > MAIL.width) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      f.rect = [x + P, y + P, w, h];
      x += w + 2 * P;
      shelf = Math.max(shelf, h + 2 * P);
      byKey[f.key] = f;
    });
    return { faces: faces, byKey: byKey, width: MAIL.width, height: y + shelf };
  })();

  /* Diagonal bands on a square tile (seamless when `period` divides the tile). */
  function band(g, px, period, width, colour, offset) {
    g.fillStyle = colour;
    for (var c = -px; c < 2 * px; c += period) {
      var a = c + (offset || 0);
      g.beginPath();
      g.moveTo(a, 0);
      g.lineTo(a + width, 0);
      g.lineTo(a + width - px, px);
      g.lineTo(a - px, px);
      g.closePath();
      g.fill();
    }
  }

  /* Calls fn at (x, y) and at its wrapped copies near the tile's edges, so the tile repeats seamlessly. */
  function wrapped(px, x, y, reach, fn) {
    for (var dx = -1; dx <= 1; dx++) {
      for (var dy = -1; dy <= 1; dy++) {
        var X = x + dx * px, Y = y + dy * px;
        if (X > -reach && X < px + reach && Y > -reach && Y < px + reach) fn(X, Y);
      }
    }
  }

  function starPath(g, x, y, r, inner) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = i % 2 ? r * inner : r;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
  }

  /*
   * A wavy pen line (stand-ins.js scrawl): from x0 to x1 (metres across the canvas) at y (metres down it), `ppm` canvas
   * px per metre. Its wave, wave.amp * sin(x * wave.k + wob) + wave.amp2 * sin(x * wave.k2 + 2 wob), is measured in
   * the preview's own frame: x - wave.at (wave.at: where that frame's x = 0 falls on the canvas).
   */
  function scrawl(g, x0, x1, y, wave, wob, ppm) {
    var steps = Math.max(8, Math.round((x1 - x0) / 0.003));
    g.beginPath();
    for (var i = 0; i <= steps; i++) {
      var x = x0 + (x1 - x0) * i / steps;
      var u = x - wave.at;
      var w = y + wave.amp * Math.sin(u * wave.k + wob) + wave.amp2 * Math.sin(u * wave.k2 + wob * 2);
      if (i) g.lineTo(x * ppm, w * ppm);
      else g.moveTo(x * ppm, w * ppm);
    }
    g.stroke();
  }

  /* A thin straight pen stroke through `points` ([x, y] metres on the canvas). */
  function strokes(g, points, ppm) {
    g.beginPath();
    points.forEach(function (p, i) {
      if (i) g.lineTo(p[0] * ppm, p[1] * ppm);
      else g.moveTo(p[0] * ppm, p[1] * ppm);
    });
    g.stroke();
  }

  /* The preview's pen wave (stand-ins.js scrawl) at amplitude `amp`, measured from `at` metres across the canvas. */
  function penWave(at, amp) {
    return { at: at, amp: amp, k: 240, amp2: amp * 0.6, k2: 90 };
  }

  /*
   * An envelope's face, w x h metres, its top-left at the canvas origin (stand-ins.js envelope): front up, a stamp in its
   * far right corner and the address scribbled; back up, the flap's V pencilled. `seed`: its place in the stack.
   */
  function envelopeFace(g, it, seed, size, o) {
    var ppm = MAIL.ppm;
    var w = size[0];
    var h = size[1];
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (!it[1]) {
      g.strokeStyle = o.pencil;
      g.lineWidth = 0.0016 * ppm;
      strokes(g, [[0.004, 0.004], [w / 2, h / 2 + 0.012], [w - 0.004, 0.004]], ppm);
      return;
    }
    var stamp = [w - 0.02 - 0.011, 0.022 - 0.0135, 0.022, 0.027]; // x, y, width, height (metres)
    g.globalAlpha = 0.22; // a hair of shadow on its near side, as the preview's raised stamp had
    g.fillStyle = o.ink;
    g.fillRect((stamp[0] + 0.0007) * ppm, (stamp[1] + 0.0009) * ppm, stamp[2] * ppm, stamp[3] * ppm);
    g.globalAlpha = 1;
    g.fillStyle = style.palette[it[0] === 'giftRed' ? 'bulbGold' : seed % 2 ? 'red' : 'bulbBlue'];
    g.fillRect(stamp[0] * ppm, stamp[1] * ppm, stamp[2] * ppm, stamp[3] * ppm);
    var rnd = random(seed + 1);
    var wave = penWave(w / 2, 0.0009);
    g.strokeStyle = o.ink;
    g.lineWidth = 0.0022 * ppm;
    [[-0.045, 0.03, 0], [-0.045, 0.02, 0.013], [-0.045, 0.034, 0.026]].forEach(function (row) {
      scrawl(g, row[0] + w / 2, row[1] + w / 2, row[2] + h / 2, wave, rnd() * 6.28, ppm);
    });
  }

  /* A child's letter, w x h metres (stand-ins.js kidsLetter): crayon lines, and a little tree with a star. */
  function kidsLetterFace(g, seed, size) {
    var ppm = MAIL.ppm;
    var w = size[0];
    var h = size[1];
    var P = style.palette;
    var rnd = random(seed + 2);    // each line's length
    var wobble = random(seed || 3); // each line's wave
    var wave = penWave(w / 2, 0.0016);
    var rows = [];
    for (var k = 0; k < Math.floor((h - 0.05) / 0.019); k++) rows.push([0.014, w - 0.014 - rnd() * 0.05, 0.022 + k * 0.019]);
    g.strokeStyle = P[['bulbRed', 'bulbGreen', 'bulbBlue'][seed % 3]];
    g.lineWidth = 0.0032 * ppm;
    g.lineCap = 'round';
    rows.forEach(function (row) { scrawl(g, row[0], row[1], row[2], wave, wobble() * 6.28, ppm); });
    var tx = w - 0.028;
    var tz = h - 0.03;
    g.fillStyle = P.bulbGreen;
    g.beginPath();
    g.moveTo(tx * ppm, (tz - 0.018) * ppm);
    g.lineTo((tx - 0.014) * ppm, (tz + 0.012) * ppm);
    g.lineTo((tx + 0.014) * ppm, (tz + 0.012) * ppm);
    g.closePath();
    g.fill();
    g.fillStyle = P.bulbGold;
    starPath(g, tx * ppm, (h - 0.053) * ppm, 0.0065 * ppm, 0.0028 / 0.0065);
    g.fill();
  }

  /* One face of the kids' letters in their canvas, its colour bled into its padding so its edges stay clean. */
  function stackFace(g, f, o) {
    var P = MAIL.pad;
    var r = f.rect;
    var it = f.colour ? null : MAIL.stack[f.item];
    var loose = f.out || (it && it[0] === 'sheet');
    g.fillStyle = f.colour ? style.palette[f.colour] : loose ? o.base : style.palette[it[0]];
    g.fillRect(r[0] - P, r[1] - P, r[2] + 2 * P, r[3] + 2 * P);
    if (f.colour) return;
    g.save();
    g.translate(r[0], r[1]);
    if (f.out) kidsLetterFace(g, f.item + 3, f.size);
    else if (loose) kidsLetterFace(g, f.item, f.size);
    else envelopeFace(g, it, f.item, f.size, o);
    g.restore();
  }

  /*
   * The prints. Each has its default options (colours by palette name, a seed), its canvas size in px, `tile`: the
   * metres one canvas covers on a sheet (it repeats), or none (it fits the sheet), and draw(g, w, h, o). A page's canvas
   * is PAPER.pagePx wide unless it says `px` ([width, height]).
   */
  var KINDS = {
    dots: { // red with gold polka dots
      defaults: { base: 'giftRed', dot: 'gold' },
      tile: [0.1, 0.1],
      draw: function (g, px, h, o) {
        g.fillStyle = o.dot;
        for (var row = 0; row < 4; row++) {
          for (var col = 0; col < 4; col++) {
            wrapped(px, col * 64 + (row % 2) * 32 + 16, row * 64 + 32, 14, function (x, y) {
              g.beginPath();
              g.arc(x, y, 11, 0, Math.PI * 2);
              g.fill();
            });
          }
        }
      }
    },
    stripes: { // green with cream and gold diagonal stripes
      defaults: { base: 'giftGreen', stripe: 'giftCream', pin: 'gold' },
      tile: [0.1, 0.1],
      draw: function (g, px, h, o) {
        band(g, px, 64, 20, o.stripe);
        band(g, px, 64, 5, o.pin, 34);
      }
    },
    stars: { // gold with little red stars and cream dots
      defaults: { base: 'gold', star: 'giftRed', dot: 'giftCream' },
      tile: [0.1, 0.1],
      draw: function (g, px, h, o) {
        for (var row = 0; row < 4; row++) {
          for (var col = 0; col < 4; col++) {
            wrapped(px, col * 64 + (row % 2) * 32 + 16, row * 64 + 32, 16, function (x, y) {
              g.fillStyle = o.star;
              starPath(g, x, y, 13, 0.45);
              g.fill();
            });
            wrapped(px, col * 64 + (row % 2) * 32 + 48, row * 64 + 64, 6, function (x, y) {
              g.fillStyle = o.dot;
              g.beginPath();
              g.arc(x, y, 3.5, 0, Math.PI * 2);
              g.fill();
            });
          }
        }
      }
    },
    candy: { // cream with red stripes and green pinstripes
      defaults: { base: 'giftCream', stripe: 'red', pin: 'giftGreen' },
      tile: [0.1, 0.1],
      draw: function (g, px, h, o) {
        band(g, px, 64, 18, o.stripe);
        band(g, px, 64, 4, o.pin, 36);
      }
    },
    handwriting: { // the letter's page (stand-ins.js writing(), on its 0.15 x 0.21 sheet): a short greeting, lines, a signature
      defaults: { base: 'letter', ink: 'ink', seed: 11 },
      page: [0.15, 0.21],
      lines: { width: 0.0026, gap: 0.0165, margin: 0.017, first: -0.077, count: 9 },
      wave: { amp: 0.0011, k: 260, amp2: 0.0007, k2: 97 },
      draw: function (g, w, h, o) {
        var L = this.lines;
        var ppm = w / this.page[0];
        var half = this.page[0] / 2;
        var wave = Object.assign({ at: half }, this.wave);
        var rnd = random(o.seed);
        g.strokeStyle = o.ink;
        g.lineWidth = L.width * ppm;
        g.lineCap = 'round';
        for (var k = 0; k < L.count; k++) {
          var start = -half + L.margin + (k === L.count - 1 ? 0.05 : 0);
          var end = half - L.margin - (k === 0 ? 0.055 : k === L.count - 1 ? 0.012 : rnd() * 0.03);
          if (k === L.count - 2) end -= 0.035;
          scrawl(g, start + half, end + half, L.first + k * L.gap + this.page[1] / 2, wave, rnd() * 6.28, ppm);
        }
      }
    },
    list: { // Santa's list (stand-ins.js santasList): names, each ticked (nice, green) or crossed (naughty, red), 8 rows a tile
      defaults: { base: 'letter', ink: 'ink', nice: 'giftGreen', naughty: 'red', seed: 17 },
      tile: [0.15, 0.168],
      row: 0.021,
      mark: 0.0024,
      wave: { amp: 0.0009, k: 240, amp2: 0.00054, k2: 90 },
      draw: function (g, w, h, o) {
        var ppm = w / this.tile[0];
        var half = this.tile[0] / 2;
        var wave = Object.assign({ at: half }, this.wave);
        var rnd = random(o.seed);     // each name's length, and its mark
        var wobble = random(o.seed + 6); // each name's wave
        var mx = this.tile[0] - 0.022;
        g.lineWidth = this.mark * ppm;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        for (var i = 0; i < 8; i++) {
          var z = (i + 0.5) * this.row;
          g.strokeStyle = o.ink;
          scrawl(g, 0.014, 0.014 + 0.04 + rnd() * 0.045, z, wave, wobble() * 6.28, ppm);
          if (rnd() < 0.78) {
            g.strokeStyle = o.nice;
            strokes(g, [[mx - 0.006, z - 0.001], [mx - 0.002, z + 0.004], [mx + 0.007, z - 0.006]], ppm);
          } else {
            g.strokeStyle = o.naughty;
            strokes(g, [[mx - 0.005, z - 0.005], [mx + 0.005, z + 0.005]], ppm);
            strokes(g, [[mx - 0.005, z + 0.005], [mx + 0.005, z - 0.005]], ppm);
          }
        }
      }
    },
    'list-head': { // the top of Santa's list (stand-ins.js santasList), above its names: the red heading
      defaults: { base: 'letter', ink: 'red', seed: 5 },
      page: [0.15, 0.0475],
      heading: { from: -0.035, to: 0.04, z: 0.03, width: 0.0036, amp: 0.0012 },
      draw: function (g, w, h, o) {
        var H = this.heading;
        var ppm = w / this.page[0];
        var half = this.page[0] / 2;
        g.strokeStyle = o.ink;
        g.lineWidth = H.width * ppm;
        g.lineCap = 'round';
        scrawl(g, H.from + half, H.to + half, H.z, penWave(half, H.amp), random(o.seed)() * 6.28, ppm);
      }
    },
    tag: { // a gift tag's face (stand-ins.js giftTag, 0.058 x 0.034, its hole and clipped end are the tag's shape): "To:"
      defaults: { base: 'giftCream', ink: 'ink', seed: 9 },
      page: [0.058, 0.034],
      px: [256, 150],
      rows: [[-0.006, 0.022, -0.005], [-0.006, 0.014, 0.006]], // [from, to, z] from the tag's middle
      width: 0.0019,
      draw: function (g, w, h, o) {
        var ppm = w / this.page[0];
        var half = [this.page[0] / 2, this.page[1] / 2];
        var rnd = random(o.seed);
        var wave = penWave(half[0], 0.0009);
        g.strokeStyle = o.ink;
        g.lineWidth = this.width * ppm;
        g.lineCap = 'round';
        this.rows.forEach(function (row) {
          scrawl(g, row[0] + half[0], row[1] + half[0], row[2] + half[1], wave, rnd() * 6.28, ppm);
        });
      }
    },
    kids: { // the kids' letters and envelopes (stand-ins.js kidsLetters): every face of the stack, laid out by ATLAS
      defaults: { base: 'paper', ink: 'ink', pencil: 'pencil' },
      page: [ATLAS.width / MAIL.ppm, ATLAS.height / MAIL.ppm],
      px: [ATLAS.width, ATLAS.height],
      draw: function (g, w, h, o) {
        ATLAS.faces.forEach(function (f) { stackFace(g, f, o); });
      }
    }
  };

  /* The kind (throws for an unknown one), and opts over its defaults with the name its look goes by. */
  function lookOf(kind, opts) {
    var spec = KINDS[kind];
    if (!spec || !Object.prototype.hasOwnProperty.call(KINDS, kind)) throw new Error('paper: no print "' + kind + '"');
    var o = Object.assign({}, spec.defaults);
    var changed = [];
    Object.keys(opts || {}).sort().forEach(function (key) {
      if (opts[key] === spec.defaults[key]) return;
      o[key] = opts[key];
      changed.push(key + '=' + opts[key]);
    });
    return { spec: spec, o: o, name: 'paper:' + kind + (changed.length ? ':' + changed.join(',') : '') };
  }

  var textures = Object.create(null);  // look name -> its CanvasTexture
  var materials = Object.create(null); // material name -> its material (also registered with style)

  /* The print `kind` (with `opts`) as a texture: made once per look, in the palette's colours. */
  function print(kind, opts) {
    var look = lookOf(kind, opts);
    if (textures[look.name]) return textures[look.name];
    var spec = look.spec;
    var colours = {};
    Object.keys(look.o).forEach(function (key) {
      colours[key] = typeof look.o[key] === 'string' ? style.palette[look.o[key]] : look.o[key];
    });
    var size = spec.px ? spec.px.slice() : spec.page ? [PAPER.pagePx, Math.round(PAPER.pagePx * spec.page[1] / spec.page[0])] :
      [PAPER.tilePx, Math.round(PAPER.tilePx * spec.tile[1] / spec.tile[0])];
    var canvas = document.createElement('canvas');
    canvas.width = size[0];
    canvas.height = size[1];
    var g = canvas.getContext('2d');
    g.fillStyle = colours.base;
    g.fillRect(0, 0, size[0], size[1]);
    spec.draw(g, size[0], size[1], colours);
    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = PAPER.anisotropy;
    if (spec.tile) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return (textures[look.name] = texture);
  }

  /* The one material for a look, registered with style under its name. */
  function shared(name, make) {
    if (materials[name]) return materials[name];
    var made = make();
    made.name = name;
    return (materials[name] = style.register(name, made));
  }

  function printMaterial(kind, opts) {
    return shared(lookOf(kind, opts).name, function () {
      return new THREE.MeshStandardMaterial({
        map: print(kind, opts), roughness: PAPER.roughness, metalness: 0, vertexColors: true
      });
    });
  }

  function backMaterial(colour) {
    return shared('paper:back:' + colour, function () {
      return new THREE.MeshStandardMaterial({
        color: style.palette[colour], roughness: PAPER.roughness, metalness: 0, side: THREE.BackSide, vertexColors: true
      });
    });
  }

  /* Plain paper seen from the front, in a palette colour: a roll's rolled-up ends, the list's blank end and its roll. */
  function plainMaterial(colour) {
    return shared('paper:plain:' + colour, function () {
      return new THREE.MeshStandardMaterial({
        color: style.palette[colour], roughness: PAPER.roughness, metalness: 0, vertexColors: true
      });
    });
  }

  /*
   * How high a sheet [w, d] lies at (x, z) above its surface (stand-ins.js paperY): PAPER.lift, plus `curl` ({ far,
   * near, side }, metres): its far end curls up over the last 27.5%, its near end over the last 14%, its sides a little.
   */
  function height(x, z, w, d, curl) {
    if (!curl) return PAPER.lift;
    var v = -z / (d / 2); // -1 at the near end .. 1 at the far end
    var far = Math.pow(clamp01((v - 0.45) / 0.55), 2) * (curl.far || 0);
    var near = Math.pow(clamp01((-v - 0.72) / 0.28), 2) * (curl.near || 0);
    var side = Math.pow(x / (w / 2), 2) * (curl.side || 0);
    return PAPER.lift + far + near + side;
  }

  /*
   * A sheet of paper, size [w, d] (x across, z toward the Seat), printed with `print` (a kind; printOpts: its options),
   * lying on y = 0 with its middle at the origin. curl: { far, near, side } (see height). back: a palette colour for
   * its plain back, seen where it curls (none: no back). shade(x, z, y): how much light reaches the paper there
   * (0..1, 1 when omitted), baked into its vertex colours, as a model's soft shading is. Returns a THREE.Mesh (its back,
   * if any, a child sharing its geometry).
   */
  function sheet(opts) {
    var w = opts.size[0];
    var d = opts.size[1];
    var material = printMaterial(opts.print, opts.printOpts);
    var spec = KINDS[opts.print];
    var fine = opts.curl || opts.shade;
    var geo = new THREE.PlaneGeometry(w, d, fine ? Math.max(1, Math.round(w / PAPER.grid)) : 1,
      fine ? Math.max(1, Math.round(d / PAPER.grid)) : 1);
    geo.rotateX(-Math.PI / 2);
    var uv = geo.attributes.uv;
    if (spec.tile) { // the print repeats: one tile every spec.tile metres
      for (var k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / spec.tile[0], uv.getY(k) * d / spec.tile[1]);
    }
    var pos = geo.attributes.position;
    var colours = new Float32Array(pos.count * 3);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var z = pos.getZ(i);
      var y = height(x, z, w, d, opts.curl);
      pos.setY(i, y);
      colours[3 * i] = colours[3 * i + 1] = colours[3 * i + 2] = opts.shade ? opts.shade(x, z, y) : 1;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, material);
    if (opts.back) mesh.add(new THREE.Mesh(geo, backMaterial(opts.back)));
    return mesh;
  }

  /* ------------------------------------------------------------------ Santa's paper goods (the busy desk) */

  /* Geometry made by hand: vertices (position, normal, uv, shade: the light baked into its vertex colour) and triangles. */
  function builder() {
    var b = { position: [], normal: [], uv: [], color: [], index: [] };
    b.vertex = function (p, n, t, shade) {
      b.position.push(p[0], p[1], p[2]);
      b.normal.push(n[0], n[1], n[2]);
      b.uv.push(t[0], t[1]);
      b.color.push(shade, shade, shade);
      return b.position.length / 3 - 1;
    };
    b.triangle = function (i, j, k) {
      b.index.push(i, j, k);
    };
    /* A triangle wound so its front faces the way its vertices' normals point. */
    b.facing = function (i, j, k) {
      var P = b.position;
      var N = b.normal;
      var ax = P[3 * j] - P[3 * i], ay = P[3 * j + 1] - P[3 * i + 1], az = P[3 * j + 2] - P[3 * i + 2];
      var bx = P[3 * k] - P[3 * i], by = P[3 * k + 1] - P[3 * i + 1], bz = P[3 * k + 2] - P[3 * i + 2];
      var nx = N[3 * i] + N[3 * j] + N[3 * k];
      var ny = N[3 * i + 1] + N[3 * j + 1] + N[3 * k + 1];
      var nz = N[3 * i + 2] + N[3 * j + 2] + N[3 * k + 2];
      if ((ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz < 0) b.index.push(i, k, j);
      else b.index.push(i, j, k);
    };
    b.geometry = function (smooth) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normal, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.color, 3));
      geo.setIndex(b.index);
      if (smooth) geo.computeVertexNormals();
      return geo;
    };
    return b;
  }

  /* Bakes `shade` (a number, or shade(x, y, z)) into a made geometry's vertex colours. Returns it. */
  function shaded(geo, shade) {
    var pos = geo.attributes.position;
    var colours = new Float32Array(pos.count * 3);
    for (var i = 0; i < pos.count; i++) {
      var s = typeof shade === 'function' ? shade(pos.getX(i), pos.getY(i), pos.getZ(i)) : shade;
      colours[3 * i] = colours[3 * i + 1] = colours[3 * i + 2] = s;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return geo;
  }

  /*
   * One piece: `parts` ([geometry, material] pairs) merged into one mesh, one draw group per material in order of first
   * use (parts sharing a material share its group), alone in a group. The parts' geometries are copied, then freed.
   */
  function piece(parts) {
    var materials = [];
    parts.forEach(function (p) { if (materials.indexOf(p[1]) < 0) materials.push(p[1]); });
    var b = builder();
    var groups = [];
    materials.forEach(function (material, m) {
      var start = b.index.length;
      parts.forEach(function (p) {
        if (p[1] !== material) return;
        var g = p[0];
        var pos = g.attributes.position;
        var nor = g.attributes.normal;
        var uv = g.attributes.uv;
        var col = g.attributes.color;
        var base = b.position.length / 3;
        for (var i = 0; i < pos.count; i++) {
          b.vertex([pos.getX(i), pos.getY(i), pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)],
            uv ? [uv.getX(i), uv.getY(i)] : [0, 0], col ? col.getX(i) : 1);
        }
        var n = g.index ? g.index.count : pos.count;
        for (var k = 0; k < n; k++) b.index.push(base + (g.index ? g.index.getX(k) : k));
        g.dispose();
      });
      groups.push([start, b.index.length - start, m]);
    });
    var geo = b.geometry(false);
    if (materials.length > 1) groups.forEach(function (gr) { geo.addGroup(gr[0], gr[1], gr[2]); });
    var group = new THREE.Group();
    group.add(new THREE.Mesh(geo, materials.length > 1 ? materials : materials[0]));
    return group;
  }

  /* The convex outline `poly` ([x, z] corners) cut to where dir . [x, z] - value has the sign of `keep` (or is 0). */
  function clip(poly, dir, value, keep) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i];
      var q = poly[(i + 1) % poly.length];
      var dp = keep * (dir[0] * p[0] + dir[1] * p[1] - value);
      var dq = keep * (dir[0] * q[0] + dir[1] * q[1] - value);
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) {
        var t = dp / (dp - dq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return out;
  }

  /*
   * A sheet cut from the flat convex outline o.outline ([x, z] corners) between s = o.from and s = o.to, where
   * s = o.dir . [x, z] (default: all of it), sliced straight across at o.levels and bent into place: o.place(x, z) is
   * where the flat point (x, z) ends up, [x, y, z]. A sheet that bends only along s (a curl, a lifting corner, a fold
   * over an edge) stays a flat strip between two cuts, so it needs a few slices where it bends and one where it lies
   * flat: far fewer triangles than a grid. o.uv(x, z): its texture coordinates; o.shade(x, z): its baked light (1 when
   * omitted). Smooth normals; its front faces up before it is bent.
   */
  function bent(o) {
    function along(p) { return o.dir[0] * p[0] + o.dir[1] * p[1]; }
    var from = o.from !== undefined ? o.from : Math.min.apply(null, o.outline.map(along));
    var to = o.to !== undefined ? o.to : Math.max.apply(null, o.outline.map(along));
    var cuts = [from].concat((o.levels || []).filter(function (l) { return l > from + 1e-9 && l < to - 1e-9; }), [to]);
    var b = builder();
    var ids = Object.create(null); // a flat point -> its vertex, shared by the slices either side of a cut
    function vertex(p) {
      var key = Math.round(p[0] * 1e7) + ',' + Math.round(p[1] * 1e7);
      if (!(key in ids)) ids[key] = b.vertex(o.place(p[0], p[1]), [0, 1, 0], o.uv(p[0], p[1]), o.shade ? o.shade(p[0], p[1]) : 1);
      return ids[key];
    }
    for (var k = 0; k + 1 < cuts.length; k++) {
      var slice = clip(clip(o.outline, o.dir, cuts[k], 1), o.dir, cuts[k + 1], -1);
      for (var i = 1; i + 1 < slice.length; i++) {
        var a = slice[0];
        var p = slice[i];
        var q = slice[i + 1];
        var turn = (p[1] - a[1]) * (q[0] - a[0]) - (p[0] - a[0]) * (q[1] - a[1]); // > 0: (a, p, q) faces up
        if (Math.abs(turn) < 1e-12) continue;
        if (turn > 0) b.triangle(vertex(a), vertex(p), vertex(q));
        else b.triangle(vertex(a), vertex(q), vertex(p));
      }
    }
    return b.geometry(true);
  }

  /* How much darker paper is where a roll sits on it: `dark` at the roll, fading out `reach` along it (s metres). */
  function contact(s, dark, reach) {
    return 1 - dark * (1 - smooth(0, reach, s));
  }

  /*
   * The angles round a roll's axis, from its bottom back over its top and round to its bottom again (0 down to -2 pi):
   * [cos, sin, angle] of each, `sides` + 1 of them.
   */
  function around(sides) {
    var out = [];
    for (var j = 0; j <= sides; j++) {
      var phi = -2 * Math.PI * j / sides;
      out.push([Math.cos(phi), Math.sin(phi), phi]);
    }
    return out;
  }

  /*
   * The wrapping roll (stand-ins.js wrappingRoll): on its side along x, half unrolled toward the Seat, its cut end
   * curling up. Its outer layer carries on the unrolled sheet's print (one pattern, leaving the roll at its bottom); its
   * ends are the rolled-up layers round a card core.
   */
  var ROLL = {
    length: 0.44, radius: 0.034, core: 0.0115, flat: 0.27, curl: 0.026, curlTurn: 1.5,
    sides: 48, coreSides: 20, curlSlices: 8,
    stub: 0.003,        // the core shows this much at each end
    ends: 0.78,         // the rolled-up ends' light at the core (1 at the rim)
    inside: 0.5,        // inside the card core
    foot: 0.3,          // how much darker the roll is where it meets the sheet
    contact: { dark: 0.4, reach: 0.07, levels: [0.01, 0.02, 0.035, 0.05, 0.07] }
  };

  function wrappingRoll(opts) {
    var R = ROLL;
    var kind = opts && opts.print || 'dots';
    var tile = KINDS[kind].tile;
    var print = printMaterial(kind);
    var half = R.length / 2;
    var cy = R.radius + 0.0012;
    var total = R.flat + R.curl * R.curlTurn;
    var parts = [];

    var body = builder();
    around(R.sides).forEach(function (a) {
      var y = cy - R.radius * a[0];
      var shade = 1 - R.foot * (1 - smooth(0, R.radius / 2, y - (cy - R.radius)));
      [-half, half].forEach(function (x) {
        body.vertex([x, y, R.radius * a[1]], [0, -a[0], a[1]], [(x + half) / tile[0], (total - R.radius * a[2]) / tile[1]], shade);
      });
    });
    for (var j = 0; j < R.sides; j++) {
      body.facing(2 * j, 2 * j + 1, 2 * j + 2);
      body.facing(2 * j + 1, 2 * j + 3, 2 * j + 2);
    }
    parts.push([body.geometry(false), print]);

    [-1, 1].forEach(function (side) { // the rolled-up layers at each end
      var end = builder();
      around(R.sides).forEach(function (a) {
        end.vertex([side * half, cy - R.core * a[0], R.core * a[1]], [side, 0, 0], [0, 0], R.ends);
        end.vertex([side * half, cy - R.radius * a[0], R.radius * a[1]], [side, 0, 0], [0, 0], 1);
      });
      for (var k = 0; k < R.sides; k++) {
        end.facing(2 * k, 2 * k + 1, 2 * k + 2);
        end.facing(2 * k + 1, 2 * k + 3, 2 * k + 2);
      }
      parts.push([end.geometry(false), plainMaterial('giftCream')]);
    });

    var tube = builder(); // the card core: its outside, and its darker inside seen through the ends
    var reach = half + R.stub;
    around(R.coreSides).forEach(function (a) {
      [1, -1].forEach(function (out) {
        [-reach, reach].forEach(function (x) {
          tube.vertex([x, cy - R.core * a[0], R.core * a[1]], [0, -a[0] * out, a[1] * out], [0, 0], out > 0 ? 1 : R.inside);
        });
      });
    });
    for (j = 0; j < R.coreSides; j++) {
      [0, 2].forEach(function (side) {
        var v = 4 * j + side;
        tube.facing(v, v + 1, v + 4);
        tube.facing(v + 1, v + 5, v + 4);
      });
    }
    parts.push([tube.geometry(false), style.material('sill', { vertexColors: true })]);

    // the unrolled sheet: flat from under the roll (s = 0) to s = flat, then curling up over curlTurn radians
    var levels = R.contact.levels.slice();
    for (var k = 0; k <= R.curlSlices; k++) levels.push(R.flat + R.curl * R.curlTurn * k / R.curlSlices);
    var sheetOf = {
      outline: [[-half, 0], [half, 0], [half, total], [-half, total]],
      dir: [0, 1],
      levels: levels,
      place: function (x, s) {
        if (s <= R.flat) return [x, PAPER.lift, s];
        var th = (s - R.flat) / R.curl;
        return [x, PAPER.lift + R.curl * (1 - Math.cos(th)), R.flat + R.curl * Math.sin(th)];
      },
      uv: function (x, s) { return [(x + half) / tile[0], (total - s) / tile[1]]; },
      shade: function (x, s) { return contact(s, R.contact.dark, R.contact.reach); }
    };
    parts.push([bent(sheetOf), print]);
    parts.push([bent(Object.assign({}, sheetOf, { from: R.flat })), backMaterial('giftCream')]); // seen where it curls
    return piece(parts);
  }

  /* A cut sheet of wrapping paper lying flat, its near right corner lifting (stand-ins.js wrappingSheet). */
  var SHEET = {
    lift: 0.022,  // the corner's lift (opts.lift)
    from: 0.35,   // it lifts where u + v > 1 + from (u, v: 0..1 across the sheet and toward the Seat)
    slices: 10
  };

  function wrappingSheet(opts) {
    var o = opts || {};
    var kind = o.print || 'stripes';
    var tile = KINDS[kind].tile;
    var w = o.size ? o.size[0] : 0.3;
    var d = o.size ? o.size[1] : 0.26;
    var lift = o.lift === undefined ? SHEET.lift : o.lift;
    var levels = [];
    for (var k = 0; k < SHEET.slices; k++) levels.push(SHEET.from + (1 - SHEET.from) * k / SHEET.slices);
    var sheetOf = {
      outline: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]],
      dir: [1 / w, 1 / d], // s = u + v - 1
      levels: levels,
      place: function (x, z) {
        var corner = clamp01((x / w + z / d - SHEET.from) / (1 - SHEET.from));
        return [x, PAPER.lift + lift * corner * corner, z];
      },
      uv: function (x, z) { return [(x + w / 2) / tile[0], (d / 2 - z) / tile[1]]; }
    };
    var parts = [[bent(sheetOf), printMaterial(kind)]];
    if (lift > 0) parts.push([bent(Object.assign({}, sheetOf, { from: SHEET.from })), backMaterial('giftCream')]);
    return piece(parts);
  }

  /* An offcut: a flat scrap of wrapping paper (stand-ins.js offcut). opts: print, points [[x, z], ...] (its outline). */
  function offcut(opts) {
    var o = opts || {};
    var kind = o.print || 'candy';
    var tile = KINDS[kind].tile;
    var points = o.points || [[-0.06, -0.02], [0.07, -0.035], [0.05, 0.03]];
    var b = builder();
    var ids = points.map(function (p) {
      return b.vertex([p[0], PAPER.lift, p[1]], [0, 1, 0], [p[0] / tile[0], -p[1] / tile[1]], 1);
    });
    var outline = points.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    THREE.ShapeUtils.triangulateShape(outline, []).forEach(function (f) { b.facing(ids[f[0]], ids[f[1]], ids[f[2]]); });
    return piece([[b.geometry(false), printMaterial(kind)]]);
  }

  /* The atlas texture coordinates of the point (x, z) on face `key` of the kids' letters (from the face's middle). */
  function stackUV(key, x, z) {
    var f = ATLAS.byKey[key];
    if (!f.size) return [(f.rect[0] + f.rect[2] / 2) / ATLAS.width, 1 - (f.rect[1] + f.rect[3] / 2) / ATLAS.height];
    var px = f.rect[0] + (x + f.size[0] / 2) * MAIL.ppm;
    var py = f.rect[1] + (z + f.size[1] / 2) * MAIL.ppm;
    return [px / ATLAS.width, 1 - py / ATLAS.height];
  }

  /*
   * The kids' letters (stand-ins.js kidsLetters): MAIL.stack, each piece MAIL.step above the one below. An envelope is
   * a thin slab (its face printed, its edges soft and a little darker); an opened one has its flap folded back behind
   * it and its letter half out; a loose letter is a sheet. One mesh, one material: 'paper:kids'.
   */
  function kidsLetters() {
    var M = MAIL;
    var b = builder();
    M.stack.forEach(function (it, i) {
      var c = Math.cos(it[4]);
      var s = Math.sin(it[4]);
      var at = function (x, y, z) { return [it[3][0] + x * c + z * s, i * M.step + y, it[3][1] - x * s + z * c]; };
      var dir = function (x, y, z) { return [x * c + z * s, y, -x * s + z * c]; };
      var quad = function (key, size, cx, y, cz) {
        var v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (k) {
          var x = k[0] * size[0] / 2;
          var z = k[1] * size[1] / 2;
          return b.vertex(at(cx + x, y, cz + z), [0, 1, 0], stackUV(key, x, z), 1);
        });
        b.facing(v[0], v[1], v[2]);
        b.facing(v[0], v[2], v[3]);
      };
      if (it[0] === 'sheet') {
        quad('item' + i, M.sheet, 0, 0.0006, 0);
        return;
      }
      var e = M.envelope;
      var t = M.thick;
      var plain = stackUV('swatch:' + it[0]);
      quad('item' + i, e, 0, t, 0);
      var rim = [[-e[0] / 2, -e[1] / 2], [e[0] / 2, -e[1] / 2], [e[0] / 2, e[1] / 2], [-e[0] / 2, e[1] / 2]];
      var out = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      rim.forEach(function (p, k) { // its edges, their normals leaning up so they read soft
        var q = rim[(k + 1) % 4];
        var n = dir(out[k][0] * 0.82, 0.57, out[k][1] * 0.82);
        var v = [[p, 0], [q, 0], [q, t], [p, t]].map(function (u) {
          return b.vertex(at(u[0][0], u[1], u[0][1]), n, plain, M.edge);
        });
        b.facing(v[0], v[1], v[2]);
        b.facing(v[0], v[2], v[3]);
      });
      if (!it[2]) return;
      var flap = [[-e[0] / 2, -e[1] / 2], [e[0] / 2, -e[1] / 2], [0, -e[1] / 2 - M.flap]].map(function (p) {
        return b.vertex(at(p[0], 0.0004, p[1]), [0, 1, 0], plain, 0.92);
      });
      b.facing(flap[0], flap[1], flap[2]);
      quad('out' + i, M.out, 0.004, t + 0.0011, -e[1] / 2 - 0.02); // the letter half out, lying on the envelope
    });
    return piece([[b.geometry(false), printMaterial('kids')]]);
  }

  /*
   * Santa's long list (stand-ins.js santasList): a roll on a timber dowel with knobs, its paper running toward the Seat
   * and, with opts.edge (the distance from the roll to the desk's front edge), over that edge and hanging down; without
   * one it lies flat and curls at its end. A red heading, then the names, each ticked or crossed (KINDS.list, whose
   * rows start at `head`); they stop `rowsEnd` short of the edge, and the paper is blank from there on.
   */
  var LIST = {
    width: 0.15, roll: 0.022, dowel: [0.0055, 0.016], knob: 0.0095,
    flat: 0.4,          // how far it lies flat when there is no edge
    bend: 0.012,        // round the desk's front edge
    drop: 0.17,         // then hanging down, kicking out over its last `kick`
    kick: 0.04,
    curl: 0.025,        // without an edge: its end curls up over curlLength
    curlLength: 0.05,
    head: 0.0475,       // the heading's strip; the names' rows follow (the first in the middle of its row, at 0.058)
    rowsEnd: 0.02,
    rollSides: 40, dowelSides: 12, knobSegments: [14, 10],
    slices: { bend: 6, kick: 4, curl: 8 },
    contact: { dark: 0.35, reach: 0.035, levels: [0.006, 0.012, 0.022, 0.035] },
    foot: 0.25          // how much darker the roll is where it meets the paper
  };

  function santasList(opts) {
    var L = LIST;
    var edge = opts && opts.edge;
    var flat = edge || L.flat;
    var bendLen = L.bend * Math.PI / 2;
    var total = edge ? flat + bendLen + L.drop : flat + L.curlLength;
    var lift = PAPER.lift;
    var half = L.width / 2;
    var tile = KINDS.list.tile;
    var row = KINDS.list.row;
    function at(s) { // [y, z] along the paper
      if (s <= flat) return [lift, s];
      if (!edge) {
        var th = (s - flat) / L.curl;
        return [lift + L.curl * (1 - Math.cos(th)), flat + L.curl * Math.sin(th)];
      }
      if (s <= flat + bendLen) {
        var a = (s - flat) / L.bend;
        return [lift - L.bend + L.bend * Math.cos(a), flat + L.bend * Math.sin(a)];
      }
      var d = s - flat - bendLen;
      return [lift - L.bend - d, flat + L.bend + Math.pow(Math.max(0, d - (L.drop - L.kick)), 2) * 9];
    }
    var rows = 0; // as many as the preview wrote
    for (var z = L.head + row / 2; z < flat - L.rowsEnd; z += row) rows++;
    var names = L.head + rows * row;
    var levels = L.contact.levels.concat([L.head, names, flat]);
    var k;
    if (edge) {
      for (k = 1; k <= L.slices.bend; k++) levels.push(flat + bendLen * k / L.slices.bend);
      for (k = 0; k < L.slices.kick; k++) levels.push(flat + bendLen + L.drop - L.kick + L.kick * k / L.slices.kick);
    } else {
      for (k = 1; k < L.slices.curl; k++) levels.push(flat + L.curlLength * k / L.slices.curl);
    }
    function strip(from, to, uv) {
      return bent({
        outline: [[-half, 0], [half, 0], [half, total], [-half, total]],
        dir: [0, 1],
        from: from,
        to: to,
        levels: levels,
        place: function (x, s) { var p = at(s); return [x, p[0], p[1]]; },
        uv: uv,
        shade: function (x, s) { return contact(s, L.contact.dark, L.contact.reach); }
      });
    }
    function none() { return [0, 0]; }
    var parts = [
      [strip(0, L.head, function (x, s) { return [(x + half) / L.width, 1 - s / L.head]; }), printMaterial('list-head')],
      [strip(L.head, names, function (x, s) { return [(x + half) / tile[0], 1 - (s - L.head) / tile[1]]; }), printMaterial('list')],
      [strip(names, total, none), plainMaterial('letter')],
      [strip(flat, total, none), backMaterial('paper')] // seen where it bends away
    ];

    // the roll it comes off, on a timber dowel with knobs
    var axis = [0, L.roll + lift, -L.roll * 0.5];
    var roll = new THREE.CylinderGeometry(L.roll, L.roll, L.width, L.rollSides);
    roll.rotateZ(Math.PI / 2);
    roll.translate(axis[0], axis[1], axis[2]);
    parts.push([shaded(roll, function (x, y) { return 1 - L.foot * (1 - smooth(lift, lift + L.roll, y)); }), plainMaterial('letter')]);
    var timber = style.material('timber');
    var dowel = new THREE.CylinderGeometry(L.dowel[0], L.dowel[0], L.width + 2 * L.dowel[1], L.dowelSides, 1, true);
    dowel.rotateZ(Math.PI / 2);
    dowel.translate(axis[0], axis[1], axis[2]);
    parts.push([shaded(dowel, 1), timber]);
    [-1, 1].forEach(function (side) {
      var knob = new THREE.SphereGeometry(L.knob, L.knobSegments[0], L.knobSegments[1]);
      knob.translate(side * (half + L.dowel[1]), axis[1], axis[2]);
      parts.push([shaded(knob, 1), timber]);
    });
    return piece(parts.filter(function (p) { return p[0].index.count > 0; }));
  }

  /* A gift tag with a clipped end and a hole, a "To:" scribble, and its string looping off (stand-ins.js giftTag). */
  var TAG = {
    size: [0.058, 0.034], cut: 0.011, hole: 0.0036, holeSegments: 8,
    string: {
      radius: 0.0012, segments: 32, sides: 5,
      path: [[0, 0.0016, 0], [-0.012, 0.0024, -0.009], [-0.03, 0.0017, 0.004], [-0.046, 0.0016, -0.011], [-0.062, 0.0016, 0.006]]
    }
  };

  function giftTag(opts) {
    var o = opts || {};
    var w = TAG.size[0];
    var h = TAG.size[1];
    var hx = -w / 2 + TAG.cut; // the hole
    var V = THREE.Vector2;
    var shape = new THREE.Shape([new V(hx, -h / 2), new V(w / 2, -h / 2), new V(w / 2, h / 2), new V(hx, h / 2), new V(-w / 2, 0)]);
    var hole = new THREE.Path();
    hole.absarc(hx, 0, TAG.hole, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    var card = new THREE.ShapeGeometry(shape, TAG.holeSegments);
    var uv = card.attributes.uv; // the shape's own (x, y): fit the tag's print to it
    for (var i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w / 2) / w, (uv.getY(i) + h / 2) / h);
    card.rotateX(-Math.PI / 2);
    card.translate(0, PAPER.lift, 0);
    var S = TAG.string;
    var curve = new THREE.CatmullRomCurve3(S.path.map(function (p) { return new THREE.Vector3(hx + p[0], p[1], p[2]); }));
    var string = new THREE.TubeGeometry(curve, S.segments, S.radius, S.sides, false);
    return piece([
      [shaded(card, 1), printMaterial('tag', o.colour ? { base: o.colour } : null)],
      [shaded(string, 1), style.material(o.string || 'red')]
    ]);
  }

  var goods = {
    'wrapping-roll': wrappingRoll,
    'wrapping-sheet': wrappingSheet,
    offcut: offcut,
    'kids-letters': kidsLetters,
    'santas-list': santasList,
    'gift-tag': giftTag
  };

  NOEL.desk3d.paper = { print: print, sheet: sheet, goods: goods };
})();
