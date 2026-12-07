/*
 * core/desk3d/desk3d.js: the 3D desk behind ?desk=3d (namespace, placeholder colours, mount). Daniel-owned.
 * Loads first of the desk3d files; the others (scene, room, outside, blotter, labels, layout, objects, picking, feel,
 * opening) attach to NOEL.desk3d. mount() runs from boot only, and starts the opening (opening.js): the lamp clicks on,
 * then the Objects call the roll.
 * Apps open full screen (core/fullscreen.js) when their Object is picked up (picking.js, pickup.js: it floats into the
 * lamplight first). While one is open the desk stops drawing (scene, Sky and Outside), and picks up again when it is put
 * down, as the Object lands back on its Spot.
 * The window in the back wall shows the Outside (outside.js): the Polar Observatory's North Pole, drawn on a canvas
 * behind the transparent scene and fitted to the window's on-screen rectangle every frame, so it turns with the head.
 * It steps itself down on a slow machine (outside-ladder.js). Until its world has loaded, or if it can't, the old Sky
 * (core/aurora.js, a canvas further back) shows there instead, fitted the same way.
 */
(function () {
  'use strict';

  var scene = null;   // the running Scene, once mounted
  var sky = null;     // the aurora handle ({ pause, resume, frame }); frame fits it to the window
  var outside = null; // the Outside handle (outside.js): the observatory's world seen through the window
  var clock = null;   // the windowsill clock Decoration (clock.js)
  var objects = null; // the placeholder Objects ({ meshes, byId }), once the font is in

  /* Flat colours until the real look arrives. Every 3D material and light colour comes from here. */
  var PLACEHOLDER = {
    desk: '#c8743a',
    wall: '#3a3f4a',
    sill: '#8a6a4a',
    frame: '#a88a68',
    floor: '#4a4d56',
    app: '#f08a3c',
    toy: '#3cb4a8',
    gadget: '#e8c547',
    label: '#2a2a33',       // also a label's ink (feel.js)
    chalk: '#ffffff',       // the label text's own colour: white, tinted pencil or ink by its material (labels.js)
    paper: '#e8dfcb',       // the Blotter's sheet
    rule: '#8fa3b8',        // its ruled margin
    pencil: '#5c5a60',      // the corner sketched on it
    skyLight: '#9fb4d0',    // hemisphere: cool light from above
    groundLight: '#14161b', // hemisphere: dark bounce from below
    lamp: '#ffe0bd',        // the warm (not hot) point light at the future lamp
    fillLight: '#b4c4e0',   // the soft cool fill on the right, like moonlight from the window
    tree: '#5f7d70',        // the placeholder Decorations (objects.js): muted on purpose, so they read as scenery
    trunk: '#6b4f3a',
    present1: '#b58a8f',
    present2: '#7f97a8',
    ribbon: '#e6d8bb',
    focus: '#f5c76b',        // the keyboard-focus outline on a Spot (keyboard.js)
    speaker: '#4a4d57',      // the boombox's speaker cones and cassette window (boombox.js)
    chrome: '#c9ced6'        // its speaker rings, handle, knob and key marks
  };

  /* Returns false (after a console.warn) when WebGL is unavailable, so boot can mount the classic desk. */
  function mount(el) {
    el.innerHTML =
      '<canvas class="desk__sky" aria-hidden="true"></canvas>' +
      '<canvas class="desk__outside" aria-hidden="true"></canvas>' +
      '<canvas class="desk3d__scene"></canvas>';

    // Everything that can throw runs here, before any global side effect, so a failure leaves nothing half-built.
    try {
      scene = NOEL.desk3d.createScene(el.querySelector('.desk3d__scene'));
      NOEL.desk3d.buildRoom(scene.scene);
      NOEL.desk3d.buildDecorations(scene.scene);
      clock = NOEL.desk3d.buildClock(scene);
      scene.onFrame(fitSkyToWindow()); // reads `sky` only when a frame runs, after the Sky is mounted below
    } catch (e) {
      if (scene) {
        scene.stop();
        scene.renderer.dispose();
        scene = null;
      }
      el.innerHTML = '';
      console.warn('[NOEL] WebGL unavailable; using the classic desk', e && e.message);
      return false;
    }

    el.classList.add('desk--3d');
    sky = NOEL.aurora.mount(el.querySelector('.desk__sky'));
    outside = NOEL.desk3d.mountOutside(el, scene, sky); // falls back to the Sky alone if the world can't load
    NOEL.fullscreen.init(el);
    NOEL.desk3d.search.mount(el);
    NOEL.host = NOEL.fullscreen;
    NOEL.onHook('running', pauseWhileOpen);
    NOEL.desk3d.sound.enable(scene); // silent until the first key or click (sound.js)
    NOEL.desk3d.mute.mount(el);      // the mute button, bottom right (mute.js)
    scene.start();
    // The Blotter, Objects and labels arrive once the font is in (fontReady always resolves; the scene doesn't wait).
    var world = scene.scene;
    NOEL.desk3d.fontReady.then(function () {
      NOEL.desk3d.buildBlotter(world);
      objects = NOEL.desk3d.buildObjects(world, NOEL.desk3d.assignSpots(NOEL.slots()));
      NOEL.desk3d.enablePicking(scene, objects);
      NOEL.desk3d.enableInspect(scene, objects);
      NOEL.desk3d.enableKeyboard(scene, objects);
      NOEL.desk3d.feel.enable(scene, objects);
      NOEL.desk3d.enablePickup(scene, objects);
      NOEL.desk3d.sound.objectsReady(objects); // the boombox's place (the music's pan) and its cones
      NOEL.desk3d.opening.objectsReady(objects); // the roll call can follow the lamp
    }).catch(function (e) { console.error('[NOEL]', e); });
    // The lamp clicks on (a deep link skips it, boot.js). It waits for the Objects above, so it starts after them.
    NOEL.desk3d.opening.start(el, scene);
    return true;
  }

  /* Nothing is drawn behind a full-screen App: stop the scene and the Sky while any App is open. */
  function pauseWhileOpen(open) {
    if (open) { // the running hook passes how many Apps are open
      NOEL.desk3d.pickup.settleLanding(); // a landing behind it lands now: the stopped scene would leave it in the air
      scene.stop();
      sky.pause();
      outside.pause();
      NOEL.desk3d.sound.pause();
    } else {
      NOEL.desk3d.sound.resume(); // first, so the landing's thump (an instant one under reduced motion) is heard
      scene.holdUntilMoved(); // put down: keep the centre view until the pointer moves (no swing to the arrow)
      NOEL.desk3d.pickup.putDown(); // the Object lands back on its Spot (nothing to land if it was opened another way)
      scene.start();
      sky.resume();
      outside.resume();
    }
  }

  /* Returns a frame fn that composes the Sky and the Outside into the window's on-screen bounding box. */
  function fitSkyToWindow() {
    var rect = { left: 0, top: 0, width: 0, height: 0 };
    var camera = scene.camera;
    return function (dt) {
      camera.updateMatrixWorld();
      windowRect(camera, rect);
      sky.frame(rect);
      outside.frame(rect, dt);
    };
  }

  /*
   * The window's on-screen bounding box (CSS px) as `camera` sees it, written into `out` ({ left, top, width, height })
   * and returned. Allocation-free after the first call; the camera's world matrix must be current.
   */
  var corners = null;
  var corner = null;
  function windowRect(camera, out) {
    if (!corners) {
      var o = NOEL.desk3d.windowOpening;
      corners = [
        new THREE.Vector3(o.x[0], o.y[0], o.z), new THREE.Vector3(o.x[1], o.y[0], o.z),
        new THREE.Vector3(o.x[0], o.y[1], o.z), new THREE.Vector3(o.x[1], o.y[1], o.z)
      ];
      corner = new THREE.Vector3();
    }
    var left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (var i = 0; i < corners.length; i++) {
      corner.copy(corners[i]).project(camera);
      var x = (corner.x + 1) / 2 * innerWidth;
      var y = (1 - corner.y) / 2 * innerHeight;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    out.left = left; out.top = top; out.width = right - left; out.height = bottom - top;
    return out;
  }

  /*
   * Where a mesh's bounding-box corners land on screen (CSS px), and its depth range along the view. The corners'
   * outline (their convex hull) contains everything the mesh draws.
   */
  function onScreen(mesh, camera) {
    var box = ownBox(mesh);
    var out = { points: [], near: Infinity, far: -Infinity };
    var v = new THREE.Vector3();
    for (var i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      v.applyMatrix4(mesh.matrixWorld);
      var depth = -v.clone().applyMatrix4(camera.matrixWorldInverse).z;
      out.near = Math.min(out.near, depth);
      out.far = Math.max(out.far, depth);
      v.project(camera);
      out.points.push([(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]);
    }
    return out;
  }

  /* A mesh's bounding box in its own space; for a built Object (a Group), the box around all its meshes. */
  function ownBox(obj) {
    if (obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      return obj.geometry.boundingBox;
    }
    var box = new THREE.Box3();
    var part = new THREE.Box3();
    var toOwn = new THREE.Matrix4();
    var inverse = obj.matrixWorld.clone().invert();
    obj.traverse(function (o) {
      if (!o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(part.copy(o.geometry.boundingBox).applyMatrix4(toOwn.multiplyMatrices(inverse, o.matrixWorld)));
    });
    return box;
  }

  NOEL.desk3d = {
    PLACEHOLDER: PLACEHOLDER,
    mount: mount,
    windowRect: windowRect,
    _debug: {
      frames: function () { return scene ? scene.frames() : 0; },
      running: function () { return !!scene && scene.running(); },
      headYaw: function () { return scene ? scene.headYaw() : 0; }, // degrees from the resting view
      outside: function () { return outside ? outside.debug() : null; },
      inspect: function () { return NOEL.desk3d.inspect.state(); },
      group: function (id) { var m = objects && objects.byId(id); return m || null; }, // an Object's own group, for the check
      clock: function () { return clock ? clock.shown() : null; },
      sound: function () { return NOEL.desk3d.sound.state(); }, // { started, room, paused, phone, voices, last, ... }
      /* Where the clock's centre is on screen now (CSS px). */
      clockPoint: function () {
        if (!clock) return null;
        var v = clock.group.getWorldPosition(new THREE.Vector3());
        return NOEL.desk3d._debug.screenOf(v.x, v.y, v.z);
      },
      /* Where a world point (metres) is on screen now, in CSS px. */
      screenOf: function (x, y, z) {
        if (!scene) return null;
        scene.camera.updateMatrixWorld();
        var v = new THREE.Vector3(x, y, z).project(scene.camera);
        return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
      },
      feel: function (id) { return NOEL.desk3d.feel.state(id); }, // { lift, ink, holders }
      opening: function () { return NOEL.desk3d.opening.phase(); }, // 'lamp' | 'roll' | 'done'
      openingTime: function () { return NOEL.desk3d.opening.time(); }, // seconds into the opening (null when none plays)
      pickup: function () { return NOEL.desk3d.pickup.state(); }, // { phase, id, quick, progress }
      /* A live tuning knob for the Outside's framing: merges `patch` into its OUTSIDE table and redraws. */
      tuneOutside: function (patch) { return outside ? outside.tune(patch) : null; },
      /* Frees the Outside (its world and canvas); the Sky takes the window back. Safe to call twice. */
      disposeOutside: function () { if (outside) outside.dispose(); },
      windowRect: function () { return windowRect(scene.camera, { left: 0, top: 0, width: 0, height: 0 }); }, // where the window is now
      labels: function () {
        var texts = [];
        if (scene) scene.scene.traverse(function (o) { if (o.userData.label) texts.push(o.userData.label); });
        return texts;
      },
      objects: function () {
        return objects ? objects.meshes.map(function (m) {
          return { id: m.userData.slotId, spot: m.userData.spot, kind: m.userData.kind };
        }) : [];
      },
      /* An Object's centre in CSS pixels, where the Seat sees it now (or, with `resting`, from the resting view). */
      screenPoint: function (id, resting) {
        var mesh = objects && objects.byId(id);
        if (!mesh) return null;
        var camera = resting ? scene.restCamera() : scene.camera;
        camera.updateMatrixWorld();
        var v = mesh.getWorldPosition(new THREE.Vector3()).project(camera);
        return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
      },
      /*
       * Where the Seat sees each Object and label in the resting view if `slots` were the roster (not where the head
       * is now, so a pointer parked at a screen edge can't change the answer): built off-scene from the same layout
       * and sizing code, measured (see onScreen), then thrown away.
       */
      layout: function (slots) {
        if (!scene) return null;
        var group = new THREE.Group();
        NOEL.desk3d.buildObjects(group, NOEL.desk3d.assignSpots(slots));
        group.updateMatrixWorld(true);
        var camera = scene.restCamera();
        var out = { objects: [], labels: [] };
        group.children.forEach(function (mesh) {
          var r = onScreen(mesh, camera);
          if (mesh.userData.label) {
            r.text = mesh.userData.label;
            out.labels.push(r);
            mesh.material.map.dispose();
            mesh.material.dispose(); // label materials are per label; Object materials are shared, so they stay
          } else {
            r.id = mesh.userData.slotId;
            r.spot = mesh.userData.spot;
            out.objects.push(r);
          }
          mesh.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); // a built Object is a Group of meshes
        });
        return out;
      }
    }
  };
})();
