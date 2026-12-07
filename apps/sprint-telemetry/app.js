/*
 * apps/sprint-telemetry/app.js
 * Workshop Telemetry: a clicker-driven, five-act stage show on a warm cream stage.
 *
 * This file is the stage manager. It loads the show's scripts, builds the stage (one full-screen canvas under one
 * DOM layer), runs the frame loop, owns the keys, and hands each act the shared `api`. The acts themselves live in
 * act0.js ... act4.js; every number comes from STX.buildShow(window.SANTA_TELEMETRY).
 *
 * Every later module is optional until its file lands: a missing act is skipped, a missing backdrop or sound module
 * gets a silent stand-in, and with no acts at all the stage is a clean cream page whose keys do nothing harmful.
 *
 * Keys: Space / Right / PageDown next cue, Left / PageUp previous cue, R replay the current beat, M sound on/off,
 * Escape closes Receipts (and is only swallowed when Receipts was open, so on the 3D desk it otherwise puts the
 * app down). The active act may claim a key first through an optional key(e) that returns true.
 *
 * ---------------------------------------------------------------- Stage-live seam (for the stage-live branch)
 * Nothing here loads stage.js: that file exists only on `stage-live`, and on main it would be a failed load.
 * The moments stage-live needs, in cue-engine terms (act index, cue index, both zero-based):
 *
 *   - Act 0, cue 2: "the hold". The chat has shrunk to one glowing square alone on the stage and the show waits.
 *     This is where the crowd guesses the total: stage-live masks the total and shows its bubble map here
 *     (its `stage:telemetry-guess` events). The presenter's next click carries on into Act I as usual.
 *   - Act IV, its last cue: "the poster". The closing poster leaves generous empty space on purpose; that room is
 *     for stage-live's GEM vs SLOP cannon (its `stage:telemetry-react` events).
 *
 * How stage.js can attach later (on stage/core-apps, not in this PR):
 *   1. Add 'stage.js' (and its stylesheet name) to the end of SCRIPTS / STYLES below, on that branch only.
 *   2. In mountStage(), after the cue engine exists, call
 *        window.__NOEL_ST_STAGE.mount(root, ctx, { show: show, cues: cues, layer: layer })
 *      when it is present. stage.js then watches cues.onChange(function (s) { ... s.id === 'act0' && s.cue === 2 ... })
 *      to know when the hold and the poster are on screen, and listens for the crowd with
 *      ctx.events.on('stage:telemetry-guess', ...) / ctx.events.on('stage:telemetry-react', ...). Those events are
 *      declared in core/contract.js on stage-live (add-only); ctx.events tears the listeners down on close.
 *   3. It draws into its own element inside `layer` and never touches an act's DOM.
 * ----------------------------------------------------------------
 */
(function () {
  'use strict';

  var DIR = 'apps/sprint-telemetry/';

  /*
   * Script load order (from the build plan). A file goes in this list only once it exists, because a missing file is
   * a failed load and the check rejects it. Later tasks add their names here, keeping this order:
   *   telemetry-data, cues, names, model-scores, baseline, act3-session, act3-check, data, ascii, sfx, receipts,
   *   act0, act1, act2, act3, act4, phone
   */
  var SCRIPTS = ['telemetry-data.js', 'cues.js', 'names.js', 'model-scores.js', 'baseline.js', 'act3-session.js',
    'act3-check.js', 'data.js', 'ascii.js', 'sfx.js', 'receipts.js', 'act0.js', 'act1.js', 'act2.js', 'act3.js',
    'act4.js', 'phone.js'];

  /* Stylesheets beside app.css (which the desk loads), added as <link id="stx-css-<name>">: e.g. 'receipts', 'act0'. */
  var STYLES = ['receipts', 'act0', 'act1', 'act2', 'act3', 'act4', 'phone'];

  /* The acts, in show order. Whichever of STX.acts.<id> exist are the show. */
  var ACT_IDS = ['act0', 'act1', 'act2', 'act3', 'act4'];

  var loadedScripts = {};
  function loadClassicScript(src) {
    if (loadedScripts[src]) return loadedScripts[src];
    loadedScripts[src] = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return loadedScripts[src];
  }

  /* One after another, so each script can rely on the ones before it. */
  function loadScriptsInOrder(files) {
    return files.reduce(function (chain, file) {
      return chain.then(function () { return loadClassicScript(DIR + file); });
    }, Promise.resolve());
  }

  /*
   * Runs fn once when the app closes. ctx.cleanup alone does not do that today: core's dispose() marks the ctx dead
   * before it runs the disposers, and the guard around every ctx.cleanup callback returns early on a dead ctx
   * (core/noel.js, createCtx). The removal half of ctx.on is not guarded, so a stand-in event target carries the
   * callback as well. Whichever runs first wins, so this stays correct once core is fixed.
   */
  function onClose(ctx, fn) {
    var done = false;
    function once() {
      if (done) return;
      done = true;
      fn();
    }
    ctx.cleanup(once);
    ctx.on({ addEventListener: function () {}, removeEventListener: once }, 'stx-close', function () {});
  }

  function addStyles(ctx) {
    STYLES.forEach(function (name) {
      var id = 'stx-css-' + name;
      if (document.getElementById(id)) return;
      var link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = DIR + name + '.css';
      document.head.appendChild(link);
      onClose(ctx, function () { link.remove(); });
    });
  }

  /* Stand-ins for modules that have not landed yet, so acts can call them without checking. */
  var QUIET_ASCII = { setMode: function () {}, ripple: function () {}, dim: function () {}, draw: function () {} };
  function quietSfx() {
    return {
      enabled: false,
      toggle: function () { return false; },
      thud: function () {}, chime: function () {}, bass: function () {}, bright: function () {}
    };
  }

  function isTypingTarget(el) {
    if (!el || !el.tagName) return false;
    return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
  }

  function mountStage(root, ctx, STX, show) {
    root.innerHTML =
      '<canvas class="stx-canvas" aria-hidden="true"></canvas>' +
      '<div class="stx-layer"></div>';
    var canvas = root.querySelector('.stx-canvas');
    var layer = root.querySelector('.stx-layer');
    var g = canvas.getContext('2d');
    var gsap = window.gsap || null;
    var reduced = !!ctx.env.reducedMotion;
    var W = 0;
    var H = 0;
    var dpr = 1;

    /* Tweens and timelines the acts start; all killed on every cue change and on close. */
    var tracked = [];
    function track(tween) {
      if (!tween) return tween;
      // A long cue can start many tweens: forget the finished ones now and then.
      if (tracked.length >= 64) {
        tracked = tracked.filter(function (tw) { return typeof tw.totalProgress !== 'function' || tw.totalProgress() < 1; });
      }
      tracked.push(tween);
      return tween;
    }
    function killTracked() {
      tracked.splice(0).forEach(function (tw) { if (tw && typeof tw.kill === 'function') tw.kill(); });
    }

    /*
     * The camera looks at world point (x, y) with the given zoom; world (0, 0) is the middle of the stage, so the
     * default camera { x: 0, y: 0, zoom: 1 } shows world (0, 0) at the stage centre at 1:1. Acts draw in world
     * units inside frame(). Under reduced motion every move is a cut.
     */
    var camera = {
      x: 0,
      y: 0,
      zoom: 1,
      to: function (x, y, zoom, seconds) {
        var target = {
          x: x == null ? camera.x : x,
          y: y == null ? camera.y : y,
          zoom: zoom == null ? camera.zoom : zoom
        };
        if (gsap) gsap.killTweensOf(camera);
        if (!gsap || reduced || !(seconds > 0)) {
          camera.x = target.x;
          camera.y = target.y;
          camera.zoom = target.zoom;
          return null;
        }
        return track(gsap.to(camera, {
          x: target.x, y: target.y, zoom: target.zoom, duration: seconds, ease: 'power3.inOut'
        }));
      }
    };
    function resetCamera() {
      if (gsap) gsap.killTweensOf(camera);
      camera.x = 0;
      camera.y = 0;
      camera.zoom = 1;
    }

    var ascii = typeof STX.createAscii === 'function' ? STX.createAscii(g, ctx.token) : QUIET_ASCII;
    var sfx = typeof STX.createSfx === 'function' ? STX.createSfx(ctx.audio, ctx.store) : quietSfx();

    /* The ctx the acts and modules see: the real one, except that cleanup() really runs on close (see onClose). */
    var showCtx = Object.create(ctx);
    showCtx.cleanup = function (fn) { onClose(ctx, fn); };

    var api = { ctx: showCtx, show: show, gsap: gsap, g: g, ascii: ascii, sfx: sfx, camera: camera, track: track };

    var receipts = STX.receipts && typeof STX.receipts.mount === 'function'
      ? STX.receipts.mount(root, show, api)
      : null;

    var acts = STX.acts || {};
    var defs = ACT_IDS
      .map(function (id) { return acts[id]; })
      .filter(function (def) { return def && typeof def.mount === 'function'; });
    var cues = STX.createCueEngine(defs.map(function (def) { return { id: def.id, cues: def.cues }; }));

    /* The act on stage: only one is ever mounted, in its own element inside the layer. */
    var current = null;
    function leaveAct() {
      if (!current) return;
      var leaving = current;
      current = null;
      killTracked();
      if (typeof leaving.inst.destroy === 'function') leaving.inst.destroy();
      leaving.el.remove();
    }
    function enterAct(index) {
      if (current && current.index === index) return current;
      leaveAct();
      resetCamera();
      var def = defs[index];
      var el = document.createElement('div');
      el.className = 'stx-act stx-act--' + def.id;
      layer.appendChild(el);
      current = { index: index, def: def, el: el, inst: def.mount(el, api) || {} };
      if (W && H && typeof current.inst.resize === 'function') current.inst.resize(W, H);
      return current;
    }
    function play(state, dir) {
      killTracked();
      var on = enterAct(state.act);
      if (typeof on.inst.enter === 'function') on.inst.enter(state.cue, dir);
    }
    onClose(ctx, function () {
      leaveAct();
      killTracked();
      if (typeof sfx.stopAll === 'function') sfx.stopAll();
      if (gsap) gsap.killTweensOf(camera);
    });

    function fit(width, height) {
      W = width;
      H = height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      if (current && W && H && typeof current.inst.resize === 'function') current.inst.resize(W, H);
    }
    fit(root.clientWidth, root.clientHeight);
    ctx.onResize(function (box) { fit(box.width, box.height); });

    ctx.frame(function (dt, t) {
      if (Math.min(window.devicePixelRatio || 1, 2) !== dpr) fit(W, H); // moved to a screen with another density
      if (!W || !H) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.save();
      ascii.draw(dt, t, W, H);
      g.restore();
      if (current && typeof current.inst.frame === 'function') {
        g.save();
        g.translate(W / 2, H / 2);
        g.scale(camera.zoom, camera.zoom);
        g.translate(-camera.x, -camera.y);
        current.inst.frame(dt, t);
        g.restore();
      }
    });

    // Escape with Receipts open closes only Receipts. Capture phase on window runs before the classic desk's
    // document listener (core/windows.js), which would otherwise close the whole window first.
    ctx.on(window, 'keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (receipts && receipts.isOpen()) {
        e.preventDefault();
        receipts.close();
      }
      // otherwise left alone: on the 3D desk Escape puts the app down, on the classic desk it closes the window
    }, true);

    ctx.on(window, 'keydown', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (e.key === 'Escape') return; // handled above

      // The active act may claim a key first (Act III pauses its replay on Space).
      var claimer = current && (typeof current.inst.key === 'function' ? current.inst
        : typeof current.def.key === 'function' ? current.def : null);
      if (claimer && claimer.key(e) === true) return;

      switch (e.key) {
        case ' ':
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          if (!e.repeat) cues.next();
          break;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          if (!e.repeat) cues.prev();
          break;
        case 'r':
        case 'R':
          if (!e.repeat) cues.replay();
          break;
        case 'm':
        case 'M':
          if (!e.repeat) sfx.toggle();
          break;
      }
    });

    cues.onChange(play);
    // Where the show is, as a plain attribute (read by tests/smoke.mjs and handy for stage-live): "act1:2".
    cues.onChange(function (s) { if (s) root.setAttribute('data-stx-cue', s.id + ':' + s.cue); });
    var first = cues.state();
    if (first) root.setAttribute('data-stx-cue', first.id + ':' + first.cue);
    if (first) play(first, 1);
  }

  NOEL.registerApp({
    id: 'sprint-telemetry',
    mount: function (root, ctx) {
      var alive = true;
      onClose(ctx, function () { alive = false; });
      addStyles(ctx);

      loadScriptsInOrder(SCRIPTS).then(function () {
        if (!alive) return;
        var STX = window.STX || {};
        var show = typeof STX.buildShow === 'function'
          ? STX.buildShow(window.SANTA_TELEMETRY, { names: STX.NAMES, scores: STX.MODEL_SCORES })
          : null;

        // Phones get one still poster instead of the show (once phone.js lands).
        if (ctx.env.phone && STX.phone && typeof STX.phone.mount === 'function') {
          STX.phone.mount(root, show);
          return;
        }
        mountStage(root, ctx, STX, show);
      });
    }
  });
})();
