/*
 * core/desk3d/phone.js: phones on the 3D desk (phase 6). Daniel-owned.
 * is(): this is a phone, by the screen rather than the browser's name: a touch screen with no hover whose short side
 * is PHONE.shortSide px or less, whichever way round it is held (or ?phone=1, to try the phone desk on a laptop).
 * A laptop never counts, however small its window, so nothing about the laptop desk changes for phones.
 * portrait(): held upright (taller than wide). cardWanted(): a phone held upright, which gets the turn-sideways card.
 * onChange(fn): fn() runs whenever either of those changes (the media query flips, or the screen turns).
 * mountCard(desk, onRest): the turn-sideways card. While a phone is held upright it covers everything (an open App
 * too) and onRest(true) lets the desk pause; turned sideways, it goes and onRest(false). On Android (where a page may
 * go full screen and lock the screen's turn) it has a Full screen button that does both; iPhones allow neither.
 * Used by scene.js (the map view), fullscreen.js (isPhone: laptop-only Apps) and desk3d.js (the card, inked labels).
 */
(function () {
  'use strict';

  var PHONE = { shortSide: 500 }; // px: the longest a phone's short side gets (big phones are about 430)

  var touch = '(hover: none) and (pointer: coarse)';
  var query = window.matchMedia(touch + ' and (max-width: ' + PHONE.shortSide + 'px), ' +
    touch + ' and (max-height: ' + PHONE.shortSide + 'px)');
  var forced = /[?&]phone=1(&|$)/.test(location.search || '');

  function is() { return forced || query.matches; }
  function portrait() { return innerHeight > innerWidth; }
  function cardWanted() { return is() && portrait(); }

  var fns = [];
  var last = null;
  function changed() {
    var now = is() + ':' + portrait();
    if (now === last) return;
    last = now;
    fns.slice().forEach(function (fn) {
      try { fn(); } catch (e) { console.error('[NOEL]', e); }
    });
  }
  if (query.addEventListener) query.addEventListener('change', changed);
  window.addEventListener('resize', changed);
  window.addEventListener('orientationchange', changed);

  function onChange(fn) {
    if (last === null) last = is() + ':' + portrait();
    fns.push(fn);
  }

  /* Whether this browser lets a page go full screen and lock the screen's turn (Android Chrome does; iPhones don't). */
  function canGoFull() {
    var o = window.screen && screen.orientation;
    return !!(document.fullscreenEnabled && document.documentElement.requestFullscreen && o && typeof o.lock === 'function');
  }

  /* Full screen, then locked sideways; the card goes by itself once the screen has turned. Refusals are ignored. */
  function goFull() {
    try {
      Promise.resolve(document.documentElement.requestFullscreen({ navigationUI: 'hide' }))
        .then(function () { return screen.orientation.lock('landscape'); })
        .catch(function () { /* refused, or no lock on this device: the card stays and says why */ });
    } catch (e) { /* an old browser that throws instead */ }
  }

  /*
   * The turn-sideways card (see the header), appended to `desk`. onRest(up) runs as it comes and goes, and at once if
   * it starts up. Returns { up() }.
   */
  function mountCard(desk, onRest) {
    var card = document.createElement('div');
    card.className = 'desk3d__turn';
    card.hidden = true;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'desk3d-turn-title');
    card.innerHTML =
      '<svg class="desk3d__turn-drawing" viewBox="-40 -40 80 80" aria-hidden="true">' +
        '<path class="desk3d__turn-arrow" d="M 25 -17 A 30 30 0 0 0 -17 -25 M -17 -25 L -9 -29 M -17 -25 L -13 -17"/>' +
        '<g class="desk3d__turn-phone">' +
          '<rect x="-13" y="-24" width="26" height="48" rx="5"/>' +
          '<path d="M -4 -19.5 H 4"/>' +
          '<circle cx="0" cy="19" r="1.5"/>' +
        '</g>' +
      '</svg>' +
      '<p class="desk3d__turn-title" id="desk3d-turn-title">Turn your phone sideways</p>' +
      '<p class="desk3d__turn-note">Santa&rsquo;s desk is wide.</p>' +
      (canGoFull() ?
        '<button type="button" class="desk3d__turn-full">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>' +
          '<span>Full screen</span>' +
        '</button>' : '');
    desk.appendChild(card);
    var full = card.querySelector('.desk3d__turn-full');
    if (full) full.addEventListener('click', goFull);

    var up = false;
    function update() {
      var want = cardWanted();
      if (want === up) return;
      up = want;
      card.hidden = !want;
      onRest(want);
    }
    onChange(update);
    update();
    return { up: function () { return up; } };
  }

  NOEL.desk3d.phone = {
    is: is,
    portrait: portrait,
    cardWanted: cardWanted,
    onChange: onChange,
    mountCard: mountCard
  };
})();
