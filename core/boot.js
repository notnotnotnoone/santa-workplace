/* core/boot.js: starts the OS. Architect-owned. */
(function () {
  'use strict';

  NOEL.desk.mount(document.getElementById('desk'));

  NOEL.loadApps().then(function () {
    document.documentElement.classList.add('is-booted');

    // Deep links: index.html#app=<id> opens that app (shareable with the audience).
    var m = location.hash.match(/^#app=([a-z0-9-]+)$/);
    if (m && NOEL.slots().some(function (s) { return s.id === m[1]; })) NOEL.open(m[1]);

    NOEL.events.on('app:opened', function (p) { history.replaceState(null, '', '#app=' + p.id); });
    NOEL.events.on('app:closed', function (p) {
      if (location.hash === '#app=' + p.id) history.replaceState(null, '', location.pathname + location.search);
    });

    NOEL._markReady();
  });
})();
