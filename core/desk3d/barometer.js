/*
 * core/desk3d/barometer.js: the barometer, a core Gadget that sets the weather. Daniel-owned.
 * It stands on the windowsill (Spot sill1). Inspect it and the dial has three marks: clear, snow, blizzard. Click a
 * mark, or drag the face to swing the needle; the Sky and the Outside follow world.weather as it changes, and the
 * needle follows the weather if anything else changes it. It replaces the classic desk's weather chips.
 * Only on the 3D desk, so the classic desk's roster stays as it is.
 */
(function () {
  'use strict';

  if (new URLSearchParams(location.search).get('desk') !== '3d') return;

  var R = 0.04; // dial radius, metres
  var MARKS = [
    { id: 'clear', deg: -55 },   // degrees right of straight up
    { id: 'snow', deg: 0 },
    { id: 'blizzard', deg: 55 }
  ];
  var DIAL = {
    wordAt: 0.68,      // where the words sit, as a fraction of the radius (the needle stops short of them)
    needle: 0.42,      // the needle's length, as a fraction of the radius
    tickFrom: 0.8,     // where the ticks run, as fractions of the radius
    tickTo: 0.93,
    limit: 70,         // the needle never swings past this many degrees either way
    dragDegPerPx: 0.5, // dragging the face: needle degrees per pixel
    ease: 14           // needle easing rate: 1 - exp(-ease * dt)
  };

  NOEL.defineSlots([
    { id: 'barometer', title: 'Barometer', owner: 'core', kind: 'gadget', object: 'barometer', spot: 'sill1',
      blurb: 'Set the weather over the North Pole.' }
  ]);

  function markFor(deg) {
    var best = MARKS[0];
    MARKS.forEach(function (m) { if (Math.abs(m.deg - deg) < Math.abs(best.deg - deg)) best = m; });
    return best;
  }

  function degFor(weather) {
    for (var i = 0; i < MARKS.length; i++) if (MARKS[i].id === weather) return MARKS[i].deg;
    return 0;
  }

  /* The dial face: paper, three ticks and the three words in the label's pencil. Drawn once and shared. */
  var face = null;
  function faceMaterial() {
    if (face) return face;
    var P = NOEL.desk3d.PLACEHOLDER;
    var size = 512;
    var c = size / 2;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    var g = canvas.getContext('2d');
    g.fillStyle = P.paper;
    g.fillRect(0, 0, size, size);
    g.strokeStyle = P.rule;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(c, c, c - 14, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = P.pencil;
    g.fillStyle = P.label;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '500 56px Caveat, cursive';
    MARKS.forEach(function (m) {
      var s = Math.sin(m.deg * Math.PI / 180);
      var k = Math.cos(m.deg * Math.PI / 180);
      g.beginPath();
      g.moveTo(c + s * c * DIAL.tickFrom, c - k * c * DIAL.tickFrom);
      g.lineTo(c + s * c * DIAL.tickTo, c - k * c * DIAL.tickTo);
      g.stroke();
      g.fillText(m.id, c + s * c * DIAL.wordAt, c - k * c * DIAL.wordAt + 14);
    });
    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    face = new THREE.MeshStandardMaterial({ map: texture });
    return face;
  }

  function setWeather(id) {
    if (NOEL.state.get('world.weather') !== id) NOEL.state.set('world.weather', id);
  }

  function build(T, m) {
    var group = new T.Group();
    var base = new T.Mesh(new T.RoundedBoxGeometry(0.11, 0.012, 0.05, 2, 0.004), m.get('desk'));
    base.position.y = 0.006;
    group.add(base);

    var cy = 0.012 + R + 0.002; // the dial stands on the base
    var rim = new T.Mesh(new T.CylinderGeometry(R + 0.004, R + 0.004, 0.018, 40), m.get('frame'));
    rim.rotation.x = Math.PI / 2; // its axis points at the Seat
    rim.position.set(0, cy, 0);
    group.add(rim);

    var dial = new T.Mesh(new T.CircleGeometry(R, 48), faceMaterial());
    dial.position.set(0, cy, 0.0092);
    group.add(dial);

    var pivot = new T.Group(); // swings about the dial's centre
    pivot.position.set(0, cy, 0.0102);
    var needle = new T.Mesh(new T.BoxGeometry(0.0022, R * DIAL.needle, 0.0012), m.get('label'));
    needle.position.y = R * DIAL.needle / 2;
    needle.raycast = function () {}; // a press goes through it to the face
    var cap = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.002, 16), m.get('label'));
    cap.rotation.x = Math.PI / 2;
    cap.raycast = function () {};
    pivot.add(needle);
    pivot.add(cap);
    group.add(pivot);

    var state = { deg: degFor(NOEL.state.get('world.weather')), drag: null }; // the needle now, and a drag in progress
    pivot.rotation.z = -state.deg * Math.PI / 180;
    group.userData.dial = { state: state, pivot: pivot };
    return { group: group, parts: { dial: dial } };
  }

  function dialOf(e) { return e.group.userData.dial; }

  NOEL.desk3d.defineObject('barometer', {
    build: build,
    best: [0.1, -0.18, 0], // squarer to the Seat than the default tilt, so the face reads
    parts: {
      dial: {
        playable: true,
        // Press on the face: the needle swings to the nearest mark and the weather follows at once.
        onPress: function (e) {
          var deg = Math.atan2(e.local.x, e.local.y) * 180 / Math.PI;
          var d = dialOf(e).state;
          d.drag = null;
          setWeather(markFor(Math.max(-DIAL.limit, Math.min(DIAL.limit, deg))).id);
        },
        // Drag it: the needle follows the pointer, and the weather changes as it passes each mark.
        onDrag: function (e) {
          var d = dialOf(e).state;
          var from = d.drag === null ? d.deg : d.drag;
          d.drag = Math.max(-DIAL.limit, Math.min(DIAL.limit, from + e.dx * DIAL.dragDegPerPx));
          setWeather(markFor(d.drag).id);
        },
        onRelease: function (e) { dialOf(e).state.drag = null; } // the needle settles on the weather's mark
      }
    },
    // Put back on the sill: the needle is on the weather's mark, not part-way there.
    settle: function (inst) {
      var d = inst.group.userData.dial;
      d.state.drag = null;
      d.state.deg = degFor(NOEL.state.get('world.weather'));
      d.pivot.rotation.z = -d.state.deg * Math.PI / 180;
    },
    frame: function (dt, t, inst) {
      var d = inst.group.userData.dial;
      var to = d.state.drag === null ? degFor(NOEL.state.get('world.weather')) : d.state.drag;
      d.state.deg += (to - d.state.deg) * (1 - Math.exp(-DIAL.ease * Math.min(dt, 0.1)));
      d.pivot.rotation.z = -d.state.deg * Math.PI / 180;
    }
  });

  // For the check: where each mark sits on the dial's own face, so it can press them.
  NOEL.desk3d.barometer = {
    marks: MARKS.map(function (m) { return { id: m.id, at: [Math.sin(m.deg * Math.PI / 180) * R * DIAL.wordAt, Math.cos(m.deg * Math.PI / 180) * R * DIAL.wordAt, 0] }; })
  };
})();
