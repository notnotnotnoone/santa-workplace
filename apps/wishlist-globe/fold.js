/* apps/wishlist-globe/fold.js: the kid's letter folds itself into a paper airplane, then darts off.
 *
 * Real origami, seen from above: the sheet is cut into flat pieces along its fold lines, and every fold is a
 * true 3D rotation about its crease (with a touch of perspective), so flaps lift, swing over and land flat.
 * The classic dart: both top corners to the middle, the new edges to the middle again, then a soft fold
 * down the spine. The front of each piece shows the letter itself (painted from the card), the back is plain.
 *
 * NWG.Fold({ canvas, paper, colors, to: () => {x, y}, size }) -> { step(dt) -> done, cancel() }
 */
(function () {
  'use strict';

  var NWG = window.NoelWishlistGlobe = window.NoelWishlistGlobe || {};
  if (NWG.Fold) return;

  var R2 = Math.SQRT1_2, T225 = Math.tan(Math.PI / 8);                 // 22.5 degrees: the second fold
  var TIMES = { lift: 0.2, f1: 0.42, f2: 0.42, f3: 0.3, launch: 0.55 };  // seconds per beat
  var SPINE = 1.2;                                                        // how far the spine fold closes (rad)

  function ease(x) { x = x < 0 ? 0 : (x > 1 ? 1 : x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function easeIn(x) { x = x < 0 ? 0 : (x > 1 ? 1 : x); return x * x * x; }

  /* -------------------------------------------------- geometry: pieces of the left half (x <= 0) */

  // rotate p (x, y, z) about the axis through o (in the z = 0 plane) along unit u (ux, uy, 0) by angle a
  function rot(p, o, u, a) {
    var x = p[0] - o[0], y = p[1] - o[1], z = p[2], c = Math.cos(a), s = Math.sin(a);
    var d = x * u[0] + y * u[1];                                   // along the axis (unchanged)
    var px = x - d * u[0], py = y - d * u[1];                      // perpendicular part, in the plane
    var nx = -u[1], ny = u[0];                                     // in-plane normal
    var w = px * nx + py * ny;                                     // signed distance from the crease
    // (w, z) turns in the plane spanned by the normal and +z
    var w2 = w * c - z * s, z2 = w * s + z * c;
    return [o[0] + d * u[0] + nx * w2, o[1] + d * u[1] + ny * w2, z2];
  }

  // keep the part of poly where f(v) has sign `side` (Sutherland-Hodgman against one line)
  function clip(poly, f, side) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a) * side, fb = f(b) * side;
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { var t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out.length >= 3 ? out : null;
  }

  /* The folds, each in the coordinates the sheet has once every earlier fold is done. sign: which side moves.
   * The sheet: x from -1 to 1, y from 0 (top edge) to H; this builds the left half, the right is its mirror. */
  function buildPieces(H) {
    var folds = [
      { o: [0, 0], u: [-R2, R2], probe: [-1, 0.05] },                                  // top corner to the middle
      { o: [0, 0], u: [-Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)], probe: [-1, 1.2] } // that edge to the middle again
    ];
    var pieces = [{ poly: [[0, 0], [0, H], [-1, H], [-1, 0]], folds: [] }];
    folds.forEach(function (F, k) {
      var nx = -F.u[1], ny = F.u[0];
      var sideOf = function (q) { return (q[0] - F.o[0]) * nx + (q[1] - F.o[1]) * ny; };
      var moving = sideOf(F.probe) > 0 ? 1 : -1;
      var next = [];
      pieces.forEach(function (P) {
        // where this piece sits once the earlier folds are done (flat), as a function of its own coordinates
        var f = function (v) { var q = place(P, [v[0], v[1], 0], folds, k, null); return sideOf(q); };
        var a = clip(P.poly, f, moving), b = clip(P.poly, f, -moving);
        if (a) next.push({ poly: a, folds: P.folds.concat([k]) });
        if (b) next.push({ poly: b, folds: P.folds.slice() });
      });
      pieces = next;
    });
    return { pieces: pieces, folds: folds };
  }

  // a sheet point through the folds this piece takes part in (angles[k], or a full fold for k < upto)
  function place(P, p, folds, upto, angles) {
    for (var k = 0; k < folds.length; k++) {
      if (P.folds.indexOf(k) < 0) continue;
      var a = angles ? angles[k] : (k < upto ? Math.PI : 0);
      if (!a) continue;
      var F = folds[k];
      p = rot(p, [F.o[0], F.o[1]], F.u, a);
    }
    return p;
  }

  /* -------------------------------------------------- the letter, painted onto a texture */

  function paintLetter(paper, colors, scale) {
    var r = paper.getBoundingClientRect();
    var w = Math.max(2, Math.round(r.width * scale)), h = Math.max(2, Math.round(r.height * scale));
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.scale(scale, scale);
    var grad = g.createLinearGradient(0, 0, r.width * 0.35, r.height);
    grad.addColorStop(0, colors.paper); grad.addColorStop(1, colors.paper2);
    g.fillStyle = grad; g.fillRect(0, 0, r.width, r.height);
    g.fillStyle = colors.rule;
    for (var y = 6 + 33; y < r.height; y += 34) g.fillRect(0, y, r.width, 1);
    // every bit of writing on the card, at the spot and in the font it has there
    var els = paper.querySelectorAll('.wg-card-place span, .wg-card-first, .wg-card-age, .wg-letter-open, .wg-letter-list li, .wg-letter-note, .wg-letter-sign, .wg-card-meta');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt) continue;
      var er = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (er.bottom < r.top || er.top > r.bottom) continue;
      g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      g.fillStyle = cs.color;
      g.textBaseline = 'middle';
      var lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
      var x0 = er.left - r.left, top = er.top - r.top, maxW = er.width + 2;
      if (el.tagName === 'LI') { var n = Array.prototype.indexOf.call(el.parentNode.children, el) + 1; g.fillText(n + '.', x0 - parseFloat(cs.fontSize) * 1.1, top + lh / 2); }
      var words = txt.split(' '), line = '', row = 0;
      for (var k = 0; k <= words.length; k++) {
        var test = k < words.length ? (line ? line + ' ' + words[k] : words[k]) : null;
        if (test !== null && (g.measureText(test).width <= maxW || !line)) { line = test; continue; }
        g.fillText(line, x0, top + lh * row + lh / 2);
        row++; line = k < words.length ? words[k] : '';
      }
    }
    return { canvas: c, w: r.width, h: r.height, left: r.left, top: r.top };
  }

  /* -------------------------------------------------- the animation */

  NWG.Fold = function (opts) {
    var cv = opts.canvas, g = cv.getContext('2d'), colors = opts.colors;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var host = cv.getBoundingClientRect();
    cv.width = Math.round(host.width * dpr); cv.height = Math.round(host.height * dpr);
    var art = paintLetter(opts.paper, colors, dpr);
    var half = art.w / 2, H = art.h / half;                    // sheet units: half the paper's width is 1
    var geo = buildPieces(H), folds = geo.folds;
    var pieces = [];
    geo.pieces.forEach(function (P) {
      pieces.push({ poly: P.poly, folds: P.folds, mirror: 1 });
      pieces.push({ poly: P.poly.map(function (v) { return [-v[0], v[1]]; }), folds: P.folds, mirror: -1 });
    });
    var cx0 = art.left - host.left + half, cy0 = art.top - host.top;   // the sheet's top-middle, in canvas px
    var t = 0, total = TIMES.lift + TIMES.f1 + TIMES.f2 + TIMES.f3 + TIMES.launch, dead = false;
    var from = null;

    function beat(start, len) { return (t - start) / len; }

    // a 3D sheet point -> screen, given the current fold angles, the pose, and the light perspective
    function project(P, v, ang, spine, pose) {
      var q = [v[0] * P.mirror, v[1], 0];
      var qq = place({ folds: P.folds }, q, folds, 0, ang);
      q = [qq[0] * P.mirror, qq[1], qq[2]];
      // the spine: each half tips up about x = 0 (a valley fold, toward the viewer)
      var sp = rot(q, [0, 0], [0, P.mirror], spine);
      // sheet units -> pose (scale, spin about the sheet's middle, place)
      var px = sp[0] * pose.s, py = (sp[1] - pose.pivot) * pose.s, pz = sp[2] * pose.s;
      var persp = 900 / (900 - pz);
      px *= persp; py *= persp;
      var ca = Math.cos(pose.a), sa = Math.sin(pose.a);
      return [pose.x + px * ca - py * sa, pose.y + px * sa + py * ca, pz];
    }

    function frame() {
      var e1 = ease(beat(TIMES.lift, TIMES.f1)), e2 = ease(beat(TIMES.lift + TIMES.f1, TIMES.f2));
      var e3 = ease(beat(TIMES.lift + TIMES.f1 + TIMES.f2, TIMES.f3));
      var tl = TIMES.lift + TIMES.f1 + TIMES.f2 + TIMES.f3, el = beat(tl, TIMES.launch);
      var lift = ease(t / TIMES.lift);
      var ang = [Math.PI * e1, Math.PI * e2];
      // pose: the sheet lifts off the card a little smaller; the finished dart turns toward the house and goes
      var s1 = half * 0.72;
      var pose = { s: half + (s1 - half) * lift, pivot: H * 0.5, a: 0, x: cx0, y: cy0 + H * 0.5 * half - 18 * lift, fade: 1 };
      if (el > 0) {
        if (!from) {
          var dest = opts.to ? opts.to() : null;
          from = { x: pose.x, y: pose.y, tx: dest ? dest.x - host.left : pose.x, ty: dest ? dest.y - host.top : -80 };
        }
        var k = easeIn(el), dx = from.tx - from.x, dy = from.ty - from.y;
        pose.a = (Math.atan2(dy, dx) + Math.PI / 2) * ease(Math.min(1, el * 2.2));   // the nose (top edge) leads
        pose.x = from.x + dx * k; pose.y = from.y + dy * k;
        pose.s = s1 + ((opts.size || 24) / H - s1) * k;                              // ends as small as the globe's plane
        pose.fade = 1 - Math.max(0, (el - 0.85) / 0.15);
      }
      draw(ang, SPINE * e3, pose, lift);
    }

    function draw(ang, spine, pose, lift) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // stacking: each finished-past-halfway fold lifts its flaps on top, flipping their order (real paper)
      var order = pieces.slice();
      for (var k = 0; k < folds.length; k++) {
        if (ang[k] <= Math.PI / 2) continue;
        var still = [], moving = [];
        order.forEach(function (P) { (P.folds.indexOf(k) >= 0 ? moving : still).push(P); });
        order = still.concat(moving.reverse());
      }
      // a soft shadow under the sheet while it is held up
      var sh = project(pieces[0], [0, H * 0.5], ang, spine, pose);
      g.globalAlpha = 0.28 * lift * pose.fade;
      g.fillStyle = colors.shadow;
      g.beginPath(); g.ellipse(sh[0] + 6, sh[1] + 18, pose.s * 0.9, pose.s * H * 0.28, pose.a, 0, Math.PI * 2); g.fill();
      g.globalAlpha = pose.fade;
      var crease = Math.min(1, ang[0] / Math.PI * 1.5);   // creases show up as the paper starts folding
      for (var i = 0; i < order.length; i++) drawPiece(order[i], ang, spine, pose, crease);
      g.globalAlpha = 1;
    }

    function drawPiece(P, ang, spine, pose, crease) {
      var poly = P.poly, pts = [], n = poly.length, j;
      for (j = 0; j < n; j++) pts.push(project(P, poly[j], ang, spine, pose));
      // which way the piece faces: the sign of its screen area (the sheet starts face-up, counter-clockwise here)
      var area = 0;
      for (j = 0; j < n; j++) { var a = pts[j], b = pts[(j + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
      var src = 0;
      for (j = 0; j < n; j++) { var c0 = poly[j], c1 = poly[(j + 1) % n]; src += c0[0] * c1[1] - c1[0] * c0[1]; }
      var front = (area > 0) === (src > 0);
      // the affine that takes the paper texture's px onto the screen (from three of the piece's corners)
      // (the widest triangle of corners: clipping leaves corners in a straight line, which would map nothing)
      var bi = 0, bj = 1, bk = 2, best = -1, i1, i2, i3;
      for (i1 = 0; i1 < n; i1++) for (i2 = i1 + 1; i2 < n; i2++) for (i3 = i2 + 1; i3 < n; i3++) {
        var cr = Math.abs((poly[i2][0] - poly[i1][0]) * (poly[i3][1] - poly[i1][1]) - (poly[i3][0] - poly[i1][0]) * (poly[i2][1] - poly[i1][1]));
        if (cr > best) { best = cr; bi = i1; bj = i2; bk = i3; }
      }
      var u0 = tex(poly[bi]), u1 = tex(poly[bj]), u2 = tex(poly[bk]);
      var p0 = pts[bi], p1 = pts[bj], p2 = pts[bk];
      var du1 = u1[0] - u0[0], dv1 = u1[1] - u0[1], du2 = u2[0] - u0[0], dv2 = u2[1] - u0[1];
      var det = du1 * dv2 - du2 * dv1;
      g.save();
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (j = 1; j < n; j++) g.lineTo(pts[j][0], pts[j][1]);
      g.closePath();
      if (Math.abs(det) > 1e-6) {
        var ia = dv2 / det, ib = -du2 / det, ic = -dv1 / det, id = du1 / det;
        var dx1 = p1[0] - p0[0], dy1 = p1[1] - p0[1], dx2 = p2[0] - p0[0], dy2 = p2[1] - p0[1];
        var ma = dx1 * ia + dx2 * ic, mb = dy1 * ia + dy2 * ic, mc = dx1 * ib + dx2 * id, md = dy1 * ib + dy2 * id;
        var me = p0[0] - ma * u0[0] - mc * u0[1], mf = p0[1] - mb * u0[0] - md * u0[1];
        // light: pieces facing the viewer squarely are brightest; tilted ones darken a little
        var flat = Math.abs(area) / Math.max(1e-6, Math.abs(src) * pose.s * pose.s);
        g.save();
        g.clip();
        g.transform(ma, mb, mc, md, me, mf);
        if (front) g.drawImage(art.canvas, 0, 0, art.w, art.h);
        else { g.fillStyle = colors.back; g.fillRect(0, 0, art.w, art.h); }
        g.restore();
        var dim = (1 - Math.min(1, flat)) * 0.55 + (front ? 0 : 0.08);
        if (dim > 0.01) { g.fillStyle = colors.shade; g.globalAlpha *= dim; g.fill(); }
      }
      g.restore();
      // the crease edges, faintly
      g.save();
      g.strokeStyle = colors.crease; g.lineWidth = 0.7; g.globalAlpha *= 0.55 * crease;
      g.stroke();
      g.restore();
    }

    // sheet units -> texture px (left/top of the paper)
    function tex(v) { return [(v[0] + 1) * half, v[1] * half]; }

    frame();
    return {
      duration: total,
      step: function (dt) {
        if (dead) return true;
        t += dt;
        frame();
        return t >= total;
      },
      cancel: function () { dead = true; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); }
    };
  };
})();
