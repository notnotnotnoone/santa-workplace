/*
 * core/desk3d/bites.js: a cookie you can take bites out of (Jeremy's note: eat it bite by bite, not shrink it).
 * The plate's cookies are a Blender model (tools/models/treat-plate.py), which can't lose a bite. When Santa picks one up,
 * treats.js swaps it for one of these, built the same way in the same place: the model's outline (a 3 cm circle, the top
 * cookie with its bite and tooth marks) extruded 1.18 cm thick with every edge rounded, and its chocolate chips where the
 * model put them (the same seeded random). Each bite cuts the outline again; a chip a bite reaches is eaten with it.
 * Every bite's shape is built when the cookie is picked up (build()), so a bite only swaps geometry.
 * Shading: the model's is baked in Blender; this one is shaded from its normals (top light, sides darker, the bottom
 * darker still, the fresh inside of a bite a little lighter), into the same shared vertex-coloured material.
 * Bites are circles in the outline's plane (the model's: Blender's XY, which is three.js (x, 0, -y) on the cookie):
 * { angle, dist, r }: centred `dist` from the middle along `angle`, radius `r`, with the model's tooth marks.
 */
(function () {
  'use strict';

  var style = NOEL.desk3d.style;

  // tools/models/treat-plate.py's numbers.
  var COOKIE = { r: 0.03, thick: 0.0118, bevel: 0.0028 };
  var MODEL_BITE = { angle: 0.5, dist: 0.03, r: 0.012 };
  var CHIP = { profile: [[0.0044, -0.0008], [0.0033, 0.0011], [0, 0.0017]], per: 7, spread: 0.7, sides: 5 };
  var ON = 0.0099; // the plate's top
  // Each cookie: darker?, bitten?, where (x, y, z on the plate), turn, tilt (x, z), chip seed.
  var LAYOUT = [
    [false, false, [-0.024, ON, 0.012], 0.3, [0, 0], 40],
    [true, false, [0.026, ON, 0.006], 1.2, [0, 0], 41],
    [false, false, [0.0, ON, -0.03], 2.0, [0, 0], 42],
    [false, true, [0.004, ON + 0.0105, -0.004], -2.37, [0.1, -0.12], 43]
  ];
  var TONE = { top: 0.95, side: 0.8, bottom: 0.55, inside: 1.1, chip: 0.2, dark: 0.62 };
  var OUTLINE = { samples: 72, teeth: 0.07 }; // directions round the cookie; tooth marks' depth (share of a bite's radius)
  /*
   * The three bites Santa takes, in where they land as he holds it (degrees round its face, 90: the top edge, the one
   * nearest his mouth), how far out their middle is and how big they are (shares of the cookie's radius). The fourth
   * bite takes the rest. The already-bitten cookie is held turned so its old bite shows at the upper left (`held`).
   */
  var EAT = [{ at: 90, dist: 1, r: 0.4 }, { at: 52, dist: 1, r: 0.42 }, { at: 118, dist: 0.8, r: 0.5 }];
  var HELD = { oldBite: 150 }; // degrees round its face where the model's own bite shows

  var tmp = { e: new THREE.Euler(0, 0, 0, 'YXZ'), q: new THREE.Quaternion(), v: new THREE.Vector3(), n: new THREE.Vector3() };

  /* The model's seeded random (Park-Miller), so the chips land where they did. */
  function random(seed) {
    var state = seed;
    return function () { state = state * 16807 % 2147483647; return (state - 1) / 2147483646; };
  }

  function wrap(a) { a %= Math.PI * 2; return a < 0 ? a + Math.PI * 2 : a; }
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  /*
   * How far from the middle, along the direction (dx, dy), the bite `b` begins, or null if that way misses it. Its
   * radius wobbles with the tooth marks: three across the part of its edge that lies in the cookie (as the model's).
   */
  function cut(b, dx, dy) {
    var cx = Math.cos(b.angle) * b.dist, cy = Math.sin(b.angle) * b.dist;
    var cc = cx * cx + cy * cy, dc = dx * cx + dy * cy;
    var cosH = (cc + b.r * b.r - COOKIE.r * COOKIE.r) / (2 * Math.sqrt(cc) * b.r);
    var h = cosH <= -1 ? Math.PI : Math.acos(Math.min(1, cosH)); // half the bite's edge inside the cookie, seen from its middle
    var rr = b.r, t = null;
    for (var i = 0; i < 3; i++) {
      var disc = dc * dc - cc + rr * rr;
      if (disc < 0) return null;
      t = dc - Math.sqrt(disc);
      if (t <= 0) return null;
      var s = wrap(Math.atan2(dy * t - cy, dx * t - cx) - (b.angle + Math.PI - h)) / (2 * h);
      rr = b.r * (1 + OUTLINE.teeth * Math.cos(6 * Math.PI * Math.min(1, s)));
    }
    return t;
  }

  /* The cookie's outline with `bites` taken out: OUTLINE.samples points [x, y], round its middle. */
  function outline(bites) {
    var pts = [];
    for (var k = 0; k < OUTLINE.samples; k++) {
      var a = 2 * Math.PI * k / OUTLINE.samples, dx = Math.cos(a), dy = Math.sin(a), r = COOKIE.r;
      for (var j = 0; j < bites.length; j++) {
        var t = cut(bites[j], dx, dy);
        if (t !== null && t < r) r = t;
      }
      pts.push([dx * r, dy * r]);
    }
    return pts;
  }

  /* How far round its face cookie `i` is turned as Santa holds it (radians; see EAT). */
  function held(i) { return LAYOUT[i][1] ? HELD.oldBite * Math.PI / 180 - MODEL_BITE.angle : 0; }

  /* Cookie `i`'s bites, in its outline's plane: the model's own (if it has one), then the three of EAT. */
  function bites(i) {
    var out = LAYOUT[i][1] ? [MODEL_BITE] : [];
    var turn = held(i);
    EAT.forEach(function (b) {
      out.push({ angle: b.at * Math.PI / 180 - turn, dist: b.dist * COOKIE.r, r: b.r * COOKIE.r });
    });
    return out;
  }

  /* Joins the extrusion's matching corners so its rounded edges shade smooth, then shades it (TONE). */
  function shaded(raw, dark) {
    var pos = raw.attributes.position;
    var seen = new Map(), verts = [], index = [];
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var key = Math.round(x * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5);
      var at = seen.get(key);
      if (at === undefined) { at = verts.length / 3; seen.set(key, at); verts.push(x, y, z); }
      index.push(at);
    }
    raw.dispose();
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    var n = g.attributes.normal, count = verts.length / 3;
    var colour = new Float32Array(count * 4); // four channels, as the model's, so it draws with the same shader
    var edge = COOKIE.r + COOKIE.bevel - 0.0012; // nearer the middle than this, a side is a bite's inside
    for (var v = 0; v < count; v++) {
      var ny = n.getY(v);
      var wall = Math.hypot(verts[3 * v], verts[3 * v + 2]) < edge ? TONE.inside : TONE.side;
      var tone = ny >= 0 ? wall + (TONE.top - wall) * smooth(0.35, 0.9, ny) : wall + (TONE.bottom - wall) * smooth(0.35, 0.9, -ny);
      tone *= dark ? TONE.dark : 1;
      colour[4 * v] = colour[4 * v + 1] = colour[4 * v + 2] = tone;
      colour[4 * v + 3] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 4));
    g.computeBoundingSphere();
    return g;
  }

  /* The cookie's body for an outline: extruded and rounded as the model's, centred on itself, its faces up and down. */
  function body(pts, dark) {
    var shape = new THREE.Shape(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    var depth = COOKIE.thick - 2 * COOKIE.bevel;
    var raw = new THREE.ExtrudeGeometry(shape, {
      depth: depth, bevelEnabled: true, bevelThickness: COOKIE.bevel, bevelSize: COOKIE.bevel, bevelOffset: 0,
      bevelSegments: 2, curveSegments: 1, steps: 1
    });
    raw.translate(0, 0, -depth / 2);
    raw.rotateX(-Math.PI / 2); // the outline's (x, y) to (x, 0, -y); the faces to +y and -y
    return shaded(raw, dark);
  }

  function chipGeometry() {
    var g = new THREE.LatheGeometry(CHIP.profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), CHIP.sides);
    var colour = new Float32Array(g.attributes.position.count * 4);
    for (var i = 0; i < colour.length; i += 4) { colour[i] = colour[i + 1] = colour[i + 2] = TONE.chip; colour[i + 3] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 4));
    g.deleteAttribute('uv');
    return g;
  }

  /* Where cookie `i` lies on the plate (its middle, and its turn and tilt), in the plate's space. */
  function place(object, i) {
    var L = LAYOUT[i];
    object.quaternion.setFromEuler(tmp.e.set(L[4][0], L[3], L[4][1], 'YXZ'));
    object.position.set(0, COOKIE.thick / 2, 0).applyQuaternion(object.quaternion).add(tmp.v.fromArray(L[2]));
  }

  /* The model's chip spots for cookie `i`, [x, y] in its outline's plane (the model's skip rules, the same random). */
  function chipSpots(i) {
    var L = LAYOUT[i], top = LAYOUT[3], rnd = random(L[5]), out = [];
    tmp.q.setFromEuler(tmp.e.set(L[4][0], L[3], L[4][1], 'YXZ'));
    for (var k = 0; k < CHIP.per; k++) {
      var a = rnd() * 2 * Math.PI, d = Math.sqrt(rnd()) * COOKIE.r * CHIP.spread;
      var x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (L[1] && Math.hypot(x - Math.cos(MODEL_BITE.angle) * COOKIE.r, y - Math.sin(MODEL_BITE.angle) * COOKIE.r) < MODEL_BITE.r + 0.005) continue;
      if (!L[1]) { // hidden under the top cookie on the plate: the model leaves it out
        tmp.v.set(x, 0, -y).applyQuaternion(tmp.q).add(tmp.n.fromArray(L[2]));
        if (Math.hypot(tmp.v.x - top[2][0], tmp.v.z - top[2][2]) < COOKIE.r + COOKIE.bevel + 0.004) continue;
      }
      out.push([x, y]);
    }
    return out;
  }

  function under(spot, cuts) {
    return cuts.some(function (b) {
      return Math.hypot(spot[0] - Math.cos(b.angle) * b.dist, spot[1] - Math.sin(b.angle) * b.dist) < b.r + 0.003;
    });
  }

  /*
   * Builds cookie `i` (LAYOUT) as Santa holds it, in its own space (place() puts it on the plate). Returns
   * { group, body, chips, stages, chipsLeft, stage, show(stage), bitePoint(k, out), dispose() }: stages[s] is its body
   * after s of the three bites (0: as on the plate), chipsLeft[s] which chips are left then; bitePoint(k) the middle of
   * bite k's edge in its own space (where the crumbs fly from).
   */
  function build(i) {
    var L = LAYOUT[i], all = bites(i), first = L[1] ? 1 : 0;
    var material = style.material('frame', { vertexColors: true }); // the plate's cookies' own
    var stages = [], chipsLeft = [];
    var spots = chipSpots(i);
    for (var s = 0; s <= EAT.length; s++) {
      var cuts = all.slice(0, first + s);
      stages.push(body(outline(cuts), L[0]));
      chipsLeft.push(spots.map(function (p) { return !under(p, cuts); }));
    }
    var group = new THREE.Group();
    group.name = 'cookie';
    var mesh = new THREE.Mesh(stages[0], material);
    mesh.userData.decoration = 'cookies';
    group.add(mesh);
    var chipGeo = chipGeometry();
    var chips = spots.map(function (p) {
      var chip = new THREE.Mesh(chipGeo, material);
      chip.position.set(p[0], COOKIE.thick / 2, -p[1]);
      chip.userData.decoration = 'cookies';
      group.add(chip);
      return chip;
    });
    var made = {
      group: group, body: mesh, chips: chips, stages: stages, chipsLeft: chipsLeft, stage: 0,
      show: function (stage) {
        made.stage = stage;
        mesh.geometry = stages[stage];
        chips.forEach(function (c, k) { c.visible = chipsLeft[stage][k]; });
      },
      bitePoint: function (k, out) {
        var b = all[first + Math.min(k, EAT.length - 1)];
        var reach = Math.max(0, b.dist - b.r); // where the bite's edge crosses its own line to the middle
        return out.set(Math.cos(b.angle) * reach, COOKIE.thick / 2, -Math.sin(b.angle) * reach);
      },
      dispose: function () {
        stages.forEach(function (g) { g.dispose(); });
        chipGeo.dispose();
      }
    };
    return made;
  }

  /* Which LAYOUT cookie each of the plate's split cookies is (treats.js splits the model): the nearest, across the plate. */
  function match(meshes) {
    return meshes.map(function (m) {
      var best = 0, gap = Infinity;
      LAYOUT.forEach(function (L, i) {
        var d = Math.hypot(m.position.x - L[2][0], m.position.z - L[2][2]);
        if (d < gap) { gap = d; best = i; }
      });
      return best;
    });
  }

  NOEL.desk3d.cookie = {
    COOKIE: COOKIE, LAYOUT: LAYOUT, EAT: EAT,
    outline: outline, bites: bites, held: held, build: build, place: place, match: match
  };
})();
