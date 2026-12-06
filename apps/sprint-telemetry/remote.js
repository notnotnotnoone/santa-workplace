/*
 * apps/sprint-telemetry/remote.js
 * Workshop Telemetry phone screen (stage-live branch).
 *
 * Remote contract, the shape Core's phone shell hands to mount(el, r):
 *   r.user           { userId, username, avatar, grade }
 *   r.phase          'idle' | 'guess' | 'reveal' | 'react'   (from stage:mode-hint)
 *   r.onPhase(fn)    called with the new phase
 *   r.send(kind, payload)
 *                    'telemetry-guess' { guess: number }
 *                    'telemetry-react' { side: 'gem' | 'slop', icon: string }
 *   r.on / r.frame / r.timeout / r.cleanup   tracked like ctx.*, removed on unmount
 *   r.reducedMotion  boolean
 * The mount element must carry class "app-sprint-telemetry" or sit inside one.
 * Under ?devcrowd=1, stage.js previews this screen in a phone frame on the desk.
 */
(function () {
  'use strict';

  var MIN = 1e6;
  var MAX = 1e10;
  var STEPS = 1000;
  var TAPS_PER_SECOND = 10;

  var ICONS = {
    gem: '<path d="M4.5 9 L8.25 4 H15.75 L19.5 9 L12 20.5 Z"/>',
    spark: '<path d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"/>',
    crown: '<path d="M3.5 17 L3 6.5 L8 11 L12 4 L16 11 L21 6.5 L20.5 17 Z M3.5 18.5 H20.5 V21 H3.5 Z"/>',
    slop: '<path d="M3.5 11 C3.5 4.5 20.5 4.5 20.5 11 V16 C20.5 18.4 17.5 18.4 17.5 16 V13.5 C17 13.5 16 13.6 15 13.6 V19 C15 21.5 11.8 21.5 11.8 19 V13.8 C10.2 13.8 8.8 13.7 7.8 13.6 V15.5 C7.8 17.8 4.8 17.8 4.8 15.5 V13 C4 12.5 3.5 11.8 3.5 11 Z"/>',
    trash: '<path d="M4 5.5 H20 V8 H4 Z M9.5 3 H14.5 V5.5 H9.5 Z M6 9 H18 L16.6 21 H7.4 Z"/>',
    skull: '<path d="M12 2.5 C6.8 2.5 4 6 4 10.2 C4 13 5.4 14.9 7.5 15.8 V19.5 C7.5 20.6 8.4 21.5 9.5 21.5 H14.5 C15.6 21.5 16.5 20.6 16.5 19.5 V15.8 C18.6 14.9 20 13 20 10.2 C20 6 17.2 2.5 12 2.5 Z M9 8.6 A2 2 0 1 0 9 12.6 A2 2 0 1 0 9 8.6 Z M15 8.6 A2 2 0 1 0 15 12.6 A2 2 0 1 0 15 8.6 Z" fill-rule="evenodd"/>'
  };

  function svg(id) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[id] + '</svg>'; }
  function fmtInt(n) { return Math.round(n).toLocaleString('en-US'); }
  function fmtCompact(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return Math.round(n / 1e3) + 'K';
    return String(Math.round(n));
  }
  function toGuess(step) {
    var g = MIN * Math.pow(MAX / MIN, step / STEPS);
    var mag = Math.pow(10, Math.floor(Math.log10(g)) - 1);
    return Math.round(g / mag) * mag;
  }
  function toStep(g) {
    return Math.round(Math.log(Math.min(MAX, Math.max(MIN, g)) / MIN) / Math.log(MAX / MIN) * STEPS);
  }
  // "120m", "1.4 billion", "310,139,007" -> number
  function parseGuess(text) {
    var t = String(text || '').toLowerCase().replace(/[, _]/g, '');
    var m = t.match(/^(\d+(?:\.\d+)?)(k|thousand|m|million|b|billion)?$/);
    if (!m) return NaN;
    var mult = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 }[m[2]] || 1;
    return Math.round(parseFloat(m[1]) * mult);
  }

  function mount(el, r) {
    var guess = 100e6;
    var locked = false;
    var taps = [];
    var sent = { gem: 0, slop: 0 };
    var icon = { gem: 'gem', slop: 'slop' };

    var box = document.createElement('div');
    box.className = 'str';
    box.setAttribute('data-phase', r.phase || 'idle');
    box.innerHTML =
      '<section class="str-view str-view--idle">' +
        '<p class="str-kicker">Workshop Telemetry</p>' +
        '<p class="str-big">Eyes on the big screen</p>' +
        '<p class="str-small">Your phone wakes up when the guessing starts.</p>' +
      '</section>' +
      '<section class="str-view str-view--guess">' +
        '<p class="str-kicker">Your guess</p>' +
        '<h1 class="str-q">How many tokens did our AI burn building this?</h1>' +
        '<output class="str-readout"></output>' +
        '<p class="str-compact"></p>' +
        '<input class="str-slider" type="range" min="0" max="' + STEPS + '" step="1" aria-label="Your guess, from 1 million to 10 billion tokens">' +
        '<div class="str-scale" aria-hidden="true"><span>1M</span><span>100M</span><span>10B</span></div>' +
        '<label class="str-exact"><span>Or type it exactly</span><input class="str-input" type="text" inputmode="decimal" autocomplete="off" placeholder="e.g. 250m or 1.2b"></label>' +
        '<button type="button" class="str-lock">Lock it in</button>' +
        '<p class="str-locked" role="status"></p>' +
      '</section>' +
      '<section class="str-view str-view--reveal">' +
        '<p class="str-kicker">Guesses are locked</p>' +
        '<p class="str-big">Revealing…</p>' +
        '<p class="str-small">Watch the big screen.</p>' +
      '</section>' +
      '<section class="str-view str-view--react">' +
        '<div class="str-side str-side--gem">' +
          '<div class="str-chips" role="radiogroup" aria-label="Your GEM icon"></div>' +
          '<button type="button" class="str-hit" data-side="gem"><span class="str-hit-icon"></span><span class="str-hit-name">AI GEM</span><span class="str-hit-count">0</span></button>' +
        '</div>' +
        '<div class="str-side str-side--slop">' +
          '<button type="button" class="str-hit" data-side="slop"><span class="str-hit-icon"></span><span class="str-hit-name">AI SLOP</span><span class="str-hit-count">0</span></button>' +
          '<div class="str-chips" role="radiogroup" aria-label="Your SLOP icon"></div>' +
        '</div>' +
      '</section>';
    el.appendChild(box);
    r.cleanup(function () { if (box.parentNode) box.parentNode.removeChild(box); });

    var readout = box.querySelector('.str-readout');
    var compact = box.querySelector('.str-compact');
    var slider = box.querySelector('.str-slider');
    var input = box.querySelector('.str-input');
    var lockBtn = box.querySelector('.str-lock');
    var lockedEl = box.querySelector('.str-locked');

    function show(g, fromInput) {
      guess = g;
      readout.textContent = fmtInt(g);
      compact.textContent = fmtCompact(g) + ' tokens';
      if (!fromInput) slider.value = String(toStep(g));
    }
    show(guess);

    r.on(slider, 'input', function () {
      if (locked) return;
      show(toGuess(Number(slider.value)));
      input.value = '';
    });
    r.on(input, 'input', function () {
      if (locked) return;
      var g = parseGuess(input.value);
      box.classList.toggle('is-bad', input.value !== '' && !(g >= 0));
      if (g >= 0) { show(Math.min(g, 1e12), true); slider.value = String(toStep(g)); }
    });
    r.on(lockBtn, 'click', function () {
      if (locked) {
        locked = false;
        box.classList.remove('is-locked');
        lockBtn.textContent = 'Lock it in';
        lockedEl.textContent = '';
        return;
      }
      locked = true;
      r.send('telemetry-guess', { guess: guess });
      box.classList.add('is-locked');
      lockBtn.textContent = 'Change my guess';
      lockedEl.textContent = 'Locked in at ' + fmtCompact(guess) + '. Wait for the reveal.';
    });

    // React: pick an icon per side, then hammer the big buttons.
    ['gem', 'slop'].forEach(function (side) {
      var chips = box.querySelector('.str-side--' + side + ' .str-chips');
      var ids = side === 'gem' ? ['gem', 'spark', 'crown'] : ['slop', 'trash', 'skull'];
      ids.forEach(function (id) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'str-chip' + (icon[side] === id ? ' is-on' : '');
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(icon[side] === id));
        b.setAttribute('aria-label', id);
        b.innerHTML = svg(id);
        r.on(b, 'click', function () {
          icon[side] = id;
          chips.querySelectorAll('.str-chip').forEach(function (c) {
            var on = c === b;
            c.classList.toggle('is-on', on);
            c.setAttribute('aria-checked', String(on));
          });
          box.querySelector('.str-hit[data-side="' + side + '"] .str-hit-icon').innerHTML = svg(id);
        });
        chips.appendChild(b);
      });
      box.querySelector('.str-hit[data-side="' + side + '"] .str-hit-icon').innerHTML = svg(icon[side]);
    });

    box.querySelectorAll('.str-hit').forEach(function (btn) {
      var side = btn.getAttribute('data-side');
      var countEl = btn.querySelector('.str-hit-count');
      r.on(btn, 'pointerdown', function (e) {
        e.preventDefault();
        var now = performance.now();
        while (taps.length && now - taps[0] > 1000) taps.shift();
        if (taps.length >= TAPS_PER_SECOND) return;
        taps.push(now);
        sent[side]++;
        countEl.textContent = String(sent[side]);
        r.send('telemetry-react', { side: side, icon: icon[side] });
        if (!r.reducedMotion) {
          btn.classList.remove('is-hit');
          void btn.offsetWidth;
          btn.classList.add('is-hit');
        }
        if (navigator.vibrate) { try { navigator.vibrate(8); } catch (err) { /* no buzz */ } }
      });
    });

    r.onPhase(function (p) {
      box.setAttribute('data-phase', p);
      if (p === 'guess' && locked === false) lockedEl.textContent = '';
      if (p === 'idle') {
        locked = false;
        box.classList.remove('is-locked');
        lockBtn.textContent = 'Lock it in';
        lockedEl.textContent = '';
        sent.gem = sent.slop = 0;
        box.querySelectorAll('.str-hit-count').forEach(function (c) { c.textContent = '0'; });
      }
    });
  }

  window.__NOEL_REMOTES = window.__NOEL_REMOTES || {};
  window.__NOEL_REMOTES['sprint-telemetry'] = { mount: mount };
})();
