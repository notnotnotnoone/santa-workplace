/*
 * core/desk3d/outside.js: the Outside, the view through the desk's window (the Polar Observatory's North Pole,
 * seen from inside the Cabin). Daniel-owned.
 * mountOutside() loads the observatory's world (arctic-assets.js, then world3d.js, both classic scripts), reads
 * the observatory's palette off its stylesheet, and builds the world a piece at a time from the scene's frame
 * loop. If any of that fails the Outside goes to `fallback`: one console.warn, and the Sky (the aurora canvas)
 * simply keeps running behind the window.
 * Once the world is built, every frame draws the Outside onto the canvas over the window: the night gradient
 * (outside-sky.js), then the world's aurora added on, then the world itself. The camera is the Cabin's window
 * (OUTSIDE.eyeLocal) looking where the Seat's head looks; only the window's part of the picture is rendered.
 * The first drawn frame takes over from the Sky (the aurora canvas), which is paused behind it.
 * The Outside gives way before the desk does: a degrade ladder (outside-ladder.js) watches the desk's frame time and
 * steps the Outside down (a smaller picture, drawn every other or every third frame, then a still that is drawn again
 * only when the size or the view changes), and back up once the frames are fast again. Software WebGL and reduced
 * motion start at the still. The picture is drawn at the screen's own pixel density (up to OUTSIDE.maxDpr).
 * Between drawn pictures (every other frame, or a still) the canvas slides with the head by exactly how far the view
 * has turned since it was drawn, so the world outside moves smoothly with the room instead of sticking to the window
 * frame and jumping when the next picture lands. When the slide would show the canvas's edge, it is drawn afresh.
 */
(function () {
  'use strict';

  var BUDGET_MS = 10; // how long one frame may spend building the world
  var DEG = Math.PI / 180;

  /*
   * The Outside's tuning table (framed by eye, Daniel's ruling: a little unfaithful is fine if it looks believable).
   * `zoom` below 1 is a deliberate cheat: a real window this size would span only about 14 degrees of sky, which shows
   * either the sea or the aurora, never both. Widening the slice (and looking a little down, altOffset) keeps the horizon,
   * the icebergs and the aurora in the window together.
   */
  var OUTSIDE = {
    eyeLocal: [3.2, 2.45, -2.15], // the camera, in the Cabin's own frame (+x out through the door, y up)
    azOffset: 0,                  // degrees added to the Cabin's facing at the Seat's resting view
    altOffset: -18,               // degrees the resting view looks above (+) or below (-) the horizon
    zoom: 0.7,                    // 1 = the world at the desk camera's scale; below 1 the window shows a wider slice of it (see above)
    margin: 1.14,                 // extra on the buffer over the window's largest on-screen box (measured over the head's range):
                                  // the slack lets a picture drawn a frame or two ago slide with the view instead of jumping
    maxDpr: 2,                    // drawn at the screen's own pixel density (a Retina screen's 2), up to this
    maxDprPhone: 3,               // the same on a phone, whose window is small (most phones are 3)
    maxMegapixels: 2.6,           // the buffer is scaled down to fit this many million pixels
    grace: 3,                     // seconds after going live (and after each resume) before the ladder judges frames:
                                  // shader compiles and models still loading are not the Outside's fault
    brightness: 1                 // CSS brightness() on the Outside's canvas (projectors crush dark colours)
  };

  var MOON = { azOffset: 25, alt: 22, lit: 0.6 }; // the moon: degrees to the right of the Cabin's facing, altitude, light

  /*
   * The observatory's five full-circle curtains at the Pole (CURTAINS_POLE in apps/polar-observatory/app.js, kept in
   * step with it): stacked from low over the sea up to a corona around Polaris.
   */
  var CURTAINS = [
    { az0: 0, az1: 360, base: 11, amp: 4, height: 34, bright: 1, ph: 1.3 },
    { az0: 0, az1: 360, base: 24, amp: 6, height: 30, bright: 0.95, ph: 4.1 },
    { az0: 0, az1: 360, base: 40, amp: 7, height: 24, bright: 0.85, ph: 7.7 },
    { az0: 0, az1: 360, base: 57, amp: 3, height: 17, bright: 0.75, ph: 2.9 },
    { az0: 0, az1: 360, base: 70, amp: 1.8, height: 12, bright: 0.6, ph: 9.4 }
  ];

  /* The observatory's colour names (keep in step with the palette list in apps/polar-observatory/app.js). */
  var COLOUR_NAMES = ['sky', 'sky-horizon', 'ground', 'day', 'brass', 'brass-dim', 'ivory', 'muted', 'grid', 'ice',
    'amber', 'aurora', 'aurora-cyan', 'aurora-deep', 'snow', 'snow-far', 'moonlight', 'pbr-snow',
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

  /*
   * The palette once the observatory's stylesheet has arrived: the Outside can start before apps/polar-observatory/app.css
   * is applied (a cold first load), so a missing colour is retried for a few seconds before it counts as a failure.
   */
  function whenPalette() {
    return new Promise(function (resolve, reject) {
      var tries = 0;
      (function attempt() {
        try {
          resolve(readPalette());
        } catch (e) {
          if (++tries > 50) reject(e);
          else setTimeout(attempt, 100);
        }
      })();
    });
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
    var palette = null;
    var g = null;           // the canvas's 2D context, made at the first drawn frame
    var skyPaused = false;  // the Sky was paused because the Outside covers it
    var aim = { az: 0, alt: 0 };
    var look = null;        // { rest yaw, rest pitch } of the Seat, set when the buffer is sized
    var size = { key: '', bw: 0, bh: 0, k: 1, W: 0, H: 0, fit: null, fov: 0 }; // buffer: CSS size, scale, pixel size;
    // on a phone also the laptop picture it shows (outsideMath.windowFrame) and the Seat's field of view
    var restRect = { left: 0, top: 0, width: 0, height: 0 };
    var crop = { fullW: 0, fullH: 0, x: 0, y: 0 };
    var view = { w: 0, h: 0, cropX: 0, cropY: 0, fullW: 0, fullH: 0, S: 0, basis: null, moonDir: null };
    var eye = null;
    var s = { // the world's per-frame state, reused every frame
      r: null, u: null, f: null, S: 1, W: 1, H: 1, dpr: 1, quality: 1, t: 0, aurora: 1, curtains: CURTAINS,
      moonDir: [0, 0, 0], moonLit: 0, calm: false, eye: null, crop: crop
    };
    var clock = 0;
    var stats = { calls: 0, triangles: 0 };
    var cabinHidden = false;
    var ladder = null;      // the degrade ladder, made when the world goes live
    var frameNo = 0;
    var painted = { az: NaN, alt: NaN, maps: false, left: 0, top: 0, px: 0 }; // what the last drawn picture showed, where
    // it was put (CSS px) and how many CSS px one radian of view spans in it
    var lastAim = { az: NaN, alt: NaN }; // the head's aim last frame, and how many frames it has held still since
    var restFrames = 0;
    var paints = 0;                      // pictures drawn so far (debug)
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var sharpStill = false; // the still is drawn at full size, except on software WebGL (where one full picture is slow)
    var grace = 0;          // seconds left before the ladder judges frames (OUTSIDE.grace, after going live and resuming)
    var FULL = { quality: 1, every: 1, calm: false };

    /* The light and exposure live inside the world's renderer; the Outside's overall brightness is a CSS filter. */
    function applyBrightness() {
      canvas.style.filter = OUTSIDE.brightness === 1 ? '' : 'brightness(' + OUTSIDE.brightness + ')';
    }
    applyBrightness();

    function fallback(why) {
      if (state === 'fallback' || state === 'disposed') return;
      state = 'fallback';
      reason = String(why && why.message || why);
      canvas.classList.remove('is-live');
      if (skyPaused) { skyPaused = false; sky.resume(); }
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
        return whenPalette().then(function (found) {
          if (state !== 'loading') return;
          palette = found;
          NOEL.desk3d.outsideSky.setPalette(palette);
          world = window.POLAR_OBSERVATORY_WORLD3D.create(THREE, { colours: palette, font: font, layout: {} });
        });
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
        state = 'live'; // the first drawn frame (this one) turns the canvas on
        ladder = NOEL.desk3d.createLadder({ startLevel: world.software || reduceMotion.matches ? 3 : 0 });
        // A still is drawn again only when the head comes to rest somewhere new, so a full-size one costs little; under
        // reduced motion the head never moves, so it is full size even on software WebGL.
        sharpStill = reduceMotion.matches || !world.software;
        grace = OUTSIDE.grace;
      }
    }

    /*
     * The buffer: the window's largest on-screen box over the head's range times OUTSIDE.margin, at the screen's pixel
     * density (so it is as sharp as the desk on a Retina screen) and scaled to fit the megapixel budget, and the
     * Seat's resting yaw and pitch, all scaled by the ladder's quality. Sized again only when the screen, its pixel
     * density, the field of view or the ladder's quality changes; returns true when it was (the canvas is then blank
     * until drawn). On a phone (the map view) the window shows the laptop's picture instead: the window's part of the
     * Seat's view on a 16:9 laptop, as wide as the phone's window and squashed to its height.
     */
    function sizeBuffer(quality) {
      var camera = scene.camera;
      var mapped = !!scene.view && scene.view() === 'map';
      var key = (mapped ? 'map ' : '') + innerWidth + 'x' + innerHeight + '@' + camera.fov + 'q' + quality + 'd' + devicePixelRatio;
      if (key === size.key) return false;
      var rest = scene.restCamera();
      look = { yaw: rest.rotation.y, pitch: rest.rotation.x };
      var w = 0, h = 0;
      size.fit = null;
      if (mapped) {
        var seat = scene.seatCamera();
        NOEL.desk3d.windowRect(seat, restRect);
        var lap = { x: restRect.left / innerWidth, y: restRect.top / innerHeight,
          w: restRect.width / innerWidth, h: restRect.height / innerHeight };
        NOEL.desk3d.windowRect(rest, restRect);
        size.fit = NOEL.desk3d.outsideMath.windowFrame(lap, seat.aspect, restRect);
        size.fov = seat.fov;
        w = size.fit.w;
        h = size.fit.h;
      }
      // The window's largest on-screen box anywhere in the head's range (turning toward it makes it bigger).
      var range = scene.headRange();
      for (var iy = -2; iy <= 2 && !mapped; iy++) {
        for (var ip = -1; ip <= 1; ip++) {
          rest.rotation.set(look.pitch + ip * range.pitch * DEG, look.yaw + iy * range.yaw / 2 * DEG, 0);
          rest.updateMatrixWorld(true);
          NOEL.desk3d.windowRect(rest, restRect);
          if (restRect.width > w) w = restRect.width;
          if (restRect.height > h) h = restRect.height;
        }
      }
      size.key = key;
      size.bw = Math.ceil(w * OUTSIDE.margin);
      size.bh = Math.ceil(h * OUTSIDE.margin);
      size.k = NOEL.desk3d.outsideMath.bufferScale(size.bw, size.bh, devicePixelRatio,
        mapped ? OUTSIDE.maxDprPhone : OUTSIDE.maxDpr, OUTSIDE.maxMegapixels, quality);
      size.W = Math.max(1, Math.floor(size.bw * size.k)); // (floor, so rounding never takes the area past the budget)
      size.H = Math.max(1, Math.floor(size.bh * size.k));
      canvas.width = size.W; // (resizing clears the canvas and resets its 2D context)
      canvas.height = size.H;
      canvas.style.left = '0';
      canvas.style.top = '0';
      canvas.style.width = size.bw + 'px';
      canvas.style.height = (size.fit ? size.bh * size.fit.sy : size.bh) + 'px';
      g = canvas.getContext('2d');
      return true;
    }

    /*
     * Every frame: moves the clock on and keeps the canvas over the window `rect` (CSS px); then, when
     * the ladder's level says so (or `force`), draws the Outside looking where the Seat's head looks.
     */
    function draw(rect, dt, force) {
      var camera = scene.camera;
      var spec = ladder ? ladder.spec() : FULL;
      var still = spec.every === 0;
      if (!eye) {
        eye = world.cabin.toWorld(OUTSIDE.eyeLocal);
        s.eye = eye;
        var moon = NOEL.desk3d.outsideMath.basisOf(world.cabin.az + MOON.azOffset, MOON.alt).f;
        s.moonDir[0] = moon[0]; s.moonDir[1] = moon[1]; s.moonDir[2] = moon[2];
        s.moonLit = MOON.lit;
      }
      if (!cabinHidden) { world.hideCabin(true); cabinHidden = true; } // the camera sits inside the cabin's own walls
      var resized = sizeBuffer(still && sharpStill ? 1 : spec.quality);
      if (!still) clock += dt; // the still level stops the clock: nothing moves

      // Where the head looks: turning right (yaw falls) looks to a higher azimuth, looking up raises the altitude.
      aim.az = world.cabin.az + OUTSIDE.azOffset - (camera.rotation.y - look.yaw) / DEG;
      aim.alt = OUTSIDE.altOffset + (camera.rotation.x - look.pitch) / DEG;
      var basis = NOEL.desk3d.outsideMath.basisOf(aim.az, aim.alt);

      // The canvas sits over the window's centre. The whole screen, at the buffer's scale, is the notional full
      // image; the canvas is the piece of it that lies there. On a phone the full image is the laptop's screen instead
      // (size.fit), and the canvas the piece of it around the window there.
      var k = size.k;
      var fit = size.fit;
      var canvasH = fit ? size.bh * fit.sy : size.bh;
      var left = rect.left + rect.width / 2 - size.bw / 2;
      var top = rect.top + rect.height / 2 - canvasH / 2;
      if (fit) {
        crop.fullW = fit.fullW * k;
        crop.fullH = fit.fullH * k;
        crop.x = (fit.x + fit.w / 2 - size.bw / 2) * k;
        crop.y = (fit.y + fit.h / 2 - size.bh / 2) * k;
      } else {
        crop.fullW = innerWidth * k;
        crop.fullH = innerHeight * k;
        crop.x = left * k;
        crop.y = top * k;
      }

      // Draw now? Every `every`-th frame; at the still level only when the buffer changed, the world's
      // snow maps have just finished loading, or the head has come to rest (10 frames) looking somewhere new. While the
      // head moves the still is not redrawn: the canvas follows the window, so the picture stays put in it.
      frameNo++;
      var turning = Math.abs(aim.az - lastAim.az) > 0.02 || Math.abs(aim.alt - lastAim.alt) > 0.02;
      lastAim.az = aim.az; lastAim.alt = aim.alt;
      restFrames = turning ? 0 : restFrames + 1;
      var moved = Math.abs(aim.az - painted.az) > 0.25 || Math.abs(aim.alt - painted.alt) > 0.25;
      var mapsIn = !world.mapsReady || world.mapsReady();
      var paint = force || resized || (still ? (mapsIn && !painted.maps) || (moved && restFrames >= 10) : frameNo % spec.every === 0);
      if (!paint) {
        // Slide the last picture with the view (see the header); if that would bare the canvas's edge, draw afresh.
        var slideX = painted.left - (aim.az - painted.az) * DEG * painted.px;
        var slideY = painted.top + (aim.alt - painted.alt) * DEG * painted.px;
        var covers = !fit && isFinite(slideX) && isFinite(slideY) &&
          slideX <= rect.left + 0.5 && slideX + size.bw >= rect.left + rect.width - 0.5 &&
          slideY <= rect.top + 0.5 && slideY + canvasH >= rect.top + rect.height - 0.5;
        if (covers) {
          canvas.style.transform = 'translate(' + slideX.toFixed(2) + 'px,' + slideY.toFixed(2) + 'px)';
          return;
        }
        if (fit) {
          canvas.style.transform = 'translate(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px)';
          return;
        }
      }
      canvas.style.transform = 'translate(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px)';
      paints++;
      painted.az = aim.az; painted.alt = aim.alt; painted.maps = mapsIn;
      painted.left = left; painted.top = top;
      s.calm = spec.calm;

      s.r = basis.r; s.u = basis.u; s.f = basis.f;
      s.S = (fit ? (fit.fullH / 2) / Math.tan(size.fov * DEG / 2) : (innerHeight / 2) / Math.tan(camera.fov * DEG / 2)) *
        k * OUTSIDE.zoom;
      painted.px = s.S / k;
      s.W = size.W; s.H = size.H;
      s.t = clock;

      view.w = size.W; view.h = size.H; view.cropX = crop.x; view.cropY = crop.y;
      view.fullW = crop.fullW; view.fullH = crop.fullH; view.S = s.S;
      view.basis = basis; view.moonDir = s.moonDir;
      NOEL.desk3d.outsideSky.draw(g, view, aim, clock);
      if (world.auroraReady) {
        g.globalCompositeOperation = 'lighter';
        g.drawImage(world.renderAurora(s), 0, 0, size.W, size.H);
        g.globalCompositeOperation = 'source-over';
      }
      g.drawImage(world.render(s), 0, 0, size.W, size.H);
      var st = world.stats();
      stats.calls = st.calls;
      stats.triangles = st.triangles;

      if (!canvas.classList.contains('is-live')) {
        canvas.classList.add('is-live');
        sky.pause(); // the Sky is hidden behind the Outside from now on
        skyPaused = true;
      }
    }

    return {
      /* Called every frame next to sky.frame(rect): builds the world, then draws it through the window. */
      frame: function (rect, dt) {
        if (!world || paused || (state !== 'loading' && state !== 'live')) return;
        try {
          if (state === 'loading') build();
          if (state === 'live') {
            if (grace > 0) grace -= dt;
            else ladder.sample(dt);
            draw(rect, dt, false);
          }
        } catch (e) { fallback(e); }
      },
      pause: function () {
        paused = true;
        if (ladder) ladder.clear(); // the first frames back are judged afresh
      },
      resume: function () {
        paused = false;
        grace = OUTSIDE.grace; // the first frames back carry the App's teardown
        if (skyPaused) sky.pause(); // the desk has just resumed the Sky; the Outside still covers it
      },
      /* Frees the world and removes the canvas; the Sky takes the window back. Calling it again does nothing more. */
      dispose: function () {
        if (world) { try { world.dispose(); } catch (e) { /* already gone */ } world = null; }
        canvas.classList.remove('is-live');
        canvas.remove();
        if (skyPaused) { skyPaused = false; sky.resume(); }
        state = 'disposed';
      },
      /* Debug: merges `patch` into OUTSIDE, drops what was derived from it (the eye, the buffer) and redraws. */
      tune: function (patch) {
        Object.keys(patch || {}).forEach(function (key) {
          if (!(key in OUTSIDE)) throw new Error('OUTSIDE has no ' + key);
          OUTSIDE[key] = Array.isArray(patch[key]) ? patch[key].slice() : patch[key];
        });
        eye = null;
        size.key = '';
        applyBrightness();
        if (state === 'live' && !paused) {
          var rect = NOEL.desk3d.windowRect(scene.camera, { left: 0, top: 0, width: 0, height: 0 });
          try { draw(rect, 0, true); } catch (e) { fallback(e); }
        }
        return JSON.parse(JSON.stringify(OUTSIDE));
      },
      debug: function () {
        var sk = NOEL.desk3d.outsideSky.stats();
        return {
          state: state, reason: reason, level: ladder ? ladder.level() : 0, running: !paused && state === 'live',
          size: [size.W, size.H], azimuth: ((aim.az % 360) + 360) % 360, altitude: aim.alt, 
          calls: stats.calls, triangles: stats.triangles, paints: paints, stars: sk.stars
        };
      }
    };
  }

  NOEL.desk3d.mountOutside = mountOutside;
})();
