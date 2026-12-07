/* Santa Tracker: the Practice Flight. The class votes where Santa flies next; he races there, scattering
 * presents, and a big bundle drops into the town. Logic: flight-logic.js. 3D: world.js (+ town.js). */
(() => {
  const APP_ID = 'santa-tracker';
  const assetBase = new URL('.', document.currentScript.src);
  const scripts = new Map();
  const INK = ['ocean', 'land', 'border', 'coast', 'night', 'gold', 'text', 'shade', 'crimson', 'deer', 'house', 'coat',
    'coat-shadow', 'skin', 'fur', 'leather', 'timber', 'roof', 'stone', 'ice', 'snow', 'pine', 'aurora', 'aurora-high'];
  const FILES = ['atlas-data.js', 'route-data.js', 'models.js', 'flight-logic.js', 'copy.js', 'town.js', 'world.js'];
  const RING = 2 * Math.PI * 26;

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

  const loadAll = () => FILES.reduce((chain, file) => chain.then(() => loadScript(file)), Promise.resolve());
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const formatInt = n => Math.round(n).toLocaleString('en-US');

  function overlayMarkup(copy) {
    const card = i => `
      <button type="button" class="flight-card" data-card="${i}" hidden>
        <span class="flight-card-key">${i + 1}</span>
        <span class="flight-card-tag">${copy.tags[i]}</span>
        <span class="flight-card-name"></span>
        <span class="flight-card-bar"><span></span></span>
        <span class="flight-card-votes"></span>
      </button>`;
    return `
      <canvas class="flight-world" role="img" aria-label="Santa's practice flight over a night-time globe"></canvas>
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
        <section class="flight-vote" data-vote hidden aria-live="polite">
          <svg class="flight-ring" viewBox="0 0 60 60" aria-hidden="true">
            <circle cx="30" cy="30" r="26" class="flight-ring-track"></circle>
            <circle cx="30" cy="30" r="26" class="flight-ring-fill" data-ring></circle>
            <text x="30" y="31" data-seconds>15</text>
          </svg>
          <div>
            <h2 class="flight-question">${copy.vote}</h2>
            <p class="flight-hint" data-hint></p>
          </div>
        </section>
        <svg class="flight-leaders" aria-hidden="true"><line></line><line></line><line></line></svg>
        <div class="flight-cards">${[0, 1, 2].map(card).join('')}</div>
        <section class="flight-status" data-status hidden>
          <p class="flight-status-main" data-status-main></p>
          <p class="flight-status-sub" data-status-sub></p>
        </section>
      </div>`;
  }

  function mountFlight(root, ctx) {
    const L = santaTrackerLogic;
    const copy = santaTrackerCopy;
    const ink = Object.fromEntries(INK.map(name => [name, ctx.token(`--atlas-${name}`)]));
    root.innerHTML = overlayMarkup(copy);
    const $ = selector => root.querySelector(selector);
    const ui = {
      canvas: $('canvas'), fade: $('.flight-fade'), countdown: $('[data-countdown]'), presents: $('[data-presents]'),
      vote: $('[data-vote]'), ring: $('[data-ring]'), seconds: $('[data-seconds]'), hint: $('[data-hint]'),
      leaders: [...root.querySelectorAll('.flight-leaders line')],
      status: $('[data-status]'), statusMain: $('[data-status-main]'), statusSub: $('[data-status-sub]'),
      cards: [...root.querySelectorAll('[data-card]')].map(el => ({
        el, name: el.querySelector('.flight-card-name'), bar: el.querySelector('.flight-card-bar span'),
        votes: el.querySelector('.flight-card-votes'), x: 0, y: 0, share: 0
      }))
    };
    ui.ring.style.strokeDasharray = RING;

    const cities = L.toCities(santaTrackerRoute);
    const world = createSantaTrackerWorld(ui.canvas, {
      atlas: santaTrackerAtlas, cities, ink, reducedMotion: Boolean(ctx.env.reducedMotion)
    });
    ctx.cleanup(() => world.dispose());

    const state = {
      director: null, tally: null, options: [], current: L.NORTH_POLE, destination: null, visited: new Set(),
      presenterPick: null, presents: 0, shownPresents: 0, phones: 0, boostTaps: [], lastSeconds: -1,
      flightKm: 0, world, ink, ui, copy, ctx
    };
    const countdownText = () => copy.banner(L.countdown(new Date()));
    ui.countdown.textContent = countdownText();
    ctx.interval(() => { ui.countdown.textContent = countdownText(); }, 60000);

    /* ------------------------------------------------------------ phases */

    function emitHint(phase, payload) {
      ctx.events.emit('stage:mode-hint', { appId: APP_ID, phase, payload });
    }

    function showStatus(main, sub) {
      ui.status.hidden = !main;
      ui.statusMain.textContent = main || '';
      ui.statusSub.textContent = sub || '';
    }

    function enterPhase(phase, round) {
      root.dataset.phase = phase;
      if (phase === 'intro') {
        world.idleAt(state.current);
        showStatus('', '');
        emitHint('intro', { round });
      } else if (phase === 'vote') {
        if (world.endDrop) world.endDrop();
        if (state.destination) {
          state.visited.add(state.destination.id);
          state.current = state.destination;
          state.destination = null;
        }
        state.options = L.pickOptions(cities, state.current, state.visited, Math.random);
        state.tally = L.createTally(state.options.map(c => c.id));
        state.presenterPick = null;
        state.lastSeconds = -1;
        world.setOptions(state.options);
        world.frameCities([state.current, ...state.options]);
        ui.cards.forEach((card, i) => {
          card.name.textContent = state.options[i].name;
          card.share = 0;
          card.el.hidden = false;
          card.el.classList.remove('is-picked', 'is-winner', 'is-loser');
        });
        ui.vote.hidden = false;
        showStatus('', '');
        emitHint('vote', { round, options: state.options.map(({ id, name }) => ({ id, name })) });
      } else if (phase === 'lock') {
        const winnerId = state.tally.winner(Math.random, state.presenterPick);
        state.destination = state.options.find(c => c.id === winnerId);
        world.highlight(winnerId);
        world.clearOptions(winnerId);
        ui.vote.hidden = true;
        ui.cards.forEach((card, i) => {
          const won = state.options[i].id === winnerId;
          card.el.classList.toggle('is-winner', won);
          card.el.classList.toggle('is-loser', !won);
        });
        showStatus(copy.locked(state.destination.name), '');
        emitHint('lock', { round, to: { id: state.destination.id, name: state.destination.name } });
      } else if (phase === 'fly') {
        ui.cards.forEach(card => { card.el.hidden = true; });
        ui.leaders.forEach(line => { line.style.opacity = '0'; });
        world.clearOptions(null);
        state.flightKm = L.distanceKm(state.current, state.destination);
        if (world.startFlight) world.startFlight(state.current, state.destination);
        else world.idleAt(state.destination);
        showStatus(copy.flying(state.destination.name), copy.togo(Math.round(state.flightKm)));
        emitHint('fly', { round, to: { id: state.destination.id, name: state.destination.name } });
      } else if (phase === 'drop') {
        if (world.arrive) world.arrive();
        if (world.beginDrop) world.beginDrop(state.destination);
        state.burstDone = false;
        showStatus(copy.arrived(state.destination.name), copy.arrivedSub);
        emitHint('drop', { round });
      }
      for (const hook of phaseHooks) hook(phase, round);
    }
    const phaseHooks = [];

    /* ------------------------------------------------------------- input */

    function pick(index) {
      if (state.director.phase !== 'vote' || !state.options[index]) return;
      state.presenterPick = state.options[index].id;
      world.highlight(state.presenterPick);
      ui.cards.forEach((card, i) => card.el.classList.toggle('is-picked', i === index));
    }
    ui.cards.forEach((card, i) => ctx.on(card.el, 'click', () => pick(i)));
    ctx.on(window, 'keydown', event => {
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      if (event.key >= '1' && event.key <= '3') pick(Number(event.key) - 1);
      else if (event.key === 'Enter') state.director.closeVote();
      else if (event.key === 'n' || event.key === 'N') state.director.skip();
    });

    /* ------------------------------------------------------------ layout */

    let viewW = 1, viewH = 1;
    ctx.onResize(({ width, height }) => {
      viewW = width;
      viewH = height;
      world.resize(width, height, Math.min(window.devicePixelRatio || 1, 1.75));
    });

    function placeCards(dt) {
      // Anchor each card above its beacon; keep them on screen and apart from each other.
      const short = Math.min(viewW, viewH);
      const cardW = Math.max(150, short * 0.27);
      const cardH = cardW * 0.62;
      const margin = short * 0.03;
      const top = ui.vote.hidden ? short * 0.2 : ui.vote.offsetTop + ui.vote.offsetHeight + margin;
      const spots = state.options.map((city, i) => {
        const p = world.screenPoint(city);
        const fallbackX = viewW / 2 + (i - 1) * (cardW + margin);
        return p.visible
          ? { x: p.x, y: p.y - cardH * 0.5 - short * 0.09, i, anchor: p }
          : { x: fallbackX, y: viewH - cardH, i, anchor: null };
      }).sort((a, b) => a.x - b.x);
      for (let pass = 0; pass < 4; pass++) {
        for (let k = 1; k < spots.length; k++) {
          const a = spots[k - 1], b = spots[k];
          const overlapX = cardW + margin - (b.x - a.x);
          if (overlapX > 0 && Math.abs(a.y - b.y) < cardH + margin) { a.x -= overlapX / 2; b.x += overlapX / 2; }
        }
        spots.forEach(s => {
          s.x = Math.min(viewW - cardW / 2 - margin, Math.max(cardW / 2 + margin, s.x));
          s.y = Math.min(viewH - cardH / 2 - margin * 3, Math.max(top + cardH / 2, s.y));
        });
      }
      const k = world.damp(10, dt);
      spots.forEach(s => {
        const card = ui.cards[s.i];
        card.x = card.x ? card.x + (s.x - card.x) * k : s.x;
        card.y = card.y ? card.y + (s.y - card.y) * k : s.y;
        card.el.style.width = `${cardW}px`;
        card.el.style.transform = `translate(${card.x - cardW / 2}px, ${card.y - cardH / 2}px)`;
        const line = ui.leaders[s.i];
        const show = s.anchor && state.director.phase === 'vote';
        line.style.opacity = show ? '1' : '0';
        if (show) {
          line.setAttribute('x1', card.x.toFixed(1));
          line.setAttribute('y1', (card.y + cardH / 2).toFixed(1));
          line.setAttribute('x2', s.anchor.x.toFixed(1));
          line.setAttribute('y2', s.anchor.y.toFixed(1));
        }
      });
    }

    function updateVoteUi(dt) {
      const remaining = (1 - state.director.progress) * L.TIMINGS.vote;
      const seconds = Math.ceil(remaining);
      if (seconds !== state.lastSeconds) {
        state.lastSeconds = seconds;
        ui.seconds.textContent = String(seconds);
      }
      ui.ring.style.strokeDashoffset = String(RING * state.director.progress);
      const phones = state.phones > 0;
      root.classList.toggle('has-phones', phones);
      ui.hint.textContent = phones ? copy.voteHintPhones : copy.voteHintOffline;
      const counts = state.tally.counts();
      const total = Math.max(1, state.tally.total());
      ui.cards.forEach((card, i) => {
        const n = counts[state.options[i].id] || 0;
        card.share += (n / total - card.share) * world.damp(6, dt);
        card.bar.style.transform = `scaleX(${card.share.toFixed(4)})`;
        const label = phones ? `${Math.round(card.share * 100)}% · ${copy.votes(n)}` : '';
        if (card.votes.textContent !== label) card.votes.textContent = label;
      });
    }

    /* -------------------------------------------------------------- loop */

    state.director = L.createDirector({ onPhase: enterPhase });
    state.enterPhase = enterPhase;
    state.phaseHooks = phaseHooks;
    if (typeof mountSantaTrackerCrowd === 'function' && /[?&]devcrowd=1(&|$)/.test(window.location.search)) {
      mountSantaTrackerCrowd(root, ctx, state);
    }

    let time = 0;
    ctx.frame(dt => {
      dt = Math.min(dt, 0.1);
      time += dt;
      const now = performance.now();
      while (state.boostTaps.length && now - state.boostTaps[0] > 1000) state.boostTaps.shift();
      const boost = L.boostMultiplier(state.boostTaps.length);
      state.boost = boost;
      state.director.update(dt, boost);
      const { phase, progress } = state.director;
      if (phase === 'vote') { placeCards(dt); updateVoteUi(dt); }
      else if (phase === 'lock') placeCards(dt);
      else if (phase === 'fly') {
        const p = easeInOut(progress);
        if (world.updateFlight) world.updateFlight(p, boost);
        state.presents += dt * (1800 + 9000 * boost * Math.sin(Math.PI * progress));
        const km = Math.max(0, Math.round(state.flightKm * (1 - p) / 10) * 10);
        ui.statusSub.textContent = copy.togo(km);
      } else if (phase === 'drop' && world.updateDrop) {
        world.updateDrop(progress);
        if (!state.burstDone && progress >= 0.5) {
          state.burstDone = true;
          state.burst = 180000 + Math.round(Math.random() * 120000);
        }
      }
      if (ctx.env.reducedMotion) {
        // Reduced motion: cross-fade instead of diving.
        const bump = c => Math.max(0, 1 - Math.abs(progress - c) / 0.05);
        const fade = phase === 'drop' ? Math.max(bump(0.08), bump(0.9)) : 0;
        ui.fade.style.opacity = fade.toFixed(3);
      }
      if (state.burst) { state.presents += state.burst; state.burst = 0; }
      state.shownPresents += (state.presents - state.shownPresents) * world.damp(4, dt);
      const shown = formatInt(state.shownPresents);
      if (ui.presents.textContent !== shown) ui.presents.textContent = shown;
      world.render(dt, time);
    });
  }

  NOEL.registerApp({
    id: 'santa-tracker',
    mount(root, ctx) {
      const assets = new EventTarget();
      ctx.on(assets, 'ready', event => {
        try {
          if (event.detail.error) throw event.detail.error;
          mountFlight(root, ctx);
        } catch (error) {
          root.innerHTML = '<p class="flight-error" role="alert">The practice flight could not take off. Reopen Santa Tracker to try again.</p>';
          console.error(error);
        }
      });
      loadAll().then(() => assets.dispatchEvent(new CustomEvent('ready', { detail: {} })),
        error => assets.dispatchEvent(new CustomEvent('ready', { detail: { error } })));
    }
  });
})();
