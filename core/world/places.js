/* core/world/places.js: every kid on the Wishlist Globe, generated on demand (classic script).
 *
 * A city is a treemap: the root rectangle (city-local metres, x east, y north, tangent plane at the city
 * centre) holds all its kids and splits into 2-7 children per tier (300K, 100K, 50K, 20K, 5K, 2K, 350, 50),
 * with exact counts and cuts placed by land capacity, so nobody lives in the sea. The gaps between sibling
 * rectangles are the streets. Rectangles of <= 60 kids hold the houses themselves, in east-west rows facing
 * south. Rural kids are scattered on land inside hand-drawn regions, a few per quarter-degree cell.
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
    return {
      cx: cx, cy: cy, h: half,
      a2: 0.09 + 0.05 * r(), p2: r() * 6.283, a3: 0.045 + 0.035 * r(), p3: r() * 6.283,
      k: 6.2832 / lam, A: 0.13 * lam / 6.2832, q1: r() * 6.283, q2: r() * 6.283
    };
  }

  function warpPt(W, x, y, out) {
    var dx = x - W.cx, dy = y - W.cy, r = Math.sqrt(dx * dx + dy * dy), f = 1;
    if (r > 1e-6) {
      var ux = dx / r, uy = dy / r, th = Math.atan2(uy, ux);
      var g = Math.pow(ux * ux * ux * ux + uy * uy * uy * uy, 0.25);         // square corners -> round
      var bend = (1 + 0.9 * (g * 1.128 - 1)) * (1 + W.a2 * Math.sin(2 * th + W.p2) + W.a3 * Math.sin(3 * th + W.p3));
      f = 1 + (bend - 1) * geo.smoothstep(W.h * 0.08, W.h * 0.5, r);                // the downtown stays a grid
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
    for (cols = Math.max(1, Math.ceil(node.count / rows)); cols <= maxCols; cols++) {
      lots = landLots(fr, node, rows, cols);
      if (lots.length >= node.count) break;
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

  /* ------------------------------------------------------------------ rural */

  function ruralCell(region, i, j) {
    var key = region.id + '/' + i + '.' + j;
    var hit = ruralCache.get(key);
    if (hit) return hit;
    var rnd = geo.rng(geo.hash('rural:' + key)), d = region.density, n = 0, out = [];
    if (rnd() < d * 0.62) n++;
    if (rnd() < d * 0.28) n++;
    if (rnd() < d * 0.1) n++;
    for (var k = 0; k < n; k++) {
      for (var attempt = 0; attempt < 5; attempt++) {
        var lat = i * RURAL_CELL + (0.08 + 0.84 * rnd()) * RURAL_CELL;
        var lon = j * RURAL_CELL + (0.08 + 0.84 * rnd()) * RURAL_CELL;
        var b = region.box;
        if (lat < b[0] || lat > b[1] || lon < b[2] || lon > b[3]) continue;
        if (geo.land.sdfKm(lat, lon) < 1.5) continue;
        if (nearCity(lat, lon)) continue;
        out.push(makeKid('rural/' + key + '#' + k, null, region, 0, 0, 64, 64, lat, lon));
        break;
      }
    }
    if (ruralCache.size > 30000) ruralCache.clear();
    ruralCache.set(key, out);
    return out;
  }

  function nearCity(lat, lon) {
    for (var c = 0; c < cities.length; c++) {
      var city = cities[c];
      if (Math.abs(city.lat - lat) > 1.5) continue;
      // from the data only, so rural kids never depend on which cities were set up first
      var r = Math.sqrt(city.kids * LOT_W * ROW_D * 2.6) / 1000 + 6;
      if (geo.greatCircleKm(lat, lon, city.lat, city.lon) < r) return true;
    }
    return false;
  }

  /* All rural kids inside a lat/lon box (the box can cross the antimeridian when lonMin > lonMax). */
  function ruralIn(latMin, latMax, lonMin, lonMax, limit) {
    var out = [];
    limit = limit || 4000;
    for (var r = 0; r < regions.length; r++) {
      var reg = regions[r], b = reg.box;
      if (b[1] < latMin || b[0] > latMax) continue;
      var spans = lonMin <= lonMax ? [[lonMin, lonMax]] : [[lonMin, 180], [-180, lonMax]];
      for (var s = 0; s < spans.length; s++) {
        var lo0 = Math.max(b[2], spans[s][0]), lo1 = Math.min(b[3], spans[s][1]);
        if (lo0 > lo1) continue;
        var la0 = Math.max(b[0], latMin), la1 = Math.min(b[1], latMax);
        for (var i = Math.floor(la0 / RURAL_CELL); i <= Math.floor(la1 / RURAL_CELL); i++) {
          for (var j = Math.floor(lo0 / RURAL_CELL); j <= Math.floor(lo1 / RURAL_CELL); j++) {
            var kids = ruralCell(reg, i, j);
            for (var k = 0; k < kids.length; k++) {
              var kd = kids[k];
              if (kd.lat >= latMin && kd.lat <= latMax) out.push(kd);
            }
            if (out.length >= limit) return out;
          }
        }
      }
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
    if ((m = /^rural\/([a-z0-9-]+)\/(-?\d+)\.(-?\d+)#(\d+)$/.exec(id))) {
      var reg = regionById[m[1]];
      if (!reg) return null;
      var list = ruralCell(reg, +m[2], +m[3]);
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
      tree: r(), barn: rural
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
  function trim() { nodeCache.clear(); kidCache.clear(); ruralCache.clear(); pole = null; }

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
    cityFor: cityFor
  };
})();
