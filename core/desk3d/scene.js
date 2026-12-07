/*
 * core/desk3d/scene.js: the 3D desk's renderer, Seat camera and frame loop. Daniel-owned.
 * createScene(canvas) throws if WebGL 2 can't be created (desk3d.js then falls back to the classic desk).
 * The renderer clears to transparent so the Sky canvas behind it shows through the window.
 * Head-follow: the Seat turns toward the mouse, eased: a few degrees around the centre of the screen, ramping
 * up toward the edges so the far ends of the desk come into view. Off under reduced motion, which widens the
 * resting FOV instead so the whole desk fits.
 * After an App is put down the head holds the centre until the pointer has moved SEAT.holdPx from where it was
 * (holdUntilMoved), so putting down with the top-left arrow doesn't swing the view toward that corner (checkpoint d).
 */
(function () {
  'use strict';

  /* Seat: tuned at checkpoint a (head turn widened after it). Units are metres; the desk top is at y = 0.75. */
  var SEAT = {
    eye: [0, 1.38, 1.15],
    target: [0, 0.88, -0.25],
    fov: 50,        // vertical, degrees, at 16:9 and wider
    fovReduced: 74, // the same under reduced motion (no head-follow), so both desk ends fit (usable surface)
    aspect: 16 / 9, // narrower screens widen the vertical FOV to keep this horizontal framing
    // Head-follow, as degrees per unit of pointer offset (-1 at one screen edge .. 1 at the other):
    yaw: 4,         // centre slope, unchanged inside the middle of the screen
    pitch: 2,
    yawMax: 30,     // reached at the left/right edges
    pitchMax: 8,    // reached at the top/bottom edges
    rampFrom: 0.7,  // offset where the ramp starts: the middle 70% keeps the centre slope, so Objects near the
                    // screen edges barely move while you aim at them (checkpoint c)
    ease: 6,        // head-follow easing rate: 1 - exp(-ease * dt)
    holdPx: 40      // after Put down, the pointer moves this far before head-follow resumes (checkpoint d)
  };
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

  function createScene(canvas) {
    // Create the context ourselves: THREE.WebGLRenderer logs a console error before throwing when it can't.
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) throw new Error('WebGL 2 is unavailable');

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, antialias: true, alpha: true });
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); // cap for 60fps on high-DPI old laptops

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(SEAT.fov, innerWidth / innerHeight, 0.05, 20);
    camera.position.fromArray(SEAT.eye);
    camera.rotation.order = 'YXZ'; // yaw about the world up, then pitch

    // The Seat's resting direction as yaw/pitch angles, so head-follow can add small offsets to them.
    var look = new THREE.Vector3().fromArray(SEAT.target).sub(camera.position);
    var baseYaw = Math.atan2(-look.x, -look.z);
    var basePitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
    var head = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
    var pointer = { x: 0, y: 0, known: false }; // the mouse's last position, tracked even while an App is open
    var hold = { on: false, x: 0, y: 0, known: false }; // holding the centre, and where the pointer was then

    /* Hold the resting view until the pointer moves SEAT.holdPx from where it is now (or from its first move). */
    function holdUntilMoved() {
      head.toYaw = head.toPitch = 0;
      hold.on = true;
      hold.x = pointer.x;
      hold.y = pointer.y;
      hold.known = pointer.known;
    }

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.known = true;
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
      if (reduceMotion.matches) {
        head.yaw = head.pitch = 0;
      } else {
        var k = 1 - Math.exp(-SEAT.ease * dt);
        head.yaw += (head.toYaw - head.yaw) * k;
        head.pitch += (head.toPitch - head.pitch) * k;
      }
      camera.rotation.set(basePitch + head.pitch, baseYaw + head.yaw, 0);
    }

    function resize() {
      renderer.setSize(innerWidth, innerHeight, false); // CSS sizes the canvas; this sets its buffer
      camera.aspect = innerWidth / innerHeight;
      // Narrower than 16:9: widen the vertical FOV so the framing left to right stays the same.
      var fov = reduceMotion.matches ? SEAT.fovReduced : SEAT.fov;
      var tanHalf = Math.tan(fov / 2 * DEG) * Math.max(1, SEAT.aspect / camera.aspect);
      camera.fov = 2 * Math.atan(tanHalf) / DEG;
      camera.updateProjectionMatrix();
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
      /* A copy of the camera at the Seat's resting view, whatever the head is doing (for the check's measurements). */
      restCamera: function () {
        var c = camera.clone();
        c.rotation.order = 'YXZ';
        c.rotation.set(basePitch, baseYaw, 0);
        c.updateMatrixWorld(true);
        return c;
      },
      headYaw: function () { return head.yaw / DEG; }, // degrees from the Seat's resting direction
      /* The most the head can turn from the resting view, in degrees (zero under reduced motion, where it never turns). */
      headRange: function () {
        return reduceMotion.matches ? { yaw: 0, pitch: 0 } : { yaw: SEAT.yawMax, pitch: SEAT.pitchMax };
      }
    };
  }

  NOEL.desk3d.createScene = createScene;
})();
