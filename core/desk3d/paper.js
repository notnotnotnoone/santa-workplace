/*
 * core/desk3d/paper.js: the desk's printed paper, made in code. Daniel-owned.
 * Loads right after style.js and attaches NOEL.desk3d.paper. print(kind, opts) draws a print on a small canvas in the
 * palette's colours, as the approved preview drew them: the wrapping papers ('dots', 'stripes', 'stars', 'candy') and
 * Santa's 'list' repeat as tiles; 'handwriting' is a whole written page. opts swap the print's colours (palette names)
 * or its seed. sheet({ size, print, printOpts, curl, back, shade }) is a sheet of it lying on the desk.
 * Every print has one material, shared through style.register as 'paper:<kind>' (with other options, a name of its
 * own: 'paper:<kind>:<option>=<value>,...'), and the plain back seen where a sheet curls is 'paper:back:<colour>'. They
 * are made once and kept, with their textures, so building a sheet again (the occlusion test, the making-way test)
 * makes nothing new; none is ever disposed. A sheet's geometry is its own. Paper materials multiply in their mesh's
 * vertex colours (a sheet always has them: its shading).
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

  /*
   * The prints. Each has its default options (colours by palette name, a seed), its canvas size in px, `tile`: the
   * metres one canvas covers on a sheet (it repeats), or none (it fits the sheet), and draw(g, w, h, o).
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
    var size = spec.page ? [PAPER.pagePx, Math.round(PAPER.pagePx * spec.page[1] / spec.page[0])] :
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

  NOEL.desk3d.paper = { print: print, sheet: sheet };
})();
