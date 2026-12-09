/*
 * core/noel.js: the kernel. Daniel-owned.
 *
 * Defines window.NOEL: the contract (declared state + events), the app registry,
 * the app loader, and the per-window `ctx` every app receives in mount().
 *
 * Classic script on purpose: the whole OS must run from a double-clicked index.html.
 * Load order (see index.html): noel.js -> contract.js -> manifest.js -> audio.js -> windows.js -> fullscreen.js -> desk.js -> boot.js
 * Apps open through NOEL.host: NOEL.windows on the classic desk, NOEL.fullscreen on the 3D desk (boot picks).
 */
(function () {
  'use strict';

  var TAG = '[NOEL]';
  function fail(message, error) {
    if (error) console.error(TAG + ' ' + message, error);
    else console.error(TAG + ' ' + message);
  }

  /* ------------------------------------------------------------------ contract */

  var contract = { state: {}, events: {} };
  var stateValues = {};
  var stateWatchers = {}; // key  -> [{ fn, by }]
  var listeners = {};     // name -> [{ fn, by }]

  function declare(spec) {
    Object.keys(spec.state || {}).forEach(function (key) {
      var d = spec.state[key];
      if (contract.state[key]) return fail('state "' + key + '" is declared twice');
      if (!d.owner) return fail('state "' + key + '" has no owner');
      contract.state[key] = d;
      stateValues[key] = d.default === undefined ? null : d.default;
      stateWatchers[key] = [];
    });
    Object.keys(spec.events || {}).forEach(function (name) {
      if (contract.events[name]) return fail('event "' + name + '" is declared twice');
      contract.events[name] = spec.events[name];
      listeners[name] = [];
    });
  }

  function validState(key, value) {
    var d = contract.state[key];
    if (d.values) return d.values.indexOf(value) !== -1;
    if (d.type) return d.type.split('|').some(function (t) {
      return t === 'null' ? value === null : typeof value === t;
    });
    if (d.default !== null && d.default !== undefined) return typeof value === typeof d.default;
    return true;
  }

  function getState(key) {
    if (!contract.state[key]) { fail('read of undeclared state "' + key + '"'); return undefined; }
    return stateValues[key];
  }

  function setState(writer, key, value) {
    var d = contract.state[key];
    if (!d) return fail('"' + writer + '" set undeclared state "' + key + '"');
    if (d.owner !== writer) return fail('"' + writer + '" set "' + key + '", which is owned by "' + d.owner + '"');
    if (!validState(key, value)) return fail('invalid value for "' + key + '": ' + JSON.stringify(value));
    var prev = stateValues[key];
    if (Object.is(prev, value)) return;
    stateValues[key] = value;
    stateWatchers[key].slice().forEach(function (w) {
      try { w.fn(value, prev); } catch (e) { fail('"' + w.by + '" threw while watching "' + key + '"', e); }
    });
  }

  function watchState(by, key, fn) {
    if (!contract.state[key]) { fail('"' + by + '" watched undeclared state "' + key + '"'); return noop; }
    var entry = { fn: fn, by: by };
    stateWatchers[key].push(entry);
    return function () { remove(stateWatchers[key], entry); };
  }

  function emit(source, name, payload) {
    var d = contract.events[name];
    if (!d) return fail('"' + source + '" emitted undeclared event "' + name + '"');
    if (d.from && d.from.indexOf(source) === -1) {
      return fail('"' + source + '" emitted "' + name + '", which only ' + d.from.join(', ') + ' may emit');
    }
    var detail = { source: source, payload: payload === undefined ? null : payload };
    listeners[name].slice().forEach(function (l) {
      try { l.fn(detail.payload, detail); } catch (e) { fail('"' + l.by + '" threw handling "' + name + '"', e); }
    });
  }

  function listen(by, name, fn) {
    if (!contract.events[name]) { fail('"' + by + '" listened to undeclared event "' + name + '"'); return noop; }
    var entry = { fn: fn, by: by };
    listeners[name].push(entry);
    return function () { remove(listeners[name], entry); };
  }

  /* ------------------------------------------------------------------ slots + apps */

  var slots = [];
  var slotById = {};
  var apps = {};    // id -> definition passed to registerApp
  var running = {}; // id -> { win, ctx, dispose }
  var hooks = {};   // core-internal notifications (not part of the app contract)

  var KINDS = ['app', 'toy', 'gadget'];
  var SPOT = /^[a-zA-Z][a-zA-Z0-9]*$/;

  function defineSlots(list) {
    list.forEach(function (slot) {
      if (!/^[a-z][a-z0-9-]*$/.test(slot.id)) return fail('slot id "' + slot.id + '" must be kebab-case');
      if (slotById[slot.id]) return fail('slot "' + slot.id + '" is defined twice');
      if (slot.kind === undefined) slot.kind = 'app';
      if (KINDS.indexOf(slot.kind) === -1) {
        return fail('slot "' + slot.id + '" has kind "' + slot.kind + '"; use app, toy or gadget');
      }
      if (slot.spot !== undefined && !(typeof slot.spot === 'string' && SPOT.test(slot.spot))) {
        return fail('slot "' + slot.id + '" has spot "' + slot.spot + '"; use a plain name such as app1 or toy3');
      }
      slot.status = 'loading';
      slots.push(slot);
      slotById[slot.id] = slot;
    });
  }

  function registerApp(def) {
    if (!def || !def.id) return fail('registerApp() needs an id');
    var slot = slotById[def.id];
    if (!slot) return fail('app "' + def.id + '" has no slot in core/manifest.js. Ask Daniel to register it');
    if (apps[def.id]) return fail('app "' + def.id + '" registered twice');
    if (typeof def.mount !== 'function') return fail('app "' + def.id + '" has no mount(root, ctx)');
    apps[def.id] = def;
  }

  // The deployed site's build (tools/pack.mjs writes window.NOEL_BUILD into dist/index.html): each App's files are
  // fetched as ?v=<build>, so a browser never mixes an old cached App with a new core. Unset from a local folder.
  var version = window.NOEL_BUILD ? '?v=' + window.NOEL_BUILD : '';

  function loadApps() {
    return Promise.all(slots.map(function (slot) {
      return new Promise(function (resolve) {
        // Toys and Gadgets are core code, not apps/<id>/; so is an App that core registered itself (the dev test App).
        if (slot.kind !== 'app' || apps[slot.id]) { slot.status = 'ready'; return resolve(); }
        var script = document.createElement('script');
        script.src = 'apps/' + slot.id + '/app.js' + version;
        script.onload = function () {
          if (!apps[slot.id]) {
            slot.status = 'broken';
            fail('apps/' + slot.id + '/app.js loaded but never called NOEL.registerApp({ id: "' + slot.id + '" })');
            return resolve();
          }
          var link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = 'apps/' + slot.id + '/app.css' + version;
          link.onload = function () { slot.status = 'ready'; resolve(); };
          link.onerror = function () { slot.status = 'ready'; fail('apps/' + slot.id + '/app.css is missing'); resolve(); };
          document.head.appendChild(link);
        };
        script.onerror = function () { slot.status = 'planned'; resolve(); };
        document.head.appendChild(script);
      });
    })).then(function () { emitHook('slots'); });
  }

  /* ------------------------------------------------------------------ ctx */

  function createCtx(id, root, win) {
    var disposers = [];
    var alive = true;
    function track(fn) { disposers.push(fn); return fn; }
    function guard(what, fn) {
      return function () {
        if (!alive) return;
        try { return fn.apply(this, arguments); } catch (e) { fail('"' + id + '" threw in ' + what, e); }
      };
    }
    var storePrefix = 'noel:' + id + ':';

    var ctx = {
      id: id,
      root: root,

      /* Snapshot at mount: phone = small screen (your slot must set mobile: true to run there). */
      env: {
        phone: host().isPhone(),
        touch: window.matchMedia('(pointer: coarse)').matches,
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      },

      state: {
        get: getState,
        set: function (key, value) { if (alive) setState(id, key, value); },
        watch: function (key, fn) { return track(watchState(id, key, fn)); }
      },

      events: {
        emit: function (name, payload) { if (alive) emit(id, name, payload); },
        on: function (name, fn) { return track(listen(id, name, fn)); }
      },

      store: {
        get: function (key, fallback) {
          try {
            var raw = localStorage.getItem(storePrefix + key);
            return raw === null ? fallback : JSON.parse(raw);
          } catch (e) { return fallback; }
        },
        set: function (key, value) {
          try { localStorage.setItem(storePrefix + key, JSON.stringify(value)); }
          catch (e) { fail('"' + id + '" could not persist "' + key + '"', e); }
        },
        remove: function (key) {
          try { localStorage.removeItem(storePrefix + key); } catch (e) { /* storage unavailable */ }
        }
      },

      /* Read a design token at runtime, for canvas/WebGL drawing. */
      token: function (name) { return getComputedStyle(root).getPropertyValue(name).trim(); },

      on: function (target, type, fn, options) {
        var wrapped = guard(type + ' listener', fn);
        target.addEventListener(type, wrapped, options);
        return track(function () { target.removeEventListener(type, wrapped, options); });
      },

      /* Animation loop: fn(dtSeconds, timeMs). Returns stop(). Stops on close. */
      frame: function (fn) {
        var handle = 0;
        var last = performance.now();
        var tick = guard('frame', function (t) {
          var dt = Math.min((t - last) / 1000, 0.1);
          last = t;
          fn(dt, t);
          if (alive && handle) handle = requestAnimationFrame(tick);
        });
        handle = requestAnimationFrame(tick);
        return track(function () { cancelAnimationFrame(handle); handle = 0; });
      },

      timeout: function (fn, ms) {
        var h = setTimeout(guard('timeout', fn), ms);
        return track(function () { clearTimeout(h); });
      },

      interval: function (fn, ms) {
        var h = setInterval(guard('interval', fn), ms);
        return track(function () { clearInterval(h); });
      },

      /* fn({ width, height }) whenever the app's root resizes (including the first layout). */
      onResize: function (fn) {
        var safe = guard('onResize', fn);
        var ro = new ResizeObserver(function (entries) {
          var box = entries[0].contentRect;
          safe({ width: box.width, height: box.height });
        });
        ro.observe(root);
        return track(function () { ro.disconnect(); });
      },

      /* Not guard()ed: guard() skips once alive is false, and dispose() flips alive before it runs these. */
      cleanup: function (fn) { track(fn); },

      window: {
        setTitle: function (title) { if (alive) win.setTitle(title); },
        close: function () { if (alive) close(id); }
      }
    };

    /* Sound: lazy, so an app that never touches ctx.audio never creates the shared context. */
    var audio = null;
    Object.defineProperty(ctx, 'audio', {
      enumerable: true,
      get: function () {
        if (!audio && alive) {
          var made = NOEL.audio.outputFor(id);
          track(made.dispose);
          audio = { context: made.output.context, output: made.output };
        }
        return audio;
      }
    });

    function dispose() {
      if (!alive) return;
      alive = false;
      disposers.splice(0).reverse().forEach(function (fn) {
        try { fn(); } catch (e) { fail('cleanup for "' + id + '" threw', e); }
      });
    }

    return { ctx: ctx, dispose: dispose };
  }

  /* ------------------------------------------------------------------ open / close */

  /* opts.origin: a DOMRect the window zooms out of (e.g. the dock icon). */
  function open(id, opts) {
    var slot = slotById[id];
    if (!slot) return fail('open() of unknown app "' + id + '"');
    if (running[id]) { running[id].win.focus(); return; }

    var size = slot.size || [640, 440];
    var win = host().create({
      id: id,
      title: slot.title,
      width: size[0],
      height: size[1],
      origin: opts && opts.origin,
      onClose: function () { teardown(id); }
    });

    var root = document.createElement('div');
    root.className = 'app-root app-' + id;
    win.body.appendChild(root);

    var def = apps[id];
    var laptopOnly = def && host().isPhone() && !slot.mobile;
    if (!def || laptopOnly) {
      root.className = 'app-root app-root--placeholder'; // no .app-<id>: the app's CSS must not style this card
      root.innerHTML =
        '<p class="placeholder__kicker"></p>' +
        '<p class="placeholder__title"></p>' +
        '<p class="placeholder__body"></p>';
      root.querySelector('.placeholder__kicker').textContent = laptopOnly ? 'Best on a laptop' : 'Still in the workshop';
      root.querySelector('.placeholder__title').textContent = slot.title;
      root.querySelector('.placeholder__body').textContent =
        laptopOnly ? (slot.blurb ? slot.blurb + ' ' : '') + 'This one needs a big screen. Open this page on a laptop to play.' :
        slot.status === 'broken' ? 'This app failed to load. Check the console.' :
        (slot.blurb || 'An elf is building this right now.');
      running[id] = { win: win, dispose: noop };
      runningChanged();
      return;
    }

    var made = createCtx(id, root, win);
    running[id] = { win: win, ctx: made.ctx, dispose: made.dispose };
    try {
      var result = def.mount(root, made.ctx);
      if (typeof result === 'function') made.ctx.cleanup(result);
    } catch (e) {
      fail('"' + id + '" threw in mount()', e);
      root.classList.add('app-root--crashed');
      root.textContent = 'This app crashed while opening.';
    }
    runningChanged();
    emit('core', 'app:opened', { id: id });
  }

  function teardown(id) {
    var r = running[id];
    if (!r) return;
    delete running[id];
    runningChanged();
    r.dispose();
    if (apps[id] && typeof apps[id].unmount === 'function') {
      try { apps[id].unmount(); } catch (e) { fail('"' + id + '" threw in unmount()', e); }
    }
    if (r.ctx) emit('core', 'app:closed', { id: id });
  }

  function close(id) {
    if (running[id]) running[id].win.close(); // window calls onClose -> teardown
  }

  /* ------------------------------------------------------------------ internals */

  function noop() {}
  function host() { return NOEL.host || NOEL.windows; } // the window manager Apps open in (see boot.js)
  function remove(list, item) { var i = list.indexOf(item); if (i !== -1) list.splice(i, 1); }
  function onHook(name, fn) { (hooks[name] = hooks[name] || []).push(fn); }
  function emitHook(name, data) { (hooks[name] || []).forEach(function (fn) { fn(data); }); }
  function runningChanged() { emitHook('running', Object.keys(running).length); } // data: how many Apps are open

  var readyResolve;
  var ready = new Promise(function (resolve) { readyResolve = resolve; });

  window.NOEL = {
    version: '0.1.0',

    /* --- for apps --- */
    registerApp: registerApp,

    /* --- for the core (apps use ctx instead) --- */
    declare: declare,
    defineSlots: defineSlots,
    loadApps: loadApps,
    open: open,
    close: close,
    slots: function () { return slots.slice(); },
    isRunning: function (id) { return !!running[id]; },
    contract: function () { return contract; },
    state: {
      get: getState,
      set: function (key, value) { setState('core', key, value); },
      watch: function (key, fn) { return watchState('core', key, fn); }
    },
    events: {
      emit: function (name, payload) { emit('core', name, payload); },
      on: function (name, fn) { return listen('core', name, fn); }
    },
    onHook: onHook,
    host: null, // set by boot (NOEL.windows or NOEL.fullscreen); null means NOEL.windows
    ready: ready,
    _markReady: function () { readyResolve(); },

    /* --- for tools/check.mjs --- */
    _debug: {
      subscriptions: function () {
        var n = 0;
        Object.keys(stateWatchers).forEach(function (k) { n += stateWatchers[k].length; });
        Object.keys(listeners).forEach(function (k) { n += listeners[k].length; });
        return n;
      },
      running: function () { return Object.keys(running); },
      registered: function () { return Object.keys(apps); }
    }
  };
})();
