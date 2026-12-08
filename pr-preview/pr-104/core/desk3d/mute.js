/*
 * core/desk3d/mute.js: the 3D desk's mute button (phase 5). Daniel-owned.
 * A small round button in the bottom-right corner with a speaker drawn in inline SVG (a slash across it when muted).
 * It mutes everything (NOEL.audio.setMuted: the desk and every App), and the choice is remembered for the next visit.
 * M toggles it too, on the desk only: not while an App, Inspect or the search panel is open, and never while typing.
 * Pressing it is an ordinary first gesture: sound still starts behind it, just silently.
 * Classic script; mount(el) runs from desk3d.js mount.
 */
(function () {
  'use strict';

  var GLYPH =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path class="desk3d__mute-body" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>' +
      '<path class="desk3d__mute-waves" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>' +
      '<path class="desk3d__mute-slash" d="M3.5 3.5l17 17"/>' +
    '</svg>';

  var button = null;

  function mount(desk) {
    if (button) return;
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'desk3d__mute';
    button.setAttribute('aria-label', 'Mute sound');
    button.innerHTML = GLYPH;
    button.addEventListener('click', toggle);
    desk.appendChild(button);
    window.addEventListener('keydown', onKey);
    sync();
  }

  function toggle() {
    NOEL.audio.setMuted(!NOEL.audio.muted());
    sync();
  }

  function sync() {
    if (!button) return;
    var on = NOEL.audio.muted();
    button.setAttribute('aria-pressed', String(on));
    button.classList.toggle('is-muted', on);
  }

  function onKey(e) {
    if ((e.key !== 'm' && e.key !== 'M') || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    var el = document.activeElement;
    var typing = !!el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable);
    if (typing || NOEL.fullscreen.isOpen() || NOEL.desk3d.inspect.current() || NOEL.desk3d.search.isOpen()) return;
    e.preventDefault();
    toggle();
  }

  NOEL.desk3d.mute = { mount: mount, toggle: toggle };
})();
