/*
 * core/desk3d/testobjects.js: the dev test Objects. Daniel-owned.
 * They exist only on ?desk=3d&test=1, so the real roster, previews and the submission never show them. The check
 * loads that URL to exercise Inspect and the Toy/Gadget API.
 * Test Toy: a box with one playable knob on top; drag the knob to turn it, drag the body to turn the whole thing.
 */
(function () {
  'use strict';

  var q = new URLSearchParams(location.search);
  if (q.get('desk') !== '3d' || q.get('test') !== '1') return;

  NOEL.defineSlots([
    { id: 'test-toy', title: 'Test Toy', owner: 'core', kind: 'toy', object: 'knob box', blurb: 'Dev test Toy (?test=1).' },
    { id: 'test-gadget', title: 'Test Gadget', owner: 'core', kind: 'gadget', object: 'lever box', blurb: 'Dev test Gadget (?test=1).' }
  ]);

  /* A Gadget with a lever that clicks into three notches: press, drag and release all run. */
  var NOTCHES = [-0.55, 0, 0.55]; // radians
  NOEL.desk3d.defineObject('test-gadget', {
    build: function (T, m) {
      var group = new T.Group();
      var body = new T.Mesh(new T.RoundedBoxGeometry(0.11, 0.05, 0.08, 2, 0.008), m.get('gadget'));
      body.position.y = 0.025;
      group.add(body);
      var lever = new T.Mesh(new T.BoxGeometry(0.012, 0.05, 0.012), m.get('label'));
      lever.geometry.translate(0, 0.025, 0); // pivots at its foot
      lever.position.set(0, 0.05, 0);
      group.add(lever);
      group.userData.notch = { at: 1, angle: 0 };
      return { group: group, parts: { lever: lever } };
    },
    parts: {
      lever: {
        playable: true,
        onDrag: function (e) {
          var n = e.group.userData.notch;
          n.angle = Math.max(NOTCHES[0], Math.min(NOTCHES[2], n.angle - e.dx * 0.01));
          e.part.rotation.z = n.angle;
        },
        onRelease: function (e) { // clicks into the nearest notch
          var n = e.group.userData.notch;
          n.at = NOTCHES.reduce(function (best, v, i) { return Math.abs(v - n.angle) < Math.abs(NOTCHES[best] - n.angle) ? i : best; }, 0);
          n.angle = NOTCHES[n.at];
          e.part.rotation.z = n.angle;
          NOEL.desk3d.testGadgetNotch = n.at; // the check reads it
        }
      }
    }
  });

  NOEL.desk3d.defineObject('test-toy', {
    build: function (T, m) {
      var group = new T.Group();
      var body = new T.Mesh(new T.RoundedBoxGeometry(0.12, 0.06, 0.09, 2, 0.008), m.get('toy'));
      body.position.y = 0.03;
      group.add(body);
      var knob = new T.Mesh(new T.CylinderGeometry(0.014, 0.016, 0.016, 20), m.get('gadget'));
      knob.position.set(0.035, 0.068, 0);
      group.add(knob);
      return { group: group, parts: { knob: knob } };
    },
    parts: {
      knob: {
        playable: true,
        onDrag: function (e) { e.part.rotation.y += e.dx * 0.04; } // a stiff little dial: turns, then stays where it is left
      }
    }
  });
})();
