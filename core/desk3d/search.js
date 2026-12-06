/*
 * core/desk3d/search.js: the quiet search panel (Ctrl/Cmd+K, or / when not typing). Daniel-owned.
 * Type a name, Enter: Santa picks that Object up (an App) or Inspects it (a Toy or Gadget). Up/Down move through the
 * matches, Escape closes. Uses the classic desk's palette look (.palette in shell.css) and its matching rule: the
 * title, blurb or id contains what you typed.
 * The shortcuts do nothing while an App or Inspect is open, so Escape always belongs to the topmost thing.
 */
(function () {
  'use strict';

  var wrap = null;
  var input = null;
  var list = null;
  var items = [];
  var active = 0;
  var lastFocus = null;

  function isOpen() { return !!wrap && !wrap.hidden; }

  function build(desk) {
    wrap = document.createElement('div');
    wrap.className = 'palette';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="palette__scrim"></div>' +
      '<div class="palette__panel" role="dialog" aria-modal="true" aria-label="Search the desk">' +
        '<div class="palette__field">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>' +
          '<input class="palette__input" type="text" placeholder="Search the desk" autocomplete="off" spellcheck="false"' +
          ' role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list">' +
        '</div>' +
        '<ul class="palette__list" id="palette-list" role="listbox"></ul>' +
        '<p class="palette__foot"><kbd>&uarr;</kbd><kbd>&darr;</kbd> move <kbd>Enter</kbd> open <kbd>Esc</kbd> close</p>' +
      '</div>';
    desk.appendChild(wrap);
    input = wrap.querySelector('.palette__input');
    list = wrap.querySelector('.palette__list');

    wrap.querySelector('.palette__scrim').addEventListener('click', close);
    input.addEventListener('input', function () { active = 0; filter(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, items.length); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % Math.max(1, items.length); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } // the panel's Escape is its own
    });
    window.addEventListener('keydown', function (e) {
      var el = document.activeElement;
      var typing = !!el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable);
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (isOpen()) close(); else if (!NOEL.fullscreen.isOpen() && !NOEL.desk3d.inspect.current()) open();
      } else if (e.key === '/' && !typing && !isOpen() && !NOEL.fullscreen.isOpen() && !NOEL.desk3d.inspect.current()) {
        e.preventDefault();
        open();
      }
    });
  }

  function filter() {
    var q = input.value.trim().toLowerCase();
    items = NOEL.slots().filter(function (s) {
      return !q || (s.title + ' ' + (s.blurb || '') + ' ' + s.id).toLowerCase().indexOf(q) !== -1;
    });
    active = Math.min(active, Math.max(0, items.length - 1));
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = '<li class="palette__none">Nothing on the desk matches that.</li>';
      input.removeAttribute('aria-activedescendant');
      return;
    }
    items.forEach(function (s, i) {
      var li = document.createElement('li');
      li.id = 'palette-opt-' + s.id;
      li.className = 'palette__item';
      li.setAttribute('role', 'option');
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
    NOEL.desk3d.activate(s.id);
  }

  function open() {
    if (isOpen()) return;
    lastFocus = document.activeElement;
    wrap.hidden = false;
    input.value = '';
    active = 0;
    filter();
    input.focus();
  }

  function close() {
    if (!isOpen()) return;
    input.blur();
    wrap.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  NOEL.desk3d.search = {
    mount: build,
    isOpen: isOpen,
    /* For the check: the ids the panel lists now. */
    results: function () { return items.map(function (s) { return s.id; }); }
  };
})();
