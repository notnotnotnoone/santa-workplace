/*
 * core/desk3d/outside-sky.js: the Outside's own 2D sky, drawn under the world (the world's aurora and landscape go
 * on top). Daniel-owned.
 * draw() paints the night gradient, 400 made-up stars (sky-locked, with a slow twinkle) and the moon, under the world;
 * drawWeather() paints the weather over the world: an icy veil in snow, storm cloud in a blizzard, and falling snow.
 * outside.js hands it the palette once (setPalette, which also draws the two cloud layers), then calls both every frame.
 * The stars and flakes live in typed arrays made once; per frame only a gradient or two are made.
 */
(function () {
  'use strict';

  var DEG = Math.PI / 180;
  var STARS = 400;
  var FLAKES = 225;        // the most flakes there are (90 x 2.5: the blizzard's count)
  var FLAKES_SNOW = 90;    // flakes in snow; a blizzard has 2.5 times as many
  var MOON_RADIUS = 1.6;   // degrees of sky
  var colours = null;      // { top, horizon, ivory, moon, muted, cloud, mutedClear }: css colour strings
  var clouds = null;       // two storm cloud layers, drawn once per palette (the observatory's own recipe)
  var horizonY = 0;        // where the horizon sits in the buffer this frame (draw() works it out for the weather)

  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  function rgba(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')'; }

  /*
   * A tileable layer of soft cloud blobs (the observatory app's makeClouds, smaller): `light` mixes the storm's cloud
   * colour toward the muted grey, so the upper layer catches a little light.
   */
  function makeClouds(C, seed, light) {
    var cw = 512, ch = 256;
    var c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    var cg = c.getContext('2d');
    var tone = [0, 1, 2].map(function (i) { return C.cloud[i] + (C.muted[i] - C.cloud[i]) * light; });
    for (var i = 0; i < 90; i++) {
      var x = hash(seed * 1000 + i * 4) * cw, y = hash(seed * 1000 + i * 4 + 1) * ch;
      var rad = 20 + hash(seed * 1000 + i * 4 + 2) * 75, a = 0.12 + hash(seed * 1000 + i * 4 + 3) * 0.3;
      for (var dx = -cw; dx <= cw; dx += cw) { // wrap horizontally so the layer tiles
        var gr = cg.createRadialGradient(x + dx, y, 0, x + dx, y, rad);
        gr.addColorStop(0, rgba(tone, a));
        gr.addColorStop(1, rgba(tone, 0));
        cg.fillStyle = gr;
        cg.fillRect(x + dx - rad, y - rad, rad * 2, rad * 2);
      }
    }
    return c;
  }

  /* The observatory palette, name -> [r, g, b] (outside.js reads it from the observatory's stylesheet). */
  function setPalette(C) {
    colours = {
      top: rgb(C.sky), horizon: rgb(C['sky-horizon']), ivory: rgb(C.ivory), moon: rgb(C.moonlight),
      muted: rgb(C.muted), mutedClear: rgba(C.muted, 0), cloud: rgb(C.cloud)
    };
    clouds = [makeClouds(C, 7, 0.08), makeClouds(C, 23, 0.22)];
  }

  /* A small integer hash to [0, 1): the stars are made up from a fixed seed, so they are the same every visit. */
  function hash(n) {
    n = (n ^ 61) ^ (n >>> 16);
    n = Math.imul(n + (n << 3), 0x27d4eb2d);
    n ^= n >>> 15;
    n = Math.imul(n, 0x85ebca6b);
    n ^= n >>> 13;
    return (n >>> 0) / 4294967296;
  }

  /* The stars: east-north-up directions from altitude -5 to 90 degrees (uniform over that part of the sphere). */
  var starDir = new Float32Array(STARS * 3);
  var starBright = new Float32Array(STARS); // 0.15..1, skewed toward faint
  var starSize = new Float32Array(STARS);   // px: 1 or 2
  var starPhase = new Float32Array(STARS);
  var starRate = new Float32Array(STARS);   // radians per second: slow
  (function () {
    var zMin = Math.sin(-5 * DEG);
    for (var i = 0; i < STARS; i++) {
      var z = zMin + (1 - zMin) * hash(i * 5 + 1);
      var az = hash(i * 5 + 2) * 2 * Math.PI;
      var rho = Math.sqrt(1 - z * z);
      starDir[i * 3] = rho * Math.sin(az);
      starDir[i * 3 + 1] = rho * Math.cos(az);
      starDir[i * 3 + 2] = z;
      var b = hash(i * 5 + 3);
      starBright[i] = 0.15 + 0.85 * b * b * b;
      starSize[i] = b > 0.93 ? 2 : 1;
      starPhase[i] = hash(i * 5 + 4) * 2 * Math.PI;
      starRate[i] = 0.4 + 1.2 * hash(i * 5 + 6);
    }
  })();

  /* The snowflakes: where each is across the buffer (0..1), how far down it has fallen (0..1), and its own speed. */
  var flakeX = new Float32Array(FLAKES);
  var flakeY = new Float32Array(FLAKES);
  var flakeSpeed = new Float32Array(FLAKES); // buffer heights per second at weather 1
  var flakeDrift = new Float32Array(FLAKES);
  var flakeSize = new Float32Array(FLAKES);
  (function () {
    for (var i = 0; i < FLAKES; i++) {
      flakeX[i] = hash(i * 7 + 101);
      flakeY[i] = hash(i * 7 + 102);
      flakeSpeed[i] = 0.12 + 0.2 * hash(i * 7 + 103);
      flakeDrift[i] = (hash(i * 7 + 104) - 0.5) * 0.06;
      var fs = hash(i * 7 + 105);
      flakeSize[i] = 0.8 + 1.4 * fs * fs; // mostly fine, a few large
    }
  })();

  var drawn = { stars: 0, flakes: 0 };
  var lastT = -1;

  /* The stars and flakes drawn in the last frame. */
  function stats() { return drawn; }

  function drawStars(g, view, t, vis) {
    var b = view.basis;
    var r = b.r, u = b.u, f = b.f, S = view.S;
    var cx = view.fullW / 2 - view.cropX, cy = view.fullH / 2 - view.cropY;
    var n = 0;
    g.fillStyle = colours.ivory;
    for (var i = 0; i < STARS; i++) {
      var dx = starDir[i * 3], dy = starDir[i * 3 + 1], dz = starDir[i * 3 + 2];
      var depth = dx * f[0] + dy * f[1] + dz * f[2];
      if (depth <= 1e-6) continue;
      // the same pinhole projection as outsideMath.projectDir, written out so no array is made per star
      var x = cx + S * (dx * r[0] + dy * r[1] + dz * r[2]) / depth;
      var y = cy - S * (dx * u[0] + dy * u[1] + dz * u[2]) / depth;
      var sz = starSize[i];
      if (x < -sz || y < -sz || x > view.w || y > view.h) continue;
      var a = starBright[i] * (0.72 + 0.28 * Math.sin(t * starRate[i] + starPhase[i])) * vis;
      if (a < 0.02) continue;
      g.globalAlpha = a;
      g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      n++;
    }
    g.globalAlpha = 1;
    drawn.stars = n;
  }

  /* The moon: a disc with a faint halo (stacked translucent discs, so nothing is made per frame). */
  function drawMoon(g, view, vis) {
    var dir = view.moonDir;
    var b = view.basis;
    var depth = dir[0] * b.f[0] + dir[1] * b.f[1] + dir[2] * b.f[2];
    if (depth <= 1e-6 || vis < 0.02) return;
    var x = view.fullW / 2 - view.cropX + view.S * (dir[0] * b.r[0] + dir[1] * b.r[1] + dir[2] * b.r[2]) / depth;
    var y = view.fullH / 2 - view.cropY - view.S * (dir[0] * b.u[0] + dir[1] * b.u[1] + dir[2] * b.u[2]) / depth;
    var rad = view.S * Math.tan(MOON_RADIUS * DEG);
    if (x < -rad * 4 || y < -rad * 4 || x > view.w + rad * 4 || y > view.h + rad * 4) return;
    g.fillStyle = colours.moon;
    for (var k = 3; k >= 1; k--) {
      g.globalAlpha = 0.07 * vis;
      g.beginPath();
      g.arc(x, y, rad * (1 + k * 0.9), 0, 6.2832);
      g.fill();
    }
    g.globalAlpha = vis;
    g.beginPath();
    g.arc(x, y, rad, 0, 6.2832);
    g.fill();
    g.globalAlpha = 1;
  }

  /*
   * Falling snow: soft flakes, more of them and faster as the weather worsens; in a blizzard they streak sideways
   * on the wind. Sizes scale with the buffer, so they read the same on a laptop and a projector.
   */
  function drawFlakes(g, view, t, weather) {
    var dt = lastT < 0 ? 0 : Math.min(Math.max(t - lastT, 0), 0.1);
    var amount = Math.max(weather.haze, weather.storm);         // 0 clear, 1 snow, 1 blizzard
    if (amount < 0.02) { drawn.flakes = 0; return; }            // settling back to clear: none at all (no stray flake)
    var w = Math.max(weather.haze * 0.7, weather.storm);        // 0 clear, ~0.7 snow, 1 blizzard
    // FLAKES_SNOW in snow (haze 1), 2.5 times that in a blizzard (storm 1)
    var count = Math.min(FLAKES, Math.round(FLAKES_SNOW * (amount + 1.5 * weather.storm)));
    var speed = 0.5 + w * 1.1;
    var k = Math.max(0.8, view.h / 520);                        // px per flake-size unit
    var windy = weather.storm > 0.3 ? weather.storm : 0;        // a blizzard streaks the flakes on the wind
    g.fillStyle = colours.ivory;
    for (var i = 0; i < count; i++) {
      var y = flakeY[i] + flakeSpeed[i] * speed * dt;
      var x = flakeX[i] + (flakeDrift[i] + 0.25 * weather.storm) * speed * dt;
      if (y > 1) { y -= 1; x = hash((i + 1) * 977 + ((t * 10) | 0)); }
      if (x > 1) x -= 1;
      else if (x < 0) x += 1;
      flakeX[i] = x;
      flakeY[i] = y;
      var r = flakeSize[i] * k, fast = flakeSpeed[i] / 0.32;    // fast: 0.4..1, the nearer flakes fall faster
      var len = 1 + windy * (1 + 3 * fast);                     // the near ones streak longest
      g.globalAlpha = Math.min(1, amount) * (0.3 + 0.45 * fast) * (1 - 0.35 * windy);
      g.fillRect(x * view.w - r, y * view.h - r, r * 2 * len, r * (2 - windy));
    }
    g.globalAlpha = 1;
    drawn.flakes = count;
  }

  /*
   * The weather over the landscape (the observatory app's own drawWeather): an icy veil in snow, thicker toward the
   * horizon; storm cloud over everything in a blizzard, two layers drifting on the wind; then the falling snow.
   */
  function drawWeather(g, view, t, weather) {
    if (!colours) return;
    var haze = weather.haze, storm = weather.storm;
    g.globalCompositeOperation = 'source-over';
    if (haze > 0.01) {
      g.globalAlpha = 0.08 * haze;
      g.fillStyle = colours.muted;
      g.fillRect(0, 0, view.w, view.h);
      var top = Math.max(0, horizonY - view.h * 0.9), bottom = Math.max(top + 1, horizonY + view.h * 0.15);
      var gr = g.createLinearGradient(0, top, 0, bottom);
      gr.addColorStop(0, colours.mutedClear);
      gr.addColorStop(1, colours.muted);
      g.globalAlpha = 0.3 * haze;
      g.fillStyle = gr;
      g.fillRect(0, 0, view.w, view.h);
    }
    if (storm > 0.01) {
      g.globalAlpha = 0.55 * storm;
      g.fillStyle = colours.cloud;
      g.fillRect(0, 0, view.w, view.h);
      for (var i = 0; i < clouds.length; i++) {
        var layer = clouds[i];
        var scale = Math.max(view.w / layer.width, view.h / layer.height) * (i ? 1.5 : 1.15);
        var lw = layer.width * scale, lh = layer.height * scale;
        var off = (t * (i ? 34 : 18) * view.w / 1000) % lw;
        g.globalAlpha = storm * (i ? 0.75 : 0.95);
        for (var x = -off; x < view.w; x += lw) g.drawImage(layer, x, (view.h - lh) / 2, lw, lh);
      }
    }
    g.globalAlpha = 1;
    drawFlakes(g, view, t, weather);
    lastT = t;
  }

  /*
   * Fills the whole buffer. view = { w, h, cropX, cropY, fullW, fullH, S, basis, moonDir }: the buffer is w x h pixels,
   * cut from a notional full image (fullW x fullH, focal length S) at cropX, cropY; basis = { r, u, f } is where that
   * image looks and moonDir is the moon's east-north-up direction. aim = { az, alt } is the same look as angles.
   * weather = { aurora, storm, haze }: the current (eased) weather values, each 0..1; haze and storm dim the stars and moon.
   * The gradient ends at the horizon, which sits S * tan(alt) above the full image's centre.
   */
  function draw(g, view, aim, t, weather) {
    if (!colours) return;
    horizonY = view.fullH / 2 + view.S * Math.tan(aim.alt * DEG) - view.cropY;
    var end = Math.min(view.h, Math.max(1, horizonY));
    var gr = g.createLinearGradient(0, 0, 0, end);
    gr.addColorStop(0, colours.top);
    gr.addColorStop(1, colours.horizon);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = gr;
    g.fillRect(0, 0, view.w, view.h);
    var haze = weather.haze, storm = weather.storm;
    // haze and storm hide the stars and dim the moon
    var vis = (1 - 0.5 * haze) * (1 - 0.9 * storm);
    drawStars(g, view, t, vis);
    drawMoon(g, view, (1 - 0.4 * haze) * (1 - 0.8 * storm));
  }

  NOEL.desk3d.outsideSky = { setPalette: setPalette, draw: draw, drawWeather: drawWeather, stats: stats };
})();
