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

  NOEL.desk3d.phone = {
    is: is,
    portrait: portrait,
    cardWanted: cardWanted,
    onChange: onChange
  };
})();
