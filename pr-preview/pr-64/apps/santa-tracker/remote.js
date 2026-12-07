/*
 * apps/santa-tracker/remote.js
 * Santa Tracker phone screen (activates with Stage Live; dormant on a double-clicked desk).
 *
 * Remote contract (Core's phone shell hands this to mount(el, r)):
 *   r.phase / r.onPhase(fn)   'intro' | 'vote' | 'lock' | 'fly' | 'drop' | 'stamps' | 'idle' (from stage:mode-hint)
 *   r.payload                 the latest mode-hint payload:
 *                               vote: { round, cities: [{ id, name, wishes }] }   lock / fly: { to: { id, name } }
 *   r.send('tracker-vote', { kind: 'detour', choice: cityId })   vote (tap another city to change it)
 *   r.send('tracker-vote', { kind: 'boost' })                    one boost tap during the flight
 *   r.on / r.timeout / r.cleanup   tracked like ctx.*, removed on unmount
 * The mount element must carry class "app-santa-tracker" or sit inside one.
 */
(function () {
  'use strict';

  var STAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l1.7 4.3 4.6.3-3.6 2.9 1.2 4.5L8 11l-3.9 2.5 1.2-4.5L1.7 6.1l4.6-.3z"/></svg>';
  var BOLT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 4.5 13.5h6L9.5 22l10-12.5h-6.2z"/></svg>';
  var SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fold(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function mount(el, r) {
    var box = document.createElement('div');
    box.className = 'str-phone';
    box.innerHTML =
      '<section class="str-view str-view--wait">' +
        '<p class="str-kicker">Practice Flight</p>' +
        '<p class="str-big" data-wait-main>Eyes on the big screen</p>' +
        '<p class="str-small" data-wait-sub>Your phone wakes up when it is time to vote.</p>' +
      '</section>' +
      '<section class="str-view str-view--vote">' +
        '<p class="str-kicker">Where should Santa fly next?</p>' +
        '<label class="str-search">' + SEARCH +
          '<input type="search" placeholder="Search any city" autocomplete="off" enterkeyhint="search" aria-label="Search cities">' +
        '</label>' +
        '<p class="str-picked" data-picked>Tap a city to vote</p>' +
        '<ul class="str-list" data-list></ul>' +
      '</section>' +
      '<section class="str-view str-view--fly">' +
        '<p class="str-kicker" data-fly-to>En route</p>' +
        '<button type="button" class="str-boost" aria-label="Boost the sleigh">' + BOLT + '<span>Boost!</span></button>' +
        '<p class="str-small" data-taps>Tap as fast as you can</p>' +
      '</section>';
    el.appendChild(box);
    r.cleanup(function () { box.remove(); });

    var $ = function (s) { return box.querySelector(s); };
    var list = $('[data-list]'), input = $('input'), picked = $('[data-picked]');
    var waitMain = $('[data-wait-main]'), waitSub = $('[data-wait-sub]'), flyTo = $('[data-fly-to]'), tapsEl = $('[data-taps]');
    var boost = $('.str-boost');
    var cities = [], vote = null, taps = 0;

    function payload() { return r.payload && typeof r.payload === 'object' ? r.payload : {}; }

    function renderList() {
      var q = fold(input.value.trim());
      var rows = cities.filter(function (c) { return !q || fold(c.name).indexOf(q) !== -1; });
      list.innerHTML = rows.length
        ? rows.map(function (c) {
            return '<li><button type="button" data-id="' + esc(c.id) + '" class="' + (c.id === vote ? 'is-voted' : '') + '">' +
              '<span>' + esc(c.name) + '</span>' + (c.wishes ? '<span class="str-wish" title="Classmates sent wishes from here">' + STAR + '</span>' : '') +
              '</button></li>';
          }).join('')
        : '<li class="str-none">No city by that name yet</li>';
    }

    function setVote(id) {
      vote = id;
      var c = cities.filter(function (x) { return x.id === id; })[0];
      picked.textContent = c ? 'Your vote: ' + c.name + ' (tap another to change)' : 'Tap a city to vote';
      picked.classList.toggle('is-set', !!c);
      renderList();
    }

    r.on(list, 'click', function (e) {
      var b = e.target.closest('button[data-id]');
      if (!b) return;
      var id = b.getAttribute('data-id');
      if (id === vote) return;
      r.send('tracker-vote', { kind: 'detour', choice: id });
      setVote(id);
    });
    r.on(input, 'input', renderList);

    r.on(boost, 'pointerdown', function (e) {
      e.preventDefault();
      r.send('tracker-vote', { kind: 'boost' });
      taps += 1;
      tapsEl.textContent = taps + (taps === 1 ? ' boost' : ' boosts');
      boost.classList.remove('is-hit');
      void boost.offsetWidth; // restart the pulse
      boost.classList.add('is-hit');
    });

    function show(phase) {
      var p = payload();
      var view = phase === 'vote' ? 'vote' : phase === 'fly' ? 'fly' : 'wait';
      box.setAttribute('data-view', view);
      if (phase === 'vote') {
        var next = Array.isArray(p.cities) ? p.cities.slice() : [];
        next.sort(function (a, b) { return (b.wishes ? 1 : 0) - (a.wishes ? 1 : 0) || String(a.name).localeCompare(String(b.name)); });
        cities = next;
        input.value = '';
        setVote(null);
      } else if (phase === 'fly') {
        taps = 0;
        tapsEl.textContent = 'Tap as fast as you can';
        flyTo.textContent = p.to && p.to.name ? 'En route to ' + p.to.name : 'En route';
      } else {
        var to = p.to && p.to.name;
        waitMain.textContent = phase === 'lock' && to ? 'Next stop: ' + to
          : phase === 'drop' ? 'Special delivery!'
          : phase === 'stamps' ? 'Wishes approved!'
          : 'Eyes on the big screen';
        waitSub.textContent = phase === 'lock' ? 'Get your thumbs ready to boost the sleigh.'
          : phase === 'drop' || phase === 'stamps' ? 'The next vote starts in a moment.'
          : 'Your phone wakes up when it is time to vote.';
      }
    }

    r.onPhase(show);
    show(r.phase || 'idle');
  }

  window.__NOEL_REMOTES = window.__NOEL_REMOTES || {};
  window.__NOEL_REMOTES['santa-tracker'] = { mount: mount };
})();
