/*
 * core/dev/dev-desk.js: Instant App Switcher, 3D/Classic Fallback & Audio Shortcuts (Tab 5).
 */
(function () {
  'use strict';

  var D = window.NOEL_DEV;
  if (!D) return;

  function goDesk(mode) {
    var params = new URLSearchParams(location.search);
    params.set('desk', mode);
    params.set('dev', '1');
    location.search = '?' + params.toString();
  }

  D.registerTab({
    id: 'desk',
    label: 'Desk',
    order: 5,
    mount: function (root) {
      var el = D.el;

      var appGrid = el('div', { class: 'noel-dev__grid' });

      function renderApps() {
        appGrid.innerHTML = '';
        var slots = window.NOEL && NOEL.slots ? NOEL.slots() : [];
        slots.forEach(function (slot) {
          if (slot.kind !== 'app') return;
          var running = NOEL.isRunning && NOEL.isRunning(slot.id);
          var btn = el('button', {
            type: 'button',
            class: 'noel-dev__btn' + (running ? ' noel-dev__btn--active' : ''),
            onClick: function () {
              if (NOEL.desk3d && NOEL.desk3d.opening && typeof NOEL.desk3d.opening.skip === 'function') {
                NOEL.desk3d.opening.skip();
              }
              NOEL.open(slot.id);
              setTimeout(renderApps, 60);
            }
          }, [
            el('span', { text: slot.title }),
            el('span', { class: 'noel-dev__badge ' + (running ? 'noel-dev__badge--ok' : ''), text: running ? 'OPEN' : slot.status })
          ]);
          appGrid.appendChild(btn);
        });
      }

      var appsCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: 'Instant App Switcher (Skips Lamp Intro)' }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--sm noel-dev__btn--bad',
            text: 'Close All',
            onClick: function () {
              if (!window.NOEL || !NOEL._debug) return;
              NOEL._debug.running().forEach(function (id) { NOEL.close(id); });
              setTimeout(renderApps, 60);
            }
          })
        ]),
        appGrid
      ]);

      var is3d = !!(window.NOEL && NOEL.host === NOEL.fullscreen);
      var hasFallbackFlag = false;
      try { hasFallbackFlag = sessionStorage.getItem('noel.desk3dFailed') === '1'; } catch (e) { /* ignore */ }

      var deskCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title' }, [
          el('span', { text: '3D Desk vs. Classic Fallback' }),
          el('span', { class: 'noel-dev__badge noel-dev__badge--accent', text: is3d ? '3D Desk' : 'Classic Desk' })
        ]),
        el('div', { class: 'noel-dev__row' }, [
          el('button', { type: 'button', class: 'noel-dev__btn' + (is3d ? ' noel-dev__btn--active' : ''), text: 'Switch to 3D', onClick: function () { goDesk('3d'); } }),
          el('button', { type: 'button', class: 'noel-dev__btn' + (!is3d ? ' noel-dev__btn--active' : ''), text: 'Switch to Classic', onClick: function () { goDesk('classic'); } })
        ]),
        el('div', { class: 'noel-dev__row' }, [
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--warn',
            text: 'Simulate 3D Fallback Crash',
            onClick: function () {
              try { sessionStorage.setItem('noel.desk3dFailed', '1'); } catch (e) { /* ignore */ }
              var params = new URLSearchParams(location.search);
              params.delete('desk');
              params.set('dev', '1');
              location.search = '?' + params.toString();
            }
          }),
          el('button', {
            type: 'button',
            class: 'noel-dev__btn noel-dev__btn--ok',
            text: hasFallbackFlag ? 'Clear Fallback Flag (Active!)' : 'Clear Fallback Flag',
            onClick: function () {
              try {
                sessionStorage.removeItem('noel.desk3dFailed');
                sessionStorage.removeItem('noel.bootRetry');
              } catch (e) { /* ignore */ }
              goDesk('3d');
            }
          })
        ])
      ]);

      var audioInfo = el('div', { class: 'noel-dev__muted', text: 'Mixer: --' });
      var muteBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Toggle Mute',
        onClick: function () {
          if (!window.NOEL || !NOEL.audio) return;
          NOEL.audio.setMuted(!NOEL.audio.muted());
          refreshAudio();
        }
      });
      var carolBtn = el('button', {
        type: 'button',
        class: 'noel-dev__btn',
        text: 'Skip Carol (+30s)',
        onClick: function () {
          var snd = window.NOEL && NOEL.desk3d && NOEL.desk3d.sound;
          if (snd && typeof snd.jumpClock === 'function') snd.jumpClock(30);
          refreshAudio();
        }
      });

      function refreshAudio() {
        var muted = window.NOEL && NOEL.audio ? NOEL.audio.muted() : false;
        var outs = window.NOEL && NOEL.audio && NOEL.audio._debug ? NOEL.audio._debug.outputs() : 0;
        var d3 = window.NOEL && NOEL.desk3d && NOEL.desk3d._debug && NOEL.desk3d._debug.sound ? NOEL.desk3d._debug.sound() : null;
        muteBtn.textContent = muted ? 'Unmute Master' : 'Mute Master';
        muteBtn.classList.toggle('noel-dev__btn--warn', muted);
        audioInfo.textContent = 'Muted: ' + (muted ? 'YES' : 'NO') + ' | Active app outputs: ' + outs + (d3 ? ' | Desk sound: ' + (d3.started ? 'running' : 'idle') : '');
      }

      var audioCard = el('div', { class: 'noel-dev__card' }, [
        el('div', { class: 'noel-dev__card-title', text: 'Shared Audio Mixer & Carols' }),
        audioInfo,
        el('div', { class: 'noel-dev__row' }, [muteBtn, carolBtn])
      ]);

      root.appendChild(appsCard);
      root.appendChild(deskCard);
      root.appendChild(audioCard);

      if (window.NOEL && NOEL.events) {
        NOEL.events.on('app:opened', renderApps);
        NOEL.events.on('app:closed', renderApps);
      }
      if (window.NOEL && NOEL.ready) NOEL.ready.then(renderApps);
      renderApps();
      refreshAudio();
      setInterval(function () { if (D.isOpen()) refreshAudio(); }, 1000);
    }
  });
})();
