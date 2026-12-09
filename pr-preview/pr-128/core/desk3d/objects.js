/*
 * core/desk3d/objects.js: the placeholder Objects on their Spots, each with its handwritten label, and the
 * placeholder tree and presents. Daniel-owned.
 * An Object is a rounded box sized to its Spot's footprint, coloured by kind, taller toward the back; real models
 * replace them. An App whose roster `object` names a Blender model (core/desk3d/models/<object>.js: the telescope,
 * the atlas...) stands as that model instead, fitted inside its Spot (fitModel); the box holds its place until the
 * model has loaded, and stays if it can't. Its label lies on the Blotter just in front of it, turned with it.
 * placeholderTree() and placeholderPresents() build the old code-made tree and pile of presents, standing on y = 0;
 * decorations.js places them until their Blender models arrive, and then falls back to them if a model can't load.
 * Units are metres; the desk top is at y 0.75.
 */
(function () {
  'use strict';

  var OBJECT = {
    desk: 0.75,           // the desk top: Objects stand on it
    height: [0.08, 0.22], // at the front .. at the back, rising on a curve: low across the front half, tall at the back
    z: [0.1, -0.5],       // where the height (and the label growth) reaches its front and back values
    smallRise: 0.5,       // Toy Spots rise half as much toward the back, so they stay low and hide less
    radius: 0.012,        // rounded-box corners
    segments: 2,
    labelGap: 0.05,       // from the Object's front face to its label's centre
    labelWidth: 0.24,     // a label is as wide as its Object's footprint, but never narrower than this (before growth)
    labelDepth: 0.05,     // and no deeper than this (before growth): a short title is scaled down to it, rather
                          // than written in huge letters
    labelGrow: 0.4,       // labels are written bigger toward the back (+40% at the back), against the perspective
    modelHeight: 1.6,     // an App's model may stand this many times its Spot's box height (a telescope is tall)
    modelGrow: 1.15       // and is never scaled up more than this to fill its Spot
  };

  var TREE = {
    trunk: [0.03, 0.09],                                          // radius, height
    tiers: [[0.18, 0.22], [0.145, 0.19], [0.11, 0.16], [0.07, 0.13]], // cones, bottom up: radius, height
    overlap: 0.4,                                                 // each cone starts this far down the one below
    segments: 14
  };

  /* Bottom up: size [w, h, d], at [x, z] in the Spot's frame, on: index of the present it sits on (or the desk). */
  var PRESENTS = [
    { size: [0.22, 0.15, 0.19], at: [0.04, 0.0], rotY: 0.1, colour: 'present1' },
    { size: [0.15, 0.12, 0.13], at: [0.05, 0.01], rotY: -0.25, colour: 'present2', on: 0 },
    { size: [0.09, 0.08, 0.09], at: [0.06, 0.0], rotY: 0.5, colour: 'present1', on: 1 },
    { size: [0.12, 0.1, 0.11], at: [-0.04, 0.14], rotY: 0.35, colour: 'present2' }
  ];
  var RIBBON = { width: 0.018, proud: 0.002 }; // the ribbon cross: band width, and how far it stands off the box

  var material = NOEL.desk3d.style.material; // the one shared material per colour name

  /* 0 at the front of the layout .. 1 at the back. */
  function backness(spot) {
    return Math.min(1, Math.max(0, (OBJECT.z[0] - spot.z) / (OBJECT.z[0] - OBJECT.z[1])));
  }

  function heightAt(spot) {
    var h = OBJECT.height;
    var t = backness(spot);
    return h[0] + (h[1] - h[0]) * t * t * (spot.size === 'small' ? OBJECT.smallRise : 1);
  }

  /* The label in front of an Object `depth` deep on `spot`. */
  function label(title, spot, depth) {
    if (spot.label) { // a raised Spot (the windowsill): the label stands upright on the sill's front edge
      var up = NOEL.desk3d.makeLabel(title, { width: spot.label.width });
      var fit = up.geometry.parameters.height;
      if (fit > spot.label.height) up.scale.setScalar(spot.label.height / fit);
      up.rotation.x = 0; // facing the Seat
      up.position.set(spot.label.x === undefined ? spot.x : spot.label.x, spot.label.y, spot.label.z);
      return up;
    }
    var grow = 1 + OBJECT.labelGrow * backness(spot);
    var mesh = NOEL.desk3d.makeLabel(title, { width: Math.max(OBJECT.labelWidth, spot.footprint[0]) * grow });
    var labelDepth = mesh.geometry.parameters.height;
    if (labelDepth > OBJECT.labelDepth * grow) mesh.scale.setScalar(OBJECT.labelDepth * grow / labelDepth);
    var ahead = depth / 2 + OBJECT.labelGap;
    mesh.position.x = spot.x + Math.sin(spot.rotY) * ahead; // along the Object's own front direction
    mesh.position.z = spot.z + Math.cos(spot.rotY) * ahead;
    mesh.rotation.z = spot.rotY; // the label lies flat, so its own z is world up: this turns it like the Object
    return mesh;
  }

  /* The depth (z) a built Object really occupies, so its label sits just in front of it. */
  function footprintDepth(group, fallback) {
    var size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    return size.z > 0 ? size.z : fallback;
  }

  /* Scales `model` evenly to fit inside w x h x d and stands it centred on its own origin. */
  function fitModel(model, w, h, d, grow, turn) {
    if (turn) model.rotation.y = turn; // before measuring: the box is the turned model's
    var box = new THREE.Box3().setFromObject(model);
    var size = box.getSize(new THREE.Vector3());
    var s = Math.min(w / size.x, h / size.y, d / size.z, grow || OBJECT.modelGrow);
    var centre = box.getCenter(new THREE.Vector3());
    model.scale.setScalar(s);
    model.position.set(-centre.x * s, -box.min.y * s, -centre.z * s);
  }

  /*
   * Swaps the stand-in box inside `holder` (an App's Object, a Group) for the Blender model `name` once it loads. The
   * Group itself stays, so the glow, the hover lift and the pick-up keep the same Object; if the box was already
   * glowing, the model's meshes join that glow. A model that can't load leaves the box (after a warning).
   */
  function swapInModel(holder, stand, name, spot, h, slotId) {
    NOEL.desk3d.models.load(name).then(function (model) {
      if (spot.fit) fitModel(model, spot.fit[0], spot.fit[1], spot.fit[2], spot.modelScale || Infinity, spot.modelRotY); // a floor Spot's big model
      else fitModel(model, spot.footprint[0], h * (spot.modelHeight || OBJECT.modelHeight), spot.footprint[1], spot.modelGrow, spot.modelRotY); // a Spot may allow a bigger model
      model.traverse(function (o) { o.userData.slotId = slotId; }); // a click on any part picks the Object
      var glowing = stand.userData.glowKey === slotId;
      holder.remove(stand);
      stand.geometry.dispose(); // its material is the shared one: never disposed
      holder.add(model);
      if (glowing) NOEL.desk3d.glow.add(slotId, holder);
    }).catch(function (err) {
      console.warn('[NOEL] desk: the "' + name + '" model did not load; keeping the box (' + err.message + ')');
    });
  }

  /* One Object (plus its label) per assignment from assignSpots: built from the Toy/Gadget API when the slot has
   * one (objectapi.js), from its Blender model when it is an App whose `object` has one, a placeholder box otherwise. */
  function buildObjects(scene, assignments) {
    var tags = {}; // slot id -> its label
    var meshes = assignments.map(function (a) {
      var spot = NOEL.desk3d.SPOTS[a.spot];
      var w = spot.footprint[0];
      var d = spot.footprint[1];
      var h = heightAt(spot);
      var made = NOEL.desk3d.hasObject(a.slot.id) ? NOEL.desk3d.instantiateObject(a.slot.id) : null;
      var model = !made && a.slot.kind === 'app' && a.slot.object && NOEL.desk3d.models.has(a.slot.object) ? a.slot.object : null;
      var mesh = made ? made.group : new THREE.Mesh(
        new THREE.RoundedBoxGeometry(w, h, d, OBJECT.segments, OBJECT.radius),
        material(a.slot.kind)
      );
      if (model) { // a Group standing on the desk, holding the box until the model arrives
        var stand = mesh;
        stand.position.y = h / 2;
        stand.userData.slotId = a.slot.id;
        mesh = new THREE.Group();
        mesh.add(stand);
        mesh.position.set(spot.x, spot.y === undefined ? OBJECT.desk : spot.y, spot.z); // a floor Spot stands at y 0
        swapInModel(mesh, stand, model, spot, h, a.slot.id);
      } else if (made) {
        d = Math.max(footprintDepth(made.group, d), d); // a slim Object's label still sits where its Spot's would
        mesh.position.set(spot.x, spot.y === undefined ? OBJECT.desk : spot.y, spot.z);
        mesh.traverse(function (o) { o.userData.slotId = a.slot.id; }); // a click on any part picks the Object
        mesh.userData.inst = made; // Inspect lifts this very Object and sets it back (inspect.js)
      } else {
        mesh.position.set(spot.x, OBJECT.desk + h / 2, spot.z);
      }
      mesh.rotation.y = spot.rotY;
      mesh.userData.slotId = a.slot.id;
      mesh.userData.spot = a.spot;
      mesh.userData.kind = a.slot.kind;
      scene.add(mesh);
      var tag = label(a.slot.title, spot, d);
      tag.userData.slotId = a.slot.id; // clicking the label picks its Object (picking.js)
      scene.add(tag);
      tags[a.slot.id] = tag;
      mesh.userData.spotName = a.spot;
      return mesh;
    });
    return {
      meshes: meshes,
      labelOf: function (id) { return tags[id] || null; },
      byId: function (id) {
        for (var i = 0; i < meshes.length; i++) if (meshes[i].userData.slotId === id) return meshes[i];
        return null;
      }
    };
  }

  function box(size, colour) {
    return new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material(colour));
  }

  /* A cone stack on a short trunk. */
  function tree() {
    var group = new THREE.Group();
    var r = TREE.trunk[0];
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, TREE.trunk[1], 10), material('trunk'));
    trunk.position.y = TREE.trunk[1] / 2;
    group.add(trunk);
    var y = TREE.trunk[1];
    TREE.tiers.forEach(function (tier) {
      var cone = new THREE.Mesh(new THREE.ConeGeometry(tier[0], tier[1], TREE.segments), material('tree'));
      cone.position.y = y + tier[1] / 2;
      group.add(cone);
      y += tier[1] * (1 - TREE.overlap);
    });
    return group;
  }

  /* A few wrapped boxes, slightly askew, each with a ribbon cross over the top. */
  function presents() {
    var group = new THREE.Group();
    var tops = []; // the height of each present's lid, for the ones stacked on it
    PRESENTS.forEach(function (p) {
      var s = p.size;
      var band = s[1] + 2 * RIBBON.proud;
      var gift = new THREE.Group();
      gift.add(box(s, p.colour));
      gift.add(box([s[0] + 2 * RIBBON.proud, band, RIBBON.width], 'ribbon'));
      gift.add(box([RIBBON.width, band, s[2] + 2 * RIBBON.proud], 'ribbon'));
      var base = p.on === undefined ? 0 : tops[p.on];
      gift.position.set(p.at[0], base + s[1] / 2, p.at[1]);
      gift.rotation.y = p.rotY;
      tops.push(base + s[1]);
      group.add(gift);
    });
    return group;
  }

  NOEL.desk3d.buildObjects = buildObjects;
  NOEL.desk3d.placeholderTree = tree;
  NOEL.desk3d.placeholderPresents = presents;
})();
