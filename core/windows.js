/*
 * core/windows.js: the window manager. Architect-owned.
 * Desktop: drag by the title bar, focus on click, maximize (button or double-click), resize from the
 * corner, Escape closes the focused window, windows zoom out of / back into their dock icon.
 * Phone: every window is a full-screen sheet.
 */
(function () {
  'use strict';

  var layer = null;
  var z = 10;
  var cascade = 0;
  var windows = {}; // id -> api
  var phoneQuery = window.matchMedia('(max-width: 760px)');
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function topInset() {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 0;
  }

  function init(el) {
    layer = el;
    window.addEventListener('resize', function () {
      Object.keys(windows).forEach(function (id) { windows[id].clamp(); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      var focused = layer.querySelector('.win.is-focused');
      if (focused && focused.contains(document.activeElement)) windows[focused.dataset.app].close();
    });
  }

  function topWindow() {
    var top = null;
    Object.keys(windows).forEach(function (id) {
      var w = windows[id];
      if (!top || +w.el.style.zIndex > +top.el.style.zIndex) top = w;
    });
    return top;
  }

  /* Animate between a window and a source rect (the dock icon). */
  function zoom(el, origin, reverse) {
    if (reduceQuery.matches || !el.animate) return null;
    if (!origin) {
      var still = { opacity: 1, transform: 'none' };
      var away = { opacity: 0, transform: 'translateY(10px) scale(0.98)' };
      return el.animate(reverse ? [still, away] : [away, still], { duration: reverse ? 180 : 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
    var r = el.getBoundingClientRect();
    var dx = origin.left + origin.width / 2 - (r.left + r.width / 2);
    var dy = origin.top + origin.height / 2 - (r.top + r.height / 2);
    var s = Math.max(0.08, origin.width / r.width);
    var from = { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')', opacity: 0 };
    var to = { transform: 'none', opacity: 1 };
    return el.animate(reverse ? [to, from] : [from, to], {
      duration: reverse ? 260 : 420,
      easing: reverse ? 'cubic-bezier(0.4, 0, 1, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)'
    });
  }

  function create(opts) {
    var phone = phoneQuery.matches;
    var el = document.createElement('section');
    el.className = 'win' + (phone ? ' is-sheet' : '');
    el.dataset.app = opts.id;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-labelledby', 'win-title-' + opts.id);
    el.tabIndex = -1;
    el.innerHTML =
      '<header class="win__bar">' +
        '<h2 class="win__title" id="win-title-' + opts.id + '"></h2>' +
        '<button class="win__btn win__btn--max" type="button" data-action="max">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5"/></svg>' +
        '</button>' +
        '<button class="win__btn win__btn--close" type="button" data-action="close">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
        '</button>' +
      '</header>' +
      '<div class="win__body"></div>';

    var bar = el.querySelector('.win__bar');
    var title = el.querySelector('.win__title');
    var body = el.querySelector('.win__body');
    var closeBtn = el.querySelector('[data-action="close"]');
    var maxBtn = el.querySelector('[data-action="max"]');
    var origin = opts.origin || null;

    var w = 0;
    if (!phone) {
      var vw = window.innerWidth;
      var vh = window.innerHeight - topInset();
      w = Math.min(opts.width, vw - 32);
      var h = Math.min(opts.height, vh - 120);
      el.style.width = w + 'px';
      el.style.height = h + 'px';
      var offset = (cascade++ % 6) * 28;
      setPos((vw - w) / 2 + offset - 60, topInset() + (vh - h) / 2 + offset - 70);
    }

    function setPos(x, y) {
      var rectW = el.offsetWidth || w;
      var maxX = window.innerWidth - 96;
      var maxY = window.innerHeight - 48;
      el.style.left = Math.round(Math.max(96 - rectW, Math.min(x, maxX))) + 'px';
      el.style.top = Math.round(Math.max(topInset(), Math.min(y, maxY))) + 'px';
    }

    function setTitle(t) {
      title.textContent = t;
      closeBtn.setAttribute('aria-label', 'Close ' + t);
      maxBtn.setAttribute('aria-label', 'Maximize ' + t);
    }

    function focus() {
      if (!el.classList.contains('is-focused')) {
        layer.querySelectorAll('.win.is-focused').forEach(function (n) { n.classList.remove('is-focused'); });
        el.classList.add('is-focused');
      }
      if (+el.style.zIndex !== z) el.style.zIndex = ++z;
      if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    }

    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      delete windows[opts.id];
      opts.onClose(); // tear the app down immediately; the animation is only visual
      el.style.pointerEvents = 'none';
      var anim = zoom(el, origin, true);
      if (anim) anim.onfinish = function () { el.remove(); };
      else el.remove();
      var next = topWindow();
      if (next) next.focus();
    }

    var restore = null;
    function toggleMax() {
      if (phone) return;
      if (restore !== null) {
        el.classList.remove('is-max');
        el.style.cssText = restore;
        restore = null;
        maxBtn.setAttribute('aria-pressed', 'false');
      } else {
        restore = el.style.cssText;
        el.classList.add('is-max');
        maxBtn.setAttribute('aria-pressed', 'true');
      }
    }

    el.addEventListener('pointerdown', focus, true);
    closeBtn.addEventListener('click', close);
    maxBtn.addEventListener('click', toggleMax);
    bar.addEventListener('dblclick', function (e) { if (!e.target.closest('button')) toggleMax(); });

    bar.addEventListener('pointerdown', function (e) {
      if (phone || e.button !== 0 || e.target.closest('button') || restore !== null) return;
      var startX = e.clientX;
      var startY = e.clientY;
      var originX = el.offsetLeft;
      var originY = el.offsetTop;
      bar.setPointerCapture(e.pointerId);
      el.classList.add('is-dragging');
      function move(ev) { setPos(originX + ev.clientX - startX, originY + ev.clientY - startY); }
      function end() {
        el.classList.remove('is-dragging');
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', end);
        bar.removeEventListener('pointercancel', end);
      }
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', end);
      bar.addEventListener('pointercancel', end);
    });

    setTitle(opts.title);
    layer.appendChild(el);
    zoom(el, origin, false);

    var api = {
      el: el,
      body: body,
      setTitle: setTitle,
      focus: focus,
      close: close,
      clamp: function () { if (!phone && restore === null) setPos(el.offsetLeft, el.offsetTop); }
    };
    windows[opts.id] = api;
    focus();
    return api;
  }

  NOEL.windows = {
    init: init,
    create: create,
    isPhone: function () { return phoneQuery.matches; }
  };
})();
