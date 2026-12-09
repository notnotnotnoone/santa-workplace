/*
 * core/desk3d/arm.js: Santa's arm (phase 7). Daniel-owned.
 * A red velvet sleeve, a thick white fur cuff and a white cloth mitten (a thumb, never fingers), modelled and animated in Blender
 * (tools/models/arm.py, generated into core/desk3d/models/arm.js). The desk only plays Blender's clips: this file loads
 * the model and hands out rigs; pickup.js and inspect.js say where a rig stands and what time of the clip to show.
 *
 * The model's origin is the grip point: the middle of the mitten's palm, where an Object touches it. The palm faces -X
 * (the Object sits on that side of it), and the sleeve trails back toward the Seat. Blender's timeline, at 60 fps:
 *
 *   reach     0     .. GRIP   in from the lower right to the grip point, the thumb open
 *   grip      GRIP  .. HELD   the thumb closes over the Object
 *   withdraw  HELD  .. END    it lets go and pulls back out of view
 *
 * A rig is { root, at(seconds), mirror(on) }: put `root` in a scene and call at() each frame with the clip time to show
 * (frame-driven, so a slow frame stretches it and a skip jumps straight to the end). Its meshes never catch a pick.
 * Three rigs are made once the model loads: 'desk' (the pick-up) and 'right'/'left' (Inspect's two mittens; the left
 * one mirrored). get(name) is null until then, and stays null if the model fails: the desk then moves as before.
 */
(function () {
  'use strict';

  var TIME = { GRIP: 30 / 60, HELD: 40 / 60, END: 64 / 60 }; // seconds into the clip (tools/models/arm.py's CLIPS)
  var rigs = Object.create(null);
  var started = false;

  function noPick() {}

  function makeRig(model) {
    var root = new THREE.Group();
    root.name = 'santa-arm';
    root.add(model.scene);
    model.scene.traverse(function (o) {
      if (o.isMesh) { o.raycast = noPick; o.frustumCulled = false; } // it moves by node animation: keep it drawn
    });
    var tracks = [];
    model.animations.forEach(function (clip) { tracks = tracks.concat(clip.tracks); });
    var clip = new THREE.AnimationClip('arm', -1, tracks);
    var mixer = new THREE.AnimationMixer(model.scene);
    var action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    function at(seconds) {
      action.paused = false;
      action.enabled = true;
      action.time = Math.max(0, Math.min(TIME.END, seconds));
      mixer.update(0);
    }
    at(0);
    return {
      root: root,
      at: at,
      mirror: function (on) { root.scale.x = on ? -1 : 1; } // a left mitten (three flips the faces for a negative scale)
    };
  }

  /* Loads the model once and makes the rigs (desk3d.js, at mount). */
  function enable() {
    if (started || !NOEL.desk3d.models.has('arm')) return;
    started = true;
    ['desk', 'right', 'left'].forEach(function (name) {
      NOEL.desk3d.models.loadAnimated('arm').then(function (model) {
        rigs[name] = makeRig(model);
        if (name === 'left') rigs[name].mirror(true);
      }).catch(function (e) {
        console.warn('[NOEL] Santa\'s arm did not load: things are picked up without it', e && e.message);
      });
    });
  }

  NOEL.desk3d.arm = {
    TIME: TIME,
    enable: enable,
    get: function (name) { return rigs[name] || null; }
  };
})();
