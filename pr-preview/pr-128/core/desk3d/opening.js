/*
 * core/desk3d/opening.js: the desk's opening, played once when the 3D desk mounts. Daniel-owned.
 * The room starts dark. A moment later the lamp clicks on (straight to about half, then warming up to full), the room's
 * other lights rise with it, and a dark veil over the scene lifts outward from the lamp's spot on screen, so the warm
 * light seems to spill across the desk from the front left. The Sky and the Outside fade in through the window last.
 * One GSAP timeline holds the lamp (OPENING below). Then the roll call: each Object lifts and inks in turn, left to right as
 * the Seat sees them at rest, ROLL.hold seconds each, the whole roll ROLL.total seconds (it holds each in feel.js and lets
 * go on its own clock, so a slow frame can't break the wave into blips; Decorations
 * are not Objects and never take part). It starts once the lamp is done and the Objects exist (objectsReady, from
 * desk3d.js), whichever is later, and runs on the same capped frame clock as the lamp. The room is dark
 * from mount, but the timeline's clock starts once the desk is ready (the OS has booted, the Objects stand, which
 * waits on the font, and the Decorations are in), so the lamp lights a dressed desk rather than one whose Objects pop in afterwards. The timeline
 * moves with the scene's frames, at most OPENING.maxStep per frame, so a slow first few frames (shaders compiling on an
 * old laptop) stretch the opening instead of jumping past the click.
 * Any press or key skips straight to the end, roll call included (and never swallows it: a click still picks), and so
 * does skip(), which boot calls for a deep link. The veil never takes the pointer.
 * Reduced motion: the lights stay at their base and the veil is one plain fade; no lamp click and no roll call.
 * It can never leave the desk dark: an error anywhere in it ends it, logged, and a wall-clock failsafe ends it if the desk
 * is not ready OPENING.failsafe.wait seconds after mount (a boot that never finishes), or if, once playing, no frame has
 * moved it for OPENING.failsafe.stall seconds (the scene stopped, or the roll call waits on Objects that never come).
 * It is a failsafe, not a timer: a slow machine's stretched opening (see maxStep) still plays out.
 * Only canvases that are live when it plays (in practice the Sky) are faded by it; one that goes live later (the Outside,
 * once its world loads) fades in by its own CSS.
 * hold(true) (phones, phase 6: while the turn-sideways card is up and the desk is paused) keeps it waiting: no failsafe
 * runs, a press (on the card) doesn't skip it, and under reduced motion the plain fade waits too. hold(false) lets it
 * carry on from where it was, so the lamp clicks on once the phone is turned sideways.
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
  /* The roll call, in seconds: Object i (of n, left to right) starts at i * (total - hold) / max(1, n - 1). */
  var ROLL = {
    total: 1.0,           // from the first Object's start to the last one letting go
    hold: 0.28            // how long each one stays lifted and inked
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
  var held = false;                   // a phone held upright: everything waits (hold)
  var plainWaiting = false;           // reduced motion: the plain fade is due, but held
  var objectsApi = null;              // the Objects, once they exist (objectsReady)
  var roll = null;                    // while the roll call plays: { ids (left to right), next, t }
  var lampLength = 0;                 // the lamp timeline's length (seconds), for time()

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

  /* The lamp's part of the opening, laid out in time. The roll call follows it (startRoll). */
  function build(L) {
    var base = L.base;
    var t = gsap.timeline({ paused: true }); // advance() moves it, and ends the lamp at its end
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
    window.addEventListener('pointerdown', skipByPress, true);
    window.addEventListener('keydown', skipByPress, true);
    arm(OPENING.failsafe.wait);
    // The Decorations' models load too (decorationsReady never rejects), so the lamp lights them already in place.
    Promise.all([NOEL.ready, NOEL.desk3d.fontReady, NOEL.desk3d.decorationsReady]).then(play).catch(fail);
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
    if (!tl && !roll) return; // nothing playing (or the roll call waits for the Objects: that is not progress)
    if (frozen) { arm(OPENING.failsafe.stall); return; } // held still on purpose: not a stall
    var step = Math.min(dt, OPENING.maxStep);
    try {
      if (tl) {
        tl.time(Math.min(tl.duration(), tl.time() + step));
        if (tl.time() >= tl.duration()) lampDone();
      } else {
        stepRoll(step);
      }
      if (phase !== 'done') arm(OPENING.failsafe.stall);
    } catch (e) { fail(e); }
  }

  /* The lamp is fully on: the room stands at its base, and the roll call follows once the Objects exist. */
  function lampDone() {
    var t = tl;
    tl = null;
    t.progress(1).kill();
    showRoom();
    phase = 'roll';
    if (objectsApi) startRoll();
  }

  /* Orders the Objects left to right as the Seat sees them at rest, and starts the roll call. */
  function startRoll() {
    var camera = sceneApi.restCamera();
    var v = new THREE.Vector3();
    var placed = objectsApi.meshes.map(function (mesh) {
      mesh.getWorldPosition(v).project(camera);
      return { id: mesh.userData.slotId, x: v.x };
    });
    placed.sort(function (a, b) { return a.x - b.x; });
    roll = { ids: placed.map(function (p) { return p.id; }), next: 0, done: 0, t: 0 };
    stepRoll(0); // the first Object goes at once
  }

  /*
   * Moves the roll call on by `step` seconds: holds every Object whose turn has come and lets go of every one whose
   * ROLL.hold is up, both on this (capped) clock, and ends once the last has let go.
   */
  function stepRoll(step) {
    var n = roll.ids.length;
    var gap = (ROLL.total - ROLL.hold) / Math.max(1, n - 1);
    var feel = NOEL.desk3d.feel;
    roll.t += step;
    while (roll.next < n && roll.next * gap <= roll.t + 1e-9) {
      feel.hold(roll.ids[roll.next], 'roll', true);
      roll.next++;
    }
    while (roll.done < roll.next && roll.done * gap + ROLL.hold <= roll.t + 1e-9) {
      feel.hold(roll.ids[roll.done], 'roll', false);
      roll.done++;
    }
    if (roll.done >= n) finish(); // the last one has let go
  }

  /* (Re)starts the failsafe: the opening ends in `seconds` unless something re-arms or ends it first. */
  function arm(seconds) {
    clearTimeout(failsafe);
    if (held) return; // waiting on purpose (hold): not a stall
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
      if (held) plainWaiting = true; // it fades once the hold is let go
      else plainFade();
      return;
    }
    tl = build(NOEL.desk3d.lights);
    lampLength = tl.duration();
    arm(OPENING.failsafe.stall);
  }

  /* Reduced motion: the whole opening is one plain fade of the veil. */
  function plainFade() {
    veil.style.transitionDuration = OPENING.plainFade + 's';
    veil.classList.add('is-plain'); // the veil has been opaque since mount, so this fades from there
    plain = setTimeout(finish, OPENING.plainFade * 1000);
  }

  /* The end, reached or skipped to: lights at base, the veil gone, the canvases back to their own CSS. */
  function finish() {
    if (phase === 'done') return;
    phase = 'done';
    if (tl) { var t = tl; tl = null; try { t.progress(1).kill(); } catch (e) { console.error('[NOEL]', e); } }
    clearTimeout(plain);
    clearTimeout(failsafe);
    window.removeEventListener('pointerdown', skipByPress, true);
    window.removeEventListener('keydown', skipByPress, true);
    showRoom();
    if (roll) { // skipped mid-roll: whoever is still lifted for it lets go now
      var ids = roll.ids;
      roll = null;
      ids.forEach(function (id) { NOEL.desk3d.feel.hold(id, 'roll', false); });
    }
    var fns = doneFns;
    doneFns = [];
    fns.forEach(function (fn) { fn(); });
  }

  /* The lamp's end state: lights at base, the veil gone, the canvases back to their own CSS. Safe to call twice. */
  function showRoom() {
    var L = NOEL.desk3d.lights;
    ['hemisphere', 'lamp', 'fill'].forEach(function (k) { L[k].intensity = L.base[k]; });
    veil.hidden = true;
    faded.forEach(function (c) { c.style.opacity = ''; c.style.transition = ''; });
    faded = [];
  }

  /* Jumps to the end of the opening (and of the roll call). Never prevents the press or key that calls it. */
  function skip() {
    if (phase !== 'done') finish();
  }

  /* A press or key skips it, unless it is held (that press was on the turn-sideways card). */
  function skipByPress() {
    if (!held) skip();
  }

  /* Phones: true while the turn-sideways card is up (see the header). */
  function hold(on) {
    on = !!on;
    if (on === held) return;
    held = on;
    if (phase === 'done') return;
    if (on) { clearTimeout(failsafe); return; }
    if (plainWaiting) { plainWaiting = false; plainFade(); }
    arm(tl || roll ? OPENING.failsafe.stall : OPENING.failsafe.wait); // still waiting for the desk: the long wait
  }

  NOEL.desk3d.opening = {
    start: start,
    skip: skip,
    hold: hold,
    phase: function () { return phase; },
    /* fn runs once the opening is over; at once if it already is. */
    onDone: function (fn) { if (phase === 'done') fn(); else doneFns.push(fn); },
    /* The Objects exist (desk3d.js, once the font is in): the roll call can go after the lamp. */
    objectsReady: function (api) {
      objectsApi = api;
      if (phase === 'roll' && !roll && !tl && !reduceMotion.matches) startRoll();
    },
    /* Seconds into the opening (null when nothing is playing), for the check: the lamp's, then on into the roll call's. */
    time: function () { return tl ? tl.time() : roll ? lampLength + roll.t : null; },
    /* Holds the timeline still (true) or lets it go on (false), for the check's picture. */
    freeze: function (on) { frozen = !!on; }
  };
})();
