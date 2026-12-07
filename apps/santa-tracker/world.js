/* Santa Tracker: the 3D world. Night globe, city lights, aurora, option beacons, the sleigh and the camera.
 * Flight (trail + falling presents) and the town drop plug in through the same object. */
function createSantaTrackerWorld(canvas, { atlas, cities, ink, reducedMotion }) {
  const RAD = Math.PI / 180;
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const color = value => new THREE.Color(value);
  const disposables = [];
  const keep = item => { disposables.push(item); return item; };
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

  function toVector(lat, lon, radius = 1, out = v3()) {
    const phi = (lon + 180) * RAD;
    const cosLat = Math.cos(lat * RAD);
    return out.set(-Math.cos(phi) * cosLat, Math.sin(lat * RAD), Math.sin(phi) * cosLat).multiplyScalar(radius);
  }

  /* ------------------------------------------------------------ renderer */

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(color(ink.night));
  const scene = new THREE.Scene();
  scene.fog = null;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
  let basePixelRatio = 1;
  let quality = 2;
  let viewW = 1, viewH = 1;

  /* --------------------------------------------------------------- stars */

  const STAR_COUNT = 2400;
  const stars = (() => {
    const pos = new Float32Array(STAR_COUNT * 3);
    const seed = new Float32Array(STAR_COUNT);
    for (let i = 0; i < STAR_COUNT; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos.set([r * Math.cos(a) * 60, u * 60, r * Math.sin(a) * 60], i * 3);
      seed[i] = Math.random();
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const material = keep(new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, tint: { value: color(ink.text) }, scale: { value: 1 } },
      vertexShader: `attribute float seed; uniform float time; uniform float scale; varying float vGlow;
        void main() { vGlow = 0.35 + 0.65 * (0.5 + 0.5 * sin(time * (0.6 + seed * 1.8) + seed * 40.0)) * seed;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (0.8 + seed * 1.9) * scale; }`,
      fragmentShader: `uniform vec3 tint; varying float vGlow;
        void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
          gl_FragColor = vec4(tint, vGlow * smoothstep(0.5, 0.0, d)); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    const points = new THREE.Points(geometry, material);
    scene.add(points);
    return points;
  })();

  /* --------------------------------------------------------------- globe */

  const plate = (() => {
    const width = 4096;
    const canvas2d = document.createElement('canvas');
    canvas2d.width = width;
    canvas2d.height = width / 2;
    const paint = canvas2d.getContext('2d');
    paint.fillStyle = ink.ocean;
    paint.fillRect(0, 0, width, width / 2);
    paint.save();
    paint.scale(width / 360, width / 360);
    const outline = (target, line, close) => {
      target.moveTo(180 + line[0] / 100, 90 - line[1] / 100);
      for (let i = 2; i < line.length; i += 2) target.lineTo(180 + line[i] / 100, 90 - line[i + 1] / 100);
      if (close) target.closePath();
    };
    paint.fillStyle = ink.land;
    paint.strokeStyle = ink.border;
    paint.lineWidth = 0.06;
    for (const polygon of atlas.countries) {
      const path = new Path2D();
      for (const ring of polygon) outline(path, ring, true);
      paint.fill(path, 'evenodd');
      paint.stroke(path);
    }
    const coast = new Path2D();
    for (const line of atlas.coast) outline(coast, line, false);
    paint.strokeStyle = ink.coast;
    paint.globalAlpha = 0.18;
    paint.lineWidth = 0.45;
    paint.stroke(coast);
    paint.globalAlpha = 1;
    paint.lineWidth = 0.12;
    paint.stroke(coast);
    paint.restore();
    return canvas2d;
  })();

  const globeTexture = keep(new THREE.CanvasTexture(plate));
  globeTexture.colorSpace = THREE.SRGBColorSpace;
  globeTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const moonDir = v3(-0.4, 0.55, 0.75).normalize();
  const globeMaterial = keep(new THREE.ShaderMaterial({
    uniforms: {
      map: { value: globeTexture },
      moon: { value: moonDir },
      rim: { value: color(ink.coast) },
      night: { value: color(ink.night) }
    },
    vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
      void main() { vUv = uv; vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 world = modelMatrix * vec4(position, 1.0); vView = normalize(cameraPosition - world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 moon; uniform vec3 rim; uniform vec3 night;
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
      void main() { vec3 base = texture2D(map, vUv).rgb;
        float light = 0.32 + 0.62 * max(dot(vNormal, moon), 0.0);
        float fresnel = pow(1.0 - max(dot(vNormal, vView), 0.0), 4.0);
        vec3 c = base * light + rim * fresnel * 0.35;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  const globe = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 160, 112)), globeMaterial);
  scene.add(globe);

  const atmosphere = new THREE.Mesh(
    keep(new THREE.SphereGeometry(1.09, 96, 64)),
    keep(new THREE.ShaderMaterial({
      uniforms: { glow: { value: color(ink.coast) } },
      vertexShader: `varying vec3 vNormal; varying vec3 vView;
        void main() { vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 world = modelMatrix * vec4(position, 1.0); vView = normalize(cameraPosition - world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world; }`,
      fragmentShader: `uniform vec3 glow; varying vec3 vNormal; varying vec3 vView;
        void main() { float facing = abs(dot(vNormal, vView));
          float halo = smoothstep(0.0, 0.55, facing) * (1.0 - smoothstep(0.55, 1.0, facing));
          gl_FragColor = vec4(glow, pow(halo, 1.6) * 0.5); }`,
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }))
  );
  scene.add(atmosphere);

  /* --------------------------------------------------------- city lights */

  // Warm lights: every route city glows brighter; thousands of little towns are scattered over land.
  const landMask = (() => {
    const w = 720, h = 360;
    const small = document.createElement('canvas');
    small.width = w; small.height = h;
    const p = small.getContext('2d', { willReadFrequently: true });
    p.drawImage(plate, 0, 0, w, h);
    const data = p.getImageData(0, 0, w, h).data;
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    probe.fillStyle = ink.ocean;
    probe.fillRect(0, 0, 1, 1);
    const [or, og, ob] = probe.getImageData(0, 0, 1, 1).data;
    return (lat, lon) => {
      const x = Math.min(w - 1, Math.floor((lon + 180) / 360 * w));
      const y = Math.min(h - 1, Math.floor((90 - lat) / 180 * h));
      const i = (y * w + x) * 4;
      return Math.abs(data[i] - or) + Math.abs(data[i + 1] - og) + Math.abs(data[i + 2] - ob) > 30;
    };
  })();

  const TOWN_LIGHTS = 3600;
  const lights = (() => {
    const total = cities.length + TOWN_LIGHTS;
    const pos = new Float32Array(total * 3);
    const size = new Float32Array(total);
    const seed = new Float32Array(total);
    const p = v3();
    cities.forEach((c, i) => {
      toVector(c.lat, c.lon, 1.002, p).toArray(pos, i * 3);
      size[i] = 7.5;
      seed[i] = Math.random();
    });
    let n = cities.length, guard = 0;
    while (n < total && guard++ < 400000) {
      // Cluster around route cities half the time, so lights read as populated regions.
      let lat, lon;
      if (Math.random() < 0.55) {
        const c = cities[Math.floor(Math.random() * cities.length)];
        const spread = 2 + Math.random() * 9;
        lat = c.lat + (Math.random() - 0.5) * spread;
        lon = c.lon + (Math.random() - 0.5) * spread * 1.4;
      } else {
        lat = Math.asin(Math.random() * 1.7 - 0.85) / RAD;
        lon = Math.random() * 360 - 180;
      }
      if (lat > 72 || lat < -56 || !landMask(lat, ((lon + 540) % 360) - 180)) continue;
      toVector(lat, lon, 1.002, p).toArray(pos, n * 3);
      size[n] = 1.3 + Math.random() * Math.random() * 3.2;
      seed[n] = Math.random();
      n++;
    }
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    geometry.setDrawRange(0, n);
    const material = keep(new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, warm: { value: color(ink.gold) }, scale: { value: 1 },
        hideDir: { value: v3(0, 1, 0) }, hideCos: { value: 2 } },
      vertexShader: `attribute float size; attribute float seed; uniform float time; uniform float scale;
        uniform vec3 hideDir; uniform float hideCos;
        varying float vGlow;
        void main() { vec4 world = modelMatrix * vec4(position, 1.0);
          vec3 n = normalize(world.xyz); vec3 toCam = normalize(cameraPosition - world.xyz);
          float facing = smoothstep(0.0, 0.25, dot(n, toCam));
          vGlow = facing * (0.75 + 0.25 * sin(time * (1.0 + seed * 2.0) + seed * 30.0));
          if (dot(n, hideDir) > hideCos) vGlow = 0.0;
          vec4 mv = viewMatrix * world; gl_Position = projectionMatrix * mv;
          gl_PointSize = size * scale * clamp(3.4 / -mv.z, 0.6, 3.0); }`,
      fragmentShader: `uniform vec3 warm; varying float vGlow;
        void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.0, d); core = core * core;
          gl_FragColor = vec4(warm * (0.8 + core), core * vGlow); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    const points = new THREE.Points(geometry, material);
    points.userData.count = n;
    scene.add(points);
    return points;
  })();

  /* -------------------------------------------------------------- aurora */

  const aurora = (() => {
    const geometry = keep(new THREE.CylinderGeometry(1, 1, 1, 160, 1, true));
    const material = keep(new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, a: { value: color(ink.aurora) }, b: { value: color(ink['aurora-high']) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float time; uniform vec3 a; uniform vec3 b; varying vec2 vUv;
        void main() { float x = vUv.x * 6.2831;
          float curtain = 0.5 + 0.5 * sin(x * 7.0 + time * 0.35 + sin(x * 3.0 - time * 0.2) * 2.0);
          curtain *= 0.6 + 0.4 * sin(x * 23.0 - time * 0.9);
          float fadeY = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
          vec3 c = mix(a, b, vUv.y);
          gl_FragColor = vec4(c, curtain * fadeY * 0.42); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const ring = new THREE.Mesh(geometry, material);
    const lat = 69 * RAD;
    ring.scale.set(Math.cos(lat) * 1.04, 0.16, Math.cos(lat) * 1.04);
    ring.position.y = Math.sin(lat) * 1.04 + 0.06;
    scene.add(ring);
    return ring;
  })();

  /* ------------------------------------------------------ option beacons */

  const beaconGeometry = keep(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true));
  beaconGeometry.translate(0, 0.5, 0);
  const ringGeometry = keep(new THREE.RingGeometry(0.82, 1, 48));
  const beaconMaterial = () => keep(new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, tint: { value: color(ink.gold).multiplyScalar(1.6) }, power: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float time; uniform vec3 tint; uniform float power; varying vec2 vUv;
      void main() { float fade = pow(1.0 - vUv.y, 2.2); float shimmer = 0.75 + 0.25 * sin(vUv.y * 30.0 - time * 4.0);
        gl_FragColor = vec4(tint, fade * shimmer * power); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
  }));
  const ringMaterial = () => keep(new THREE.MeshBasicMaterial({
    color: color(ink.gold), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  }));
  const beacons = Array.from({ length: 3 }, () => {
    const group = new THREE.Group();
    const beam = new THREE.Mesh(beaconGeometry, beaconMaterial());
    const ring = new THREE.Mesh(ringGeometry, ringMaterial());
    ring.rotation.x = -Math.PI / 2;
    group.add(beam, ring);
    group.visible = false;
    scene.add(group);
    return { group, beam, ring, city: null, power: 0, target: 0, hot: false };
  });

  function placeOnSurface(object, lat, lon, radius = 1) {
    const normal = toVector(lat, lon);
    object.position.copy(normal).multiplyScalar(radius);
    object.quaternion.setFromUnitVectors(v3(0, 1, 0), normal);
  }

  /* -------------------------------------------------------------- sleigh */

  const models = createSantaTrackerModels(ink);
  const sleigh = new THREE.Group();
  models.team.position.set(-1.25, -0.45, 0);
  sleigh.add(models.team);
  const sleighGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({
    map: keep(glowTexture()), color: color(ink.gold), transparent: true, opacity: 0.55,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
  })));
  sleighGlow.scale.set(7, 7, 1);
  sleigh.add(sleighGlow);
  scene.add(sleigh);
  scene.add(new THREE.HemisphereLight(color(ink.fur), color(ink.night), 1.5));
  const key = new THREE.DirectionalLight(color(ink.text), 2.2);
  key.position.copy(moonDir).multiplyScalar(10);
  scene.add(key);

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
    return t;
  }

  const sleighState = { pos: v3(0, 1.08, 0), up: v3(0, 1, 0), forward: v3(1, 0, 0), bob: 1, screen: 0.075 };
  const basis = new THREE.Matrix4();
  const side = v3();

  function updateSleigh(t) {
    const s = sleighState;
    const bob = Math.sin(t * 1.7) * 0.006 * s.bob;
    sleigh.position.copy(s.pos).addScaledVector(s.up, bob);
    side.crossVectors(s.forward, s.up).normalize();
    const forward = v3().crossVectors(s.up, side).normalize();
    basis.makeBasis(forward, s.up, side);
    sleigh.quaternion.setFromRotationMatrix(basis);
    sleigh.rotateX(Math.sin(t * 1.3) * 0.05 * s.bob);
    // Constant on-screen size: the sleigh reads at orbit and does not swamp the town up close.
    const distance = camera.position.distanceTo(sleigh.position);
    sleigh.scale.setScalar(distance * s.screen / 4.3);
  }

  /* -------------------------------------------------------------- camera */

  // Orbit framing: a direction from the globe centre, a distance, and an aim point.
  const view = { dir: v3(0.2, 0.8, 0.55).normalize(), dist: 4.4, aim: v3(0, 0.2, 0), up: v3(0, 1, 0) };
  const goal = { dir: view.dir.clone(), dist: view.dist, aim: view.aim.clone() };
  let clock = 0;
  let cameraOverride = null; // set by flight/drop phases: function(dt, t) placing the camera itself
  let drift = 0;

  function fitDistance(radius) {
    const vHalf = camera.fov * RAD / 2;
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    return radius / Math.sin(Math.min(vHalf, hHalf));
  }

  function frame(points, { tilt = 0.32, padding = 1.22 } = {}) {
    // Look from above the average of the points, tilted toward the equator, far enough to fit them all.
    const centre = v3();
    points.forEach(p => centre.add(toVector(p.lat, p.lon)));
    if (centre.lengthSq() < 1e-6) centre.set(0, 1, 0);
    centre.normalize();
    let spread = 0;
    points.forEach(p => { spread = Math.max(spread, centre.angleTo(toVector(p.lat, p.lon))); });
    const toEquator = v3(0, 1, 0).sub(centre.clone().multiplyScalar(centre.y));
    const dir = centre.clone();
    if (toEquator.lengthSq() > 1e-6) dir.addScaledVector(toEquator.normalize(), -tilt);
    else dir.add(v3(0, 0, tilt));
    goal.dir.copy(dir.normalize());
    const chord = Math.sin(Math.min(spread, Math.PI / 2)) + 0.25;
    goal.dist = Math.min(fitDistance(1.12), Math.max(1.9, 1 + fitDistance(chord * padding) * 0.8));
    goal.aim.copy(centre).multiplyScalar(goal.dist > 3.6 ? 0.15 : 0.55);
  }

  function updateCamera(dt, t) {
    if (cameraOverride) { cameraOverride(dt, t); return; }
    const k = damp(reducedMotion ? 1.4 : 2.2, dt);
    view.dir.lerp(goal.dir, k).normalize();
    view.dist += (goal.dist - view.dist) * k;
    view.aim.lerp(goal.aim, k);
    drift += dt;
    const sway = reducedMotion ? 0 : Math.sin(drift * 0.11) * 0.035;
    const dir = view.dir.clone().applyAxisAngle(v3(0, 1, 0), sway);
    camera.position.copy(dir).multiplyScalar(view.dist);
    camera.up.copy(view.up);
    camera.lookAt(view.aim);
    camera.near = Math.max(0.005, (view.dist - 1.1) * 0.25);
    camera.far = 200;
    camera.updateProjectionMatrix();
  }

  /* -------------------------------------------------------------- flight */

  const PRESENTS = 48;
  const SPARKLES = 420;
  const flight = { active: false, a: v3(), b: v3(), axis: v3(), angle: 0, lift: 0.2, p: 0, boost: 1,
    camFrom: v3(), lookFrom: v3(), upFrom: v3(), lastDrop: 0, spawnAcc: 0 };
  const flightQ = new THREE.Quaternion();
  const look = v3();

  function arcPoint(p, out = v3()) {
    flightQ.setFromAxisAngle(flight.axis, flight.angle * p);
    out.copy(flight.a).applyQuaternion(flightQ);
    return out.multiplyScalar(1.07 + flight.lift * Math.sin(Math.PI * p));
  }

  // The glowing ribbon of path already flown.
  const TRAIL_SAMPLES = 220;
  const trailGeometry = keep(new THREE.BufferGeometry());
  trailGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 3), 3));
  const trail = new THREE.Line(trailGeometry, keep(new THREE.LineBasicMaterial({
    color: color(ink.gold), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending
  })));
  trail.visible = false;
  trail.frustumCulled = false;
  scene.add(trail);

  // Sparkles shed by the sleigh: a pooled particle system.
  const sparkle = (() => {
    const pos = new Float32Array(SPARKLES * 3);
    const life = new Float32Array(SPARKLES);
    const size = new Float32Array(SPARKLES);
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('life', new THREE.BufferAttribute(life, 1));
    geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const material = keep(new THREE.ShaderMaterial({
      uniforms: { warm: { value: color(ink.gold) }, cool: { value: color(ink.text) }, scale: { value: 1 } },
      vertexShader: `attribute float life; attribute float size; uniform float scale; varying float vLife;
        void main() { vLife = life; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = life <= 0.0 ? 0.0 : size * scale * (0.4 + life) * clamp(1.2 / -mv.z, 0.4, 6.0); }`,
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
    let next = 0;
    return {
      points,
      emit(at, spread, strength) {
        const i = next; next = (next + 1) % SPARKLES;
        pos[i * 3] = at.x + (Math.random() - 0.5) * spread;
        pos[i * 3 + 1] = at.y + (Math.random() - 0.5) * spread;
        pos[i * 3 + 2] = at.z + (Math.random() - 0.5) * spread;
        vel[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread * 0.6);
        life[i] = 1;
        size[i] = (3 + Math.random() * 7) * strength;
      },
      update(dt) {
        for (let i = 0; i < SPARKLES; i++) {
          if (life[i] <= 0) continue;
          life[i] -= dt / 1.4;
          pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        }
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.life.needsUpdate = true;
        geometry.attributes.size.needsUpdate = true;
      }
    };
  })();

  // Little presents that tumble off the sleigh and fall to the ground below.
  const presentColors = [ink.crimson, ink.gold, ink.snow, ink['aurora-high'], ink.aurora].map(color);
  const presentBox = keep(new THREE.BoxGeometry(1, 1, 1));
  const presents = new THREE.InstancedMesh(presentBox, keep(new THREE.MeshStandardMaterial({ roughness: 0.55 })), PRESENTS);
  presents.frustumCulled = false;
  scene.add(presents);
  const presentState = Array.from({ length: PRESENTS }, (_, i) => {
    presents.setColorAt(i, presentColors[i % presentColors.length]);
    return { alive: false, pos: v3(), vel: v3(), spin: v3(), rot: new THREE.Euler(), size: 0, land: 0 };
  });
  presents.instanceColor.needsUpdate = true;
  const pm = new THREE.Matrix4();
  const pq = new THREE.Quaternion();
  const ps = v3();
  let presentNext = 0;

  function dropPresent(at, forward) {
    const s = presentState[presentNext];
    presentNext = (presentNext + 1) % PRESENTS;
    s.alive = true;
    s.land = 0;
    s.pos.copy(at);
    s.vel.copy(forward).multiplyScalar(0.05).add(v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.03));
    s.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9);
    s.size = 0.0045 + Math.random() * 0.003;
  }

  function updatePresents(dt) {
    presentState.forEach((s, i) => {
      if (!s.alive) { presents.setMatrixAt(i, pm.makeScale(0, 0, 0)); return; }
      if (s.land > 0) {
        s.land += dt;
        if (s.land > 0.6) s.alive = false;
        const k = Math.max(0, 1 - s.land / 0.6);
        presents.setMatrixAt(i, pm.compose(s.pos, pq.setFromEuler(s.rot), ps.setScalar(s.size * k)));
        return;
      }
      const down = s.pos.clone().normalize().multiplyScalar(-0.22);
      s.vel.addScaledVector(down, dt);
      s.pos.addScaledVector(s.vel, dt);
      s.rot.x += s.spin.x * dt; s.rot.y += s.spin.y * dt; s.rot.z += s.spin.z * dt;
      if (s.pos.length() <= 1.003) {
        s.pos.setLength(1.003);
        s.land = 0.0001;
        for (let k = 0; k < 6; k++) sparkle.emit(s.pos, 0.01, 0.8);
      }
      presents.setMatrixAt(i, pm.compose(s.pos, pq.setFromEuler(s.rot), ps.setScalar(s.size)));
    });
    presents.instanceMatrix.needsUpdate = true;
  }

  function chaseCamera(dt) {
    const p = flight.p;
    const here = sleighState.pos;
    const up = here.clone().normalize();
    const back = sleighState.forward.clone().negate();
    const height = 0.22 + flight.lift * 0.6;
    const side = new THREE.Vector3().crossVectors(sleighState.forward, up).normalize();
    const chasePos = here.clone().addScaledVector(back, 0.34).addScaledVector(side, 0.2).addScaledVector(up, height);
    const chaseLook = here.clone().addScaledVector(sleighState.forward, 0.3).addScaledVector(up, -0.22 - flight.lift * 0.4);
    // Ease in from the vote framing and ease out toward the destination for the dive.
    const w = THREE.MathUtils.smootherstep(p, 0, 0.18);
    camera.position.lerpVectors(flight.camFrom, chasePos, w);
    if (camera.position.length() < 1.05) camera.position.setLength(1.05);
    look.lerpVectors(flight.lookFrom, chaseLook, w);
    camera.up.lerpVectors(flight.upFrom, up, w).normalize();
    camera.lookAt(look);
    camera.near = Math.max(0.002, (camera.position.length() - 1) * 0.2);
    camera.updateProjectionMatrix();
  }

  function updateFlightFx(dt) {
    sparkle.update(dt);
    updatePresents(dt);
  }

  /* ---------------------------------------------------------------- drop */

  const TOWN_SCALE = 0.012;
  const town = typeof createSantaTrackerTown === 'function' ? createSantaTrackerTown(THREE, ink, 1, TOWN_SCALE) : null;
  if (town) {
    town.group.visible = false;
    town.group.scale.setScalar(TOWN_SCALE);
    scene.add(town.group);
  }
  const drop = { active: false, city: null, normal: v3(), camFrom: v3(), lookFrom: v3(), upFrom: v3(),
    sleighFrom: v3(), spin: 0, orbitPos: v3(), orbitLook: v3() };

  function hashSeed(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  function townPoint(x, y, z, out = v3()) {
    return town.group.localToWorld(out.set(x, y, z));
  }

  function holdPose(p) {
    // A slow circle around the square, low enough to see rooftops, high enough to see the bundle fall in.
    const angle = drop.spin + (p - 0.3) * 0.9;
    // Look up at the falling bundle first, then settle on the rooftops as the gifts land.
    const lookY = 1.0 - 0.6 * THREE.MathUtils.smootherstep(p, 0.32, 0.6);
    return {
      pos: townPoint(Math.sin(angle) * 2.7, 1.75, Math.cos(angle) * 2.7),
      look: townPoint(0, lookY, 0)
    };
  }

  function blendPose(fromPos, fromLook, fromUp, toPos, toLook, toUp, e, lookE) {
    // Interpolate direction and altitude separately (altitude in log space) so the move reads as a dive
    // down onto the surface rather than a straight cut through the globe.
    const fromAlt = Math.max(1e-4, fromPos.length() - 1);
    const toAlt = Math.max(1e-4, toPos.length() - 1);
    const dir = fromPos.clone().normalize().lerp(toPos.clone().normalize(), e).normalize();
    const alt = Math.exp(Math.log(fromAlt) + (Math.log(toAlt) - Math.log(fromAlt)) * e);
    camera.position.copy(dir).multiplyScalar(1 + alt);
    look.lerpVectors(fromLook, toLook, lookE);
    camera.up.lerpVectors(fromUp, toUp, e).normalize();
    camera.lookAt(look);
    camera.near = Math.max(0.0002, alt * 0.15);
    camera.far = Math.max(20, alt * 40);
    camera.updateProjectionMatrix();
  }

  function dropCamera(p) {
    const smooth = THREE.MathUtils.smootherstep;
    const hold = holdPose(Math.min(0.85, Math.max(0.3, p)));
    const normal = drop.normal;
    if (p < 0.3) {
      const e = reducedMotion ? (p < 0.08 ? 0 : 1) : smooth(p, 0, 0.3);
      const lookE = reducedMotion ? e : smooth(p, 0, 0.2);
      blendPose(drop.camFrom, drop.lookFrom, drop.upFrom, hold.pos, hold.look, normal, e, lookE);
    } else if (p < 0.85) {
      blendPose(hold.pos, hold.look, normal, hold.pos, hold.look, normal, 1, 1);
    } else {
      const e = reducedMotion ? (p < 0.9 ? 0 : 1) : smooth(p, 0.85, 1);
      blendPose(hold.pos, hold.look, normal, drop.orbitPos, drop.orbitLook, v3(0, 1, 0), e, smooth(p, 0.88, 1));
    }
  }

  function dropSleigh(p, t) {
    // Circle above the town while the bundle falls, then climb back to orbit height.
    const a = t * 0.7;
    const circle = townPoint(Math.cos(a) * 1.1, 3.1, Math.sin(a) * 1.1);
    const ahead = townPoint(Math.cos(a + 0.1) * 1.1, 3.1, Math.sin(a + 0.1) * 1.1);
    const idle = drop.normal.clone().multiplyScalar(1.07);
    const k = THREE.MathUtils.smootherstep(p, 0, 0.12);
    const back = THREE.MathUtils.smootherstep(p, 0.85, 1);
    sleighState.pos.lerpVectors(drop.sleighFrom, circle, k).lerp(idle, back);
    sleighState.up.copy(sleighState.pos).normalize();
    sleighState.forward.copy(ahead).sub(circle).normalize();
  }

  /* ---------------------------------------------------------- public API */

  const world = {
    toVector,
    scene, camera, renderer, sleighState, sleigh, models, keep, damp, ink, reducedMotion,
    setCameraOverride(fn) { cameraOverride = fn; },
    syncOrbitFromCamera() {
      // Hand the camera back to orbit smoothly from wherever an override left it.
      view.dist = camera.position.length();
      view.dir.copy(camera.position).normalize();
    },
    resize(width, height, pixelRatio) {
      viewW = width; viewH = height;
      basePixelRatio = pixelRatio;
      applyQuality();
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    setQuality(level) {
      if (level === quality) return;
      quality = level;
      applyQuality();
    },
    get quality() { return quality; },
    idleAt(city) {
      toVector(city.lat, city.lon, 1.07, sleighState.pos);
      sleighState.up.copy(sleighState.pos).normalize();
      const east = v3(0, 1, 0).cross(sleighState.up);
      if (east.lengthSq() < 1e-6) east.set(1, 0, 0);
      sleighState.forward.copy(east.normalize());
      sleighState.bob = 1;
      frame([city, { lat: Math.max(-60, city.lat - 22), lon: city.lon - 25 }], { tilt: 0.55 });
      goal.dist = fitDistance(1.18);
      goal.aim.copy(toVector(city.lat, city.lon)).multiplyScalar(0.12);
    },
    frameCities(list, options) { frame(list, options); },
    setOptions(list) {
      beacons.forEach((b, i) => {
        const city = list[i];
        b.city = city || null;
        b.target = city ? 1 : 0;
        b.hot = false;
        if (city) {
          placeOnSurface(b.group, city.lat, city.lon, 1.001);
          b.group.visible = true;
        }
      });
    },
    highlight(id) {
      beacons.forEach(b => { b.hot = Boolean(id && b.city && b.city.id === id); });
    },
    clearOptions(keepId) {
      beacons.forEach(b => { if (!b.city || b.city.id !== keepId) b.target = 0; });
    },
    screenPoint(city, altitude = 1.02) {
      const p = toVector(city.lat, city.lon, altitude);
      const toCam = camera.position.clone().sub(p).normalize();
      const facing = p.clone().normalize().dot(toCam);
      const ndc = p.clone().project(camera);
      return {
        x: (ndc.x + 1) / 2 * viewW,
        y: (1 - ndc.y) / 2 * viewH,
        visible: facing > 0.08 && Math.abs(ndc.x) < 1.05 && Math.abs(ndc.y) < 1.05 && ndc.z < 1
      };
    },
    render(dt, t) {
      clock = t;
      updateCamera(dt, t);
      updateSleigh(t);
      stars.material.uniforms.time.value = t;
      lights.material.uniforms.time.value = t;
      aurora.material.uniforms.time.value = reducedMotion ? t * 0.3 : t;
      beacons.forEach(b => {
        const goalPower = b.target * (b.hot ? 1.6 : 1);
        b.power += (goalPower - b.power) * damp(5, dt);
        if (b.power < 0.01 && b.target === 0) { b.group.visible = false; return; }
        const pulse = 1 + Math.sin(t * 3) * 0.08;
        const dist = camera.position.distanceTo(b.group.position);
        const width = dist * 0.0045 * (b.hot ? 1.6 : 1);
        b.beam.scale.set(width, Math.min(0.16, dist * 0.035) * pulse, width);
        b.beam.material.uniforms.power.value = b.power;
        b.beam.material.uniforms.time.value = t;
        const wave = (t * 0.7) % 1;
        b.ring.scale.setScalar(dist * 0.006 * (1 + wave * 2.2));
        b.ring.material.opacity = Math.min(1, b.power) * (1 - wave);
      });
      if (flight.active) {
        const count = Math.round((quality === 0 ? 2 : 5) * flight.boost * flight.boost);
        for (let i = 0; i < count; i++) sparkle.emit(sleigh.position, 0.012 + 0.01 * (flight.boost - 1), flight.boost);
        flight.lastDrop += dt;
        if (flight.lastDrop > 0.15 / flight.boost) { flight.lastDrop = 0; dropPresent(sleigh.position, sleighState.forward); }
        sleighGlow.material.opacity = 0.55 + 0.6 * (flight.boost - 1);
      }
      updateFlightFx(dt);
      for (const hook of world.hooks) hook(dt, t);
      renderer.render(scene, camera);
    },
    startFlight(from, to) {
      flight.a.copy(toVector(from.lat, from.lon));
      flight.b.copy(toVector(to.lat, to.lon));
      flight.angle = flight.a.angleTo(flight.b);
      flight.axis.crossVectors(flight.a, flight.b);
      if (flight.axis.lengthSq() < 1e-8) flight.axis.set(0, 0, 1).cross(flight.a);
      flight.axis.normalize();
      flight.lift = 0.08 + 0.32 * (flight.angle / Math.PI);
      flight.p = 0;
      flight.active = true;
      flight.lastDrop = 0;
      sleighState.bob = 0.25;
      trail.visible = true;
      trailGeometry.setDrawRange(0, 0);
      flight.camFrom.copy(camera.position);
      flight.lookFrom.copy(view.aim);
      flight.upFrom.copy(camera.up);
      if (reducedMotion) frame([from, to], { tilt: 0.4 });
      else cameraOverride = chaseCamera;
    },
    updateFlight(p, boost = 1) {
      if (!flight.active) return;
      flight.p = p;
      flight.boost = boost;
      arcPoint(p, sleighState.pos);
      const ahead = arcPoint(Math.min(1, p + 0.01));
      const behind = arcPoint(Math.max(0, p - 0.01));
      sleighState.up.copy(sleighState.pos).normalize();
      sleighState.forward.copy(ahead).sub(behind);
      if (sleighState.forward.lengthSq() < 1e-10) sleighState.forward.set(1, 0, 0);
      sleighState.forward.normalize();
      const n = Math.max(2, Math.floor(p * (TRAIL_SAMPLES - 1)) + 1);
      const arr = trailGeometry.attributes.position.array;
      const tmp = v3();
      for (let i = 0; i < n; i++) arcPoint(p * i / (n - 1), tmp).toArray(arr, i * 3);
      trailGeometry.attributes.position.needsUpdate = true;
      trailGeometry.setDrawRange(0, n);
      trail.material.opacity = 0.35 + 0.35 * (boost - 1) / 0.6;
    },
    arrive() {
      flight.active = false;
      sleighState.bob = 1;
    },
    beginDrop(city) {
      if (!town) return;
      drop.active = true;
      drop.city = city;
      toVector(city.lat, city.lon, 1, drop.normal);
      town.reset(hashSeed(city.id));
      town.group.position.copy(drop.normal).multiplyScalar(1.0004);
      town.group.quaternion.setFromUnitVectors(v3(0, 1, 0), drop.normal);
      town.group.rotateY(hashSeed(city.name) % 628 / 100);
      town.group.updateMatrixWorld(true);
      town.group.visible = true;
      town.play(0);
      drop.spin = (hashSeed(city.id) % 360) * RAD;
      drop.camFrom.copy(camera.position);
      drop.upFrom.copy(camera.up);
      drop.lookFrom.copy(camera.position).add(camera.getWorldDirection(v3()).multiplyScalar(0.3));
      drop.sleighFrom.copy(sleighState.pos);
      // Where the camera ends up: orbit framing over the destination, ready for the next vote.
      frame([city, { lat: Math.max(-60, city.lat - 22), lon: city.lon - 25 }], { tilt: 0.45 });
      goal.dist = fitDistance(1.18) * 0.85;
      drop.orbitPos.copy(goal.dir).multiplyScalar(goal.dist);
      drop.orbitLook.copy(goal.aim);
      lights.material.uniforms.hideDir.value.copy(drop.normal);
      lights.material.uniforms.hideCos.value = Math.cos(0.035);
      cameraOverride = () => dropCamera(drop.p || 0);
      drop.p = 0;
      sleighState.bob = 0.6;
    },
    updateDrop(p) {
      if (!drop.active) return;
      drop.p = p;
      town.play(p);
      dropSleigh(p, clock);
    },
    endDrop() {
      if (!drop.active) return;
      drop.active = false;
      if (town) town.group.visible = false;
      lights.material.uniforms.hideCos.value = 2;
      trail.visible = false;
      cameraOverride = null;
      view.dir.copy(camera.position).normalize();
      view.dist = camera.position.length();
      view.aim.copy(drop.orbitLook);
      camera.far = 200;
      sleighState.bob = 1;
    },
    get dropping() { return drop.active; },
    hooks: [],
    dispose() {
      disposables.forEach(item => item.dispose && item.dispose());
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) [].concat(object.material).forEach(m => m.dispose());
      });
      renderer.dispose();
    }
  };

  function applyQuality() {
    const ratio = quality === 2 ? basePixelRatio : quality === 1 ? Math.min(basePixelRatio, 1.25) : 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(viewW, viewH, false);
    stars.geometry.setDrawRange(0, quality === 0 ? STAR_COUNT / 3 : STAR_COUNT);
    lights.geometry.setDrawRange(0, quality === 0 ? Math.floor(lights.userData.count * 0.5) : lights.userData.count);
    atmosphere.visible = quality > 0;
    const pointScale = ratio;
    stars.material.uniforms.scale.value = pointScale;
    lights.material.uniforms.scale.value = pointScale;
  }

  return world;
}
