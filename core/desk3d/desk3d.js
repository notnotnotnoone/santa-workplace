/*
 * core/desk3d/desk3d.js: the 3D desk behind ?desk=3d (namespace, placeholder colours, mount). Daniel-owned.
 * Loads first of the desk3d files; scene.js and room.js attach to NOEL.desk3d. mount() runs from boot only.
 * The Sky (core/aurora.js) is a canvas behind the scene; the scene clears to transparent, so the aurora
 * shows through the window in the back wall. Every frame the Sky is fitted to the window's on-screen
 * rectangle, so its curtains and mountain line sit inside the window and turn with the head.
 */
(function () {
  'use strict';

  var scene = null; // the running Scene, once mounted
  var sky = null;   // the aurora handle ({ pause, resume }), kept for later tasks

  /* Flat colours until the real look arrives. Every 3D material and light colour comes from here. */
  var PLACEHOLDER = {
    desk: '#c8743a',
    wall: '#3a3f4a',
    sill: '#8a6a4a',
    frame: '#a88a68',
    floor: '#34363d',
    app: '#f08a3c',
    toy: '#3cb4a8',
    gadget: '#e8c547',
    label: '#2a2a33',
    skyLight: '#9fb4d0',    // hemisphere: cool light from above
    groundLight: '#14161b', // hemisphere: dark bounce from below
    lamp: '#ffe0bd',        // the warm (not hot) point light at the future lamp
    stampFill: '#000000',   // temporary: the PLACEHOLDER stamp on the Sky, removed when the Sky is overhauled
    stampEdge: '#e6ebf2'
  };

  /* Returns false (after a console.warn) when WebGL is unavailable, so boot can mount the classic desk. */
  function mount(el) {
    el.innerHTML =
      '<canvas class="desk__sky" aria-hidden="true"></canvas>' +
      '<canvas class="desk3d__scene"></canvas>' +
      '<div class="win-layer"></div>'; // interim until Task 4's full-screen host

    try {
      scene = NOEL.desk3d.createScene(el.querySelector('.desk3d__scene'));
    } catch (e) {
      console.warn('[NOEL] WebGL unavailable; using the classic desk');
      el.innerHTML = '';
      return false;
    }

    el.classList.add('desk--3d');
    sky = NOEL.aurora.mount(el.querySelector('.desk__sky'));
    NOEL.windows.init(el.querySelector('.win-layer')); // interim until Task 4's full-screen host
    NOEL.desk3d.buildRoom(scene.scene);
    scene.onFrame(fitSkyToWindow());
    scene.start();
    return true;
  }

  /* Returns a frame fn that composes the Sky into the window's on-screen bounding box. */
  function fitSkyToWindow() {
    var o = NOEL.desk3d.opening;
    var corners = [[o.x[0], o.y[0]], [o.x[1], o.y[0]], [o.x[0], o.y[1]], [o.x[1], o.y[1]]];
    var v = new THREE.Vector3();
    var camera = scene.camera;
    return function () {
      camera.updateMatrixWorld();
      var left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      corners.forEach(function (c) {
        v.set(c[0], c[1], o.z).project(camera);
        var x = (v.x + 1) / 2 * innerWidth;
        var y = (1 - v.y) / 2 * innerHeight;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      });
      sky.frame({ left: left, top: top, width: right - left, height: bottom - top });
    };
  }

  NOEL.desk3d = {
    PLACEHOLDER: PLACEHOLDER,
    mount: mount,
    _debug: {
      frames: function () { return scene ? scene.frames() : 0; },
      running: function () { return !!scene && scene.running(); }
    }
  };
})();
