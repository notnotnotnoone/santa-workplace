/*
 * apps/clausbook/sites/elfdeed/app.js: Elfdeed (elfdeed.np), the job board, a deadpan job site for North Pole elves.
 *
 * A traditional web page on purpose, built to read as a real job site at a glance: a social-network top bar,
 * a job-search band (what / where / filter chips), and a three-column body: profile rail, a list of job cards,
 * and the job in full on the right. Nothing on the page winks; the content carries the joke, and every word
 * of it lives in copy.js (JOB_BOARD_COPY), lorem ipsum until Neon's copy pass.
 *
 * Interactions behave like the real thing: pick a card, save it, hide it (with undo), filter by chip, search,
 * sort, page, apply in a three-step modal, connect / follow, and a messaging dock in the corner. Saved and
 * applied jobs persist through ctx.store. Nothing leaves the page.
 *
 * Core owns Escape (putting the App down) and the top-left corner. Escape while a menu, chip, the modal or the
 * narrow job view is open closes just that, with preventDefault so the desk keeps the App up.
 */
(function () {
  'use strict';

  var BASE = 'apps/clausbook/sites/elfdeed/'; // this site's folder, for scripts

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fill(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); }

  function svg(body, vb) { return '<svg viewBox="' + (vb || '0 0 24 24') + '" aria-hidden="true" focusable="false">' + body + '</svg>'; }
  var I = {
    home: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z"/></g>'),
    people: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c0-3.2 2.5-5.3 5.5-5.3s5.5 2.1 5.5 5.3"/><circle cx="16.8" cy="9.5" r="2.5"/><path d="M15.8 14.4c2.7-.3 4.7 1.6 4.7 4.4"/></g>'),
    "case": svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 12.5h17"/></g>'),
    chat: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-7A2.5 2.5 0 0 1 6.5 4z"/></g><g fill="currentColor"><circle cx="8.5" cy="10" r="1"/><circle cx="12" cy="10" r="1"/><circle cx="15.5" cy="10" r="1"/></g>'),
    bell: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5A5.5 5.5 0 0 0 6.5 9v4l-2 3h15l-2-3V9A5.5 5.5 0 0 0 12 3.5zM10 19a2 2 0 0 0 4 0"/></g>'),
    grid: svg('<path fill="currentColor" d="M3 3h4v4H3zm7 4h4V3h-4zm7-4v4h4V3zM3 14h4v-4H3zm7 0h4v-4h-4zm7 0h4v-4h-4zM3 21h4v-4H3zm7 0h4v-4h-4zm7 0h4v-4h-4z"/>'),
    caret: svg('<path fill="currentColor" d="M8 11L3 6h10z"/>', '0 0 16 16'),
    search: svg('<path fill="currentColor" d="M14.56 12.44L11.3 9.18a5.51 5.51 0 1 0-2.12 2.12l3.26 3.26a1.5 1.5 0 1 0 2.12-2.12zM3 6.5A3.5 3.5 0 1 1 6.5 10 3.5 3.5 0 0 1 3 6.5z"/>', '0 0 16 16'),
    searchIn: svg('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M10.5 3.5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5.2 12.2 4.8 4.8"/>'),
    pin: svg('<path fill="none" stroke="currentColor" stroke-width="2" d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/>'),
    pinFill: svg('<path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.3 6.2 12.2 6.5 12.5a.7.7 0 0 0 1 0C12.8 21.2 19 14.3 19 9a7 7 0 0 0-7-7zm0 9.6A2.6 2.6 0 1 1 14.6 9 2.6 2.6 0 0 1 12 11.6z"/>'),
    bookmark: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M6.5 3.5h11v17L12 16l-5.5 4.5z"/>'),
    bookmarkFill: svg('<path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M6.5 3.5h11v17L12 16l-5.5 4.5z"/>'),
    thumbDown: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M16.5 3.5H7.8a2 2 0 0 0-1.95 1.55l-1.8 7.6A2 2 0 0 0 6 15.1h4.6l-.8 3.9a1.6 1.6 0 0 0 2.9 1.2l4.8-6.7V3.5zm0 0h3v10.4h-3"/>'),
    share: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 15V3.5M7.5 7.5 12 3l4.5 4.5M5 11v8.5h14V11"/>'),
    ext: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    money: svg('<path fill="currentColor" d="M2 6h20v12H2zm2 2v8h16V8zm8 1.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM5 9h2v2H5zm12 4h2v2h-2z"/>'),
    clock: svg('<path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm4.2 13.6L11 12.5V6h2v5.4l4.2 2.5z"/>'),
    gift: svg('<path fill="currentColor" d="M20 7h-2.2A3 3 0 0 0 12 3.8 3 3 0 0 0 6.2 7H4a1 1 0 0 0-1 1v3h18V8a1 1 0 0 0-1-1zM9 7a1 1 0 1 1 1-1v1zm5 0V6a1 1 0 1 1 1 1zM4 13h7v8H5a1 1 0 0 1-1-1zm9 8v-8h7v7a1 1 0 0 1-1 1z"/>'),
    check: svg('<path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m3.5 8.5 3 3 6-7"/>', '0 0 16 16'),
    checkCircle: svg('<circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" class="jb-knock" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m7.5 12.3 3 3 6-6.6"/>'),
    star: svg('<path fill="currentColor" d="M8 1.2l2 4.3 4.7.6-3.5 3.2.9 4.6L8 11.6l-4.1 2.3.9-4.6L1.3 6.1 6 5.5z"/>', '0 0 16 16'),
    close: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/>'),
    more: svg('<path fill="currentColor" d="M14 12a2 2 0 1 1-2-2 2 2 0 0 1 2 2zM4 10a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm16 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2z"/>'),
    compose: svg('<path fill="currentColor" d="M17 13.75l2-2V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h8.25l-2 2H5v12h12v-5.25zm5-8a1 1 0 0 1-.29.74L13.15 15 7 17l2-6.15 8.55-8.55a1 1 0 0 1 1.41 0L21.71 5a1 1 0 0 1 .29.71zm-4.07 1.83l-1.5-1.5-6.06 6.06 1.5 1.5zm1.84-1.84l-1.5-1.5-1.18 1.17 1.5 1.5z"/>'),
    chevUp: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m6 15 6-6 6 6"/>'),
    chevDown: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6"/>'),
    chevRight: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m9 6 6 6-6 6"/>'),
    chevLeft: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m15 6-6 6 6 6"/>'),
    list: svg('<path fill="currentColor" d="M5 5.5A1.5 1.5 0 1 1 3.5 4 1.5 1.5 0 0 1 5 5.5zM3.5 10.5A1.5 1.5 0 1 0 5 12a1.5 1.5 0 0 0-1.5-1.5zm0 6.5A1.5 1.5 0 1 0 5 18.5 1.5 1.5 0 0 0 3.5 17zM8 4.5v2h13v-2zm0 8.5h13v-2H8zm0 6.5h13v-2H8z"/>'),
    chart: svg('<path fill="currentColor" d="M23 20v1H1v-1zM8 9H2v10h6zm7-6H9v16h6zm7 11h-6v5h6z"/>'),
    edit: svg('<path fill="currentColor" d="M21.13 2.86a3 3 0 0 0-4.17 0l-13 13L2 22l6.19-2L21.13 7a3 3 0 0 0 0-4.16zM6.77 18.57l-1.35-1.34L16.64 6 18 7.35z"/>'),
    flag: svg('<path fill="currentColor" d="M5 3h2v18H5zm3 1h10l-2.5 4L18 12H8z"/>'),
    star5: svg('<path fill="currentColor" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"/>'),
    upload: svg('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m-5 5 5-5 5 5M4 20h16"/>'),
    doc: svg('<path fill="currentColor" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm-1 7V3.5L18.5 9z"/>'),
    building: svg('<path fill="currentColor" d="M4 2h11v20H4zm2 3v2h2V5zm4 0v2h2V5zM6 9v2h2V9zm4 0v2h2V9zm-4 4v2h2v-2zm4 0v2h2v-2zm6-5h4v14h-4zm1 3v2h2v-2zm0 4v2h2v-2z"/>'),
    help: svg('<circle cx="8" cy="8" r="7.5" fill="currentColor"/><path fill="none" class="jb-knock" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M6 6.2a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.6"/><circle cx="8" cy="11.8" r=".9" class="jb-knockf"/>', '0 0 16 16')
  };

  /* Placeholder pictures (generic silhouettes, no real faces or logos): the art pass swaps these out. */
  function avatar(size, cls) {
    return '<span class="jb-ava ' + (cls || '') + '" style="--s:' + size + 'px">' +
      svg('<rect width="24" height="24" class="jb-ava__bg"/><circle cx="12" cy="9.4" r="4.2" class="jb-ava__fg"/><path class="jb-ava__fg" d="M3.6 24c.6-5 4.1-8.2 8.4-8.2s7.8 3.2 8.4 8.2z"/>') + '</span>';
  }
  function logo(size) {
    return '<span class="jb-logoph" style="--s:' + size + 'px">' + I.building + '</span>';
  }

  CLAUSBOOK.registerSite({
    id: 'elfdeed',
    className: 'app-job-board',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });

      function loadScript(file, globalName, done) {
        if (window[globalName]) { done(true); return; }
        var script = document.createElement('script');
        script.src = BASE + file;
        script.onload = function () { if (alive) done(!!window[globalName]); };
        script.onerror = function () { if (alive) done(false); };
        root.appendChild(script);
      }

      root.innerHTML = '';
      loadScript('copy.js', 'JOB_BOARD_COPY', function (ok) {
        if (!ok) { root.innerHTML = '<p class="jb-missing">copy.js is missing from apps/clausbook/sites/elfdeed/.</p>'; return; }
        start(window.JOB_BOARD_COPY);
      });

      function start(C) {
        ctx.window.setTitle(C.windowTitle || 'Job Board');
        var motion = !ctx.env.reducedMotion;
        var stored = ctx.store.get('state', null) || {};
        var S = {
          tab: 'home', railFilter: 'all',
          q: '', where: '', page: 1, sort: 'relevance',
          filters: {}, openChip: null, dock: false,
          selected: null, paneOpen: false,
          saved: arr(stored.saved), applied: arr(stored.applied),
          hidden: [], pending: [], following: [],
          liked: [], openComments: [],
          activeConv: null,
          threads: C.conversations.map(function (c) {
            return [{ from: 'them', text: c.line, when: c.when }];
          }),
          posts: (C.feed && Array.isArray(C.feed.posts)) ? C.feed.posts.map(function (p) {
            return { id: p.id, author: p.author, headline: p.headline, when: p.when, likes: p.likes, body: p.body, comments: (p.comments || []).slice() };
          }) : []
        };
        function arr(a) { return Array.isArray(a) ? a.slice() : []; }
        function has(list, id) { return list.indexOf(id) !== -1; }
        function toggle(list, id) { var i = list.indexOf(id); if (i === -1) list.push(id); else list.splice(i, 1); return i === -1; }
        function persist() { ctx.store.set('state', { saved: S.saved, applied: S.applied }); }
        function job(id) { for (var i = 0; i < C.jobs.length; i++) if (C.jobs[i].id === id) return C.jobs[i]; return null; }

        /* ------------------------------------------------------------ the page skeleton */
        root.innerHTML =
          '<div class="jb-scroll" data-scroll>' +
            topBar() +
            band() +
            '<main class="jb-main">' +
              '<aside class="jb-rail" aria-label="Profile">' + rail() + '</aside>' +
              '<section class="jb-feed" data-feed aria-label="Feed"></section>' +
              '<section class="jb-list" data-jobs-list aria-label="Jobs"><div data-list-head></div><ul class="jb-cards" data-cards></ul><nav class="jb-pager" data-pager aria-label="Pages"></nav></section>' +
              '<section class="jb-pane" data-pane aria-live="polite"></section>' +
            '</main>' +
          '</div>' +
          dock() +
          '<div class="jb-toasts" data-toasts></div>' +
          '<div class="jb-layer" data-layer></div>';

        var $ = function (sel) { return root.querySelector(sel); };
        var scroller = $('[data-scroll]');
        var feedEl = $('[data-feed]');
        var bandEl = $('.jb-band');
        var listSec = $('[data-jobs-list]');
        var cardsEl = $('[data-cards]');
        var headEl = $('[data-list-head]');
        var pagerEl = $('[data-pager]');
        var paneEl = $('[data-pane]');
        var layer = $('[data-layer]');
        var toastsEl = $('[data-toasts]');

        function topBar() {
          var nav = C.nav.map(function (n) {
            var active = n.id === S.tab;
            return '<button type="button" class="jb-nav__item' + (active ? ' is-active' : '') + '" data-nav="' + n.id + '"' + (active ? ' aria-current="page"' : '') + '>' +
              '<span class="jb-nav__icon">' + I[n.icon] + (n.badge ? '<span class="jb-badge">' + n.badge + '</span>' : '') + '</span>' +
              '<span class="jb-nav__label">' + esc(n.label) + '</span></button>';
          }).join('');
          return '<header class="jb-top"><div class="jb-top__in">' +
            '<a class="jb-brand" href="#" data-home aria-label="' + esc(C.brand) + '">' + esc(C.brand) + '</a>' +
            '<label class="jb-top__search">' + I.search + '<input type="search" data-topq placeholder="' + esc(C.topSearch) + '" aria-label="' + esc(C.topSearch) + '"></label>' +
            '<nav class="jb-nav" aria-label="Primary">' + nav + '</nav></div></header>';
        }

        function band() {
          var chips = C.chips.map(function (c) {
            return '<div class="jb-chipwrap"><button type="button" class="jb-chip" data-chip="' + c.key + '"' + (c.toggle ? ' aria-pressed="false"' : ' aria-haspopup="listbox" aria-expanded="false"') + '>' +
              '<span data-chip-label>' + esc(c.label) + '</span>' + (c.toggle ? '' : I.caret) + '</button>' +
              (c.toggle ? '' : '<div class="jb-pop" data-pop="' + c.key + '" role="listbox" hidden></div>') + '</div>';
          }).join('');
          return '<section class="jb-band"><form class="jb-search" data-search role="search">' +
            '<label class="jb-search__field">' + I.searchIn + '<input data-q value="' + esc(C.what) + '" placeholder="' + esc(C.whatPlaceholder) + '" aria-label="' + esc(C.whatPlaceholder) + '"></label>' +
            '<span class="jb-search__rule"></span>' +
            '<label class="jb-search__field">' + I.pinFill + '<input data-where placeholder="' + esc(C.wherePlaceholder) + '" aria-label="' + esc(C.wherePlaceholder) + '"></label>' +
            '<button class="jb-btn-in" type="submit">' + esc(C.searchButton) + '</button>' +
            '</form><div class="jb-chips">' + chips + '</div></section>';
        }

        function rail() {
          var P = C.profile;
          return '<div class="jb-li-card jb-prof">' +
              '<div class="jb-prof__cover"></div>' +
              '<div class="jb-prof__ava">' + avatar(72) + '</div>' +
              '<div class="jb-prof__body"><div class="jb-prof__name">' + esc(P.name) + '</div>' +
              '<p class="jb-prof__head">' + esc(P.headline) + '</p>' +
              '<p class="jb-prof__place">' + esc(P.place) + '</p>' +
              '<p class="jb-prof__co">' + logo(16) + '<span>' + esc(P.company) + '</span></p></div>' +
            '</div>' +
            '<div class="jb-li-card jb-railnav">' + C.rail.map(function (r) {
              return '<button type="button" class="jb-railnav__item" data-rail="' + esc(r.key) + '">' + I[r.icon] + '<span>' + esc(r.label) + '</span></button>';
            }).join('') + '</div>' +
            '<footer class="jb-railfoot"><p><span class="jb-railfoot__brand">' + esc(C.brand) + '</span> ' + esc(C.railCopyright) + '</p></footer>';
        }

        function dock() {
          return '<aside class="jb-dock" data-dock aria-label="' + esc(C.messaging) + '">' +
            '<div class="jb-dock__bar"><button type="button" class="jb-dock__toggle" data-dock-toggle aria-expanded="false">' + avatar(32, 'jb-ava--online') + '<b>' + esc(C.messaging) + '</b></button>' +
            '<span class="jb-dock__tools"><button type="button" class="jb-icobtn jb-dock__chev" data-dock-toggle aria-label="Toggle">' + I.chevUp + '</button></span></div>' +
            '<div class="jb-dock__body" data-dock-body></div>' +
            '</aside>';
        }
        function renderDock() {
          var body = $('[data-dock-body]');
          if (!body) return;
          if (S.activeConv != null) {
            var c = C.conversations[S.activeConv];
            var msgs = S.threads[S.activeConv] || [];
            body.innerHTML =
              '<div class="jb-thread">' +
                '<div class="jb-thread__head"><button type="button" class="jb-icobtn" data-conv-back aria-label="Back">' + I.chevLeft + '</button>' + avatar(32) + '<b>' + esc(c.name) + '</b></div>' +
                '<div class="jb-thread__msgs" data-thread-msgs>' + msgs.map(function (m) {
                  return '<div class="jb-msg jb-msg--' + m.from + '"><p>' + esc(m.text) + '</p><time>' + esc(m.when) + '</time></div>';
                }).join('') + '</div>' +
                '<form class="jb-thread__form" data-msg-form>' +
                  '<input type="text" data-msg-input placeholder="Write a message..." aria-label="Write a message">' +
                  '<button type="submit" class="jb-btn-li">Send</button>' +
                '</form>' +
              '</div>';
            var list = body.querySelector('[data-thread-msgs]');
            if (list) list.scrollTop = list.scrollHeight;
            return;
          }
          var conv = C.conversations.map(function (c, i) {
            var msgs = S.threads[i] || [];
            var last = msgs.length ? msgs[msgs.length - 1] : { text: c.line, when: c.when };
            return '<li data-conv-item="' + i + '" data-conv-text="' + esc((c.name + ' ' + last.text).toLowerCase()) + '"><button type="button" class="jb-conv" data-conv="' + i + '">' + avatar(56) + '<span class="jb-conv__txt"><span class="jb-conv__row"><b>' + esc(c.name) + '</b><time>' + esc(last.when) + '</time></span><span class="jb-conv__line">' + esc(last.text) + '</span></span></button></li>';
          }).join('');
          body.innerHTML = '<label class="jb-dock__search">' + I.search + '<input data-msg-search placeholder="' + esc(C.searchMessages) + '" aria-label="' + esc(C.searchMessages) + '"></label><ul class="jb-dock__list" data-conv-list>' + conv + '</ul>';
        }

        /* ------------------------------------------------------------ LinkedIn Home Feed */
        function renderFeed() {
          var F = C.feed || { placeholder: 'Start a post...', postButton: 'Post', like: 'Agree?', liked: 'Agreed', comment: 'Comment', commentPlaceholder: 'Add a comment...', commentSend: 'Reply' };
          var q = S.q.trim().toLowerCase();
          var whatDefault = String(C.what).toLowerCase();
          var list = S.posts.filter(function (p) {
            if (!q || q === whatDefault) return true;
            return (p.author + ' ' + p.headline + ' ' + p.body).toLowerCase().indexOf(q) !== -1;
          });
          var composer = '<form class="jb-li-card jb-composer" data-post-form>' +
            '<div class="jb-composer__row">' + avatar(48) + '<textarea data-post-input rows="2" placeholder="' + esc(F.placeholder) + '"></textarea></div>' +
            '<div class="jb-composer__foot"><button type="submit" class="jb-btn-li">' + esc(F.postButton) + '</button></div></form>';
          var cards = list.map(function (p) {
            var isLiked = has(S.liked, p.id);
            var likeCount = p.likes + (isLiked ? 1 : 0);
            var open = has(S.openComments, p.id);
            var paras = p.body.split('\n\n').map(function (para) { return '<p>' + esc(para) + '</p>'; }).join('');
            var commentsHtml = open ? '<div class="jb-comments">' +
              p.comments.map(function (cm) {
                return '<div class="jb-comment">' + avatar(32) + '<div class="jb-comment__box"><b>' + esc(cm.author) + '</b><span class="jb-muted">' + esc(cm.headline) + '</span><p>' + esc(cm.text) + '</p></div></div>';
              }).join('') +
              '<form class="jb-comment-form" data-comment-form="' + p.id + '">' +
                '<input type="text" data-comment-in placeholder="' + esc(F.commentPlaceholder) + '" aria-label="' + esc(F.commentPlaceholder) + '">' +
                '<button type="submit" class="jb-btn-li jb-btn-li--ghost">' + esc(F.commentSend) + '</button></form></div>' : '';
            return '<article class="jb-li-card jb-post" data-post="' + p.id + '">' +
              '<header class="jb-post__head">' + avatar(48) + '<div class="jb-post__meta"><b>' + esc(p.author) + '</b><p>' + esc(p.headline) + '</p><time>' + esc(p.when) + '</time></div></header>' +
              '<div class="jb-post__body">' + paras + '</div>' +
              '<div class="jb-post__counts"><span>' + likeCount.toLocaleString('en-US') + ' agreements</span><span>' + p.comments.length + ' ' + (p.comments.length === 1 ? 'comment' : 'comments') + '</span></div>' +
              '<div class="jb-post__acts">' +
                '<button type="button" class="jb-post__btn' + (isLiked ? ' is-on' : '') + '" data-like="' + p.id + '" aria-pressed="' + isLiked + '">' + esc(isLiked ? F.liked : F.like) + '</button>' +
                '<button type="button" class="jb-post__btn' + (open ? ' is-on' : '') + '" data-comments="' + p.id + '" aria-expanded="' + open + '">' + esc(F.comment) + '</button>' +
              '</div>' + commentsHtml + '</article>';
          }).join('');
          feedEl.innerHTML = composer + (cards || '<div class="jb-li-card jb-post"><p class="jb-muted">No posts matched that search.</p></div>');
        }

        function setTab(tab) {
          S.tab = tab;
          var isFeed = tab === 'home';
          root.classList.toggle('is-feed', isFeed);
          bandEl.hidden = isFeed;
          feedEl.hidden = !isFeed;
          listSec.hidden = isFeed;
          paneEl.hidden = isFeed;
          root.querySelectorAll('[data-nav]').forEach(function (b) {
            var on = b.dataset.nav === tab;
            b.classList.toggle('is-active', on);
            if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
          });
          if (isFeed) renderFeed(); else renderList(true);
          scroller.scrollTo({ top: 0, behavior: motion ? 'smooth' : 'auto' });
        }

        /* ------------------------------------------------------------ filtering + the list */
        function visible() {
          var q = S.q.trim().toLowerCase(), w = S.where.trim().toLowerCase();
          var whatDefault = String(C.what).toLowerCase();
          var out = C.jobs.filter(function (j) {
            if (S.railFilter === 'saved' && !has(S.saved, j.id)) return false;
            if (S.railFilter === 'applied' && !has(S.applied, j.id)) return false;
            if (q && q !== whatDefault && (j.title + ' ' + j.company).toLowerCase().indexOf(q) === -1) return false;
            if (w && j.location.toLowerCase().indexOf(w) === -1) return false;
            var f = S.filters;
            if (f.easy && !j.easy) return false;
            if (f.pay && j.facets.pay < parseInt(String(f.pay).replace(/\D/g, ''), 10)) return false;
            if (f.type && j.facets.type !== f.type) return false;
            if (f.level && j.facets.level !== f.level) return false;
            if (f.encouraged && j.facets.encouraged !== f.encouraged) return false;
            if (f.date) { var n = parseInt(String(f.date).replace(/\D/g, ''), 10); if (n === 24) n = 1; if (j.facets.days > n) return false; }
            return true;
          });
          if (S.sort === 'date') out.sort(function (a, b) { return a.facets.days - b.facets.days; });
          if (S.page > 1 && out.length) { var k = ((S.page - 1) * 3) % out.length; out = out.slice(k).concat(out.slice(0, k)); }
          return out;
        }

        function cardHtml(j) {
          if (has(S.hidden, j.id)) {
            return '<li class="jb-card jb-card--hidden" data-id="' + j.id + '"><p>' + esc(C.hidden) + ' <button type="button" class="jb-link" data-undo="' + j.id + '">' + esc(C.undo) + '</button></p></li>';
          }
          var sel = S.selected === j.id, saved = has(S.saved, j.id), applied = has(S.applied, j.id);
          var badges = '';
          if (applied) badges += '<span class="jb-pill jb-pill--applied">' + I.check + esc(C.appliedBadge) + '</span>';
          else if (j.easy) badges += '<span class="jb-pill jb-pill--easy">' + esc(C.easyBadge) + '</span>';
          var tags = '<li class="jb-tag jb-tag--pay">' + I.check + esc(j.salary) + '</li><li class="jb-tag">' + esc(j.type) + '</li>' +
            j.tags.slice(0, 4).map(function (t) { return '<li class="jb-tag">' + esc(t) + '</li>'; }).join('');
          return '<li class="jb-card' + (sel ? ' is-selected' : '') + '" data-id="' + j.id + '">' +
            '<button type="button" class="jb-card__hit" data-pick="' + j.id + '" aria-pressed="' + sel + '" aria-label="' + esc(j.title + ', ' + j.company) + '"></button>' +
            '<div class="jb-card__body">' +
              (badges ? '<div class="jb-card__badges">' + badges + '</div>' : '') +
              (j.isNew ? '<span class="jb-new">' + esc(C.newBadge) + '</span>' : '') +
              '<h2 class="jb-card__title">' + esc(j.title) + '</h2>' +
              '<div class="jb-card__co">' + esc(j.company) + '</div>' +
              '<div class="jb-card__loc">' + esc(j.location) + '</div>' +
              '<ul class="jb-tags">' + tags + '</ul>' +
              (j.urgent ? '<p class="jb-card__urgent">' + I.clock + esc(C.urgent) + '</p>' : '') +
            '</div>' +
            '<div class="jb-card__acts">' +
              '<button type="button" class="jb-act' + (saved ? ' is-on' : '') + '" data-save="' + j.id + '" aria-pressed="' + saved + '" aria-label="' + esc(C.saveLabel) + '" title="' + esc(C.saveLabel) + '">' + (saved ? I.bookmarkFill : I.bookmark) + '</button>' +
              '<button type="button" class="jb-act" data-hide="' + j.id + '" aria-label="' + esc(C.hideLabel) + '" title="' + esc(C.hideLabel) + '">' + I.thumbDown + '</button>' +
            '</div></li>';
        }

        function renderList(keepSel) {
          var list = visible();
          var live = list.filter(function (j) { return !has(S.hidden, j.id); });
          if (!keepSel || !live.some(function (j) { return j.id === S.selected; })) S.selected = live.length ? live[0].id : null;
          var what = S.q.trim() || C.what;
          headEl.innerHTML = '<div class="jb-list__head"><p class="jb-list__q">' + esc(what) + ' ' + esc(C.listHeading) + ' <span class="jb-help" title="' + esc(C.jobDetailsNote) + '">' + I.help + '</span></p>' +
            '<p class="jb-list__sort">' + esc(C.sortBy) + ' ' +
              (S.sort === 'relevance' ? '<b>' + esc(C.sortRelevance) + '</b> - <button type="button" class="jb-link" data-sort="date">' + esc(C.sortDate) + '</button>'
                : '<button type="button" class="jb-link" data-sort="relevance">' + esc(C.sortRelevance) + '</button> - <b>' + esc(C.sortDate) + '</b>') + '</p></div>';
          if (!list.length) {
            cardsEl.innerHTML = '<li class="jb-empty"><p class="jb-empty__t">' + esc(fill(C.noResults, { q: what })) + '</p><p>' + esc(C.noResultsHint) + '</p></li>';
          } else {
            cardsEl.innerHTML = list.map(cardHtml).join('');
          }
          var pages = '';
          for (var p = 1; p <= 5; p++) pages += '<button type="button" class="jb-page' + (p === S.page ? ' is-on' : '') + '" data-page="' + p + '" aria-label="' + esc(fill(C.pageOf, { n: p })) + '"' + (p === S.page ? ' aria-current="page"' : '') + '>' + p + '</button>';
          pagerEl.innerHTML = list.length ? (S.page > 1 ? '<button type="button" class="jb-page jb-page--arrow" data-page="' + (S.page - 1) + '" aria-label="prev">' + I.chevLeft + '</button>' : '') + pages +
            (S.page < 5 ? '<button type="button" class="jb-page jb-page--arrow" data-page="' + (S.page + 1) + '" aria-label="next">' + I.chevRight + '</button>' : '') : '';
          renderPane();
        }

        function selectCard(id) {
          if (S.selected === id && !narrow) return;
          S.selected = id;
          var cards = cardsEl.querySelectorAll('.jb-card');
          for (var i = 0; i < cards.length; i++) {
            var on = cards[i].getAttribute('data-id') === id;
            cards[i].classList.toggle('is-selected', on);
            var hit = cards[i].querySelector('[data-pick]'); if (hit) hit.setAttribute('aria-pressed', String(on));
          }
          renderPane(true);
          if (narrow) { S.paneOpen = true; root.classList.add('is-pane-open'); }
        }

        /* ------------------------------------------------------------ the job pane */
        function stars(r) {
          var full = Math.round(r * 2) / 2, s = '';
          for (var i = 1; i <= 5; i++) s += '<span class="jb-star' + (i <= full ? ' is-on' : (i - 0.5 === full ? ' is-half' : '')) + '">' + I.star + '</span>';
          return s;
        }

        function renderPane(fade) {
          var j = job(S.selected);
          if (!j) { paneEl.innerHTML = ''; paneEl.classList.add('is-empty'); return; }
          paneEl.classList.remove('is-empty');
          var D = j.description || C.description;
          var saved = has(S.saved, j.id), applied = has(S.applied, j.id);
          var hm = j.hiring, peopleNames = C.conversations.slice(0, 3);
          paneEl.innerHTML =
            '<div class="jb-pane__in">' +
            '<button type="button" class="jb-pane__back" data-pane-back>' + I.chevLeft + '<span>' + esc(C.listHeading) + '</span></button>' +
            '<div class="jb-pane__head">' +
              '<h2 class="jb-pane__title">' + esc(j.title) + '</h2>' +
              '<div class="jb-pane__co">' + esc(j.company) + '</div>' +
              '<div class="jb-pane__rating"><span>' + j.rating.toFixed(1) + '</span><span class="jb-stars" aria-label="' + j.rating + '">' + stars(j.rating) + '</span><span class="jb-muted">' + esc(fill(C.reviews, { n: j.reviews.toLocaleString('en-US') })) + '</span></div>' +
              '<div class="jb-pane__loc">' + esc(j.location + (j.zip && j.location.indexOf(j.zip) === -1 ? ' ' + j.zip : '')) + '</div>' +
              '<div class="jb-pane__pay">' + esc(j.salary) + ' -  ' + esc(j.type) + '</div>' +
              '<div class="jb-pane__acts">' +
                (applied ? '<button type="button" class="jb-btn-apply is-applied" disabled>' + I.check + esc(C.applied) + '</button>'
                  : '<button type="button" class="jb-btn-apply" data-apply="' + j.id + '">' + esc(C.apply) + '</button>') +
                '<button type="button" class="jb-sq' + (saved ? ' is-on' : '') + '" data-save="' + j.id + '" aria-pressed="' + saved + '" aria-label="' + esc(C.saveLabel) + '" title="' + esc(C.saveLabel) + '">' + (saved ? I.bookmarkFill : I.bookmark) + '</button>' +
                '<button type="button" class="jb-sq" data-hide="' + j.id + '" aria-label="' + esc(C.hideLabel) + '" title="' + esc(C.hideLabel) + '">' + I.thumbDown + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="jb-pane__body" data-pane-scroll>' +
              '<section class="jb-sec"><h3 class="jb-sec__h">' + esc(C.jobDetails) + '</h3>' +
                detailRow(I.money, esc(j.salary), esc(j.benefits.join(', '))) +
                detailRow(I.clock, esc(j.type), '') +
                detailRow(I.pinFill, '<span class="jb-dloc">' + esc(j.location + (j.zip && j.location.indexOf(j.zip) === -1 ? ' ' + j.zip : '')) + '</span>', '') +
              '</section>' +
              '<section class="jb-sec jb-desc"><h3 class="jb-sec__h">' + esc(C.fullDescription) + '</h3>' +
                '<p>' + esc(D.intro) + '</p>' +
                D.sections.map(function (s) { return '<p><b>' + esc(s.title) + '</b></p><ul>' + s.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>'; }).join('') +
                '<p>' + esc(D.outro) + '</p>' +
              '</section>' +
              '<section class="jb-sec jb-li"><h3 class="jb-li__h">' + esc(C.hiringTeam) + '</h3>' +
                '<div class="jb-person">' + avatar(56) + '<div class="jb-person__txt"><span class="jb-person__name">' + esc(hm.name) + '</span><span class="jb-deg">· 2nd</span><p>' + esc(hm.title) + '</p></div>' +
                '<button type="button" class="jb-btn-li jb-btn-li--ghost" data-message>' + esc(C.message) + '</button></div>' +
              '</section>' +
              '<section class="jb-sec jb-li"><h3 class="jb-li__h">' + esc(C.people) + '</h3>' +
                peopleNames.map(function (p, i) {
                  var pid = j.id + ':' + i, pend = has(S.pending, pid);
                  return '<div class="jb-person jb-person--sm">' + avatar(48) + '<div class="jb-person__txt"><span class="jb-person__name">' + esc(p.name) + '</span><span class="jb-deg">· 2nd</span><p>' + esc(p.line) + '</p></div>' +
                    '<button type="button" class="jb-btn-li jb-btn-li--ghost' + (pend ? ' is-pending' : '') + '" data-connect="' + pid + '"' + (pend ? ' disabled' : '') + '>' + (pend ? I.clock + esc(C.pending) : I.people + esc(C.connect)) + '</button></div>';
                }).join('') +
              '</section>' +
              '<section class="jb-sec jb-li"><h3 class="jb-li__h">' + esc(C.aboutCompany) + '</h3>' +
                '<div class="jb-person">' + logo(56) + '<div class="jb-person__txt"><span class="jb-person__name">' + esc(j.company) + '</span><p>' + esc(fill(C.followers, { n: j.followers })) + '</p></div>' +
                (has(S.following, j.company) ? '<button type="button" class="jb-btn-li jb-btn-li--ghost is-pending" data-follow="' + esc(j.company) + '">' + I.check + esc(C.following) + '</button>'
                  : '<button type="button" class="jb-btn-li jb-btn-li--ghost" data-follow="' + esc(j.company) + '">+ ' + esc(C.follow) + '</button>') + '</div>' +
                '<p class="jb-about">' + esc(C.aboutText) + '</p>' +
              '</section>' +
            '</div></div>';
          var sc = paneEl.querySelector('[data-pane-scroll]');
          sc.onscroll = function () { paneEl.classList.toggle('is-scrolled', sc.scrollTop > 4); };
          if (fade && motion) {
            sc.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
          }
        }
        function detailRow(icon, valueHtml, subText) {
          return '<div class="jb-drow"><span class="jb-drow__ico">' + icon + '</span><div><p class="jb-drow__v">' + valueHtml + '</p>' + (subText ? '<p class="jb-drow__sub">' + subText + '</p>' : '') + '</div></div>';
        }

        /* ------------------------------------------------------------ toasts */
        function toast(text, action) {
          var el = document.createElement('div');
          el.className = 'jb-toast';
          el.setAttribute('role', 'status');
          el.innerHTML = '<span class="jb-toast__ico">' + I.checkCircle + '</span><p>' + esc(text) + (action ? ' <button type="button" class="jb-link jb-link--li">' + esc(action.label) + '</button>' : '') + '</p>' +
            '<button type="button" class="jb-icobtn jb-toast__x" aria-label="Close">' + I.close + '</button>';
          while (toastsEl.children.length > 2) toastsEl.removeChild(toastsEl.firstChild);
          toastsEl.appendChild(el);
          var gone = false;
          function kill() {
            if (gone) return; gone = true;
            el.classList.add('is-out');
            ctx.timeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 180);
          }
          el.querySelector('.jb-toast__x').onclick = kill;
          if (action) el.querySelector('.jb-link').onclick = function () { action.run(); kill(); };
          ctx.timeout(kill, 5000);
        }

        /* ------------------------------------------------------------ chips + menus */
        function closePops() {
          var had = !!S.openChip;
          if (S.openChip) {
            var b = root.querySelector('[data-chip="' + S.openChip + '"]'), p = root.querySelector('[data-pop="' + S.openChip + '"]');
            if (b) b.setAttribute('aria-expanded', 'false');
            if (p) p.hidden = true;
            S.openChip = null;
          }
          return had;
        }
        function openChip(key) {
          var c = C.chips.filter(function (x) { return x.key === key; })[0];
          var pop = root.querySelector('[data-pop="' + key + '"]');
          var cur = S.filters[key];
          pop.innerHTML = '<ul>' + c.options.map(function (o) {
            return '<li><button type="button" role="option" class="jb-opt' + (cur === o ? ' is-on' : '') + '" aria-selected="' + (cur === o) + '" data-opt="' + esc(o) + '" data-optkey="' + key + '">' + esc(o) + '</button></li>';
          }).join('') + '</ul>' + (cur ? '<div class="jb-pop__foot"><button type="button" class="jb-link" data-clear="' + key + '">' + esc(C.undo) + '</button></div>' : '');
          pop.hidden = false;
          root.querySelector('[data-chip="' + key + '"]').setAttribute('aria-expanded', 'true');
          S.openChip = key;
          var first = pop.querySelector('.jb-opt'); if (first) first.focus({ preventScroll: true });
        }
        function paintChip(key) {
          var c = C.chips.filter(function (x) { return x.key === key; })[0];
          var b = root.querySelector('[data-chip="' + key + '"]');
          var v = S.filters[key];
          b.classList.toggle('is-on', !!v);
          if (c.toggle) b.setAttribute('aria-pressed', String(!!v));
          b.querySelector('[data-chip-label]').textContent = (v && !c.toggle) ? v : c.label;
        }
        function openMenu() {
          var M = C.meMenu, P = C.profile;
          var m = $('[data-menu]');
          m.innerHTML = '<div class="jb-menu__me">' + avatar(56) + '<div><b>' + esc(P.name) + '</b><p>' + esc(P.headline) + '</p></div></div>' +
            '<div class="jb-menu__view"><button type="button" class="jb-btn-li jb-btn-li--ghost jb-btn-li--block" data-noop>' + esc(M.view) + '</button></div>' +
            M.sections.map(function (s) {
              return '<div class="jb-menu__sec"><h4>' + esc(s.title) + '</h4>' + s.items.map(function (i) { return '<a href="#" role="menuitem" data-noop>' + esc(i) + '</a>'; }).join('') + '</div>';
            }).join('') +
            '<div class="jb-menu__sec"><a href="#" role="menuitem" data-noop>' + esc(M.signOut) + '</a></div>';
          m.hidden = false; S.menu = true; $('[data-me]').setAttribute('aria-expanded', 'true');
        }

        /* ------------------------------------------------------------ dock */
        function setDock(open) {
          S.dock = open;
          var d = $('[data-dock]');
          d.classList.toggle('is-open', open);
          var t = d.querySelectorAll('[data-dock-toggle]');
          for (var i = 0; i < t.length; i++) t[i].setAttribute('aria-expanded', String(open));
          d.querySelector('.jb-dock__chev').innerHTML = open ? I.chevDown : I.chevUp;
        }

        /* ------------------------------------------------------------ apply modal */
        var modal = null;
        function openApply(id) {
          var j = job(id); if (!j) return;
          var M = C.modal, P = C.profile;
          modal = { job: j, step: 0, returnTo: document.activeElement, answers: { q1: null, years: '' } };
          layer.innerHTML = '<div class="jb-scrim" data-scrim></div><div class="jb-modal" role="dialog" aria-modal="true" aria-labelledby="jb-modal-t">' +
            '<header class="jb-modal__head"><h2 id="jb-modal-t">' + esc(fill(M.title, { company: j.company })) + '</h2><button type="button" class="jb-icobtn" data-modal-x aria-label="Close">' + I.close + '</button></header>' +
            '<div class="jb-modal__body" data-modal-body></div>' +
            '<footer class="jb-modal__foot" data-modal-foot></footer></div>';
          root.classList.add('is-modal');
          paintModal();
          var x = layer.querySelector('[data-modal-x]'); if (x) x.focus({ preventScroll: true });
        }
        function paintModal() {
          var M = C.modal, P = C.profile, j = modal.job, st = modal.step;
          var body = layer.querySelector('[data-modal-body]'), foot = layer.querySelector('[data-modal-foot]');
          if (st === 4) {
            body.innerHTML = '<div class="jb-sent">' + I.checkCircle + '<h3>' + esc(M.sentTitle) + '</h3><p>' + esc(fill(M.sentBody, { company: j.company })) + '</p></div>';
            foot.innerHTML = '<span></span><button type="button" class="jb-btn-li" data-modal-done>' + esc(M.done) + '</button>';
            foot.querySelector('[data-modal-done]').focus({ preventScroll: true });
            return;
          }
          var pct = Math.round(st / 3 * 100);
          var html = '<div class="jb-prog"><div class="jb-prog__bar"><span style="transform:scaleX(' + (pct / 100) + ')"></span></div><span class="jb-prog__n">' + pct + '%</span></div>';
          if (st === 0) {
            html += '<h3 class="jb-modal__h">' + esc(M.contact) + '</h3>' +
              '<div class="jb-person">' + avatar(56) + '<div class="jb-person__txt"><b class="jb-person__name">' + esc(P.name) + '</b><p>' + esc(P.headline) + '</p><p class="jb-muted">' + esc(P.place) + '</p></div></div>' +
              field(M.email, '<select><option>' + esc(M.emailValue) + '</option></select>') +
              field(M.phoneCountry, '<select><option>' + esc(M.phoneCountryValue) + '</option></select>') +
              field(M.phone, '<input type="tel" inputmode="tel" value="(555) 012-3456">');
          } else if (st === 1) {
            html += '<h3 class="jb-modal__h">' + esc(M.resume) + '</h3><p class="jb-muted jb-modal__note">' + esc(M.resumeNote) + '</p>' +
              '<label class="jb-file is-on"><span class="jb-file__tag">PDF</span><span class="jb-file__txt"><b>' + esc(M.resumeFile) + '</b><span class="jb-muted">' + esc(M.resumeMeta) + '</span></span><input type="radio" name="jb-cv" checked></label>';
          } else if (st === 2) {
            var a = modal.answers.q1;
            html += '<h3 class="jb-modal__h">' + esc(M.questions) + '</h3>' +
              '<fieldset class="jb-q"><legend>' + esc(M.questionText) + ' <span class="jb-req">*</span></legend>' +
              '<label class="jb-radio"><input type="radio" name="jb-q1" value="y"' + (a === 'y' ? ' checked' : '') + '><span>' + esc(M.yes) + '</span></label>' +
              '<label class="jb-radio"><input type="radio" name="jb-q1" value="n"' + (a === 'n' ? ' checked' : '') + '><span>' + esc(M.no) + '</span></label></fieldset>' +
              field(M.years, '<input type="text" inputmode="numeric" data-years value="' + esc(modal.answers.years) + '">');
          } else {
            html += '<h3 class="jb-modal__h">' + esc(M.reviewBtn) + '</h3><p class="jb-muted jb-modal__note">' + esc(M.review) + '</p>' +
              '<div class="jb-review"><div class="jb-person">' + avatar(48) + '<div class="jb-person__txt"><b class="jb-person__name">' + esc(P.name) + '</b><p>' + esc(M.emailValue) + '</p></div></div>' +
              '<div class="jb-file"><span class="jb-file__tag">PDF</span><span class="jb-file__txt"><b>' + esc(M.resumeFile) + '</b><span class="jb-muted">' + esc(M.resumeMeta) + '</span></span></div></div>' +
              '<label class="jb-check"><input type="checkbox" checked><span>' + esc(fill(M.follow, { company: j.company })) + '</span></label>';
          }
          html += '<p class="jb-muted jb-modal__req">' + esc(M.required) + '</p>';
          body.innerHTML = html;
          body.scrollTop = 0;
          var nextLabel = st === 2 ? M.reviewBtn : (st === 3 ? M.submit : M.next);
          foot.innerHTML = '<span></span><span class="jb-modal__btns">' + (st > 0 ? '<button type="button" class="jb-btn-li jb-btn-li--ghost" data-modal-back>' + esc(M.back) + '</button>' : '') +
            '<button type="button" class="jb-btn-li" data-modal-next>' + esc(nextLabel) + '</button></span>';
        }
        function field(label, control) {
          return '<label class="jb-field"><span class="jb-field__l">' + esc(label) + ' <span class="jb-req">*</span></span>' + control + '</label>';
        }
        function closeModal(force) {
          if (!modal) return;
          if (!force && modal.step > 0 && modal.step < 4) { confirmDiscard(); return; }
          var back = modal.returnTo;
          var m = layer.querySelector('.jb-modal'), s = layer.querySelector('[data-scrim]');
          modal = null;
          root.classList.remove('is-modal');
          if (motion && m) {
            m.classList.add('is-out'); if (s) s.classList.add('is-out');
            ctx.timeout(function () { if (!modal) layer.innerHTML = ''; }, 160);
          } else layer.innerHTML = '';
          if (back && back.focus && root.contains(back)) back.focus({ preventScroll: true });
        }
        function confirmDiscard() {
          var M = C.modal;
          var d = document.createElement('div');
          d.className = 'jb-confirm';
          d.setAttribute('role', 'alertdialog');
          d.innerHTML = '<div class="jb-confirm__box"><header class="jb-modal__head"><h2>' + esc(M.discardTitle) + '</h2><button type="button" class="jb-icobtn" data-keep aria-label="Close">' + I.close + '</button></header>' +
            '<p class="jb-confirm__p">' + esc(M.discardBody) + '</p><footer class="jb-modal__foot"><span></span><span class="jb-modal__btns"><button type="button" class="jb-btn-li jb-btn-li--ghost" data-discard>' + esc(M.discard) + '</button><button type="button" class="jb-btn-li" data-keep>' + esc(M.keep) + '</button></span></footer></div>';
          layer.appendChild(d);
          d.querySelector('[data-discard]').focus({ preventScroll: true });
        }
        function modalNext() {
          var st = modal.step;
          if (st === 2) {
            var picked = layer.querySelector('input[name="jb-q1"]:checked');
            var yrs = layer.querySelector('[data-years]');
            modal.answers.q1 = picked ? picked.value : null;
            modal.answers.years = yrs ? yrs.value : '';
            var bad = false;
            if (!picked) { layer.querySelector('.jb-q').classList.add('is-bad'); bad = true; }
            if (yrs && !yrs.value.trim()) { yrs.closest('.jb-field').classList.add('is-bad'); bad = true; }
            if (bad) return;
          }
          if (st === 3) {
            if (!has(S.applied, modal.job.id)) S.applied.push(modal.job.id);
            persist();
            renderList(true);
          }
          modal.step = st + 1;
          paintModal();
        }

        /* ------------------------------------------------------------ one delegated click handler */
        ctx.on(root, 'click', function (e) {
          var t = e.target.closest('button, a, [data-pick]');
          if (!t || !root.contains(t)) return;
          var d = t.dataset;
          if (t.tagName === 'A') e.preventDefault();

          if (d.nav) {
            closePops();
            if (d.nav === 'messaging') { setDock(!S.dock); return; }
            setTab(d.nav); return;
          }
          if (d.rail) {
            closePops();
            S.railFilter = d.rail;
            S.page = 1;
            setTab('jobs');
            root.querySelectorAll('[data-rail]').forEach(function (b) { b.classList.toggle('is-on', b.dataset.rail === d.rail); });
            return;
          }
          if (d.like) { toggle(S.liked, d.like); renderFeed(); return; }
          if (d.comments) { toggle(S.openComments, d.comments); renderFeed(); return; }
          if (d.conv != null) { S.activeConv = Number(d.conv); renderDock(); return; }
          if (t.hasAttribute('data-conv-back')) { S.activeConv = null; renderDock(); return; }
          if (d.pick) { closePops(); selectCard(d.pick); return; }
          if (d.save) {
            var on = toggle(S.saved, d.save); persist();
            var cardBtn = cardsEl.querySelector('[data-save="' + d.save + '"]');
            var paneBtn = paneEl.querySelector('[data-save="' + d.save + '"]');
            [cardBtn, paneBtn].forEach(function (b) { if (!b) return; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.innerHTML = on ? I.bookmarkFill : I.bookmark; });
            toast(on ? C.savedToast : C.unsavedToast, on ? { label: C.view, run: function () {} } : null);
            return;
          }
          if (d.hide) {
            S.hidden.push(d.hide);
            var wasSel = S.selected === d.hide;
            var li = cardsEl.querySelector('.jb-card[data-id="' + d.hide + '"]');
            if (li) { var tmp = document.createElement('ul'); tmp.innerHTML = cardHtml(job(d.hide)); li.parentNode.replaceChild(tmp.firstChild, li); }
            if (wasSel) {
              var live = visible().filter(function (j) { return !has(S.hidden, j.id); });
              S.selected = live.length ? live[0].id : null;
              selectCard(S.selected);
              if (narrow) setPane(false);
            }
            return;
          }
          if (d.undo) {
            S.hidden.splice(S.hidden.indexOf(d.undo), 1);
            var hl = cardsEl.querySelector('.jb-card[data-id="' + d.undo + '"]');
            if (hl) { var tu = document.createElement('ul'); tu.innerHTML = cardHtml(job(d.undo)); hl.parentNode.replaceChild(tu.firstChild, hl); }
            return;
          }
          if (d.sort) { S.sort = d.sort; renderList(false); return; }
          if (d.page) { S.page = parseInt(d.page, 10); renderList(false); scroller.scrollTo({ top: 0, behavior: motion ? 'smooth' : 'auto' }); return; }
          if (d.chip) {
            var c = C.chips.filter(function (x) { return x.key === d.chip; })[0];
            if (c.toggle) { closePops(); S.filters[d.chip] = !S.filters[d.chip]; paintChip(d.chip); S.page = 1; renderList(false); return; }
            var was = S.openChip === d.chip; closePops(); if (!was) openChip(d.chip); return;
          }
          if (d.optkey) {
            S.filters[d.optkey] = S.filters[d.optkey] === d.opt ? null : d.opt;
            var k = d.optkey; closePops(); paintChip(k); S.page = 1; renderList(false);
            var cb = root.querySelector('[data-chip="' + k + '"]'); if (cb) cb.focus({ preventScroll: true });
            return;
          }
          if (d.clear) { var ck = d.clear; S.filters[ck] = null; closePops(); paintChip(ck); renderList(false); return; }
          if (t.hasAttribute('data-me')) { var wasM = S.menu; closePops(); if (!wasM) openMenu(); return; }
          if (t.hasAttribute('data-dock-toggle')) { setDock(!S.dock); return; }
          if (t.hasAttribute('data-message')) { setDock(true); return; }
          if (d.connect) {
            if (!has(S.pending, d.connect)) S.pending.push(d.connect);
            t.disabled = true; t.classList.add('is-pending'); t.innerHTML = I.clock + esc(C.pending);
            toast(C.connectToast); return;
          }
          if (d.follow) {
            var f = toggle(S.following, d.follow);
            t.classList.toggle('is-pending', f);
            t.innerHTML = f ? I.check + esc(C.following) : '+ ' + esc(C.follow);
            if (f) toast(C.followToast);
            return;
          }
          if (d.apply) { closePops(); openApply(d.apply); return; }
          if (t.hasAttribute('data-pane-back')) { setPane(false); return; }
          if (t.hasAttribute('data-modal-x')) { closeModal(false); return; }
          if (t.hasAttribute('data-modal-next')) { modalNext(); return; }
          if (t.hasAttribute('data-modal-back')) { modal.step = Math.max(0, modal.step - 1); paintModal(); return; }
          if (t.hasAttribute('data-modal-done')) { closeModal(true); return; }
          if (t.hasAttribute('data-discard')) { closeModal(true); return; }
          if (t.hasAttribute('data-keep')) { var cf = layer.querySelector('.jb-confirm'); if (cf) cf.parentNode.removeChild(cf); var nx = layer.querySelector('[data-modal-next]'); if (nx) nx.focus({ preventScroll: true }); return; }
          if (t.hasAttribute('data-home')) { setTab('home'); return; }
        });

        ctx.on(root, 'submit', function (e) {
          if (e.target.hasAttribute('data-post-form')) {
            e.preventDefault();
            var inp = e.target.querySelector('[data-post-input]');
            var txt = inp ? inp.value.trim() : '';
            if (!txt) return;
            S.posts.unshift({
              id: 'p-' + Date.now(), author: C.profile.name, headline: C.profile.headline,
              when: 'Just now', likes: 1, body: txt, comments: []
            });
            renderFeed();
            toast('Post shared to your workshop feed.');
            return;
          }
          if (e.target.hasAttribute('data-msg-form')) {
            e.preventDefault();
            var idx = S.activeConv;
            if (idx == null) return;
            var minp = e.target.querySelector('[data-msg-input]');
            var mtxt = minp ? minp.value.trim() : '';
            if (!mtxt) return;
            S.threads[idx].push({ from: 'me', text: mtxt, when: 'Just now' });
            renderDock();
            var c = C.conversations[idx];
            if (c && c.reply && !(S.replied || (S.replied = {}))[idx]) {
              S.replied[idx] = true;
              ctx.timeout(function () {
                S.threads[idx].push({ from: 'them', text: c.reply, when: 'Just now' });
                renderDock();
              }, 650);
            }
            return;
          }
          if (e.target.hasAttribute('data-comment-form')) {
            e.preventDefault();
            var pid = e.target.getAttribute('data-comment-form');
            var cin = e.target.querySelector('[data-comment-in]');
            var ctxt = cin ? cin.value.trim() : '';
            if (!ctxt) return;
            for (var i = 0; i < S.posts.length; i++) {
              if (S.posts[i].id === pid) {
                S.posts[i].comments.push({ author: C.profile.name, headline: C.profile.headline, text: ctxt });
                break;
              }
            }
            renderFeed();
          }
        });

        ctx.on(root, 'change', function (e) {
          if (e.target.name === 'jb-q1') { var q = layer.querySelector('.jb-q'); if (q) q.classList.remove('is-bad'); }
        });
        ctx.on(root, 'input', function (e) {
          if (e.target.hasAttribute('data-years')) { var f = e.target.closest('.jb-field'); if (f) f.classList.remove('is-bad'); }
          if (e.target.hasAttribute('data-msg-search')) {
            var qm = e.target.value.trim().toLowerCase();
            root.querySelectorAll('[data-conv-item]').forEach(function (li) {
              li.hidden = !!(qm && li.getAttribute('data-conv-text').indexOf(qm) === -1);
            });
          }
        });
        ctx.on(layer, 'pointerdown', function (e) { if (e.target.hasAttribute('data-scrim')) closeModal(false); });

        ctx.on($('[data-search]'), 'submit', function (e) {
          e.preventDefault();
          S.q = $('[data-q]').value; S.where = $('[data-where]').value; S.page = 1;
          closePops(); renderList(false);
        });
        ctx.on($('[data-topq]'), 'keydown', function (e) {
          if (e.key !== 'Enter') return;
          $('[data-q]').value = e.target.value; S.q = e.target.value; S.page = 1;
          if (S.tab === 'home') renderFeed(); else renderList(false);
        });

        ctx.on(document, 'pointerdown', function (e) {
          if (!root.contains(e.target)) return;
          if (e.target.closest('.jb-chipwrap') || e.target.closest('.jb-nav__me')) return;
          closePops();
        });

        ctx.on(window, 'keydown', function (e) {
          if (e.key !== 'Escape') return;
          var cf = layer.querySelector('.jb-confirm');
          if (cf) { e.preventDefault(); cf.parentNode.removeChild(cf); return; }
          if (modal) { e.preventDefault(); closeModal(false); return; }
          if (S.openChip || S.menu) {
            e.preventDefault();
            var k = S.openChip; closePops();
            var b = k ? root.querySelector('[data-chip="' + k + '"]') : $('[data-me]'); if (b) b.focus({ preventScroll: true });
            return;
          }
          if (narrow && S.paneOpen) { e.preventDefault(); setPane(false); return; }
          if (S.dock) { e.preventDefault(); setDock(false); }
        });

        /* ------------------------------------------------------------ size */
        var narrow = false;
        function setPane(open) {
          S.paneOpen = open;
          root.classList.toggle('is-pane-open', open);
        }
        ctx.onResize(function (size) {
          var w = size.width, h = size.height;
          root.style.setProperty('--jb-h', h + 'px');
          root.dataset.size = w >= 1240 ? 'wide' : (w >= 900 ? 'mid' : 'narrow');
          var n = w < 900;
          if (n !== narrow) { narrow = n; if (!narrow) setPane(false); }
        });

        renderDock();
        setTab('home');
        C.chips.forEach(function (c) { if (S.filters[c.key]) paintChip(c.key); });
      }
    }
  });
})();
