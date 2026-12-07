/*
 * core/desk3d/models.js: the desk's Blender models. Daniel-owned.
 * Loads right after style.js and attaches NOEL.desk3d.models. Each generated core/desk3d/models/<name>.js (made by
 * tools/models.mjs from tools/models/<name>.py: never edit one) registers one model, a .glb as base64, with where it
 * came from. load(name) parses it with THREE.GLTFLoader and gives every mesh the shared style material its glTF
 * material is named after, so a model's colours come from the palette; the model itself carries only soft baked
 * shading, as greyscale vertex colours. A model that can't load rejects with the reason; the caller warns and falls
 * back. Each load makes a new copy (its own geometry; the materials are shared and never disposed).
 */
(function () {
  'use strict';

  var style = NOEL.desk3d.style;
  var registered = Object.create(null); // name -> { glb: base64, meta: { source, sha256, blender } }

  function register(name, glbBase64, meta) {
    registered[name] = { glb: glbBase64, meta: meta };
  }

  function has(name) {
    return name in registered;
  }

  function names() {
    return Object.keys(registered);
  }

  function meta(name) {
    return has(name) ? registered[name].meta : null;
  }

  function decode(base64) {
    var text = atob(base64);
    var bytes = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return bytes.buffer;
  }

  /*
   * Resolves to the parsed glTF ({ scene, animations, ... }) with the shared materials; rejects with an Error saying why
   * not. Anything thrown in here (an unknown name, bad base64, bytes that are not a .glb) rejects the promise too.
   */
  function parse(name) {
    return new Promise(function (resolve, reject) {
      if (!has(name)) throw new Error('no model "' + name + '" is registered');
      new THREE.GLTFLoader().parse(decode(registered[name].glb), '', function (gltf) {
        gltf.scene.traverse(function (o) {
          if (!o.isMesh) return;
          var own = o.material;
          o.material = style.material(own.name, { vertexColors: !!o.geometry.attributes.color });
          own.dispose();
        });
        resolve(gltf);
      }, function (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
  }

  /* Resolves to the model's scene (a THREE.Group) with the shared materials (see parse). */
  function load(name) {
    return parse(name).then(function (gltf) { return gltf.scene; });
  }

  /* The same, with the clips Blender made: resolves to { scene, animations } (an animated model: arm.js). */
  function loadAnimated(name) {
    return parse(name).then(function (gltf) { return { scene: gltf.scene, animations: gltf.animations || [] }; });
  }

  NOEL.desk3d.models = { register: register, has: has, names: names, meta: meta, load: load, loadAnimated: loadAnimated };
})();
