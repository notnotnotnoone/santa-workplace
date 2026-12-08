/*
 * core/desk3d/keyboard.js: keyboard focus on the desk. Daniel-owned.
 * Tab and Shift+Tab move through the Objects in layout order (the Spot table's order, not the roster's); the focused
 * Object behaves as hovered would: an outline appears on its Spot, and it lifts and its label inks (feel.js holds it
 * for 'focus', alongside any hover). Enter picks it up (an App) or Inspects it (a Toy or Gadget). Escape puts down as
 * usual; with nothing open it clears the focus.
 * While an App, Inspect or the search panel is open the desk's keys do nothing (each of those owns its own Escape).
 * The focus stays on an Object after it is put down, so the keyboard can carry on from there.
 */
(function () {
  'use strict';

  var FOCUS = {
    margin: 0.02,    // the outline's gap around the Spot's footprint, metres
    line: 0.006,     // its thickness
    lift: 0.0015     // above the surface it lies on
  };

  function open() {
    return NOEL.fullscreen.isOpen() || !!NOEL.desk3d.inspect.current() || NOEL.desk3d.search.isOpen();
  }

  /* Pick up an App (with the float, pickup.js), or Inspect a Toy or Gadget: the same as clicking it. Search uses it too. */
  function activate(id) {
    var slot = NOEL.slots().filter(function (s) { return s.id === id; })[0];
    if (!slot) return;
    if (slot.kind === 'app') NOEL.desk3d.pickUp(id);
    else NOEL.desk3d.inspect.open(id);
  }

  function enableKeyboard(sceneApi, objectsApi) {
    var order = Object.keys(NOEL.desk3d.SPOTS); // layout order
    var focus = -1;       // index into list()
    var ring = null;
    var held = null;      // the Object feel.js holds for focus

    function list() {
      return objectsApi.meshes.slice().sort(function (a, b) {
        return order.indexOf(a.userData.spotName) - order.indexOf(b.userData.spotName);
      });
    }

    /* The outline is four thin flat bars (so its line is the same width on every Spot), made once and moved. */
    function makeBars() {
      var group = new THREE.Group();
      var mat = new THREE.MeshBasicMaterial({ color: NOEL.desk3d.PLACEHOLDER.focus, transparent: true, opacity: 0.9, depthWrite: false });
      for (var i = 0; i < 4; i++) {
        var bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        bar.renderOrder = 1;
        group.add(bar);
      }
      group.visible = false;
      sceneApi.scene.add(group);
      return group;
    }

    function place(mesh) {
      var spot = NOEL.desk3d.SPOTS[mesh.userData.spotName];
      var w = spot.footprint[0] + 2 * FOCUS.margin;
      var d = spot.footprint[1] + 2 * FOCUS.margin;
      var t = FOCUS.line;
      var y = (spot.y === undefined ? 0.7505 : spot.y) + FOCUS.lift;
      var bars = ring.children;
      // Bars lie flat (planes rotated to the desk), positioned in the Spot's turned frame.
      var cos = Math.cos(spot.rotY);
      var sin = Math.sin(spot.rotY);
      var specs = [
        [0, -d / 2 + t / 2, w, t], [0, d / 2 - t / 2, w, t],     // far and near
        [-w / 2 + t / 2, 0, t, d], [w / 2 - t / 2, 0, t, d]      // left and right
      ];
      specs.forEach(function (s, i) {
        var bar = bars[i];
        bar.rotation.set(-Math.PI / 2, 0, spot.rotY, 'XYZ'); // lies flat, turned with the Spot
        bar.scale.set(s[2], s[3], 1);
        bar.position.set(spot.x + s[0] * cos + s[1] * sin, y, spot.z - s[0] * sin + s[1] * cos);
      });
      ring.visible = true;
    }

    /* Lift and ink the focused Object (feel.js), letting go of the one before. */
    function hold(id) {
      if (held === id) return;
      if (held) NOEL.desk3d.feel.hold(held, 'focus', false);
      held = id || null;
      if (held) NOEL.desk3d.feel.hold(held, 'focus', true);
    }

    function show(i) {
      focus = i;
      var items = list();
      var mesh = i >= 0 ? items[i] : null;
      if (!ring) ring = makeBars();
      if (mesh) place(mesh); else ring.visible = false;
      hold(mesh && mesh.userData.slotId);
    }

    window.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
      if (typing || open()) return;
      var items = list();
      if (!items.length) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        var next = e.shiftKey ? (focus <= 0 ? items.length - 1 : focus - 1) : (focus + 1) % items.length;
        show(next);
      } else if (e.key === 'Enter' && focus >= 0) {
        e.preventDefault();
        activate(items[focus].userData.slotId);
      } else if (e.key === 'Escape' && focus >= 0) {
        show(-1);
      }
    });
    // Using the pointer hands the desk back to the mouse.
    sceneApi.renderer.domElement.addEventListener('pointerdown', function () { if (focus >= 0) show(-1); });

    NOEL.desk3d.keyboard = {
      focused: function () { var items = list(); return focus >= 0 ? items[focus].userData.slotId : null; },
      order: function () { return list().map(function (m) { return m.userData.slotId; }); },
      ringVisible: function () { return !!ring && ring.visible; },
      labelInked: function () { var s = held && NOEL.desk3d.feel.state(held); return !!s && s.ink > 0.9; }
    };
  }

  NOEL.desk3d.enableKeyboard = enableKeyboard;
  NOEL.desk3d.activate = activate;
})();
