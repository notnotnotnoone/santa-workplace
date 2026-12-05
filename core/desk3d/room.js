/*
 * core/desk3d/room.js: the room around the Seat: desk slab, back wall with the opening, windowsill,
 * side walls, floor and lighting. Daniel-owned.
 * Starting values, tuned at the checkpoint. Units are metres; +z points from the back wall toward the Seat.
 * Everything outside the opening is opaque, so the Sky (aurora canvas behind the scene) shows only there.
 */
(function () {
  'use strict';

  var ROOM = {
    desk: { size: [2.4, 0.06, 1.2], top: 0.75, front: 0.6 },
    wall: { z: -1.1, x: [-2.4, 2.4], y: [0, 3] },
    opening: { x: [-1.7, 1.7], y: [0.95, 2.7] },
    sill: { size: [3.5, 0.04, 0.18] },
    behindSeat: 1.6, // side walls and floor run from the back wall to here, past the Seat
    hemisphere: 0.5,
    lamp: { at: [-0.9, 1.25, 0.2], intensity: 1.2 } // the future lamp position
  };

  function material(name) {
    return new THREE.MeshStandardMaterial({ color: NOEL.desk3d.PLACEHOLDER[name] });
  }

  function box(size, colour) {
    return new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material(colour));
  }

  function backWall() {
    var w = ROOM.wall;
    var o = ROOM.opening;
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

  function buildRoom(scene) {
    var w = ROOM.wall;
    var depth = ROOM.behindSeat - w.z;
    var midZ = (ROOM.behindSeat + w.z) / 2;
    var height = w.y[1] - w.y[0];
    var width = w.x[1] - w.x[0];

    var desk = box(ROOM.desk.size, 'desk');
    desk.position.set(0, ROOM.desk.top - ROOM.desk.size[1] / 2, ROOM.desk.front - ROOM.desk.size[2] / 2);
    scene.add(desk);

    scene.add(backWall());

    // The sill sits on the wall's room side, its top flush with the bottom of the opening.
    var sill = box(ROOM.sill.size, 'sill');
    sill.position.set(0, ROOM.opening.y[0] - ROOM.sill.size[1] / 2, w.z + ROOM.sill.size[2] / 2);
    scene.add(sill);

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
    var lamp = new THREE.PointLight(P.lamp, ROOM.lamp.intensity);
    lamp.position.fromArray(ROOM.lamp.at);
    scene.add(lamp);
  }

  NOEL.desk3d.buildRoom = buildRoom;
})();
