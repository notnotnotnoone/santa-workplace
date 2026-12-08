/*
 * apps/clausbook/sites/sleddit/app.js: Sleddit (sleddit.np), where anonymous workshop elves vent.
 *
 * A straight-faced forum in Reddit's layout: header with search, community list on the left, the feed in the
 * middle, community card and rules on the right, and a full thread view with nested comments. The content
 * carries the joke, and every word of it lives in copy.js (SLEDDIT_COPY).
 *
 * Votes, the visitor's posts and comments, and joined communities persist through ctx.store. Nothing leaves
 * the page.
 *
 * Plugging into a browser (ClausBook's Sleighfari): window.SLEDDIT_SITE.mount(el, ctx) draws the whole site
 * into any element carrying the class "app-sleddit". The layout follows that element's width, not the screen's.
 *
 * Core owns Escape (putting the App down) and the top-left corner. Escape while the modal, a menu, the search
 * list, the drawer or a comment box is open closes just that, with preventDefault so the desk keeps the App up.
 */
(function () {
  'use strict';

  var ID = 'sleddit';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Number(n).toLocaleString('en-US'); }

  /* ------------------------------------------------------------------ icons (20px grid, stroked) */

  function svg(body, vb) { return '<svg viewBox="' + (vb || '0 0 20 20') + '" aria-hidden="true" focusable="false">' + body + '</svg>'; }
  function line(d, w) {
    return svg('<path fill="none" stroke="currentColor" stroke-width="' + (w || 1.5) + '" stroke-linecap="round" stroke-linejoin="round" d="' + d + '"/>');
  }
  var ARROW = 'M10 2.3 17.4 9.6c.3.3.1.9-.4.9h-3v4.7c0 1.4-1.1 2.5-2.5 2.5h-3C7.1 17.7 6 16.6 6 15.2v-4.7H3c-.5 0-.7-.6-.4-.9z';
  var I = {
    up: svg('<path class="sd-arrow" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="' + ARROW + '"/>'),
    down: svg('<path class="sd-arrow" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="' + ARROW + '" transform="rotate(180 10 10)"/>'),
    comment: line('M10 2.5a7.5 7.5 0 0 1 0 15H3.2c-.5 0-.7-.5-.4-.9l1.4-1.6A7.5 7.5 0 0 1 10 2.5z'),
    award: line('M10 2.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM6.8 11.6 5.5 17.5 10 15.4l4.5 2.1-1.3-5.9'),
    share: line('M11.5 3.5 17.5 9l-6 5.5v-3.2c-4.3 0-7 1.5-9 5 .2-5.2 3-9.1 9-9.6z'),
    more: svg('<g fill="currentColor"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></g>'),
    search: line('M8.8 2.8a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm4.4 10.4 4 4', 1.7),
    plus: line('M10 3.5v13M3.5 10h13', 1.7),
    bell: line('M10 2.5a5.2 5.2 0 0 0-5.2 5.2v3.1L3 14h14l-1.8-3.2V7.7A5.2 5.2 0 0 0 10 2.5zM8 16.6a2.1 2.1 0 0 0 4 0'),
    menu: line('M2.5 5h15M2.5 10h15M2.5 15h15', 1.6),
    home: line('M3 8.6 10 2.8l7 5.8v8.6h-4.6v-4.6H7.6v4.6H3z'),
    popular: line('M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM6.5 13.5l7-7M8 6.5h5.5V12'),
    hot: line('M10.4 2.5c.6 2.8 5.1 4.6 5.1 9.2a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2-4.4.1 1.500.800 2.4 1.9 2.7-.6-2.8.2-5.6 2-7.500z'),
    fresh: line('m10 2.5 1.9 1.7 2.5-.4.9 2.4 2.2 1.300-.800 2.5.800 2.5-2.2 1.300-.900 2.4-2.5-.400-1.900 1.700-1.9-1.700-2.5.400-.900-2.4-2.2-1.300.800-2.5-.800-2.500 2.2-1.300.900-2.400 2.5.400zM7.500 10h5'),
    top: line('M4 17V11h3v6M8.500 17V3h3v14M13 17V8h3v9M2.500 17.200h15'),
    card: line('M3 3.5h14v5.500H3zM3 11h14v5.500H3z'),
    compact: line('M3 5h14M3 10h14M3 15h14'),
    down2: line('m5 7.500 5 5 5-5', 1.7),
    back: line('M17 10H3.500M9 4.500 3.500 10 9 15.500', 1.7),
    close: line('m5 5 10 10M15 5 5 15', 1.7),
    minus: line('M10 2.500a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15zM6.500 10h7', 1.4),
    expand: line('M10 2.500a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15zM6.500 10h7M10 6.500v7', 1.4),
    pin: svg('<path fill="currentColor" d="M7 2h6l-.800 1.800.300 4.700 2.8 2.700v1.500h-4.500V17L10 19l-.800-2v-4.300H4.700v-1.500l2.800-2.700.300-4.700z"/>'),
    user: line('M10 3a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM3.500 17.500c.500-3.300 3.200-5 6.500-5s6 1.700 6.500 5'),
    eyeoff: line('M3 3l14 14M8.200 4.800c.600-.100 1.200-.200 1.800-.200 4 0 6.800 3.400 7.800 5.400-.400.800-1.100 1.800-2.100 2.700M12.300 14.900c-.700.300-1.500.500-2.300.500-4 0-6.800-3.400-7.800-5.400.600-1.200 1.800-2.800 3.600-4'),
    trash: line('M3.500 5.500h13M8 5.500V3h4v2.500M5 5.500l.800 11.500h8.400L15 5.500M8.500 8.500v5.500M11.500 8.500v5.500'),
    link: line('M8.500 11.500l3-3M7 9l-2.500 2.500a2.800 2.800 0 0 0 4 4L11 13M13 11l2.500-2.500a2.800 2.800 0 0 0-4-4L9 7'),
    rules: line('M5 2.500h10v15H5zM7.500 6.500h5M7.500 10h5M7.500 13.500h3'),
    homefill: svg('<path fill="currentColor" d="M10 2.2 2.4 8.5v9.1h5.2v-5h4.8v5h5.2V8.5z"/>'),
    repost: line('M4.500 9a5.500 5.500 0 0 1 9.600-3.200L15.500 7.200M15.500 3.500v3.700h-3.700M15.500 11a5.500 5.500 0 0 1-9.600 3.200L4.500 12.800M4.500 16.500v-3.700h3.700'),
    chat: svg('<path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M10 2.500a7.500 7.500 0 0 1 0 15H3.2c-.5 0-.7-.5-.4-.9l1.4-1.6A7.5 7.5 0 0 1 10 2.500z"/><g fill="currentColor"><circle cx="6.800" cy="10" r="1.100"/><circle cx="10" cy="10" r="1.100"/><circle cx="13.200" cy="10" r="1.100"/></g>'),
    createbox: line('M6 3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM10 7v6M7 10h6'),
    horn: line('M3.500 8v4H6l7 3.500v-11L6 8zM6 12l1 4.500h2L8.500 12.800M15.500 8a3 3 0 0 1 0 4'),
    globe: line('M10 2.500a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15zM2.500 10h15M10 2.500c-4 4.500-4 10.500 0 15M10 2.500c4 4.500 4 10.500 0 15')
  };

  /* The mascot: an elf cousin of a certain alien, white on the brand disc. */
  var MARK = svg(
    '<circle class="sd-mk-disc" cx="16" cy="16" r="16"/>' +
    '<path class="sd-mk-wire" fill="none" stroke-width="1.5" stroke-linecap="round" d="M16 13c0-5 2.500-7.500 6.500-6.500"/>' +
    '<circle class="sd-mk-face" cx="23.600" cy="7" r="2.600"/>' +
    '<path class="sd-mk-face" d="M7.500 17.500 2.500 11.500c3.800-.300 6.800 1 8.400 3.100zM24.500 17.500l5-6c-3.800-.300-6.800 1-8.400 3.100z"/>' +
    '<ellipse class="sd-mk-face" cx="16" cy="20" rx="10" ry="7.600"/>' +
    '<g class="sd-mk-eyes"><circle class="sd-mk-eye" cx="12.200" cy="19" r="1.900"/><circle class="sd-mk-eye" cx="19.800" cy="19" r="1.900"/></g>' +
    '<path class="sd-mk-smile" fill="none" stroke-width="1.200" stroke-linecap="round" d="M12.500 23.200c2.200 1.500 4.800 1.500 7 0"/>', '0 0 32 32');

  /* "sleddit", drawn so it looks the same on every machine. */
  var WORDMARK = svg(
    '<g fill="none" stroke="currentColor" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M13.500 12.500c-1.200-1.400-2.800-2-4.600-2-2.400 0-4.200 1.200-4.200 3.100 0 4.300 9.200 2.400 9.200 6.900 0 2.100-2 3.400-4.600 3.400-2.100 0-3.800-.700-5-2.100"/>' +
    '<path d="M20.500 3.500v20"/>' +
    '<path d="M27.500 17h11.600c0-3.800-2.400-6.500-5.800-6.500s-5.900 2.800-5.900 6.700 2.600 6.700 6.200 6.700c1.900 0 3.500-.600 4.700-1.800"/>' +
    '<path d="M56.500 3.500v20M56.500 17.200c0-3.900-2.4-6.7-5.600-6.700s-5.600 2.800-5.600 6.700 2.400 6.700 5.600 6.700 5.6-2.8 5.600-6.7z"/>' +
    '<path d="M74.500 3.500v20M74.500 17.200c0-3.900-2.4-6.7-5.6-6.7s-5.6 2.8-5.6 6.7 2.4 6.7 5.6 6.7 5.6-2.8 5.6-6.7z"/>' +
    '<path d="M82 11v12.500M89.500 5.500v13c0 3.2 1.6 5 4.8 5M89.500 11h4.8"/>' +
    '</g><circle fill="currentColor" cx="82" cy="4.600" r="2.600"/>', '0 0 98 28');

  var COMMUNITY_GLYPH = {
    AITA_NorthPole: 'M10 4v11M6.500 15.500h7M4.500 6.500h11M4.500 6.500 2.800 11h3.400zM15.500 6.500 13.800 11h3.400z',
    WorkshopConfessions: 'M5.500 9h9v7h-9zM7.200 9V7a2.800 2.800 0 0 1 5.600 0v2M10 11.800v1.700',
    SantaComplaints: 'M4 8.500v3h2.500l7 3.500v-10l-7 3.500zM6.500 11.800l1 4h2l-.8-3.200M15.800 8.200a2.600 2.600 0 0 1 0 3.600',
    ReindeerSpotting: 'M10 16.500v-4.500M10 12C7 11.500 5.500 9 5.500 4M5.800 8 3.500 6.500M7.500 10.700 7.8 7.5M10 12c3-.5 4.500-3 4.500-8M14.200 8l2.3-1.500M12.500 10.700l-.3-3.200',
    SleighTech: 'M4 6h2.500l2 5h6l1.5-4M7 11v3M13.500 11v3M3 14.5h11.500c2 0 2.5-1 2.5-2.500'
  };
  function commIcon(name, size) {
    var d = COMMUNITY_GLYPH[name];
    return '<span class="sd-comm sd-comm--' + esc(name) + '" style="--s:' + size + 'px">' + (d ? line(d, 1.5) : MARK) + '</span>';
  }

  /* A little elf-head avatar, coloured from the username. */
  function avatar(name, size) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 997;
    return '<span class="sd-ava sd-ava--' + (h % 8) + '" style="--s:' + size + 'px">' + svg(
      '<path class="sd-ava__hat" d="M6 12.500C6.500 6 10 2.500 16.500 3.500c-2 1-2.300 2.5-2 4 .3 1.700.3 3.3-.5 5z"/>' +
      '<path class="sd-ava__skin" d="M5.500 13.500 1.500 10c2.500-.6 4.5.2 5.600 1.600zM14.500 13.500l4-3.500c-2.500-.6-4.5.2-5.6 1.600z"/>' +
      '<ellipse class="sd-ava__skin" cx="10" cy="14.500" rx="5.500" ry="4.800"/>' +
      '<circle class="sd-ava__eye" cx="8" cy="14" r="1"/><circle class="sd-ava__eye" cx="12" cy="14" r="1"/>') + '</span>';
  }

  var FLAIR = {
    'Moral Dilemma': 'gold', 'PINNED · SAFETY': 'red', 'Pay Transparency': 'green', 'Hardware Review': 'blue',
    'ATC Drama': 'orange', 'Petty Compliance': 'teal', 'Confession': 'ink', 'Breakroom Crime': 'pink',
    'Conspiracy': 'slate', 'Athletics': 'sky'
  };

  /* Hours since posting, from "54m ago" / "2h ago" / "1d ago". */
  function hours(time) {
    var m = /(\d+)\s*([mhd])/.exec(time || '');
    if (!m) return 0;
    return m[2] === 'm' ? m[1] / 60 : m[2] === 'd' ? m[1] * 24 : +m[1];
  }
  function ago(at) {
    var m = Math.floor((Date.now() - at) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + 'm ago';
    if (m < 1440) return Math.floor(m / 60) + 'h ago';
    return Math.floor(m / 1440) + 'd ago';
  }

  function mount(root, ctx) {
    var alive = true;
    ctx.cleanup(function () { alive = false; });

    root.innerHTML = '';
    if (window.SLEDDIT_COPY) return start(window.SLEDDIT_COPY);
    var script = document.createElement('script');
    script.src = 'apps/clausbook/sites/' + ID + '/copy.js';
    script.onload = function () { if (alive && window.SLEDDIT_COPY) start(window.SLEDDIT_COPY); };
    script.onerror = function () { if (alive) root.innerHTML = '<p class="sd-missing">copy.js is missing from apps/clausbook/sites/sleddit/.</p>'; };
    root.appendChild(script);

    function start(C) {
      var ME = C.user;
      var still = ctx.env.reducedMotion;
      ctx.window.setTitle(C.site);

      var saved = ctx.store.get('state', null) || {};
      var S = {
        votes: obj(saved.votes),
        posts: arr(saved.posts),
        comments: arr(saved.comments),
        joined: arr(saved.joined),
        awards: arr(saved.awards),
        recent: arr(saved.recent),   // communities visited, newest first
        seen: arr(saved.seen),       // posts opened, newest first
        cq: '',                      // "Search Comments"
        unscoped: false,             // the visitor removed the community chip from the search bar
        compact: !!saved.compact,
        view: { type: 'feed', sub: null },
        sort: 'hot', csort: 'best', q: '',
        hidden: [], collapsed: {},
        feedTop: 0,
        read: false
      };
      function obj(o) { return o && typeof o === 'object' ? o : {}; }
      function arr(a) { return Array.isArray(a) ? a.slice() : []; }
      function has(list, v) { return list.indexOf(v) !== -1; }
      function toggle(list, v) { var i = list.indexOf(v); if (i === -1) list.push(v); else list.splice(i, 1); return i === -1; }
      function persist() {
        ctx.store.set('state', { votes: S.votes, posts: S.posts, comments: S.comments, joined: S.joined, awards: S.awards, compact: S.compact, recent: S.recent, seen: S.seen });
      }

      /* ------------------------------------------------------------ data */

      function allPosts() { return S.posts.concat(C.posts); }
      function post(id) { return allPosts().filter(function (p) { return p.id === id; })[0] || null; }
      function community(name) { return C.communities.filter(function (c) { return c.name === name; })[0] || null; }
      function mine(p) { return !!p.at; }
      function timeOf(x) { return x.at ? ago(x.at) : x.time; }
      function ageOf(x) { return x.at ? (Date.now() - x.at) / 3600000 - 1e6 : hours(x.time); }
      function vote(id) { return S.votes[id] || 0; }
      function score(x) { return (x.score || 0) + vote(x.id); }
      function pinned(p) { return /^PINNED/.test(p.flair || ''); }

      /* A post's comments: the approved thread plus anything the visitor added (newest of theirs first). */
      function thread(p) {
        var extra = S.comments.filter(function (c) { return c.post === p.id; });
        function build(list, parent) {
          var own = extra.filter(function (c) { return c.parent === parent; }).reverse();
          var all = own.concat(list);
          if (S.csort === 'new') all = all.slice().sort(function (a, b) { return ageOf(a) - ageOf(b); });
          if (S.csort === 'top') all = all.slice().sort(function (a, b) { return score(b) - score(a); });
          return all.map(function (c) {
            return { c: c, replies: build(c.replies || [], c.id) };
          });
        }
        return build(p.comments || [], null);
      }
      function size(nodes) { return nodes.reduce(function (n, x) { return n + 1 + size(x.replies); }, 0); }
      function commentCount(p) { return size(thread(p)); }

      function matches(p, q) {
        var words = [p.title, p.body, p.author, p.sub, p.flair];
        (function dig(list) { list.forEach(function (n) { words.push(n.c.text, n.c.author); dig(n.replies); }); })(thread(p));
        return words.join(' ').toLowerCase().indexOf(q.toLowerCase()) !== -1;
      }

      function feed() {
        var v = S.view;
        var list = allPosts().filter(function (p) {
          if (has(S.hidden, p.id)) return false;
          if (v.type === 'profile') return mine(p);
          if (v.sub && p.sub !== v.sub) return false;
          if (v.sub && !S.q && pinned(p)) return false;       // pins live in Community highlights
          return !S.q || matches(p, S.q);
        });
        function heat(p) {
          if (mine(p)) return 1e12 + p.at;                    // the visitor's own fresh posts lead
          return score(p) / Math.pow(hours(p.time) + 2, 1.2);
        }
        return list.sort(function (a, b) {
          if (S.sort === 'top') return score(b) - score(a);
          if (S.sort === 'new') return ageOf(a) - ageOf(b);
          return heat(b) - heat(a);
        });
      }

      /* ------------------------------------------------------------ the page skeleton */

      root.innerHTML =
        '<div class="sd-app' + (still ? ' sd-still' : '') + '">' +
          '<header class="sd-top">' +
            '<div class="sd-top__left">' +
              '<button class="sd-iconbtn sd-burger" data-act="drawer" aria-label="Open navigation">' + I.menu + '</button>' +
              '<button class="sd-brand" data-act="home" aria-label="' + esc(C.site) + ' home">' +
                '<span class="sd-brand__mark">' + MARK + '</span><span class="sd-brand__word">' + WORDMARK + '</span></button>' +
            '</div>' +
            '<div class="sd-search">' +
              '<form class="sd-search__box" data-form="search" role="search">' +
                '<span class="sd-search__lead" data-lead></span>' +
                '<input type="text" data-search autocomplete="off" spellcheck="false" aria-label="Search" placeholder="' + esc(C.search) + '">' +
                '<button type="button" class="sd-search__x" data-act="clearsearch" aria-label="Clear search" hidden>' + I.close + '</button>' +
              '</form>' +
              '<div class="sd-suggest" data-suggest hidden></div>' +
            '</div>' +
            '<div class="sd-top__right">' +
              '<button class="sd-iconbtn sd-chat" data-act="chat" aria-label="Chat">' + I.chat + '</button>' +
              '<button class="sd-create" data-act="compose">' + I.createbox + '<span>Create</span></button>' +
              '<button class="sd-iconbtn sd-bell" data-act="notes" aria-label="Notifications">' + I.bell + '<span class="sd-badge" data-badge hidden></span></button>' +
              '<button class="sd-me" data-act="menu-me" aria-label="Open user menu">' + avatar(ME, 32) + '<span class="sd-me__dot"></span></button>' +
            '</div>' +
          '</header>' +
          '<div class="sd-body">' +
            '<div class="sd-scrim" data-act="closedrawer"></div>' +
            '<nav class="sd-nav" data-nav aria-label="Communities">' + nav() + '</nav>' +
            '<button class="sd-collapse" data-act="navtoggle" aria-label="Toggle navigation">' + I.menu + '</button>' +
            '<div class="sd-scroll" data-scroll>' +
              '<div class="sd-page">' +
                '<div class="sd-banner" data-banner></div>' +
                '<main class="sd-main" data-main></main>' +
                '<aside class="sd-rail" data-rail aria-label="About this community"></aside>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sd-layer" data-layer></div>' +
          '<div class="sd-toasts" data-toasts aria-live="polite"></div>' +
        '</div>';

      var $ = function (sel) { return root.querySelector(sel); };
      var app = $('.sd-app');
      // Full screen on the desk, core's Put down control covers the header's corner. In a window or a browser it doesn't.
      if (root === ctx.root && root.closest('.stage')) app.classList.add('sd-cornered');
      var scroller = $('[data-scroll]');
      var main = $('[data-main]');
      var rail = $('[data-rail]');
      var banner = $('[data-banner]');
      var layer = $('[data-layer]');
      var search = $('[data-search]');
      var suggest = $('[data-suggest]');
      var menu = null;    // the open popover: { el, anchor }
      var modal = null;   // the open dialog element

      function navItem(act, key, icon, text, extra) {
        return '<button class="sd-nav__item" data-act="' + act + '" data-key="' + esc(key) + '"' + (extra || '') + '>' + icon + '<span>' + esc(text) + '</span></button>';
      }
      function navSub(name, key) { return navItem('sub', key, commIcon(name, 32), 'r/' + name, ' data-sub="' + esc(name) + '"'); }
      function navHead(text) { return '<button class="sd-nav__head" data-act="fold" aria-expanded="true">' + text + I.down2 + '</button>'; }
      function nav() {
        return '<div class="sd-nav__group">' +
            navItem('home', 'all', '<i><span class="sd-off">' + I.home + '</span><span class="sd-on">' + I.homefill + '</span></i>', 'All') +
            navItem('popular', 'popular', '<i>' + I.popular + '</i>', 'Popular') +
            navItem('compose', 'create', '<i>' + I.plus + '</i>', 'Create Post') +
          '</div>' +
          '<div class="sd-nav__group" data-recent hidden>' + navHead('Recent') + '<div class="sd-nav__fold"></div></div>' +
          '<div class="sd-nav__group">' + navHead('Communities') +
            '<div class="sd-nav__fold">' + C.communities.map(function (c) { return navSub(c.name, c.name); }).join('') + '</div>' +
          '</div>' +
          '<div class="sd-nav__group">' +
            '<p class="sd-online"><span class="sd-dot"></span>' + esc(C.online) + '</p>' +
          '</div>';
      }
      function renderRecent() {
        var group = $('[data-recent]');
        var list = S.recent.filter(community);
        group.hidden = !list.length;
        group.querySelector('.sd-nav__fold').innerHTML = list.map(function (name) { return navSub(name, 'recent'); }).join('');
      }

      /* The community the search bar is scoped to, if any. */
      function scope() {
        if (S.unscoped) return null;
        if (S.view.type === 'post') return (post(S.view.id) || {}).sub || null;
        return S.view.sub || null;
      }
      function syncScope() {
        var name = scope();
        $('.sd-search__box').classList.toggle('is-scoped', !!name);
        $('[data-lead]').innerHTML = name
          ? I.search + '<span class="sd-chip">' + commIcon(name, 20) + 'r/' + esc(name) +
              '<button type="button" data-act="unscope" aria-label="Search all of ' + esc(C.site) + '">' + I.close + '</button></span>'
          : '<span class="sd-search__mark">' + MARK + '</span>';
        search.placeholder = name ? 'Search in r/' + name : C.search;
      }

      /* ------------------------------------------------------------ pieces */

      function voter(x, plain) {
        var v = vote(x.id);
        return '<div class="sd-vote' + (plain ? ' sd-vote--plain' : '') + '" data-vid="' + esc(x.id) + '" data-v="' + v + '">' +
          '<button class="sd-vote__up" data-act="up" aria-label="Upvote" aria-pressed="' + (v === 1) + '">' + I.up + '</button>' +
          '<span class="sd-score"><b>' + num(score(x)) + '</b></span>' +
          '<button class="sd-vote__down" data-act="down" aria-label="Downvote" aria-pressed="' + (v === -1) + '">' + I.down + '</button>' +
        '</div>';
      }
      function flair(p) {
        if (!p.flair) return '';
        return '<span class="sd-flair sd-flair--' + (FLAIR[p.flair] || 'slate') + '">' + esc(p.flair) + '</span>';
      }
      function repostInner(on) { return I.repost + (on ? '<span>1</span>' : ''); }
      function actions(p, inThread) {
        var on = has(S.awards, p.id);
        return '<div class="sd-actions">' + voter(p) +
          '<button class="sd-pill" data-act="' + (inThread ? 'jump' : 'open') + '" aria-label="Comments">' + I.comment + '<span data-count="' + esc(p.id) + '">' + num(commentCount(p)) + '</span></button>' +
          '<button class="sd-pill sd-pill--repost" data-act="repost" aria-pressed="' + on + '" aria-label="Crosspost">' + repostInner(on) + '</button>' +
          '<button class="sd-pill" data-act="share">' + I.share + '<span>Share</span></button>' +
        '</div>';
      }
      function joinButton(name, cls) {
        var on = has(S.joined, name);
        return '<button class="sd-join ' + (cls || '') + '" data-act="join" data-sub="' + esc(name) + '" aria-pressed="' + on + '">' + (on ? 'Joined' : 'Join') + '</button>';
      }

      function card(p, i) {
        var inSub = !!S.view.sub;
        return '<div class="sd-post" data-post="' + esc(p.id) + '" style="--i:' + Math.min(i, 6) + '">' +
          '<article class="sd-card">' +
            '<div class="sd-meta">' +
              (inSub
                ? avatar(p.author, 24) + '<span class="sd-meta__sub">u/' + esc(p.author) + '</span>'
                : '<button class="sd-meta__link" data-act="sub" data-sub="' + esc(p.sub) + '">' + commIcon(p.sub, 24) + '<span class="sd-meta__sub">r/' + esc(p.sub) + '</span></button>') +
              '<span class="sd-meta__dim">• ' + esc(timeOf(p)) + '</span>' +
              (pinned(p) && inSub ? '<span class="sd-meta__pin" title="Pinned">' + I.pin + '</span>' : '') +
              '<span class="sd-meta__end">' + (inSub || mine(p) ? '' : joinButton(p.sub, 'sd-join--small')) +
                '<button class="sd-iconbtn sd-iconbtn--small" data-act="menu-post" aria-label="More options">' + I.more + '</button></span>' +
            '</div>' +
            '<h2 class="sd-card__title"><button data-act="open">' + esc(p.title) + '</button></h2>' +
            flair(p) +
            (p.body ? '<p class="sd-card__body">' + esc(p.body) + '</p>' : '') +
            actions(p, false) +
          '</article>' +
        '</div>';
      }

      function sortbar() {
        function tab(key, text) {
          return '<button class="sd-tab" role="tab" data-act="sort" data-key="' + key + '" aria-selected="' + (S.sort === key) + '"><span>' + text + '</span></button>';
        }
        return '<div class="sd-sortbar">' +
          '<div class="sd-tabs" role="tablist">' + tab('hot', 'Hot') + tab('top', 'Top') + tab('new', 'New') + '</div>' +
          '<button class="sd-viewbtn" data-act="layout" aria-label="Switch to ' + (S.compact ? 'card' : 'compact') + ' view" title="' + (S.compact ? 'Compact' : 'Card') + ' view">' +
            (S.compact ? I.compact : I.card) + I.down2 + '</button>' +
        '</div>';
      }

      function highlights() {
        if (!S.view.sub || S.q) return '';
        var pins = allPosts().filter(function (p) { return p.sub === S.view.sub && pinned(p) && !has(S.hidden, p.id); });
        if (!pins.length) return '';
        return '<section class="sd-hl">' +
          '<button class="sd-hl__head" data-act="fold" aria-expanded="true">' + I.pin + '<span>Community highlights</span>' + I.down2 + '</button>' +
          '<div class="sd-hl__row">' + pins.map(function (p) {
            return '<div class="sd-post" data-post="' + esc(p.id) + '"><button class="sd-hl__card" data-act="open"><b>' + esc(p.title) + '</b><span>' + I.horn + 'Announcement</span></button></div>';
          }).join('') + '</div>' +
        '</section>';
      }

      function feedHtml() {
        var v = S.view;
        var list = feed();
        var head = '';
        if (v.type === 'profile') {
          head = '<div class="sd-heading">' + avatar(ME, 64) + '<div><h1>u/' + esc(ME) + '</h1><p>' + esc(C.karma) + ' karma</p></div></div>';
        } else if (S.q) {
          head = '<div class="sd-heading"><div><h1>Results for “' + esc(S.q) + '”</h1><p>' + (v.sub ? 'in r/' + esc(v.sub) : 'across all of ' + esc(C.site)) + '</p></div></div>';
        }
        var empty = '';
        if (!list.length) {
          empty = '<div class="sd-empty">' + MARK + '<h2>' +
            (v.type === 'profile' ? 'u/' + esc(ME) + ' hasn’t posted yet' : S.q ? 'No results for “' + esc(S.q) + '”' : 'Nothing here yet') + '</h2>' +
            '<button class="sd-btn sd-btn--primary" data-act="' + (S.q ? 'clearsearch' : 'compose') + '">' + (S.q ? 'Clear search' : 'Create Post') + '</button></div>';
        }
        return head + sortbar() + highlights() + '<div class="sd-feed' + (S.compact ? ' sd-feed--compact' : '') + '">' + list.map(card).join('') + '</div>' + empty;
      }

      function commentHtml(node, p) {
        var c = node.c;
        var shut = !!S.collapsed[c.id];
        var badge = (/^mod_/.test(c.author) ? '<span class="sd-mod">MOD</span>' : '') + (c.author === p.author ? '<span class="sd-op">OP</span>' : '');
        return '<div class="sd-comment' + (shut ? ' is-shut' : '') + (node.replies.length ? ' has-replies' : '') + '" data-cid="' + esc(c.id) + '">' +
          '<div class="sd-c__head">' + avatar(c.author, 32) +
            '<span class="sd-c__name">' + esc(c.author) + '</span>' + badge +
            '<span class="sd-meta__dim">• ' + esc(timeOf(c)) + '</span>' +
            '<button class="sd-c__unshut" data-act="collapse" aria-label="Expand comment">' + I.expand +
              (node.replies.length ? '<span>' + (size(node.replies)) + ' more ' + (size(node.replies) === 1 ? 'reply' : 'replies') + '</span>' : '') + '</button>' +
          '</div>' +
          '<div class="sd-c__main">' +
            '<button class="sd-c__line" data-act="collapse" aria-hidden="true" tabindex="-1"></button>' +
            '<p class="sd-c__text">' + esc(c.text) + '</p>' +
            '<div class="sd-c__actions">' +
              '<button class="sd-c__toggle" data-act="collapse" aria-label="Collapse comment">' + I.minus + '</button>' +
              voter(c, true) +
              '<button class="sd-textbtn" data-act="reply">' + I.comment + 'Reply</button>' +
              '<button class="sd-textbtn" data-act="award" aria-pressed="' + has(S.awards, c.id) + '">' + I.award + 'Award</button>' +
              '<button class="sd-textbtn" data-act="share">' + I.share + 'Share</button>' +
              '<button class="sd-textbtn" data-act="menu-comment" aria-label="More options">' + I.more + '</button>' +
            '</div>' +
            '<div class="sd-c__replybox"></div>' +
          '</div>' +
          (node.replies.length ? '<div class="sd-c__replies">' + node.replies.map(function (r) { return commentHtml(r, p); }).join('') + '</div>' : '') +
        '</div>';
      }
      /* Keeps the comments that mention the query, plus the parents that lead to them. */
      function sift(nodes, q) {
        return nodes.map(function (n) {
          var replies = sift(n.replies, q);
          var hit = (n.c.text + ' ' + n.c.author).toLowerCase().indexOf(q) !== -1;
          return hit || replies.length ? { c: n.c, replies: replies } : null;
        }).filter(Boolean);
      }
      function treeHtml(p) {
        var nodes = thread(p);
        if (!nodes.length) return '<div class="sd-nocomments">' + MARK + '<h3>Be the first to comment</h3><p>Nobody has responded to this post yet.</p></div>';
        var q = S.cq.trim().toLowerCase();
        if (q) nodes = sift(nodes, q);
        if (!nodes.length) return '<div class="sd-nocomments">' + MARK + '<h3>No comments match “' + esc(S.cq.trim()) + '”</h3></div>';
        return nodes.map(function (n) { return commentHtml(n, p); }).join('');
      }

      function composerHtml(label) {
        return '<form class="sd-composer" data-form="comment">' +
          '<textarea rows="1" maxlength="2000" aria-label="' + esc(label) + '" placeholder="' + esc(label) + '"></textarea>' +
          '<div class="sd-composer__bar"><span>Commenting as u/' + esc(ME) + '</span>' +
            '<button type="button" class="sd-btn" data-act="cancel">Cancel</button>' +
            '<button type="submit" class="sd-btn sd-btn--primary" disabled>Comment</button></div>' +
        '</form>';
      }

      function postHtml(p) {
        return '<div class="sd-post sd-thread" data-post="' + esc(p.id) + '">' +
          '<div class="sd-thread__head">' +
            '<button class="sd-round" data-act="back" aria-label="Back">' + I.back + '</button>' +
            '<button class="sd-meta__link" data-act="sub" data-sub="' + esc(p.sub) + '">' + commIcon(p.sub, 32) + '</button>' +
            '<div class="sd-thread__by">' +
              '<p><button class="sd-meta__link" data-act="sub" data-sub="' + esc(p.sub) + '"><span class="sd-meta__sub">r/' + esc(p.sub) + '</span></button><span class="sd-meta__dim">• ' + esc(timeOf(p)) + '</span></p>' +
              '<p class="sd-thread__author">' + esc(p.author) + '</p>' +
            '</div>' +
            '<span class="sd-meta__end">' + (pinned(p) ? '<span class="sd-meta__pin" title="Pinned">' + I.pin + '</span>' : '') +
              '<button class="sd-iconbtn sd-iconbtn--small" data-act="menu-post" aria-label="More options">' + I.more + '</button></span>' +
          '</div>' +
          '<h1 class="sd-thread__title">' + esc(p.title) + '</h1>' +
          flair(p) +
          (p.body ? '<p class="sd-thread__body">' + esc(p.body) + '</p>' : '') +
          actions(p, true) +
          '<div class="sd-addcomment" data-addcomment>' + composerHtml('Add a comment') + '</div>' +
          '<div class="sd-csort">Sort by:<button class="sd-textbtn" data-act="menu-csort">' + { best: 'Best', top: 'Top', new: 'New' }[S.csort] + I.down2 + '</button>' +
            '<label class="sd-csearch">' + I.search + '<input type="text" data-csearch autocomplete="off" placeholder="Search Comments" aria-label="Search comments" value="' + esc(S.cq) + '"></label>' +
          '</div>' +
          '<div class="sd-comments" data-tree>' + treeHtml(p) + '</div>' +
        '</div>';
      }

      /* A short list of posts, the way the rail shows "Recent posts". */
      function mini(list, title, clear) {
        if (!list.length) return '';
        return '<section class="sd-widget"><div class="sd-widget__bar"><h3>' + esc(title) + '</h3>' +
          (clear ? '<button data-act="clearseen">Clear</button>' : '') + '</div>' +
          list.map(function (p) {
            return '<div class="sd-post sd-mini" data-post="' + esc(p.id) + '">' +
              '<p class="sd-mini__by">' + commIcon(p.sub, 24) + '<b>r/' + esc(p.sub) + '</b><span>• ' + esc(timeOf(p)) + '</span></p>' +
              '<button class="sd-mini__title" data-act="open">' + esc(p.title) + '</button>' +
              '<p class="sd-mini__stats">' + num(score(p)) + ' upvotes · ' + num(commentCount(p)) + ' comments</p></div>';
          }).join('') + '</section>';
      }

      function railHtml() {
        var here = S.view.type === 'post' ? post(S.view.id) : null;
        var name = here ? here.sub : S.view.sub;
        var c = name && community(name);
        var stat = /^([\d,]+)\s+(.*)$/.exec(C.procrastinating) || ['', '', C.procrastinating];
        var recent = !c && S.view.type === 'feed' ? mini(S.seen.map(post).filter(Boolean), 'Recent posts', true) : '';
        var about = '<section class="sd-widget">' +
          '<h2>' + (c ? esc(c.name) : esc(C.url)) + '</h2>' +
          '<p class="sd-widget__about">' + esc(c ? c.about : C.communities.length + ' communities from the workshop floor.') + '</p>' +
          '<p class="sd-widget__meta">' + I.globe + 'Public</p>' +
          '<p class="sd-widget__stat"><b><span class="sd-dot"></span>' + esc(stat[1]) + '</b><span>' + esc(stat[2]) + '</span></p>' +
          (S.view.type === 'feed' && S.view.sub ? '' : '<button class="sd-btn sd-btn--block" data-act="compose">' + I.plus + 'Create Post</button>') +
        '</section>';
        var rules = '<section class="sd-widget"><h3>' + esc(C.rulesTitle) + '</h3><ol class="sd-rules">' +
          C.rules.map(function (r, i) { return '<li><b>' + (i + 1) + '</b><span>' + esc(r) + '</span></li>'; }).join('') + '</ol></section>';
        var tags = '<section class="sd-widget"><h3>Trending tags</h3><div class="sd-tags">' +
          C.tags.map(function (t) { return '<button data-act="tag" data-key="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></section>';
        var more = here ? mini(allPosts().filter(function (p) { return p.sub === here.sub && p.id !== here.id && !has(S.hidden, p.id); }), 'More from r/' + here.sub) : '';
        return recent + about + rules + more + tags;
      }

      function bannerHtml() {
        var name = S.view.type === 'feed' && S.view.sub;
        if (!name || S.q) return '';
        return '<div class="sd-banner__art sd-banner__art--' + esc(name) + '">' +
            '<svg viewBox="0 0 1100 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
              '<path class="sd-hill sd-hill--far" d="M0 52c90-26 170-30 260-8s170 14 250-12 190-24 290 4 200 10 300-18v62H0z"/>' +
              '<path class="sd-hill sd-hill--near" d="M0 70c120-18 210-6 320 0s190-22 310-16 180 26 290 16 130-18 180-18v28H0z"/>' +
              '<g class="sd-flakes">' + [60, 180, 300, 420, 505, 640, 760, 880, 990, 1060].map(function (x, i) { return '<circle cx="' + x + '" cy="' + (10 + (i * 17) % 34) + '" r="' + (1.5 + i % 3 * .6) + '"/>'; }).join('') + '</g>' +
            '</svg></div>' +
          '<div class="sd-banner__row">' + commIcon(name, 88) + '<h1>r/' + esc(name) + '</h1>' +
            '<button class="sd-btn sd-btn--line" data-act="compose">' + I.plus + 'Create Post</button>' +
            joinButton(name, 'sd-join--big') +
            '<button class="sd-iconbtn sd-iconbtn--line" data-act="menu-sub" data-sub="' + esc(name) + '" aria-label="Community options">' + I.more + '</button></div>';
      }

      function render() {
        closeMenu();
        var v = S.view;
        var p = v.type === 'post' ? post(v.id) : null;
        if (v.type === 'post' && !p) { S.view = v = { type: 'feed', sub: null }; }
        var visit = p ? p.sub : v.sub;
        if (visit && S.recent[0] !== visit) {
          S.recent = [visit].concat(S.recent.filter(function (n) { return n !== visit; })).slice(0, 3);
          persist();
        }
        banner.innerHTML = bannerHtml();
        app.classList.toggle('is-banner', !!banner.innerHTML);
        app.classList.toggle('is-thread', !!p);
        renderRecent();
        syncScope();
        main.innerHTML = p ? postHtml(p) : feedHtml();
        rail.innerHTML = railHtml();
        var key = v.type === 'feed' ? (v.sub || (v.popular ? 'popular' : 'all')) : v.type === 'post' ? p.sub : '';
        Array.prototype.forEach.call(root.querySelectorAll('.sd-nav__item'), function (b) {
          if (b.dataset.key === key) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        });
        ctx.window.setTitle(p ? p.title : v.sub ? 'r/' + v.sub + ' · ' + C.site : C.site);
      }

      function go(view, opts) {
        opts = opts || {};
        if (view.type === 'post' && S.view.type !== 'post') S.feedTop = scroller.scrollTop;
        var back = view.type !== 'post' && S.view.type === 'post' && opts.restore;
        S.view = view;
        S.unscoped = false;
        app.classList.remove('is-drawer');
        app.classList.toggle('is-settled', !!opts.restore);
        render();
        scroller.scrollTop = back ? S.feedTop : 0;
      }
      var previous = { type: 'feed', sub: null };
      function openPost(id, commentId) {
        if (S.view.type !== 'post') previous = S.view;
        S.collapsed = {};
        S.cq = '';
        S.seen = [id].concat(S.seen.filter(function (x) { return x !== id; })).slice(0, 5);
        persist();
        go({ type: 'post', id: id });
        if (commentId) flash(commentNode(commentId), true);
      }

      function commentNode(id) { return main.querySelector('[data-cid="' + id + '"]'); }
      function reveal(el, pad) {
        var top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - (pad || 80);
        scroller.scrollTo({ top: Math.max(0, top), behavior: still ? 'auto' : 'smooth' });
      }
      function flash(el, scroll) {
        if (!el) return;
        el.classList.add('is-flash');
        if (scroll) reveal(el, 120);
        ctx.timeout(function () { el.classList.remove('is-flash'); }, 2200);
      }

      /* ------------------------------------------------------------ votes */

      function find(id) {
        var posts = allPosts();
        function dig(list) {
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) return list[i];
            var hit = dig(list[i].replies || []);
            if (hit) return hit;
          }
          return null;
        }
        for (var i = 0; i < posts.length; i++) {
          if (posts[i].id === id) return posts[i];
          var hit = dig(posts[i].comments || []);
          if (hit) return hit;
        }
        return S.comments.filter(function (c) { return c.id === id; })[0] || null;
      }

      function cast(box, dir) {
        var id = box.dataset.vid;
        var x = find(id);
        if (!x) return;
        var before = vote(id);
        var now = before === dir ? 0 : dir;
        S.votes[id] = now;
        persist();
        box.dataset.v = now;
        box.querySelector('.sd-vote__up').setAttribute('aria-pressed', now === 1);
        box.querySelector('.sd-vote__down').setAttribute('aria-pressed', now === -1);
        var b = box.querySelector('.sd-score b');
        b.textContent = num(score(x));
        if (!still && b.animate) {
          b.animate([{ transform: 'translateY(' + (now > before ? 70 : -70) + '%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
          var icon = now && box.querySelector(now === 1 ? '.sd-vote__up svg' : '.sd-vote__down svg');
          if (icon) icon.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(' + (-4 * now) + 'px) scale(1.25)' }, { transform: 'translateY(0) scale(1)' }],
            { duration: 320, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
        }
      }

      /* ------------------------------------------------------------ popovers, toasts, dialog */

      function closeMenu() {
        if (!menu) return false;
        menu.el.remove();
        menu.anchor.removeAttribute('aria-expanded');
        menu = null;
        return true;
      }
      function openMenu(anchor, html, cls) {
        var same = menu && menu.anchor === anchor;
        closeMenu();
        if (same) return;
        var el = document.createElement('div');
        el.className = 'sd-menu ' + (cls || '');
        el.innerHTML = html;
        app.appendChild(el);
        var box = app.getBoundingClientRect();
        var a = anchor.getBoundingClientRect();
        var w = el.offsetWidth;
        var h = el.offsetHeight;
        var left = Math.min(Math.max(8, a.right - box.left - w), box.width - w - 8);
        var top = a.bottom - box.top + 4;
        if (top + h > box.height - 8) top = Math.max(8, a.top - box.top - h - 4);
        el.style.left = left + 'px';
        el.style.top = top + 'px';
        anchor.setAttribute('aria-expanded', 'true');
        menu = { el: el, anchor: anchor };
      }
      function menuItem(act, icon, text, extra) {
        return '<button class="sd-menu__item" data-act="' + act + '"' + (extra || '') + '>' + icon + '<span>' + text + '</span></button>';
      }

      function toast(text) {
        var host = $('[data-toasts]');
        var el = document.createElement('div');
        el.className = 'sd-toast';
        el.innerHTML = '<span class="sd-toast__mark">' + MARK + '</span><span>' + esc(text) + '</span>';
        host.appendChild(el);
        while (host.children.length > 2) host.firstChild.remove();
        ctx.timeout(function () { el.remove(); }, 3200);
      }

      function closeModal() {
        if (!modal) return false;
        modal.remove();
        modal = null;
        return true;
      }

      function compose() {
        closeMenu();
        closeModal();
        var chosen = S.view.sub || (S.view.type === 'post' ? post(S.view.id).sub : '');
        modal = document.createElement('div');
        modal.className = 'sd-modal';
        modal.innerHTML =
          '<div class="sd-modal__scrim" data-act="closemodal"></div>' +
          '<form class="sd-dialog" data-form="post" role="dialog" aria-modal="true" aria-label="Create post" novalidate>' +
            '<div class="sd-dialog__head"><h2>Create post</h2><button type="button" class="sd-round" data-act="closemodal" aria-label="Close">' + I.close + '</button></div>' +
            '<div class="sd-dialog__body">' +
              '<div class="sd-pick">' +
                '<button type="button" class="sd-pick__btn" data-act="pick" aria-haspopup="listbox"></button>' +
                '<div class="sd-pick__list" role="listbox" hidden>' + C.communities.map(function (c) {
                  return '<button type="button" role="option" data-act="choose" data-sub="' + esc(c.name) + '">' + commIcon(c.name, 32) + '<span>r/' + esc(c.name) + '</span></button>';
                }).join('') + '</div>' +
              '</div>' +
              '<div class="sd-dialog__tabs"><span>Text</span></div>' +
              '<label class="sd-field"><input type="text" name="title" maxlength="300" placeholder=" " autocomplete="off"><span>Title<em>*</em></span></label>' +
              '<p class="sd-counter" data-counter>0/300</p>' +
              '<textarea class="sd-area" name="body" maxlength="4000" aria-label="Body text" placeholder="Body text (optional)"></textarea>' +
            '</div>' +
            '<div class="sd-dialog__foot"><span>Posting as u/' + esc(ME) + '</span><button type="submit" class="sd-btn sd-btn--primary" disabled>Post</button></div>' +
          '</form>';
        layer.appendChild(modal);
        choose(community(chosen) ? chosen : '');
        modal.querySelector('input').focus({ preventScroll: true });
      }
      function choose(name) {
        var form = modal.querySelector('form');
        form.dataset.sub = name;
        modal.querySelector('.sd-pick__btn').innerHTML =
          (name ? commIcon(name, 24) + '<span>r/' + esc(name) + '</span>' : '<span class="sd-pick__q">r/</span><span>Select a community</span>') + I.down2;
        modal.querySelector('.sd-pick__list').hidden = true;
        validate(form);
      }
      function validate(form) {
        var title = form.elements.title.value;
        modal.querySelector('[data-counter]').textContent = title.length + '/300';
        form.querySelector('[type="submit"]').disabled = !(form.dataset.sub && title.trim());
      }

      function publish(form) {
        var title = form.elements.title.value.trim();
        var sub = form.dataset.sub;
        if (!title || !sub) return;
        var p = { id: 'u' + Date.now(), sub: sub, author: ME, at: Date.now(), flair: '', score: 0, title: title, body: form.elements.body.value.trim(), comments: [] };
        S.posts.unshift(p);
        S.votes[p.id] = 1; // your own post starts with your own upvote
        persist();
        closeModal();
        S.q = '';
        search.value = '';
        syncSearch();
        S.sort = 'hot';
        go({ type: 'feed', sub: S.view.sub === sub ? sub : null }, { restore: true });
        flash(main.querySelector('[data-post="' + p.id + '"] .sd-card'));
        toast('Your post is live in r/' + sub);
      }

      function addComment(form) {
        var text = form.querySelector('textarea').value.trim();
        if (!text || S.view.type !== 'post') return;
        var parentEl = form.closest('[data-cid]');
        var c = { id: 'm' + Date.now(), post: S.view.id, parent: parentEl ? parentEl.dataset.cid : null, author: ME, at: Date.now(), score: 0, text: text };
        S.comments.push(c);
        S.votes[c.id] = 1;
        if (c.parent) delete S.collapsed[c.parent];
        persist();
        var p = post(S.view.id);
        if (!parentEl) $('[data-addcomment]').innerHTML = composerHtml('Add a comment');
        $('[data-tree]').innerHTML = treeHtml(p);
        main.querySelector('[data-count="' + p.id + '"]').textContent = num(commentCount(p));
        var el = commentNode(c.id);
        flash(el);
        var r = el.getBoundingClientRect();
        var s = scroller.getBoundingClientRect();
        if (r.top < s.top || r.bottom > s.bottom) reveal(el, 160);
      }

      function share(id) {
        var p = post(id) || post(S.view.id);
        copy(C.url + '/r/' + p.sub + '/comments/' + p.id + (id === p.id ? '' : '/' + id));
      }
      function copy(url) {
        var done = function () { if (alive) toast('Link copied'); };
        var failed = function () { if (alive) toast(url); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, failed);
        else failed();
      }

      /* ------------------------------------------------------------ notifications (lines from the threads) */

      var NOTES = ['p2c3', 'p7c2', 'p3c1'].map(function (cid) {
        var pid = cid.split('c')[0];
        var p = C.posts.filter(function (x) { return x.id === pid; })[0];
        var c = p && find(cid);
        return c ? { post: pid, comment: cid, sub: p.sub, author: c.author, text: c.text } : null;
      }).filter(Boolean);

      ctx.timeout(function () {
        var badge = $('[data-badge]');
        if (S.read || !NOTES.length) return;
        badge.textContent = NOTES.length;
        badge.hidden = false;
        $('.sd-bell').classList.add('is-ringing');
      }, 2600);

      /* ------------------------------------------------------------ search */

      function syncSearch() { $('.sd-search__x').hidden = !search.value; }
      function closeSuggest() {
        if (suggest.hidden) return false;
        suggest.hidden = true;
        return true;
      }
      function showSuggest() {
        var q = search.value.trim().toLowerCase().replace(/^r\//, '');
        var subs = C.communities.filter(function (c) { return !q || (c.name + ' ' + c.about).toLowerCase().indexOf(q) !== -1; });
        var within = scope();
        var posts = q ? allPosts().filter(function (p) { return (!within || p.sub === within) && matches(p, q); }).slice(0, 5) : [];
        var html = '';
        if (posts.length) {
          html += '<p>Posts</p>' + posts.map(function (p) {
            return '<button data-act="go-post" data-id="' + esc(p.id) + '">' + commIcon(p.sub, 24) + '<span><b>' + esc(p.title) + '</b><i>r/' + esc(p.sub) + '</i></span></button>';
          }).join('');
        }
        if (subs.length) {
          html += '<p>Communities</p>' + subs.map(function (c) {
            return '<button data-act="sub" data-sub="' + esc(c.name) + '">' + commIcon(c.name, 32) + '<span><b>r/' + esc(c.name) + '</b><i>' + esc(c.about) + '</i></span></button>';
          }).join('');
        }
        if (q) html += '<button class="sd-suggest__all" data-act="runsearch">' + I.search + '<span><b>Search for “' + esc(search.value.trim()) + '”</b></span></button>';
        suggest.innerHTML = html;
        suggest.hidden = !html;
      }
      function runSearch(q) {
        var within = scope();
        S.q = q.trim();
        search.value = S.q;
        syncSearch();
        closeSuggest();
        go({ type: 'feed', sub: within });
      }
      function dropSearch() {
        S.q = '';
        search.value = '';
        syncSearch();
        closeSuggest();
      }

      /* ------------------------------------------------------------ events */

      var ACT = {
        home: function () { dropSearch(); S.sort = 'hot'; go({ type: 'feed', sub: null }); },
        popular: function () { dropSearch(); S.sort = 'top'; go({ type: 'feed', sub: null, popular: true }); },
        sub: function (b) { dropSearch(); closeModal(); S.sort = 'hot'; go({ type: 'feed', sub: b.dataset.sub }); },
        sort: function (b) {
          S.sort = b.dataset.key;
          app.classList.remove('is-settled');
          render();
        },
        layout: function () { S.compact = !S.compact; persist(); app.classList.add('is-settled'); render(); },
        open: function (b, pid) { openPost(pid); },
        'go-post': function (b) { if (S.q) closeSuggest(); else dropSearch(); openPost(b.dataset.id); },
        back: function () { go(previous, { restore: true }); },
        jump: function () {
          var box = $('[data-addcomment] textarea');
          reveal(box, 120);
          box.focus({ preventScroll: true });
        },
        up: function (b) { cast(b.closest('[data-vid]'), 1); },
        down: function (b) { cast(b.closest('[data-vid]'), -1); },
        join: function (b) {
          var on = toggle(S.joined, b.dataset.sub);
          persist();
          Array.prototype.forEach.call(root.querySelectorAll('.sd-join[data-sub="' + b.dataset.sub + '"]'), function (j) {
            j.setAttribute('aria-pressed', on);
            j.textContent = on ? 'Joined' : 'Join';
          });
        },
        award: function (b) {
          var on = toggle(S.awards, b.closest('[data-cid]').dataset.cid);
          persist();
          b.setAttribute('aria-pressed', on);
        },
        repost: function (b, pid) {
          var on = toggle(S.awards, pid);
          persist();
          b.setAttribute('aria-pressed', on);
          b.innerHTML = repostInner(on);
        },
        share: function (b, pid) { var c = b.closest('[data-cid]'); share(c ? c.dataset.cid : pid); },
        collapse: function (b) {
          var el = b.closest('[data-cid]');
          var shut = el.classList.toggle('is-shut');
          S.collapsed[el.dataset.cid] = shut;
        },
        reply: function (b) {
          var el = b.closest('[data-cid]');
          var host = el.querySelector('.sd-c__replybox');
          if (!host.firstChild) host.innerHTML = composerHtml('Reply to u/' + find(el.dataset.cid).author);
          host.querySelector('form').classList.add('is-open');
          host.querySelector('textarea').focus({ preventScroll: true });
        },
        cancel: function (b) { shutComposer(b.closest('form')); },
        delcomment: function (b) {
          var gone = [b.dataset.id];
          S.comments.forEach(function (c) { if (has(gone, c.parent)) gone.push(c.id); });
          S.comments = S.comments.filter(function (c) { return !has(gone, c.id); });
          persist();
          var p = post(S.view.id);
          $('[data-tree]').innerHTML = treeHtml(p);
          main.querySelector('[data-count="' + p.id + '"]').textContent = num(commentCount(p));
        },
        compose: compose,
        closemodal: closeModal,
        pick: function () { var list = modal.querySelector('.sd-pick__list'); list.hidden = !list.hidden; },
        choose: function (b) { choose(b.dataset.sub); },
        drawer: function () { app.classList.toggle('is-drawer'); },
        closedrawer: function () { app.classList.remove('is-drawer'); },
        fold: function (b) { b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true'); },
        tag: function (b) { S.unscoped = true; runSearch(b.dataset.key); },
        unscope: function () {
          S.unscoped = true;
          syncScope();
          search.focus({ preventScroll: true });
          showSuggest();
        },
        navtoggle: function () { app.classList.toggle('is-navless'); },
        clearseen: function () { S.seen = []; persist(); rail.innerHTML = railHtml(); },
        chat: function (b) { openMenu(b, '<h3>Chats</h3><p class="sd-menu__empty">No messages yet</p>', 'sd-menu--notes'); },
        'menu-sub': function (b) { openMenu(b, menuItem('sublink', I.link, 'Copy link', ' data-sub="' + esc(b.dataset.sub) + '"')); },
        sublink: function (b) { copy(C.url + '/r/' + b.dataset.sub); closeMenu(); },
        'menu-comment': function (b) {
          var id = b.closest('[data-cid]').dataset.cid;
          openMenu(b, menuItem('copylink', I.link, 'Copy link', ' data-id="' + esc(id) + '"') +
            (find(id).at ? menuItem('delcomment', I.trash, 'Delete', ' data-id="' + esc(id) + '"') : ''), 'sd-menu--narrow');
        },
        runsearch: function () { runSearch(search.value); },
        clearsearch: function () { dropSearch(); render(); },
        'menu-post': function (b, pid) {
          var p = post(pid);
          openMenu(b, (mine(p)
              ? menuItem('delpost', I.trash, 'Delete', ' data-id="' + esc(pid) + '"')
              : menuItem('hide', I.eyeoff, 'Hide', ' data-id="' + esc(pid) + '"')) +
            menuItem('copylink', I.link, 'Copy link', ' data-id="' + esc(pid) + '"'));
        },
        copylink: function (b) { share(b.dataset.id); closeMenu(); },
        hide: function (b) {
          S.hidden.push(b.dataset.id);
          if (S.view.type === 'post') { go(previous, { restore: true }); } else { app.classList.add('is-settled'); render(); }
          toast('Post hidden');
        },
        delpost: function (b) {
          var id = b.dataset.id;
          S.posts = S.posts.filter(function (p) { return p.id !== id; });
          S.comments = S.comments.filter(function (c) { return c.post !== id; });
          persist();
          if (S.view.type === 'post') go(previous, { restore: true }); else render();
          toast('Post deleted');
        },
        'menu-csort': function (b) {
          openMenu(b, ['best', 'top', 'new'].map(function (k) {
            return '<button class="sd-menu__item" data-act="csort" data-key="' + k + '" aria-pressed="' + (S.csort === k) + '"><span>' + k.charAt(0).toUpperCase() + k.slice(1) + '</span></button>';
          }).join(''), 'sd-menu--narrow');
        },
        csort: function (b) {
          S.csort = b.dataset.key;
          var top = scroller.scrollTop;
          render();
          scroller.scrollTop = top;
        },
        'menu-me': function (b) {
          openMenu(b,
            '<button class="sd-menu__who" data-act="profile">' + avatar(ME, 32) + '<span><b>View Profile</b><i>u/' + esc(ME) + '</i></span></button>' +
            '<p class="sd-menu__karma">' + I.award + '<span><b>' + esc(C.karma) + '</b> karma</span></p>' +
            menuItem('compose', I.plus, 'Create Post'));
        },
        profile: function () { dropSearch(); S.sort = 'new'; go({ type: 'profile' }); },
        notes: function (b) {
          S.read = true;
          $('[data-badge]').hidden = true;
          b.classList.remove('is-ringing');
          openMenu(b, '<h3>Notifications</h3>' + NOTES.map(function (n) {
            return '<button class="sd-note" data-act="note" data-id="' + n.post + '" data-cid="' + n.comment + '">' + avatar(n.author, 32) +
              '<span><b>u/' + esc(n.author) + ' commented in r/' + esc(n.sub) + '</b><i>' + esc(n.text) + '</i></span></button>';
          }).join(''), 'sd-menu--notes');
        },
        note: function (b) { openPost(b.dataset.id, b.dataset.cid); }
      };

      function shutComposer(form) {
        if (!form) return;
        if (form.closest('.sd-c__replybox')) { form.remove(); return; }
        form.querySelector('textarea').value = '';
        form.querySelector('textarea').blur();
        form.querySelector('[type="submit"]').disabled = true;
        form.classList.remove('is-open');
      }

      ctx.on(root, 'click', function (e) {
        var b = e.target.closest('[data-act]');
        var inMenu = menu && menu.el.contains(e.target);
        if (menu && !inMenu && !(b && menu.anchor === b)) closeMenu();
        if (!e.target.closest('.sd-search')) closeSuggest();
        if (modal && !e.target.closest('.sd-pick')) modal.querySelector('.sd-pick__list').hidden = true;
        if (b && root.contains(b)) {
          var holder = b.closest('[data-post]');
          var fn = ACT[b.dataset.act];
          if (fn) fn(b, holder && holder.dataset.post);
          if (inMenu && menu && !/^menu-/.test(b.dataset.act)) closeMenu();
          return;
        }
        // Anywhere else on a feed card opens it, as long as the visitor wasn't selecting text.
        var cardEl = e.target.closest('.sd-card');
        if (cardEl && !String(window.getSelection())) openPost(cardEl.parentNode.dataset.post);
      });

      ctx.on(root, 'submit', function (e) {
        e.preventDefault();
        var kind = e.target.dataset.form;
        if (kind === 'search') { if (search.value.trim()) runSearch(search.value); else { dropSearch(); render(); } search.blur(); }
        else if (kind === 'post') publish(e.target);
        else if (kind === 'comment') addComment(e.target);
      });

      ctx.on(root, 'input', function (e) {
        if (e.target === search) {
          syncSearch();
          showSuggest();
          if (!search.value && S.q) { S.q = ''; render(); }
          return;
        }
        if (e.target.hasAttribute('data-csearch')) {
          S.cq = e.target.value;
          $('[data-tree]').innerHTML = treeHtml(post(S.view.id));
          return;
        }
        var form = e.target.closest('form');
        if (!form) return;
        if (form.dataset.form === 'post') validate(form);
        if (form.dataset.form === 'comment') form.querySelector('[type="submit"]').disabled = !e.target.value.trim();
      });

      ctx.on(root, 'focusin', function (e) {
        if (e.target === search) showSuggest();
        var form = e.target.closest('form[data-form="comment"]');
        if (form) form.classList.add('is-open');
      });

      ctx.on(window, 'keydown', function (e) {
        if (e.key === 'Escape') {
          var openForm = e.target.closest && e.target.closest('form[data-form="comment"]');
          var used = closeModal() || closeMenu() || closeSuggest();
          if (!used && openForm) { shutComposer(openForm); used = true; }
          if (!used && S.cq && e.target.hasAttribute('data-csearch')) {
            S.cq = e.target.value = '';
            $('[data-tree]').innerHTML = treeHtml(post(S.view.id));
            used = true;
          }
          if (!used && app.classList.contains('is-drawer')) { app.classList.remove('is-drawer'); used = true; }
          if (used) e.preventDefault();
          return;
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && root.contains(e.target)) {
          var form = e.target.closest('form');
          if (form && form.dataset.form !== 'search') {
            e.preventDefault();
            if (form.dataset.form === 'post') publish(form); else addComment(form);
          }
        }
      });

      ctx.on(scroller, 'scroll', function () { if (menu) closeMenu(); }, { passive: true });

      render();
    }
  }

  window.SLEDDIT_SITE = {
    id: ID,
    title: 'Sleddit',
    url: 'sleddit.np',
    aliases: ['reddit.com', 'reddit', 'r/northpole'],
    icon: MARK,
    mount: mount
  };

  CLAUSBOOK.registerSite({ id: 'sleddit', className: 'app-sleddit', mount: mount });
})();
