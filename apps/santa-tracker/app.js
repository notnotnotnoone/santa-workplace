(() => {
  const assetBase = new URL('.', document.currentScript.src);
  const epoch = Date.UTC(2026, 11, 24, 10);
  const duration = 1440;
  const minuteMs = 60000;
  const radians = Math.PI / 180;
  const degrees = 1 / radians;
  const houseScale = 0.84;
  const sleighScale = 0.97;
  const maxGapFill = 0.83;
  const detailedMarkerMin = 21;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const wrap = lon => ((lon + 180) % 360 + 360) % 360 - 180;
  const scripts = new Map();
  let cachedPlate;
  let globeSurface;
  const sleighBody = new Path2D('M-12 -3 L-7 -1 L8 -1 Q13 -1 13 3 L10 7 L-10 7 Q-14 4 -12 -3Z');
  const runners = new Path2D('M-14 8 Q-13 11 -8 11 H9 Q14 11 15 7 M-7 7 V11 M7 7 V11');
  const deerBody = new Path2D('M-6 -2 Q-3 -5 2 -3 L5 -4 L6 -7 Q9 -9 11 -6 L10 -4 H8 L6 0 Q5 2 1 2 L-4 1Z');
  const deerLegs = new Path2D('M-4 0 L-6 4 L-9 3 M-1 1 L0 5 L3 5 M4 0 L6 3 L9 2 M6 -7 L5 -11 M7 -8 L8 -12 M8 -10 L10 -12');
  const santa = {
    coat: new Path2D('M-5 -3 Q-5 -9 -1 -12 Q1 -13 4 -10 L4 -7 Q7 -5 9 -5 L9 -3 H5 L2 -5 L3 -1 H-5Z'),
    leg: new Path2D('M-5 -1 Q-2 -3 2 -2 L6 0 L8 4 L5 5 L3 1 H-4Z'),
    face: new Path2D('M-2.8 -16.5 Q-0.3 -19.2 2.9 -17 L3.5 -15 L4.5 -14 L3.4 -13.5 Q3.5 -11.2 0.1 -11.4 L-2.8 -13Z'),
    beard: new Path2D('M-2.1 -14.3 Q-1.3 -13.2 0.2 -13.3 Q1.8 -14.1 3.7 -13.8 L3.1 -11.4 L1.3 -8.8 L-0.4 -9.7 Q-2.9 -10.8 -2.1 -14.3Z'),
    hat: new Path2D('M-3.4 -16.1 Q-3.5 -19.3 -1.7 -20.6 Q-0.3 -21.2 1.5 -19.8 Q3.2 -18.5 3.2 -17 Q0.6 -17.5 -2.3 -16.4 L-4.8 -18.4 L-6 -18.4 Q-5.2 -19.4 -4.2 -19.3Z'),
    trim: new Path2D('M-3.4 -16.1 Q-0.5 -17.9 3.2 -17 M4.7 -3.7 L5.4 -5.2 M-5 -1 L1.7 -1'),
    mitten: new Path2D('M8 -5.2 Q10.7 -5.8 11 -4.5 Q10.3 -2.9 8 -3.6Z')
  };
  const houseWalls = new Path2D('M-8 -3 H8 V8 H-8Z');
  const houseRoof = new Path2D('M-10 -2 L0 -12 L10 -2 L8 -1 L0 -8 L-8 -1Z');

  function loadScript(file) {
    if (!scripts.has(file)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(file, assetBase).href;
        script.onload = () => { script.remove(); resolve(); };
        script.onerror = () => { script.remove(); reject(new Error(`Missing ${file}`)); };
        document.head.append(script);
      }).catch(error => {
        scripts.delete(file);
        throw error;
      });
      scripts.set(file, pending);
    }
    return scripts.get(file);
  }

  function loadAtlas() {
    return Promise.all([loadScript('atlas-data.js'), loadScript('route-data.js'), loadScript('models.js')])
      .then(() => ({ geometry: santaTrackerAtlas, route: santaTrackerRoute }));
  }

  function vector(lat, lon) {
    const a = lat * radians;
    const b = lon * radians;
    return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
  }

  function arc(from, to) {
    const a = vector(from.lat, from.lon);
    const b = vector(to.lat, to.lon);
    const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
    const sine = Math.sin(angle);
    const pointAt = fraction => {
      const s = Math.sin((1 - fraction) * angle) / sine;
      const t = Math.sin(fraction * angle) / sine;
      const x = s * a[0] + t * b[0];
      const y = s * a[1] + t * b[1];
      const z = s * a[2] + t * b[2];
      return { lat: Math.atan2(z, Math.hypot(x, y)) * degrees, lon: Math.atan2(y, x) * degrees };
    };
    return { pointAt, angle };
  }

  function makeFlight(cities, cycle) {
    // A deterministic shuffle of the daily starting point keeps offline viewers in sync.
    let seed = Math.imul(cycle ^ 0x9e3779b9, 0x85ebca6b);
    seed = Math.imul(seed ^ (seed >>> 13), 0xc2b2ae35);
    const first = ((seed ^ (seed >>> 16)) >>> 0) % cities.length;
    const ordered = cities.slice(first).concat(cities.slice(0, first));
    const legs = ordered.slice(0, -1).map((city, index) => arc(city, ordered[index + 1]));
    const weights = legs.map(leg => Math.max(4, leg.angle * degrees));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let covered = 0;
    const stops = ordered.map((city, index) => {
      const minute = covered * (duration - 4) / total;
      covered += weights[index] ?? 0;
      return { ...city, minute };
    });
    const track = legs.flatMap(({ pointAt }) => Array.from({ length: 9 }, (_, index) => pointAt(index / 9)));
    track.push(stops.at(-1));
    return { stops, track, legs, byId: new Map(stops.map(stop => [stop.id, stop])) };
  }

  function sunAt(timestamp) {
    const date = new Date(timestamp);
    const day = (timestamp - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000;
    const year = (Date.UTC(date.getUTCFullYear() + 1, 0, 1) - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000;
    const g = 2 * Math.PI / year * (day - 0.5);
    // NOAA fractional-year approximation: https://gml.noaa.gov/grad/solcalc/solareqns.PDF
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
      - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
      - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const correction = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
      - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    return { decl, lon: 180 - ((timestamp % 86400000) / 60000 + correction) / 4 };
  }

  function darkAt(place, sun) {
    const lat = place.lat * radians;
    return Math.sin(lat) * Math.sin(sun.decl)
      + Math.cos(lat) * Math.cos(sun.decl) * Math.cos((place.lon - sun.lon) * radians) < 0;
  }

  function sphereVector(lat, lon) {
    const a = lat * radians;
    const b = lon * radians;
    return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function globeAxes(lat, lon) {
    const angle = lon * radians;
    const lift = lat * radians;
    return {
      front: sphereVector(lat, lon),
      east: [Math.cos(angle), 0, -Math.sin(angle)],
      north: [-Math.sin(lift) * Math.sin(angle), Math.cos(lift), -Math.sin(lift) * Math.cos(angle)]
    };
  }

  function atlasTexture(renderer, plate) {
    const texture = new THREE.CanvasTexture(plate);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function getGlobe(plate, ink) {
    if (globeSurface !== undefined) return globeSurface;
    const surface = document.createElement('canvas');
    surface.className = 'atlas-world';
    surface.setAttribute('aria-hidden', 'true');
    const gl = surface.getContext('webgl2', { antialias: true });
    if (!gl || typeof THREE === 'undefined') return (globeSurface = null);
    const renderer = new THREE.WebGLRenderer({ canvas: surface, context: gl, antialias: true });
    renderer.setClearColor(ink.night);
    const uniforms = {
      atlas: { value: atlasTexture(renderer, plate) },
      sunlight: { value: new THREE.Vector3() },
      facing: { value: new THREE.Vector3() },
      midnight: { value: new THREE.Color(ink.night) },
      atmosphere: { value: new THREE.Color(ink.coast) }
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec3 positionOnGlobe;
        void main() {
          positionOnGlobe = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D atlas;
        uniform vec3 sunlight;
        uniform vec3 facing;
        uniform vec3 midnight;
        uniform vec3 atmosphere;
        varying vec3 positionOnGlobe;
        void main() {
          vec3 normal = normalize(positionOnGlobe);
          vec2 location = vec2(0.5 + atan(normal.x, normal.z) / 6.2831853,
                               0.5 + asin(clamp(normal.y, -1.0, 1.0)) / 3.14159265);
          vec3 surface = texture2D(atlas, location).rgb;
          float day = smoothstep(-0.12, 0.14, dot(normal, sunlight));
          float side = 1.0 - max(0.0, dot(normal, facing));
          vec3 night = mix(surface * 0.51, midnight, 0.48);
          vec3 color = mix(night, surface, day) * (1.0 - side * 0.39);
          color += atmosphere * pow(side, 3.0) * (0.24 + day * 0.18);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`
    });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material));
    const models = createSantaTrackerModels(ink);
    const key = new THREE.DirectionalLight(ink.text, 2.15);
    scene.add(models.team, models.house, key, new THREE.HemisphereLight(ink.fur, ink.night, 1.45));
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    const teamExtent = new THREE.Box3().setFromObject(models.team).getSize(new THREE.Vector3()).length();
    globeSurface = { surface, renderer, camera, scene, uniforms, models, teamExtent, key, last: null, lost: false, detailed: false };
    // Reuse the one context and its fixed geometry across Desk opens.
    return globeSurface;
  }

  function chartPlate(geometry, ink, width = 3600) {
    const plate = document.createElement('canvas');
    plate.width = width;
    plate.height = width / 2;
    const paint = plate.getContext('2d');
    if (!paint) return null;
    paint.fillStyle = ink.ocean;
    paint.fillRect(0, 0, plate.width, plate.height);
    paint.save();
    paint.scale(width / 360, width / 360);
    const outline = (target, line, close) => {
      target.moveTo(180 + line[0] / 100, 90 - line[1] / 100);
      for (let i = 2; i < line.length; i += 2) target.lineTo(180 + line[i] / 100, 90 - line[i + 1] / 100);
      if (close) target.closePath();
    };
    paint.fillStyle = ink.land;
    paint.strokeStyle = ink.border;
    paint.lineWidth = 0.055;
    for (const polygon of geometry.countries) {
      const path = new Path2D();
      for (const ring of polygon) outline(path, ring, true);
      paint.fill(path, 'evenodd');
      paint.stroke(path);
    }
    paint.strokeStyle = ink.coast;
    paint.lineWidth = 0.105;
    const coast = new Path2D();
    for (const line of geometry.coast) outline(coast, line, false);
    paint.stroke(coast);
    const grid = new Path2D();
    for (let x = 0; x <= 360; x += 15) {
      grid.moveTo(x, 0);
      grid.lineTo(x, 180);
    }
    for (let y = 15; y < 180; y += 15) {
      grid.moveTo(0, y);
      grid.lineTo(360, y);
    }
    paint.globalAlpha = 0.35;
    paint.strokeStyle = ink.graticule;
    paint.lineWidth = 0.09;
    paint.stroke(grid);
    paint.restore();
    return plate;
  }

  const places = [
    ['ARCTIC OCEAN', 77, -28], ['NORTH AMERICA', 48, -106], ['SOUTH AMERICA', -14, -58],
    ['EUROPE', 55, 20], ['AFRICA', 10, 19], ['ASIA', 52, 87], ['AUSTRALIA', -25, 132],
    ['ATLANTIC OCEAN', 12, -41], ['PACIFIC OCEAN', 27, -156], ['INDIAN OCEAN', -25, 79],
    ['SOUTHERN OCEAN', -58, 160]
  ];

  function mountAtlas(root, ctx, { geometry, route }) {
    root.innerHTML = `
      <canvas class="atlas-map" tabindex="0" role="img" aria-label="Animated world flight map" aria-describedby="atlas-control-hint"></canvas>
      <div class="atlas-legend" aria-hidden="true"><span></span> Nightfall <span></span> Flight route</div>
      <div class="atlas-map-tools" aria-label="Map controls">
        <button type="button" data-zoom="1" aria-label="Zoom in">+</button>
        <button type="button" data-zoom="-1" aria-label="Zoom out">−</button>
      </div>
      <div class="atlas-panel">
        <section class="atlas-city" aria-label="City dispatch" hidden>
          <div><h2 data-city></h2><p data-note></p><p data-eta></p></div>
          <button type="button" data-watch>Watch city</button>
        </section>
        <section class="atlas-flight" aria-label="Flight controls">
          <div class="atlas-readouts">
            <div><p>Current leg</p><strong data-leg></strong></div>
            <div><p data-date>Atlas time</p><strong data-utc></strong></div>
            <div><p>Local time</p><strong data-local></strong></div>
          </div>
          <div class="atlas-choices">
            <select aria-label="Route city" data-select><option value="">Route cities</option></select>
            <button type="button" data-follow aria-pressed="true">Follow Santa</button>
          </div>
          <div class="atlas-history">
            <button type="button" data-now aria-pressed="true" hidden>Go Live</button>
            <input type="range" min="0" max="0" step="1" aria-label="Flight history">
            <span class="atlas-clock-mode" data-mode>Live</span>
          </div>
        </section>
      </div>
      <span class="atlas-sr" id="atlas-control-hint">Drag or use arrows to pan. Scroll or use plus and minus to zoom.</span>`;

    const canvas = root.querySelector('canvas');
    const controls = root.querySelector('.atlas-panel');
    const slider = controls.querySelector('input');
    const goLive = controls.querySelector('[data-now]');
    const mode = controls.querySelector('[data-mode]');
    const flightDate = root.querySelector('[data-date]');
    const follow = controls.querySelector('[data-follow]');
    const select = controls.querySelector('[data-select]');
    const watch = controls.querySelector('[data-watch]');
    const cityPanel = controls.querySelector('.atlas-city');
    const cityName = controls.querySelector('[data-city]');
    const cityNote = controls.querySelector('[data-note]');
    const eta = controls.querySelector('[data-eta]');
    const leg = controls.querySelector('[data-leg]');
    const utc = controls.querySelector('[data-utc]');
    const local = controls.querySelector('[data-local]');
    const ink = Object.fromEntries(['ocean', 'land', 'border', 'coast', 'graticule', 'night', 'gold', 'text', 'shade', 'crimson', 'deer', 'house', 'coat', 'coat-shadow', 'skin', 'fur', 'leather', 'timber', 'roof', 'stone', 'ice']
      .map(name => [name, ctx.token(`--atlas-${name}`)]));
    const serif = ctx.token('--font-display');
    const plate = cachedPlate ??= chartPlate(geometry, ink);
    const globe = getGlobe(plate, ink);
    if (globe) {
      globe.lost = globe.renderer.getContext().isContextLost();
      root.prepend(globe.surface);
    }
    const paint = canvas.getContext('2d', { alpha: Boolean(globe) });
    const cities = route.map(([name, lat, lon, zone, note], id) => {
      const format = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      return { name, lat, lon, note, format, id };
    });
    const pole = { id: cities.length, name: 'North Pole', lat: 90, lon: 0, note: 'Santa’s house at 90° N in the Arctic Ocean.' };
    const placesToSelect = [...cities, pole];
    select.add(new Option(pole.name, String(pole.id)));
    for (const city of [...cities].sort((a, b) => a.name.localeCompare(b.name))) {
      select.add(new Option(city.name, String(city.id)));
    }
    const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    const dateLabel = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
    const seen = new Set();
    const reduced = ctx.env.reducedMotion;
    const view = { width: 0, height: 0, ratio: 1, lon: 151, lat: -6, zoom: globe ? 0.99 : 1.32, offsetY: 0, poleFrame: false };
    let axes;
    let cycle = null;
    let cycleStart = 0;
    let flight;
    let liveMinute = 0;
    let minute = 0;
    let viewingLive = true;
    let following = true;
    let selected = -1;
    let pinned = -1;
    let pinnedAt = 0;
    let lastNotificationCheck = Date.now();
    let pulse = null;
    let drag = null;
    let weather = ctx.state.get('world.weather');
    let needsPaint = true;
    let snapCamera = true;
    let lastMinute = -1;
    let lastLeg = -1;
    let labelLeg = -1;
    let labelOrder = [];

    const scale = () => Math.min(view.width / 320, view.height / 144) * view.zoom;
    const radius = () => Math.min(view.width, view.height) * 0.485 * view.zoom;
    const hasGlobe = () => globe && !globe.lost;
    const globeCenterY = () => view.poleFrame
      ? view.height * 0.43 + radius() * Math.cos(view.lat * radians)
      : view.height / 2 + view.offsetY;
    const tempOrientation = globe ? {
      forward: new THREE.Vector3(), up: new THREE.Vector3(), side: new THREE.Vector3(),
      current: new THREE.Vector3(), previous: new THREE.Vector3(), transform: new THREE.Matrix4()
    } : null;
    function project(point, altitude = 1) {
      if (!hasGlobe()) {
        return { x: view.width / 2 + wrap(point.lon - view.lon) * scale(), y: view.height / 2 - (point.lat - view.lat) * scale() };
      }
      const world = point.vector ??= sphereVector(point.lat, point.lon);
      return {
        x: view.width / 2 + dot(axes.east, world) * radius() * altitude,
        y: globeCenterY() - dot(axes.north, world) * radius() * altitude,
        hidden: dot(axes.front, world) < 0
      };
    }
    const visible = ({ x, y, hidden }, pad = 0) => !hidden && x > -pad && x < view.width + pad && y > -pad && y < view.height + pad;

    function legAt(time) {
      const next = flight.stops.findIndex(stop => stop.minute > time);
      return next < 0 ? flight.stops.length - 1 : Math.max(0, next - 1);
    }

    function flightAt(time) {
      const { stops, legs } = flight;
      const index = legAt(time);
      if (!legs[index]) return { point: stops[index], index };
      const elapsed = time - stops[index].minute;
      const legMinutes = stops[index + 1].minute - stops[index].minute;
      const departure = Math.min(5, legMinutes * 0.26);
      const departureDistance = departure / legMinutes * 0.16;
      const fraction = elapsed < departure
        ? departureDistance * (elapsed / departure)
        : departureDistance + (1 - departureDistance) * (elapsed - departure) / (legMinutes - departure);
      return { point: legs[index].pointAt(clamp(fraction, 0, 1)), index };
    }

    function updateReadouts() {
      const rounded = Math.floor(minute);
      const legIndex = legAt(minute);
      const latest = String(Math.floor(liveMinute));
      if (slider.max !== latest) slider.max = latest;
      if (slider.value !== String(rounded)) slider.value = String(rounded);
      if (rounded !== lastMinute || legIndex !== lastLeg) {
        const { stops } = flight;
        const date = new Date(cycleStart + rounded * minuteMs);
        if (legIndex !== lastLeg) {
          const next = stops[legIndex + 1];
          leg.textContent = next ? `${stops[legIndex].name} → ${next.name}` : stops[legIndex].name;
          leg.title = leg.textContent;
          lastLeg = legIndex;
        }
        local.textContent = stops[legIndex].format.format(date);
        if (rounded !== lastMinute) {
          lastMinute = rounded;
          utc.textContent = `${date.toISOString().slice(11, 16)} UTC`;
          flightDate.textContent = dateLabel.format(date).toUpperCase();
          slider.setAttribute('aria-valuetext', `${dateFormat.format(date)}, ${utc.textContent}`);
        }
      }
      if (pinned >= 0 && selected === pinned) {
        const remaining = Math.ceil(flight.byId.get(pinned).minute - minute);
        const value = remaining <= 0 ? 'Arrived' : `ETA ${Math.floor(remaining / 60)}h ${String(remaining % 60).padStart(2, '0')}m`;
        if (eta.textContent !== value) eta.textContent = value;
      }
    }

    function showLive(value) {
      viewingLive = value;
      if (value && document.activeElement === goLive) slider.focus();
      goLive.hidden = value;
      goLive.setAttribute('aria-pressed', String(value));
      mode.textContent = value ? 'Live' : 'History';
      mode.dataset.live = String(value);
    }

    function syncClock(now = Date.now()) {
      const dayMs = duration * minuteMs;
      const day = Math.floor((now - epoch) / dayMs);
      const changed = day !== cycle;
      if (changed) {
        cycle = day;
        cycleStart = epoch + day * dayMs;
        flight = makeFlight(cities, day);
        seen.clear();
        pulse = null;
        lastMinute = -1;
        lastLeg = -1;
        labelLeg = -1;
        snapCamera = following;
        showLive(true);
      }
      liveMinute = (now - cycleStart) / minuteMs;
      if (viewingLive) minute = liveMinute;
      else minute = Math.min(minute, liveMinute);
      return changed;
    }

    function setFollowing(value) {
      following = value;
      if (value) {
        view.offsetY = 0;
        view.poleFrame = false;
      }
      snapCamera = value;
      follow.setAttribute('aria-pressed', String(value));
      needsPaint = true;
    }

    function chooseCity(index) {
      selected = index;
      select.value = index < 0 ? '' : String(index);
      cityPanel.hidden = index < 0;
      if (index >= 0) {
        const place = placesToSelect[index];
        cityName.textContent = place.name;
        cityNote.textContent = place.note;
        watch.hidden = index === pole.id;
        watch.textContent = index === pinned ? 'Unwatch city' : 'Watch city';
      }
      eta.textContent = '';
      updateReadouts();
      needsPaint = true;
    }

    function zoomAt(direction, x, y) {
      if (!view.width || !view.height) return;
      const round = hasGlobe();
      const oldScale = round ? radius() : scale();
      const dx = x - view.width / 2;
      const dy = (round ? globeCenterY() : view.height / 2) - y;
      view.zoom = clamp(view.zoom * (direction > 0 ? 1.18 : 1 / 1.18), round ? 0.74 : 0.85, round ? 3.8 : 4.5);
      if (!following && round && !view.poleFrame) {
        const u = dx / oldScale;
        const v = dy / oldScale;
        const newU = dx / radius();
        const newV = dy / radius();
        if (u * u + v * v < 1 && newU * newU + newV * newV < 1) {
          const { east, north, front } = globeAxes(view.lat, view.lon);
          const depth = Math.sqrt(1 - u * u - v * v);
          const world = front.map((point, i) => point * depth + east[i] * u + north[i] * v);
          aimAtZoomPoint(world, newU, newV);
        }
      } else if (!following && !round) {
        const delta = 1 / oldScale - 1 / scale();
        view.lon = wrap(view.lon + dx * delta);
        view.lat = clamp(view.lat + dy * delta, -75, 75);
      }
      snapCamera = following;
      needsPaint = true;
    }

    function aimAtZoomPoint(world, u, v) {
      const lon = Math.atan2(world[0], world[2]) * degrees;
      const horizontal = Math.hypot(world[0], world[2]);
      if (horizontal < 1e-8 || Math.abs(u) > horizontal) return;
      const delta = Math.asin(u / horizontal) * degrees;
      const front = Math.cos((lon - view.lon) * radians) >= 0;
      const nextLon = wrap(lon - (front ? delta : 180 - delta));
      const along = horizontal * Math.cos((lon - nextLon) * radians);
      const vertical = Math.hypot(world[1], along);
      if (vertical < 1e-8 || Math.abs(v) > vertical) return;
      const nextLat = (Math.atan2(world[1], along) - Math.asin(v / vertical)) * degrees;
      // Near a pole or the limb, fall back to center zoom instead of flipping the camera.
      if (Math.abs(nextLat) > 82 || Math.abs(nextLat - view.lat) > 40 || Math.abs(wrap(nextLon - view.lon)) > 45) return;
      view.lon = nextLon;
      view.lat = nextLat;
    }

    function resizeGlobe() {
      if (!hasGlobe()) return;
      globe.renderer.setPixelRatio(view.ratio);
      globe.renderer.setSize(Math.max(1, view.width), Math.max(1, view.height), false);
      globe.last = null;
    }

    function markerBudget(index) {
      const leg = Math.min(index, flight.legs.length - 1);
      const from = project(flight.stops[leg]);
      const to = project(flight.stops[leg + 1]);
      const round = hasGlobe();
      if (round && (from.hidden || to.hidden)) return maxGapFill * radius() * 2 * Math.sin(flight.legs[leg].angle / 2);
      const dx = Math.abs(from.x - to.x);
      const dy = to.y - from.y;
      return maxGapFill * Math.hypot(round ? dx : Math.min(dx, 360 * scale() - dx), dy);
    }

    function placeModels(point, index, budget, lift) {
      const { models, key } = globe;
      const { forward, up, side, current, previous, transform } = tempOrientation;
      current.set(...sphereVector(point.lat, point.lon));
      const earlier = flightAt(clamp(minute - 0.65, 0, duration)).point;
      const later = flightAt(clamp(minute + 0.65, 0, duration)).point;
      forward.set(...sphereVector(later.lat, later.lon)).sub(previous.set(...sphereVector(earlier.lat, earlier.lon)));
      if (forward.lengthSq() < 1e-12) {
        const next = flight.legs[index]?.pointAt(0.09);
        if (next) forward.set(...sphereVector(next.lat, next.lon)).sub(current);
        else {
          const arrival = flight.legs.at(-1).pointAt(0.91);
          forward.copy(current).sub(previous.set(...sphereVector(arrival.lat, arrival.lon)));
        }
      }
      forward.addScaledVector(current, -forward.dot(current)).normalize();
      side.crossVectors(forward, current).normalize();
      up.copy(current).addScaledVector(side, 0.70);
      side.crossVectors(forward, up).normalize();
      up.crossVectors(side, forward).normalize();
      transform.makeBasis(forward, up, side);
      models.team.quaternion.setFromRotationMatrix(transform);
      models.team.position.copy(current).multiplyScalar(1.027)
        .addScaledVector(previous.set(...axes.north), lift / radius());
      const pixelsPerUnit = radius() * globe.teamExtent;
      const teamScale = Math.min(0.035 * sleighScale / Math.pow(view.zoom, 0.28), budget / pixelsPerUnit);
      models.team.visible = teamScale * pixelsPerUnit >= detailedMarkerMin;
      models.team.scale.setScalar(teamScale);
      models.house.position.set(0, 1.006, 0);
      models.house.scale.setScalar(0.05 * houseScale);
      models.house.rotation.y = 0.48;
      key.position.set(...axes.front).multiplyScalar(5).addScaledVector(up.set(...axes.north), 3).addScaledVector(side.set(...axes.east), -3);
    }

    function drawGlobe(sun, point, index, budget, lift, animationStep) {
      paint.clearRect(0, 0, view.width, view.height);
      const previous = globe.last;
      if (previous && Math.abs(wrap(previous.lon - view.lon)) < 0.025 && Math.abs(previous.lat - view.lat) < 0.025
        && previous.zoom === view.zoom && Math.abs(wrap(previous.sun - sun.lon)) < 0.05
        && Math.abs(previous.minute - minute) < 0.02 && previous.centerY === globeCenterY()
        && previous.leg === index && Math.abs(previous.budget - budget) < 0.25
        && previous.animationStep === animationStep) return;
      const { renderer, camera, scene, uniforms } = globe;
      if (view.zoom >= 1.7 && !globe.detailed) {
        globe.detailed = true;
        const maxWidth = Math.min(6400, renderer.capabilities.maxTextureSize);
        if (maxWidth > plate.width) {
          try {
            const detailedPlate = chartPlate(geometry, ink, maxWidth);
            if (detailedPlate) {
              const oldTexture = uniforms.atlas.value;
              uniforms.atlas.value = atlasTexture(renderer, detailedPlate);
              oldTexture.dispose();
            }
          } catch {
            // The original atlas still works if the browser cannot allocate a larger canvas.
          }
        }
      }
      const r = radius();
      camera.left = -view.width / (2 * r);
      camera.right = -camera.left;
      camera.top = globeCenterY() / r;
      camera.bottom = camera.top - view.height / r;
      camera.position.set(...axes.front).multiplyScalar(3);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      uniforms.facing.value.set(...axes.front);
      uniforms.sunlight.value.set(...sphereVector(sun.decl * degrees, sun.lon));
      placeModels(point, index, budget, lift);
      renderer.render(scene, camera);
      globe.last = { lon: view.lon, lat: view.lat, zoom: view.zoom, sun: sun.lon, minute, centerY: globeCenterY(), leg: index, budget, animationStep };
    }

    function drawBase() {
      const unit = scale();
      const top = project({ lat: 90, lon: view.lon }).y;
      const x = view.width / 2 + (-180 - view.lon) * unit;
      const tileWidth = 360 * unit;
      paint.fillStyle = ink.ocean;
      paint.fillRect(0, 0, view.width, view.height);
      const first = x + Math.floor(-x / tileWidth) * tileWidth;
      for (let left = first; left < view.width; left += tileWidth) {
        paint.drawImage(plate, left, top, tileWidth + 0.45, 180 * unit);
      }
    }

    function drawNight(sun) {
      const unit = scale();
      const edge = new Path2D();
      for (let x = 0; x <= view.width + 5; x += 5) {
        const lon = view.lon + (x - view.width / 2) / unit;
        const latitude = Math.atan(-Math.cos((lon - sun.lon) * radians) / Math.tan(sun.decl)) * degrees;
        const y = view.height / 2 - (latitude - view.lat) * unit;
        if (x === 0) edge.moveTo(x, y);
        else edge.lineTo(x, y);
      }
      paint.strokeStyle = ink.gold;
      paint.globalAlpha = 0.22;
      paint.lineWidth = 1;
      paint.stroke(edge);
      const darkEdge = sun.decl < 0 ? -1 : view.height + 1;
      edge.lineTo(view.width + 5, darkEdge);
      edge.lineTo(0, darkEdge);
      edge.closePath();
      paint.fillStyle = ink.night;
      paint.globalAlpha = 0.76;
      paint.fill(edge);
      paint.globalAlpha = 1;
    }

    function drawTrack(points, color, width, alpha) {
      paint.beginPath();
      let previous;
      for (const point of points) {
        const here = project(point);
        if (here.hidden) { previous = null; continue; }
        if (!previous || (!hasGlobe() && Math.abs(here.x - previous.x) > 180 * scale())) paint.moveTo(here.x, here.y);
        else paint.lineTo(here.x, here.y);
        previous = here;
      }
      paint.strokeStyle = color;
      paint.lineWidth = width;
      paint.globalAlpha = alpha;
      paint.stroke();
      paint.globalAlpha = 1;
    }

    function drawLabels(sun, activeIndex) {
      paint.textBaseline = 'middle';
      paint.textAlign = 'center';
      paint.font = `600 ${Math.max(9, Math.min(13, 8 + view.zoom))}px ${serif}`;
      for (const [name, lat, lon] of places) {
        const location = { lat, lon };
        const p = project(location);
        if (!visible(p, 40)) continue;
        paint.fillStyle = darkAt(location, sun) || name.includes('OCEAN') ? ink.text : ink.shade;
        paint.globalAlpha = 0.62;
        paint.fillText(name, p.x, p.y);
      }
      paint.globalAlpha = 1;
      paint.textAlign = 'left';
      paint.font = `600 12px ${serif}`;
      const occupied = [];
      if (labelLeg !== activeIndex) {
        labelLeg = activeIndex;
        labelOrder = flight.stops.map((stop, index) => ({ stop, index }))
          .sort((a, b) => Math.abs(a.index - activeIndex) - Math.abs(b.index - activeIndex));
      }
      for (const { stop, index } of labelOrder) {
        const p = project(stop);
        if (!visible(p, 12)) continue;
        const night = darkAt(stop, sun);
        if (night) {
          const glow = paint.createRadialGradient(p.x, p.y, 1, p.x, p.y, 12);
          glow.addColorStop(0, ink.gold);
          glow.addColorStop(1, 'transparent');
          paint.fillStyle = glow;
          paint.globalAlpha = 0.52;
          paint.fillRect(p.x - 12, p.y - 12, 24, 24);
          paint.globalAlpha = 1;
        }
        paint.beginPath();
        paint.arc(p.x, p.y, stop.id === pinned ? 4 : 2.4, 0, 2 * Math.PI);
        paint.fillStyle = night || stop.id === pinned ? ink.gold : ink.shade;
        paint.fill();
        const important = stop.id === selected || stop.id === pinned || index === activeIndex + 1;
        if (!important && view.zoom < 1.8 && Math.abs(index - activeIndex) > 7 && index % 3 !== 0) continue;
        const label = { x: p.x + 8, y: p.y - 7, w: paint.measureText(stop.name).width };
        if (!important && occupied.some(other => Math.abs(other.y - label.y) < 15
          && label.x < other.x + other.w + 6 && other.x < label.x + label.w + 6)) continue;
        occupied.push(label);
        paint.lineWidth = 2.6;
        paint.strokeStyle = night ? ink.night : ink.land;
        paint.strokeText(stop.name, label.x, label.y);
        paint.fillStyle = night ? ink.text : ink.shade;
        paint.fillText(stop.name, label.x, label.y);
      }
    }

    function drawSnow(time) {
      if (weather === 'clear' || reduced) return;
      const count = weather === 'blizzard' ? 40 : 18;
      paint.fillStyle = ink.text;
      paint.globalAlpha = 0.34;
      for (let index = 0; index < count; index++) {
        const p = project({ lat: 73 + (index * 5.31 + time * 0.00028) % 13, lon: 142 + (index * 13.13 + time * 0.002) % 75 });
        if (!visible(p)) continue;
        paint.beginPath();
        paint.arc(p.x, p.y, 0.65 + index % 3 * 0.35, 0, 2 * Math.PI);
        paint.fill();
      }
      paint.globalAlpha = 1;
    }

    function drawSanta() {
      paint.fillStyle = ink.leather;
      paint.fill(santa.leg);
      const wool = paint.createLinearGradient(-5, -2, 3, -11);
      wool.addColorStop(0, ink['coat-shadow']);
      wool.addColorStop(1, ink.coat);
      paint.fillStyle = wool;
      paint.fill(santa.coat);
      paint.fillStyle = ink.leather;
      paint.fill(santa.mitten);
      paint.lineWidth = 0.65;
      paint.strokeStyle = ink['coat-shadow'];
      paint.beginPath();
      paint.moveTo(-1.8, -9.7);
      paint.quadraticCurveTo(-1.2, -7, 2, -5);
      paint.stroke();

      paint.fillStyle = ink.skin;
      paint.fill(santa.face);
      paint.fillStyle = ink.fur;
      paint.fill(santa.beard);
      paint.fillStyle = ink.coat;
      paint.fill(santa.hat);
      paint.strokeStyle = ink.fur;
      paint.lineWidth = 1.05;
      paint.stroke(santa.trim);
      paint.fillStyle = ink.fur;
      paint.beginPath();
      paint.arc(-6, -18.4, 1.05, 0, Math.PI * 2);
      paint.fill();
      paint.fillStyle = ink.leather;
      paint.fillRect(2.2, -15.7, 0.65, 0.48);
    }

    function drawBeacon(point, time, budget, lift) {
      const marker = project(point, hasGlobe() ? 1.018 : 1);
      marker.y -= lift;
      if (!visible(marker, 52)) return;
      const ahead = flightAt(clamp(minute + 0.6, 0, duration)).point;
      const behind = flightAt(clamp(minute - 0.6, 0, duration)).point;
      const head = project(ahead);
      const tail = project(behind);
      if (!reduced) {
        for (let index = 17; index > 0; index--) {
          const older = flightAt(Math.max(0, minute - index * 0.95)).point;
          const newer = flightAt(Math.max(0, minute - (index - 1) * 0.95)).point;
          drawTrack([older, newer], ink.gold, 1.1 + (18 - index) * 0.13, (18 - index) / 24);
        }
      }
      const round = hasGlobe();
      const size = Math.min(sleighScale * clamp(0.95 + Math.log2(view.zoom) * 0.12, 0.8, 1.22), budget / 68);
      if (round ? !globe.models.team.visible : size * 68 < detailedMarkerMin) {
        const dotRadius = Math.min(3, budget / 2);
        if (dotRadius > 0.2) {
          paint.fillStyle = ink.gold;
          paint.beginPath();
          paint.arc(marker.x, marker.y, dotRadius, 0, Math.PI * 2);
          paint.fill();
        }
        return;
      }
      if (round) return;
      const headingX = head.x - tail.x;
      const headingY = head.y - tail.y;
      const direction = wrap(ahead.lon - behind.lon) < 0 ? -1 : 1;
      const pitch = clamp(Math.atan2(headingY * direction, Math.abs(headingX)), -0.44, 0.44);
      paint.save();
      paint.translate(marker.x, marker.y);
      paint.rotate(pitch);
      paint.scale(size * direction, size);
      paint.lineCap = 'round';
      paint.lineJoin = 'round';

      paint.strokeStyle = ink.gold;
      paint.lineWidth = 0.7;
      paint.beginPath();
      paint.moveTo(10, 0);
      paint.lineTo(36, -7);
      paint.moveTo(10, 2);
      paint.lineTo(36, 6);
      paint.stroke();
      for (const [x, y] of [[21, -6], [21, 6], [35, -6], [35, 6]]) {
        paint.save();
        paint.translate(x, y);
        paint.fillStyle = ink.deer;
        paint.fill(deerBody);
        paint.strokeStyle = ink.deer;
        paint.lineWidth = 1.1;
        paint.stroke(deerLegs);
        paint.restore();
      }

      paint.fillStyle = ink.deer;
      paint.beginPath();
      paint.ellipse(-8, -5, 4.5, 5, -0.3, 0, Math.PI * 2);
      paint.fill();
      drawSanta();

      paint.shadowColor = ink.gold;
      paint.shadowBlur = reduced || !viewingLive ? 8 : 9 + 2 * Math.sin(time / 380);
      paint.fillStyle = ink.crimson;
      paint.fill(sleighBody);
      paint.strokeStyle = ink.gold;
      paint.lineWidth = 1.2;
      paint.stroke(sleighBody);
      paint.shadowBlur = 0;
      paint.stroke(runners);
      paint.restore();
    }

    function drawHouse() {
      const position = project(pole);
      if (!visible(position, 22)) return;
      paint.save();
      paint.translate(position.x, position.y);
      paint.lineJoin = 'round';
      if (!hasGlobe()) {
        paint.save();
        paint.scale(houseScale, houseScale);
        paint.lineWidth = 1.1;
        paint.strokeStyle = ink.gold;
        paint.fillStyle = ink.house;
        paint.fill(houseWalls);
        paint.stroke(houseWalls);
        paint.fillStyle = ink.text;
        paint.fill(houseRoof);
        paint.fillStyle = ink.gold;
        paint.fillRect(-5, 1, 3, 3);
        paint.fillRect(3, 1, 3, 3);
        paint.fillStyle = ink.night;
        paint.fillRect(-1.3, 3.6, 2.6, 4.4);
        paint.restore();
      }
      const offset = hasGlobe() ? 12 + radius() * 0.074 * houseScale : 23;
      paint.textAlign = 'center';
      paint.textBaseline = 'middle';
      paint.font = `600 13px ${serif}`;
      paint.strokeStyle = ink.night;
      paint.lineWidth = 3;
      paint.strokeText(pole.name, 0, -offset);
      paint.fillStyle = ink.gold;
      paint.fillText(pole.name, 0, -offset);
      paint.restore();
    }

    function drawArrival(time) {
      if (!pulse) return;
      const age = (time - pulse.time) / 1700;
      if (age >= 1) { pulse = null; return; }
      const p = project(flight.byId.get(pulse.id));
      if (p.hidden) return;
      paint.beginPath();
      paint.arc(p.x, p.y, 6 + age * 28, 0, 2 * Math.PI);
      paint.globalAlpha = 1 - age;
      paint.strokeStyle = ink.gold;
      paint.lineWidth = 2;
      paint.stroke();
      paint.globalAlpha = 1;
    }

    function render(time, dt) {
      if (!view.width || !view.height) return;
      const { point, index } = flightAt(minute);
      const round = hasGlobe();
      if (following) {
        const weight = snapCamera || reduced || !viewingLive ? 1 : Math.min(1, 0.08 + dt * 4);
        const offset = Math.min(view.height * 0.1, 68) / scale();
        const targetLat = clamp(round ? point.lat * 0.82 : point.lat - offset, -85, 85);
        const targetLon = round ? point.lon - 8 : point.lon;
        view.lon = wrap(view.lon + wrap(targetLon - view.lon) * weight);
        view.lat += (targetLat - view.lat) * weight;
        snapCamera = false;
      }
      paint.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
      const sun = sunAt(cycleStart + minute * minuteMs);
      if (round) axes = globeAxes(view.lat, view.lon);
      const budget = markerBudget(index);
      const moving = viewingLive && !reduced;
      const lift = moving ? Math.sin(time * 0.0031) * Math.min(3.5, budget * 0.065) : 0;
      const animationStep = moving && budget >= detailedMarkerMin ? Math.floor(time / 80) : -1;
      if (round) drawGlobe(sun, point, index, budget, lift, animationStep);
      else {
        drawBase();
        drawNight(sun);
      }
      paint.setLineDash([3, 5]);
      drawTrack(flight.track, ink.gold, 1, 0.43);
      paint.setLineDash([]);
      drawLabels(sun, index);
      drawSnow(time);
      drawHouse();
      drawBeacon(point, time, budget, lift);
      drawArrival(time);
    }

    function pan(dx, dy) {
      if (!view.width || !view.height) return;
      if (view.poleFrame) {
        view.offsetY = globeCenterY() - view.height / 2;
        view.poleFrame = false;
      }
      setFollowing(false);
      const unit = hasGlobe() ? radius() * radians : scale();
      view.lon = wrap(view.lon - dx / unit);
      view.lat = clamp(view.lat + dy / unit, -82, 82);
      needsPaint = true;
    }

    ctx.on(canvas, 'pointerdown', event => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, moved: false };
    });
    ctx.on(canvas, 'pointermove', event => {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      pan(dx, dy);
      drag = { x: event.clientX, y: event.clientY, moved: true };
    });
    ctx.on(canvas, 'pointerup', event => {
      if (drag && !drag.moved && (!hasGlobe() || axes)) {
        const bounds = canvas.getBoundingClientRect();
        let closest = Infinity;
        let index = -1;
        placesToSelect.forEach(stop => {
          const pos = project(stop);
          if (pos.hidden) return;
          const distance = Math.hypot(event.clientX - bounds.left - pos.x, event.clientY - bounds.top - pos.y);
          const hit = stop.id === pole.id && hasGlobe() ? Math.max(20, radius() * 0.055) : 13;
          if (distance < hit && distance < closest) { closest = distance; index = stop.id; }
        });
        if (index >= 0) chooseCity(index);
      }
      drag = null;
    });
    ctx.on(canvas, 'lostpointercapture', () => { drag = null; });
    ctx.on(canvas, 'wheel', event => {
      event.preventDefault();
      const bounds = canvas.getBoundingClientRect();
      if (event.deltaY) {
        setFollowing(false);
        zoomAt(-event.deltaY, event.clientX - bounds.left, event.clientY - bounds.top);
      }
    }, { passive: false });
    ctx.on(canvas, 'keydown', event => {
      const moves = { ArrowUp: [0, 36], ArrowDown: [0, -36], ArrowLeft: [36, 0], ArrowRight: [-36, 0] };
      if (moves[event.key]) pan(...moves[event.key]);
      else if (['+', '=', '-'].includes(event.key)) zoomAt(event.key === '-' ? -1 : 1, view.width / 2, view.height / 2);
      else return;
      event.preventDefault();
    });
    for (const button of root.querySelectorAll('[data-zoom]')) {
      ctx.on(button, 'click', () => zoomAt(Number(button.dataset.zoom), view.width / 2, view.height / 2));
    }
    ctx.on(follow, 'click', () => setFollowing(!following));
    ctx.on(goLive, 'click', () => {
      showLive(true);
      syncClock();
      snapCamera = following;
      updateReadouts();
      needsPaint = true;
    });
    ctx.on(slider, 'input', () => {
      const requested = Number(slider.value);
      syncClock();
      showLive(requested >= Math.floor(liveMinute));
      minute = viewingLive ? liveMinute : clamp(requested, 0, liveMinute);
      pulse = null;
      snapCamera = following;
      updateReadouts();
      needsPaint = true;
    });
    ctx.on(select, 'change', () => {
      const index = select.value === '' ? -1 : Number(select.value);
      if (index === pole.id) {
        setFollowing(false);
        if (hasGlobe()) {
          view.zoom = Math.max(1.45, view.zoom);
          view.lon = 0;
          view.lat = 58;
          view.poleFrame = true;
        } else view.lat = 82;
      }
      chooseCity(index);
    });
    ctx.on(watch, 'click', () => {
      pinned = pinned === selected ? -1 : selected;
      pinnedAt = Date.now();
      chooseCity(selected);
    });
    ctx.state.watch('world.weather', now => { weather = now; needsPaint = true; });
    if (globe) {
      ctx.on(globe.surface, 'webglcontextlost', event => {
        event.preventDefault();
        globe.lost = true;
        globe.last = null;
        needsPaint = true;
      });
      ctx.on(globe.surface, 'webglcontextrestored', () => {
        globe.lost = false;
        resizeGlobe();
        snapCamera = following;
        needsPaint = true;
      });
    }
    ctx.onResize(({ width, height }) => {
      view.width = width;
      view.height = height;
      view.ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * view.ratio));
      canvas.height = Math.max(1, Math.round(height * view.ratio));
      resizeGlobe();
      snapCamera = following;
      needsPaint = true;
    });
    syncClock();
    updateReadouts();
    ctx.frame((dt, time) => {
      const now = Date.now();
      const restarted = syncClock(now);
      const watched = flight.byId.get(pinned);
      if (watched) {
        const arrival = cycleStart + watched.minute * minuteMs;
        if (lastNotificationCheck < arrival && pinnedAt <= arrival && now >= arrival && !seen.has(pinned)) {
          seen.add(pinned);
          if (!reduced && viewingLive) pulse = { id: pinned, time };
          ctx.events.emit('desk:notify', { title: `Arrival · ${watched.name}`, body: 'The flight has reached your watched stop.' });
        }
      }
      lastNotificationCheck = now;
      if (viewingLive || restarted || needsPaint || pulse || (weather !== 'clear' && !reduced)) {
        render(time, dt);
        needsPaint = false;
      }
      updateReadouts();
    });
  }

  NOEL.registerApp({
    id: 'santa-tracker',
    mount(root, ctx) {
      const assets = new EventTarget();
      ctx.on(assets, 'ready', event => {
        try {
          if (event.detail.error) throw event.detail.error;
          mountAtlas(root, ctx, event.detail.data);
        } catch (error) {
          root.innerHTML = '<p class="atlas-error" role="alert">The flight atlas could not open. Reopen Santa Tracker to try again.</p>';
          console.error(error);
        }
      });
      const ready = detail => assets.dispatchEvent(new CustomEvent('ready', { detail }));
      loadAtlas().then(data => ready({ data }), error => ready({ error }));
    }
  });
})();
