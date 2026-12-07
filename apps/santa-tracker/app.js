/* Santa Tracker: the Practice Flight. The class votes where Santa flies next. */
(() => {
  const assetBase = new URL('.', document.currentScript.src);
  const scripts = new Map();
  const INK = ['ocean', 'land', 'border', 'coast', 'night', 'gold', 'text', 'shade', 'crimson', 'deer', 'house', 'coat',
    'coat-shadow', 'skin', 'fur', 'leather', 'timber', 'roof', 'stone', 'ice', 'snow', 'aurora', 'aurora-high'];

  function loadScript(file) {
    if (!scripts.has(file)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(file, assetBase).href;
        script.onload = () => { script.remove(); resolve(); };
        script.onerror = () => { script.remove(); reject(new Error(`Missing ${file}`)); };
        document.head.append(script);
      }).catch(error => { scripts.delete(file); throw error; });
      scripts.set(file, pending);
    }
    return scripts.get(file);
  }

  const loadAll = () => Promise.all(['atlas-data.js', 'route-data.js', 'models.js', 'flight-logic.js', 'world.js']
    .map(loadScript));

  function mountFlight(root, ctx) {
    const L = santaTrackerLogic;
    const ink = Object.fromEntries(INK.map(name => [name, ctx.token(`--atlas-${name}`)]));
    root.innerHTML = '<canvas class="flight-world" role="img" aria-label="Santa\'s practice flight over a night-time globe"></canvas>';
    const canvas = root.querySelector('canvas');
    const cities = L.toCities(santaTrackerRoute);
    const world = createSantaTrackerWorld(canvas, { atlas: santaTrackerAtlas, cities, ink, reducedMotion: ctx.env.reducedMotion });
    ctx.cleanup(() => world.dispose());
    world.idleAt(L.NORTH_POLE);
    ctx.onResize(({ width, height }) => world.resize(width, height, Math.min(window.devicePixelRatio || 1, 1.75)));
    let time = 0;
    ctx.frame(dt => {
      time += dt;
      world.render(Math.min(dt, 0.1), time);
    });
  }

  NOEL.registerApp({
    id: 'santa-tracker',
    mount(root, ctx) {
      const assets = new EventTarget();
      ctx.on(assets, 'ready', event => {
        try {
          if (event.detail.error) throw event.detail.error;
          mountFlight(root, ctx);
        } catch (error) {
          root.innerHTML = '<p class="flight-error" role="alert">The practice flight could not take off. Reopen Santa Tracker to try again.</p>';
          console.error(error);
        }
      });
      loadAll().then(() => assets.dispatchEvent(new CustomEvent('ready', { detail: {} })),
        error => assets.dispatchEvent(new CustomEvent('ready', { detail: { error } })));
    }
  });
})();
