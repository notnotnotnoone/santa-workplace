/*
 * apps/sprint-telemetry/phone.js
 * Phones get one still poster instead of the five-act show: the three biggest numbers on cream paper and a
 * Receipts button that opens the same drawer as the laptop, full width.
 *
 *   STX.phone.mount(root, show) -> void
 *
 * app.js calls this in place of the stage when ctx.env.phone is true. Nothing moves on its own and nothing here
 * needs a timer or a window listener; the only listeners are on the poster's own button.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function whole(v) { return isNum(v) ? Math.round(v).toLocaleString('en-US') : '—'; }
  function dollars(v) { return isNum(v) ? '$' + Math.round(v).toLocaleString('en-US') : '—'; }

  function dateSpan(show) {
    var s = show && show.sprint;
    if (!s || !isNum(s.start) || !isNum(s.end)) return '';
    var opt = { month: 'long', day: 'numeric' };
    return new Date(s.start).toLocaleDateString('en-US', opt) + ' to ' + new Date(s.end).toLocaleDateString('en-US', opt);
  }

  /* A still band of graphite ASCII, the same family of characters as the stage backdrop, frozen. Deterministic, so
   * the poster looks the same every time. */
  function asciiBand(rows, cols) {
    var ramp = ' .,:;-~+=*#';
    var out = [];
    for (var y = 0; y < rows; y++) {
      var line = '';
      for (var x = 0; x < cols; x++) {
        var wave = Math.sin(x * 0.31 + y * 0.9) * 0.5 + Math.sin(x * 0.07 - y * 0.4) * 0.5;
        var v = (wave + 1) / 2 * (1 - y / (rows + 1));
        line += ramp.charAt(Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length))));
      }
      out.push(line);
    }
    return out.join('\n');
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function figure(value, label) {
    return '<div class="stx-ph-fig"><p class="stx-ph-num">' + esc(value) + '</p>' +
      '<p class="stx-ph-label">' + esc(label) + '</p></div>';
  }

  function mount(root, show) {
    var span = dateSpan(show);
    root.innerHTML =
      '<div class="stx-ph">' +
      '<pre class="stx-ph-ascii" aria-hidden="true">' + asciiBand(7, 48) + '</pre>' +
      '<header class="stx-ph-head"><h1 class="stx-ph-title">Workshop Telemetry</h1>' +
      (span ? '<p class="stx-ph-when">' + esc(span) + '</p>' : '') + '</header>' +
      '<div class="stx-ph-figs">' +
      figure(whole(show && show.total), 'tokens of AI work') +
      figure(whole(show && show.books), 'times through all seven Harry Potter books') +
      figure(dollars(show && show.apiValueUSD), 'of AI time, at public API prices') +
      '</div>' +
      '<footer class="stx-ph-foot">' +
      '<button type="button" class="stx-ph-receipts" aria-haspopup="dialog">' +
      '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false">' +
      '<path d="M3.5 1.5h9v13l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1z" fill="none" stroke="currentColor" ' +
      'stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M5.5 5h5M5.5 7.5h5M5.5 10h3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>' +
      '<span>Receipts</span></button>' +
      '<p class="stx-ph-note">The full show plays on a laptop.</p>' +
      '</footer></div>';

    var drawer = STX.receipts && typeof STX.receipts.mount === 'function'
      ? STX.receipts.mount(root, show, null, { pill: false, full: true })
      : null;
    var btn = root.querySelector('.stx-ph-receipts');
    if (!drawer) {
      btn.hidden = true;
      return;
    }
    // A listener on the poster's own button: it goes away with the poster's DOM when the app closes.
    btn.addEventListener('click', function () { drawer.open(); });
  }

  STX.phone = { mount: mount };
})();
