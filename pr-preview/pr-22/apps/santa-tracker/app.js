(() => {
  const assetBase = new URL('.', document.currentScript.src);
  const epoch = Date.UTC(2026, 11, 24, 10);
  const duration = 1440;
  const minuteMs = 60000;
  const radians = Math.PI / 180;
  const degrees = 1 / radians;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const wrap = lon => ((lon + 180) % 360 + 360) % 360 - 180;
  const scripts = new Map();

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
    return Promise.all([loadScript('atlas-data.js'), loadScript('route-data.js')])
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

  function chartPlate(geometry, ink) {
    const plate = document.createElement('canvas');
    plate.width = 3600;
    plate.height = 1800;
    const paint = plate.getContext('2d');
    paint.fillStyle = ink.ocean;
    paint.fillRect(0, 0, plate.width, plate.height);
    paint.save();
    paint.scale(10, 10);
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
    ['SOUTHERN OCEAN', -58, 160], ['NORTH POLE', 84, 146]
  ];

  function mountAtlas(root, ctx, { geometry, route }) {
    root.innerHTML = `
      <canvas class="atlas-map" tabindex="0" role="img" aria-label="Animated world flight map" aria-describedby="atlas-control-hint"></canvas>
      <div class="atlas-masthead">
        <p class="atlas-date" data-date></p>
        <h1>Santa Tracker</h1>
        <p class="atlas-deck">Live flight atlas</p>
      </div>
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
            <div><p>Atlas time</p><strong data-utc></strong></div>
            <div><p>Local time</p><strong data-local></strong></div>
          </div>
          <div class="atlas-choices">
            <select aria-label="Route city" data-select><option value="">Route cities</option></select>
            <button type="button" data-follow aria-pressed="true">Follow Santa</button>
          </div>
          <div class="atlas-history">
            <button type="button" data-now aria-pressed="true">Go Live</button>
            <input type="range" min="0" max="0" step="1" aria-label="Flight history">
            <span class="atlas-clock-mode" data-mode>Live</span>
          </div>
        </section>
      </div>
      <span class="atlas-sr" id="atlas-control-hint">Drag or use arrows to pan. Scroll or use plus and minus to zoom.</span>`;

    const canvas = root.querySelector('canvas');
    const paint = canvas.getContext('2d', { alpha: false });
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
    const ink = Object.fromEntries(['ocean', 'land', 'border', 'coast', 'graticule', 'night', 'gold', 'text', 'shade', 'crimson']
      .map(name => [name, ctx.token(`--atlas-${name}`)]));
    const serif = ctx.token('--font-display');
    const plate = chartPlate(geometry, ink);
    const cities = route.map(([name, lat, lon, zone, note], id) => {
      const format = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      return { name, lat, lon, note, format, id };
    });
    for (const city of [...cities].sort((a, b) => a.name.localeCompare(b.name))) {
      select.add(new Option(city.name, String(city.id)));
    }
    const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    const seen = new Set();
    const reduced = ctx.env.reducedMotion;
    const view = { width: 0, height: 0, ratio: 1, lon: 151, lat: -6, zoom: 1.32 };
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
    const project = point => ({ x: view.width / 2 + wrap(point.lon - view.lon) * scale(), y: view.height / 2 - (point.lat - view.lat) * scale() });
    const visible = ({ x, y }, pad = 0) => x > -pad && x < view.width + pad && y > -pad && y < view.height + pad;

    function legAt(time) {
      const next = flight.stops.findIndex(stop => stop.minute > time);
      return next < 0 ? flight.stops.length - 1 : Math.max(0, next - 1);
    }

    function flightAt(time) {
      const { stops, legs } = flight;
      const index = legAt(time);
      if (!legs[index]) return { point: stops[index], index };
      const fraction = (time - stops[index].minute) / (stops[index + 1].minute - stops[index].minute);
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
          lastLeg = legIndex;
        }
        local.textContent = stops[legIndex].format.format(date);
        if (rounded !== lastMinute) {
          lastMinute = rounded;
          utc.textContent = `${date.toISOString().slice(11, 16)} UTC`;
          flightDate.textContent = dateFormat.format(date).toUpperCase();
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
      snapCamera = value;
      follow.setAttribute('aria-pressed', String(value));
      needsPaint = true;
    }

    function chooseCity(index) {
      selected = index;
      select.value = index < 0 ? '' : String(index);
      cityPanel.hidden = index < 0;
      if (index >= 0) {
        cityName.textContent = cities[index].name;
        cityNote.textContent = cities[index].note;
        watch.textContent = index === pinned ? 'Unwatch city' : 'Watch city';
      }
      eta.textContent = '';
      updateReadouts();
      needsPaint = true;
    }

    function zoomAt(direction, x, y) {
      const oldScale = scale();
      view.zoom = clamp(view.zoom * (direction > 0 ? 1.18 : 1 / 1.18), 0.85, 4.5);
      if (!following) {
        const delta = 1 / oldScale - 1 / scale();
        view.lon = wrap(view.lon + (x - view.width / 2) * delta);
        view.lat = clamp(view.lat - (y - view.height / 2) * delta, -75, 75);
      }
      snapCamera = following;
      needsPaint = true;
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
        if (!previous || Math.abs(here.x - previous.x) > 180 * scale()) paint.moveTo(here.x, here.y);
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
        paint.fillStyle = darkAt(location, sun) || name.includes('OCEAN') || name === 'NORTH POLE' ? ink.text : ink.shade;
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

    function drawBeacon(point, time) {
      const marker = project(point);
      if (!visible(marker, 24)) return;
      const ahead = flightAt(clamp(minute + 0.6, 0, duration)).point;
      const behind = flightAt(clamp(minute - 0.6, 0, duration)).point;
      if (!reduced) {
        for (let index = 17; index > 0; index--) {
          const older = flightAt(Math.max(0, minute - index * 0.95)).point;
          const newer = flightAt(Math.max(0, minute - (index - 1) * 0.95)).point;
          drawTrack([older, newer], ink.gold, 1.1 + (18 - index) * 0.13, (18 - index) / 24);
        }
      }
      paint.save();
      paint.translate(marker.x, marker.y);
      paint.rotate(Math.atan2(behind.lat - ahead.lat, wrap(ahead.lon - behind.lon)));
      paint.shadowColor = ink.gold;
      paint.shadowBlur = reduced || !viewingLive ? 12 : 13 + 3 * Math.sin(time / 550);
      paint.beginPath();
      paint.moveTo(-11, -5);
      paint.lineTo(2, -5);
      paint.quadraticCurveTo(11, -5, 12, 0);
      paint.quadraticCurveTo(11, 5, 2, 5);
      paint.lineTo(-11, 5);
      paint.quadraticCurveTo(-8, 0, -11, -5);
      paint.closePath();
      paint.fillStyle = ink.crimson;
      paint.fill();
      paint.strokeStyle = ink.gold;
      paint.lineWidth = 1.5;
      paint.stroke();
      paint.shadowBlur = 0;
      paint.beginPath();
      paint.moveTo(-10, -8);
      paint.lineTo(7, -8);
      paint.moveTo(-10, 8);
      paint.lineTo(7, 8);
      paint.stroke();
      paint.restore();
    }

    function drawArrival(time) {
      if (!pulse) return;
      const age = (time - pulse.time) / 1700;
      if (age >= 1) { pulse = null; return; }
      const p = project(flight.byId.get(pulse.id));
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
      if (following) {
        const weight = snapCamera || reduced || !viewingLive ? 1 : Math.min(1, 0.08 + dt * 4);
        const offset = Math.min(view.height * 0.15, 100) / scale();
        const targetLat = clamp(point.lat - offset, -85, 85);
        view.lon = wrap(view.lon + wrap(point.lon - view.lon) * weight);
        view.lat += (targetLat - view.lat) * weight;
        snapCamera = false;
      }
      paint.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
      const sun = sunAt(cycleStart + minute * minuteMs);
      drawBase();
      drawNight(sun);
      paint.setLineDash([3, 5]);
      drawTrack(flight.track, ink.gold, 1, 0.43);
      paint.setLineDash([]);
      drawLabels(sun, index);
      drawSnow(time);
      drawBeacon(point, time);
      drawArrival(time);
    }

    function pan(dx, dy) {
      setFollowing(false);
      view.lon = wrap(view.lon - dx / scale());
      view.lat = clamp(view.lat + dy / scale(), -75, 75);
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
      if (drag && !drag.moved) {
        const bounds = canvas.getBoundingClientRect();
        let closest = 13;
        let index = -1;
        cities.forEach(stop => {
          const pos = project(stop);
          const distance = Math.hypot(event.clientX - bounds.left - pos.x, event.clientY - bounds.top - pos.y);
          if (distance < closest) { closest = distance; index = stop.id; }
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
    ctx.on(select, 'change', () => chooseCity(select.value === '' ? -1 : Number(select.value)));
    ctx.on(watch, 'click', () => {
      pinned = pinned === selected ? -1 : selected;
      pinnedAt = Date.now();
      chooseCity(selected);
    });
    ctx.state.watch('world.weather', now => { weather = now; needsPaint = true; });
    ctx.onResize(({ width, height }) => {
      view.width = width;
      view.height = height;
      view.ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * view.ratio));
      canvas.height = Math.max(1, Math.round(height * view.ratio));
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
