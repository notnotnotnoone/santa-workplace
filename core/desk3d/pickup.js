/*
 * core/desk3d/pickup.js: Pick up and Put down, for Apps. Daniel-owned.
 * Picking up an App (a click, Enter on the focused Object, or a search match: picking.js, keyboard.js) floats its Object
 * off its Spot, up and toward the lamp, turning it once about its own up and growing it a little, while the desk dips to
 * black over the last part of the move; then the App opens full screen over the black. The first pick-up of a visit
 * takes PICKUP.full seconds, later ones PICKUP.quick. Putting the App down plays it back, short: the black lifts and the
 * Object eases down onto its Spot while its size settles with a small spring (desk3d.js calls putDown as the desk starts
 * drawing again). If an App opens again before it has landed, it lands at once (settleLanding, from desk3d.js), so
 * nothing hangs in the air behind the App.
 * Any press or key while it floats skips to the end (the App opens at once); a second pick-up meanwhile is ignored, so
 * a double click opens one App. Escape or Back while it floats cancels it: the Object is back on its Spot at once, the
 * black gone, and no App opens. Back can do that because a pick-up takes the App's history entry (#app=<id>) as it
 * starts; the full-screen host then reuses that entry rather than pushing another.
 * Deep links, the browser's Forward and NOEL.open from anywhere else skip all this: the App simply opens, and putting it
 * down has nothing to land.
 * The Object rides on a carrier group while it is off its Spot, so feel.js (which only moves Objects standing on the
 * desk) leaves it alone, and it is set back exactly as it stood. Both motions are GSAP timelines moved by the scene's
 * frames, at most PICKUP.maxStep per frame, like the opening, so a slow frame stretches them rather than jumping.
 * Reduced motion: the App opens straight away and goes as it came (today's plain fades); nothing floats or dips.
 * Sound (sound.js): a soft lift as a pick-up starts, and a thump as the landing settles.
 * It can never strand the desk: an error while it floats or lands is logged and everything settles at once.
 */
(function () {
  'use strict';

  var PICKUP = {
    full: 1.1,            // seconds: the first pick-up of the visit
    quick: 0.55,          // and every one after it
    land: 0.45,           // seconds: put down, from the lifted pose back onto the Spot
    toLamp: 0.35,         // how far toward the lamp it floats, as a share of the way from its Spot
    height: 1.05,         // metres: the height it floats up to (the desk top is at 0.75)
    grow: 1.15,           // its scale when lifted
    dip: 0.35,            // the desk dips to black over this last share of the pick-up
    landEase: 'power3.out',          // the landing's position
    landScaleEase: 'back.out(1.4)',  // and its size, which springs a little
    maxStep: 1 / 20       // the most a timeline moves in one frame (seconds)
  };
  var TURN = Math.PI * 2; // one full turn about its own up
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var sceneApi = null;
  var objectsApi = null;
  var dip = null;          // the black layer over the scene
  var carrier = null;      // THREE.Group the Object rides on while it is off its Spot
  var phase = 'idle';      // 'idle' | 'lifting' | 'opening' | 'landing'
  var id = null;           // the App being picked up, open, or landing
  var mesh = null;         // its Object
  var home = null;         // where the Object stands on its Spot: { pos, rot, scale } (made once, reused)
  var homeYaw = 0;         // its turn on the Spot (radians about world up)
  var quick = false;       // a pick-up has completed this visit: the next ones are quick
  var tl = null;           // the playing timeline (the float, or the landing)
  var frozen = false;      // the check holds the float still for a picture
  var pendingPush = false; // the host's own Back hasn't landed yet: our history entry waits for it
  var ownBack = false;     // a history.back() of ours hasn't landed yet

  function enable(scene, objects) {
    sceneApi = scene;
    objectsApi = objects;
    dip = document.createElement('div');
    dip.className = 'desk3d__dip';
    dip.hidden = true;
    dip.setAttribute('aria-hidden', 'true');
    scene.renderer.domElement.parentNode.appendChild(dip);
    carrier = new THREE.Group();
    home = { pos: new THREE.Vector3(), rot: new THREE.Euler(), scale: new THREE.Vector3() };
    scene.onFrame(advance);
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('popstate', onPop);
  }

  /* Picks up the App `slotId`: floats its Object into the lamplight, then opens it (see the header). */
  function pickUp(slotId) {
    if (phase === 'landing') settle(); // the last one lands at once rather than eat this click
    if (phase !== 'idle') return;      // already picking one up: a second click is not a second App
    NOEL.desk3d.sound.play('lift');
    var m = objectsApi && objectsApi.byId(slotId);
    if (!m || reduceMotion.matches || NOEL.fullscreen.isOpen() || m.parent !== sceneApi.scene) {
      NOEL.open(slotId); // nothing to float (or nothing should): open it as before
      return;
    }
    NOEL.desk3d.feel.rest(slotId); // it leaves from its Spot, not from a hover's lift
    home.pos.copy(m.position); // where it stands, first: settle() puts it back here whatever happens next
    home.rot.copy(m.rotation);
    home.scale.copy(m.scale);
    homeYaw = m.rotation.y;
    id = slotId;
    mesh = m;
    phase = 'lifting';
    try {
      takeEntry();
      float(m);
    } catch (e) { // nothing floats after all: settle, and open it plainly (the host reuses an entry we took)
      console.error('[NOEL]', e);
      settle();
      NOEL.open(slotId);
    }
  }

  /* Puts the Object `m` on the carrier and builds the float's timeline (pickUp). */
  function float(m) {
    // Onto the carrier, which stands where the Object stood.
    carrier.position.copy(m.position);
    carrier.rotation.set(0, homeYaw, 0);
    carrier.scale.copy(m.scale);
    m.position.set(0, 0, 0);
    m.quaternion.identity();
    m.scale.set(1, 1, 1);
    carrier.add(m);
    sceneApi.scene.add(carrier);

    var lamp = NOEL.desk3d.lights.lamp.position;
    var k = PICKUP.toLamp;
    var d = quick ? PICKUP.quick : PICKUP.full;
    var s = PICKUP.grow;
    dip.style.opacity = '0';
    dip.hidden = false;
    tl = gsap.timeline({ paused: true }); // advance() moves it
    tl.to(carrier.position, {
      x: home.pos.x + (lamp.x - home.pos.x) * k, y: PICKUP.height, z: home.pos.z + (lamp.z - home.pos.z) * k,
      duration: d, ease: 'power2.inOut'
    }, 0)
      .to(carrier.rotation, { y: homeYaw + TURN, duration: d, ease: 'power1.inOut' }, 0)
      .to(carrier.scale, { x: home.scale.x * s, y: home.scale.y * s, z: home.scale.z * s, duration: d, ease: 'power2.inOut' }, 0)
      .fromTo(dip, { opacity: 0 }, { opacity: 1, duration: d * PICKUP.dip, ease: 'power1.in', immediateRender: false }, d * (1 - PICKUP.dip));
  }

  /* A scene frame: moves the playing timeline on by the frame's time, capped. Allocates nothing. */
  function advance(dt) {
    if (!tl || (frozen && phase === 'lifting')) return;
    try {
      tl.time(Math.min(tl.duration(), tl.time() + Math.min(dt, PICKUP.maxStep)));
      if (tl.time() >= tl.duration()) {
        if (phase === 'lifting') lifted();
        else settle();
      }
    } catch (e) { fail(e); }
  }

  /* Something threw mid-motion: log it and settle, so the desk is never left dipped or an Object in the air. */
  function fail(e) {
    console.error('[NOEL]', e);
    var was = id;
    var landing = phase === 'landing'; // its App is already down, and its entry gone with it
    settle();
    var open = false;
    try { open = !!was && NOEL.isRunning(was); } catch (err) { /* treat it as not open */ }
    if (was && !landing && !open) { // no App came of it: give its history entry back, as a cancel does
      if (pendingPush) pendingPush = false;
      else if (history.state && history.state.noelApp === was) { ownBack = true; history.back(); }
    }
  }

  /* The float is over (or skipped to its end): the App opens over the black, the Object waiting in its lifted pose. */
  function lifted() {
    var t = tl;
    tl = null;
    if (t) t.progress(1).kill();
    quick = true;
    phase = 'opening';
    NOEL.open(id);
  }

  /* The App was put down (desk3d.js, before the desk starts drawing again): the Object lands back on its Spot. */
  function putDown() {
    if (phase !== 'opening') return; // nothing was picked up: the App opened some other way
    if (reduceMotion.matches) { phase = 'landing'; settle(); return; }
    phase = 'landing';
    carrier.rotation.y = homeYaw; // the same pose a full turn on: it settles without turning back
    try {
      tl = gsap.timeline({ paused: true });
      tl.to(carrier.position, { x: home.pos.x, y: home.pos.y, z: home.pos.z, duration: PICKUP.land, ease: PICKUP.landEase }, 0)
        .to(carrier.scale, { x: home.scale.x, y: home.scale.y, z: home.scale.z, duration: PICKUP.land, ease: PICKUP.landScaleEase }, 0)
        .to(dip, { opacity: 0, duration: PICKUP.land, ease: 'power1.out' }, 0);
    } catch (e) { console.error('[NOEL]', e); settle(); }
  }

  /* An App opened again (desk3d.js): a landing still playing behind it lands at once rather than hang there. */
  function settleLanding() {
    if (phase === 'landing') settle();
  }

  /* Ends any motion at once: the Object stands on its Spot as it did, the black gone. */
  function settle() {
    if (phase === 'landing') NOEL.desk3d.sound.play('thump'); // it lands (a cancelled float makes no sound)
    if (tl) { var t = tl; tl = null; t.kill(); }
    if (mesh) {
      sceneApi.scene.add(mesh); // leaves the carrier
      mesh.position.copy(home.pos);
      mesh.rotation.copy(home.rot); // its own Euler, exactly as it stood
      mesh.scale.copy(home.scale);
      sceneApi.scene.remove(carrier);
    }
    if (dip) { dip.style.opacity = '0'; dip.hidden = true; }
    phase = 'idle';
    id = null;
    mesh = null;
    frozen = false;
  }

  /* Escape or Back while it floats: put it back, open nothing. `fromHistory`: Back already left our entry. */
  function cancel(fromHistory) {
    var was = id;
    settle();
    if (fromHistory) return;
    if (pendingPush) pendingPush = false; // our entry was never made
    else if (history.state && history.state.noelApp === was) { ownBack = true; history.back(); }
  }

  /* The pick-up takes the App's history entry now, so Back can cancel it; the host reuses the entry when it opens. */
  function takeEntry() {
    // An App entry with no App open: the host's Back (from putting the last App down) hasn't landed yet; wait for it.
    if (ownBack || (history.state && history.state.noelApp)) { pendingPush = true; return; }
    history.pushState({ noelApp: id }, '', '#app=' + id);
  }

  function onPop() {
    if (ownBack || pendingPush) { // a Back of ours, or the host's, has landed: an entry that waited for it can be made
      ownBack = false;
      if (pendingPush) {
        pendingPush = false;
        if (phase === 'lifting') history.pushState({ noelApp: id }, '', '#app=' + id);
      }
      return;
    }
    if (phase === 'lifting' && !(history.state && history.state.noelApp === id)) cancel(true); // Back while it floats
  }

  /* Any press while it floats skips to the end (the press itself goes on as usual). */
  function onPress() {
    if (phase === 'lifting') skip();
  }

  function onKey(e) {
    if (phase !== 'lifting' || e.repeat || e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault(); // ours: keyboard.js's Escape (clear the focus) leaves it alone
      cancel(false);
    } else skip();
  }

  /* Jumps to the end of whatever is playing: a float opens its App, a landing stands on its Spot. */
  function skip() {
    try {
      if (phase === 'lifting') { if (tl) tl.progress(1); lifted(); }
      else if (phase === 'landing') settle();
    } catch (e) { fail(e); }
  }

  NOEL.desk3d.enablePickup = enable;
  NOEL.desk3d.pickUp = pickUp;
  NOEL.desk3d.pickup = {
    putDown: putDown,
    settleLanding: settleLanding,
    skip: skip,
    state: function () { return { phase: phase, id: id, quick: quick, progress: tl ? tl.progress() : 0 }; },
    /* Holds a float still (true) or lets it go on (false), for the check's picture. */
    freeze: function (on) { frozen = !!on; }
  };
})();
