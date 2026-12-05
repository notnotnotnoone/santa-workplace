/*
 * core/desk3d/desk3d.js: the 3D desk behind ?desk=3d (namespace, placeholder colours, mount). Daniel-owned.
 * Loads first of the desk3d files; scene.js and room.js attach to NOEL.desk3d. mount() runs from boot only.
 * The Sky (core/aurora.js) is a canvas behind the scene; the scene clears to transparent, so the aurora
 * shows through the opening in the back wall.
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
    floor: '#22252c',
    app: '#f08a3c',
    toy: '#3cb4a8',
    gadget: '#e8c547',
    label: '#2a2a33',
    skyLight: '#9fb4d0',    // hemisphere: cool light from above
    groundLight: '#14161b', // hemisphere: dark bounce from below
    lamp: '#ffc27a'         // the warm point light at the future lamp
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
    scene.start();
    return true;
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
