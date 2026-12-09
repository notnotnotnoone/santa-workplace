/*
 * core/desk3d/desk3d.js: the 3D desk behind ?desk=3d (namespace and mount). Daniel-owned.
 * Loads first of the desk3d files; the others (style, models, scene, room, outside, blotter, labels, layout, objects,
 * decorations, picking, feel, opening) attach to NOEL.desk3d. Every colour and material comes from style.js. mount()
 * runs from boot only, and starts the opening (opening.js): the lamp clicks on, then the Objects call the roll.
 * Apps open full screen (core/fullscreen.js) when their Object is picked up (picking.js, pickup.js: it floats into the
 * lamplight first). While one is open the desk stops drawing (scene, Sky and Outside), and picks up again when it is put
 * down, as the Object lands back on its Spot.
 * The Decorations (decorations.js) are built at mount and arrive as their models load; NOEL.desk3d.decorationsReady
 * resolves once every one is on the desk or left out. Their steam runs on the scene's frame, so it stops with the desk.
 * Then the ones you can use come alive: the snow globe (globe.js) and the snacks (treats.js). Everything you can pick
 * up glows (glow.js).
 * The window in the back wall shows the Outside (outside.js): the Polar Observatory's North Pole, drawn on a canvas
 * behind the transparent scene and fitted to the window's on-screen rectangle every frame, so it turns with the head.
 * It steps itself down on a slow machine (outside-ladder.js). Until its world has loaded, or if it can't, the old Sky
 * (core/aurora.js, a canvas further back) shows there instead, fitted the same way. While the window is off screen the
 * Outside isn't drawn, nor built.
 * Phones (phone.js, phase 6): the scene takes the map view, the labels stay inked, and the desk element carries
 * .desk--phone. Held upright, the turn-sideways card covers everything; the desk pauses behind it (unless an App already
 * has the screen) and the opening holds, so the lamp clicks on once the phone is sideways.
 */
(function () {
  'use strict';

  var scene = null;   // the running Scene, once mounted
  var sky = null;     // the aurora handle ({ pause, resume, frame }); frame fits it to the window
  var outside = null; // the Outside handle (outside.js): the observatory's world seen through the window
  var clock = null;   // the windowsill clock Decoration (clock.js)
  var decorations = null; // the Decorations on the desk (decorations.js: { ready, frame, debug, fx })
  var objects = null; // the placeholder Objects ({ meshes, byId }), once the font is in
  var cardUp = false; // a phone held upright: the turn-sideways card covers the desk (phone.js)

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
      decorations = NOEL.desk3d.buildDecorations(scene.scene);
      scene.onFrame(decorations.frame);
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
    NOEL.desk3d.decorationsReady = decorations.ready;
    // The Decorations you can use (the globe to shake, the snacks to eat and drink), each with its glow, once they're in.
    decorations.ready.then(function () {
      NOEL.desk3d.globe.enable(scene, decorations);
      if (NOEL.desk3d.treats) NOEL.desk3d.treats.enable(scene, decorations); // before the glow: it splits the cookies
      if (NOEL.desk3d.fog) NOEL.desk3d.fog.enable(scene); // the foggy window and the towel that wipes it (glows itself)
      ['snow-globe', 'cookies', 'milk', 'mug', 'candy-cane'].forEach(function (name) {
        if (!NOEL.desk3d.pieces.has(name)) return;
        decorations.copies(name).forEach(function (group) { NOEL.desk3d.glow.add('piece:' + name, group); });
      });
    }).catch(function (e) { console.error('[NOEL]', e); });
    sky = NOEL.aurora.mount(el.querySelector('.desk__sky'));
    outside = NOEL.desk3d.mountOutside(el, scene, sky); // falls back to the Sky alone if the world can't load
    NOEL.fullscreen.init(el);
    NOEL.desk3d.search.mount(el);
    NOEL.host = NOEL.fullscreen;
    NOEL.onHook('running', pauseWhileOpen);
    NOEL.desk3d.sound.enable(scene); // silent until the first key or click (sound.js)
    NOEL.desk3d.mute.mount(el);      // the mute button, bottom right (mute.js)
    if (NOEL.guide) NOEL.guide.mount(el); // the hands-off guide: welcome, "?", Rate, hover cards, App tutorials (core/guide.js)
    try {
      NOEL.desk3d.glow.enable(scene); // the yellow glow round what you can pick up (glow.js)
    } catch (e) {
      console.warn('[NOEL] the desk glow is unavailable', e && e.message);
    }
    scene.start();
    // The Blotter, Objects and labels arrive once the font is in (fontReady always resolves; the scene doesn't wait).
    var world = scene.scene;
    NOEL.desk3d.fontReady.then(function () {
      NOEL.desk3d.buildBlotter(world);
      objects = NOEL.desk3d.buildObjects(world, NOEL.desk3d.assignSpots(NOEL.slots()));
      objects.meshes.forEach(function (m) { NOEL.desk3d.glow.add(m.userData.slotId, m); });
      NOEL.desk3d.enablePicking(scene, objects);
      NOEL.desk3d.enableInspect(scene, objects);
      NOEL.desk3d.enableKeyboard(scene, objects);
      NOEL.desk3d.feel.enable(scene, objects);
      NOEL.desk3d.feel.inkAlways(NOEL.desk3d.phone.is()); // no hover on phones: every label inked
      // Santa's arm (arm.js) is switched off for now (Jeremy: it doesn't look right yet). To bring it back, call
      // NOEL.desk3d.arm.enable() here: pickup.js and inspect.js use it once it has loaded, and move as before without it.
      NOEL.desk3d.enablePickup(scene, objects);
      NOEL.desk3d.sound.objectsReady(objects); // the boombox's place (the music's pan) and its cones
      NOEL.desk3d.opening.objectsReady(objects); // the roll call can follow the lamp
    }).catch(function (e) { console.error('[NOEL]', e); });
    // The lamp clicks on (a deep link skips it, boot.js). It waits for the Objects above, so it starts after them.
    NOEL.desk3d.opening.start(el, scene);
    mountPhone(el);
    NOEL.desk3d.watchdog.watch(scene, scene.renderer.domElement); // falls back to the classic desk if it can't run well
    return true;
  }

  /* Phones (see the header): the map view, inked labels, safe areas, and the turn-sideways card. */
  function mountPhone(el) {
    var phone = NOEL.desk3d.phone;
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta && !/viewport-fit/.test(meta.content)) meta.content += ', viewport-fit=cover'; // env(safe-area-inset-*)
    el.classList.toggle('desk--phone', phone.is());
    phone.onChange(function () {
      el.classList.toggle('desk--phone', phone.is());
      scene.resize(); // the map view or the Seat, fitted to the screen as it is now
      if (NOEL.desk3d.feel) NOEL.desk3d.feel.inkAlways(phone.is());
    });
    phone.mountCard(el, function (up) {
      cardUp = up;
      NOEL.desk3d.opening.hold(up);
      if (NOEL.fullscreen.isOpen()) return; // an App has the screen: the desk is paused already, and stays so
      deskRuns(!up);
    });
  }

  /* Starts or stops drawing the desk: the scene, the Sky and the Outside. */
  function deskRuns(on) {
    if (on) {
      scene.start();
      sky.resume();
      outside.resume();
    } else {
      scene.stop();
      sky.pause();
      outside.pause();
    }
  }

  /* Nothing is drawn behind a full-screen App: stop the scene and the Sky while any App is open. */
  function pauseWhileOpen(open) {
    if (open) { // the running hook passes how many Apps are open
      NOEL.desk3d.pickup.settleLanding(); // a landing behind it lands now: the stopped scene would leave it in the air
      deskRuns(false);
      NOEL.desk3d.sound.pause();
    } else {
      NOEL.desk3d.sound.resume(); // first, so the landing's thump (an instant one under reduced motion) is heard
      scene.holdUntilMoved(); // put down: keep the centre view until the pointer moves (no swing to the arrow)
      NOEL.desk3d.pickup.putDown(); // the Object lands back on its Spot (nothing to land if it was opened another way)
      if (!cardUp) deskRuns(true); // a phone held upright: the desk waits behind the card (it lands once turned)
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
      // Off screen (a phone's map view looks down past it): nothing to draw, so the Outside isn't drawn or built.
      if (rect.left < innerWidth && rect.left + rect.width > 0 && rect.top < innerHeight && rect.top + rect.height > 0) {
        outside.frame(rect, dt);
      }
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

  /* Where the world point `v` (a Vector3, overwritten) lands in CSS pixels, seen from the Seat now or at rest. */
  function screenOf(v, resting) {
    var camera = resting ? scene.restCamera() : scene.camera;
    camera.updateMatrixWorld();
    v.project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  var GRID = 5; // the occlusion test's rays across each Object and label on screen, each way

  /* The rectangle (normalised device coordinates) around where the bounding-box corners of `object`'s meshes land. */
  function ndcRect(object, camera) {
    var r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    var v = new THREE.Vector3();
    object.traverse(function (o) {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      var box = o.geometry.boundingBox;
      for (var i = 0; i < 8; i++) {
        v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        v.applyMatrix4(o.matrixWorld).project(camera);
        r.x0 = Math.min(r.x0, v.x); r.x1 = Math.max(r.x1, v.x);
        r.y0 = Math.min(r.y0, v.y); r.y1 = Math.max(r.y1, v.y);
      }
    });
    return r;
  }

  /*
   * Every ray from `camera` through a GRID x GRID grid over each Object's and label's outline on screen that reaches
   * it but first hits a Decoration: [{ target, by }] (target: the slot id, or '<id> label'; by: the Decoration's
   * name). Only meshes block a view: the steam is see-through.
   */
  function blockedRays(group, built, camera) {
    var meshes = [];
    group.traverse(function (o) { if (o.isMesh) meshes.push(o); });
    var raycaster = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    var found = [];
    function cast(target, name, isTarget) {
      var r = ndcRect(target, camera);
      for (var i = 0; i < GRID; i++) {
        for (var j = 0; j < GRID; j++) {
          ndc.set(r.x0 + (r.x1 - r.x0) * (i + 0.5) / GRID, r.y0 + (r.y1 - r.y0) * (j + 0.5) / GRID);
          raycaster.setFromCamera(ndc, camera);
          var hits = raycaster.intersectObjects(meshes, false);
          var first = hits.length ? hits[0].object : null;
          if (!first || !first.userData.decoration) continue;
          var reaches = hits.some(function (h) { return isTarget(h.object); });
          if (reaches) found.push({ target: name, by: first.userData.decoration });
        }
      }
    }
    built.meshes.forEach(function (object) {
      var id = object.userData.slotId;
      var label = built.labelOf(id);
      cast(object, id, function (o) { return o.userData.slotId === id && !o.userData.label; });
      if (label) cast(label, id + ' label', function (o) { return o === label; });
    });
    return found;
  }

  /*
   * Frees what the occlusion test built off-scene: every mesh's geometry, each label's material and canvas, and each
   * steam wisp's own material. The shared palette materials and wisp textures stay.
   */
  function disposeOffScene(group) {
    group.traverse(function (o) {
      if (o.isMesh) o.geometry.dispose();
      if (o.userData.label) {
        o.material.map.dispose();
        o.material.dispose();
      }
      if (o.isSprite) o.material.dispose();
    });
  }

  NOEL.desk3d = {
    mount: mount,
    windowRect: windowRect,
    _debug: {
      frames: function () { return scene ? scene.frames() : 0; },
      running: function () { return !!scene && scene.running(); },
      view: function () { return scene ? scene.view() : null; }, // 'seat', or 'map' on a phone
      phoneCard: function () { return cardUp; }, // the turn-sideways card is up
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
        return mesh ? screenOf(mesh.getWorldPosition(new THREE.Vector3()), resting) : null;
      },
      /* Where a point on the desk ([x, y, z], metres) lands in CSS pixels, seen as screenPoint sees. */
      project: function (at, resting) {
        return scene ? screenOf(new THREE.Vector3().fromArray(at), resting) : null;
      },
      /* The Decorations' pieces ({ name, model, shown, at, triangles, meshes }) and effects (see decorations.js). */
      decorations: function () { return decorations ? decorations.debug() : []; },
      fx: function () { return decorations ? decorations.fx() : null; },
      /*
       * Which Decorations would hide part of an Object or its label from the Seat in the resting view if `slots` were
       * the roster: builds the Objects, labels and Decorations off-scene, waits for the Decorations, casts rays (see
       * blockedRays), then throws it all away. A Promise of [{ target, by }]: empty when nothing is hidden.
       */
      occlusion: function (slots) {
        if (!scene) return Promise.resolve(null);
        var group = new THREE.Group();
        var built = NOEL.desk3d.buildObjects(group, NOEL.desk3d.assignSpots(slots));
        return NOEL.desk3d.buildDecorations(group, slots).ready.then(function () {
          group.updateMatrixWorld(true);
          var found = blockedRays(group, built, scene.restCamera());
          disposeOffScene(group);
          return found;
        });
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
