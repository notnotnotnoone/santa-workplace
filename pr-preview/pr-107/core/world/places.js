/* core/world/places.js: every kid on the Wishlist Globe, generated on demand (classic script).
 *
 * A city is a treemap: the root rectangle (city-local metres, x east, y north, tangent plane at the city
 * centre) holds all its kids and splits into 2-7 children per tier (300K, 100K, 50K, 20K, 5K, 2K, 350, 50),
 * with exact counts and cuts placed by land capacity, so nobody lives in the sea. The gaps between sibling
 * rectangles are the streets. Rectangles of <= 60 kids hold the houses themselves, in east-west rows facing
 * south, then the whole city is bent rounder (see "the bend"). Countryside kids spread over all inhabited land,
 * thickest in the suburbs (see "the countryside").
 * Same ids, same places, every reload: everything is seeded from ids.
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  var NWG = root.NoelWorld = root.NoelWorld || {};
  if (NWG.places) return;
  var geo = NWG.geo;

  var TIERS = [300000, 100000, 50000, 20000, 5000, 2000, 350, 50];
  var LEAF_MAX = 60;                 // a rectangle this small holds houses
  var LOT_W = 24, ROW_D = 30;        // metres: lot width along the street, row depth incl. its street
  var STREET = 8;                    // the lane in front of each row of houses
  var GAPS = [44, 32, 26, 20, 16, 13, 11, 10, 9];
  var CURATED = 150;
  var COAST_MARGIN_KM = 0.7;         // houses stay this far from the coastline the globe draws
  var RURAL_CELL = 0.25;             // degrees

  var cities = [], cityById = {}, regions = [], regionById = {};
  var nodeCache = new Map(), kidCache = new Map(), ruralCache = new Map();

  /* ------------------------------------------------------------------ city frames */

  function frameAt(lat, lon) {
    var c = geo.ecef(lat, lon), f = geo.enu(lat, lon);
    return { lat: lat, lon: lon, c: c, e: f.e, n: f.n, u: f.u };
  }

  /* City-local metres -> world (ECEF, on the tangent plane) */
  function localToWorld(fr, x, y, h, out) {
    out = out || { x: 0, y: 0, z: 0 };
    h = h || 0;
    out.x = fr.c.x + fr.e.x * x + fr.n.x * y + fr.u.x * h;
    out.y = fr.c.y + fr.e.y * x + fr.n.y * y + fr.u.y * h;
    out.z = fr.c.z + fr.e.z * x + fr.n.z * y + fr.u.z * h;
    return out;
  }

  var tmpW = { x: 0, y: 0, z: 0 };
  function localToLatLon(fr, x, y) {
    localToWorld(fr, x, y, 0, tmpW);
    return geo.latLonOf(tmpW.x, tmpW.y, tmpW.z);
  }

  /* ------------------------------------------------------------------ the bend
   * A city is laid out as a straight treemap (layout metres), then bent into a rounder, lobed shape with gently
   * curving streets before anything is drawn (display metres). The bend is smooth, so every street stays
   * connected; the downtown keeps its grid and the outskirts curve the most. Land checks use the bent spot, so
   * nobody lives in the sea. warpPt: layout -> display; unwarpPt: display -> layout. */
  function makeWarp(c, cx, cy, half) {
    var r = geo.rng(geo.hash('bend:' + c.id)), lam = geo.clamp(half * 0.55, 320, 1500);
    var W = {
      cx: cx, cy: cy, h: half,
      a2: 0.09 + 0.05 * r(), p2: r() * 6.283, a3: 0.045 + 0.035 * r(), p3: r() * 6.283,
      k: 6.2832 / lam, A: 0.13 * lam / 6.2832, q1: r() * 6.283, q2: r() * 6.283
    };
    // sin(nθ + p) = sin(nθ)cos(p) + cos(nθ)sin(p), precomputed so warpPt needs no atan2/pow (it runs a lot)
    W.c2 = W.a2 * Math.cos(W.p2); W.s2 = W.a2 * Math.sin(W.p2); W.c3 = W.a3 * Math.cos(W.p3); W.s3 = W.a3 * Math.sin(W.p3);
    W.r0 = half * 0.08; W.r1 = half * 0.5;
    return W;
  }

  function warpPt(W, x, y, out) {
    var dx = x - W.cx, dy = y - W.cy, r2 = dx * dx + dy * dy, f = 1;
    if (r2 > W.r0 * W.r0) {
      var r = Math.sqrt(r2), ux = dx / r, uy = dy / r, ux2 = ux * ux, uy2 = uy * uy;
      var g = Math.sqrt(Math.sqrt(ux2 * ux2 + uy2 * uy2));                        // square corners -> round
      var lobes = 1 + 2 * ux * uy * W.c2 + (ux2 - uy2) * W.s2 + uy * (3 - 4 * uy2) * W.c3 + ux * (4 * ux2 - 3) * W.s3;
      var s = r >= W.r1 ? 1 : (r - W.r0) / (W.r1 - W.r0);
      s = s * s * (3 - 2 * s);                                                       // the downtown stays a grid
      f = 1 + ((1 + 0.9 * (g * 1.128 - 1)) * lobes - 1) * s;
    }
    var ox = W.A * Math.sin((x * 0.8 + y * 0.6) * W.k + W.q1);
    var oy = W.A * Math.sin((y * 0.8 - x * 0.6) * W.k * 1.13 + W.q2);
    out.x = W.cx + dx * f + ox; out.y = W.cy + dy * f + oy;
    return out;
  }

  var UW = { x: 0, y: 0 };
  function unwarpPt(W, x, y, out) {
    var lx = x, ly = y;
    for (var i = 0; i < 8; i++) { warpPt(W, lx, ly, UW); lx += x - UW.x; ly += y - UW.y; }
    out.x = lx; out.y = ly;
    return out;
  }

  var WT = { x: 0, y: 0 };
  function landAt(fr, x, y, margin) {
    if (fr.wp) { warpPt(fr.wp, x, y, WT); x = WT.x; y = WT.y; }
    var ll = localToLatLon(fr, x, y);
    return geo.land.sdfKm(ll.lat, ll.lon) > (margin === undefined ? COAST_MARGIN_KM : margin);
  }

  /* Walk uphill on the land field until the point is comfortably on land (coastal cities on a coarse map). */
  function nudgeInland(lat, lon, wantKm) {
    var d = geo.land.sdfKm(lat, lon);
    for (var step = 0; step < 80 && d < wantKm; step++) {
      var h = 0.02;
      var gx = geo.land.sdfKm(lat, lon + h) - geo.land.sdfKm(lat, lon - h);
      var gy = geo.land.sdfKm(lat + h, lon) - geo.land.sdfKm(lat - h, lon);
      var len = Math.sqrt(gx * gx + gy * gy) || 1;
      var stepDeg = 0.012;
      lat += gy / len * stepDeg;
      lon += gx / len * stepDeg / Math.max(0.2, Math.cos(lat * geo.D2R));
      d = geo.land.sdfKm(lat, lon);
    }
    return { lat: lat, lon: geo.wrapLon(lon) };
  }

  function landFraction(fr, x0, y0, x1, y1, n) {
    var hits = 0, total = 0;
    for (var a = 0; a < n; a++) {
      for (var b = 0; b < n; b++) {
        total++;
        if (landAt(fr, x0 + (x1 - x0) * (a + 0.5) / n, y0 + (y1 - y0) * (b + 0.5) / n)) hits++;
      }
    }
    return hits / total;
  }

  function setupCity(c) {
    var at = nudgeInland(c.lat, c.lon, 3.5);
    var fr = frameAt(at.lat, at.lon);
    var area = c.kids * LOT_W * ROW_D * 1.22;
    var side = Math.sqrt(area), cx = 0, cy = 0;
    for (var it = 0; it < 3; it++) {
      var h = side / 2, f = landFraction(fr, cx - h, cy - h, cx + h, cy + h, 14);
      // pull the square towards its land
      var sx = 0, sy = 0, n = 0;
      for (var a = 0; a < 10; a++) {
        for (var b = 0; b < 10; b++) {
          var px = cx - h + side * (a + 0.5) / 10, py = cy - h + side * (b + 0.5) / 10;
          if (landAt(fr, px, py)) { sx += px; sy += py; n++; }
        }
      }
      if (n) { cx += (sx / n - cx) * 0.5; cy += (sy / n - cy) * 0.5; }
      side = Math.sqrt(area / Math.max(0.25, f));
    }
    var half = side / 2;
    c.frame = fr;
    c.wp = makeWarp(c, cx, cy, half);
    c.lframe = Object.create(fr); c.lframe.wp = c.wp;   // the layout frame: land checks happen at the bent spot
    c.layoutLat = at.lat; c.layoutLon = at.lon;
    c.root = {
      id: c.id + '/', city: c, depth: 0, count: c.kids, leaf: false,
      allLand: landFraction(c.lframe, cx - half, cy - half, cx + half, cy + half, 16) === 1,
      x0: cx - half, y0: cy - half, x1: cx + half, y1: cy + half,
      cx: cx, cy: cy, radius: half
    };
    c.radius = half * 1.3;
    c.snow = snowFor(c.lat, c.lon);
  }

  /* How snowy it is in December (0..1): continental winters snow further south than the mild west coasts. */
  function snowFor(lat, lon) {
    if (!(lat > 0)) return 0;
    lon = lon || 0;
    var a = 50, b = 58;                                           // Europe and the rest
    if (lon < -115 && lon > -170) { a = 49; b = 56; }             // North American west coast (mild)
    else if (lon <= -50 && lon >= -115) { a = 40.5; b = 46; }     // continental North America
    else if (lon >= 100 && lon <= 150) { a = 39; b = 44; }        // north-east Asia
    else if (lon > 40 && lon < 100) { a = 42; b = 50; }           // Russia and central Asia
    return geo.smoothstep(a, b, lat);
  }

  function init() {
    if (cities.length) return;
    var data = NWG.PLACES;
    data.cities.forEach(function (c0) {
      var c = Object.assign({}, c0);
      cities.push(c); cityById[c.id] = c;
    });
    data.regions.forEach(function (r0) {
      var r = Object.assign({}, r0);
      regions.push(r); regionById[r.id] = r;
    });
  }

  function ensureCity(c) { if (!c.root) setupCity(c); return c; }

  /* ------------------------------------------------------------------ splitting */

  function splitPlan(count) {
    var t = 0;
    for (var i = 0; i < TIERS.length; i++) { if (TIERS[i] < count / 1.4) { t = TIERS[i]; break; } }
    var k = t ? Math.round(count / t) : 2;
    return Math.max(2, Math.min(7, k));
  }

  function apportion(count, weights) {
    var sum = 0, i, out = [], rem = [];
    for (i = 0; i < weights.length; i++) sum += weights[i];
    var used = 0;
    for (i = 0; i < weights.length; i++) {
      var exact = count * weights[i] / sum, fl = Math.max(1, Math.floor(exact));
      out.push(fl); used += fl; rem.push([exact - Math.floor(exact), i]);
    }
    rem.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
    var r = 0;
    while (used < count) { out[rem[r % rem.length][1]]++; used++; r++; }
    while (used > count) { // only when a floor of 0 was lifted to 1
      for (i = out.length - 1; i >= 0 && used > count; i--) if (out[i] > 1) { out[i]--; used--; }
    }
    return out;
  }

  function children(node) {
    if (node.leaf) return [];
    var hit = nodeCache.get(node.id);
    if (hit) return hit;
    var out = node.count <= LEAF_MAX ? houses(node) : split(node);
    if (nodeCache.size > 60000) nodeCache.clear();
    nodeCache.set(node.id, out);
    return out;
  }

  /* Land capacity along one axis of a box: M strips across [a0, a1], S samples each across [b0, b1]. */
  function capacity(fr, alongX, a0, a1, b0, b1, allLand) {
    var M = 32, S = 8, cap = new Float64Array(M + 1), hits = 0;
    for (var m = 0; m < M; m++) {
      var land = S;
      if (!allLand) {
        land = 0;
        for (var s = 0; s < S; s++) {
          var u = a0 + (a1 - a0) * (m + 0.5) / M, v = b0 + (b1 - b0) * (s + 0.5) / S;
          if (alongX ? landAt(fr, u, v) : landAt(fr, v, u)) land++;
        }
      }
      hits += land;
      cap[m + 1] = cap[m] + (land + 0.02) / S; // a tiny floor keeps the curve strictly increasing
    }
    return { cap: cap, M: M, a0: a0, a1: a1, full: hits === M * S };
  }

  function cutAt(c, frac) { // inverse of the capacity curve, linear inside a strip
    var target = frac * c.cap[c.M];
    for (var q = 0; q < c.M; q++) {
      if (c.cap[q + 1] >= target) {
        var t = (target - c.cap[q]) / (c.cap[q + 1] - c.cap[q] || 1);
        return c.a0 + (c.a1 - c.a0) * (q + t) / c.M;
      }
    }
    return c.a1;
  }

  /* Split a rectangle into k children laid out in rows (so a bloom fans out in 2D), sized by land capacity.
   * Child 0 takes the most central slot. The gaps left between children are this node's streets (node.cuts). */
  function split(node) {
    var c = node.city, fr = c.lframe, rnd = geo.rng(geo.hash(node.id));
    var k = splitPlan(node.count), weights = [], i, r, q;
    for (i = 0; i < k; i++) weights.push(0.78 + 0.44 * rnd());
    var counts = apportion(node.count, weights);
    var w = node.x1 - node.x0, h = node.y1 - node.y0;
    var rows = Math.max(1, Math.min(k, Math.round(Math.sqrt(k * h / w))));
    var perRow = [], base = Math.floor(k / rows), extra = k % rows;
    for (r = 0; r < rows; r++) perRow.push(base + (r < extra ? 1 : 0));
    var slots = [];
    for (r = 0; r < rows; r++) for (q = 0; q < perRow[r]; q++) slots.push({ r: r, x: (q + 0.5) / perRow[r], y: (r + 0.5) / rows });
    var order = slots.map(function (s, si) { return si; }).sort(function (a, b) {
      var A = slots[a], B = slots[b];
      var da = (A.x - 0.5) * (A.x - 0.5) * w * w + (A.y - 0.5) * (A.y - 0.5) * h * h;
      var db = (B.x - 0.5) * (B.x - 0.5) * w * w + (B.y - 0.5) * (B.y - 0.5) * h * h;
      return da - db || a - b;
    });
    var slotChild = new Array(k);
    for (i = 0; i < k; i++) slotChild[order[i]] = i;
    var rowCount = [];
    for (r = 0; r < rows; r++) rowCount.push(0);
    for (i = 0; i < k; i++) rowCount[slots[i].r] += counts[slotChild[i]];

    var capY = capacity(fr, false, node.y0, node.y1, node.x0, node.x1, !!node.allLand);
    var full = !!node.allLand || capY.full;
    var gap = GAPS[Math.min(node.depth, GAPS.length - 1)] / 2;
    var out = new Array(k), cuts = [], acc = 0, rowStart = node.y0, si = 0, anyWet = false;
    for (r = 0; r < rows; r++) {
      acc += rowCount[r];
      var rowEnd = r === rows - 1 ? node.y1 : cutAt(capY, acc / node.count);
      if (r < rows - 1) cuts.push([node.x0, rowEnd, node.x1, rowEnd]);
      var ry0 = rowStart + (r === 0 ? 0 : gap), ry1 = rowEnd - (r === rows - 1 ? 0 : gap);
      if (ry1 - ry0 < 4) { var my = (rowStart + rowEnd) / 2; ry0 = my - 2; ry1 = my + 2; }
      var capX = capacity(fr, true, node.x0, node.x1, ry0, ry1, full);
      var rowFull = full || capX.full;
      if (!rowFull) anyWet = true;
      var accX = 0, colStart = node.x0;
      for (q = 0; q < perRow[r]; q++, si++) {
        var ci = slotChild[si];
        accX += counts[ci];
        var colEnd = q === perRow[r] - 1 ? node.x1 : cutAt(capX, accX / rowCount[r]);
        if (q < perRow[r] - 1) cuts.push([colEnd, ry0, colEnd, ry1]);
        var x0 = colStart + (q === 0 ? 0 : gap), x1 = colEnd - (q === perRow[r] - 1 ? 0 : gap);
        if (x1 - x0 < 4) { var mx = (colStart + colEnd) / 2; x0 = mx - 2; x1 = mx + 2; }
        out[ci] = {
          id: node.depth === 0 ? node.id + ci : node.id + '.' + ci,
          city: c, depth: node.depth + 1, count: counts[ci], leaf: false, allLand: rowFull,
          x0: x0, y0: ry0, x1: x1, y1: ry1,
          // orbs sit a little off-centre so a bloom reads as a constellation, not a ruled line
          cx: x0 + (x1 - x0) * (0.5 + (rnd() - 0.5) * 0.34), cy: ry0 + (ry1 - ry0) * (0.5 + (rnd() - 0.5) * 0.34),
          radius: Math.sqrt((x1 - x0) * (x1 - x0) + (ry1 - ry0) * (ry1 - ry0)) / 2
        };
        colStart = colEnd;
      }
      rowStart = rowEnd;
    }
    node.cuts = cuts;
    if (anyWet) landCentre(out);
    for (i = 0; i < k; i++) { warpPt(c.wp, out[i].cx, out[i].cy, WT); out[i].cx = WT.x; out[i].cy = WT.y; } // orbs sit at the bent spot
    return out;
  }

  /* Orb positions sit on the land part of their rectangle (centroid of land samples). */
  function landCentre(list) {
    for (var i = 0; i < list.length; i++) {
      var n = list[i], fr = n.city.lframe, sx = 0, sy = 0, hits = 0;
      if (n.allLand) continue;
      for (var a = 0; a < 6; a++) {
        for (var b = 0; b < 6; b++) {
          var x = n.x0 + (n.x1 - n.x0) * (a + 0.5) / 6, y = n.y0 + (n.y1 - n.y0) * (b + 0.5) / 6;
          if (landAt(fr, x, y)) { sx += x; sy += y; hits++; }
        }
      }
      if (hits) { n.cx = sx / hits; n.cy = sy / hits; }
    }
  }

  /* ------------------------------------------------------------------ houses */

  function houses(node) {
    var c = node.city, fr = c.lframe;
    var w = node.x1 - node.x0, h = node.y1 - node.y0;
    var rows = Math.max(1, Math.round(h / ROW_D));
    var lots = null, cols = 0, maxCols = Math.max(1, Math.floor(w / 15));
    // widen the rows until enough lots land on land; on a coast, jump straight to the width the land share so far
    // suggests (trying every width in turn tested the same shoreline thousands of times: a freeze on arrival)
    for (cols = Math.max(1, Math.ceil(node.count / rows)); cols <= maxCols;) {
      lots = landLots(fr, node, rows, cols);
      if (lots.length >= node.count || cols === maxCols) break;
      var share = lots.length / (rows * cols);
      cols = Math.min(maxCols, Math.max(cols + 1, share > 0 ? Math.ceil(node.count / (rows * share)) : cols * 2));
    }
    if (!lots || lots.length < node.count) { // cramped coast: pack tighter rows too
      var r2 = Math.max(rows, Math.floor(h / 22)), c2 = Math.max(1, Math.floor(w / 13));
      lots = landLots(fr, node, r2, c2);
      rows = r2; cols = c2;
      if (!lots.length) lots = [{ x: (node.x0 + node.x1) / 2, y: (node.y0 + node.y1) / 2, w: 14, d: 20 }];
    }
    // spread the kids evenly over the available land lots (leaves some gardens empty)
    var out = [], n = node.count, L = lots.length;
    for (var i = 0; i < n; i++) {
      var lot = lots[Math.min(L - 1, Math.floor(i * L / n))];
      var dupe = i > 0 && lots[Math.min(L - 1, Math.floor((i - 1) * L / n))] === lot;
      out.push(makeKid(node.id + '#' + i, c, null, lot.x + (dupe ? 6 : 0), lot.y + (dupe ? -4 : 0), lot.w, lot.d));
    }
    return out;
  }

  function landLots(fr, node, rows, cols) {
    var w = node.x1 - node.x0, h = node.y1 - node.y0, rowD = h / rows, lotW = w / cols, out = [];
    for (var r = rows - 1; r >= 0; r--) {         // north row first
      var yStreet = node.y0 + r * rowD;            // the lane runs along the south edge of each row
      var yHouse = yStreet + STREET + (rowD - STREET) * 0.42;
      for (var q = 0; q < cols; q++) {
        var x = node.x0 + lotW * (q + 0.5);
        if (node.allLand || landAt(fr, x, yHouse)) out.push({ x: x, y: yHouse, w: lotW, d: rowD - STREET });
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ kids */

  var FALLBACK_NAMES = ['Alex', 'Sam', 'Noor', 'Mika', 'Ari', 'Kai', 'Lina', 'Theo', 'Maya', 'Leo'];

  function nameFor(key, seed) {
    var w = NWG.WISHES && NWG.WISHES.names && NWG.WISHES.names[key];
    var list = w && w.length ? w : FALLBACK_NAMES;
    return list[geo.mix(seed, 7) % list.length];
  }

  function makeKid(id, city, region, x, y, lotW, lotD, lat, lon) {
    var hit = kidCache.get(id);
    if (hit) return hit;
    var seed = geo.hash(id), fr, ll, rot = 0, core = 0;
    if (city) {
      var W = city.wp, bx, by;
      core = geo.clamp(1 - Math.sqrt((x - W.cx) * (x - W.cx) + (y - W.cy) * (y - W.cy)) / W.h, 0, 1);
      warpPt(W, x + 3, y, WT); bx = WT.x; by = WT.y;
      warpPt(W, x - 3, y, WT); rot = Math.atan2(by - WT.y, bx - WT.x);   // the house faces its (bent) street
      warpPt(W, x, y, WT); x = WT.x; y = WT.y;
      fr = city.frame; ll = localToLatLon(fr, x, y);
    }
    else { ll = { lat: lat, lon: lon }; fr = frameAt(lat, lon); x = 0; y = 0; }
    var src = city || region;
    var kid = {
      id: id, leaf: true, count: 1,
      city: city, region: region,
      name: nameFor(src.names, seed),
      place: city ? city.name : region.name,
      country: src.country,
      lat: ll.lat, lon: ll.lon,
      frame: fr, x: x, y: y, lotW: lotW, lotD: lotD, rot: rot, core: core,
      seed: seed,
      snow: snowFor(ll.lat, ll.lon),
      rural: !city
    };
    if (kidCache.size > 80000) kidCache.clear();
    kidCache.set(id, kid);
    return kid;
  }

  /* ------------------------------------------------------------------ the countryside
   * Outside the cities people spread like a fried egg: thickest in the suburbs just past a city's edge, thinning
   * through farmland into scattered homesteads over all the inhabited land. Each quarter-degree cell gets its
   * expected number of kids from one smooth density (city suburbs + farming regions + a thin floor everywhere)
   * and places them where that density is highest. Rough, not census data. Same kids every reload. */
  var FLOOR = 0.7, MAX_CELL = 110, cityGrid = null;

  function cityGridInit() {
    cityGrid = {};
    for (var i = 0; i < cities.length; i++) {
      var c = cities[i];
      c.rcKm = Math.sqrt(c.kids * LOT_W * ROW_D) / 2000 * 1.3;     // about where the (bent) city ends
      var key = Math.floor(c.lat / 4) + ':' + Math.floor(c.lon / 4);
      (cityGrid[key] = cityGrid[key] || []).push(c);
    }
  }

  function citiesNear(lat, lon, fn) {
    if (!cityGrid) cityGridInit();
    var a = Math.floor(lat / 4), b = Math.floor(lon / 4);
    for (var i = a - 1; i <= a + 1; i++) {
      for (var j = b - 1; j <= b + 1; j++) {
        var jj = ((j + 45) % 90 + 90) % 90 - 45, l = cityGrid[i + ':' + jj];
        if (l) for (var k = 0; k < l.length; k++) fn(l[k]);
      }
    }
  }

  function softBox(bx, lat, lon, feather) {
    var dLat = Math.min(lat - bx[0], bx[1] - lat), dLon = Math.min(lon - bx[2], bx[3] - lon) * Math.cos(lat * geo.D2R);
    return geo.smoothstep(-feather, feather, Math.min(dLat, dLon));
  }

  /* Expected kids per quarter-degree cell at one spot (ignores the sea; 0 inside a city's own streets).
   * info, when given, learns the strongest farming region and the nearest city. */
  function density(lat, lon, info) {
    if (lat < -56 || lat > 72) return 0;
    var d = FLOOR * (1 - geo.smoothstep(62, 72, lat)), inside = false;
    for (var r = 0; r < regions.length; r++) {
      var sb = softBox(regions[r].box, lat, lon, 0.6);
      if (sb > 0) {
        d += regions[r].density * 3.2 * sb;
        if (info && sb > info.regS) { info.region = regions[r]; info.regS = sb; }
      }
    }
    citiesNear(lat, lon, function (c) {
      var km = geo.greatCircleKm(lat, lon, c.lat, c.lon);
      if (km < c.rcKm * 1.08) inside = true;
      d += 70 * Math.sqrt(c.kids / 50000) * Math.exp(-Math.max(0, km - c.rcKm) / (0.9 * c.rcKm + 10));
      if (info && km < info.km) { info.city = c; info.km = km; }
    });
    return inside ? 0 : d;
  }

  function nearestCity(lat, lon) {
    var best = null, bd = Infinity;
    for (var i = 0; i < cities.length; i++) {
      var d = geo.greatCircleKm(lat, lon, cities[i].lat, cities[i].lon);
      if (d < bd) { bd = d; best = cities[i]; }
    }
    return { city: best, km: bd };
  }

  /* A countryside kid. place is a town name a letter can mention; placeLine is how the card introduces it. */
  function makeRural(id, lat, lon, info) {
    var hit = kidCache.get(id);
    if (hit) return hit;
    var reg = info.region && info.regS > 0.5 ? info.region : null;
    var c = info.city, km = info.km;
    if (!c) { var nc = nearestCity(lat, lon); c = nc.city; km = nc.km; }
    var suburb = !reg && km < c.rcKm * 2 + 22;
    var src = reg ? { names: reg.names, name: reg.name, country: reg.country } : { names: c.names, name: c.name, country: c.country };
    var kid = makeKid(id, null, src, 0, 0, 64, 64, lat, lon);
    kid.region = reg;
    kid.near = c.id;
    kid.suburb = suburb;
    kid.placeLine = reg ? reg.name : (suburb ? c.name : (km < 400 ? 'the countryside near ' + c.name : 'far outside ' + c.name));
    return kid;
  }

  function ruralCell(i, j) {
    var key = i + '.' + j;
    var hit = ruralCache.get(key);
    if (hit) return hit;
    var out = [], q = RURAL_CELL, la0 = i * q, lo0 = j * q, rnd = geo.rng(geo.hash('rural:' + key));
    var ds = [density(la0 + q * 0.25, lo0 + q * 0.25), density(la0 + q * 0.75, lo0 + q * 0.25),
              density(la0 + q * 0.25, lo0 + q * 0.75), density(la0 + q * 0.75, lo0 + q * 0.75)];
    var dmax = Math.max(ds[0], ds[1], ds[2], ds[3]);
    if (dmax > 0) {
      var land = 0, pts = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75], [0.5, 0.5]];
      for (var p = 0; p < 5; p++) if (geo.land.sdfKm(la0 + q * pts[p][0], lo0 + q * pts[p][1]) > 0.5) land++;
      var lam = (ds[0] + ds[1] + ds[2] + ds[3]) / 4 * Math.max(land / 5, 0.12);
      var n = Math.min(MAX_CELL, Math.floor(lam) + (rnd() < lam - Math.floor(lam) ? 1 : 0));
      for (var k = 0; k < n; k++) {
        for (var attempt = 0; attempt < 8; attempt++) {
          var lat = la0 + (0.03 + 0.94 * rnd()) * q, lon = lo0 + (0.03 + 0.94 * rnd()) * q;
          var info = { region: null, regS: 0, city: null, km: Infinity };
          var dd = density(lat, lon, info);
          if (dd <= 0 || rnd() * dmax * 1.15 > dd) continue;
          if (geo.land.sdfKm(lat, lon) < 1.2) continue;
          var clash = false;
          for (var o = 0; o < out.length && !clash; o++) clash = Math.abs(out[o].lat - lat) < 0.003 && Math.abs(out[o].lon - lon) < 0.004;
          if (clash) continue;
          out.push(makeRural('rural/' + key + '#' + out.length, lat, lon, info));
          break;
        }
      }
      laneTree(out, la0 + q / 2, lo0 + q / 2);
    }
    if (ruralCache.size > 30000) ruralCache.clear();
    ruralCache.set(key, out);
    return out;
  }

  /* Who each countryside kid's lane runs to: the kid nearest the cell's middle is the hub (where the country
   * roads meet); everyone else joins the nearest kid that is already closer to the hub, so the lanes form one
   * tree. Each house turns to face its lane. */
  function laneTree(list, cLat, cLon) {
    if (!list.length || list.every(function (k) { return k.laneDone; })) return;
    var cosL = Math.cos(cLat * geo.D2R);
    function d2(a, b) { var dn = a.lat - b.lat, de = (a.lon - b.lon) * cosL; return dn * dn + de * de; }
    var hub = list[0], best = Infinity, i, k;
    for (i = 0; i < list.length; i++) {
      var dc = (list[i].lat - cLat) * (list[i].lat - cLat) + (list[i].lon - cLon) * (list[i].lon - cLon) * cosL * cosL;
      if (dc < best) { best = dc; hub = list[i]; }
    }
    var order = list.slice().sort(function (a, b) { return d2(a, hub) - d2(b, hub); });
    for (i = 0; i < order.length; i++) {
      var kid = order[i], parent = null, pd = Infinity;
      for (k = 0; k < i; k++) { var dd = d2(kid, order[k]); if (dd < pd) { pd = dd; parent = order[k]; } }
      kid.hub = i === 0; kid.parent = parent; kid.laneDone = true;
      var to = parent || { lat: cLat, lon: cLon };
      var dE = (to.lon - kid.lon) * cosL, dN = to.lat - kid.lat;
      if (!kid.house) kid.rot = dE * dE + dN * dN > 1e-12 ? Math.atan2(dE, -dN) : (kid.seed % 628) / 100;
    }
  }

  /* ------------------------------------------------------------------ roads
   * Everything connects: highways run between neighbouring cities over land, country roads link the hubs of
   * neighbouring countryside cells (and run into the nearest city), and every farmhouse has a lane to its
   * neighbour on the way to the hub. Roads are lat/lon polylines with a gentle, seeded curve:
   * { kind: 0 highway | 1 country road | 2 lane, pts: [lat, lon, lat, lon, ...] }. */
  var highways = null, cellRoadCache = new Map();

  function curvy(a0, o0, a1, o1, seed, amp, step, out) {
    var fr = frameAt(a0, o0), B = geo.ecef(a1, o1);
    var dx = B.x - fr.c.x, dy = B.y - fr.c.y, dz = B.z - fr.c.z;
    var bx = dx * fr.e.x + dy * fr.e.y + dz * fr.e.z, by = dx * fr.n.x + dy * fr.n.y + dz * fr.n.z;
    var bz = dx * fr.u.x + dy * fr.u.y + dz * fr.u.z, sc = 6371000 / (6371000 + bz);   // onto the plane along B's radius
    bx *= sc; by *= sc;
    var L = Math.sqrt(bx * bx + by * by) || 1, n = Math.max(1, Math.min(400, Math.ceil(L / step)));
    var px = -by / L, py = bx / L, r = geo.rng(seed);
    var c1 = (r() - 0.5) * 2 * amp, c2 = (r() - 0.5) * amp, p2 = r() * 6.283, c3 = (r() - 0.5) * amp * 0.5, p3 = r() * 6.283;
    for (var i = 0; i <= n; i++) {
      var t = i / n, env = Math.sin(Math.PI * t);
      var off = L * env * (c1 + c2 * Math.sin(2 * Math.PI * t + p2) + c3 * Math.sin(5 * Math.PI * t + p3));
      var ll = localToLatLon(fr, bx * t + px * off, by * t + py * off);
      out.push(ll.lat, ll.lon);
    }
    return out;
  }

  function road(kind, pts) {
    var la0 = Infinity, la1 = -Infinity, lo0 = Infinity, lo1 = -Infinity;
    for (var i = 0; i < pts.length; i += 2) {
      if (pts[i] < la0) la0 = pts[i]; if (pts[i] > la1) la1 = pts[i];
      if (pts[i + 1] < lo0) lo0 = pts[i + 1]; if (pts[i + 1] > lo1) lo1 = pts[i + 1];
    }
    return { kind: kind, pts: pts, la0: la0, la1: la1, lo0: lo0, lo1: lo1, wrap: lo1 - lo0 > 180 };
  }

  function wetShare(pts) {
    var wet = 0, m = pts.length / 2;
    for (var q = 0; q < m; q++) if (geo.land.sdfKm(pts[2 * q], pts[2 * q + 1]) < 0) wet++;
    return wet / m;
  }

  /* Highways: each city to its three nearest neighbours (within 1100 km), when the way is over land. */
  function buildHighways() {
    if (highways) return highways;
    if (!geo.land.ready) return [];
    highways = [];
    var seen = {};
    for (var i = 0; i < cities.length; i++) {
      var c = cities[i], near = [];
      for (var j = 0; j < cities.length; j++) {
        if (j === i) continue;
        var km = geo.greatCircleKm(c.lat, c.lon, cities[j].lat, cities[j].lon);
        if (km < 1100) near.push([km, j]);
      }
      near.sort(function (a, b) { return a[0] - b[0]; });
      for (var k = 0, made = 0; k < near.length && made < 3; k++) {
        var o = near[k][1], key = Math.min(i, o) + ':' + Math.max(i, o);
        if (seen[key]) { if (seen[key] === 2) made++; continue; }
        var d = cities[o], pts = curvy(c.lat, c.lon, d.lat, d.lon, geo.hash('hw:' + key), 0.045, 4000, []);
        var ok = wetShare(pts) <= 0.05;
        seen[key] = ok ? 2 : 1;
        if (!ok) continue;
        made++;
        var hw = road(0, pts); hw.a = c.id; hw.b = d.id;
        highways.push(hw);
      }
    }
    return highways;
  }

  /* Where a countryside kid's lane starts: the end of the farm track, in front of the door. */
  function lanePt(kid) {
    var h = houseOf(kid);
    return houseSpot(kid, h.doorX - h.x, -h.d / 2 - 10);
  }

  function cellRoads(i, j) {
    var key = i + '.' + j, hit = cellRoadCache.get(key);
    if (hit) return hit;
    var out = [], kids = ruralCell(i, j), k;
    if (kids.length) {
      var hub = null;
      for (k = 0; k < kids.length; k++) {
        var kd = kids[k];
        if (kd.hub) hub = kd;
        if (!kd.parent) continue;
        var A = lanePt(kd), B = lanePt(kd.parent);
        out.push(road(2, curvy(A.lat, A.lon, B.lat, B.lon, kd.seed, 0.09, 110, [])));
      }
      if (hub) {
        var H = lanePt(hub);
        // country roads to the next cells north and east (skipping up to two empty cells), each pair once
        [[1, 0], [0, 1]].forEach(function (dir) {
          for (var st = 1; st <= 3; st++) {
            var nk = ruralCell(i + dir[0] * st, j + dir[1] * st), nh = null;
            for (var m = 0; m < nk.length; m++) if (nk[m].hub) nh = nk[m];
            if (!nh) continue;
            var N = lanePt(nh), pts = curvy(H.lat, H.lon, N.lat, N.lon, geo.hash('cr:' + key + ':' + dir), 0.07, 350, []);
            if (wetShare(pts) <= 0.08) out.push(road(1, pts));
            break;
          }
        });
        // and into the nearest city, when one is close
        var best = null, bk = Infinity;
        citiesNear(hub.lat, hub.lon, function (c) {
          var km = geo.greatCircleKm(hub.lat, hub.lon, c.lat, c.lon);
          if (km - c.rcKm < bk) { bk = km - c.rcKm; best = c; }
        });
        if (best && bk < 45) {
          var km2 = geo.greatCircleKm(hub.lat, hub.lon, best.lat, best.lon), t = 1 - best.rcKm * 0.85 / km2;
          var eLat = hub.lat + (best.lat - hub.lat) * t, eLon = hub.lon + geo.wrapLon(best.lon - hub.lon) * t;
          var cp = curvy(H.lat, H.lon, eLat, eLon, geo.hash('cc:' + key), 0.05, 350, []);
          if (wetShare(cp) <= 0.08) out.push(road(1, cp));
        }
      }
    }
    if (cellRoadCache.size > 8000) cellRoadCache.clear();
    cellRoadCache.set(key, out);
    return out;
  }

  /* Every road touching a lat/lon box: highways, plus the country roads and lanes of the cells inside it. */
  function roadsIn(latMin, latMax, lonMin, lonMax) {
    var out = [], hw = buildHighways(), i;
    var spans = lonMin <= lonMax ? [[lonMin, lonMax]] : [[lonMin, 180], [-180, lonMax]];
    function hits(r) {
      if (r.la1 < latMin || r.la0 > latMax) return false;
      if (r.wrap) return true;
      for (var q = 0; q < spans.length; q++) if (!(r.lo1 < spans[q][0] || r.lo0 > spans[q][1])) return true;
      return false;
    }
    for (i = 0; i < hw.length; i++) if (hits(hw[i])) out.push(hw[i]);
    if (!geo.land.ready) return out;
    var a0 = Math.max(-56, latMin), a1 = Math.min(72, latMax), cells = 0;
    for (var s2 = 0; s2 < spans.length; s2++) {
      for (var ci = Math.floor(a0 / RURAL_CELL) - 1; ci <= Math.floor(a1 / RURAL_CELL); ci++) {
        for (var cj = Math.floor(spans[s2][0] / RURAL_CELL) - 1; cj <= Math.floor(Math.min(spans[s2][1], 179.999) / RURAL_CELL); cj++) {
          if (++cells > 400) return out;
          var rs = cellRoads(ci, cj);
          for (var k = 0; k < rs.length; k++) if (hits(rs[k])) out.push(rs[k]);
        }
      }
    }
    return out;
  }

  /* All countryside kids inside a lat/lon box (the box can cross the antimeridian when lonMin > lonMax),
   * nearest cells to the box's middle first, so a limit keeps the closest. */
  function ruralIn(latMin, latMax, lonMin, lonMax, limit) {
    var out = [], cells = [];
    limit = limit || 4000;
    latMin = Math.max(latMin, -56); latMax = Math.min(latMax, 72);
    if (latMin > latMax) return out;
    var spans = lonMin <= lonMax ? [[lonMin, lonMax]] : [[lonMin, 180], [-180, lonMax]];
    var mLat = (latMin + latMax) / 2, mLon = lonMin <= lonMax ? (lonMin + lonMax) / 2 : geo.wrapLon((lonMin + lonMax + 360) / 2);
    var cosM = Math.max(0.15, Math.cos(mLat * geo.D2R));
    for (var s = 0; s < spans.length; s++) {
      for (var i = Math.floor(latMin / RURAL_CELL); i <= Math.floor(latMax / RURAL_CELL); i++) {
        for (var j = Math.floor(spans[s][0] / RURAL_CELL); j <= Math.floor(Math.min(spans[s][1], 179.999) / RURAL_CELL); j++) {
          var dl = (i + 0.5) * RURAL_CELL - mLat, dn = geo.wrapLon((j + 0.5) * RURAL_CELL - mLon) * cosM;
          cells.push([dl * dl + dn * dn, i, j]);
        }
      }
    }
    if (cells.length > 6000) cells.length = 6000;   // a box this big is a far view: the nearest part is plenty
    cells.sort(function (a, b) { return a[0] - b[0]; });
    for (var c = 0; c < cells.length; c++) {
      var kids = ruralCell(cells[c][1], cells[c][2]);
      for (var k = 0; k < kids.length; k++) {
        var kd = kids[k];
        if (kd.lat >= latMin && kd.lat <= latMax) out.push(kd);
      }
      if (out.length >= limit) return out;
    }
    return out;
  }

  /* ------------------------------------------------------------------ the North Pole */

  /* Santa's workshop village, a stone's throw from the pole: the toy factory, a candy-cane pole on the plaza and
   * ten elf cottages in a ring, each facing the plaza (the gap in the south is the road in). Local metres in the
   * village frame (x east, y north at longitude 0); house.rot turns a house (radians, counter-clockwise). */
  var POLE_LAT = 89.975, POLE_LON = 0;
  var COTTAGE_ANGLES = [160, 183, 206, 229, 252, 288, 311, 334, 357, 20], COTTAGE_R = 46;
  var pole = null;

  function northPole() {
    if (pole) return pole;
    var fr = frameAt(POLE_LAT, POLE_LON);
    pole = {
      lat: POLE_LAT, lon: POLE_LON, frame: fr,
      factory: { x: 0, y: 34, w: 46, d: 22, wallH: 10.4, roofH: 9.5, rot: 0, body: 4, roof: 1, door: 0 },
      flagpole: { x: 0, y: 3 },
      landing: { x: 0, y: 34, h: 23 },          // where paper airplanes land: the star on the factory roof
      elves: []
    };
    var W = NWG.WISHES, list = (W && W.elves) || [];
    for (var i = 0; i < list.length && i < COTTAGE_ANGLES.length; i++) {
      var a = COTTAGE_ANGLES[i] * geo.D2R, x = Math.cos(a) * COTTAGE_R, y = Math.sin(a) * COTTAGE_R;
      var rot = Math.atan2(-x, y), r = geo.rng(geo.hash('elf:' + i));
      var id = 'elf/' + i, w = 7 + r() * 1.2, d = 6.2 + r() * 0.8, doorOff = (r() - 0.5) * 1.6;
      var ll = localToLatLon(fr, x, y);
      var kid = {
        id: id, leaf: true, count: 1, city: null, region: null, elf: true, index: i,
        name: list[i].name, place: "Santa's Workshop", country: 'North Pole',
        lat: ll.lat, lon: ll.lon, frame: fr, x: x, y: y, lotW: 12, lotD: 15,
        seed: geo.hash(id), snow: 1, rural: false
      };
      kid.house = {
        x: x, y: y, w: w, d: d, rot: rot,
        wallH: 3.1, roofH: 2.9 + r() * 0.6,
        body: [1, 2, 4, 0, 5, 3][i % 6], roof: [1, 3, 0, 2][i % 4], door: [0, 1, 2, 3][(i * 3) % 4],
        chimney: true, chimneyX: (r() - 0.5) * w * 0.4,
        doorX: x + doorOff, doorY: y - d / 2,
        porch: true, tree: 0.5, barn: false
      };
      kidCache.set(id, kid);
      pole.elves.push(kid);
    }
    return pole;
  }

  function elfWish(kid) {
    var e = ((NWG.WISHES && NWG.WISHES.elves) || [])[kid.index] || { opener: 'Dear Santa,', items: ['a surprise'], note: '', signoff: 'Love,', age: 200 };
    return { kind: 'elf', index: kid.index, opener: e.opener, items: e.items.slice(), note: e.note, signoff: e.signoff, name: kid.name, age: e.age };
  }

  /* ------------------------------------------------------------------ lookup by id */

  function kidById(id) {
    if (typeof id !== 'string') return null;
    var hit = kidCache.get(id);
    if (hit) return hit;
    init();
    var m;
    if ((m = /^elf\/(\d+)$/.exec(id))) return northPole().elves[+m[1]] || null;
    if ((m = /^rural\/(-?\d+)\.(-?\d+)#(\d+)$/.exec(id))) {
      var list = ruralCell(+m[1], +m[2]);
      for (var q = 0; q < list.length; q++) if (list[q].id === id) return list[q];
      return null;
    }
    if ((m = /^([a-z0-9-]+)\/([0-9.]*)#(\d+)$/.exec(id))) {
      var city = cityById[m[1]];
      if (!city) return null;
      var node = nodeById(city.id + '/' + m[2]);
      if (!node || node.count > LEAF_MAX) return null;
      var kids = children(node), idx = +m[3];
      return kids[idx] && kids[idx].id === id ? kids[idx] : null;
    }
    return null;
  }

  function nodeById(id) {
    var m = /^([a-z0-9-]+)\/([0-9.]*)$/.exec(id);
    if (!m) return null;
    var city = cityById[m[1]];
    if (!city) return null;
    var node = ensureCity(city).root;
    if (!m[2]) return node;
    var parts = m[2].split('.');
    for (var p = 0; p < parts.length; p++) {
      var kids = children(node), next = kids[+parts[p]];
      if (!next || next.leaf) return null;
      node = next;
    }
    return node;
  }

  /* What the camera sees of a frame's ground plane: a box in local metres (from the 4 screen-corner rays,
   * view.rays) and the camera's local position (cx, cy, cz = height above the plane). */
  function viewInFrame(fr, view, out) {
    out = out || {};
    var O = view.cam, ox = O.x - fr.c.x, oy = O.y - fr.c.y, oz = O.z - fr.c.z;
    var cx = ox * fr.e.x + oy * fr.e.y + oz * fr.e.z;
    var cy = ox * fr.n.x + oy * fr.n.y + oz * fr.n.z;
    var cz = ox * fr.u.x + oy * fr.u.y + oz * fr.u.z;
    var far = view.dist * 25 + 2000, x0 = cx, y0 = cy, x1 = cx, y1 = cy;
    for (var i = 0; i < 4; i++) {
      var D = view.rays[i];
      var de = D.x * fr.e.x + D.y * fr.e.y + D.z * fr.e.z;
      var dn = D.x * fr.n.x + D.y * fr.n.y + D.z * fr.n.z;
      var du = D.x * fr.u.x + D.y * fr.u.y + D.z * fr.u.z;
      var t = du < -1e-6 ? Math.min(far, -cz / du) : far;
      if (t < 0) t = far;
      var px = cx + de * t, py = cy + dn * t;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    var m = (x1 - x0 + y1 - y0) * 0.06 + 30;
    var T = view.target, tx = T.x - fr.c.x, ty = T.y - fr.c.y, tz = T.z - fr.c.z;
    out.tx = tx * fr.e.x + ty * fr.e.y + tz * fr.e.z;
    out.ty = tx * fr.n.x + ty * fr.n.y + tz * fr.n.z;
    out.cx = cx; out.cy = cy; out.cz = cz;
    out.x0 = x0 - m; out.y0 = y0 - m; out.x1 = x1 + m; out.y1 = y1 + m;
    return out;
  }

  /* viewInFrame for a city's layout (the straight treemap before the bend): the box is unbent and padded,
   * cx/cy (the camera) are unbent too; tx/ty (the target) stay in display metres. */
  var UV = { x: 0, y: 0 };
  function viewInLayout(city, view, out) {
    ensureCity(city);
    out = viewInFrame(city.frame, view, out);
    var W = city.wp, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    var X = [out.x0, (out.x0 + out.x1) / 2, out.x1], Y = [out.y0, (out.y0 + out.y1) / 2, out.y1];
    for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) {
      unwarpPt(W, X[a], Y[b], UV);
      if (UV.x < x0) x0 = UV.x; if (UV.x > x1) x1 = UV.x;
      if (UV.y < y0) y0 = UV.y; if (UV.y > y1) y1 = UV.y;
    }
    var m = (x1 - x0 + y1 - y0) * 0.04 + W.A * 2 + 20;
    out.x0 = x0 - m; out.y0 = y0 - m; out.x1 = x1 + m; out.y1 = y1 + m;
    unwarpPt(W, out.cx, out.cy, UV); out.cx = UV.x; out.cy = UV.y;
    return out;
  }

  /* The kid's house, in its frame's local metres (x east, y north). Shared by the town and the camera.
   * Downtown kids in bigger cities live in lit apartment blocks (tall, flat-roofed), the rest in cozy houses;
   * rural kids get farmhouses (with a barn). x/y is the centre; doorX/doorY are given as if the house faced
   * south and turn with it about the centre (rot, radians counter-clockwise). */
  function apartmentLine(city) { return 0.8 - 0.32 * Math.min(1, Math.sqrt(city.kids / 250000)); }

  function houseOf(kid) {
    if (kid.house) return kid.house;
    var r = geo.rng(geo.mix(kid.seed, 4242));
    var rural = kid.rural, rot = kid.rot || 0, cr = Math.cos(rot), sr = Math.sin(rot);
    var line = kid.city && kid.city.kids >= 25000 ? apartmentLine(kid.city) : 2;
    if (!rural && kid.core > line) {
      var up = (kid.core - line) / (1 - line), big = Math.min(1, Math.sqrt(kid.city.kids / 250000));
      var floors = 3 + Math.round(up * (3 + 9 * big) + r() * 2);
      var aw = geo.clamp(kid.lotW * 0.86, 11, 21), ad = geo.clamp(kid.lotD * 0.8, 10, 18);
      var ah = floors * 2.9 + 0.5, adoor = (r() - 0.5) * aw * 0.3;
      kid.house = {
        x: kid.x, y: kid.y, w: aw, d: ad, rot: rot, apartment: true, floors: floors,
        wallH: ah, roofH: 0.45,
        body: [0, 3, 4, 5][Math.floor(r() * 4)], roof: Math.floor(r() * 4), door: Math.floor(r() * 4),
        chimney: false, chimneyX: 0,
        doorX: kid.x + adoor, doorY: kid.y - ad / 2,
        porch: false, tree: r() * 0.4, barn: false
      };
      return kid.house;
    }
    var w = rural ? 12.5 + 2 * r() : geo.clamp(kid.lotW * 0.5, 9, 12.5) - r() * 1.2;
    var d = rural ? 9.5 + r() : 8.2 + 2.2 * r();
    var two = rural ? r() < 0.6 : r() < 0.33 + kid.core * 0.3;
    var off = rural ? 0 : (kid.lotW - w) * (r() - 0.5) * 0.35;
    var x = kid.x + cr * off, y = kid.y + sr * off;
    var doorOff = (r() - 0.5) * w * 0.38;
    kid.house = {
      x: x, y: y, w: w, d: d, rot: rot,
      wallH: two ? 5.9 : 3.1,
      roofH: 2.3 + r() * 1.1 + (two ? 0.3 : 0),
      body: Math.floor(r() * 6), roof: Math.floor(r() * 4), door: Math.floor(r() * 4),
      chimney: r() < 0.65, chimneyX: (r() - 0.5) * w * 0.5,
      doorX: x + doorOff, doorY: y - d / 2,
      porch: rural || r() < 0.55,
      tree: r(), barn: rural && !kid.suburb
    };
    return kid.house;
  }

  /* Lat/lon of a point given relative to a kid's house centre (dx, dy in metres, as if the house faced south),
   * turned with the house (house.rot, radians counter-clockwise; the front door faces -y before turning). */
  function houseSpot(kid, dx, dy) {
    var h = houseOf(kid), r = h.rot || 0, c = Math.cos(r), s = Math.sin(r);
    return localToLatLon(kid.frame, h.x + c * dx - s * dy, h.y + s * dx + c * dy);
  }

  /* World position (ECEF metres) of a node's orb or a kid's house. */
  function worldOf(item, height, out) {
    if (item.leaf) return localToWorld(item.frame, item.x, item.y, height || 0, out);
    return localToWorld(item.city.frame, item.cx, item.cy, height || 0, out);
  }

  function latLonOfItem(item) {
    if (item.leaf) return { lat: item.lat, lon: item.lon };
    return localToLatLon(item.city.frame, item.cx, item.cy);
  }

  /* ------------------------------------------------------------------ wishes + store */

  function emptyStore() { return { v: 1, claims: {}, order: [], stars: {}, opened: 0 }; }

  /* Accepts anything (corrupt JSON already becomes the fallback in ctx.store) and returns a clean store. */
  var MAX_STARS = 2000;
  function okId(id) { return typeof id === 'string' && id.length > 0 && id.length <= 160 && id !== '__proto__' && id !== 'constructor' && id !== 'prototype'; }

  /* Accepts anything (corrupt JSON already becomes the fallback in ctx.store) and returns a clean store.
   * Linear time, bounded sizes, and no prototype keys, so a stuffed or hostile localStorage cannot hang it. */
  function loadStore(raw) {
    var s = emptyStore();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    var own = Object.prototype.hasOwnProperty;
    var claims = raw.claims && typeof raw.claims === 'object' && !Array.isArray(raw.claims) ? raw.claims : {};
    var order = Array.isArray(raw.order) ? raw.order.slice(0, 4 * CURATED) : [];
    var keys = Object.keys(claims);
    if (keys.length > 4 * CURATED) keys.length = 4 * CURATED;
    var seen = new Set(), used = new Set(), ids = [];
    order.forEach(function (id) { if (okId(id) && own.call(claims, id) && !seen.has(id)) { seen.add(id); ids.push(id); } });
    keys.forEach(function (id) { if (!seen.has(id)) { seen.add(id); ids.push(id); } });
    ids.forEach(function (id) {
      if (!okId(id) || s.order.length >= CURATED) return;
      var v = claims[id];
      if (typeof v !== 'number' || !isFinite(v) || v !== Math.floor(v) || v < 0 || v >= CURATED || used.has(v)) return;
      used.add(v);
      s.claims[id] = v;
      s.order.push(id);
    });
    var stars = raw.stars && typeof raw.stars === 'object' && !Array.isArray(raw.stars) ? raw.stars : {};
    var starKeys = Object.keys(stars), n = 0;
    for (var i = 0; i < starKeys.length && n < MAX_STARS; i++) {
      var id = starKeys[i], v = stars[id];
      if (!okId(id) || !Array.isArray(v) || v.length < 2) continue;
      var lat = +v[0], lon = +v[1];
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      s.stars[id] = [lat, lon];
      n++;
    }
    if (typeof raw.opened === 'number' && isFinite(raw.opened) && raw.opened >= 0) s.opened = Math.floor(raw.opened);
    return s;
  }


  function nextCurated(store) {
    var used = {};
    Object.keys(store.claims).forEach(function (id) { used[store.claims[id]] = true; });
    for (var i = 0; i < CURATED; i++) if (!used[i]) return i;
    return -1;
  }

  function fill(text, kid) {
    return String(text).replace(/\{city\}/g, kid.place).replace(/\{country\}/g, kid.country).replace(/\{name\}/g, kid.name);
  }

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  function proceduralWish(kid) {
    var P = NWG.WISHES && NWG.WISHES.procedural;
    var rnd = geo.rng(geo.hash('wish:' + kid.id));
    if (!P) return { kind: 'procedural', index: -1, opener: 'Dear Santa,', items: ['a surprise'], note: '', signoff: 'Love,', name: kid.name, age: 8 };
    var count = rnd() < 0.55 ? 3 : 4, items = [], guard = 0;
    while (items.length < count && guard++ < 40) {
      var it = pick(P.items, rnd);
      if (items.indexOf(it) === -1) items.push(it);
    }
    return {
      kind: 'procedural', index: -1,
      opener: pick(P.openers, rnd),
      items: items.map(function (t) { return fill(t, kid); }),
      note: fill(pick(P.notes, rnd), kid),
      signoff: pick(P.signoffs, rnd),
      name: kid.name,
      age: 5 + Math.floor(rnd() * 8)
    };
  }

  function curatedWish(kid, index) {
    var W = NWG.WISHES;
    var c = W.curated[index], rnd = geo.rng(geo.hash('letter:' + kid.id));
    var P = W.procedural;
    return {
      kind: 'curated', index: index,
      opener: P ? pick(P.openers, rnd) : 'Dear Santa,',
      items: c.items.map(function (t) { return fill(t, kid); }),
      note: fill(c.note, kid),
      signoff: P ? pick(P.signoffs, rnd) : 'Love,',
      name: kid.name,
      age: c.age
    };
  }

  /* The wish list for a kid. Claims the next curated list (mutating store) unless preview is set. */
  function wishFor(kid, store, opts) {
    if (kid.elf) return elfWish(kid);
    var W = NWG.WISHES;
    var has = W && W.curated && W.curated.length >= CURATED;
    if (has && Object.prototype.hasOwnProperty.call(store.claims, kid.id)) return curatedWish(kid, store.claims[kid.id]);
    if (has && !(opts && opts.preview)) {
      var idx = nextCurated(store);
      if (idx !== -1) {
        store.claims[kid.id] = idx;
        store.order.push(kid.id);
        return curatedWish(kid, idx);
      }
    }
    return proceduralWish(kid);
  }

  function claimCount(store) { return store.order.length; }

  function toggleStar(store, kid) {
    if (store.stars[kid.id]) { delete store.stars[kid.id]; return false; }
    if (Object.keys(store.stars).length >= MAX_STARS) return false;
    store.stars[kid.id] = [Math.round(kid.lat * 1e6) / 1e6, Math.round(kid.lon * 1e6) / 1e6];
    return true;
  }

  /* ------------------------------------------------------------------ pretend wishes */

  /* What the crowd would send if phones were connected: short one-line wishes per city, in the same shape as
   * the 'wishes.live' contract key, so the offline story (Santa Tracker's stamps, gold cities in the Globe)
   * never looks empty. Same wishes every reload. Bigger cities send a few more. */
  function pretendWishes(cityId, n) {
    init();
    var c = cityById[cityId];
    if (!c) return [];
    var W = NWG.WISHES, cur = (W && W.curated) || [];
    if (!n) n = Math.max(3, Math.min(12, Math.round(3 + 9 * Math.sqrt(c.kids / 300000))));
    var out = [], used = {};
    for (var i = 0; i < n; i++) {
      var seed = geo.hash('pretend:' + cityId + '#' + i), rnd = geo.rng(seed);
      var name = nameFor(c.names, seed), text = 'A surprise';
      if (cur.length) {
        var k = Math.floor(rnd() * cur.length), guard = 0;
        while (used[k] && guard++ < 8) k = (k + 1) % cur.length;
        used[k] = true;
        var raw = fill(cur[k].items[0], { place: c.name, country: c.country, name: name });
        text = raw.charAt(0).toUpperCase() + raw.slice(1);
      }
      var t = rnd();
      out.push({
        id: 'pretend/' + cityId + '#' + i,
        username: name,
        text: text,
        city: cityId, cityName: c.name, country: c.country,
        lat: c.lat + (rnd() - 0.5) * 0.08, lon: c.lon + (rnd() - 0.5) * 0.08,
        tier: t < 0.18 ? 'gold' : (t < 0.5 ? 'silver' : 'bronze'),
        at: Date.UTC(2026, 11, 1) + i * 60000 + (seed % 60000),
        pretend: true
      });
    }
    return out;
  }

  /* Every city's pretend wishes in one list (perCity optional: a fixed count for each city). */
  function pretendWishesAll(perCity) {
    init();
    var out = [];
    for (var i = 0; i < cities.length; i++) out = out.concat(pretendWishes(cities[i].id, perCity));
    return out;
  }

  /* The shared-world city a lat/lon (or an id or name) belongs to, or null if none is within maxKm (default 60). */
  function cityFor(ref, lat, lon, maxKm) {
    init();
    if (typeof ref === 'string') {
      if (cityById[ref]) return cityById[ref];
      var low = ref.toLowerCase();
      for (var j = 0; j < cities.length; j++) if (cities[j].name.toLowerCase() === low) return cities[j];
    }
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;
    var best = null, bd = maxKm || 60;
    for (var i = 0; i < cities.length; i++) {
      var d = geo.greatCircleKm(lat, lon, cities[i].lat, cities[i].lon);
      if (d < bd) { bd = d; best = cities[i]; }
    }
    return best;
  }

  /* ------------------------------------------------------------------ exports */

  /* Drop the big per-visit caches (the App calls this on close); everything regenerates the same. */
  function trim() { nodeCache.clear(); kidCache.clear(); ruralCache.clear(); cellRoadCache.clear(); pole = null; }

  NWG.places = {
    TIERS: TIERS, LEAF_MAX: LEAF_MAX, CURATED: CURATED, RURAL_CELL: RURAL_CELL,
    init: init,
    cities: function () { init(); return cities; },
    regions: function () { init(); return regions; },
    city: function (id) { init(); return cityById[id] ? ensureCity(cityById[id]) : null; },
    region: function (id) { init(); return regionById[id] || null; },
    rootOf: function (city) { return ensureCity(city).root; },
    children: children,
    cached: function (node) { return node.leaf || nodeCache.has(node.id); },
    nodeById: function (id) { init(); return nodeById(id); },
    kidById: kidById,
    ruralIn: function (a, b, c, d, limit) { init(); return ruralIn(a, b, c, d, limit); },
    worldOf: worldOf,
    houseOf: houseOf,
    houseSpot: houseSpot,
    northPole: function () { init(); return northPole(); },
    viewInFrame: viewInFrame,
    viewInLayout: viewInLayout,
    warp: function (city, x, y, out) { return warpPt(ensureCity(city).wp, x, y, out || { x: 0, y: 0 }); },
    localToLatLon: localToLatLon,
    latLonOf: latLonOfItem,
    localToWorld: localToWorld,
    frameAt: frameAt,
    snowFor: snowFor,
    loadStore: loadStore,
    wishFor: wishFor,
    proceduralWish: proceduralWish,
    claimCount: claimCount,
    toggleStar: toggleStar,
    trim: trim,
    nameFor: nameFor,
    pretendWishes: pretendWishes,
    pretendWishesAll: pretendWishesAll,
    cityFor: cityFor,
    roadsIn: function (a, b, c, d) { init(); return roadsIn(a, b, c, d); },
    highways: function () { init(); return buildHighways(); },
    lanePt: lanePt
  };
})();
