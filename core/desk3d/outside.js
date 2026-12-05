/*
 * core/desk3d/outside.js: the Outside, the view through the desk's window (the Polar Observatory's North Pole,
 * seen from inside the Cabin). Daniel-owned.
 * mountOutside() loads the observatory's world (arctic-assets.js, then world3d.js, both classic scripts), reads
 * the observatory's palette off its stylesheet, and builds the world a piece at a time from the scene's frame
 * loop. If any of that fails the Outside goes to `fallback`: one console.warn, and the Sky (the aurora canvas)
 * simply keeps running behind the window.
 * This is the loading skeleton: frame() draws nothing yet.
 */
(function () {
  'use strict';

  var BUDGET_MS = 10; // how long one frame may spend building the world

  /* The observatory's colour names (keep in step with the palette list in apps/polar-observatory/app.js). */
  var COLOUR_NAMES = ['sky', 'sky-horizon', 'ground', 'day', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice',
    'amber', 'cloud', 'aurora', 'aurora-cyan', 'aurora-deep', 'snow', 'snow-far', 'moonlight', 'pbr-snow',
    'pbr-snow-shade', 'ocean', 'ocean-scatter', 'ice-glacier', 'ice-band', 'ice-crevice', 'ice-deep', 'bear-fur',
    'bear-nose', 'pine', 'pine-trunk', 'lantern', 'rock', 'hat-red', 'hat-trim', 'timber', 'timber-dark', 'whale',
    'tusk', 'fox', 'owl', 'reindeer', 'reindeer-pale', 'antler', 'smoke', 'lighthouse', 'gift-a', 'gift-b', 'gift-c'];

  /* '#rgb', '#rrggbb' or 'rgb()/rgba()' to [r, g, b] (0..255); null when it is neither. */
  function parseColour(str) {
    str = (str || '').trim();
    var m = /^#([0-9a-f]{3,8})$/i.exec(str);
    if (m) {
      var h = m[1];
      if (h.length <= 4) h = h.split('').map(function (c) { return c + c; }).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    m = /^rgba?\(([^)]+)\)$/i.exec(str);
    if (m) {
      var p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
      if (p.length >= 3 && p.slice(0, 3).every(isFinite)) return [p[0], p[1], p[2]];
    }
    return null;
  }

  /* The palette: name -> [r, g, b], read from the .app-polar-observatory rule. Throws naming a missing colour. */
  function readPalette() {
    var probe = document.createElement('div');
    probe.className = 'app-polar-observatory';
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    try {
      var cs = getComputedStyle(probe);
      var C = {};
      COLOUR_NAMES.forEach(function (n) {
        var c = parseColour(cs.getPropertyValue('--obs-' + n));
        if (!c) throw new Error('missing palette colour --obs-' + n);
        C[n] = c;
      });
      return C;
    } finally {
      probe.remove();
    }
  }

  /* Appends a classic script; resolves true when it ran, false when it failed to load. Skips any already there. */
  function loadScript(src, present) {
    return new Promise(function (resolve) {
      if (present()) { resolve(true); return; }
      var tag = document.createElement('script');
      tag.src = src;
      tag.onload = function () { resolve(true); };
      tag.onerror = function () { resolve(false); };
      document.head.appendChild(tag);
    });
  }

  function mountOutside(el, scene, sky) {
    var canvas = el.querySelector('.desk__outside');
    var state = 'loading';
    var reason = null;
    var paused = false;
    var world = null;

    function fallback(why) {
      if (state === 'fallback' || state === 'disposed') return;
      state = 'fallback';
      reason = String(why && why.message || why);
      if (world) { try { world.dispose(); } catch (e) { /* the world is already unusable */ } world = null; }
      console.warn('[NOEL] Outside unavailable; using the aurora', reason);
    }

    // The world needs both scripts and the palette; it is created once they are in (create reads arctic-assets).
    loadScript('apps/polar-observatory/arctic-assets.js', function () { return !!window.POLAR_OBSERVATORY_ARCTIC; })
      .then(function (ok) {
        if (!ok) throw new Error('could not load arctic-assets.js');
        return loadScript('apps/polar-observatory/world3d.js', function () { return !!window.POLAR_OBSERVATORY_WORLD3D; });
      })
      .then(function (ok) {
        if (state !== 'loading') return; // disposed while loading
        if (!ok) throw new Error('could not load world3d.js');
        var font = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'serif';
        world = window.POLAR_OBSERVATORY_WORLD3D.create(THREE, { colours: readPalette(), font: font, layout: {} });
      })
      .catch(fallback);

    /* Builds the world for about BUDGET_MS (all at once on software WebGL, where there is no frame budget to keep). */
    function build() {
      var until = performance.now() + BUDGET_MS;
      while (!world.ready && !world.failed) {
        world.step();
        if (!world.software && performance.now() >= until) break;
      }
      if (world.failed) fallback(world.error || 'the world failed to build');
      else if (world.ready) {
        state = 'live';
        canvas.classList.add('is-live');
      }
    }

    return {
      /* Called every frame next to sky.frame(rect). Nothing is drawn yet. */
      frame: function (rect, dt) {
        if (state !== 'loading' || !world || paused) return;
        try { build(); } catch (e) { fallback(e); }
      },
      pause: function () { paused = true; },
      resume: function () { paused = false; },
      dispose: function () {
        if (world) { try { world.dispose(); } catch (e) { /* already gone */ } world = null; }
        canvas.classList.remove('is-live');
        state = 'disposed';
      },
      debug: function () {
        return {
          state: state, reason: reason, level: 0, running: !paused && state === 'live',
          size: [0, 0], azimuth: 0, altitude: 0, aurora: 0, storm: 0, haze: 0,
          calls: 0, triangles: 0, stars: 0, flakes: 0
        };
      }
    };
  }

  NOEL.desk3d.mountOutside = mountOutside;
})();
