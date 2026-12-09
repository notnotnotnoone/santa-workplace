/*
 * core/fullscreen.js: the full-screen host for the 3D desk. Daniel-owned.
 * Same shape as NOEL.windows (init, create, isPhone), so the kernel opens Apps through whichever is NOEL.host.
 * One App at a time on a full-viewport stage above the scene, fading in. Core's Put down control sits top-left
 * (it shrinks to its arrow after a few seconds and brightens when the pointer comes near); Escape and the
 * browser's Back put the App down too. Each App gets a history entry (#app=<id>) so Back returns to the desk, and
 * Forward onto that entry picks the App up again.
 * Escape is decided after the key's dispatch has finished, so an App that handles Escape itself (preventDefault, in
 * any listener, including the documented ctx.on(window, 'keydown', ...)) keeps it.
 */
(function () {
  'use strict';

  var PUTDOWN = {
    compactAfter: 3000, // ms before the label shrinks to the arrow (never on touch screens)
    near: 160,          // px: the compact arrow brightens when the pointer is this close
    fadeOut: 160        // ms: the stage fades out faster than it fades in (240 ms, in shell.css); both are plain
                        // opacity fades, kept under reduced motion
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
    layer.tabIndex = -1; // focus returns here when an App is put down, rather than falling to <body>
    baseTitle = document.title;
    window.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.isComposing || !current) return;
      // Listeners the App added later (window bubble runs last) haven't run yet: decide once the dispatch is over.
      // A microtask is too early; microtasks run between listeners.
      var open = current;
      setTimeout(function () { if (!e.defaultPrevented && current === open) open.close(); }, 0);
    });
    window.addEventListener('popstate', function () {
      if (backPending) { // our own Back landed: now the waiting App can have its entry
        backPending = false;
        if (current && current.id === pushAfterBack) pushEntry(current.id);
        pushAfterBack = null;
        return;
      }
      var want = history.state && history.state.noelApp;
      if (current && current.id !== want) current.close({ fromHistory: true });
      // Forward onto an App's entry picks it up again (create reuses the entry instead of pushing another).
      if (want && !current && NOEL.slots().some(function (s) { return s.id === want; })) NOEL.open(want);
    });
  }

  function pushEntry(id) {
    if (backPending) { pushAfterBack = id; return; } // pushing now would be undone by the pending Back
    history.pushState({ noelApp: id }, '', '#app=' + id);
  }

  /*
   * Core's Put down control: appended to `parent`, fully labelled for a few seconds, then just the arrow, brighter
   * when the pointer comes near. Shared by the App stage and Inspect. destroy() stops its timer and listener
   * (the caller removes `parent`).
   */
  function makePutdown(parent, onClick) {
    var button = document.createElement('button');
    button.className = 'putdown';
    button.type = 'button';
    button.setAttribute('aria-keyshortcuts', 'Escape');
    button.innerHTML =
      '<span class="putdown__arrow" aria-hidden="true">←</span>' +
      '<span class="putdown__more"><span class="putdown__label">Put down</span> <kbd>Esc</kbd></span>';
    parent.appendChild(button);

    // Never on touch screens, and never at a foyer kiosk (core/foyer.js): there Put down stays fully labelled.
    var stayFull = coarseQuery.matches || document.documentElement.classList.contains('is-kiosk');
    var compactTimer = stayFull ? 0 : setTimeout(function () {
      button.classList.add('is-compact');
    }, PUTDOWN.compactAfter);

    function onPointerMove(e) {
      var r = button.getBoundingClientRect();
      var dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
      var dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      button.classList.toggle('is-near', Math.hypot(dx, dy) <= PUTDOWN.near);
    }
    document.addEventListener('pointermove', onPointerMove);
    button.addEventListener('click', onClick);

    return {
      button: button,
      destroy: function () {
        clearTimeout(compactTimer);
        document.removeEventListener('pointermove', onPointerMove);
      }
    };
  }

  function create(opts) {
    // One at a time: the next App takes over the old one's history entry rather than stacking another. An entry
    // that is already this App's (Forward, or a reload while it was open) is reused as it is.
    var entry = history.state && history.state.noelApp;
    var reuse = !backPending && (entry === opts.id || (current && entry === current.id));
    if (current) current.close({ replacing: true });

    var el = document.createElement('section');
    el.className = 'stage';
    el.dataset.app = opts.id;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.tabIndex = -1;
    el.innerHTML = '<div class="stage__body"></div>';
    var body = el.querySelector('.stage__body');
    var putdown = makePutdown(el, function () { close(); });
    var button = putdown.button;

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
      putdown.destroy();
      opts.onClose(); // tear the App down immediately; the fade is only visual
      document.title = baseTitle;
      if (el.contains(document.activeElement)) layer.focus({ preventScroll: true });
      if (!how.fromHistory && !how.replacing && history.state && history.state.noelApp === opts.id) {
        backPending = true;
        history.back();
      }
      el.classList.add('is-leaving');
      // Opacity only, so reduced motion keeps it too (a plain fade, no movement).
      var anim = el.animate ? el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: PUTDOWN.fadeOut,
        easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out'
      }) : null;
      if (anim) anim.onfinish = function () { el.remove(); };
      else el.remove();
    }

    setTitle(opts.title);
    layer.appendChild(el);
    if (reuse) history.replaceState({ noelApp: opts.id }, '', '#app=' + opts.id);
    else pushEntry(opts.id);

    current = { id: opts.id, el: el, body: body, setTitle: setTitle, focus: focus, close: close };
    focus();
    return current;
  }

  NOEL.fullscreen = {
    init: init,
    create: create,
    makePutdown: makePutdown,
    isOpen: function () { return !!current; },
    /* A narrow window (as on the classic desk), or a phone by the 3D desk's rule (phone.js), which a sideways phone,
       wider than the narrow rule, also meets: laptop-only Apps show their card there too. */
    isPhone: function () {
      return phoneQuery.matches || !!(NOEL.desk3d && NOEL.desk3d.phone && NOEL.desk3d.phone.is());
    }
  };
})();
