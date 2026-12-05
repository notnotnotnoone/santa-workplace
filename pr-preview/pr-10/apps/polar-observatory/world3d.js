/*
 * apps/polar-observatory/world3d.js: the North Pole you stand in, as real 3D (three.js, from vendor/ via core).
 *
 * The ground is open sea ice to the horizon. Its snow is a PBR material made in Blender (source/arctic.blender.py:
 * procedural shader nodes baked to seamless albedo, normal and roughness maps); arctic-assets.js embeds the maps as
 * WebP data URIs so a double-clicked index.html loads them with no fetch. This file lays the ground out and lights it.
 *
 * Classic script: sets one global, POLAR_OBSERVATORY_WORLD3D. app.js steps the build (one piece per frame) and
 * each frame renders it through a camera locked to the 2D sky's (same orientation, focal length and principal
 * point), then draws it into the sky canvas above the stars and below the weather. dispose() frees every
 * geometry, material, texture, render target and the WebGL context; app.js calls it from ctx.cleanup().
 *
 * Coordinates: metres, y up, north = -z, east = +x, the eye at the origin 1.7 m above the snow.
 */
(function () {
  'use strict';

  var D2R = Math.PI / 180;
  var EYE = 1.7;
  var GROUND = -EYE;

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function create(THREE, opts) {
    var C = opts.colours;               // palette name -> [r, g, b] 0..255
    var L = opts.layout;                // the horizon layout shared with the 2D fallback
    var A = window.POLAR_OBSERVATORY_ARCTIC;
    var world = { ready: false, failed: false, error: null };
    var renderer = null, scene = null, camera = null, hemi = null, auroraLight = null, moonLight = null, envRT = null;
    var maps = {};
    var owned = [];
    var alive = true;
    var aniso = 1;
    var basis = new THREE.Matrix4();

    function keep(x) { owned.push(x); return x; }
    function col(name, k) {
      var c = C[name]; k = k === undefined ? 1 : k;
      return new THREE.Color().setRGB(c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k, THREE.SRGBColorSpace);
    }
    function cssCol(name, k) {
      var c = C[name]; k = k === undefined ? 1 : k;
      return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')';
    }
    function toT(v) { return new THREE.Vector3(v[0], v[2], -v[1]); }           // east-north-up -> three
    function dir(az, alt) {
      var a = alt * D2R, z = az * D2R;
      return new THREE.Vector3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a));
    }
    function onGround(az, dist, y) {
      var z = az * D2R;
      return new THREE.Vector3(Math.sin(z) * dist, y === undefined ? GROUND : y, -Math.cos(z) * dist);
    }
    function tiled(t, rx, ry) { var c = keep(t.clone()); c.repeat.set(rx, ry); c.needsUpdate = true; return c; }
    function pbr(prefix, repeat, extra) {
      var o = {
        map: tiled(maps[prefix + '-albedo'], repeat, repeat),
        normalMap: tiled(maps[prefix + '-normal'], repeat, repeat),
        roughnessMap: tiled(maps[prefix + '-roughness'], repeat, repeat),
        roughness: 1, metalness: 0
      };
      for (var k in extra) o[k] = extra[k];
      return o;
    }

    /* Gentle rolling swells of snow (hummocks of 1-2 m over 40-1500 m); flat where you stand. */
    function swell(x, z) {
      var r = Math.hypot(x, z);
      var h = 1.4 * Math.sin(x * 0.011 + z * 0.017 + 1.3) + 0.9 * Math.sin(x * 0.031 - z * 0.012 + 0.7) +
        0.5 * Math.sin(-x * 0.017 + z * 0.043 + 2.1) + 0.25 * Math.sin(x * 0.071 + z * 0.053 + 4.2) +
        0.8 * Math.sin(x * 0.0041 + z * 0.0057 + 0.4);
      var t = Math.min(1, Math.max(0, (r - 5) / 55));
      return h * t * t * (3 - 2 * t);
    }
    world.swell = swell;

    function terrain() {
      var SEG = 160, rings = [0], pos = [], uv = [], idx = [];
      for (var rr = 1.5; rr < 3000; rr *= 1.045) rings.push(rr);
      rings.push(3000);
      rings.forEach(function (r, ri) {
        var count = ri === 0 ? 1 : SEG;
        for (var k = 0; k < count; k++) {
          var a = k / SEG * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
          pos.push(x, swell(x, z), z);
          uv.push(x / 4, -z / 4);
        }
      });
      for (var k = 0; k < SEG; k++) idx.push(0, 1 + (k + 1) % SEG, 1 + k);                  // the centre fan
      for (var ri = 1; ri < rings.length - 1; ri++) {
        var a0 = 1 + (ri - 1) * SEG, a1 = 1 + ri * SEG;
        for (var j = 0; j < SEG; j++) {
          var j1 = (j + 1) % SEG;
          idx.push(a0 + j, a0 + j1, a1 + j, a0 + j1, a1 + j1, a1 + j);
        }
      }
      var g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      if (g.index && g.attributes.normal.getY(0) < 0) {                                        // face up, always
        var ia = g.index.array;
        for (var q = 0; q < ia.length; q += 3) { var tmp = ia[q + 1]; ia[q + 1] = ia[q + 2]; ia[q + 2] = tmp; }
        g.computeVertexNormals();
      }
      return g;
    }

    /* ---------------------------------------------------------------- the build, one step per frame */
    var steps = [
      function renderer3d() {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setClearColor(new THREE.Color(0, 0, 0), 0);
        renderer.toneMapping = THREE.NeutralToneMapping;       // keeps white snow white (ACES pushes cool blues to cyan)
        renderer.toneMappingExposure = 1.0;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(col('sky-horizon').lerp(col('moonlight'), 0.18), 0.00055);   // the polar haze
        camera = new THREE.PerspectiveCamera(60, 1, 0.1, 9000);
      },

      function bakedMaps() {
        // Maps baked in Blender, embedded as WebP data URIs. Albedo is sRGB; normal and roughness are linear data.
        var loader = new THREE.TextureLoader();
        Object.keys(A.maps).forEach(function (key) {
          var t = keep(loader.load(A.maps[key]));
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = aniso;
          t.colorSpace = /-albedo$/.test(key) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          maps[key] = t;
        });
      },

      function environment() {
        // A small night sky to reflect: dark zenith, emerald curtains above a dim horizon, faint snow below.
        var ec = document.createElement('canvas');
        ec.width = 512; ec.height = 256;
        var eg = ec.getContext('2d');
        var gr = eg.createLinearGradient(0, 0, 0, 128);
        gr.addColorStop(0, cssCol('sky'));
        gr.addColorStop(1, cssCol('sky-horizon', 1.6));
        eg.fillStyle = gr;
        eg.fillRect(0, 0, 512, 128);
        eg.globalCompositeOperation = 'lighter';
        var r = rng(7);
        for (var i = 0; i < 26; i++) {
          var x = r() * 512, w = 18 + r() * 40, top = 30 + r() * 40, bottom = 92 + r() * 22;
          var ag = eg.createLinearGradient(0, bottom, 0, top);
          ag.addColorStop(0, cssCol('aurora', 0.12));
          ag.addColorStop(0.35, cssCol('aurora', 0.05));
          ag.addColorStop(1, cssCol('aurora-cyan', 0));
          eg.fillStyle = ag;
          eg.fillRect(x, top, w, bottom - top);
          if (x + w > 512) eg.fillRect(x - 512, top, w, bottom - top);
        }
        eg.globalCompositeOperation = 'source-over';
        eg.fillStyle = cssCol('pbr-snow-shade', 0.22);
        eg.fillRect(0, 128, 512, 128);
        var et = new THREE.CanvasTexture(ec);
        et.mapping = THREE.EquirectangularReflectionMapping;
        et.colorSpace = THREE.SRGBColorSpace;
        var pm = new THREE.PMREMGenerator(renderer);
        envRT = pm.fromEquirectangular(et);
        pm.dispose();
        et.dispose();
        scene.environment = envRT.texture;
      },

      function lightsAndGround() {
        // Night light: a cool, neutral moonlit sky fill (snow should stay white-blue, not green), a faint green
        // kiss from the aurora, and the Moon itself when it is up.
        hemi = new THREE.HemisphereLight(col('moonlight').lerp(col('aurora'), 0.05), col('pbr-snow-shade', 0.3), 0.45);
        scene.add(hemi);
        auroraLight = new THREE.DirectionalLight(col('aurora'), 0.5);
        auroraLight.position.copy(dir(270, 30)).multiplyScalar(100);
        scene.add(auroraLight);
        moonLight = new THREE.DirectionalLight(col('moonlight'), 0);
        scene.add(moonLight);
        var low = new THREE.DirectionalLight(col('moonlight'), 0.45);           // a low raking light to model the drifts
        low.position.copy(dir(160, 9)).multiplyScalar(100);
        scene.add(low);

        // The sea-ice plain, not quite flat: long, low swells of snow (up to ~2 m over 150-1500 m), level where you
        // stand. A radial mesh, dense near you and coarse toward the horizon; one texture tile every 4 m.
        var snowMat = keep(new THREE.MeshStandardMaterial(pbr('snow', 1, { envMapIntensity: 0.1 })));
        snowMat.normalScale.set(1.1, 1.1);
        var ground = new THREE.Mesh(terrain(), snowMat);
        ground.position.y = GROUND;
        scene.add(ground);

        // The far edge of the ice: a low, gentle line 2.6 km out.
        var R = 2600, pos = [], uv = [], idx = [];
        for (var i = 0; i <= 360; i++) {
          var top = onGround(i, R, R * Math.tan(L.lowRidge(i) * D2R));
          var bot = onGround(i, R, GROUND - 4);
          pos.push(top.x, top.y, top.z, bot.x, bot.y, bot.z);
          uv.push(i / 6, 1, i / 6, 0);
          if (i < 360) { var k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
        var rg = keep(new THREE.BufferGeometry());
        rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        rg.setIndex(idx);
        rg.computeVertexNormals();
        var ridgeMat = keep(new THREE.MeshStandardMaterial(pbr('snow', 1, { side: THREE.DoubleSide, envMapIntensity: 0.4 })));
        scene.add(new THREE.Mesh(rg, ridgeMat));
        world.ready = true;
      }
    ];

    var next = 0;
    world.step = function () {
      if (world.failed || next >= steps.length || !alive) return true;
      try {
        steps[next++]();
      } catch (err) {
        world.failed = true;
        world.error = err;
        if (window.console && console.warn) console.warn('[polar-observatory] 3D world unavailable, using the 2D horizon:', err && err.message);
      }
      return next >= steps.length;
    };

    /* s: { r, u, f (east-north-up basis), S (focal px), W, H, insetB, dpr, aurora, storm, haze, moonDir, moonLit } */
    world.render = function (s) {
      var pw = Math.round(s.W * s.dpr), ph = Math.round(s.H * s.dpr);
      if (renderer.domElement.width !== pw || renderer.domElement.height !== ph) {
        renderer.setPixelRatio(s.dpr);
        renderer.setSize(s.W, s.H, false);
      }
      var full = s.H + s.insetB;                                                 // the sky's principal point sits insetB/2 up
      camera.fov = 2 * Math.atan((full / 2) / s.S) / D2R;
      camera.aspect = s.W / full;
      camera.setViewOffset(s.W, full, 0, s.insetB, s.W, s.H);
      basis.makeBasis(toT(s.r), toT(s.u), toT(s.f).negate());
      camera.quaternion.setFromRotationMatrix(basis);

      var a = s.aurora;
      hemi.intensity = 0.55 + 0.1 * a;
      auroraLight.intensity = 0.12 * a;
      if (s.moonDir && s.moonDir[2] > 0.01) {
        moonLight.position.copy(toT(s.moonDir)).multiplyScalar(100);
        moonLight.intensity = 0.15 + 1.1 * s.moonLit;
      } else {
        moonLight.intensity = 0;
      }
      scene.fog.density = 0.00055 * (1 + 4 * s.storm + 1.5 * s.haze);
      renderer.render(scene, camera);
      return renderer.domElement;
    };

    world.dispose = function () {
      alive = false;
      owned.forEach(function (o) { if (o && o.dispose) o.dispose(); });
      owned = [];
      if (envRT) envRT.dispose();
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
      renderer = scene = camera = null;
      world.ready = false;
    };

    return world;
  }

  window.POLAR_OBSERVATORY_WORLD3D = { create: create };
})();
