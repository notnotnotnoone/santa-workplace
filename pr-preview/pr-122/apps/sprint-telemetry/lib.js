/*
 * apps/sprint-telemetry/lib.js
 * Small shared helpers for Workshop Telemetry: number formats, easing, hi-dpi canvases,
 * the floating tooltip, and a scoped sub-context so each exhibit cleans up after itself.
 * Classic script: registers onto window.__ST.lib.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOutExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }

  function int(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function fixed(n, d) { return (n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function usd(n, d) { d = d == null ? 2 : d; return '$' + fixed(n, d); }
  function compact(n, d) {
    var a = Math.abs(n || 0);
    if (a >= 1e9) return fixed(n / 1e9, d == null ? 2 : d) + 'B';
    if (a >= 1e6) return fixed(n / 1e6, d == null ? 1 : d) + 'M';
    if (a >= 1e3) return fixed(n / 1e3, d == null ? 1 : d) + 'K';
    return String(Math.round(n || 0));
  }
  function hours(h) {
    if (h < 1) return Math.round(h * 60) + ' min';
    return fixed(h, 1) + ' h';
  }
  function minutes(m) { return Math.round(m) + ' min'; }

  /* Times show in the presenting laptop's own clock. The formatters are built once and reused:
     axes ask for labels every frame, and building a formatter per call was the costliest thing on
     the page. hourOfDay is also remembered per instant. */
  var fmts = {};
  function fmt(key, opts) {
    if (!fmts[key]) { try { fmts[key] = new Intl.DateTimeFormat('en-US', opts); } catch (e) { fmts[key] = null; } }
    return fmts[key];
  }
  function timeLabel(ms, withDay) {
    var f = withDay ? fmt('td', { hour: 'numeric', minute: '2-digit', weekday: 'short' }) : fmt('t', { hour: 'numeric', minute: '2-digit' });
    return f ? f.format(new Date(ms)) : new Date(ms).toISOString().slice(11, 16);
  }
  function dayLabel(ms) {
    var f = fmt('d', { weekday: 'long', month: 'short', day: 'numeric' });
    return f ? f.format(new Date(ms)) : new Date(ms).toDateString();
  }
  var hodMemo = new Map();
  function hourOfDay(ms) {
    var v = hodMemo.get(ms);
    if (v !== undefined) return v;
    var f = fmt('h', { hour: 'numeric', hourCycle: 'h23' });
    v = f ? Number(f.format(new Date(ms))) : new Date(ms).getHours();
    if (isNaN(v)) v = new Date(ms).getHours();
    if (hodMemo.size > 4096) hodMemo.clear();
    hodMemo.set(ms, v);
    return v;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function html(parent, markup) { parent.innerHTML = markup; return parent; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* A hi-dpi canvas that keeps its backing store in sync with its CSS box. */
  function canvasFit(canvas, maxDpr) {
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr || 2);
    var r = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    var g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g: g, w: w, h: h, dpr: dpr };
  }

  /* Canvas text follows the same rule as the CSS small type (--st-t11…15): laptop size up to ~1440
     wide, then up to 20% larger on a projector. app.js keeps ST.typeScale current on resize. */
  function px(n) { return Math.round(n * (ST.typeScale || 1) * 2) / 2; }
  /* Font families for canvas text, read from the stylesheet once (not on every frame). */
  var fontCache = {};
  function font(ctx, name, fallback) {
    if (!fontCache[name]) fontCache[name] = (ctx.token(name) || '').trim() || fallback;
    return fontCache[name];
  }

  /* Read a palette token (custom property on the app root) once, as a colour string. */
  function tokens(ctx, names) {
    var out = {};
    names.forEach(function (n) { out[n] = (ctx.token('--' + n) || '').trim(); });
    return out;
  }

  /* Parse '#rrggbb' or 'rgb(...)' into [r,g,b]. */
  function rgb(c) {
    c = String(c || '').trim();
    if (c[0] === '#') {
      if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      var n = parseInt(c.slice(1, 7), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    var m = c.match(/[\d.]+/g);
    return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [255, 255, 255];
  }
  function rgba(c, a) { var v = rgb(c); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a + ')'; }
  function mix(c1, c2, t) {
    var a = rgb(c1), b = rgb(c2);
    return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' + Math.round(lerp(a[1], b[1], t)) + ',' + Math.round(lerp(a[2], b[2], t)) + ')';
  }

  /* A child context: everything it registers is released together by dispose(). */
  function subCtx(parent) {
    var offs = [];
    var api = {
      env: parent.env,
      token: parent.token,
      audio: parent.audio,
      on: function (t, ty, fn, o) { var off = parent.on(t, ty, fn, o); offs.push(off); return off; },
      frame: function (fn) { var off = parent.frame(fn); offs.push(off); return off; },
      timeout: function (fn, ms) { var off = parent.timeout(fn, ms); offs.push(off); return off; },
      interval: function (fn, ms) { var off = parent.interval(fn, ms); offs.push(off); return off; },
      cleanup: function (fn) { offs.push(fn); }
    };
    return {
      ctx: api,
      dispose: function () {
        offs.splice(0).reverse().forEach(function (f) { try { if (typeof f === 'function') f(); } catch (e) { /* already gone */ } });
      }
    };
  }

  /* One floating tooltip for the whole app. */
  function makeTooltip(root, host) {
    var tip = el('div', 'st-tip');
    tip.setAttribute('role', 'status');
    host.appendChild(tip);
    var shown = false;
    return {
      show: function (clientX, clientY, markup) {
        tip.innerHTML = markup;
        var rr = root.getBoundingClientRect();
        var x = clientX - rr.left, y = clientY - rr.top;
        tip.classList.add('is-on');
        shown = true;
        var tw = tip.offsetWidth, th = tip.offsetHeight;
        var px = x + 18, py = y + 18;
        if (px + tw > rr.width - 12) px = x - tw - 18;
        if (py + th > rr.height - 12) py = y - th - 18;
        tip.style.transform = 'translate(' + Math.max(8, px) + 'px,' + Math.max(8, py) + 'px)';
      },
      hide: function () { if (shown) { tip.classList.remove('is-on'); shown = false; } }
    };
  }

  /* Deterministic pseudo-random numbers so every reload draws the same piles and walls. */
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }

  /* Count a number up once it is first seen. */
  function countUp(ctx, node, target, fmt, dur) {
    if (ctx.env.reducedMotion) { node.textContent = fmt(target); return function () {}; }
    var t = 0;
    var off = ctx.frame(function (dt) {
      t += Math.min(dt, 0.25); /* real time, so a slow laptop still lands on the true number on schedule */
      var p = clamp(t / (dur || 1.4), 0, 1);
      node.textContent = fmt(target * easeOutExpo(p));
      if (p >= 1) off();
    });
    return off;
  }

  /* Small click tick through the shared mixer, only after the visitor turns sound on. */
  function tick(ctx, enabled, pitch) {
    if (!enabled) return;
    try {
      var a = ctx.audio, ac = a.context, now = ac.currentTime;
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(pitch || 880, now);
      o.frequency.exponentialRampToValueAtTime((pitch || 880) * 0.5, now + 0.06);
      g.gain.setValueAtTime(0.04, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      o.connect(g); g.connect(a.output);
      o.start(now); o.stop(now + 0.09);
    } catch (e) { /* no audio here */ }
  }

  ST.lib = {
    clamp: clamp, lerp: lerp, easeOutCubic: easeOutCubic, easeInOutCubic: easeInOutCubic, easeOutExpo: easeOutExpo,
    int: int, fixed: fixed, usd: usd, compact: compact, hours: hours, minutes: minutes,
    timeLabel: timeLabel, dayLabel: dayLabel, hourOfDay: hourOfDay,
    el: el, html: html, esc: esc, canvasFit: canvasFit, px: px, font: font, tokens: tokens, rgb: rgb, rgba: rgba, mix: mix,
    subCtx: subCtx, makeTooltip: makeTooltip, rng: rng, countUp: countUp, tick: tick
  };
})();
