/* core/world/world.js: the shared Earth's loader (classic script, offline-safe). Loaded by index.html.
 *
 * Wishlist Globe and Santa Tracker show the same world: one globe, one sky, the same real cities, streets and
 * houses, and the same pretend wishes. The heavy files load only when an App asks for them:
 *
 *   NoelWorld.load().then(function (W) {
 *     W.places.init();
 *     var earth = W.Earth({ colors: W.palette });                      // globe, sky, moon, ground (THREE.Scene)
 *     var town = W.Town({ colors: W.palette, scene: earth.scene,       // streets + houses near the camera
 *                         landUniforms: earth.landUniforms });
 *     // each frame: earth.update(view, camera, t, dt); town.update(view, camera, t, dt);
 *   });
 *
 * What is inside (all on window.NoelWorld once loaded):
 *   palette   the world's colours (palette.js)
 *   geo       maths + the land field, built in a Worker and cached for every App (geo.js)
 *   places    every city and kid, house lookup, pretend wish letters and wishes (places.js)
 *   Earth     the globe, atmosphere, city lights, skylines, ground patch, stars and moon (earth.js)
 *   Town      streets, lamps, houses and the doorstep house for one visited kid (town.js)
 *   WORLD / PLACES / WISHES   the raw data (data-world.js, data-places.js, data-wishes.js)
 *
 * Wishlist Globe's app.js is the full example of driving the camera (the `view` object) down to a doorstep.
 */
(function () {
  'use strict';

  var W = window.NoelWorld = window.NoelWorld || {};
  if (W.load) return;

  var BASE = 'core/world/';
  var FILES = ['palette.js', 'data-world.js', 'geo.js', 'data-places.js', 'data-wishes.js', 'places.js', 'earth.js', 'town.js'];
  var loading = null;

  /* Loads the world once per page (later calls share the same promise). Resolves with window.NoelWorld. */
  W.load = function () {
    if (loading) return loading;
    loading = FILES.reduce(function (p, f) {
      return p.then(function () {
        if (f === 'palette.js' && W.palette) return null;
        return new Promise(function (resolve, reject) {
          var s = document.createElement('script');
          s.src = BASE + f;
          s.onload = function () {
            // start painting the continents in a worker as soon as the land code is here
            if (f === 'geo.js' && W.geo && !W.geo.land.ready) W.geo.land.buildAsync();
            resolve();
          };
          s.onerror = function () { reject(new Error('The shared world could not load ' + f)); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve()).then(function () { return W; });
    loading.catch(function () { loading = null; });
    return loading;
  };
})();
