/*
 * core/desk3d/inspect.js: Inspect, for Toys and Gadgets. Daniel-owned.
 * Clicking a Toy or Gadget lifts it from its Spot to a point in front of the Seat. The desk behind keeps drawing,
 * dimmed and blurred (a CSS backdrop blur under a second transparent canvas that holds only the lifted Object).
 * Drag the body to turn it over, any way: it stays exactly where you leave it, and a flick keeps it coasting for a
 * moment before friction stops it. Press and drag a playable part to work it (objectapi.js). Put down is core's
 * usual control: the arrow, Escape, or Back (Inspect takes one history entry, which Put down gives back).
 * The lift arrives with a spring (a slight overshoot); the blur behind grows with it, from none to INSPECT.blur, and
 * shrinks again as it is lowered. Opening takes the Object from rest (feel.rest), so one lifted by hover is Inspected
 * from, and put back at, its rest height.
 * Reduced motion: no lift and no coasting, just the dim (its blur full at once) and a plain fade.
 * The Object itself is lifted off its Spot (not a copy) and set back on it when put down, so whatever you did to it
 * (a needle moved, a knob turned) is still there.
 * Sound (sound.js): a soft lift as it opens, and a thump once it is lowered back onto its Spot.
 * Santa's mittens (arm.js, phase 7), once the arm has loaded: as it lifts, both of his arms reach in from below and hold
 * it from either side (Blender's reach and grip, the left arm a mirror of the right); the Object turns between them as
 * you drag it. Lowered, they let go and withdraw with it. Reduced motion: no mittens.
 * enableInspect(sceneApi, objectsApi) wires it up once the Objects exist (desk3d.js); picking.js calls inspect.open.
 * openPiece(id, group, def, title) holds a Decoration the same way (the snow globe, globe.js): `def` is an Object
 * definition of its own ({ parts, best, frame, settle, tap }). A tap on the held thing (a press and release on it,
 * quick and without dragging) calls def.tap, if it has one: the globe shakes.
 * An Object or piece whose def has `still: true` (the snow globe, the boombox) is never turned by a drag: it stays held
 * at its best angle, and its playable parts and tap still work. Such a def may take the drag itself instead:
 * def.drag(dx, dy, dt, inst) on every move (the globe is shaken by it) and def.release(inst) when it is let go.
 */
(function () {
  'use strict';

  var INSPECT = {
    distance: 0.5,         // metres in front of the Seat
    drop: 0.02,            // held a little below the middle of the view
    size: 0.3,             // the Object's widest side when held, metres
    best: [0.5, -0.4, 0],  // its best angle (radians about x, y, z): the top tipped toward the Seat, turned a little
    lift: 0.5,             // seconds, desk to hand
    lower: 0.38,           // seconds, hand to desk
    liftEase: 'back.out(1.25)', // the lift lands with a slight spring
    lowerEase: 'power2.inOut',
    blur: 7,               // px: the backdrop blur behind the held Object once it has arrived (grows with the lift)
    friction: 3,           // 1/s: how quickly a flick coasts to a stop (higher stops sooner)
    turnRate: 0.011,       // radians turned per pixel dragged
    maxSpin: 12,           // rad/s: the fastest a flick can leave it spinning
    tap: { ms: 350, px: 6 }, // a press and release on the held thing within this long and this far is a tap (def.tap)
    mitts: {
      side: 0.168,         // metres from the middle of the held Object to each palm (it is INSPECT.size wide at most)
      low: 0.05,           // the palms sit this far below its middle, so they cradle it more than cover it
      tilt: 0.62,          // radians: the arms tipped up from the desk's reach, so they come from below the view
      reach: 0.62          // seconds: the reach and grip as it lifts (the withdraw takes INSPECT.lower)
    }
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var sceneApi = null;
  var objectsApi = null;
  var overlay = null;  // { el, canvas, renderer, scene, camera } once the first Inspect has opened
  var active = null;   // the Object being held
  var backPending = false; // a history.back() of ours hasn't landed yet

  /* Reused every frame so the loop allocates nothing. */
  var tmp = { m: new THREE.Matrix4(), v: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, 'YXZ') };
  function bestAngle(def) {
    var b = def.best || INSPECT.best; // an Object may set its own best angle (a dial faces the Seat more squarely)
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(b[0], b[1], b[2]));
  }
  var heldPos = new THREE.Vector3(0, -INSPECT.drop, -INSPECT.distance);

  function pose() { return { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 }; }

  function ensureOverlay() {
    if (overlay) return true;
    var el = document.createElement('div');
    el.className = 'inspect';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.tabIndex = -1;
    el.innerHTML = '<div class="inspect__dim"></div><canvas class="inspect__canvas"></canvas>';
    var canvas = el.querySelector('canvas');
    var renderer;
    try {
      var gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
      if (!gl) throw new Error('WebGL 2 is unavailable');
      renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, antialias: true, alpha: true });
    } catch (e) {
      console.warn('[NOEL] Inspect unavailable', e && e.message);
      return false;
    }
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(NOEL.desk3d.pixelRatio(window.devicePixelRatio, NOEL.desk3d.phone.is())); // (scene.js)

    var scene = new THREE.Scene();
    var P = NOEL.desk3d.PLACEHOLDER;
    scene.add(new THREE.HemisphereLight(P.skyLight, P.groundLight, 1.4));
    var key = new THREE.DirectionalLight(P.lamp, 2.2);
    key.position.set(-0.6, 1, 0.8);
    scene.add(key);
    var camera = new THREE.PerspectiveCamera(sceneApi.camera.fov, innerWidth / innerHeight, 0.02, 5);

    sceneApi.renderer.domElement.parentNode.appendChild(el);
    overlay = { el: el, canvas: canvas, renderer: renderer, scene: scene, camera: camera };
    window.addEventListener('resize', resize);
    bindPointer(canvas);
    return true;
  }

  function resize() {
    if (!overlay || !active) return;
    overlay.renderer.setSize(innerWidth, innerHeight, false);
    overlay.camera.aspect = innerWidth / innerHeight;
    overlay.camera.fov = sceneApi.camera.fov; // the same view as the desk, so the lift starts exactly at the Spot
    overlay.camera.updateProjectionMatrix();
  }

  /* The Object's frame (its desk position and turn) as seen from the Seat, in the overlay camera's space. */
  function deskPose(a, out) {
    sceneApi.camera.updateMatrixWorld();
    tmp.m.copy(sceneApi.camera.matrixWorldInverse).multiply(a.deskMatrix);
    tmp.m.decompose(out.pos, out.quat, tmp.s);
    out.scale = tmp.s.x;
    out.pos.add(tmp.v.copy(a.centre).applyQuaternion(out.quat)); // the pivot sits at the Object's centre
  }

  function heldPose(a, out) {
    out.pos.copy(heldPos);
    out.quat.copy(a.orient);
    out.scale = a.heldScale;
  }

  /* Eased 0..1 from where the Object is now to its target pose (held, or back on the desk). */
  function moveTo(a, mode, seconds, done) {
    if (a.tween) a.tween.kill();
    a.mode = mode;
    a.from.pos.copy(a.pivot.position);
    a.from.quat.copy(a.pivot.quaternion);
    a.from.scale = a.pivot.scale.x;
    a.blurFrom = a.blur;
    a.p.t = 0;
    a.arrived = false;
    a.moving = false;
    if (reduceMotion.matches || seconds === 0) {
      a.p.t = 1;
      setBlur(a, mode === 'held' ? 1 : 0); // no growing: the full blur at once
      if (done) done();
      return;
    }
    a.moving = true; // until the tween ends: the lift's spring takes t past 1 on the way, and frame() follows it there
    a.tween = gsap.to(a.p, {
      t: 1, duration: seconds, ease: mode === 'held' ? INSPECT.liftEase : INSPECT.lowerEase,
      onComplete: function () { a.moving = false; if (done) done(); }
    });
  }

  /* The backdrop blur, as a share (0..1) of INSPECT.blur; written only when it changes. */
  function setBlur(a, share) {
    if (share === a.blur) return;
    a.blur = share;
    overlay.el.style.setProperty('--inspect-blur', (share * INSPECT.blur).toFixed(2) + 'px');
  }

  /* Turn the Object by `yaw` about the Seat's up and `pitch` about its right, whatever way it is facing now. */
  function turnBy(a, yaw, pitch) {
    tmp.e.set(pitch, yaw, 0, 'YXZ');
    a.orient.premultiply(tmp.q.setFromEuler(tmp.e)).normalize();
  }

  /* After a flick it keeps turning for a moment, then friction stops it where it is. It never returns anywhere. */
  function stepCoast(a, dt) {
    if (a.drag === 'turn') return;
    if (reduceMotion.matches) { a.spin.x = a.spin.y = 0; return; }
    if (a.spin.x === 0 && a.spin.y === 0) return;
    dt = Math.min(dt, 0.1);
    turnBy(a, a.spin.x * dt, a.spin.y * dt);
    var keep = Math.exp(-INSPECT.friction * dt);
    a.spin.x *= keep;
    a.spin.y *= keep;
    if (Math.abs(a.spin.x) + Math.abs(a.spin.y) < 0.02) a.spin.x = a.spin.y = 0;
  }

  /* Santa's two arms reach in for the lift (if the arm has loaded, and motion is welcome). */
  function mittsIn(a) {
    var arm = NOEL.desk3d.arm;
    var right = arm && arm.get('right');
    var left = arm && arm.get('left');
    if (!right || !left || reduceMotion.matches) return;
    var M = INSPECT.mitts;
    a.mitts = [right, left].map(function (rig, i) {
      var holder = new THREE.Group(); // stands at the palm, tipped up; the left one is mirrored by its rig
      holder.position.set(i ? -M.side : M.side, heldPos.y - M.low, heldPos.z);
      holder.rotation.x = M.tilt;
      holder.add(rig.root);
      overlay.scene.add(holder);
      rig.at(0);
      return { rig: rig, holder: holder };
    });
    a.mittClock = 0;
    a.mittEnd = NOEL.desk3d.arm.TIME.HELD;
    a.mittRate = a.mittEnd / M.reach;
  }

  /* They let go and pull back out as it is lowered. */
  function mittsOut(a) {
    if (!a.mitts) return;
    var T = NOEL.desk3d.arm.TIME;
    a.mittClock = Math.max(a.mittClock, T.HELD);
    a.mittEnd = T.END;
    a.mittRate = (T.END - T.HELD) / INSPECT.lower;
  }

  function stepMitts(a, dt) {
    if (!a.mitts) return;
    a.mittClock = Math.min(a.mittEnd, a.mittClock + Math.min(dt, 0.1) * a.mittRate);
    for (var i = 0; i < a.mitts.length; i++) a.mitts[i].rig.at(a.mittClock);
  }

  function mittsAway(a) {
    if (!a.mitts) return;
    a.mitts.forEach(function (m) { m.holder.remove(m.rig.root); overlay.scene.remove(m.holder); });
    a.mitts = null;
  }

  var target = pose();
  function frame(dt) {
    var a = active;
    if (!a) return;
    stepCoast(a, dt);
    stepMitts(a, dt);
    if (a.mode === 'held') heldPose(a, target); else deskPose(a, target);
    var t = a.p.t;
    if (!a.moving) { // the move is over: exactly on the target, and it tracks it from now on (a drag turns `orient`)
      a.pivot.position.copy(target.pos);
      a.pivot.quaternion.copy(target.quat);
      a.pivot.scale.setScalar(target.scale);
      a.arrived = true;
    } else { // unclamped: the lift's overshoot (t above 1) carries it a little past the target and back
      a.pivot.position.lerpVectors(a.from.pos, target.pos, t);
      a.pivot.quaternion.slerpQuaternions(a.from.quat, target.quat, t);
      a.pivot.scale.setScalar(a.from.scale + (target.scale - a.from.scale) * t);
    }
    setBlur(a, a.blurFrom + ((a.mode === 'held' ? 1 : 0) - a.blurFrom) * Math.max(0, Math.min(1, t)));
    if (a.inst.def.frame && !a.closing) a.inst.def.frame(dt, a.time += dt, a.inst);
    overlay.renderer.render(overlay.scene, overlay.camera);
  }

  /* ------------------------------------------------------------------ pointer */

  var raycaster = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var hits = [];

  function bindPointer(canvas) {
    var last = { x: 0, y: 0, t: 0 };
    var down = { x: 0, y: 0, t: 0, on: false }; // where and when the press began, and whether it was on the held thing
    var speed = { x: 0, y: 0 }; // px/s, smoothed, so a flick leaves it spinning

    canvas.addEventListener('pointerdown', function (e) {
      var a = active;
      if (!a || a.closing || a.drag) return;
      canvas.setPointerCapture(e.pointerId);
      ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      overlay.camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, overlay.camera);
      hits.length = 0;
      raycaster.intersectObject(a.pivot, true, hits);
      var name = hits.length ? hits[0].object.userData.part : null;
      var part = name && a.inst.def.parts[name];
      a.drag = part && part.playable ? 'part' : 'turn';
      a.dragPart = a.drag === 'part' ? { name: name, mesh: hits[0].object, spec: part, local: hits[0].object.worldToLocal(hits[0].point.clone()) } : null;
      last.x = e.clientX; last.y = e.clientY; last.t = e.timeStamp;
      down.x = e.clientX; down.y = e.clientY; down.t = e.timeStamp; down.on = hits.length > 0;
      speed.x = speed.y = 0;
      a.spin.x = a.spin.y = 0; // grabbing it stops it
      canvas.style.cursor = a.drag === 'turn' && a.inst.def.still && !a.inst.def.drag ? '' : 'grabbing';
      if (a.dragPart && a.dragPart.spec.onPress) a.dragPart.spec.onPress(partEvent(a, 0, 0));
    });

    canvas.addEventListener('pointermove', function (e) {
      var a = active;
      if (!a || !a.drag) return;
      var dx = e.clientX - last.x;
      var dy = e.clientY - last.y;
      var dt = Math.max((e.timeStamp - last.t) / 1000, 0.004);
      last.x = e.clientX; last.y = e.clientY; last.t = e.timeStamp;
      if (a.drag === 'part') {
        if (a.dragPart.spec.onDrag) a.dragPart.spec.onDrag(partEvent(a, dx, dy));
        return;
      }
      if (a.inst.def.still) { // held still: a drag doesn't turn it, but the def may take it (the globe shakes)
        if (a.inst.def.drag) a.inst.def.drag(dx, dy, dt, a.inst);
        return;
      }
      turnBy(a, dx * INSPECT.turnRate, dy * INSPECT.turnRate);
      speed.x += (dx / dt - speed.x) * 0.4;
      speed.y += (dy / dt - speed.y) * 0.4;
    });

    function release(e) {
      var a = active;
      if (!a || !a.drag) return;
      var was = a.drag;
      a.drag = null;
      canvas.style.cursor = '';
      if (was === 'part') {
        if (a.dragPart.spec.onRelease) a.dragPart.spec.onRelease(partEvent(a, 0, 0));
        a.dragPart = null;
        return;
      }
      if (a.inst.def.release) a.inst.def.release(a.inst);
      var tap = a.inst.def.tap && down.on && e && e.type === 'pointerup' && e.timeStamp - down.t <= INSPECT.tap.ms &&
        Math.hypot(e.clientX - down.x, e.clientY - down.y) <= INSPECT.tap.px;
      if (tap) { // a tap, not a turn: no flick
        a.spin.x = a.spin.y = 0;
        a.inst.def.tap(a.inst);
        return;
      }
      if (a.inst.def.still) return; // no flick either
      var cap = INSPECT.maxSpin;
      var stale = e && e.timeStamp - last.t > 80; // held still before letting go: no flick
      a.spin.x = stale ? 0 : Math.max(-cap, Math.min(cap, speed.x * INSPECT.turnRate));
      a.spin.y = stale ? 0 : Math.max(-cap, Math.min(cap, speed.y * INSPECT.turnRate));
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
  }

  function partEvent(a, dx, dy) {
    return { part: a.dragPart.mesh, name: a.dragPart.name, group: a.inst.group, dx: dx, dy: dy, local: a.dragPart.local };
  }

  /* ------------------------------------------------------------------ open / close */

  function open(id) {
    if (active || !sceneApi) return false;
    var mesh = objectsApi.byId(id);
    var slot = NOEL.slots().filter(function (s) { return s.id === id; })[0];
    if (!mesh || !slot || !ensureOverlay()) return false;
    var inst = mesh.userData.inst; // the Object itself, not a copy: whatever you change stays changed when it goes back
    if (!inst) return false;
    NOEL.desk3d.feel.rest(id); // from its rest height, not a hover's lift: it comes back to rest too
    return hold(id, inst, slot.title);
  }

  /* Holds the Decoration `group` (standing on the desk) as if it were a Toy with the definition `def`. */
  function openPiece(id, group, def, title) {
    if (active || !sceneApi || !group || group.parent !== sceneApi.scene || !ensureOverlay()) return false;
    return hold(id, { group: group, def: def, parts: {} }, title);
  }

  /* Lifts `inst.group` off the desk into the lamplight (open and openPiece). */
  function hold(id, inst, title) {
    var group = inst.group;

    // Remember where it stands on the desk, then measure it with no turn so its size and centre are its own.
    group.updateMatrixWorld(true);
    var deskMatrix = group.matrixWorld.clone();
    var home = { parent: group.parent, position: group.position.clone(), quaternion: group.quaternion.clone(), scale: group.scale.clone() };
    group.position.set(0, 0, 0);
    group.quaternion.identity();
    group.scale.set(1, 1, 1);
    group.updateMatrixWorld(true);

    // Rotate about the Object's middle, not its base: wrap it in a pivot and move it so its centre is the origin.
    var box = new THREE.Box3().setFromObject(group);
    var centre = box.getCenter(new THREE.Vector3());
    var size = box.getSize(new THREE.Vector3());
    var pivot = new THREE.Group();
    group.position.sub(centre);
    pivot.add(group); // this lifts it off the desk (it leaves the desk's scene)
    overlay.scene.add(pivot);

    var a = active = {
      id: id, title: title, inst: inst, pivot: pivot, centre: centre, deskMatrix: deskMatrix, home: home,
      heldScale: INSPECT.size / Math.max(size.x, size.y, size.z),
      best: bestAngle(inst.def), orient: bestAngle(inst.def), spin: { x: 0, y: 0 }, // how it faces now, and how fast a flick left it turning (rad/s)
      from: pose(), p: { t: 0 }, mode: 'held', tween: null, moving: false, arrived: false, closing: false,
      drag: null, dragPart: null, time: 0, putdown: null,
      blur: -1, blurFrom: 0, // the backdrop blur's share now (-1: not yet written) and where the current move began
      mitts: null, mittClock: 0, mittEnd: 0, mittRate: 0 // Santa's two arms (or null), their clip time, where it stops and how fast it gets there
    };
    mittsIn(a);
    setBlur(a, 0); // the blur starts at nothing and grows with the lift (frame)
    var start = pose();
    deskPose(a, start);
    pivot.position.copy(start.pos);
    pivot.quaternion.copy(start.quat);
    pivot.scale.setScalar(start.scale);

    overlay.el.hidden = false;
    overlay.el.setAttribute('aria-label', 'Inspecting ' + title);
    resize();
    overlay.el.offsetWidth; // flush, so the dim fades in rather than appearing
    overlay.el.classList.add('is-open');
    a.putdown = NOEL.fullscreen.makePutdown(overlay.el, function () { close(); });
    a.putdown.button.setAttribute('aria-label', 'Put down ' + title);
    history.pushState({ noelInspect: id }, '', location.href);
    NOEL.desk3d.sound.play('lift');
    sceneApi.keepHead(true); // the room behind stays still while it is held
    moveTo(a, 'held', INSPECT.lift);
    overlay.el.focus({ preventScroll: true });
    return true;
  }

  /* how.fromHistory: Back already left our entry. */
  function close(how) {
    var a = active;
    if (!a || a.closing) return;
    how = how || {};
    a.closing = true;
    a.drag = null;
    if (!how.fromHistory && history.state && history.state.noelInspect === a.id) {
      backPending = true;
      history.back();
    }
    overlay.el.classList.remove('is-open');
    mittsOut(a);
    moveTo(a, 'desk', INSPECT.lower, function () { teardown(a); });
  }

  function teardown(a) {
    if (active !== a) return;
    if (a.tween) a.tween.kill();
    a.putdown.destroy();
    a.putdown.button.remove();
    // Set it back on its Spot exactly as it was, with whatever you did to it (a needle, a knob, a lever) kept.
    if (a.inst.def.settle) a.inst.def.settle(a.inst);
    sceneApi.keepHead(false);
    overlay.scene.remove(a.pivot);
    mittsAway(a);
    a.home.parent.add(a.inst.group);
    a.inst.group.position.copy(a.home.position);
    a.inst.group.quaternion.copy(a.home.quaternion);
    a.inst.group.scale.copy(a.home.scale);
    overlay.el.hidden = true;
    active = null;
    NOEL.desk3d.sound.play('thump');
    if (document.activeElement && overlay.el.contains(document.activeElement)) sceneApi.renderer.domElement.parentNode.focus({ preventScroll: true });
  }

  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.isComposing || !active || active.closing) return;
    var held = active; // same rule as the App stage: a listener that handles Escape and prevents default keeps it
    setTimeout(function () { if (!e.defaultPrevented && active === held) close(); }, 0);
  });
  window.addEventListener('popstate', function () {
    if (backPending) { backPending = false; return; }
    if (active && !(history.state && history.state.noelInspect === active.id)) close({ fromHistory: true });
  });

  function enableInspect(scene, objects) {
    sceneApi = scene;
    objectsApi = objects;
    scene.onFrame(frame);
  }

  NOEL.desk3d.enableInspect = enableInspect;
  NOEL.desk3d.inspect = {
    open: open,
    openPiece: openPiece,
    close: close,
    current: function () { return active && !active.closing ? active.id : null; },
    /* For the check: where a point of the held Object's part (in the part's own space) is on screen, in CSS px. */
    partPoint: function (name, local) {
      var a = active;
      if (!a || !a.inst.parts[name]) return null;
      a.pivot.updateMatrixWorld(true);
      var v = a.inst.parts[name].localToWorld(new THREE.Vector3().fromArray(local)).project(overlay.camera);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
    },
    /* For the check: what Inspect is doing, and where the held Object is on screen (CSS px). */
    state: function () {
      var a = active;
      var v = tmp.v.copy(heldPos);
      if (overlay) v.applyMatrix4(overlay.camera.projectionMatrix);
      return {
        open: !!a && !a.closing,
        id: a ? a.id : null,
        settled: !!a && a.mode === 'held' && a.arrived,
        deskHidden: !!a && a.inst.group.parent !== a.home.parent, // lifted off its Spot
        deskShown: !objectsApi || objectsApi.meshes.every(function (m) { return m.parent === sceneApi.scene; }), // every Object is on the desk
        turned: a ? a.orient.angleTo(a.best) : 0, // radians away from its best angle
        coasting: !!a && (a.spin.x !== 0 || a.spin.y !== 0),
        point: { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }
      };
    }
  };
})();
