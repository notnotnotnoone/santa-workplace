/*
 * core/desk3d/scene.js: the 3D desk's renderer, Seat camera and frame loop. Daniel-owned.
 * createScene(canvas) throws if WebGL 2 can't be created (desk3d.js then falls back to the classic desk).
 * The renderer clears to transparent so the Sky canvas behind it shows through the window.
 * Head-follow: the Seat turns toward the mouse, eased: a few degrees around the centre of the screen, ramping
 * up toward the edges so the far ends of the desk come into view. Off under reduced motion, which widens the
 * resting FOV instead so the whole desk fits.
 * After an App is put down the head holds the centre until the pointer has moved SEAT.holdPx from where it was
 * (holdUntilMoved), so putting down with the top-left arrow doesn't swing the view toward that corner (checkpoint d).
 * While something is held in Inspect the head stays exactly where it is (keepHead(true)): dragging the held Object
 * never swings the room behind it.
 * Phones (phase 6, phone.js) get the map view instead: the camera looks down at SEAT.map.pitch degrees, set back just
 * far enough that the whole desk top and the window's lower part fit the screen whatever its shape (mapView), with a slow idle sway (sway) and no
 * head-follow (a finger never turns the head). Off under reduced motion, the sway holds still. The view is chosen on
 * every resize, so turning the phone or a change in phone.is() re-frames it.
 */
(function () {
  'use strict';

  /* Seat: tuned at checkpoint a (head turn widened after it). Units are metres; the desk top is at y = 0.75. */
  var SEAT = {
    eye: [0, 1.38, 1.15],
    target: [0, 0.95, -0.25], // Jeremy 2026-12-08: a touch higher, so the whole bigger window shows
    fov: 68,        // vertical, degrees, at 16:9 and wider (Jeremy: wider again, to take in the whole window)
    fovReduced: 80, // the same under reduced motion (no head-follow), so both desk ends fit (usable surface)
    aspect: 16 / 9, // narrower screens widen the vertical FOV to keep this horizontal framing
    // Head-follow, as degrees per unit of pointer offset (-1 at one screen edge .. 1 at the other):
    yaw: 4,         // centre slope, unchanged inside the middle of the screen
    pitch: 2,
    yawMax: 30,     // reached at the left/right edges
    pitchMax: 8,    // reached at the top/bottom edges
    rampFrom: 0.7,  // offset where the ramp starts: the middle 70% keeps the centre slope, so Objects near the
                    // screen edges barely move while you aim at them (checkpoint c)
    ease: 6,        // head-follow easing rate: 1 - exp(-ease * dt)
    holdPx: 40,     // after Put down, the pointer moves this far before head-follow resumes (checkpoint d)
    // Phones: the map view. It fits these points inside the screen less `margin` (a share of the half-screen), centred
    // top to bottom: the desk top (with room for tall things at the back and the front) and the whole window, which
    // shows the laptop's picture of the Outside: ice, ocean and sky (Jeremy, 2026-12-06; the design's 75 degrees hid the
    // window, and 55 showed only its lower half, which was all sky; then "tilt down more" from 40). About 175 px a metre
    // on a phone.
    map: {
      pitch: 50,     // degrees below the horizon
      fov: 55,       // vertical, degrees: puts the camera about 2.55 m up (under the 3 m walls), over the desk's front
      margin: 0.05,
      fit: [[-1.2, 0.75, -0.6], [1.2, 0.75, -0.6], [-1.2, 0.75, 0.6], [1.2, 0.75, 0.6],
        [-1.2, 1.15, -0.6], [1.2, 1.15, -0.6], [-1.2, 0.95, 0.6], [1.2, 0.95, 0.6],
        [-1.7, 0.84, -1.1], [1.7, 0.84, -1.1], [-1.7, 1.56, -1.1], [1.7, 1.56, -1.1]],
      sway: { yaw: 0.5, pitch: 0.3, period: [13, 17] } // degrees, and seconds per sway
    }
  };
  /*
   * How sharp the desk is drawn: the screen's own pixel density, up to these. Laptops are held to 1.5 for 60fps on old
   * high-DPI laptops; a phone's screen is small, so it gets its full density (Jeremy, 2026-12-06: 1.5 looked blurry).
   */
  var SHARP = { laptop: 1.5, phone: 3 };
  function pixelRatio(dpr, phone) {
    return Math.min(dpr > 0 ? dpr : 1, phone ? SHARP.phone : SHARP.laptop);
  }
  function isPhone() { return !!(NOEL.desk3d.phone && NOEL.desk3d.phone.is()); }

  var DEG = Math.PI / 180;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /*
   * Head angle (radians) for a pointer offset n in -1..1: exactly `centre * n` in the middle of the screen,
   * then a smoothstep ramp on top that brings it to `max` at the edge. The ramp levels off there (only the centre
   * slope continues), so the turn settles rather than snaps; the curve stays smooth and only ever increases.
   */
  function headAngle(n, centre, max) {
    var a = Math.min(1, Math.abs(n));
    var x = Math.max(0, (a - SEAT.rampFrom) / (1 - SEAT.rampFrom));
    var ramp = x * x * (3 - 2 * x);
    return (n < 0 ? -1 : 1) * (centre * a + (max - centre) * ramp) * DEG;
  }

  /*
   * The map view for a screen `aspect` wide: { position, pitch (radians, negative: looking down), fov (degrees) }.
   * The camera looks down at SEAT.map.pitch; its distance is found by bisection (the nearest at which every fit point
   * is inside the margin), then the spot it looks at moves along the desk until the fit is centred top to bottom.
   */
  var mapTmp = null;
  function mapView(aspect, out) {
    var M = SEAT.map;
    if (!mapTmp) {
      mapTmp = {
        camera: new THREE.PerspectiveCamera(M.fov, 1, 0.05, 20),
        points: M.fit.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }),
        v: new THREE.Vector3(), dir: new THREE.Vector3(), centre: new THREE.Vector3(), box: [0, 0, 0, 0]
      };
      mapTmp.camera.rotation.order = 'YXZ';
    }
    var t = mapTmp, cam = t.camera, pitch = -M.pitch * DEG;
    out = out || { position: new THREE.Vector3(), pitch: 0, fov: 0 };
    cam.aspect = aspect;
    cam.fov = M.fov;
    cam.updateProjectionMatrix();
    cam.rotation.set(pitch, 0, 0);
    t.dir.set(0, Math.sin(pitch), -Math.cos(pitch)); // where it looks
    t.centre.set(0, 0.75, 0);

    function extents(d) { // [left, right, bottom, top] of the fit points on screen, from distance d
      cam.position.copy(t.centre).addScaledVector(t.dir, -d);
      cam.updateMatrixWorld();
      var b = t.box;
      b[0] = b[2] = Infinity; b[1] = b[3] = -Infinity;
      for (var i = 0; i < t.points.length; i++) {
        t.v.copy(t.points[i]).project(cam);
        if (t.v.x < b[0]) b[0] = t.v.x;
        if (t.v.x > b[1]) b[1] = t.v.x;
        if (t.v.y < b[2]) b[2] = t.v.y;
        if (t.v.y > b[3]) b[3] = t.v.y;
      }
      return b;
    }
    var edge = 1 - M.margin;
    function nearest() { // the nearest distance at which every fit point is inside the margin
      var lo = 0.3, hi = 20;
      for (var i = 0; i < 60; i++) {
        var mid = (lo + hi) / 2, b = extents(mid);
        if (b[0] >= -edge && b[1] <= edge && b[2] >= -edge && b[3] <= edge) hi = mid; else lo = mid;
      }
      return hi;
    }
    var d = nearest();
    for (var pass = 0; pass < 24; pass++) {
      var e = extents(d), off = (e[2] + e[3]) / 2;
      if (Math.abs(off) < 0.002) break;
      t.centre.z -= off * 0.4; // off-centre upward: look further back
      d = nearest();
    }
    extents(d);
    out.position.copy(cam.position);
    out.pitch = pitch;
    out.fov = M.fov;
    return out;
  }

  /* The map view's idle sway at `t` seconds: { yaw, pitch } in radians, from rest at t = 0. */
  function sway(t, out) {
    var S = SEAT.map.sway;
    out = out || { yaw: 0, pitch: 0 };
    out.yaw = S.yaw * DEG * Math.sin(2 * Math.PI * t / S.period[0]);
    out.pitch = S.pitch * DEG * Math.sin(2 * Math.PI * t / S.period[1]);
    return out;
  }

  function createScene(canvas) {
    // Create the context ourselves: THREE.WebGLRenderer logs a console error before throwing when it can't.
    // As the default desk (watchdog.js), it refuses a software-only WebGL (no graphics chip, or acceleration turned
    // off: far too slow, often a blank screen), so the classic desk takes over. ?desk=3d tries anyway.
    var strict = NOEL.desk3d.watchdog ? NOEL.desk3d.watchdog.strict() : false;
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: true, failIfMajorPerformanceCaveat: strict });
    if (!gl) throw new Error(strict ? 'no fast WebGL 2 here (software rendering or none)' : 'WebGL 2 is unavailable');
    if (strict) {
      var info = gl.getExtension('WEBGL_debug_renderer_info');
      var gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) {
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext(); // give the context back
        throw new Error('software rendering (' + gpu + ')');
      }
    }

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, antialias: true, alpha: true });
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(pixelRatio(window.devicePixelRatio, isPhone()));

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(SEAT.fov, innerWidth / innerHeight, 0.05, 20);
    camera.position.fromArray(SEAT.eye);
    camera.rotation.order = 'YXZ'; // yaw about the world up, then pitch

    // The Seat's resting direction as yaw/pitch angles, so head-follow can add small offsets to them.
    var look = new THREE.Vector3().fromArray(SEAT.target).sub(camera.position);
    var seatYaw = Math.atan2(-look.x, -look.z);
    var seatPitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
    var baseYaw = seatYaw;     // the resting view now: the Seat's, or the map view's on a phone
    var basePitch = seatPitch;
    var view = 'seat';
    var map = { position: new THREE.Vector3(), pitch: 0, fov: 0 }; // the map view, refitted on every resize
    var swayAt = 0;            // seconds of map view so far (the sway's clock)
    var swayNow = { yaw: 0, pitch: 0 };
    var head = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
    var pointer = { x: 0, y: 0, known: false }; // the mouse's last position, tracked even while an App is open
    var hold = { on: false, x: 0, y: 0, known: false }; // holding the centre, and where the pointer was then
    /* The pick-up's zoom (pickup.js tweens `amount` 0..1): the view turns toward `yaw`/`pitch` and narrows by ZOOM_MAG. */
    var ZOOM_MAG = 2.6;
    var zoom = { amount: 0, yaw: 0, pitch: 0 };
    var baseFov = SEAT.fov; // the view's own FOV (resize), before any zoom
    var zoomTarget = new THREE.Vector3();
    function zoomAt(point) {
      zoomTarget.copy(point).sub(camera.position);
      zoom.yaw = Math.atan2(-zoomTarget.x, -zoomTarget.z);
      zoom.pitch = Math.atan2(zoomTarget.y, Math.hypot(zoomTarget.x, zoomTarget.z));
    }
    function applyZoom() {
      var a = Math.max(0, Math.min(1, zoom.amount));
      if (a > 0) {
        var dy = zoom.yaw - camera.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy)); // the short way round
        camera.rotation.set(camera.rotation.x + (zoom.pitch - camera.rotation.x) * a, camera.rotation.y + dy * a, 0);
      }
      var f = 2 * Math.atan(Math.tan(baseFov / 2 * DEG) / (1 + (ZOOM_MAG - 1) * a)) / DEG;
      if (Math.abs(camera.fov - f) > 1e-4) { camera.fov = f; camera.updateProjectionMatrix(); }
    }

    /* Hold the resting view until the pointer moves SEAT.holdPx from where it is now (or from its first move). */
    function holdUntilMoved() {
      head.toYaw = head.toPitch = 0;
      hold.on = true;
      hold.x = pointer.x;
      hold.y = pointer.y;
      hold.known = pointer.known;
    }

    var kept = false; // keepHead(true): the head stays put whatever the pointer does
    function keepHead(on) {
      kept = !!on;
      if (kept) { head.toYaw = head.yaw; head.toPitch = head.pitch; }
    }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.known = true;
      if (kept) return;
      if (hold.on) {
        if (!hold.known) { hold.x = e.clientX; hold.y = e.clientY; hold.known = true; }
        if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < SEAT.holdPx) return;
        hold.on = false; // moved far enough: follow again, easing in from the centre
      }
      var nx = (e.clientX / innerWidth) * 2 - 1; // -1 left .. 1 right
      var ny = (e.clientY / innerHeight) * 2 - 1; // -1 top .. 1 bottom
      head.toYaw = -headAngle(nx, SEAT.yaw, SEAT.yawMax);         // mouse right turns the head right
      head.toPitch = -headAngle(ny, SEAT.pitch, SEAT.pitchMax);   // mouse up tilts the head up
    });
    // The pointer left the window: ease back to the Seat's resting view.
    window.addEventListener('pointerout', function (e) {
      if (!e.relatedTarget) head.toYaw = head.toPitch = 0;
    });

    function followHead(dt) {
      if (view === 'map') { // no head-follow on a phone: the slow sway only
        if (reduceMotion.matches) swayNow.yaw = swayNow.pitch = 0;
        else sway(swayAt += dt, swayNow);
        camera.rotation.set(basePitch + swayNow.pitch, baseYaw + swayNow.yaw, 0);
        applyZoom();
        return;
      }
      if (reduceMotion.matches) {
        head.yaw = head.pitch = 0;
      } else {
        var k = 1 - Math.exp(-SEAT.ease * dt);
        head.yaw += (head.toYaw - head.yaw) * k;
        head.pitch += (head.toPitch - head.pitch) * k;
      }
      camera.rotation.set(basePitch + head.pitch, baseYaw + head.yaw, 0);
      applyZoom();
    }

    function resize() {
      renderer.setPixelRatio(pixelRatio(window.devicePixelRatio, isPhone()));
      renderer.setSize(innerWidth, innerHeight, false); // CSS sizes the canvas; this sets its buffer
      camera.aspect = innerWidth / innerHeight;
      if (isPhone()) { // the map view, fitted to this screen
        mapView(camera.aspect, map);
        view = 'map';
        camera.position.copy(map.position);
        baseYaw = 0;
        basePitch = map.pitch;
        camera.fov = baseFov = map.fov;
        camera.updateProjectionMatrix();
        followHead(0);
        return;
      }
      if (view === 'map') { // back from the map view to the Seat
        view = 'seat';
        camera.position.fromArray(SEAT.eye);
        baseYaw = seatYaw;
        basePitch = seatPitch;
      }
      // Narrower than 16:9: widen the vertical FOV so the framing left to right stays the same.
      var fov = reduceMotion.matches ? SEAT.fovReduced : SEAT.fov;
      var tanHalf = Math.tan(fov / 2 * DEG) * Math.max(1, SEAT.aspect / camera.aspect);
      camera.fov = baseFov = 2 * Math.atan(tanHalf) / DEG;
      camera.updateProjectionMatrix();
      applyZoom();
    }
    window.addEventListener('resize', resize);
    reduceMotion.addEventListener('change', resize);
    resize();

    var frameFns = [followHead];
    var afterFns = []; // run after the desk is drawn each frame (the glow, glow.js)
    var raf = 0;
    var last = 0;
    var frameCount = 0;

    function loop(now) {
      raf = requestAnimationFrame(loop);
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      for (var i = 0; i < frameFns.length; i++) frameFns[i](dt);
      renderer.render(scene, camera);
      for (var j = 0; j < afterFns.length; j++) afterFns[j](dt);
      frameCount++;
    }

    followHead(0); // face the Seat's direction before the first frame

    return {
      renderer: renderer,
      scene: scene,
      camera: camera,
      onFrame: function (fn) { frameFns.push(fn); },
      /* fn(dt) runs every frame just after the desk is drawn, to draw over it. */
      onAfterRender: function (fn) { afterFns.push(fn); },
      start: function () {
        if (raf) return;
        last = 0;
        raf = requestAnimationFrame(loop);
      },
      stop: function () {
        cancelAnimationFrame(raf);
        raf = 0;
      },
      running: function () { return raf !== 0; },
      frames: function () { return frameCount; },
      holdUntilMoved: holdUntilMoved,
      /* The pick-up's zoom: tween zoom.amount (0 rest .. 1 zoomed in) after aiming it with zoomAt(worldPoint). */
      zoom: zoom,
      zoomAt: zoomAt,
      keepHead: keepHead,
      /* A copy of the camera at the Seat's resting view, whatever the head is doing (for the check's measurements). */
      restCamera: function () {
        var c = camera.clone();
        c.rotation.order = 'YXZ';
        c.rotation.set(basePitch, baseYaw, 0);
        c.updateMatrixWorld(true);
        return c;
      },
      /* A copy of the camera at the Seat's resting view on a 16:9 laptop, whatever this screen is (the phone's window
         shows the laptop's picture of the Outside, outside.js). */
      seatCamera: function () {
        var c = camera.clone();
        c.position.fromArray(SEAT.eye);
        c.rotation.order = 'YXZ';
        c.rotation.set(seatPitch, seatYaw, 0);
        c.fov = SEAT.fov;
        c.aspect = SEAT.aspect;
        c.clearViewOffset();
        c.updateProjectionMatrix();
        c.updateMatrixWorld(true);
        return c;
      },
      headYaw: function () { return view === 'map' ? 0 : head.yaw / DEG; }, // degrees from the Seat's resting direction
      /* The most the head can turn from the resting view, in degrees (zero under reduced motion and in the map view). */
      headRange: function () {
        return reduceMotion.matches || view === 'map' ? { yaw: 0, pitch: 0 } : { yaw: SEAT.yawMax, pitch: SEAT.pitchMax };
      },
      /* 'seat' (the laptop's view) or 'map' (a phone's, phone.js). */
      view: function () { return view; },
      /* How much further down than the Seat the resting view looks, in radians (0 at the Seat; negative on a phone). */
      viewTilt: function () { return basePitch - seatPitch; },
      /* Re-frames the view (phone.js changes call it: a phone is told apart by more than its size). */
      resize: resize
    };
  }

  NOEL.desk3d.createScene = createScene;
  NOEL.desk3d.mapView = mapView;
  NOEL.desk3d.pixelRatio = pixelRatio;
  NOEL.desk3d.sway = sway;
})();
