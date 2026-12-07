/* Santa Tracker crowd simulator (?devcrowd=1 only): fakes a room full of phones so the vote board, beacons and
 * boost can be tried without Stage Live. Fires the same contract events the real phones do. */
function mountSantaTrackerCrowd(root, ctx, state) {
  const panel = document.createElement('div');
  panel.className = 'flight-crowd';
  panel.innerHTML = `
    <p class="flight-crowd-title">Dev crowd</p>
    <button type="button" data-act="phones">Phones: 0</button>
    <button type="button" data-act="burst">Vote burst</button>
    <button type="button" data-act="trickle">Trickle on</button>
    <button type="button" data-act="boost">Boost storm</button>`;
  root.append(panel);
  ctx.cleanup(() => panel.remove());

  const button = act => panel.querySelector(`[data-act="${act}"]`);
  let phones = 0, trickle = false, favourites = [];
  const emitStatus = () => ctx.events.emit('stage:status', { active: phones > 0, connectedCount: phones });

  // A room's taste: a few favourite cities get most votes, the rest a long tail.
  function pickFavourites() {
    const pool = state.cities.filter(c => c.id !== state.current.id);
    favourites = Array.from({ length: 6 }, () => pool[Math.floor(Math.random() * pool.length)].id);
  }
  function randomCity() {
    const pool = state.cities.filter(c => c.id !== state.current.id);
    if (!favourites.length) pickFavourites();
    if (Math.random() < 0.75) return favourites[Math.floor(Math.pow(Math.random(), 1.6) * favourites.length)];
    return pool[Math.floor(Math.random() * pool.length)].id;
  }
  function vote(n) {
    const voters = Math.max(phones, 30);
    for (let i = 0; i < n; i++) {
      const userId = `crowd-${Math.floor(Math.random() * voters)}`;
      ctx.events.emit('stage:tracker-vote', { kind: 'detour', choice: randomCity(), userId });
    }
  }

  state.phaseHooks.push(phase => { if (phase === 'vote') pickFavourites(); });

  ctx.on(panel, 'click', event => {
    const act = event.target.closest('button') && event.target.closest('button').dataset.act;
    if (act === 'phones') {
      phones = phones ? 0 : 32;
      button('phones').textContent = `Phones: ${phones}`;
      emitStatus();
    } else if (act === 'burst') {
      vote(40);
    } else if (act === 'trickle') {
      trickle = !trickle;
      button('trickle').textContent = trickle ? 'Trickle off' : 'Trickle on';
    } else if (act === 'boost') {
      let left = 30;
      const stop = ctx.interval(() => {
        for (let i = 0; i < 4; i++) ctx.events.emit('stage:tracker-vote', { kind: 'boost', userId: `crowd-${i}` });
        if (--left <= 0) stop();
      }, 100);
    }
  });

  ctx.interval(() => {
    if (trickle && state.director && state.director.phase === 'vote') vote(1 + Math.floor(Math.random() * 3));
  }, 350);
}
