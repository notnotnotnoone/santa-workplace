/*
 * core/desk3d/scene.js: the 3D desk's renderer, Seat camera and frame loop. Daniel-owned.
 * createScene(canvas) throws if WebGL 2 can't be created (desk3d.js then falls back to the classic desk).
 * The renderer clears to transparent so the Sky canvas behind it shows through the window.
 * Head-follow: the Seat turns a few degrees toward the mouse, eased; off under reduced motion.
 */
(function () {
  'use strict';

  /* Seat: tuned at checkpoint a. Units are metres; the desk top is at y = 0.75. */
  var SEAT = {
    eye: [0, 1.38, 1.15],
    target: [0, 0.88, -0.25],
    fov: 50,        // vertical, degrees, at 16:9 and wider
    aspect: 16 / 9, // narrower screens widen the vertical FOV to keep this horizontal framing
    yaw: 4,         // head-follow range, degrees either side
    pitch: 2,
    ease: 6         // head-follow easing rate: 1 - exp(-ease * dt)
  };
  var DEG = Math.PI / 180;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var nx = (e.clientX / innerWidth) * 2 - 1; // -1 left .. 1 right
      var ny = (e.clientY / innerHeight) * 2 - 1; // -1 top .. 1 bottom
      head.toYaw = -nx * SEAT.yaw * DEG;   // mouse right turns the head right
      head.toPitch = -ny * SEAT.pitch * DEG; // mouse up tilts the head up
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
      // Narrower than 16:9: widen the vertical FOV so the desk and the space beside it stay in frame.
      var tanHalf = Math.tan(SEAT.fov / 2 * DEG) * Math.max(1, SEAT.aspect / camera.aspect);
      camera.fov = 2 * Math.atan(tanHalf) / DEG;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    var frameFns = [followHead];
    var raf = 0;
    var last = 0;
    var frameCount = 0;

    function loop(now) {
      raf = requestAnimationFrame(loop);
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      for (var i = 0; i < frameFns.length; i++) frameFns[i](dt);
      renderer.render(scene, camera);
      frameCount++;
    }

    followHead(0); // face the Seat's direction before the first frame

    return {
      renderer: renderer,
      scene: scene,
      camera: camera,
      onFrame: function (fn) { frameFns.push(fn); },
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
      frames: function () { return frameCount; }
    };
  }

  NOEL.desk3d.createScene = createScene;
})();
