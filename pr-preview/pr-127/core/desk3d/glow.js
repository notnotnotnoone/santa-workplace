/*
 * core/desk3d/glow.js: the soft yellow glow round everything on the desk you can pick up (Jeremy's fix list).
 * Every App, Toy and Gadget Object, and the Decorations you can use (the snow globe, the cookies, the milk and the
 * mug), has a glow that breathes gently at rest and brightens while the pointer is on it, so a visitor sees at a
 * glance what answers a click. Something that has left the desk (an App floating up, a Toy being Inspected, a snack at
 * Santa's mouth) has none. The glow fades in once the opening (the lamp and the roll call) is over.
 *
 * How it is drawn, after the desk's own render each frame (scene.onAfterRender):
 *   1. Mask: the glowing meshes (they join layer GLOW.layer) are drawn again, flat, into a half-size target: red is
 *      their glow's strength, alpha says "an object is here".
 *   2. Blur: the mask is spread by a Gaussian blur at a quarter of the screen's size, across, then down.
 *   3. Composite: the blur is laid over the desk in the glow colour, added like light, except where the object itself
 *      is, so it shines round its edges rather than over it. Alpha goes along, so it shows over the see-through window.
 * Anything solid standing in front of a glowing Object hides that part of it: before the mask, every opaque mesh is drawn
 * into the mask's depth only (layer GLOW.occluder, refreshed a few times a second), so a glow never shows through a
 * blocker, and an Object that is wholly hidden has none.
 * Nothing is drawn when no glow is lit, and the frame allocates nothing.
 * add(key, root) takes an Object by its slot id, or a piece as 'piece:<name>'; hover(key, on) and quiet(key, on) say
 * who brightens or goes dark. step() is the pure strength rule (tested on its own).
 * Reduced motion: no breathing; the glow stays at its rest strength.
 */
(function () {
  'use strict';

  var GLOW = {
    layer: 5,          // the layer the glowing meshes join (the desk camera draws layer 0)
    occluder: 6,       // the layer every opaque mesh joins, so it can hide a glow behind it
    refresh: 0.25,     // seconds between looks for meshes that arrived since (a model loading in)
    rest: 0.65,        // strength at rest: bright enough that anyone can tell what picks up (Jeremy)
    breathe: 0.18,     // at rest it rises and falls this much either side
    period: 2.4,       // seconds per breath
    hover: 1.2,        // strength under the pointer
    ease: 0.14,        // seconds: the time constant it eases toward its goal with
    fadeIn: 0.8,       // seconds: the whole glow fading in after the opening
    gain: 2.6,         // how strongly the blurred mask turns into glow
    spread: 1.7,       // the blur's step, in quarter-size texels (wider is softer)
    mask: 2,           // the mask is drawn at 1 / this of the drawing buffer
    blur: 4            // and blurred at 1 / this
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var sceneApi = null;
  var entries = Object.create(null); // key -> entry
  var list = [];
  var pass = null;    // the render targets and materials, made on enable
  var time = 0;
  var opened = false; // the opening is over
  var shown = 0;      // the whole glow's fade-in, 0..1
  var sinceScan = Infinity; // seconds since the scene was last scanned for occluders

  /* Puts one opaque mesh on the occluder layer (a see-through or cut-out one would hide a glow it does not cover). */
  function markOccluder(o) {
    if (!o.isMesh || o.isPoints || o.isLine || !o.material) return;
    var m = o.material;
    if (Array.isArray(m)) m = m[0];
    if (!m || m.transparent || m.opacity < 1 || m.alphaTest > 0 || m.colorWrite === false || m.depthWrite === false) return;
    o.layers.enable(GLOW.occluder);
  }

  /* The strength an entry heads for at time t. */
  function goal(e, t, reduced) {
    if (e.quiet || !e.onDesk) return 0;
    if (e.hover) return GLOW.hover;
    return GLOW.rest + (reduced ? 0 : GLOW.breathe * Math.sin(2 * Math.PI * t / GLOW.period));
  }

  /* Eases e.strength toward its goal over dt seconds; returns it. Pure: e is { hover, quiet, onDesk, strength }. */
  function step(e, dt, t, reduced) {
    e.strength += (goal(e, t, reduced) - e.strength) * (1 - Math.exp(-dt / GLOW.ease));
    if (e.strength < 1e-4) e.strength = 0;
    return e.strength;
  }

  /* Whether `root` stands in the desk's scene itself (not on the pick-up's carrier, nor in Inspect's own scene). */
  function onDesk(root) {
    return !!root && root.parent === sceneApi.scene;
  }

  /* The mask pass sets each glowing mesh's strength just before it is drawn. */
  function beforeMask(prior, key) {
    return function (renderer, scene, camera, geometry, material, group) {
      if (pass && material === pass.mask) {
        var e = entries[key];
        material.uniforms.strength.value = e ? e.strength : 0;
        material.uniformsNeedUpdate = true;
      }
      prior.call(this, renderer, scene, camera, geometry, material, group);
    };
  }

  /* Gives the meshes under `root` a glow, under `key`. Again for the same key picks up meshes added since. */
  function add(key, root) {
    if (!root) return;
    var e = entries[key];
    if (!e) {
      e = entries[key] = { key: key, root: root, hover: false, quiet: false, onDesk: false, strength: 0 };
      list.push(e);
    }
    e.root = root;
    root.traverse(function (o) {
      if (!o.isMesh || o.userData.glowKey === key) return;
      o.userData.glowKey = key; // a string: userData is copied as JSON when a mesh is cloned
      o.layers.enable(GLOW.layer);
      o.onBeforeRender = beforeMask(o.onBeforeRender, key);
    });
  }

  function hover(key, on) { if (entries[key]) entries[key].hover = !!on; }
  function quiet(key, on) { if (entries[key]) entries[key].quiet = !!on; }

  function state(key) {
    var e = entries[key];
    return e ? { strength: e.strength * shown, hover: e.hover, quiet: e.quiet, onDesk: e.onDesk } : null;
  }

  /* ------------------------------------------------------------------ the passes */

  var VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  function makePass(renderer) {
    var target = function () {
      return new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false });
    };
    var maskTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat });
    var occlude = new THREE.ShaderMaterial({ // draws nothing, only its depth, a touch back so a glowing mesh clears its own
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      colorWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2
    });
    var mask = new THREE.ShaderMaterial({
      uniforms: { strength: { value: 0 } },
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float strength; void main() { gl_FragColor = vec4(strength, 0.0, 0.0, 1.0); }',
      side: THREE.DoubleSide
    });
    var blur = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() } },
      vertexShader: VERTEX,
      fragmentShader: [
        'uniform sampler2D map; uniform vec2 dir; varying vec2 vUv;',
        'void main() {', // 9 taps through 5 linear fetches
        '  vec4 c = texture2D(map, vUv) * 0.2270270270;',
        '  c += (texture2D(map, vUv + dir * 1.3846153846) + texture2D(map, vUv - dir * 1.3846153846)) * 0.3162162162;',
        '  c += (texture2D(map, vUv + dir * 3.2307692308) + texture2D(map, vUv - dir * 3.2307692308)) * 0.0702702703;',
        '  gl_FragColor = c;',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    var rgb = new THREE.Color(NOEL.desk3d.style.palette.glow).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    var composite = new THREE.ShaderMaterial({
      uniforms: {
        blurred: { value: null }, mask: { value: null }, gain: { value: GLOW.gain }, shown: { value: 0 },
        colour: { value: new THREE.Vector3(rgb.r, rgb.g, rgb.b) } // already the screen's colours: written as they are
      },
      vertexShader: VERTEX,
      fragmentShader: [
        'uniform sampler2D blurred; uniform sampler2D mask; uniform float gain; uniform float shown; uniform vec3 colour;',
        'varying vec2 vUv;',
        'void main() {',
        '  float a = clamp(texture2D(blurred, vUv).r * gain, 0.0, 1.0) * (1.0 - texture2D(mask, vUv).a) * shown;',
        '  gl_FragColor = vec4(colour * a, a);',
        '}'
      ].join('\n'),
      transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, // added like light
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    });
    var tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    var quad = new THREE.Mesh(tri, blur);
    quad.frustumCulled = false;
    var quadScene = new THREE.Scene();
    quadScene.add(quad);
    return {
      maskTarget: maskTarget, a: target(), b: target(), mask: mask, occlude: occlude, blur: blur, composite: composite,
      quad: quad, quadScene: quadScene, quadCamera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      size: new THREE.Vector2(), width: 0, height: 0, clear: new THREE.Color()
    };
  }

  function fit(renderer) {
    renderer.getDrawingBufferSize(pass.size);
    if (pass.size.x === pass.width && pass.size.y === pass.height) return;
    pass.width = pass.size.x;
    pass.height = pass.size.y;
    pass.maskTarget.setSize(Math.max(1, Math.round(pass.width / GLOW.mask)), Math.max(1, Math.round(pass.height / GLOW.mask)));
    var w = Math.max(1, Math.round(pass.width / GLOW.blur)), h = Math.max(1, Math.round(pass.height / GLOW.blur));
    pass.a.setSize(w, h);
    pass.b.setSize(w, h);
  }

  function quadInto(renderer, material, target) {
    pass.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(pass.quadScene, pass.quadCamera);
  }

  function draw(renderer) {
    var scene = sceneApi.scene;
    var camera = sceneApi.camera;
    fit(renderer);
    var target = renderer.getRenderTarget();
    var autoClear = renderer.autoClear;
    var clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(pass.clear);
    var layers = camera.layers.mask;
    try {
      // 1. The mask: first what stands in the way (depth only), then the glowing meshes, hidden where it is in front.
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(pass.maskTarget);
      renderer.clear();
      renderer.autoClear = false;
      camera.layers.set(GLOW.occluder);
      scene.overrideMaterial = pass.occlude;
      renderer.render(scene, camera);
      camera.layers.set(GLOW.layer);
      scene.overrideMaterial = pass.mask;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      camera.layers.mask = layers;
      // 2. The blur, across then down.
      pass.blur.uniforms.map.value = pass.maskTarget.texture;
      pass.blur.uniforms.dir.value.set(GLOW.spread / pass.a.width, 0);
      quadInto(renderer, pass.blur, pass.a);
      pass.blur.uniforms.map.value = pass.a.texture;
      pass.blur.uniforms.dir.value.set(0, GLOW.spread / pass.b.height);
      quadInto(renderer, pass.blur, pass.b);
      // 3. Over the desk.
      renderer.autoClear = false;
      pass.composite.uniforms.blurred.value = pass.b.texture;
      pass.composite.uniforms.mask.value = pass.maskTarget.texture;
      pass.composite.uniforms.shown.value = shown;
      quadInto(renderer, pass.composite, null);
    } finally {
      scene.overrideMaterial = null;
      camera.layers.mask = layers;
      renderer.setRenderTarget(target);
      renderer.autoClear = autoClear;
      renderer.setClearColor(pass.clear, clearAlpha);
    }
  }

  function afterRender(dt) {
    time += dt;
    sinceScan += dt;
    if (opened && shown < 1) shown = reduceMotion.matches ? 1 : Math.min(1, shown + dt / GLOW.fadeIn);
    var lit = false;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      e.onDesk = onDesk(e.root);
      if (step(e, dt, time, reduceMotion.matches) > 0.01) lit = true;
    }
    if (!lit || shown <= 0) return;
    if (sinceScan >= GLOW.refresh) { sinceScan = 0; sceneApi.scene.traverse(markOccluder); }
    draw(sceneApi.renderer);
  }

  function enable(scene) {
    sceneApi = scene;
    pass = makePass(scene.renderer);
    scene.onAfterRender(afterRender);
    NOEL.desk3d.opening.onDone(function () { opened = true; });
  }

  NOEL.desk3d.glow = { enable: enable, add: add, hover: hover, quiet: quiet, state: state, step: step };
})();
