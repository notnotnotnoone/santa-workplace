/*
 * core/desk3d/picking.js: Pick up. Daniel-owned.
 * enablePicking(sceneApi, objectsApi): the pointer turns into a hand over an Object (or its label), and a click
 * picks up that Object's App (pickup.js floats it into the lamplight, then opens it; a Toy or Gadget is Inspected instead, inspect.js). The ray tests the whole scene and the nearest hit decides, so anything in front of an
 * Object (a Decoration, another Object) blocks it; Decorations and the room carry no slotId, so they never pick.
 * Hover is tested at most once per frame, when the pointer moved or the head is still turning (it eases after the
 * pointer stops); a click is tested at once, with the camera as it is at that moment.
 * The hovered Object is held for 'hover' in feel.js, so it lifts and its label inks while the pointer is on it.
 */
(function () {
  'use strict';

  function enablePicking(sceneApi, objectsApi) {
    var canvas = sceneApi.renderer.domElement;
    var raycaster = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    var hits = [];
    var pointer = { x: 0, y: 0, inside: false, moved: false }; // the last hover position over the canvas
    var hovering = null; // the slot id under the pointer, held for 'hover' in feel.js
    var TURNING = 1e-4; // radians: a head turn smaller than this since the last test doesn't re-test hover
    var tested = { yaw: 0, pitch: 0 };

    /* The Object under a viewport point, or null. */
    function objectAt(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      ndc.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      sceneApi.camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, sceneApi.camera);
      hits.length = 0;
      raycaster.intersectObject(sceneApi.scene, true, hits);
      var id = hits.length ? hits[0].object.userData.slotId : null;
      return id ? objectsApi.byId(id) : null;
    }

    function setHover(id) {
      if (id === hovering) return;
      if (hovering) {
        NOEL.desk3d.feel.hold(hovering, 'hover', false);
        NOEL.desk3d.glow.hover(hovering, false);
      }
      hovering = id;
      if (id) {
        NOEL.desk3d.feel.hold(id, 'hover', true);
        NOEL.desk3d.glow.hover(id, true); // brighter while the pointer is on it (glow.js)
      }
      canvas.style.cursor = id ? 'pointer' : '';
    }

    canvas.addEventListener('pointermove', function (e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = pointer.moved = true;
    });
    canvas.addEventListener('pointerleave', function () { pointer.inside = false; setHover(null); });
    sceneApi.onFrame(function () {
      var rot = sceneApi.camera.rotation;
      var turned = Math.abs(rot.y - tested.yaw) > TURNING || Math.abs(rot.x - tested.pitch) > TURNING;
      if (!pointer.inside || !(pointer.moved || turned)) return;
      pointer.moved = false;
      tested.yaw = rot.y;
      tested.pitch = rot.x;
      var mesh = objectAt(pointer.x, pointer.y);
      setHover(mesh ? mesh.userData.slotId : null);
    });

    canvas.addEventListener('click', function (e) {
      var mesh = objectAt(e.clientX, e.clientY);
      if (!mesh) return;
      setHover(null); // the stage covers the canvas now; no stale hand when the App is put down
      // Apps are picked up full screen; Toys and Gadgets are lifted and Inspected, still in 3D.
      if (mesh.userData.kind === 'app') NOEL.desk3d.pickUp(mesh.userData.slotId);
      else NOEL.desk3d.inspect.open(mesh.userData.slotId);
    });
  }

  NOEL.desk3d.enablePicking = enablePicking;
})();
