/*
 * core/desk3d/fog.js: the foggy window and the tea towel that wipes it (Jeremy, Dec 8).
 * The window's glass is fogged over: a soft, uneven mist, thicker toward the bottom where the cold glass gathers it.
 * A folded tea towel lies beside the cookies, glowing like the other things you can use (glow.js, 'piece:towel').
 * Click it and it lifts off the desk, shaking open into a cloth that follows the pointer. Over the window it presses
 * flat on the glass and rubs the fog away, leaving a clear trail behind it (wrinkling as it rubs); off the window it
 * floats back toward Santa, hanging softly. Click again (anywhere) or press Escape and it flies back to its place by
 * the cookies, folding up as it lands.
 * The fog creeps back slowly: a wipe holds clear for FOG.hold seconds, then mists over again across FOG.regrow seconds,
 * so the next visitor has a fogged window to wipe too.
 * How: the fog is a canvas texture on a plane in the window opening (between the mullions). `base` is the full fog;
 * `wiped` is a mask of where the towel has been; the shown fog is base with the mask cut out of it, redrawn only when
 * something changed. While the towel is held, picking.js hands any click to drop() instead of picking.
 */
(function () {
  'use strict';

  var FOG = {
    px: 1024,           // the fog canvas's width; its height follows the window's shape
    alpha: 0.5,         // the mist's strength at mid-height
    bottom: 0.82,       // and at the bottom edge, where condensation gathers
    blotches: 90,       // soft uneven patches
    brush: 0.12,        // metres: the towel's wipe radius on the glass (about the opened cloth's size)
    hold: 8,            // seconds a wipe stays clear before it mists over
    regrow: 30,         // seconds to fog back over after that
    tick: 0.25          // seconds between regrow steps
  };
  var TOWEL = {
    at: [-0.43, 0.75, 0.5],  // beside the cookies, on their left
    rotY: 0.35,
    size: [0.15, 0.016, 0.1], // folded: width, thickness, depth (metres)
    cloth: [0.32, 0.22],      // opened out: width, height (metres)
    glass: 0.05,              // metres in front of the glass when pressed on it (clear of the frame)
    float: 0.6,               // off the window, it floats this share of the way to the wall
    ease: 0.05,               // seconds: how quickly it catches up with the pointer
    press: 0.1,               // seconds: how quickly it presses on / lifts off the glass
    open: 0.32,               // seconds to shake open on pick-up, and to fold up on the way back
    back: 0.09                // seconds: how quickly it flies home when put down
  };

  var sceneApi = null;
  var canvas = null, ctx = null;      // the shown fog
  var base = null, mask = null, mctx = null;
  var texture = null, plane = null;
  var towel = null;                   // the folded towel on the desk
  var cloth = null, flat = null;      // the opened cloth while it's out, and its flat vertex positions
  var holding = false;
  var returning = false;              // flying home after being put down
  var open = 0, press = 0, dist = 0;  // 0..1 opened out; 0..1 pressed on the glass; metres from the eye
  var sway = 0, rub = 0;              // lean into the stroke; how much it's rubbing (wrinkles)
  var prevX = 0, phase = 0;
  var pointer = { x: 0, y: 0, known: false };
  var last = null;                    // the last wipe point on the canvas (px), for a continuous stroke
  var since = 0;                      // seconds since the last wipe
  var tickAt = 0;
  var dirty = false;
  var win = null;                     // the window opening (room.js)
  var ray = null, v = null, q = null, tilt = null, goal = null, homeQ = null, homeP = null, flatQ = null;

  function css(name) { return NOEL.desk3d.style.palette[name]; }

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* The full fog, drawn once into `base`. */
  function paintBase(w, h) {
    var b = base.getContext('2d');
    var fog = css('fog');
    var g = b.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgba(fog, FOG.alpha * 0.8));
    g.addColorStop(0.6, rgba(fog, FOG.alpha));
    g.addColorStop(1, rgba(fog, FOG.bottom));
    b.fillStyle = g;
    b.fillRect(0, 0, w, h);
    for (var i = 0; i < FOG.blotches; i++) { // soft patches, so it reads as breath on glass, not a grey sheet
      var x = Math.random() * w, y = Math.random() * h, r = h * (0.15 + Math.random() * 0.45);
      var p = b.createRadialGradient(x, y, 0, x, y, r);
      p.addColorStop(0, rgba(fog, 0.12 + Math.random() * 0.12));
      p.addColorStop(1, rgba(fog, 0));
      b.fillStyle = p;
      b.fillRect(x - r, y - r, r * 2, r * 2);
    }
    b.globalCompositeOperation = 'destination-out'; // a few drips running down from the condensation
    for (var d = 0; d < 14; d++) {
      var dx = Math.random() * w, top = h * (0.3 + Math.random() * 0.5), len = h * (0.2 + Math.random() * 0.4);
      b.lineWidth = 1.5 + Math.random() * 2;
      b.strokeStyle = 'rgba(0,0,0,0.55)';
      b.beginPath();
      b.moveTo(dx, top);
      b.bezierCurveTo(dx + 3, top + len * 0.3, dx - 3, top + len * 0.6, dx + 1, Math.min(h, top + len));
      b.stroke();
    }
    b.globalCompositeOperation = 'source-over';
  }

  function redraw() {
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    texture.needsUpdate = true;
    dirty = false;
  }

  function buildFog(scene) {
    win = NOEL.desk3d.windowOpening;
    var ww = win.x[1] - win.x[0], wh = win.y[1] - win.y[0];
    var w = FOG.px, h = Math.round(FOG.px * wh / ww);
    canvas = document.createElement('canvas');
    base = document.createElement('canvas');
    mask = document.createElement('canvas');
    canvas.width = base.width = mask.width = w;
    canvas.height = base.height = mask.height = h;
    ctx = canvas.getContext('2d');
    mctx = mask.getContext('2d');
    paintBase(w, h);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    redraw();
    plane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({
      map: texture, transparent: true, depthWrite: false
    }));
    plane.position.set((win.x[0] + win.x[1]) / 2, (win.y[0] + win.y[1]) / 2, win.z);
    plane.renderOrder = 2;
    plane.raycast = function () {}; // never blocks a click
    scene.add(plane);
  }

  /* The striped tea towel's print. */
  function towelTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var t = c.getContext('2d');
    t.fillStyle = css('towel');
    t.fillRect(0, 0, 256, 128);
    t.fillStyle = css('red');
    [18, 44, 200, 226].forEach(function (x, i) { t.fillRect(x, 0, i % 2 ? 8 : 14, 128); });
    t.fillStyle = css('giftGreen');
    t.fillRect(66, 0, 4, 128);
    t.fillRect(186, 0, 4, 128);
    t.globalAlpha = 0.08; // a little weave
    t.fillStyle = css('ink');
    for (var y = 0; y < 128; y += 4) t.fillRect(0, y, 256, 1);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildTowel(scene) {
    var map = towelTexture();
    var mat = new THREE.MeshStandardMaterial({ map: map, roughness: 0.95, metalness: 0 });
    var s = TOWEL.size;
    towel = new THREE.Group();
    var under = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), mat);
    under.position.y = s[1] / 2;
    var fold = new THREE.Mesh(new THREE.BoxGeometry(s[0] * 0.97, s[1] * 0.9, s[2] * 0.94), mat);
    fold.position.set(0.002, s[1] * 1.45, -0.002);
    fold.rotation.y = 0.04;
    [under, fold].forEach(function (m) { m.userData.decoration = 'towel'; towel.add(m); });
    towel.userData.decoration = 'towel';
    home();
    scene.add(towel);

    var c = TOWEL.cloth;
    var geo = new THREE.PlaneGeometry(c[0], c[1], 16, 12);
    flat = Float32Array.from(geo.attributes.position.array);
    cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: map, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }));
    cloth.raycast = function () {}; // never blocks a click or a hover
    cloth.visible = false;
    cloth.renderOrder = 3;
    scene.add(cloth);
    homeQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), TOWEL.rotY)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); // lying flat
    homeP = new THREE.Vector3().fromArray(TOWEL.at);
    homeP.y += TOWEL.size[1] * 2;
  }

  /* The cloth's shape: folded-size when closed; opened, it hangs with its sides curling toward Santa, and pressed on
     the glass it lies flat with a few wrinkles bunching up as it rubs. */
  function shapeCloth() {
    var pos = cloth.geometry.attributes.position, a = pos.array;
    var hw = TOWEL.cloth[0] / 2, hh = TOWEL.cloth[1] / 2;
    var hang = 1 - press;
    for (var i = 0; i < a.length; i += 3) {
      var u = flat[i] / hw, w = flat[i + 1] / hh;
      var z = hang * (0.045 * u * u + 0.03 * Math.max(0, -w) * Math.max(0, -w))  // curls toward Santa, bottom swings
            + rub * 0.008 * Math.sin(u * 7 + phase) * (0.6 + 0.4 * Math.abs(w));  // wrinkles while rubbing
      a[i] = flat[i];
      a[i + 1] = flat[i + 1] - hang * 0.02 * u * u; // the loose corners droop
      a[i + 2] = z * open;
    }
    pos.needsUpdate = true;
    cloth.geometry.computeVertexNormals();
    var s0 = TOWEL.size;
    cloth.scale.set(
      s0[0] / TOWEL.cloth[0] + (1 - s0[0] / TOWEL.cloth[0]) * open,
      s0[2] / TOWEL.cloth[1] + (1 - s0[2] / TOWEL.cloth[1]) * open, 1);
  }

  function home() {
    towel.position.fromArray(TOWEL.at);
    towel.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), TOWEL.rotY);
  }

  /* Where the pointer's ray is, into `ray` (a THREE.Ray). */
  function pointerRay() {
    var r = sceneApi.renderer.domElement.getBoundingClientRect();
    var cam = sceneApi.camera;
    cam.updateMatrixWorld();
    v.set((pointer.x - r.left) / r.width * 2 - 1, -((pointer.y - r.top) / r.height) * 2 + 1, 0.5).unproject(cam);
    ray.origin.copy(cam.position);
    ray.direction.copy(v).sub(cam.position).normalize();
  }

  /* Wipes the fog where the pointer's ray meets the glass, joining it to the last point. */
  function wipe() {
    if (ray.direction.z >= 0) { last = null; return; }
    var t = (win.z - ray.origin.z) / ray.direction.z;
    var x = ray.origin.x + ray.direction.x * t, y = ray.origin.y + ray.direction.y * t;
    var ww = win.x[1] - win.x[0], wh = win.y[1] - win.y[0];
    var r = FOG.brush / ww * mask.width;
    if (x < win.x[0] - FOG.brush || x > win.x[1] + FOG.brush || y < win.y[0] - FOG.brush || y > win.y[1] + FOG.brush) {
      last = null;
      return;
    }
    var px = (x - win.x[0]) / ww * mask.width, py = (win.y[1] - y) / wh * mask.height;
    var from = last || { x: px, y: py };
    var dist = Math.hypot(px - from.x, py - from.y);
    var steps = Math.max(1, Math.ceil(dist / (r * 0.3)));
    for (var i = 1; i <= steps; i++) {
      var sx = from.x + (px - from.x) * i / steps, sy = from.y + (py - from.y) * i / steps;
      var g = mctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,0.9)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = g;
      mctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    last = { x: px, y: py };
    since = 0;
    dirty = true;
  }

  function ease(dt, secs) { return dt ? 1 - Math.exp(-dt / secs) : 1; }

  function frame(dt) {
    since += dt;
    if (holding) {
      if (NOEL.fullscreen.isOpen()) { drop(true); return; }
      open = Math.min(1, open + dt / TOWEL.open);
      if (pointer.known) {
        pointerRay();
        // Where the pointer meets the glass (just in front of it), and is that inside the window?
        var t = ray.direction.z < 0 ? (win.z + TOWEL.glass - ray.origin.z) / ray.direction.z : 3;
        var hx = ray.origin.x + ray.direction.x * t, hy = ray.origin.y + ray.direction.y * t;
        var onGlass = ray.direction.z < 0 && hx > win.x[0] && hx < win.x[1] && hy > win.y[0] && hy < win.y[1];
        press += ((onGlass && open > 0.6 ? 1 : 0) - press) * ease(dt, TOWEL.press);
        var want = t * (TOWEL.float + (1 - TOWEL.float) * press);
        dist = dist ? dist + (want - dist) * ease(dt, TOWEL.press) : want;
        goal.copy(ray.direction).multiplyScalar(dist).add(ray.origin);
        cloth.position.lerp(goal, ease(dt, TOWEL.ease));
        if (press > 0.75) wipe(); else last = null;
        // Faces Santa while floating, lies flat on the glass when pressed, and leans into the stroke.
        var vx = dt ? (cloth.position.x - prevX) / dt : 0;
        prevX = cloth.position.x;
        sway += (Math.max(-0.35, Math.min(0.35, -vx * 0.25)) - sway) * ease(dt, 0.12);
        var speed = Math.min(1, Math.abs(vx) * 0.8);
        rub += (speed * press - rub) * ease(dt, 0.1);
        phase += vx * dt * 40;
        tilt.identity().slerp(sceneApi.camera.quaternion, 1 - press); // identity faces +z, straight out of the glass
        tilt.multiply(q.setFromAxisAngle(v.set(0, 0, 1), sway));
        cloth.quaternion.slerp(tilt, ease(dt, TOWEL.ease * 1.5));
      }
      shapeCloth();
    } else if (returning) {
      open = Math.max(0, open - dt / TOWEL.open);
      press += (0 - press) * ease(dt, TOWEL.press);
      rub = 0;
      cloth.position.lerp(homeP, ease(dt, TOWEL.back));
      cloth.quaternion.slerp(homeQ, ease(dt, TOWEL.back));
      shapeCloth();
      if (open === 0 && cloth.position.distanceTo(homeP) < 0.01) land();
    }
    if (!holding && since > FOG.hold) { // mist creeps back over the wiped glass
      tickAt += dt;
      if (tickAt >= FOG.tick) {
        tickAt = 0;
        mctx.globalCompositeOperation = 'destination-out';
        mctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, 3 * FOG.tick / FOG.regrow).toFixed(3) + ')';
        mctx.fillRect(0, 0, mask.width, mask.height);
        mctx.globalCompositeOperation = 'source-over';
        dirty = true;
      }
    }
    if (dirty) redraw();
  }

  function pick() {
    if (holding) { drop(); return true; }
    if (!returning) { // lift it off the desk: swap the folded towel for the cloth, right where it lies
      cloth.position.copy(homeP);
      cloth.quaternion.copy(homeQ);
      open = 0; press = 0; dist = 0;
      towel.visible = false;
      cloth.visible = true;
    }
    holding = true;
    returning = false;
    last = null;
    prevX = cloth.position.x;
    NOEL.desk3d.sound.play('lift');
    if (NOEL.desk3d.glow) NOEL.desk3d.glow.quiet('piece:towel', true);
    towel.children.forEach(function (m) { m.userData.decoration = null; }); // it can't be hovered while it's out
    return true;
  }

  /* Puts it down: it flies home and folds up (or, `now`, is simply back). */
  function drop(now) {
    if (!holding) return;
    holding = false;
    last = null;
    returning = true;
    if (now) land();
  }

  function land() {
    returning = false;
    open = 0; press = 0;
    cloth.visible = false;
    towel.visible = true;
    home();
    towel.children.forEach(function (m) { m.userData.decoration = 'towel'; });
    if (NOEL.desk3d.glow) NOEL.desk3d.glow.quiet('piece:towel', false);
    NOEL.desk3d.sound.play('thump');
  }

  function enable(scene) {
    if (sceneApi) return;
    sceneApi = scene;
    ray = new THREE.Ray();
    v = new THREE.Vector3();
    goal = new THREE.Vector3();
    q = new THREE.Quaternion();
    tilt = new THREE.Quaternion();
    buildFog(scene.scene);
    buildTowel(scene.scene);
    var el = scene.renderer.domElement;
    el.addEventListener('pointermove', function (e) { pointer.x = e.clientX; pointer.y = e.clientY; pointer.known = true; });
    window.addEventListener('keydown', function (e) {
      if (holding && e.key === 'Escape') { e.preventDefault(); drop(); }
    }, true);
    NOEL.desk3d.pieces.add('towel', pick);
    if (NOEL.desk3d.glow) NOEL.desk3d.glow.add('piece:towel', towel);
    scene.onFrame(frame);
  }

  NOEL.desk3d.fog = {
    enable: enable,
    holding: function () { return holding; },
    drop: function () { drop(); },
    /* For checking: the share of the window still fogged (0..1, sampled). */
    fogged: function () {
      var d = mctx.getImageData(0, 0, mask.width, mask.height).data, sum = 0, n = 0;
      for (var i = 3; i < d.length; i += 64) { sum += d[i]; n++; }
      return 1 - sum / (n * 255);
    }
  };
})();
