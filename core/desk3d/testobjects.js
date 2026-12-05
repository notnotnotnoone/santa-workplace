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
    { id: 'test-toy', title: 'Test Toy', owner: 'core', kind: 'toy', object: 'knob box', blurb: 'Dev test Toy (?test=1).' }
  ]);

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
