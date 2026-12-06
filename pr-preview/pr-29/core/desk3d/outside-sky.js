/*
 * core/desk3d/outside-sky.js: the Outside's own 2D sky, drawn under the world (the world's aurora and landscape go
 * on top). Daniel-owned.
 * draw() paints the night gradient, 400 made-up stars (sky-locked, with a slow twinkle) and the moon, under the world;
 * drawSnow() paints a thin layer of snowflakes over the world when it is snowing. outside.js hands it the palette once
 * (setPalette), then calls both every frame.
 * Everything here is allocation-free per frame: the stars and flakes live in typed arrays made once.
 */
(function () {
  'use strict';

  var DEG = Math.PI / 180;
  var STARS = 400;
  var FLAKES = 225;        // the most flakes there are (90 x 2.5: the blizzard's count)
  var FLAKES_SNOW = 90;    // flakes in snow; a blizzard has 2.5 times as many
  var MOON_RADIUS = 1.6;   // degrees of sky
  var colours = null;      // { top, horizon, ivory, moon }: css colour strings

  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }

  /* The observatory palette, name -> [r, g, b] (outside.js reads it from the observatory's stylesheet). */
  function setPalette(C) {
    colours = { top: rgb(C.sky), horizon: rgb(C['sky-horizon']), ivory: rgb(C.ivory), moon: rgb(C.moonlight) };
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
      flakeSize[i] = hash(i * 7 + 105) > 0.8 ? 2 : 1;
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

  /* Falling snow: 1 px squares, more of them and faster as the weather worsens. */
  function drawFlakes(g, view, t, weather) {
    var dt = lastT < 0 ? 0 : Math.min(Math.max(t - lastT, 0), 0.1);
    var w = Math.max(weather.haze * 0.7, weather.storm);        // 0 clear, ~0.7 snow, 1 blizzard
    // none in clear, FLAKES_SNOW in snow (haze 1), 2.5 times that in a blizzard (storm 1)
    var count = Math.round(FLAKES_SNOW * (Math.max(weather.haze, weather.storm) + 1.5 * weather.storm));
    if (count < 1) { drawn.flakes = 0; return; }
    if (count > FLAKES) count = FLAKES;
    var speed = 0.5 + w * 1.1;
    g.fillStyle = colours.ivory;
    g.globalAlpha = 0.55 + 0.3 * w;
    for (var i = 0; i < count; i++) {
      var y = flakeY[i] + flakeSpeed[i] * speed * dt;
      var x = flakeX[i] + (flakeDrift[i] + 0.05 * weather.storm) * speed * dt;
      if (y > 1) { y -= 1; x = hash((i + 1) * 977 + ((t * 10) | 0)); }
      if (x > 1) x -= 1;
      else if (x < 0) x += 1;
      flakeX[i] = x;
      flakeY[i] = y;
      var sz = flakeSize[i];
      g.fillRect(Math.floor(x * view.w), Math.floor(y * view.h), sz, sz);
    }
    g.globalAlpha = 1;
    drawn.flakes = count;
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
    var horizonY = view.fullH / 2 + view.S * Math.tan(aim.alt * DEG) - view.cropY;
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

  /*
   * The snow, drawn after the world so it falls in front of the landscape too. Same view and weather as draw().
   */
  function drawSnow(g, view, t, weather) {
    if (!colours) return;
    drawFlakes(g, view, t, weather);
    lastT = t;
  }

  NOEL.desk3d.outsideSky = { setPalette: setPalette, draw: draw, drawSnow: drawSnow, stats: stats };
})();
