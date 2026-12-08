/* apps/wishlist-globe/app.js: North Pole Wishlist Globe (classic script, offline-safe).
 *
 * A warm, still globe at twilight. Scroll from 16,000 km down to a kid's 5 m doorstep: city lights, little
 * skylines, glowing clusters of kids that bloom apart, streets, cozy houses, and one wish list per kid.
 * This file owns the camera, input, flights, HUD, wish card and sound; bloom.js next to it is the 2D orb overlay.
 * The Earth itself (globe, sky, cities, streets, houses, kids and pretend wishes) is the shared world in
 * core/world/ (window.NoelWorld), which Santa Tracker shows too.
 */
(function () {
  'use strict';

  var BASE = 'apps/wishlist-globe/';
  var D2R = Math.PI / 180;
  var VFOV = 30;
  var SPAN_MIN = 5, SPAN_MAX = 18e6, SPAN_START = 15.5e6;
  var HOUSE_SPAN = 26, DOOR_SPAN = 5;

  /* Pitch (degrees from straight down) by log10(span). Linear in log space between keys. */
  var PITCH_KEYS = [[7.3, 0], [6.2, 0], [5.18, 17], [4.18, 25], [3.18, 32], [2.18, 40], [1.4, 49], [0.7, 53]];

  var STAGES = [
    { id: 'globe', label: 'Globe', top: SPAN_MAX, bottom: 2e6, fly: 15.5e6 },
    { id: 'cities', label: 'Cities', top: 2e6, bottom: 150e3, fly: 650e3 },
    { id: 'towns', label: 'Towns', top: 150e3, bottom: 15e3, fly: 48e3 },
    { id: 'streets', label: 'Streets', top: 15e3, bottom: 60, fly: 900 },
    { id: 'doorstep', label: 'Doorstep', top: 60, bottom: SPAN_MIN, fly: HOUSE_SPAN }
  ];

  /* ------------------------------------------------------------------ loading */

  var loading = null;
  function loadScripts() {
    if (loading) return loading;
    loading = window.NoelWorld.load().then(function () {
      var own = window.NoelWishlistGlobe || {};
      return Promise.all([['Bloom', 'bloom.js'], ['Fold', 'fold.js'], ['Guestbook', 'guestbook.js']].map(function (f) {
        if (own[f[0]]) return null;
        return new Promise(function (resolve, reject) {
          var s = document.createElement('script');
          s.src = BASE + f[1];
          s.onload = function () { resolve(); };
          s.onerror = function () { reject(new Error('Wishlist Globe could not load ' + f[1])); };
          document.head.appendChild(s);
        });
      }));
    });
    loading.catch(function () { loading = null; });
    return loading;
  }

  function icon(name) {
    var p = {
      star: '<path d="M10 2.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.9l5-.7z"/>',
      close: '<path d="M5 5l10 10M15 5L5 15"/>',
      door: '<path d="M6 17V4.5A1.5 1.5 0 0 1 7.5 3h5A1.5 1.5 0 0 1 14 4.5V17M3.5 17h13M11.5 10.5h.01"/>',
      pin: '<path d="M10 17.5s-5.5-5-5.5-9a5.5 5.5 0 0 1 11 0c0 4-5.5 9-5.5 9z"/><circle cx="10" cy="8.5" r="1.9"/>',
      globe: '<circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c2.2 2 3.2 4.4 3.2 7s-1 5-3.2 7c-2.2-2-3.2-4.4-3.2-7s1-5 3.2-7z"/>',
      spark: '<path d="M10 2.5v4M10 13.5v4M2.5 10h4M13.5 10h4M5 5l2.3 2.3M12.7 12.7L15 15M15 5l-2.3 2.3M7.3 12.7L5 15"/>',
      up: '<path d="M10 15.5V4.5M5.5 9L10 4.5 14.5 9"/>',
      plus: '<path d="M10 4.5v11M4.5 10h11"/>',
      minus: '<path d="M4.5 10h11"/>',
      plane: '<path d="M17.5 2.5L2.5 9l5.6 2.3L17.5 2.5zM8.1 11.3l1.6 6.2 2.4-3.9M17.5 2.5l-5.4 11.1-4-2.3"/>',
      check: '<path d="M4.5 10.5l3.6 3.6 7.4-8.2"/>'
    }[name];
    return '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }

  function buildDom(root) {
    var stageTicks = STAGES.map(function (s, i) {
      return '<button type="button" class="wg-alti-stage" data-stage="' + i + '"><span>' + s.label + '</span></button>';
    }).join('');
    root.innerHTML =
      '<div class="wg-sky" aria-hidden="true"></div>' +
      '<div class="wg-stage">' +
        '<canvas class="wg-gl"></canvas>' +
        '<canvas class="wg-overlay" aria-hidden="true"></canvas>' +
      '</div>' +
      '<div class="wg-vignette" aria-hidden="true"></div>' +
      '<header class="wg-brand">' +
        '<div class="wg-brand-mark">' + icon('globe') + '</div>' +
        '<div class="wg-brand-text">' +
          '<h1 class="wg-title">Wishlist Globe</h1>' +
          '<p class="wg-tally"><span class="wg-tally-granted">0</span> sent to Santa <span class="wg-dot" aria-hidden="true"></span> <span class="wg-tally-read">0</span> of 150 handwritten letters read</p>' +
        '</div>' +
      '</header>' +
      '<nav class="wg-alti" aria-label="Zoom">' +
        '<button type="button" class="wg-alti-btn wg-zoom-in" aria-label="Zoom in">' + icon('plus') + '</button>' +
        '<div class="wg-alti-track">' +
          '<div class="wg-alti-rail"></div>' +
          '<div class="wg-alti-stages">' + stageTicks + '</div>' +
          '<div class="wg-alti-thumb" role="slider" tabindex="0" aria-label="View size" aria-valuemin="0" aria-valuemax="1000" aria-valuenow="1000">' +
            '<span class="wg-alti-read">16,000 km</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="wg-alti-btn wg-zoom-out" aria-label="Zoom out">' + icon('minus') + '</button>' +
      '</nav>' +
      '<div class="wg-places-wrap">' +
        '<button type="button" class="wg-ribbon" aria-expanded="false" aria-haspopup="true"><span>Places</span></button>' +
        '<div class="wg-places" role="menu" hidden>' +
          '<p class="wg-places-head">Take me to</p>' +
          '<div class="wg-places-list"></div>' +
          '<label class="wg-places-toggle"><input type="checkbox" class="wg-preview"><span class="wg-switch" aria-hidden="true"></span><span>Preview lists #151 and up</span></label>' +
        '</div>' +
      '</div>' +
      '<div class="wg-where" aria-live="polite">' +
        '<p class="wg-where-name"></p>' +
        '<div class="wg-scale"><span class="wg-scale-bar"></span><span class="wg-scale-label"></span></div>' +
      '</div>' +
      '<div class="wg-bottom">' +
        '<p class="wg-hint">Scroll to zoom in. Drag to look around.</p>' +
        '<button type="button" class="wg-visit">' + icon('spark') + '<span>Visit a kid</span></button>' +
      '</div>' +
      '<div class="wg-tip" aria-hidden="true"></div>' +
      '<canvas class="wg-fold" aria-hidden="true"></canvas>' +
      '<aside class="wg-card" aria-live="polite" aria-hidden="true">' +
        '<div class="wg-card-paper">' +
          '<div class="wg-card-head">' +
            '<p class="wg-card-place">' + icon('pin') + '<span></span></p>' +
            '<button type="button" class="wg-card-close" aria-label="Close the letter">' + icon('close') + '</button>' +
          '</div>' +
          '<h2 class="wg-card-name"><span class="wg-card-first"></span><span class="wg-card-age"></span></h2>' +
          '<p class="wg-granted" aria-hidden="true"><span>Granted</span></p>' +
          '<div class="wg-letter">' +
            '<p class="wg-letter-open"></p>' +
            '<ol class="wg-letter-list"></ol>' +
            '<p class="wg-letter-note"></p>' +
            '<p class="wg-letter-sign"></p>' +
          '</div>' +
          '<div class="wg-card-actions">' +
            '<button type="button" class="wg-grant" aria-pressed="false"><i class="wg-grant-icon">' + icon('plane') + '</i><span>Send wish to Santa</span></button>' +
            '<button type="button" class="wg-doorstep">' + icon('door') + '<span>Doorstep</span></button>' +
          '</div>' +
          '<label class="wg-fly"><input type="checkbox" class="wg-fly-input"><span class="wg-fly-switch" aria-hidden="true"></span><span>Fly it as a paper airplane</span></label>' +
          '<p class="wg-card-meta"></p>' +
        '</div>' +
      '</aside>' +
      '<div class="wg-loading" aria-hidden="true"><span></span></div>';
  }

  /* ------------------------------------------------------------------ mount */

  NOEL.registerApp({
    id: 'wishlist-globe',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });
      buildDom(root);
      root.classList.add('is-loading');
      loadScripts().then(function () {
        if (!alive) return;
        try { start(root, ctx); } catch (err) {
          root.classList.add('is-broken');
          root.querySelector('.wg-hint').textContent = 'The globe could not start on this computer.';
          if (window.console && console.warn) console.warn('[wishlist-globe]', err);
        }
      }, function (err) {
        if (!alive) return;
        root.querySelector('.wg-hint').textContent = 'Some globe files are missing.';
        if (window.console && console.warn) console.warn('[wishlist-globe]', err);
      });
    }
  });

  /* ------------------------------------------------------------------ the app */

  function start(root, ctx) {
    var WORLD = window.NoelWorld, geo = WORLD.geo, places = WORLD.places, Bloom = window.NoelWishlistGlobe.Bloom;
    var reduced = !!ctx.env.reducedMotion;
    var $ = function (sel) { return root.querySelector(sel); };

    places.init();

    /* the world's colours come from the shared palette (core/world/palette.js) */
    var colors = Object.assign({}, WORLD.palette);

    /* ------------------------------------------------------------ renderer */
    var glCanvas = $('.wg-gl'), overlayCanvas = $('.wg-overlay'), stageEl = $('.wg-stage');
    var renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setClearColor(new THREE.Color(colors.nightDeep), 1);
    renderer.autoClear = false;
    renderer.debug.checkShaderErrors = false; // don't stall a frame reading every new shader's log
    var dprCap = Math.min(window.devicePixelRatio || 1, 2), dpr = dprCap;
    renderer.setPixelRatio(dpr);

    var camera = new THREE.PerspectiveCamera(VFOV, 1, 1, 1e8);
    var earth = WORLD.Earth({ colors: colors });
    var town = WORLD.Town ? WORLD.Town({ colors: colors, scene: earth.scene, landUniforms: earth.landUniforms, reducedMotion: reduced }) : null;
    var bloom = Bloom ? Bloom({ canvas: overlayCanvas, colors: colors, reducedMotion: reduced }) : null;

    var W = 1, H = 1;

    /* Once, as soon as the land map is ready (the app is still opening): build a few blocks of one city from a
     * street-level camera and compile every shader in the background, so the first dive into a town doesn't
     * freeze while the graphics card compiles. */
    var warmed = false;
    function warmUp(t) {
      var city = places.cities()[0];
      if (!city || !renderer.compileAsync) return;
      var saved = { lat: cam.lat, lon: cam.lon, span: cam.span, heading: cam.heading, W: W, H: H };
      cam.lat = city.lat; cam.lon = city.lon; cam.span = 600;
      W = H = 160; // a small view builds only a few blocks: enough to meet every kind of shader
      applyCamera();
      try {
        town.update(view, camera, t - 1, 0);
        renderer.compileAsync(earth.scene, camera).catch(function () {});
      } finally {
        cam.lat = saved.lat; cam.lon = saved.lon; cam.span = saved.span; cam.heading = saved.heading;
        W = saved.W; H = saved.H;
        applyCamera();
        town.update(view, camera, t, 0);
      }
    }

    /* ------------------------------------------------------------ persistence */
    var store = places.loadStore(ctx.store.get('book_v1', null));
    ctx.store.set('book_v1', store);
    ctx.store.remove('granted_v2');
    var preview = false;
    function save() { ctx.store.set('book_v1', store); }

    /* ------------------------------------------------------------ handwriting font */
    var fontFace = null;
    try {
      if (window.NOEL_FONTS && NOEL_FONTS.caveat && window.FontFace && document.fonts) {
        fontFace = new FontFace('WG Caveat', 'url(' + NOEL_FONTS.caveat + ')', { weight: '500' });
        document.fonts.add(fontFace);
        fontFace.load().catch(function () {});
      }
    } catch (e) { fontFace = null; }
    ctx.cleanup(function () { if (fontFace) { try { document.fonts.delete(fontFace); } catch (e) {} } });

    /* ------------------------------------------------------------ land (built off the main thread) */
    var isAlive = true;
    function alive() { return isAlive; }
    ctx.cleanup(function () { isAlive = false; });
    // landShown: continents are drawn (a quick preview may come first); geo.land.ready: kids can be placed
    var landShown = geo.land.ready ? 1 : 0, landFade = landShown;
    if (geo.land.ready) earth.setLand(geo.land);
    else {
      var job = geo.land.buildAsync(function (preview) {
        if (!alive()) return;
        earth.setLand(preview);
        landShown = 1;
      });
      // closing the App lets the shared build finish (it is cached for the next open); only our callbacks stop
      job.promise.then(function (land) {
        if (!alive()) return;
        earth.setLand(land);
        landShown = 1;
      }, function () { /* the globe stays ocean-only; nothing else to do */ });
    }

    /* ------------------------------------------------------------ camera state */
    // heading: which way the camera faces on the ground (radians, counter-clockwise from north), so a doorstep
    // view can look straight at a house's front door. Zoomed out it eases back to north-up.
    var cam = { lat: 24, lon: 18, span: reduced ? SPAN_START : SPAN_START * 1.35, heading: 0 };
    var zoomLog = Math.log(SPAN_START);   // wheel target (log span)
    var zoomAnchor = null;                // { lat, lon } kept under the cursor while zooming
    var flight = null;
    var drag = null, inertia = { e: 0, n: 0 };
    var viewShift = 0, viewShiftTarget = 0; // projection shift (px) so the house sits left of the card
    var introT = reduced ? 1 : 0;

    function pitchFor(span) {
      var l = Math.log(span) / Math.LN10;
      if (l >= PITCH_KEYS[0][0]) return PITCH_KEYS[0][1];
      for (var i = 0; i < PITCH_KEYS.length - 1; i++) {
        var a = PITCH_KEYS[i], b = PITCH_KEYS[i + 1];
        if (l <= a[0] && l >= b[0]) return a[1] + (b[1] - a[1]) * (a[0] - l) / (a[0] - b[0]);
      }
      return PITCH_KEYS[PITCH_KEYS.length - 1][1];
    }

    function clampSpan(s) { return Math.max(SPAN_MIN, Math.min(SPAN_MAX, s)); }

    var view = {
      lat: 0, lon: 0, span: 1, pitch: 0, w: 1, h: 1, dpr: 1, mpp: 1, landReady: 0, reducedMotion: reduced,
      cam: new THREE.Vector3(), target: new THREE.Vector3(), dist: 1, alt: 1, stage: 0, t: 0,
      rays: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    };
    var NDC_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]], cornerTmp = new THREE.Vector3();

    var T = { x: 0, y: 0, z: 0 };
    function applyCamera() {
      var span = cam.span, aspect = W / H;
      var pitch = pitchFor(span) * D2R;
      var tanV = Math.tan(VFOV * D2R / 2), tanMin = aspect >= 1 ? tanV : tanV * aspect;
      var d = span / (2 * tanMin);
      geo.ecef(cam.lat, cam.lon, T);
      var f = geo.enu(cam.lat, cam.lon), sp = Math.sin(pitch), cp = Math.cos(pitch);
      var ch = Math.cos(cam.heading), sh = Math.sin(cam.heading);
      var fn = { x: f.n.x * ch - f.e.x * sh, y: f.n.y * ch - f.e.y * sh, z: f.n.z * ch - f.e.z * sh }; // the way we face
      // at the doorstep, look at the middle of the door rather than the mat
      var lift = 1.15 * (1 - geo.smoothstep(5.5, 16, span));
      T.x += f.u.x * lift; T.y += f.u.y * lift; T.z += f.u.z * lift;
      var cx = T.x + d * (f.u.x * cp - fn.x * sp), cy = T.y + d * (f.u.y * cp - fn.y * sp), cz = T.z + d * (f.u.z * cp - fn.z * sp);
      camera.position.set(cx, cy, cz);
      camera.up.set(fn.x * cp + f.u.x * sp, fn.y * cp + f.u.y * sp, fn.z * cp + f.u.z * sp);
      camera.lookAt(T.x, T.y, T.z);
      var r = Math.sqrt(cx * cx + cy * cy + cz * cz), alt = Math.max(0.5, r - geo.R);
      var horizon = Math.sqrt(alt * (2 * geo.R + alt));
      camera.near = Math.max(0.25, Math.min(alt * 0.3, d * 0.4));
      camera.far = horizon * 1.35 + (span > 30e3 ? geo.R * 1.15 : 0) + d;
      camera.aspect = aspect;
      camera.fov = VFOV;
      if (Math.abs(viewShift) > 0.5) camera.setViewOffset(W, H, viewShift, 0, W, H);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      for (var ci = 0; ci < 4; ci++) {
        cornerTmp.set(NDC_CORNERS[ci][0], NDC_CORNERS[ci][1], 0.5).unproject(camera);
        view.rays[ci].copy(cornerTmp).sub(camera.position).normalize();
      }

      view.lat = cam.lat; view.lon = cam.lon; view.span = span; view.pitch = pitch;
      view.w = W; view.h = H; view.dpr = dpr; view.mpp = span / Math.min(W, H);
      view.cam.set(cx, cy, cz); view.target.set(T.x, T.y, T.z); view.dist = d; view.alt = alt;
      view.landReady = landFade; view.landFine = geo.land.ready ? 1 : 0;
      var st = 0;
      for (var i = 0; i < STAGES.length; i++) if (span <= STAGES[i].top && span > STAGES[i].bottom) st = i;
      if (span <= SPAN_MIN) st = STAGES.length - 1;
      view.stage = st;
    }

    /* ------------------------------------------------------------ geo helpers */
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function groundAt(clientX, clientY) {
      var rect = glCanvas.getBoundingClientRect();
      if (!rect.width) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      var o = ray.ray.origin, dv = ray.ray.direction;
      var b = o.x * dv.x + o.y * dv.y + o.z * dv.z;
      var c = o.x * o.x + o.y * o.y + o.z * o.z - geo.R * geo.R;
      var disc = b * b - c;
      if (disc < 0) return null;
      var tt = -b - Math.sqrt(disc);
      if (tt < 0) return null;
      return geo.latLonOf(o.x + dv.x * tt, o.y + dv.y * tt, o.z + dv.z * tt);
    }

    function bearingDist(lat1, lon1, lat2, lon2) {
      var p1 = lat1 * D2R, p2 = lat2 * D2R, dl = geo.wrapLon(lon2 - lon1) * D2R;
      var y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
      return { brg: Math.atan2(y, x), dist: geo.greatCircleKm(lat1, lon1, lat2, lon2) * 1000 };
    }

    function destination(lat, lon, brg, distM) {
      var dr = distM / geo.R, p1 = lat * D2R, l1 = lon * D2R;
      var p2 = Math.asin(Math.sin(p1) * Math.cos(dr) + Math.cos(p1) * Math.sin(dr) * Math.cos(brg));
      var l2 = l1 + Math.atan2(Math.sin(brg) * Math.sin(dr) * Math.cos(p1), Math.cos(dr) - Math.sin(p1) * Math.sin(p2));
      return { lat: p2 / D2R, lon: geo.wrapLon(l2 / D2R) };
    }

    function clampLat(lat) { return Math.max(-84, Math.min(89.985, lat)); } // the North Pole village is reachable

    /* Pan by metres to the screen's right and up (turned by the camera heading into east/north). */
    function panBy(right, up) {
      var ch = Math.cos(cam.heading), sh = Math.sin(cam.heading);
      var east = right * ch - up * sh, north = right * sh + up * ch;
      var ll = geo.offsetLatLon(cam.lat, cam.lon, east, north);
      // never slide over the top of the pole: the view would flip round
      if (cam.lat > 80 && Math.abs(geo.wrapLon(ll.lon - cam.lon)) > 90) ll = geo.offsetLatLon(cam.lat, cam.lon, east, Math.min(0, north));
      cam.lat = clampLat(ll.lat); cam.lon = geo.wrapLon(ll.lon);
    }

    /* ------------------------------------------------------------ flights */
    function cancelFlight() {
      if (!flight) return;
      var done = flight.onCancel; flight = null;
      if (done) done();
    }

    /* Fly with a zoom-out bump so long trips stay readable (pan happens while zoomed out). */
    function flyTo(lat, lon, span, opts) {
      opts = opts || {};
      cancelFlight();
      inertia.e = inertia.n = 0;
      var from = { lat: cam.lat, lon: cam.lon, span: cam.span, heading: cam.heading };
      span = clampSpan(span);
      var heading = opts.heading !== undefined ? opts.heading : (span > 3000 ? 0 : cam.heading);
      var dh = Math.atan2(Math.sin(heading - from.heading), Math.cos(heading - from.heading)); // the short way round
      var bd = bearingDist(from.lat, from.lon, lat, lon);
      var la = Math.log(from.span), lb = Math.log(span);
      var peak = Math.max(from.span, span, bd.dist * 1.6);
      var lp = Math.log(Math.min(SPAN_MAX, peak));
      var octaves = (Math.abs(lp - la) + Math.abs(lp - lb)) / Math.LN2;
      var dur = opts.duration || Math.max(0.9, Math.min(4.6, 0.75 + Math.pow(octaves, 0.82) * 0.34));
      if (reduced) dur = Math.min(dur, 0.9);
      // cumulative pan weighting: move fastest where we are zoomed out
      var N = 64, cum = [0], P1 = 2 * lp - (la + lb) / 2;
      for (var i = 1; i <= N; i++) {
        var u = (i - 0.5) / N, ls = (1 - u) * (1 - u) * la + 2 * (1 - u) * u * P1 + u * u * lb;
        cum.push(cum[i - 1] + Math.exp(ls));
      }
      for (var j = 0; j <= N; j++) cum[j] /= cum[N];
      flight = {
        from: from, to: { lat: lat, lon: lon, span: span, heading: from.heading + dh }, dh: dh, bd: bd, la: la, lb: lb, P1: P1, cum: cum, N: N,
        start: performance.now(), dur: dur, onDone: opts.onDone || null, onCancel: opts.onCancel || null
      };
      zoomLog = lb; zoomAnchor = null;
    }

    function stepFlight() {
      var f = flight;
      var x = Math.min(1, (performance.now() - f.start) / 1000 / f.dur);
      var u = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      var ls = (1 - u) * (1 - u) * f.la + 2 * (1 - u) * u * f.P1 + u * u * f.lb;
      var k = u * f.N, i0 = Math.floor(k), fr = k - i0;
      var s = i0 >= f.N ? 1 : f.cum[i0] + (f.cum[i0 + 1] - f.cum[i0]) * fr;
      var p = f.bd.dist > 0.01 ? destination(f.from.lat, f.from.lon, f.bd.brg, f.bd.dist * s) : f.to;
      cam.lat = p.lat; cam.lon = p.lon; cam.span = Math.exp(ls);
      cam.heading = f.from.heading + f.dh * u;
      zoomLog = ls;
      if (x >= 1) {
        cam.lat = f.to.lat; cam.lon = f.to.lon; cam.span = f.to.span; cam.heading = Math.atan2(Math.sin(f.to.heading), Math.cos(f.to.heading)); zoomLog = Math.log(f.to.span);
        var done = f.onDone; flight = null;
        if (done) done();
      }
    }

    /* ------------------------------------------------------------ input */
    function onFirstMove() { root.classList.add('has-moved'); }

    ctx.on(stageEl, 'pointerdown', function (e) {
      if (sending) { skipSend(); return; }
      if (e.button !== 0) return;
      cancelFlight();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, t: performance.now(), ve: 0, vn: 0 };
      inertia.e = inertia.n = 0;
      zoomAnchor = null;
      try { stageEl.setPointerCapture(e.pointerId); } catch (err) {}
      stageEl.classList.add('is-grabbing');
    });

    ctx.on(stageEl, 'pointermove', function (e) {
      var rect = stageEl.getBoundingClientRect();
      var px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (drag && e.pointerId === drag.id) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.x = e.clientX; drag.y = e.clientY;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        if (drag.moved > 4) {
          var mpp = cam.span / Math.min(W, H), pc = Math.cos(pitchFor(cam.span) * D2R);
          var east = -dx * mpp, north = dy * mpp / Math.max(0.35, pc);
          panBy(east, north);
          var now = performance.now(), dtm = Math.max(1, now - drag.t) / 1000;
          drag.ve = drag.ve * 0.6 + (east / dtm) * 0.4; drag.vn = drag.vn * 0.6 + (north / dtm) * 0.4;
          drag.t = now;
          setHover(null);
          onFirstMove();
        }
        return;
      }
      hoverAt(px, py);
    });

    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      stageEl.classList.remove('is-grabbing');
      if (d.moved <= 4) {
        var rect = stageEl.getBoundingClientRect();
        clickAt(d.x0 - rect.left, d.y0 - rect.top);
      } else if (!reduced && performance.now() - d.t < 90) {
        inertia.e = d.ve; inertia.n = d.vn;
      }
    }
    ctx.on(stageEl, 'pointerup', endDrag);
    ctx.on(stageEl, 'pointercancel', endDrag);
    ctx.on(stageEl, 'pointerleave', function () { if (!drag) setHover(null); });

    ctx.on(stageEl, 'wheel', function (e) {
      e.preventDefault();
      if (sending) { skipSend(); return; }
      cancelFlight();
      inertia.e = inertia.n = 0;
      var dy = e.deltaY * (e.deltaMode === 1 ? 18 : (e.deltaMode === 2 ? 400 : 1));
      if (e.ctrlKey) dy *= 2.2;
      dy = Math.max(-240, Math.min(240, dy));
      zoomLog = Math.max(Math.log(SPAN_MIN), Math.min(Math.log(SPAN_MAX), zoomLog + dy * 0.0021));
      zoomAnchor = cam.span < 7e6 ? groundAt(e.clientX, e.clientY) : null;
      onFirstMove();
    }, { passive: false });

    ctx.on(stageEl, 'dblclick', function (e) {
      var g = groundAt(e.clientX, e.clientY);
      if (!g) return;
      flyTo(g.lat, g.lon, cam.span * 0.3, { duration: 0.9 });
    });

    /* keys belong to the globe only while it has focus (other apps may be open on the classic desk) */
    function ownsKeys() {
      var a = document.activeElement;
      return !a || a === document.body || root.contains(a) || a.contains(root);
    }

    ctx.on(window, 'keydown', function (e) {
      if (e.defaultPrevented || !ownsKeys()) return;
      if (e.key === 'Escape') {
        if (sending) { e.preventDefault(); skipSend(); return; }
        if (placesOpen) { e.preventDefault(); setPlaces(false); ribbon.focus(); return; }
        if (selected) { e.preventDefault(); closeCard(); return; }
        return;
      }
      var t = e.target, tag = (t && t.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') { zoomStep(-1); e.preventDefault(); }
      else if (e.key === '-' || e.key === '_') { zoomStep(1); e.preventDefault(); }
      else if (e.key.indexOf('Arrow') === 0) {
        var mpp = cam.span / Math.min(W, H) * 60;
        cancelFlight();
        if (e.key === 'ArrowLeft') panBy(-mpp, 0);
        if (e.key === 'ArrowRight') panBy(mpp, 0);
        if (e.key === 'ArrowUp') panBy(0, mpp);
        if (e.key === 'ArrowDown') panBy(0, -mpp);
        e.preventDefault();
      }
    });

    function zoomStep(dir) {
      cancelFlight();
      zoomAnchor = null;
      zoomLog = Math.max(Math.log(SPAN_MIN), Math.min(Math.log(SPAN_MAX), zoomLog + dir * Math.log(2.2)));
      onFirstMove();
    }
    ctx.on($('.wg-zoom-in'), 'click', function () { zoomStep(-1); });
    ctx.on($('.wg-zoom-out'), 'click', function () { zoomStep(1); });

    /* ------------------------------------------------------------ hover + click (orbs from bloom.js) */
    var hover = null, selected = null, tipEl = $('.wg-tip');

    function setHover(hit) {
      var id = hit ? hit.item.id : null;
      if ((hover && hover.item.id) === id) {
        if (hit) hover = hit;
        positionTip();
        return;
      }
      hover = hit;
      if (bloom) bloom.setHover(hit ? hit.item.id : null);
      stageEl.classList.toggle('is-pointing', !!hit);
      if (!hit) { tipEl.classList.remove('is-on'); return; }
      tipEl.textContent = tipText(hit.item);
      tipEl.classList.add('is-on');
      positionTip();
    }

    function positionTip() {
      if (!hover) return;
      tipEl.style.transform = 'translate(' + Math.round(hover.x) + 'px,' + Math.round(hover.y - hover.r - 12) + 'px) translate(-50%, -100%)';
    }

    function tipText(item) {
      if (item.workshop) return "Santa's Workshop: where the wishes go";
      if (item.leaf) return item.name + (store.stars[item.id] ? ', sent to Santa' : '') + (isKidGranted(item) ? ', Granted' : '') + ' · ' + item.place;
      if (item.depth === 0) return item.city.name + ': ' + item.count.toLocaleString('en-US') + ' wish lists';
      return item.count.toLocaleString('en-US') + ' wish lists in ' + item.city.name;
    }

    function hoverAt(px, py) {
      if (!bloom) return;
      if (guestbook && guestbook.humanOnly()) { setHover(null); return; } // the built-in letters are faded out
      setHover(bloom.hit(px, py));
    }

    function clickAt(px, py) {
      if (placesOpen) { setPlaces(false); return; }
      var hit = bloom && !(guestbook && guestbook.humanOnly()) ? bloom.hit(px, py) : null;
      if (!hit) return;
      var item = hit.item;
      if (item.workshop) { goWorkshop(); return; }
      if (item.leaf) { selectKid(item, true); return; }
      // fly in until the cluster blooms (bloom.js splits at its own pixel size)
      var ll = places.latLonOf(item);
      var target = bloom.splitSpan(item, W, H) * 0.62;
      flyTo(ll.lat, ll.lon, Math.max(target, 40), { duration: reduced ? 0.7 : undefined });
      blip(560 + Math.min(6, item.depth) * 60, 0.05);
    }

    /* Where the camera looks to see a kid's house: just in front of it, facing its front door. */
    function frontOf(kid) {
      var h = places.houseOf(kid), ll = places.houseSpot(kid, 0, -h.d * 0.15);
      return { lat: ll.lat, lon: ll.lon, heading: h.rot || 0 };
    }

    /* ------------------------------------------------------------ wish card */
    var cardEl = $('.wg-card');
    function selectKid(kid, fly) {
      selected = kid;
      if (town) town.setFocus(kid);
      if (bloom) bloom.setSelected(kid.id);
      // a visitor's wish (guestbook.js) lives in a real house but has its own letter, and is never "sent" again
      root.classList.toggle('is-guest-card', !!kid.guest);
      if (kid.guest) {
        if (guestbook) guestbook.renderCard(kid);
      } else {
        var w = places.wishFor(kid, store, { preview: preview });
        save();
        renderCard(kid, w);
        var oldMedal = $('.wg-card-medal');
        if (oldMedal) oldMedal.remove();
      }
      root.classList.add('has-card');
      cardEl.setAttribute('aria-hidden', 'false');
      updateTally();
      chime([659.25, 987.77], 0.045, 0.5);
      if (fly) {
        var ll = frontOf(kid);
        var near = geo.greatCircleKm(cam.lat, cam.lon, ll.lat, ll.lon) * 1000 < 30 && cam.span < 60;
        if (!near) flyTo(ll.lat, ll.lon, HOUSE_SPAN, { heading: ll.heading });
      }
    }

    function renderCard(kid, w) {
      $('.wg-card-place span').textContent = kid.place + ', ' + kid.country;
      $('.wg-card-first').textContent = kid.name;
      $('.wg-card-age').textContent = 'age ' + w.age;
      $('.wg-letter-open').textContent = w.opener;
      var list = $('.wg-letter-list');
      list.innerHTML = '';
      w.items.forEach(function (it) {
        var li = document.createElement('li');
        li.textContent = it.charAt(0).toUpperCase() + it.slice(1);
        list.appendChild(li);
      });
      $('.wg-letter-note').textContent = w.note ? 'P.S. ' + w.note.replace(/^P\.?S\.?\s*/i, '') : '';
      $('.wg-letter-sign').textContent = w.signoff + ' ' + kid.name;
      $('.wg-card-meta').textContent = w.kind === 'curated' ? 'Handwritten letter ' + (w.index + 1) + ' of 150' : (w.kind === 'elf' ? 'A letter from the workshop' : 'A letter from ' + (kid.placeLine || kid.place));
      syncGrant(kid);
      syncGranted(kid);
      var paper = $('.wg-card-paper');
      paper.classList.remove('is-new'); void paper.offsetWidth; paper.classList.add('is-new');
    }

    function syncGrant(kid) {
      var on = !!store.stars[kid.id];
      var b = $('.wg-grant');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('is-on', on);
      b.disabled = on; // a wish that has flown to the workshop cannot be called back
      b.querySelector('.wg-grant-icon').innerHTML = icon(on ? 'check' : 'plane');
      b.querySelector('span').textContent = on ? 'Sent to Santa' : 'Send wish to Santa';
      $('.wg-fly').hidden = on;
    }

    /* The paper airplane trip is optional (saved): off, a wish is sent on the spot. */
    var flyInput = $('.wg-fly-input');
    flyInput.checked = ctx.store.get('fly_plane', true) !== false;
    ctx.on(flyInput, 'change', function () { ctx.store.set('fly_plane', flyInput.checked); });

    function closeCard() {
      if (!selected) return;
      selected = null;
      if (town) town.setFocus(null);
      if (bloom) bloom.setSelected(null);
      root.classList.remove('has-card', 'is-guest-card');
      cardEl.setAttribute('aria-hidden', 'true');
    }

    ctx.on($('.wg-card-close'), 'click', closeCard);
    ctx.on($('.wg-grant'), 'click', function () { sendWish(); });

    /* ------------------------------------------------------------ send a wish to Santa: the paper airplane */
    /* One click: the letter folds into a paper airplane that lifts off the roof. The camera pulls back to watch
     * it arc over the globe to Santa's Workshop, the workshop glows up, and the camera flies back to the kid.
     * About five seconds; any click or Escape skips straight back. */
    var sending = null;
    var UP = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3();

    function sendWish() {
      if (!selected || selected.guest || sending || store.stars[selected.id]) return;
      var kid = selected;
      places.toggleStar(store, kid);
      save();
      syncGrant(kid);
      chime([523.25, 659.25, 783.99], 0.04, 0.6);
      var h = places.houseOf(kid), P = places.northPole();
      var from = { lat: cam.lat, lon: cam.lon, span: cam.span, heading: cam.heading };
      var D = geo.greatCircleKm(kid.lat, kid.lon, P.lat, P.lon) * 1000;
      var bd = bearingDist(kid.lat, kid.lon, P.lat, P.lon), mid = destination(kid.lat, kid.lon, bd.brg, bd.dist * 0.5);
      var house = places.worldOf(kid, 0, {});
      A.set(house.x, house.y, house.z).normalize();
      var end = bloom ? bloom.workshopAt() : places.localToWorld(P.frame, 0, 0, 20, {});
      B.set(end.x, end.y, end.z).normalize();
      sending = {
        kid: kid, from: from, D: D, roof: h.wallH + h.roofH + 1.2, phase: 'up', t0: now(), tc: 0, landed: false,
        endR: Math.sqrt(end.x * end.x + end.y * end.y + end.z * end.z), plane: { x: 0, y: 0, z: 0, trail: [], a: 1 }, alt0: 0
      };
      onFirstMove();
      if (reduced || !flyInput.checked) { landWish(); finishSend(); return; }
      sending.mid = mid;
      // first the letter folds itself into an airplane on the card, then darts down to the roof
      var Fold = window.NoelWishlistGlobe.Fold;
      if (Fold) {
        sending.phase = 'fold'; sending.plane.a = 0;
        sending.fold = Fold({ canvas: $('.wg-fold'), paper: $('.wg-card-paper'), colors: foldColors(), to: houseOnScreen, size: 24 });
        chime([392, 523.25], 0.03, 0.35);
      }
      root.classList.add('is-sending');
      if (!sending.fold) takeOff();
    }

    function takeOff() {
      var S = sending;
      if (!S) return;
      if (S.fold) { S.fold.cancel(); S.fold = null; }
      S.phase = 'up'; S.plane.a = 1;
      flyTo(S.mid.lat, S.mid.lon, Math.max(2.4e6, Math.min(16.5e6, S.D * 1.45)), {
        duration: 1.7, heading: 0,
        onDone: function () { if (sending) { sending.phase = 'cross'; sending.tc = now(); } }
      });
    }

    function foldColors() {
      var cs = getComputedStyle(root), v = function (n) { return cs.getPropertyValue(n).trim(); };
      return { paper: v('--wg-paper'), paper2: v('--wg-paper-2'), rule: v('--wg-paper-rule'), back: v('--wg-paper-2'),
        shade: v('--wg-paper-ink'), crease: v('--wg-paper-dim'), shadow: v('--wg-shadow') };
    }

    // the kid's roof on screen, where the folded airplane heads before the globe's own airplane takes over
    var HS = new THREE.Vector3();
    function houseOnScreen() {
      if (!sending) return null;
      var w = places.worldOf(sending.kid, sending.roof, {});
      HS.set(w.x, w.y, w.z).project(camera);
      var r = glCanvas.getBoundingClientRect();
      if (HS.z > 1 || Math.abs(HS.x) > 1.2 || Math.abs(HS.y) > 1.2) return { x: r.left + r.width * 0.45, y: r.top - 60 };
      return { x: r.left + (HS.x + 1) / 2 * r.width, y: r.top + (1 - HS.y) / 2 * r.height };
    }

    function now() { return performance.now() / 1000; }

    /* Where the airplane is this frame (world metres), and its sparkle trail. */
    function stepSend() {
      var S = sending, pl = S.plane, alt;
      if (S.phase === 'fold') {
        if (S.fold.step(Math.min(0.05, now() - (S.lastStep || now())))) takeOff();
        S.lastStep = now();
        if (S.phase === 'fold') return;
      }
      if (S.phase === 'up') {
        // it rises off the roof as the camera pulls back, so it stays in view
        alt = S.roof + cam.span * 0.14;
        S.alt0 = alt;
        Q.copy(A);
      } else if (S.phase === 'cross') {
        var x = Math.min(1, (now() - S.tc) / 1.8), u = x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
        var om = Math.acos(Math.max(-1, Math.min(1, A.dot(B)))), so = Math.sin(om) || 1;
        Q.copy(A).multiplyScalar(Math.sin((1 - u) * om) / so).addScaledVector(B, Math.sin(u * om) / so).normalize();
        alt = S.alt0 * (1 - u) + (S.endR - geo.R) * u + S.D * 0.1 * Math.sin(Math.PI * u);
        if (x >= 1 && !S.landed) {
          landWish();
          S.phase = 'hold'; S.th = now();
        }
      } else {
        Q.copy(B); alt = S.endR - geo.R;
        pl.a = Math.max(0, pl.a - 0.05);
        if (S.phase === 'hold' && now() - S.th > 0.55) {
          S.phase = 'back';
          var f = S.from;
          flyTo(f.lat, f.lon, f.span, { duration: 1.7, heading: f.heading, onDone: finishSend });
        }
      }
      var r = geo.R + alt;
      pl.x = Q.x * r; pl.y = Q.y * r; pl.z = Q.z * r;
      if (S.phase !== 'hold' && S.phase !== 'back') {
        pl.trail.push([pl.x, pl.y, pl.z]);
        if (pl.trail.length > 28) pl.trail.shift();
      } else if (pl.trail.length) pl.trail.shift();
    }

    /* The airplane reaches the workshop: it glows up, a chime, and the count ticks. */
    function landWish() {
      if (!sending || sending.landed) return;
      sending.landed = true;
      if (bloom) bloom.workshopPulse();
      updateTally();
      chime([783.99, 987.77, 1174.66, 1567.98], 0.05, 0.9);
      var n = Object.keys(store.stars).length;
      if (n === 5 || n === 15 || n === 40) {
        ctx.events.emit('desk:notify', { title: n + ' wishes sent to Santa', body: 'Paper airplanes are landing at the workshop.' });
      }
    }

    function finishSend() {
      if (!sending) return;
      var kid = sending.kid;
      sending = null;
      root.classList.remove('is-sending');
      if (selected && selected.id === kid.id) {
        syncGrant(kid);
        var paper = $('.wg-card-paper');
        paper.classList.remove('is-new'); void paper.offsetWidth; paper.classList.add('is-new');
      }
      if (bloom) bloom.grant(kid.id, true);
    }

    /* Any click, scroll or Escape during the trip: land it and go straight back. */
    function skipSend() {
      if (!sending) return;
      var f = sending.from;
      flight = null;
      if (sending.fold) { sending.fold.cancel(); sending.fold = null; }
      landWish();
      cam.lat = f.lat; cam.lon = f.lon; cam.span = f.span; cam.heading = f.heading; zoomLog = Math.log(f.span);
      finishSend();
    }

    ctx.on($('.wg-doorstep'), 'click', function () {
      if (!selected) return;
      var h = places.houseOf(selected);
      var ll = places.houseSpot(selected, h.doorX - h.x, -h.d / 2 - 0.6);
      flyTo(ll.lat, ll.lon, DOOR_SPAN, { duration: 1.6, heading: h.rot || 0 });
    });

    /* ------------------------------------------------------------ Granted: cities Santa Tracker delivered to */
    var granted = new Set(), grantedPoints = [];
    function readDelivered(list) {
      var next = new Set(), pts = [];
      (Array.isArray(list) ? list : []).forEach(function (d) {
        if (!d || typeof d !== 'object') return;
        var lat = +d.lat, lon = +d.lon;
        if (isFinite(lat) && isFinite(lon)) pts.push([lat, lon]);
        var c = places.cityFor(d.city, lat, lon, 80);
        if (c) next.add(c.id);
      });
      granted = next; grantedPoints = pts;
      earth.setGranted(granted);
      if (selected) syncGranted(selected);
    }
    function isKidGranted(kid) {
      if (kid.city) return granted.has(kid.city.id);
      for (var i = 0; i < grantedPoints.length; i++) {
        if (geo.greatCircleKm(kid.lat, kid.lon, grantedPoints[i][0], grantedPoints[i][1]) < 80) return true;
      }
      return false;
    }
    function syncGranted(kid) {
      var on = isKidGranted(kid);
      cardEl.classList.toggle('is-granted', on);
      $('.wg-granted').setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    readDelivered(ctx.state.get('tracker.delivered'));
    ctx.state.watch('tracker.delivered', function (now) { readDelivered(now); });

    function updateTally() {
      $('.wg-tally-granted').textContent = Object.keys(store.stars).length;
      $('.wg-tally-read').textContent = Math.min(150, places.claimCount(store));
    }
    updateTally();

    /* ------------------------------------------------------------ visit a random kid */
    function randomKid() {
      var rnd = Math.random;
      if (rnd() < 0.12) {
        var regs = places.regions(), reg = regs[Math.floor(rnd() * regs.length)], b = reg.box;
        var kids = places.ruralIn(b[0], b[1], b[2], b[3], 400);
        if (kids.length) return kids[Math.floor(rnd() * kids.length)];
      }
      var cs = places.cities(), total = 0, i;
      for (i = 0; i < cs.length; i++) total += cs[i].kids;
      var pick = rnd() * total, city = cs[0];
      for (i = 0; i < cs.length; i++) { pick -= cs[i].kids; if (pick <= 0) { city = cs[i]; break; } }
      var node = places.rootOf(city);
      for (var guard = 0; guard < 20; guard++) {
        var kids2 = places.children(node);
        if (kids2[0].leaf) return kids2[Math.floor(rnd() * kids2.length)];
        var r = rnd() * node.count;
        for (i = 0; i < kids2.length; i++) { r -= kids2[i].count; if (r <= 0) break; }
        node = kids2[Math.min(i, kids2.length - 1)];
      }
      return null;
    }

    ctx.on($('.wg-visit'), 'click', function () {
      if (!geo.land.ready) return;
      var kid = randomKid();
      if (!kid) return;
      closeCard();
      var ll = frontOf(kid);
      onFirstMove();
      blip(523.25, 0.04);
      flyTo(ll.lat, ll.lon, HOUSE_SPAN, { heading: ll.heading, onDone: function () { selectKid(kid, false); } });
    });

    /* ------------------------------------------------------------ places menu */
    var placesOpen = false, placesEl = $('.wg-places'), ribbon = $('.wg-ribbon');
    function fmtKids(n) { return n >= 1000 ? Math.round(n / 1000) + 'K' : String(n); }
    var listEl = $('.wg-places-list');
    (WORLD.PLACES.presets || []).forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'wg-place';
      b.setAttribute('role', 'menuitem');
      var sub = '';
      // read the raw data here: setting a city up needs the land, which is still being built in the worker
      if (p.kind === 'city') { var c = WORLD.PLACES.cities.filter(function (x) { return x.id === p.ref; })[0]; sub = c ? fmtKids(c.kids) + ' wish lists' : ''; }
      else if (p.kind === 'region') sub = 'Farms and countryside';
      else if (p.kind === 'workshop') sub = 'Where the wishes go';
      else sub = 'The whole Earth';
      b.innerHTML = '<span class="wg-place-name"></span><span class="wg-place-sub"></span>';
      b.querySelector('.wg-place-name').textContent = p.label;
      b.querySelector('.wg-place-sub').textContent = sub;
      ctx.on(b, 'click', function () { setPlaces(false); goPreset(p); });
      listEl.appendChild(b);
    });

    function setPlaces(open) {
      placesOpen = open;
      placesEl.hidden = !open;
      ribbon.setAttribute('aria-expanded', open ? 'true' : 'false');
      root.classList.toggle('has-places', open);
    }
    ctx.on(ribbon, 'click', function (e) { e.stopPropagation(); setPlaces(!placesOpen); });
    ctx.on($('.wg-preview'), 'change', function (e) { preview = !!e.target.checked; });

    /* Fly to Santa's village: stand on the plaza looking north at the toy factory. */
    function goWorkshop() {
      onFirstMove();
      closeCard();
      var P = places.northPole(), ll = places.localToLatLon(P.frame, 0, -6);
      blip(587.33, 0.045);
      flyTo(ll.lat, ll.lon, 150, { heading: 0 });
    }

    function goPreset(p) {
      onFirstMove();
      closeCard();
      if (p.kind === 'workshop') { goWorkshop(); return; }
      if (p.kind === 'globe') { flyTo(cam.lat > 60 ? 30 : cam.lat, cam.lon, SPAN_START); return; }
      if (!geo.land.ready) return;
      if (p.kind === 'city') {
        var c = places.city(p.ref), root0 = places.rootOf(c), ll = places.latLonOf(root0);
        flyTo(ll.lat, ll.lon, bloom ? bloom.splitSpan(root0, W, H) * 0.55 : 40e3);
        return;
      }
      var at = p.at, kids = places.ruralIn(at[0] - 0.6, at[0] + 0.6, at[1] - 0.8, at[1] + 0.8, 200), best = null, bd = Infinity;
      kids.forEach(function (k) {
        var dd = geo.greatCircleKm(at[0], at[1], k.lat, k.lon);
        if (dd < bd) { bd = dd; best = k; }
      });
      if (!best) { flyTo(at[0], at[1], 30e3); return; }
      var lh = frontOf(best);
      flyTo(lh.lat, lh.lon, 95, { heading: lh.heading });
    }

    /* ------------------------------------------------------------ altimeter */
    var thumb = $('.wg-alti-thumb'), track = $('.wg-alti-track'), readEl = $('.wg-alti-read');
    var LMIN = Math.log(SPAN_MIN), LMAX = Math.log(SPAN_MAX);
    function spanToFrac(s) { return (Math.log(s) - LMIN) / (LMAX - LMIN); }
    function fracToSpan(f) { return Math.exp(LMIN + f * (LMAX - LMIN)); }
    Array.prototype.forEach.call(root.querySelectorAll('.wg-alti-stage'), function (b) {
      var s = STAGES[+b.getAttribute('data-stage')];
      var mid = Math.sqrt(Math.max(s.bottom, SPAN_MIN) * s.top);
      b.style.top = ((1 - spanToFrac(mid)) * 100).toFixed(2) + '%';
      ctx.on(b, 'click', function () {
        onFirstMove();
        if (s.id === 'doorstep' && selected) { var ll = frontOf(selected); flyTo(ll.lat, ll.lon, HOUSE_SPAN, { heading: ll.heading }); return; }
        flyTo(cam.lat, cam.lon, s.fly, { duration: 1.4 });
      });
    });
    var altiDrag = null;
    ctx.on(thumb, 'pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      cancelFlight();
      altiDrag = { id: e.pointerId };
      try { thumb.setPointerCapture(e.pointerId); } catch (err) {}
      root.classList.add('is-sliding');
    });
    ctx.on(thumb, 'pointermove', function (e) {
      if (!altiDrag || altiDrag.id !== e.pointerId) return;
      var r = track.getBoundingClientRect();
      var f = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      zoomLog = Math.log(fracToSpan(f));
      zoomAnchor = null;
      onFirstMove();
    });
    function endAlti() { altiDrag = null; root.classList.remove('is-sliding'); }
    ctx.on(thumb, 'pointerup', endAlti);
    ctx.on(thumb, 'pointercancel', endAlti);
    ctx.on(thumb, 'keydown', function (e) {
      if (e.key === 'ArrowUp') { zoomStep(1); e.preventDefault(); }
      if (e.key === 'ArrowDown') { zoomStep(-1); e.preventDefault(); }
    }); // preventDefault here also stops the window handler from panning (it skips handled keys)

    function fmtSpan(s) {
      if (s >= 10000) return Math.round(s / 1000).toLocaleString('en-US') + ' km';
      if (s >= 1000) return (s / 1000).toFixed(1) + ' km';
      return Math.round(s) + ' m';
    }

    /* the HUD only touches the page when a value actually changes */
    var lastHud = 0, hudCache = {};
    function setIf(key, value, apply) { if (hudCache[key] !== value) { hudCache[key] = value; apply(value); } }
    var scaleBar = $('.wg-scale-bar'), scaleLabel = $('.wg-scale-label'), whereEl = $('.wg-where-name');
    function updateHud(t) {
      var f = spanToFrac(cam.span);
      setIf('top', ((1 - f) * 100).toFixed(2) + '%', function (v) { thumb.style.top = v; });
      setIf('now', String(Math.round(f * 1000)), function (v) { thumb.setAttribute('aria-valuenow', v); });
      setIf('read', fmtSpan(cam.span), function (v) { readEl.textContent = v; });
      setIf('stage', STAGES[view.stage].id, function (v) { root.setAttribute('data-stage', v); });
      if (t - lastHud < 0.2) return;
      lastHud = t;
      // scale bar: a round length about 110 px long
      var mpp = cam.span / Math.min(W, H), target = mpp * 110, p = Math.pow(10, Math.floor(Math.log(target) / Math.LN10));
      var len = target / p >= 5 ? 5 * p : (target / p >= 2 ? 2 * p : p);
      setIf('bar', Math.round(len / mpp) + 'px', function (v) { scaleBar.style.width = v; });
      setIf('label', fmtSpan(len), function (v) { scaleLabel.textContent = v; });
      setIf('where', whereName(), function (v) { whereEl.textContent = v; });
    }

    function whereName() {
      if (cam.span > 2.5e6) return 'Earth, seen from the North Pole post office';
      if (cam.lat > 88.5) return "Santa's Workshop, North Pole";
      var best = null, bd = Infinity;
      places.cities().forEach(function (c) {
        var d = geo.greatCircleKm(cam.lat, cam.lon, c.lat, c.lon);
        if (d < bd) { bd = d; best = c; }
      });
      if (best && bd < Math.max(12, cam.span / 1000 * 0.7)) return best.name + ', ' + best.country;
      var regs = places.regions();
      for (var i = 0; i < regs.length; i++) {
        var b = regs[i].box;
        if (cam.lat >= b[0] && cam.lat <= b[1] && cam.lon >= b[2] && cam.lon <= b[3]) return regs[i].name + ', ' + regs[i].country;
      }
      if (best && bd < 400 && cam.span < 400e3) return 'Near ' + best.name + ', ' + best.country;
      return Math.abs(cam.lat).toFixed(2) + '°' + (cam.lat >= 0 ? 'N' : 'S') + '  ' + Math.abs(cam.lon).toFixed(2) + '°' + (cam.lon >= 0 ? 'E' : 'W');
    }

    /* ------------------------------------------------------------ sound (shared mixer) */
    var voices = [];
    function chime(freqs, peak, dur) {
      try {
        var audio = ctx.audio, ac = audio.context;
        if (ac.state === 'suspended') ac.resume().catch(function () {});
        var now = ac.currentTime;
        freqs.forEach(function (fq, i) {
          var o = ac.createOscillator(), g = ac.createGain(), at = now + i * 0.07;
          o.type = 'sine'; o.frequency.setValueAtTime(fq, at);
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(peak, at + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
          o.connect(g); g.connect(audio.output);
          o.start(at); o.stop(at + dur + 0.05);
          voices.push(o);
          o.onended = function () { var k = voices.indexOf(o); if (k !== -1) voices.splice(k, 1); try { g.disconnect(); } catch (err) {} };
        });
      } catch (err) { /* sound is a nicety */ }
    }
    var lastBlip = 0;
    function blip(freq, peak) {
      var now = performance.now();
      if (now - lastBlip < 70) return;
      lastBlip = now;
      chime([freq, freq * 1.5], peak, 0.32);
    }
    ctx.cleanup(function () { voices.forEach(function (o) { try { o.stop(); } catch (err) {} }); voices.length = 0; });

    /* ------------------------------------------------------------ resize */
    ctx.onResize(function (size) {
      W = Math.max(1, Math.round(size.width)); H = Math.max(1, Math.round(size.height));
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      if (bloom) bloom.resize(W, H, dpr);
      root.classList.toggle('is-narrow', W < 760);
      root.classList.toggle('is-short', H < 660);
    });

    /* ------------------------------------------------------------ the foyer guestbook (guestbook.js) */
    var Guestbook = window.NoelWishlistGlobe.Guestbook;
    var guestbook = Guestbook ? Guestbook({
      root: root, ctx: ctx, places: places, geo: geo,
      flyTo: function (lat, lon, span, opts) { introT = 1; flyTo(lat, lon, span, opts); },
      selectKid: selectKid,
      closeCard: closeCard,
      frontOf: frontOf,
      span: function () { return cam.span; },
      target: function () { return cam; },
      chime: chime,
      blip: blip,
      onFirstMove: onFirstMove
    }) : null;

    /* ------------------------------------------------------------ frame loop */
    var frameTimes = [], tPrev = 0;
    function adapt(dt) {
      frameTimes.push(dt);
      if (frameTimes.length < 90) return;
      var avg = frameTimes.reduce(function (a, b) { return a + b; }, 0) / frameTimes.length;
      frameTimes.length = 0;
      if (avg > 0.024 && dpr > 1.01) {
        dpr = Math.max(1, dpr - 0.35);
        renderer.setPixelRatio(dpr);
        renderer.setSize(W, H, false);
        if (bloom) bloom.resize(W, H, dpr);
      }
    }

    ctx.frame(function (dt, tms) {
      var t = tms / 1000;
      dt = Math.min(dt, 0.05);
      adapt(dt);

      if (landShown && landFade < 1) landFade = Math.min(1, landFade + dt / (reduced ? 0.01 : 1.4));
      if (landFade >= 1) root.classList.remove('is-loading');

      // opening: settle from a little further out
      if (introT < 1) {
        introT = Math.min(1, introT + dt / 2.4);
        var e = 1 - Math.pow(1 - introT, 3);
        if (!flight && !drag && root.classList.contains('has-moved') === false) {
          cam.span = Math.exp(Math.log(SPAN_START * 1.35) + (Math.log(SPAN_START) - Math.log(SPAN_START * 1.35)) * e);
          zoomLog = Math.log(SPAN_START);
        } else introT = 1;
      }

      if (flight) stepFlight();
      if (sending) stepSend();
      else {
        // wheel / slider zoom, about the cursor's ground point
        var cur = Math.log(cam.span), k = 1 - Math.exp(-dt * (reduced ? 30 : 11));
        if (Math.abs(zoomLog - cur) > 1e-5 && introT >= 1) {
          var next = cur + (zoomLog - cur) * k, ratio = Math.exp(next - cur);
          if (zoomAnchor) {
            var bd = bearingDist(cam.lat, cam.lon, zoomAnchor.lat, zoomAnchor.lon);
            var blend = 1 - geo.smoothstep(2.5e6, 7e6, cam.span);
            var p = destination(cam.lat, cam.lon, bd.brg, bd.dist * (1 - ratio) * blend);
            cam.lat = clampLat(p.lat); cam.lon = p.lon;
          }
          cam.span = clampSpan(Math.exp(next));
        }
        // zoomed out, the camera turns back to north-up
        if (cam.heading && cam.span > 2500) {
          cam.heading *= Math.exp(-dt * 3 * geo.smoothstep(2500, 9000, cam.span));
          if (Math.abs(cam.heading) < 1e-4) cam.heading = 0;
        }
        if (inertia.e || inertia.n) {
          panBy(inertia.e * dt, inertia.n * dt);
          var decay = Math.exp(-dt / 0.32);
          inertia.e *= decay; inertia.n *= decay;
          if (Math.abs(inertia.e) + Math.abs(inertia.n) < cam.span * 0.002) inertia.e = inertia.n = 0;
        }
      }

      // the card takes the right side: shift the picture so the house sits in the free space
      viewShiftTarget = selected && !sending && W > 760 ? Math.min(220, W * 0.17) : 0;
      viewShift += (viewShiftTarget - viewShift) * (1 - Math.exp(-dt * 6));

      applyCamera();
      earth.update(view, camera, t, dt);
      if (town) town.update(view, camera, t, dt);
      if (!warmed && town && geo.land.ready && !flight) { warmed = true; warmUp(t); }

      renderer.clear();
      renderer.render(earth.skyScene, earth.skyCam);
      renderer.clearDepth();
      renderer.render(earth.scene, camera);

      if (bloom) {
        bloom.update(view, camera, t, dt, { stars: store.stars, granted: granted, plane: sending ? sending.plane : null, landReady: geo.land.ready && landFade > 0.5 });
        if (hover) {
          var again = bloom.locate(hover.item.id);
          if (again) { hover.x = again.x; hover.y = again.y; hover.r = again.r; positionTip(); }
          else setHover(null);
        }
      }
      if (guestbook) guestbook.frame(camera);
      updateHud(t);
      tPrev = t;
    });

    /* ------------------------------------------------------------ cleanup */
    ctx.cleanup(function () {
      cancelFlight();
      places.trim();
      if (bloom) bloom.dispose();
      if (town) town.dispose();
      earth.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      root.classList.remove('has-card', 'has-places', 'has-moved', 'is-loading', 'is-guest-card', 'is-human', 'is-composing', 'has-shield');
    });

    /* test hook for the scratch screenshot script (lives on this App's own root element) */
    root.__wg = {
      view: function () { return { lat: cam.lat, lon: cam.lon, span: cam.span, stage: STAGES[view.stage].id, landReady: landFade }; },
      set: function (lat, lon, span) { cancelFlight(); introT = 1; cam.lat = lat; cam.lon = lon; cam.span = clampSpan(span); zoomLog = Math.log(cam.span); zoomAnchor = null; root.classList.add('has-moved'); },
      fly: function (lat, lon, span) { introT = 1; flyTo(lat, lon, span); },
      flying: function () { return !!flight; },
      preset: function (id) { var p = (WORLD.PLACES.presets || []).filter(function (x) { return x.id === id; })[0]; if (p) goPreset(p); },
      kid: function (id) { var k = places.kidById(id); if (k) selectKid(k, true); return !!k; },
      randomKid: function () { var k = randomKid(); if (k) { introT = 1; selectKid(k, true); } return k && k.id; },
      selected: function () { return selected && selected.id; },
      send: function () { sendWish(); return !!sending; },
      sending: function () { return sending ? sending.phase : null; },
      workshop: function () { goWorkshop(); },
      hits: function () { return bloom ? bloom.debug() : null; },
      town: function () { return town ? town.debug() : null; },
      landReady: function () { return geo.land.ready; },
      delivered: function (list) { readDelivered(list); return Array.from(granted); }, // preview 'tracker.delivered' without the Tracker
      guestbook: function () { return guestbook ? guestbook.debug() : null; }
    };
    ctx.cleanup(function () { delete root.__wg; });
  }
})();
