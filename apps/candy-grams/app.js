/*
 * apps/candy-grams/app.js
 * Candy Grams: the inside of a wax-sealed Candy Gram box.
 *
 * A starfield of people (offline: the North Pole elf network from elves.js).
 * Each Candy Gram shoots a candy-striped ribbon from sender to receiver and ties
 * them together, so friend groups physically pull into clusters. Anonymous grams
 * always come from the wax seal in the middle, never from the sender's star.
 *
 * Offline (judges): elves send grams on their own; click any star to read its notes,
 * or send it one from Santa. Live (stage-live branch): stage.js takes over the same
 * engine through `api` and never puts private note text on the big screen.
 */
(function () {
  'use strict';

  var APP_ID = 'candy-grams';
  var GROUPS = 5;
  var MAX_SENT = 3;            // grams per person
  var WORLD = 500;             // world radius that fits the view at zoom 1
  var STEP = 1 / 60;

  /* ---------------------------------------------------------------- helpers */

  var loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }
  function loadCss(id, href) {
    if (document.getElementById(id)) return;
    var l = document.createElement('link');
    l.id = id; l.rel = 'stylesheet'; l.href = href;
    document.head.appendChild(l);
  }
  function ensureCaveat() {
    if (typeof NOEL_FONTS !== 'object' || !NOEL_FONTS || !NOEL_FONTS.caveat) return;
    if (document.fonts && document.fonts.check('500 20px Caveat')) return;
    try {
      var face = new FontFace('Caveat', 'url(' + NOEL_FONTS.caveat + ') format("woff2")', { weight: '500' });
      face.load().then(function (f) { document.fonts.add(f); }).catch(function () {});
    } catch (e) { /* system serif fallback */ }
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  /* Geometric avatars, shared with stage.js and remote.js. */
  var SHAPES = {
    circle: '<circle cx="12" cy="12" r="8.5"/>',
    triangle: '<path d="M12 3.5 L20.5 19 L3.5 19 Z"/>',
    square: '<rect x="4.5" y="4.5" width="15" height="15" rx="2"/>',
    diamond: '<path d="M12 2.8 L21.2 12 L12 21.2 L2.8 12 Z"/>',
    hex: '<path d="M12 3 L19.8 7.5 V16.5 L12 21 L4.2 16.5 V7.5 Z"/>',
    star: '<path d="M12 2.8 L14.6 9 L21.2 9.4 L16.1 13.6 L17.8 20.2 L12 16.6 L6.2 20.2 L7.9 13.6 L2.8 9.4 L9.4 9 Z"/>'
  };
  var SHAPE_IDS = Object.keys(SHAPES);
  function shapeSvg(id) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (SHAPES[id] || SHAPES.circle) + '</svg>'; }
  window.__NOEL_CG_SHAPES = { svg: shapeSvg, ids: SHAPE_IDS };

  var CORNER = '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.1"><path d="M6 25 V9 Q6 6 9 6 H25"/><path d="M2 25 V5 Q2 2 5 2 H25" opacity=".5"/><circle cx="6" cy="6" r="1.6" fill="currentColor" stroke="none"/></svg>';
  var SEAL_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="var(--cg-wax)" d="M24 2.5c3 0 4.2 2.4 7 3.2 2.9.8 5.4-.6 7.4 1.4s.9 4.6 2 7.3c1 2.6 3.7 3.9 3.7 7.1 0 3.1-2.6 4.5-3.5 7.2-.9 2.8.4 5.4-1.6 7.5-2.1 2.1-4.8.8-7.5 1.9-2.7 1-4.1 3.9-7.5 3.9s-4.6-2.6-7.3-3.6c-2.7-1-5.4.4-7.5-1.7-2.1-2.1-.7-4.8-1.7-7.5C4.5 30.6 2 29.3 2 26c0-3.2 2.6-4.5 3.5-7.2.9-2.7-.4-5.3 1.6-7.4 2.1-2.1 4.7-.7 7.4-1.7C17.3 8.7 18.7 2.5 24 2.5Z"/><circle cx="24" cy="24.5" r="13.5" fill="none" stroke="var(--cg-wax-hi)" stroke-width="1.4"/><path fill="var(--cg-foil)" d="M24 14.6l2.6 6.1 6.6.5-5 4.3 1.6 6.4L24 28.4l-5.8 3.5 1.6-6.4-5-4.3 6.6-.5Z"/></svg>';
  var ICON = {
    replay: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 8a5.5 5.5 0 1 0 1.7-4"/><path d="M2.2 2.2v3.3h3.3"/></svg>',
    fit: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 5.5V2h3.5M14 5.5V2h-3.5M2 10.5V14h3.5M14 10.5V14h-3.5"/></svg>',
    prev: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>',
    next: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3 5 5-5 5"/></svg>',
    send: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.6l1.7 4 4.3.3-3.3 2.8 1 4.2L8 10.6l-3.7 2.3 1-4.2L2 5.9l4.3-.3Z"/></svg>',
    close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>'
  };

  /* ----------------------------------------------------------- the app */

  NOEL.registerApp({
    id: 'candy-grams',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });
      ensureCaveat();

      root.setAttribute('data-mode', 'offline');
      root.innerHTML =
        '<canvas class="cg-bg" aria-hidden="true"></canvas>' +
        '<canvas class="cg-sky" aria-label="A starfield of elves tied together by Candy Grams"></canvas>' +
        '<div class="cg-frame" aria-hidden="true">' +
          '<span class="cg-corner cg-corner--tl">' + CORNER + '</span>' +
          '<span class="cg-corner cg-corner--tr">' + CORNER + '</span>' +
          '<span class="cg-corner cg-corner--bl">' + CORNER + '</span>' +
          '<span class="cg-corner cg-corner--br">' + CORNER + '</span>' +
        '</div>' +
        '<header class="cg-head">' +
          '<h1 class="cg-title">The elf network</h1>' +
          '<p class="cg-sub"></p>' +
        '</header>' +
        '<nav class="cg-legend" aria-label="Groups"></nav>' +
        '<p class="cg-hint">Click any star to <b>open its Candy Grams</b></p>' +
        '<div class="cg-tools">' +
          '<button type="button" class="cg-tool cg-tool--fit" aria-label="Recenter">' + ICON.fit + '<span>Recenter</span></button>' +
          '<button type="button" class="cg-tool cg-tool--replay">' + ICON.replay + '<span>Replay</span></button>' +
        '</div>' +
        '<div class="cg-tip" aria-hidden="true"><span class="cg-tip-av"></span><span><span class="cg-tip-name"></span><br><span class="cg-tip-meta"></span></span></div>' +
        '<article class="cg-card" aria-live="polite">' +
          '<span class="cg-card-seal">' + SEAL_SVG + '</span>' +
          '<p class="cg-card-to">To</p>' +
          '<h2 class="cg-card-name"></h2>' +
          '<div class="cg-card-body"></div>' +
          '<div class="cg-card-foot">' +
            '<span class="cg-card-pager">' +
              '<button type="button" class="cg-card-btn cg-card-prev" aria-label="Previous gram">' + ICON.prev + '</button>' +
              '<span class="cg-card-page"></span>' +
              '<button type="button" class="cg-card-btn cg-card-next" aria-label="Next gram">' + ICON.next + '</button>' +
            '</span>' +
            '<button type="button" class="cg-card-btn cg-card-btn--send">' + ICON.send + '<span>Send one from Santa</span></button>' +
          '</div>' +
        '</article>';

      var engine = createEngine(root, ctx);

      loadScript('apps/candy-grams/elves.js').then(function () {
        if (alive) engine.startOffline();
      });

      // Stage Live layer (stage-live branch): dormant until Core turns Stage Mode on.
      loadCss('cg-stage-css', 'apps/candy-grams/stage.css');
      loadScript('apps/candy-grams/stage.js').then(function (ok) {
        if (ok && alive && window.__NOEL_CG_STAGE) window.__NOEL_CG_STAGE.mount(root, ctx, engine.api);
      });
    }
  });

  /* ----------------------------------------------------------- the engine */

  function createEngine(root, ctx) {
    var canvas = root.querySelector('.cg-sky');
    var g = canvas.getContext('2d');
    var subEl = root.querySelector('.cg-sub');
    var titleEl = root.querySelector('.cg-title');
    var legendEl = root.querySelector('.cg-legend');
    var hintEl = root.querySelector('.cg-hint');
    var tipEl = root.querySelector('.cg-tip');
    var cardEl = root.querySelector('.cg-card');
    var rm = !!ctx.env.reducedMotion;

    var css = getComputedStyle(root);
    function pal(name) { return css.getPropertyValue(name).trim(); }
    var C = {
      g: [pal('--cg-g0'), pal('--cg-g1'), pal('--cg-g2'), pal('--cg-g3'), pal('--cg-g4')],
      lining: pal('--cg-lining'), lining2: pal('--cg-lining-2'), velvet: pal('--cg-velvet'),
      foil: pal('--cg-foil'), foilDeep: pal('--cg-foil-deep'),
      wax: pal('--cg-wax'), waxHi: pal('--cg-wax-hi'), waxLo: pal('--cg-wax-lo'),
      paper: pal('--cg-paper'), ink: pal('--cg-ink'), inkMuted: pal('--cg-ink-muted'), shadow: pal('--cg-shadow')
    };

    var view = { w: 1, h: 1, dpr: 1, s: 1 };
    var cam = { x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 1, auto: true };
    var bgCanvas = root.querySelector('.cg-bg');
    var sprites = [];
    var sealSprite = null;

    var S = fresh();
    function fresh() {
      return {
        mode: 'offline', people: [], byId: {}, links: [], linkKey: {}, arcs: [], rings: [],
        queue: [], qi: 0, clock: 0, nextAt: 0.8, grams: 0, groupCount: [0, 0, 0, 0, 0],
        groupLabels: null, sealPulse: 0, liveJoined: 0
      };
    }
    var t = 0;
    var acc = 0;
    var hover = null;
    var focus = null;
    var focusPage = 0;
    var hiGroup = -1;
    var stickyGroup = -1;
    var touched = false;
    var lastPling = 0;
    var elves = null;

    /* ---------- sizing, background and sprites */

    function makeSprite(color, size) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var x = c.getContext('2d');
      var r = size / 2;
      var grad = x.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, C.paper);
      grad.addColorStop(0.12, color);
      grad.addColorStop(0.32, withAlpha(color, 0.38));
      grad.addColorStop(1, withAlpha(color, 0));
      x.fillStyle = grad;
      x.fillRect(0, 0, size, size);
      return c;
    }
    function withAlpha(color, a) {
      // colours come from CSS hex custom properties
      var h = color.replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    function makeSeal(size) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      var x = c.getContext('2d');
      var r = size / 2;
      var R = r * 0.62;
      // soft foil glow under the wax
      var halo = x.createRadialGradient(r, r, R * 0.6, r, r, r);
      halo.addColorStop(0, withAlpha(C.foil, 0.22));
      halo.addColorStop(1, withAlpha(C.foil, 0));
      x.fillStyle = halo;
      x.fillRect(0, 0, size, size);
      // wax blob with an uneven pressed edge
      var rand = rng(7);
      x.beginPath();
      for (var i = 0; i <= 48; i++) {
        var a = i / 48 * Math.PI * 2;
        var rr = R * (1 + 0.05 * Math.sin(a * 7) + 0.035 * Math.sin(a * 13 + 1) + (rand() - 0.5) * 0.02);
        var px = r + Math.cos(a) * rr, py = r + Math.sin(a) * rr;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath();
      var wax = x.createRadialGradient(r - R * 0.35, r - R * 0.4, R * 0.1, r, r, R * 1.1);
      wax.addColorStop(0, C.waxHi);
      wax.addColorStop(0.55, C.wax);
      wax.addColorStop(1, C.waxLo);
      x.shadowColor = withAlpha(C.shadow, 0.8);
      x.shadowBlur = R * 0.25;
      x.shadowOffsetY = R * 0.08;
      x.fillStyle = wax;
      x.fill();
      x.shadowColor = 'transparent';
      // pressed ring
      x.beginPath();
      x.arc(r, r, R * 0.72, 0, Math.PI * 2);
      x.lineWidth = R * 0.05;
      x.strokeStyle = withAlpha(C.waxLo, 0.9);
      x.stroke();
      x.beginPath();
      x.arc(r, r + R * 0.03, R * 0.72, Math.PI * 0.1, Math.PI * 0.9);
      x.strokeStyle = withAlpha(C.waxHi, 0.55);
      x.lineWidth = R * 0.03;
      x.stroke();
      // the Santa star, gold foil
      x.beginPath();
      for (var k = 0; k < 10; k++) {
        var ang = -Math.PI / 2 + k * Math.PI / 5;
        var rad = k % 2 ? R * 0.22 : R * 0.52;
        var sx = r + Math.cos(ang) * rad, sy = r + Math.sin(ang) * rad;
        if (k === 0) x.moveTo(sx, sy); else x.lineTo(sx, sy);
      }
      x.closePath();
      var foil = x.createLinearGradient(r - R * 0.5, r - R * 0.5, r + R * 0.5, r + R * 0.5);
      foil.addColorStop(0, C.paper);
      foil.addColorStop(0.45, C.foil);
      foil.addColorStop(1, C.foilDeep);
      x.fillStyle = foil;
      x.fill();
      return c;
    }

    function buildBackground() {
      var c = bgCanvas;
      c.width = Math.max(1, Math.round(view.w));
      c.height = Math.max(1, Math.round(view.h));
      var x = c.getContext('2d');
      var w = view.w, h = view.h;
      var grad = x.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      grad.addColorStop(0, C.velvet);
      grad.addColorStop(0.55, C.lining2);
      grad.addColorStop(1, C.lining);
      x.fillStyle = grad;
      x.fillRect(0, 0, w, h);
      // paper fibres in the box lining
      var rand = rng(42);
      var n = Math.round(w * h / 900);
      x.lineWidth = 0.6;
      for (var i = 0; i < n; i++) {
        var px = rand() * w, py = rand() * h, a = rand() * Math.PI, l = 3 + rand() * 9;
        x.strokeStyle = withAlpha(rand() < 0.5 ? C.foil : C.shadow, 0.025 + rand() * 0.035);
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        x.stroke();
      }
      // inner shadow of the box walls
      var v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, withAlpha(C.shadow, 0));
      v.addColorStop(1, withAlpha(C.shadow, 0.6));
      x.fillStyle = v;
      x.fillRect(0, 0, w, h);
    }

    function resize(size) {
      view.w = Math.max(1, size.width);
      view.h = Math.max(1, size.height);
      view.dpr = Math.min(1.25, window.devicePixelRatio || 1);
      canvas.width = Math.round(view.w * view.dpr);
      canvas.height = Math.round(view.h * view.dpr);
      view.s = Math.min(view.w, view.h) * 0.47 / WORLD;
      buildBackground();
    }
    C.link = C.g.map(function (c) { return withAlpha(c, 0.2); });
    C.linkLit = C.g.map(function (c) { return withAlpha(c, 0.55); });
    C.linkDim = withAlpha(C.inkMuted, 0.05);
    C.stripe = withAlpha(C.paper, 0.85);
    sprites = C.g.map(function (c) { return makeSprite(c, 64); });
    sealSprite = makeSeal(256);
    resize({ width: root.clientWidth || 800, height: root.clientHeight || 600 });
    ctx.onResize(resize);

    /* ---------- world <-> screen */

    function k() { return view.s * cam.z; }
    function sx(x) { return view.w / 2 + (x - cam.x) * k(); }
    function sy(y) { return view.h / 2 + (y - cam.y) * k(); }
    function wx(px) { return (px - view.w / 2) / k() + cam.x; }
    function wy(py) { return (py - view.h / 2) / k() + cam.y; }

    function anchor(gi) {
      var a = -Math.PI / 2 + gi * Math.PI * 2 / GROUPS;
      return { x: Math.cos(a) * 430 * 1.25, y: Math.sin(a) * 430 * 0.78 };
    }

    /* ---------- people, links, grams */

    function addPerson(p) {
      if (S.byId[p.id]) return S.byId[p.id];
      var h = hash(String(p.id));
      var a = (h % 6283) / 1000;
      var r0 = 170 + ((h >>> 12) % 1000) / 1000 * 360;
      var gi = clamp(p.group | 0, 0, GROUPS - 1);
      var n = {
        id: String(p.id), name: p.name || '', group: gi, shape: p.shape || SHAPE_IDS[h % SHAPE_IDS.length],
        x: Math.cos(a) * r0, y: Math.sin(a) * r0, vx: 0, vy: 0, r0: r0,
        deg: 0, sent: 0, recv: [], anonIn: 0, glow: 0, born: t, tw: 1.2 + (h % 100) / 60, ph: (h % 628) / 100
      };
      S.people.push(n);
      S.byId[n.id] = n;
      S.groupCount[gi]++;
      renderLegendCounts();
      return n;
    }

    function addLink(a, b) {
      var key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
      var l = S.linkKey[key];
      if (l) { l.w = Math.min(3, l.w + 1); l.born = t; return; }
      l = { a: a, b: b, group: a.group, w: 1, born: t };
      S.links.push(l);
      S.linkKey[key] = l;
      a.deg++; b.deg++;
    }

    /* g: { from: node|null, to: node, anon, note?, fromName? }. Returns false over the per-person cap. */
    function launch(gm) {
      if (!gm.to) return false;
      if (gm.from && !gm.anon) {
        if (gm.from.sent >= MAX_SENT) return false;
        gm.from.sent++;
      }
      var src = gm.anon || !gm.from ? null : gm.from;
      S.arcs.push({
        from: src, to: gm.to, gm: gm, t: 0,
        dur: rm ? 0.35 : 0.9 + Math.random() * 0.5,
        bend: (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.16),
        group: src ? src.group : -1
      });
      if (!src) S.sealPulse = 1;
      return true;
    }

    function land(arc) {
      var gm = arc.gm, to = arc.to;
      S.grams++;
      to.glow = 1;
      if (gm.anon) to.anonIn++;
      if (gm.note != null) {
        to.recv.unshift({ note: gm.note, anon: !!gm.anon, fromName: gm.anon ? null : (gm.fromName || (gm.from && gm.from.name)), fromGroup: gm.from ? gm.from.group : -1 });
      }
      if (arc.from) addLink(arc.from, to);
      S.rings.push({ n: to, t: 0, group: arc.from ? arc.from.group : -1 });
      if (focus === to) { focusPage = 0; renderCard(); }
      pling(to.group);
      renderHead();
    }

    /* ---------- sound: a soft glass tick per landing, only after the visitor has clicked */

    var NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    function pling(gi) {
      if (!touched || rm) return;
      var now = performance.now();
      if (now - lastPling < 110) return;
      lastPling = now;
      try {
        var ac = ctx.audio.context, at = ac.currentTime;
        var o = ac.createOscillator(), gn = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(NOTES[(gi + Math.floor(Math.random() * 3)) % NOTES.length] * 2, at);
        gn.gain.setValueAtTime(0.0001, at);
        gn.gain.exponentialRampToValueAtTime(0.022, at + 0.008);
        gn.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
        o.connect(gn); gn.connect(ctx.audio.output);
        o.start(at); o.stop(at + 0.52);
      } catch (e) { /* no audio */ }
    }

    /* ---------- offline elf network */

    function startOffline() {
      elves = window.__NOEL_CG_ELVES;
      if (!elves) return;
      clearAll();
      S.mode = 'offline';
      root.setAttribute('data-mode', 'offline');
      S.groupLabels = elves.groups.slice();
      buildLegend();
      var R = rng(1225);
      var per = 36;
      var used = {};
      var cliques = [];
      for (var gi = 0; gi < GROUPS; gi++) {
        var members = [];
        for (var i = 0; i < per; i++) {
          var name;
          do { name = elves.first[Math.floor(R() * elves.first.length)] + ' ' + elves.last[Math.floor(R() * elves.last.length)]; } while (used[name]);
          used[name] = 1;
          members.push(addPerson({ id: 'elf-' + gi + '-' + i, name: name, group: gi, shape: SHAPE_IDS[Math.floor(R() * SHAPE_IDS.length)] }));
        }
        // friend cliques of 4-7 inside each department
        var j = 0;
        while (j < members.length) {
          var size = 4 + Math.floor(R() * 4);
          cliques.push(members.slice(j, j + size));
          j += size;
        }
      }
      var everyone = S.people.slice();
      var plan = [];
      cliques.forEach(function (cl) {
        cl.forEach(function (from) {
          var count = R() < 0.12 ? 1 : 2 + Math.floor(R() * 2);
          for (var c = 0; c < count; c++) {
            var roll = R(), to;
            if (roll < 0.68 && cl.length > 1) {
              do { to = cl[Math.floor(R() * cl.length)]; } while (to === from);
            } else if (roll < 0.82) {
              var same = everyone.filter(function (p) { return p.group === from.group && p !== from; });
              to = same[Math.floor(R() * same.length)];
            } else {
              to = everyone[Math.floor(R() * everyone.length)];
              if (to === from) continue;
            }
            var anon = R() < 0.1;
            var text = anon
              ? elves.anonNotes[Math.floor(R() * elves.anonNotes.length)]
              : elves.notes[Math.floor(R() * elves.notes.length)].replace('{to}', to.name.split(' ')[0]);
            plan.push({ from: from, to: to, anon: anon, note: text, w: (cliques.indexOf(cl) + R() * 6) });
          }
        });
      });
      // Clique by clique (lightly shuffled) so clusters visibly form one after another
      plan.sort(function (a, b) { return a.w - b.w; });
      S.queue = plan;
      S.qi = 0;
      S.clock = 0;
      S.nextAt = 0.8;
      titleEl.textContent = 'The elf network';
      renderHead();
    }

    function tickOffline(dt) {
      if (S.mode !== 'offline' || S.qi >= S.queue.length) return;
      S.clock += dt;
      while (S.qi < S.queue.length && S.clock >= S.nextAt) {
        launch(S.queue[S.qi]);
        S.qi++;
        var gap = S.qi < 12 ? 0.35 : S.qi < 60 ? 0.16 : 0.08;
        S.nextAt += gap * (0.6 + Math.random() * 0.8);
      }
    }

    function clearAll() {
      var labels = S.groupLabels;
      S = fresh();
      S.groupLabels = labels;
      hover = null;
      focus = null;
      hideCard();
      tipEl.classList.remove('is-on');
    }

    /* ---------- head, legend, tip, card */

    function renderHead() {
      if (S.mode === 'offline') {
        subEl.innerHTML = '<span class="cg-count">' + S.people.length + '</span> elves across five workshop departments. ' +
          '<span class="cg-count">' + S.grams + '</span> Candy Grams delivered.';
      } else {
        subEl.innerHTML = '<span class="cg-count">' + S.people.length + '</span> people in the starfield. ' +
          '<span class="cg-count">' + S.grams + '</span> Candy Grams sent.';
      }
    }

    function buildLegend() {
      var labels = S.groupLabels || ['Group 1', 'Group 2', 'Group 3', 'Group 4', 'Group 5'];
      legendEl.innerHTML = labels.map(function (l, i) {
        return '<button type="button" class="cg-key" data-g="' + i + '" style="--dot: var(--cg-g' + i + ')">' +
          '<span class="cg-dot"></span><span>' + esc(l) + '</span><span class="cg-key-n">0</span></button>';
      }).join('');
      renderLegendCounts();
    }
    function renderLegendCounts() {
      legendEl.querySelectorAll('.cg-key').forEach(function (b) {
        var i = Number(b.getAttribute('data-g'));
        b.querySelector('.cg-key-n').textContent = String(S.groupCount[i] || 0);
        b.classList.toggle('is-on', stickyGroup === i);
      });
    }
    ctx.on(legendEl, 'pointerover', function (e) {
      var b = e.target.closest('.cg-key');
      hiGroup = b ? Number(b.getAttribute('data-g')) : stickyGroup;
    });
    ctx.on(legendEl, 'pointerleave', function () { hiGroup = stickyGroup; });
    ctx.on(legendEl, 'click', function (e) {
      var b = e.target.closest('.cg-key');
      if (!b) return;
      var i = Number(b.getAttribute('data-g'));
      stickyGroup = stickyGroup === i ? -1 : i;
      hiGroup = stickyGroup;
      renderLegendCounts();
    });

    function named(n) {
      // Live: unconnected stars stay anonymous in the backdrop.
      return S.mode === 'offline' || n.deg > 0;
    }

    function showTip(n) {
      if (!n || !named(n)) { tipEl.classList.remove('is-on'); return; }
      tipEl.style.setProperty('--tip', 'var(--cg-g' + n.group + ')');
      tipEl.querySelector('.cg-tip-av').innerHTML = shapeSvg(n.shape);
      tipEl.querySelector('.cg-tip-name').textContent = n.name;
      var label = (S.groupLabels && S.groupLabels[n.group]) || '';
      var bits = [label];
      if (n.recv.length || n.anonIn) bits.push((n.recv.length || n.anonIn) + ' received');
      else if (S.mode !== 'offline' && n.deg) bits.push(n.deg + (n.deg === 1 ? ' friend' : ' friends'));
      tipEl.querySelector('.cg-tip-meta').textContent = bits.join(' · ');
      tipEl.classList.add('is-on');
      placeTip(n);
    }
    function placeTip(n) {
      tipEl.style.left = sx(n.x) + 'px';
      tipEl.style.top = (sy(n.y) - starSize(n) * 0.25) + 'px';
    }

    function renderCard() {
      if (!focus || S.mode !== 'offline') { hideCard(); return; }
      var n = focus;
      var label = S.groupLabels[n.group];
      cardEl.querySelector('.cg-card-name').textContent = n.name;
      cardEl.querySelector('.cg-card-to').textContent = 'To · ' + label;
      var body = cardEl.querySelector('.cg-card-body');
      var page = cardEl.querySelector('.cg-card-page');
      var prev = cardEl.querySelector('.cg-card-prev');
      var next = cardEl.querySelector('.cg-card-next');
      if (!n.recv.length) {
        body.innerHTML = '<p class="cg-card-empty">No Candy Grams yet. Santa could fix that.</p>';
        page.textContent = '0 of 0';
        prev.disabled = next.disabled = true;
      } else {
        focusPage = clamp(focusPage, 0, n.recv.length - 1);
        var gm = n.recv[focusPage];
        body.innerHTML = '<p class="cg-card-note">' + esc(gm.note) + '</p>' +
          '<p class="cg-card-from">' + (gm.anon ? 'from Santa' : 'from ' + esc(gm.fromName)) + '</p>';
        page.textContent = (focusPage + 1) + ' of ' + n.recv.length;
        prev.disabled = focusPage === 0;
        next.disabled = focusPage >= n.recv.length - 1;
      }
      cardEl.classList.add('is-on');
    }
    function hideCard() { cardEl.classList.remove('is-on'); }
    ctx.on(cardEl.querySelector('.cg-card-prev'), 'click', function () { focusPage--; renderCard(); });
    ctx.on(cardEl.querySelector('.cg-card-next'), 'click', function () { focusPage++; renderCard(); });
    ctx.on(cardEl.querySelector('.cg-card-btn--send'), 'click', function () {
      if (!focus || !elves) return;
      launch({ from: null, to: focus, anon: true, note: elves.anonNotes[Math.floor(Math.random() * elves.anonNotes.length)] });
    });

    ctx.on(root.querySelector('.cg-tool--replay'), 'click', function () {
      if (S.mode === 'offline') { startOffline(); fit(); }
    });
    ctx.on(root.querySelector('.cg-tool--fit'), 'click', fit);
    function fit() { cam.tx = 0; cam.ty = 0; cam.tz = 1; cam.auto = true; }

    /* ---------- pointer: hover, click, drag to pan, wheel to zoom */

    var drag = null;
    function pick(px, py) {
      var x = wx(px), y = wy(py);
      var best = null, bd = Infinity;
      var reach = 16 / k();
      for (var i = 0; i < S.people.length; i++) {
        var n = S.people[i];
        var dx = n.x - x, dy = n.y - y, d = dx * dx + dy * dy;
        var r = Math.max(reach, starSize(n) * 0.3 / k());
        if (d < r * r && d < bd) { bd = d; best = n; }
      }
      return best;
    }
    function local(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    ctx.on(canvas, 'pointerdown', function (e) {
      touched = true;
      var p = local(e);
      drag = { x: p.x, y: p.y, cx: cam.tx, cy: cam.ty, moved: false, id: e.pointerId, node: pick(p.x, p.y) || hover };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    });
    ctx.on(canvas, 'pointermove', function (e) {
      var p = local(e);
      if (drag) {
        var dx = p.x - drag.x, dy = p.y - drag.y;
        if (!drag.moved && dx * dx + dy * dy > 25) { drag.moved = true; cam.auto = false; canvas.classList.add('is-drag'); }
        if (drag.moved) {
          cam.tx = drag.cx - dx / k();
          cam.ty = drag.cy - dy / k();
          cam.x = cam.tx; cam.y = cam.ty;
          return;
        }
      }
      var n = pick(p.x, p.y);
      if (n !== hover) {
        hover = n;
        canvas.classList.toggle('is-over', !!n && (named(n) || S.mode === 'offline'));
        showTip(n);
      }
    });
    ctx.on(canvas, 'pointerleave', function () { hover = null; showTip(null); canvas.classList.remove('is-over'); });
    ctx.on(canvas, 'pointerup', function (e) {
      if (!drag) return;
      var wasDrag = drag.moved;
      var pressed = drag.node;
      drag = null;
      canvas.classList.remove('is-drag');
      if (wasDrag) return;
      var p = local(e);
      var n = pressed || pick(p.x, p.y);
      if (n && named(n)) {
        focus = n;
        focusPage = 0;
        renderCard();
        hintEl.classList.add('is-gone');
      } else {
        focus = null;
        hideCard();
      }
    });
    ctx.on(canvas, 'pointercancel', function () { drag = null; canvas.classList.remove('is-drag'); });
    ctx.on(canvas, 'dblclick', fit);
    ctx.on(canvas, 'wheel', function (e) {
      e.preventDefault();
      var p = local(e);
      var bx = wx(p.x), by = wy(p.y);
      cam.auto = false;
      var z = clamp(cam.tz * Math.exp(-e.deltaY * 0.0015), 0.4, 3.4);
      cam.tz = z;
      // keep the point under the cursor still
      var kk = view.s * z;
      cam.tx = bx - (p.x - view.w / 2) / kk;
      cam.ty = by - (p.y - view.h / 2) / kk;
    }, { passive: false });

    /* ---------- physics */

    var grid = new Map();
    function gkey(cx, cy) { return (cx + 4096) * 8192 + (cy + 4096); }
    function physics() {
      var P = S.people, i, n;
      // spatial hash of connected stars for local repulsion
      grid.forEach(function (arr) { arr.length = 0; });
      var CELL = 84;
      for (i = 0; i < P.length; i++) {
        n = P[i];
        if (!n.deg) continue;
        var key = gkey(Math.floor(n.x / CELL), Math.floor(n.y / CELL));
        var arr = grid.get(key);
        if (!arr) { arr = []; grid.set(key, arr); }
        arr.push(n);
      }
      for (i = 0; i < P.length; i++) {
        n = P[i];
        var r = Math.hypot(n.x, n.y) || 1;
        if (!n.deg) {
          // unconnected: slow swirl around the seal, held to its own orbit
          if (!rm) { n.vx += -n.y / r * 0.011; n.vy += n.x / r * 0.011; }
          n.vx += (n.x / r) * (n.r0 - r) * 0.0016;
          n.vy += (n.y / r) * (n.r0 - r) * 0.0016;
        } else {
          var A = anchor(n.group);
          n.vx += (A.x - n.x) * 0.0012;
          n.vy += (A.y - n.y) * 0.0012;
          var cx = Math.floor(n.x / CELL), cy = Math.floor(n.y / CELL);
          for (var gx = cx - 1; gx <= cx + 1; gx++) {
            for (var gy = cy - 1; gy <= cy + 1; gy++) {
              var cell = grid.get(gkey(gx, gy));
              if (!cell || !cell.length) continue;
              for (var j = 0; j < cell.length; j++) {
                var m = cell[j];
                if (m === n) continue;
                var dx = n.x - m.x, dy = n.y - m.y, d2 = dx * dx + dy * dy;
                if (d2 > CELL * CELL || d2 < 0.01) continue;
                var d = Math.sqrt(d2), f = (CELL - d) / CELL * 0.4;
                n.vx += dx / d * f; n.vy += dy / d * f;
              }
            }
          }
        }
        // keep clear of the wax seal
        if (r < 150) { n.vx += n.x / r * (150 - r) * 0.02; n.vy += n.y / r * (150 - r) * 0.02; }
      }
      for (i = 0; i < S.links.length; i++) {
        var l = S.links[i], a = l.a, b = l.b;
        var lx = b.x - a.x, ly = b.y - a.y, ld = Math.hypot(lx, ly) || 1;
        var fs = (ld - 58) * 0.004;
        lx /= ld; ly /= ld;
        a.vx += lx * fs; a.vy += ly * fs;
        b.vx -= lx * fs; b.vy -= ly * fs;
      }
      for (i = 0; i < P.length; i++) {
        n = P[i];
        n.vx *= 0.88; n.vy *= 0.88;
        var sp = Math.hypot(n.vx, n.vy);
        if (sp > 6) { n.vx *= 6 / sp; n.vy *= 6 / sp; }
        n.x += n.vx; n.y += n.vy;
      }
    }

    /* ---------- draw */

    function starSize(n) {
      var base = n.deg ? 14 + Math.sqrt(n.deg + n.anonIn) * 5 : 10 + Math.min(4, n.anonIn * 2);
      return (base + n.glow * 16) * Math.sqrt(cam.z);
    }

    function curvePoint(ax, ay, bx, by, bend, u) {
      var mx = (ax + bx) / 2, my = (ay + by) / 2;
      var dx = bx - ax, dy = by - ay;
      var qx = mx - dy * bend, qy = my + dx * bend;
      var v = 1 - u;
      return { x: v * v * ax + 2 * v * u * qx + u * u * bx, y: v * v * ay + 2 * v * u * qy + u * u * by };
    }

    function draw() {
      var dpr = view.dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.clearRect(0, 0, view.w, view.h);

      var dimFocus = focus || null;
      var focusSet = null;
      if (dimFocus) {
        focusSet = {};
        focusSet[dimFocus.id] = 1;
        S.links.forEach(function (l) {
          if (l.a === dimFocus) focusSet[l.b.id] = 1;
          if (l.b === dimFocus) focusSet[l.a.id] = 1;
        });
      }
      function lit(n) {
        if (focusSet) return !!focusSet[n.id];
        if (hiGroup >= 0) return n.group === hiGroup;
        return true;
      }

      // ribbons that already landed: faint threads, one path per colour
      g.lineCap = 'round';
      for (var gi = 0; gi < GROUPS; gi++) {
        g.beginPath();
        var any = false;
        for (var i = 0; i < S.links.length; i++) {
          var l = S.links[i];
          if (l.group !== gi) continue;
          if ((focusSet || hiGroup >= 0) && !(lit(l.a) && lit(l.b))) continue;
          g.moveTo(sx(l.a.x), sy(l.a.y));
          g.lineTo(sx(l.b.x), sy(l.b.y));
          any = true;
        }
        if (!any) continue;
        g.strokeStyle = focusSet || hiGroup >= 0 ? C.linkLit[gi] : C.link[gi];
        g.lineWidth = 1.1 * Math.sqrt(cam.z);
        g.stroke();
      }
      if (focusSet || hiGroup >= 0) {
        g.beginPath();
        for (i = 0; i < S.links.length; i++) {
          l = S.links[i];
          if (lit(l.a) && lit(l.b)) continue;
          g.moveTo(sx(l.a.x), sy(l.a.y));
          g.lineTo(sx(l.b.x), sy(l.b.y));
        }
        g.strokeStyle = C.linkDim;
        g.lineWidth = 1;
        g.stroke();
      }

      // the wax seal (Santa star)
      var seal = 128 * k() * (1 + S.sealPulse * 0.08);
      g.globalAlpha = 1;
      g.drawImage(sealSprite, sx(0) - seal, sy(0) - seal, seal * 2, seal * 2);
      if (S.sealPulse > 0.01) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = S.sealPulse * 0.5;
        g.drawImage(sprites[4], sx(0) - seal * 0.9, sy(0) - seal * 0.9, seal * 1.8, seal * 1.8);
        g.globalCompositeOperation = 'source-over';
      }

      // stars
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < S.people.length; i++) {
        var n = S.people[i];
        var px = sx(n.x), py = sy(n.y);
        if (px < -40 || py < -40 || px > view.w + 40 || py > view.h + 40) continue;
        var size = starSize(n);
        var tw = rm ? 1 : 0.78 + 0.22 * Math.sin(t * n.tw + n.ph);
        var a = n.deg ? 0.95 : 0.62;
        if (!lit(n)) a *= 0.16;
        else if (focusSet || hiGroup >= 0) a = 1;
        a *= Math.min(1, (t - n.born) * 2.5 + 0.0001);
        g.globalAlpha = clamp(a * tw + n.glow * 0.5, 0, 1);
        g.drawImage(sprites[n.group], px - size / 2, py - size / 2, size, size);
      }

      // ribbons in flight: candy-striped, head glowing
      for (i = 0; i < S.arcs.length; i++) {
        var arc = S.arcs[i];
        var ax = arc.from ? arc.from.x : 0, ay = arc.from ? arc.from.y : 0;
        var bx = arc.to.x, by = arc.to.y;
        var u = easeInOut(clamp(arc.t, 0, 1));
        var tail = Math.max(0, u - 0.45);
        var color = arc.group >= 0 ? C.g[arc.group] : C.foil;
        var steps = 18;
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        g.beginPath();
        for (var s = 0; s <= steps; s++) {
          var uu = tail + (u - tail) * s / steps;
          var cp = curvePoint(ax, ay, bx, by, arc.bend, uu);
          if (s === 0) g.moveTo(sx(cp.x), sy(cp.y)); else g.lineTo(sx(cp.x), sy(cp.y));
        }
        var lw = 3.2 * Math.sqrt(cam.z);
        g.lineWidth = lw;
        g.strokeStyle = color;
        g.setLineDash([]);
        g.stroke();
        g.strokeStyle = C.stripe;
        g.setLineDash([lw * 1.1, lw * 1.6]);
        g.lineDashOffset = -t * 40;
        g.stroke();
        g.setLineDash([]);
        var head = curvePoint(ax, ay, bx, by, arc.bend, u);
        var hs = 30 * Math.sqrt(cam.z);
        g.globalCompositeOperation = 'lighter';
        g.drawImage(arc.group >= 0 ? sprites[arc.group] : sprites[0], sx(head.x) - hs / 2, sy(head.y) - hs / 2, hs, hs);
      }

      // landing rings
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < S.rings.length; i++) {
        var ring = S.rings[i];
        var e = easeOut(ring.t);
        g.globalAlpha = (1 - ring.t) * 0.6;
        g.beginPath();
        g.arc(sx(ring.n.x), sy(ring.n.y), (6 + e * 18) * Math.sqrt(cam.z), 0, Math.PI * 2);
        g.strokeStyle = ring.group >= 0 ? C.g[ring.group] : C.foil;
        g.lineWidth = 1.5;
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';

      // names when zoomed in (connected people only on the live stage)
      if (cam.z > 1.75) {
        g.globalAlpha = clamp((cam.z - 1.75) * 2, 0, 0.85);
        g.font = '500 ' + Math.round(15 + (cam.z - 1.75) * 3) + 'px Caveat, ' + 'Georgia, serif';
        g.textAlign = 'center';
        g.fillStyle = C.ink;
        for (i = 0; i < S.people.length; i++) {
          n = S.people[i];
          if (!n.deg || !lit(n)) continue;
          px = sx(n.x); py = sy(n.y);
          if (px < 0 || py < 0 || px > view.w || py > view.h) continue;
          g.fillText(S.mode === 'offline' ? n.name.split(' ')[0] : n.name, px, py + starSize(n) * 0.42 + 12);
        }
        g.globalAlpha = 1;
      }

      // a gentle ring on the focused star
      if (focus) {
        g.globalAlpha = 0.9;
        g.beginPath();
        g.arc(sx(focus.x), sy(focus.y), starSize(focus) * 0.42 + 4 + Math.sin(t * 3) * 1.5, 0, Math.PI * 2);
        g.strokeStyle = C.paper;
        g.lineWidth = 1.2;
        g.stroke();
        g.globalAlpha = 1;
      }
    }

    /* ---------- loop */

    ctx.frame(function (dt) {
      dt = Math.min(dt, 0.1);
      t += dt;
      tickOffline(dt);
      acc += dt;
      var steps = 0;
      while (acc >= STEP && steps < 2) { physics(); acc -= STEP; steps++; }
      if (steps === 2) acc = 0;

      // until someone zooms or drags, keep everyone in frame
      if (cam.auto && S.people.length) {
        var ex = 1, ey = 1;
        for (var q = 0; q < S.people.length; q++) {
          var pq = S.people[q];
          if (Math.abs(pq.x) > ex) ex = Math.abs(pq.x);
          if (Math.abs(pq.y) > ey) ey = Math.abs(pq.y);
        }
        var zFit = Math.min((view.w / 2 - 70) / (ex * view.s), (view.h / 2 - 80) / (ey * view.s));
        cam.tx = 0; cam.ty = 0;
        cam.tz = clamp(zFit, 0.4, 1);
      }
      // camera eases toward its target
      var ease = rm ? 1 : 1 - Math.pow(0.0005, dt);
      cam.x += (cam.tx - cam.x) * ease;
      cam.y += (cam.ty - cam.y) * ease;
      cam.z += (cam.tz - cam.z) * ease;

      for (var i = S.arcs.length - 1; i >= 0; i--) {
        var a = S.arcs[i];
        a.t += dt / a.dur;
        if (a.t >= 1) { S.arcs.splice(i, 1); land(a); }
      }
      for (i = S.rings.length - 1; i >= 0; i--) {
        S.rings[i].t += dt / 0.9;
        if (S.rings[i].t >= 1) S.rings.splice(i, 1);
      }
      for (i = 0; i < S.people.length; i++) {
        var n = S.people[i];
        if (n.glow > 0) n.glow = Math.max(0, n.glow - dt * 1.4);
      }
      S.sealPulse = Math.max(0, S.sealPulse - dt * 1.6);
      if (hover && tipEl.classList.contains('is-on')) placeTip(hover);
      draw();
    });

    /* ---------- the api stage.js drives in live mode */

    var api = {
      goLive: function (labels) {
        clearAll();
        S.mode = 'live';
        root.setAttribute('data-mode', 'live');
        S.groupLabels = labels || ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Staff'];
        buildLegend();
        titleEl.textContent = 'Send a Candy Gram';
        hintEl.classList.add('is-gone');
        fit();
        renderHead();
      },
      goOffline: function () {
        fit();
        hintEl.classList.remove('is-gone');
        startOffline();
      },
      mode: function () { return S.mode; },
      addPerson: function (p) { var n = addPerson(p); renderHead(); return n; },
      has: function (id) { return !!S.byId[String(id)]; },
      people: function () { return S.people.map(function (n) { return { id: n.id, name: n.name, group: n.group, shape: n.shape, sent: n.sent }; }); },
      // { fromId|null, toId, anonymous }: never pass note text in live mode
      gram: function (p) {
        var to = S.byId[String(p.toId)];
        var from = p.fromId != null ? S.byId[String(p.fromId)] : null;
        if (!to || from === to) return false;
        return launch({ from: from, to: to, anon: !!p.anonymous || !from, note: null });
      },
      setTitle: function (text) { titleEl.textContent = text; }
    };

    return { startOffline: startOffline, api: api };
  }
})();
