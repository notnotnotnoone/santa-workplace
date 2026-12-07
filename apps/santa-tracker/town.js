/* Santa Tracker: one little snowy town, reused at every stop, and the big present drop.
 * Local units: the town is a disc of radius ~1 with y up. world.js scales it onto the globe. */
function createSantaTrackerTown(THREE, ink, seed, scale = 1) {
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const color = value => new THREE.Color(value);
  const owned = [];
  const own = item => { owned.push(item); return item; };
  const group = new THREE.Group();
  group.name = 'Drop town';

  const HOUSES = 30;
  const GIFTS = 46;
  // Night in town: every surface is pulled toward the night sky so the warm windows carry the scene.
  const nightTint = c => color(c).lerp(color(ink.night).lerp(color(ink.coast), 0.25), 0.38);
  const matte = (c, extra = {}) => own(new THREE.MeshStandardMaterial({ color: nightTint(c), roughness: 0.9, ...extra }));

  /* ------------------------------------------------------------- geometry */

  const box = own(new THREE.BoxGeometry(1, 1, 1));
  box.translate(0, 0.5, 0);
  const prism = own((() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.5, 0);
    shape.lineTo(0, 0.5);
    shape.lineTo(0.5, 0);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    return g;
  })());
  const cone = own(new THREE.ConeGeometry(1, 1, 10));
  cone.translate(0, 0.5, 0);

  /* --------------------------------------------------------------- ground */

  const groundTexture = own((() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const p = c.getContext('2d');
    const g = p.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, ink.snow);
    g.addColorStop(0.62, ink.snow);
    g.addColorStop(1, 'transparent');
    p.fillStyle = g;
    p.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })());
  const ground = new THREE.Mesh(own(new THREE.CircleGeometry(1.55, 64)), own(new THREE.MeshStandardMaterial({
    map: groundTexture, color: nightTint(ink.ice), roughness: 1, transparent: true, depthWrite: false
  })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.002;
  ground.renderOrder = 1;
  group.add(ground);

  const square = new THREE.Mesh(own(new THREE.CircleGeometry(0.26, 40)), matte(ink.stone));
  square.rotation.x = -Math.PI / 2;
  square.position.y = 0.006;
  group.add(square);

  /* --------------------------------------------------------------- houses */

  const wallColors = [ink.house, ink.fur, ink.deer, ink.ice, ink.crimson].map(nightTint);
  const walls = new THREE.InstancedMesh(box, matte(ink.text), HOUSES);
  const roofs = new THREE.InstancedMesh(prism, matte(ink.roof), HOUSES);
  const snowCaps = new THREE.InstancedMesh(prism, matte(ink.snow, { roughness: 1 }), HOUSES);
  const chimneys = new THREE.InstancedMesh(box, matte(ink.stone), HOUSES);
  const windowMaterial = own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const windows = new THREE.InstancedMesh(box, windowMaterial, HOUSES * 2);
  [walls, roofs, snowCaps, chimneys, windows].forEach(mesh => group.add(mesh));

  const dark = color(ink.night).lerp(color(ink.timber), 0.35);
  const warm = color(ink.gold).multiplyScalar(1.35);
  const houses = [];   // { top: Vector3 (roof ridge, local), lightAt: number }
  const windowState = [];

  /* ----------------------------------------------------------------- tree */

  const tree = new THREE.Group();
  const pine = matte(ink.pine);
  [[0.13, 0.2, 0.02], [0.105, 0.18, 0.13], [0.075, 0.15, 0.23]].forEach(([r, h, y]) => {
    const tier = new THREE.Mesh(cone, pine);
    tier.scale.set(r, h, r);
    tier.position.y = y;
    tree.add(tier);
  });
  const snowTop = new THREE.Mesh(cone, matte(ink.snow));
  snowTop.scale.set(0.035, 0.05, 0.035);
  snowTop.position.y = 0.34;
  tree.add(snowTop);
  const star = new THREE.Mesh(own(new THREE.OctahedronGeometry(0.03)), own(new THREE.MeshBasicMaterial({ color: warm, toneMapped: false })));
  star.position.y = 0.42;
  tree.add(star);
  const baubleMaterial = own(new THREE.MeshBasicMaterial({ color: warm, toneMapped: false }));
  const baubles = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.009, 6, 4)), baubleMaterial, 22);
  tree.add(baubles);
  group.add(tree);

  /* ---------------------------------------------------------- the bundle */

  const bundle = new THREE.Group();
  const sack = new THREE.Mesh(box, matte(ink.crimson));
  sack.scale.set(0.12, 0.11, 0.12);
  sack.position.y = -0.055;
  const ribbonA = new THREE.Mesh(box, matte(ink.gold, { metalness: 0.3, roughness: 0.5 }));
  ribbonA.scale.set(0.128, 0.114, 0.024);
  ribbonA.position.y = -0.057;
  const ribbonB = ribbonA.clone();
  ribbonB.scale.set(0.024, 0.114, 0.128);
  bundle.add(sack, ribbonA, ribbonB);

  const canopy = new THREE.Group();
  const gores = 8;
  const canopyGeometry = own(new THREE.SphereGeometry(0.34, 6, 6, 0, (Math.PI * 2) / gores, 0, Math.PI / 2.3));
  for (let i = 0; i < gores; i++) {
    const gore = new THREE.Mesh(canopyGeometry, matte(i % 2 ? ink.snow : ink.crimson, { side: THREE.DoubleSide }));
    gore.rotation.y = (i * Math.PI * 2) / gores;
    canopy.add(gore);
  }
  canopy.position.y = 0.42;
  const cordPoints = [];
  for (let i = 0; i < gores; i++) {
    const a = (i * Math.PI * 2) / gores;
    cordPoints.push(v3(0, 0, 0), v3(Math.cos(a) * 0.25, 0.42 + 0.06, Math.sin(a) * 0.25));
  }
  const cords = new THREE.LineSegments(own(new THREE.BufferGeometry().setFromPoints(cordPoints)),
    own(new THREE.LineBasicMaterial({ color: color(ink.fur), transparent: true, opacity: 0.8 })));
  bundle.add(canopy, cords);
  group.add(bundle);

  /* ---------------------------------------------------------------- gifts */

  const giftColors = [ink.crimson, ink.gold, ink.snow, ink['aurora-high'], ink.pine, ink.aurora].map(color);
  const gifts = new THREE.InstancedMesh(box, matte(ink.text, { roughness: 0.6 }), GIFTS);
  const giftRibbons = new THREE.InstancedMesh(box, matte(ink.gold, { metalness: 0.4, roughness: 0.45 }), GIFTS);
  group.add(gifts, giftRibbons);
  const giftPlan = [];

  const flashTexture = own((() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const p = c.getContext('2d');
    const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, ink.text);
    g.addColorStop(0.3, ink.gold);
    g.addColorStop(1, 'transparent');
    p.fillStyle = g;
    p.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })());
  const flash = new THREE.Sprite(own(new THREE.SpriteMaterial({
    map: flashTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
  })));
  group.add(flash);

  const SPARKS = 120;
  const sparkGeometry = own(new THREE.BufferGeometry());
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
  const sparks = new THREE.Points(sparkGeometry, own(new THREE.PointsMaterial({
    map: flashTexture, color: warm, size: 0.05 * scale, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
  })));
  const sparkVelocity = [];
  group.add(sparks);


  /* --------------------------------------------------------------- layout */

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = v3();
  const p = v3();
  const yAxis = v3(0, 1, 0);
  const BURST = v3(0, 0.75, 0);

  function rng(n) {
    let a = n >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function layout(n) {
    const rand = rng(n);
    houses.length = 0;
    windowState.length = 0;
    // Two rings of cottages facing the square, with a little jitter so every town feels hand-placed.
    let index = 0;
    const rings = [[0.46, 11], [0.8, 19]];
    rings.forEach(([radius, count]) => {
      const offset = rand() * Math.PI;
      for (let k = 0; k < count && index < HOUSES; k++, index++) {
        const angle = offset + (k / count) * Math.PI * 2 + (rand() - 0.5) * 0.18;
        const r = radius + (rand() - 0.5) * 0.08;
        const w = 0.1 + rand() * 0.05, d = 0.085 + rand() * 0.03, h = 0.07 + rand() * 0.05;
        const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
        const yaw = -angle + Math.PI / 2;
        q.setFromAxisAngle(yAxis, yaw);
        walls.setMatrixAt(index, m.compose(p.set(x, 0, z), q, s.set(w, h, d)));
        walls.setColorAt(index, wallColors[Math.floor(rand() * wallColors.length)]);
        const roofH = 0.06 + rand() * 0.03;
        roofs.setMatrixAt(index, m.compose(p.set(x, h, z), q, s.set(w * 1.18, roofH * 2, d * 1.12)));
        snowCaps.setMatrixAt(index, m.compose(p.set(x, h + 0.008, z), q, s.set(w * 1.06, roofH * 2.02, d * 1.16)));
        const side = rand() < 0.5 ? -1 : 1;
        const cx = x + Math.cos(yaw) * side * w * 0.25, cz = z - Math.sin(yaw) * side * w * 0.25;
        chimneys.setMatrixAt(index, m.compose(p.set(cx, h, cz), q, s.set(0.018, roofH * 0.9, 0.018)));
        // Two windows on the face that looks at the square.
        for (let wi = 0; wi < 2; wi++) {
          const along = (wi ? 0.22 : -0.22) * w;
          const fx = x - Math.cos(angle) * (d / 2 + 0.002) + Math.cos(yaw) * along;
          const fz = z - Math.sin(angle) * (d / 2 + 0.002) - Math.sin(yaw) * along;
          windows.setMatrixAt(index * 2 + wi, m.compose(p.set(fx, h * 0.38, fz), q, s.set(w * 0.2, h * 0.3, 0.006)));
          windows.setColorAt(index * 2 + wi, dark);
          windowState.push({ lit: false });
        }
        const lightAt = 0.55 + (r / 0.9) * 0.22 + rand() * 0.08;
        windowState[index * 2].lightAt = lightAt;
        windowState[index * 2 + 1].lightAt = lightAt + 0.02;
        houses.push({ top: v3(x, h + roofH, z), lightAt });
      }
    });
    [walls, roofs, snowCaps, chimneys, windows].forEach(mesh => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    for (let i = 0; i < baubles.count; i++) {
      const t = i / baubles.count;
      const y = 0.05 + t * 0.3;
      const radius = 0.12 * (1 - t * 0.75);
      const a = i * 2.4;
      baubles.setMatrixAt(i, m.compose(p.set(Math.cos(a) * radius, y, Math.sin(a) * radius), q.identity(), s.set(1, 1, 1)));
    }
    baubles.instanceMatrix.needsUpdate = true;

    // Each gift lands on a roof or in a street, then bounces twice.
    giftPlan.length = 0;
    for (let i = 0; i < GIFTS; i++) {
      const onRoof = i < houses.length && rand() < 0.6;
      const target = onRoof ? houses[i % houses.length].top.clone()
        : (() => { const a = rand() * Math.PI * 2, r = 0.12 + rand() * 0.85; return v3(Math.cos(a) * r, 0, Math.sin(a) * r); })();
      const size = 0.028 + rand() * 0.022;
      giftPlan.push({
        target, size, flight: 0.55 + rand() * 0.35, delay: rand() * 0.12,
        spin: v3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(14), yaw: rand() * Math.PI * 2,
        color: giftColors[Math.floor(rand() * giftColors.length)], hop: 0.3 + rand() * 0.25
      });
      gifts.setColorAt(i, giftPlan[i].color);
    }
    gifts.instanceColor.needsUpdate = true;

    sparkVelocity.length = 0;
    for (let i = 0; i < SPARKS; i++) {
      const dir = v3(rand() - 0.5, rand() * 0.8 - 0.2, rand() - 0.5).normalize().multiplyScalar(0.6 + rand() * 1.1);
      sparkVelocity.push(dir);
    }
  }

  /* ------------------------------------------------------------ animation */

  const clamp01 = x => Math.min(1, Math.max(0, x));
  const ease = x => 1 - Math.pow(1 - x, 3);
  const spinQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const DROP = 10; // seconds the drop phase lasts; used to turn p into seconds for physics

  function giftPosition(plan, seconds, out) {
    // A ballistic arc from the burst to the target, then two shrinking hops in place.
    const t = seconds - plan.delay;
    if (t <= 0) return out.copy(BURST);
    if (t < plan.flight) {
      const k = t / plan.flight;
      out.lerpVectors(BURST, plan.target, k);
      out.y = BURST.y + (plan.target.y - BURST.y) * k + Math.sin(k * Math.PI) * 0.35;
      return out;
    }
    const after = t - plan.flight;
    const hop1 = 0.28, hop2 = 0.16;
    out.copy(plan.target);
    if (after < hop1) out.y += Math.sin((after / hop1) * Math.PI) * plan.hop * 0.18;
    else if (after < hop1 + hop2) out.y += Math.sin(((after - hop1) / hop2) * Math.PI) * plan.hop * 0.06;
    return out;
  }

  function play(progress) {
    const t = clamp01(progress);
    // 1. The bundle falls fast, 2. its parachute blooms and it drifts, 3. it bursts over the square.
    const fall = clamp01(t / 0.25);
    const chute = clamp01((t - 0.25) / 0.2);
    const burstT = 0.5;
    const burst = t >= burstT;
    bundle.visible = !burst;
    if (!burst) {
      const height = t < 0.25 ? 3.0 - ease(fall) * 1.4 : 1.6 - (t - 0.25) / (burstT - 0.25) * (1.6 - BURST.y);
      bundle.position.set(Math.sin(t * 9) * 0.03, height, 0);
      bundle.rotation.set(Math.sin(t * 13) * 0.08, t * 2, Math.cos(t * 11) * 0.08);
      const bloom = chute < 1 ? (1 - Math.cos(chute * Math.PI)) / 2 * (1 + Math.sin(chute * Math.PI) * 0.25) : 1;
      canopy.scale.set(Math.max(0.001, bloom), Math.max(0.001, bloom * 0.9), Math.max(0.001, bloom));
      canopy.visible = cords.visible = chute > 0;
    }

    const since = (t - burstT) * DROP; // seconds since the burst
    flash.material.opacity = burst ? Math.max(0, 0.7 - since / 0.45) : 0;
    flash.position.copy(BURST);
    flash.scale.setScalar(0.2 + Math.min(0.35, since * 1.6));

    const sparkPos = sparkGeometry.attributes.position;
    sparks.material.opacity = burst ? Math.max(0, 1 - since / 1.6) : 0;
    if (burst && since < 1.7) {
      sparkVelocity.forEach((vel, i) => {
        sparkPos.setXYZ(i, BURST.x + vel.x * since, BURST.y + vel.y * since - 0.5 * 0.9 * since * since, BURST.z + vel.z * since);
      });
      sparkPos.needsUpdate = true;
    }

    giftPlan.forEach((plan, i) => {
      const visible = burst;
      if (!visible) { s.set(0, 0, 0); } else s.set(plan.size, plan.size * 0.85, plan.size);
      giftPosition(plan, Math.max(0, since), p);
      const flying = since - plan.delay < plan.flight;
      const tumble = flying ? since : plan.flight;
      euler.set(plan.spin.x * tumble, plan.yaw + plan.spin.y * tumble, plan.spin.z * tumble);
      if (!flying) euler.set(0, plan.yaw + plan.spin.y * plan.flight, 0);
      spinQ.setFromEuler(euler);
      gifts.setMatrixAt(i, m.compose(p, spinQ, s));
      const rs = visible ? 1.06 : 0;
      giftRibbons.setMatrixAt(i, m.compose(p, spinQ, v3(plan.size * 0.25 * rs, plan.size * 0.87 * rs, plan.size * rs)));
    });
    gifts.instanceMatrix.needsUpdate = true;
    giftRibbons.instanceMatrix.needsUpdate = true;

    let changed = false;
    windowState.forEach((w, i) => {
      const lit = t >= w.lightAt;
      if (lit !== w.lit) { w.lit = lit; windows.setColorAt(i, lit ? warm : dark); changed = true; }
    });
    if (changed) windows.instanceColor.needsUpdate = true;
    star.rotation.y = t * 6;
    baubleMaterial.color.copy(warm).multiplyScalar(t > 0.6 ? 1 : 0.35);
  }

  layout(seed);
  play(0);

  return {
    group,
    play,
    reset(n) { layout(n); play(0); },
    dispose() { owned.forEach(item => item.dispose && item.dispose()); }
  };
}
