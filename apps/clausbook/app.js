/*
 * apps/clausbook/app.js: ClausBook, Santa's laptop. Claus OS X "Snow Reindeer", 2008 Aqua / Frutiger Aero.
 *
 * Picking the laptop up shows a frosted login that types Santa's password by itself, then a live desktop: three
 * wallpapers, a frosted menu bar, a reflective glass Dock with magnification, Dashboard-style widgets, and
 * Aqua windows (drag, resize, minimise to the Dock, zoom). Sleighfari, the browser, hosts every parody website
 * listed in sites/sites.js: tabs, history, Top Sites, bookmarks, an address bar with autocomplete, real-world
 * redirects (apple.com -> claus.np) and a Workshop IT firewall page for everything else.
 *
 * A site is mounted exactly like an App, with a ctx scoped to its browser tab (siteCtx below), so closing the tab,
 * the window or the ClausBook cleans it all up through the ClausBook's own ctx.
 *
 * Escape: closes the topmost menu, popover, panel or dialog first (preventDefault). With nothing open it is left
 * alone, so the desk puts the ClausBook down. Core owns the top-left corner, so the menu bar starts after it.
 */
(function () {
  'use strict';

  var ID = 'clausbook';
  var BASE = 'apps/clausbook/';
  var WALLS = [
    { id: 'ridges', name: 'Aurora Ridges' },
    { id: 'aurora', name: 'Aurora Glass' },
    { id: 'hills', name: 'Sunny Snow Hills' },
    { id: 'bubbles', name: 'Aqua Ice Bubbles' },
    { id: 'trails', name: 'Polaris Star Trails' },
    { id: 'dusk', name: 'Polar Dusk' },
    { id: 'ribbons', name: 'Aqua Ribbons' },
    { id: 'lights', name: 'Workshop Lights' },
    { id: 'crystal', name: 'Ice Crystal' },
    { id: 'stripes', name: 'Candy Pinstripe' }
  ];
  var MB = 24;          // menu bar height (px), matches --cb-mb in app.css
  var MAG = 1.75;       // Dock magnification at the pointer
  var MAG_REACH = 2.6;  // how many icons either side the magnification reaches

  /* ---------------------------------------------------------------- the site registry (sites call this) */
  var siteDefs = {};
  var siteWaiters = {};
  window.CLAUSBOOK = {
    registerSite: function (def) {
      if (!def || !def.id || typeof def.mount !== 'function') { console.error('[ClausBook] registerSite() needs { id, mount }'); return; }
      siteDefs[def.id] = def;
      (siteWaiters[def.id] || []).splice(0).forEach(function (fn) { fn(); });
    }
  };
  var loadedCss = {};

  /* ---------------------------------------------------------------- helpers */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(seed) { var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function hexA(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return hex;
    var n = parseInt(m[1], 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function norm(q) {
    return String(q || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  }

  NOEL.registerApp({
    id: 'clausbook',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });

      function loadScript(file, globalName, done) {
        if (globalName && window[globalName]) { done(true); return; }
        var script = document.createElement('script');
        script.src = BASE + file;
        script.onload = function () { if (alive) done(!globalName || !!window[globalName]); };
        script.onerror = function () { if (alive) done(false); };
        root.appendChild(script);
      }

      root.innerHTML = '';
      var waiting = 2;
      var broken = false;
      function loaded(ok) {
        if (!ok) broken = true;
        if (--waiting) return;
        if (broken) { root.innerHTML = '<p class="cb-missing">The ClausBook is missing a file (art.js or sites/sites.js).</p>'; return; }
        start(window.CLAUSBOOK_ART, window.CLAUSBOOK_SITES || []);
      }
      loadScript('art.js', 'CLAUSBOOK_ART', loaded);
      loadScript('sites/sites.js', 'CLAUSBOOK_SITES', loaded);

      function start(A, SITES) {
        var reduced = ctx.env.reducedMotion;
        var prefs = {
          wall: ctx.store.get('wall', 'aurora'),
          muted: ctx.store.get('muted', false),
          widgets: ctx.store.get('widgets', true)
        };
        if (!WALLS.some(function (w) { return w.id === prefs.wall; })) prefs.wall = 'ridges';
        var W = root.clientWidth || 1280;
        var H = root.clientHeight || 800;

        root.innerHTML = A.sprite +
          '<div class="cb-wall"></div>' +
          '<div class="cb-desk"><div class="cb-widgets"></div><div class="cb-dicons"></div></div>' +
          '<div class="cb-wins"></div>' +
          '<nav class="cb-dock" aria-label="Dock"><div class="cb-dock__shelf"></div><div class="cb-dock__items"></div></nav>' +
          '<header class="cb-menubar"></header>' +
          '<div class="cb-layer"></div>' +
          '<div class="cb-login"></div>';
        var $ = function (sel, from) { return (from || root).querySelector(sel); };
        var wallEl = $('.cb-wall');
        var deskEl = $('.cb-desk');
        var winsEl = $('.cb-wins');
        var dockEl = $('.cb-dock');
        var dockItemsEl = $('.cb-dock__items');
        var mbEl = $('.cb-menubar');
        var layerEl = $('.cb-layer');
        var loginEl = $('.cb-login');
        ctx.window.setTitle('ClausBook');

        function siteById(id) { for (var i = 0; i < SITES.length; i++) if (SITES[i].id === id) return SITES[i]; return null; }
        function siteByDomain(d) { for (var i = 0; i < SITES.length; i++) if (SITES[i].domain === d) return SITES[i]; return null; }
        function siteIcon(site, cls) {
          return site.icon ? A.use(site.icon, cls) : '<span class="cb-tile ' + (cls || '') + '"><span>' + esc(site.title.charAt(0)) + '</span></span>';
        }

        /* ============================================================ sound (the shared mixer only) */
        var snd = (function () {
          var ac = null;
          var out = null;
          var noise = null;
          var live = [];
          ctx.cleanup(function () { live.splice(0).forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } }); });
          function ready() {
            if (prefs.muted) return false;
            if (!ac) {
              var a = ctx.audio;
              if (!a) return false;
              ac = a.context; out = a.output;
              noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.25), ac.sampleRate);
              var d = noise.getChannelData(0);
              for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            }
            return ac.state === 'running';
          }
          function keep(node, end) {
            live.push(node);
            node.onended = function () { var i = live.indexOf(node); if (i !== -1) live.splice(i, 1); };
            node.start(ac.currentTime); node.stop(end);
          }
          function env(g, t, peak, attack, release) {
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(peak, t + attack);
            g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
          }
          return {
            key: function () {
              if (!ready()) return;
              var t = ac.currentTime;
              var src = ac.createBufferSource(); src.buffer = noise;
              var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 1800; bp.Q.value = 1.4;
              var g = ac.createGain(); env(g, t, 0.16, 0.002, 0.035);
              src.connect(bp); bp.connect(g); g.connect(out); keep(src, t + 0.06);
              var o = ac.createOscillator(); o.frequency.value = 150 + Math.random() * 40;
              var g2 = ac.createGain(); env(g2, t, 0.05, 0.002, 0.03);
              o.connect(g2); g2.connect(out); keep(o, t + 0.05);
            },
            chime: function () {
              if (!ready()) return;
              var t = ac.currentTime + 0.02;
              var lp = ac.createBiquadFilter(); lp.type = 'lowpass';
              lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(900, t + 3.2);
              var bus = ac.createGain(); env(bus, t, 0.22, 0.03, 3.4);
              lp.connect(bus); bus.connect(out);
              [130.81, 196.0, 261.63, 329.63, 392.0, 587.33].forEach(function (f, i) {
                ['triangle', 'sine'].forEach(function (type, j) {
                  var o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = j ? 4 : -3;
                  var g = ac.createGain(); g.gain.value = (j ? 0.09 : 0.06) * (i > 3 ? 0.7 : 1);
                  o.connect(g); g.connect(lp); keep(o, t + 3.6);
                });
              });
            },
            pop: function () {
              if (!ready()) return;
              var t = ac.currentTime;
              var o = ac.createOscillator(); o.type = 'sine';
              o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.06);
              var g = ac.createGain(); env(g, t, 0.07, 0.004, 0.08);
              o.connect(g); g.connect(out); keep(o, t + 0.1);
            },
            swish: function () {
              if (!ready()) return;
              var t = ac.currentTime;
              var src = ac.createBufferSource(); src.buffer = noise;
              var lp = ac.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = 0.8;
              lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.22);
              var g = ac.createGain(); env(g, t, 0.07, 0.05, 0.2);
              src.connect(lp); lp.connect(g); g.connect(out); keep(src, t + 0.26);
            }
          };
        })();

        /* ============================================================ wallpapers */
        function bubbles(n, seed, cls) {
          var out = '';
          for (var i = 0; i < n; i++) {
            var r = function (k) { return rnd(seed + i * 7.3 + k); };
            out += '<span class="' + cls + '" style="--x:' + (r(1) * 100).toFixed(1) + '%;--y:' + (r(2) * 100).toFixed(1) + '%;--d:' +
              (r(3) * 1).toFixed(2) + ';--t:' + (14 + r(4) * 16).toFixed(1) + 's;--o:' + (-r(5) * 20).toFixed(1) + 's"></span>';
          }
          return out;
        }
        function svgWall(defs, body) {
          return '<svg class="cb-wp__art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' + defs + '</defs>' + body + '</svg>';
        }
        var WALL_ART = {
          aurora: function () {
            return '<div class="cb-wp__base"></div><canvas class="cb-wp__aurora"></canvas>' +
              '<svg class="cb-wp__swoosh" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true"><defs>' +
              '<linearGradient id="cbw-sw" x1="0" x2="1"><stop offset="0" style="stop-color:var(--cb-ice);stop-opacity:0"/><stop offset=".45" style="stop-color:var(--cb-white);stop-opacity:.9"/><stop offset="1" style="stop-color:var(--cb-emerald);stop-opacity:0"/></linearGradient>' +
              '<filter id="cbw-soft" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="9"/></filter></defs>' +
              '<path d="M-60 760C300 560 760 820 1660 470" style="fill:none;stroke:url(#cbw-sw);stroke-width:46" filter="url(#cbw-soft)" opacity=".35"/>' +
              '<path d="M-60 760C300 560 760 820 1660 470" style="fill:none;stroke:url(#cbw-sw);stroke-width:2.5"/>' +
              '<path d="M-60 800C380 640 860 860 1660 560" style="fill:none;stroke:url(#cbw-sw);stroke-width:1.2" opacity=".6"/></svg>' +
              '<div class="cb-wp__stars"></div>' + bubbles(7, 3, 'cb-wp__bub');
          },
          hills: function () {
            return '<svg class="cb-wp__hills" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>' +
              '<linearGradient id="cbw-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-sky-1)"/><stop offset=".55" style="stop-color:var(--cb-sky-2)"/><stop offset="1" style="stop-color:var(--cb-sky-3)"/></linearGradient>' +
              '<radialGradient id="cbw-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" style="stop-color:var(--cb-white)"/><stop offset=".12" style="stop-color:var(--cb-sun);stop-opacity:.95"/><stop offset="1" style="stop-color:var(--cb-sun);stop-opacity:0"/></radialGradient>' +
              '<linearGradient id="cbw-h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-hill-3)"/><stop offset="1" style="stop-color:var(--cb-hill-4)"/></linearGradient>' +
              '<linearGradient id="cbw-h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-hill-1)"/><stop offset="1" style="stop-color:var(--cb-hill-3)"/></linearGradient>' +
              '<linearGradient id="cbw-h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-white)"/><stop offset=".6" style="stop-color:var(--cb-hill-2)"/><stop offset="1" style="stop-color:var(--cb-hill-3)"/></linearGradient>' +
              '</defs>' +
              '<rect width="1600" height="900" fill="url(#cbw-sky)"/>' +
              '<circle cx="1220" cy="170" r="460" fill="url(#cbw-sun)"/>' +
              '<g style="fill:var(--cb-white)"><circle cx="1050" cy="300" r="26" opacity=".18"/><circle cx="930" cy="390" r="12" opacity=".22"/><circle cx="820" cy="470" r="44" opacity=".08"/><circle cx="700" cy="560" r="8" opacity=".25"/></g>' +
              '<path d="M0 560C180 470 360 500 520 540S860 440 1040 470 1400 540 1600 480V900H0Z" fill="url(#cbw-h1)" opacity=".85"/>' +
              '<path d="M0 650C220 560 420 600 640 640S1060 560 1260 590 1500 640 1600 610V900H0Z" fill="url(#cbw-h2)"/>' +
              '<path d="M0 650C220 560 420 600 640 640S1060 560 1260 590 1500 640 1600 610" style="fill:none;stroke:var(--cb-white);stroke-width:3" opacity=".9"/>' +
              '<path d="M-20 760C260 650 560 690 820 740S1300 690 1620 720V900H-20Z" fill="url(#cbw-h3)"/>' +
              '<path d="M-20 760C260 650 560 690 820 740S1300 690 1620 720" style="fill:none;stroke:var(--cb-white);stroke-width:5" opacity=".95"/>' +
              '<g style="fill:var(--cb-white)">' + (function () {
                var g = ''; for (var i = 0; i < 40; i++) g += '<circle cx="' + (rnd(i + 90) * 1600).toFixed(0) + '" cy="' + (700 + rnd(i + 40) * 190).toFixed(0) + '" r="' + (1 + rnd(i + 7) * 2).toFixed(1) + '" opacity="' + (0.5 + rnd(i) * 0.5).toFixed(2) + '"/>'; return g;
              })() + '</g></svg>' +
              '<span class="cb-wp__cloud" style="--y:14%;--t:120s;--o:-30s;--w:38%"></span><span class="cb-wp__cloud" style="--y:30%;--t:160s;--o:-100s;--w:30%"></span>' +
              '<span class="cb-wp__orb" style="--x:14%;--y:22%;--s:150px;--t:11s"></span><span class="cb-wp__orb" style="--x:72%;--y:42%;--s:96px;--t:9s"></span>' +
              '<span class="cb-wp__orb" style="--x:36%;--y:50%;--s:58px;--t:13s"></span><span class="cb-wp__orb" style="--x:86%;--y:16%;--s:70px;--t:10s"></span>';
          },
          ridges: function () {
            var stars = ''; for (var i = 0; i < 70; i++) stars += '<circle cx="' + (rnd(i + 300) * 1600).toFixed(0) + '" cy="' + (rnd(i + 400) * 420).toFixed(0) + '" r="' + (0.6 + rnd(i + 500) * 1.4).toFixed(1) + '" opacity="' + (0.3 + rnd(i + 600) * 0.7).toFixed(2) + '"/>';
            return svgWall('<linearGradient id="cbw-rs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-night-1)"/><stop offset=".7" style="stop-color:var(--cb-night-3)"/><stop offset="1" style="stop-color:var(--cb-teal)"/></linearGradient>' +
              '<linearGradient id="cbw-ra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-emerald);stop-opacity:0"/><stop offset=".6" style="stop-color:var(--cb-emerald);stop-opacity:.55"/><stop offset="1" style="stop-color:var(--cb-ice);stop-opacity:0"/></linearGradient>' +
              '<linearGradient id="cbw-rr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-snow-1)"/><stop offset="1" style="stop-color:var(--cb-snow-2)"/></linearGradient>',
              '<rect width="1600" height="900" fill="url(#cbw-rs)"/><g style="fill:var(--cb-white)">' + stars + '</g>' +
              '<path d="M-50 330C240 170 520 380 800 230S1320 120 1650 260L1650 520C1300 400 1000 560 760 470S260 420 -50 560Z" fill="url(#cbw-ra)"/>' +
              '<path d="M0 640L210 520 330 590 520 450 700 600 860 500 1040 620 1230 480 1400 590 1600 520V900H0Z" style="fill:var(--cb-night-2)" opacity=".85"/>' +
              '<path d="M0 720L180 640 380 700 600 600 820 710 1020 640 1250 730 1440 650 1600 700V900H0Z" fill="url(#cbw-rr)"/>' +
              '<path d="M1180 642l6-22 4 10 6-14 3 14 10 2-12 6-4 12h-6z" style="fill:var(--cb-night-1)"/>');
          },
          trails: function () {
            var arcs = ''; for (var i = 0; i < 46; i++) { var r = 40 + i * 19 + rnd(i + 700) * 10, a0 = rnd(i + 800) * 6.28, a1 = a0 + 0.5 + rnd(i + 900) * 0.6; arcs += '<path d="M' + (800 + r * Math.cos(a0)).toFixed(1) + ' ' + (160 + r * Math.sin(a0)).toFixed(1) + 'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 0 1 ' + (800 + r * Math.cos(a1)).toFixed(1) + ' ' + (160 + r * Math.sin(a1)).toFixed(1) + '" opacity="' + (0.25 + rnd(i + 950) * 0.6).toFixed(2) + '"/>'; }
            return svgWall('<linearGradient id="cbw-ts" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-night-1)"/><stop offset="1" style="stop-color:var(--cb-night-2)"/></linearGradient>',
              '<rect width="1600" height="900" fill="url(#cbw-ts)"/><g style="fill:none;stroke:var(--cb-ice);stroke-width:1.6;stroke-linecap:round">' + arcs + '</g>' +
              '<circle cx="800" cy="160" r="5" style="fill:var(--cb-white)"/><circle cx="800" cy="160" r="18" style="fill:var(--cb-ice)" opacity=".2"/>' +
              '<path d="M0 760C300 700 600 740 900 720S1400 690 1600 720V900H0Z" style="fill:var(--cb-night-3)"/>');
          },
          dusk: function () {
            return svgWall('<linearGradient id="cbw-ds" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cb-night-2)"/><stop offset=".55" style="stop-color:var(--cb-rose)"/><stop offset=".8" style="stop-color:var(--cb-orange-1)"/><stop offset="1" style="stop-color:var(--cb-yellow-1)"/></linearGradient>',
              '<rect width="1600" height="900" fill="url(#cbw-ds)"/><circle cx="1100" cy="640" r="90" style="fill:var(--cb-yellow-2)" opacity=".8"/>' +
              '<path d="M0 660L260 560 420 620 640 500 900 640 1150 560 1400 650 1600 590V900H0Z" style="fill:var(--cb-night-3)" opacity=".75"/>' +
              '<path d="M0 760C320 700 700 780 1000 740S1450 720 1600 750V900H0Z" style="fill:var(--cb-night-1)"/>');
          },
          ribbons: function () {
            var rib = ''; for (var i = 0; i < 6; i++) rib += '<path d="M-80 ' + (420 + i * 40) + 'C300 ' + (200 + i * 70) + ' 900 ' + (700 - i * 50) + ' 1680 ' + (300 + i * 30) + '" style="fill:none;stroke:var(--cb-aqua-' + (i % 5 + 1) + ');stroke-width:' + (60 - i * 8) + '" opacity="' + (0.5 - i * 0.06).toFixed(2) + '"/>';
            return svgWall('<linearGradient id="cbw-bs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--cb-aqua-5)"/><stop offset="1" style="stop-color:var(--cb-night-2)"/></linearGradient>',
              '<rect width="1600" height="900" fill="url(#cbw-bs)"/>' + rib);
          },
          lights: function () {
            var dots = ''; var cs = ['--cb-yellow-2', '--cb-orange-2', '--cb-red-2', '--cb-emerald', '--cb-gold-1'];
            for (var i = 0; i < 34; i++) dots += '<circle cx="' + (rnd(i + 1100) * 1600).toFixed(0) + '" cy="' + (rnd(i + 1200) * 900).toFixed(0) + '" r="' + (20 + rnd(i + 1300) * 70).toFixed(0) + '" style="fill:var(' + cs[i % 5] + ')" opacity="' + (0.12 + rnd(i + 1400) * 0.3).toFixed(2) + '"/>';
            return svgWall('<filter id="cbw-bk"><feGaussianBlur stdDeviation="6"/></filter>',
              '<rect width="1600" height="900" style="fill:var(--cb-night-1)"/><g filter="url(#cbw-bk)">' + dots + '</g>');
          },
          crystal: function () {
            var arms = ''; for (var i = 0; i < 6; i++) arms += '<g transform="rotate(' + i * 60 + ' 800 450)"><path d="M800 450V130M800 240l-60-60M800 240l60-60M800 330l-45-45M800 330l45-45"/></g>';
            return svgWall('<radialGradient id="cbw-cs" cx=".5" cy=".5" r=".7"><stop offset="0" style="stop-color:var(--cb-aqua-2)"/><stop offset="1" style="stop-color:var(--cb-aqua-5)"/></radialGradient>',
              '<rect width="1600" height="900" fill="url(#cbw-cs)"/><g style="fill:none;stroke:var(--cb-white);stroke-width:10;stroke-linecap:round" opacity=".55">' + arms + '</g>');
          },
          stripes: function () {
            return svgWall('<pattern id="cbw-pp" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="44" height="44" style="fill:var(--cb-white)"/><rect width="14" height="44" style="fill:var(--cb-red-2)"/><rect x="22" width="4" height="44" style="fill:var(--cb-red-1)" opacity=".6"/></pattern>',
              '<rect width="1600" height="900" fill="url(#cbw-pp)"/><rect width="1600" height="900" style="fill:var(--cb-white)" opacity=".35"/>');
          },
          bubbles: function () {
            return '<div class="cb-wp__sea"></div><div class="cb-wp__caus"></div><div class="cb-wp__caus is-b"></div>' +
              bubbles(16, 11, 'cb-wp__bok') + bubbles(9, 40, 'cb-wp__drop');
          }
        };
        wallEl.innerHTML = WALLS.map(function (w) {
          return '<div class="cb-wp cb-wp--' + w.id + '" data-wall="' + w.id + '">' + WALL_ART[w.id]() + '</div>';
        }).join('');
        function setWall(id, quiet) {
          prefs.wall = id; ctx.store.set('wall', id);
          wallEl.querySelectorAll('.cb-wp').forEach(function (n) { n.classList.toggle('is-on', n.getAttribute('data-wall') === id); });
          if (!quiet) snd.pop();
        }
        setWall(prefs.wall, true);

        /* Aurora curtains: a small canvas (a fifth of the screen) the browser scales up, so the light is soft and cheap. */
        var aur = (function () {
          var cv = $('.cb-wp__aurora', wallEl);
          var g = cv.getContext('2d');
          var cols = null;
          var acc = 1;
          var RIBBONS = [
            { y: 0.40, amp: 0.07, k: 1.6, sp: 0.022, h: 0.34, c: 0, a: 0.75 },
            { y: 0.30, amp: 0.05, k: 2.4, sp: -0.017, h: 0.26, c: 1, a: 0.6 },
            { y: 0.50, amp: 0.045, k: 1.1, sp: 0.013, h: 0.22, c: 2, a: 0.45 }
          ];
          function size() { cv.width = Math.max(64, Math.round(W / 5)); cv.height = Math.max(48, Math.round(H / 5)); acc = 1; }
          function draw(t) {
            if (!cols) cols = ['--cb-emerald', '--cb-teal', '--cb-ice'].map(function (n) { return ctx.token(n); });
            var w = cv.width; var h = cv.height;
            g.clearRect(0, 0, w, h);
            g.globalCompositeOperation = 'lighter';
            g.filter = 'blur(2px)';
            RIBBONS.forEach(function (r, ri) {
              var top = [];
              var bot = [];
              var steps = 36;
              var minY = h; var maxY = 0;
              for (var i = 0; i <= steps; i++) {
                var u = i / steps;
                var yb = (r.y + r.amp * Math.sin(u * r.k * 6.283 + t * r.sp * 6.283) + r.amp * 0.5 * Math.sin(u * r.k * 4.7 - t * r.sp * 9.1 + ri)) * h;
                var yt = yb - r.h * h * (0.65 + 0.35 * Math.sin(u * 7.3 + t * 0.21 + ri * 2));
                top.push([u * w, yt]); bot.push([u * w, yb]);
                minY = Math.min(minY, yt); maxY = Math.max(maxY, yb);
              }
              var gr = g.createLinearGradient(0, minY, 0, maxY);
              gr.addColorStop(0, hexA(cols[r.c], 0));
              gr.addColorStop(0.65, hexA(cols[r.c], r.a * 0.35));
              gr.addColorStop(1, hexA(cols[r.c], r.a));
              g.fillStyle = gr;
              g.beginPath();
              g.moveTo(top[0][0], top[0][1]);
              top.forEach(function (p) { g.lineTo(p[0], p[1]); });
              for (var j = bot.length - 1; j >= 0; j--) g.lineTo(bot[j][0], bot[j][1]);
              g.closePath(); g.fill();
              /* vertical rays */
              g.strokeStyle = gr; g.lineWidth = 1;
              for (var x = 0; x <= steps; x += 1) {
                var a = 0.5 + 0.5 * Math.sin(x * 2.17 + t * 0.6 + ri * 3.1) * Math.sin(x * 0.73 - t * 0.37);
                if (a < 0.35) continue;
                g.globalAlpha = (a - 0.35) * 0.9;
                g.beginPath(); g.moveTo(top[x][0], top[x][1]); g.lineTo(bot[x][0], bot[x][1]); g.stroke();
              }
              g.globalAlpha = 1;
            });
          }
          return {
            size: size,
            tick: function (dt, t) {
              acc += dt;
              if (acc < 1 / 30) return;
              acc = 0;
              draw(t / 1000);
            },
            still: function () { draw(12); }
          };
        })();
        aur.size();
        if (reduced) aur.still();
        ctx.frame(function (dt, t) {
          if (reduced || prefs.wall !== 'aurora' || anyMaxed()) return;
          aur.tick(dt, t);
        });

        /* ============================================================ menus */
        var openMenus = []; // stack of { el, items, parentRow }
        var menuBarOpen = null; // which menu-bar title is open
        function closeMenus() {
          openMenus.splice(0).forEach(function (m) { m.el.remove(); });
          if (menuBarOpen) menuBarOpen.classList.remove('is-open');
          menuBarOpen = null;
          deskMenuOpen = false;
        }
        function closeSubmenusAbove(level) {
          while (openMenus.length > level + 1) openMenus.pop().el.remove();
        }
        function showMenu(items, x, y, level, flipX) {
          level = level || 0;
          closeSubmenusAbove(level - 1);
          var m = el('<div class="cb-menu" role="menu"></div>');
          items.forEach(function (it) {
            if (it.sep) { m.appendChild(el('<div class="cb-menu__sep"></div>')); return; }
            var row = el('<button class="cb-menu__row" role="menuitem"' + (it.disabled ? ' disabled' : '') + '>' +
              '<span class="cb-menu__check">' + (it.checked ? A.use('check') : '') + '</span>' +
              '<span class="cb-menu__label">' + esc(it.label) + '</span>' +
              (it.sub ? '<span class="cb-menu__more">' + A.use('chev') + '</span>' : (it.key ? '<span class="cb-menu__key">' + esc(it.key) + '</span>' : '')) +
              '</button>');
            ctx.on(row, 'pointerenter', function () {
              m.querySelectorAll('.cb-menu__row.is-hot').forEach(function (r) { r.classList.remove('is-hot'); });
              if (it.disabled) return;
              row.classList.add('is-hot');
              closeSubmenusAbove(level);
              if (it.sub) {
                var rr = row.getBoundingClientRect(); var base = root.getBoundingClientRect();
                showMenu(it.sub, rr.right - base.left - 4, rr.top - base.top - 5, level + 1, rr.left - base.left + 4);
              }
            });
            ctx.on(row, 'click', function () {
              if (it.disabled || it.sub) return;
              closeMenus();
              it.run();
            });
            m.appendChild(row);
          });
          layerEl.appendChild(m);
          var mw = m.offsetWidth; var mh = m.offsetHeight;
          if (x + mw > W - 4) x = level ? flipX - mw : W - mw - 4;
          m.style.left = Math.max(4, x) + 'px';
          m.style.top = clamp(y, MB, H - mh - 4) + 'px';
          if (level === 0 && y <= MB + 1) m.classList.add('is-drop');
          openMenus[level] = { el: m };
          return m;
        }

        /* ============================================================ menu bar */
        mbEl.innerHTML =
          '<div class="cb-mb__l">' +
            '<button class="cb-mb__item cb-mb__claus" data-menu="claus" aria-label="Claus menu">' + A.use('flake', 'cb-mb__flake') + '</button>' +
            '<button class="cb-mb__item cb-mb__app" data-menu="app"></button>' +
            '<button class="cb-mb__item" data-menu="view">View</button>' +
            '<button class="cb-mb__item" data-menu="go">Go</button>' +
            '<button class="cb-mb__item cb-mb__bm" data-menu="bookmarks" hidden>Bookmarks</button>' +
          '</div>' +
          '<div class="cb-mb__r">' +
            '<span class="cb-mb__stat" title="North Pole Wi-Fi: 4 bars, all snow">' + A.use('wifi', 'cb-mb__ic') + '</span>' +
            '<button class="cb-mb__item cb-mb__snd" aria-label="Sound"></button>' +
            '<span class="cb-mb__clock"></span>' +
            '<button class="cb-mb__spot" aria-label="Spotlight">' + A.use('search', 'cb-mb__ic') + '</button>' +
          '</div>';
        var mbApp = $('.cb-mb__app', mbEl);
        var mbBm = $('.cb-mb__bm', mbEl);
        var mbSnd = $('.cb-mb__snd', mbEl);
        var mbClock = $('.cb-mb__clock', mbEl);
        function drawSound() { mbSnd.innerHTML = A.use(prefs.muted ? 'mute' : 'sound', 'cb-mb__ic'); mbSnd.setAttribute('aria-pressed', String(!prefs.muted)); }
        drawSound();
        ctx.on(mbSnd, 'click', function () { prefs.muted = !prefs.muted; ctx.store.set('muted', prefs.muted); drawSound(); snd.pop(); });
        var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        function tickClock() {
          var d = new Date(); var hr = d.getHours(); var m = d.getMinutes();
          mbClock.textContent = DAYS[d.getDay()] + ' ' + ((hr + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + ' ' + (hr < 12 ? 'AM' : 'PM');
        }
        tickClock();

        function wallItems() {
          return WALLS.map(function (w) { return { label: w.name, checked: prefs.wall === w.id, run: function () { setWall(w.id); } }; });
        }
        function siteItems() {
          return SITES.map(function (s) { return { label: s.title + '  (' + s.domain + ')', run: function () { openBrowser(s.domain); } }; });
        }
        var MENUS = {
          claus: function () {
            return [
              { label: 'About This ClausBook', run: openAbout },
              { sep: true },
              { label: 'Wallpapers…', run: openWallpapers },
              { label: 'Switch Wallpaper', sub: wallItems() },
              { sep: true },
              { label: 'Shut Down…', run: function () {
                alertBox('Shut Down blocked by Workshop IT until Dec 25', 'Santa’s ClausBook stays on for the whole season. To set it down for now, press Esc.');
              } }
            ];
          },
          app: function () {
            var a = activeApp();
            if (a === 'sleighfari') {
              return [
                { label: 'About Sleighfari', run: function () { alertBox('Sleighfari 4', 'The fastest browser on the North Pole, and the only one Workshop IT allows.'); } },
                { sep: true },
                { label: 'New Tab', key: '⌘T', run: function () { newTab('top-sites'); } },
                { label: 'Close Tab', key: '⌘W', disabled: !browser || browser.tabs.length < 2, run: function () { closeTab(browser.active); } },
                { sep: true },
                { label: 'Quit Sleighfari', key: '⌘Q', run: function () { closeWin(browser.win); } }
              ];
            }
            if (a === 'notes' || a === 'trash') {
              var w = apps[a].win;
              return [{ label: 'Close ' + apps[a].title, run: function () { closeWin(w); } }];
            }
            return [{ label: 'About Claus OS X', run: openAbout }, { sep: true }, { label: 'Empty Trash…', run: emptyTrash }];
          },
          view: function () {
            return [{ label: 'Show Widgets', checked: prefs.widgets, run: function () { setWidgets(!prefs.widgets); } }, { sep: true }].concat(wallItems());
          },
          go: function () {
            return [{ label: 'Sleighfari', run: function () { openBrowser(); } }, { label: 'Top Sites', run: function () { openBrowser('top-sites'); } }]
              .concat(siteItems()).concat([{ sep: true }, { label: 'Notes', run: openNotes }, { label: 'Trash', run: openTrash }]);
          },
          bookmarks: function () {
            return [{ label: 'Show Top Sites', run: function () { openBrowser('top-sites'); } }, { sep: true }].concat(siteItems());
          }
        };
        function openBarMenu(btn) {
          closeMenus(); closeSpot();
          var name = btn.getAttribute('data-menu');
          var r = btn.getBoundingClientRect(); var base = root.getBoundingClientRect();
          showMenu(MENUS[name](), r.left - base.left, MB);
          btn.classList.add('is-open');
          menuBarOpen = btn;
          snd.pop();
        }
        mbEl.querySelectorAll('[data-menu]').forEach(function (btn) {
          ctx.on(btn, 'pointerdown', function (e) {
            e.preventDefault();
            if (menuBarOpen === btn) { closeMenus(); return; }
            openBarMenu(btn);
          });
          ctx.on(btn, 'pointerenter', function () { if (menuBarOpen && menuBarOpen !== btn) openBarMenu(btn); });
        });

        /* ---- Spotlight */
        var spot = null;
        function closeSpot() { if (spot) { spot.remove(); spot = null; } }
        function spotResults(q) {
          q = norm(q);
          var all = [{ label: 'Sleighfari', kind: 'Application', icon: A.use('sleighfari', 'cb-spot__ic'), run: function () { openBrowser(); } }]
            .concat(SITES.map(function (s) { return { label: s.title, kind: s.domain, icon: siteIcon(s, 'cb-spot__ic'), terms: [s.domain].concat(s.aliases || []), run: function () { openBrowser(s.domain); } }; }))
            .concat([
              { label: 'Notes', kind: 'Application', icon: A.use('notes', 'cb-spot__ic'), run: openNotes },
              { label: 'Trash', kind: 'Folder', icon: A.use('trash', 'cb-spot__ic'), run: openTrash }
            ])
            .concat(WALLS.map(function (w) { return { label: w.name, kind: 'Wallpaper', icon: '<span class="cb-spot__sw cb-spot__sw--' + w.id + '"></span>', run: function () { setWall(w.id); } }; }));
          if (!q) return all;
          return all.filter(function (r) {
            return r.label.toLowerCase().indexOf(q) !== -1 || (r.terms || []).some(function (t) { return t.indexOf(q) === 0; });
          });
        }
        function openSpot() {
          if (spot) { closeSpot(); return; }
          closeMenus();
          spot = el('<div class="cb-spot" role="search"><div class="cb-spot__top"><span class="cb-spot__name">Spotlight</span>' +
            '<input class="cb-spot__in" type="text" spellcheck="false" autocomplete="off" aria-label="Spotlight"></div><div class="cb-spot__list"></div></div>');
          layerEl.appendChild(spot);
          var input = $('.cb-spot__in', spot); var list = $('.cb-spot__list', spot);
          var hits = []; var sel = 0;
          function draw() {
            hits = spotResults(input.value).slice(0, 8);
            sel = clamp(sel, 0, Math.max(0, hits.length - 1));
            list.innerHTML = hits.length ? hits.map(function (r, i) {
              return '<button class="cb-spot__row' + (i === sel ? ' is-sel' : '') + '" data-i="' + i + '">' + r.icon + '<b>' + esc(r.label) + '</b><i>' + esc(r.kind) + '</i></button>';
            }).join('') : '<p class="cb-spot__none">No results. Workshop IT keeps the rest of the internet off this laptop.</p>';
          }
          ctx.on(input, 'input', function () { sel = 0; draw(); });
          ctx.on(input, 'keydown', function (e) {
            if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); draw(); e.preventDefault(); }
            else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
            else if (e.key === 'Enter' && hits[sel]) { var r = hits[sel]; closeSpot(); r.run(); }
          });
          ctx.on(list, 'click', function (e) {
            var b = e.target.closest('[data-i]'); if (!b) return;
            var r = hits[+b.getAttribute('data-i')]; closeSpot(); r.run();
          });
          draw();
          input.focus();
        }
        ctx.on($('.cb-mb__spot', mbEl), 'pointerdown', function (e) { e.preventDefault(); openSpot(); });

        /* ============================================================ alerts, Quick Look */
        var alertEl = null;
        function closeAlert() { if (alertEl) { var a = alertEl; alertEl = null; a.classList.add('is-out'); ctx.timeout(function () { a.remove(); }, 160); } }
        function alertBox(title, text, icon) {
          closeAlert(); closeMenus();
          alertEl = el('<div class="cb-alert-wrap"><div class="cb-alert" role="alertdialog" aria-label="' + esc(title) + '">' +
            '<div class="cb-alert__ic">' + (icon || '<span class="cb-orb">' + A.use('flake', 'cb-orb__flake') + '</span>') + '</div>' +
            '<div class="cb-alert__txt"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>' +
            '<div class="cb-alert__btns"><button class="cb-aqua is-default">OK</button></div></div></div></div>');
          layerEl.appendChild(alertEl);
          var ok = $('.cb-aqua', alertEl);
          ctx.on(ok, 'click', closeAlert);
          ctx.on(alertEl, 'keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); closeAlert(); } });
          ok.focus();
          snd.pop();
        }
        var qlEl = null;
        function closeQL() { if (qlEl) { qlEl.remove(); qlEl = null; } }

        /* ============================================================ windows */
        var wins = [];
        var zTop = 10;
        var activeWin = null;
        var apps = {
          sleighfari: { title: 'Sleighfari', win: null },
          notes: { title: 'Notes', win: null },
          trash: { title: 'Trash', win: null },
          wallpapers: { title: 'Wallpapers', win: null }
        };
        function activeApp() { return activeWin && !activeWin.min ? activeWin.app : null; }
        function anyMaxed() { return wins.some(function (w) { return w.max && !w.min; }); }
        function desktopRect() { return { x: 0, y: MB, w: W, h: H - MB - dockH() }; }
        function dockH() { return Math.round(iconSize() * 1.2); }
        function iconSize() { return H < 700 ? 46 : H < 900 ? 54 : 64; }

        function placeWin(w) {
          var r = w.max ? desktopRect() : w.r;
          w.el.classList.toggle('is-max', !!w.max);
          w.el.style.transform = 'translate(' + Math.round(r.x) + 'px,' + Math.round(r.y) + 'px)';
          w.el.style.width = Math.round(r.w) + 'px';
          w.el.style.height = Math.round(r.h) + 'px';
        }
        function clampWin(w) {
          var r = w.r;
          r.w = clamp(r.w, w.minW, Math.max(w.minW, W - 8));
          r.h = clamp(r.h, w.minH, Math.max(w.minH, H - MB - 8));
          r.x = clamp(r.x, 60 - r.w, W - 60);
          r.y = clamp(r.y, MB, H - 40);
        }
        function updateAppName() {
          var a = activeApp();
          mbApp.textContent = a ? apps[a].title : 'Desktop';
          mbBm.hidden = a !== 'sleighfari';
          ctx.window.setTitle(a === 'sleighfari' && browser ? 'ClausBook: ' + (browser.active.title || 'Sleighfari') : 'ClausBook');
          drawDockDots();
        }
        function focusWin(w) {
          if (activeWin === w && !w.min) return;
          w.el.style.zIndex = String(++zTop);
          wins.forEach(function (o) { o.el.classList.toggle('is-active', o === w); });
          activeWin = w;
          updateAppName();
        }
        function blurWins() {
          wins.forEach(function (o) { o.el.classList.remove('is-active'); });
          activeWin = null;
          updateAppName();
        }
        function makeWin(o) {
          var w = {
            app: o.app, minW: o.minW || 240, minH: o.minH || 160, onClose: o.onClose, min: false, max: false,
            r: { x: o.x, y: o.y, w: o.w, h: o.h }
          };
          w.el = el('<section class="cb-win ' + (o.cls || '') + '" aria-label="' + esc(o.title) + '">' +
            '<header class="cb-win__bar"><div class="cb-lights">' +
              '<button class="cb-light is-close" aria-label="Close"></button>' +
              '<button class="cb-light is-min" aria-label="Minimize"></button>' +
              '<button class="cb-light is-zoom" aria-label="Zoom"></button>' +
            '</div><div class="cb-win__title">' + esc(o.title) + '</div>' + (o.barExtra || '') + '</header>' +
            '<div class="cb-win__body"></div>' + (o.resizable === false ? '' : '<div class="cb-win__grip" aria-hidden="true"></div>') + '</section>');
          w.body = $('.cb-win__body', w.el);
          w.titleEl = $('.cb-win__title', w.el);
          w.setTitle = function (t) { w.titleEl.textContent = t; };
          clampWin(w); placeWin(w);
          winsEl.appendChild(w.el);
          wins.push(w);
          var bar = $('.cb-win__bar', w.el);
          ctx.on(w.el, 'pointerdown', function () { focusWin(w); }, true);
          ctx.on($('.is-close', w.el), 'click', function () { closeWin(w); });
          ctx.on($('.is-min', w.el), 'click', function () { minimizeWin(w); });
          ctx.on($('.is-zoom', w.el), 'click', function () { zoomWin(w); });
          dragger(bar, function (e) {
            return !e.target.closest('button, input, .sf-tab, .sf-mark, a') && { x: w.r.x, y: w.r.y, max: w.max };
          }, function (s, dx, dy) {
            if (s.max) { w.max = false; w.r.x = clamp(s.px - w.r.w / 2, 0, W - w.r.w); s.x = w.r.x; s.max = false; s.y = MB; w.r.y = MB; }
            w.r.x = s.x + dx; w.r.y = s.y + dy; clampWin(w); placeWin(w);
          });
          var grip = $('.cb-win__grip', w.el);
          if (grip) {
            dragger(grip, function () { return { w: w.r.w, h: w.r.h }; }, function (s, dx, dy) {
              w.max = false; w.r.w = s.w + dx; w.r.h = s.h + dy; clampWin(w); placeWin(w);
            });
          }
          ctx.on(bar, 'dblclick', function (e) { if (!e.target.closest('button, input, .sf-tab, .sf-mark')) minimizeWin(w); });
          if (!reduced) {
            w.el.classList.add('is-opening');
            ctx.timeout(function () { w.el.classList.remove('is-opening'); }, 260);
          }
          focusWin(w);
          return w;
        }
        /* Pointer drag with capture: start(e) returns the state to keep (or false), move(state, dx, dy). */
        function dragger(handle, start, move) {
          var s = null; var x0 = 0; var y0 = 0;
          ctx.on(handle, 'pointerdown', function (e) {
            if (e.button !== 0) return;
            var st = start(e); if (!st) return;
            s = st; s.px = e.clientX - root.getBoundingClientRect().left; x0 = e.clientX; y0 = e.clientY;
            handle.setPointerCapture(e.pointerId);
            root.classList.add('is-dragging');
          });
          ctx.on(handle, 'pointermove', function (e) { if (s) move(s, e.clientX - x0, e.clientY - y0); });
          var end = function () { if (s) { s = null; root.classList.remove('is-dragging'); } };
          ctx.on(handle, 'pointerup', end);
          ctx.on(handle, 'pointercancel', end);
        }
        function dockTarget(app) {
          var item = dockItemsEl.querySelector('[data-k="' + app + '"]');
          var base = root.getBoundingClientRect();
          if (!item) return { x: W / 2, y: H };
          var r = item.getBoundingClientRect();
          return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
        }
        function minimizeWin(w) {
          if (w.min) return;
          var t = dockTarget(w.app); var r = w.max ? desktopRect() : w.r; var sc = 0.06;
          snd.swish();
          w.min = true;
          var finish = function () { if (w.min) w.el.hidden = true; };
          if (reduced) finish();
          else {
            w.el.classList.add('is-genie');
            w.el.style.transform = 'translate(' + (t.x - r.w * sc / 2) + 'px,' + (t.y - r.h * sc / 2) + 'px) scale(' + sc + ')';
            w.el.style.opacity = '0';
            ctx.timeout(finish, 380);
          }
          if (activeWin === w) {
            var next = topWin(w);
            if (next) focusWin(next); else blurWins();
          }
          bounce(w.app, false);
        }
        function restoreWin(w) {
          if (!w.min) { focusWin(w); return; }
          w.min = false;
          w.el.hidden = false;
          focusWin(w);
          if (reduced) { w.el.style.opacity = ''; placeWin(w); return; }
          void w.el.offsetWidth;
          w.el.style.opacity = '';
          placeWin(w);
          ctx.timeout(function () { if (!w.min) w.el.classList.remove('is-genie'); }, 400);
          snd.swish();
        }
        function zoomWin(w) {
          w.el.classList.add('is-genie');
          w.max = !w.max;
          placeWin(w);
          ctx.timeout(function () { w.el.classList.remove('is-genie'); }, 300);
        }
        function topWin(except) {
          var best = null; var z = -1;
          wins.forEach(function (o) { if (o !== except && !o.min && +o.el.style.zIndex > z) { z = +o.el.style.zIndex; best = o; } });
          return best;
        }
        function closeWin(w) {
          var i = wins.indexOf(w); if (i === -1) return;
          wins.splice(i, 1);
          if (w.onClose) w.onClose();
          if (apps[w.app] && apps[w.app].win === w) apps[w.app].win = null;
          w.el.classList.add('is-closing');
          ctx.timeout(function () { w.el.remove(); }, reduced ? 0 : 170);
          if (activeWin === w) { var next = topWin(w); if (next) focusWin(next); else blurWins(); }
          drawDockDots();
        }

        /* ============================================================ Sleighfari */
        var browser = null;
        var tabSeq = 0;
        var REASONS = {
          'google.com': 'Searching the whole internet for presents spoils the surprise. Elf IT switched search off in 1998 and nobody has missed it.',
          'youtube.com': 'Reindeer videos cut workshop output by forty per cent. They unblock on Boxing Day.',
          'facebook.com': 'Social networks are where the Naughty List leaks. Blocked for the season.',
          'instagram.com': 'Social networks are where the Naughty List leaks. Blocked for the season.',
          'tiktok.com': 'Social networks are where the Naughty List leaks. Blocked for the season.',
          'x.com': 'Social networks are where the Naughty List leaks. Blocked for the season.',
          'twitter.com': 'Social networks are where the Naughty List leaks. Blocked for the season.',
          'amazon.com': 'The North Pole makes its own presents. Shopping anywhere else is a trust issue.',
          'netflix.com': 'Workshop screens show Claus TV+ only, and only on Sundays.'
        };
        function resolve(input) {
          var raw = String(input || '').trim().toLowerCase();
          if (!raw) return null;
          if (raw === 'top sites' || raw === 'topsites') return { url: 'top-sites' };
          var q = norm(raw);
          for (var i = 0; i < SITES.length; i++) {
            var s = SITES[i];
            if (q === s.domain || q === s.id || q === s.title.toLowerCase()) return { url: s.domain };
            if ((s.aliases || []).indexOf(q) !== -1) return { url: s.domain, from: q };
          }
          return { url: 'blocked:' + (q || raw) };
        }
        function displayUrl(url) {
          if (url === 'top-sites') return '';
          return 'http://' + (url.indexOf('blocked:') === 0 ? url.slice(8) : url) + '/';
        }
        function isShown(tab) { return browser && browser.active === tab && !browser.win.min; }
        function isFront(tab) { return isShown(tab) && activeWin === browser.win && !loginOn && !openMenus.length && !spot && !alertEl; }

        function openBrowser(url) {
          if (browser) {
            restoreWin(browser.win);
            if (url) {
              var cur = browser.active.hist[browser.active.i];
              if (cur === 'top-sites' || cur === url) go(browser.active, url);
              else newTab(url);
            }
            return;
          }
          bounce('sleighfari', true);
          var dr = desktopRect();
          // keep the traffic lights out of core's Put down corner (its full label is about 150px wide)
          var sfX = Math.max(dr.x + dr.w * 0.06, 168);
          var w = makeWin({
            app: 'sleighfari', title: 'Sleighfari', cls: 'cb-win--sf', minW: 520, minH: 340,
            x: sfX, y: dr.y + 14, w: Math.min(dr.w * 0.88, dr.w - sfX - dr.w * 0.03), h: dr.h - 22,
            onClose: function () {
              browser.tabs.forEach(unmountTab);
              browser = null;
              updateAppName();
            }
          });
          apps.sleighfari.win = w;
          w.body.innerHTML =
            '<div class="sf">' +
              '<div class="sf-tool">' +
                '<div class="sf-seg"><button class="sf-btn" data-act="back" aria-label="Back">' + A.use('back') + '</button>' +
                '<button class="sf-btn" data-act="fwd" aria-label="Forward">' + A.use('fwd') + '</button></div>' +
                '<button class="sf-btn is-solo" data-act="reload" aria-label="Refresh">' + A.use('reload') + '</button>' +
                '<button class="sf-btn is-solo" data-act="home" aria-label="Home">' + A.use('home') + '</button>' +
                '<label class="sf-addr"><span class="sf-addr__fav"></span>' +
                  '<input class="sf-addr__in" type="text" spellcheck="false" autocomplete="off" aria-label="Address" placeholder="Go to this address">' +
                  '<span class="sf-addr__bar"></span></label>' +
              '</div>' +
              '<div class="sf-marks"><button class="sf-mark is-grid" data-url="top-sites" aria-label="Top Sites">' + A.use('topsites') + '</button>' +
                SITES.map(function (s) { return '<button class="sf-mark" data-url="' + esc(s.domain) + '">' + siteIcon(s, 'sf-mark__ic') + esc(s.title) + '</button>'; }).join('') +
              '</div>' +
              '<div class="sf-tabs" role="tablist"><div class="sf-tabs__list"></div><button class="sf-tabs__new" aria-label="New tab">' + A.use('plus') + '</button></div>' +
              '<div class="sf-view"></div>' +
              '<div class="sf-ac" hidden></div>' +
              '<div class="sf-toast" hidden></div>' +
            '</div>';
          var B = browser = {
            win: w, tabs: [], active: null,
            view: $('.sf-view', w.body), list: $('.sf-tabs__list', w.body),
            addr: $('.sf-addr', w.body), input: $('.sf-addr__in', w.body), fav: $('.sf-addr__fav', w.body),
            ac: $('.sf-ac', w.body), toast: $('.sf-toast', w.body),
            back: $('[data-act="back"]', w.body), fwd: $('[data-act="fwd"]', w.body)
          };
          ctx.on($('.sf-tool', w.body), 'click', function (e) {
            var b = e.target.closest('[data-act]'); if (!b) return;
            var t = B.active; var act = b.getAttribute('data-act');
            if (act === 'back' && t.i > 0) { t.i--; render(t); }
            else if (act === 'fwd' && t.i < t.hist.length - 1) { t.i++; render(t); }
            else if (act === 'reload') render(t);
            else if (act === 'home') go(t, 'top-sites');
          });
          ctx.on($('.sf-marks', w.body), 'click', function (e) {
            var b = e.target.closest('[data-url]'); if (b) go(B.active, b.getAttribute('data-url'));
          });
          ctx.on($('.sf-tabs__new', w.body), 'click', function () { newTab('top-sites'); B.input.focus(); });
          ctx.on(B.list, 'pointerdown', function (e) {
            var x = e.target.closest('.sf-tab__x');
            var tabEl = e.target.closest('.sf-tab');
            if (!tabEl) return;
            var tab = B.tabs.filter(function (t) { return t.el === tabEl; })[0];
            if (x) { e.stopPropagation(); closeTab(tab); return; }
            showTab(tab);
          });
          addrBar(B);
          newTab(url || 'top-sites');
        }

        function newTab(url) {
          if (!browser) { openBrowser(url); return; }
          var B = browser;
          var tab = { id: ++tabSeq, hist: [], i: -1, title: '', site: null };
          tab.el = el('<div class="sf-tab" role="tab"><button class="sf-tab__x" aria-label="Close tab">' + A.use('x') + '</button>' +
            '<span class="sf-tab__fav"></span><span class="sf-tab__t"></span></div>');
          tab.page = el('<div class="sf-page"></div>');
          B.list.appendChild(tab.el);
          B.view.appendChild(tab.page);
          B.tabs.push(tab);
          showTab(tab);
          go(tab, url);
          return tab;
        }
        function showTab(tab) {
          var B = browser;
          B.active = tab;
          B.tabs.forEach(function (t) { t.el.classList.toggle('is-on', t === tab); t.page.classList.toggle('is-on', t === tab); });
          B.list.classList.toggle('is-single', B.tabs.length === 1);
          closeAC();
          syncChrome();
        }
        function closeTab(tab) {
          var B = browser; if (!B) return;
          if (B.tabs.length === 1) { closeWin(B.win); return; }
          var i = B.tabs.indexOf(tab);
          unmountTab(tab);
          tab.el.remove(); tab.page.remove();
          B.tabs.splice(i, 1);
          if (B.active === tab) showTab(B.tabs[Math.min(i, B.tabs.length - 1)]);
          else B.list.classList.toggle('is-single', B.tabs.length === 1);
        }
        function go(tab, url) {
          tab.hist = tab.hist.slice(0, tab.i + 1);
          tab.hist.push(url);
          tab.i = tab.hist.length - 1;
          render(tab);
        }
        function syncChrome() {
          var B = browser; if (!B) return;
          var t = B.active; var url = t.hist[t.i] || 'top-sites';
          if (document.activeElement !== B.input) B.input.value = displayUrl(url);
          var site = siteByDomain(url);
          B.fav.innerHTML = site ? siteIcon(site, 'sf-fav') : A.use(url === 'top-sites' ? 'topsites' : 'globe', 'sf-fav');
          B.back.disabled = t.i <= 0;
          B.fwd.disabled = t.i >= t.hist.length - 1;
          B.win.setTitle(t.title || 'Sleighfari');
          updateAppName();
        }
        function updateTab(tab) {
          var url = tab.hist[tab.i];
          var site = siteByDomain(url);
          $('.sf-tab__t', tab.el).textContent = tab.title || 'Untitled';
          $('.sf-tab__fav', tab.el).innerHTML = site ? siteIcon(site, 'sf-fav') : A.use(url === 'top-sites' ? 'topsites' : 'globe', 'sf-fav');
          if (browser && browser.active === tab) syncChrome();
        }
        function unmountTab(tab) {
          if (tab.site) { tab.site.dispose(); tab.site = null; }
        }
        function render(tab) {
          unmountTab(tab);
          var url = tab.hist[tab.i];
          tab.page.innerHTML = '';
          tab.page.className = 'sf-page' + (browser.active === tab ? ' is-on' : '');
          if (url === 'top-sites') { tab.title = 'Top Sites'; topSites(tab); }
          else if (url.indexOf('blocked:') === 0) { tab.title = 'Blocked by Workshop IT'; firewall(tab, url.slice(8)); }
          else {
            var site = siteByDomain(url);
            tab.title = site.title;
            mountSite(tab, site);
          }
          updateTab(tab);
          if (browser.active === tab) loadingBar();
        }
        function loadingBar() {
          var a = browser.addr;
          a.classList.remove('is-loading'); void a.offsetWidth; a.classList.add('is-loading');
        }
        function toast(text) {
          var t = browser.toast;
          t.textContent = text; t.hidden = false;
          t.classList.remove('is-in'); void t.offsetWidth; t.classList.add('is-in');
          ctx.timeout(function () { if (browser && browser.toast === t && t.textContent === text) t.hidden = true; }, 2600);
        }

        /* ---- address bar + autocomplete */
        var acState = { hits: [], sel: -1 };
        function closeAC() { if (browser) { browser.ac.hidden = true; acState.hits = []; acState.sel = -1; } }
        function addrBar(B) {
          var input = B.input;
          function suggest(q) {
            q = norm(q);
            return SITES.map(function (s) {
              if (!q) return { site: s };
              if (s.domain.indexOf(q) === 0 || s.title.toLowerCase().indexOf(q) === 0 || s.id.indexOf(q) === 0) return { site: s };
              var al = (s.aliases || []).filter(function (a) { return a.indexOf(q) === 0; })[0];
              return al ? { site: s, via: al } : null;
            }).filter(Boolean).slice(0, 7);
          }
          function draw() {
            var hits = acState.hits;
            if (!hits.length) { B.ac.hidden = true; return; }
            B.ac.innerHTML = hits.map(function (h, i) {
              return '<button class="sf-ac__row' + (i === acState.sel ? ' is-sel' : '') + '" data-i="' + i + '">' + siteIcon(h.site, 'sf-ac__ic') +
                '<span class="sf-ac__txt"><b>' + esc(h.site.title) + '</b><i>http://' + esc(h.site.domain) + '/</i></span>' +
                (h.via ? '<em>' + esc(h.via) + ' ' + A.use('arrow', 'sf-ac__arrow') + ' ' + esc(h.site.domain) + '</em>' : '<em>' + esc(h.site.blurb || '') + '</em>') +
                '</button>';
            }).join('');
            B.ac.hidden = false;
            var ar = B.addr.getBoundingClientRect(); var wr = B.win.el.getBoundingClientRect();
            B.ac.style.left = (ar.left - wr.left) + 'px';
            B.ac.style.top = (ar.bottom - wr.top + 3) + 'px';
            B.ac.style.width = ar.width + 'px';
          }
          function submit(text) {
            var r = acState.sel >= 0 && acState.hits[acState.sel] ? { url: acState.hits[acState.sel].site.domain, from: acState.hits[acState.sel].via } : resolve(text);
            closeAC();
            if (!r) return;
            input.blur();
            go(B.active, r.url);
            if (r.from) toast(r.from + ' redirects to ' + r.url + ' on Santa’s network');
          }
          ctx.on(input, 'focus', function () { input.select(); });
          ctx.on(input, 'blur', function () { ctx.timeout(function () { if (browser && document.activeElement !== input) { closeAC(); syncChrome(); } }, 120); });
          ctx.on(input, 'input', function () {
            acState.hits = input.value.trim() ? suggest(input.value) : [];
            acState.sel = acState.hits.length ? 0 : -1;
            draw();
          });
          ctx.on(input, 'keydown', function (e) {
            if (e.key === 'ArrowDown' && acState.hits.length) { acState.sel = (acState.sel + 1) % acState.hits.length; draw(); e.preventDefault(); }
            else if (e.key === 'ArrowUp' && acState.hits.length) { acState.sel = (acState.sel - 1 + acState.hits.length) % acState.hits.length; draw(); e.preventDefault(); }
            else if (e.key === 'Enter') { e.preventDefault(); submit(input.value); }
          });
          ctx.on(B.ac, 'pointerdown', function (e) {
            var b = e.target.closest('[data-i]'); if (!b) return;
            e.preventDefault();
            acState.sel = +b.getAttribute('data-i');
            submit(input.value);
          });
        }

        /* ---- Top Sites: the curved glass wall */
        function topSites(tab) {
          var n = SITES.length;
          var total = n <= 6 ? 6 : n <= 8 ? 8 : n <= 12 ? 12 : Math.ceil(n / 5) * 5;
          var cols = total === 6 ? 3 : total <= 12 ? 4 : 5;
          var tiles = '';
          for (var i = 0; i < total; i++) {
            var c = (i % cols) - (cols - 1) / 2;
            var style = ' style="--c:' + c + ';--ac:' + Math.abs(c) + ';--i:' + i + '"';
            var s = SITES[i];
            if (s) {
              tiles += '<button class="ts-tile" data-url="' + esc(s.domain) + '"' + style + '><span class="ts-shot">' +
                '<span class="ts-fallback">' + siteIcon(s, 'ts-fallback__ic') + '<b>' + esc(s.title) + '</b></span>' +
                (s.preview ? '<img src="' + BASE + 'sites/' + esc(s.id) + '/' + esc(s.preview) + '" alt="" onerror="this.remove()">' : '') +
                '<span class="ts-gloss"></span></span><span class="ts-name">' + esc(s.title) + '</span></button>';
            } else {
              tiles += '<span class="ts-tile is-empty"' + style + '><span class="ts-shot">' + A.use('flake', 'ts-empty') + '</span><span class="ts-name">&nbsp;</span></span>';
            }
          }
          tab.page.innerHTML = '<div class="ts"><div class="ts-aurora"></div><div class="ts-stage"><div class="ts-wall" style="--cols:' + cols + '">' + tiles + '</div></div>' +
            '<div class="ts-bar"><span class="ts-pill is-on">Top Sites</span><span class="ts-note">' + n + ' Santa-approved site' + (n === 1 ? '' : 's') + '</span></div></div>';
          ctx.on(tab.page.querySelector('.ts'), 'click', function (e) {
            var b = e.target.closest('[data-url]'); if (b) go(tab, b.getAttribute('data-url'));
          });
        }

        /* ---- the Workshop IT firewall */
        function firewall(tab, host) {
          var key = host.replace(/^[^.]*\.(?=[^.]+\.[^.]+$)/, '');
          var why = REASONS[host] || REASONS[key] || REASONS[host + '.com'] ||
            'This address is not on Santa’s approved list, so Elf IT turned it away at the gate. Try one of the sites below instead.';
          var code = 0; for (var i = 0; i < host.length; i++) code = (code * 31 + host.charCodeAt(i)) % 9000;
          tab.page.innerHTML = '<div class="fw"><div class="fw-card">' +
            A.use('shield', 'fw-shield') +
            '<p class="fw-kicker">Workshop IT Firewall</p>' +
            '<h1 class="fw-h">' + esc(host) + ' is blocked</h1>' +
            '<p class="fw-why">' + esc(why) + '</p>' +
            '<dl class="fw-ticket"><dt>Request</dt><dd>' + esc(displayUrl('blocked:' + host)) + '</dd>' +
            '<dt>Rule</dt><dd>NP-' + (1000 + code) + ': not on Santa’s approved list</dd>' +
            '<dt>Unblocks</dt><dd>December 26</dd></dl>' +
            '<p class="fw-go">Santa-approved sites</p><div class="fw-sites">' +
            SITES.map(function (s) { return '<button class="fw-site" data-url="' + esc(s.domain) + '">' + siteIcon(s, 'fw-site__ic') + '<span><b>' + esc(s.title) + '</b><i>' + esc(s.domain) + '</i></span></button>'; }).join('') +
            '</div></div></div>';
          ctx.on(tab.page.querySelector('.fw'), 'click', function (e) {
            var b = e.target.closest('[data-url]'); if (b) go(tab, b.getAttribute('data-url'));
          });
        }

        /* ---- mounting a site into a tab */
        function mountSite(tab, site) {
          var holder = el('<div class="sf-site"><div class="sf-site__wait">' + siteIcon(site, 'sf-site__waitic') + '</div></div>');
          tab.page.appendChild(holder);
          var token = {};
          tab.loading = token;
          function ready() {
            if (!alive || tab.loading !== token || !browser || browser.tabs.indexOf(tab) === -1) return;
            tab.loading = null;
            var def = siteDefs[site.id];
            if (!def) { holder.innerHTML = '<p class="sf-site__err">' + esc(site.domain) + ' did not load. Check sites/' + esc(site.id) + '/app.js.</p>'; return; }
            var siteRoot = el('<div class="app-root sf-site__root ' + esc(def.className || ('site-' + site.id)) + '"></div>');
            holder.innerHTML = '';
            holder.appendChild(siteRoot);
            var made = siteCtx(tab, siteRoot, site.id);
            tab.site = made;
            try {
              var res = def.mount(siteRoot, made.ctx);
              if (typeof res === 'function') made.ctx.cleanup(res);
            } catch (e) {
              console.error('[ClausBook] ' + site.id + ' threw in mount()', e);
              siteRoot.textContent = 'This site crashed while opening.';
            }
          }
          var waits = 2;
          var one = function () { if (--waits === 0) ready(); };
          if (loadedCss[site.id]) one();
          else {
            var link = document.createElement('link');
            link.rel = 'stylesheet'; link.href = BASE + 'sites/' + site.id + '/app.css';
            link.onload = link.onerror = function () { loadedCss[site.id] = true; one(); };
            document.head.appendChild(link);
          }
          if (siteDefs[site.id]) one();
          else {
            (siteWaiters[site.id] = siteWaiters[site.id] || []).push(one);
            if (!siteWaiters[site.id].requested) {
              siteWaiters[site.id].requested = true;
              var sc = document.createElement('script');
              sc.src = BASE + 'sites/' + site.id + '/app.js';
              sc.onerror = function () { siteWaiters[site.id].requested = false; (siteWaiters[site.id] || []).splice(0).forEach(function (fn) { fn(); }); };
              document.head.appendChild(sc);
            }
          }
        }
        /* A site's ctx: the App contract, scoped to one tab. Everything rides on the ClausBook's own ctx too, so it
           all goes when the ClausBook closes even if a tab was never closed. */
        function siteCtx(tab, siteRoot, siteId) {
          var offs = [];
          var on = true;
          function track(fn) { offs.push(fn); return fn; }
          function guard(fn, what) {
            return function () {
              if (!on) return undefined;
              try { return fn.apply(this, arguments); } catch (e) { console.error('[ClausBook] ' + siteId + ' threw in ' + what, e); return undefined; }
            };
          }
          var key = function (k) { return 'site.' + siteId + '.' + k; };
          var c = {
            id: siteId,
            root: siteRoot,
            env: ctx.env,
            state: ctx.state,
            events: ctx.events,
            store: {
              get: function (k, fb) { return ctx.store.get(key(k), fb); },
              set: function (k, v) { ctx.store.set(key(k), v); },
              remove: function (k) { ctx.store.remove(key(k)); }
            },
            token: function (n) { return getComputedStyle(siteRoot).getPropertyValue(n).trim(); },
            on: function (target, type, fn, opts) {
              var g = guard(fn, type + ' listener');
              var global = target === window || target === document || target === document.documentElement || target === document.body;
              var keys = /^key/.test(type);
              var wrapped = !global ? g : function (e) {
                if (keys ? !isFront(tab) || e.defaultPrevented : !isShown(tab)) return undefined;
                return g.call(this, e);
              };
              return track(ctx.on(target, type, wrapped, opts));
            },
            frame: function (fn) {
              var g = guard(fn, 'frame');
              return track(ctx.frame(function (dt, t) { if (isShown(tab)) g(dt, t); }));
            },
            timeout: function (fn, ms) { return track(ctx.timeout(guard(fn, 'timeout'), ms)); },
            interval: function (fn, ms) { return track(ctx.interval(guard(fn, 'interval'), ms)); },
            onResize: function (fn) {
              var g = guard(fn, 'onResize');
              var ro = new ResizeObserver(function (entries) {
                var b = entries[0].contentRect;
                if (b.width > 0 && b.height > 0) g({ width: b.width, height: b.height });
              });
              ro.observe(siteRoot);
              return track(function () { ro.disconnect(); });
            },
            cleanup: function (fn) { track(guard(fn, 'cleanup')); },
            window: {
              setTitle: function (t) { if (on) { tab.title = String(t); updateTab(tab); } },
              close: function () { if (on) closeTab(tab); }
            }
          };
          Object.defineProperty(c, 'audio', { enumerable: true, get: function () { return ctx.audio; } });
          ctx.cleanup(function () { dispose(); });
          function dispose() {
            if (!on) return;
            offs.splice(0).reverse().forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } });
            on = false;
          }
          return { ctx: c, dispose: dispose };
        }

        /* ============================================================ Notes and Trash */
        var NOTE = 'Nick,\n\nThe elves set up your new ClausBook. The password is still on the fridge.\n\nNo shopping on claus.np during Workshop hours. I can see the Bag.\n\nCocoa at 4.\n\n— Mrs. C';
        function openNotes() {
          if (apps.notes.win) { restoreWin(apps.notes.win); return; }
          bounce('notes', true);
          var dr = desktopRect();
          var w = makeWin({ app: 'notes', title: 'Notes', cls: 'cb-win--sticky', minW: 200, minH: 180, w: 270, h: 280, x: dr.w * 0.6, y: dr.y + 64 });
          apps.notes.win = w;
          w.body.innerHTML = '<div class="nt" contenteditable="true" spellcheck="false" aria-label="Sticky note"></div>';
          var nt = $('.nt', w.body);
          nt.textContent = ctx.store.get('note', NOTE);
          var save = null;
          ctx.on(nt, 'input', function () {
            if (save) save();
            save = ctx.timeout(function () { ctx.store.set('note', nt.innerText); }, 400);
          });
        }
        var TRASH = [
          { name: 'Naughty List (draft 1).txt', icon: 'crumple', body: 'NAUGHTY LIST, draft 1\n\n~Timmy B. (the cat, the dryer)~\n~Everyone on Elm Street~\n~The reindeer who ate the Sleigh Pro box~\n~Whoever keeps changing the Wi-Fi name~\n\nToo harsh. Start over. — S.' },
          { name: 'Naughty List (draft 2, kinder).txt', icon: 'crumple', body: 'NAUGHTY LIST, draft 2\n\nEveryone is Nice.\n\nExcept the dryer thing.\nTalk to Timmy.' },
          { name: 'Rejected reindeer names.txt', icon: 'doc', body: 'REINDEER NAMES, NOT APPROVED\n\nBlitzen II\nDave\nComet Jr.\nSpreadsheet\nDancer (Remix)\nRudolph 2: Blue Nose\nGarry\nKevin' },
          { name: 'Cocoa budget.txt', icon: 'doc', body: 'COCOA BUDGET, DECEMBER\n\nCocoa: 4,000,000 mugs\nMarshmallows: yes\nMini marshmallows: also yes\n\nApproved: Mrs. Claus\n~Rejected: Santa (wanted more)~' }
        ];
        /* Wallpapers: a Desktop preferences window with a thumbnail of every wallpaper. */
        function openWallpapers() {
          if (apps.wallpapers.win) { restoreWin(apps.wallpapers.win); return; }
          var dr = desktopRect();
          var w = makeWin({ app: 'wallpapers', title: 'Wallpapers', cls: 'cb-win--finder', minW: 360, minH: 260, w: Math.min(600, dr.w * 0.6), h: Math.min(400, dr.h * 0.8), x: dr.w * 0.2, y: dr.y + 50 });
          apps.wallpapers.win = w;
          function draw() {
            w.body.innerHTML = '<div class="cb-walls">' + WALLS.map(function (wl) {
              return '<button class="cb-walls__pick' + (prefs.wall === wl.id ? ' is-on' : '') + '" data-wall="' + wl.id + '" aria-pressed="' + (prefs.wall === wl.id) + '">' +
                '<span class="cb-walls__sw cb-spot__sw cb-spot__sw--' + wl.id + '"></span><span>' + esc(wl.name) + '</span></button>';
            }).join('') + '</div>';
          }
          draw();
          ctx.on(w.body, 'click', function (e) {
            var b = e.target.closest('[data-wall]');
            if (b) { setWall(b.getAttribute('data-wall')); draw(); }
          });
        }
        function openTrash() {
          if (apps.trash.win) { restoreWin(apps.trash.win); return; }
          bounce('trash', true);
          var dr = desktopRect();
          var w = makeWin({ app: 'trash', title: 'Trash', cls: 'cb-win--finder', minW: 360, minH: 240, w: Math.min(560, dr.w * 0.5), h: 330, x: dr.w * 0.22, y: dr.y + 80 });
          apps.trash.win = w;
          w.body.innerHTML = '<div class="fd"><div class="fd-side"><p>Places</p><span>' + A.use('flake', 'fd-side__ic') + 'ClausBook HD</span><span class="is-on">' + A.use('trash', 'fd-side__ic') + 'Trash</span></div>' +
            '<div class="fd-main"><div class="fd-grid">' +
            TRASH.map(function (f, i) { return '<button class="fd-file" data-i="' + i + '">' + A.use(f.icon, 'fd-file__ic') + '<span>' + esc(f.name) + '</span></button>'; }).join('') +
            '</div><div class="fd-foot"><span>' + TRASH.length + ' items, kept until December 26</span><button class="cb-aqua is-small" data-act="empty">Empty</button></div></div></div>';
          ctx.on(w.body, 'click', function (e) {
            var b = e.target.closest('.fd-file');
            if (b) {
              w.body.querySelectorAll('.fd-file').forEach(function (n) { n.classList.toggle('is-sel', n === b); });
              quickLook(TRASH[+b.getAttribute('data-i')]);
              return;
            }
            if (e.target.closest('[data-act="empty"]')) emptyTrash();
          });
        }
        function emptyTrash() {
          alertBox('The Trash can’t be emptied yet', 'Workshop IT keeps the Naughty List drafts until December 26, in case Santa changes his mind.', '<span class="cb-alert__trash">' + A.use('trash', 'cb-alert__trashic') + '</span>');
        }
        function quickLook(f) {
          closeQL();
          var body = esc(f.body).replace(/~([^~\n]+)~/g, '<s>$1</s>');
          qlEl = el('<div class="cb-ql" role="dialog" aria-label="Quick Look: ' + esc(f.name) + '"><div class="cb-ql__bar">' +
            '<button class="cb-ql__x" aria-label="Close">' + A.use('x') + '</button><span>' + esc(f.name) + '</span></div>' +
            '<div class="cb-ql__page"><pre>' + body + '</pre></div></div>');
          layerEl.appendChild(qlEl);
          ctx.on($('.cb-ql__x', qlEl), 'click', closeQL);
          snd.pop();
        }

        /* ---- About This ClausBook */
        var aboutWin = null;
        function openAbout() {
          if (aboutWin && wins.indexOf(aboutWin) !== -1) { focusWin(aboutWin); return; }
          var w = makeWin({ app: 'about', title: '', cls: 'cb-win--about', resizable: false, minW: 300, minH: 380, w: 300, h: 390, x: W / 2 - 150, y: MB + Math.max(30, (H - MB - 480) / 2) });
          apps.about = { title: 'Desktop', win: w };
          aboutWin = w;
          w.body.innerHTML = '<div class="ab"><span class="cb-orb is-big">' + A.use('flake', 'cb-orb__flake') + '</span>' +
            '<h2>Claus OS X</h2><p class="ab-ver">Version 10.6 · Snow Reindeer</p>' +
            '<button class="cb-aqua is-small" data-act="update">Software Update…</button>' +
            '<dl class="ab-specs"><dt>Processor</dt><dd>2.4 GHz Claus Core 2 Duo</dd><dt>Memory</dt><dd>4 GB 1067 MHz DDR3</dd><dt>Startup Disk</dt><dd>ClausBook HD</dd></dl>' +
            '<p class="ab-copy">TM and © 1823–2026 Claus Inc.<br>All Rights Reserved.</p></div>';
          ctx.on($('[data-act="update"]', w.body), 'click', function () {
            alertBox('Your software is up to date', 'The next Claus OS X update ships on December 25, down the chimney.');
          });
        }

        /* ============================================================ the Dock */
        var DOCK = [{ k: 'sleighfari', label: 'Sleighfari', icon: A.use('sleighfari', 'cb-dock__svg'), run: function () { openBrowser(); } }]
          .concat(SITES.filter(function (s) { return s.dock; }).map(function (s) {
            return { k: 'site-' + s.id, label: s.title, icon: siteIcon(s, 'cb-dock__svg'), run: function () { bounce('site-' + s.id, true); openBrowser(s.domain); } };
          }))
          .concat([
            { k: 'notes', label: 'Notes', icon: A.use('notes', 'cb-dock__svg'), run: openNotes },
            { sep: true },
            { k: 'trash', label: 'Trash', icon: A.use('trash', 'cb-dock__svg'), run: openTrash }
          ]);
        dockItemsEl.innerHTML = DOCK.map(function (d) {
          if (d.sep) return '<span class="cb-dock__sep" aria-hidden="true"></span>';
          return '<button class="cb-dock__item" data-k="' + d.k + '" aria-label="' + esc(d.label) + '">' +
            '<span class="cb-dock__label">' + esc(d.label) + '</span>' +
            '<span class="cb-dock__icon">' + d.icon + '</span><span class="cb-dock__dot"></span></button>';
        }).join('');
        var dockBtns = [].slice.call(dockItemsEl.querySelectorAll('.cb-dock__item, .cb-dock__sep'));
        var dockRest = [];
        function measureDock() {
          dockBtns.forEach(function (b) { b.style.setProperty('--s', '1'); });
          var base = dockItemsEl.getBoundingClientRect();
          var mid = base.left + base.width / 2;
          dockRest = dockBtns.map(function (b) { var r = b.getBoundingClientRect(); return r.left + r.width / 2 - mid; });
        }
        function magnify(clientX) {
          var base = dockItemsEl.getBoundingClientRect();
          var mx = clientX - (base.left + base.width / 2);
          var reach = iconSize() * MAG_REACH;
          dockBtns.forEach(function (b, i) {
            var d = Math.abs(mx - dockRest[i]);
            var s = 1 + (MAG - 1) * Math.max(0, Math.cos(Math.min(d / reach, 1) * Math.PI / 2));
            b.style.setProperty('--s', s.toFixed(3));
          });
        }
        if (!reduced && !ctx.env.touch) {
          ctx.on(dockItemsEl, 'pointerenter', function () { dockEl.classList.add('is-hover'); measureDock(); });
          ctx.on(dockItemsEl, 'pointermove', function (e) { if (dockRest.length) magnify(e.clientX); });
          ctx.on(dockItemsEl, 'pointerleave', function () {
            dockEl.classList.remove('is-hover');
            dockBtns.forEach(function (b) { b.style.setProperty('--s', '1'); });
          });
        }
        ctx.on(dockItemsEl, 'click', function (e) {
          var b = e.target.closest('.cb-dock__item'); if (!b) return;
          var k = b.getAttribute('data-k');
          var d = DOCK.filter(function (x) { return x.k === k; })[0];
          snd.pop();
          if (apps[k] && apps[k].win) { restoreWin(apps[k].win); return; }
          d.run();
        });
        function bounce(k, launch) {
          var b = dockItemsEl.querySelector('[data-k="' + k + '"]');
          if (!b || reduced) return;
          if (!launch) return;
          b.classList.remove('is-bounce'); void b.offsetWidth; b.classList.add('is-bounce');
          ctx.timeout(function () { b.classList.remove('is-bounce'); }, 1300);
        }
        updateAppName();
        function drawDockDots() {
          dockBtns.forEach(function (b) {
            var k = b.getAttribute('data-k');
            if (k) b.classList.toggle('is-running', !!(apps[k] && apps[k].win));
          });
        }

        /* ============================================================ desktop: icons, widgets, context menu */
        var dicons = $('.cb-dicons', deskEl);
        dicons.innerHTML = '<button class="cb-dicon is-invite" data-k="sleighfari">' + A.use('sleighfari', 'cb-dicon__svg') + '<span>Sleighfari</span></button>' +
          SITES.filter(function (s) { return s.desktop; }).map(function (s) {
            return '<button class="cb-dicon" data-site="' + esc(s.domain) + '">' + siteIcon(s, 'cb-dicon__svg') + '<span>' + esc(s.title) + '</span></button>';
          }).join('') +
          '<button class="cb-dicon" data-k="notes">' + A.use('notes', 'cb-dicon__svg') + '<span>Note from Mrs. C</span></button>';
        ctx.on(dicons, 'click', function (e) {
          var b = e.target.closest('.cb-dicon'); if (!b) return;
          snd.pop();
          var k = b.getAttribute('data-k');
          if (k === 'sleighfari') { b.classList.remove('is-invite'); openBrowser(); }
          else if (k === 'notes') openNotes();
          else openBrowser(b.getAttribute('data-site'));
        });

        var widgetsEl = $('.cb-widgets', deskEl);
        var clockTicks = '';
        for (var ti = 0; ti < 60; ti++) {
          var big = ti % 5 === 0;
          clockTicks += '<line x1="70" y1="' + (big ? 21 : 22) + '" x2="70" y2="' + (big ? 29 : 25) + '" transform="rotate(' + ti * 6 + ' 70 70)" style="stroke:var(--cb-ink' + (big ? '' : '-3') + ');stroke-width:' + (big ? 2.4 : 1) + '"/>';
        }
        var NUM = [[12, 70, 42], [3, 102, 75], [6, 70, 108], [9, 38, 75]].map(function (n) {
          return '<text x="' + n[1] + '" y="' + n[2] + '" text-anchor="middle" class="cb-clock__n">' + n[0] + '</text>';
        }).join('');
        var today = new Date();
        var fc = [-31, -36, -29, -33, -38, -30];
        widgetsEl.innerHTML =
          '<div class="cb-wg cb-wg--clock" data-w="clock"><svg viewBox="0 0 140 140" class="cb-clock" aria-label="North Pole clock"><defs>' +
            '<radialGradient id="cbw-face" cx=".5" cy=".4" r=".6"><stop offset="0" style="stop-color:var(--cb-white)"/><stop offset=".85" style="stop-color:var(--cb-snow-1)"/><stop offset="1" style="stop-color:var(--cb-snow-2)"/></radialGradient></defs>' +
            '<circle cx="70" cy="70" r="66" fill="url(#cbg-chrome-ring)"/><circle cx="70" cy="70" r="61" fill="url(#cbg-chrome)"/>' +
            '<circle cx="70" cy="70" r="56" fill="url(#cbw-face)"/>' + clockTicks + NUM +
            '<text x="70" y="94" text-anchor="middle" class="cb-clock__l">NORTH POLE</text>' +
            '<g class="cb-clock__hr"><path d="M67.6 72V46a2.4 2.4 0 0 1 4.8 0V72Z" style="fill:var(--cb-ink)"/></g>' +
            '<g class="cb-clock__mn"><path d="M68.2 74V30a1.8 1.8 0 0 1 3.6 0V74Z" style="fill:var(--cb-ink)"/></g>' +
            '<g class="cb-clock__sc"><path d="M69.4 82V26h1.2V82Z" style="fill:var(--cb-red-2)"/><circle cx="70" cy="70" r="3.6" style="fill:var(--cb-red-2)"/></g>' +
            '<circle cx="70" cy="70" r="1.4" style="fill:var(--cb-white)"/>' +
            '<path d="M18 62a53 53 0 0 1 104 0C104 52 88 48 70 48S36 52 18 62Z" fill="url(#cbg-gloss)" opacity=".55"/></svg></div>' +
          '<div class="cb-wg cb-wg--wx" data-w="wx"><div class="cb-wx">' + A.use('weather', 'cb-wx__ic') +
            '<div class="cb-wx__now"><b>-34°C</b><span>North Pole</span><i>Aurora Clear</i></div>' +
            '<div class="cb-wx__days">' + fc.map(function (t, i) {
              return '<span><i>' + DAYS[(today.getDay() + i + 1) % 7] + '</i><b>' + t + '°</b></span>';
            }).join('') + '</div></div></div>' +
          '<div class="cb-wg cb-wg--cd" data-w="cd"><div class="cb-cd"><p class="cb-cd__t">Christmas in</p><div class="cb-cd__row">' +
            ['days', 'hrs', 'min', 'sec'].map(function (u) { return '<span class="cb-cd__c"><b data-u="' + u + '">00</b><i>' + u + '</i></span>'; }).join('') +
          '</div></div></div>';
        var hands = { hr: $('.cb-clock__hr', widgetsEl), mn: $('.cb-clock__mn', widgetsEl), sc: $('.cb-clock__sc', widgetsEl) };
        var cdCells = {};
        widgetsEl.querySelectorAll('[data-u]').forEach(function (n) { cdCells[n.getAttribute('data-u')] = n; });
        var cdTitle = $('.cb-cd__t', widgetsEl);
        function tickWidgets() {
          var d = new Date();
          var s = d.getSeconds(); var m = d.getMinutes() + s / 60; var h = (d.getHours() % 12) + m / 60;
          hands.hr.setAttribute('transform', 'rotate(' + (h * 30).toFixed(2) + ' 70 70)');
          hands.mn.setAttribute('transform', 'rotate(' + (m * 6).toFixed(2) + ' 70 70)');
          hands.sc.setAttribute('transform', 'rotate(' + s * 6 + ' 70 70)');
          var xmas = new Date(d.getFullYear(), 11, 25);
          if (d.getMonth() === 11 && d.getDate() === 25) { cdTitle.textContent = 'Merry Christmas'; ['days', 'hrs', 'min', 'sec'].forEach(function (u) { cdCells[u].textContent = '00'; }); return; }
          if (d > xmas) xmas = new Date(d.getFullYear() + 1, 11, 25);
          var left = Math.max(0, Math.floor((xmas - d) / 1000));
          var parts = { days: Math.floor(left / 86400), hrs: Math.floor(left / 3600) % 24, min: Math.floor(left / 60) % 60, sec: left % 60 };
          Object.keys(parts).forEach(function (u) {
            var v = (parts[u] < 10 ? '0' : '') + parts[u];
            if (cdCells[u].textContent !== v) {
              cdCells[u].textContent = v;
              if (!reduced) { cdCells[u].classList.remove('is-flip'); void cdCells[u].offsetWidth; cdCells[u].classList.add('is-flip'); }
            }
          });
        }
        tickWidgets();
        ctx.interval(function () { tickClock(); tickWidgets(); }, 1000);

        var wpos = ctx.store.get('wpos', {});
        function placeWidgets() {
          var y = MB + 64;
          widgetsEl.querySelectorAll('.cb-wg').forEach(function (n) {
            var k = n.getAttribute('data-w');
            var p = wpos[k] || [26, y];
            var x = clamp(p[0], 0, Math.max(0, W - n.offsetWidth));
            var yy = clamp(p[1], MB + 4, Math.max(MB + 4, H - n.offsetHeight - dockH()));
            n.style.transform = 'translate(' + x + 'px,' + yy + 'px)';
            n._p = [x, yy];
            y += n.offsetHeight + 18;
          });
        }
        widgetsEl.querySelectorAll('.cb-wg').forEach(function (n) {
          dragger(n, function () { return { x: n._p[0], y: n._p[1] }; }, function (s, dx, dy) {
            var x = clamp(s.x + dx, 0, W - n.offsetWidth); var y = clamp(s.y + dy, MB + 4, H - n.offsetHeight - 8);
            n._p = [x, y];
            n.style.transform = 'translate(' + x + 'px,' + y + 'px)';
            wpos[n.getAttribute('data-w')] = n._p;
            ctx.store.set('wpos', wpos);
          });
        });
        function setWidgets(on) { prefs.widgets = on; ctx.store.set('widgets', on); widgetsEl.classList.toggle('is-hidden', !on); }
        setWidgets(prefs.widgets);

        var deskMenuOpen = false;
        ctx.on(deskEl, 'contextmenu', function (e) {
          if (e.target.closest('.cb-wg')) return;
          e.preventDefault();
          closeMenus(); closeSpot();
          var base = root.getBoundingClientRect();
          showMenu([
            { label: 'Open Sleighfari', run: function () { openBrowser(); } },
            { sep: true },
            { label: 'Change Desktop Background', sub: wallItems() },
            { label: prefs.widgets ? 'Hide Widgets' : 'Show Widgets', run: function () { setWidgets(!prefs.widgets); } }
          ], e.clientX - base.left, e.clientY - base.top);
          deskMenuOpen = true;
        });
        ctx.on(deskEl, 'pointerdown', function (e) { if (e.target === deskEl || e.target === widgetsEl || e.target === dicons) blurWins(); });

        /* Clicks outside a menu, Spotlight or Quick Look close it. */
        ctx.on(root, 'pointerdown', function (e) {
          if (openMenus.length && !e.target.closest('.cb-menu, .cb-mb__item')) closeMenus();
          if (spot && !e.target.closest('.cb-spot, .cb-mb__spot')) closeSpot();
          if (qlEl && !e.target.closest('.cb-ql, .fd-file')) closeQL();
        }, true);

        /* ============================================================ Escape and keys */
        function closeTopmost() {
          if (openMenus.length) { closeMenus(); return true; }
          if (spot) { closeSpot(); return true; }
          if (alertEl) { closeAlert(); return true; }
          if (qlEl) { closeQL(); return true; }
          if (browser && !browser.ac.hidden) { closeAC(); return true; }
          if (browser && document.activeElement === browser.input) {
            var t = browser.active;
            if (browser.input.value !== displayUrl(t.hist[t.i])) { browser.input.value = displayUrl(t.hist[t.i]); browser.input.select(); return true; }
            browser.input.blur();
            return true;
          }
          return false;
        }
        ctx.on(window, 'keydown', function (e) {
          if (e.isComposing) return;
          if (loginOn) {
            if (e.key === 'Escape') return; // the desk puts the ClausBook down
            finishLogin();
            return;
          }
          if (e.key === 'Escape' && closeTopmost()) e.preventDefault();
        });

        /* ============================================================ resize */
        function sizeDock() {
          root.style.setProperty('--cb-icon', iconSize() + 'px');
        }
        ctx.onResize(function (box) {
          W = box.width; H = box.height;
          sizeDock();
          aur.size(); if (reduced) aur.still();
          wins.forEach(function (w) { clampWin(w); if (!w.min) placeWin(w); });
          placeWidgets();
          dockRest = [];
          if (openMenus.length) closeMenus();
        });
        sizeDock();
        placeWidgets();

        /* ============================================================ login */
        var loginOn = true;
        loginEl.innerHTML =
          '<div class="cb-login__brand">' + A.use('flake', 'cb-login__flake') + '<span>Claus OS X</span></div>' +
          '<div class="cb-login__panel">' +
            '<div class="cb-login__pic">' + A.use('portrait', 'cb-login__portrait') + '<span class="cb-login__picgloss"></span></div>' +
            '<p class="cb-login__name">Nicholas Claus</p>' +
            '<div class="cb-login__field"><span class="cb-login__dots"></span><span class="cb-login__caret"></span>' +
              '<span class="cb-login__go">' + A.use('arrow') + '</span></div>' +
            '<p class="cb-login__hint">Click anywhere to skip</p>' +
          '</div>' +
          '<p class="cb-login__foot">ClausBook</p>';
        root.classList.add('is-login');
        var dots = $('.cb-login__dots', loginEl);
        var typed = 0;
        var PASS = 10;
        function typeOne() {
          if (!loginOn) return;
          typed++;
          dots.textContent = new Array(typed + 1).join('•');
          snd.key();
          if (typed < PASS) ctx.timeout(typeOne, 95 + Math.random() * 50);
          else ctx.timeout(function () { if (loginOn) { $('.cb-login__field', loginEl).classList.add('is-ok'); ctx.timeout(finishLogin, 260); } }, 180);
        }
        function finishLogin() {
          if (!loginOn) return;
          loginOn = false;
          dots.textContent = new Array(PASS + 1).join('•');
          snd.chime();
          root.classList.remove('is-login');
          root.classList.add('is-in');
          loginEl.classList.add('is-out');
          ctx.timeout(function () { loginEl.hidden = true; measureDock(); }, reduced ? 0 : 900);
          placeWidgets();
        }
        ctx.on(loginEl, 'pointerdown', function (e) { e.preventDefault(); finishLogin(); });
        if (reduced) ctx.timeout(finishLogin, 600);
        else ctx.timeout(typeOne, 650);
      }
    }
  });
})();
