/*
 * core/desk3d/decorations.js: the Decorations, the busy desk of a Santa hard at work. Daniel-owned.
 * PLACES says where each piece stands. Solid pieces are Blender models (models.js), each loaded once per build and
 * cloned for every copy (some in another palette colour); one whose model can't load warns once and falls back to its
 * code-built stand-in (the tree and the presents: objects.js's old placeholders), or is left out if it has none. Paper
 * is made in code (paper.js): the letter is its written sheet under the ink pot and quill model, and keeps its sheet
 * if that model can't load; the wrapping, the kids' letters, Santa's list and the tags are paper.js's goods. A piece
 * with no builder yet (or whose builder makes nothing) is skipped.
 * Making way: a raised piece is left out when its top view overlaps a Spot an Object has taken (the Spot turned with
 * it, reaching forward over its name), so an App that lands on a cluttered Spot stays in clear view. Flat paper may lie
 * under Objects, so it always stays: anything under 1.2 cm tall, and the paper lying on the desk whatever its curl or
 * stack (the wrapping sheets, offcuts, tags and kids' letters; the roll and Santa's list are measured like the rest,
 * the roll with a margin of its own: see MAKE_WAY).
 * So do the pieces on the side Spots (the presents): those Spots are reserved for Decorations, so no Object ever lands
 * there, and a neighbour's generous zone must not empty them. The check's occlusion rays (from the Seat, with this
 * roster and with every Spot filled) make sure no piece that stays hides an Object or a name. Making way needs each
 * piece's real size, so it is decided as each piece arrives.
 * Decorations never pick like Objects: no slotId, no label. A few can be used all the same (the snow globe, the
 * cookies, the milk and the mug: picking.js hands a click on one to NOEL.desk3d.pieces, which globe.js and treats.js
 * fill); piece(name) and effect(name) give them the piece on the desk and its moving part. Their effects (the mug's
 * steam, the snow drifting in the globe, and the snowstorm a shake stirs up) run on the scene's frame, so they stop
 * with the desk while an App is open and carry on from there; under reduced motion they hold still.
 * Units are metres; the desk top is at y 0.75.
 */
(function () {
  'use strict';

  var style = NOEL.desk3d.style;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var DESK = 0.75; // where a piece on a side Spot stands

  /*
   * Where everything stands (as approved in the preview): at [x, y, z] (y: the surface, desk 0.75, sill 0.84; flat
   * paper a hair above, each layer its own height) turned rotY, or on a side Spot. opts go to the builder. Writing on
   * the left, wrapping on the right, a snack at the back; low and flat things toward the front, taller ones toward the
   * back. Nothing hides an Object or lies over a name (the check casts rays from the Seat to make sure). A few pieces
   * stand a few cm from the preview's place, so they stay clear of an Object's Spot and its name (with this roster and
   * with every Spot filled) or, near a Toy Spot, make way for a Toy there: the second pencil, the tape, the gold spool
   * and bow, both wrapping sheets, the kids' letters, the cookies and the milk.
   */
  var PLACES = [
    // the five from the plan, bigger
    { name: 'mug', at: [0.38, 0.75, 0.42], rotY: -0.45 },
    { name: 'tree', at: [-1.75, 0, -0.45], rotY: -0.2, tall: 2.4, wide: 0.7 }, // a huge tree on the floor, left of the desk
    { name: 'snow-globe', at: [0.98, 0.75, -0.26], rotY: 0 }, // on the desk, back right
    { name: 'presents', spot: 'sideLeft', opts: { variant: 0 } },
    { name: 'presents', spot: 'sideRight', opts: { variant: 1 } },
    { name: 'letter', at: [-0.37, 0.75, 0.28], rotY: 0.22 },
    // writing: Santa's list running off the front edge, the kids' letters, drafts and pencils
    { name: 'santas-list', at: [0.06, 0.75, 0.15], rotY: 0.02, opts: { edge: 0.45 } },
    { name: 'kids-letters', at: [-0.5, 0.75, -0.12], rotY: 0.2 }, // clear of toy6's name
    { name: 'crumpled-paper', at: [-0.6, 0.75, 0.47], opts: { radius: 0.034, seed: 3 } },
    { name: 'crumpled-paper', at: [-0.07, 0.75, 0.46], opts: { radius: 0.03, seed: 8, colour: 'letter' } },
    { name: 'crumpled-paper', at: [-0.52, 0.75, 0.3], opts: { radius: 0.032, seed: 13 } },
    { name: 'crumpled-paper', at: [0.34, 0.75, 0.27], opts: { radius: 0.03, seed: 21, print: 'dots' } },
    { name: 'pencil', at: [-0.64, 0.75, 0.36], rotY: 0.25, opts: { colour: 'bulbGold' } },
    { name: 'pencil', at: [0.2, 0.75, 0.49], rotY: -0.25, opts: { colour: 'giftGreen' } }, // before toy1's name
    // wrapping: the roll and its sheet, cut sheets and offcuts, ribbon, scissors, tape, loose bows and tags
    { name: 'wrapping-roll', at: [0.47, 0.7502, -0.25], rotY: 0.06, opts: { print: 'dots' } },
    { name: 'wrapping-sheet', at: [0.92, 0.7504, -0.14], rotY: 0.35, // clear of app8's name
      opts: { print: 'stripes', size: [0.3, 0.26] } },
    { name: 'wrapping-sheet', at: [-1.0, 0.7504, -0.4], rotY: 0.25, // behind app7's name, turned like it
      opts: { print: 'stars', size: [0.28, 0.24] } },
    { name: 'offcut', at: [0.21, 0.7508, 0.21], rotY: 0.4,
      opts: { print: 'candy', points: [[-0.06, -0.02], [0.07, -0.035], [0.05, 0.03]] } },
    { name: 'offcut', at: [0.33, 0.7516, 0.0], rotY: -0.3,
      opts: { print: 'stars', points: [[-0.07, -0.012], [0.07, -0.016], [0.068, 0.01], [-0.066, 0.016]] } },
    { name: 'offcut', at: [0.12, 0.7508, -0.06], rotY: 0.9,
      opts: { print: 'stripes', points: [[-0.04, -0.03], [0.05, -0.025], [0.035, 0.03], [-0.03, 0.025]] } },
    { name: 'scissors', at: [-0.62, 0.7505, -0.50], rotY: 0.5 },
    { name: 'tape', at: [0.18, 0.75, 0.14], rotY: -0.3 }, // makes way for a Toy on toy3
    { name: 'ribbon-spool', at: [0.59, 0.7516, 0.03], opts: { colour: 'gold' } }, // clear of app3
    { name: 'ribbon-spool', at: [0.50, 0.7514, 0.03], opts: { colour: 'giftGreen' } },
    { name: 'ribbon-spool', at: [0.23, 0.75, -0.18], rotY: 0.4, opts: { colour: 'red', onEdge: true } },
    { name: 'curly-ribbon', at: [0.54, 0.7514, 0.12], rotY: -2.89, opts: { colour: 'giftGreen' } },
    { name: 'bow', at: [0.37, 0.7514, 0.01], rotY: 0.2, opts: { colour: 'gold' } }, // makes way for a Toy on toy3
    { name: 'bow', at: [0.03, 0.75, 0.24], rotY: -0.4, opts: { colour: 'giftGreen' } },
    { name: 'gift-tag', at: [0.3, 0.7518, -0.04], rotY: 0.5 },
    { name: 'gift-tag', at: [-0.12, 0.7508, 0.08], rotY: -0.7, opts: { colour: 'letter', string: 'gold' } },
    // a snack at the back: cookies (one bitten), milk, candy canes
    { name: 'cookies', at: [-0.22, 0.75, 0.46], rotY: 0 }, // clear of app1
    { name: 'milk', at: [-0.02, 0.75, 0.36] }, // beside the plate, as before
    { name: 'candy-cane', at: [-0.77, 0.75, -0.14], rotY: 0.5 },
    { name: 'candy-cane', at: [0.215, 0.75, 0.36], rotY: 0.0 }
  ];

  /*
   * How each piece is made: `model` names its Blender model, and `part(opts)` the one root object of it to use (the
   * rest is left over); `tint` is the palette colour of the model's recolourable part, which opts.colour swaps for
   * another shared one; `build(opts)` makes it in code, or stands in when the model can't load (with neither, or when
   * it returns null, the piece is left out); `around(model, opts)` makes the piece around its model (null when the
   * model can't load); `effect(group)` adds what moves; `flat: true` says it lies on the desk and `margin` replaces
   * MAKE_WAY.margin for it (see MAKE_WAY). A PLACES name missing here is skipped until its builder arrives.
   */
  var BUILDERS = {
    mug: { model: 'mug', effect: mugSteam },
    tree: { model: 'tree', build: NOEL.desk3d.placeholderTree, around: treeDetail },
    'snow-globe': { model: 'snow-globe', effect: globeSnow },
    presents: { model: 'presents', part: function (opts) { return 'presents-' + (opts.variant || 0); },
      build: NOEL.desk3d.placeholderPresents },
    letter: { model: 'ink-quill', around: letter },
    // writing
    'santas-list': paperGood('santas-list'),
    'kids-letters': paperGood('kids-letters', true),
    'crumpled-paper': { model: 'crumpled-paper', tint: 'snow', around: crumpled },
    pencil: { model: 'pencil', tint: 'bulbGold' },
    // wrapping
    'wrapping-roll': Object.assign(paperGood('wrapping-roll'), { margin: -0.05 }),
    'wrapping-sheet': paperGood('wrapping-sheet', true),
    offcut: paperGood('offcut', true),
    scissors: { model: 'scissors' },
    tape: { model: 'tape' },
    'ribbon-spool': { model: 'ribbon-spool', tint: 'gold', around: spool },
    'curly-ribbon': { model: 'curly-ribbon', tint: 'giftGreen' },
    bow: { model: 'bow', tint: 'gold' },
    'gift-tag': paperGood('gift-tag', true),
    // the snack
    cookies: { model: 'treat-plate' }, // its files avoid the word "cookie": cookie-banner blockers block them
    milk: { model: 'milk' },
    'candy-cane': { model: 'candy-cane' }
  };

  /*
   * The crumpled drafts: one Blender ball (made at `radius`, tools/models/crumpled-paper.py) scaled to opts.radius,
   * and turned by `turn` per seed (an odd seed mirrored too), so every ball looks its own. A ball of printed paper is
   * the print's ground colour (the model has no room for the print itself).
   */
  var CRUMPLED = { radius: 0.032, turn: 2.4 };
  var PRINT_GROUND = { dots: 'giftRed', stripes: 'giftGreen', stars: 'gold', candy: 'giftCream' };

  /* A ribbon spool standing on its rim (opts.onEdge): turned up onto it and centred, as the preview stood it. */
  var SPOOL_ON_EDGE = { at: [0, 0.0375, -0.01425], turn: Math.PI / 2 };

  var MAKE_WAY = {
    flat: 0.012,  // a piece whose top is less than this above its surface is flat (paper): it may lie under Objects;
                  // so is a piece whose builder says flat (paper lying on the desk: a cut sheet with a lifting corner,
                  // offcuts, tags, the stack of kids' letters), however high it rises
    margin: 0.03, // a raised piece's top view grows by this all round before it is tested against the taken Spots,
                  // unless its builder gives its own `margin`: the wrapping roll's box is mostly the flat sheet it has
                  // unrolled, out to the sheet's corners, so it counts 5 cm inside that box (it then keeps its place
                  // beside an App on app3, as approved, and still makes way for one on app5 or a Toy on toy3)
    label: 0.14   // a taken Spot's zone reaches this far beyond its footprint toward the Seat, over its name
  };

  /*
   * The mug's floating steam, exactly as approved in the preview: soft wisps rise off the coffee, quick at first then
   * lingering near the top, wandering, curling and turning over as they spread and fade. The numbers are in the
   * preview mug's units: it drew the mug STEAM_SCALE times bigger than these, so the steam has its own group scaled by
   * that at the mug's origin (its coffee at 0.082 is the Blender mug's, at about 0.147 m).
   */
  var STEAM = {
    count: 13,
    from: 0.082,     // the coffee
    rise: 0.12,
    life: 4.6,       // seconds per wisp
    size: [0.03, 0.092],
    stretch: 1.55,   // young wisps are taller than wide; they round out as they spread
    peak: 0.25,      // each wisp's most opaque; they overlap
    wander: 0.022,   // sideways drift
    curl: 0.014,     // radius of a wisp's slow curl
    spin: 0.9,       // how far a wisp turns over its life (radians)
    still: 2.4       // the moment shown under reduced motion
  };
  var STEAM_SCALE = 1.8;

  /*
   * The snow drifting in the globe, as approved in the preview: a few dozen flakes falling slowly and swirling round
   * inside the glass, fading in near its top and out at the snow mound. Each is a little six-armed snowflake (one of
   * four drawings, FLAKES) turning slowly as it falls, and tumbling with the storm. In the preview globe's units, as
   * the steam is: they have their own group scaled SNOW_SCALE at the globe's origin. The glass and the mound are
   * tools/models/snow-globe.py's.
   */
  var SNOW = {
    count: 36,
    size: 0.0055,    // flake diameter (a six-armed snowflake: flakeMaterial)
    spin: [0.4, 1.2], // rad/s each drifting flake turns, either way
    inside: 0.8,     // flakes stay within this fraction of the glass radius
    fall: 0.012,     // drifting down (per second)
    swirl: 0.25,     // rad/s round the globe's upright axis
    still: 2.0,      // the moment shown under reduced motion
    glass: 0.055,    // the glass's radius; its centre sits where the sphere meets the rim
    rim: { y: 0.0365, radius: 0.0475 },
    mound: { r: 0.0495, base: 0.036, rise: 0.0225 }, // its height at radius r: base + rise (1 - (r / mound.r)^2), near enough
    // A shake (stir(), globe.js) throws these extra flakes up through the glass; they whirl round and settle on the mound.
    storm: {
      count: 80,
      from: 0.33,      // thrown to between this share of the way up from the mound and the top
      swirl: [3, 7],   // rad/s round the upright axis as they are thrown, each its own
      decay: 1.2,      // 1/s: how fast the whirl dies away
      fall: 1.2,       // times the drift's speed they settle at, once the whirl has died
      dim: 0.3,        // the drifting flakes fade to this while the storm is up
      still: 2         // reduced motion: seconds the storm flakes take to fade where they are, without moving
    }
  };
  var SNOW_SCALE = 1.82;

  /*
   * The letter (the preview's, drawn 1.8 times bigger): a written sheet, its far end curling up, the ink pot and quill
   * model on it. The sheet carries a soft shadow under the quill and round the pot, as a model's baked shading would
   * (the quill and the paper are both near white; this is what tells them apart).
   */
  var LETTER = {
    size: [0.27, 0.378],
    curl: { far: 0.0324, near: 0.009, side: 0.0036 },
    pot: 0.0486,     // the ink pot's widest radius (it stands under the model's brass collar)
    shadow: {
      quill: 0.45,   // how dark, at most, under the quill
      pot: 0.4,      // and beside the pot
      reach: 0.0126, // how far the quill's shadow spreads
      potReach: 0.0162,
      near: 0.0036,  // the quill casts its full shadow up to this high above the paper, fading out by `fade`
      fade: 0.054
    }
  };

  var warned = Object.create(null); // models already warned about: once per page, however often they are built

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function smooth(a, b, x) {
    var t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }

  /* Seeded random, so every load (and every screenshot) is the same. */
  function random(seed) {
    return function () {
      seed = seed * 16807 % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  /* Rays pass through what is see-through (the steam), so it never blocks Pick up. */
  function seeThrough() {}

  /* A soft, irregular wisp: a few blurred blobs along a gentle S, on a canvas. Three of them, made once and shared. */
  var wispTextures = [];
  function wisp(i) {
    if (wispTextures[i]) return wispTextures[i];
    var px = 128;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = px;
    var g = canvas.getContext('2d');
    var rnd = random(31 + i * 17);
    g.filter = 'blur(5px)';
    for (var k = 0; k < 9; k++) {
      var t = k / 8;
      var x = px / 2 + Math.sin(t * Math.PI * 1.4 + i) * px * 0.1 + (rnd() - 0.5) * px * 0.08;
      var y = px * (0.24 + 0.52 * t);
      var r = px * (0.13 + 0.09 * Math.sin(Math.PI * t)) * (0.8 + 0.4 * rnd());
      var grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.5)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return (wispTextures[i] = texture);
  }

  /*
   * The steam's wisps in `group` (the preview mug's units). Returns the effect: update(now) poses every wisp at the
   * effects' time; values() is each wisp's height above the coffee, in metres.
   */
  function steam(group) {
    var rnd = random(42);
    var puffs = [];
    for (var i = 0; i < STEAM.count; i++) {
      // Each wisp has its own material (its own fade and turn), so these are not style's shared ones.
      var material = new THREE.SpriteMaterial({
        map: wisp(i % 3), color: style.palette.steam, transparent: true, depthWrite: false, opacity: 0
      });
      material.name = 'steamPuffs';
      var sprite = new THREE.Sprite(material);
      sprite.userData.effect = 'steam';
      sprite.raycast = seeThrough;
      group.add(sprite);
      puffs.push({
        sprite: sprite,
        phase: i / STEAM.count + (rnd() - 0.5) * 0.05,
        seed: rnd() * Math.PI * 2,
        seed2: rnd() * Math.PI * 2,
        turn: rnd() * Math.PI * 2,
        spin: (rnd() < 0.5 ? -1 : 1) * STEAM.spin * (0.6 + 0.4 * rnd()),
        x: (rnd() - 0.5) * 0.018,
        z: (rnd() - 0.5) * 0.014
      });
    }
    function update(t) {
      // a slow shared breeze, so the wisps lean together now and then
      var breezeX = 0.007 * Math.sin(t * 0.27) + 0.004 * Math.sin(t * 0.71 + 1.3);
      var breezeZ = 0.004 * Math.sin(t * 0.19 + 2.1);
      for (var j = 0; j < puffs.length; j++) {
        var p = puffs[j];
        var u = (t / STEAM.life + p.phase) % 1;
        var climb = 1 - Math.pow(1 - u, 2.4);    // quick off the coffee, then lingering near the top
        var reach = 0.25 + 0.75 * u;
        var drift = STEAM.wander * reach * (0.65 * Math.sin(Math.PI * 2 * 0.45 * u + p.seed) +
          0.35 * Math.sin(Math.PI * 2 * 1.1 * u + p.seed2));
        var curlAngle = p.turn + Math.PI * 1.1 * u;
        var curl = STEAM.curl * u;
        p.sprite.position.set(
          p.x * (1 - u) + drift + breezeX * u + curl * Math.cos(curlAngle),
          STEAM.from + STEAM.rise * climb,
          p.z * (1 - u) + 0.5 * drift + breezeZ * u + curl * Math.sin(curlAngle) * 0.6
        );
        var size = STEAM.size[0] + (STEAM.size[1] - STEAM.size[0]) * Math.pow(u, 0.8);
        p.sprite.scale.set(size, size * (STEAM.stretch - (STEAM.stretch - 1) * u), 1);
        p.sprite.material.rotation = p.spin * u + 0.25 * Math.sin(p.seed + u * 3);
        p.sprite.material.opacity = STEAM.peak * smooth(0, 0.28, u) * (1 - smooth(0.5, 1, u));
      }
    }
    return {
      name: 'steam',
      update: function (now) { update(now(STEAM.still)); },
      values: function () {
        return puffs.map(function (p) { return (p.sprite.position.y - STEAM.from) * STEAM_SCALE; });
      }
    };
  }

  /* The full-size Blender mug's steam: the preview's, in its own group at the preview's scale. */
  function mugSteam(mug) {
    var group = new THREE.Group();
    group.scale.setScalar(STEAM_SCALE);
    mug.add(group);
    return steam(group);
  }

  /* The flakes' one material, made once and shared through style (a soft round dot, faded per flake). */
  var flakes = null;
  /*
   * The four snowflake drawings, each six arms (radius 1: an arm's reach): arm length, line width (px), side branches
   * [where along the arm, length] at 60 degrees either side, a hexagon round the middle, a dot in it.
   */
  var FLAKES = [
    { arm: 1, width: 3, branches: [[0.45, 0.3], [0.72, 0.2]] },                // stellar
    { arm: 1, width: 3, branches: [[0.8, 0.16]], ring: 0.5 },                 // plate
    { arm: 1, width: 2.4, branches: [[0.3, 0.24], [0.55, 0.2], [0.8, 0.13]] }, // fern
    { arm: 0.85, width: 5, branches: [], dot: 0.16 }                          // star
  ];
  var ATLAS = { px: 128, cell: 64, reach: 27 }; // 2 x 2 drawings, each within `reach` px of its cell's middle

  /* Draws FLAKES[kind] round the origin, `r` px across each arm: a faint wide pass to soften it, then a crisp one. */
  function drawFlake(g, kind, r) {
    var f = FLAKES[kind];
    for (var pass = 0; pass < 2; pass++) {
      g.globalAlpha = pass ? 1 : 0.35;
      g.lineWidth = f.width + (pass ? 0 : 3);
      for (var i = 0; i < 6; i++) {
        g.save();
        g.rotate(i * Math.PI / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(f.arm * r, 0);
        f.branches.forEach(function (b) {
          var x = b[0] * r, l = b[1] * r;
          g.moveTo(x, 0); g.lineTo(x + l * 0.5, l * 0.866);
          g.moveTo(x, 0); g.lineTo(x + l * 0.5, -l * 0.866);
        });
        g.stroke();
        g.restore();
      }
      if (f.ring) {
        g.beginPath();
        for (var k = 0; k <= 6; k++) {
          var a = k * Math.PI / 3 + Math.PI / 6;
          g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * f.ring * r, Math.sin(a) * f.ring * r);
        }
        g.stroke();
      }
      if (f.dot) {
        g.beginPath();
        g.arc(0, 0, f.dot * r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  /*
   * The shader's flake: the stock points shader, with each flake turned by its `turn` and drawn from its own cell
   * (`flake`, 0..3) of the atlas.
   */
  var FLAKE_FRAGMENT = [
    '#if defined( USE_MAP ) || defined( USE_ALPHAMAP )',
    '  vec2 spun = gl_PointCoord - 0.5;',
    '  float tc = cos( vTurn ), ts = sin( vTurn );',
    '  spun = mat2( tc, ts, -ts, tc ) * spun;',
    '  vec2 cell = vec2( floor( mod( vFlake + 0.5, 2.0 ) ), floor( ( vFlake + 0.5 ) / 2.0 ) );',
    '  vec2 inCell = clamp( spun + 0.5, 0.0, 1.0 );',
    '  vec2 uv = vec2( ( cell.x + inCell.x ) * 0.5, 1.0 - ( cell.y + inCell.y ) * 0.5 );',
    '#endif',
    '#ifdef USE_MAP',
    '  diffuseColor *= texture2D( map, uv );',
    '#endif',
    '#ifdef USE_ALPHAMAP',
    '  diffuseColor.a *= texture2D( alphaMap, uv ).g;',
    '#endif'
  ].join('\n');

  /* The snow's material: white snowflakes (the palette's snow tints them), each turning on its own. */
  function flakeMaterial() {
    if (flakes) return flakes;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = ATLAS.px;
    var g = canvas.getContext('2d');
    g.strokeStyle = g.fillStyle = 'rgba(255,255,255,1)'; // a mask: the material's colour (style.palette.snow) tints it
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (var k = 0; k < FLAKES.length; k++) {
      g.save();
      g.translate(ATLAS.cell * (k % 2 + 0.5), ATLAS.cell * (Math.floor(k / 2) + 0.5));
      drawFlake(g, k, ATLAS.reach);
      g.restore();
    }
    var atlas = new THREE.CanvasTexture(canvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    flakes = new THREE.PointsMaterial({
      color: style.palette.snow, size: SNOW.size, map: atlas, transparent: true, depthWrite: false, vertexColors: true
    });
    flakes.onBeforeCompile = function (shader) {
      shader.vertexShader = 'attribute float flake;\nattribute float turn;\nvarying float vFlake;\nvarying float vTurn;\n' +
        shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n\tvFlake = flake;\n\tvTurn = turn;');
      shader.fragmentShader = 'varying float vFlake;\nvarying float vTurn;\n' +
        shader.fragmentShader.replace('#include <map_particle_fragment>', FLAKE_FRAGMENT);
    };
    flakes.customProgramCacheKey = function () { return 'snowFlakes'; };
    flakes.name = 'snowFlakes';
    return style.register('snowFlakes', flakes);
  }

  /*
   * The flakes in `group` (the preview globe's units). sortAt: the point they are sorted by among the see-through
   * things (a hair nearer the Seat than the glass's, so they draw just after it). Returns the effect: update(now, dt)
   * moves every flake to the effects' time; values() is each drifting flake's height inside the globe, in metres;
   * stir() throws up a snowstorm (SNOW.storm) and storm() says how much of it is showing.
   */
  function snow(group, sortAt) {
    var R = SNOW.glass * SNOW.inside;
    var centre = SNOW.rim.y + Math.sqrt(SNOW.glass * SNOW.glass - SNOW.rim.radius * SNOW.rim.radius);
    var top = centre + R * 0.92;
    var rnd = random(7);
    var drift = [];
    for (var i = 0; i < SNOW.count; i++) {
      drift.push({ at: Math.sqrt(rnd()) * 0.92, phi: rnd() * Math.PI * 2, offset: rnd(), speed: 0.75 + rnd() * 0.5, wob: rnd() * 6.28 });
    }
    var ST = SNOW.storm;
    var total = SNOW.count + ST.count;
    var throwRnd = random(11); // each shake throws them somewhere new
    var storm = { age: -1, flakes: [] }; // age: seconds since the last stir (-1: never stirred, or settled)
    for (var k = 0; k < ST.count; k++) storm.flakes.push({ y: 0, at: 0, phi: 0, spin: 0, speed: 1, alpha: 0, live: false });
    var positions = new Float32Array(total * 3);
    var colours = new Float32Array(total * 4);
    var kinds = new Float32Array(total);  // which snowflake each flake is (FLAKES)
    var turns = new Float32Array(total);  // and how far it has turned
    var spins = new Float32Array(SNOW.count); // a drifting flake's turn rate
    var flakeRnd = random(13);
    for (var p = 0; p < total; p++) { kinds[p] = p % FLAKES.length; turns[p] = flakeRnd() * Math.PI * 2; }
    for (var q = 0; q < SNOW.count; q++) {
      spins[q] = (SNOW.spin[0] + flakeRnd() * (SNOW.spin[1] - SNOW.spin[0])) * (flakeRnd() < 0.5 ? -1 : 1);
    }
    var turnAt = turns.slice(0, SNOW.count); // a drifting flake's turn at time 0
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 4)); // alpha fades a flake in at the top, out at the mound
    geo.setAttribute('flake', new THREE.BufferAttribute(kinds, 1));
    geo.setAttribute('turn', new THREE.BufferAttribute(turns, 1));
    geo.boundingSphere = new THREE.Sphere(sortAt, SNOW.glass);
    var points = new THREE.Points(geo, flakeMaterial());
    points.userData.effect = 'snow';
    points.raycast = seeThrough;
    var worldScale = new THREE.Vector3();
    // Points are sized in screen terms: keep a flake SNOW.size (times the globe's scale) at any field of view.
    points.onBeforeRender = function (renderer, scene, camera) {
      if (!camera.isPerspectiveCamera) return;
      points.getWorldScale(worldScale);
      points.material.size = SNOW.size * worldScale.x / Math.tan(camera.fov * Math.PI / 360);
    };
    group.add(points);

    function mound(r) {
      var k = clamp01(r / SNOW.mound.r);
      return SNOW.mound.base + SNOW.mound.rise * (1 - k * k);
    }

    /* Throws every storm flake to a fresh point in the glass's top part, whirling. */
    function stir() {
      for (var k = 0; k < storm.flakes.length; k++) {
        var f = storm.flakes[k];
        f.at = Math.sqrt(throwRnd()) * 0.95;
        var bottom = mound(f.at * R) + 0.004;
        f.y = bottom + (ST.from + (1 - ST.from) * throwRnd()) * (top - bottom);
        f.phi = throwRnd() * Math.PI * 2;
        f.spin = (ST.swirl[0] + throwRnd() * (ST.swirl[1] - ST.swirl[0])) * (throwRnd() < 0.5 ? -1 : 1);
        f.speed = 0.75 + throwRnd() * 0.5;
        f.alpha = 0;
        f.live = true;
      }
      storm.age = 0;
    }

    /* Moves the storm on by dt seconds; returns the share of its flakes still up (0 once it has settled). */
    function stepStorm(dt) {
      if (storm.age < 0) return 0;
      storm.age += dt;
      var whirl = Math.exp(-ST.decay * storm.age);
      var up = 0;
      for (var k = 0; k < storm.flakes.length; k++) {
        var f = storm.flakes[k];
        var j = SNOW.count + k;
        if (!f.live) { colours[4 * j + 3] = 0; continue; }
        var bottom = mound(f.at * R) + 0.004;
        if (reduceMotion.matches) {
          f.alpha = Math.max(0, 1 - storm.age / ST.still);
        } else {
          f.phi += f.spin * whirl * dt;
          turns[j] += f.spin * whirl * dt; // it tumbles as it whirls
          f.y -= SNOW.fall * ST.fall * f.speed * (1 - 0.6 * whirl) * dt;
          var u = (f.y - bottom) / (top - bottom);
          f.alpha = Math.min(1, storm.age / 0.12) * smooth(0, 0.15, u);
        }
        if (f.y <= bottom || f.alpha <= 0 && storm.age > 0.2) { f.live = false; f.alpha = 0; }
        else up++;
        var r = f.at * Math.sqrt(Math.max(0, R * R - (f.y - centre) * (f.y - centre)));
        positions[3 * j] = Math.sin(f.phi) * r;
        positions[3 * j + 1] = f.y;
        positions[3 * j + 2] = Math.cos(f.phi) * r;
        colours[4 * j] = colours[4 * j + 1] = colours[4 * j + 2] = 1;
        colours[4 * j + 3] = f.alpha;
      }
      if (!up) storm.age = -1;
      return up / storm.flakes.length;
    }

    function update(t, dt) {
      var up = stepStorm(dt > 0 ? Math.min(dt, 0.1) : 0);
      var dim = 1 - (1 - ST.dim) * up;
      for (var j = 0; j < drift.length; j++) {
        var f = drift[j];
        var bottom = mound(f.at * R) + 0.004;
        var range = top - bottom;
        var d = (f.offset * range + t * SNOW.fall * f.speed) % range;
        var y = top - d;
        var r = f.at * Math.sqrt(Math.max(0, R * R - (y - centre) * (y - centre)));
        var phi = f.phi + t * SNOW.swirl * f.speed + 0.25 * Math.sin(t * 0.7 + f.wob);
        positions[3 * j] = Math.sin(phi) * r;
        positions[3 * j + 1] = y;
        positions[3 * j + 2] = Math.cos(phi) * r;
        turns[j] = turnAt[j] + t * spins[j];
        var u = d / range;
        colours[4 * j] = colours[4 * j + 1] = colours[4 * j + 2] = 1;
        colours[4 * j + 3] = smooth(0, 0.12, u) * (1 - smooth(0.85, 1, u)) * dim;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.turn.needsUpdate = true;
    }
    return {
      name: 'snow',
      update: function (now, dt) { update(now(SNOW.still), dt); },
      values: function () {
        var out = [];
        for (var j = 0; j < drift.length; j++) out.push(positions[3 * j + 1] * SNOW_SCALE);
        return out;
      },
      stir: stir,
      /* How much of the storm shows: flakes visible, their mean height and the drifting flakes' (metres). */
      storm: function () {
        var shown = 0, sum = 0, driftSum = 0;
        for (var k = 0; k < storm.flakes.length; k++) {
          if (colours[4 * (SNOW.count + k) + 3] > 0.01) { shown++; sum += positions[3 * (SNOW.count + k) + 1]; }
        }
        for (var j = 0; j < drift.length; j++) driftSum += positions[3 * j + 1];
        return { shown: shown, meanHeight: shown ? sum / shown * SNOW_SCALE : 0, driftMean: driftSum / drift.length * SNOW_SCALE };
      }
    };
  }

  /*
   * The Blender globe's snow: the preview's, in its own group at the preview's scale, sorted just after the glass. The
   * globe's meshes and the snow then go into one `shaker` group (the effect's), so a shake moves glass and snow together.
   */
  function globeSnow(globe) {
    var group = new THREE.Group();
    group.scale.setScalar(SNOW_SCALE);
    globe.add(group);
    globe.updateMatrixWorld(true);
    var glass = null;
    globe.traverse(function (o) { if (o.isMesh && o.material.name === 'glass') glass = o; });
    var sortAt = new THREE.Vector3(0, SNOW.rim.y, 0);
    if (glass) { // where the glass is sorted (its bounding sphere's centre), in the snow's units
      if (!glass.geometry.boundingSphere) glass.geometry.computeBoundingSphere();
      group.worldToLocal(sortAt.copy(glass.geometry.boundingSphere.center).applyMatrix4(glass.matrixWorld));
    }
    sortAt.z += 0.002;
    var effect = snow(group, sortAt);
    var shaker = new THREE.Group();
    shaker.name = 'shaker';
    while (globe.children.length) shaker.add(globe.children[0]);
    globe.add(shaker);
    effect.shaker = shaker;
    return effect;
  }

  /*
   * How much light reaches the letter's sheet at (x, z), y above the desk, under its ink pot and quill `model`
   * (stand-ins.js sheet()): darker close under the quill (fading as it lifts off the paper) and round the pot.
   */
  function letterShade(model) {
    var S = LETTER.shadow;
    var quill = []; // the quill's points, [x, z, height], each once
    var seen = Object.create(null);
    var collar = new THREE.Box3();
    var p = new THREE.Vector3();
    model.updateMatrixWorld(true);
    model.traverse(function (o) {
      if (!o.isMesh) return;
      if (o.material.name === 'brass') collar.expandByObject(o);
      if (o.material.name !== 'quill') return;
      var pos = o.geometry.attributes.position;
      for (var i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        var key = p.x.toFixed(4) + ',' + p.y.toFixed(4) + ',' + p.z.toFixed(4);
        if (seen[key]) continue;
        seen[key] = true;
        quill.push([p.x, p.z, p.y]);
      }
    });
    var pot = collar.isEmpty() ? null : collar.getCenter(new THREE.Vector3());
    var far = 3 * S.reach; // beyond this the quill's shadow is nothing
    return function (x, z, y) {
      var under = 0;
      for (var k = 0; k < quill.length; k++) {
        var q = quill[k];
        var dx = x - q[0];
        var dz = z - q[1];
        if (dx > far || dx < -far || dz > far || dz < -far) continue;
        var d = Math.sqrt(dx * dx + dz * dz) / S.reach;
        under = Math.max(under, Math.exp(-d * d) * (1 - smooth(S.near, S.fade, q[2] - y)));
      }
      var light = 1 - S.quill * under;
      if (pot) {
        var dp = Math.max(0, Math.hypot(x - pot.x, z - pot.z) - LETTER.pot) / S.potReach;
        light *= 1 - S.pot * Math.exp(-dp * dp);
      }
      return light;
    };
  }

  /* Swaps the shared material `from` for the shared `to` on every mesh of `model` that has it. */
  function recolour(model, from, to) {
    if (!to || to === from) return;
    model.traverse(function (o) {
      if (!o.isMesh || o.material.name !== from) return;
      o.material = style.material(to, { vertexColors: !!o.geometry.attributes.color });
    });
  }

  /* A crumpled draft: the ball sized, turned and (odd seeds) mirrored for its seed, in a print's ground colour. */
  /*
   * The big floor tree's texture: tufts of needles in a few greens all over each tier, and little gold lights tucked
   * among them, as two instanced meshes added to the model (in its own units, tools/models/tree.py TIERS, so they
   * scale with it). A tree whose model can't load gets its code-built stand-in instead.
   */
  var TREE_TIERS = [{ r: 0.125, h: 0.12, y: 0.085 }, { r: 0.097, h: 0.105, y: 0.152 }, { r: 0.07, h: 0.09, y: 0.21 }];
  var TREE_DETAIL = { tufts: [190, 140, 95], lights: [22, 16, 10], tuft: [0.0075, 0.026], light: 0.0042,
    shades: [0.62, 0.78, 0.92, 1.12, 1.3] };

  function treeDetail(model, opts) {
    if (!model) return NOEL.desk3d.placeholderTree(opts);
    var seed = 7;
    function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var up = new THREE.Vector3(0, 1, 0);
    var dir = new THREE.Vector3();
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var pos = new THREE.Vector3();
    var one = new THREE.Vector3(1, 1, 1);
    var colour = new THREE.Color();
    var D = TREE_DETAIL;
    var nTufts = D.tufts.reduce(function (a, b) { return a + b; }, 0);
    var nLights = D.lights.reduce(function (a, b) { return a + b; }, 0);
    var tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(D.tuft[0], D.tuft[1], 5), style.material('pine'), nTufts);
    var lights = new THREE.InstancedMesh(new THREE.SphereGeometry(D.light, 8, 6), style.material('bulbGold'), nLights);
    var t = 0;
    var l = 0;
    /* A point on tier `c`'s cone at height share u and angle a, pushed `out` beyond its surface. */
    function onCone(c, u, a, out) {
      var r = c.r * (1 - u) + out;
      return pos.set(Math.cos(a) * r, c.y + u * c.h, Math.sin(a) * r);
    }
    TREE_TIERS.forEach(function (c, k) {
      for (var i = 0; i < D.tufts[k]; i++) {
        var u = Math.pow(rand(), 0.8) * 0.88;
        var a = rand() * Math.PI * 2;
        onCone(c, u, a, 0.002);
        dir.set(Math.cos(a), -0.35 - rand() * 0.5, Math.sin(a)).normalize(); // out and drooping
        q.setFromUnitVectors(up, dir);
        var s = 0.75 + rand() * 0.6;
        tufts.setMatrixAt(t, m.compose(pos, q, one.set(s, s, s)));
        tufts.setColorAt(t++, colour.setScalar(D.shades[Math.floor(rand() * D.shades.length)]));
      }
      for (var j = 0; j < D.lights[k]; j++) {
        onCone(c, 0.08 + rand() * 0.75, rand() * Math.PI * 2, 0.006);
        lights.setMatrixAt(l++, m.compose(pos, q.identity(), one.set(1, 1, 1)));
      }
    });
    tufts.instanceMatrix.needsUpdate = true;
    tufts.instanceColor.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
    model.add(tufts, lights);
    return model;
  }

  function crumpled(model, opts) {
    if (!model) return null;
    var seed = opts.seed || 0;
    if (opts.print) recolour(model, 'snow', PRINT_GROUND[opts.print]);
    model.scale.setScalar((opts.radius || CRUMPLED.radius) / CRUMPLED.radius);
    if (seed % 2) model.scale.x *= -1;
    model.rotation.y = seed * CRUMPLED.turn;
    return new THREE.Group().add(model);
  }

  /* A ribbon spool lying flat, or standing on its rim (opts.onEdge). */
  function spool(model, opts) {
    if (!model) return null;
    if (opts.onEdge) {
      model.rotation.x = SPOOL_ON_EDGE.turn;
      model.position.fromArray(SPOOL_ON_EDGE.at);
    }
    return new THREE.Group().add(model);
  }

  /*
   * A piece of paper made in code (paper.js goods[name]); left out while paper.js has no such good. `flat`: it lies on
   * the desk, so it counts as flat for making way however high its corner lifts or its stack rises.
   */
  function paperGood(name, flat) {
    return {
      flat: !!flat,
      build: function (opts) {
        var goods = NOEL.desk3d.paper.goods;
        return goods && goods[name] ? goods[name](opts) : null;
      }
    };
  }

  /* The letter: its written sheet, with the ink pot and quill on it (without them if their model can't load). */
  function letter(model) {
    var group = new THREE.Group();
    group.add(NOEL.desk3d.paper.sheet({
      size: LETTER.size, print: 'handwriting', curl: LETTER.curl, shade: model ? letterShade(model) : null
    }));
    if (model) group.add(model);
    return group;
  }

  /*
   * The top view a taken Spot keeps clear, as [x, z] corners: its footprint turned with it, reaching MAKE_WAY.label
   * further toward the Seat (its own +z, where the label lies) over its name.
   */
  function zoneOf(spot) {
    var w = spot.footprint[0] / 2;
    var d = spot.footprint[1] / 2;
    var c = Math.cos(spot.rotY);
    var s = Math.sin(spot.rotY);
    return [[-w, -d], [w, -d], [w, d + MAKE_WAY.label], [-w, d + MAKE_WAY.label]].map(function (p) {
      return [spot.x + p[0] * c + p[1] * s, spot.z - p[0] * s + p[1] * c]; // turned as Object3D.rotation.y turns
    });
  }

  /* A piece's top view, as [x, z] corners: its world bounding box, grown by `m` all round (shrunk, if negative). */
  function topView(box, m) {
    return [[box.min.x - m, box.min.z - m], [box.max.x + m, box.min.z - m], [box.max.x + m, box.max.z + m],
      [box.min.x - m, box.max.z + m]];
  }

  /* Whether two convex outlines of [x, z] corners overlap (touching counts): no edge of either one separates them. */
  function overlaps(a, b) {
    return !separates(a, b) && !separates(b, a);
  }

  function separates(edges, other) {
    for (var i = 0; i < edges.length; i++) {
      var p = edges[i];
      var q = edges[(i + 1) % edges.length];
      var nx = q[1] - p[1]; // the edge's normal
      var nz = p[0] - q[0];
      var a = extent(edges, nx, nz);
      var b = extent(other, nx, nz);
      if (a[1] < b[0] || b[1] < a[0]) return true;
    }
    return false;
  }

  /* The [min, max] of the corners measured along (nx, nz). */
  function extent(corners, nx, nz) {
    var lo = Infinity;
    var hi = -Infinity;
    corners.forEach(function (c) {
      var d = c[0] * nx + c[1] * nz;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    });
    return [lo, hi];
  }

  /* The world box around a placed piece's meshes, counted in `info` (the see-through steam doesn't count). */
  function measure(group, info) {
    var box = new THREE.Box3();
    var part = new THREE.Box3();
    group.updateMatrixWorld(true);
    group.traverse(function (o) {
      if (!o.isMesh) return;
      var g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(part.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
      info.meshes++;
      info.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    return box;
  }

  /*
   * Frees a piece left out (before it has any effect): its own geometry, not what it shares with its model's other
   * copies (`shared(geometry)`; the library frees that once nothing uses it). Its materials are style's shared ones.
   */
  function dispose(group, shared) {
    group.traverse(function (o) { if (o.isMesh && !shared(o.geometry)) o.geometry.dispose(); });
  }

  /*
   * One buildDecorations call's models: copy(name) loads each model once (models.load makes it new, with geometry of
   * its own) and resolves to a clone of it per piece, so a model used several times (spools, pencils, crumpled paper,
   * bows, candy canes) draws one geometry. shared(geometry) says whether it is one of theirs, and free(used) frees
   * every one of them not in `used` (the copies that made way, the parts nobody took), once every piece has settled.
   */
  function library() {
    var loaded = Object.create(null); // name -> Promise of the model
    var geometries = new Set();       // every loaded model's geometry
    return {
      copy: function (name) {
        if (!loaded[name]) {
          loaded[name] = NOEL.desk3d.models.load(name).then(function (model) {
            model.traverse(function (o) { if (o.isMesh) geometries.add(o.geometry); });
            return model;
          });
        }
        return loaded[name].then(function (model) { return model.clone(); });
      },
      shared: function (geometry) { return geometries.has(geometry); },
      free: function (used) {
        geometries.forEach(function (g) { if (!used.has(g)) g.dispose(); });
      }
    };
  }

  function warnModel(name, err) {
    if (warned[name]) return;
    warned[name] = true;
    console.warn('[NOEL] model ' + name + ' failed: ' + ((err && err.message) || err));
  }

  /* The root object `name` of a copy of a model, alone in a group of its own (the library frees the rest). */
  function partOf(model, name) {
    var part = model.getObjectByName(name);
    if (!part) throw new Error('it has no "' + name + '"');
    part.removeFromParent();
    var group = new THREE.Group();
    group.add(part);
    return group;
  }

  /*
   * A piece's group: a copy of its model from `models` (a library: or the part of it it uses, in its colour, and what
   * is made around it), else its stand-in, or built in code. Resolves to null if there is nothing to show.
   */
  function make(place, how, info, models) {
    var opts = place.opts || {};
    if (!how.model) return Promise.resolve().then(function () { return how.build(opts); });
    return models.copy(how.model).then(function (model) {
      return how.part ? partOf(model, how.part(opts)) : model;
    }).then(function (model) {
      info.model = true;
      if (how.tint) recolour(model, how.tint, opts.colour);
      return how.around ? how.around(model, opts) : model;
    }, function (err) {
      warnModel(how.model, err);
      if (how.around) return how.around(null, opts);
      return how.build ? how.build(opts) : null;
    });
  }

  /*
   * Builds every piece in PLACES that has a builder into `scene`, making way for the Objects on the Spots `slots`
   * (default: the roster) takes. Returns { ready, frame(dt), debug(), fx() }: ready resolves once every piece is on
   * the desk or left out (never rejects); frame runs the effects; debug() lists the pieces ({ name, model, built,
   * shown, at, triangles, meshes }; built: something was made for it, shown: it is on the desk; both final once
   * ready); fx() reads the effects ({ steam: each wisp's height above the coffee, snow: each flake's height inside the
   * globe, both in metres; storm: how many storm flakes show; time: the effects' clock in seconds }). piece(name) and
   * effect(name) give a piece on the desk and its effect (for globe.js and treats.js).
   */
  function buildDecorations(scene, slots) {
    var SPOTS = NOEL.desk3d.SPOTS;
    var zones = NOEL.desk3d.assignSpots(slots || NOEL.slots()).map(function (a) { return zoneOf(SPOTS[a.spot]); });
    var models = library();
    var used = new Set(); // the geometry of every piece on the desk
    var pieces = [];  // one entry per piece with a builder, in PLACES order
    var effects = []; // the moving parts of the pieces on the desk
    var shownGroups = Object.create(null);  // piece name -> its first copy on the desk
    var shownEffects = Object.create(null); // piece name -> that copy's effect
    var allGroups = Object.create(null);    // piece name -> every copy of it on the desk
    var clock = 0;    // the effects' clock (s): runs with the scene's frames, held under reduced motion

    /* The effects' time: the clock, or under reduced motion each effect's own still moment. */
    function now(still) {
      return reduceMotion.matches ? still : clock;
    }

    /*
     * Stands the piece in its place, then adds it, or leaves it out if it is raised and in a taken Spot's way (a piece
     * on a side Spot never makes way: see the top of this file).
     */
    function settle(group, place, how, info) {
      group.position.fromArray(info.at);
      group.rotation.y = place.spot ? SPOTS[place.spot].rotY : place.rotY || 0;
      if (place.tall) { // scaled up to stand `tall` metres high (the floor tree)
        var natural = new THREE.Box3().setFromObject(group);
        group.scale.multiplyScalar(place.tall / Math.max(natural.max.y - natural.min.y, 1e-3));
        if (place.wide) { group.scale.x *= place.wide; group.scale.z *= place.wide; } // slimmer, so it fits beside the desk
      }
      var box = measure(group, info);
      var flat = !!how.flat || box.max.y - info.at[1] < MAKE_WAY.flat;
      var outline = topView(box, how.margin === undefined ? MAKE_WAY.margin : how.margin);
      info.shown = flat || !!place.spot || !zones.some(function (zone) { return overlaps(zone, outline); });
      if (!info.shown) return dispose(group, models.shared);
      var effect = null;
      if (how.effect) {
        effect = how.effect(group);
        effect.update(now, 0);
        effects.push(effect);
      }
      (allGroups[place.name] = allGroups[place.name] || []).push(group);
      if (!shownGroups[place.name]) {
        shownGroups[place.name] = group;
        shownEffects[place.name] = effect;
      }
      group.traverse(function (o) {
        o.userData.decoration = place.name;
        if (o.isMesh) used.add(o.geometry);
      });
      scene.add(group);
    }

    var ready = Promise.all(PLACES.map(function (place) {
      var how = BUILDERS[place.name];
      if (!how) return null;
      var spot = place.spot && SPOTS[place.spot];
      var info = {
        name: place.name, model: false, built: false, shown: false,
        at: spot ? [spot.x, DESK, spot.z] : place.at.slice(),
        triangles: 0, meshes: 0
      };
      pieces.push(info);
      return make(place, how, info, models).then(function (group) {
        info.built = !!group;
        if (group) settle(group, place, how, info);
      }).catch(function (e) {
        console.error('[NOEL] decoration ' + place.name + ' could not be built', e);
      });
    })).then(function () {
      models.free(used);
    });

    function values(name) {
      var out = [];
      effects.forEach(function (e) { if (e.name === name) out.push.apply(out, e.values()); });
      return out;
    }

    return {
      ready: ready,
      frame: function (dt) {
        if (!reduceMotion.matches) clock += dt;
        for (var i = 0; i < effects.length; i++) effects[i].update(now, dt);
      },
      /* The piece `name` on the desk (its first copy), or null if it is left out or not here yet. */
      piece: function (name) { return shownGroups[name] || null; },
      /* Every copy of the piece `name` on the desk (the two candy canes); [] if none. */
      copies: function (name) { return (allGroups[name] || []).slice(); },
      /* That piece's effect (the globe's snow: { stir, storm, shaker, ... }), or null. */
      effect: function (name) { return shownEffects[name] || null; },
      debug: function () {
        return pieces.map(function (p) { return Object.assign({}, p, { at: p.at.slice() }); });
      },
      fx: function () {
        var storm = shownEffects['snow-globe'] ? shownEffects['snow-globe'].storm().shown : 0;
        return { steam: values('steam'), snow: values('snow'), storm: storm, time: clock };
      }
    };
  }

  NOEL.desk3d.buildDecorations = buildDecorations;
})();
