/*
 * apps/sprint-telemetry/ex1-scale.js
 * Exhibit 01, The Scale: the live token counter, the true-scale zoom-out from one ChatGPT website to
 * the whole weekend, 5,107 loose Harry Potter books (one mark per book), and the session token stacks.
 * Nothing here is log-scaled or normalised: every tile, book and block is drawn at its real linear size.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  var TILE_ASPECT = 10 / 16; /* height / width of one website tile */

  ST.ex.scale = function (section, ctx, M, app) {
    var L = ST.lib;
    var B = M.baseline || { tokens: 2850, prompt: '', html: '' };
    var prompts = M.totalTokens / B.tokens;
    var promptsInt = Math.floor(prompts);
    var books = M.hp.books;
    var seriesTimes = Math.floor(M.hp.seriesRead);

    section.innerHTML =
      '<div class="st-hero">' +
        '<p class="st-eyebrow">01 · The Scale</p>' +
        '<p class="st-hero-kicker">In ' + Math.round(M.calendarHours) + ' hours, four students and their AI agents processed</p>' +
        '<div class="st-hero-num" aria-label="' + L.int(M.totalTokens) + ' tokens">' + L.int(M.totalTokens) + '</div>' +
        '<p class="st-hero-unit">tokens <span>· the words and pieces of words an AI reads and writes</span></p>' +
        '<div class="st-compare">' +
          '<div class="st-cmp"><div class="st-cmp-num">' + L.int(promptsInt) + '<i>×</i></div><div class="st-cmp-txt">one normal ChatGPT Free prompt <span>(~' + L.int(B.tokens) + ' tokens each)</span></div></div>' +
          '<div class="st-cmp"><div class="st-cmp-num">' + L.int(books) + '</div><div class="st-cmp-txt">individual Harry Potter books <span>(all 7 books, read ' + L.int(seriesTimes) + ' times over)</span></div></div>' +
          '<div class="st-cmp"><div class="st-cmp-num">' + L.fixed(M.readingYears, 1) + '<i> years</i></div><div class="st-cmp-txt">of nonstop, 24/7 human reading <span>(250 words a minute)</span></div></div>' +
          '<div class="st-cmp"><div class="st-cmp-num">$' + L.int(Math.floor(M.costUSD)) + '</div><div class="st-cmp-txt">at public API prices <span>(what the same usage would cost)</span></div></div>' +
        '</div>' +
        '<div class="st-hero-cue" aria-hidden="true"><span></span>Scroll, or turn on Presenter</div>' +
      '</div>' +

      /* ---- The zoom-out ---- */
      '<div class="st-block st-zoom" data-stop>' +
        '<div class="st-block-head">' +
          '<div>' +
            '<h2 class="st-sub">One prompt, then the whole weekend</h2>' +
            '<p class="st-lede">Daniel asked ChatGPT Free for a website: <q class="st-prompt">' + L.esc(B.prompt) + '</q> This is its real answer, running live. Pull back and every tile is another complete website of the same size.</p>' +
          '</div>' +
        '</div>' +
        '<div class="st-zoom-stage">' +
          '<canvas class="st-zoom-canvas"></canvas>' +
          '<div class="st-zoom-frame">' +
            '<div class="st-zoom-chrome"><i></i><i></i><i></i><span>chatgpt.com · Free · ~' + L.int(B.tokens) + ' tokens</span></div>' +
            '<iframe class="st-zoom-iframe" title="The ChatGPT Free website, running offline" sandbox="allow-scripts" tabindex="-1" loading="eager"></iframe>' +
          '</div>' +
          '<div class="st-zoom-hud">' +
            '<div class="st-zoom-count"><span class="st-zoom-x">1</span><i>×</i></div>' +
            '<div class="st-zoom-meta"><span class="st-zoom-label">one ChatGPT website</span><span class="st-zoom-tokens">' + L.int(B.tokens) + ' tokens</span></div>' +
          '</div>' +
          '<div class="st-zoom-final"><b>' + L.int(M.totalTokens) + ' tokens</b><span>' + L.int(promptsInt) + ' complete websites, one tile each, at true scale.</span></div>' +
        '</div>' +
        '<div class="st-zoom-controls">' +
          '<button type="button" class="st-btn st-zoom-play"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2l9 5-9 5z" fill="currentColor"/></svg><span>Pull back</span></button>' +
          '<div class="st-zoom-track">' +
            '<input type="range" class="st-zoom-range" min="0" max="1000" step="1" value="0" aria-label="Zoom out from one website to the whole weekend">' +
            '<div class="st-zoom-stops"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      /* ---- The books ---- */
      '<div class="st-block st-books" data-stop>' +
        '<div class="st-block-head">' +
          '<div>' +
            '<h2 class="st-sub"><span class="st-books-count">0</span> Harry Potter books, one mark per book</h2>' +
            '<p class="st-lede">All seven books together hold about ' + L.compact(M.hp.seriesTokens, 2) + ' tokens. The weekend was the whole series ' + L.int(seriesTimes) + ' times over: ' + L.int(books) + ' single books, every one drawn here.</p>' +
          '</div>' +
          '<button type="button" class="st-btn st-books-replay"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M11.5 7A4.5 4.5 0 117 2.5h2M8 .8l1.7 1.7L8 4.2" stroke="currentColor" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>Drop them again</button>' +
        '</div>' +
        '<div class="st-books-stage"><canvas class="st-books-canvas"></canvas><div class="st-books-legend"></div></div>' +
      '</div>' +

      /* ---- Session token stacks ---- */
      '<div class="st-block st-stacks" data-stop>' +
        '<div class="st-block-head">' +
          '<div>' +
            '<h2 class="st-sub">Session token stacks</h2>' +
            '<p class="st-lede">Every block is one AI chat, stacked by the hour it burned its tokens. Column height is the real token count for that hour, on a straight linear scale. Hover any block.</p>' +
          '</div>' +
          '<div class="st-stacks-legend"></div>' +
        '</div>' +
        '<div class="st-stacks-stage"><canvas class="st-stacks-canvas"></canvas></div>' +
      '</div>';

    var heroNum = section.querySelector('.st-hero-num');
    var cueShown = true;

    /* Hero counter: counts up on load. */
    L.countUp(ctx, heroNum, M.totalTokens, function (v) { return L.int(v); }, 2.4);
    section.querySelectorAll('.st-cmp-num').forEach(function (n, i) { n.style.setProperty('--d', (0.5 + i * 0.12) + 's'); });
    ctx.on(app.scroller, 'scroll', function () {
      if (cueShown && app.scroller.scrollTop > 60) { cueShown = false; section.querySelector('.st-hero-cue').classList.add('is-gone'); }
    }, { passive: true });

    var zoom = mountZoom(section.querySelector('.st-zoom'), ctx, M, app, B, prompts);
    var pile = mountBooks(section.querySelector('.st-books'), ctx, M, app, books);
    var stacks = mountStacks(section.querySelector('.st-stacks'), ctx, M, app);

    return {
      visible: function (v) { zoom.visible(v); pile.visible(v); stacks.visible(v); },
      resize: function () { zoom.resize(); pile.resize(); stacks.resize(); }
    };
  };

  /* =====================================================================================
   * The zoom-out: a real grid of N website tiles (N = total tokens / one prompt), drawn as one
   * pattern fill so 368,608 tiles cost a single draw call. The centre tile is the live website.
   * ===================================================================================== */
  function mountZoom(block, ctx, M, app, B, prompts) {
    var L = ST.lib;
    var N = Math.max(1, Math.round(prompts));
    var cols = Math.ceil(Math.sqrt(N));
    var fullRows = Math.floor(N / cols);
    var rem = N - fullRows * cols;
    var rows = fullRows + (rem ? 1 : 0);
    var tr = Math.floor(rows / 2), tc = Math.floor(cols / 2); /* Daniel's tile */

    var stage = block.querySelector('.st-zoom-stage');
    var canvas = block.querySelector('.st-zoom-canvas');
    var frame = block.querySelector('.st-zoom-frame');
    var iframe = block.querySelector('.st-zoom-iframe');
    var range = block.querySelector('.st-zoom-range');
    var playBtn = block.querySelector('.st-zoom-play');
    var xEl = block.querySelector('.st-zoom-x');
    var labelEl = block.querySelector('.st-zoom-label');
    var tokEl = block.querySelector('.st-zoom-tokens');
    var finalEl = block.querySelector('.st-zoom-final');
    var stopsEl = block.querySelector('.st-zoom-stops');

    var col = L.tokens(ctx, ['st-site-pine', 'st-site-pine2', 'st-site-cream', 'st-site-gold', 'st-site-red', 'st-site-muted', 'st-night', 'st-gold', 'st-gold-2', 'st-ink', 'st-ink-3', 'st-line-2']);

    /* The live site, offline. */
    iframe.srcdoc = B.html || '<!doctype html><title>missing</title>';

    /* Mip chain of one tile, drawn in code to echo the real site. */
    function drawTile(w) {
      var h = Math.max(1, Math.round(w * TILE_ASPECT));
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var g = c.getContext('2d');
      var gap = w >= 24 ? Math.max(1, Math.round(w * 0.02)) : 0;
      var x0 = gap, y0 = gap, iw = w - gap * 2, ih = h - gap * 2;
      g.fillStyle = col['st-night']; g.fillRect(0, 0, w, h);
      if (w < 6) {
        /* too small for detail: the tile's average glow, with a dark seam so tiles stay separate */
        g.fillStyle = L.mix(col['st-site-muted'], col['st-site-gold'], 0.18);
        g.fillRect(0, 0, w, h);
        if (w >= 2) { g.fillStyle = col['st-night']; g.fillRect(w - 1, 0, 1, h); }
        return c;
      }
      g.fillStyle = col['st-site-pine']; g.fillRect(x0, y0, iw, ih);
      if (w >= 6) {
        /* hero glow */
        g.fillStyle = col['st-site-pine2'];
        g.beginPath(); g.arc(x0 + iw * 0.72, y0 + ih * 0.42, ih * 0.36, 0, Math.PI * 2); g.fill();
        /* tree */
        g.fillStyle = col['st-site-muted'];
        var tx = x0 + iw * 0.72, ty = y0 + ih * 0.18;
        for (var k = 0; k < 3; k++) {
          var tw = iw * (0.08 + k * 0.035), th = ih * (0.14 + k * 0.03), oy = ty + k * ih * 0.1;
          g.beginPath(); g.moveTo(tx, oy); g.lineTo(tx - tw, oy + th); g.lineTo(tx + tw, oy + th); g.closePath(); g.fill();
        }
        g.fillStyle = col['st-site-gold'];
        g.fillRect(tx - iw * 0.012, ty - ih * 0.03, iw * 0.024, ih * 0.03);
        /* headline + text */
        g.fillStyle = col['st-site-cream'];
        g.fillRect(x0 + iw * 0.1, y0 + ih * 0.3, iw * 0.36, ih * 0.075);
        g.fillStyle = col['st-site-gold'];
        g.fillRect(x0 + iw * 0.1, y0 + ih * 0.4, iw * 0.28, ih * 0.075);
        if (w >= 40) {
          g.fillStyle = col['st-site-muted'];
          for (var l = 0; l < 3; l++) g.fillRect(x0 + iw * 0.1, y0 + ih * (0.53 + l * 0.04), iw * (0.32 - l * 0.04), Math.max(1, ih * 0.012));
          g.fillStyle = col['st-site-gold'];
          g.fillRect(x0 + iw * 0.1, y0 + ih * 0.7, iw * 0.12, ih * 0.05);
          /* nav */
          g.fillStyle = col['st-site-cream'];
          g.fillRect(x0 + iw * 0.06, y0 + ih * 0.06, iw * 0.12, ih * 0.025);
        }
        /* stats band + cream countdown band */
        g.fillStyle = col['st-site-pine2'];
        g.fillRect(x0, y0 + ih * 0.84, iw, ih * 0.06);
        g.fillStyle = col['st-site-cream'];
        g.fillRect(x0, y0 + ih * 0.93, iw, ih * 0.07);
      }
      return c;
    }
    var mips = [1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1].map(function (w) { return { w: w, c: drawTile(w), p: null }; });

    var g = canvas.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var ts0 = 1, ts1 = 1;
    var z = 0, zTarget = 0, anim = null, dirty = true, isVisible = false;

    function resize() {
      var r = stage.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      mips.forEach(function (m) { m.p = null; });
      /* The end view fits the whole grid; the start tile fills that same box, so the frame never changes
         size: at the start the box holds one website, at the end it holds all of them. */
      ts1 = Math.min((W * 0.9) / cols, (H * 0.88) / (rows * TILE_ASPECT));
      ts0 = ts1 * Math.sqrt(N);
      buildStops();
      dirty = true;
    }

    function tsAt(zz) { return Math.exp(L.lerp(Math.log(ts0), Math.log(ts1), zz)); }
    /* websites inside the box Daniel's tile started in */
    function countAt(zz) { var r = ts0 / tsAt(zz); return Math.max(1, Math.min(N, r * r)); }
    function zForCount(c) { return L.clamp(Math.log(Math.sqrt(c)) / Math.log(Math.sqrt(N)), 0, 1); }

    var STOPS = [
      { c: 1, label: '1×' },
      { c: 100, label: '100×' },
      { c: 10000, label: '10,000×' },
      { c: N, label: L.int(N) + '×' }
    ];
    function buildStops() {
      stopsEl.innerHTML = '';
      STOPS.forEach(function (s, i) {
        var zz = i === 0 ? 0 : (i === STOPS.length - 1 ? 1 : zForCount(s.c));
        s.z = zz;
        var b = L.el('button', 'st-zoom-stop', s.label);
        b.type = 'button';
        b.style.left = (zz * 100) + '%';
        ctx.on(b, 'click', function () { goTo(zz, 1.6); app.tick(500 + i * 120); });
        stopsEl.appendChild(b);
      });
    }

    function goTo(target, dur) {
      if (anim) anim();
      var from = z, t = 0;
      zTarget = target;
      if (ctx.env.reducedMotion) { z = target; sync(); return; }
      anim = ctx.frame(function (dt) {
        t += Math.min(dt, 0.05);
        var p = Math.min(1, t / dur);
        z = from + (target - from) * L.easeInOutCubic(p);
        sync();
        if (p >= 1) { var a = anim; anim = null; a(); }
      });
    }

    function sync() {
      range.value = String(Math.round(z * 1000));
      dirty = true;
      var c = countAt(z);
      var shown = z > 0.999 ? N : Math.round(c);
      xEl.textContent = L.int(shown);
      labelEl.textContent = shown <= 1 ? 'one ChatGPT website' : 'ChatGPT websites in the same box';
      /* at the very end, the true weekend total (it is not a whole number of websites) */
      tokEl.textContent = L.int(z > 0.999 ? M.totalTokens : shown * B.tokens) + ' tokens';
      finalEl.classList.toggle('is-on', z > 0.985);
      playBtn.querySelector('span').textContent = z > 0.5 ? 'Zoom back in' : 'Pull back';
    }

    ctx.on(range, 'input', function () {
      if (anim) { anim(); anim = null; }
      z = Number(range.value) / 1000; sync();
    });
    ctx.on(playBtn, 'click', function () {
      app.tick(620);
      goTo(z > 0.5 ? 0 : 1, z > 0.5 ? 2.2 : 6.5);
    });
    ctx.on(stage, 'wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (anim) { anim(); anim = null; }
      z = L.clamp(z + e.deltaY * 0.0025, 0, 1); sync();
    }, { passive: false });

    function render() {
      var ts = tsAt(z), th = ts * TILE_ASPECT;
      /* camera: keep Daniel's tile centred, drift to the grid's centre at the end */
      var cx = (tc + 0.5) * ts, cy = (tr + 0.5) * th;
      var gx = cols * ts / 2, gy = rows * th / 2;
      var k = L.clamp((z - 0.75) / 0.25, 0, 1);
      cx = L.lerp(cx, gx, k); cy = L.lerp(cy, gy, k);
      var ox = W / 2 - cx, oy = H / 2 - cy;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);

      /* pick the smallest mip at least as big as the drawn tile */
      var m = mips[0];
      for (var i = 0; i < mips.length; i++) if (mips[i].w >= ts * dpr) m = mips[i];
      if (!m.p) m.p = g.createPattern(m.c, 'repeat');
      var s = ts / m.w;
      if (m.p.setTransform) m.p.setTransform(new DOMMatrix([s, 0, 0, s * (th / ts) / ((m.c.height / m.c.width) || TILE_ASPECT), ox, oy]));
      g.fillStyle = m.p;
      /* visible part of the full rows, then the partial last row */
      var x0 = Math.max(ox, 0), y0 = Math.max(oy, 0);
      var x1 = Math.min(ox + cols * ts, W), y1 = Math.min(oy + fullRows * th, H);
      if (x1 > x0 && y1 > y0) g.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (rem) {
        var ry0 = oy + fullRows * th, ry1 = ry0 + th;
        var rx1 = Math.min(ox + rem * ts, W);
        if (ry1 > 0 && ry0 < H && rx1 > x0) g.fillRect(x0, Math.max(ry0, 0), rx1 - x0, Math.min(ry1, H) - Math.max(ry0, 0));
      }

      /* far out, random websites flicker like lit windows, so the field reads as many separate things */
      if (ts < 10) {
        var tw = L.clamp((10 - ts) / 6, 0, 1);
        var now = Date.now() / 1000;
        for (var q = 0; q < 260; q++) {
          var seed = (q * 7919 + Math.floor(now * 1.3 + q * 0.37) * 104729) % N;
          var r0 = Math.floor(seed / cols), c0 = seed % cols;
          var px = ox + c0 * ts, py = oy + r0 * th;
          if (px < -2 || py < -2 || px > W || py > H) continue;
          var ph = (now * 1.3 + q * 0.37) % 1;
          g.fillStyle = L.rgba(col['st-gold-2'], (0.85 * Math.sin(ph * Math.PI)) * tw);
          g.fillRect(px, py, Math.max(1.2, ts), Math.max(1.2, th));
        }
      }

      /* The box: the frame the one website filled at 1x. It never moves or resizes, so the count
         always means "this many websites in the same box"; at the end the whole weekend fills it. */
      var bw = ts0, bh = ts0 * TILE_ASPECT, bx = (W - bw) / 2, by = (H - bh) / 2;
      var boxOn = L.clamp((z - 0.04) / 0.2, 0, 1);
      if (boxOn > 0.01) {
        g.fillStyle = L.rgba(col['st-night'], 0.5 * boxOn);
        g.beginPath(); g.rect(0, 0, W, H); g.rect(bx + bw, by, -bw, bh); g.fill('evenodd');
        g.strokeStyle = L.rgba(col['st-gold-2'], 0.55 * boxOn);
        g.lineWidth = 1;
        g.strokeRect(Math.round(bx) - 0.5, Math.round(by) - 0.5, Math.round(bw) + 1, Math.round(bh) + 1);
        var boxLabel = 'the box one website filled', fs = L.px(12);
        g.font = fs + 'px ' + (ctx.token('--st-mono') || 'monospace');
        var lw = g.measureText(boxLabel).width;
        /* the tag sits on the box's top edge, or just inside it when the stage has no room above */
        var ly = Math.round(by) - fs - 10 >= 2 ? Math.round(by) - fs - 10 : Math.round(by) + 1;
        g.fillStyle = L.rgba(col['st-night'], 0.82 * boxOn);
        g.fillRect(Math.round(bx) - 1, ly, Math.ceil(lw) + 14, fs + 10);
        g.fillStyle = L.rgba(col['st-gold-2'], 0.9 * boxOn);
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(boxLabel, Math.round(bx) + 6, ly + (fs + 10) / 2);
      }

      /* Daniel's tile: a gold frame, and a beacon when it is too small to see */
      var dx = ox + tc * ts, dy = oy + tr * th;
      var veil = L.clamp(1 - z * 4, 0, 1) * 0.72;
      if (veil > 0.01) {
        g.fillStyle = L.rgba(col['st-night'], veil);
        g.beginPath(); g.rect(0, 0, W, H); g.rect(dx + ts, dy, -ts, th); g.fill('evenodd');
      }
      g.strokeStyle = col['st-gold'];
      g.lineWidth = Math.max(1, Math.min(2, ts * 0.02));
      g.strokeRect(dx, dy, ts, th);
      if (ts < 18) {
        var rr = 14 + 6 * Math.sin(Date.now() / 400);
        g.beginPath(); g.arc(dx + ts / 2, dy + th / 2, rr, 0, Math.PI * 2);
        g.strokeStyle = L.rgba(col['st-gold'], 0.75); g.lineWidth = 1.5; g.stroke();
        g.fillStyle = col['st-gold-2'];
        g.font = '600 ' + L.px(13) + 'px ' + (ctx.token('--font-body') || 'sans-serif');
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText('the one prompt', dx + ts / 2 + rr + 8, dy + th / 2);
      }

      /* the live iframe sits exactly on Daniel's tile while it is big enough to read */
      var fade = L.clamp(1 - (1 - ts / ts0) * 3.2, 0, 1);
      frame.style.opacity = String(fade);
      frame.style.visibility = fade > 0.01 ? 'visible' : 'hidden';
      var fw = 1280;
      var scale = ts / fw;
      frame.style.width = fw + 'px';
      frame.style.transform = 'translate(' + dx + 'px,' + (dy - 26 * scale) + 'px) scale(' + scale + ')';
    }

    resize();
    sync();
    render();

    ctx.frame(function () {
      if (!isVisible) return;
      if (dirty || tsAt(z) < 18) { render(); dirty = false; } /* small tiles twinkle, so keep drawing */
    });

    return {
      visible: function (v) { isVisible = v; if (v) dirty = true; },
      resize: function () { resize(); render(); }
    };
  }

  /* =====================================================================================
   * 5,107 loose books: each one is dropped and comes to rest on a growing heap (a simple
   * height-map deposition), then baked into an offscreen canvas so the frame stays cheap.
   * ===================================================================================== */
  function mountBooks(block, ctx, M, app, count) {
    var L = ST.lib;
    var stage = block.querySelector('.st-books-stage');
    var canvas = block.querySelector('.st-books-canvas');
    var countEl = block.querySelector('.st-books-count');
    var replay = block.querySelector('.st-books-replay');
    var legend = block.querySelector('.st-books-legend');
    var names = ['Philosopher\'s Stone', 'Chamber of Secrets', 'Prisoner of Azkaban', 'Goblet of Fire', 'Order of the Phoenix', 'Half-Blood Prince', 'Deathly Hallows'];
    var colors = [1, 2, 3, 4, 5, 6, 7].map(function (i) { return ctx.token('--st-hp-' + i); });
    var pageCol = ctx.token('--st-hp-page');
    var night = ctx.token('--st-night');
    var gilt = ctx.token('--st-gold');
    var bands = colors.map(function (c) { return L.mix(c, pageCol, 0.32); });
    var shade = L.rgba(night, 0.5), shine = L.rgba(pageCol, 0.16);
    /* Each volume's thickness follows its real page count, so Order of the Phoenix is the fat one. */
    var PAGES = [223, 251, 317, 636, 766, 607, 607];
    var thick = PAGES.map(function (p) { return 0.55 + 0.75 * p / 766; });
    legend.innerHTML = names.map(function (n, i) { return '<span><i class="st-dot" style="background:var(--st-hp-' + (i + 1) + ')"></i>' + n + '</span>'; }).join('');

    var g = canvas.getContext('2d');
    var bake = document.createElement('canvas');
    var bg = bake.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var pile = [];
    var t = 0, landed = 0, started = false, done = false, isVisible = false;
    var DURATION = 5.2;
    var SLOPE = 0.62; /* how steep the heap can stand (rise over run) */

    function layout() {
      var r = stage.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = bake.width = Math.round(W * dpr);
      canvas.height = bake.height = Math.round(H * dpr);

      /* Book size from the space available. Every book lands on the heap where it falls and slides
         downhill until the slope holds it (an angle of repose), so the pile packs like real books.
         The book size is tuned in a few passes until the heap stands about 0.8 of the stage tall. */
      var goal = Math.min(H * 0.8, SLOPE * W * 0.4);
      var unit = Math.sqrt(W * 0.9 * goal * 0.55 / (count * 2.6 * 1.03));
      var best = null;
      for (var pass = 0; pass < 4; pass++) {
        var run = deposit(unit);
        if (run.maxH <= H * 0.94 && (!best || Math.abs(run.maxH - goal) < Math.abs(best.maxH - goal))) best = run;
        if (Math.abs(run.maxH - goal) < H * 0.04) break;
        unit *= Math.pow(goal / Math.max(1, run.maxH), 0.6);
      }
      if (!best) { /* still too tall: shrink whatever came closest */
        best = deposit(unit * 0.8);
      }
      pile = best.pile;
    }

    function deposit(unit) {
      var bw = unit * 2.6, bh = unit; /* a lying book: its length by its thickness */
      var cell = Math.max(0.5, bw / 10);
      var nCols = Math.ceil(W / cell) + 1;
      var height = new Float32Array(nCols);
      var rnd = L.rng(5107);
      var out = new Array(count);
      function topAt(x, hw) {
        var c0 = Math.max(0, Math.floor((x - hw) / cell)), c1 = Math.min(nCols - 1, Math.ceil((x + hw) / cell));
        var t = 0;
        for (var c = c0; c <= c1; c++) if (height[c] > t) t = height[c];
        return t;
      }
      function avgAt(x, hw) {
        var c0 = Math.max(0, Math.floor((x - hw) / cell)), c1 = Math.min(nCols - 1, Math.ceil((x + hw) / cell));
        var t = 0;
        for (var c = c0; c <= c1; c++) t += height[c];
        return t / (c1 - c0 + 1);
      }
      var step = bw * 0.3, rep = step * SLOPE;
      for (var i = 0; i < count; i++) {
        var v = i % 7;
        var th = bh * thick[v];
        /* two overlapping heaps, a little left of centre, like a spilled delivery */
        var u = rnd() + rnd() + rnd() - 1.5;
        var heap = rnd() < 0.62 ? 0.38 : 0.66;
        var ang = (rnd() - 0.5) * 0.2;
        if (rnd() < 0.03) ang = (rnd() < 0.5 ? -1 : 1) * (Math.PI / 2 - 0.2 - rnd() * 0.4); /* a few stuck upright */
        var ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
        var hw = ca * bw / 2 + sa * th / 2, hh = sa * bw / 2 + ca * th / 2;
        var cx = L.clamp(W * (heap + u * 0.16), hw, W - hw);
        /* slide downhill while the slope under the book is steeper than the pile can hold */
        for (var k = 0; k < 200; k++) {
          var t0 = avgAt(cx, hw);
          var tl = cx - step >= hw ? avgAt(cx - step, hw) : Infinity;
          var tr = cx + step <= W - hw ? avgAt(cx + step, hw) : Infinity;
          if (Math.min(tl, tr) >= t0 - rep) break;
          cx += (tl < tr || (tl === tr && rnd() < 0.5)) ? -step : step;
        }
        var top = topAt(cx, hw * 0.6);
        var raise = top + hh * 2 * 0.9;
        var c0 = Math.max(0, Math.floor((cx - hw) / cell)), c1 = Math.min(nCols - 1, Math.ceil((cx + hw) / cell));
        for (var c = c0; c <= c1; c++) if (raise > height[c]) height[c] = raise;
        out[i] = {
          x: cx, y: H - (top + hh), a: ang, w: bw, h: th, v: v, edge: rnd() < 0.45,
          drop: Math.pow(i / count, 0.85) * DURATION, from: -bw - rnd() * H * 0.35, spin: (rnd() - 0.5) * 2.2
        };
      }
      var maxH = 0;
      for (var q = 0; q < nCols; q++) if (height[q] > maxH) maxH = height[q];
      return { pile: out, maxH: maxH };
    }

    /* A lying book seen side-on: either its spine (cover colour, a paler title band, two gilt rules)
       or its fore-edge (cream pages between two thin boards). A dark lip underneath keeps neighbours apart. */
    function drawBook(gg, b, x, y, a, alpha) {
      var w = b.w, h = b.h, x0 = -w / 2, y0 = -h / 2;
      gg.save();
      gg.translate(x, y); gg.rotate(a);
      gg.globalAlpha = alpha;
      gg.fillStyle = colors[b.v];
      gg.fillRect(x0, y0, w, h);
      if (h >= 2.4) {
        if (b.edge) {
          gg.fillStyle = pageCol;
          gg.fillRect(x0 + w * 0.025, y0 + h * 0.2, w * 0.95, h * 0.6);
        } else {
          gg.fillStyle = bands[b.v];
          gg.fillRect(x0 + w * 0.3, y0 + h * 0.28, w * 0.42, h * 0.44);
          if (w >= 10) {
            gg.fillStyle = gilt;
            gg.fillRect(x0 + w * 0.1, y0, Math.max(0.7, w * 0.025), h);
            gg.fillRect(x0 + w * 0.87, y0, Math.max(0.7, w * 0.025), h);
          }
        }
        gg.fillStyle = shine; gg.fillRect(x0, y0, w, Math.max(0.6, h * 0.12));
        gg.fillStyle = shade; gg.fillRect(x0, y0 + h * 0.84, w, h * 0.16);
      }
      gg.restore();
    }

    function bakeTo(n) {
      bg.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (var i = landed; i < n; i++) drawBook(bg, pile[i], pile[i].x, pile[i].y, pile[i].a, 1);
      landed = n;
    }

    function reset() {
      bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, bake.width, bake.height);
      landed = 0; t = 0; done = false;
    }

    function frame() {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(bake, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var FALL = 0.55;
      var settled = landed;
      while (settled < count && pile[settled].drop + FALL <= t) settled++;
      if (settled > landed) bakeTo(settled);
      for (var i = landed; i < count; i++) {
        var b = pile[i];
        if (b.drop > t) break;
        var p = (t - b.drop) / FALL;
        var e = p * p;
        drawBook(g, b, b.x, L.lerp(b.from, b.y, e), b.a + (1 - p) * b.spin, Math.min(1, p * 3));
      }
      countEl.textContent = L.int(landed);
      if (landed >= count) { done = true; countEl.textContent = L.int(count); }
    }

    layout();

    if (ctx.env.reducedMotion) { bakeTo(count); frame(); started = true; done = true; }

    ctx.frame(function (dt) {
      if (!isVisible || done || !started) return;
      t += Math.min(dt, 0.05);
      frame();
    });

    /* Start once the pile is actually on screen. */
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && !started) { started = true; app.tick(420); }
    }, { root: app.scroller, threshold: 0.45 });
    io.observe(stage);
    ctx.cleanup(function () { io.disconnect(); });

    ctx.on(replay, 'click', function () { reset(); started = true; app.tick(520); frame(); });

    return {
      visible: function (v) { isVisible = v; },
      resize: function () { var wasDone = done; layout(); reset(); if (wasDone || ctx.env.reducedMotion) { bakeTo(count); done = true; } frame(); }
    };
  }

  /* =====================================================================================
   * Session token stacks: one column per hour, one block per chat, linear height.
   * Each chat's tokens are spread over the hours it was actually working, then every column is
   * scaled to the exact hourly total the tracker measured.
   * ===================================================================================== */
  function mountStacks(block, ctx, M, app) {
    var L = ST.lib;
    var stage = block.querySelector('.st-stacks-stage');
    var canvas = block.querySelector('.st-stacks-canvas');
    var legend = block.querySelector('.st-stacks-legend');

    var HOUR = 3600000;
    var h0 = Math.floor(M.start / HOUR) * HOUR;
    var nH = Math.ceil((M.end - h0) / HOUR);
    var cols = [];
    for (var i = 0; i < nH; i++) cols.push({ t: h0 + i * HOUR, total: 0, blocks: [] });
    var exact = {};
    M.cadence.forEach(function (c) { exact[Math.floor(c.t / HOUR) * HOUR] = c.tokens; });

    M.sessions.forEach(function (s) {
      if (!s.ownTokens) return;
      var spans = s.turns.length ? s.turns : [[s.start, s.end]];
      var per = {}, sum = 0;
      spans.forEach(function (w) {
        var a = w[0], b = Math.max(w[1], w[0] + 1000);
        while (a < b) {
          var hk = Math.floor(a / HOUR) * HOUR;
          var e = Math.min(b, hk + HOUR);
          per[hk] = (per[hk] || 0) + (e - a);
          sum += e - a;
          a = e;
        }
      });
      Object.keys(per).forEach(function (k) {
        var ci = Math.round((Number(k) - h0) / HOUR);
        if (ci < 0 || ci >= nH) return;
        cols[ci].blocks.push({ s: s, raw: s.ownTokens * per[k] / sum });
      });
    });
    var peakCol = null;
    cols.forEach(function (c) {
      var raw = 0;
      c.blocks.forEach(function (b) { raw += b.raw; });
      var target = exact[c.t] != null ? exact[c.t] : raw;
      var k = raw > 0 ? target / raw : 0;
      c.blocks.forEach(function (b) { b.tokens = b.raw * k; });
      c.blocks.sort(function (a, b) { return a.s.start - b.s.start; });
      c.total = raw > 0 ? target : 0;
      if (!peakCol || c.total > peakCol.total) peakCol = c;
    });
    var maxTotal = peakCol ? peakCol.total : 1;

    /* legend: models that appear, biggest first */
    var seen = {};
    M.sessions.forEach(function (s) { if (s.ownTokens) seen[s.model] = true; });
    legend.innerHTML = M.models.filter(function (m) { return seen[m.id]; }).map(function (m) {
      return '<span><i class="st-dot" style="background:var(--st-' + m.slot + ')"></i>' + L.esc(m.name) + '</span>';
    }).join('');

    var col = L.tokens(ctx, ['st-ink', 'st-ink-2', 'st-ink-3', 'st-ink-4', 'st-line', 'st-line-2', 'st-gold', 'st-gold-2', 'st-night']);
    var slotColor = {};
    M.models.forEach(function (m) { slotColor[m.id] = ctx.token('--st-' + m.slot); });
    function colorOf(id) { return slotColor[id] || ctx.token('--st-m-x'); }

    var g = canvas.getContext('2d');
    /* the glow is drawn and blurred at quarter size, then scaled up: same look, a fraction of the work */
    var GLOW = 0.25;
    var glow = document.createElement('canvas'), gg = glow.getContext('2d');
    var glowB = document.createElement('canvas'), gb = glowB.getContext('2d');
    var W = 0, H = 0, dpr = 1, pad = { l: 64, r: 16, t: 34, b: 44 };
    var hits = [];
    var hover = null, grow = 0, started = false, isVisible = false;

    function resize() {
      var r = stage.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      glow.width = glowB.width = Math.max(1, Math.ceil(W * GLOW));
      glow.height = glowB.height = Math.max(1, Math.ceil(H * GLOW));
      draw();
    }

    function draw() {
      var pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
      var cw = pw / nH, gap = Math.max(1, Math.min(4, cw * 0.14));
      var yOf = function (v) { return pad.t + ph - (v / maxTotal) * ph; };
      hits = [];

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      gg.setTransform(GLOW, 0, 0, GLOW, 0, 0);
      gg.clearRect(0, 0, W, H);

      /* grid */
      g.font = L.px(12) + 'px ' + (ctx.token('--font-mono') || 'monospace');
      g.textBaseline = 'middle'; g.textAlign = 'right';
      var step = maxTotal > 150e6 ? 50e6 : (maxTotal > 60e6 ? 25e6 : 10e6);
      for (var v = 0; v <= maxTotal + 1; v += step) {
        var y = Math.round(yOf(v)) + 0.5;
        g.strokeStyle = v === 0 ? col['st-line-2'] : col['st-line'];
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(pad.l, y); g.lineTo(W - pad.r, y); g.stroke();
        g.fillStyle = col['st-ink-3'];
        g.fillText(v === 0 ? '0' : (v / 1e6) + 'M', pad.l - 10, y);
      }

      /* busiest 60 minutes band */
      if (M.burn) {
        var bx0 = pad.l + ((M.burn.start - h0) / HOUR) * cw, bx1 = pad.l + ((M.burn.end - h0) / HOUR) * cw;
        g.fillStyle = L.rgba(col['st-gold'], 0.07);
        g.fillRect(bx0, pad.t - 8, bx1 - bx0, ph + 8);
      }

      /* each model colour glows brightest high in the sky and sinks into the night at the base */
      var grads = {};
      function gradFor(c) {
        if (grads[c]) return grads[c];
        var gr = g.createLinearGradient(0, pad.t, 0, pad.t + ph);
        gr.addColorStop(0, L.mix(c, col['st-ink'], 0.25));
        gr.addColorStop(0.45, c);
        gr.addColorStop(1, L.mix(c, col['st-night'], 0.55));
        return (grads[c] = gr);
      }
      var e = started ? L.easeOutCubic(L.clamp(grow, 0, 1)) : (ctx.env.reducedMotion ? 1 : 0);
      cols.forEach(function (c, ci) {
        var x = pad.l + ci * cw + gap / 2, w = cw - gap;
        var local = ctx.env.reducedMotion ? 1 : L.clamp((grow * 1.6 - ci / nH * 0.6), 0, 1);
        local = L.easeOutCubic(local) * (started ? 1 : 0);
        if (ctx.env.reducedMotion) local = 1;
        var acc = 0;
        c.blocks.forEach(function (b) {
          var y0 = yOf(acc * local), y1 = yOf((acc + b.tokens) * local);
          acc += b.tokens;
          var hgt = y0 - y1;
          if (hgt <= 0) return;
          var isHover = hover && hover.s === b.s;
          var fill = colorOf(b.s.model);
          g.fillStyle = (hover && !isHover) ? L.rgba(fill, 0.22) : gradFor(fill);
          var inset = hgt > 3 ? 0.75 : 0;
          g.fillRect(x, y1 + inset, w, Math.max(0.6, hgt - inset));
          if (isHover) { g.strokeStyle = col['st-ink']; g.lineWidth = 1.5; g.strokeRect(x - 0.5, y1, w + 1, hgt); }
          gg.fillStyle = fill;
          gg.fillRect(x, y1, w, hgt);
          hits.push({ x0: x, x1: x + w, y0: y1, y1: y0, b: b, c: c });
        });
      });

      /* soft aurora glow under the skyline */
      gb.clearRect(0, 0, glowB.width, glowB.height);
      gb.filter = 'blur(' + (14 * GLOW).toFixed(2) + 'px)';
      gb.drawImage(glow, 0, 0);
      gb.filter = 'none';
      g.save();
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = 0.35;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(glowB, 0, 0, glowB.width * dpr / GLOW, glowB.height * dpr / GLOW);
      g.restore();

      /* x axis: day and hour labels */
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.textAlign = 'center'; g.textBaseline = 'top';
      g.font = L.px(12) + 'px ' + (ctx.token('--font-mono') || 'monospace');
      cols.forEach(function (c, ci) {
        var hr = L.hourOfDay(c.t);
        var x = pad.l + ci * cw + cw / 2;
        if (hr % 6 === 0) {
          g.fillStyle = col['st-ink-3'];
          g.fillText(L.timeLabel(c.t).replace(':00', ''), x, pad.t + ph + 10);
          if (hr === 0) {
            g.fillStyle = col['st-ink-2'];
            g.fillText(L.dayLabel(c.t).split(',')[0], x, pad.t + ph + 26);
          }
        }
      });

      /* peak label */
      if (peakCol && e > 0.95) {
        var pi = cols.indexOf(peakCol);
        var px = pad.l + pi * cw + cw / 2, py = yOf(peakCol.total);
        g.fillStyle = col['st-gold-2'];
        g.font = '600 ' + L.px(13) + 'px ' + (ctx.token('--font-body') || 'sans-serif');
        g.textAlign = px > W * 0.7 ? 'right' : 'left'; g.textBaseline = 'bottom';
        var lbl = 'Busiest clock hour: ' + L.compact(peakCol.total) + ' tokens';
        g.fillText(lbl, px + (g.textAlign === 'right' ? -10 : 10), py - 4);
        g.strokeStyle = col['st-gold']; g.lineWidth = 1;
        g.beginPath(); g.moveTo(px, py - 2); g.lineTo(px + (g.textAlign === 'right' ? -8 : 8), py - 12); g.stroke();
      }
    }

    ctx.on(canvas, 'mousemove', function (ev) {
      var r = canvas.getBoundingClientRect();
      var x = ev.clientX - r.left, y = ev.clientY - r.top;
      var hit = null;
      for (var i = 0; i < hits.length; i++) {
        var h = hits[i];
        if (x >= h.x0 - 1 && x <= h.x1 + 1 && y >= h.y0 - 1 && y <= h.y1 + 1) { hit = h; break; }
      }
      if (!hit) {
        /* thin blocks: take the nearest block in the column */
        var best = null, bd = 6;
        hits.forEach(function (h) { if (x >= h.x0 && x <= h.x1) { var d = Math.min(Math.abs(y - h.y0), Math.abs(y - h.y1)); if (d < bd) { bd = d; best = h; } } });
        hit = best;
      }
      var nh = hit ? hit.b : null;
      if ((nh && nh.s) !== (hover && hover.s)) { hover = nh; draw(); }
      if (hit) {
        var s = hit.b.s, p = M.person(s.who), m = M.model(s.model);
        app.tooltip.show(ev.clientX, ev.clientY,
          '<b>' + L.esc(s.label) + '</b>' +
          '<div class="st-tip-row"><span>Teammate</span><span>' + L.esc(p.name) + '</span></div>' +
          '<div class="st-tip-row"><span>Model</span><span>' + L.esc(m.name) + '</span></div>' +
          '<div class="st-tip-row"><span>This hour</span><span>~' + L.compact(hit.b.tokens) + '</span></div>' +
          '<div class="st-tip-row"><span>Whole chat</span><span>' + L.int(s.tokens) + ' tokens</span></div>' +
          '<div class="st-tip-row"><span>API value</span><span>' + L.usd(s.cost) + '</span></div>');
      } else app.tooltip.hide();
    });
    ctx.on(canvas, 'mouseleave', function () { if (hover) { hover = null; draw(); } app.tooltip.hide(); });

    resize();

    ctx.frame(function (dt) {
      if (!isVisible || !started || grow >= 1.6) return;
      grow += Math.min(dt, 0.05) / 1.6;
      draw();
    });
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && !started) { started = true; if (ctx.env.reducedMotion) { grow = 2; draw(); } }
    }, { root: app.scroller, threshold: 0.35 });
    io.observe(stage);
    ctx.cleanup(function () { io.disconnect(); });

    return { visible: function (v) { isVisible = v; }, resize: resize };
  }
})();
