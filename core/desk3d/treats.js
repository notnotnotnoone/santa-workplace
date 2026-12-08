/*
 * core/desk3d/treats.js: Santa's snacks you can eat and drink, Minecraft style (Jeremy's fix list).
 * The cookies, the milk and the mug stay Decorations (decorations.js); a click on one (picking.js, NOEL.desk3d.pieces)
 * brings it up to Santa's mouth, just below the middle of the view:
 *   - Cookies, bite by bite in first person (Jeremy's note): the top cookie comes up off the plate and is held in
 *     front of Santa's face; it goes up to his mouth (just below the view), a bite comes out of it with a crunch and a
 *     spray of crumbs, and it comes back so you can see the bite; four times, the fourth taking the rest; then a small
 *     burp. One cookie per click. The cookie in hand is one that can lose bites (bites.js), swapped in for the plate's
 *     in its place. The crumbs fly out over the desk and stay where they land, until there are TREATS.crumbs.max of
 *     them (then the oldest is reused).
 *     When the plate is empty it fills itself again after TREATS.refill seconds, the cookies popping back one by one.
 *   - Candy canes, crunched from the straight end (either of the two on the desk; the one clicked): it comes up
 *     hook down, the straight end leaning toward Santa's mouth; four bites, each snapping a piece off with a crunch and a
 *     spray of red and white shards, the fourth taking the hook with it; then a small burp. The cane shortens by
 *     squashing its end onto a jagged bitten face (caneStages()), so its stripes show in the cut. Eaten, it is back in
 *     its place after TREATS.refill seconds, popping in as the cookies do.
 *   - Milk and coffee: the glass or mug comes up, tips toward Santa and is drunk in three gulps, a third of it per
 *     click, then goes back down exactly where it stood. Empty, it can't be drunk; after TREATS.refill seconds on the
 *     desk it fills itself again. The mug's steam hides while it is drunk, and while it is empty.
 * One snack at a time: while one is at the mouth (busy()), a click on the desk does nothing (picking.js). Everything runs on the scene's frames (at most
 * TREATS.maxStep per frame), so it waits while an App is open and carries on when it is put down. A snack at the mouth
 * has no glow (glow.js), nor does an empty plate, glass or mug.
 * The plate's cookies are one mesh in the model (tools/models/treat-plate.py); splitCookies() cuts it into one mesh per
 * cookie, each with its own chocolate chips. The milk is lowered by squashing its mesh toward the glass's floor, keeping
 * it inside the glass's flaring wall (tools/models/milk.py's profile). The mug's model has no inside below its
 * coffee, so an inside wall and floor are added before its coffee is lowered (tools/models/mug.py's numbers).
 * Reduced motion: nothing flies or bobs and no crumbs are thrown; the bites come out of the cookie where it lies on its
 * plate and the drink goes down where it stands, with the same sounds.
 */
(function () {
  'use strict';

  var TREATS = {
    lift: 0.42,          // seconds from the desk to the mouth
    down: 0.45,          // and from the mouth back down
    arc: 0.05,           // metres it rises above the straight line on the way
    maxStep: 1 / 20,     // the most a frame moves it on (seconds)
    bob: { amp: 0.007, rate: 3.1 }, // metres and bobs per second while eating or drinking
    refill: 4,           // seconds an empty plate, glass or mug waits on the desk before it fills again
    fill: 1.2,           // seconds a glass or mug takes to fill
    popGap: 0.25,        // seconds between the cookies popping back
    pop: 0.35,           // seconds each takes to pop back, springing a little past its size
    /*
     * The cookie, held in front of Santa's face. Poses in camera space: right, up, ahead of the eye (metres); `face`:
     * radians its face turns from lying flat toward the eye (pi / 2: square on; more: its top edge leans into the mouth).
     */
    cookie: {
      show: { at: [0.012, -0.05, 0.2], face: Math.PI / 2 - 0.2 }, // held up to look at
      bite: { at: [0, -0.058, 0.11], face: Math.PI / 2 + 0.55 },  // at the mouth, just below the view
      first: 0.2,     // seconds shown before the first bite
      approach: 0.24, // up to the mouth; the bite is taken on arrival
      linger: 0.08,   // at the mouth after a bite
      back: 0.3,      // back to show it
      hold: 0.32,     // shown, before the next bite
      bites: 4,       // the fourth takes the rest
      sway: { turn: 0.12, rate: 0.9, bob: 0.004 }, // while shown: turning a little either way (rad, per second) and bobbing (m)
      chomp: 0.08,    // a bite squeezes it this much for a moment
      crumbs: 9,      // crumbs a bite throws (the last one twice as many)
      burp: 0.35      // seconds after the last bite
    },
    /*
     * The candy cane, held hook down in front of Santa's face. `at`: where its bitten end is (camera space, as the
     * cookie's); `lean`: radians its top tips toward the eye; `roll`: radians it slants (positive: top to the right).
     * `cuts`: where each of the first three bites ends, along its straight (metres from its middle; the end is at
     * -0.0722); the fourth takes the rest. `teeth`: how jagged a bitten end is (m).
     */
    cane: {
      show: { at: [0.035, 0.04, 0.3], lean: 0.25, roll: -0.3 },
      bite: { at: [0, -0.058, 0.11], lean: 1.0, roll: -0.15 },
      first: 0.2, approach: 0.24, linger: 0.08, back: 0.3, hold: 0.32, bites: 4,
      sway: { turn: 0.1, rate: 0.9, bob: 0.004 },
      chomp: 0.06,
      crumbs: 7,
      burp: 0.35,
      cuts: [-0.042, -0.012, 0.022],
      teeth: 0.0025
    },
    milk: { at: [0.03, -0.07, 0.3], tilt: 0.95, gulps: [0.15, 0.55, 0.95], length: 1.25, sip: 1 / 3 },
    mug: { at: [0.04, -0.085, 0.34], tilt: 0.9, gulps: [0.15, 0.55, 0.95], length: 1.25, sip: 1 / 3 },
    drain: 0.5,          // radians it tips further as it empties
    crumbs: {
      max: 160,
      size: [0.0015, 0.0035], // metres across
      forward: [1.4, 2.0],    // m/s out over the desk
      up: [0.2, 0.6],         // m/s up
      side: 0.4,              // m/s either side, at most
      spin: 14,               // rad/s, at most
      gravity: 9.8,
      bounce: 0.25,           // a landing faster than 0.4 m/s bounces back up this much
      gone: 0.3,              // a crumb that misses the desk is let go once below this height
      chip: 0.2,              // the share of crumbs that are chocolate
      tones: [0.62, 1]        // a cookie crumb's shade, as the cookies' baked shading
    },
    desk: { top: 0.75, x: 1.2, z: [-0.6, 0.6] } // room.js's desk top
  };
  // tools/models/milk.py: the milk's profile runs from radius r0 at its floor (y base) to r1 at y top.
  var MILK = { base: 0.0108, top: 0.108, r0: 0.0332, r1: 0.0362 };
  // tools/models/mug.py: the coffee's surface (y top, radius r); the inside added below it (radius inside, from y floor
  // up to y wall, just under the model's own inside); the lowest the coffee goes (bottom), and its radius below the top.
  var COFFEE = { top: 0.1476, r: 0.0572, inside: 0.0566, floor: 0.022, wall: 0.1465, bottom: 0.024, low: 0.0562 };
  // tools/models/candy-cane.py, in three.js: its straight runs along x (middle at 0), its middle line CANE.r up, the
  // hook at +x curling toward +z.
  var CANE = { r: 0.0072, end: -0.0722 };
  var SPLIT = { big: 0.04, sameCookie: 0.006, reach: 0.034 }; // metres: a cookie's part; one cookie's parts; a chip's reach

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var style = NOEL.desk3d.style;

  /* Reused every frame. */
  var tmp = {
    v: new THREE.Vector3(), w: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(),
    q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), m: new THREE.Matrix4(), s: new THREE.Vector3(), c: new THREE.Color(),
    q2: new THREE.Quaternion(), bite: new THREE.Vector3()
  };
  var AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; } // in and out
  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function backOut(x) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function between(r, range) { return range[0] + r * (range[1] - range[0]); }
  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* Seconds from the cookie's arrival in front of Santa to its bite k (0-based; see TREATS.cookie). */
  function biteTime(cfg, k) { return cfg.first + cfg.approach + k * (cfg.approach + cfg.linger + cfg.back + cfg.hold); }

  /* How far toward the mouth the cookie is, `at` seconds after it arrives (0: held up, shown; 1: at the mouth). */
  function towardMouth(cfg, at) {
    var u = at - cfg.first;
    if (u < 0) return 0;
    var cycle = cfg.approach + cfg.linger + cfg.back + cfg.hold;
    var k = Math.floor(u / cycle), v = u - k * cycle;
    if (v < cfg.approach) return ease(v / cfg.approach);
    if (k >= cfg.bites - 1 || v < cfg.approach + cfg.linger) return 1;
    v -= cfg.approach + cfg.linger;
    return v < cfg.back ? 1 - easeOut(v / cfg.back) : 0;
  }

  /* ------------------------------------------------------------------ the plate's cookies */

  /* The mesh's islands (vertices joined by its triangles): { verts, box, centre }. */
  function islands(geometry) {
    var index = geometry.index;
    var pos = geometry.attributes.position;
    var n = pos.count;
    var parent = new Int32Array(n);
    for (var i = 0; i < n; i++) parent[i] = i;
    function find(a) { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; }
    for (var t = 0; t < index.count; t += 3) {
      var a = find(index.getX(t)), b = find(index.getX(t + 1)), c = find(index.getX(t + 2));
      parent[b] = a;
      parent[find(c)] = a;
    }
    var byRoot = Object.create(null);
    var out = [];
    for (var v = 0; v < n; v++) {
      var r = find(v);
      if (!byRoot[r]) out.push(byRoot[r] = { verts: [], box: new THREE.Box3(), centre: new THREE.Vector3() });
      byRoot[r].verts.push(v);
      byRoot[r].box.expandByPoint(tmp.v.fromBufferAttribute(pos, v));
    }
    out.forEach(function (p) { p.box.getCenter(p.centre); });
    return out;
  }

  /* The least-squares plane y = a x + b z + c through the island's vertices: a function of (x, z). */
  function planeOf(island, pos) {
    var n = island.verts.length, cx = island.centre.x, cz = island.centre.z;
    var xx = 0, xz = 0, zz = 0, xy = 0, zy = 0, sy = 0;
    island.verts.forEach(function (v) {
      var x = pos.getX(v) - cx, z = pos.getZ(v) - cz, y = pos.getY(v);
      xx += x * x; xz += x * z; zz += z * z; xy += x * y; zy += z * y; sy += y;
    });
    var det = xx * zz - xz * xz;
    var a = det ? (xy * zz - zy * xz) / det : 0;
    var b = det ? (zy * xx - xy * xz) / det : 0;
    var c = sy / n; // the centred x and z sum to (nearly) nothing
    return function (x, z) { return a * (x - cx) + b * (z - cz) + c; };
  }

  /* A new mesh of the triangles of `geometry` whose vertices are in `keep` (a Uint8Array mask), centred on itself. */
  function subMesh(source, keep) {
    var g = source.geometry;
    var remap = new Int32Array(g.attributes.position.count).fill(-1);
    var count = 0;
    for (var v = 0; v < remap.length; v++) if (keep[v]) remap[v] = count++;
    var geo = new THREE.BufferGeometry();
    Object.keys(g.attributes).forEach(function (name) {
      var src = g.attributes[name];
      var out = new src.array.constructor(count * src.itemSize);
      for (var v = 0; v < remap.length; v++) {
        if (remap[v] < 0) continue;
        for (var k = 0; k < src.itemSize; k++) out[remap[v] * src.itemSize + k] = src.array[v * src.itemSize + k];
      }
      geo.setAttribute(name, new THREE.BufferAttribute(out, src.itemSize, src.normalized));
    });
    var index = [];
    for (var t = 0; t < g.index.count; t += 3) {
      var a = g.index.getX(t);
      if (keep[a]) index.push(remap[a], remap[g.index.getX(t + 1)], remap[g.index.getX(t + 2)]);
    }
    geo.setIndex(index);
    geo.computeBoundingBox();
    var centre = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-centre.x, -centre.y, -centre.z);
    geo.computeBoundingSphere();
    var mesh = new THREE.Mesh(geo, source.material);
    mesh.name = 'cookie';
    mesh.position.copy(centre);
    mesh.userData.decoration = source.userData.decoration;
    return mesh;
  }

  /*
   * Cuts the plate's cookie mesh (all four cookies and their chips) into one mesh per cookie, in the order they are
   * eaten: the top one first, then the one nearest the Seat. Returns [{ mesh, top }] (top: the cookie's highest point,
   * in the mesh's space), or null if it doesn't find four cookies. Doesn't change `mesh`.
   */
  function splitCookies(mesh) {
    var g = mesh.geometry;
    if (!g.index) return null;
    var pos = g.attributes.position;
    var cookies = [];
    var chips = [];
    islands(g).forEach(function (p) {
      if (p.box.max.x - p.box.min.x < SPLIT.big) { chips.push(p); return; }
      var c = cookies.filter(function (k) { return Math.hypot(k.x - p.centre.x, k.z - p.centre.z) < SPLIT.sameCookie; })[0];
      if (!c) cookies.push(c = { x: p.centre.x, z: p.centre.z, parts: [] });
      c.parts.push(p);
    });
    if (cookies.length !== 4) return null;
    cookies.forEach(function (c) {
      var rim = c.parts.reduce(function (m, p) { return p.verts.length > m.verts.length ? p : m; });
      var topCap = c.parts.filter(function (p) { return p !== rim; }).reduce(function (m, p) {
        return !m || p.centre.y > m.centre.y ? p : m;
      }, null) || rim;
      c.surface = planeOf(topCap, pos);
      c.top = Math.max.apply(null, c.parts.map(function (p) { return p.box.max.y; }));
    });
    chips.forEach(function (chip) {
      var best = null, gap = Infinity;
      cookies.forEach(function (c) {
        if (Math.hypot(c.x - chip.centre.x, c.z - chip.centre.z) > SPLIT.reach) return;
        var d = Math.abs(chip.box.min.y - c.surface(chip.centre.x, chip.centre.z));
        if (d < gap) { gap = d; best = c; }
      });
      if (!best) best = cookies.reduce(function (m, c) {
        return Math.hypot(c.x - chip.centre.x, c.z - chip.centre.z) < Math.hypot(m.x - chip.centre.x, m.z - chip.centre.z) ? c : m;
      });
      best.parts.push(chip);
    });
    var highest = cookies.reduce(function (m, c) { return c.top > m.top ? c : m; });
    var order = [highest].concat(cookies.filter(function (c) { return c !== highest; }).sort(function (a, b) { return b.z - a.z; }));
    return order.map(function (c) {
      var keep = new Uint8Array(pos.count);
      c.parts.forEach(function (p) { p.verts.forEach(function (v) { keep[v] = 1; }); });
      return { mesh: subMesh(mesh, keep), top: c.top };
    });
  }

  /* ------------------------------------------------------------------ crumbs */

  /* A pool of crumbs drawn in `material`; colour(rnd, c) sets a new one's colour in c. */
  function makeCrumbs(scene, material, name, colour) {
    var C = TREATS.crumbs;
    var geo = new THREE.IcosahedronGeometry(0.5, 0); // 1 across, made lumpy below
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) { // the same corner moves the same way on every face, so it stays closed
      tmp.v.fromBufferAttribute(p, i);
      var h = Math.sin(tmp.v.x * 12.9898 + tmp.v.y * 78.233 + tmp.v.z * 37.719) * 43758.5453;
      tmp.v.multiplyScalar(0.75 + 0.5 * (h - Math.floor(h)));
      p.setXYZ(i, tmp.v.x, tmp.v.y, tmp.v.z);
    }
    geo.computeVertexNormals();
    var mesh = new THREE.InstancedMesh(geo, material, C.max);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.raycast = function () {}; // crumbs never get in the way of a click
    mesh.frustumCulled = false;     // they spread far from the geometry's own little bounds
    mesh.setColorAt(0, tmp.c.setRGB(1, 1, 1)); // its colours exist from the start, so the first bite draws it no differently
    mesh.count = 0;                 // slots in use (a crumb that fell off the desk leaves a zero-size gap)
    scene.add(mesh);
    var n = C.max;
    var crumbs = {
      mesh: mesh,
      p: new Float32Array(n * 3), vel: new Float32Array(n * 3), rot: new Float32Array(n * 3), spin: new Float32Array(n * 3),
      size: new Float32Array(n), state: new Uint8Array(n), // 0 free, 1 flying, 2 resting
      order: new Float64Array(n), born: 0, flying: 0, rnd: seeded(5), colour: colour
    };
    return crumbs;
  }

  function seeded(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  /* A slot for a new crumb: a free one, a new one, or else the oldest crumb lying on the desk. */
  function slot(cr) {
    for (var i = 0; i < cr.mesh.count; i++) if (cr.state[i] === 0) return i;
    if (cr.mesh.count < TREATS.crumbs.max) return cr.mesh.count++;
    var oldest = -1;
    for (var j = 0; j < cr.mesh.count; j++) {
      if (cr.state[j] === 2 && (oldest < 0 || cr.order[j] < cr.order[oldest])) oldest = j;
    }
    return oldest;
  }

  /* Throws `count` crumbs from around `at` (world), out over the desk from the Seat (camera basis: fwd, right). */
  function throwCrumbs(cr, count, at, radius) {
    var C = TREATS.crumbs;
    var r = cr.rnd;
    for (var k = 0; k < count; k++) {
      var i = slot(cr);
      if (i < 0) return;
      if (cr.state[i] !== 1) cr.flying++;
      cr.state[i] = 1;
      cr.order[i] = cr.born++;
      var ang = r() * Math.PI * 2, d = radius * Math.sqrt(r());
      tmp.v.copy(at).addScaledVector(tmp.right, Math.cos(ang) * d).addScaledVector(tmp.up, Math.sin(ang) * d);
      cr.p[3 * i] = tmp.v.x; cr.p[3 * i + 1] = tmp.v.y; cr.p[3 * i + 2] = tmp.v.z;
      var f = between(r(), C.forward), side = (r() * 2 - 1) * C.side;
      cr.vel[3 * i] = tmp.fwd.x * f + tmp.right.x * side;
      cr.vel[3 * i + 1] = between(r(), C.up);
      cr.vel[3 * i + 2] = tmp.fwd.z * f + tmp.right.z * side;
      for (var a = 0; a < 3; a++) { cr.rot[3 * i + a] = r() * 6.28; cr.spin[3 * i + a] = (r() * 2 - 1) * C.spin; }
      cr.size[i] = between(r(), C.size);
      cr.mesh.setColorAt(i, cr.colour(r, tmp.c));
      write(cr, i);
    }
    cr.mesh.instanceColor.needsUpdate = true;
    cr.mesh.instanceMatrix.needsUpdate = true;
  }

  function write(cr, i) {
    var s = cr.state[i] === 0 ? 0 : cr.size[i];
    tmp.e.set(cr.rot[3 * i], cr.rot[3 * i + 1], cr.rot[3 * i + 2], 'XYZ');
    tmp.q.setFromEuler(tmp.e);
    tmp.e.order = 'YXZ';
    tmp.v.set(cr.p[3 * i], cr.p[3 * i + 1], cr.p[3 * i + 2]);
    tmp.m.compose(tmp.v, tmp.q, tmp.s.set(s, s * 0.7, s));
    cr.mesh.setMatrixAt(i, tmp.m);
  }

  /* Moves the flying crumbs on: they fall, spin, land on the desk (one bounce) or fall away past its edge. */
  function stepCrumbs(cr, dt) {
    if (!cr.flying) return;
    var C = TREATS.crumbs, D = TREATS.desk;
    for (var i = 0; i < cr.mesh.count; i++) {
      if (cr.state[i] !== 1) continue;
      var j = 3 * i;
      var was = cr.p[j + 1];
      cr.vel[j + 1] -= C.gravity * dt;
      cr.p[j] += cr.vel[j] * dt; cr.p[j + 1] += cr.vel[j + 1] * dt; cr.p[j + 2] += cr.vel[j + 2] * dt;
      for (var a = 0; a < 3; a++) cr.rot[j + a] += cr.spin[j + a] * dt;
      var floor = D.top + cr.size[i] * 0.35;
      var over = Math.abs(cr.p[j]) < D.x && cr.p[j + 2] > D.z[0] && cr.p[j + 2] < D.z[1];
      if (over && cr.p[j + 1] <= floor && was >= floor - 1e-6) { // it came down through the desk's top this frame
        cr.p[j + 1] = floor;
        if (-cr.vel[j + 1] > 0.4) { // bounce once, losing most of its speed
          cr.vel[j + 1] = -cr.vel[j + 1] * C.bounce;
          cr.vel[j] *= 0.4; cr.vel[j + 2] *= 0.4;
          for (var b = 0; b < 3; b++) cr.spin[j + b] *= 0.4;
        } else {
          cr.state[i] = 2;
          cr.flying--;
        }
      } else if (cr.p[j + 1] < C.gone) {
        cr.state[i] = 0;
        cr.flying--;
      }
      write(cr, i);
    }
    cr.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ the glass and the mug */

  /* The milk: lowered by squashing it toward its floor, inside the glass's flaring wall. */
  function milkCup(group) {
    var milk = null;
    group.traverse(function (o) { if (o.isMesh && o.material.name === 'snow') milk = o; });
    if (!milk) return null;
    var pos = milk.geometry.attributes.position;
    var rest = pos.array.slice();
    function wall(y) { return MILK.r0 + (y - MILK.base) * (MILK.r1 - MILK.r0) / (MILK.top - MILK.base); }
    return {
      fill: function (level) {
        milk.visible = level > 0;
        for (var i = 0; i < pos.count; i++) {
          var x = rest[3 * i], y = rest[3 * i + 1], z = rest[3 * i + 2];
          if (y > MILK.base) {
            var ny = MILK.base + (y - MILK.base) * level;
            var k = wall(ny) / wall(y);
            x *= k; z *= k; y = ny;
          }
          pos.setXYZ(i, x, y, z);
        }
        pos.needsUpdate = true;
        milk.geometry.computeBoundingSphere();
        milk.geometry.computeBoundingBox();
      },
      steam: null
    };
  }

  /* The coffee: an inside for the mug, then its surface lowered into it. */
  function mugCup(group) {
    var coffee = null;
    var steam = null;
    group.traverse(function (o) {
      if (o.isMesh && o.material.name === 'coffee') coffee = o;
      if (o.userData.effect === 'steam' && !steam) steam = o.parent;
    });
    if (!coffee) return null;
    var inside = style.material('cream').clone(); // the mug's cream, seen from either side
    inside.side = THREE.DoubleSide;
    inside.name = 'mugInside';
    style.register('mugInside', inside);
    var wall = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, COFFEE.floor), new THREE.Vector2(COFFEE.inside, COFFEE.floor), new THREE.Vector2(COFFEE.inside, COFFEE.wall)
    ], 48), inside);
    wall.name = 'mugInside';
    wall.userData.decoration = coffee.userData.decoration;
    group.add(wall);
    return {
      fill: function (level) {
        coffee.visible = level > 0;
        coffee.position.y = (COFFEE.bottom + (COFFEE.top - COFFEE.bottom) * level) - COFFEE.top;
        var k = level >= 1 ? 1 : COFFEE.low / COFFEE.r;
        coffee.scale.set(k, 1, k);
      },
      steam: steam
    };
  }

  /* ------------------------------------------------------------------ the candy canes */

  /*
   * The cane `group`'s meshes, each with its geometry after every bite: [{ mesh, stages }], stages[0] its own (shared
   * with the model, never changed), stages[k] a copy with every point short of bite k's jagged edge squashed onto it,
   * facing out of the cut (so the stripes run into the bitten face).
   */
  function caneStages(group, cuts, teeth) {
    var out = [];
    group.traverse(function (o) {
      if (!o.isMesh) return;
      var src = o.geometry, stages = [src];
      cuts.forEach(function (cut) {
        var g = src.clone();
        var pos = g.attributes.position, nor = g.attributes.normal;
        for (var i = 0; i < pos.count; i++) {
          var x = pos.getX(i);
          if (x >= cut + teeth) continue;
          var edge = cut + teeth * (0.5 + 0.5 * Math.cos(3 * Math.atan2(pos.getY(i) - CANE.r, pos.getZ(i))));
          if (x >= edge) continue;
          pos.setX(i, edge);
          if (nor) nor.setXYZ(i, -1, 0, 0);
        }
        g.computeBoundingBox();
        g.computeBoundingSphere();
        stages.push(g);
      });
      out.push({ mesh: o, stages: stages });
    });
    return out;
  }

  /* ------------------------------------------------------------------ eating and drinking */

  function enable(sceneApi, decorations) {
    var scene = sceneApi.scene;
    var camera = sceneApi.camera;
    var crumbs = null;
    var shards = null; // the candy canes' crumbs: red and white
    var busy = null;  // the snack at the mouth: { name, cfg, thing, t, from, next, ... }
    var plate = null; // { group, cookies: [{ mesh, home, eaten, pop }], wait }
    var cups = {};    // 'milk' | 'mug' -> { group, level, wait, filling, fill, steam }
    var canes = (decorations.copies ? decorations.copies('candy-cane') : []).map(function (group) {
      return { group: group, home: { pos: group.position.clone(), quat: group.quaternion.clone() }, wait: -1, pop: -1 };
    });

    var plateGroup = decorations.piece('cookies');
    if (plateGroup) {
      var source = null;
      plateGroup.traverse(function (o) { if (o.isMesh && o.material.name === 'frame') source = o; });
      var split = source && NOEL.desk3d.cookie ? splitCookies(source) : null;
      if (split) {
        source.parent.remove(source);
        source.geometry.dispose();
        var layouts = NOEL.desk3d.cookie.match(split.map(function (c) { return c.mesh; }));
        plate = { group: plateGroup, wait: -1, cookies: split.map(function (c, i) {
          plateGroup.add(c.mesh);
          return { mesh: c.mesh, layout: layouts[i], eaten: false, pop: -1 }; // layout: which bites.js LAYOUT cookie it is
        }) };
      } else {
        console.warn('[NOEL] treats: the cookies could not be told apart; the plate stays as it is');
      }
    }
    [['milk', milkCup], ['mug', mugCup]].forEach(function (pair) {
      var group = decorations.piece(pair[0]);
      var cup = group && pair[1](group);
      if (!cup) return;
      cup.group = group;
      cup.level = 1;
      cup.wait = -1;    // seconds empty on the desk (-1: not empty)
      cup.filling = false;
      cups[pair[0]] = cup;
    });

    function quiet(name, on) { if (NOEL.desk3d.glow) NOEL.desk3d.glow.quiet('piece:' + name, on); }
    function play(name, rate) { NOEL.desk3d.sound.play(name, rate ? { rate: rate } : undefined); }

    /*
     * Where the snack sits at the mouth now (world), facing Santa, tipped `tilt`, bobbed `bob` metres up. On a phone the
     * view looks further down (the map view); the snack tips by that much more, so it meets the view as at the Seat.
     */
    function mouth(cfg, tilt, bob, pos, quat) {
      camera.updateMatrixWorld();
      camera.localToWorld(pos.set(cfg.at[0], cfg.at[1] + bob, -cfg.at[2]));
      tmp.e.set(tilt + (sceneApi.viewTilt ? sceneApi.viewTilt() : 0), camera.rotation.y, 0, 'YXZ');
      quat.setFromEuler(tmp.e);
    }

    /*
     * Where the cookie is in front of Santa now (world): `w` of the way from held up to at his mouth, turned `turn`
     * round its face, bobbed `bob` metres up. It follows the head, as if in his hand.
     */
    function cookiePose(cfg, w, turn, bob, pos, quat) {
      camera.updateMatrixWorld();
      var s = cfg.show, m = cfg.bite;
      camera.localToWorld(pos.set(lerp(s.at[0], m.at[0], w), lerp(s.at[1], m.at[1], w) + bob, -lerp(s.at[2], m.at[2], w)));
      quat.copy(camera.quaternion)
        .multiply(tmp.q.setFromAxisAngle(AXIS.x, lerp(s.face, m.face, w)))
        .multiply(tmp.q2.setFromAxisAngle(AXIS.y, turn));
    }

    /* The camera's flattened forward and right, and its up, for the crumbs. */
    function basis() {
      camera.updateMatrixWorld();
      tmp.fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      tmp.fwd.y = 0;
      tmp.fwd.normalize();
      tmp.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      tmp.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    }

    function use(name, hit) {
      if (busy) return false;
      var cfg = TREATS[name === 'cookies' ? 'cookie' : name === 'candy-cane' ? 'cane' : name];
      var b = { name: name, cfg: cfg, t: 0, next: 0, from: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() },
        at: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, still: reduceMotion.matches };
      if (name === 'cookies') {
        if (!plate || plate.wait >= 0) return false;
        var cookie = plate.cookies.filter(function (c) { return !c.eaten; })[0];
        if (!cookie) return false;
        var made = NOEL.desk3d.cookie.build(cookie.layout); // one that can lose bites, in the plate cookie's place
        NOEL.desk3d.cookie.place(made.group, cookie.layout);
        plate.group.add(made.group);
        cookie.mesh.visible = false; // until the plate refills
        b.cookie = cookie;
        b.held = made;
        b.thing = made.group;
        b.turn = NOEL.desk3d.cookie.held(cookie.layout);
        b.chomp = 0;
        if (!b.still) scene.attach(made.group); // off the plate, where it is in the world
      } else if (name === 'candy-cane') {
        var cane = caneOf(hit);
        if (!cane) return false;
        b.cane = cane;
        b.thing = cane.group;
        b.parts = caneStages(cane.group, cfg.cuts, cfg.teeth);
        b.stage = 0;
        b.chomp = 0;
      } else {
        var cup = cups[name];
        if (!cup || cup.level <= 0 || cup.filling) return false;
        b.cup = cup;
        b.thing = cup.group;
        b.level = cup.level;
        b.home = { pos: cup.group.position.clone(), quat: cup.group.quaternion.clone() };
        if (cup.steam) cup.steam.visible = false;
      }
      b.from.pos.copy(b.thing.position);
      b.from.quat.copy(b.thing.quaternion);
      busy = b;
      quiet(name, true);
      if (!b.still) play('lift');
      return true;
    }

    /*
     * The cane that `hit` (a mesh clicked) is part of, if it is on the desk (a click where an eaten one stood finds
     * nothing); with no `hit`, the first one there.
     */
    function caneOf(hit) {
      var ready = canes.filter(function (c) { return c.wait < 0 && c.group.visible; });
      if (!hit) return ready[0] || null;
      for (var o = hit; o; o = o.parent) {
        var found = ready.filter(function (c) { return c.group === o; })[0];
        if (found) return found;
      }
      return null;
    }

    /* Where the cane's bitten end is now, in its own space (its tip before the first bite). */
    function caneTip(b, out) {
      var x = b.stage ? b.cfg.cuts[b.stage - 1] : CANE.end;
      return out.set(x, CANE.r, 0);
    }

    /*
     * Where the cane is in front of Santa now (world): `w` of the way from held up to at his mouth, turned `turn` round
     * its length, bobbed `bob` metres up; placed so its bitten end is at the pose's `at`. Hook down, toward the left.
     */
    function canePose(b, w, turn, bob, pos, quat) {
      var cfg = b.cfg, s = cfg.show, m = cfg.bite;
      camera.updateMatrixWorld();
      quat.copy(camera.quaternion)
        .multiply(tmp.q.setFromAxisAngle(AXIS.x, lerp(s.lean, m.lean, w)))
        .multiply(tmp.q2.setFromAxisAngle(AXIS.z, -Math.PI / 2 - lerp(s.roll, m.roll, w)))
        .multiply(tmp.q.setFromAxisAngle(AXIS.x, Math.PI / 2 + turn));
      camera.localToWorld(pos.set(lerp(s.at[0], m.at[0], w), lerp(s.at[1], m.at[1], w) + bob, -lerp(s.at[2], m.at[2], w)));
      pos.sub(caneTip(b, tmp.w).applyQuaternion(quat));
    }

    /* The cane, `at` seconds after it arrived in front of Santa (before that, on its way up from the desk). */
    function stepCane(b, cfg, at, dt) {
      if (!b.still) {
        var w = at < 0 ? 0 : towardMouth(cfg, at);
        var shown = at < 0 ? 0 : 1 - w;
        var sway = shown * cfg.sway.turn * Math.sin(2 * Math.PI * cfg.sway.rate * at);
        var bob = shown * cfg.sway.bob * Math.sin(2 * Math.PI * TREATS.bob.rate * 0.5 * at);
        canePose(b, w, sway, bob, b.at.pos, b.at.quat);
        if (at < 0) {
          var u = ease(b.t / TREATS.lift);
          b.thing.position.lerpVectors(b.from.pos, b.at.pos, u);
          b.thing.position.y += TREATS.arc * Math.sin(Math.PI * u);
          b.thing.quaternion.slerpQuaternions(b.from.quat, b.at.quat, u);
        } else {
          b.thing.position.copy(b.at.pos);
          b.thing.quaternion.copy(b.at.quat);
        }
      }
      while (b.next < cfg.bites && at >= biteTime(cfg, b.next)) {
        var k = b.next++;
        var last = k === cfg.bites - 1;
        play('munch', 1.35 + 0.3 * crumbs.rnd()); // higher than a cookie's: a hard crunch
        if (!b.still) {
          b.chomp = 1;
          b.thing.updateMatrixWorld(true);
          b.thing.localToWorld(caneTip(b, tmp.bite)); // from the end being bitten
          basis();
          throwCrumbs(shards, last ? cfg.crumbs * 2 : cfg.crumbs, tmp.bite, 0.008);
        }
        if (last) b.thing.visible = false; // the rest goes in, hook and all
        else {
          b.stage = k + 1;
          b.parts.forEach(function (p) { p.mesh.geometry = p.stages[b.stage]; });
        }
      }
      b.chomp *= Math.exp(-dt / 0.08);
      b.thing.scale.setScalar(1 - cfg.chomp * b.chomp);
      if (b.next >= cfg.bites && at >= biteTime(cfg, cfg.bites - 1) + cfg.burp) {
        play('burp');
        finishCane(b);
      }
    }

    function finishCane(b) {
      var cane = b.cane;
      b.parts.forEach(function (p) {
        p.mesh.geometry = p.stages[0];
        for (var k = 1; k < p.stages.length; k++) p.stages[k].dispose();
      });
      cane.group.position.copy(cane.home.pos);
      cane.group.quaternion.copy(cane.home.quat);
      cane.group.scale.setScalar(1);
      cane.group.visible = false; // until it pops back (stepRefills)
      cane.wait = 0;
      busy = null;
      quiet('candy-cane', false); // the other cane glows again; this one is hidden until it is back
    }

    /* Moves the snack at the mouth on by dt (see the header). */
    function stepBusy(dt) {
      var b = busy;
      var cfg = b.cfg;
      b.t += dt;
      var lift = b.still ? 0 : TREATS.lift;
      var at = b.t - lift; // seconds at the mouth
      if (b.cookie) { stepCookie(b, cfg, at, dt); return; }
      if (b.cane) { stepCane(b, cfg, at, dt); return; }
      var drink = b.cup ? Math.max(0, Math.min(1, at / cfg.length)) : 0;
      var tilt = cfg.tilt + (b.cup ? (1 - (b.level - cfg.sip * smooth(drink))) * TREATS.drain : 0);
      var bob = b.still || at < 0 ? 0 : TREATS.bob.amp * Math.sin(2 * Math.PI * TREATS.bob.rate * at);

      // Where it is: on the way up, at the mouth, or on the way down.
      if (!b.still) {
        if (at < 0) {
          var u = ease(b.t / lift);
          mouth(cfg, tilt, 0, b.at.pos, b.at.quat);
          b.thing.position.lerpVectors(b.from.pos, b.at.pos, u);
          b.thing.position.y += TREATS.arc * Math.sin(Math.PI * u);
          b.thing.quaternion.slerpQuaternions(b.from.quat, b.at.quat, u);
        } else if (at <= cfg.length || !b.cup) {
          mouth(cfg, tilt, bob, b.thing.position, b.thing.quaternion);
        } else {
          var d = ease(Math.min(1, (at - cfg.length) / TREATS.down));
          mouth(cfg, tilt, 0, b.at.pos, b.at.quat);
          b.thing.position.lerpVectors(b.at.pos, b.home.pos, d);
          b.thing.position.y += TREATS.arc * Math.sin(Math.PI * d);
          b.thing.quaternion.slerpQuaternions(b.at.quat, b.home.quat, d);
        }
      }

      var gulps = cfg.gulps;
      while (b.next < gulps.length && at >= gulps[b.next]) { b.next++; play('gulp', 0.95 + 0.13 * crumbs.rnd()); }
      var level = b.level - cfg.sip * smooth(drink);
      if (level < 1e-6) level = 0;
      b.cup.level = level;
      b.cup.fill(level);
      if (at >= cfg.length + (b.still ? 0 : TREATS.down)) finishCup(b);
    }

    /* The cookie, `at` seconds after it arrived in front of Santa (before that, on its way up from the plate). */
    function stepCookie(b, cfg, at, dt) {
      if (!b.still) {
        var w = at < 0 ? 0 : towardMouth(cfg, at);
        var shown = at < 0 ? 0 : 1 - w; // the sway and bob only while it is held up
        var sway = shown * cfg.sway.turn * Math.sin(2 * Math.PI * cfg.sway.rate * at);
        var bob = shown * cfg.sway.bob * Math.sin(2 * Math.PI * TREATS.bob.rate * 0.5 * at);
        cookiePose(cfg, w, b.turn + sway, bob, b.at.pos, b.at.quat);
        if (at < 0) {
          var u = ease(b.t / TREATS.lift);
          b.thing.position.lerpVectors(b.from.pos, b.at.pos, u);
          b.thing.position.y += TREATS.arc * Math.sin(Math.PI * u);
          b.thing.quaternion.slerpQuaternions(b.from.quat, b.at.quat, u);
        } else {
          b.thing.position.copy(b.at.pos);
          b.thing.quaternion.copy(b.at.quat);
        }
      }
      while (b.next < cfg.bites && at >= biteTime(cfg, b.next)) {
        var k = b.next++;
        var last = k === cfg.bites - 1;
        play('munch', 0.9 + 0.25 * crumbs.rnd());
        if (!b.still) {
          b.chomp = 1;
          b.thing.updateMatrixWorld(true);
          b.thing.localToWorld(b.held.bitePoint(k, tmp.bite)); // from the bitten edge
          basis();
          throwCrumbs(crumbs, last ? cfg.crumbs * 2 : cfg.crumbs, tmp.bite, 0.012);
        }
        if (last) b.thing.visible = false; // the rest goes in
        else b.held.show(k + 1);
      }
      b.chomp *= Math.exp(-dt / 0.08);
      b.thing.scale.setScalar(1 - cfg.chomp * b.chomp);
      if (b.next >= cfg.bites && at >= biteTime(cfg, cfg.bites - 1) + cfg.burp) {
        play('burp');
        finishCookie(b);
      }
    }

    function finishCookie(b) {
      b.cookie.eaten = true; // the plate's cookie stays hidden until the plate refills
      if (b.held.group.parent) b.held.group.parent.remove(b.held.group);
      b.held.dispose();
      busy = null;
      var left = plate.cookies.some(function (k) { return !k.eaten; });
      if (left) quiet('cookies', false);
      else plate.wait = 0;
    }

    function finishCup(b) {
      var cup = b.cup;
      cup.group.position.copy(b.home.pos);
      cup.group.quaternion.copy(b.home.quat);
      busy = null;
      if (cup.level > 0) {
        quiet(b.name, false);
        if (cup.steam) cup.steam.visible = true;
      } else {
        cup.wait = 0;
      }
      play('thump');
    }

    /* Empty ones fill again (see the header). */
    function stepRefills(dt) {
      if (plate && plate.wait >= 0) {
        plate.wait += dt;
        var since = plate.wait - TREATS.refill;
        var done = true;
        plate.cookies.forEach(function (c, i) {
          if (since < i * TREATS.popGap) { done = false; return; }
          if (c.pop < 0 && c.eaten) {
            c.pop = 0;
            c.mesh.visible = true;
            play('pop', 1 + 0.08 * i);
          }
          if (c.pop >= 0) {
            c.pop = reduceMotion.matches ? TREATS.pop : Math.min(TREATS.pop, c.pop + dt);
            var x = c.pop / TREATS.pop;
            c.mesh.scale.setScalar(Math.max(0.001, backOut(x)));
            if (x < 1) done = false;
          }
        });
        if (done) {
          plate.cookies.forEach(function (c) { c.eaten = false; c.pop = -1; c.mesh.scale.setScalar(1); });
          plate.wait = -1;
          quiet('cookies', false);
        }
      }
      canes.forEach(function (cane, i) {
        if (cane.wait < 0) return;
        cane.wait += dt;
        if (cane.wait < TREATS.refill) return;
        if (cane.pop < 0) {
          cane.pop = 0;
          cane.group.visible = true;
          play('pop', 1.1 + 0.08 * i);
        }
        cane.pop = reduceMotion.matches ? TREATS.pop : Math.min(TREATS.pop, cane.pop + dt);
        var x = cane.pop / TREATS.pop;
        cane.group.scale.setScalar(Math.max(0.001, backOut(x)));
        if (x >= 1) {
          cane.group.scale.setScalar(1);
          cane.wait = -1;
          cane.pop = -1;
        }
      });
      Object.keys(cups).forEach(function (name) {
        var cup = cups[name];
        if (cup.wait < 0 || (busy && busy.cup === cup)) return;
        cup.wait += dt;
        if (cup.wait < TREATS.refill) return;
        cup.filling = true;
        cup.level = reduceMotion.matches ? 1 : Math.min(1, cup.level + dt / TREATS.fill);
        cup.fill(cup.level);
        if (cup.level >= 1) {
          cup.level = 1;
          cup.wait = -1;
          cup.filling = false;
          quiet(name, false);
          if (cup.steam) cup.steam.visible = true;
        }
      });
    }

    function frame(dt) {
      if (!dt) return;
      dt = Math.min(dt, TREATS.maxStep);
      if (busy) stepBusy(dt);
      stepRefills(dt);
      stepCrumbs(crumbs, dt);
      stepCrumbs(shards, dt);
    }

    crumbs = makeCrumbs(scene, style.material('crumb'), 'crumbs', function (r, c) {
      var tone = r() < TREATS.crumbs.chip ? 0.25 : between(r(), TREATS.crumbs.tones);
      return c.setRGB(tone, tone, tone);
    });
    // The candy's shards: white, or red (the stripes' red over the cane's white, as the instance colour multiplies it).
    var white = style.material('snow');
    var redShard = new THREE.Color(style.palette.red);
    redShard.setRGB(redShard.r / white.color.r, redShard.g / white.color.g, redShard.b / white.color.b);
    shards = makeCrumbs(scene, white, 'candy-shards', function (r, c) {
      return r() < 0.45 ? c.copy(redShard) : c.setRGB(1, 1, 1);
    });
    sceneApi.onFrame(frame);
    if (plate) NOEL.desk3d.pieces.add('cookies', function () { return use('cookies'); });
    Object.keys(cups).forEach(function (name) { NOEL.desk3d.pieces.add(name, function () { return use(name); }); });
    if (canes.length) NOEL.desk3d.pieces.add('candy-cane', function (hit) { return use('candy-cane', hit); });

    api.use = use;
    /* For tests: the cookie in Santa's hand, and how many bites are out of it, or null. */
    api._held = function () { return busy && busy.held ? { group: busy.held.group, stage: busy.held.stage } : null; };
    api.busy = function () { return !!busy; };
    api.state = function () {
      return {
        busy: busy ? busy.name : null,
        cookies: plate ? plate.cookies.filter(function (c) { return !c.eaten; }).length : 0,
        milk: cups.milk ? cups.milk.level : 0,
        coffee: cups.mug ? cups.mug.level : 0,
        canes: canes.filter(function (c) { return c.wait < 0; }).length,
        crumbs: { flying: crumbs.flying, resting: countResting() }
      };
    };
    function countResting() {
      var n = 0;
      for (var i = 0; i < crumbs.mesh.count; i++) if (crumbs.state[i] === 2) n++;
      return n;
    }
    /* For tests: every crumb in use, where it is and whether it lies on the desk. */
    api._crumbs = function () {
      var out = [];
      for (var i = 0; i < crumbs.mesh.count; i++) {
        if (crumbs.state[i]) out.push({ x: crumbs.p[3 * i], y: crumbs.p[3 * i + 1], z: crumbs.p[3 * i + 2], resting: crumbs.state[i] === 2 });
      }
      return out;
    };
  }

  var api = {
    enable: enable,
    use: function () { return false; },
    busy: function () { return false; },
    state: function () { return { busy: null, cookies: 0, milk: 0, coffee: 0, canes: 0, crumbs: { flying: 0, resting: 0 } }; },
    _split: splitCookies,
    _held: function () { return null; },
    _crumbs: function () { return []; }
  };
  NOEL.desk3d.treats = api;
})();
