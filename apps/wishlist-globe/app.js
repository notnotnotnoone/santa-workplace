/* apps/wishlist-globe/app.js — North Pole Wishlist Globe (classic script, offline-safe) */
(function () {
  'use strict';

  var GLOBE_RADIUS = 1.85;
  var NORTH_POLE = { lat: 89.2, lon: 0 };

  /* Coarse-to-medium world continent polygons [lon, lat] for crisp dotted-matrix land mask */
  var LAND_POLYGONS = [
    /* North America */
    [[-168,66],[-162,70],[-140,70],[-125,70],[-110,68],[-95,69],[-82,66],[-78,62],[-64,60],[-55,52],[-60,46],[-67,44],[-71,41],[-75,38],[-81,31],[-80,25],[-83,28],[-89,29],[-97,26],[-97,20],[-90,21],[-87,21],[-88,16],[-83,10],[-78,8],[-84,11],[-93,15],[-105,20],[-110,24],[-114,31],[-118,34],[-123,38],[-125,48],[-131,54],[-140,60],[-152,59],[-162,55],[-166,60]],
    /* Greenland */
    [[-52,60],[-44,60],[-36,66],[-22,71],[-18,77],[-26,82],[-42,83],[-58,80],[-70,76],[-58,70],[-53,64]],
    /* Cuba / Caribbean */
    [[-85,22],[-79,23],[-74,20],[-78,20],[-84,21]],
    /* South America */
    [[-79,9],[-75,11],[-68,11],[-61,9],[-52,5],[-48,0],[-39,-3],[-35,-6],[-35,-10],[-39,-15],[-41,-22],[-48,-26],[-53,-34],[-62,-39],[-66,-45],[-68,-54],[-73,-53],[-75,-45],[-72,-35],[-71,-20],[-77,-12],[-81,-5],[-80,2]],
    /* UK & Ireland */
    [[-10,52],[-6,55],[-5,58],[-2,58],[1,53],[1,51],[-5,50],[-8,51]],
    /* Scandinavia */
    [[5,59],[10,58],[12,56],[16,56],[19,60],[21,64],[25,66],[30,70],[25,71],[18,69],[12,65],[6,62]],
    /* Europe (mainland) */
    [[-9,37],[-9,43],[-2,43],[-4,48],[2,51],[8,54],[14,54],[20,55],[24,57],[28,60],[34,60],[40,56],[42,48],[38,45],[30,46],[28,41],[23,37],[19,40],[15,38],[12,42],[9,44],[4,43],[0,39],[-5,36]],
    /* Africa */
    [[-17,15],[-15,22],[-10,30],[-5,36],[3,37],[11,37],[11,33],[16,32],[25,32],[32,31],[36,24],[41,15],[43,12],[51,12],[49,6],[41,-2],[40,-10],[35,-18],[33,-26],[27,-33],[18,-34],[15,-26],[12,-17],[12,-6],[9,4],[3,6],[-5,5],[-11,6],[-16,11]],
    /* Madagascar */
    [[44,-25],[47,-25],[50,-15],[49,-12],[46,-16],[44,-20]],
    /* Arabia & Middle East */
    [[35,31],[39,28],[43,14],[45,13],[53,16],[59,22],[56,26],[50,28],[48,30],[42,37],[36,37]],
    /* Asia (mainland + India + SE Asia) */
    [[28,41],[38,42],[46,40],[52,45],[48,50],[40,56],[42,66],[55,69],[70,73],[90,74],[108,76],[128,72],[145,71],[165,69],[178,66],[170,60],[160,55],[155,58],[142,54],[138,45],[130,40],[126,35],[129,35],[127,38],[122,40],[118,38],[122,31],[120,24],[114,22],[108,20],[109,12],[104,10],[101,14],[103,2],[100,6],[98,16],[92,22],[87,21],[80,14],[77,8],[73,16],[69,23],[66,25],[58,25],[51,30],[46,38],[36,37]],
    /* Japan */
    [[130,31],[133,33],[136,34],[140,36],[142,40],[145,44],[141,45],[139,40],[135,36],[131,34]],
    /* Philippines */
    [[120,14],[122,18],[124,14],[126,7],[123,7],[121,11]],
    /* Borneo & Sumatra & Java */
    [[96,5],[104,-1],[106,-6],[102,-5],[98,1]],
    [[106,-6],[114,-8],[115,-7],[107,-5]],
    [[109,1],[116,6],[118,2],[116,-3],[110,-3]],
    /* New Guinea */
    [[131,-2],[141,-2],[150,-10],[145,-9],[136,-5]],
    /* Australia */
    [[114,-22],[122,-17],[130,-12],[136,-12],[137,-15],[142,-11],[146,-17],[153,-26],[151,-34],[146,-38],[139,-36],[135,-34],[129,-32],[121,-34],[115,-34],[113,-26]],
    /* Tasmania */
    [[145,-41],[148,-41],[147,-43],[145,-43]],
    /* New Zealand */
    [[173,-35],[178,-38],[175,-41],[171,-43],[167,-46],[170,-45],[174,-41],[174,-37]],
    /* Iceland */
    [[-24,64],[-18,66],[-14,65],[-18,63],[-23,64]],
    /* Antarctica rim */
    [[-180,-72],[-120,-74],[-60,-65],[-40,-73],[0,-70],[60,-68],[120,-67],[170,-72],[180,-72],[180,-86],[-180,-86]]
  ];

  /* 32 real cities across every continent */
  var CITIES = [
    { id: 'vancouver', city: 'Vancouver', country: 'Canada', region: 'na', lat: 49.28, lon: -123.12, starter: true },
    { id: 'new-york', city: 'New York', country: 'United States', region: 'na', lat: 40.71, lon: -74.01 },
    { id: 'chicago', city: 'Chicago', country: 'United States', region: 'na', lat: 41.88, lon: -87.63 },
    { id: 'toronto', city: 'Toronto', country: 'Canada', region: 'na', lat: 43.65, lon: -79.38 },
    { id: 'anchorage', city: 'Anchorage', country: 'United States', region: 'na', lat: 61.22, lon: -149.90 },
    { id: 'mexico-city', city: 'Mexico City', country: 'Mexico', region: 'latam', lat: 19.43, lon: -99.13 },
    { id: 'bogota', city: 'Bogota', country: 'Colombia', region: 'latam', lat: 4.71, lon: -74.07 },
    { id: 'lima', city: 'Lima', country: 'Peru', region: 'latam', lat: -12.05, lon: -77.04 },
    { id: 'rio', city: 'Rio de Janeiro', country: 'Brazil', region: 'latam', lat: -22.91, lon: -43.17 },
    { id: 'buenos-aires', city: 'Buenos Aires', country: 'Argentina', region: 'latam', lat: -34.60, lon: -58.38 },
    { id: 'reykjavik', city: 'Reykjavik', country: 'Iceland', region: 'eu', lat: 64.15, lon: -21.94 },
    { id: 'london', city: 'London', country: 'United Kingdom', region: 'eu', lat: 51.51, lon: -0.13, starter: true },
    { id: 'paris', city: 'Paris', country: 'France', region: 'eu', lat: 48.86, lon: 2.35 },
    { id: 'madrid', city: 'Madrid', country: 'Spain', region: 'eu', lat: 40.42, lon: -3.70 },
    { id: 'berlin', city: 'Berlin', country: 'Germany', region: 'eu', lat: 52.52, lon: 13.40 },
    { id: 'rome', city: 'Rome', country: 'Italy', region: 'eu', lat: 41.90, lon: 12.50 },
    { id: 'stockholm', city: 'Stockholm', country: 'Sweden', region: 'eu', lat: 59.33, lon: 18.07 },
    { id: 'warsaw', city: 'Warsaw', country: 'Poland', region: 'eu', lat: 52.23, lon: 21.01 },
    { id: 'cairo', city: 'Cairo', country: 'Egypt', region: 'africa', lat: 30.04, lon: 31.24, starter: true },
    { id: 'lagos', city: 'Lagos', country: 'Nigeria', region: 'africa', lat: 6.52, lon: 3.38 },
    { id: 'nairobi', city: 'Nairobi', country: 'Kenya', region: 'africa', lat: -1.29, lon: 36.82 },
    { id: 'cape-town', city: 'Cape Town', country: 'South Africa', region: 'africa', lat: -33.92, lon: 18.42 },
    { id: 'istanbul', city: 'Istanbul', country: 'Turkey', region: 'mena', lat: 41.01, lon: 28.98 },
    { id: 'dubai', city: 'Dubai', country: 'UAE', region: 'mena', lat: 25.20, lon: 55.27 },
    { id: 'mumbai', city: 'Mumbai', country: 'India', region: 'asia', lat: 19.08, lon: 72.88 },
    { id: 'delhi', city: 'New Delhi', country: 'India', region: 'asia', lat: 28.61, lon: 77.21 },
    { id: 'bangkok', city: 'Bangkok', country: 'Thailand', region: 'asia', lat: 13.76, lon: 100.50 },
    { id: 'singapore', city: 'Singapore', country: 'Singapore', region: 'asia', lat: 1.35, lon: 103.82 },
    { id: 'seoul', city: 'Seoul', country: 'South Korea', region: 'asia', lat: 37.57, lon: 126.98 },
    { id: 'tokyo', city: 'Tokyo', country: 'Japan', region: 'asia', lat: 35.68, lon: 139.65, starter: true },
    { id: 'sydney', city: 'Sydney', country: 'Australia', region: 'oceania', lat: -33.87, lon: 151.21 },
    { id: 'auckland', city: 'Auckland', country: 'New Zealand', region: 'oceania', lat: -36.85, lon: 174.76 }
  ];

  var NAMES_BY_REGION = {
    na: ['Maya', 'Liam', 'Chloe', 'Noah', 'Ava', 'Ethan', 'Zoe', 'Owen', 'Hannah', 'Lucas'],
    latam: ['Mateo', 'Sofia', 'Diego', 'Valentina', 'Camila', 'Santiago', 'Lucia', 'Emilio'],
    eu: ['Clara', 'Theo', 'Freya', 'Hugo', 'Amelie', 'Oskar', 'Elena', 'Milo', 'Astrid', 'Leo'],
    africa: ['Amara', 'Zuri', 'Kofi', 'Nadia', 'Tunde', 'Lina', 'Tariq', 'Sana'],
    mena: ['Layla', 'Omar', 'Yasmin', 'Zayd', 'Noor', 'Karim', 'Mira', 'Sami'],
    asia: ['Haruto', 'Yuki', 'Ananya', 'Min-jun', 'Sora', 'Aarav', 'Hana', 'Mei', 'Rohan', 'Ji-woo'],
    oceania: ['Isla', 'Jack', 'Ruby', 'Lachlan', 'Matilda', 'Finn', 'Poppy', 'Toby']
  };

  var WISHES = [
    'A red wooden sled fast enough to beat my older brother down the hill.',
    'A real brass telescope so I can find Polaris from my bedroom window.',
    'A set of watercolor paints and a giant sketchbook for drawing dragons.',
    'A glowing star projector that turns my ceiling into the northern lights.',
    'A beginner acoustic guitar so I can learn to play Christmas songs.',
    'A giant box of building bricks to build a working Mars rover.',
    'Warm fuzzy mittens and a pair of ice skates in blue.',
    'A cozy golden retriever puppy (or a really soft plush one if Mom says no).',
    'A science chemistry kit that makes safe rainbow volcanoes.',
    'A wooden train set with a real whistling steam engine.',
    'A pair of bright yellow roller skates with light-up wheels.',
    'A stack of mystery adventure books and a reading flashlight.',
    'A tiny tabletop drum kit so I can start a band with my friends.',
    'A snow globe with a miniature polar bear inside.',
    'A remote-control glider plane that can loop in the park.',
    'A baking set with star-shaped cookie cutters and a chef apron.',
    'A Polaroid camera to take pictures of my friends and my cat.',
    'A warm knit sweater for my dog so he stops shivering in the snow.',
    'A pocket compass and a leather adventure journal.',
    'A chess set with carved wooden pieces so Grandpa can teach me.',
    'A box of 120 colored pencils and glow-in-the-dark stickers.',
    'A mini keyboard synthesizer that makes space sounds.',
    'A bright red bicycle with a brass bell on the handlebars.',
    'A terrarium jar kit to grow tiny moss forests on my desk.'
  ];

  function pointInPoly(lon, lat, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1];
      var xj = poly[j][0], yj = poly[j][1];
      var intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isLand(lon, lat) {
    for (var i = 0; i < LAND_POLYGONS.length; i++) {
      if (pointInPoly(lon, lat, LAND_POLYGONS[i])) return true;
    }
    return false;
  }

  function latLonToVec3(lat, lon, r) {
    var phi = (90 - lat) * Math.PI / 180;
    var theta = (lon + 180) * Math.PI / 180;
    return new THREE.Vector3(
      -r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
  }

  function hashStr(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function generateWish(cityObj, salt) {
    var seed = hashStr(cityObj.id + ':' + (salt || 0));
    var names = NAMES_BY_REGION[cityObj.region] || NAMES_BY_REGION.na;
    var name = names[seed % names.length];
    var age = 5 + ((seed >>> 4) % 9);
    var wish = WISHES[(seed >>> 8) % WISHES.length];
    return { name: name, age: age, wish: wish };
  }

  function formatCoords(lat, lon) {
    var ns = lat >= 0 ? 'N' : 'S';
    var ew = lon >= 0 ? 'E' : 'W';
    return Math.abs(lat).toFixed(1) + '\u00B0' + ns + ', ' + Math.abs(lon).toFixed(1) + '\u00B0' + ew;
  }

  function ensureCaveatFont() {
    if (typeof NOEL_FONTS !== 'object' || !NOEL_FONTS || !NOEL_FONTS.caveat) return;
    if (document.fonts && document.fonts.check('500 20px Caveat')) return;
    try {
      var face = new FontFace('Caveat', 'url(' + NOEL_FONTS.caveat + ') format("woff2")', { weight: '500' });
      face.load().then(function (loaded) { document.fonts.add(loaded); }).catch(function () {});
    } catch (_) {}
  }

  function createGlowTexture(colorHex) {
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, colorHex);
    grad.addColorStop(0.35, colorHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  NOEL.registerApp({
    id: 'wishlist-globe',
    mount: function (root, ctx) {
      ensureCaveatFont();

      root.innerHTML =
        '<div class="wg-stage">' +
          '<canvas class="wg-canvas"></canvas>' +
        '</div>' +
        '<div class="wg-hud">' +
          '<div class="wg-brand">' +
            '<h1 class="wg-title">Wishlist Globe</h1>' +
            '<span class="wg-counter">' +
              '<span class="wg-counter-dot"></span>' +
              '<span class="wg-counter-text">0 / ' + CITIES.length + ' granted</span>' +
            '</span>' +
          '</div>' +
          '<div class="wg-weather-pill">North Pole sky: clear</div>' +
        '</div>' +
        '<div class="wg-tooltip" aria-hidden="true"></div>' +
        '<aside class="wg-card" aria-live="polite">' +
          '<div class="wg-card-top">' +
            '<div>' +
              '<div class="wg-card-place"></div>' +
              '<div class="wg-card-coords"></div>' +
            '</div>' +
            '<button type="button" class="wg-card-close" aria-label="Close wishlist">' +
              '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
            '</button>' +
          '</div>' +
          '<div class="wg-card-child">' +
            '<h2 class="wg-card-name"></h2>' +
            '<span class="wg-card-age"></span>' +
          '</div>' +
          '<div class="wg-card-label">Christmas wish</div>' +
          '<p class="wg-card-wish"></p>' +
          '<div class="wg-card-actions">' +
            '<button type="button" class="wg-grant-btn">' +
              '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l1.7 3.7L14 6.3l-3 2.9.8 4.1L8 11.3 4.2 13.3l.8-4.1-3-2.9 4.3-.6z"/></svg>' +
              '<span class="wg-grant-label">Grant wish</span>' +
            '</button>' +
            '<button type="button" class="wg-reroll-btn" title="Read another child\'s wish from this area">Another kid</button>' +
          '</div>' +
        '</aside>' +
        '<div class="wg-dock">' +
          '<span class="wg-hint">Drag to spin \u00B7 Click a glowing light</span>' +
          '<button type="button" class="wg-btn wg-btn--accent wg-random-btn">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M10.5 5.5L9 9l-3.5 1.5L7 7z"/></svg>' +
            '<span>Random wish</span>' +
          '</button>' +
          '<button type="button" class="wg-btn wg-btn--icon wg-zoom-in" aria-label="Zoom in">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>' +
          '</button>' +
          '<button type="button" class="wg-btn wg-btn--icon wg-zoom-out" aria-label="Zoom out">' +
            '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 8h9"/></svg>' +
          '</button>' +
        '</div>';

      var stageEl = root.querySelector('.wg-stage');
      var canvasEl = root.querySelector('.wg-canvas');
      var counterTextEl = root.querySelector('.wg-counter-text');
      var weatherPillEl = root.querySelector('.wg-weather-pill');
      var tooltipEl = root.querySelector('.wg-tooltip');
      var cardEl = root.querySelector('.wg-card');
      var cardPlaceEl = root.querySelector('.wg-card-place');
      var cardCoordsEl = root.querySelector('.wg-card-coords');
      var cardNameEl = root.querySelector('.wg-card-name');
      var cardAgeEl = root.querySelector('.wg-card-age');
      var cardWishEl = root.querySelector('.wg-card-wish');
      var cardCloseBtn = root.querySelector('.wg-card-close');
      var grantBtn = root.querySelector('.wg-grant-btn');
      var grantLabelEl = root.querySelector('.wg-grant-label');
      var rerollBtn = root.querySelector('.wg-reroll-btn');
      var randomBtn = root.querySelector('.wg-random-btn');
      var zoomInBtn = root.querySelector('.wg-zoom-in');
      var zoomOutBtn = root.querySelector('.wg-zoom-out');

      /* Read palette colours from CSS custom properties on .app-wishlist-globe */
      var colGlobeBase = ctx.token('--wg-globe-base') || '#0b1630';
      var colGlobeRim = ctx.token('--wg-globe-rim') || '#3b69c4';
      var colDotLand = ctx.token('--wg-dot-land') || '#a8c4ea';
      var colDotOcean = ctx.token('--wg-dot-ocean') || '#1b2f57';
      var colAmber = ctx.token('--wg-amber') || '#f5a623';
      var colGold = ctx.token('--wg-gold') || '#ffd97d';
      var colGoldStrong = ctx.token('--wg-gold-strong') || '#ffbe3b';
      var colPoleCore = ctx.token('--wg-pole-core') || '#ffffff';
      var colChristmas = [
        ctx.token('--wg-light-red') || '#ff5e62',
        ctx.token('--wg-light-green') || '#43e2b0',
        ctx.token('--wg-light-gold') || '#ffd966',
        ctx.token('--wg-light-blue') || '#7ac7ff',
        ctx.token('--wg-light-warm') || '#ff9f43'
      ];

      /* Persistence for granted cities & reroll counters */
      var savedGranted = ctx.store.get('granted', null);
      var grantedMap = {};
      if (Array.isArray(savedGranted)) {
        savedGranted.forEach(function (id) { grantedMap[id] = true; });
      } else {
        CITIES.forEach(function (c) { if (c.starter) grantedMap[c.id] = true; });
      }
      var rerollCounts = {};

      function countGranted() {
        var n = 0;
        for (var i = 0; i < CITIES.length; i++) {
          if (grantedMap[CITIES[i].id]) n++;
        }
        return n;
      }

      function persistGranted() {
        var list = [];
        for (var i = 0; i < CITIES.length; i++) {
          if (grantedMap[CITIES[i].id]) list.push(CITIES[i].id);
        }
        ctx.store.set('granted', list);
        counterTextEl.textContent = list.length + ' / ' + CITIES.length + ' granted';
      }

      /* Gentle synthesized audio via shared ctx.audio (never creates its own AudioContext) */
      var activeOscs = [];
      function playChime(freqs, gainPeak, duration) {
        try {
          var audio = ctx.audio;
          if (!audio || !audio.context || !audio.output) return;
          var ac = audio.context;
          if (ac.state === 'suspended') ac.resume().catch(function () {});
          var now = ac.currentTime;
          freqs.forEach(function (freq, idx) {
            var osc = ac.createOscillator();
            var g = ac.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.065);
            g.gain.setValueAtTime(0.0001, now + idx * 0.065);
            g.gain.exponentialRampToValueAtTime(gainPeak, now + idx * 0.065 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + duration);
            osc.connect(g);
            g.connect(audio.output);
            osc.start(now + idx * 0.065);
            osc.stop(now + idx * 0.065 + duration + 0.04);
            activeOscs.push(osc);
            osc.onended = function () {
              var at = activeOscs.indexOf(osc);
              if (at !== -1) activeOscs.splice(at, 1);
              try { g.disconnect(); } catch (_) {}
            };
          });
        } catch (_) {}
      }

      /* Three.js setup */
      var disposables = { geos: [], mats: [], texs: [] };
      function trackGeo(g) { disposables.geos.push(g); return g; }
      function trackMat(m) { disposables.mats.push(m); return m; }
      function trackTex(t) { disposables.texs.push(t); return t; }

      var renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      var targetZoom = 6.15;
      var currentZoom = 6.15;
      camera.position.set(0, 0.18, currentZoom);

      var globeGroup = new THREE.Group();
      scene.add(globeGroup);

      /* Initial tilt shows Europe, Africa, Americas & the North Pole Christmas lights crown clearly */
      var rotY = -1.55;
      var rotX = 0.62;
      var velY = 0;
      var velX = 0;
      var targetRotY = null;
      var targetRotX = null;
      var isDragging = false;
      var lastInteractionAt = -10;
      var autoRotateEnabled = !ctx.env.reducedMotion;
      var selectedCity = null;
      var hoveredCity = null;

      globeGroup.rotation.order = 'YXZ';
      globeGroup.rotation.y = rotY;
      globeGroup.rotation.x = rotX;

      /* Subtle starfield behind the globe */
      var starCount = 420;
      var starPos = new Float32Array(starCount * 3);
      for (var s = 0; s < starCount; s++) {
        var sr = 14 + Math.random() * 14;
        var st = Math.random() * Math.PI * 2;
        var sp = Math.acos(2 * Math.random() - 1);
        starPos[s * 3] = sr * Math.sin(sp) * Math.cos(st);
        starPos[s * 3 + 1] = sr * Math.cos(sp);
        starPos[s * 3 + 2] = sr * Math.sin(sp) * Math.sin(st);
      }
      var starGeo = trackGeo(new THREE.BufferGeometry());
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      var starMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colDotLand),
        size: 0.055,
        transparent: true,
        opacity: 0.45,
        sizeAttenuation: true
      }));
      scene.add(new THREE.Points(starGeo, starMat));

      /* Core midnight sphere */
      var coreGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS * 0.992, 64, 64));
      var coreMat = trackMat(new THREE.MeshBasicMaterial({
        color: new THREE.Color(colGlobeBase)
      }));
      globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

      /* Atmospheric Fresnel rim glow */
      var atmosGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS * 1.075, 64, 64));
      var atmosMat = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(colGlobeRim) }
        },
        vertexShader: [
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
          '  vNormal = normalize(normalMatrix * normal);',
          '  vViewDir = normalize(-mvPos.xyz);',
          '  gl_Position = projectionMatrix * mvPos;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uColor;',
          'varying vec3 vNormal;',
          'varying vec3 vViewDir;',
          'void main() {',
          '  float rim = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 3.2);',
          '  gl_FragColor = vec4(uColor, rim * 0.48);',
          '}'
        ].join('\n'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

      /* Dotted-matrix continents (Fibonacci sphere filtered by world land polygons) */
      var totalSamples = 14000;
      var goldenAngle = Math.PI * (3 - Math.sqrt(5));
      var landPoints = [];
      var oceanPoints = [];
      for (var i = 0; i < totalSamples; i++) {
        var y = 1 - (i / (totalSamples - 1)) * 2;
        var radAtY = Math.sqrt(Math.max(0, 1 - y * y));
        var theta = goldenAngle * i;
        var x = Math.cos(theta) * radAtY;
        var z = Math.sin(theta) * radAtY;
        var lat = Math.asin(y) * 180 / Math.PI;
        var lon = Math.atan2(z, -x) * 180 / Math.PI - 180;
        if (lon < -180) lon += 360;
        if (lon > 180) lon -= 360;
        var px = x * GLOBE_RADIUS * 1.002;
        var py = y * GLOBE_RADIUS * 1.002;
        var pz = z * GLOBE_RADIUS * 1.002;
        if (isLand(lon, lat)) {
          landPoints.push(px, py, pz);
        } else if (i % 5 === 0) {
          oceanPoints.push(px, py, pz);
        }
      }

      var dotTex = trackTex(createGlowTexture('#ffffff'));

      var landGeo = trackGeo(new THREE.BufferGeometry());
      landGeo.setAttribute('position', new THREE.Float32BufferAttribute(landPoints, 3));
      var landMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colDotLand),
        size: 0.036,
        map: dotTex,
        transparent: true,
        opacity: 0.88,
        alphaTest: 0.05,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Points(landGeo, landMat));

      var oceanGeo = trackGeo(new THREE.BufferGeometry());
      oceanGeo.setAttribute('position', new THREE.Float32BufferAttribute(oceanPoints, 3));
      var oceanMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colDotOcean),
        size: 0.022,
        map: dotTex,
        transparent: true,
        opacity: 0.42,
        alphaTest: 0.05,
        depthWrite: false
      }));
      globeGroup.add(new THREE.Points(oceanGeo, oceanMat));

      /* North Pole Hub + Twinkling Christmas Lights Crown */
      var northPolePos = latLonToVec3(NORTH_POLE.lat, NORTH_POLE.lon, GLOBE_RADIUS * 1.012);
      var poleCoreGeo = trackGeo(new THREE.SphereGeometry(0.052, 20, 20));
      var poleCoreMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(colPoleCore) }));
      var poleCoreMesh = new THREE.Mesh(poleCoreGeo, poleCoreMat);
      poleCoreMesh.position.copy(northPolePos);
      globeGroup.add(poleCoreMesh);

      var poleHaloMat = trackMat(new THREE.SpriteMaterial({
        map: trackTex(createGlowTexture(colGold)),
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      var poleHalo = new THREE.Sprite(poleHaloMat);
      poleHalo.position.copy(northPolePos);
      poleHalo.scale.set(0.36, 0.36, 1);
      globeGroup.add(poleHalo);

      /* Two concentric festive rings of twinkling Christmas lights encircling the North Pole */
      var christmasBulbs = [];
      var bulbGeo = trackGeo(new THREE.SphereGeometry(0.03, 12, 12));
      var ringConfigs = [
        { lat: 80.5, count: 18, rBoost: 1.022, wireOpacity: 0.42 },
        { lat: 84.8, count: 10, rBoost: 1.024, wireOpacity: 0.35 }
      ];
      ringConfigs.forEach(function (rc, ringIdx) {
        var wirePts = [];
        for (var b = 0; b <= rc.count; b++) {
          var lon = (b / rc.count) * 360 - 180;
          var pos = latLonToVec3(rc.lat, lon, GLOBE_RADIUS * rc.rBoost);
          wirePts.push(pos);
          if (b < rc.count) {
            var colorStr = colChristmas[(b + ringIdx * 2) % colChristmas.length];
            var bMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(colorStr) }));
            var bulb = new THREE.Mesh(bulbGeo, bMat);
            bulb.position.copy(pos);
            globeGroup.add(bulb);

            var haloSpriteMat = trackMat(new THREE.SpriteMaterial({
              map: trackTex(createGlowTexture(colorStr)),
              transparent: true,
              opacity: 0.75,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            }));
            var haloSprite = new THREE.Sprite(haloSpriteMat);
            haloSprite.position.copy(pos);
            haloSprite.scale.set(0.16, 0.16, 1);
            globeGroup.add(haloSprite);

            christmasBulbs.push({
              bulb: bulb,
              halo: haloSprite,
              haloMat: haloSpriteMat,
              phase: b * 0.85 + ringIdx * 1.7
            });
          }
        }
        var wireGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(wirePts));
        var wireMat = trackMat(new THREE.LineBasicMaterial({
          color: new THREE.Color(colGold),
          transparent: true,
          opacity: rc.wireOpacity
        }));
        globeGroup.add(new THREE.Line(wireGeo, wireMat));
      });

      /* City wish lights (dots + tangent ripple rings + raycast hit targets) */
      var pinHitMeshes = [];
      var cityVisuals = {};
      var pinDotGeo = trackGeo(new THREE.SphereGeometry(0.024, 14, 14));
      var hitSphereGeo = trackGeo(new THREE.SphereGeometry(0.095, 10, 10));
      var ringGeo = trackGeo(new THREE.RingGeometry(0.044, 0.054, 28));
      var hitInvisibleMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
      var amberGlowTex = trackTex(createGlowTexture(colAmber));
      var goldGlowTex = trackTex(createGlowTexture(colGold));

      CITIES.forEach(function (city, idx) {
        var pos = latLonToVec3(city.lat, city.lon, GLOBE_RADIUS * 1.012);
        var isGranted = !!grantedMap[city.id];

        var dotMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(isGranted ? colGold : colAmber)
        }));
        var dotMesh = new THREE.Mesh(pinDotGeo, dotMat);
        dotMesh.position.copy(pos);
        globeGroup.add(dotMesh);

        var glowMat = trackMat(new THREE.SpriteMaterial({
          map: isGranted ? goldGlowTex : amberGlowTex,
          transparent: true,
          opacity: isGranted ? 0.78 : 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        var glowSprite = new THREE.Sprite(glowMat);
        glowSprite.position.copy(pos);
        glowSprite.scale.set(0.16, 0.16, 1);
        globeGroup.add(glowSprite);

        var ringMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(isGranted ? colGold : colAmber),
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false
        }));
        var ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.copy(pos.clone().multiplyScalar(1.003));
        ringMesh.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ringMesh);

        var hitMesh = new THREE.Mesh(hitSphereGeo, hitInvisibleMat);
        hitMesh.position.copy(pos);
        hitMesh.userData.city = city;
        globeGroup.add(hitMesh);
        pinHitMeshes.push(hitMesh);

        cityVisuals[city.id] = {
          city: city,
          pos: pos,
          dotMesh: dotMesh,
          dotMat: dotMat,
          glowSprite: glowSprite,
          glowMat: glowMat,
          ringMesh: ringMesh,
          ringMat: ringMat,
          phase: idx * 0.53
        };
      });

      /* Golden curved arcs from granted cities to the North Pole Christmas lights */
      var activeArcs = [];
      var arcByCity = {};
      var sparkGeo = trackGeo(new THREE.SphereGeometry(0.022, 10, 10));

      function addGrantedArc(cityId, animateIn) {
        if (arcByCity[cityId]) return;
        var vis = cityVisuals[cityId];
        if (!vis) return;

        var start = vis.pos.clone();
        var end = northPolePos.clone();
        var dist = start.distanceTo(end);
        var mid = start.clone().add(end).multiplyScalar(0.5);
        var lift = GLOBE_RADIUS + Math.min(1.05, Math.max(0.32, dist * 0.34));
        mid.normalize().multiplyScalar(lift);

        var curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        var segments = 56;
        var pts = curve.getPoints(segments);
        var arcGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
        arcGeo.setDrawRange(0, animateIn ? 0 : segments + 1);

        var arcMat = trackMat(new THREE.LineBasicMaterial({
          color: new THREE.Color(colGoldStrong),
          transparent: true,
          opacity: 0.72
        }));
        var line = new THREE.Line(arcGeo, arcMat);
        globeGroup.add(line);

        var sparkMat = trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(colPoleCore)
        }));
        var spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.copy(start);
        globeGroup.add(spark);

        var record = {
          cityId: cityId,
          curve: curve,
          geo: arcGeo,
          totalVerts: segments + 1,
          drawProgress: animateIn ? 0 : 1,
          spark: spark,
          sparkT: Math.random()
        };
        activeArcs.push(record);
        arcByCity[cityId] = record;

        vis.dotMat.color.set(colGold);
        vis.glowMat.map = goldGlowTex;
        vis.glowMat.opacity = 0.85;
        vis.ringMat.color.set(colGold);
      }

      /* Spawn arcs for already-granted cities */
      CITIES.forEach(function (c) {
        if (grantedMap[c.id]) addGrantedArc(c.id, false);
      });
      persistGranted();

      /* Weather-reactive ambient snow particles around the globe */
      var snowCount = 180;
      var snowPos = new Float32Array(snowCount * 3);
      for (var k = 0; k < snowCount; k++) {
        snowPos[k * 3] = (Math.random() - 0.5) * 9;
        snowPos[k * 3 + 1] = (Math.random() - 0.5) * 6;
        snowPos[k * 3 + 2] = (Math.random() - 0.5) * 5;
      }
      var snowGeo = trackGeo(new THREE.BufferGeometry());
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
      var snowMat = trackMat(new THREE.PointsMaterial({
        color: new THREE.Color(colPoleCore),
        size: 0.04,
        map: dotTex,
        transparent: true,
        opacity: 0,
        depthWrite: false
      }));
      var snowPoints = new THREE.Points(snowGeo, snowMat);
      scene.add(snowPoints);

      var currentWeather = ctx.state.get('world.weather') || 'clear';
      function applyWeather(w) {
        currentWeather = w || 'clear';
        weatherPillEl.textContent = 'North Pole sky: ' + currentWeather;
        if (currentWeather === 'clear') {
          snowMat.opacity = 0;
        } else if (currentWeather === 'snow') {
          snowMat.opacity = 0.48;
        } else {
          snowMat.opacity = 0.82;
        }
      }
      applyWeather(currentWeather);
      ctx.state.watch('world.weather', applyWeather);

      /* Focus globe smoothly on a city */
      function focusCity(city) {
        var desiredY = -(city.lon + 90) * Math.PI / 180;
        /* Shortest angular wrap from current rotY */
        var diff = ((desiredY - rotY + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        targetRotY = rotY + diff;
        targetRotX = Math.max(-0.85, Math.min(0.95, city.lat * Math.PI / 180 * 0.72 + 0.14));
        velY = 0;
        velX = 0;
      }

      /* Render wishlist card */
      function renderCard(city) {
        var salt = rerollCounts[city.id] || 0;
        var data = generateWish(city, salt);
        var isGranted = !!grantedMap[city.id];

        cardPlaceEl.textContent = city.city + ', ' + city.country;
        cardCoordsEl.textContent = formatCoords(city.lat, city.lon);
        cardNameEl.textContent = data.name;
        cardAgeEl.textContent = 'Age ' + data.age;
        cardWishEl.textContent = '\u201C' + data.wish + '\u201D';

        if (isGranted) {
          grantBtn.classList.add('is-granted');
          grantLabelEl.textContent = 'Wish granted';
        } else {
          grantBtn.classList.remove('is-granted');
          grantLabelEl.textContent = 'Grant wish';
        }
        cardEl.classList.add('is-open');
      }

      function selectCity(city) {
        selectedCity = city;
        focusCity(city);
        renderCard(city);
        playChime([523.25, 659.25], 0.05, 0.28);
      }

      function closeCard() {
        selectedCity = null;
        cardEl.classList.remove('is-open');
        lastInteractionAt = performance.now() / 1000;
      }

      ctx.on(cardCloseBtn, 'click', closeCard);

      ctx.on(grantBtn, 'click', function () {
        if (!selectedCity || grantedMap[selectedCity.id]) return;
        grantedMap[selectedCity.id] = true;
        addGrantedArc(selectedCity.id, true);
        persistGranted();
        renderCard(selectedCity);
        playChime([523.25, 659.25, 783.99, 1046.5], 0.065, 0.55);

        var total = countGranted();
        if (total === 10 || total === 20 || total === CITIES.length) {
          ctx.events.emit('desk:notify', {
            title: total === CITIES.length ? 'Every wish granted!' : total + ' wishes granted',
            body: total === CITIES.length
              ? 'Golden arcs light up the whole globe into the North Pole.'
              : 'The North Pole lights grow brighter across the Earth.'
          });
        }
      });

      ctx.on(rerollBtn, 'click', function () {
        if (!selectedCity) return;
        rerollCounts[selectedCity.id] = (rerollCounts[selectedCity.id] || 0) + 1;
        renderCard(selectedCity);
        playChime([587.33], 0.04, 0.18);
      });

      ctx.on(randomBtn, 'click', function () {
        var ungranted = CITIES.filter(function (c) { return !grantedMap[c.id]; });
        var pool = ungranted.length ? ungranted : CITIES;
        var pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) selectCity(pick);
      });

      ctx.on(zoomInBtn, 'click', function () {
        targetZoom = Math.max(3.3, targetZoom - 0.65);
      });

      ctx.on(zoomOutBtn, 'click', function () {
        targetZoom = Math.min(7.8, targetZoom + 0.65);
      });

      /* Escape closes open wishlist card first; second Escape lets the 3D desk put the App down */
      ctx.on(window, 'keydown', function (e) {
        if (e.key === 'Escape' && selectedCity) {
          e.preventDefault();
          closeCard();
        }
      });

      /* Pointer drag + raycasting */
      var raycaster = new THREE.Raycaster();
      var pointerNDC = new THREE.Vector2();
      var downX = 0;
      var downY = 0;
      var prevX = 0;
      var prevY = 0;
      var movedDist = 0;

      function updateRaycaster(clientX, clientY) {
        var rect = canvasEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        var hits = raycaster.intersectObjects(pinHitMeshes, false);
        if (!hits.length) return null;
        /* Ignore pins on the far back side of the globe */
        var camDir = camera.position.clone().normalize();
        for (var h = 0; h < hits.length; h++) {
          var worldPos = new THREE.Vector3();
          hits[h].object.getWorldPosition(worldPos);
          if (worldPos.normalize().dot(camDir) > 0.08) {
            return hits[h].object.userData.city;
          }
        }
        return null;
      }

      ctx.on(stageEl, 'pointerdown', function (e) {
        if (e.button !== 0) return;
        isDragging = true;
        targetRotY = null;
        targetRotX = null;
        velY = 0;
        velX = 0;
        downX = prevX = e.clientX;
        downY = prevY = e.clientY;
        movedDist = 0;
        stageEl.classList.add('is-dragging');
        if (stageEl.setPointerCapture) {
          try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      ctx.on(stageEl, 'pointermove', function (e) {
        var rect = canvasEl.getBoundingClientRect();
        if (isDragging) {
          var dx = e.clientX - prevX;
          var dy = e.clientY - prevY;
          prevX = e.clientX;
          prevY = e.clientY;
          movedDist += Math.hypot(dx, dy);
          rotY += dx * 0.0055;
          rotX = Math.max(-1.25, Math.min(1.25, rotX + dy * 0.0055));
          velY = dx * 0.0032;
          velX = dy * 0.0032;
          lastInteractionAt = performance.now() / 1000;
          tooltipEl.classList.remove('is-visible');
          return;
        }

        var hitCity = updateRaycaster(e.clientX, e.clientY);
        hoveredCity = hitCity;
        if (hitCity) {
          stageEl.classList.add('is-hovering-pin');
          var statusText = grantedMap[hitCity.id] ? 'Granted' : 'Wish waiting';
          tooltipEl.innerHTML = '';
          tooltipEl.appendChild(document.createTextNode(hitCity.city + ', ' + hitCity.country));
          var badge = document.createElement('span');
          badge.className = 'wg-tooltip-status';
          badge.textContent = statusText;
          tooltipEl.appendChild(badge);
          tooltipEl.style.left = (e.clientX - rect.left) + 'px';
          tooltipEl.style.top = (e.clientY - rect.top) + 'px';
          tooltipEl.classList.add('is-visible');
        } else {
          stageEl.classList.remove('is-hovering-pin');
          tooltipEl.classList.remove('is-visible');
        }
      });

      function endDrag(e) {
        if (!isDragging) return;
        isDragging = false;
        stageEl.classList.remove('is-dragging');
        lastInteractionAt = performance.now() / 1000;
        if (movedDist < 6) {
          var clicked = updateRaycaster(e.clientX, e.clientY);
          if (clicked) {
            selectCity(clicked);
          }
        }
      }

      ctx.on(stageEl, 'pointerup', endDrag);
      ctx.on(stageEl, 'pointercancel', endDrag);

      ctx.on(stageEl, 'wheel', function (e) {
        e.preventDefault();
        targetZoom = Math.max(3.3, Math.min(7.8, targetZoom + e.deltaY * 0.0025));
      }, { passive: false });

      /* Resize handling (works full screen at any size) */
      ctx.onResize(function (size) {
        var w = Math.max(1, size.width);
        var h = Math.max(1, size.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });

      /* Main animation loop */
      ctx.frame(function (dt, t) {
        var clampedDt = Math.min(dt, 0.05);
        var nowSec = performance.now() / 1000;

        /* Smooth zoom */
        currentZoom += (targetZoom - currentZoom) * Math.min(1, clampedDt * 8);
        camera.position.z = currentZoom;

        /* Rotation: user control > focus target > gentle auto-rotation when idle */
        if (!isDragging) {
          if (targetRotY !== null && targetRotX !== null) {
            rotY += (targetRotY - rotY) * Math.min(1, clampedDt * 5.5);
            rotX += (targetRotX - rotX) * Math.min(1, clampedDt * 5.5);
            if (Math.abs(targetRotY - rotY) < 0.002 && Math.abs(targetRotX - rotX) < 0.002) {
              targetRotY = null;
              targetRotX = null;
            }
          } else {
            rotY += velY;
            rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
            velY *= Math.pow(0.08, clampedDt);
            velX *= Math.pow(0.08, clampedDt);
            if (Math.abs(velY) < 0.0001) velY = 0;
            if (Math.abs(velX) < 0.0001) velX = 0;

            /* Auto-rotate only when user is not controlling it and no wishlist card is open */
            if (autoRotateEnabled && !selectedCity && (nowSec - lastInteractionAt) > 3.2) {
              rotY += clampedDt * 0.14;
            }
          }
        }

        globeGroup.rotation.y = rotY;
        globeGroup.rotation.x = rotX;

        /* Twinkle the North Pole Christmas lights */
        for (var b = 0; b < christmasBulbs.length; b++) {
          var cb = christmasBulbs[b];
          var pulse = 0.55 + 0.45 * Math.sin(t * 3.1 + cb.phase);
          cb.haloMat.opacity = 0.35 + pulse * 0.55;
          var sc = 0.12 + pulse * 0.075;
          cb.halo.scale.set(sc, sc, 1);
        }
        var polePulse = 0.32 + 0.06 * Math.sin(t * 2.2);
        poleHalo.scale.set(polePulse, polePulse, 1);

        /* Animate city pin ripple rings & hover/selection scale */
        for (var c = 0; c < CITIES.length; c++) {
          var cid = CITIES[c].id;
          var vis = cityVisuals[cid];
          var isSel = selectedCity && selectedCity.id === cid;
          var isHov = hoveredCity && hoveredCity.id === cid;
          var dotScale = isSel ? 1.6 : (isHov ? 1.38 : 1.0);
          vis.dotMesh.scale.setScalar(dotScale);

          var ringCycle = ((t * 0.48 + vis.phase) % 1);
          var ringScale = 0.9 + ringCycle * (isSel ? 2.2 : 1.55);
          vis.ringMesh.scale.setScalar(ringScale);
          vis.ringMat.opacity = (1 - ringCycle) * (isSel ? 0.8 : 0.42);
        }

        /* Animate golden arcs drawing in & traveling light sparks */
        for (var a = 0; a < activeArcs.length; a++) {
          var arc = activeArcs[a];
          if (arc.drawProgress < 1) {
            arc.drawProgress = Math.min(1, arc.drawProgress + clampedDt * 1.35);
            arc.geo.setDrawRange(0, Math.floor(arc.drawProgress * arc.totalVerts));
            arc.spark.position.copy(arc.curve.getPoint(arc.drawProgress));
          } else {
            arc.sparkT = (arc.sparkT + clampedDt * 0.28) % 1;
            arc.spark.position.copy(arc.curve.getPoint(arc.sparkT));
          }
        }

        /* Ambient snow particles when weather is snow/blizzard */
        if (snowMat.opacity > 0) {
          var speed = currentWeather === 'blizzard' ? 1.35 : 0.45;
          var drift = currentWeather === 'blizzard' ? 0.9 : 0.15;
          var arr = snowGeo.attributes.position.array;
          for (var p = 0; p < snowCount; p++) {
            arr[p * 3] += clampedDt * drift;
            arr[p * 3 + 1] -= clampedDt * speed;
            if (arr[p * 3 + 1] < -3) arr[p * 3 + 1] = 3;
            if (arr[p * 3] > 4.5) arr[p * 3] = -4.5;
          }
          snowGeo.attributes.position.needsUpdate = true;
        }

        renderer.render(scene, camera);
      });

      /* Complete cleanup on window close / Put down */
      ctx.cleanup(function () {
        activeOscs.forEach(function (osc) {
          try { osc.stop(); } catch (_) {}
        });
        activeOscs.length = 0;
        disposables.geos.forEach(function (g) { g.dispose(); });
        disposables.mats.forEach(function (m) { m.dispose(); });
        disposables.texs.forEach(function (tx) { tx.dispose(); });
        renderer.dispose();
      });
    }
  });
})();
