/*
 * core/fullscreen.js: the full-screen host for the 3D desk. Daniel-owned.
 * Same shape as NOEL.windows (init, create, isPhone), so the kernel opens Apps through whichever is NOEL.host.
 * One App at a time on a full-viewport stage above the scene, fading in. Core's Put down control sits top-left
 * (it shrinks to its arrow after a few seconds and brightens when the pointer comes near); Escape and the
 * browser's Back put the App down too. Each App gets a history entry (#app=<id>) so Back returns to the desk.
 */
(function () {
  'use strict';

  var PUTDOWN = {
    compactAfter: 3000, // ms before the label shrinks to the arrow (never on touch screens)
    near: 160,          // px: the compact arrow brightens when the pointer is this close
    fadeOut: 160        // ms: the stage fades out faster than it fades in (240 ms, in shell.css)
  };

  var layer = null;
  var current = null;     // the open stage's api, or null
  var baseTitle = '';     // document.title on the desk, restored on close
  var backPending = false; // a history.back() of ours hasn't landed yet
  var pushAfterBack = null; // the id whose entry waits for it
  var phoneQuery = window.matchMedia('(max-width: 760px)');
  var coarseQuery = window.matchMedia('(pointer: coarse)');

  function init(el) {
    layer = el;
    baseTitle = document.title;
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && current) current.close();
    });
    window.addEventListener('popstate', function () {
      if (backPending) { // our own Back landed: now the waiting App can have its entry
        backPending = false;
        if (current && current.id === pushAfterBack) pushEntry(current.id);
        pushAfterBack = null;
        return;
      }
      if (current && !(history.state && history.state.noelApp === current.id)) current.close({ fromHistory: true });
    });
  }

  function pushEntry(id) {
    if (backPending) { pushAfterBack = id; return; } // pushing now would be undone by the pending Back
    history.pushState({ noelApp: id }, '', '#app=' + id);
  }

  function create(opts) {
    // One at a time: the next App takes over the old one's history entry rather than stacking another.
    var inherit = current && history.state && history.state.noelApp === current.id;
    if (current) current.close({ replacing: true });

    var el = document.createElement('section');
    el.className = 'stage';
    el.dataset.app = opts.id;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.tabIndex = -1;
    el.innerHTML =
      '<div class="stage__body"></div>' +
      '<button class="putdown" type="button" aria-keyshortcuts="Escape">' +
        '<span class="putdown__arrow" aria-hidden="true">←</span>' +
        '<span class="putdown__more"><span class="putdown__label">Put down</span> <kbd>Esc</kbd></span>' +
      '</button>';
    var body = el.querySelector('.stage__body');
    var button = el.querySelector('.putdown');

    var compactTimer = coarseQuery.matches ? 0 : setTimeout(function () {
      button.classList.add('is-compact');
    }, PUTDOWN.compactAfter);

    function onPointerMove(e) {
      var r = button.getBoundingClientRect();
      var dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
      var dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      button.classList.toggle('is-near', Math.hypot(dx, dy) <= PUTDOWN.near);
    }
    document.addEventListener('pointermove', onPointerMove);

    function setTitle(t) {
      el.setAttribute('aria-label', t);
      button.setAttribute('aria-label', 'Put down ' + t);
      document.title = t + " · Santa's Workplace";
    }

    function focus() {
      if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    }

    var closed = false;
    /* how.fromHistory: Back already left our entry. how.replacing: the next App takes the entry over. */
    function close(how) {
      if (closed) return;
      closed = true;
      how = how || {};
      current = null;
      clearTimeout(compactTimer);
      document.removeEventListener('pointermove', onPointerMove);
      opts.onClose(); // tear the App down immediately; the fade is only visual
      document.title = baseTitle;
      if (!how.fromHistory && !how.replacing && history.state && history.state.noelApp === opts.id) {
        backPending = true;
        history.back();
      }
      el.classList.add('is-leaving');
      var anim = el.animate ? el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: PUTDOWN.fadeOut,
        easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out'
      }) : null;
      if (anim) anim.onfinish = function () { el.remove(); };
      else el.remove();
    }

    button.addEventListener('click', function () { close(); });

    setTitle(opts.title);
    layer.appendChild(el);
    if (inherit) history.replaceState({ noelApp: opts.id }, '', '#app=' + opts.id);
    else pushEntry(opts.id);

    current = { id: opts.id, el: el, body: body, setTitle: setTitle, focus: focus, close: close };
    focus();
    return current;
  }

  NOEL.fullscreen = {
    init: init,
    create: create,
    isPhone: function () { return phoneQuery.matches; }
  };
})();
