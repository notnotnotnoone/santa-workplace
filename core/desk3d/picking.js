/*
 * core/desk3d/picking.js: Pick up. Daniel-owned.
 * enablePicking(sceneApi, objectsApi): the pointer turns into a hand over an Object (or its label), and a click
 * picks up that Object's App (pickup.js floats it into the lamplight, then opens it; a Toy or Gadget is Inspected instead, inspect.js). The ray tests the whole scene and the nearest hit decides, so anything in front of an
 * Object (a Decoration, another Object) blocks it; Decorations and the room carry no slotId, so they never pick as one.
 * Hover is tested at most once per frame, when the pointer moved or the head is still turning (it eases after the
 * pointer stops); a click is tested at once, with the camera as it is at that moment.
 * The hovered Object is held for 'hover' in feel.js, so it lifts and its label inks while the pointer is on it, and
 * its glow brightens (glow.js).
 * Pieces: a few Decorations can be used too (the snow globe, the cookies, the milk, the mug). They carry no slotId; a
 * hit on one whose name is registered in NOEL.desk3d.pieces (globe.js and treats.js add theirs) shows the hand and
 * brightens its glow ('piece:<name>'), and a click calls its use(). While a snack is at Santa's mouth (treats.js),
 * a click does nothing at all.
 * Touch (phones, phase 6): a tap that lands just beside something still counts. If nothing is right under the finger,
 * points on rings TAP.rings px around it are tried, nearest ring first, in TAP.directions directions; the first hit
 * wins. A mouse click must land on the thing itself.
 */
(function () {
  'use strict';

  /* The Decorations you can use: name -> use(), which returns false when it can't be used just now. */
  var usable = Object.create(null);
  NOEL.desk3d.pieces = {
    add: function (name, use) { usable[name] = use; },
    has: function (name) { return typeof usable[name] === 'function'; },
    /* `hit`: the mesh clicked, so a piece with several copies on the desk (the candy canes) knows which one. */
    use: function (name, hit) { return typeof usable[name] === 'function' ? usable[name](hit) !== false : false; }
  };

  var TAP = { rings: [14, 26], directions: 8 }; // px around a tap that missed (touch only)

  /* Hover listeners (the hands-off guide's tooltips, core/guide.js): fn(key, target) when the pointer moves onto
     something you can use (key: a slot id, or 'piece:<name>'; target: its THREE object) and fn(null, null) when it leaves. */
  var hoverFns = [];
  var rectBox = null;
  NOEL.desk3d.hover = {
    on: function (fn) { hoverFns.push(fn); }
  };

  function enablePicking(sceneApi, objectsApi) {
    var canvas = sceneApi.renderer.domElement;
    var raycaster = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    var hits = [];
    var pointer = { x: 0, y: 0, inside: false, moved: false }; // the last hover position over the canvas
    var hovering = null; // what is under the pointer: a slot id (held for 'hover' in feel.js) or 'piece:<name>'
    var hoverTarget = null; // the THREE object under the pointer, handed to the hover listeners
    var pressedBy = '';  // the pointerType of the last press on the canvas ('touch' makes taps forgiving)
    var TURNING = 1e-4; // radians: a head turn smaller than this since the last test doesn't re-test hover
    var tested = { yaw: 0, pitch: 0 };

    /* What is under a viewport point: { mesh } for an Object, { piece: name } for a usable Decoration, or null. */
    function thingAt(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      ndc.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      sceneApi.camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, sceneApi.camera);
      hits.length = 0;
      raycaster.intersectObject(sceneApi.scene, true, hits);
      if (!hits.length) return null;
      var data = hits[0].object.userData;
      var mesh = data.slotId ? objectsApi.byId(data.slotId) : null;
      if (mesh) return { mesh: mesh };
      if (data.decoration && NOEL.desk3d.pieces.has(data.decoration)) return { piece: data.decoration, hit: hits[0].object };
      return null;
    }

    /* id: an Object's slot id, or 'piece:<name>'. */
    function setHover(id) {
      if (id === hovering) return;
      if (hovering) {
        if (!isPiece(hovering)) NOEL.desk3d.feel.hold(hovering, 'hover', false);
        NOEL.desk3d.glow.hover(hovering, false);
      }
      hovering = id;
      if (id) {
        if (!isPiece(id)) NOEL.desk3d.feel.hold(id, 'hover', true);
        NOEL.desk3d.glow.hover(id, true); // brighter while the pointer is on it (glow.js)
      }
      canvas.style.cursor = id ? 'pointer' : '';
      hoverFns.forEach(function (fn) {
        try { fn(id, id ? hoverTarget : null); } catch (e) { console.error('[NOEL] hover listener threw', e); }
      });
    }

    /* The whole thing under a pointer: an Object's mesh, or the top group of a Decoration you can use. */
    function targetOf(thing) {
      if (!thing) return null;
      if (thing.mesh) return thing.mesh;
      var node = thing.hit;
      while (node.parent && node.parent !== sceneApi.scene && node.parent.userData && node.parent.userData.decoration === thing.piece) node = node.parent;
      return node;
    }

    /* Where an object is on screen right now, as a viewport rectangle in CSS px (or null while it is behind the camera). */
    NOEL.desk3d.screenRect = function (object) {
      if (!object) return null;
      rectBox = rectBox || new THREE.Box3();
      object.updateWorldMatrix(true, true);
      rectBox.setFromObject(object);
      if (rectBox.isEmpty()) return null;
      var r = canvas.getBoundingClientRect();
      var v = new THREE.Vector3();
      var left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (var i = 0; i < 8; i++) {
        v.set(i & 1 ? rectBox.max.x : rectBox.min.x, i & 2 ? rectBox.max.y : rectBox.min.y, i & 4 ? rectBox.max.z : rectBox.min.z);
        v.project(sceneApi.camera);
        if (v.z > 1) return null;
        var x = r.left + (v.x + 1) / 2 * r.width;
        var y = r.top + (1 - v.y) / 2 * r.height;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      return { left: left, top: top, right: right, bottom: bottom };
    };

    /* What is under a tap: the thing under the finger, or else the first found on the rings around it (see TAP). */
    function thingNear(clientX, clientY) {
      var thing = thingAt(clientX, clientY);
      for (var r = 0; !thing && r < TAP.rings.length; r++) {
        for (var k = 0; !thing && k < TAP.directions; k++) {
          var a = k / TAP.directions * Math.PI * 2;
          thing = thingAt(clientX + Math.cos(a) * TAP.rings[r], clientY + Math.sin(a) * TAP.rings[r]);
        }
      }
      return thing;
    }

    function isPiece(id) { return id.indexOf('piece:') === 0; }
    function hoverKey(thing) { return !thing ? null : thing.piece ? 'piece:' + thing.piece : thing.mesh.userData.slotId; }

    canvas.addEventListener('pointermove', function (e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = pointer.moved = true;
    });
    canvas.addEventListener('pointerleave', function () { pointer.inside = false; setHover(null); });
    canvas.addEventListener('pointerdown', function (e) { pressedBy = e.pointerType || ''; });
    sceneApi.onFrame(function () {
      var rot = sceneApi.camera.rotation;
      var turned = Math.abs(rot.y - tested.yaw) > TURNING || Math.abs(rot.x - tested.pitch) > TURNING;
      if (!pointer.inside || !(pointer.moved || turned)) return;
      pointer.moved = false;
      tested.yaw = rot.y;
      tested.pitch = rot.x;
      var under = thingAt(pointer.x, pointer.y);
      hoverTarget = targetOf(under);
      setHover(hoverKey(under));
    });

    canvas.addEventListener('click', function (e) {
      if (NOEL.desk3d.treats && NOEL.desk3d.treats.busy()) return; // Santa is eating or drinking: one thing at a time
      if (NOEL.desk3d.fog && NOEL.desk3d.fog.holding()) { NOEL.desk3d.fog.drop(); return; } // the towel goes back down
      var touch = (e.pointerType || pressedBy) === 'touch';
      var thing = touch ? thingNear(e.clientX, e.clientY) : thingAt(e.clientX, e.clientY);
      if (!thing) return;
      if (thing.piece) { // a Decoration you can use: the globe lifts, a snack comes to Santa's mouth
        if (NOEL.desk3d.pieces.use(thing.piece, thing.hit)) setHover(null);
        return;
      }
      var mesh = thing.mesh;
      setHover(null); // the stage covers the canvas now; no stale hand when the App is put down
      // Apps are picked up full screen; Toys and Gadgets are lifted and Inspected, still in 3D.
      if (mesh.userData.kind === 'app') NOEL.desk3d.pickUp(mesh.userData.slotId);
      else NOEL.desk3d.inspect.open(mesh.userData.slotId);
    });
  }

  NOEL.desk3d.enablePicking = enablePicking;
})();
