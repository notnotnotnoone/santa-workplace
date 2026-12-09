/*
 * core/desk3d/layout.js: the Spots (hand-placed positions on the desk) and which roster entry sits on which.
 * Daniel-owned.
 * Units are metres, in the desk's top view: x left to right, z from the back (-0.6) to the front edge (0.6).
 * Every App and Toy Spot, with its label, is on screen in the Seat's resting view at 16:9; tall Objects stand
 * at the back, and from the Seat no Object stands in front of another or of a label, and no labels overlap,
 * whatever the titles. The fit is tight: after moving a Spot, run npm run check (it looks from the Seat with
 * every Spot filled).
 * The two side Spots sit at the desk's far ends, seen only when the head turns, and hold the core Decorations
 * (decorations.js), never roster entries.
 * Auto-assignment takes the first free Spot in table order, so the order below is also the fill order:
 * a short roster lands in the middle of the view first.
 */
(function () {
  'use strict';

  /* x, z: the Spot's centre. rotY: its turn (radians). footprint: [width, depth] in its own turned frame. */
  var SPOTS = {
    // ClausBook's computer: centre of the desk, a bit bigger than the other Objects (modelGrow).
    app1: { x: -0.30, z: -0.14, rotY: 0.75, size: 'app', footprint: [0.46, 0.46], modelGrow: 2.3, modelHeight: 4.0 },
    app2: { x: -0.76, z: 0.09, rotY: 0.22, size: 'app', footprint: [0.24, 0.16] },
    app3: { x: 0.81, z: 0.01, rotY: -0.20, size: 'app', footprint: [0.26, 0.16] },
    app4: { x: 0.10, z: -0.48, rotY: 0.0, size: 'app', footprint: [0.28, 0.15] }, // back centre, clear of the computer
    // The Polar Observatory's telescope: a big one standing on the floor behind the desk's right end (y: 0), turned
    // (modelRotY) so its tube points out through the window's open frame, its tip just at the wall. It is placed so no
    // part (tube, tripod) goes into the wall, sill or frame. fit: the box its model may fill [w, h, d], and modelScale
    // the size it is made (its name stands upright on the desk's back right corner, label.x).
    app5: { x: 1.65, z: -0.38, y: 0, rotY: -0.10, size: 'app', footprint: [0.46, 0.46], fit: [9, 9, 9], modelScale: 4.2, modelRotY: 1.5,
      label: { x: 1.02, y: 0.785, z: -0.56, width: 0.32, height: 0.05 } },
    app6: { x: 0.00, z: 0.23, rotY: -0.06, size: 'app', footprint: [0.21, 0.12] },
    app7: { x: -1.04, z: -0.37, rotY: 0.25, size: 'app', footprint: [0.20, 0.20] },
    app8: { x: 0.95, z: -0.50, rotY: -0.10, size: 'app', footprint: [0.33, 0.15] },
    toy1: { x: 0.185, z: 0.32, rotY: -0.10, size: 'small', footprint: [0.11, 0.10] },
    toy2: { x: -0.47, z: 0.01, rotY: 0.16, size: 'small', footprint: [0.12, 0.10] },
    toy3: { x: 0.47, z: 0.00, rotY: -0.20, size: 'small', footprint: [0.13, 0.12] },
    toy4: { x: -0.36, z: 0.35, rotY: 0.18, size: 'small', footprint: [0.13, 0.11] },
    toy5: { x: 0.44, z: 0.35, rotY: -0.12, size: 'small', footprint: [0.10, 0.10] },
    toy6: { x: -0.235, z: -0.14, rotY: -0.05, size: 'small', footprint: [0.12, 0.11] },
    // The windowsill row (y: the sill's top, which the Object stands on). Never auto-assigned: a roster entry names it
    // (spot: 'sill1'). Its label is written on the sill's front edge, upright, since a label lying on a ledge this
    // narrow would be seen almost edge-on from the Seat.
    // y follows the sill's top (the window's bottom edge in room.js); its label sits on the 4 cm front edge below it.
    sill1: { x: -0.35, z: -1.0, y: 0.84, rotY: 0, size: 'sill', footprint: [0.11, 0.05], sill: true,
      label: { y: 0.82, z: -0.919, width: 0.17, height: 0.036 } },
    sideLeft: { x: -1.00, z: 0.38, rotY: 0.15, size: 'side', footprint: [0.40, 0.40], decoration: true },
    sideRight: { x: 1.00, z: 0.38, rotY: -0.20, size: 'side', footprint: [0.40, 0.40], decoration: true }
  };

  var PREFIX = { app: 'app', toy: 'toy', gadget: 'toy' }; // which Spots each kind auto-assigns to

  /* Errors go through console.error looked up at call time (the check swaps it to count them). */
  function error(slot, message) {
    console.error('[NOEL] slot "' + slot.id + '" ' + message);
  }

  function firstFree(kind, taken) {
    var prefix = PREFIX[kind] || PREFIX.app;
    for (var name in SPOTS) {
      if (name.indexOf(prefix) === 0 && !SPOTS[name].decoration && !taken[name]) return name;
    }
    return null;
  }

  /*
   * Gives each slot a Spot: [{ slot, spot }], in roster order. Named Spots are honoured first (first claim wins),
   * then the rest are auto-assigned by kind. A slot left with no free Spot is left out (after an error).
   */
  function assignSpots(slots) {
    var taken = {};
    var spotOf = slots.map(function (slot) {
      var name = slot.spot;
      if (name === undefined) return null;
      if (!Object.prototype.hasOwnProperty.call(SPOTS, name)) {
        error(slot, 'names Spot "' + name + '", which does not exist; picking a free one');
      } else if (SPOTS[name].decoration) {
        error(slot, 'names Spot "' + name + '", which is reserved for Decorations; picking a free one');
      } else if (taken[name]) {
        error(slot, 'names Spot "' + name + '", already taken by "' + taken[name] + '"; picking a free one');
      } else {
        taken[name] = slot.id;
        return name;
      }
      return null;
    });

    var out = [];
    slots.forEach(function (slot, i) {
      var name = spotOf[i] || firstFree(slot.kind, taken);
      if (!name) return error(slot, 'has no free Spot');
      taken[name] = slot.id;
      out.push({ slot: slot, spot: name });
    });
    return out;
  }

  NOEL.desk3d.SPOTS = SPOTS;
  NOEL.desk3d.assignSpots = assignSpots;
})();
