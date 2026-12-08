/*
 * core/desk3d/clock.js: the wall clock, a Decoration hung on the back wall beside the window, showing the
 * visitor's real time. Daniel-owned.
 * It never responds to the visitor (no slotId, so it can't be picked). The hands are set from Date, so the minute hand
 * moves the moment the minute changes; the second hand ticks once a second (and is left out under reduced motion).
 * The face is drawn once. It replaces the classic desk's top-bar clock.
 * Units are metres; the wall is the plane z = NOEL.desk3d.windowOpening.z, facing +z (into the room).
 */
(function () {
  'use strict';

  var CLOCK = {
    at: [1.68, 1.25], // x, y on the wall: beside the window (which spans x -1.3 to 1.3), inside the view at rest
    radius: 0.11,     // the face
    rim: 0.012,       // the frame's width beyond the face
    depth: 0.035,     // how far it stands off the wall
    hour: [0.5, 0.009],    // hand length as a fraction of the radius, and width in metres
    minute: [0.78, 0.0065],
    second: [0.88, 0.003]
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Paper face: twelve ticks (longer at 12, 3, 6, 9), drawn once. */
  function faceMaterial() {
    var P = NOEL.desk3d.PLACEHOLDER;
    var size = 512;
    var c = size / 2;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    var g = canvas.getContext('2d');
    g.fillStyle = P.paper;
    g.fillRect(0, 0, size, size);
    g.strokeStyle = P.pencil;
    g.lineCap = 'round';
    for (var i = 0; i < 12; i++) {
      var long = i % 3 === 0;
      var a = i * Math.PI / 6;
      g.lineWidth = long ? 12 : 7;
      g.beginPath();
      g.moveTo(c + Math.sin(a) * c * (long ? 0.74 : 0.82), c - Math.cos(a) * c * (long ? 0.74 : 0.82));
      g.lineTo(c + Math.sin(a) * c * 0.92, c - Math.cos(a) * c * 0.92);
      g.stroke();
    }
    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: texture });
  }

  function hand(spec, material, z) {
    var pivot = new THREE.Group();
    pivot.position.z = z;
    var len = CLOCK.radius * spec[0];
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(spec[1], len, 0.002), material);
    mesh.position.y = len / 2 - len * 0.12; // a short tail behind the pivot
    pivot.add(mesh);
    return pivot;
  }

  /* Hangs the clock on the wall and starts it ticking with the scene's frame loop. */
  function buildClock(sceneApi) {
    var material = NOEL.desk3d.material;
    var R = CLOCK.radius;
    var group = new THREE.Group();
    // The frame is a shallow drum whose back touches the wall; its axis points into the room.
    group.position.set(CLOCK.at[0], CLOCK.at[1], NOEL.desk3d.windowOpening.z + CLOCK.depth / 2);

    var rim = new THREE.Mesh(new THREE.CylinderGeometry(R + CLOCK.rim, R + CLOCK.rim, CLOCK.depth, 48), material('frame'));
    rim.rotation.x = Math.PI / 2;
    group.add(rim);
    var front = CLOCK.depth / 2;
    var face = new THREE.Mesh(new THREE.CircleGeometry(R, 64), faceMaterial());
    face.position.z = front + 0.0005;
    group.add(face);

    var centre = new THREE.Group();
    var hours = hand(CLOCK.hour, material('label'), front + 0.002);
    var minutes = hand(CLOCK.minute, material('label'), front + 0.004);
    var seconds = hand(CLOCK.second, material('pencil'), front + 0.006);
    centre.add(hours);
    centre.add(minutes);
    centre.add(seconds);
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.004, 20), material('label'));
    cap.rotation.x = Math.PI / 2;
    cap.position.z = front + 0.008;
    centre.add(cap);
    group.add(centre);
    sceneApi.scene.add(group);

    var shown = { h: 0, m: 0, s: 0 };
    function set(now) {
      var s = now.getSeconds();
      var m = now.getMinutes();
      var h = now.getHours() % 12;
      shown.h = h; shown.m = m; shown.s = s;
      seconds.visible = !reduceMotion.matches;
      seconds.rotation.z = -s * Math.PI / 30;
      minutes.rotation.z = -(m + s / 60) * Math.PI / 30;
      hours.rotation.z = -(h + m / 60) * Math.PI / 6;
    }
    set(new Date());
    var lastSecond = -1;
    sceneApi.onFrame(function () {
      var now = new Date();
      if (now.getSeconds() === lastSecond) return; // nothing moves between ticks
      lastSecond = now.getSeconds();
      set(now);
    });
    return { group: group, shown: function () { return { h: shown.h, m: shown.m, s: shown.s }; } };
  }

  NOEL.desk3d.buildClock = buildClock;
})();
