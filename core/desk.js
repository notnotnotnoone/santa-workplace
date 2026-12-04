/*
 * core/desk.js: Santa's desk (first-pass chrome). Architect-owned.
 * Sky, hero wordmark, top bar, the dock, the search palette (Ctrl/Cmd+K), snowfall,
 * shooting stars and click sparks, toasts, the phone notice, and #app deep links.
 * This file is where the desk's look evolves; apps never depend on its internals.
 */
(function () {
  'use strict';

  var WEATHER = [
    { id: 'clear', label: 'Clear' },
    { id: 'snow', label: 'Snow' },
    { id: 'blizzard', label: 'Blizzard' }
  ];
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  function mount(desk) {
    desk.innerHTML =
      '<canvas class="desk__sky" aria-hidden="true"></canvas>' +
      '<canvas class="desk__fx" aria-hidden="true"></canvas>' +
      '<div class="desk__hero" aria-hidden="true">' +
        '<p class="desk__kicker">North Pole &middot; 90&deg;N</p>' +
        '<p class="desk__wordmark">Santa&rsquo;s Workplace</p>' +
        '<p class="desk__hint">' + (window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click') + ' the sky</p>' +
      '</div>' +
      '<header class="topbar">' +
        '<p class="topbar__brand">Santa&rsquo;s Workplace</p>' +
        '<button class="topbar__search" type="button" aria-haspopup="dialog">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>' +
          '<span class="topbar__search-label">Search apps</span>' +
          '<kbd>' + (isMac ? '&#8984;K' : 'Ctrl K') + '</kbd>' +
        '</button>' +
        '<div class="topbar__weather" role="group" aria-label="Weather"></div>' +
        '<time class="topbar__clock"></time>' +
      '</header>' +
      '<div class="win-layer"></div>' +
      '<nav class="dock" aria-label="Apps"><div class="dock__shelf"></div></nav>' +
      '<div class="toasts" role="status" aria-live="polite"></div>';

    NOEL.windows.init(desk.querySelector('.win-layer'));
    NOEL.aurora.mount(desk.querySelector('.desk__sky'));
    mountWeather(desk.querySelector('.topbar__weather'));
    mountClock(desk.querySelector('.topbar__clock'));
    mountFx(desk, desk.querySelector('.desk__fx'));
    mountToasts(desk.querySelector('.toasts'));
    mountDock(desk.querySelector('.dock'));
    mountPalette(desk, desk.querySelector('.topbar__search'));
    mountPhoneNotice(desk);
  }

  /* ------------------------------------------------------------------ dock */

  function mountDock(dock) {
    var shelf = dock.querySelector('.dock__shelf');

    function render() {
      shelf.innerHTML = '';
      var slots = NOEL.slots();
      dock.classList.toggle('is-empty', slots.length === 0);
      if (!slots.length) {
        shelf.innerHTML = '<p class="dock__empty"><span class="dock__pulse"></span>The elves are building the first apps</p>';
        return;
      }
      slots.forEach(function (slot, i) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dock__item';
        btn.dataset.app = slot.id;
        btn.dataset.status = slot.status;
        btn.style.setProperty('--i', i);
        btn.setAttribute('aria-label', slot.title + (slot.status === 'planned' ? ' (still in the workshop)' : ''));
        btn.innerHTML =
          '<span class="dock__icon" aria-hidden="true"><span class="dock__glyph"></span></span>' +
          '<span class="dock__tip" aria-hidden="true"><strong></strong><em></em></span>' +
          '<span class="dock__dot" aria-hidden="true"></span>';
        btn.querySelector('.dock__glyph').textContent = slot.title.charAt(0);
        btn.querySelector('.dock__tip strong').textContent = slot.title;
        btn.querySelector('.dock__tip em').textContent =
          slot.status === 'planned' ? 'In the workshop' : (slot.blurb || '');
        btn.addEventListener('click', function () {
          NOEL.open(slot.id, { origin: btn.querySelector('.dock__icon').getBoundingClientRect() });
        });
        shelf.appendChild(btn);
      });
      syncRunning();
    }

    function syncRunning() {
      shelf.querySelectorAll('.dock__item').forEach(function (b) {
        b.classList.toggle('is-running', NOEL.isRunning(b.dataset.app));
      });
    }

    /* Magnification: icons swell toward the pointer (desktop pointers only). */
    var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    shelf.addEventListener('pointermove', function (e) {
      if (!fine.matches || reduceMotion.matches) return;
      shelf.querySelectorAll('.dock__item').forEach(function (b) {
        var r = b.getBoundingClientRect();
        var d = Math.abs(e.clientX - (r.left + r.width / 2));
        b.style.setProperty('--mag', (1 + 0.42 * Math.max(0, 1 - d / 130)).toFixed(3));
      });
    });
    shelf.addEventListener('pointerleave', function () {
      shelf.querySelectorAll('.dock__item').forEach(function (b) { b.style.setProperty('--mag', 1); });
    });

    render();
    NOEL.onHook('slots', render);
    NOEL.onHook('running', function () {
      syncRunning();
      document.documentElement.classList.toggle('has-windows', NOEL._debug.running().length > 0);
    });
  }

  /* ------------------------------------------------------------------ search palette */

  function mountPalette(desk, trigger) {
    var wrap = document.createElement('div');
    wrap.className = 'palette';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="palette__scrim"></div>' +
      '<div class="palette__panel" role="dialog" aria-modal="true" aria-label="Search apps">' +
        '<div class="palette__field">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>' +
          '<input class="palette__input" type="text" placeholder="Search apps" autocomplete="off" spellcheck="false"' +
          ' role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list">' +
        '</div>' +
        '<ul class="palette__list" id="palette-list" role="listbox"></ul>' +
        '<p class="palette__foot"><kbd>&uarr;</kbd><kbd>&darr;</kbd> move <kbd>Enter</kbd> open <kbd>Esc</kbd> close</p>' +
      '</div>';
    desk.appendChild(wrap);

    var input = wrap.querySelector('.palette__input');
    var list = wrap.querySelector('.palette__list');
    var items = [];
    var active = 0;
    var lastFocus = null;

    function filter() {
      var q = input.value.trim().toLowerCase();
      items = NOEL.slots().filter(function (s) {
        return !q || (s.title + ' ' + (s.blurb || '') + ' ' + s.id).toLowerCase().indexOf(q) !== -1;
      });
      active = Math.min(active, Math.max(0, items.length - 1));
      list.innerHTML = '';
      if (!items.length) {
        list.innerHTML = '<li class="palette__none">' + (NOEL.slots().length ? 'No app matches that.' : 'No apps yet. The elves are on it.') + '</li>';
        input.removeAttribute('aria-activedescendant');
        return;
      }
      items.forEach(function (s, i) {
        var li = document.createElement('li');
        li.id = 'palette-opt-' + s.id;
        li.className = 'palette__item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === active));
        li.innerHTML = '<span class="palette__glyph" aria-hidden="true"></span><span class="palette__text"><strong></strong><em></em></span>';
        li.querySelector('.palette__glyph').textContent = s.title.charAt(0);
        li.querySelector('strong').textContent = s.title;
        li.querySelector('em').textContent = s.status === 'planned' ? 'In the workshop' : (s.blurb || '');
        li.addEventListener('pointermove', function () { if (active !== i) { active = i; paint(); } });
        li.addEventListener('click', function () { choose(i); });
        list.appendChild(li);
      });
      paint();
    }

    function paint() {
      list.querySelectorAll('.palette__item').forEach(function (li, i) {
        li.setAttribute('aria-selected', String(i === active));
        if (i === active) {
          input.setAttribute('aria-activedescendant', li.id);
          li.scrollIntoView({ block: 'nearest' });
        }
      });
    }

    function choose(i) {
      var s = items[i];
      if (!s) return;
      close();
      NOEL.open(s.id);
    }

    function open() {
      if (!wrap.hidden) return;
      lastFocus = document.activeElement;
      wrap.hidden = false;
      input.value = '';
      active = 0;
      filter();
      input.focus();
    }

    function close() {
      if (wrap.hidden) return;
      wrap.hidden = true;
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }

    trigger.addEventListener('click', open);
    wrap.querySelector('.palette__scrim').addEventListener('click', close);
    input.addEventListener('input', function () { active = 0; filter(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, items.length); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % Math.max(1, items.length); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    document.addEventListener('keydown', function (e) {
      var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); wrap.hidden ? open() : close(); }
      else if (e.key === '/' && !typing && wrap.hidden) { e.preventDefault(); open(); }
    });
  }

  /* ------------------------------------------------------------------ top bar */

  function mountWeather(group) {
    WEATHER.forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = w.label;
      b.dataset.weather = w.id;
      b.addEventListener('click', function () { NOEL.state.set('world.weather', w.id); });
      group.appendChild(b);
    });
    function sync(value) {
      group.querySelectorAll('.chip').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.weather === value));
      });
      document.documentElement.dataset.weather = value;
    }
    sync(NOEL.state.get('world.weather'));
    NOEL.state.watch('world.weather', sync);
  }

  function mountClock(el) {
    function tick() {
      var now = new Date();
      el.dateTime = now.toISOString();
      el.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    tick();
    setInterval(tick, 15000);
  }

  function mountToasts(region) {
    NOEL.events.on('desk:notify', function (p) {
      if (!p || !p.title) return;
      var t = document.createElement('div');
      t.className = 'toast';
      t.innerHTML = '<p class="toast__title"></p>' + (p.body ? '<p class="toast__body"></p>' : '');
      t.querySelector('.toast__title').textContent = p.title;
      if (p.body) t.querySelector('.toast__body').textContent = p.body;
      region.appendChild(t);
      while (region.children.length > 3) region.firstChild.remove();
      setTimeout(function () {
        t.classList.add('is-leaving');
        setTimeout(function () { t.remove(); }, 400);
      }, 3600);
    });
  }

  /* ------------------------------------------------------------------ phone notice */

  function mountPhoneNotice(desk) {
    if (!NOEL.windows.isPhone()) return;
    var KEY = 'noel:core:phone-notice';
    try { if (localStorage.getItem(KEY)) return; } catch (e) { /* storage unavailable */ }
    var n = document.createElement('div');
    n.className = 'phone-notice';
    n.setAttribute('role', 'note');
    n.innerHTML =
      '<p><strong>Built for big screens.</strong> This is the pocket version. Open it on a laptop for the full desk.</p>' +
      '<button type="button" class="phone-notice__ok">Got it</button>';
    n.querySelector('button').addEventListener('click', function () {
      n.remove();
      try { localStorage.setItem(KEY, '1'); } catch (e) { /* storage unavailable */ }
    });
    desk.appendChild(n);
  }

  /* ------------------------------------------------------------------ fx: snow, sparks, shooting stars */

  function mountFx(desk, canvas) {
    var g = canvas.getContext('2d');
    var flakes = [];
    var sparks = [];
    var stars = [];
    var target = 0;
    var wind = 0;
    var dpr = 1;
    var running = false;
    var last = 0;
    var nextStar = performance.now() + 4000;
    var COUNTS = { clear: 0, snow: 110, blizzard: 420 };
    var WIND = { clear: 0, snow: 12, blizzard: 140 };
    var colors = {};

    function readColors() {
      var s = getComputedStyle(document.documentElement);
      colors.ink = s.getPropertyValue('--ink').trim();
      colors.accent = s.getPropertyValue('--accent').trim();
      colors.gold = s.getPropertyValue('--gold').trim();
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
    }

    function flake(anywhere) {
      return {
        x: Math.random() * innerWidth,
        y: anywhere ? Math.random() * innerHeight : -8,
        r: 0.8 + Math.random() * 2.2,
        vy: 20 + Math.random() * 40,
        phase: Math.random() * Math.PI * 2
      };
    }

    function wake() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(step);
    }

    function setWeather(value) {
      target = reduceMotion.matches ? 0 : COUNTS[value];
      wind = WIND[value];
      while (flakes.length < target) flakes.push(flake(true));
      wake();
    }

    function burst(x, y) {
      if (reduceMotion.matches) return;
      for (var i = 0; i < 26; i++) {
        var a = Math.random() * Math.PI * 2;
        var v = 40 + Math.random() * 180;
        sparks.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
          life: 1, decay: 0.6 + Math.random() * 0.7,
          r: 0.8 + Math.random() * 1.8,
          c: Math.random() < 0.6 ? colors.accent : colors.gold
        });
      }
      shootingStar(x, y);
      wake();
    }

    function shootingStar(nearX, nearY) {
      if (reduceMotion.matches) return;
      var fromLeft = nearX === undefined ? Math.random() < 0.5 : nearX > innerWidth / 2;
      var x = nearX === undefined ? innerWidth * (0.2 + Math.random() * 0.6) : nearX;
      var y = nearY === undefined ? innerHeight * (0.08 + Math.random() * 0.25) : Math.max(60, nearY - 120);
      var speed = 700 + Math.random() * 400;
      var angle = (fromLeft ? Math.PI * 0.82 : Math.PI * 0.18) + (Math.random() - 0.5) * 0.15;
      stars.push({ x: x, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.45 + 120, life: 1 });
      wake();
    }

    function step(t) {
      var dt = Math.min((t - last) / 1000, 0.05);
      last = t;
      if (document.hidden) { requestAnimationFrame(step); return; }

      if (t > nextStar) {
        nextStar = t + 9000 + Math.random() * 14000;
        if (NOEL.state.get('world.weather') !== 'blizzard') shootingStar();
      }

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, innerWidth, innerHeight);

      // snow
      g.fillStyle = colors.ink;
      for (var i = flakes.length - 1; i >= 0; i--) {
        var f = flakes[i];
        f.y += f.vy * dt * (1 + wind / 120);
        f.x += (wind + Math.sin(t / 900 + f.phase) * 14) * dt;
        if (f.y > innerHeight + 8 || f.x > innerWidth + 20) {
          if (flakes.length > target) { flakes.splice(i, 1); continue; }
          flakes[i] = flake(false);
          if (wind > 40) flakes[i].x = Math.random() * innerWidth - 200;
        }
        g.globalAlpha = 0.18 + f.r / 9;
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.fill();
      }

      // shooting stars
      g.lineCap = 'round';
      for (var k = stars.length - 1; k >= 0; k--) {
        var s = stars[k];
        s.life -= dt * 0.9;
        if (s.life <= 0) { stars.splice(k, 1); continue; }
        var tail = 0.12;
        var grad = g.createLinearGradient(s.x, s.y, s.x - s.vx * tail, s.y - s.vy * tail);
        grad.addColorStop(0, colors.ink);
        grad.addColorStop(1, 'transparent');
        g.globalAlpha = Math.min(1, s.life * 1.6);
        g.strokeStyle = grad;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x - s.vx * tail, s.y - s.vy * tail);
        g.stroke();
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }

      // sparks
      for (var j = sparks.length - 1; j >= 0; j--) {
        var p = sparks[j];
        p.life -= dt * p.decay;
        if (p.life <= 0) { sparks.splice(j, 1); continue; }
        p.vx *= 1 - dt * 1.8;
        p.vy = p.vy * (1 - dt * 1.8) + 60 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        g.globalAlpha = p.life;
        g.fillStyle = p.c;
        g.beginPath();
        g.arc(p.x, p.y, p.r * (0.5 + p.life * 0.5), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      var ambient = !reduceMotion.matches; // shooting stars keep the loop alive
      if (!flakes.length && !sparks.length && !stars.length && !ambient) { running = false; return; }
      requestAnimationFrame(step);
    }

    /* Click the open sky (not a window, the dock or the top bar) for a burst + shooting star. */
    desk.addEventListener('click', function (e) {
      if (e.target.closest('.win, .dock, .topbar, .palette, .toasts, .phone-notice, button')) return;
      burst(e.clientX, e.clientY);
      document.documentElement.classList.add('has-clicked-sky');
    });

    readColors();
    resize();
    window.addEventListener('resize', resize);
    setWeather(NOEL.state.get('world.weather'));
    NOEL.state.watch('world.weather', setWeather);
    wake();
  }

  NOEL.desk = { mount: mount };
})();
