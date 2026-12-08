/*
 * core/dev/dev.js: ?dev=1 developer HUD bootstrapper & shell.
 * Classic script, 100% file:// compatible, zero network calls, zero emojis.
 */
(function () {
  'use strict';

  if (window.NOEL_DEV) return;

  var MODULES = [
    'core/dev/dev-perf.js',
    'core/dev/dev-screen.js',
    'core/dev/dev-backend.js',
    'core/dev/dev-foyer.js',
    'core/dev/dev-desk.js',
    'core/dev/dev-radar.js'
  ];

  var bus = {};
  var tabs = [];
  var reportFns = {};
  var activeTabId = null;
  var drawerOpen = false;
  var pillState = { fps: 0, headroom: 0, status: 'ok', errors: 0, net: 0, uncapped: false };

  function on(name, fn) {
    (bus[name] = bus[name] || []).push(fn);
    return function () {
      var list = bus[name];
      if (!list) return;
      var i = list.indexOf(fn);
      if (i !== -1) list.splice(i, 1);
    };
  }

  function emit(name, data) {
    (bus[name] || []).slice().forEach(function (fn) {
      try { fn(data); } catch (e) { /* keep dev HUD isolated */ }
    });
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'html') node.innerHTML = String(v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'hidden') node.hidden = !!v;
        else node.setAttribute(k, String(v));
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  /* ------------------------------------------------------------------ shell DOM */

  var root = el('div', { class: 'noel-dev', 'data-noel-dev': '1' });

  var dotEl = el('span', { class: 'noel-dev__dot' });
  var fpsEl = el('span', { text: '-- / --*' });
  var modeTagEl = el('span', { class: 'noel-dev__pill-tag', text: 'DEV' });
  var errBadgeEl = el('span', { class: 'noel-dev__pill-badge', hidden: true, text: '0 err' });
  var netBadgeEl = el('span', { class: 'noel-dev__pill-badge noel-dev__pill-badge--warn', hidden: true, text: '0 net' });

  var pill = el('button', { type: 'button', class: 'noel-dev__pill', title: 'Toggle Dev HUD (`)' }, [
    dotEl, fpsEl, modeTagEl, errBadgeEl, netBadgeEl
  ]);

  var titleIcon = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4L1.5 8 5 12"/><path d="M11 4l3.5 4L11 12"/><path d="M9 2.5l-2 11"/></svg>';
  var closeBtn = el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Hide (`)', onClick: function () { setOpen(false); } });
  var header = el('div', { class: 'noel-dev__header' }, [
    el('div', { class: 'noel-dev__title', html: titleIcon + '<span>NOEL Dev Mode</span>' }),
    el('div', { class: 'noel-dev__header-actions' }, [
      el('span', { class: 'noel-dev__badge noel-dev__badge--accent', text: location.protocol === 'file:' ? 'file://' : location.host }),
      closeBtn
    ])
  ]);

  var tabBar = el('div', { class: 'noel-dev__tabs' });
  var bodyEl = el('div', { class: 'noel-dev__body' });
  var drawer = el('aside', { class: 'noel-dev__drawer', hidden: true }, [header, tabBar, bodyEl]);

  root.appendChild(drawer);
  root.appendChild(pill);

  function mountRoot() {
    if (document.body && !root.parentNode) document.body.appendChild(root);
  }
  if (document.body) mountRoot();
  else document.addEventListener('DOMContentLoaded', mountRoot);

  function setOpen(open) {
    drawerOpen = !!open;
    drawer.hidden = !drawerOpen;
    emit('drawer', { open: drawerOpen });
  }

  /* ------------------------------------------------------------------ pill dragging */

  var dragMoved = false;
  pill.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    dragMoved = false;
    var startX = e.clientX;
    var startY = e.clientY;
    var rect = pill.getBoundingClientRect();
    var offX = startX - rect.left;
    var offY = startY - rect.top;

    function onMove(ev) {
      if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 4) return;
      dragMoved = true;
      var x = Math.max(8, Math.min(window.innerWidth - rect.width - 8, ev.clientX - offX));
      var y = Math.max(8, Math.min(window.innerHeight - rect.height - 8, ev.clientY - offY));
      pill.style.left = x + 'px';
      pill.style.top = y + 'px';
      pill.style.right = 'auto';
      pill.style.bottom = 'auto';
    }
    function onUp() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  pill.addEventListener('click', function () {
    if (dragMoved) { dragMoved = false; return; }
    setOpen(!drawerOpen);
  });

  // Backtick toggles HUD; never touches Escape so app Put Down / dialogs stay authentic.
  window.addEventListener('keydown', function (e) {
    if (e.key !== '`') return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    setOpen(!drawerOpen);
  });

  /* ------------------------------------------------------------------ tabs & pill state */

  function renderTabs() {
    tabs.sort(function (a, b) { return (a.order || 99) - (b.order || 99); });
    tabBar.innerHTML = '';
    tabs.forEach(function (t) {
      var btn = el('button', {
        type: 'button',
        class: 'noel-dev__tab' + (t.id === activeTabId ? ' noel-dev__tab--active' : ''),
        text: t.label,
        onClick: function () { selectTab(t.id); }
      });
      t.tabBtn = btn;
      tabBar.appendChild(btn);
    });
  }

  function selectTab(id) {
    activeTabId = id;
    tabs.forEach(function (t) {
      var onThis = t.id === id;
      if (t.tabBtn) t.tabBtn.classList.toggle('noel-dev__tab--active', onThis);
      if (t.panel) t.panel.hidden = !onThis;
    });
    emit('tab', { id: id });
  }

  function registerTab(spec) {
    var panel = el('div', { class: 'noel-dev__panel', hidden: true });
    bodyEl.appendChild(panel);
    var entry = { id: spec.id, label: spec.label, order: spec.order || 99, panel: panel, tabBtn: null };
    tabs.push(entry);
    try { spec.mount(panel, window.NOEL_DEV); } catch (e) {
      panel.appendChild(el('div', { class: 'noel-dev__log-row noel-dev__log-row--bad', text: 'Tab mount error: ' + e.message }));
    }
    renderTabs();
    if (!activeTabId || entry.order === 1) selectTab(entry.id);
  }

  function setPill(patch) {
    Object.keys(patch || {}).forEach(function (k) { pillState[k] = patch[k]; });
    var fpsText = (pillState.fps || '--') + ' / ' + (pillState.headroom || '--') + '*';
    fpsEl.textContent = fpsText;
    modeTagEl.textContent = pillState.uncapped ? 'UNCAP' : 'DEV';
    dotEl.className = 'noel-dev__dot' + (pillState.status === 'bad' ? ' noel-dev__dot--bad' : pillState.status === 'warn' ? ' noel-dev__dot--warn' : '');

    if (pillState.errors > 0) {
      errBadgeEl.hidden = false;
      errBadgeEl.textContent = pillState.errors + ' err';
    } else {
      errBadgeEl.hidden = true;
    }

    if (pillState.net > 0) {
      netBadgeEl.hidden = false;
      netBadgeEl.textContent = pillState.net + ' net';
    } else {
      netBadgeEl.hidden = true;
    }
  }

  function registerReport(name, fn) {
    reportFns[name] = fn;
  }

  function collectReport() {
    var lines = [
      '# Santa\'s Workplace Dev Report',
      '- URL: ' + location.href,
      '- Viewport: ' + window.innerWidth + 'x' + window.innerHeight + ' (DPR ' + (window.devicePixelRatio || 1) + ')',
      '- Open Apps: ' + (window.NOEL && NOEL._debug ? (NOEL._debug.running().join(', ') || 'none') : 'n/a'),
      ''
    ];
    Object.keys(reportFns).forEach(function (name) {
      try {
        var out = reportFns[name]();
        if (out) lines.push('## ' + name + '\n' + out + '\n');
      } catch (e) {
        lines.push('## ' + name + '\nError collecting section: ' + e.message + '\n');
      }
    });
    return lines.join('\n');
  }

  window.NOEL_DEV = {
    root: root,
    on: on,
    emit: emit,
    el: el,
    copyText: copyText,
    registerTab: registerTab,
    selectTab: selectTab,
    setOpen: setOpen,
    isOpen: function () { return drawerOpen; },
    setPill: setPill,
    registerReport: registerReport,
    collectReport: collectReport
  };

  /* ------------------------------------------------------------------ sequential module loader */

  var ver = window.NOEL_BUILD ? '?v=' + window.NOEL_BUILD : '';
  function loadNext(idx) {
    if (idx >= MODULES.length) {
      emit('ready', { modules: MODULES.length });
      return;
    }
    var s = document.createElement('script');
    s.src = MODULES[idx] + ver;
    s.onload = function () { loadNext(idx + 1); };
    s.onerror = function () { loadNext(idx + 1); };
    document.head.appendChild(s);
  }
  loadNext(0);
})();
