/*
 * apps/clausbook/sites/claus/app.js: Claus (claus.np), the storefront, a classic big-city electronics storefront web page, Santa edition.
 *
 * A traditional 2D web page on purpose: Santa's desk has 3D toys; this is the one plain, polished website.
 * Four views in one scrolling page: Home (hero tiles, tile grid, sliding gallery), a Product page (sticky
 * local nav, highlights, specs), Buy (model -> finish -> size, live price, sticky summary) and the Bag
 * (quantities, totals, check out). The top nav drops flyout menus (with search and the bag) over a blurred page.
 *
 * Every word, price and picture slot lives in copy.js (STOREFRONT_COPY), placeholder text for now: the copy
 * pass replaces strings there, the picture pass fills each `img`. Nothing in this file needs to change.
 *
 * Core owns Escape (putting the App down) and the top-left corner (its Put down control). Escape while a
 * flyout or the narrow menu is open closes just that, with preventDefault so the desk keeps the App up.
 */
(function () {
  'use strict';

  var BASE = 'apps/clausbook/sites/claus/'; // this site's folder, for scripts and pictures
  var DWELL = 6000;            // gallery: ms on each slide

  /* ---------------------------------------------------------------- tiny helpers */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fill(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); }

  var I = {
    logo: '<svg viewBox="0 0 16 44" aria-hidden="true"><g transform="translate(8 22)" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">' +
      '<path d="M0-7.5V7.5M-6.5-3.75 6.5 3.75M-6.5 3.75 6.5-3.75"/><path d="M-2-6 0-4 2-6M-2 6 0 4 2 6M-6.2-.9-3.5-2-4.2-4.6M6.2.9 3.5 2 4.2 4.6M-6.2.9-3.5 2-4.2 4.6M6.2-.9 3.5-2 4.2-4.6"/></g></svg>',
    search: '<svg viewBox="0 0 15 44" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.2" d="M6.3 17.2a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8Zm3.5 8.4 4 4"/></svg>',
    searchBig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M10 3.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm4.7 11.2 5.8 5.8"/></svg>',
    bag: '<svg viewBox="0 0 15 44" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.1" d="M2.2 18.5h10.6v9.3a1.7 1.7 0 0 1-1.7 1.7H3.9a1.7 1.7 0 0 1-1.7-1.7Zm2.7 0v-.9a2.6 2.6 0 0 1 5.2 0v.9"/></svg>',
    burger: '<svg viewBox="0 0 18 44" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" d="M2 18.5h14M2 25.5h14"/></svg>',
    close: '<svg viewBox="0 0 18 44" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" d="m3.5 16.5 11 11m0-11-11 11"/></svg>',
    image: '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="5" width="22" height="18" rx="3"/><circle cx="10" cy="11" r="2"/><path d="m4 20 6-6 4 4 3-3 7 7"/></g></svg>',
    chevR: '<svg viewBox="0 0 14 14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="m5 2.5 4.5 4.5L5 11.5"/></svg>',
    chevL: '<svg viewBox="0 0 14 14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M9 2.5 4.5 7 9 11.5"/></svg>',
    crumb: '<svg viewBox="0 0 12 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1" d="m4 4 4 4-4 4"/></svg>',
    play: '<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M2.5 1.2v9.6L10.5 6Z"/></svg>',
    pause: '<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M2.5 1.2h2.4v9.6H2.5Zm4.6 0h2.4v9.6H7.1Z"/></svg>',
    truck: '<svg viewBox="0 0 22 22" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M1.5 5.5h11v10h-11zM12.5 9h4.5l3.5 3.5v3h-8z"/><circle cx="5.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/></g></svg>',
    store: '<svg viewBox="0 0 22 22" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M3 9v10h16V9M2 9l2-5h14l2 5zM9 19v-5h4v5"/></g></svg>',
    check: '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="none" stroke="currentColor" stroke-width="2" opacity=".25"/><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="m17 29 7 7 15-16"/></svg>',
    why: [
      '<svg viewBox="0 0 36 36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 14a10 10 0 0 1 18-3M28 22a10 10 0 0 1-18 3"/><path d="m26 5 0 6-6 0M10 31l0-6 6 0"/></g></svg>',
      '<svg viewBox="0 0 36 36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 10h17v14H4zM21 15h6l5 5v4H21z"/><circle cx="10" cy="26" r="2.6"/><circle cx="26" cy="26" r="2.6"/></g></svg>',
      '<svg viewBox="0 0 36 36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="18" cy="12" r="5"/><path d="M8 30a10 10 0 0 1 20 0"/></g></svg>',
      '<svg viewBox="0 0 36 36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="6" y="8" width="24" height="16" rx="2"/><path d="M13 30h10M18 24v6"/></g></svg>'
    ]
  };

  CLAUSBOOK.registerSite({
    id: 'claus',
    className: 'app-storefront',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });

      /* Classic <script> tags, loaded once: they work from file:// with no fetch. done(true) once the global exists. */
      function loadScript(file, globalName, done) {
        if (window[globalName]) { done(true); return; }
        var script = document.createElement('script');
        script.src = BASE + file;
        script.onload = function () { if (alive) done(!!window[globalName]); };
        script.onerror = function () { if (alive) done(false); };
        root.appendChild(script);
      }

      /* Inter stands in for the system UI font where there is no San Francisco (Windows, Linux). Added to
         document.fonts under a name only this app uses, and taken away again when the app closes. */
      function loadFont(done) {
        loadScript('inter-font.js', 'STOREFRONT_INTER', function (ok) {
          if (!ok || !window.FontFace) { done(); return; }
          var face = new FontFace('Storefront Inter', 'url(' + window.STOREFRONT_INTER + ')', { weight: '100 900', display: 'swap' });
          document.fonts.add(face);
          ctx.cleanup(function () { document.fonts.delete(face); });
          var finished = false;
          var finish = function () { if (!finished && alive) { finished = true; done(); } };
          face.load().then(finish, finish);
          ctx.timeout(finish, 600);
        });
      }

      root.innerHTML = '';
      var copy = null;
      var fontReady = false;
      function maybeStart() { if (copy && fontReady) { var c = copy; copy = null; start(c); } }
      loadFont(function () { fontReady = true; maybeStart(); });
      loadScript('copy.js', 'STOREFRONT_COPY', function (ok) {
        if (!ok) { root.innerHTML = '<p style="padding:80px 24px;text-align:center">The words for this page are missing. Put copy.js back in apps/clausbook/sites/claus/.</p>'; return; }
        copy = window.STOREFRONT_COPY; maybeStart();
      });

      function start(C) {
        var P = C.products;
        var cur = C.currency || '$';
        var money = function (n) { return cur + Number(n).toLocaleString('en-US'); };
        var motion = !ctx.env.reducedMotion;
        var bag = ctx.store.get('bag', []);
        if (!Array.isArray(bag)) bag = [];
        var view = { name: 'home', id: null };
        var firstHome = true;
        var width = root.clientWidth || 1200;

        /* A picture slot: the real image when copy.js gives one, otherwise a labelled placeholder. */
        function ph(img, size, extra, attrs) {
          return '<div class="sf-ph ' + (extra || '') + '"' + (attrs || '') + '>' +
            (img ? '<img src="' + BASE + esc(img) + '" alt="">' :
              '<span class="sf-ph__label">' + I.image + '<span>' + esc(size || '') + '</span></span>') + '</div>';
        }
        function bagCount() { return bag.reduce(function (n, l) { return n + l.qty; }, 0); }
        function saveBag() { ctx.store.set('bag', bag); }

        /* ---------------------------------------------------------- shell: nav, flyout, scrim, menu, main */
        var navItems = C.nav.map(function (n, i) {
          return '<li><a class="sf-gn__link" data-fly="' + i + '" role="button" tabindex="0">' + esc(n.label) + '</a></li>';
        }).join('');
        root.innerHTML =
          '<nav class="sf-gn" aria-label="Global">' +
            '<div class="sf-gn__inner">' +
              '<a class="sf-gn__link sf-gn__logo" data-go="home" aria-label="' + esc(C.brand) + ' home" role="button" tabindex="0">' + I.logo + '</a>' +
              '<ul class="sf-gn__menu">' + navItems + '</ul>' +
              '<a class="sf-gn__link sf-gn__icon" data-fly="search" aria-label="Search" role="button" tabindex="0">' + I.search + '</a>' +
              '<a class="sf-gn__link sf-gn__icon sf-gn__bag" data-fly="bag" aria-label="Bag" role="button" aria-expanded="false" tabindex="0">' + I.bag + '<span class="sf-gn__count" aria-live="polite" aria-atomic="true" hidden></span></a>' +
              '<a class="sf-gn__link sf-gn__burger" aria-label="Menu" role="button" aria-expanded="false" tabindex="0">' + I.burger + '</a>' +
            '</div>' +
            '<div class="sf-fly" aria-hidden="true" inert><div class="sf-fly__inner"></div></div>' +
            '<div class="sf-menu" aria-hidden="true" inert><div class="sf-menu__inner"></div></div>' +
          '</nav>' +
          '<div class="sf-scrim"></div>' +
          '<main class="sf-main"></main>';

        var gn = root.querySelector('.sf-gn');
        var fly = root.querySelector('.sf-fly');
        var flyInner = root.querySelector('.sf-fly__inner');
        var scrim = root.querySelector('.sf-scrim');
        var main = root.querySelector('.sf-main');
        var countEl = root.querySelector('.sf-gn__count');
        var burger = root.querySelector('.sf-gn__burger');
        var menuInner = root.querySelector('.sf-menu__inner');

        function prepareActions(container) {
          container.querySelectorAll('a[data-go]').forEach(function (a) {
            a.setAttribute('role', 'button');
            a.tabIndex = 0;
          });
        }

        /* Keep the logo clear of core's Put down control when the page is narrow. */
        function placeNav() {
          var pad = Math.min(64, Math.max(22, 64 - (width - 1024) / 2));
          root.querySelector('.sf-gn__inner').style.paddingLeft = pad + 'px';
        }

        function updateCount(pop) {
          var n = bagCount();
          countEl.hidden = n === 0;
          countEl.textContent = n;
          root.querySelector('.sf-gn__bag').setAttribute('aria-label', n ? 'Bag, ' + n + (n === 1 ? ' item' : ' items') : 'Bag');
          if (pop && motion) { countEl.classList.remove('is-pop'); void countEl.offsetWidth; countEl.classList.add('is-pop'); }
        }

        /* ---------------------------------------------------------- flyouts */
        var openKey = null;
        var openTimer = null;
        function stop(cancel) { if (typeof cancel === 'function') cancel(); }
        var closeTimer = null;

        function productFly(n) {
          var p = P[n.product];
          var models = p.models.map(function (m) { return [m[0], n.product]; });
          return [
            { title: 'Explore ' + n.label, big: true, links: models.map(function (m) { return { label: m[0], go: 'product', id: m[1] }; }) },
            { title: 'Shop ' + n.label, links: [{ label: 'Learn about ' + p.name, go: 'product', id: n.product }, { label: 'Buy ' + p.name, go: 'buy', id: n.product }, { label: 'Carrot Pro', go: 'product', id: 'carrot-pro' }] }
          ];
        }
        function quickLinksHtml() {
          return C.quickLinks.map(function (q) {
            return '<a data-go="product" data-id="' + esc(q[1]) + '">' + esc(q[0]) + '</a>';
          }).join('');
        }
        function flyColumns(key) {
          if (key === 'search') {
            return '<div class="sf-fly__col sf-fly__item" style="flex:1">' +
              '<label class="sf-fly__search">' + I.searchBig + '<input type="search" placeholder="Search ' + esc(C.brand.toLowerCase()) + '" aria-label="Search"></label>' +
              '<p class="sf-fly__title">Quick Links</p><div class="sf-fly__results">' + quickLinksHtml() + '</div></div>';
          }
          if (key === 'bag') {
            var body;
            if (!bag.length) {
              body = '<p class="sf-fly__col--big sf-fly__item" style="font-family:var(--sf-font-display);font-size:24px;font-weight:600;margin-bottom:12px">' + esc(C.bag.flyEmpty) + '</p>' +
                '<div class="sf-fly__bagbtn sf-fly__item"><a class="sf-btn sf-btn--sm" data-go="home">Browse Claus</a></div>';
            } else {
              body = '<div class="sf-fly__item">' + bag.slice(0, 3).map(function (l) {
                return '<div class="sf-fly__bagitem">' + ph(l.img || '', '', 'sf-ph--tint', ' data-fin="' + esc(l.fin) + '"') +
                  '<div><b>' + esc(l.name) + '</b><span>' + esc(l.model) + (l.qty > 1 ? ' · ×' + l.qty : '') + '</span></div></div>';
              }).join('') + '<div class="sf-fly__bagbtn"><a class="sf-btn sf-btn--sm" data-go="bag">Review Bag</a></div></div>';
            }
            return '<div class="sf-fly__col sf-fly__col--bag" style="flex:1">' + body + '</div>';
          }
          var n = C.nav[key];
          var cols = productFly(n);
          return cols.map(function (c) {
            return '<div class="sf-fly__col' + (c.big ? ' sf-fly__col--big' : '') + '"><p class="sf-fly__title sf-fly__item">' + esc(c.title) + '</p>' +
              c.links.map(function (l) {
                return '<a class="sf-fly__item" data-go="' + l.go + '" data-id="' + esc(l.id) + '">' + esc(l.label) + '</a>';
              }).join('') + '</div>';
          }).join('');
        }

        function stagger() {
          var items = flyInner.querySelectorAll('.sf-fly__item');
          for (var i = 0; i < items.length; i++) items[i].style.transitionDelay = (motion ? Math.min(i, 14) * 18 : 0) + 'ms';
        }
        function openFly(key) {
          stop(closeTimer);
          if (openKey === String(key)) return;
          var wasOpen = openKey !== null;
          openKey = String(key);
          closeMenu();
          flyInner.innerHTML = flyColumns(key);
          prepareActions(flyInner);
          stagger();
          fly.classList.remove('is-in');
          void fly.offsetWidth;
          fly.style.height = flyInner.offsetHeight + 'px';
          fly.setAttribute('aria-hidden', 'false');
          fly.inert = false;
          root.classList.add('is-flyout');
          gn.querySelectorAll('[data-fly]').forEach(function (a) {
            var isOpen = a.dataset.fly === openKey;
            a.classList.toggle('is-open', isOpen);
            a.setAttribute('aria-expanded', String(isOpen));
          });
          ctx.timeout(function () { if (openKey === String(key)) fly.classList.add('is-in'); }, wasOpen ? 0 : 40);
          if (key === 'search') {
            var input = flyInner.querySelector('input');
            ctx.timeout(function () { if (input && openKey === 'search') input.focus({ preventScroll: true }); }, 120);
            input.addEventListener('input', function () { searchResults(input.value); });
            input.addEventListener('keydown', function (e) {
              if (e.key === 'Enter') { var first = flyInner.querySelector('.sf-fly__results a[data-go]'); if (first) first.click(); }
            });
          }
        }
        function closeFly() {
          stop(openTimer);
          if (openKey === null) return;
          openKey = null;
          fly.classList.remove('is-in');
          fly.style.height = '0px';
          fly.setAttribute('aria-hidden', 'true');
          fly.inert = true;
          root.classList.remove('is-flyout');
          gn.querySelectorAll('[data-fly]').forEach(function (a) {
            a.classList.remove('is-open');
            a.setAttribute('aria-expanded', 'false');
          });
        }
        function searchResults(q) {
          var box = flyInner.querySelector('.sf-fly__results');
          var title = flyInner.querySelector('.sf-fly__results').previousElementSibling;
          q = q.trim().toLowerCase();
          if (!q) {
            title.textContent = 'Quick Links';
            box.innerHTML = quickLinksHtml();
          } else {
            var hits = Object.keys(P).filter(function (id) { return P[id].name.toLowerCase().indexOf(q) !== -1 || P[id].tagline.toLowerCase().indexOf(q) !== -1; });
            title.textContent = hits.length ? 'Suggested Links' : 'No results';
            box.innerHTML = hits.slice(0, 6).map(function (id) { return '<a data-go="product" data-id="' + id + '">' + esc(P[id].name) + '</a>'; }).join('');
          }
          fly.style.height = flyInner.offsetHeight + 'px';
        }

        /* Hover intent: the first flyout waits a breath; once one is open, moving along the nav switches instantly. */
        gn.querySelectorAll('[data-fly]').forEach(function (a) {
          var key = a.dataset.fly;
          var hover = key !== 'search' && key !== 'bag';
          if (hover) {
            ctx.on(a, 'pointerenter', function (e) {
              if (e.pointerType === 'touch') return;
              stop(openTimer); stop(closeTimer);
              if (openKey !== null) openFly(key);
              else openTimer = ctx.timeout(function () { openFly(key); }, 140);
            });
            ctx.on(a, 'pointerleave', function () { stop(openTimer); });
          }
          ctx.on(a, 'click', function () {
            if (openKey === key) closeFly(); else openFly(key);
          });
          ctx.on(a, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.click(); } });
        });
        ctx.on(gn, 'pointerleave', function (e) {
          if (e.pointerType === 'touch') return;
          if (openKey === 'search' || openKey === 'bag') return;
          stop(openTimer);
          closeTimer = ctx.timeout(closeFly, 180);
        });
        ctx.on(gn, 'pointerenter', function () { stop(closeTimer); });
        ctx.on(scrim, 'click', closeFly);
        ctx.on(scrim, 'pointerenter', function () {
          if (openKey !== 'search' && openKey !== 'bag') { closeTimer = ctx.timeout(closeFly, 180); }
        });

        /* Narrow menu */
        menuInner.innerHTML = C.nav.map(function (n) {
          return '<a' + (n.product ? ' data-go="product" data-id="' + n.product + '"' : '') + '>' + esc(n.label) + '</a>';
        }).join('');
        prepareActions(menuInner);
        menuInner.querySelectorAll('a').forEach(function (a, i) { a.style.transitionDelay = (motion ? i * 24 : 0) + 'ms'; });
        function closeMenu() {
          if (!root.classList.contains('is-menu')) return;
          root.classList.remove('is-menu');
          root.querySelector('.sf-menu').setAttribute('aria-hidden', 'true');
          root.querySelector('.sf-menu').inert = true;
          burger.setAttribute('aria-expanded', 'false');
          burger.innerHTML = I.burger;
        }
        ctx.on(burger, 'click', function () {
          closeFly();
          var on = root.classList.toggle('is-menu');
          root.querySelector('.sf-menu').setAttribute('aria-hidden', String(!on));
          root.querySelector('.sf-menu').inert = !on;
          burger.setAttribute('aria-expanded', String(on));
          burger.innerHTML = on ? I.close : I.burger;
        });

        /* One click handler for every link that goes somewhere. */
        ctx.on(root, 'click', function (e) {
          var t = e.target.closest('[data-go]');
          if (!t || !root.contains(t)) return;
          e.preventDefault();
          go(t.dataset.go, t.dataset.id || null);
        });

        ctx.on(root, 'keydown', function (e) {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          var action = e.target.closest('a[data-go], .sf-checkout, .sf-remove, .sf-gn__burger');
          if (!action || !root.contains(action)) return;
          e.preventDefault();
          action.click();
        });

        ctx.on(window, 'keydown', function (e) {
          if (e.key !== 'Escape') return;
          if (openKey !== null) { e.preventDefault(); closeFly(); }
          else if (root.classList.contains('is-menu')) { e.preventDefault(); closeMenu(); }
        });

        /* ---------------------------------------------------------- views */
        var viewCleanup = [];
        function onView(fn) { viewCleanup.push(fn); }

        function go(name, id) {
          closeFly();
          closeMenu();
          if (name === 'product' && !P[id]) name = 'home';
          if (name === 'buy' && !P[id]) name = 'home';
          view = { name: name, id: id };
          render();
        }

        function render() {
          viewCleanup.splice(0).forEach(function (fn) { fn(); });
          var html = view.name === 'product' ? productView(view.id)
            : view.name === 'buy' ? buyView(view.id)
            : view.name === 'bag' ? bagView()
            : view.name === 'done' ? doneView()
            : homeView();
          main.innerHTML = '<div class="sf-view' + (view.name === 'home' && firstHome ? '' : ' is-entering') + '">' + html + footer() + '</div>';
          prepareActions(main);
          root.scrollTop = 0;
          var label = view.name === 'product' || view.name === 'buy' ? P[view.id].name : view.name === 'bag' ? 'Bag' : '';
          ctx.window.setTitle(label ? label + ' - ' + C.brand : C.brand);
          if (view.name === 'home') wireHome();
          if (view.name === 'product') wireProduct();
          if (view.name === 'buy') wireBuy(view.id);
          if (view.name === 'bag') wireBag();
          firstHome = false;
        }

        function buttons(id, opts) {
          opts = opts || {};
          var cls = opts.small ? ' sf-btn--sm' : '';
          var out = '';
          if (!opts.buyOnly) out += '<a class="sf-btn' + cls + '" data-go="product" data-id="' + id + '">Learn more</a>';
          if (!opts.learnOnly) out += '<a class="sf-btn sf-btn--ghost' + cls + '" data-go="buy" data-id="' + id + '">' + (opts.buyOnly ? 'Buy' : 'Buy') + '</a>';
          if (opts.buyOnly) out = '<a class="sf-btn' + cls + '" data-go="product" data-id="' + id + '">Learn more</a><a class="sf-btn sf-btn--ghost' + cls + '" data-go="buy" data-id="' + id + '">Buy</a>';
          return '<div class="sf-btns' + (opts.small ? ' sf-btns--sm' : '') + '">' + out + '</div>';
        }

        function homeView() {
          var rise = firstHome && motion;
          var r = function (d) { return rise ? ' sf-rise" style="--rise-delay:' + d + 'ms' : ''; };
          var out = '';
          if (C.ribbon && C.ribbon.text) {
            out += '<div class="sf-ribbon">' + esc(C.ribbon.text) + ' <a data-go="buy" data-id="' + esc(C.heroes[0].product) + '">' + esc(C.ribbon.link) + ' ›</a></div>';
          }
          out += '<section class="sf-heroes">' + C.heroes.map(function (h, i) {
            var dark = h.tone === 'dark';
            return '<div class="sf-hero sf-hero--' + (h.layout || 'stack') + (dark ? ' is-dark' : '') + '">' +
              '<div class="sf-hero__copy' + r(80 + i * 60) + '"><h2 class="sf-hero__title">' + esc(h.title) + '</h2>' +
              '<p class="sf-hero__sub">' + esc(h.sub) + '</p>' + buttons(h.product) + '</div>' +
              '<div class="sf-hero__media">' + ph(h.img, h.imgSize, '', ' style="--sheen-delay:' + (500 + i * 200) + 'ms"') + '</div></div>';
          }).join('') + '</section>';
          out += '<section class="sf-tiles">' + C.tiles.map(function (t, i) {
            var tone = t.tone === 'dark' ? ' is-dark' : t.tone === 'sky' ? ' is-sky' : t.tone === 'white' ? ' is-white' : '';
            return '<div class="sf-tile' + tone + (t.textBottom ? ' sf-tile--bottom' : '') + '">' +
              '<div class="sf-tile__copy"><h3 class="sf-tile__title">' + esc(t.title) + '</h3><p class="sf-tile__sub">' + esc(t.sub) + '</p>' +
              buttons(t.product, { small: true, learnOnly: t.learnOnly }) + '</div>' +
              '<div class="sf-tile__media">' + ph(t.img, t.imgSize, '', ' style="--sheen-delay:' + (900 + i * 120) + 'ms"') + '</div></div>';
          }).join('') + '</section>';
          out += galleryHtml();
          return out;
        }

        /* ---------------------------------------------------------- gallery (infinite, auto-advancing) */
        var G = C.gallery.slides;
        function slideHtml(s, i, copyIdx) {
          var dark = s.tint === 'night' || s.tint === 'ember' || s.tint === 'pine';
          return '<div class="sf-slide' + (dark ? ' is-dark' : '') + '" data-i="' + i + '" data-copy="' + copyIdx + '">' +
            ph(s.img, '1250 × 703', 'sf-ph--tint', ' data-fin="' + esc(s.tint) + '"') +
            '<span class="sf-slide__label">' + esc(s.label) + '</span>' +
            '<span class="sf-slide__big">' + esc(s.title) + '</span>' +
            '<div class="sf-slide__caption"><a class="sf-btn sf-btn--neutral" data-go="product" data-id="orbitcam-4k">' + esc(s.cta) + '</a><p class="sf-slide__note">' + esc(s.note) + '</p></div></div>';
        }
        function galleryHtml() {
          var slides = '';
          for (var c = 0; c < 3; c++) for (var i = 0; i < G.length; i++) slides += slideHtml(G[i], i, c);
          var shelf = G.slice(1, 5).map(function (s) {
            var dark = s.tint === 'night' || s.tint === 'ember' || s.tint === 'pine';
            return '<div class="sf-shelf__card' + (dark ? ' is-dark' : '') + '">' + ph(s.img, '420 × 236', 'sf-ph--tint', ' data-fin="' + esc(s.tint) + '"') +
              '<span class="sf-slide__label">' + esc(s.label) + '</span><b>' + esc(s.title) + '</b>' +
              '<a class="sf-btn sf-btn--neutral sf-btn--xs" data-go="product" data-id="orbitcam-4k">' + esc(s.cta) + '</a></div>';
          }).join('');
          return '<section class="sf-gallery"><h2 class="sf-gallery__title">' + esc(C.gallery.title) + '</h2>' +
            '<div class="sf-gallery__track">' + slides + '</div>' +
            '<div class="sf-shelf">' + shelf + '</div>' +
            '<div class="sf-dots"><div class="sf-dots__pill">' + G.map(function (s, i) {
              return '<button class="sf-dot" data-dot="' + i + '" aria-label="Show slide ' + (i + 1) + '"><span class="sf-dot__fill"></span></button>';
            }).join('') + '</div><button class="sf-play" aria-label="Pause">' + I.pause + '</button></div></section>';
        }

        var gal = null;
        function wireHome() {
          var track = main.querySelector('.sf-gallery__track');
          if (!track) return;
          var n = G.length;
          gal = { track: track, pos: n, paused: !motion, timer: null };
          var slides = track.children;
          var dots = main.querySelectorAll('.sf-dot');
          var playBtn = main.querySelector('.sf-play');
          root.style.setProperty('--dwell', DWELL + 'ms');

          function layout(instant) {
            var w = Math.round(Math.min(1250, Math.max(300, width * (width < 735 ? 0.86 : 0.646))));
            root.style.setProperty('--slide-w', w + 'px');
            var x = width / 2 - (gal.pos * (w + 10) + w / 2);
            if (instant) track.classList.add('is-jump');
            track.style.transform = 'translate3d(' + x + 'px,0,0)';
            if (instant) { void track.offsetWidth; track.classList.remove('is-jump'); }
            for (var i = 0; i < slides.length; i++) slides[i].classList.toggle('is-current', i === gal.pos);
            var d = gal.pos % n;
            dots.forEach(function (dot, j) {
              var on = j === d;
              if (on) { dot.classList.remove('is-current'); void dot.offsetWidth; }
              dot.classList.toggle('is-current', on);
            });
          }
          gal.layout = layout;
          function schedule() {
            stop(gal.timer);
            if (gal.paused) return;
            gal.timer = ctx.timeout(function () { to(gal.pos + 1); }, DWELL);
          }
          function to(p) {
            gal.pos = p;
            layout(false);
            schedule();
          }
          /* After sliding into a clone set, jump back to the middle set without anyone seeing. */
          var onEnd = function (e) {
            if (e.target !== track || e.propertyName !== 'transform') return;
            if (gal.pos >= 2 * n || gal.pos < n) { gal.pos = n + (gal.pos % n); layout(true); }
          };
          track.addEventListener('transitionend', onEnd);
          onView(function () { track.removeEventListener('transitionend', onEnd); stop(gal.timer); gal = null; });

          dots.forEach(function (dot) {
            dot.addEventListener('click', function () { to(n + Number(dot.dataset.dot)); });
          });
          track.addEventListener('click', function (e) {
            var s = e.target.closest('.sf-slide');
            if (!s) return;
            var idx = Array.prototype.indexOf.call(slides, s);
            if (idx !== gal.pos) to(idx);
          });
          function setPaused(p) {
            gal.paused = p;
            root.classList.toggle('is-paused', p);
            playBtn.innerHTML = p ? I.play : I.pause;
            playBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
            schedule();
          }
          playBtn.addEventListener('click', function () { setPaused(!gal.paused); });
          setPaused(gal.paused);
          layout(true);
        }

        /* ---------------------------------------------------------- product page */
        function localNav(id, active) {
          var p = P[id];
          return '<div class="sf-ln"><div class="sf-ln__inner"><a class="sf-ln__name" data-go="product" data-id="' + id + '">' + esc(p.name) + '</a>' +
            '<div class="sf-ln__links"><a class="' + (active === 'overview' ? 'is-current' : '') + '" data-go="product" data-id="' + id + '">Overview</a>' +
            (active === 'buy' ? '' : '<a class="sf-btn sf-btn--xs" data-go="buy" data-id="' + id + '">Buy</a>') + '</div></div></div>';
        }
        function productView(id) {
          var p = P[id];
          var vars = { name: p.name, brand: C.brand };
          var pg = C.page;
          var highlights = p.highlights || pg.highlights;
          var bigTitle = p.bigTitle || pg.bigTitle;
          var bigBody = p.bigBody || pg.bigBody;
          var bigParas = Array.isArray(bigBody) ? bigBody : [bigBody];
          var stats = p.stats || pg.stats;
          var bigImg = p.bigImg != null ? p.bigImg : (p.heroImg || pg.bigImg);
          var hl = highlights.map(function (h) {
            var dark = h.tint === 'night' || h.tint === 'ember' || h.tint === 'pine';
            return '<div class="sf-hl__card' + (dark ? ' is-dark' : '') + '" style="' + (dark ? '' : 'color:var(--sf-ink)') + '">' +
              ph(h.img, '980 × 588', 'sf-ph--tint', ' data-fin="' + h.tint + '"') +
              '<div class="sf-hl__copy"><h3>' + esc(fill(h.title, vars)) + '</h3>' +
              (h.body ? '<p>' + esc(fill(h.body, vars)) + '</p>' : '') + '</div></div>';
          }).join('');
          return localNav(id, 'overview') +
            '<section class="sf-pp-hero">' + (p.eyebrow ? '<p class="sf-pp-eyebrow">' + esc(p.eyebrow) + '</p>' : '') +
              '<h1 class="sf-pp-title">' + esc(p.name) + '</h1><p class="sf-pp-sub">' + esc(p.tagline) + '</p>' +
              (p.lead ? '<p class="sf-pp-lead">' + esc(p.lead) + '</p>' : '') +
              '<p class="sf-pp-price">From ' + money(p.from) + '</p>' +
              '<div class="sf-btns"><a class="sf-btn" data-go="buy" data-id="' + id + '">Buy</a></div>' +
              '<div class="sf-pp-hero__media">' + ph(p.heroImg, '1260 × 573') + '</div></section>' +
            '<section class="sf-section"><h2 class="sf-section__head">' + esc(pg.highlightsTitle) + '</h2>' +
              '<div class="sf-hl">' + hl + '</div>' +
              '<div class="sf-hl__nav"><button class="sf-round" data-hl="-1" aria-label="Previous">' + I.chevL + '</button><button class="sf-round" data-hl="1" aria-label="Next">' + I.chevR + '</button></div></section>' +
            '<section class="sf-section sf-section--dark is-dark"><div class="sf-big"><h2>' + esc(fill(bigTitle, vars)) + '</h2>' +
              bigParas.map(function (para, idx) {
                return '<p>' + (idx === 0 ? '<b>' + esc(p.name) + '.</b> ' : '') + esc(fill(para, vars)) + '</p>';
              }).join('') +
              '<div class="sf-stats">' + stats.map(function (s) { return '<div><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
              ph(bigImg, '980 × 490') + '</div></section>' +
            '<section class="sf-section sf-section--grey"><h2 class="sf-section__head">' + esc(fill(pg.whyTitle, vars)) + '</h2>' +
              '<div class="sf-why">' + pg.why.map(function (w, i) {
                return '<div class="sf-why__card">' + I.why[i % 4] + '<h3>' + esc(w[0]) + '</h3><p>' + esc(fill(w[1], vars)) + '</p></div>';
              }).join('') + '</div>' +
              '<div class="sf-btns" style="margin-top:56px"><a class="sf-btn" data-go="buy" data-id="' + id + '">Buy ' + esc(p.name) + '</a></div></section>';
        }
        var activeTweens = [];
        var activeObserver = null;
        function clearViewEffects() {
          activeTweens.length = 0;
          if (activeObserver) { activeObserver.disconnect(); activeObserver = null; }
        }
        ctx.cleanup(clearViewEffects);
        ctx.frame(function (dt) {
          if (!activeTweens.length) return;
          for (var i = activeTweens.length - 1; i >= 0; i--) {
            var tw = activeTweens[i];
            tw.t += dt;
            var p = Math.min(1, tw.t / tw.dur);
            var ease = 1 - Math.pow(1 - p, 3);
            tw.step(ease);
            if (p >= 1) activeTweens.splice(i, 1);
          }
        });
        function animateStat(el) {
          var raw = el.textContent.trim();
          var m = raw.match(/^([^0-9.-]*)(-?[0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/);
          if (!m) return;
          var pre = m[1], numStr = m[2], suf = m[3];
          var target = parseFloat(numStr.replace(/,/g, ''));
          if (!isFinite(target) || target === 0) return;
          var decimals = (numStr.indexOf('.') >= 0) ? numStr.split('.')[1].length : 0;
          var commas = numStr.indexOf(',') >= 0;
          el.textContent = pre + (0).toFixed(decimals) + suf;
          activeTweens.push({
            t: 0, dur: 0.95,
            step: function (e) {
              var val = target * e;
              var out = decimals ? val.toFixed(decimals) : String(Math.round(val));
              if (commas) {
                var parts = out.split('.');
                parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                out = parts.join('.');
              }
              el.textContent = pre + out + suf;
            }
          });
        }
        function wireProduct() {
          clearViewEffects();
          var row = main.querySelector('.sf-hl');
          var btns = main.querySelectorAll('[data-hl]');
          function sync() {
            btns[0].disabled = row.scrollLeft < 8;
            btns[1].disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 8;
          }
          btns.forEach(function (b) {
            b.addEventListener('click', function () {
              var card = row.firstElementChild;
              row.scrollBy({ left: Number(b.dataset.hl) * (card.offsetWidth + 20), behavior: motion ? 'smooth' : 'auto' });
            });
          });
          row.addEventListener('scroll', sync, { passive: true });
          sync();

          var reveals = main.querySelectorAll('.sf-big, .sf-why__card');
          if (!motion || !window.IntersectionObserver) {
            reveals.forEach(function (el) { el.classList.add('is-revealed'); });
            return;
          }
          reveals.forEach(function (el) { el.classList.add('sf-reveal'); });
          activeObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              var el = entry.target;
              el.classList.add('is-revealed');
              if (el.classList.contains('sf-big')) {
                el.querySelectorAll('.sf-stats b').forEach(animateStat);
              }
              activeObserver.unobserve(el);
            });
          }, { root: root, threshold: 0.18 });
          reveals.forEach(function (el) { activeObserver.observe(el); });
        }

        /* ---------------------------------------------------------- buy page */
        var sel = {};
        function buyView(id) {
          var p = P[id];
          var B = C.buy;
          sel = { model: p.models.length === 1 ? 0 : -1, fin: p.finishes.length === 1 ? 0 : -1, size: -1 };
          var models = p.models.map(function (m, i) {
            return '<button class="sf-opt" data-model="' + i + '"><b>' + esc(m[0]) + '</b><span>From ' + money(m[1]) + '</span></button>';
          }).join('');
          var fins = p.finishes.map(function (f, i) {
            return '<button class="sf-swatch" data-finish="' + i + '" data-fin="' + esc(f[1]) + '" aria-label="' + esc(f[0]) + '"></button>';
          }).join('');
          var sizes = p.sizes.map(function (s, i) {
            return '<button class="sf-opt" data-size="' + i + '"><b>' + esc(s[0]) + '</b><span class="sf-size-price" data-add="' + s[1] + '"></span></button>';
          }).join('');
          return localNav(id, 'buy') +
            '<div class="sf-buy"><div class="sf-buy__head"><div>' + (p.eyebrow ? '<p class="sf-buy__eyebrow">' + esc(p.eyebrow) + '</p>' : '') +
              '<h1 class="sf-buy__title">' + esc(fill(B.title, { name: p.name })) + '</h1></div>' +
              '<p class="sf-buy__from">From ' + money(p.from) + '</p></div>' +
            '<div class="sf-buy__grid"><div class="sf-buy__media">' +
              ph(p.finishes[0][2], '760 × 690', 'sf-ph--tint', ' data-fin="' + esc(p.finishes[0][1]) + '"') +
              '<div class="sf-buy__thumbs"><i></i><i></i><i></i><i></i></div></div>' +
            '<div class="sf-buy__steps">' +
              '<div class="sf-step" data-step="model"><h2 class="sf-step__head">' + esc(B.modelHeading) + ' <span>' + esc(B.modelHint) + '</span></h2><div class="sf-opts">' + models + '</div></div>' +
              '<div class="sf-step" data-step="fin"' + (p.finishes.length <= 1 ? ' hidden' : '') + '><h2 class="sf-step__head">' + esc(B.finishHeading) + ' <span>' + esc(B.finishHint) + '</span></h2>' +
                '<p class="sf-swatch-name">&nbsp;</p><div class="sf-swatches">' + fins + '</div></div>' +
              '<div class="sf-step" data-step="size"><h2 class="sf-step__head">' + esc(B.sizeHeading) + ' <span>' + esc(B.sizeHint) + '</span></h2><div class="sf-opts">' + sizes + '</div></div>' +
            '</div></div></div>' +
            '<div class="sf-summary is-hidden"><div class="sf-summary__inner">' +
              '<div class="sf-summary__price"><span class="sf-total"></span><small>or 0% APR in cookies for 12 mo.</small></div>' +
              '<div class="sf-summary__ship"><div>' + I.truck + '<b>' + esc(B.deliver) + '</b>' + esc(B.deliverNote) + '</div>' +
                '<div>' + I.store + '<b>' + esc(B.pickup) + '</b>' + esc(B.pickupNote) + '</div></div>' +
              '<a class="sf-btn sf-add" role="button" tabindex="0">' + esc(B.add) + '</a></div></div>';
        }
        function wireBuy(id) {
          var p = P[id];
          var picture = main.querySelector('.sf-buy__media .sf-ph');
          var summary = main.querySelector('.sf-summary');
          var total = main.querySelector('.sf-total');
          var swatchName = main.querySelector('.sf-swatch-name');
          /* The big picture follows the finish: its own image when copy.js gives one, else a tinted placeholder. */
          var shown = 0;
          function showFinish(i) {
            if (i === shown) return;
            shown = i;
            picture.dataset.fin = p.finishes[i][1];
            var img = picture.querySelector('img');
            if (p.finishes[i][2]) {
              if (!img) { picture.innerHTML = ''; img = document.createElement('img'); img.alt = ''; picture.appendChild(img); }
              img.src = BASE + p.finishes[i][2];
            } else if (img) {
              picture.innerHTML = '<span class="sf-ph__label">' + I.image + '<span>760 × 690</span></span>';
            }
          }
          function price() {
            var base = sel.model >= 0 ? p.models[sel.model][1] : p.from;
            return base + (sel.size >= 0 ? p.sizes[sel.size][1] : 0);
          }
          function sync() {
            main.querySelectorAll('[data-model]').forEach(function (b) { b.classList.toggle('is-on', Number(b.dataset.model) === sel.model); });
            main.querySelectorAll('[data-finish]').forEach(function (b) { b.classList.toggle('is-on', Number(b.dataset.finish) === sel.fin); });
            main.querySelectorAll('[data-size]').forEach(function (b) { b.classList.toggle('is-on', Number(b.dataset.size) === sel.size); });
            main.querySelector('[data-step="fin"]').classList.toggle('is-locked', sel.model < 0);
            main.querySelector('[data-step="size"]').classList.toggle('is-locked', sel.fin < 0 || sel.model < 0);
            main.querySelectorAll('.sf-size-price').forEach(function (s) {
              var add = Number(s.dataset.add);
              s.textContent = sel.model >= 0 ? money(p.models[sel.model][1] + add) : (add ? '+ ' + money(add) : '');
            });
            if (sel.fin >= 0) {
              showFinish(sel.fin);
              swatchName.textContent = 'Finish - ' + p.finishes[sel.fin][0];
            }
            total.textContent = money(price());
            summary.classList.toggle('is-hidden', !(sel.model >= 0 && sel.fin >= 0 && sel.size >= 0));
          }
          main.querySelector('.sf-buy__steps').addEventListener('click', function (e) {
            var b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.model != null) sel.model = Number(b.dataset.model);
            if (b.dataset.finish != null) sel.fin = Number(b.dataset.finish);
            if (b.dataset.size != null) sel.size = Number(b.dataset.size);
            sync();
          });
          main.querySelectorAll('[data-finish]').forEach(function (b) {
            b.addEventListener('pointerenter', function () { showFinish(Number(b.dataset.finish)); });
            b.addEventListener('pointerleave', function () { showFinish(sel.fin >= 0 ? sel.fin : 0); });
          });
          var add = main.querySelector('.sf-add');
          function addToBag() {
            var line = {
              id: id, name: p.name, model: p.models[sel.model][0], fin: p.finishes[sel.fin][1], finName: p.finishes[sel.fin][0],
              size: p.sizes[sel.size][0], price: price(), qty: 1, img: p.finishes[sel.fin][2] || ''
            };
            var same = bag.filter(function (l) { return l.id === line.id && l.model === line.model && l.fin === line.fin && l.size === line.size; })[0];
            if (same) same.qty = Math.min(same.qty + 1, 9); else bag.push(line);
            saveBag();
            updateCount(true);
            go('bag');
          }
          add.addEventListener('click', addToBag);
          add.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addToBag(); } });
          sync();
        }

        /* ---------------------------------------------------------- bag */
        function bagView() {
          var B = C.bag;
          if (!bag.length) {
            return '<div class="sf-bag"><h1 class="sf-bag__title">' + esc(B.empty) + '</h1><p class="sf-bag__note">' + esc(B.emptyNote) + '</p>' +
              '<div class="sf-bag__top"><a class="sf-btn" data-go="home">Continue Shopping</a></div></div>';
          }
          var sub = bag.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
          return '<div class="sf-bag"><h1 class="sf-bag__title">' + esc(B.title) + '</h1>' +
            '<p class="sf-bag__note">' + esc(B.deliverNote || C.buy.deliver + '. ' + C.buy.deliverNote) + '</p>' +
            '<div class="sf-bag__top"><a class="sf-btn sf-checkout" role="button" tabindex="0">' + esc(B.checkout) + '</a></div>' +
            bag.map(function (l, i) {
              return '<div class="sf-line" data-line="' + i + '">' + ph(l.img || '', '200 × 200', 'sf-ph--tint', ' data-fin="' + esc(l.fin) + '"') +
                '<div><h3>' + esc(l.name) + '</h3><p class="sf-line__meta">' + esc(l.model) + ' · ' + esc(l.finName) + ' · ' + esc(l.size) + '</p></div>' +
                '<div class="sf-line__right"><div class="sf-line__price">' + money(l.price * l.qty) + '</div>' +
                '<div class="sf-qty"><button data-q="-1" aria-label="Decrease ' + esc(l.name) + ' quantity">−</button><span aria-live="polite" aria-atomic="true">' + l.qty + '</span><button data-q="1" aria-label="Increase ' + esc(l.name) + ' quantity">+</button></div>' +
                '<a class="sf-link sf-remove" role="button" tabindex="0" aria-label="Remove ' + esc(l.name) + ' from bag">' + esc(B.remove) + '</a></div></div>';
            }).join('') +
            '<div class="sf-totals"><div><span>' + esc(B.subtotal) + '</span><span>' + money(sub) + '</span></div>' +
              '<div><span>' + esc(B.shipping) + '</span><span>' + esc(B.free) + '</span></div>' +
              '<div class="is-total"><span>' + esc(B.total) + '</span><span>' + money(sub) + '</span></div></div>' +
            '<div class="sf-bag__end"><a class="sf-btn sf-checkout" role="button" tabindex="0">' + esc(B.checkout) + '</a></div></div>';
        }
        function wireBag() {
          main.querySelectorAll('.sf-line').forEach(function (row) {
            var i = Number(row.dataset.line);
            row.addEventListener('click', function (e) {
              var q = e.target.closest('[data-q]');
              if (q) {
                var direction = q.dataset.q;
                bag[i].qty = Math.max(1, Math.min(9, bag[i].qty + Number(q.dataset.q)));
                saveBag(); updateCount(false);
                keepScroll(function () {
                  render();
                  var next = main.querySelector('.sf-line[data-line="' + i + '"] [data-q="' + direction + '"]');
                  if (next) next.focus({ preventScroll: true });
                });
              }
              if (e.target.closest('.sf-remove')) {
                row.classList.add('is-leaving');
                ctx.timeout(function () { bag.splice(i, 1); saveBag(); updateCount(false); keepScroll(render); }, motion ? 260 : 0);
              }
            });
          });
          main.querySelectorAll('.sf-checkout').forEach(function (b) {
            b.addEventListener('click', function () { bag = []; saveBag(); updateCount(false); go('done'); });
          });
        }
        function keepScroll(fn) { var y = root.scrollTop; fn(); main.firstElementChild.classList.remove('is-entering'); root.scrollTop = y; }
        function doneView() {
          return '<div class="sf-done">' + I.check + '<h1 class="sf-bag__title">' + esc(C.bag.checkoutDone) + '</h1>' +
            '<a class="sf-btn" data-go="home">Continue Shopping</a></div>';
        }

        /* ---------------------------------------------------------- footer */
        function footer() {
          var notes = view.name === 'home'
            ? '<ol class="sf-footer__notes" style="list-style:none">' + C.footnotes.map(function (f) {
                return '<p>' + esc(f) + '</p>';
              }).join('') + '</ol>' : '';
          var here = view.name === 'home' ? '' : '<span>' + esc(view.name === 'bag' || view.name === 'done' ? 'Bag' : P[view.id].name) + '</span>';
          var ids = Object.keys(P);
          return '<footer class="sf-footer"><div class="sf-footer__inner">' + notes +
            '<div class="sf-footer__crumbs"><a data-go="home" aria-label="Home">' + I.logo.replace('viewBox="0 0 16 44"', 'viewBox="0 14 16 16" style="width:14px;height:14px"') + '</a>' +
            (here ? I.crumb + here : '') + '</div>' +
            '<div class="sf-footer__dir">' +
              '<div class="sf-footer__col"><section><h3>Explore</h3>' + ids.slice(0, 5).map(function (id) { return '<a data-go="product" data-id="' + id + '">' + esc(P[id].name) + '</a>'; }).join('') + '</section></div>' +
              '<div class="sf-footer__col"><section><h3>More Gear</h3>' + ids.slice(5).map(function (id) { return '<a data-go="product" data-id="' + id + '">' + esc(P[id].name) + '</a>'; }).join('') + '</section></div>' +
              '<div class="sf-footer__col"><section><h3>Buy Direct</h3>' + ids.slice(0, 5).map(function (id) { return '<a data-go="buy" data-id="' + id + '">Buy ' + esc(P[id].name) + '</a>'; }).join('') + '</section></div>' +
              '<div class="sf-footer__col"><section><h3>More to Buy</h3>' + ids.slice(5).map(function (id) { return '<a data-go="buy" data-id="' + id + '">Buy ' + esc(P[id].name) + '</a>'; }).join('') + '</section></div>' +
              '<div class="sf-footer__col"><section><h3>Your Order</h3><a data-go="bag">Review Bag</a><a data-go="home">Store Home</a></section></div>' +
            '</div>' +
            '<p class="sf-footer__more">' + esc(C.footerMore) + '</p>' +
            '<div class="sf-footer__legal"><span>' + esc(C.legal[0]) + '</span>' +
            '<span class="sf-footer__region">' + esc(C.region) + '</span></div></div></footer>';
        }

        /* ---------------------------------------------------------- size */
        ctx.onResize(function (size) {
          width = size.width || root.clientWidth;
          placeNav();
          if (gal && gal.layout) gal.layout(true);
          if (openKey !== null) fly.style.height = flyInner.offsetHeight + 'px';
        });

        placeNav();
        updateCount(false);
        render();
      }
    }
  });
})();
