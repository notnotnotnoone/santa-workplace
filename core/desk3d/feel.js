/*
 * core/desk3d/feel.js: the desk's liveliness. Daniel-owned.
 * Each Object has two eased values: its lift (0 at rest .. 1 lifted a few millimetres off its Spot, on a spring with a
 * slight overshoot) and its label's ink (0 pencil .. 1 inked). Hover (picking.js), keyboard focus (keyboard.js) and
 * the roll call (opening.js) only say who holds an Object; it is lifted and inked while anyone holds it.
 * While an Object is lifted, the first playable part it has (definition order) gives a hair, like a dial being touched.
 * Placeholder boxes have no parts and only lift. Decorations are never here: they never react.
 * A hover that starts an Object inking (nobody held it) makes the pencil-scratch desk sound (sound.js); the roll call
 * and keyboard focus are silent.
 * The lift is an offset on top of the Object's resting height (userData.restY, stored once), so nothing else's idea of
 * where it stands changes. The part's give is applied as a change, so a knob turned in Inspect stays turned.
 * Only Objects whose values are still moving are touched each frame, and the frame allocates nothing.
 * Reduced motion: no lift and no give; the ink still changes.
 * Phones (phase 6) have no hover, so inkAlways(true) inks every label and keeps it inked (desk3d.js sets it from
 * phone.js); lifts still come and go (the roll call, a touch).
 */
(function () {
  'use strict';

  var FEEL = {
    lift: 0.006,                               // metres an Object rises when held
    spring: { stiffness: 260, damping: 18 },   // the lift's spring (per unit mass): a slight overshoot, then settles
    inkIn: 0.12,                               // seconds: the label's ink time constant on the way to ink
    inkOut: 0.35,                              // seconds: and back to pencil (slower, so it lingers)
    giveAngle: 0.06,                           // radians: a playable part turns a hair while its Object is held
    maxDt: 1 / 30,                             // the longest step the spring takes, so a slow frame can't blow it up
    still: 1e-4,                               // a lift or ink this close to its target (and a speed this small) is at rest
    pencilOpacity: 0.8,                        // the label's opacity in pencil (labels.js starts it here)
    inkOpacity: 1                              // and inked
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var alwaysInked = false; // phones: every label stays inked (inkAlways)

  var sceneApi = null;
  var entries = {};  // slot id -> entry
  var moving = [];   // entries whose values are still changing
  var pencil = null; // THREE.Color, made on enable
  var inked = null;

  function makeEntry(mesh, label) {
    if (mesh.userData.restY === undefined) mesh.userData.restY = mesh.position.y;
    var part = null;
    var inst = mesh.userData.inst;
    if (inst) {
      for (var name in inst.def.parts) {
        if (inst.def.parts[name].playable && inst.parts[name]) { part = inst.parts[name]; break; }
      }
    }
    return {
      mesh: mesh, label: label, part: part,
      lift: 0, speed: 0,  // the spring's value (0..1, overshooting a little) and its speed (1/s)
      ink: 0,
      give: 0,            // the part's turn we have added, radians
      holders: [],
      pulse: 0,           // seconds left on a roll-call pulse
      reapply: false,     // rest() ran while the Object was off the desk: write its height when it comes back
      moving: false
    };
  }

  function wake(e) {
    if (e.moving) return;
    e.moving = true;
    moving.push(e);
  }

  function target(e) { return e.holders.length ? 1 : 0; }

  /* Writes the lift (and the part's give) onto the Object, if it stands on the desk (Inspect may have it). */
  function applyLift(e) {
    if (e.mesh.parent !== sceneApi.scene) return false;
    e.mesh.position.y = e.mesh.userData.restY + e.lift * FEEL.lift;
    if (e.part) {
      var give = Math.max(0, Math.min(1, e.lift)) * FEEL.giveAngle;
      e.part.rotation.y += give - e.give;
      e.give = give;
    }
    return true;
  }

  function applyInk(e) {
    if (!e.label) return;
    e.label.material.color.copy(pencil).lerp(inked, e.ink);
    e.label.material.opacity = FEEL.pencilOpacity + (FEEL.inkOpacity - FEEL.pencilOpacity) * e.ink;
  }

  /* Steps one entry; returns true while it still has somewhere to go. */
  function step(e, dt) {
    if (e.pulse > 0) {
      e.pulse -= dt;
      if (e.pulse <= 0) { e.pulse = 0; release(e, 'roll'); }
    }
    var goal = target(e);
    var busy = e.pulse > 0;

    // Ink: eased exponentially toward its target, quicker going in than coming out.
    var inkGoal = alwaysInked ? 1 : goal;
    if (e.ink !== inkGoal) {
      var tau = inkGoal > e.ink ? FEEL.inkIn : FEEL.inkOut;
      e.ink += (inkGoal - e.ink) * (1 - Math.exp(-dt / tau));
      if (Math.abs(e.ink - inkGoal) < FEEL.still) e.ink = inkGoal;
      applyInk(e);
      if (e.ink !== inkGoal) busy = true;
    }

    // A rest() made off the desk: Inspect sets the Object back at the height it took, so write ours once it is back.
    if (e.reapply) {
      if (e.mesh.parent !== sceneApi.scene) return true;
      e.reapply = false;
      applyLift(e);
    }

    // Lift: a spring (semi-implicit Euler), held at 0 under reduced motion.
    var liftGoal = reduceMotion.matches ? 0 : goal;
    if (e.lift !== liftGoal || e.speed !== 0) {
      if (e.mesh.parent !== sceneApi.scene) return true; // being Inspected: wait for it to come back
      var h = Math.min(dt, FEEL.maxDt);
      if (reduceMotion.matches) {
        e.lift = 0;
        e.speed = 0;
      } else {
        e.speed += (FEEL.spring.stiffness * (liftGoal - e.lift) - FEEL.spring.damping * e.speed) * h;
        e.lift += e.speed * h;
        if (Math.abs(e.lift - liftGoal) < FEEL.still && Math.abs(e.speed) < FEEL.still * 10) {
          e.lift = liftGoal;
          e.speed = 0;
        }
      }
      applyLift(e);
      if (e.lift !== liftGoal || e.speed !== 0) busy = true;
    }
    return busy;
  }

  function frame(dt) {
    if (!dt) return;
    for (var i = moving.length - 1; i >= 0; i--) {
      var e = moving[i];
      if (!step(e, dt)) {
        e.moving = false;
        moving[i] = moving[moving.length - 1];
        moving.pop();
      }
    }
  }

  function release(e, who) {
    var at = e.holders.indexOf(who);
    if (at >= 0) e.holders.splice(at, 1);
  }

  function hold(id, who, on) {
    var e = entries[id];
    if (!e) return;
    var at = e.holders.indexOf(who);
    if (on && at < 0) {
      if (who === 'hover' && !e.holders.length && NOEL.desk3d.sound) NOEL.desk3d.sound.play('ink');
      e.holders.push(who);
    } else if (!on && at >= 0) e.holders.splice(at, 1);
    else return;
    wake(e);
  }

  /* Lift and ink now, then let go after `seconds` (the roll call). */
  function pulse(id, seconds) {
    var e = entries[id];
    if (!e) return;
    if (!(seconds > 0)) { hold(id, 'roll', false); return; } // nothing to hold for: let go at once
    hold(id, 'roll', true);
    e.pulse = seconds;
    wake(e);
  }

  /* Snap to rest at once: no lift, no give, pencil. Holders stay; anyone still holding lifts it again from here. */
  function rest(id) {
    var e = entries[id];
    if (!e) return;
    e.lift = 0;
    e.speed = 0;
    e.ink = alwaysInked ? 1 : 0;
    applyInk(e);
    if (!applyLift(e)) { // off the desk (Inspected): put the part back now, the height when it returns
      if (e.part) { e.part.rotation.y -= e.give; e.give = 0; }
      e.reapply = true;
    }
    wake(e);
  }

  function state(id) {
    var e = entries[id];
    if (!e) return null;
    return { lift: e.lift, ink: e.ink, holders: e.holders.slice() };
  }

  /* Phones: on, every label is inked and stays so; off, they go back to pencil unless someone holds them. */
  function inkAlways(on) {
    on = !!on;
    if (on === alwaysInked) return;
    alwaysInked = on;
    for (var id in entries) wake(entries[id]);
  }

  function enable(scene, objectsApi) {
    sceneApi = scene;
    var P = NOEL.desk3d.PLACEHOLDER;
    pencil = new THREE.Color(P.pencil);
    inked = new THREE.Color(P.label);
    objectsApi.meshes.forEach(function (mesh) {
      var id = mesh.userData.slotId;
      entries[id] = makeEntry(mesh, objectsApi.labelOf(id));
      if (alwaysInked) wake(entries[id]); // inkAlways came first (a phone): ink it now
    });
    scene.onFrame(frame);
  }

  NOEL.desk3d.feel = { enable: enable, hold: hold, pulse: pulse, rest: rest, state: state, inkAlways: inkAlways };
})();
