/* apps/wishlist-globe/bloom.js: the Constellation Bloom overlay (2D canvas over the WebGL globe).
 *
 * Every frame: pick the visible "cut" of the kid tree (a cluster splits once it is big enough on screen,
 * and merges back with some hysteresis), then animate it. New children spring out of their parent's orb
 * along dissolving golden filaments; merged children coalesce back into it. Orbs carry crisp count badges;
 * single kids are warm sparks over their roofs; granted wishes wear a 4-point golden star.
 */
(function () {
  'use strict';

  var NWG = window.NoelWishlistGlobe = window.NoelWishlistGlobe || {};
  if (NWG.Bloom) return;
  var geo = window.NoelWorld.geo, places = window.NoelWorld.places;

  var CLUSTER_SPAN = 150e3;           // cluster orbs live below this view size
  var SPLIT_PX = 150, MERGE_PX = 106; // a cluster splits when its radius on screen passes SPLIT_PX
  var LEAF_SPLIT_PX = 270, LEAF_MERGE_PX = 205;
  var EXPAND_BUDGET = 70;             // new splits per frame (cached after that)
  var SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  var SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

  var rgbaMemo = new Map();
  function rgba(hex, a) {
    var key = hex + '|' + Math.round(a * 100), hit = rgbaMemo.get(key);
    if (hit) return hit;
    var out = rgbaRaw(hex, Math.round(a * 100) / 100);
    if (rgbaMemo.size > 4000) rgbaMemo.clear();
    rgbaMemo.set(key, out);
    return out;
  }
  function rgbaRaw(hex, a) {
    var s = String(hex || '#ffffff').trim().replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s.slice(0, 6), 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function parentId(id) {
    if (id.indexOf('rural/') === 0 || id.indexOf('elf/') === 0) return null;
    var h = id.indexOf('#');
    if (h !== -1) return id.slice(0, h);
    var s = id.indexOf('/'), path = id.slice(s + 1);
    if (!path) return null;
    var dot = path.lastIndexOf('.');
    return dot === -1 ? id.slice(0, s + 1) : id.slice(0, s + 1) + path.slice(0, dot);
  }

  function fmtCount(n) {
    if (n >= 10000) return Math.round(n / 1000) + 'K';
    if (n >= 1000) return (Math.round(n / 100) / 10) + 'K';
    return String(n);
  }

  function Bloom(opts) {
    var canvas = opts.canvas, g = canvas.getContext('2d'), C = opts.colors, reduced = !!opts.reducedMotion;
    var W = 1, H = 1, dpr = 1;
    var states = new Map();       // id -> { item, born, p, v, alpha, dying, origin, wx, wy, wz, x, y, r, seen }
    var expanded = new Set();     // ids of clusters currently split
    var hits = [];
    var hoverId = null, selectedId = null;
    var bursts = [];              // grant celebrations { id, t }
    var ruralCache = { key: '', list: [] };
    var labelWidths = {};
    var lastT = 0;
    var WORKSHOP = { id: 'workshop', workshop: true, count: 10 }; // the toy factory at the North Pole (clickable)
    var pulseAt = -10;            // when the last paper airplane landed (the workshop glows up)
    var grantedCities = null;     // Set of city ids Santa Tracker delivered to (they glow gold: "Granted")
    function isGranted(it) { return !!(grantedCities && it.city && grantedCities.has(it.city.id)); }

    /* cached glow sprites */
    function sprite(inner, outer, size) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var x = c.getContext('2d'), h = size / 2, gr = x.createRadialGradient(h, h, 0, h, h, h);
      gr.addColorStop(0, inner);
      gr.addColorStop(0.22, outer);
      gr.addColorStop(1, rgba(C.orb, 0));
      x.fillStyle = gr;
      x.fillRect(0, 0, size, size);
      return c;
    }
    var glow = sprite(rgba(C.orbCore, 0.95), rgba(C.orb, 0.42), 128);
    var sparkGlow = sprite(rgba(C.orbCore, 1), rgba(C.spark, 0.5), 64);

    /* projection (float64): world -> screen px, plus depth */
    var M = new Float64Array(16), camPos = { x: 0, y: 0, z: 0 }, focal = 1, R2 = geo.R * geo.R;
    function project(x, y, z, out) {
      var cw = M[3] * x + M[7] * y + M[11] * z + M[15];
      if (cw <= 1e-6) { out.ok = false; return out; }
      var cx = M[0] * x + M[4] * y + M[8] * z + M[12];
      var cy = M[1] * x + M[5] * y + M[9] * z + M[13];
      out.x = (cx / cw * 0.5 + 0.5) * W;
      out.y = (0.5 - cy / cw * 0.5) * H;
      out.w = cw;
      out.ok = true;
      return out;
    }
    function facing(x, y, z) { // on the camera's side of the globe
      return x * camPos.x + y * camPos.y + z * camPos.z > (x * x + y * y + z * z) * 1.0000005;
    }
    function distTo(x, y, z) {
      var dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z;
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    var P = { x: 0, y: 0, w: 1, ok: false }, WP = { x: 0, y: 0, z: 0 };

    function liftFor(item) {
      if (item.leaf) { var h = places.houseOf(item); return h.wallH + h.roofH + 3.2; }
      return Math.min(900, item.radius * 0.08);
    }

    /* world position of an orb (cached on the item: nodes and kids never move) */
    function worldOf(item, st) {
      if (item._wx === undefined) {
        places.worldOf(item, liftFor(item), WP);
        item._wx = WP.x; item._wy = WP.y; item._wz = WP.z;
      }
      if (st) { st.wx = item._wx; st.wy = item._wy; st.wz = item._wz; return st; }
      return { wx: item._wx, wy: item._wy, wz: item._wz };
    }

    /* ------------------------------------------------------------ the cut */

    var want = [], budget = 0, VB = {};
    /* vb: the visible ground box + camera position in this city's layout metres (places.viewInLayout) */
    function visit(node, vb) {
      if (node.x1 < vb.x0 || node.x0 > vb.x1 || node.y1 < vb.y0 || node.y0 > vb.y1) return;
      var nx = vb.cx < node.x0 ? node.x0 : (vb.cx > node.x1 ? node.x1 : vb.cx);
      var ny = vb.cy < node.y0 ? node.y0 : (vb.cy > node.y1 ? node.y1 : vb.cy);
      var ddx = nx - vb.cx, ddy = ny - vb.cy;
      var d = Math.sqrt(ddx * ddx + ddy * ddy + vb.cz * vb.cz);
      var rpx = node.radius * focal / Math.max(1, d);
      var small = node.count <= places.LEAF_MAX;
      var on = expanded.has(node.id);
      var split = on ? rpx > (small ? LEAF_MERGE_PX : MERGE_PX) : rpx > (small ? LEAF_SPLIT_PX : SPLIT_PX);
      if (split) {
        var kids = null;
        if (on || budget > 0) {
          if (!on) budget--;
          kids = places.children(node);
        }
        if (kids) {
          expanded.add(node.id);
          for (var i = 0; i < kids.length; i++) {
            if (kids[i].leaf) pushLeaf(kids[i]);
            else visit(kids[i], vb);
          }
          return;
        }
      }
      if (on) collapse(node.id);
      want.push(node);
    }

    function pushLeaf(kid) {
      var w = worldOf(kid, null);
      if (!facing(w.wx, w.wy, w.wz)) return;
      project(w.wx, w.wy, w.wz, P);
      if (!P.ok || P.x < -60 || P.x > W + 60 || P.y < -60 || P.y > H + 60) return;
      want.push(kid);
    }

    function collapse(id) {
      expanded.delete(id);
      var prefix = id.charAt(id.length - 1) === '/' ? id : id + '.';
      expanded.forEach(function (e) { if (e.indexOf(prefix) === 0) expanded.delete(e); });
    }

    function ruralInView(view) {
      var radiusKm = view.span / 1000 * 1.8 + 5;
      var dLat = radiusKm / 111, dLon = radiusKm / (111 * Math.max(0.15, Math.cos(view.lat * geo.D2R)));
      var key = Math.round(view.lat / dLat * 4) + ':' + Math.round(view.lon / dLon * 4) + ':' + Math.round(Math.log(view.span) * 3);
      if (ruralCache.key !== key) {
        var lo0 = geo.wrapLon(view.lon - dLon), lo1 = geo.wrapLon(view.lon + dLon);
        ruralCache.key = key;
        ruralCache.list = places.ruralIn(view.lat - dLat, view.lat + dLat, lo0, lo1, 1500);
      }
      return ruralCache.list;
    }

    /* ------------------------------------------------------------ update + draw */

    var spanNow = 1e7;
    function update(view, camera, t, dt, state) {
      dt = Math.min(dt || 0.016, 0.05);
      lastT = t;
      spanNow = view.span;
      var e = M, pm = camera.projectionMatrix.elements, vm = camera.matrixWorldInverse.elements;
      for (var r = 0; r < 4; r++) {
        for (var c = 0; c < 4; c++) {
          e[c * 4 + r] = pm[r] * vm[c * 4] + pm[4 + r] * vm[c * 4 + 1] + pm[8 + r] * vm[c * 4 + 2] + pm[12 + r] * vm[c * 4 + 3];
        }
      }
      camPos.x = camera.position.x; camPos.y = camera.position.y; camPos.z = camera.position.z;
      focal = H / (2 * Math.tan(camera.fov * geo.D2R / 2));

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      hits.length = 0;

      var span = view.span;
      grantedCities = state.granted && state.granted.size ? state.granted : null;
      var showClusters = state.landReady && span < CLUSTER_SPAN;
      var clusterFade = geo.smoothstep(CLUSTER_SPAN, CLUSTER_SPAN * 0.72, span);

      want.length = 0;
      budget = EXPAND_BUDGET;
      if (showClusters) {
        var cities = places.cities();
        for (var i = 0; i < cities.length; i++) {
          var city = cities[i];
          geo.ecef(city.lat, city.lon, WP);
          if (!facing(WP.x, WP.y, WP.z)) continue;
          if (distTo(WP.x, WP.y, WP.z) > view.dist * 4 + 60e3) continue;
          var root = places.rootOf(city);
          visit(root, places.viewInLayout(city, view, VB));
        }
        var rural = ruralInView(view);
        for (var k = 0; k < rural.length; k++) pushLeaf(rural[k]);
        if (view.lat > 88.5) { var elves = places.northPole().elves; for (var e = 0; e < elves.length; e++) pushLeaf(elves[e]); }
      } else if (expanded.size) expanded.clear();

      reconcile(t, dt);
      if (span < 3.5e6 && span > CLUSTER_SPAN * 0.7) drawCityLabels(view, geo.smoothstep(3.5e6, 2.2e6, span) * (1 - clusterFade * 0.999));
      drawWorkshop(view, t);
      drawStars(view, state.stars, t);
      drawStates(view, t, dt, clusterFade, state.stars);
      drawBursts(t);
      if (state.plane) drawPlane(state.plane, t);
    }

    /* match the wanted cut against live states: births spring from an ancestor, deaths coalesce into one */
    function reconcile(t, dt) {
      var i, id, st;
      var wantIds = new Set();
      for (i = 0; i < want.length; i++) wantIds.add(want[i].id);
      states.forEach(function (s) { s.wasAlive = !s.dying; });
      for (i = 0; i < want.length; i++) {
        var item = want[i];
        id = item.id;
        st = states.get(id);
        if (st && !st.dying) { st.seen = t; continue; }
        if (st && st.dying) { st.dying = false; st.seen = t; continue; }
        var origin = null, a = parentId(id);
        while (a) {
          var ps = states.get(a);
          if (ps && ps.wasAlive) { origin = ps; break; }
          a = parentId(a);
        }
        st = { item: item, born: t, p: origin ? 0 : 1, v: 0, alpha: origin ? 0.2 : 0, dying: false, origin: !!origin, seen: t };
        if (origin) { st.awx = origin.wx; st.awy = origin.wy; st.awz = origin.wz; }
        worldOf(item, st);
        states.set(id, st);
      }
      states.forEach(function (s, sid) {
        if (wantIds.has(sid) || s.dying) return;
        // merging back: coalesce into the nearest visible ancestor, else fade where it is
        var a2 = parentId(sid), target = null;
        while (a2) { if (wantIds.has(a2)) { target = states.get(a2); break; } a2 = parentId(a2); }
        s.dying = true; s.diedAt = t; s.into = !!target; s.origin = false;
        if (target) {
          s.awx = target.wx; s.awy = target.wy; s.awz = target.wz;
          if (target.born === t) { target.p = 1; target.alpha = 0.35; target.origin = false; } // parent reappears in place
        }
      });
    }

    function springStep(s, target, dt, k, c) {
      var steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
      for (var i = 0; i < steps; i++) {
        var acc = k * (target - s.p) - c * s.v;
        s.v += acc * h; s.p += s.v * h;
      }
    }

    var P2 = { x: 0, y: 0, w: 1, ok: false }, P3 = { x: 0, y: 0, w: 1, ok: false };

    function drawStates(view, t, dt, clusterFade, stars) {
      var order = [];
      states.forEach(function (s, id) {
        // animation
        if (s.dying) {
          var age = t - s.diedAt;
          if (s.into) springStep(s, 0, dt, 260, 32); else s.p = 1;
          s.alpha = Math.max(0, s.alpha - dt / (s.into ? 0.38 : 0.22));
          if (s.alpha <= 0.01 || age > 1.2) { states.delete(id); return; }
        } else {
          if (reduced) { s.p = 1; s.v = 0; } else springStep(s, 1, dt, 150, 13.5);
          s.alpha = Math.min(1, s.alpha + dt / 0.22);
        }
        project(s.wx, s.wy, s.wz, P);
        if (!P.ok || !facing(s.wx, s.wy, s.wz)) return;
        var x = P.x, y = P.y;
        if ((s.dying ? s.into : s.origin) && s.awx !== undefined) {
          project(s.awx, s.awy, s.awz, P2);
          if (P2.ok) {
            s.ox = P2.x; s.oy = P2.y;
            x = P2.x + (P.x - P2.x) * s.p;
            y = P2.y + (P.y - P2.y) * s.p;
          }
        }
        s.x = x; s.y = y;
        order.push(s);
      });

      // filaments first (under the orbs)
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (var i = 0; i < order.length; i++) {
        var s = order[i];
        if (s.dying || !s.origin || s.ox === undefined) continue;
        var age = t - s.born;
        if (age > 1.1) continue;
        var f = 1 - age / 1.1;
        g.strokeStyle = rgba(C.filament, 0.55 * f * f);
        g.lineWidth = 1.3;
        g.setLineDash([Math.max(1, 14 * f), 3 + 22 * (1 - f)]);
        g.lineDashOffset = -age * 40;
        g.beginPath();
        g.moveTo(s.ox, s.oy);
        g.lineTo(s.x, s.y);
        g.stroke();
      }
      g.setLineDash([]);
      g.restore();

      // orbs, biggest first so small ones stay on top
      order.sort(function (a, b) { return b.item.count - a.item.count; });
      for (var j = 0; j < order.length; j++) {
        var st = order[j], it = st.item;
        var a = st.alpha * clusterFade;
        if (a <= 0.01) continue;
        if (it.leaf) drawSpark(st, a, t, !!stars[it.id]);
        else drawOrb(st, a, t);
      }
    }

    function orbRadius(count) { return 7.5 + 2.15 * Math.log(Math.max(1, count)) / Math.LN10; }

    function drawOrb(s, a, t) {
      var it = s.item, r = orbRadius(it.count);
      var hov = hoverId === it.id;
      var scale = hov ? 1.14 : 1;
      if (!s.dying && s.p < 1.2) scale *= 0.55 + 0.45 * Math.min(1.15, s.p);
      r *= scale;
      var breathe = reduced ? 1 : 1 + 0.05 * Math.sin(t * 1.6 + (it.cx || 0) * 0.001);
      g.save();
      g.globalAlpha = a;
      g.globalCompositeOperation = 'lighter';
      var gs = r * 5.2 * breathe;
      g.drawImage(glow, s.x - gs / 2, s.y - gs / 2, gs, gs);
      g.restore();

      g.save();
      g.globalAlpha = a;
      var granted = isGranted(it);
      // painted at its resting size in half-pixel steps and scaled while it pops in, so the painted orb is reused
      // (see orbSprite) instead of a fresh one painted every frame of the pop for every orb
      var rs = Math.round(r / (scale / (hov ? 1.14 : 1)) * 2) / 2;
      var spr = orbSprite(rs, granted, fmtCount(it.count)), sh = spr.half * r / rs;
      g.drawImage(spr, s.x - sh, s.y - sh, sh * 2, sh * 2);
      if (granted) drawGrantRing(s.x, s.y, r, t);
      if (hov) {
        g.strokeStyle = rgba(C.orbCore, 0.9);
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(s.x, s.y, r + 4, 0, Math.PI * 2); g.stroke();
      }
      if (it.depth === 0) {
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '600 13px ' + SERIF;
        g.fillStyle = rgba(C.label, 0.95);
        g.shadowColor = C.labelShadow; g.shadowBlur = 6;
        g.fillText(it.city.name, s.x, s.y + r + 13);
        if (granted) drawGrantedTag(s.x, s.y + r + 28);
        g.shadowBlur = 0;
      }
      g.restore();
      if (a > 0.5 && !s.dying) hits.push({ item: it, x: s.x, y: s.y, r: r + 6 });
    }

    /* An orb (shaded ball + its count) painted once per size/colour/label and reused: hundreds of orbs share a
     * handful of these instead of each building a gradient and laying out text every frame. */
    var orbSprites = new Map(), orbSpriteDpr = 0;
    function orbSprite(r, granted, label) {
      if (orbSpriteDpr !== dpr || orbSprites.size > 600) { orbSprites.clear(); orbSpriteDpr = dpr; }
      var key = r + (granted ? 'g' : 'o') + label, c = orbSprites.get(key);
      if (c) return c;
      var half = Math.ceil(r + 1.5), px = Math.ceil(half * 2 * dpr);
      c = document.createElement('canvas');
      c.width = c.height = px; c.half = half;
      var x = c.getContext('2d');
      x.setTransform(px / (half * 2), 0, 0, px / (half * 2), 0, 0);
      var grad = x.createRadialGradient(half - r * 0.35, half - r * 0.4, r * 0.1, half, half, r);
      grad.addColorStop(0, rgba(C.orbCore, 1));
      grad.addColorStop(0.55, rgba(granted ? C.starGold : C.orb, 1));
      grad.addColorStop(1, rgba(granted ? C.gold : C.orb, granted ? 0.95 : 0.92));
      x.fillStyle = grad;
      x.beginPath(); x.arc(half, half, r, 0, Math.PI * 2); x.fill();
      var fs = Math.max(8.5, Math.min(13, r * (label.length > 3 ? 0.66 : 0.8)));
      x.font = '700 ' + fs.toFixed(1) + 'px ' + SANS;
      x.fillStyle = rgba(C.orbInk, 0.92);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(label, half, half + 0.5);
      if (!document.fonts || document.fonts.status === 'loaded') orbSprites.set(key, c);   // repaint until the font is in
      return c;
    }

    function drawSpark(s, a, t, starred) {
      var it = s.item, hov = hoverId === it.id, sel = selectedId === it.id;
      var tw = reduced ? 1 : 0.82 + 0.18 * Math.sin(t * (it.rural ? 2.2 : 1.7) + (it.seed % 100) * 0.37);
      var r = (it.rural ? 4.6 : 3.8) * (hov || sel ? 1.35 : 1);
      if (!s.dying && s.p < 1.2) r *= 0.5 + 0.5 * Math.min(1.15, s.p);
      g.save();
      g.globalAlpha = a;
      g.globalCompositeOperation = 'lighter';
      var gs = r * (it.rural ? 9 : 7) * tw;
      g.drawImage(sparkGlow, s.x - gs / 2, s.y - gs / 2, gs, gs);
      g.restore();
      g.save();
      g.globalAlpha = a;
      if (starred) drawStarShape(s.x, s.y, r * 3.1, r * 0.9, t, 1);
      if (isGranted(it)) drawGrantRing(s.x, s.y, r + 1.5, t);
      g.fillStyle = rgba(C.orbCore, 1);
      g.beginPath(); g.arc(s.x, s.y, r * 0.62, 0, Math.PI * 2); g.fill();
      if (!sel && (it.rural || spanNow < 2500)) { // a thin gold ring says "this one is a kid, click me" (not a lamp)
        g.strokeStyle = rgba(C.starGold, 0.7);
        g.lineWidth = 1.2;
        g.beginPath(); g.arc(s.x, s.y, r + 2.6, 0, Math.PI * 2); g.stroke();
      }
      if (sel) {
        g.strokeStyle = rgba(C.orbCore, 0.85);
        g.lineWidth = 1.4;
        var pr = r + 6 + (reduced ? 0 : 2 * Math.sin(t * 3));
        g.beginPath(); g.arc(s.x, s.y, pr, 0, Math.PI * 2); g.stroke();
      }
      g.restore();
      if (a > 0.5 && !s.dying) hits.push({ item: it, x: s.x, y: s.y, r: Math.max(12, r + 9) });
    }

    /* "Granted": Santa Tracker delivered to this city. A slowly turning ring of gold dashes around the orb. */
    function drawGrantRing(x, y, r, t) {
      g.save();
      g.strokeStyle = rgba(C.starGold, 0.95);
      g.lineWidth = 1.6;
      g.setLineDash([3.2, 3.4]);
      g.lineDashOffset = reduced ? 0 : -t * 6;
      g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(C.gold, 0.35);
      g.lineWidth = 3;
      g.beginPath(); g.arc(x, y, r + 1.5, 0, Math.PI * 2); g.stroke();
      g.restore();
    }

    function drawGrantedTag(x, y) {
      g.save();
      g.shadowBlur = 0;
      g.font = '700 9.5px ' + SANS;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      var label = 'GRANTED', w = g.measureText(label).width + 14;
      g.fillStyle = rgba(C.orbInk, 0.78);
      g.beginPath();
      if (g.roundRect) g.roundRect(x - w / 2, y - 8, w, 16, 8); else g.rect(x - w / 2, y - 8, w, 16);
      g.fill();
      g.strokeStyle = rgba(C.starGold, 0.9); g.lineWidth = 1; g.stroke();
      g.fillStyle = rgba(C.starGold, 1);
      g.fillText(label, x, y + 0.5);
      g.restore();
    }

    function drawStarShape(x, y, outer, inner, t, a) {
      var rot = reduced ? 0 : t * 0.35;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha *= a;
      g.fillStyle = rgba(C.starGold, 0.85);
      g.beginPath();
      for (var i = 0; i < 8; i++) {
        var ang = rot + i * Math.PI / 4, rr = i % 2 === 0 ? outer : inner;
        var px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
      g.drawImage(sparkGlow, x - outer, y - outer, outer * 2, outer * 2);
      g.restore();
    }

    /* granted wishes seen from far away: tiny golden stars (unless the kid's own spark is showing) */
    function drawStars(view, stars, t) {
      var ids = Object.keys(stars);
      if (!ids.length) return;
      var size = view.span > 2e6 ? 5 : 6.5;
      for (var i = 0; i < ids.length; i++) {
        var st = states.get(ids[i]);
        if (st && !st.dying) continue;
        var ll = stars[ids[i]];
        geo.ecef(ll[0], ll[1], WP);
        if (!facing(WP.x, WP.y, WP.z)) continue;
        project(WP.x, WP.y, WP.z, P3);
        if (!P3.ok || P3.x < -20 || P3.x > W + 20 || P3.y < -20 || P3.y > H + 20) continue;
        g.save();
        drawStarShape(P3.x, P3.y, size, size * 0.3, t + i, 0.9);
        g.restore();
      }
    }

    /* Santa's workshop on top of the world: a little glowing toy factory you can click to visit. It hands over
     * to the real 3D village once you are close enough to see it. */
    var WP2 = { x: 0, y: 0, z: 0 };
    function workshopAnchor(out) {
      var P = places.northPole();
      return places.localToWorld(P.frame, P.landing.x, P.landing.y, P.landing.h, out);
    }

    function drawWorkshop(view, t) {
      var span = view.span;
      var amt = geo.smoothstep(1400, 4200, span);
      if (amt <= 0.01) return;
      workshopAnchor(WP2);
      var P = places.northPole(), base = places.localToWorld(P.frame, 0, 0, 0, WP);
      if (!facing(base.x, base.y, base.z)) return;
      project(WP2.x, WP2.y, WP2.z, P3);
      if (!P3.ok || P3.x < -80 || P3.x > W + 80 || P3.y < -80 || P3.y > H + 80) return;
      var since = t - pulseAt, pulse = since < 1.4 ? Math.sin(Math.min(1, since / 1.4) * Math.PI) : 0;
      var hov = hoverId === WORKSHOP.id;
      var s = (17 + 7 * (1 - geo.smoothstep(4e5, 8e6, span))) * (1 + pulse * 0.35) * (hov ? 1.1 : 1);
      var x = P3.x, y = P3.y;
      g.save();
      g.globalAlpha = amt;
      g.globalCompositeOperation = 'lighter';
      var gl = s * (4.2 + pulse * 3) * (reduced ? 1 : 1 + 0.06 * Math.sin(t * 1.3));
      g.drawImage(glow, x - gl / 2, y - s * 0.55 - gl / 2, gl, gl);
      g.restore();

      g.save();
      g.globalAlpha = amt;
      g.translate(x, y);
      g.lineJoin = 'round';
      // snowy mound
      g.fillStyle = rgba(C.snow, 0.92);
      g.beginPath(); g.ellipse(0, 0, s * 1.15, s * 0.22, 0, 0, Math.PI * 2); g.fill();
      // the hall
      var hw = s * 0.95, hh = s * 0.5, top = -hh;
      g.fillStyle = rgba(C.skyWall, 1);
      g.fillRect(-hw, top, hw * 2, hh);
      // roof: wide gable in candy red with snow on the ridge
      g.fillStyle = rgba(C.candy, 1);
      g.beginPath(); g.moveTo(-hw * 1.12, top + 0.5); g.lineTo(0, top - s * 0.42); g.lineTo(hw * 1.12, top + 0.5); g.closePath(); g.fill();
      g.strokeStyle = rgba(C.snow, 0.95); g.lineWidth = Math.max(1, s * 0.07);
      g.beginPath(); g.moveTo(-hw * 0.7, top - s * 0.16); g.lineTo(0, top - s * 0.42); g.lineTo(hw * 0.7, top - s * 0.16); g.stroke();
      // the clock tower in the middle, with the star on top
      var tw = s * 0.26, th = s * 0.5, tt = top - s * 0.3 - th;
      g.fillStyle = rgba(C.skyWall2, 1);
      g.fillRect(-tw / 2, tt, tw, th);
      g.fillStyle = rgba(C.candy, 1);
      g.beginPath(); g.moveTo(-tw * 0.75, tt); g.lineTo(0, tt - s * 0.32); g.lineTo(tw * 0.75, tt); g.closePath(); g.fill();
      g.fillStyle = rgba(C.window, 1);
      g.beginPath(); g.arc(0, tt + th * 0.4, tw * 0.28, 0, Math.PI * 2); g.fill();
      // windows: two rows of warm light, and the big doors
      var n = 4, ww = hw * 2 / (n * 2 + 1);
      for (var r = 0; r < 2; r++) {
        for (var i = 0; i < n; i++) {
          var wx = -hw + ww * (i * 2 + 1) + (i >= n / 2 ? ww * 0.6 : -ww * 0.6) * 0.5;
          g.fillStyle = rgba(C.window, 0.95);
          g.fillRect(wx, top + hh * (0.16 + r * 0.42), ww * 0.85, hh * 0.24);
        }
      }
      g.fillStyle = rgba(C.door1, 1);
      g.fillRect(-ww * 0.55, -hh * 0.46, ww * 1.1, hh * 0.46);
      g.restore();

      g.save();
      g.globalAlpha = amt;
      drawStarShape(x, y + tt - s * 0.38, s * 0.3 * (1 + pulse * 0.5), s * 0.08, t * 0.4, 1);
      g.restore();
      if (pulse > 0) {
        g.save();
        g.globalAlpha = amt * (1 - since / 1.4) * 0.9;
        g.strokeStyle = rgba(C.starGold, 1); g.lineWidth = 2;
        g.beginPath(); g.arc(x, y - s * 0.4, s * (1 + since * 2.4), 0, Math.PI * 2); g.stroke();
        g.restore();
      }
      if (hov || span < 2.2e6) {
        g.save();
        g.globalAlpha = amt * (hov ? 1 : 0.85);
        g.font = '600 12.5px ' + SERIF; g.textAlign = 'center'; g.textBaseline = 'top';
        g.shadowColor = C.labelShadow; g.shadowBlur = 6;
        g.fillStyle = rgba(C.label, 1);
        g.fillText("Santa's Workshop", x, y + s * 0.32);
        g.restore();
      }
      if (amt > 0.5) hits.push({ item: WORKSHOP, x: x, y: y - s * 0.45, r: s * 1.2 });
    }

    /* The paper airplane carrying a wish to the workshop. plane = { x, y, z, trail: [[x, y, z], ...], a } (world). */
    var PP = { x: 0, y: 0, w: 1, ok: false };
    function drawPlane(plane, t) {
      var a = plane.a === undefined ? 1 : plane.a;
      if (a <= 0.01) return;
      var tr = plane.trail || [];
      // sparkle trail
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < tr.length; i++) {
        var p = tr[i];
        if (!facing(p[0], p[1], p[2])) continue;
        project(p[0], p[1], p[2], PP);
        if (!PP.ok) continue;
        var f = (i + 1) / tr.length, sz = 2 + 7 * f;
        g.globalAlpha = a * f * 0.8;
        g.drawImage(sparkGlow, PP.x - sz, PP.y - sz, sz * 2, sz * 2);
      }
      g.restore();
      project(plane.x, plane.y, plane.z, P3);
      if (!P3.ok) return;
      var hx = 1, hy = 0;
      if (tr.length) {
        var last = tr[Math.max(0, tr.length - 3)];
        project(last[0], last[1], last[2], PP);
        if (PP.ok) { hx = P3.x - PP.x; hy = P3.y - PP.y; }
      }
      var len = Math.sqrt(hx * hx + hy * hy);
      var ang = len > 0.5 ? Math.atan2(hy, hx) : (plane.ang || -Math.PI / 2);
      plane.ang = ang;
      var s = 13;
      g.save();
      g.globalAlpha = a;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(glow, P3.x - s * 2.2, P3.y - s * 2.2, s * 4.4, s * 4.4);
      g.globalCompositeOperation = 'source-over';
      g.translate(P3.x, P3.y);
      g.rotate(ang);
      g.lineJoin = 'round';
      // two wings and the fold, like a real folded sheet seen from above
      g.fillStyle = rgba(C.trim, 1);
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.75, -s * 0.62); g.lineTo(-s * 0.42, 0); g.closePath(); g.fill();
      g.fillStyle = rgba(C.wall2, 1);
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.42, 0); g.lineTo(-s * 0.75, s * 0.62); g.closePath(); g.fill();
      g.strokeStyle = rgba(C.orbInk, 0.45); g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.42, 0); g.stroke();
      g.restore();
    }

    /* Cities stage: names beside the little skylines, biggest first, no overlaps */
    function drawCityLabels(view, amt) {
      if (amt <= 0.01) return;
      var cities = places.cities(), boxes = [], list = [];
      for (var i = 0; i < cities.length; i++) {
        var c = cities[i];
        geo.ecef(c.lat, c.lon, WP);
        if (!facing(WP.x, WP.y, WP.z)) continue;
        project(WP.x, WP.y, WP.z, P3);
        if (!P3.ok || P3.x < 0 || P3.x > W || P3.y < 0 || P3.y > H) continue;
        list.push({ c: c, x: P3.x, y: P3.y });
      }
      list.sort(function (a, b) { return b.c.kids - a.c.kids; });
      g.save();
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (var j = 0; j < list.length && boxes.length < 40; j++) {
        var it = list[j], big = it.c.kids >= 90000;
        g.font = (big ? '600 13px ' : '500 11.5px ') + SERIF;
        var wkey = (big ? 'b:' : 's:') + it.c.name, tw = labelWidths[wkey];
        if (tw === undefined) tw = labelWidths[wkey] = g.measureText(it.c.name).width;
        var bx = { x0: it.x - tw / 2 - 4, x1: it.x + tw / 2 + 4, y0: it.y + 8, y1: it.y + 26 };
        var clash = false;
        for (var b = 0; b < boxes.length; b++) {
          var o = boxes[b];
          if (bx.x0 < o.x1 && bx.x1 > o.x0 && bx.y0 < o.y1 && bx.y1 > o.y0) { clash = true; break; }
        }
        if (clash) continue;
        boxes.push(bx);
        var gr = !!(grantedCities && grantedCities.has(it.c.id));
        g.globalAlpha = amt * (big || gr ? 0.95 : 0.75);
        g.shadowColor = C.labelShadow; g.shadowBlur = 5;
        g.fillStyle = rgba(gr ? C.starGold : C.label, 1);
        g.fillText(it.c.name, it.x, it.y + 9);
        if (gr) { drawGrantedTag(it.x, it.y + 34); bx.y1 += 18; }
      }
      g.restore();
    }

    function drawBursts(t) {
      for (var i = bursts.length - 1; i >= 0; i--) {
        var b = bursts[i], age = t - b.t;
        if (age > 1.2) { bursts.splice(i, 1); continue; }
        var st = states.get(b.id);
        if (!st || st.x === undefined) continue;
        var f = age / 1.2;
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (var k = 0; k < 10; k++) {
          var ang = k * Math.PI / 5 + 0.3, dist = 8 + 46 * (1 - Math.pow(1 - f, 3));
          var x = st.x + Math.cos(ang) * dist, y = st.y + Math.sin(ang) * dist;
          g.globalAlpha = (1 - f) * 0.9;
          g.drawImage(sparkGlow, x - 6, y - 6, 12, 12);
        }
        g.globalAlpha = (1 - f) * 0.8;
        g.strokeStyle = rgba(C.starGold, 1);
        g.lineWidth = 2 * (1 - f) + 0.5;
        g.beginPath(); g.arc(st.x, st.y, 10 + 40 * f, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }

    /* ------------------------------------------------------------ queries */

    function hit(px, py) {
      var best = null, bd = Infinity;
      for (var i = hits.length - 1; i >= 0; i--) {
        var h = hits[i], dx = px - h.x, dy = py - h.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= h.r && d < bd) { bd = d; best = h; }
      }
      return best ? { item: best.item, x: best.x, y: best.y, r: best.r } : null;
    }

    function locate(id) {
      for (var i = 0; i < hits.length; i++) if (hits[i].item.id === id) return hits[i];
      return null;
    }

    /* View size at which a cluster blooms (its radius reaches the split size on screen). */
    function splitSpan(node, w, h) {
      var px = node.count <= places.LEAF_MAX ? LEAF_SPLIT_PX : SPLIT_PX;
      return node.radius * Math.min(w, h) / px;
    }

    function resize(w, h, ratio) {
      W = w; H = h; dpr = ratio;
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
    }

    return {
      update: update,
      hit: hit,
      locate: locate,
      splitSpan: splitSpan,
      resize: resize,
      setHover: function (id) { hoverId = id; },
      setSelected: function (id) { selectedId = id; },
      grant: function (id, on) { if (on) bursts.push({ id: id, t: lastT }); },
      workshopPulse: function () { pulseAt = lastT; },
      workshopAt: function (out) { return workshopAnchor(out || { x: 0, y: 0, z: 0 }); },
      debug: function () { return { states: states.size, expanded: expanded.size, hits: hits.map(function (h) { return { id: h.item.id, x: Math.round(h.x), y: Math.round(h.y), count: h.item.count }; }) }; },
      dispose: function () { states.clear(); expanded.clear(); hits.length = 0; g.clearRect(0, 0, canvas.width, canvas.height); }
    };
  }

  NWG.Bloom = Bloom;
})();
