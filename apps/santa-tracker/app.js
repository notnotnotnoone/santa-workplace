/* Santa Tracker: the Practice Flight, the delivery half of the shared world.
 * The class votes for any city (a live "Top picks" board ranks them); Santa races there over the same Earth as
 * Wishlist Globe, dives into the real city, a bundle bursts into hundreds of mini presents, the city's wish
 * lights turn gold, and five wishes get stamped "Approved". Logic: flight-logic.js. Sleigh + drop: overlay.js.
 * The Earth itself (globe, cities, streets, houses) comes from core/world (window.NoelWorld). */
(() => {
  const APP_ID = 'santa-tracker';
  const assetBase = new URL('.', document.currentScript.src);
  const scripts = new Map();
  const INK = ['night', 'gold', 'text', 'crimson', 'deer', 'house', 'coat', 'coat-shadow', 'skin', 'fur', 'leather', 'timber',
    'roof', 'stone', 'ice', 'snow', 'pine', 'aurora', 'aurora-high'];
  const FILES = ['models.js', 'flight-logic.js', 'copy.js', 'overlay.js', 'sound.js'];
  const RING = 2 * Math.PI * 26;
  const D2R = Math.PI / 180;
  const VFOV = 30;
  const SPAN_GLOBE = 14e6;
  const SPAN_STREETS = 640;
  const PITCH_KEYS = [[7.3, 0], [6.2, 0], [5.18, 17], [4.18, 25], [3.18, 32], [2.18, 40], [1.4, 49], [0.7, 53]];
  const BOARD_ROWS = 5;
  const STAMP_TIMES = [0, 2.5, 3.0, 3.5, 4.0]; // seconds into the stamps phase

  function loadScript(file) {
    if (!scripts.has(file)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(file, assetBase).href;
        script.onload = () => { script.remove(); resolve(); };
        script.onerror = () => { script.remove(); reject(new Error(`Missing ${file}`)); };
        document.head.append(script);
      }).catch(error => { scripts.delete(file); throw error; });
      scripts.set(file, pending);
    }
    return scripts.get(file);
  }

  const devcrowd = /[?&]devcrowd=1(&|$)/.test(window.location.search);
  const loadOwn = () => FILES.concat(devcrowd ? ['crowd.js'] : []).reduce((chain, file) => chain.then(() => loadScript(file)), Promise.resolve());
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const clamp01 = x => Math.min(1, Math.max(0, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpLog = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
  const formatInt = n => Math.round(n).toLocaleString('en-US');
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  const WISH_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l1.7 4.3 4.6.3-3.6 2.9 1.2 4.5L8 11l-3.9 2.5 1.2-4.5L1.7 6.1l4.6-.3z"/></svg>';

  function overlayMarkup(copy) {
    return `
      <canvas class="flight-world" role="img" aria-label="Santa's practice flight over the night-time Earth"></canvas>
      <div class="flight-fade" aria-hidden="true"></div>
      <div class="flight-overlay">
        <header class="flight-banner">
          <p class="flight-kicker">${copy.kicker}</p>
          <p class="flight-countdown" data-countdown></p>
        </header>
        <div class="flight-counter" aria-live="off">
          <p class="flight-counter-value" data-presents>0</p>
          <p class="flight-counter-label">${copy.delivered}</p>
        </div>
        <aside class="flight-board" data-board hidden aria-live="polite">
          <div class="flight-board-head">
            <svg class="flight-ring" viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r="26" class="flight-ring-track"></circle>
              <circle cx="30" cy="30" r="26" class="flight-ring-fill" data-ring></circle>
              <text x="30" y="31" data-seconds>15</text>
            </svg>
            <div>
              <h2 class="flight-question">${copy.vote}</h2>
              <p class="flight-hint" data-hint></p>
            </div>
          </div>
          <p class="flight-board-title">${copy.topPicks}</p>
          <ol class="flight-rows" data-rows></ol>
          <p class="flight-board-empty" data-empty></p>
        </aside>
        <section class="flight-status" data-status hidden>
          <p class="flight-status-main" data-status-main></p>
          <p class="flight-status-sub" data-status-sub></p>
        </section>
        <section class="flight-stamps" data-stamps aria-live="polite"></section>
      </div>`;
  }

  function mountFlight(root, ctx, WORLD) {
    const L = santaTrackerLogic;
    const copy = santaTrackerCopy;
    const geo = WORLD.geo, places = WORLD.places;
    const reduced = Boolean(ctx.env.reducedMotion);
    const ink = Object.fromEntries(INK.map(name => [name, ctx.token(`--atlas-${name}`)]));
    places.init();
    root.innerHTML = overlayMarkup(copy);
    const $ = selector => root.querySelector(selector);
    const ui = {
      canvas: $('canvas'), fade: $('.flight-fade'), countdown: $('[data-countdown]'), presents: $('[data-presents]'),
      board: $('[data-board]'), ring: $('[data-ring]'), seconds: $('[data-seconds]'), hint: $('[data-hint]'),
      rows: $('[data-rows]'), empty: $('[data-empty]'), stamps: $('[data-stamps]'),
      status: $('[data-status]'), statusMain: $('[data-status-main]'), statusSub: $('[data-status-sub]')
    };
    ui.ring.style.strokeDasharray = RING;

    /* ------------------------------------------------------------ the shared Earth */

    const colors = Object.assign({}, WORLD.palette);
    const renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setClearColor(new THREE.Color(colors.nightDeep), 1);
    renderer.autoClear = false;
    // Don't stall a frame reading each new shader's log (the first dive used to hitch for seconds compiling).
    renderer.debug.checkShaderErrors = false;
    const camera = new THREE.PerspectiveCamera(VFOV, 1, 1, 1e8);
    const earth = WORLD.Earth({ colors });
    const town = WORLD.Town ? WORLD.Town({ colors, scene: earth.scene, landUniforms: earth.landUniforms, reducedMotion: reduced }) : null;
    const overlay = createSantaTrackerOverlay({ scene: earth.scene, geo, ink, reducedMotion: reduced });
    const sound = createSantaTrackerSound(ctx.audio);
    ctx.cleanup(() => sound.dispose());

    let alive = true;
    let landShown = geo.land.ready ? 1 : 0, landFade = landShown;
    if (geo.land.ready) earth.setLand(geo.land);
    else {
      const job = geo.land.buildAsync(preview => { if (alive) { earth.setLand(preview); landShown = 1; } });
      job.promise.then(land => { if (alive) { earth.setLand(land); landShown = 1; } }, () => {});
    }
    ctx.cleanup(() => {
      alive = false;
      overlay.dispose();
      if (town) town.dispose();
      earth.dispose();
      places.trim();
      renderer.dispose();
      renderer.forceContextLoss();
    });

    /* ------------------------------------------------------------ camera (same model as Wishlist Globe) */

    let W = 1, H = 1, dprCap = Math.min(window.devicePixelRatio || 1, 1.75), dpr = dprCap;
    let viewShift = 0; // projection shift (px) so the globe sits left of the Top picks board
    const cam = { lat: 54, lon: 0, span: reduced ? SPAN_GLOBE : SPAN_GLOBE * 1.35, heading: 0, pitch: null };
    const view = {
      lat: 0, lon: 0, span: 1, pitch: 0, w: 1, h: 1, dpr: 1, mpp: 1, landReady: 0, landFine: 0, reducedMotion: reduced,
      cam: new THREE.Vector3(), target: new THREE.Vector3(), dist: 1, alt: 1, stage: 0, t: 0,
      rays: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    };
    const NDC_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const cornerTmp = new THREE.Vector3();
    const T = { x: 0, y: 0, z: 0 };

    function pitchFor(span) {
      const l = Math.log(span) / Math.LN10;
      if (l >= PITCH_KEYS[0][0]) return PITCH_KEYS[0][1];
      for (let i = 0; i < PITCH_KEYS.length - 1; i++) {
        const a = PITCH_KEYS[i], b = PITCH_KEYS[i + 1];
        if (l <= a[0] && l >= b[0]) return a[1] + (b[1] - a[1]) * (a[0] - l) / (a[0] - b[0]);
      }
      return PITCH_KEYS[PITCH_KEYS.length - 1][1];
    }

    function applyCamera() {
      const span = cam.span, aspect = W / H;
      const pitch = (cam.pitch === null ? pitchFor(span) : cam.pitch) * D2R;
      const tanV = Math.tan(VFOV * D2R / 2), tanMin = aspect >= 1 ? tanV : tanV * aspect;
      const d = span / (2 * tanMin);
      geo.ecef(cam.lat, cam.lon, T);
      const f = geo.enu(cam.lat, cam.lon), sp = Math.sin(pitch), cp = Math.cos(pitch);
      const ch = Math.cos(cam.heading), sh = Math.sin(cam.heading);
      const fn = { x: f.n.x * ch - f.e.x * sh, y: f.n.y * ch - f.e.y * sh, z: f.n.z * ch - f.e.z * sh };
      const cx = T.x + d * (f.u.x * cp - fn.x * sp), cy = T.y + d * (f.u.y * cp - fn.y * sp), cz = T.z + d * (f.u.z * cp - fn.z * sp);
      camera.position.set(cx, cy, cz);
      camera.up.set(fn.x * cp + f.u.x * sp, fn.y * cp + f.u.y * sp, fn.z * cp + f.u.z * sp);
      camera.lookAt(T.x, T.y, T.z);
      const r = Math.sqrt(cx * cx + cy * cy + cz * cz), alt = Math.max(0.5, r - geo.R);
      const horizon = Math.sqrt(alt * (2 * geo.R + alt));
      camera.near = Math.max(0.25, Math.min(alt * 0.3, d * 0.4));
      camera.far = horizon * 1.35 + (span > 30e3 ? geo.R * 1.15 : 0) + d;
      camera.aspect = aspect;
      camera.fov = VFOV;
      if (Math.abs(viewShift) > 0.5) camera.setViewOffset(W, H, viewShift, 0, W, H);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      for (let i = 0; i < 4; i++) {
        cornerTmp.set(NDC_CORNERS[i][0], NDC_CORNERS[i][1], 0.5).unproject(camera);
        view.rays[i].copy(cornerTmp).sub(camera.position).normalize();
      }
      view.lat = cam.lat; view.lon = cam.lon; view.span = span; view.pitch = pitch;
      view.w = W; view.h = H; view.dpr = dpr; view.mpp = span / Math.min(W, H);
      view.cam.set(cx, cy, cz); view.target.set(T.x, T.y, T.z); view.dist = d; view.alt = alt;
      view.landReady = landFade; view.landFine = geo.land.ready ? 1 : 0;
      view.stage = span > 2e6 ? 0 : span > 150e3 ? 1 : span > 15e3 ? 2 : span > 60 ? 3 : 4;
    }

    /* Ease the camera toward a framing (used outside the scripted flight and dive). */
    function easeCamera(target, dt, rate) {
      const k = reduced ? 1 : 1 - Math.exp(-dt * rate);
      cam.lat += (target.lat - cam.lat) * k;
      cam.lon = geo.wrapLon(cam.lon + geo.wrapLon(target.lon - cam.lon) * k);
      cam.span = Math.exp(Math.log(cam.span) + (Math.log(target.span) - Math.log(cam.span)) * k);
      cam.heading += angleDiff(cam.heading, target.heading || 0) * k;
      const pNow = cam.pitch === null ? pitchFor(cam.span) : cam.pitch;
      const pTo = target.pitch === null || target.pitch === undefined ? pitchFor(cam.span) : target.pitch;
      const p = pNow + (pTo - pNow) * k;
      cam.pitch = Math.abs(p - pitchFor(cam.span)) < 0.05 && (target.pitch === null || target.pitch === undefined) ? null : p;
    }

    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function groundAt(clientX, clientY) {
      const rect = ui.canvas.getBoundingClientRect();
      if (!rect.width) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const o = ray.ray.origin, dv = ray.ray.direction;
      const b = o.x * dv.x + o.y * dv.y + o.z * dv.z;
      const c = o.x * o.x + o.y * o.y + o.z * o.z - geo.R * geo.R;
      const disc = b * b - c;
      if (disc < 0) return null;
      const t = -b - Math.sqrt(disc);
      return t < 0 ? null : geo.latLonOf(o.x + dv.x * t, o.y + dv.y * t, o.z + dv.z * t);
    }

    function bearing(a, b) {
      const p1 = a.lat * D2R, p2 = b.lat * D2R, dl = geo.wrapLon(b.lon - a.lon) * D2R;
      return Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
    }

    /* A point along the great circle from a to b (t 0..1). */
    const ga = new THREE.Vector3(), gb = new THREE.Vector3(), gp = new THREE.Vector3();
    function alongRoute(a, b, t) {
      overlay.ecef(a.lat, a.lon, 0, ga).normalize();
      overlay.ecef(b.lat, b.lon, 0, gb).normalize();
      const w = Math.acos(Math.min(1, Math.max(-1, ga.dot(gb))));
      if (w < 1e-6) return { lat: a.lat, lon: a.lon };
      gp.copy(ga).multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(gb, Math.sin(t * w)).divideScalar(Math.sin(w));
      return geo.latLonOf(gp.x * geo.R, gp.y * geo.R, gp.z * geo.R);
    }

    /* ------------------------------------------------------------ wishes and delivered cities */

    const cities = places.cities();
    const cityById = new Map(cities.map(c => [c.id, c]));
    const pretend = places.pretendWishesAll();
    let live = [];
    let liveCounts = {};
    function readLive(list) {
      live = (Array.isArray(list) ? list : []).map(w => {
        const c = places.cityFor(w.city, w.lat, w.lon, 400);
        return c ? Object.assign({}, w, { city: c.id, cityName: c.name }) : w;
      }).filter(w => cityById.has(w.city));
      liveCounts = {};
      live.forEach(w => { liveCounts[w.city] = (liveCounts[w.city] || 0) + 1; });
    }
    readLive(ctx.state.get('wishes.live'));
    ctx.state.watch('wishes.live', readLive);

    const granted = new Set((ctx.state.get('tracker.delivered') || []).map(d => d.city));
    earth.setGranted(granted);
    ctx.state.watch('tracker.delivered', list => {
      granted.clear();
      (list || []).forEach(d => granted.add(d.city));
      earth.setGranted(granted);
    });

    function deliver(city, round) {
      const prev = ctx.state.get('tracker.delivered') || [];
      if (prev.some(d => d.city === city.id)) return;
      ctx.state.set('tracker.delivered', [...prev, { city: city.id, lat: city.lat, lon: city.lon, at: Date.now(), round }]);
    }

    const wishesNear = city => {
      const own = live.filter(w => w.city === city.id);
      return own.length ? own.concat(places.pretendWishes(city.id)) : places.pretendWishes(city.id);
    };

    /* ------------------------------------------------------------ state */

    const state = {
      director: null, tally: null, current: L.NORTH_POLE, destination: null,
      presenterPick: null, presents: 0, shownPresents: 0, phones: 0, boostTaps: [], lastSeconds: -1,
      flightKm: 0, route: null, heading: 0, burstDone: false, lastDrop: 0, trail: [], quality: 2,
      cities, cityById, overlay, ui, copy, ctx
    };
    const countdownText = () => copy.banner(L.countdown(new Date()));
    ui.countdown.textContent = countdownText();
    ctx.interval(() => { ui.countdown.textContent = countdownText(); }, 60000);

    function emitHint(phase, payload) {
      ctx.events.emit('stage:mode-hint', { appId: APP_ID, phase, payload });
    }

    function showStatus(main, sub) {
      ui.status.hidden = !main;
      ui.statusMain.textContent = main || '';
      ui.statusSub.textContent = sub || '';
    }

    /* ------------------------------------------------------------ Top picks board */

    const rowEls = new Map(); // city id -> { el, bar, count, share }

    function boardRows() {
      const rows = state.tally.leaders(BOARD_ROWS).filter(r => r.score > 0);
      const pick = state.presenterPick;
      if (pick && !rows.some(r => r.id === pick)) {
        if (rows.length >= BOARD_ROWS) rows.pop();
        rows.push({ id: pick, votes: 0, score: 0 });
      }
      return rows;
    }

    function renderBoard(dt) {
      const rows = boardRows();
      const best = Math.max(1, ...rows.map(r => r.score));
      const keep = new Set(rows.map(r => r.id));
      rowEls.forEach((row, id) => {
        if (keep.has(id) || row.leaving) return;
        row.leaving = true;
        row.el.classList.add('is-leaving');
        ctx.timeout(() => { row.el.remove(); if (rowEls.get(id) === row) rowEls.delete(id); }, 320);
      });
      rows.forEach((r, i) => {
        let row = rowEls.get(r.id);
        if (row && row.leaving) { row.el.remove(); rowEls.delete(r.id); row = null; }
        if (!row) {
          const city = cityById.get(r.id);
          const el = document.createElement('li');
          el.className = 'flight-row';
          el.innerHTML = `<span class="flight-row-name">${escapeHtml(city.name)}</span>`
            + `<span class="flight-row-wish" title="${escapeHtml(copy.headStart)}">${WISH_ICON}</span>`
            + '<span class="flight-row-count"></span><span class="flight-row-bar"><span></span></span>';
          ui.rows.append(el);
          row = { el, bar: el.querySelector('.flight-row-bar span'), count: el.querySelector('.flight-row-count'), share: 0 };
          rowEls.set(r.id, row);
        }
        row.el.style.setProperty('--i', i);
        row.el.classList.toggle('is-leader', i === 0 && r.score > 0);
        row.el.classList.toggle('is-picked', r.id === state.presenterPick);
        row.el.classList.toggle('has-wishes', (liveCounts[r.id] || 0) > 0);
        row.share += (r.score / best - row.share) * (1 - Math.exp(-dt * 8));
        row.bar.style.transform = `scaleX(${row.share.toFixed(4)})`;
        const label = r.votes ? String(r.votes) : '';
        if (row.count.textContent !== label) row.count.textContent = label;
      });
      ui.empty.hidden = rows.length > 0;
      overlay.setBeacons(rows.slice(0, 3).map(r => cityById.get(r.id)));
    }

    function clearBoard() {
      ui.rows.replaceChildren();
      rowEls.clear();
      overlay.setBeacons([]);
    }

    /* ------------------------------------------------------------ Approved stamps */

    let stampCards = [];

    function buildStamps(city) {
      const five = L.bestFive(city.id, cities, live, pretend);
      ui.stamps.replaceChildren();
      stampCards = five.map((w, i) => {
        const el = document.createElement('article');
        el.className = 'flight-wish';
        el.style.setProperty('--i', i);
        const name = w.pretend ? copy.kidIn(w.cityName || (cityById.get(w.city) || {}).name || city.name) : w.username;
        const initial = escapeHtml(String(name || '?').trim().charAt(0).toUpperCase());
        const avatar = w.avatar && /^data:image\//.test(w.avatar)
          ? `<img class="flight-wish-avatar" src="${escapeHtml(w.avatar)}" alt="">`
          : `<span class="flight-wish-avatar" aria-hidden="true">${initial}</span>`;
        el.innerHTML = `${avatar}<p class="flight-wish-name">${escapeHtml(name)}</p>`
          + `<p class="flight-wish-text">${escapeHtml(w.text)}</p>`
          + `<p class="flight-approved">${copy.approved}</p>`;
        ui.stamps.append(el);
        return { el, at: STAMP_TIMES[i], shown: false, stamped: false };
      });
    }

    function updateStamps(seconds) {
      stampCards.forEach((card, i) => {
        if (!card.shown && seconds >= card.at) { card.shown = true; card.el.classList.add('is-in'); }
        const stampAt = card.at + (i === 0 ? 0.7 : 0.18);
        if (!card.stamped && seconds >= stampAt) { card.stamped = true; card.el.classList.add('is-stamped'); sound.thunk(i === 0); }
      });
    }

    function clearStamps() {
      const old = stampCards;
      stampCards = [];
      old.forEach(card => card.el.classList.add('is-out'));
      ctx.timeout(() => old.forEach(card => card.el.remove()), 700);
    }

    /* ------------------------------------------------------------ phases */

    function voteCityIds() {
      return cities.filter(c => c.id !== state.current.id).map(c => c.id);
    }

    function enterPhase(phase, round) {
      root.dataset.phase = phase;
      const s = state;
      if (phase === 'intro') {
        showStatus(copy.intro, copy.introSub);
        emitHint('intro', { round });
      } else if (phase === 'vote') {
        overlay.endDrop();
        clearStamps();
        if (s.destination) { s.current = s.destination; s.destination = null; }
        const ids = voteCityIds();
        s.tally = L.createOpenTally(ids, liveCounts);
        s.presenterPick = null;
        s.lastSeconds = -1;
        s.trail.length = 0;
        overlay.trail.visible = false;
        overlay.sleighState.visible = true;
        clearBoard();
        ui.board.hidden = false;
        showStatus('', '');
        emitHint('vote', { round, cities: ids.map(id => ({ id, name: cityById.get(id).name, wishes: liveCounts[id] || 0 })) });
      } else if (phase === 'lock') {
        const winnerId = s.tally.winner(Math.random, s.presenterPick);
        s.destination = cityById.get(winnerId);
        ui.board.hidden = true;
        overlay.setBeacons([s.destination]);
        s.flightKm = L.distanceKm(s.current, s.destination);
        s.director.setFlightSeconds(L.flightSecondsFor(s.flightKm));
        showStatus(copy.locked(s.destination.name), '');
        sound.chime();
        emitHint('lock', { round, to: { id: s.destination.id, name: s.destination.name } });
      } else if (phase === 'fly') {
        clearBoard();
        s.route = { from: { lat: s.current.lat, lon: s.current.lon }, to: s.destination, startSpan: cam.span, startHeading: cam.heading };
        s.trail.length = 0;
        s.warmed = false;
        overlay.trail.visible = true;
        sound.whoosh();
        showStatus(copy.flying(s.destination.name), copy.togo(Math.round(s.flightKm)));
        emitHint('fly', { round, to: { id: s.destination.id, name: s.destination.name } });
      } else if (phase === 'drop') {
        s.burstDone = false;
        s.popped = false;
        s.dropFrom = { span: cam.span, heading: cam.heading, pitch: cam.pitch === null ? pitchFor(cam.span) : cam.pitch };
        overlay.beginDrop(s.destination, wishesNear(s.destination), s.quality);
        showStatus(copy.arrived(s.destination.name), copy.arrivedSub);
        emitHint('drop', { round });
      } else if (phase === 'stamps') {
        finishDrop(); // the presenter may have skipped the drop: the city is still delivered
        showStatus('', '');
        buildStamps(s.destination);
        emitHint('stamps', { round });
      }
      for (const hook of phaseHooks) hook(phase, round);
    }
    const phaseHooks = [];

    /* The bundle bursts: presents counter, sparkle, sound, and the city is delivered (once per drop). */
    function finishDrop() {
      if (state.burstDone || !state.destination) return;
      state.burstDone = true;
      state.presents += 180000 + Math.round(Math.random() * 120000);
      sound.burst();
      const at = overlay.ecef(state.destination.lat, state.destination.lon, 60);
      for (let i = 0; i < (state.quality ? 90 : 40); i++) overlay.sparkle.emit(at, 70, 1.4);
      deliver(state.destination, state.director.round);
    }

    /* ------------------------------------------------------------ input */

    ctx.on(ui.canvas, 'click', event => {
      if (!state.director || state.director.phase !== 'vote') return;
      const at = groundAt(event.clientX, event.clientY);
      if (!at) return;
      const city = places.cityFor(null, at.lat, at.lon, 400);
      if (!city || city.id === state.current.id) return;
      state.presenterPick = city.id;
    });
    ctx.on(window, 'keydown', event => {
      const t = event.target;
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (t && t.tagName === 'BUTTON' && event.key === 'Enter') return; // Enter presses the focused button instead
      if (t && t !== document.body && t !== document.documentElement && !root.contains(t)) return; // typing in another App
      if (event.key === 'Enter') state.director.closeVote();
      else if (event.key === 'n' || event.key === 'N') state.director.skip();
    });
    ctx.events.on('stage:status', ({ active, connectedCount } = {}) => { state.phones = active ? connectedCount || 0 : 0; });
    ctx.events.on('stage:tracker-vote', ({ kind, choice, userId } = {}) => {
      if (kind === 'boost') { if (state.director.phase === 'fly') { state.boostTaps.push(performance.now()); sound.boost(); } return; }
      if (state.director.phase === 'vote' && state.tally) state.tally.vote(userId, choice);
    });

    /* ------------------------------------------------------------ layout */

    ctx.onResize(({ width, height }) => {
      W = Math.max(1, Math.round(width));
      H = Math.max(1, Math.round(height));
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
    });

    const governor = L.createGovernor({ levels: 3 });
    function setQuality(q) {
      if (q === state.quality) return;
      state.quality = q;
      dpr = Math.min(dprCap, [1, 1.25, 1.75][q]);
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
    }

    /* ------------------------------------------------------------ camera direction per phase */

    const globeFraming = city => ({ lat: Math.max(-50, Math.min(58, city.lat * 0.65)), lon: city.lon, span: SPAN_GLOBE, heading: 0, pitch: null });
    const sleighPos = new THREE.Vector3(), sleighNext = new THREE.Vector3();

    function directFlight(p, dt) {
      const r = state.route, e = easeInOut(p);
      const here = alongRoute(r.from, r.to, e);
      const ahead = alongRoute(r.from, r.to, Math.min(1, e + 0.002));
      const brg = e < 0.998 ? bearing(here, ahead) : state.heading ? -state.heading : 0;
      const km = state.flightKm;
      const cruise = Math.max(1.4e6, Math.min(4.2e6, km * 1000 * 0.38));
      let span;
      if (p < 0.22) span = lerpLog(r.startSpan, cruise, easeInOut(p / 0.22));
      else if (p > 0.72) span = lerpLog(cruise, 260e3, easeInOut((p - 0.72) / 0.28));
      else span = cruise;
      const chase = easeInOut(clamp01(p / 0.22));
      const wantHeading = -brg;
      state.heading = r.startHeading + angleDiff(r.startHeading, wantHeading) * chase;
      if (p > 0.22) state.heading += angleDiff(state.heading, wantHeading) * (1 - Math.exp(-dt * 4));
      cam.lat = here.lat; cam.lon = here.lon; cam.span = span; cam.heading = state.heading;
      cam.pitch = lerp(pitchFor(span), 52, chase);
      applyCamera();
      // The sleigh rides a little above the camera's aim point, high enough never to clip the globe.
      const alt = Math.max(700 + km * 1000 * 0.02 * Math.sin(Math.PI * e), view.dist * 0.03);
      overlay.ecef(here.lat, here.lon, alt, sleighPos);
      overlay.ecef(ahead.lat, ahead.lon, alt, sleighNext);
      const s = overlay.sleighState;
      s.pos.copy(sleighPos);
      s.up.copy(sleighPos).normalize();
      if (sleighNext.distanceToSquared(sleighPos) > 1) s.forward.copy(sleighNext).sub(sleighPos).normalize();
      s.screen = 0.1;
      return e;
    }

    function directDrop(p) {
      const city = state.destination, from = state.dropFrom;
      const dive = clamp01(p / 0.32);
      const k = reduced ? (p < 0.08 ? 0 : 1) : easeInOut(dive);
      cam.lat = city.lat; cam.lon = city.lon;
      cam.span = lerpLog(from.span, SPAN_STREETS, k) * (1 - 0.12 * clamp01((p - 0.32) / 0.68));
      cam.heading = from.heading + (reduced ? 0 : p * 0.55);
      cam.pitch = lerp(from.pitch, 40, k);
      applyCamera();
      // Santa sweeps over the rooftops and away; the bundle drops from under him.
      const s = overlay.sleighState;
      const ch = Math.cos(from.heading), sh = Math.sin(from.heading);
      const f = geo.enu(city.lat, city.lon);
      const ahead = { x: f.n.x * ch - f.e.x * sh, y: f.n.y * ch - f.e.y * sh, z: f.n.z * ch - f.e.z * sh };
      const along = -260 + p * 2600;
      overlay.ecef(city.lat, city.lon, 420, sleighPos);
      sleighPos.x += ahead.x * along; sleighPos.y += ahead.y * along; sleighPos.z += ahead.z * along;
      s.pos.copy(sleighPos);
      s.up.set(f.u.x, f.u.y, f.u.z);
      s.forward.set(ahead.x, ahead.y, ahead.z);
      s.screen = 0.05;
      s.visible = p < 0.6;
    }

    /* Before the dive: build the destination's streets once from a street-level camera and compile every shader
     * off-screen, so the first frames over the city don't stall while the graphics card compiles. */
    function warmUp(city) {
      if (!town || !city || !geo.land.ready) return;
      const saved = Object.assign({}, cam);
      Object.assign(cam, { lat: city.lat, lon: city.lon, span: SPAN_STREETS, heading: cam.heading, pitch: 40 });
      applyCamera();
      try {
        town.update(view, camera, time, 0);
        overlay.warm(() => {
          [earth.scene, overlay.fxScene].forEach(sc => {
            if (renderer.compileAsync) renderer.compileAsync(sc, camera).catch(() => {});
            else renderer.compile(sc, camera);
          });
        });
      } finally {
        Object.assign(cam, saved);
        applyCamera();
      }
    }

    /* ------------------------------------------------------------ loop */

    state.director = L.createDirector({ onPhase: enterPhase });
    state.enterPhase = enterPhase;
    state.phaseHooks = phaseHooks;
    if (devcrowd && typeof mountSantaTrackerCrowd === 'function') {
      mountSantaTrackerCrowd(root, ctx, state);
    }
    root.__st = {
      phase: () => state.director.phase,
      view: () => ({ lat: cam.lat, lon: cam.lon, span: cam.span, landReady: landFade }),
      vote: (userId, cityId) => state.tally && state.tally.vote(userId, cityId),
      pick: cityId => { if (cityById.has(cityId)) state.presenterPick = cityId; },
      seek: seconds => state.director.update(seconds),
      freeze: on => { state.frozen = Boolean(on); }, // hold the current moment (screenshot and timing scripts) // jump ahead inside the current phase (screenshot script)
      debug: () => ({ overlay, camera, view, cam, renderer, earth, town })
    };
    ctx.cleanup(() => { delete root.__st; });

    let time = 0;
    const trailPos = overlay.trailGeometry.attributes.position;
    ctx.frame(dt => {
      dt = Math.min(dt, 0.1);
      time += dt;
      setQuality(governor.sample(dt));
      if (landShown && landFade < 1) landFade = Math.min(1, landFade + dt / (reduced ? 0.01 : 1.4));

      const now = performance.now();
      while (state.boostTaps.length && now - state.boostTaps[0] > 1000) state.boostTaps.shift();
      const boost = L.boostMultiplier(state.boostTaps.length);
      state.boost = boost;
      if (!state.frozen) state.director.update(dt, boost);
      const { phase, progress } = state.director;
      let fade = 0;
      const shiftTo = !ui.board.hidden && W > 700 ? Math.min(W * 0.17, 300) : 0;
      viewShift += (shiftTo - viewShift) * (reduced ? 1 : 1 - Math.exp(-dt * 3));

      if (phase === 'intro' || phase === 'vote' || phase === 'lock') {
        let target = globeFraming(state.current);
        if (phase === 'vote' && state.tally) {
          // The globe leans toward the leading city as votes come in, so the race shows on the Earth too.
          const lead = state.tally.leaders(1)[0];
          const leader = lead && lead.score > 0 ? cityById.get(lead.id) : state.presenterPick && cityById.get(state.presenterPick);
          if (leader) target = globeFraming(alongRoute(state.current, leader, 0.55));
        }
        if (phase === 'lock' && state.destination) {
          const mid = alongRoute(state.current, state.destination, 0.5);
          target = { lat: mid.lat, lon: mid.lon, span: Math.max(4e6, Math.min(16e6, state.flightKm * 1000 * 1.8)), heading: 0, pitch: null };
        }
        if (reduced && phase === 'vote' && cam.span < 1e6) {
          // Reduced motion: cut back to the globe under a fade instead of pulling out.
          fade = 1 - clamp01(progress / 0.06);
          if (progress > 0.02) easeCamera(target, dt, 99);
        } else easeCamera(target, dt, phase === 'vote' && cam.span < 3e6 ? 1.1 : 2.2);
        applyCamera();
        // Santa waits at the current stop.
        overlay.ecef(state.current.lat, state.current.lon, view.dist * 0.03, sleighPos);
        const s = overlay.sleighState;
        s.pos.copy(sleighPos);
        s.up.copy(sleighPos).normalize();
        s.forward.set(0, 0, 1).cross(s.up);
        if (s.forward.lengthSq() < 1e-6) s.forward.set(1, 0, 0);
        s.forward.normalize();
        s.screen = 0.06;
        s.visible = cam.span > 1e6;
        if (phase === 'vote') updateVoteUi(dt);
      } else if (phase === 'fly') {
        if (!state.warmed && progress > 0.6) { state.warmed = true; warmUp(state.destination); }
        const e = directFlight(progress, dt);
        state.presents += dt * (1800 + 9000 * boost * Math.sin(Math.PI * progress));
        // Presents tumble off the sleigh along the way.
        state.lastDrop += dt * boost;
        if (state.lastDrop > 0.11 && progress < 0.62) { // none in the last stretch: they'd be giant over the streets
          state.lastDrop = 0;
          overlay.dropPresent(sleighPos, overlay.sleighState.forward, view.dist * 0.006);
        }
        state.trail.push(sleighPos.clone());
        if (state.trail.length > 200) state.trail.shift();
        state.trail.forEach((p, i) => trailPos.setXYZ(i, p.x, p.y, p.z));
        trailPos.needsUpdate = true;
        overlay.trailGeometry.setDrawRange(0, state.trail.length);
        const km = Math.max(0, Math.round(state.flightKm * (1 - e) / 10) * 10);
        ui.statusSub.textContent = copy.togo(km);
      } else if (phase === 'drop') {
        overlay.trail.visible = false;
        directDrop(progress);
        if (!state.popped && progress >= 0.32) { state.popped = true; sound.pop(); }
        if (overlay.playDrop(progress)) finishDrop();
        // Reduced motion: fade out, cut to the streets, and hold the fade while the town builds.
        if (reduced) fade = progress < 0.06 ? progress / 0.06 : progress < 0.2 ? 1 : Math.max(0, 1 - (progress - 0.2) / 0.08);
      } else if (phase === 'stamps') {
        cam.heading += reduced ? 0 : dt * 0.07;
        applyCamera();
        overlay.playDrop(1);
        updateStamps(progress * L.TIMINGS.stamps);
      }

      ui.fade.style.opacity = fade ? fade.toFixed(3) : '';
      state.shownPresents += (state.presents - state.shownPresents) * (1 - Math.exp(-dt * 4));
      const shown = formatInt(state.shownPresents);
      if (ui.presents.textContent !== shown) ui.presents.textContent = shown;

      earth.update(view, camera, time, dt);
      if (town) town.update(view, camera, time, dt);
      overlay.update(camera, time, dt, { flying: phase === 'fly', boost, quality: state.quality });
      renderer.clear();
      renderer.render(earth.skyScene, earth.skyCam);
      renderer.clearDepth();
      renderer.render(earth.scene, camera);
      if (overlay.dropActive) { renderer.clearDepth(); renderer.render(overlay.fxScene, camera); }
    });

    function updateVoteUi(dt) {
      const remaining = (1 - state.director.progress) * L.TIMINGS.vote;
      const seconds = Math.ceil(remaining);
      if (seconds !== state.lastSeconds) {
        if (state.lastSeconds !== -1 && seconds <= 5 && seconds > 0) sound.tick(seconds === 1);
        state.lastSeconds = seconds;
        ui.seconds.textContent = String(seconds);
      }
      ui.ring.style.strokeDashoffset = String(RING * state.director.progress);
      const phones = state.phones > 0;
      root.classList.toggle('has-phones', phones);
      ui.hint.textContent = phones ? copy.voteHintPhones : copy.voteHintOffline;
      ui.empty.textContent = phones ? copy.noVotesYet : copy.clickToPick;
      renderBoard(dt);
    }
  }

  NOEL.registerApp({
    id: 'santa-tracker',
    mount(root, ctx) {
      const assets = new EventTarget();
      root.innerHTML = '<p class="flight-error" aria-live="polite"></p>';
      ctx.on(assets, 'ready', event => {
        try {
          if (event.detail.error) throw event.detail.error;
          mountFlight(root, ctx, event.detail.world);
        } catch (error) {
          root.innerHTML = '<p class="flight-error" role="alert">The practice flight could not take off. Reopen Santa Tracker to try again.</p>';
          console.error(error);
        }
      });
      Promise.all([window.NoelWorld.load(), loadOwn()])
        .then(([world]) => assets.dispatchEvent(new CustomEvent('ready', { detail: { world } })),
          error => assets.dispatchEvent(new CustomEvent('ready', { detail: { error } })));
    }
  });
})();
