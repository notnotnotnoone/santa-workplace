/*
 * core/desk3d/globe.js: the snow globe you can pick up and shake (Jeremy's fix list).
 * The globe stays a Decoration (decorations.js), but a click on it lifts it into Inspect like a Toy: it comes up in
 * front of the Seat, the desk dims behind it, it stays still while held (a drag doesn't turn it), and the usual put-down control, Escape or Back
 * sets it back where it stood. A tap on the held globe (a press and release that doesn't drag) shakes it: it jiggles
 * side to side for a moment, the snow is thrown up through the glass and whirls round before it settles again
 * (decorations.js's storm), and a glassy swish plays. Tap again to shake again.
 * The jiggle moves the globe's `shaker` group (the glass, the base, the tree and the snow together), so Inspect's own
 * pose of the globe is never touched; it is set back to rest when the globe is put down.
 * Reduced motion: no jiggle; the storm's flakes fade where they are thrown.
 */
(function () {
  'use strict';

  var GLOBE = {
    title: 'Snow globe',
    best: [0.15, 0, 0], // held nearly upright, its front to the Seat, tipped a little toward it
    jiggle: 0.008,      // metres side to side at the start of a shake
    roll: 0.18,         // radians of roll at the start of a shake
    rate: 7,            // shakes per second
    decay: 0.18         // seconds: how quickly a shake dies away (its time constant)
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function enable(sceneApi, decorations) {
    var group = decorations.piece('snow-globe');
    var snow = decorations.effect('snow-globe');
    if (!group || !snow || !snow.shaker) return; // left out (making way for a Toy), or its model didn't load
    var shaker = snow.shaker;
    var shake = -1; // seconds since the last tap's shake began (-1: still)

    function rest() {
      shake = -1;
      shaker.position.set(0, 0, 0);
      shaker.rotation.set(0, 0, 0);
    }

    var def = {
      parts: {},
      best: GLOBE.best,
      still: true, // a drag doesn't turn it: it stays upright, and a tap shakes it
      tap: function () {
        snow.stir();
        NOEL.desk3d.sound.play('shake');
        if (!reduceMotion.matches) shake = 0;
      },
      frame: function (dt) {
        if (shake < 0) return;
        shake += dt;
        var k = Math.exp(-shake / GLOBE.decay);
        if (k < 0.002) { rest(); return; }
        var wave = Math.sin(2 * Math.PI * GLOBE.rate * shake) * k;
        shaker.position.x = GLOBE.jiggle * wave;
        shaker.rotation.z = GLOBE.roll * wave;
      },
      settle: rest
    };

    NOEL.desk3d.pieces.add('snow-globe', function () {
      return NOEL.desk3d.inspect.openPiece('snow-globe', group, def, GLOBE.title);
    });
  }

  NOEL.desk3d.globe = { enable: enable };
})();
