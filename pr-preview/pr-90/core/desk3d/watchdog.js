/*
 * core/desk3d/watchdog.js: the 3D desk never leaves a visitor at a blank screen. Daniel-owned.
 * The 3D desk is the default, so it has to work on any computer that opens the site: a Chromebook, a school laptop with
 * no graphics chip, a browser with graphics acceleration turned off. When it can't run well there, the visitor gets the
 * classic desk instead, quietly:
 *
 *   - no fast graphics: scene.js refuses a software-only WebGL (no graphics chip, or acceleration off), so mount fails
 *     and boot.js mounts the classic desk at once (see strict());
 *   - it breaks: an uncaught error from core or a library while the desk starts (the first BOOT seconds);
 *   - it never gets going: the OS hasn't booted after BOOT seconds, or the desk drew fewer than FRAMES.min frames
 *     between FRAMES.from and FRAMES.to seconds (far too slow to use; skipped while an App, the phone's turn-sideways
 *     card or a hidden tab has the desk paused);
 *   - its graphics crash mid-visit (the WebGL context is lost and not back within LOST seconds).
 *
 * Falling back reloads the page as ?desk=classic (keeping any #app link) and remembers it for the rest of the browser
 * session, so the visitor isn't sent through the failing 3D desk again on every reload.
 * Asking for the 3D desk by name (?desk=3d: the check, a developer) turns all this off: the desk then always tries, and
 * a problem shows as a console error instead of being hidden.
 */
(function () {
  'use strict';

  var BOOT = 15;                            // seconds the desk has to boot, and during which a core error falls back
  var FRAMES = { from: 2, to: 10, min: 12 }; // fewer than `min` frames drawn in that window: too slow to use
  var LOST = 3;                             // seconds a lost WebGL context has to come back
  var KEY = 'noel.desk3dFailed';            // sessionStorage: this browser session already fell back

  var asked = new URLSearchParams(location.search).get('desk');

  /* Whether the desk should be careful (it is the default) rather than forced on (?desk=3d). */
  function strict() {
    return asked !== '3d';
  }

  /* Whether this browser session already fell back: boot.js then goes straight to the classic desk. */
  function failedBefore() {
    if (!strict()) return false;
    try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }

  var done = false;
  /* Reloads as the classic desk, keeping the visitor's #app link. */
  function fallBack(why) {
    if (done || !strict()) {
      if (!done && !strict()) console.error('[NOEL] the 3D desk is struggling (' + why + '); ?desk=3d keeps it on');
      return;
    }
    done = true;
    console.warn('[NOEL] the 3D desk could not run well here (' + why + '): switching to the classic desk');
    try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* storage unavailable: just this load */ }
    var params = new URLSearchParams(location.search);
    params.set('desk', 'classic');
    location.replace(location.pathname + '?' + params.toString() + location.hash);
  }

  /* Starts watching (desk3d.js, once the 3D desk has mounted). `scene` is scene.js's, `canvas` its WebGL canvas. */
  function watch(scene, canvas) {
    if (!strict()) return;
    var t0 = performance.now();
    var frames = 0;
    var paused = false; // something legitimately stopped the drawing at some point in the window
    scene.onFrame(function () {
      var t = (performance.now() - t0) / 1000;
      if (t >= FRAMES.from && t <= FRAMES.to) frames++;
    });

    function deskPaused() {
      return document.hidden ||
        (NOEL.fullscreen && NOEL.fullscreen.isOpen()) ||
        document.querySelector('.desk--phone') !== null; // phones: the turn-sideways card can pause the desk
    }
    var pollId = setInterval(function () {
      if (deskPaused()) paused = true;
    }, 250);

    setTimeout(function () {
      clearInterval(pollId);
      if (!paused && !deskPaused() && frames < FRAMES.min) fallBack('only ' + frames + ' frames in ' + (FRAMES.to - FRAMES.from) + ' s');
    }, FRAMES.to * 1000 + 50);

    setTimeout(function () {
      if (!document.documentElement.classList.contains('is-booted')) fallBack('it did not boot in ' + BOOT + ' s');
    }, BOOT * 1000);

    function onError(e) {
      if ((performance.now() - t0) / 1000 > BOOT) return;
      var file = (e && e.filename) || '';
      if (/\/(core|vendor)\//.test(file)) fallBack('an error in ' + file.replace(/^.*\/(core|vendor)\//, '$1/') + ': ' + (e.message || 'unknown'));
    }
    window.addEventListener('error', onError);
    setTimeout(function () { window.removeEventListener('error', onError); }, BOOT * 1000);

    var lostId = 0;
    canvas.addEventListener('webglcontextlost', function () {
      lostId = setTimeout(function () { fallBack('the graphics stopped (WebGL context lost)'); }, LOST * 1000);
    });
    canvas.addEventListener('webglcontextrestored', function () { clearTimeout(lostId); });
  }

  NOEL.desk3d.watchdog = { strict: strict, failedBefore: failedBefore, watch: watch, fallBack: fallBack };
})();
