/*
 * core/desk3d/boombox.js: the boombox Gadget (phase 5). Daniel-owned.
 * A carry-handle boombox about 0.24 x 0.13 x 0.07 m: two speakers with chrome rings, a cassette window between them,
 * and on top a play key, a next key and a volume knob. Inspect it to work them (objectapi.js):
 *   play    pressed: switches the boombox on or off
 *   next    pressed: the next track
 *   volume  turned by dragging (dx * 0.02 rad), clicking into 8 detents from -135 to +135 degrees (volume k/7)
 * Keys go down 3 mm on press and spring back on release. No sound here: the carol player listens through
 *   NOEL.desk3d.boombox = { onChange(fn) -> off(), state() -> { on, volume, track } }
 * and sets group.userData.playing while a carol plays, which makes the speaker cones pulse (only while Inspected; on
 * the desk the boombox is a still Object). The same control state object is on group.userData.boombox.
 * Units are metres; the origin is the middle of its base, the speakers face +z (the Seat).
 */
(function () {
  'use strict';

  var BOX = {
    size: [0.24, 0.13, 0.07],   // body width, height, depth
    radius: 0.016,              // its rounded corners
    speaker: { x: 0.068, y: 0.062, radius: 0.036, ring: 0.0035, cone: [0.026, 0.008], cap: 0.0075 },
    window: { y: 0.074, size: [0.046, 0.032], frame: 0.003, reel: 0.0065, gap: 0.011 },
    handle: { x: 0.085, z: -0.012, rise: 0.026, radius: 0.0055 },
    key: { size: [0.02, 0.01, 0.016], z: 0.014, play: -0.052, next: -0.026, sunk: 0.002 },
    knob: { x: 0.056, z: 0.012, radius: [0.0125, 0.014], height: 0.012, ticks: 0.019 },
    deskScale: 0.5              // shrunk on the desk to fit its small Spot (toy1); Inspect holds it at full size
  };

  var CONTROL = {
    travel: 0.003,              // how far a key goes down when pressed (m)
    springBack: 0.18,           // seconds for a key to spring back up
    turnRate: 0.02,             // knob radians per px dragged
    detents: 8,
    range: [-135, 135],         // the knob's sweep, degrees (volume 0 .. 1)
    pulse: { rate: 2, depth: 0.35 } // the cones' pulse while playing: beats per second, and how far they swell
  };

  var DEG = Math.PI / 180;
  var MIN = CONTROL.range[0] * DEG;
  var STEP = (CONTROL.range[1] - CONTROL.range[0]) * DEG / (CONTROL.detents - 1);
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* One boombox on the desk, so one control state (a throwaway layout build shares it harmlessly). */
  var state = { on: false, volume: 0.6, track: 0 };
  var listeners = [];

  function snapshot() { return { on: state.on, volume: state.volume, track: state.track }; }

  function changed() {
    var now = snapshot();
    listeners.slice().forEach(function (fn) {
      try { fn(now); } catch (e) { console.error('[NOEL] boombox listener failed', e); }
    });
  }

  function angleOf(volume) { return MIN + volume * (CONTROL.detents - 1) * STEP; }

  /* ------------------------------------------------------------------ model */

  function build(T, m) {
    var S = BOX.size;
    var group = new T.Group();
    var body = new T.Mesh(new T.RoundedBoxGeometry(S[0], S[1], S[2], 3, BOX.radius), m.get('gadget'));
    body.position.y = S[1] / 2;
    group.add(body);
    var front = S[2] / 2;
    var top = S[1];

    // Two speakers: a dark grille, a chrome ring, and a cone (with its dust cap) that pulses while playing.
    var sp = BOX.speaker;
    var cones = [];
    [-1, 1].forEach(function (side) {
      var grille = new T.Mesh(new T.CylinderGeometry(sp.radius, sp.radius, 0.003, 32), m.get('label'));
      grille.rotation.x = Math.PI / 2;
      grille.position.set(side * sp.x, sp.y, front);
      group.add(grille);
      var ring = new T.Mesh(new T.TorusGeometry(sp.radius, sp.ring, 8, 40), m.get('chrome'));
      ring.position.set(side * sp.x, sp.y, front + 0.0015);
      group.add(ring);
      var coneGeo = new T.ConeGeometry(sp.cone[0], sp.cone[1], 28);
      coneGeo.translate(0, sp.cone[1] / 2, 0); // grows out from its base, so a pulse swells it forward
      var cone = new T.Mesh(coneGeo, m.get('speaker'));
      cone.rotation.x = Math.PI / 2;
      cone.position.set(side * sp.x, sp.y, front + 0.0015);
      var cap = new T.Mesh(new T.SphereGeometry(sp.cap, 16, 8), m.get('chrome'));
      cap.scale.y = 0.6;
      cap.position.y = sp.cone[1] * 0.7;
      cone.add(cap);
      group.add(cone);
      cones.push(cone);
    });

    // The cassette window between them: a chrome frame, the dark window, two reels.
    var w = BOX.window;
    var frame = new T.Mesh(new T.BoxGeometry(w.size[0] + 2 * w.frame, w.size[1] + 2 * w.frame, 0.003), m.get('chrome'));
    frame.position.set(0, w.y, front + 0.0005);
    group.add(frame);
    var glass = new T.Mesh(new T.BoxGeometry(w.size[0], w.size[1], 0.003), m.get('speaker'));
    glass.position.set(0, w.y, front + 0.001);
    group.add(glass);
    [-1, 1].forEach(function (side) {
      var reel = new T.Mesh(new T.CylinderGeometry(w.reel, w.reel, 0.002, 18), m.get('chrome'));
      reel.rotation.x = Math.PI / 2;
      reel.position.set(side * w.gap, w.y, front + 0.0025);
      group.add(reel);
    });
    var slot = new T.Mesh(new T.BoxGeometry(w.size[0], 0.005, 0.002), m.get('label')); // the tape door's lip
    slot.position.set(0, w.y - w.size[1] / 2 - 0.012, front + 0.0005);
    group.add(slot);

    // The carry handle: two posts and a grip, with rounded elbows.
    var h = BOX.handle;
    var gripY = top + h.rise;
    [-1, 1].forEach(function (side) {
      var post = new T.Mesh(new T.CylinderGeometry(h.radius, h.radius * 1.2, h.rise, 12), m.get('chrome'));
      post.position.set(side * h.x, top + h.rise / 2, h.z);
      group.add(post);
      var elbow = new T.Mesh(new T.SphereGeometry(h.radius, 12, 8), m.get('chrome'));
      elbow.position.set(side * h.x, gripY, h.z);
      group.add(elbow);
    });
    var grip = new T.Mesh(new T.CylinderGeometry(h.radius, h.radius, 2 * h.x, 16), m.get('chrome'));
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0, gripY, h.z);
    group.add(grip);

    // The keys on top, each marked with chrome triangles (play, and next).
    var k = BOX.key;
    function key(x, marks) {
      var mesh = new T.Mesh(new T.RoundedBoxGeometry(k.size[0], k.size[1], k.size[2], 2, 0.002), m.get('label'));
      mesh.position.set(x, top + k.size[1] / 2 - k.sunk, k.z);
      mesh.userData.rest = mesh.position.y;
      marks.forEach(function (dx) {
        var tri = new T.Mesh(new T.CylinderGeometry(0.0042, 0.0042, 0.0012, 3), m.get('chrome'));
        tri.rotation.y = Math.PI / 2; // a point toward +x: the play sign, seen from above
        tri.position.set(dx, k.size[1] / 2 + 0.0006, 0);
        tri.raycast = function () {}; // presses reach the key
        mesh.add(tri);
      });
      group.add(mesh);
      return mesh;
    }
    var play = key(k.play, [0]);
    var next = key(k.next, [-0.0035, 0.0025]);

    // The volume knob, with a pointer and a ring of detent ticks.
    var n = BOX.knob;
    var knob = new T.Mesh(new T.CylinderGeometry(n.radius[0], n.radius[1], n.height, 28), m.get('chrome'));
    knob.position.set(n.x, top + n.height / 2, n.z);
    var pointer = new T.Mesh(new T.BoxGeometry(0.0025, 0.0015, 0.008), m.get('label'));
    pointer.position.set(0, n.height / 2 + 0.0006, -n.radius[0] + 0.005);
    pointer.raycast = function () {};
    knob.add(pointer);
    group.add(knob);
    for (var i = 0; i < CONTROL.detents; i++) {
      var a = MIN + i * STEP; // clockwise from the back, seen from above
      var tick = new T.Mesh(new T.BoxGeometry(0.0018, 0.001, 0.004), m.get('chrome'));
      tick.position.set(n.x + Math.sin(a) * n.ticks, top + 0.0005, n.z - Math.cos(a) * n.ticks);
      tick.rotation.y = -a;
      group.add(tick);
    }

    knob.rotation.y = -angleOf(state.volume);
    group.scale.setScalar(BOX.deskScale); // Inspect measures it unscaled and sets this back when it is put down
    group.userData.boombox = state;
    group.userData.playing = false; // set by the carol player
    group.userData.cones = cones;
    return { group: group, parts: { play: play, next: next, volume: knob } };
  }

  /* ------------------------------------------------------------------ controls */

  function pressKey(e) {
    gsap.killTweensOf(e.part.position);
    e.part.position.y = e.part.userData.rest - CONTROL.travel;
  }

  function releaseKey(e) {
    var rest = e.part.userData.rest;
    if (reduceMotion.matches) { e.part.position.y = rest; return; }
    gsap.to(e.part.position, { y: rest, duration: CONTROL.springBack, ease: 'back.out(3)' });
  }

  function trackCount() {
    var carols = NOEL.desk3d.carols;
    return carols && carols.list && carols.list.length ? carols.list.length : 0;
  }

  var parts = {
    play: {
      playable: true,
      onPress: function (e) {
        pressKey(e);
        state.on = !state.on;
        changed();
      },
      onRelease: releaseKey
    },
    next: {
      playable: true,
      onPress: function (e) {
        pressKey(e);
        var count = trackCount(); // the player's carols, once they exist; until then it just counts up
        state.track = count ? (state.track + 1) % count : state.track + 1;
        changed();
      },
      onRelease: releaseKey
    },
    volume: {
      playable: true,
      onPress: function (e) { e.part.userData.raw = angleOf(state.volume); },
      onDrag: function (e) {
        var raw = Math.max(MIN, Math.min(MIN + (CONTROL.detents - 1) * STEP, e.part.userData.raw + e.dx * CONTROL.turnRate));
        e.part.userData.raw = raw;
        // Click into the nearest detent, but never against the drag (the starting volume may sit between two).
        var detent = Math.round((raw - MIN) / STEP);
        var volume = detent / (CONTROL.detents - 1);
        var here = angleOf(state.volume);
        if (volume === state.volume || (volume > state.volume) !== (raw > here)) return;
        state.volume = volume;
        e.part.rotation.y = -angleOf(volume);
        changed();
      }
    }
  };

  /* While playing (and Inspected) the cones swell on the beat; otherwise they ease back to rest. */
  function frame(dt, t, inst) {
    var cones = inst.group.userData.cones;
    var swell = 0;
    if (inst.group.userData.playing && !reduceMotion.matches) {
      swell = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * CONTROL.pulse.rate)), 4) * CONTROL.pulse.depth;
    }
    for (var i = 0; i < cones.length; i++) {
      var s = cones[i].scale;
      s.y += (1 + swell - s.y) * Math.min(1, dt * 30);
    }
  }

  function settle(inst) {
    ['play', 'next'].forEach(function (name) {
      var mesh = inst.parts[name];
      gsap.killTweensOf(mesh.position);
      mesh.position.y = mesh.userData.rest;
    });
    inst.group.userData.cones.forEach(function (cone) { cone.scale.y = 1; });
  }

  NOEL.desk3d.defineObject('boombox', { build: build, parts: parts, best: [0.5, -0.25, 0], still: true, frame: frame, settle: settle });

  NOEL.desk3d.boombox = {
    /* fn(state) runs after every change; returns a function that stops it. */
    onChange: function (fn) {
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i !== -1) listeners.splice(i, 1);
      };
    },
    state: snapshot,
    /* Switch it on or off from outside the desk (the now-playing pill in sound.js). */
    setOn: function (on) {
      if (state.on === !!on) return;
      state.on = !!on;
      changed();
    },
    /* The next track, as the next key does. */
    next: function () {
      var count = trackCount();
      state.track = count ? (state.track + 1) % count : state.track + 1;
      changed();
    }
  };
})();
