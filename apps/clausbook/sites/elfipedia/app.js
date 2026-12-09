(function () {
  'use strict';

  var ID = 'elfipedia';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function svg(body, vb) {
    return '<svg viewBox="' + (vb || '0 0 24 24') + '" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  var I = {
    hamburger: svg('<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></g>'),
    chevLeft: svg('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m14.5 6-6 6 6 6"/>'),
    chevDown: svg('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m6 9.5 6 6 6-6"/>'),
    chevRight: svg('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m9.5 6 6 6-6 6"/>'),
    search: svg('<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M10.8 4a6.8 6.8 0 1 1 0 13.6 6.8 6.8 0 0 1 0-13.6zm5 11.3 4.4 4.4"/>'),
    bookmark: svg('<path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M7 4h10v17l-5-3.8L7 21z"/>'),
    bookmarkFill: svg('<path fill="currentColor" d="M7 4h10v17l-5-3.8L7 21z"/>'),
    globe: svg('<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4.2" ry="9.2"/><ellipse cx="12" cy="12" rx="8.1" ry="3.6"/></g>'),
    puzzleGlobe: svg('<g fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.2 12h6m5.6 0h6"/><path d="M5.3 7.2c2 1.5 4.3 2.3 6.7 2.3s4.7-.8 6.7-2.3"/><path d="M5.3 16.8c2-1.5 4.3-2.3 6.7-2.3s4.7.8 6.7 2.3"/><path d="M12 3a3 3 0 0 1 2.4 4"/><path d="M12 3a3 3 0 0 0-2.4 4"/></g>'),
    user: svg('<g fill="currentColor"><circle cx="12" cy="8.6" r="3.6"/><path d="M4.8 20.4c.8-4.4 3.7-6.8 7.2-6.8s6.4 2.4 7.2 6.8z"/></g>'),
    bot: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="9" width="14" height="9" rx="2.4"/><path d="M12 9V5.4M9.5 5.4h5M9 13h.01M15 13h.01M9.6 16h4.8"/></g>'),
    warn: svg('<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 2.8 19.4h18.4L12 4z"/><path d="M12 10v4.4M12 17h.01"/></g>'),
    shuffle: svg('<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3.5c2.2 0 3.4 1.2 4.7 4l2.6 6c1.3 2.8 2.5 4 4.7 4H21m0 0-3-3m3 3-3 3M3 17h3.5c1.2 0 2.1-.5 3-1.8M21 7h-3.5c-1.2 0-2.1.5-3 1.8m3.5-5.3L21 7l-3 3.5"/></g>'),
    home: svg('<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 11 12 4l7.5 7v8a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19z"/></g>'),
    flag: svg('<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4m0 1h11l-2.4 3.8L17 12.5H6"/></g>'),
    gavel: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m13 6-6.5 6.5M15.5 3.5l5 5M9 21h10M7.5 8.5l8 8"/></g>'),
    pin: svg('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.2-6-10.2A6 6 0 0 1 18 10.8C18 15.8 12 21 12 21z"/><circle cx="12" cy="10.6" r="2.1"/></g>'),
    globeSmall: svg('<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="8.6"/><path d="M4 12h16M12 3.4c-4.6 4.6-4.6 12.6 0 17.2M12 3.4c4.6 4.6 4.6 12.6 0 17.2"/></g>')
  };

  CLAUSBOOK.registerSite({
    id: 'elfipedia',
    className: 'app-elfipedia',
    mount: function (root, ctx) {
      var alive = true;
      ctx.cleanup(function () { alive = false; });

      function loadScript(file, globalName, done) {
        if (window[globalName]) { done(true); return; }
        var script = document.createElement('script');
        script.src = 'apps/clausbook/sites/' + ID + '/' + file;
        script.onload = function () { if (alive) done(!!window[globalName]); };
        script.onerror = function () { if (alive) done(false); };
        root.appendChild(script);
      }

      root.innerHTML = '<div class="ep-loading">Loading Elfipedia…</div>';
      loadScript('copy.js', 'ELFIPEDIA_COPY', function (ok) {
        if (!ok) {
          root.innerHTML = '<p class="ep-missing">copy.js is missing from apps/clausbook/sites/elfipedia/.</p>';
          return;
        }
        start(window.ELFIPEDIA_COPY);
      });

      function start(C) {
        ctx.window.setTitle('Elfipedia — The Free North Pole Encyclopedia');
        var reduced = !!(ctx.env && ctx.env.reducedMotion);
        if (reduced) root.classList.add('ep-still');

        var ARTICLES = C.articles.slice();
        var BY_ID = {};
        var BY_TITLE = {};
        ARTICLES.forEach(function (a) {
          BY_ID[a.id] = a;
          BY_TITLE[a.title.toLowerCase()] = a.id;
        });

        var storedAppearance = ctx.store.get('appearance', null) || {};
        var S = {
          view: { type: 'article', id: 'north-pole' },
          tab: 'article',
          nav: [{ type: 'article', id: 'north-pole' }],
          navIndex: 0,
          pendingEdit: null,
          revertArmed: false,
          appealDone: false,
          focusEdit: false,
          reverts: ctx.store.get('reverts', 0) || 0,
          bookmarks: (ctx.store.get('bookmarks', []) || []).slice(),
          appearance: Object.assign({ text: 'standard', width: 'standard', color: 'light' }, storedAppearance),
          contentsHidden: false,
          appearHidden: false,
          navCollapsed: false,
          navTouched: false,
          ddIndex: -1,
          ddOpen: false,
          talkExtra: {}
        };

        root.setAttribute('data-text', S.appearance.text);
        root.setAttribute('data-width', S.appearance.width);
        root.setAttribute('data-color', S.appearance.color);
        root.setAttribute('data-size', 'wide');
        var initialWidth = root.clientWidth > 0 ? root.clientWidth : 1280;
        if (initialWidth < 920) { S.navCollapsed = true; root.classList.add('ep-nav-collapsed'); }
        ctx.onResize(function (size) {
          var w = size && size.width || 1280;
          root.setAttribute('data-size', w < 640 ? 'mini' : w < 920 ? 'tight' : w < 1240 ? 'mid' : 'wide');
          if (!S.navTouched) {
            var collapsed = w < 920;
            if (collapsed !== S.navCollapsed) {
              S.navCollapsed = collapsed;
              root.classList.toggle('ep-nav-collapsed', collapsed);
            }
          }
        });

        root.innerHTML =
          '<header class="ep-header">' +
            '<button class="ep-iconbtn" data-act="toggle-nav" aria-label="Toggle sidebar">' + I.hamburger + '</button>' +
            '<button class="ep-iconbtn ep-backbtn" data-act="back" aria-label="Back">' + I.chevLeft + '</button>' +
            '<button class="ep-iconbtn ep-fwdbtn" data-act="fwd" aria-label="Forward">' + I.chevRight + '</button>' +
            '<button class="ep-brand" data-act="home" aria-label="Elfipedia main page">' +
              '<span class="ep-brandmark">' + I.puzzleGlobe + '</span>' +
              '<span class="ep-brandtext"><span class="ep-brandname">Elfipedia</span>' +
                '<span class="ep-brandtag">The Free North Pole Encyclopedia (That Santa Technically Reviews)</span></span>' +
            '</button>' +
            '<form class="ep-search" role="search">' +
              '<span class="ep-search-icon">' + I.search + '</span>' +
              '<input class="ep-search-input" type="text" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="ep-dd" aria-autocomplete="list" aria-label="Search Elfipedia" placeholder="' + esc(C.site.searchPlaceholder) + '">' +
              '<button type="submit" class="ep-search-btn">Search</button>' +
              '<div class="ep-dd" id="ep-dd" role="listbox" hidden></div>' +
            '</form>' +
            '<nav class="ep-userlinks" aria-label="Account">' +
              '<button class="ep-userlink" data-act="donate" data-pop>Donate</button>' +
              '<button class="ep-userlink" data-act="login" data-pop>Log in</button>' +
            '</nav>' +
          '</header>' +
          '<div class="ep-body">' +
            '<aside class="ep-sidebar" aria-label="Elfipedia navigation"></aside>' +
            '<main class="ep-main"><div class="ep-stage"></div></main>' +
            '<aside class="ep-appearance" aria-label="Appearance"></aside>' +
          '</div>' +
          '<footer class="ep-footer">' +
            '<div class="ep-foot-col ep-foot-lead">' +
              '<div class="ep-foot-brand"><span class="ep-foot-globe">' + I.globeSmall + '</span>From Elfipedia, the free encyclopedia that Santa technically reviews.</div>' +
              '<div class="ep-foot-meta">Text is available under the Naughty/Nice Attribution License; additional terms may apply (coal).</div>' +
            '</div>' +
            '<div class="ep-foot-col ep-foot-links">' +
              C.footerLinks.map(function (l) {
                return '<button class="ep-foot-link" data-act="footpop" data-pop="' + esc(l.label) + '">' + esc(l.label) + '</button>';
              }).join('') +
            '</div>' +
            '<div class="ep-foot-col ep-foot-right">' + esc(C.site.domain) + ' · wikipedia.org (mirror #3)<br>This page was last edited 0.04 seconds ago (ElfModBot_9000)</div>' +
          '</footer>' +
          '<div class="ep-pop" role="dialog" aria-label="Notice" hidden></div>';

        var stage = root.querySelector('.ep-stage');
        var sidebar = root.querySelector('.ep-sidebar');
        var appear = root.querySelector('.ep-appearance');
        var pop = root.querySelector('.ep-pop');
        var input = root.querySelector('.ep-search-input');
        var dd = root.querySelector('.ep-dd');
        var popTrigger = null;

        var citeCount = 0;
        function citeHtml() {
          var i = (citeCount++) % C.citeSources.length;
          return '<sup class="ep-cite"><button type="button" class="ep-citebtn" data-cite="' + i + '" data-pop>[citation needed]</button></sup>';
        }

        function inline(s) {
          var out = esc(s);
          out = out.replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, function (m, target, _p, alias) {
            var t = target.trim();
            var disp = alias != null ? alias : target;
            var id = BY_TITLE[t.toLowerCase()];
            if (id) return '<button type="button" class="ep-link" data-nav="' + id + '">' + disp + '</button>';
            return '<button type="button" class="ep-link ep-redlink" data-redlink="' + esc(t) + '" data-pop>' + disp + '</button>';
          });
          out = out.replace(/\[citation needed\]/g, function () { return citeHtml(); });
          return out;
        }

        function articleByView(v) { return v && v.type === 'article' ? BY_ID[v.id] : null; }

        function sectionId(i) { return 'sec-' + i; }

        function renderInfobox(a) {
          var rows = a.infobox.rows.map(function (r) {
            return '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + inline(r[1]) + '</td></tr>';
          }).join('');
          return '<table class="ep-ib" aria-label="' + esc(a.infobox.title) + '">' +
            '<caption>' + esc(a.infobox.title) + '</caption>' +
            '<tbody>' + rows + '</tbody></table>';
        }

        function amboxHtml(a) {
          var tone = a.amboxTone === 'neutrality' ? 'ep-ambox-neutrality' : 'ep-ambox-note';
          var text = inline(a.ambox);
          var label = a.amboxTone === 'neutrality' ? 'Neutrality disputed' : (a.amboxTone === 'notice' ? 'Notice' : 'Notice');
          return '<div class="ep-ambox ' + tone + '" role="note">' +
            '<span class="ep-ambox-icon">' + I.warn + '</span>' +
            '<span class="ep-ambox-text"><span class="ep-ambox-label">' + label + '</span>' + text + '</span>' +
          '</div>';
        }

        function sectionsOf(a) {
          if (S.pendingEdit) {
            var parsed = parseWikitext(S.pendingEdit);
            return parsed.map(function (s) { return { heading: s.heading, body: s.paras.join(' ') }; });
          }
          return a.sections.map(function (s) { return { heading: s.heading, body: s.body }; });
        }

        function renderArticleBody(a) {
          citeCount = 0;
          var secs = sectionsOf(a);
          var html = '';
          secs.forEach(function (s, i) {
            if (s.heading) {
              html += '<h2 class="ep-h2" id="' + sectionId(i) + '"><span>' + esc(s.heading) + '</span>' +
                '<span class="ep-editsect">[<button type="button" class="ep-linklike" data-act="tab-edit">edit</button>]</span></h2>';
            }
            if (s.body) html += '<p class="ep-p">' + inline(s.body) + '</p>';
          });
          return html;
        }

        function renderTabs(a) {
          var tabs = [['article', 'Article'], ['talk', 'Talk'], ['edit', 'Edit']];
          return '<div class="ep-tabrow">' +
            '<div class="ep-tabs" role="tablist" aria-label="Page tabs">' +
              tabs.map(function (t) {
                var sel = S.tab === t[0] ? ' aria-selected="true" class="ep-tab ep-tab-on"' : ' aria-selected="false" class="ep-tab"';
                return '<button role="tab"' + sel + ' data-tab="' + t[0] + '">' + t[1] + '</button>';
              }).join('') +
            '</div>' +
            '<button type="button" class="ep-langs" data-act="languages" data-pop>' + I.globeSmall + '<span>8 languages</span>' + I.chevDown + '</button>' +
            '<button type="button" class="ep-iconbtn ep-bookmark" data-act="bookmark" data-pop aria-pressed="' + (S.bookmarks.indexOf(a.id) >= 0 ? 'true' : 'false') + '" aria-label="Bookmark this page">' +
              (S.bookmarks.indexOf(a.id) >= 0 ? I.bookmarkFill : I.bookmark) +
            '</button>' +
          '</div>';
        }

        function renderSubstLine(a) {
          var coords = a.coords
            ? '<span class="ep-coords">Coordinates: <button type="button" class="ep-linklike ep-coordslink" data-act="coords" data-pop>' + I.pin + '<span>' + esc(a.coords) + '</span></button></span>'
            : '';
          var hatnote = a.hatnote
            ? '<div class="ep-hatnote"><i>' + esc(a.hatnote.before) + '<button type="button" class="ep-link ep-redlink" data-redlink="' + esc(a.hatnote.link) + '" data-pop>' + esc(a.hatnote.link) + '</button>.</i></div>'
            : '';
          return '<div class="ep-subst"><span>From Elfipedia, the free encyclopedia</span>' + coords + '</div>' + hatnote;
        }

        function revertBannerHtml() {
          if (S.appealDone) {
            return '<div class="ep-revert ep-revert-denied" role="alert"><span class="ep-revert-icon">' + I.bot + '</span>' +
              '<div class="ep-revert-text"><strong>' + esc(C.site.appealDenied) + '</strong>' +
              '<div class="ep-revert-sub">Strike #' + (S.reverts || 1) + ' stands. Do not write again.</div></div></div>';
          }
          return '<div class="ep-revert" role="alert"><span class="ep-revert-icon">' + I.bot + '</span>' +
            '<div class="ep-revert-text"><strong>Auto-Reverted by ElfModBot_9000:</strong> Suspected Naughty List vandalism detected. Original text restored and your chimney coordinates have been forwarded to Workshop Security.' +
            '<div class="ep-revert-actions"><button type="button" class="ep-btn ep-btn-appeal" data-act="appeal">Appeal to Mrs. Claus</button>' +
            '<span class="ep-revert-count">Strike #' + (S.reverts || 1) + ' on this device</span></div></div></div>';
        }

        function renderArticleView(a) {
          var hatnoteAndSubst = renderSubstLine(a);
          var html = '<div class="ep-article">' +
            '<div class="ep-articlehead">' +
              '<h1 class="ep-h1">' + esc(a.title) + '</h1>' +
              renderTabs(a) +
              hatnoteAndSubst +
            '</div>';
          if (S.tab === 'article') {
            html += (S.revertArmed ? revertBannerHtml() : '') +
              '<div class="ep-content">' +
                (a.ambox ? amboxHtml(a) : '') +
                '<div class="ep-ibwrap">' + renderInfobox(a) + '</div>' +
                renderArticleBody(a) +
              '</div>';
          } else if (S.tab === 'talk') {
            html += renderTalkView(a);
          } else {
            html += renderEditView(a);
          }
          html += '<div class="ep-pagefoot">This page was last edited 0.04 seconds ago, by <button type="button" class="ep-linklike" data-act="botpop" data-pop>ElfModBot_9000</button> (talk)</div>';
          html += '</div>';
          return html;
        }

        function talkEntries(a) {
          var extra = S.talkExtra[a.id] || [];
          return a.talk.concat(extra);
        }

        function renderTalkView(a) {
          citeCount = 0;
          var entries = talkEntries(a);
          var html = '<div class="ep-talk">' +
            '<h1 class="ep-h1 ep-h1-talk">Talk:' + esc(a.title) + '</h1>' +
            '<div class="ep-subst"><span>From Elfipedia, the free discussion page</span></div>' +
            '<div class="ep-talknote">Discuss improvements to this article here. Be civil, sign your posts, and do not appeal to Mrs. Claus — the queue is 40,000 elves deep.</div>';
          entries.forEach(function (t) {
            html += '<div class="ep-comment" style="--indent:' + (t.indent || 0) + '">' +
              '<span class="ep-avatar">' + I.user + '</span>' +
              '<div class="ep-comment-main">' +
                '<div class="ep-comment-head"><button type="button" class="ep-link" data-act="userpage" data-pop>' + esc(t.user) + '</button>' +
                '<span class="ep-comment-when">(talk) · ' + esc(t.when) + '</span></div>' +
                '<p class="ep-comment-text">' + inline(t.text) + '</p>' +
              '</div>' +
            '</div>';
          });
          html += '<form class="ep-addtopic">' +
              '<input class="ep-addtopic-input" type="text" placeholder="Start a new topic (be nice or be reverted)" aria-label="New topic">' +
              '<button type="submit" class="ep-btn ep-btn-blue">Post topic</button>' +
            '</form>';
          html += '</div>';
          return html;
        }

        function sourceOf(a) {
          var parts = [];
          a.sections.forEach(function (s) {
            parts.push('== ' + s.heading + ' ==\n\n' + s.body);
          });
          return parts.join('\n\n');
        }

        function parseWikitext(src) {
          var sections = [];
          var current = { heading: null, paras: [] };
          String(src).split('\n').forEach(function (line) {
            var m = line.match(/^\s*==\s*(.+?)\s*==\s*$/);
            if (m) {
              if (current.heading !== null || current.paras.length) sections.push(current);
              current = { heading: m[1], paras: [] };
            } else if (line.trim()) {
              current.paras.push(line.trim());
            }
          });
          if (current.heading !== null || current.paras.length) sections.push(current);
          return sections;
        }

        function renderEditView(a) {
          var source = S.pendingEdit != null ? S.pendingEdit : sourceOf(a);
          return '<div class="ep-editview">' +
            '<div class="ep-editbar" role="toolbar" aria-label="Markup">' +
              '<button type="button" class="ep-tbbtn" data-edt="bold" title="Bold (triple quotes)"><strong>B</strong></button>' +
              '<button type="button" class="ep-tbbtn" data-edt="italic" title="Italic (double quotes)"><em>I</em></button>' +
              '<button type="button" class="ep-tbbtn" data-edt="link" title="Internal link">[[ ]]</button>' +
              '<button type="button" class="ep-tbbtn" data-edt="strike" title="Strikethrough"><s>S</s></button>' +
            '</div>' +
            '<textarea class="ep-edit-src" spellcheck="false" aria-label="Article source">' + esc(source) + '</textarea>' +
            '<input class="ep-summary" type="text" placeholder="Briefly describe your edit (be honest)" aria-label="Edit summary">' +
            '<div class="ep-editactions">' +
              '<button type="button" class="ep-btn" data-act="cancel-edit">Cancel</button>' +
              '<button type="button" class="ep-btn ep-btn-blue" data-act="publish">' + esc(C.site.publishVerb) + '</button>' +
            '</div>' +
            '<div class="ep-editmeta">Wikitext markup supported. ElfModBot_9000 is watching. ' +
              '· ' + esc(C.site.revertFooter) + ': ' + (S.reverts || 0) + '</div>' +
          '</div>';
        }

        function renderSpecialView(v) {
          citeCount = 0;
          var note = '', body = '';
          if (v.id === 'all') {
            note = C.special.all.note;
            body = '<ol class="ep-speclist">' + ARTICLES.map(function (a) {
              return '<li><button type="button" class="ep-link ep-biglink" data-nav="' + a.id + '">' + esc(a.title) + '</button>' +
                '<span class="ep-spec-sub">' + esc(a.infobox.title) + '</span></li>';
            }).join('') + '</ol>';
          } else if (v.id === 'disputed') {
            note = C.special.disputed.note;
            var flagged = ARTICLES.filter(function (a) { return !!a.ambox; });
            body = '<ul class="ep-disputedlist">' + flagged.map(function (a) {
              var tone = a.amboxTone === 'neutrality' ? 'Neutrality' : a.amboxTone === 'notice' ? 'Notice' : 'Maintenance';
              return '<li class="ep-disputeditem"><span class="ep-ambox-icon ep-disputed-icon">' + I.warn + '</span>' +
                '<span class="ep-disputed-main"><button type="button" class="ep-link" data-nav="' + a.id + '">' + esc(a.title) + '</button>' +
                '<span class="ep-disputed-tone">' + tone + '</span>' +
                '<span class="ep-disputed-text">' + inline(a.ambox) + '</span></span></li>';
            }).join('') + '</ul>';
          } else {
            note = C.special.incidents.note;
            body = '<div class="ep-incidents">' + C.special.incidents.entries.map(function (en) {
              var linkId = en.article && BY_ID[en.article] ? en.article : null;
              var paras = inline(en.what);
              return '<div class="ep-incident">' +
                '<div class="ep-incident-when">' + esc(en.when) + '</div>' +
                '<p class="ep-incident-what">' + paras + '</p>' +
                (linkId ? '<button type="button" class="ep-link ep-incident-link" data-nav="' + linkId + '">Read the article' + I.chevRight + '</button>' : '') +
              '</div>';
            }).join('') + '</div>';
          }
          return '<div class="ep-article ep-special">' +
            '<div class="ep-articlehead"><h1 class="ep-h1">' + esc(C.special[v.id].title) + '</h1>' +
            '<div class="ep-subst"><span>From Elfipedia, the free encyclopedia</span></div></div>' +
            '<p class="ep-special-note">' + esc(note) + '</p>' + body + '</div>';
        }

        function renderSidebar() {
          var a = articleByView(S.view);
          var nav =
            '<div class="ep-sidegroup"><div class="ep-sidelabel">Navigation</div>' +
              '<button type="button" class="ep-sidelink" data-act="home">' + I.home + '<span>Main page</span></button>' +
              '<button type="button" class="ep-sidelink" data-act="random">' + I.shuffle + '<span>Random article</span></button>' +
              '<button type="button" class="ep-sidelink" data-nav-special="disputed">' + I.flag + '<span>Disputed pages</span></button>' +
              '<button type="button" class="ep-sidelink" data-nav-special="incidents">' + I.warn + '<span>Workshop B Incident Log</span></button>' +
            '</div>' +
            '<div class="ep-sidegroup"><div class="ep-sidelabel">All ' + ARTICLES.length + ' articles</div>' +
              ARTICLES.map(function (ar) {
                var on = a && a.id === ar.id ? ' ep-sidelink-on' : '';
                return '<button type="button" class="ep-sidelink ep-sidelink-sub' + on + '" data-nav="' + ar.id + '"><span>' + esc(ar.title) + '</span></button>';
              }).join('') +
            '</div>';
          var toc = '';
          if (a) {
            var secs = sectionsOf(a);
            toc = '<div class="ep-sidegroup ep-tocgroup' + (S.contentsHidden ? ' ep-toc-hidden' : '') + '">' +
              '<div class="ep-sidelabel ep-toclabel">Contents <button type="button" class="ep-hidebtn" data-act="toggle-contents">' + (S.contentsHidden ? '[show]' : '[hide]') + '</button></div>' +
              '<ol class="ep-toc">' + secs.map(function (s, i) {
                return s.heading ? '<li><button type="button" class="ep-toclink" data-scroll="' + sectionId(i) + '">' + esc(s.heading) + '</button></li>' : '';
              }).join('') + '</ol></div>';
          }
          sidebar.innerHTML = nav + toc;
        }

        function renderAppearance() {
          if (S.appearHidden) {
            appear.innerHTML = '<button type="button" class="ep-appear-show" data-act="toggle-appearance">Appearance</button>';
            return;
          }
          var grp = function (label, name, options) {
            return '<div class="ep-appear-group"><div class="ep-appear-label">' + label + '</div>' +
              options.map(function (o) {
                var checked = S.appearance[name] === o[0] ? ' checked' : '';
                return '<label class="ep-appear-opt"><input type="radio" name="ep-' + name + '" value="' + o[0] + '" data-appearance="' + name + '"' + checked + '><span>' + o[1] + '</span></label>';
              }).join('') + '</div>';
          };
          appear.innerHTML =
            '<div class="ep-appear-head"><span>Appearance</span><button type="button" class="ep-hidebtn" data-act="toggle-appearance">hide</button></div>' +
            grp('Text', 'text', [['small', 'Small'], ['standard', 'Standard'], ['large', 'Large']]) +
            grp('Width', 'width', [['standard', 'Standard'], ['wide', 'Wide']]) +
            grp('Color', 'color', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]);
        }

        function updateBackForward() {
          var backBtn = root.querySelector('.ep-backbtn');
          var fwdBtn = root.querySelector('.ep-fwdbtn');
          if (backBtn) backBtn.disabled = S.navIndex <= 0;
          if (fwdBtn) fwdBtn.disabled = S.navIndex >= S.nav.length - 1;
        }

        function renderStage() {
          hidePop();
          closeDropdown();
          var html = S.view.type === 'article'
            ? renderArticleView(BY_ID[S.view.id])
            : renderSpecialView(S.view);
          stage.innerHTML = html;
          renderSidebar();
          renderAppearance();
          updateBackForward();
          var main = root.querySelector('.ep-main');
          if (main) main.scrollTop = 0;
          if (S.focusEdit) {
            S.focusEdit = false;
            var ta = stage.querySelector('.ep-edit-src');
            if (ta) ta.focus();
          }
        }

        function showView(v, fromHistory) {
          if (!fromHistory) {
            S.nav = S.nav.slice(0, S.navIndex + 1);
            S.nav.push(v);
            S.navIndex = S.nav.length - 1;
          }
          S.view = v;
          S.tab = 'article';
          S.pendingEdit = null;
          S.revertArmed = false;
          S.appealDone = false;
          renderStage();
        }

        function navigateArticle(id) {
          if (!BY_ID[id]) return;
          showView({ type: 'article', id: id });
        }

        function step(delta) {
          var ni = S.navIndex + delta;
          if (ni < 0 || ni >= S.nav.length) return;
          S.navIndex = ni;
          S.view = S.nav[ni];
          S.tab = 'article';
          S.pendingEdit = null;
          S.revertArmed = false;
          S.appealDone = false;
          renderStage();
        }

        function closeDropdown() {
          S.ddOpen = false;
          S.ddIndex = -1;
          dd.hidden = true;
          input.setAttribute('aria-expanded', 'false');
        }

        function matches(a, q) {
          var hay = (a.title + ' ' + (a.keys || '') + ' ' + a.sections.map(function (s) { return s.heading; }).join(' ')).toLowerCase();
          return hay.indexOf(q) >= 0;
        }

        function searchResults(q) {
          q = q.trim().toLowerCase();
          if (!q) return [];
          return ARTICLES.filter(function (a) { return matches(a, q); }).slice(0, 6);
        }

        function renderDropdown(q) {
          var results = searchResults(q);
          if (!results.length) {
            dd.innerHTML = '<div class="ep-dd-empty">No results for “' + esc(q) + '”.<br><span>Elf IT has been notified and does not care.</span></div>';
          } else {
            dd.innerHTML = results.map(function (a, i) {
              return '<button type="button" class="ep-dd-item' + (i === S.ddIndex ? ' ep-dd-item-on' : '') + '" role="option" data-nav="' + a.id + '" aria-selected="' + (i === S.ddIndex) + '">' +
                '<span class="ep-dd-title">' + esc(a.title) + '</span>' +
                '<span class="ep-dd-sub">' + esc(a.infobox.title) + '</span>' +
              '</button>';
            }).join('');
          }
          dd.hidden = false;
          S.ddOpen = true;
          input.setAttribute('aria-expanded', 'true');
        }

        function submitSearch() {
          var q = input.value.trim().toLowerCase();
          if (!q) { closeDropdown(); return; }
          var results = searchResults(q);
          if (results.length) {
            navigateArticle(results[0].id);
            input.value = '';
          } else {
            renderDropdown(q);
          }
        }

        function hidePop() {
          pop.hidden = true;
          popTrigger = null;
        }

        function showPop(html, trigger) {
          pop.innerHTML = html;
          pop.hidden = false;
          popTrigger = trigger || null;
          var rr = root.getBoundingClientRect();
          var x = 24, y = 120;
          if (trigger) {
            var r = trigger.getBoundingClientRect();
            x = Math.max(8, Math.min(r.left - rr.left, rr.width - 320));
            y = r.bottom - rr.top + 8;
          }
          pop.style.left = x + 'px';
          pop.style.top = y + 'px';
          pop.style.maxWidth = Math.min(320, rr.width - 16) + 'px';
        }

        function citePopHtml(i) {
          return '<div class="ep-pop-title">Where is this from?</div><div class="ep-pop-body">' + esc(C.citeSources[Number(i) % C.citeSources.length]) + '</div>';
        }

        function togglePop(trigger, html) {
          if (popTrigger === trigger && !pop.hidden) { hidePop(); return; }
          showPop(html, trigger);
        }

        function footPop(label) {
          for (var i = 0; i < C.footerLinks.length; i++) {
            if (C.footerLinks[i].label === label) return C.footerLinks[i].pop;
          }
          return '';
        }

        function toolbarEdit(kind) {
          var ta = stage.querySelector('.ep-edit-src');
          if (!ta) return;
          var start = ta.selectionStart, end = ta.selectionEnd;
          var sel = ta.value.substring(start, end);
          var before = ta.value.substring(0, start), after = ta.value.substring(end);
          var wrap = { bold: ["'''", "'''"], italic: ["''", "''"], link: ['[[', ']]'], strike: ['<s>', '</s>'] }[kind];
          var text = wrap[0] + (sel || (kind === 'link' ? 'Link title' : 'text')) + wrap[1];
          ta.value = before + text + after;
          var caret = before.length + text.length - wrap[1].length;
          ta.focus();
          ta.setSelectionRange(before.length + wrap[0].length, caret);
        }

        function publishEdit() {
          var ta = stage.querySelector('.ep-edit-src');
          if (!ta) return;
          var src = ta.value;
          var editedViewId = S.view.type === 'article' ? S.view.id : 'north-pole';
          S.pendingEdit = src;
          S.tab = 'article';
          renderStage();
          ctx.timeout(function () {
            S.pendingEdit = null;
            S.revertArmed = true;
            S.reverts = (S.reverts || 0) + 1;
            ctx.store.set('reverts', S.reverts);
            if (S.view.type === 'article' && S.view.id === editedViewId && S.tab === 'article') renderStage();
          }, 1500);
        }

        function postTopic(form) {
          var field = form.querySelector('.ep-addtopic-input');
          var text = field && field.value.trim();
          if (!text) return;
          var a = articleByView(S.view);
          if (!a) return;
          if (!S.talkExtra[a.id]) S.talkExtra[a.id] = [];
          S.talkExtra[a.id].push({ user: 'You (anonymous elf)', when: 'just now', indent: 0, text: text });
          renderStage();
          ctx.timeout(function () {
            if (!alive) return;
            S.talkExtra[a.id].push({ user: 'ElfModBot_9000', when: 'just now', indent: 1, text: 'Topic auto-archived: Q4 kudos week. Your contribution has been noted and ignored.' });
            if (S.view.type === 'article' && S.view.id === a.id && S.tab === 'talk') renderStage();
          }, 1200);
        }

        ctx.on(root, 'click', function (e) {
          var t = e.target;

          if (!pop.hidden && !t.closest('.ep-pop') && !t.closest('[data-pop]')) hidePop();
          if (S.ddOpen && !t.closest('.ep-search')) closeDropdown();

          var navBtn = t.closest('[data-nav]');
          if (navBtn) { navigateArticle(navBtn.getAttribute('data-nav')); return; }

          var specBtn = t.closest('[data-nav-special]');
          if (specBtn) { showView({ type: 'special', id: specBtn.getAttribute('data-nav-special') }); return; }

          var tabBtn = t.closest('[data-tab]');
          if (tabBtn) {
            S.tab = tabBtn.getAttribute('data-tab');
            S.focusEdit = S.tab === 'edit';
            renderStage();
            return;
          }

          var scrollBtn = t.closest('[data-scroll]');
          if (scrollBtn) {
            var target = stage.querySelector('#' + scrollBtn.getAttribute('data-scroll'));
            var main = root.querySelector('.ep-main');
            if (target && main) {
              var top = target.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 12;
              main.scrollTo({ top: top, behavior: reduced ? 'auto' : 'smooth' });
            }
            return;
          }

          var citeBtn = t.closest('[data-cite]');
          if (citeBtn) { togglePop(citeBtn, citePopHtml(citeBtn.getAttribute('data-cite'))); return; }

          var redBtn = t.closest('[data-redlink]');
          if (redBtn) {
            var name = redBtn.getAttribute('data-redlink');
            togglePop(redBtn, '<div class="ep-pop-title">' + esc(name) + '</div><div class="ep-pop-body">This page does not exist yet.<br><span class="ep-pop-muted">Elf IT declined to review it.</span></div><div class="ep-pop-actions"><button type="button" class="ep-btn ep-btn-small" data-act="redlink-create">Request creation (Level-5)</button></div>');
            return;
          }

          var actBtn = t.closest('[data-act]');
          if (!actBtn) return;
          var act = actBtn.getAttribute('data-act');

          if (act === 'toggle-nav') { S.navTouched = true; S.navCollapsed = !S.navCollapsed; root.classList.toggle('ep-nav-collapsed', S.navCollapsed); }
          else if (act === 'back') step(-1);
          else if (act === 'fwd') step(1);
          else if (act === 'home') showView({ type: 'article', id: 'north-pole' });
          else if (act === 'random') {
            var pool = ARTICLES.filter(function (ar) { return !(S.view.type === 'article' && S.view.id === ar.id); });
            navigateArticle(pool[Math.floor(Math.random() * pool.length)].id);
          }
          else if (act === 'tab-edit') { S.tab = 'edit'; S.focusEdit = true; renderStage(); }
          else if (act === 'publish') publishEdit();
          else if (act === 'cancel-edit') { S.tab = 'article'; S.pendingEdit = null; renderStage(); }
          else if (act === 'toggle-contents') { S.contentsHidden = !S.contentsHidden; renderSidebar(); }
          else if (act === 'toggle-appearance') { S.appearHidden = !S.appearHidden; renderAppearance(); }
          else if (act === 'bookmark') {
            var cur = S.view.type === 'article' ? S.view.id : null;
            if (cur) {
              var idx = S.bookmarks.indexOf(cur);
              var added = idx < 0;
              if (added) S.bookmarks.push(cur); else S.bookmarks.splice(idx, 1);
              ctx.store.set('bookmarks', S.bookmarks);
              renderStage();
              var again = root.querySelector('.ep-bookmark');
              showPop('<div class="ep-pop-body">' + (added ? 'Saved to Workshop B reading queue (Q4).' : 'Removed from the Workshop B reading queue.') + '</div>', again);
            }
          }
          else if (act === 'coords') togglePop(actBtn, '<div class="ep-pop-title">' + esc('90°N 0°E') + '</div><div class="ep-pop-body">The chimney axis. Variance: ±0 since forever. Called in every Tuesday.</div>');
          else if (act === 'languages') togglePop(actBtn, '<div class="ep-pop-title">Read this in another dialect</div><div class="ep-pop-body">' +
            '<button type="button" class="ep-poplink" data-nav="north-pole">Северный полюс</button><span class="ep-pop-muted">Sleigh-Cyrillic</span><br>' +
            '<button type="button" class="ep-poplink" data-nav="north-pole">北极点</button><span class="ep-pop-muted">Pólese</span><br>' +
            '<button type="button" class="ep-poplink" data-nav="north-pole">Le pôle grand</button><span class="ep-pop-muted">Pólese du Nord</span><br>' +
            '<span class="ep-pop-muted">8 more dialects queued for Q1 review.</span></div>');
          else if (act === 'donate') togglePop(actBtn, '<div class="ep-pop-title">Donate to Elfipedia</div><div class="ep-pop-body">Donations accepted in candy canes, loose buttons and pre-2019 Disco Bears. Acknowledged by ElfModBot_9000 within 0.04 seconds.</div>');
          else if (act === 'login') togglePop(actBtn, '<div class="ep-pop-title">Log in</div><div class="ep-pop-body">Accounts are disabled during Q4. If you are the CEO, stop typing the Wi-Fi password into this box.</div>');
          else if (act === 'userpage') togglePop(actBtn, '<div class="ep-pop-title">User page</div><div class="ep-pop-body">User pages are disabled on the pole during Q4.</div>');
          else if (act === 'botpop') togglePop(actBtn, '<div class="ep-pop-title">ElfModBot_9000</div><div class="ep-pop-body">Automated moderation entity. Reverts first, asks never. Error rate: 0.00%. Appeals granted since 1842: 3.</div>');
          else if (act === 'footpop') togglePop(actBtn, '<div class="ep-pop-body">' + esc(footPop(actBtn.getAttribute('data-pop'))) + '</div>');
          else if (act === 'redlink-create') { pop.innerHTML = '<div class="ep-pop-title">Request denied.</div><div class="ep-pop-body">Reviewed in 0.04 seconds.<br><span class="ep-pop-muted">— ElfModBot_9000</span></div>'; }
          else if (act === 'appeal') { S.appealDone = true; renderStage(); }
        });

        ctx.on(root, 'change', function (e) {
          var t = e.target;
          var pick = t.getAttribute && t.getAttribute('data-appearance');
          if (!pick) return;
          S.appearance[pick] = t.value;
          root.setAttribute('data-' + pick, t.value);
          ctx.store.set('appearance', S.appearance);
        });

        ctx.on(root, 'input', function (e) {
          if (e.target !== input) return;
          var q = input.value.trim();
          S.ddIndex = -1;
          if (!q) { closeDropdown(); return; }
          renderDropdown(q);
        });

        ctx.on(root, 'submit', function (e) {
          var form = e.target;
          if (form.classList.contains('ep-search')) {
            e.preventDefault();
            submitSearch();
          } else if (form.classList.contains('ep-addtopic')) {
            e.preventDefault();
            postTopic(form);
          }
        });

        ctx.on(root, 'click', function (e) {
          var item = e.target.closest && e.target.closest('.ep-dd-item');
          if (!item) return;
          navigateArticle(item.getAttribute('data-nav'));
          input.value = '';
          closeDropdown();
        });

        ctx.on(window, 'keydown', function (e) {
          if (e.key === 'Escape') {
            if (!pop.hidden || S.ddOpen) {
              hidePop();
              closeDropdown();
              e.preventDefault();
            }
            return;
          }
          if (!S.ddOpen) return;
          var items = dd.querySelectorAll('.ep-dd-item');
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            var delta = e.key === 'ArrowDown' ? 1 : -1;
            var next = S.ddIndex + delta;
            if (next < 0) next = items.length - 1;
            if (next >= items.length) next = 0;
            S.ddIndex = next;
            for (var i = 0; i < items.length; i++) items[i].classList.toggle('ep-dd-item-on', i === S.ddIndex);
            e.preventDefault();
          } else if (e.key === 'Enter' && S.ddIndex >= 0 && items[S.ddIndex]) {
            e.preventDefault();
            navigateArticle(items[S.ddIndex].getAttribute('data-nav'));
            input.value = '';
            closeDropdown();
          }
        });

        ctx.on(root, 'mousedown', function (e) {
          var tb = e.target.closest && e.target.closest('[data-edt]');
          if (tb) {
            e.preventDefault();
            toolbarEdit(tb.getAttribute('data-edt'));
          }
        });

        renderStage();
      }
    }
  });
})();
