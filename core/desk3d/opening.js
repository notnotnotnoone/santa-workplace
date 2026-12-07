/*
 * core/desk3d/opening.js: the desk's opening, played once when the 3D desk mounts. Daniel-owned.
 * The room starts dark. A moment later the lamp clicks on (straight to about half, then warming up to full), the room's
 * other lights rise with it, and a dark veil over the scene lifts outward from the lamp's spot on screen, so the warm
 * light seems to spill across the desk from the front left. The Sky and the Outside fade in through the window last.
 * One GSAP timeline holds it all (OPENING below); the roll call goes on the end of it, after the lamp. The room is dark
 * from mount, but the timeline's clock starts once the desk is ready (the OS has booted and the Objects stand, which
 * waits on the font), so the lamp lights a dressed desk rather than one whose Objects pop in afterwards. The timeline
 * moves with the scene's frames, at most OPENING.maxStep per frame, so a slow first few frames (shaders compiling on an
 * old laptop) stretch the opening instead of jumping past the click.
 * Any press or key skips straight to the end (and never swallows it: a click still picks), and so does skip(), which
 * boot calls for a deep link. The veil never takes the pointer.
 * Reduced motion: the lights stay at their base and the veil is one plain fade; no lamp click and no roll call.
 * It can never leave the desk dark: an error anywhere in it ends it, logged, and a wall-clock failsafe ends it if the desk
 * is not ready OPENING.failsafe.wait seconds after mount (a boot that never finishes), or if, once playing, no frame has
 * moved it for OPENING.failsafe.stall seconds (the scene stopped). It is a failsafe, not a timer: a slow machine's
 * stretched opening (see maxStep) still plays out.
 * Only canvases that are live when it plays (in practice the Sky) are faded by it; one that goes live later (the Outside,
 * once its world loads) fades in by its own CSS.
 */
(function () {
  'use strict';

  /* Times are seconds from when the desk is ready (see above); the room waits dark until then. */
  var OPENING = {
    click: 0.25,          // the lamp clicks on ...
    clickLevel: 0.55,     // ... straight to this share of its base,
    warm: 0.6,            // then eases up to its base over this long (power2.out)
    rise: [0.3, 1.5],     // the hemisphere and fill rise from `dim` to their base
    dim: 0.15,
    veil: [0.35, 1.5],    // the veil lifts, spilling out from the lamp
    spill: 1.25,          // the spill's final radius, as a share of the screen's diagonal
    soft: 0.45,           // the spill's soft edge: the clear centre is this share of its radius
    outside: [0.6, 1.5],  // the Sky and the Outside fade in
    plainFade: 0.4,       // reduced motion: the whole opening is this one plain fade
    maxStep: 1 / 20,      // the most the timeline moves in one frame (seconds)
    failsafe: { wait: 20, stall: 10 } // seconds (see the header): generous, as a loaded old laptop can boot slowly
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var phase = 'done'; // 'lamp' | 'roll' | 'done'; nothing plays before start()
  var tl = null;      // the timeline while it plays
  var plain = 0;      // reduced motion: the fade's timeout
  var failsafe = 0;   // the wall-clock timeout that ends it regardless
  var veil = null;
  var faded = [];     // the Sky and Outside canvases the timeline fades in (their own CSS takes over at the end)
  var sceneApi = null;
  var doneFns = [];
  var spill = { reach: 0, clear: 0 }; // the veil's spill (0..1) and how far it has cleared (0..1)
  var lampPoint = null;               // THREE.Vector3, reused to find the lamp on screen
  var frozen = false;                 // the check holds the timeline still for a picture

  /* Writes the veil: opacity, and a radial mask with its clear centre on the lamp's spot on screen. */
  function drawVeil() {
    var camera = sceneApi.camera;
    camera.updateMatrixWorld();
    lampPoint.copy(NOEL.desk3d.lights.lamp.position).project(camera);
    var x = (lampPoint.x + 1) / 2 * innerWidth;
    var y = (1 - lampPoint.y) / 2 * innerHeight;
    var r = spill.reach * OPENING.spill * Math.hypot(innerWidth, innerHeight);
    var mask = 'radial-gradient(circle at ' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px, transparent ' +
      (r * OPENING.soft).toFixed(1) + 'px, black ' + r.toFixed(1) + 'px)';
    veil.style.opacity = String(1 - spill.clear);
    veil.style.maskImage = mask;
    veil.style.webkitMaskImage = mask;
  }

  /* The whole opening, laid out in time. The roll call is appended after the lamp. */
  function build(L) {
    var base = L.base;
    var t = gsap.timeline({ paused: true, onComplete: finish }); // advance() moves it
    t.set(L.lamp, { intensity: base.lamp * OPENING.clickLevel }, OPENING.click)
      .fromTo(L.lamp, { intensity: base.lamp * OPENING.clickLevel },
        { intensity: base.lamp, duration: OPENING.warm, ease: 'power2.out', immediateRender: false }, OPENING.click);
    ['hemisphere', 'fill'].forEach(function (k) {
      t.fromTo(L[k], { intensity: base[k] * OPENING.dim },
        { intensity: base[k], duration: OPENING.rise[1] - OPENING.rise[0], ease: 'sine.inOut', immediateRender: false }, OPENING.rise[0]);
    });
    var lift = OPENING.veil[1] - OPENING.veil[0];
    t.to(spill, { reach: 1, duration: lift, ease: 'power2.out', onUpdate: drawVeil }, OPENING.veil[0])
      .to(spill, { clear: 1, duration: lift, ease: 'power2.in' }, OPENING.veil[0]);
    if (faded.length) {
      t.fromTo(faded, { opacity: 0 },
        { opacity: 1, duration: OPENING.outside[1] - OPENING.outside[0], ease: 'sine.inOut', immediateRender: false }, OPENING.outside[0]);
    }
    return t;
  }

  /* Starts the opening on the mounted desk `el` (scene from createScene). Runs once. */
  function start(el, scene) {
    if (veil) return;
    sceneApi = scene;
    lampPoint = new THREE.Vector3();
    veil = document.createElement('div');
    veil.className = 'desk3d__veil';
    veil.setAttribute('aria-hidden', 'true');
    el.appendChild(veil);
    scene.onFrame(advance);
    phase = 'lamp';
    window.addEventListener('pointerdown', skip, true);
    window.addEventListener('keydown', skip, true);
    arm(OPENING.failsafe.wait);
    Promise.all([NOEL.ready, NOEL.desk3d.fontReady]).then(play).catch(fail);
    if (reduceMotion.matches) return; // the lights stay at base; the veil waits opaque

    // Dark until the desk is ready: the lamp off, the other lights low, the Sky and the Outside hidden.
    var L = NOEL.desk3d.lights;
    L.lamp.intensity = 0;
    L.hemisphere.intensity = L.base.hemisphere * OPENING.dim;
    L.fill.intensity = L.base.fill * OPENING.dim;
    faded = Array.prototype.slice.call(el.querySelectorAll('.desk__sky, .desk__outside'));
    faded.forEach(function (c) {
      c.style.transition = 'none'; // their CSS fades would trail the timeline
      c.style.opacity = '0';
    });
  }

  /* A scene frame: moves the timeline on by the frame's time, capped (see the header). */
  function advance(dt) {
    if (!tl) return;
    if (frozen) { arm(OPENING.failsafe.stall); return; } // held still on purpose: not a stall
    try {
      tl.time(Math.min(tl.duration(), tl.time() + Math.min(dt, OPENING.maxStep)));
      if (tl && tl.time() >= tl.duration()) finish();
      else arm(OPENING.failsafe.stall);
    } catch (e) { fail(e); }
  }

  /* (Re)starts the failsafe: the opening ends in `seconds` unless something re-arms or ends it first. */
  function arm(seconds) {
    clearTimeout(failsafe);
    failsafe = setTimeout(function () { fail(new Error('failsafe: no progress for ' + seconds + ' s')); }, seconds * 1000);
  }

  /* Something went wrong (or the failsafe fired): log it and end, so the desk is never left dark. */
  function fail(e) {
    if (phase === 'done') return;
    if (e) console.error('[NOEL] the opening failed; showing the desk', e);
    tl = null; // a broken timeline is not touched again
    finish();
  }

  /* The desk is ready: the opening plays (unless it was skipped while the room waited dark). */
  function play() {
    if (phase === 'done') return;
    // Only live canvases fade with the timeline; the rest go back to their own CSS now (they are hidden there anyway).
    faded = faded.filter(function (c) {
      if (c.classList.contains('is-live')) return true;
      c.style.opacity = '';
      c.style.transition = '';
      return false;
    });
    if (reduceMotion.matches) {
      veil.style.transitionDuration = OPENING.plainFade + 's';
      veil.classList.add('is-plain'); // the veil has been opaque since mount, so this fades from there
      plain = setTimeout(finish, OPENING.plainFade * 1000);
      return;
    }
    tl = build(NOEL.desk3d.lights);
    arm(OPENING.failsafe.stall);
  }

  /* The end, reached or skipped to: lights at base, the veil gone, the canvases back to their own CSS. */
  function finish() {
    if (phase === 'done') return;
    phase = 'done';
    if (tl) { var t = tl; tl = null; try { t.progress(1).kill(); } catch (e) { console.error('[NOEL]', e); } }
    clearTimeout(plain);
    clearTimeout(failsafe);
    window.removeEventListener('pointerdown', skip, true);
    window.removeEventListener('keydown', skip, true);
    var L = NOEL.desk3d.lights;
    ['hemisphere', 'lamp', 'fill'].forEach(function (k) { L[k].intensity = L.base[k]; });
    veil.hidden = true;
    faded.forEach(function (c) { c.style.opacity = ''; c.style.transition = ''; });
    faded = [];
    var fns = doneFns;
    doneFns = [];
    fns.forEach(function (fn) { fn(); });
  }

  /* Jumps to the end of the opening (and of the roll call). Never prevents the press or key that calls it. */
  function skip() {
    if (phase !== 'done') finish();
  }

  NOEL.desk3d.opening = {
    start: start,
    skip: skip,
    phase: function () { return phase; },
    /* fn runs once the opening is over; at once if it already is. */
    onDone: function (fn) { if (phase === 'done') fn(); else doneFns.push(fn); },
    /* Seconds into the timeline (null when none is playing), for the check. */
    time: function () { return tl ? tl.time() : null; },
    /* Holds the timeline still (true) or lets it go on (false), for the check's picture. */
    freeze: function (on) { frozen = !!on; }
  };
})();
