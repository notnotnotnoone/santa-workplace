/*
 * core/dev/dev-foyer.js: Foyer Kiosk Idle Triggers, Shared State & Storage Reset (Tab 4).
 */
(function () {
  'use strict';

  var D = window.NOEL_DEV;
  if (!D) return;

  var sampleCounter = 1;
  var SAMPLE_CITIES = [
    { city: 'vancouver', lat: 49.2827, lon: -123.1207 },
    { city: 'tokyo', lat: 35.6762, lon: 139.6503 },
    { city: 'london', lat: 51.5074, lon: -0.1278 },
    { city: 'reykjavik', lat: 64.1466, lon: -21.9426 },
    { city: 'sydney', lat: -33.8688, lon: 151.2093 }
  ];

  function toggleQueryFlag(key, value) {
    var params = new URLSearchParams(location.search);
    if (value === null) params.delete(key);
    else params.set(key, value);
    params.set('dev', '1');
    location.search = '?' + params.toString();
  }

  function injectTestWish(tier) {
    if (!window.NOEL || !NOEL.state) return;
    var cur = NOEL.state.get('wishes.live');
    if (!Array.isArray(cur)) return;
    var pick = SAMPLE_CITIES[sampleCounter % SAMPLE_CITIES.length];
    var wish = {
      id: 'dev-wish-' + Date.now() + '-' + sampleCounter,
      username: 'Tester_' + sampleCounter,
      text: 'Dev ' + tier + ' wish #' + sampleCounter + ' from ' + pick.city + '!',
      city: pick.city,
      lat: pick.lat,
      lon: pick.lon,
      tier: tier,
      at: Date.now()
    };
    sampleCounter++;
    NOEL.state.set('wishes.live', cur.concat([wish]));
  }

  function triggerIdle(phase) {
    var handled = false;
    var foyerApi = window.NOEL && (NOEL.foyer || NOEL.kiosk);
    if (foyerApi) {
      if (phase === 'warn' && typeof foyerApi.triggerIdleWarning === 'function') { foyerApi.triggerIdleWarning(); handled = true; }
      if (phase === 'signout' && typeof foyerApi.triggerAutoSignOut === 'function') { foyerApi.triggerAutoSignOut(); handled = true; }
    }
    try {
      window.dispatchEvent(new CustomEvent('noel:dev-idle-trigger', { detail: { phase: phase } }));
    } catch (e) { /* ignore */ }
    if (!handled && window.NOEL && NOEL.events) {
      NOEL.events.emit('desk:notify', {
        title: phase === 'warn' ? 'Dev Idle Trigger (30s)' : 'Dev Idle Trigger (90s)',
        body: 'Dispatched noel:dev-idle-trigger (' + phase + ').'
      });
    }
    return handled;
  }

  function listNoelStorage() {
    var items = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && (k.indexOf('noel:') === 0 || k.indexOf('noel.') === 0)) {
          var v = localStorage.getItem(k) || '';
          items.push({ key: k, bytes: v.length });
        }
      }
    } catch (e) { /* storage unavailable */ }
    items.sort(function (a, b) { return a.key.localeCompare(b.key); });
    return items;
  }

  function clearStorage(prefix) {
    var removed = 0;
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k) continue;
        if (prefix ? k.indexOf(prefix) === 0 : (k.indexOf('noel:') === 0 || k.indexOf('noel.') === 0)) keys.push(k);
      }
      keys.forEach(function (k) { localStorage.removeItem(k); removed++; });
      if (!prefix) {
        sessionStorage.removeItem('noel.desk3dFailed');
        sessionStorage.removeItem('noel.bootRetry');
      }
    } catch (e) { /* ignore */ }
    return removed;
  }

  D.registerTab({
    id: 'foyer',
    label: 'Foyer',
    order: 4,
    mount: function (root) {
      var el = D.el;
      var isKiosk = !!(window.NOEL && NOEL.foyer && NOEL.foyer.isKiosk && NOEL.foyer.isKiosk());

      var idleStatus = el('div', { class: 'noel-dev__muted', text: 'Foyer idle hooks auto-wire when PR #92 merges; triggers also emit noel:dev-idle-trigger.' });

      var kioskCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Foyer Kiosk & Idle Timers' }),
          el('span', { class: 'noel-dev__badge ' + (isKiosk ? 'noel-dev__badge--accent' : ''), text: isKiosk ? '?kiosk=1 ON' : 'Normal Mode' })
        ]),
        el('div', { class: 'noel-dev__row' }, [
          el('button', {
            type: 'button',
            class: 'noel-dev__btn' + (isKiosk ? ' noel-dev__btn--active' : ''),
            text: isKiosk ? 'Exit ?kiosk=1' : 'Reload with ?kiosk=1',
            onClick: function () { toggleQueryFlag('kiosk', isKiosk ? '0' : '1'); }
          }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--warn',
            text: 'Trigger 30s "Still here?"',
            onClick: function () {
              var direct = triggerIdle('warn');
              idleStatus.textContent = direct ? 'Triggered live 30s idle warning!' : 'Dispatched noel:dev-idle-trigger (warn).';
            }
          }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--bad',
            text: 'Trigger 90s Auto Sign-Out',
            onClick: function () {
              var direct = triggerIdle('signout');
              idleStatus.textContent = direct ? 'Triggered live 90s auto sign-out!' : 'Dispatched noel:dev-idle-trigger (signout).';
            }
          })
        ]),
        idleStatus
      ]);

      var statePre = el('pre', { class: 'noel-dev__pre', text: '{}' });

      function refreshState() {
        if (!window.NOEL || !NOEL.contract) return;
        var out = {};
        Object.keys(NOEL.contract().state || {}).forEach(function (k) {
          out[k] = NOEL.state.get(k);
        });
        statePre.textContent = JSON.stringify(out, null, 2);
      }

      var stateCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Shared State & Event Injector' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Refresh', onClick: refreshState })
        ]),
        el('div', { class: 'noel-dev__row' }, [
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--ok', text: '+ Gold Wish', onClick: function () { injectTestWish('gold'); refreshState(); } }),
          el('button', { type: 'button', class: 'noel-dev__btn', text: '+ Silver Wish', onClick: function () { injectTestWish('silver'); refreshState(); } }),
          el('button', { type: 'button', class: 'noel-dev__btn', text: '+ Bronze Wish', onClick: function () { injectTestWish('bronze'); refreshState(); } }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Clear Wishes', onClick: function () { if (window.NOEL) NOEL.state.set('wishes.live', []); refreshState(); } })
        ]),
        el('div', { class: 'noel-dev__row' }, [
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--sm',
            text: 'Emit desk:notify',
            onClick: function () { if (window.NOEL) NOEL.events.emit('desk:notify', { title: 'Dev Mode Test', body: 'Shared event bus is healthy.' }); }
          }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--sm',
            text: 'Emit stage:status (ON)',
            onClick: function () { if (window.NOEL) NOEL.events.emit('stage:status', { active: true, connectedCount: 12 }); }
          }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--sm',
            text: 'Emit tracker boost',
            onClick: function () { if (window.NOEL) NOEL.events.emit('stage:tracker-vote', { kind: 'boost', userId: 'dev-' + sampleCounter++ }); }
          })
        ]),
        statePre
      ]);

      var storeLog = el('div', { class: 'noel-dev__log' });
      function refreshStorage() {
        var list = listNoelStorage();
        storeLog.innerHTML = '';
        if (!list.length) {
          storeLog.appendChild(el('div', { class: 'noel-dev__muted', text: 'No noel:* keys in localStorage (clean walk-up state).' }));
          return;
        }
        list.forEach(function (item) {
          storeLog.appendChild(el('div', { class: 'noel-dev__log-row' }, [
            el('span', { text: item.key }),
            el('span', { text: item.bytes + ' B' })
          ]));
        });
      }

      var storageCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Walk-Up Storage & Reset' }),
          el('button', { type: 'button', class: 'noel-dev__btn noel-dev__btn--sm', text: 'Refresh', onClick: refreshStorage })
        ]),
        el('div', { class: 'noel-dev__row' }, [
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--warn',
            text: 'Clear Open App Storage',
            onClick: function () {
              var running = window.NOEL && NOEL._debug ? NOEL._debug.running() : [];
              if (!running.length) return;
              clearStorage('noel:' + running[0] + ':');
              refreshStorage();
            }
          }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--bad',
            text: 'Fresh Walk-Up Reset (All)',
            onClick: function () {
              clearStorage(null);
              refreshStorage();
              if (window.NOEL && NOEL.events) NOEL.events.emit('desk:notify', { title: 'Walk-Up Reset', body: 'Cleared all noel:* storage keys.' });
            }
          })
        ]),
        storeLog
      ]);

      root.appendChild(kioskCard);
      root.appendChild(stateCard);
      root.appendChild(storageCard);

      if (window.NOEL && NOEL.contract) {
        Object.keys(NOEL.contract().state || {}).forEach(function (k) {
          NOEL.state.watch(k, refreshState);
        });
      }
      refreshState();
      refreshStorage();
    }
  });

  D.registerReport('Foyer & State', function () {
    var wishes = window.NOEL && NOEL.state ? NOEL.state.get('wishes.live') : [];
    return [
      '- Kiosk Mode (?kiosk=1): ' + (window.NOEL && NOEL.foyer && NOEL.foyer.isKiosk() ? 'ON' : 'OFF'),
      '- Live Wishes Count: ' + (Array.isArray(wishes) ? wishes.length : 0),
      '- Saved noel:* Storage Keys: ' + listNoelStorage().length
    ].join('\n');
  });
})();
