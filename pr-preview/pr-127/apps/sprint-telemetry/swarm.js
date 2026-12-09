/*
 * apps/sprint-telemetry/swarm.js
 * The swarm: a crew of named multiplayer cursors draws the real Telemetry page as it scrolls into view.
 *
 * Nothing is copied or screenshotted. Each piece of the page (a panel, a line of text, a canvas, the live
 * website frame) starts clipped away, and a cursor drags it back into existence: crosshair boxes for panels
 * and pictures, an I-beam typing out text line by line. Everything a cursor has drawn is the real thing, so
 * hovers, the books, the live website and every button work the moment they appear, and the page scrolls
 * normally the whole time. Exhibits further down are drawn when the visitor scrolls to them; anything they
 * scroll past unfinished is simply shown.
 *
 * The look follows Joel Califa's Swarm (https://califa.github.io/swarm-site/), via the Swarm Rebuild extension.
 * Credit kept on purpose; check with him before a public release.
 *
 * Classic script: registers window.__ST.swarm(opts) -> { replay(), skip(), busy() }.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  var NAMES = ['Ada', 'Linus', 'Grace', 'Alan', 'Margaret', 'Ken', 'Barbara', 'Dennis', 'Radia', 'Guido', 'Frances',
    'Bjarne', 'Hedy', 'Tim', 'Katherine', 'Edsger', 'Joan', 'Donald', 'Sophie', 'Niklaus', 'Anita', 'Brian'];
  var SHAPES = {
    arrow: { hot: [5, 3.5], svg: '<path class="st-sw-fill" d="M4.6 3.9C4.2 3.1 4.9 2.4 5.7 2.8L20.6 9.4C21.5 9.8 21.4 11.1 20.4 11.3L13.9 12.9C13.4 13 13 13.4 12.9 13.9L11.3 20.4C11.1 21.4 9.8 21.5 9.4 20.6Z"/>' },
    cross: { hot: [12, 12], svg: '<path class="st-sw-line" d="M12 3v18M3 12h18"/><path class="st-sw-ink" d="M12 3v18M3 12h18"/>' },
    ibeam: { hot: [12, 12], svg: '<path class="st-sw-line" d="M9 4h6M9 20h6M12 4v16"/><path class="st-sw-ink" d="M9 4h6M9 20h6M12 4v16"/>' }
  };
  var REPLACED = { CANVAS: 1, IMG: 1, SVG: 1, IFRAME: 1, VIDEO: 1, PICTURE: 1, INPUT: 1, SELECT: 1, TEXTAREA: 1, BUTTON: 1 };
  var SKIP = { SCRIPT: 1, STYLE: 1, TEMPLATE: 1, BR: 1, WBR: 1, LINK: 1, META: 1 };
  var CAPS = [40, 16, 6];        // a subtree bigger than this is drawn as one box
  var MAX_LAYERS = 140;          // per page block, after the caps above
  var HIDE = 'inset(0 100% 100% 0)';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var k = 1.4; return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2); }
  function alpha(c) {
    if (!c || c === 'transparent') return 0;
    var m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return 1;
    var p = m[1].split(/[\s,/]+/).filter(Boolean);
    return p.length >= 4 ? parseFloat(p[3]) : 1;
  }
  function hasOwnText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    return false;
  }
  function visual(cs) {
    if (alpha(cs.backgroundColor) > 0.02 || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none') return true;
    var sides = ['Top', 'Right', 'Bottom', 'Left'];
    for (var i = 0; i < 4; i++) {
      if (parseFloat(cs['border' + sides[i] + 'Width']) > 0 && cs['border' + sides[i] + 'Style'] !== 'none' && alpha(cs['border' + sides[i] + 'Color']) > 0.02) return true;
    }
    return false;
  }

  ST.swarm = function (o) {
    var ctx = o.ctx, scroller = o.scroller, page = o.page, L = ST.lib;
    var overlay = document.createElement('div');
    overlay.className = 'st-sw';
    overlay.setAttribute('aria-hidden', 'true');
    page.appendChild(overlay);
    ctx.cleanup(function () { overlay.remove(); });

    var colors = [];
    for (var ci = 1; ci <= 8; ci++) colors.push(ctx.token('--st-sw-' + ci));
    var crewSize = clamp(Math.round(scroller.clientWidth / 170), 6, 10);

    var active = o.start !== false && !ctx.env.reducedMotion && !ctx.env.phone;
    var groups = Array.prototype.filter.call(page.children, function (el) { return el !== overlay && !el.hasAttribute('data-sw-skip'); }).map(function (el) {
      return { el: el, state: 'idle', layers: [] };
    });
    var pending = [];   // every not-yet-drawn layer of a prepared block, top to bottom
    var fades = [];     // finished selection boxes fading out
    var lastTick = 0;
    var view = { top: 0, bottom: 0, left: 0, width: 0 };
    var pr = null;      // the page's client rect this frame
    var measureAt = 0;
    var t = 0;

    /* ---------- Layers: which pieces of a block get drawn, parents before children ---------- */
    function collect(root, cap) {
      var out = [];
      (function walk(el, parent, depth) {
        var kids = el.children;
        for (var i = 0; i < kids.length; i++) {
          var c = kids[i];
          var tag = c.tagName.toUpperCase();
          if (SKIP[tag] || c === overlay || c.hasAttribute('data-sw-skip')) continue;
          var cs = getComputedStyle(c);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          if (cs.display === 'contents') { walk(c, parent, depth); continue; }
          var r = c.getBoundingClientRect();
          if (r.width < 3 || r.height < 3) { if (c.children.length) walk(c, parent, depth + 1); continue; }
          var kind = null, descend = true;
          if (REPLACED[tag]) { kind = 'box'; descend = false; }
          else if (hasOwnText(c)) { kind = 'text'; descend = false; }
          else if (c.getElementsByTagName('*').length > cap) { kind = 'box'; descend = false; }
          else if (visual(cs)) kind = 'box';
          var me = parent;
          if (kind) {
            me = { el: c, kind: kind, parent: parent, depth: depth, state: 0, x: 0, y: 0, w: 0, h: 0, prev: null };
            out.push(me);
          }
          if (descend) walk(c, me, depth + 1);
        }
      })(root, null, 0);
      return out;
    }

    function hide(layer) {
      var s = layer.el.style;
      layer.prev = [s.getPropertyValue('clip-path'), s.getPropertyPriority('clip-path'), s.getPropertyValue('pointer-events'), s.getPropertyPriority('pointer-events')];
      s.setProperty('clip-path', HIDE, 'important');
      s.setProperty('pointer-events', 'none', 'important');
    }
    function show(layer) {
      if (layer.state === 2) return;
      layer.state = 2;
      var s = layer.el.style, p = layer.prev || ['', '', '', ''];
      if (p[0]) s.setProperty('clip-path', p[0], p[1]); else s.removeProperty('clip-path');
      if (p[2]) s.setProperty('pointer-events', p[2], p[3]); else s.removeProperty('pointer-events');
    }

    function prepare(g) {
      if (g.state !== 'idle') return;
      var layers = [];
      for (var i = 0; i < CAPS.length; i++) {
        layers = collect(g.el, CAPS[i]);
        if (layers.length <= MAX_LAYERS) break;
      }
      if (layers.length > MAX_LAYERS) layers.length = MAX_LAYERS;
      g.layers = layers;
      g.state = layers.length ? 'building' : 'done';
      var top = page.getBoundingClientRect();
      layers.forEach(function (l) { l.group = g; place(l, top); hide(l); });
      pending = pending.concat(layers).sort(order);
    }
    function order(a, b) { return (Math.round(a.y / 24) - Math.round(b.y / 24)) || (a.depth - b.depth) || (a.x - b.x); }
    function place(l, top) {
      var r = l.el.getBoundingClientRect();
      l.x = r.left - top.left; l.y = r.top - top.top; l.w = r.width; l.h = r.height;
    }

    function nearView(el) {
      var r = el.getBoundingClientRect(), s = scroller.getBoundingClientRect();
      return r.bottom > s.top - s.height && r.top < s.bottom + s.height;
    }

    var io = new IntersectionObserver(function (entries) {
      if (!active) return;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var g = groups.filter(function (x) { return x.el === en.target; })[0];
        if (g) prepare(g);
      });
    }, { root: scroller, rootMargin: '100% 0px 100% 0px', threshold: 0 });
    groups.forEach(function (g) { io.observe(g.el); });
    ctx.cleanup(function () { io.disconnect(); });

    /* ---------- The crew ---------- */
    var names = NAMES.slice().sort(function () { return Math.random() - 0.5; });
    var crew = [];
    for (var k = 0; k < crewSize; k++) crew.push(makeCursor(names[k % names.length], colors[k % colors.length]));

    function makeCursor(name, color) {
      var el = document.createElement('div');
      el.className = 'st-sw-cur';
      el.style.setProperty('--c', color);
      el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"></svg><span class="st-sw-name"></span>';
      el.lastChild.textContent = name;
      overlay.appendChild(el);
      var c = { el: el, svg: el.firstChild, color: color, x: 0, y: 0, px: 0, py: 0, vx: 0, lean: 0, press: 0, shape: '', state: 'off', task: null, mv: null, rest: 0, keys: 0, fresh: false };
      setShape(c, 'arrow');
      return c;
    }
    function setShape(c, s) {
      if (c.shape === s) return;
      c.shape = s;
      c.svg.innerHTML = SHAPES[s].svg;
    }
    function moveTo(c, x, y, speed, then) {
      var d = Math.hypot(x - c.x, y - c.y);
      var bend = clamp(d * 0.18, 0, 70) * (Math.random() < 0.5 ? -1 : 1);
      var nx = -(y - c.y) / (d || 1), ny = (x - c.x) / (d || 1);
      c.mv = { x0: c.x, y0: c.y, x1: x, y1: y, cx: (c.x + x) / 2 + nx * bend, cy: (c.y + y) / 2 + ny * bend,
        t: 0, dur: clamp(0.2 + d / 1500, 0.24, 0.75) / speed, then: then, back: c.fresh };
      c.fresh = false;
      c.state = 'move';
    }
    /* the little ring a click leaves behind */
    function ping(c, x, y) {
      var r = document.createElement('div');
      r.className = 'st-sw-ping';
      r.style.setProperty('--c', c.color);
      r.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      overlay.appendChild(r);
      fades.push({ el: r, at: t + 0.6 });
    }
    function sound(pitch, gap) {
      if (!o.sound() || t - lastTick < (gap || 0.045)) return;
      lastTick = t;
      L.tick(ctx, true, pitch);
    }

    /* ---------- Drawing one layer ---------- */
    function textLines(el, r) {
      var range = document.createRange();
      range.selectNodeContents(el);
      var rects = Array.prototype.slice.call(range.getClientRects()).filter(function (q) { return q.width > 0.5 && q.height > 0.5; });
      range.detach && range.detach();
      rects.sort(function (a, b) { return a.top - b.top || a.left - b.left; });
      var lines = [];
      rects.forEach(function (q) {
        var last = lines[lines.length - 1];
        if (last && q.top < last.top + Math.min(last.bottom - last.top, q.height) * 0.5) {
          last.left = Math.min(last.left, q.left); last.right = Math.max(last.right, q.right);
          last.top = Math.min(last.top, q.top); last.bottom = Math.max(last.bottom, q.bottom);
        } else lines.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom });
      });
      return lines.map(function (q) { return { left: q.left - r.left, right: q.right - r.left, top: q.top - r.top, bottom: q.bottom - r.top }; });
    }

    function begin(c, l, speed) {
      l.state = 1;
      c.task = { l: l, p: 0, speed: speed, sel: null, chars: Math.max(1, (l.el.textContent || '').trim().length) };
      var r = l.el.getBoundingClientRect();
      var sx = r.left - pr.left, sy = r.top - pr.top;
      if (l.kind === 'text') {
        var lines = textLines(l.el, r);
        if (!lines.length) l.kind = 'box';
        else { sx += lines[0].left; sy += (lines[0].top + lines[0].bottom) / 2; }
      }
      setShape(c, l.kind === 'text' ? 'ibeam' : 'cross');
      moveTo(c, sx, sy, speed, function () {
        c.press = 1;
        ping(c, c.x, c.y);
        if (l.kind === 'box') {
          var sel = document.createElement('div');
          sel.className = 'st-sw-sel';
          sel.style.setProperty('--c', c.color);
          sel.innerHTML = '<span class="st-sw-dim"></span><i class="st-sw-h st-sw-h--tl"></i><i class="st-sw-h st-sw-h--tr"></i><i class="st-sw-h st-sw-h--bl"></i><i class="st-sw-h st-sw-h--br"></i>';
          overlay.appendChild(sel);
          c.task.sel = sel;
        } else {
          var caret = document.createElement('div');
          caret.className = 'st-sw-caret';
          caret.style.setProperty('--c', c.color);
          overlay.appendChild(caret);
          c.task.caret = caret;
        }
        c.task.dur = l.kind === 'text'
          ? clamp(c.task.chars / 55, 0.3, 1.6) / speed
          : clamp(0.22 + Math.sqrt(l.w * l.h) / 1300, 0.28, 0.85) / speed;
        c.state = 'work';
      });
    }

    function finish(c) {
      var task = c.task;
      if (!task) return;
      show(task.l);
      if (task.sel) { task.sel.classList.add('is-done'); fades.push({ el: task.sel, at: t + 0.8 }); }
      if (task.caret) { task.caret.classList.add('is-done'); fades.push({ el: task.caret, at: t + 0.7 }); }
      c.task = null;
      c.state = 'idle';
      c.rest = 0.05 + Math.random() * 0.12;
      setShape(c, 'arrow');
      if (task.l.kind === 'box') sound(520 + Math.random() * 320, 0.06);
    }

    function work(c, dt) {
      var task = c.task, l = task.l;
      if (!l.el.isConnected) { finish(c); return; }
      task.p = Math.min(1, task.p + dt / task.dur);
      var r = l.el.getBoundingClientRect();
      var x = r.left - pr.left, y = r.top - pr.top, W = r.width, H = r.height;
      if (l.kind === 'box') {
        var e = easeOut(task.p), w = W * e, h = H * e;
        l.el.style.setProperty('clip-path', 'inset(0px ' + (W - w).toFixed(1) + 'px ' + (H - h).toFixed(1) + 'px 0px)', 'important');
        var s = task.sel.style;
        s.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        s.width = w.toFixed(1) + 'px'; s.height = h.toFixed(1) + 'px';
        task.sel.firstChild.textContent = Math.round(w) + ' × ' + Math.round(h);
        c.x = x + w; c.y = y + h;
      } else {
        var lines = textLines(l.el, r);
        if (!lines.length) { finish(c); return; }
        var total = 0;
        lines.forEach(function (q) { total += q.right - q.left; });
        var left = total * task.p, i = 0;
        while (i < lines.length - 1 && left > lines[i].right - lines[i].left) { left -= lines[i].right - lines[i].left; i++; }
        var q = lines[i], cx = Math.min(q.right, q.left + left);
        var poly = 'polygon(0px 0px,' + W + 'px 0px,' + W + 'px ' + q.top + 'px,' + cx + 'px ' + q.top + 'px,' + cx + 'px ' + q.bottom + 'px,0px ' + q.bottom + 'px)';
        l.el.style.setProperty('clip-path', poly, 'important');
        c.x = x + cx; c.y = y + (q.top + q.bottom) / 2;
        if (task.caret) {
          var cs2 = task.caret.style;
          cs2.transform = 'translate(' + (x + cx).toFixed(1) + 'px,' + (y + q.top).toFixed(1) + 'px)';
          cs2.height = (q.bottom - q.top).toFixed(1) + 'px';
        }
        var typed = Math.floor(task.p * task.chars);
        if (typed - c.keys >= 3) { c.keys = typed; sound(1500 + Math.random() * 500); }
      }
      if (task.p >= 1) { c.keys = 0; finish(c); }
    }

    /* ---------- The loop ---------- */
    function available(c) {
      var best = null, bestD = Infinity, seen = 0;
      for (var i = 0; i < pending.length && seen < 6; i++) {
        var l = pending[i];
        if (l.state !== 0) continue;
        if (l.parent && l.parent.state !== 2) continue;
        if (l.y > view.bottom - 24 || l.y + l.h < view.top) continue;
        seen++;
        var d = Math.hypot(l.x - c.x, l.y - c.y);
        if (d < bestD) { bestD = d; best = l; }
      }
      return best;
    }

    function enter(c) {
      var leftSide = Math.random() < 0.5;
      c.x = leftSide ? view.left - 40 : view.left + view.width + 40;
      c.y = view.top + 60 + Math.random() * Math.max(0, view.bottom - view.top - 120);
      c.px = c.x; c.py = c.y; c.vx = 0; c.lean = 0;
      c.state = 'idle';
      c.fresh = true;
      c.el.classList.add('is-on');
    }

    ctx.frame(function (dt) {
      t += dt;
      for (var f = fades.length - 1; f >= 0; f--) if (t >= fades[f].at) { fades[f].el.remove(); fades.splice(f, 1); }
      if (!pending.length && crew.every(function (c) { return c.state === 'off'; })) return;

      pr = page.getBoundingClientRect();
      var sr = scroller.getBoundingClientRect();
      view.top = sr.top - pr.top; view.bottom = view.top + sr.height;
      view.left = sr.left - pr.left; view.width = sr.width;

      /* layouts settle (fonts, exhibits filling in): re-measure waiting pieces now and then */
      if (t - measureAt > 0.6) {
        measureAt = t;
        pending.forEach(function (l) { if (l.state === 0) place(l, pr); });
        pending.sort(order);
      }

      /* scrolled past without being drawn: just show it; tidy finished pieces out of the queue */
      var waiting = 0;
      for (var i = pending.length - 1; i >= 0; i--) {
        var l = pending[i];
        if (l.state === 0 && (!l.el.isConnected || l.y + l.h < view.top - 40)) show(l);
        if (l.state === 2) { pending.splice(i, 1); continue; }
        if (l.state === 0 && l.y < view.bottom && l.y + l.h > view.top) waiting++;
      }
      groups.forEach(function (g) {
        if (g.state === 'building' && g.layers.every(function (x) { return x.state === 2; })) g.state = 'done';
      });

      var speed = clamp(1 + waiting / (crewSize * 2.5), 1, 3.4);
      var busyNow = false;

      crew.forEach(function (c) {
        if (c.state === 'work') {
          var b = c.task.l.el.getBoundingClientRect();
          if (b.bottom < sr.top - 40 || b.top > sr.bottom + 40) { finish(c); }
          else { work(c, dt); busyNow = true; }
        } else if (c.state === 'move') {
          var m = c.mv;
          m.t = Math.min(1, m.t + dt / m.dur);
          var e = m.back ? easeOutBack(m.t) : easeInOut(m.t), u = 1 - e;
          c.x = u * u * m.x0 + 2 * u * e * m.cx + e * e * m.x1;
          c.y = u * u * m.y0 + 2 * u * e * m.cy + e * e * m.y1;
          if (m.t >= 1) { c.mv = null; c.state = 'idle'; if (m.then) m.then(); }
          busyNow = busyNow || !!c.task;
        } else if (c.state === 'idle' || c.state === 'off') {
          if (c.rest > 0) { c.rest -= dt; }
          else if (active) {
            var next = available(c);
            if (next) {
              if (c.state === 'off') enter(c);
              c.idle = 0;
              begin(c, next, speed);
              busyNow = true;
            }
          }
          /* nothing for this cursor to draw: it fades away where it is instead of loitering */
          if (c.state === 'idle' && !c.task) {
            c.idle = (c.idle || 0) + dt;
            if (c.idle > 0.18) { c.idle = 0; c.state = 'off'; c.el.classList.remove('is-on'); }
          }
        } else if (c.state === 'leave' && !c.mv) {
          c.state = 'off';
          c.el.classList.remove('is-on');
        }
        if (c.state !== 'off') {
          var hot = SHAPES[c.shape].hot;
          c.el.style.transform = 'translate(' + (c.x - hot[0]).toFixed(1) + 'px,' + (c.y - hot[1]).toFixed(1) + 'px)';
          /* lean into the motion like a real hand on a mouse, and dip on each click */
          if (dt > 0) c.vx += ((c.x - c.px) / dt - c.vx) * Math.min(1, dt * 10);
          c.px = c.x; c.py = c.y;
          var lean = c.shape === 'arrow' ? clamp(c.vx * 0.012, -16, 16) : 0;
          c.lean += (lean - c.lean) * Math.min(1, dt * 12);
          c.press = Math.max(0, c.press - dt * 6);
          var sc = 1 - 0.16 * Math.sin(Math.PI * Math.min(1, 1 - c.press));
          c.svg.style.transformOrigin = hot[0] + 'px ' + hot[1] + 'px';
          c.svg.style.transform = 'rotate(' + c.lean.toFixed(2) + 'deg) scale(' + (c.press > 0 ? sc : 1).toFixed(3) + ')';
        }
      });

      crew.forEach(function (c) { if (c.state === 'leave') { c.state = 'off'; c.el.classList.remove('is-on'); } });
    });

    /* ---------- Controls ---------- */
    function skip() {
      active = false;
      pending.forEach(show);
      pending = [];
      groups.forEach(function (g) { if (g.state !== 'idle') g.state = 'done'; g.layers.forEach(show); });
      crew.forEach(function (c) {
        if (c.task) { if (c.task.sel) c.task.sel.remove(); if (c.task.caret) c.task.caret.remove(); c.task = null; }
        c.mv = null; c.state = 'off'; c.el.classList.remove('is-on');
      });
    }
    function replay() {
      skip();
      active = true;
      groups.forEach(function (g) { g.state = 'idle'; g.layers = []; });
      groups.forEach(function (g) { if (nearView(g.el)) prepare(g); });
    }
    function busy() {
      return active && (pending.some(function (l) { return l.state !== 2 && l.y < view.bottom && l.y + l.h > view.top; }) ||
        crew.some(function (c) { return !!c.task; }));
    }

    ctx.cleanup(function () { pending.forEach(show); groups.forEach(function (g) { g.layers.forEach(show); }); });

    if (active) groups.forEach(function (g) { if (nearView(g.el)) prepare(g); });
    return { replay: replay, skip: skip, busy: busy };
  };
})();
