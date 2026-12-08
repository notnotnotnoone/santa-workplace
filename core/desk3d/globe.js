/*
 * core/desk3d/globe.js: the snow globe you can pick up and shake (Jeremy's fix list).
 * The globe stays a Decoration (decorations.js), but a click on it lifts it into Inspect like a Toy: it comes up in
 * front of the Seat, the desk dims behind it, it stays still while held (a drag doesn't turn it), and the usual put-down control, Escape or Back
 * sets it back where it stood. Shake it for real: press on the held globe and drag it back and forth. It follows the
 * pointer (a little), leans into the motion, and every hard back-and-forth throws the snow up through the glass to
 * whirl round before it settles (decorations.js's storm), with a glassy swish. Let go and it wobbles home.
 * A tap (a press and release that doesn't drag) still gives it one quick shake.
 * The jiggle moves the globe's `shaker` group (the glass, the base, the tree and the snow together), so Inspect's own
 * pose of the globe is never touched; it is set back to rest when the globe is put down.
 * Reduced motion: no jiggle; the storm's flakes fade where they are thrown.
 */
(function () {
  'use strict';

  var GLOBE = {
    title: 'Snow globe',
    best: [0.15, 0, 0], // held nearly upright, its front to the Seat, tipped a little toward it
    jiggle: 0.008,      // metres side to side at the start of a tap's shake
    roll: 0.18,         // radians of roll at the start of a tap's shake
    rate: 7,            // shakes per second
    decay: 0.18,        // seconds: how quickly a shake dies away (its time constant)
    // Shaking it by hand: press and drag, and the globe follows the pointer; move it back and forth to shake.
    follow: 0.00022,    // metres of travel per px dragged
    reach: 0.03,        // metres: the farthest it is carried from its held spot
    lean: 0.0005,       // radians of lean per px/s of sideways speed
    maxLean: 0.4,
    chase: 0.05,        // s: how quickly it catches up with the pointer
    home: 0.12,         // s: how quickly it settles back once let go
    energy: 0.35,       // s: how quickly the shaking's energy fades
    stirAt: 240,        // px of quick back-and-forth that throws up a storm
    stirGap: 0.28,      // s: at most one fresh storm this often while shaking
    soundGap: 0.22      // s: and one swish
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function enable(sceneApi, decorations) {
    var group = decorations.piece('snow-globe');
    var snow = decorations.effect('snow-globe');
    if (!group || !snow || !snow.shaker) return; // left out (making way for a Toy), or its model didn't load
    var shaker = snow.shaker;
    var shake = -1; // seconds since the last tap's shake began (-1: still)
    var hand = { on: false, tx: 0, ty: 0, x: 0, y: 0, lean: 0, vx: 0, energy: 0, lastDx: 0, sinceStir: 9, sinceSound: 9 };

    function rest() {
      shake = -1;
      hand.on = false;
      hand.tx = hand.ty = hand.x = hand.y = hand.lean = hand.vx = hand.energy = 0;
      shaker.position.set(0, 0, 0);
      shaker.rotation.set(0, 0, 0);
    }

    function swish(strength) {
      if (hand.sinceSound < GLOBE.soundGap) return;
      hand.sinceSound = 0;
      NOEL.desk3d.sound.play('shake', { rate: 0.9 + Math.min(0.5, strength * 0.25) + Math.random() * 0.1 });
    }

    var def = {
      parts: {},
      best: GLOBE.best,
      still: true, // a drag doesn't turn it: it stays upright, and a drag shakes it
      tap: function () {
        snow.stir();
        NOEL.desk3d.sound.play('shake');
        if (!reduceMotion.matches) shake = 0;
      },
      drag: function (dx, dy, dt) {
        hand.on = true;
        hand.tx = clamp(hand.tx + dx * GLOBE.follow, -GLOBE.reach, GLOBE.reach);
        hand.ty = clamp(hand.ty - dy * GLOBE.follow, -GLOBE.reach, GLOBE.reach);
        hand.vx += (dx / dt - hand.vx) * 0.35;
        // A change of direction is what a shake is: it counts double.
        var flip = (dx > 0 && hand.lastDx < 0) || (dx < 0 && hand.lastDx > 0) ? 2 : 1;
        if (dx !== 0) hand.lastDx = dx;
        hand.energy += (Math.abs(dx) + Math.abs(dy) * 0.8) * flip;
        if (hand.energy >= GLOBE.stirAt && hand.sinceStir >= GLOBE.stirGap) {
          hand.sinceStir = 0;
          snow.stir();
          swish(hand.energy / GLOBE.stirAt);
          hand.energy *= 0.45;
        }
      },
      release: function () {
        if (!hand.on) return;
        hand.on = false;
        hand.tx = hand.ty = 0;
        if (hand.energy > GLOBE.stirAt * 0.4 && !reduceMotion.matches) shake = 0; // let go mid-shake: it wobbles home
      },
      frame: function (dt) {
        hand.sinceStir += dt;
        hand.sinceSound += dt;
        hand.energy *= Math.exp(-dt / GLOBE.energy);
        if (reduceMotion.matches) { // no carrying it about: the storm still comes, the glass stays put
          if (shake >= 0 || hand.x || hand.y) rest();
          return;
        }
        var follow = hand.on ? 1 - Math.exp(-dt / GLOBE.chase) : 1 - Math.exp(-dt / GLOBE.home);
        hand.x += (hand.tx - hand.x) * follow;
        hand.y += (hand.ty - hand.y) * follow;
        if (!hand.on) hand.vx *= Math.exp(-dt / GLOBE.home);
        var leanTo = hand.on ? clamp(-hand.vx * GLOBE.lean, -GLOBE.maxLean, GLOBE.maxLean) : 0;
        hand.lean += (leanTo - hand.lean) * follow;
        var wave = 0;
        if (shake >= 0) {
          shake += dt;
          var k = Math.exp(-shake / GLOBE.decay);
          if (k < 0.002) shake = -1;
          else wave = Math.sin(2 * Math.PI * GLOBE.rate * shake) * k;
        }
        if (!hand.on && shake < 0 && Math.abs(hand.x) + Math.abs(hand.y) + Math.abs(hand.lean) < 1e-4) {
          if (shaker.position.x || shaker.position.y || shaker.rotation.z) rest();
          return;
        }
        shaker.position.x = hand.x + GLOBE.jiggle * wave;
        shaker.position.y = hand.y;
        shaker.rotation.z = hand.lean + GLOBE.roll * wave;
      },
      settle: rest
    };

    NOEL.desk3d.pieces.add('snow-globe', function () {
      return NOEL.desk3d.inspect.openPiece('snow-globe', group, def, GLOBE.title);
    });
  }

  NOEL.desk3d.globe = { enable: enable };
})();
