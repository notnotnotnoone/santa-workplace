/*
 * apps/sprint-telemetry/stage.js
 * Stage Live layer for Workshop Telemetry (lives on the stage-live branch).
 *
 * Dormant offline: it builds nothing and draws nothing until Core sends
 * stage:status { active: true }. With ?devcrowd=1 in the URL a small dev panel
 * appears that fakes 50-300 phones and previews the phone screen (remote.js).
 *
 * Beat 1 (guess):  the real total is hidden; phone guesses fill a bubble map.
 * Beat 2 (reveal): stage:reveal counts the real total up, crowns the closest guess,
 *                  then flips phones to react mode (stage:mode-hint).
 * React:           AI GEM vs AI SLOP icons fly across; an honest eval bar leans
 *                  with every tap and springs back toward the middle over time.
 */
(function () {
  'use strict';

  var APP_ID = 'sprint-telemetry';
  var M = 1e6;
  var BUCKETS = [
    { lo: 0, hi: 10 * M, label: 'Under 10M' },
    { lo: 10 * M, hi: 50 * M, label: '10M – 50M' },
    { lo: 50 * M, hi: 100 * M, label: '50M – 100M' },
    { lo: 100 * M, hi: 200 * M, label: '100M – 200M' },
    { lo: 200 * M, hi: 400 * M, label: '200M – 400M' },
    { lo: 400 * M, hi: 1000 * M, label: '400M – 1B' },
    { lo: 1000 * M, hi: Infinity, label: '1B+' }
  ];
  var SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hex', 'star'];
  var GEM_ICONS = ['gem', 'spark', 'crown'];
  var SLOP_ICONS = ['slop', 'trash', 'skull'];
  var AV_SLOTS = 6;
  var REVEAL_SECONDS = 2.6;
  var REACT_AFTER = 4.2;      // seconds after the number lands
  var GUESS_MAX = 1e12;

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function fmtInt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function fmtCompact(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 2).replace(/\.?0+$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K';
    return String(Math.round(n));
  }
  function bucketOf(g) {
    for (var i = 0; i < BUCKETS.length; i++) if (g >= BUCKETS[i].lo && g < BUCKETS[i].hi) return i;
    return BUCKETS.length - 1;
  }
  function str(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 24); }

  /* ---------------------------------------------------------------- avatars */

  var SHAPE_SVG = {
    circle: '<circle cx="12" cy="12" r="9"/>',
    triangle: '<path d="M12 3 L21.5 20 L2.5 20 Z"/>',
    square: '<path d="M4 4 H20 V20 H4 Z"/>',
    diamond: '<path d="M12 2 L22 12 L12 22 L2 12 Z"/>',
    hex: '<path d="M12 2.5 L20.5 7.25 L20.5 16.75 L12 21.5 L3.5 16.75 L3.5 7.25 Z"/>',
    star: '<path d="M12 2.5 L14.6 9 L21.5 9.3 L16.1 13.6 L18 20.5 L12 16.6 L6 20.5 L7.9 13.6 L2.5 9.3 L9.4 9 Z"/>'
  };
  var SHAPE_PATH = {
    triangle: 'M12 3 L21.5 20 L2.5 20 Z',
    square: 'M4 4 H20 V20 H4 Z',
    diamond: 'M12 2 L22 12 L12 22 L2 12 Z',
    hex: 'M12 2.5 L20.5 7.25 L20.5 16.75 L12 21.5 L3.5 16.75 L3.5 7.25 Z',
    star: 'M12 2.5 L14.6 9 L21.5 9.3 L16.1 13.6 L18 20.5 L12 16.6 L6 20.5 L7.9 13.6 L2.5 9.3 L9.4 9 Z',
    circle: 'M21 12 A9 9 0 1 1 3 12 A9 9 0 1 1 21 12 Z'
  };

  function avatarShape(avatar, userId) {
    var s = avatar && typeof avatar.shape === 'string' ? avatar.shape : '';
    return SHAPES.indexOf(s) >= 0 ? s : SHAPES[hash(String(userId)) % SHAPES.length];
  }
  function avatarSlot(userId) { return hash(String(userId) + '~') % AV_SLOTS; }
  function avatarColor(avatar) {
    var c = avatar && typeof avatar.color === 'string' ? avatar.color.trim() : '';
    return /^#[0-9a-f]{3,8}$/i.test(c) ? c : '';
  }
  function avatarEl(avatar, userId) {
    var span = document.createElement('span');
    span.className = 'stg-avatar';
    span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + SHAPE_SVG[avatarShape(avatar, userId)] + '</svg>';
    span.firstChild.style.fill = avatarColor(avatar) || ('var(--stg-av-' + avatarSlot(userId) + ')');
    return span;
  }

  /* ------------------------------------------------------- reaction icons */

  function poly(g, pts) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }
  function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }

  function drawIcon(g, id, c) {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.lineWidth = 2.4;
    g.strokeStyle = c.dark;
    if (id === 'gem') {
      var outline = [[12, 24], [22, 11], [42, 11], [52, 24], [32, 54]];
      g.fillStyle = c.main; poly(g, outline); g.fill();
      g.fillStyle = c.light; poly(g, [[22, 11], [32, 24], [42, 11]]); g.fill();
      poly(g, [[12, 24], [32, 24], [32, 54]]); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1;
      poly(g, outline); g.stroke();
      g.beginPath(); g.moveTo(12, 24); g.lineTo(52, 24); g.moveTo(22, 11); g.lineTo(32, 24); g.lineTo(42, 11);
      g.moveTo(32, 24); g.lineTo(32, 54); g.stroke();
    } else if (id === 'spark') {
      var s = [[32, 5], [38.5, 25.5], [59, 32], [38.5, 38.5], [32, 59], [25.5, 38.5], [5, 32], [25.5, 25.5]];
      g.fillStyle = c.main; poly(g, s); g.fill(); g.stroke();
      g.fillStyle = c.light; circ(g, 32, 32, 6); g.fill();
    } else if (id === 'crown') {
      g.fillStyle = c.main;
      poly(g, [[10, 46], [8, 18], [21, 30], [32, 12], [43, 30], [56, 18], [54, 46]]); g.fill(); g.stroke();
      g.fillStyle = c.light; poly(g, [[10, 46], [54, 46], [54, 54], [10, 54]]); g.fill(); g.stroke();
      g.fillStyle = c.dark; circ(g, 32, 38, 3.2); g.fill();
    } else if (id === 'slop') {
      g.fillStyle = c.main;
      g.beginPath(); g.ellipse(32, 28, 23, 16, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(15, 28, 7, 18); circ(g, 18.5, 46, 3.5); g.fill();
      g.fillRect(38, 28, 7, 24); circ(g, 41.5, 52, 3.5); g.fill();
      g.fillRect(27, 30, 5, 10); circ(g, 29.5, 40, 2.5); g.fill();
      g.fillStyle = c.dark; circ(g, 24, 25, 3); g.fill(); circ(g, 40, 25, 3); g.fill();
      g.beginPath(); g.moveTo(24, 34); g.quadraticCurveTo(28, 30, 32, 34); g.quadraticCurveTo(36, 38, 40, 34); g.stroke();
    } else if (id === 'trash') {
      g.fillStyle = c.main;
      poly(g, [[16, 20], [48, 20], [44, 57], [20, 57]]); g.fill(); g.stroke();
      g.fillStyle = c.light; poly(g, [[11, 13], [53, 13], [53, 20], [11, 20]]); g.fill(); g.stroke();
      poly(g, [[26, 8], [38, 8], [38, 13], [26, 13]]); g.stroke();
      g.beginPath(); g.moveTo(26, 27); g.lineTo(27, 50); g.moveTo(32, 27); g.lineTo(32, 50); g.moveTo(38, 27); g.lineTo(37, 50); g.stroke();
    } else {
      g.fillStyle = c.main;
      circ(g, 32, 27, 19); g.fill();
      poly(g, [[21, 38], [43, 38], [41, 54], [23, 54]]); g.fill(); g.stroke();
      circ(g, 32, 27, 19); g.stroke();
      g.fillStyle = c.dark;
      circ(g, 24.5, 27, 5.5); g.fill(); circ(g, 39.5, 27, 5.5); g.fill();
      poly(g, [[32, 33], [35, 39], [29, 39]]); g.fill();
      g.beginPath(); g.moveTo(28, 46); g.lineTo(28, 54); g.moveTo(32, 46); g.lineTo(32, 54); g.moveTo(36, 46); g.lineTo(36, 54); g.stroke();
    }
  }

  function makeSprites(ctx, dpr) {
    var gemCol = { main: ctx.token('--st-teal'), light: ctx.token('--st-accent'), dark: ctx.token('--st-bg') };
    var slopCol = { main: ctx.token('--st-coral'), light: ctx.token('--stg-slop-light'), dark: ctx.token('--st-bg') };
    var out = {};
    GEM_ICONS.concat(SLOP_ICONS).forEach(function (id) {
      var cv = document.createElement('canvas');
      cv.width = cv.height = Math.round(64 * dpr);
      var g = cv.getContext('2d');
      g.scale(dpr, dpr);
      drawIcon(g, id, GEM_ICONS.indexOf(id) >= 0 ? gemCol : slopCol);
      out[id] = cv;
    });
    return out;
  }

  /* ------------------------------------------------------------- the layer */

  function mount(root, ctx, opts) {
    var realTotal = Math.max(1, Math.round((opts && opts.realTotal) || 0));
    var devcrowd = /[?&]devcrowd=1(&|$)/.test(window.location.search);
    var rm = !!ctx.env.reducedMotion;
    var gen = 0;                 // bumps on every reset; stale timeouts check it
    var S = freshState();
    var ui = null;
    var stopFrame = null;
    var phaseFns = [];

    function freshState() {
      return {
        active: false, phase: 'idle', connected: 0,
        guesses: {}, order: [], counts: BUCKETS.map(function () { return 0; }),
        revealT: 0, winner: null, winnerBucket: -1,
        gem: 0, slop: 0, score: 0, bar: 0, barV: 0,
        particles: [], flyers: []
      };
    }

    function setPhase(p) {
      if (S.phase === p) return;
      S.phase = p;
      if (ui) {
        ui.layer.setAttribute('data-phase', p);
        ui.question.textContent = p === 'react' ? 'Is this AI GEM or AI SLOP? Vote with your phone.' : 'How many tokens did our AI burn building this?';
      }
      ctx.events.emit('stage:mode-hint', { appId: APP_ID, phase: p });
      phaseFns.slice().forEach(function (fn) { fn(p); });
    }

    /* ---------- build / tear down */

    function build() {
      var layer = document.createElement('section');
      layer.className = 'stg-layer';
      layer.setAttribute('aria-label', 'Live audience: guess the token count');
      layer.setAttribute('data-phase', S.phase);
      layer.innerHTML =
        '<canvas class="stg-fx" aria-hidden="true"></canvas>' +
        '<header class="stg-head">' +
          '<p class="stg-eyebrow"><span class="stg-live-dot" aria-hidden="true"></span>' +
            '<span class="stg-eyebrow-text">Live</span> · <span class="stg-phones">0</span> phones · <span class="stg-guesses">0</span> guesses</p>' +
          '<h2 class="stg-question">How many tokens did our AI burn building this?</h2>' +
        '</header>' +
        '<div class="stg-number" aria-live="polite"><span class="stg-number-digits">???,???,???</span><span class="stg-number-unit">tokens</span></div>' +
        '<div class="stg-bubbles" role="list"></div>' +
        '<div class="stg-crown" aria-live="polite"></div>' +
        '<div class="stg-feed" aria-hidden="true"></div>' +
        '<div class="stg-bar" aria-label="AI GEM versus AI SLOP">' +
          '<span class="stg-bar-tag stg-bar-tag--slop">AI SLOP</span>' +
          '<div class="stg-bar-track"><div class="stg-bar-gem"></div><div class="stg-bar-mid"></div><span class="stg-bar-eval">0.0</span></div>' +
          '<span class="stg-bar-tag stg-bar-tag--gem">AI GEM</span>' +
          '<p class="stg-bar-tally"><span class="stg-tally-gem">0</span> gem · <span class="stg-tally-slop">0</span> slop</p>' +
        '</div>';
      root.appendChild(layer);

      var bubblesEl = layer.querySelector('.stg-bubbles');
      var bubbles = BUCKETS.map(function (b, i) {
        var el = document.createElement('div');
        el.className = 'stg-bubble';
        el.setAttribute('role', 'listitem');
        el.innerHTML = '<div class="stg-bubble-disc"></div><div class="stg-bubble-count">0</div><div class="stg-bubble-label"></div>';
        el.querySelector('.stg-bubble-label').textContent = b.label;
        bubblesEl.appendChild(el);
        return { el: el, disc: el.firstChild, count: el.children[1], s: 0.2, v: 0 };
      });

      var fx = layer.querySelector('.stg-fx');
      ui = {
        layer: layer, fx: fx, g: fx.getContext('2d'), dpr: Math.min(window.devicePixelRatio || 1, 2),
        w: 1, h: 1, bubbles: bubbles,
        phones: layer.querySelector('.stg-phones'), guessCount: layer.querySelector('.stg-guesses'),
        digits: layer.querySelector('.stg-number-digits'), number: layer.querySelector('.stg-number'),
        question: layer.querySelector('.stg-question'),
        crown: layer.querySelector('.stg-crown'), feed: layer.querySelector('.stg-feed'),
        barGem: layer.querySelector('.stg-bar-gem'), barEval: layer.querySelector('.stg-bar-eval'),
        tallyGem: layer.querySelector('.stg-tally-gem'), tallySlop: layer.querySelector('.stg-tally-slop'),
        avColors: [], sprites: null
      };
      for (var i = 0; i < AV_SLOTS; i++) ui.avColors.push(ctx.token('--stg-av-' + i));
      ui.sprites = makeSprites(ctx, ui.dpr);
      sizeFx();
      ui.phones.textContent = fmtInt(S.connected);
      nextBeat(function () { if (ui) layer.classList.add('is-in'); });
      stopFrame = ctx.frame(tick);
    }

    // A beat later, so the fade-in transition runs (ctx.timeout keeps it tracked).
    function nextBeat(fn) { ctx.timeout(fn, 30); }

    function teardown() {
      gen++;
      if (stopFrame) { stopFrame(); stopFrame = null; }
      if (ui) {
        var old = ui.layer;
        old.classList.remove('is-in');
        ctx.timeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 420);
        ui = null;
      }
    }

    function sizeFx() {
      if (!ui) return;
      var r = root.getBoundingClientRect();
      ui.w = Math.max(1, r.width); ui.h = Math.max(1, r.height);
      ui.fx.width = Math.round(ui.w * ui.dpr);
      ui.fx.height = Math.round(ui.h * ui.dpr);
    }
    ctx.onResize(function () { sizeFx(); });

    function setActive(on, connected) {
      if (typeof connected === 'number' && isFinite(connected)) {
        S.connected = Math.max(0, Math.round(connected));
        if (ui) ui.phones.textContent = fmtInt(S.connected);
      }
      if (on === S.active) return;
      if (on) {
        S = freshState();
        S.active = true;
        S.connected = Math.max(0, Math.round(connected || 0));
        build();
        setPhase('guess');
      } else {
        S.active = false;
        teardown();
        S = freshState();
        phaseFns.slice().forEach(function (fn) { fn('idle'); });
      }
    }

    /* ---------- Beat 1: guesses */

    function addGuess(p) {
      if (!S.active || S.phase !== 'guess' || !p) return;
      var g = Number(p.guess);
      if (!isFinite(g) || g < 0) return;
      g = Math.min(GUESS_MAX, Math.round(g));
      var userId = str(p.userId, 64) || ('anon-' + S.order.length);
      var prev = S.guesses[userId];
      if (prev) S.counts[prev.bucket]--;
      else S.order.push(userId);
      var b = bucketOf(g);
      S.guesses[userId] = {
        userId: userId, username: str(p.username, 20) || 'elf', avatar: p.avatar || null,
        guess: g, bucket: b, at: S.order.indexOf(userId)
      };
      S.counts[b]++;
      if (!ui) return;
      ui.guessCount.textContent = fmtInt(S.order.length);
      var bub = ui.bubbles[b];
      bub.count.textContent = fmtInt(S.counts[b]);
      if (!rm) bub.v = Math.min(bub.v + 0.9, 2.4);
      pushFeed(S.guesses[userId]);
      spawnFlyer(S.guesses[userId]);
    }

    function pushFeed(entry) {
      var item = document.createElement('span');
      item.className = 'stg-feed-item';
      item.appendChild(avatarEl(entry.avatar, entry.userId));
      var name = document.createElement('b');
      name.textContent = entry.username;
      item.appendChild(name);
      item.appendChild(document.createTextNode(fmtCompact(entry.guess)));
      ui.feed.insertBefore(item, ui.feed.firstChild);
      while (ui.feed.children.length > 6) ui.feed.removeChild(ui.feed.lastChild);
    }

    function spawnFlyer(entry) {
      if (rm || S.flyers.length > 70) return;
      var lr = ui.layer.getBoundingClientRect();
      var dr = ui.bubbles[entry.bucket].disc.getBoundingClientRect();
      var tx = dr.left - lr.left + dr.width / 2, ty = dr.top - lr.top + dr.height / 2;
      S.flyers.push({
        x0: ui.w * (0.15 + Math.random() * 0.7), y0: ui.h + 20, x1: tx, y1: ty,
        t: 0, dur: 0.75 + Math.random() * 0.35, shape: avatarShape(entry.avatar, entry.userId),
        color: avatarColor(entry.avatar) || ui.avColors[avatarSlot(entry.userId)]
      });
    }

    /* ---------- Beat 2: reveal */

    function reveal() {
      if (!S.active || S.phase !== 'guess') return;
      var best = null;
      S.order.forEach(function (id) {
        var e = S.guesses[id];
        var d = Math.abs(e.guess - realTotal);
        if (!best || d < best.diff || (d === best.diff && e.at < best.entry.at)) best = { entry: e, diff: d };
      });
      S.winner = best;
      S.winnerBucket = bucketOf(realTotal);
      S.revealT = 0;
      setPhase('reveal');
      if (rm) S.revealT = REVEAL_SECONDS;
      var myGen = gen;
      ctx.timeout(function () {
        if (myGen === gen && S.phase === 'reveal') setPhase('react');
      }, (REVEAL_SECONDS + REACT_AFTER) * 1000 * (rm ? 0.4 : 1));
    }

    function land() {
      ui.digits.textContent = fmtInt(realTotal);
      ui.number.classList.add('is-landed');
      ui.bubbles.forEach(function (b, i) {
        b.el.classList.toggle('is-winner', i === S.winnerBucket);
        b.el.classList.toggle('is-dim', i !== S.winnerBucket);
      });
      var c = ui.crown;
      c.innerHTML = '';
      if (!S.winner) {
        c.innerHTML = '<p class="stg-crown-kicker">No guesses came in</p>';
      } else {
        var e = S.winner.entry;
        c.innerHTML =
          '<svg class="stg-crown-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 L2.5 7 L8 12 L12 4.5 L16 12 L21.5 7 L21 18 Z"/><path d="M3 18 H21 V21 H3 Z"/></svg>' +
          '<p class="stg-crown-kicker">Closest guess</p>' +
          '<div class="stg-crown-who"></div>' +
          '<p class="stg-crown-guess"></p>';
        var who = c.querySelector('.stg-crown-who');
        who.appendChild(avatarEl(e.avatar, e.userId));
        var nm = document.createElement('span');
        nm.textContent = e.username;
        who.appendChild(nm);
        c.querySelector('.stg-crown-guess').textContent =
          fmtInt(e.guess) + (S.winner.diff === 0 ? ' · exactly right' : ' · off by ' + fmtCompact(S.winner.diff));
      }
      c.classList.add('is-in');
    }

    /* ---------- React: GEM vs SLOP */

    function react(p) {
      if (!S.active || S.phase !== 'react' || !p) return;
      var side = p.side === 'gem' ? 'gem' : p.side === 'slop' ? 'slop' : '';
      if (!side) return;
      if (side === 'gem') S.gem++; else S.slop++;
      S.score += side === 'gem' ? 0.07 : -0.07;
      S.score = clamp(S.score, -6, 6);
      if (!ui) return;
      ui.tallyGem.textContent = fmtInt(S.gem);
      ui.tallySlop.textContent = fmtInt(S.slop);
      var set = side === 'gem' ? GEM_ICONS : SLOP_ICONS;
      var icon = set.indexOf(p.icon) >= 0 ? p.icon : set[0];
      var cap = rm ? 30 : 240;
      if (S.particles.length >= cap) S.particles.shift();
      var fromLeft = side === 'gem';
      var size = 34 + Math.random() * 30;
      S.particles.push({
        sprite: ui.sprites[icon], size: size,
        x: fromLeft ? -size : ui.w + size, y: ui.h * (0.45 + Math.random() * 0.5),
        vx: (fromLeft ? 1 : -1) * (ui.w * (0.32 + Math.random() * 0.3)),
        vy: -(ui.h * (0.35 + Math.random() * 0.4)),
        rot: Math.random() * 0.8 - 0.4, vr: (Math.random() - 0.5) * 3,
        life: 0, ttl: rm ? 1.2 : 2.1 + Math.random() * 0.6
      });
    }

    /* ---------- frame */

    function tick(dt) {
      if (!ui) return;
      var g = ui.g;
      g.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0);
      g.clearRect(0, 0, ui.w, ui.h);

      // Bubble springs: size follows the share of guesses.
      var max = Math.max(1, Math.max.apply(null, S.counts));
      ui.bubbles.forEach(function (b, i) {
        var target = S.counts[i] ? 0.34 + 0.66 * Math.sqrt(S.counts[i] / max) : 0.2;
        if (rm) { b.s = target; b.v = 0; }
        else {
          b.v += (target - b.s) * 90 * dt;
          b.v *= Math.exp(-11 * dt);
          b.s = clamp(b.s + b.v * dt, 0.12, 1.08);
        }
        b.disc.style.transform = 'scale(' + b.s.toFixed(4) + ')';
      });

      // Guess avatars flying into their bubble.
      for (var i = S.flyers.length - 1; i >= 0; i--) {
        var f = S.flyers[i];
        f.t += dt / f.dur;
        if (f.t >= 1) { S.flyers.splice(i, 1); continue; }
        var e = 1 - Math.pow(1 - f.t, 3);
        var x = f.x0 + (f.x1 - f.x0) * e;
        var y = f.y0 + (f.y1 - f.y0) * e - Math.sin(f.t * Math.PI) * 60;
        var s = 1.1 - 0.5 * f.t;
        g.save();
        g.globalAlpha = f.t > 0.8 ? (1 - f.t) / 0.2 : 1;
        g.translate(x - 12 * s, y - 12 * s);
        g.scale(s, s);
        g.fillStyle = f.color;
        g.fill(new Path2D(SHAPE_PATH[f.shape]));
        g.restore();
      }

      // Reveal count-up.
      if (S.phase === 'reveal' || S.phase === 'react') {
        if (S.revealT < REVEAL_SECONDS) {
          S.revealT += dt;
          var p = clamp(S.revealT / REVEAL_SECONDS, 0, 1);
          var ease = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
          ui.digits.textContent = fmtInt(realTotal * ease);
          if (p === 1) land();
        } else if (!ui.number.classList.contains('is-landed')) {
          land();
        }
      }

      // Eval bar: honest taps push it, then it relaxes toward the middle.
      S.score *= Math.exp(-0.42 * dt);
      var target = Math.tanh(S.score);
      if (rm) S.bar = target;
      else {
        S.barV += (target - S.bar) * 70 * dt;
        S.barV *= Math.exp(-9 * dt);
        S.bar += S.barV * dt;
      }
      var gemPct = clamp(50 + S.bar * 47, 3, 97);
      ui.barGem.style.height = gemPct.toFixed(2) + '%';
      ui.barEval.style.bottom = gemPct.toFixed(2) + '%';
      var ev = S.score * 4;
      ui.barEval.textContent = (ev > 0.05 ? '+' : ev < -0.05 ? '−' : '') + Math.abs(ev).toFixed(1);

      // Reaction icons.
      for (var j = S.particles.length - 1; j >= 0; j--) {
        var q = S.particles[j];
        q.life += dt;
        if (q.life >= q.ttl) { S.particles.splice(j, 1); continue; }
        q.vy += ui.h * 0.42 * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
        var k = q.life / q.ttl;
        var pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.4 : 1;
        g.save();
        g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
        g.translate(q.x, q.y);
        g.rotate(q.rot);
        var sz = q.size * pop;
        g.drawImage(q.sprite, -sz / 2, -sz / 2, sz, sz);
        g.restore();
      }
    }

    /* ---------- the Shared Plug */

    ctx.events.on('stage:status', function (p) { if (p) setActive(!!p.active, p.connectedCount); });
    ctx.events.on('stage:telemetry-guess', addGuess);
    ctx.events.on('stage:reveal', function (p) { if (p && p.appId === APP_ID) reveal(); });
    ctx.events.on('stage:telemetry-react', react);
    ctx.cleanup(function () { gen++; phaseFns.length = 0; });

    if (devcrowd) mountDevCrowd(root, ctx, {
      phase: function () { return S.phase; },
      active: function () { return S.active; },
      onPhase: function (fn) { phaseFns.push(fn); return function () { var i = phaseFns.indexOf(fn); if (i >= 0) phaseFns.splice(i, 1); }; }
    });
  }

  /* ------------------------------------------------- ?devcrowd=1 simulator */

  var ADJ = ['frosty', 'sleepy', 'turbo', 'tiny', 'cosmic', 'jolly', 'sneaky', 'polar', 'glitter', 'midnight', 'crunchy', 'cozy'];
  var NOUN = ['elf', 'moose', 'yeti', 'reindeer', 'penguin', 'gingerbread', 'snowball', 'otter', 'comet', 'walrus', 'puffin', 'mitten'];
  var GRADES = ['9', '10', '11', '12', 'Staff'];

  function fakeUser(n) {
    var h = hash('dev' + n);
    return {
      userId: 'dev-' + n,
      username: ADJ[h % ADJ.length] + '_' + NOUN[(h >>> 8) % NOUN.length] + (h % 3 ? '' : String(h % 97)),
      avatar: { shape: SHAPES[(h >>> 4) % SHAPES.length] },
      grade: GRADES[(h >>> 12) % GRADES.length]
    };
  }
  function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); }
  function fakeGuess() {
    var g = Math.exp(Math.log(140e6) + gauss() * 1.35);
    g = clamp(g, 2e5, 5e10);
    if (Math.random() < 0.8) {
      var mag = Math.pow(10, Math.floor(Math.log10(g)) - 1);
      g = Math.round(g / mag) * mag;
    }
    return Math.round(g);
  }

  function loadOnce(id, make) {
    if (document.getElementById(id)) return;
    var el = make();
    el.id = id;
    document.head.appendChild(el);
  }

  function mountDevCrowd(root, ctx, host) {
    var next = 0;
    var phoneUser = { userId: 'dev-you', username: 'you', avatar: { shape: 'star' }, grade: '11' };
    var panel = document.createElement('aside');
    panel.className = 'stg-dev';
    panel.setAttribute('aria-label', 'Dev crowd simulator');
    panel.innerHTML =
      '<p class="stg-dev-title">devcrowd</p>' +
      '<div class="stg-dev-row">' +
        '<button type="button" data-act="stage">Stage on</button>' +
        '<button type="button" data-act="phone">Phone</button>' +
      '</div>' +
      '<div class="stg-dev-row">' +
        '<button type="button" data-act="g50">+50 guesses</button>' +
        '<button type="button" data-act="g300">+300 guesses</button>' +
      '</div>' +
      '<div class="stg-dev-row">' +
        '<button type="button" data-act="reveal">Reveal</button>' +
      '</div>' +
      '<div class="stg-dev-row">' +
        '<button type="button" data-act="gem">GEM ×120</button>' +
        '<button type="button" data-act="slop">SLOP ×120</button>' +
        '<button type="button" data-act="mix">Mixed ×300</button>' +
      '</div>';
    root.appendChild(panel);
    ctx.cleanup(function () { if (panel.parentNode) panel.parentNode.removeChild(panel); });

    var stageBtn = panel.querySelector('[data-act="stage"]');
    function syncStageBtn() { stageBtn.textContent = host.active() ? 'Stage off' : 'Stage on'; }
    host.onPhase(syncStageBtn);

    function burst(n, seconds, fire) {
      for (var i = 0; i < n; i++) {
        (function (k) { ctx.timeout(function () { fire(k); }, Math.random() * seconds * 1000); })(i);
      }
    }

    function guesses(n) {
      if (!host.active()) ctx.events.emit('stage:status', { active: true, connectedCount: next + n });
      burst(n, 3.2, function () {
        var u = fakeUser(next++);
        ctx.events.emit('stage:telemetry-guess', {
          userId: u.userId, username: u.username, avatar: u.avatar, grade: u.grade, guess: fakeGuess()
        });
      });
      ctx.events.emit('stage:status', { active: true, connectedCount: next + n });
    }

    function reactions(n, gemShare) {
      burst(n, 2.6, function (k) {
        var gem = Math.random() < gemShare;
        var set = gem ? GEM_ICONS : SLOP_ICONS;
        ctx.events.emit('stage:telemetry-react', {
          side: gem ? 'gem' : 'slop', icon: set[k % set.length], userId: 'dev-' + (k % Math.max(1, next))
        });
      });
    }

    ctx.on(panel, 'click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'stage') ctx.events.emit('stage:status', { active: !host.active(), connectedCount: next });
      else if (act === 'g50') guesses(50);
      else if (act === 'g300') guesses(300);
      else if (act === 'reveal') ctx.events.emit('stage:reveal', { appId: APP_ID });
      else if (act === 'gem') reactions(120, 1);
      else if (act === 'slop') reactions(120, 0);
      else if (act === 'mix') reactions(300, 0.55);
      else if (act === 'phone') togglePhone();
      syncStageBtn();
    });

    /* The phone screen preview: mounts remote.js in a phone frame. */
    var phone = null;
    function togglePhone() {
      if (phone) { phone.dispose(); phone = null; return; }
      loadOnce('stg-remote-css', function () {
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'apps/sprint-telemetry/remote.css'; return l;
      });
      var s = document.getElementById('stg-remote-js');
      if (s && window.__NOEL_REMOTES && window.__NOEL_REMOTES[APP_ID]) { openPhone(); return; }
      if (!s) {
        s = document.createElement('script');
        s.id = 'stg-remote-js';
        s.src = 'apps/sprint-telemetry/remote.js';
        document.head.appendChild(s);
      }
      ctx.on(s, 'load', function () { if (!phone) openPhone(); });
    }

    function openPhone() {
      var reg = window.__NOEL_REMOTES && window.__NOEL_REMOTES[APP_ID];
      if (!reg) return;
      var frame = document.createElement('div');
      frame.className = 'stg-phone';
      frame.innerHTML = '<div class="stg-phone-notch" aria-hidden="true"></div><div class="stg-phone-screen"></div>';
      root.appendChild(frame);
      var subs = [];
      var phaseFns = [];
      var offPhase = host.onPhase(function (p) { phaseFns.slice().forEach(function (fn) { fn(p); }); });
      var r = {
        appId: APP_ID,
        user: phoneUser,
        phase: host.phase(),
        reducedMotion: !!ctx.env.reducedMotion,
        onPhase: function (fn) { phaseFns.push(fn); },
        send: function (kind, payload) {
          payload = payload || {};
          if (kind === 'telemetry-guess') {
            ctx.events.emit('stage:telemetry-guess', {
              userId: phoneUser.userId, username: phoneUser.username, avatar: phoneUser.avatar,
              grade: phoneUser.grade, guess: Number(payload.guess) || 0
            });
          } else if (kind === 'telemetry-react') {
            ctx.events.emit('stage:telemetry-react', { side: payload.side, icon: payload.icon, userId: phoneUser.userId });
          }
        },
        on: function (t, ty, fn, o) { var off = ctx.on(t, ty, fn, o); subs.push(off); return off; },
        frame: function (fn) { var off = ctx.frame(fn); subs.push(off); return off; },
        timeout: function (fn, ms) { var off = ctx.timeout(fn, ms); subs.push(off); return off; },
        cleanup: function (fn) { subs.push(fn); }
      };
      reg.mount(frame.querySelector('.stg-phone-screen'), r);
      phone = {
        dispose: function () {
          offPhase();
          subs.splice(0).reverse().forEach(function (fn) { try { fn(); } catch (e) { /* already gone */ } });
          if (frame.parentNode) frame.parentNode.removeChild(frame);
        }
      };
    }
    ctx.cleanup(function () { if (phone) { phone.dispose(); phone = null; } });
  }

  window.__NOEL_ST_STAGE = { mount: mount };
})();
