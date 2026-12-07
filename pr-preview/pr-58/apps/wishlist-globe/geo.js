/* apps/wishlist-globe/geo.js: maths and land for the Wishlist Globe (classic script, offline).
 *
 * World frame: ECEF metres, y = north pole, longitude 0 at +z, 90E at +x (matches Three.js y-up).
 * Land: Natural Earth rings (data-world.js) rasterised into a 2048x1024 mask, turned into a signed distance
 * field in km (+ land, - water) with a separable distance transform, then made exact near the coast from the
 * polygon edges. The work runs in a Worker made from inline source (landJob below is self-contained), with a
 * same-thread fallback, and the result is cached on the namespace so reopening the App costs nothing.
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  var NWG = root.NoelWishlistGlobe = root.NoelWishlistGlobe || {};
  if (NWG.geo) return;

  var R = 6371000;
  var D2R = Math.PI / 180;
  var KM_PER_DEG = R * D2R / 1000; // 111.19 km

  /* ------------------------------------------------------------------ hashing + randomness */

  function hash(str) { // FNV-1a, 32 bit
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mix(a, b) { // integer mixer for (seed, index) pairs
    var h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b + 0x632be5ab) >>> 0, 0xc2b2ae35);
    h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
    return h >>> 0;
  }

  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------ small maths */

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function wrapLon(d) { return ((((d + 180) % 360) + 360) % 360) - 180; }

  function ecef(lat, lon, out) {
    var p = lat * D2R, l = lon * D2R, c = Math.cos(p);
    out = out || { x: 0, y: 0, z: 0 };
    out.x = R * c * Math.sin(l);
    out.y = R * Math.sin(p);
    out.z = R * c * Math.cos(l);
    return out;
  }

  function enu(lat, lon) {
    var p = lat * D2R, l = lon * D2R;
    var sp = Math.sin(p), cp = Math.cos(p), sl = Math.sin(l), cl = Math.cos(l);
    return {
      e: { x: cl, y: 0, z: -sl },
      n: { x: -sp * sl, y: cp, z: -sp * cl },
      u: { x: cp * sl, y: sp, z: cp * cl }
    };
  }

  function latLonOf(x, y, z) {
    var r = Math.sqrt(x * x + y * y + z * z) || 1;
    return { lat: Math.asin(clamp(y / r, -1, 1)) / D2R, lon: Math.atan2(x, z) / D2R };
  }

  function greatCircleKm(lat1, lon1, lat2, lon2) {
    var p1 = lat1 * D2R, p2 = lat2 * D2R, dp = p2 - p1, dl = wrapLon(lon2 - lon1) * D2R;
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * Math.asin(Math.min(1, Math.sqrt(a))) * R / 1000;
  }

  /* Move a lat/lon by metres east/north (tangent plane at the start point, projected back onto the sphere). */
  function offsetLatLon(lat, lon, east, north) {
    var c = ecef(lat, lon), f = enu(lat, lon);
    return latLonOf(c.x + f.e.x * east + f.n.x * north, c.y + f.e.y * east + f.n.y * north, c.z + f.e.z * east + f.n.z * north);
  }

  /* ------------------------------------------------------------------ land job (self-contained: runs in a Worker) */

  function landJob(rings, W, H, BW, BH) {
    var D2R = Math.PI / 180, KM_PER_DEG = 6371 * D2R;
    var DEG = 360 / W, SY = DEG * KM_PER_DEG, BAND_KM = Math.max(50, SY * 2.2), FAR_KM = 1500, INF = 1e20;
    var t0 = Date.now();

    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
    function smoothstep(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
    function wrapLon(d) { return ((((d + 180) % 360) + 360) % 360) - 180; }
    function rowLat(j) { return 90 - (j + 0.5) * DEG; }
    function colLon(i) { return -180 + (i + 0.5) * DEG; }

    /* edges */
    var count = 0, r, k, e, j, i, q;
    for (r = 0; r < rings.length; r++) count += rings[r].length / 2;
    var edges = new Float64Array(count * 4), nEdges = 0;
    for (r = 0; r < rings.length; r++) {
      var ring = rings[r], m = ring.length / 2;
      for (k = 0; k < m; k++) {
        var k2 = (k + 1) % m;
        edges[nEdges * 4] = ring[k * 2] / 100; edges[nEdges * 4 + 1] = ring[k * 2 + 1] / 100;
        edges[nEdges * 4 + 2] = ring[k2 * 2] / 100; edges[nEdges * 4 + 3] = ring[k2 * 2 + 1] / 100;
        nEdges++;
      }
    }

    /* edges by mask row (latitude band, padded one row each side) */
    var lists = new Array(H);
    for (j = 0; j < H; j++) lists[j] = [];
    for (e = 0; e < nEdges; e++) {
      var ya = edges[e * 4 + 1], yb = edges[e * 4 + 3];
      if (ya === yb) continue;
      var j0 = Math.max(0, Math.floor((90 - Math.max(ya, yb)) / DEG) - 1);
      var j1 = Math.min(H - 1, Math.ceil((90 - Math.min(ya, yb)) / DEG) + 1);
      for (j = j0; j <= j1; j++) lists[j].push(e);
    }

    function pointInLand(lat, lon) {
      lon = wrapLon(lon);
      var list = lists[clamp(Math.floor((90 - lat) / DEG), 0, H - 1)], inside = false;
      for (var p = 0; p < list.length; p++) {
        var o = list[p] * 4, y1 = edges[o + 1], y2 = edges[o + 3];
        if ((y1 > lat) !== (y2 > lat)) {
          if (lon < edges[o] + (lat - y1) * (edges[o + 2] - edges[o]) / (y2 - y1)) inside = !inside;
        }
      }
      return inside;
    }

    /* rasterise (even-odd scanlines through texel centres) */
    var mask = new Uint8Array(W * H), xs = [];
    for (j = 0; j < H; j++) {
      var lat = rowLat(j), list = lists[j];
      xs.length = 0;
      for (q = 0; q < list.length; q++) {
        var o = list[q] * 4, y1 = edges[o + 1], y2 = edges[o + 3];
        if ((y1 > lat) !== (y2 > lat)) xs.push(edges[o] + (lat - y1) * (edges[o + 2] - edges[o]) / (y2 - y1));
      }
      xs.sort(function (a, b) { return a - b; });
      for (var p = 0; p + 1 < xs.length; p += 2) {
        var i0 = Math.max(0, Math.ceil((xs[p] + 180) / DEG - 0.5));
        var i1 = Math.min(W - 1, Math.ceil((xs[p + 1] + 180) / DEG - 0.5) - 1);
        for (i = i0; i <= i1; i++) mask[j * W + i] = 1;
      }
    }

    /* Felzenszwalb-Huttenlocher 1D squared distance transform, sample spacing s (km) */
    function dt1d(f, n, s, d, v, z) {
      var s2 = s * s, kk = 0, qq, rr, sx;
      v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
      for (qq = 1; qq < n; qq++) {
        rr = v[kk];
        sx = ((f[qq] + s2 * qq * qq) - (f[rr] + s2 * rr * rr)) / (2 * s2 * (qq - rr));
        while (sx <= z[kk]) {
          kk--; rr = v[kk];
          sx = ((f[qq] + s2 * qq * qq) - (f[rr] + s2 * rr * rr)) / (2 * s2 * (qq - rr));
        }
        kk++; v[kk] = qq; z[kk] = sx; z[kk + 1] = Infinity;
      }
      kk = 0;
      for (qq = 0; qq < n; qq++) {
        while (z[kk + 1] < qq) kk++;
        var dq = qq - v[kk];
        d[qq] = s2 * dq * dq + f[v[kk]];
      }
    }

    /* squared km from every texel to the nearest coast texel (a texel with a neighbour of the other kind) */
    var seed = new Uint8Array(W * H);
    for (j = 0; j < H; j++) {
      for (i = 0; i < W; i++) {
        var c = mask[j * W + i];
        if ((j > 0 && mask[(j - 1) * W + i] !== c) || (j < H - 1 && mask[(j + 1) * W + i] !== c) ||
            mask[j * W + (i + W - 1) % W] !== c || mask[j * W + (i + 1) % W] !== c) seed[j * W + i] = 1;
      }
    }
    var dist = new Float32Array(W * H);
    var v = new Int32Array(3 * W + 1), z = new Float64Array(3 * W + 2);
    var col = new Float64Array(H), colD = new Float64Array(H);
    for (i = 0; i < W; i++) {
      for (j = 0; j < H; j++) col[j] = seed[j * W + i] ? 0 : INF;
      dt1d(col, H, SY, colD, v, z);
      for (j = 0; j < H; j++) dist[j * W + i] = colD[j];
    }
    var row = new Float64Array(3 * W), rowD = new Float64Array(3 * W);
    for (j = 0; j < H; j++) {
      var sxk = SY * Math.max(0.02, Math.cos(rowLat(j) * D2R));
      var pad = Math.min(W, Math.ceil(FAR_KM / sxk) + 2), n = W + 2 * pad;
      for (i = 0; i < n; i++) row[i] = dist[j * W + (((i - pad) % W) + W) % W];
      dt1d(row, n, sxk, rowD, v, z);
      for (i = 0; i < W; i++) dist[j * W + i] = rowD[i + pad];
    }
    var sdf = new Float32Array(W * H);
    for (k = 0; k < W * H; k++) {
      var dk = Math.sqrt(dist[k]) + SY * 0.5; // coast texels sit half a texel from the true line
      sdf[k] = mask[k] ? dk : -dk;
    }

    /* coastline edges (water on one side) bucketed in 1 degree cells */
    var CW = 360, CH = 180, cells = new Array(CW * CH);
    for (e = 0; e < nEdges; e++) {
      var x1 = edges[e * 4], yy1 = edges[e * 4 + 1], x2 = edges[e * 4 + 2], yy2 = edges[e * 4 + 3];
      if (Math.abs(yy1) > 89 && Math.abs(yy2) > 89) continue;
      if (Math.abs(x2 - x1) > 180) continue;
      var mx = (x1 + x2) / 2, my = (yy1 + yy2) / 2, cm = Math.max(0.05, Math.cos(my * D2R));
      var ddx = (x2 - x1) * cm, ddy = yy2 - yy1, len = Math.sqrt(ddx * ddx + ddy * ddy);
      if (len < 1e-9) continue;
      var nx = -ddy / len * 0.04 / cm, ny = ddx / len * 0.04;
      if (pointInLand(clamp(my + ny, -89.99, 89.99), mx + nx) === pointInLand(clamp(my - ny, -89.99, 89.99), mx - nx)) continue;
      var ci0 = Math.floor(Math.min(x1, x2) + 180), ci1 = Math.floor(Math.max(x1, x2) + 180);
      var cj0 = Math.max(0, Math.floor(90 - Math.max(yy1, yy2))), cj1 = Math.min(CH - 1, Math.floor(90 - Math.min(yy1, yy2)));
      for (var cj = cj0; cj <= cj1; cj++) {
        for (var ci = ci0; ci <= ci1; ci++) {
          var idx = cj * CW + ((ci % CW) + CW) % CW;
          (cells[idx] || (cells[idx] = [])).push(e);
        }
      }
    }

    function coastDistanceKm(lat, lon, maxKm) {
      var cosl = Math.max(0.02, Math.cos(lat * D2R)), kx = cosl * KM_PER_DEG, ky = KM_PER_DEG;
      var rLat = maxKm / KM_PER_DEG, rLon = Math.min(180, maxKm / kx);
      var cja = Math.max(0, Math.floor(90 - lat - rLat)), cjb = Math.min(CH - 1, Math.floor(90 - lat + rLat));
      var cia = Math.floor(lon - rLon + 180), cib = Math.floor(lon + rLon + 180);
      var best = maxKm * maxKm;
      for (var a = cja; a <= cjb; a++) {
        for (var b = cia; b <= cib; b++) {
          var l = cells[a * CW + ((b % CW) + CW) % CW];
          if (!l) continue;
          for (var t = 0; t < l.length; t++) {
            var oo = l[t] * 4;
            var la = edges[oo] - lon, lb = edges[oo + 2] - lon;
            if (la > 180) la -= 360; else if (la < -180) la += 360;
            if (lb > 180) lb -= 360; else if (lb < -180) lb += 360;
            var ax = la * kx, ay = (edges[oo + 1] - lat) * ky, dx = lb * kx - ax, dy = (edges[oo + 3] - lat) * ky - ay;
            var l2 = dx * dx + dy * dy, u = l2 > 0 ? -(ax * dx + ay * dy) / l2 : 0;
            if (u < 0) u = 0; else if (u > 1) u = 1;
            var px = ax + dx * u, py = ay + dy * u, d2 = px * px + py * py;
            if (d2 < best) best = d2;
          }
        }
      }
      return Math.sqrt(best);
    }

    for (j = 0; j < H; j++) {
      var rl = rowLat(j);
      for (i = 0; i < W; i++) {
        var id = j * W + i;
        if (Math.abs(sdf[id]) > BAND_KM) continue;
        var dd = coastDistanceKm(rl, colLon(i), BAND_KM + 2 * SY);
        sdf[id] = mask[id] ? dd : -dd;
      }
    }

    /* biome weights: r desert ochre, g red earth, b rainforest, a cold (0.5 tundra, 1 ice) */
    var NOISE = new Float32Array(256 * 256), ns = 9157;
    for (k = 0; k < NOISE.length; k++) { ns = (Math.imul(ns, 1664525) + 1013904223) >>> 0; NOISE[k] = ns / 2147483648 - 1; }
    function vnoise(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var uu = xf * xf * (3 - 2 * xf), vv = yf * yf * (3 - 2 * yf);
      var xa = xi & 255, xb = (xi + 1) & 255, ya2 = (yi & 255) << 8, yb2 = ((yi + 1) & 255) << 8;
      var p = NOISE[ya2 | xa] + (NOISE[ya2 | xb] - NOISE[ya2 | xa]) * uu;
      var s = NOISE[yb2 | xa] + (NOISE[yb2 | xb] - NOISE[yb2 | xa]) * uu;
      return p + (s - p) * vv;
    }
    var DESERTS = [[23, 8, 9, 22, 1], [24, 30, 7, 6, 0.9], [23, 47, 8, 10, 0.95], [27, 70, 3.5, 4, 0.7], [32, 57, 5, 9, 0.85],
      [42, 104, 5, 14, 0.85], [39, 83, 3.5, 7, 0.9], [46, 64, 5, 14, 0.55], [-24, 20, 6, 6, 0.6], [-23, -69.5, 6, 2.2, 0.9],
      [-44, -69, 6, 3, 0.55], [34, -113, 5, 6, 0.75], [27, -104, 5, 4, 0.55], [40, -101, 6, 4, 0.35], [17, 2, 4, 14, 0.5],
      [-28, 136, 7, 12, 0.6]];
    var REDS = [[-24, 130, 9, 15, 1], [-20, 122, 4, 6, 0.7], [20, 12, 5, 10, 0.35], [-9, -45, 6, 6, 0.3]];
    var RAIN = [[-5, -62, 10, 13, 1], [0, 20, 6, 9, 0.9], [3, 110, 8, 16, 0.85], [-4, 140, 5, 8, 0.8], [9, -78, 6, 5, 0.6], [21, 97, 6, 6, 0.5]];
    function blob(lat, lon, b) {
      var dy = (lat - b[0]) / b[2], dx = wrapLon(lon - b[1]) / b[3], d2 = dx * dx + dy * dy;
      return d2 >= 1 ? 0 : (1 - d2) * (1 - d2) * b[4];
    }
    var biome = new Uint8Array(BW * BH * 4);
    for (j = 0; j < BH; j++) {
      var bl = 90 - (j + 0.5) * 180 / BH, ab = Math.abs(bl);
      for (i = 0; i < BW; i++) {
        var bo = -180 + (i + 0.5) * 360 / BW;
        var nz = 0.5 * vnoise(bo / 9, bl / 9) + 0.25 * vnoise(bo / 4.4, bl / 4.4) + 0.125 * vnoise(bo / 2.2, bl / 2.2);
        var des = 0, red = 0, rain = 0;
        for (k = 0; k < DESERTS.length; k++) des = Math.max(des, blob(bl, bo, DESERTS[k]));
        for (k = 0; k < REDS.length; k++) red = Math.max(red, blob(bl, bo, REDS[k]));
        for (k = 0; k < RAIN.length; k++) rain = Math.max(rain, blob(bl, bo, RAIN[k]));
        des = clamp(des * (1 + 0.6 * nz) * 1.25, 0, 1);
        red = clamp(red * (1 + 0.5 * nz), 0, 1);
        rain = clamp(rain * (1 - 0.4 * nz), 0, 1);
        var cold = 0.5 * smoothstep(50, 66, ab + 6 * nz) + 0.5 * smoothstep(69, 80, ab + 5 * nz);
        if (blob(bl, bo, [73, -41, 11, 24, 1]) > 0.02) cold = Math.max(cold, 0.97); // Greenland ice sheet
        if (bl < -60) cold = 1;                                                     // Antarctica
        var w = (j * BW + i) * 4;
        biome[w] = Math.round(des * 255); biome[w + 1] = Math.round(red * 255);
        biome[w + 2] = Math.round(rain * 255); biome[w + 3] = Math.round(cold * 255);
      }
    }

    /* half floats for the GPU (R16F texture, filterable in WebGL2) */
    var f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer), half = new Uint16Array(W * H);
    for (k = 0; k < W * H; k++) {
      f32[0] = sdf[k];
      var xb = u32[0], sgn = (xb >>> 16) & 0x8000, ex = ((xb >>> 23) & 0xff) - 112, mt = xb & 0x7fffff;
      if (ex >= 31) half[k] = sgn | 0x7bff;
      else if (ex <= 0) half[k] = ex < -10 ? sgn : sgn | (((mt | 0x800000) >> (1 - ex)) + 0x1000 >> 13);
      else half[k] = sgn | ((ex << 10) + ((mt + 0x1000) >> 13));
    }

    return { sdf: sdf, half: half, biome: biome, ms: Date.now() - t0 };
  }

  /* ------------------------------------------------------------------ land (main thread) */

  var land = {
    W: 2048, H: 1024, BW: 512, BH: 256,
    ready: false,
    sdf: null,      // Float32Array W*H, km (+ land, - water)
    biome: null,    // Uint8Array BW*BH*4
    buildMs: 0,
    build: buildSync,
    buildAsync: buildAsync,
    sdfKm: sdfKm,
    isLand: isLand,
    job: landJob
  };

  function adopt(out) {
    land.sdf = out.sdf;
    land.half = out.half;
    land.biome = out.biome;
    land.buildMs = out.ms;
    land.ready = true;
    return land;
  }

  function rings() {
    var world = NWG.WORLD;
    if (!world || !world.rings) throw new Error('Wishlist Globe: data-world.js is missing');
    return world.rings;
  }

  function buildSync() {
    if (land.ready) return land;
    return adopt(landJob(rings(), land.W, land.H, land.BW, land.BH));
  }

  var pending = null;
  /* Build in a Worker from inline source; falls back to this thread. Returns { promise, cancel }.
   * The worker first sends a quick half-resolution preview (for drawing only: onPreview gets it), then the
   * full field. Placement of kids only ever uses the full field, so it never depends on timing. */
  function buildAsync(onPreview) {
    if (land.ready) return { promise: Promise.resolve(land), cancel: function () {} };
    if (pending) {
      if (onPreview) { if (land.preview) onPreview(land.preview); else pending.previews.push(onPreview); }
      return pending;
    }
    var worker = null, url = null, settled = false, cancelled = false, previews = onPreview ? [onPreview] : [];
    var promise = new Promise(function (resolve, reject) {
      function fallback() {
        if (worker) { worker.terminate(); worker = null; }
        setTimeout(function () {
          if (cancelled) return;
          try { resolve(buildSync()); } catch (err) { reject(err); }
        }, 0);
      }
      try {
        var src = 'self.onmessage=function(e){var d=e.data;var job=(' + landJob.toString() + ');' +
          'var c=job(d.rings,d.W/4,d.H/4,d.BW/2,d.BH/2);c.stage="coarse";c.W=d.W/4;c.H=d.H/4;c.BW=d.BW/2;c.BH=d.BH/2;' +
          'self.postMessage(c,[c.sdf.buffer,c.half.buffer,c.biome.buffer]);' +
          'var f=job(d.rings,d.W,d.H,d.BW,d.BH);f.stage="fine";' +
          'self.postMessage(f,[f.sdf.buffer,f.half.buffer,f.biome.buffer]);};';
        url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        worker = new Worker(url);
        worker.onmessage = function (e) {
          var d = e.data;
          if (url) { URL.revokeObjectURL(url); url = null; }
          if (d.stage === 'coarse') {
            if (cancelled) return;
            land.preview = { coarse: true, W: d.W, H: d.H, BW: d.BW, BH: d.BH, half: d.half, biome: d.biome };
            previews.splice(0).forEach(function (cb) { try { cb(land.preview); } catch (err) { /* a closed App */ } });
            return;
          }
          settled = true;
          if (worker) { worker.terminate(); worker = null; }
          if (!cancelled) resolve(adopt(d));
        };
        worker.onerror = function (e) {
          if (e && e.preventDefault) e.preventDefault();
          if (url) { URL.revokeObjectURL(url); url = null; }
          fallback();
        };
        worker.postMessage({ rings: rings(), W: land.W, H: land.H, BW: land.BW, BH: land.BH });
      } catch (err) {
        if (url) { URL.revokeObjectURL(url); url = null; }
        fallback();
      }
    });
    pending = {
      promise: promise,
      previews: previews,
      cancel: function () {
        if (settled) return;
        cancelled = true;
        if (worker) { worker.terminate(); worker = null; }
        pending = null;
      }
    };
    promise.then(function () { pending = null; land.preview = null; }, function () { pending = null; });
    return pending;
  }

  /* Bilinear signed distance in km at any lat/lon (+ land, - water). Needs the land to be built. */
  function sdfKm(lat, lon) {
    if (!land.ready) {
      // only the tests build synchronously; the App waits for the worker (a main-thread build would freeze it)
      if (!warnedSync && root.console) { warnedSync = true; console.warn('[wishlist-globe] land read before it was ready: building on the main thread'); }
      buildSync();
    }
    var W = land.W, H = land.H, DEG = 360 / W;
    var x = (wrapLon(lon) + 180) / DEG - 0.5, y = (90 - lat) / DEG - 0.5;
    var i0 = Math.floor(x), j0 = Math.floor(y), fx = x - i0, fy = y - j0;
    var j1 = clamp(j0 + 1, 0, H - 1); j0 = clamp(j0, 0, H - 1);
    var ia = ((i0 % W) + W) % W, ib = (ia + 1) % W, s = land.sdf;
    var a = s[j0 * W + ia] + (s[j0 * W + ib] - s[j0 * W + ia]) * fx;
    var b = s[j1 * W + ia] + (s[j1 * W + ib] - s[j1 * W + ia]) * fx;
    return a + (b - a) * fy;
  }

  var warnedSync = false;
  function isLand(lat, lon, marginKm) { return sdfKm(lat, lon) > (marginKm || 0); }

  /* ------------------------------------------------------------------ noise (for placement jitter) */

  var NOISE = new Float32Array(256 * 256);
  (function () { var r = rng(9157); for (var i = 0; i < NOISE.length; i++) NOISE[i] = r() * 2 - 1; })();
  function valueNoise(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var so = (seed * 131) & 255;
    var x0 = (xi + so) & 255, x1 = (x0 + 1) & 255, y0 = ((yi + so * 7) & 255) << 8, y1 = (((yi + so * 7) + 1) & 255) << 8;
    var a = NOISE[y0 | x0] + (NOISE[y0 | x1] - NOISE[y0 | x0]) * u;
    var b = NOISE[y1 | x0] + (NOISE[y1 | x1] - NOISE[y1 | x0]) * u;
    return a + (b - a) * v;
  }

  NWG.geo = {
    R: R, D2R: D2R, KM_PER_DEG: KM_PER_DEG,
    hash: hash, mix: mix, rng: rng,
    clamp: clamp, lerp: lerp, smoothstep: smoothstep, wrapLon: wrapLon,
    ecef: ecef, enu: enu, latLonOf: latLonOf, greatCircleKm: greatCircleKm, offsetLatLon: offsetLatLon,
    valueNoise: valueNoise,
    land: land
  };
})();
