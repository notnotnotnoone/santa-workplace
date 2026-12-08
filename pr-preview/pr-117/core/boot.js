/* core/boot.js: starts the OS. Daniel-owned. */
(function () {
  'use strict';

  // Dev mode (?dev=1 only): zero scripts, styles or listeners load unless explicitly requested.
  if (new URLSearchParams(location.search).get('dev') === '1') {
    var devLink = document.createElement('link');
    devLink.rel = 'stylesheet';
    devLink.href = 'core/dev/dev.css' + (window.NOEL_BUILD ? '?v=' + window.NOEL_BUILD : '');
    document.head.appendChild(devLink);
    var devScript = document.createElement('script');
    devScript.src = 'core/dev/dev.js' + (window.NOEL_BUILD ? '?v=' + window.NOEL_BUILD : '');
    document.head.appendChild(devScript);
  }

  // The 3D desk is the default (it makes NOEL.fullscreen the host); without WebGL it returns false and the classic
  // desk takes over, with its windows. ?desk=classic asks for the classic desk; ?desk=3d still works as before.
  var el = document.getElementById('desk');
  // watchdog.js: a browser session that already had to fall back stays on the classic desk.
  var watchdog = NOEL.desk3d && NOEL.desk3d.watchdog;
  var want3d = new URLSearchParams(location.search).get('desk') !== 'classic' && !(watchdog && watchdog.failedBefore());
  var is3d = false;
  try {
    is3d = !!(want3d && NOEL.desk3d.mount(el));
  } catch (e) { // anything the 3D desk throws while mounting: the classic desk, never a blank page
    console.error('[NOEL] the 3D desk failed to start; using the classic desk', e);
    el.innerHTML = '';
    el.className = el.className.replace(/\bdesk--\S+/g, '').trim();
  }
  if (!is3d) {
    NOEL.desk.mount(el);
    NOEL.host = NOEL.windows;
  }

  NOEL.loadApps().then(function () {
    document.documentElement.classList.add('is-booted');

    // Deep links: index.html#app=<id> opens that app (shareable with the audience).
    var m = location.hash.match(/^#app=([a-z0-9-]+)$/);
    var known = m && NOEL.slots().some(function (s) { return s.id === m[1]; });

    if (is3d) {
      // The full-screen host pushes its own #app entry; start from the bare desk so Back returns to it. A reload
      // while the App was open is already on its entry: the host reuses that one, so Back still takes one press.
      var reloaded = known && history.state && history.state.noelApp === m[1];
      if (m && !reloaded) history.replaceState(null, '', location.pathname + location.search);
      if (known) {
        NOEL.desk3d.opening.skip(); // straight to the App: no lamp click behind it
        NOEL.open(m[1]);
      }
    } else {
      if (known) NOEL.open(m[1]);
      NOEL.events.on('app:opened', function (p) { history.replaceState(null, '', '#app=' + p.id); });
      NOEL.events.on('app:closed', function (p) {
        if (location.hash === '#app=' + p.id) history.replaceState(null, '', location.pathname + location.search);
      });
    }

    NOEL._markReady();
  });
})();
