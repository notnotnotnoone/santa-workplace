/*
 * core/desk3d/room.js: the room around the Seat: desk, back wall with a framed window, windowsill,
 * side walls, floor and lighting. Daniel-owned.
 * Tuned at checkpoint a. Units are metres; +z points from the back wall toward the Seat.
 * Everything outside the window is opaque, so the Sky (aurora canvas behind the scene) shows only there.
 * The desk is wide: its ends sit off-screen at rest and come into view as the head turns (Decorations go there later).
 */
(function () {
  'use strict';

  var ROOM = {
    desk: { size: [2.4, 0.06, 1.2], top: 0.75, front: 0.6, leg: 0.05, legInset: 0.06 }, // ends off-screen at rest
    wall: { z: -1.1, x: [-2.4, 2.4], y: [0, 3] },
    window: { x: [-0.62, 0.62], y: [0.90, 1.38] }, // the opening; the frame sits around it
    frame: { width: 0.06, depth: 0.08, mullions: 2, mullionWidth: 0.03 },
    sill: { size: [1.5, 0.04, 0.18] },              // the ledge along the bottom of the window
    behindSeat: 1.6, // side walls and floor run from the back wall to here, past the Seat
    hemisphere: 1.6,
    lamp: { at: [-0.45, 1.25, 0.2], intensity: 0.9, decay: 1 }, // the future lamp position, front-left on the desk
    fill: { at: [0.9, 1.7, 0.3], intensity: 1.1, decay: 1 },    // a soft cool fill on the right, balancing the lamp
    stamp: { span: 1.25, behind: 0.15 } // temporary: removed when the Sky is overhauled (span > 1: the wall crops its ends)
  };

  function material(name) {
    return new THREE.MeshStandardMaterial({ color: NOEL.desk3d.PLACEHOLDER[name] });
  }

  function box(size, colour, x, y, z) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material(colour));
    mesh.position.set(x, y, z);
    return mesh;
  }

  function backWall() {
    var w = ROOM.wall;
    var o = ROOM.window;
    var shape = new THREE.Shape();
    shape.moveTo(w.x[0], w.y[0]);
    shape.lineTo(w.x[1], w.y[0]);
    shape.lineTo(w.x[1], w.y[1]);
    shape.lineTo(w.x[0], w.y[1]);
    shape.closePath();
    var hole = new THREE.Path();
    hole.moveTo(o.x[0], o.y[0]);
    hole.lineTo(o.x[0], o.y[1]);
    hole.lineTo(o.x[1], o.y[1]);
    hole.lineTo(o.x[1], o.y[0]);
    hole.closePath();
    shape.holes.push(hole);
    var mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material('wall'));
    mesh.position.z = w.z; // the shape lies in the xy plane, facing +z (into the room)
    return mesh;
  }

  /* Head and jambs around the opening (the sill closes the bottom), plus slim vertical mullions. */
  function windowFrame(group) {
    var o = ROOM.window;
    var f = ROOM.frame;
    var z = ROOM.wall.z; // the frame straddles the wall plane, so its inner faces show through the opening
    var width = o.x[1] - o.x[0];
    var height = o.y[1] - o.y[0];
    group.add(box([width + 2 * f.width, f.width, f.depth], 'frame', 0, o.y[1] + f.width / 2, z));
    [o.x[0] - f.width / 2, o.x[1] + f.width / 2].forEach(function (x) {
      group.add(box([f.width, height, f.depth], 'frame', x, o.y[0] + height / 2, z));
    });
    for (var i = 1; i <= f.mullions; i++) {
      var x = o.x[0] + width * i / (f.mullions + 1);
      group.add(box([f.mullionWidth, height, f.depth / 2], 'frame', x, o.y[0] + height / 2, z));
    }
  }

  function desk(group) {
    var d = ROOM.desk;
    var z = d.front - d.size[2] / 2;
    group.add(box(d.size, 'desk', 0, d.top - d.size[1] / 2, z));
    var legHeight = d.top - d.size[1];
    var lx = d.size[0] / 2 - d.legInset;
    var lz = d.size[2] / 2 - d.legInset;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(function (c) {
      group.add(box([d.leg, legHeight, d.leg], 'desk', c[0], legHeight / 2, z + c[1]));
    });
  }

  /*
   * temporary: removed when the Sky is overhauled.
   * A massive "PLACEHOLDER" in the sky just outside the window: one canvas texture, drawn once, on an unlit
   * plane behind the wall, so the wall and frame crop it and it turns with the head like the Sky does.
   */
  function skyStamp() {
    var P = NOEL.desk3d.PLACEHOLDER;
    var o = ROOM.window;
    var canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    var g = canvas.getContext('2d');
    var family = getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim() || 'sans-serif';
    var text = 'PLACEHOLDER';
    var edge = 6;
    g.font = 'bold 100px ' + family;
    var size = 100 * (canvas.width - 2 * edge) / g.measureText(text).width; // fit the word to the width
    g.font = 'bold ' + size.toFixed(1) + 'px ' + family;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = edge;
    g.strokeStyle = P.stampEdge;
    g.strokeText(text, canvas.width / 2, canvas.height / 2);
    g.fillStyle = P.stampFill;
    g.fillText(text, canvas.width / 2, canvas.height / 2);

    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    var width = (o.x[1] - o.x[0]) * ROOM.stamp.span;
    var plane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * canvas.height / canvas.width),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true })
    );
    plane.position.set((o.x[0] + o.x[1]) / 2, (o.y[0] + o.y[1]) / 2, ROOM.wall.z - ROOM.stamp.behind);
    return plane;
  }

  function buildRoom(scene) {
    var w = ROOM.wall;
    var depth = ROOM.behindSeat - w.z;
    var midZ = (ROOM.behindSeat + w.z) / 2;
    var height = w.y[1] - w.y[0];
    var width = w.x[1] - w.x[0];

    desk(scene);
    scene.add(backWall());
    windowFrame(scene);
    scene.add(skyStamp()); // temporary: removed when the Sky is overhauled

    // The sill sits on the wall's room side, its top flush with the bottom of the opening.
    var s = ROOM.sill.size;
    scene.add(box(s, 'sill', 0, ROOM.window.y[0] - s[1] / 2, w.z + s[2] / 2));

    [-1, 1].forEach(function (side) {
      var wall = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), material('wall'));
      wall.position.set(side < 0 ? w.x[0] : w.x[1], w.y[0] + height / 2, midZ);
      wall.rotation.y = -side * Math.PI / 2; // face into the room
      scene.add(wall);
    });

    var floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material('floor'));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, w.y[0], midZ);
    scene.add(floor);

    var P = NOEL.desk3d.PLACEHOLDER;
    scene.add(new THREE.HemisphereLight(P.skyLight, P.groundLight, ROOM.hemisphere));
    var lamp = new THREE.PointLight(P.lamp, ROOM.lamp.intensity, 0, ROOM.lamp.decay);
    lamp.position.fromArray(ROOM.lamp.at);
    scene.add(lamp);
    var fill = new THREE.PointLight(P.fillLight, ROOM.fill.intensity, 0, ROOM.fill.decay);
    fill.position.fromArray(ROOM.fill.at);
    scene.add(fill);
  }

  NOEL.desk3d.buildRoom = buildRoom;
  // The window opening in world space, so desk3d.js can fit the Sky into it.
  NOEL.desk3d.opening = { x: ROOM.window.x.slice(), y: ROOM.window.y.slice(), z: ROOM.wall.z };
})();
