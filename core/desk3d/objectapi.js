/*
 * core/desk3d/objectapi.js: the internal Toy/Gadget API. Daniel-owned. Core only for now (not in core/contract.js);
 * if a teammate builds a Toy it gets documented, frozen as add-only and enforced by the check.
 *
 *   NOEL.desk3d.defineObject('test-gadget', {
 *     build(THREE, materials) { ... return { group, parts: { knob: mesh } }; }, // metres; ~Spot-sized
 *     parts: { knob: { playable: true, onPress(e), onDrag(e), onRelease(e) } },
 *     best: [x, y, z],      // optional: the angle it is held at (radians), instead of the default tilt
 *     still: true,          // optional: a drag on its body doesn't turn it (it stays at `best`)
 *     frame(dt, t, inst) { ... } // runs only while the Object is Inspected; inst is { group, parts }
 *     settle(inst) { ... }  // optional: called as it is put back on its Spot; finish anything still easing
 *
 * There is one instance per Object, built once: Inspect lifts that same instance off its Spot and sets it back, so
 * what you did to it stays. Keep an Object's changing state on `group.userData` and its parts.
 *   });
 *
 * The roster slot (kind: 'toy' | 'gadget') names the Object by id. A part's handlers get
 * { part: mesh, group, dx, dy, local } (dx, dy: pointer movement in CSS px since the last event; local: where the
 * part was first pressed, in the part's own space). A part that sits over another should set
 * `mesh.raycast = function () {}` so presses reach the one beneath. Handlers run only
 * for parts marked playable; dragging anywhere else on the Object turns it over (unless it is `still`).
 * `materials.get(name)` returns a shared material named after a NOEL.desk3d.PLACEHOLDER colour.
 */
(function () {
  'use strict';

  var defs = {};

  /* Errors go through console.error looked up at call time (the check swaps it to count them). */
  function error(id, message) {
    console.error('[NOEL] object "' + id + '" ' + message);
  }

  function defineObject(id, def) {
    if (defs[id]) return error(id, 'is defined twice');
    if (!def || typeof def.build !== 'function') return error(id, 'has no build(THREE, materials)');
    var parts = def.parts || {};
    for (var name in parts) {
      if (typeof parts[name].playable !== 'boolean') return error(id, 'part "' + name + '" needs playable: true or false');
    }
    defs[id] = { build: def.build, parts: parts, frame: def.frame || null, best: def.best || null, still: !!def.still, settle: def.settle || null };
  }

  /*
   * Builds one instance: { group, parts: { name: mesh }, def }. Every mesh gets userData.part (its part name, when
   * it is one), so a ray hit can find the part; unknown part names from build() log an error.
   */
  function instantiate(id) {
    var def = defs[id];
    if (!def) return null;
    var made = def.build(THREE, { get: NOEL.desk3d.material });
    for (var name in made.parts || {}) {
      if (!def.parts[name]) error(id, 'built a part "' + name + '" its definition does not declare');
      made.parts[name].userData.part = name;
    }
    return { group: made.group, parts: made.parts || {}, def: def };
  }

  NOEL.desk3d.defineObject = defineObject;
  NOEL.desk3d.hasObject = function (id) { return !!defs[id]; };
  NOEL.desk3d.instantiateObject = instantiate;
})();
