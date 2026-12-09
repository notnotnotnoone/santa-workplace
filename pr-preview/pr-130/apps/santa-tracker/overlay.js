/* Santa Tracker: everything the Tracker adds on top of the shared Earth (core/world).
 * The sleigh and its sparkle trail, presents tumbling off in flight, beacons for the Top picks, and at the
 * destination: the parachute bundle, the burst into hundreds of mini presents, and wish lights turning gold.
 * World units are metres (Earth-centred). Anything near the ground lives in a city frame (x east, y north,
 * z up) so it stays exact down to street level. */
function createSantaTrackerOverlay({ scene, geo, ink, reducedMotion }) {
  const R = geo.R;
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const color = value => new THREE.Color(value);
  const owned = [];
  const own = item => { owned.push(item); return item; };
  const tmp = v3(), tmp2 = v3();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sv = v3();
  const euler = new THREE.Euler();

  function ecef(lat, lon, alt = 0, out = v3()) {
    const p = geo.ecef(lat, lon, {});
    out.set(p.x, p.y, p.z);
    return alt ? out.setLength(R + alt) : out;
  }

  /* A local frame at a point on the ground: x east, y north, z up. */
  function frameAt(lat, lon, group) {
    const f = geo.enu(lat, lon);
    const p = geo.ecef(lat, lon, {});
    m4.makeBasis(v3(f.e.x, f.e.y, f.e.z), v3(f.n.x, f.n.y, f.n.z), v3(f.u.x, f.u.y, f.u.z));
    m4.setPosition(p.x, p.y, p.z);
    group.matrixAutoUpdate = false;
    group.matrix.copy(m4);
    group.matrixWorldNeedsUpdate = true;
  }

  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const p = c.getContext('2d');
    const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, ink.text);
    g.addColorStop(0.25, ink.gold);
    g.addColorStop(1, 'transparent');
    p.fillStyle = g;
    p.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return own(t);
  }
  const glowMap = glowTexture();

  /* ---------------------------------------------------------------- lights */

  // The shared Earth draws with its own shaders; these only light the Tracker's models.
  const hemi = new THREE.HemisphereLight(color(ink.fur), color(ink.night), 1.6);
  const key = new THREE.DirectionalLight(color(ink.text), 2.0);
  scene.add(hemi, key, key.target);

  /* ---------------------------------------------------------------- sleigh */

  const models = createSantaTrackerModels(ink);
  const sleigh = new THREE.Group();
  models.team.position.set(-1.25, -0.45, 0);
  sleigh.add(models.team);
  const halo = new THREE.Sprite(own(new THREE.SpriteMaterial({
    map: glowMap, color: color(ink.gold), transparent: true, opacity: 0.5, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending
  })));
  halo.scale.set(6, 6, 1);
  sleigh.add(halo);
  scene.add(sleigh);
  const sleighState = { pos: v3(), up: v3(0, 0, 1), forward: v3(1, 0, 0), screen: 0.08, bob: 1, visible: true };

  function placeSleigh(camera, t) {
    const s = sleighState;
    sleigh.visible = s.visible !== false;
    if (!sleigh.visible) return;
    const side = tmp.crossVectors(s.forward, s.up).normalize();
    const forward = tmp2.crossVectors(s.up, side).normalize();
    m4.makeBasis(forward, s.up, side);
    sleigh.quaternion.setFromRotationMatrix(m4);
    sleigh.rotateX(Math.sin(t * 1.3) * 0.05 * s.bob);
    const dist = camera.position.distanceTo(s.pos);
    sleigh.scale.setScalar(dist * s.screen / 4.3);
    sleigh.position.copy(s.pos).addScaledVector(s.up, Math.sin(t * 1.7) * dist * 0.004 * s.bob);
    key.position.copy(camera.position);
    key.target.position.copy(s.pos);
    fxKey.position.copy(camera.position);
    fxKey.target.position.copy(s.pos);
  }

  /* --------------------------------------------------------------- beacons */

  // Glowing pins for the current Top picks (and the leader pulses brightest).
  const beaconMaterial = own(new THREE.ShaderMaterial({
    uniforms: { warm: { value: color(ink.gold) }, time: { value: 0 } },
    vertexShader: `attribute float power; attribute float lead; uniform float time; varying float vPower;
      void main() { vPower = power; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = power * (26.0 + lead * (18.0 + 8.0 * sin(time * 4.0))); }`,
    fragmentShader: `uniform vec3 warm; varying float vPower;
      void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
        float ring = smoothstep(0.5, 0.42, d) * smoothstep(0.3, 0.38, d);
        float core = pow(smoothstep(0.32, 0.0, d), 1.5);
        gl_FragColor = vec4(warm * (1.0 + core), (ring * 0.9 + core) * vPower); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  const BEACONS = 5;
  const beaconGeometry = own(new THREE.BufferGeometry());
  beaconGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BEACONS * 3), 3));
  beaconGeometry.setAttribute('power', new THREE.BufferAttribute(new Float32Array(BEACONS), 1));
  beaconGeometry.setAttribute('lead', new THREE.BufferAttribute(new Float32Array(BEACONS), 1));
  const beacons = new THREE.Points(beaconGeometry, beaconMaterial);
  beacons.frustumCulled = false;
  beacons.renderOrder = 5;
  scene.add(beacons);
  const beaconState = Array.from({ length: BEACONS }, () => ({ id: null, power: 0, target: 0, lat: 0, lon: 0 }));

  function setBeacons(list) {
    // list: [{ id, lat, lon }] best first. Keep slots stable so a city that stays on the board does not blink.
    const ids = list.slice(0, BEACONS).map(c => c.id);
    beaconState.forEach(b => { if (!ids.includes(b.id)) b.target = 0; });
    list.slice(0, BEACONS).forEach(city => {
      let slot = beaconState.find(b => b.id === city.id) || beaconState.find(b => b.target === 0 && b.power < 0.05);
      if (!slot) return;
      slot.id = city.id; slot.lat = city.lat; slot.lon = city.lon; slot.target = 1;
    });
    beaconState.forEach(b => { b.lead = b.id === ids[0] && b.target ? 1 : 0; });
  }

  function updateBeacons(dt) {
    const pos = beaconGeometry.attributes.position, pw = beaconGeometry.attributes.power, ld = beaconGeometry.attributes.lead;
    beaconState.forEach((b, i) => {
      b.power += (b.target - b.power) * (1 - Math.exp(-dt * 6));
      ecef(b.lat, b.lon, 2000, tmp);
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
      pw.setX(i, b.power);
      ld.setX(i, b.lead || 0);
    });
    pos.needsUpdate = pw.needsUpdate = ld.needsUpdate = true;
  }

  /* --------------------------------------------------------------- sparkles */

  const SPARKLES = 420;
  const sparkle = (() => {
    const pos = new Float32Array(SPARKLES * 3), life = new Float32Array(SPARKLES), size = new Float32Array(SPARKLES);
    const geometry = own(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('life', new THREE.BufferAttribute(life, 1));
    geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const material = own(new THREE.ShaderMaterial({
      uniforms: { warm: { value: color(ink.gold) }, cool: { value: color(ink.text) } },
      vertexShader: `attribute float life; attribute float size; varying float vLife;
        void main() { vLife = life; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = life <= 0.0 ? 0.0 : size * (0.4 + life); }`,
      fragmentShader: `uniform vec3 warm; uniform vec3 cool; varying float vLife;
        void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vLife <= 0.0) discard;
          float core = pow(smoothstep(0.5, 0.0, d), 2.0);
          gl_FragColor = vec4(mix(warm, cool, core * vLife), core * min(1.0, vLife * 1.5)); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);
    const vel = Array.from({ length: SPARKLES }, () => v3());
    let next = 0, awake = 0; // awake: seconds until every sparkle has faded (nothing to update or upload)
    return {
      emit(at, spread, strength) {
        const i = next; next = (next + 1) % SPARKLES;
        awake = 1.4;
        pos[i * 3] = at.x + (Math.random() - 0.5) * spread;
        pos[i * 3 + 1] = at.y + (Math.random() - 0.5) * spread;
        pos[i * 3 + 2] = at.z + (Math.random() - 0.5) * spread;
        vel[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread * 0.5);
        life[i] = 1;
        size[i] = (4 + Math.random() * 8) * strength;
        geometry.attributes.size.needsUpdate = true;
      },
      update(dt) {
        if (awake <= 0) return;
        awake -= dt;
        for (let i = 0; i < SPARKLES; i++) {
          if (life[i] <= 0) continue;
          life[i] -= dt / 1.3;
          pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        }
        geometry.attributes.position.needsUpdate = geometry.attributes.life.needsUpdate = true;
      },
      clear() { life.fill(0); awake = 0; geometry.attributes.life.needsUpdate = true; }
    };
  })();

  /* ----------------------------------------------------- presents in flight */

  const presentColors = [ink.crimson, ink.gold, ink.snow, ink['aurora-high'], ink.aurora, ink.pine].map(color);
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const FALLING = 40;
  const falling = new THREE.InstancedMesh(box, own(new THREE.MeshLambertMaterial()), FALLING);
  falling.frustumCulled = false;
  scene.add(falling);
  const fallState = Array.from({ length: FALLING }, (_, i) => {
    falling.setColorAt(i, presentColors[i % presentColors.length]);
    return { alive: false, pos: v3(), vel: v3(), rot: new THREE.Euler(), spin: v3(), size: 0, fade: 0 };
  });
  falling.instanceColor.needsUpdate = true;
  let fallNext = 0;

  function dropPresent(at, forward, size) {
    const s = fallState[fallNext];
    fallNext = (fallNext + 1) % FALLING;
    s.alive = true; s.fade = 0; s.size = size * (0.8 + Math.random() * 0.5);
    s.pos.copy(at);
    s.vel.copy(forward).multiplyScalar(size * 3).add(v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(size * 2));
    s.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9);
  }

  let fallingIdle = false;
  function updateFalling(dt) {
    const any = fallState.some(s => s.alive);
    if (!any && fallingIdle) return;
    fallingIdle = !any;
    fallState.forEach((s, i) => {
      if (!s.alive) { falling.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
      const down = tmp.copy(s.pos).normalize();
      s.vel.addScaledVector(down, -s.size * 9 * dt);
      s.pos.addScaledVector(s.vel, dt);
      s.rot.x += s.spin.x * dt; s.rot.y += s.spin.y * dt; s.rot.z += s.spin.z * dt;
      if (s.pos.length() <= R + s.size) {
        s.pos.setLength(R + s.size);
        if (!s.fade) for (let k = 0; k < 5; k++) sparkle.emit(s.pos, s.size * 2, 0.8);
        s.fade += dt;
        if (s.fade > 0.5) s.alive = false;
      }
      const k = s.fade ? Math.max(0, 1 - s.fade / 0.5) : 1;
      falling.setMatrixAt(i, m4.compose(s.pos, q.setFromEuler(s.rot), sv.setScalar(s.size * k)));
    });
    falling.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------------------------------- trail (flight) */

  const TRAIL = 200;
  const trailGeometry = own(new THREE.BufferGeometry());
  trailGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
  const trail = new THREE.Line(trailGeometry, own(new THREE.LineBasicMaterial({
    color: color(ink.gold), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending
  })));
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);

  /* --------------------------------------------------- the drop, in a city frame */

  // The drop draws in its own pass on top of the city (after a depth clear), so presents that land among tall
  // buildings rest on the rooftops instead of vanishing inside them.
  const fxScene = new THREE.Scene();
  const fxHemi = hemi.clone();
  const fxKey = key.clone();
  fxScene.add(fxHemi, fxKey, fxKey.target);
  const drop = new THREE.Group();
  drop.visible = false;
  fxScene.add(drop);
  const nightTint = c => color(c).lerp(color(ink.night), 0.2);
  // Lambert everywhere: matte toy light with a small, quick-to-compile shader (Chromebook GPUs)
  const matte = (c, extra = {}) => own(new THREE.MeshLambertMaterial({ color: nightTint(c), ...extra }));

  // The bundle: a big wrapped present under a striped parachute (local metres, z up).
  const bundle = new THREE.Group();
  const BUNDLE = 18;
  const sack = new THREE.Mesh(box, matte(ink.crimson));
  sack.scale.set(BUNDLE, BUNDLE, BUNDLE * 0.9);
  sack.position.z = -BUNDLE * 0.45;
  const ribbonA = new THREE.Mesh(box, matte(ink.gold));
  ribbonA.scale.set(BUNDLE * 1.04, BUNDLE * 0.2, BUNDLE * 0.92);
  ribbonA.position.z = sack.position.z;
  const ribbonB = ribbonA.clone();
  ribbonB.scale.set(BUNDLE * 0.2, BUNDLE * 1.04, BUNDLE * 0.92);
  bundle.add(sack, ribbonA, ribbonB);
  const canopy = new THREE.Group();
  const gore = own(new THREE.SphereGeometry(BUNDLE * 2.3, 6, 6, 0, Math.PI / 4, 0, Math.PI / 2.3));
  const goreMats = [matte(ink.crimson, { side: THREE.DoubleSide }), matte(ink.snow, { side: THREE.DoubleSide })];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Mesh(gore, goreMats[i % 2]);
    g.rotation.y = (i * Math.PI) / 4;
    canopy.add(g);
  }
  canopy.rotation.x = Math.PI / 2; // SphereGeometry is y-up; the dome points along +z
  canopy.position.z = BUNDLE * 2.6;
  const cordPts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    cordPts.push(v3(0, 0, 0), v3(Math.cos(a) * BUNDLE * 2.2, Math.sin(a) * BUNDLE * 2.2, BUNDLE * 3.05));
  }
  const cords = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(cordPts)),
    own(new THREE.LineBasicMaterial({ color: color(ink.fur), transparent: true, opacity: 0.85 })));
  bundle.add(canopy, cords);
  drop.add(bundle);

  // The burst: a flash, sparks, and hundreds of mini presents raining onto the rooftops.
  const flash = new THREE.Sprite(own(new THREE.SpriteMaterial({
    map: glowMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
  })));
  drop.add(flash);
  const RAIN_MAX = 900;
  const rain = new THREE.InstancedMesh(box, own(new THREE.MeshLambertMaterial({ emissive: color(ink.gold), emissiveIntensity: 0.18 })), RAIN_MAX);
  const rainRibbon = new THREE.InstancedMesh(box, matte(ink.gold), RAIN_MAX);
  rain.frustumCulled = rainRibbon.frustumCulled = false;
  drop.add(rain, rainRibbon);
  let rainCount = RAIN_MAX;
  const rainPlan = Array.from({ length: RAIN_MAX }, (_, i) => {
    rain.setColorAt(i, presentColors[i % presentColors.length]);
    return { target: v3(), vel: v3(), spin: v3(), yaw: 0, size: 0, delay: 0, flight: 0, hop: 0, arc: 0, done: false };
  });
  rain.instanceColor.needsUpdate = true;
  const BURST_Z = 60;

  // Wish lights: one per wish near this city; they flip gold in a wave from where the presents land.
  const WISH_MAX = 64;
  const wishGeometry = own(new THREE.BufferGeometry());
  wishGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WISH_MAX * 3), 3));
  wishGeometry.setAttribute('gold', new THREE.BufferAttribute(new Float32Array(WISH_MAX), 1));
  wishGeometry.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(WISH_MAX).map(() => Math.random()), 1));
  const wishLights = new THREE.Points(wishGeometry, own(new THREE.ShaderMaterial({
    uniforms: { cool: { value: color(ink['aurora-high']) }, warm: { value: color(ink.gold) }, time: { value: 0 } },
    vertexShader: `attribute float gold; attribute float seed; uniform float time; varying float vGold; varying float vTw;
      void main() { vGold = gold; vTw = 0.8 + 0.2 * sin(time * 3.0 + seed * 20.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (20.0 + gold * 26.0) * vTw; }`,
    fragmentShader: `uniform vec3 cool; uniform vec3 warm; varying float vGold; varying float vTw;
      void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
        float core = pow(smoothstep(0.5, 0.0, d), 1.6);
        gl_FragColor = vec4(mix(cool, warm, vGold) * (1.0 + core), core * vTw); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  })));
  wishLights.frustumCulled = false;
  drop.add(wishLights);
  const wishState = [];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const dropState = { active: false, lat: 0, lon: 0, p: 0, burst: false };

  function clearFalling() {
    fallState.forEach((s, i) => { s.alive = false; falling.setMatrixAt(i, m4.makeScale(0, 0, 0)); });
    falling.instanceMatrix.needsUpdate = true;
  }

  function beginDrop(city, wishes, quality) {
    // Presents tossed during the flight are sized for the view from space: none may reach the streets.
    clearFalling();
    sparkle.clear();
    dropState.active = true;
    dropState.lat = city.lat; dropState.lon = city.lon; dropState.burst = false;
    frameAt(city.lat, city.lon, drop);
    drop.visible = true;
    rainCount = quality === 0 ? 300 : quality === 1 ? 560 : RAIN_MAX;
    rain.count = rainRibbon.count = rainCount;
    const rand = rng(Math.floor(city.lat * 1000 + city.lon * 7));
    rainPlan.forEach((r, i) => {
      // Three waves: a tight pop, a big ring, and a wide spray that flies highest and lands farthest.
      const wave = i % 3;
      const a = rand() * Math.PI * 2;
      const d = [14, 60, 140][wave] + Math.pow(rand(), 0.8) * [110, 220, 260][wave];
      r.target.set(Math.cos(a) * d, Math.sin(a) * d, 0);
      r.size = 4.5 + rand() * 4.5;
      r.target.z = r.size * 0.425;
      r.delay = [0, 0.3, 0.6][wave] + rand() * 0.25;
      r.flight = 0.8 + rand() * 0.7 + wave * 0.25;
      r.arc = 45 + rand() * 60 + wave * 45;
      r.hop = 5 + rand() * 9;
      r.yaw = rand() * Math.PI * 2;
      r.spin.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(14);
      r.done = false;
    });
    rain.instanceMatrix.clearUpdateRanges();
    rainRibbon.instanceMatrix.clearUpdateRanges();
    // Wish lights in city-local metres (only those within a short walk of the drop are worth showing).
    const f = geo.enu(city.lat, city.lon);
    const origin = geo.ecef(city.lat, city.lon, {});
    wishState.length = 0;
    const pos = wishGeometry.attributes.position, gold = wishGeometry.attributes.gold;
    wishes.slice(0, WISH_MAX).forEach((w, i) => {
      const p = geo.ecef(w.lat, w.lon, {});
      const dx = p.x - origin.x, dy = p.y - origin.y, dz = p.z - origin.z;
      let x = dx * f.e.x + dy * f.e.y + dz * f.e.z, y = dx * f.n.x + dy * f.n.y + dz * f.n.z;
      // Pull far-flung wishes in so the whole wave reads in one view.
      const d = Math.hypot(x, y), cap = 420;
      if (d > cap) { x *= cap / d; y *= cap / d; }
      const at = Math.hypot(x, y);
      pos.setXYZ(i, x, y, 14 + rand() * 10);
      gold.setX(i, 0);
      wishState.push({ at, flipAt: 0.56 + (at / cap) * 0.3, gold: 0 });
    });
    wishGeometry.setDrawRange(0, wishState.length);
    pos.needsUpdate = gold.needsUpdate = true;
    playDrop(0);
  }

  const clamp01 = x => Math.min(1, Math.max(0, x));
  const ease = x => 1 - Math.pow(1 - x, 3);

  function playDrop(p) {
    // Timeline over the drop phase (8 s): camera dives 0-0.32, bundle falls 0.2-0.38 then floats on its
    // parachute to the burst at 0.55; mini presents rain 0.55-0.9; wish lights flip 0.56-0.86.
    const t = clamp01(p);
    const burstAt = 0.55;
    const before = t < burstAt;
    bundle.visible = before && t > 0.16;
    if (before) {
      const fall = clamp01((t - 0.16) / 0.2);
      const chute = clamp01((t - 0.32) / 0.14);
      const z = t < 0.36 ? 420 - ease(fall) * 220 : 200 - ((t - 0.36) / (burstAt - 0.36)) * (200 - BURST_Z);
      bundle.position.set(Math.sin(t * 9) * 4, Math.cos(t * 7) * 3, z);
      bundle.rotation.set(Math.sin(t * 13) * 0.08, Math.cos(t * 11) * 0.08, t * 2);
      const bloom = chute < 1 ? (1 - Math.cos(chute * Math.PI)) / 2 * (1 + Math.sin(chute * Math.PI) * 0.25) : 1;
      canopy.scale.setScalar(Math.max(0.001, bloom));
      cords.scale.setScalar(Math.max(0.001, bloom));
      canopy.visible = cords.visible = chute > 0;
    }
    if (!before && !dropState.burst) dropState.burst = true;
    const since = (t - burstAt) * 8; // seconds since the burst
    flash.material.opacity = before ? 0 : Math.max(0, 0.75 - since / 0.5);
    flash.position.set(0, 0, BURST_Z);
    const flashSize = 40 + Math.min(110, since * 260);
    flash.scale.set(flashSize, flashSize, 1);

    let moved = false;
    for (let i = 0; i < rainCount; i++) {
      const r = rainPlan[i];
      const s = since - r.delay;
      if (before || s <= 0) {
        if (r.done !== 'hidden') {
          rain.setMatrixAt(i, m4.makeScale(0, 0, 0));
          rainRibbon.setMatrixAt(i, m4.makeScale(0, 0, 0));
          r.done = 'hidden'; moved = true;
        }
        continue;
      }
      const settled = s >= r.flight + 0.5;
      if (settled && r.done === true) continue; // already resting: nothing to rewrite
      let x, y, z, tilt;
      if (s < r.flight) {
        const k = s / r.flight;
        x = r.target.x * k; y = r.target.y * k;
        z = BURST_Z + (r.target.z - BURST_Z) * k + Math.sin(k * Math.PI) * r.arc;
        tilt = 1;
      } else {
        const a = Math.min(0.5, s - r.flight);
        x = r.target.x; y = r.target.y; z = r.target.z;
        if (a < 0.3) z += Math.sin((a / 0.3) * Math.PI) * r.hop * 0.4;
        else if (a < 0.48) z += Math.sin(((a - 0.3) / 0.18) * Math.PI) * r.hop * 0.12;
        // Ease the tumble flat while it bounces, so it settles instead of snapping upright.
        const k = a / 0.5;
        tilt = (1 - k) * (1 - k);
      }
      const tumble = Math.min(s, r.flight);
      euler.set(r.spin.x * tumble * tilt, r.spin.y * tumble * tilt, r.yaw + r.spin.z * tumble);
      q.setFromEuler(euler);
      tmp.set(x, y, z);
      rain.setMatrixAt(i, m4.compose(tmp, q, sv.set(r.size, r.size, r.size * 0.85)));
      rainRibbon.setMatrixAt(i, m4.compose(tmp, q, sv.set(r.size * 0.24, r.size * 1.05, r.size * 0.88)));
      r.done = settled;
      moved = true;
    }
    if (moved) rain.instanceMatrix.needsUpdate = rainRibbon.instanceMatrix.needsUpdate = true;

    const gold = wishGeometry.attributes.gold;
    let changed = false;
    wishState.forEach((w, i) => {
      const g = clamp01((t - w.flipAt) / 0.04);
      if (g !== w.gold) { w.gold = g; gold.setX(i, g); changed = true; }
    });
    if (changed) gold.needsUpdate = true;
    return dropState.burst;
  }

  /* Show every drop piece for a moment so its shaders can be compiled before the real drop (fn compiles). */
  function warm(fn) {
    const was = [drop.visible, bundle.visible, canopy.visible, cords.visible, rain.count, rainRibbon.count];
    drop.visible = bundle.visible = canopy.visible = cords.visible = true;
    rain.count = rainRibbon.count = 1;
    try { fn(); } finally {
      [drop.visible, bundle.visible, canopy.visible, cords.visible, rain.count, rainRibbon.count] = was;
    }
  }

  function endDrop() {
    dropState.active = false;
    drop.visible = false;
  }

  /* The shared Earth paints its ground late and without a depth test (only the Town's houses draw after it),
   * so everything of ours joins that late pass: solid models at the houses' order, glows just above. */
  const latePass = (obj, order) => obj.traverse(o => {
    if (!o.material) return;
    o.renderOrder = order;
    [].concat(o.material).forEach(m => { m.transparent = true; });
  });
  [sleigh, falling, bundle, rain, rainRibbon].forEach(o => latePass(o, 8));
  [trail, beacons].forEach(o => latePass(o, 9));
  sleigh.traverse(o => { if (o.isSprite) o.renderOrder = 10; });
  wishLights.renderOrder = flash.renderOrder = 10;
  scene.children.filter(o => o.isPoints && o !== beacons).forEach(o => { o.renderOrder = 10; }); // sparkles

  /* ------------------------------------------------------------- public */

  return {
    sleighState, ecef, fxScene,
    placeSleigh,
    setBeacons,
    sparkle, dropPresent, trail, trailGeometry,
    beginDrop, playDrop, endDrop, warm,
    get dropActive() { return dropState.active; },
    debugDrop: () => ({ visible: drop.visible, bundleVisible: bundle.visible, z: bundle.position.z, world: bundle.getWorldPosition(v3()), rain: rainCount }),
    update(camera, t, dt, { flying, boost, quality }) {
      placeSleigh(camera, t);
      updateBeacons(dt);
      beaconMaterial.uniforms.time.value = t;
      wishLights.material.uniforms.time.value = t;
      halo.material.opacity = 0.5 + 0.6 * ((boost || 1) - 1);
      if (flying && sleigh.visible) {
        const dist = camera.position.distanceTo(sleigh.position);
        const count = Math.round((quality === 0 ? 2 : 5) * boost * boost);
        for (let i = 0; i < count; i++) sparkle.emit(sleigh.position, dist * 0.012 * boost, boost);
      }
      sparkle.update(dt);
      updateFalling(dt);
    },
    dispose() {
      scene.remove(sleigh, beacons, falling, trail, hemi, key, key.target);
      fxScene.clear();
      [sleigh, drop].forEach(g => g.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) [].concat(o.material).forEach(mat => mat.dispose());
      }));
      owned.forEach(item => item.dispose && item.dispose());
    }
  };
}
