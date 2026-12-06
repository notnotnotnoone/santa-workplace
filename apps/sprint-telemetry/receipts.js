/*
 * apps/sprint-telemetry/receipts.js
 * The judges' Receipts drawer: a sheet of archival paper that slides in from the right with plain tables of where
 * every number on stage comes from. It is the only place dev detail and small type (14px and up) live.
 *
 *   STX.receipts.mount(root, show, api, opts?) -> { open(), close(), isOpen() }
 *
 * The drawer is built generically from the Show (see data.js): show.receipts rows grouped by `group`, the constants
 * used, the model roster (OVR "unverified" when null), the people table, re-run flags and the commit-history
 * un-squash numbers. Rows it does not know about still render, so new receipts from data.js need no change here.
 * With no Show it renders an honest "No telemetry data loaded" sheet.
 *
 * A quiet "Receipts" pill sits in the bottom-left corner (always present; opts.pill === false hides it, as the phone
 * poster draws its own button). opts.full makes the drawer full-width (phones). Escape is routed by app.js: it calls
 * close() and swallows the key only while the drawer is open.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};

  /* The order groups appear in; any group data.js adds later follows, in the order it first appears. */
  var GROUP_ORDER = ['Scale', 'Swarm', 'Code', 'Models', 'People', 'Method'];

  /* Fixed constants the show uses (verbatim from the design spec). Each is shown unless a receipts row already
   * covers it (matched on its label), so nothing is listed twice. */
  function constantsFor(show) {
    var b = (show && show.baseline) || {};
    return [
      { label: 'One AI-built web page (the baseline)', value: fmtNum(b.tokens) + ' tokens',
        basis: fmtNum(b.lines) + ' lines, ' + fmtNum(b.chars) + ' characters (HTML + chat wrapper), measured by Daniel in issue #40.',
        match: /baseline|web ?page|website/i },
      { label: 'The Harry Potter series', value: '1,440,000 tokens', basis: 'All 7 books.', match: /harry|potter|series/i },
      { label: 'Words per token', value: '0.75', basis: 'Standard rule of thumb for English text.', match: /words? per token/i },
      { label: 'Words per printed page', value: '250', basis: 'A typical printed book page.', match: /per (printed )?page/i },
      { label: 'Thickness of one sheet', value: '0.1 mm', basis: 'Ordinary printer paper.', match: /sheet|thick/i },
      { label: 'Words written', value: 'Output tokens only', basis: 'Input, cache and thinking reads are not counted as writing.',
        match: /words (the ai )?(written|wrote)/i }
    ];
  }

  /* ---------------------------------------------------------------- formatting (pure, exported for tests) */

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function fmtNum(v, digits) {
    if (!isNum(v)) return '—';
    var d = digits == null ? (Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : 2) : digits;
    return v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  }

  function fmtUSD(v) {
    if (!isNum(v)) return '—';
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtPct(v) {
    if (!isNum(v)) return '—';
    return (v * 100).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
  }

  /* Any receipts value: numbers get grouping, strings pass through, nothing becomes an em dash. */
  function fmtValue(v) {
    if (v == null || v === '') return '—';
    if (typeof v === 'number') return fmtNum(v);
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    return String(v);
  }

  function fmtDate(t) {
    if (!isNum(t)) return '—';
    var d = new Date(t);
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  /* Rows -> [{ group, rows }] in GROUP_ORDER, then any unknown groups in first-seen order. */
  function groupRows(rows) {
    var map = {};
    var order = [];
    (rows || []).forEach(function (r) {
      if (!r) return;
      var g = r.group || 'Other';
      if (!map[g]) { map[g] = []; order.push(g); }
      map[g].push(r);
    });
    order.sort(function (a, b) {
      var ia = GROUP_ORDER.indexOf(a);
      var ib = GROUP_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return order.indexOf(a) - order.indexOf(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return order.map(function (g) { return { group: g, rows: map[g] }; });
  }

  /* Re-run flags with identical reasons are merged: [{ names: [..], reasons: [..] }]. */
  function mergeFlags(flags, people) {
    var nameOf = {};
    (people || []).forEach(function (p) { if (p) nameOf[p.id] = p.name || p.id; });
    var byKey = {};
    var out = [];
    (flags || []).forEach(function (f) {
      if (!f) return;
      var id = typeof f.person === 'object' && f.person ? f.person.id : f.person;
      var reasons = (f.reasons || []).filter(Boolean);
      var key = reasons.join('\n');
      if (!byKey[key]) { byKey[key] = { names: [], reasons: reasons }; out.push(byKey[key]); }
      byKey[key].names.push(nameOf[id] || String(id));
    });
    return out;
  }

  /* ---------------------------------------------------------------- DOM helpers */

  function reEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var ICON_RECEIPT =
    '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M3.5 1.5h9v13l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1z" fill="none" stroke="currentColor" ' +
    'stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M5.5 5h5M5.5 7.5h5M5.5 10h3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';

  var ICON_CLOSE =
    '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

  function section(title, inner, note) {
    return '<section class="stx-rc-section">' +
      '<h3 class="stx-rc-h">' + esc(title) + '</h3>' +
      (note ? '<p class="stx-rc-note">' + esc(note) + '</p>' : '') +
      inner + '</section>';
  }

  /* label / value with the basis on its own line underneath: the receipt line. */
  function ledger(rows) {
    return '<table class="stx-rc-ledger">' + rows.map(function (r) {
      var value = fmtValue(r.value);
      // A short value sits on the right like a till total; a long one gets its own line under the label.
      var head = value.length > 24
        ? '<tr><th scope="row" colspan="2">' + esc(r.label) + '</th></tr>' +
          '<tr class="stx-rc-long"><td colspan="2">' + esc(value) + '</td></tr>'
        : '<tr><th scope="row">' + esc(r.label) + '</th><td class="stx-rc-num">' + esc(value) + '</td></tr>';
      return '<tbody class="stx-rc-entry">' + head +
        (r.basis ? '<tr class="stx-rc-basis"><td colspan="2">' + esc(r.basis) + '</td></tr>' : '') + '</tbody>';
    }).join('') + '</table>';
  }

  function modelsTable(models, nameOfModel) {
    if (!models || !models.length) return '<p class="stx-rc-empty">No model data.</p>';
    var head = '<thead><tr><th scope="col">#</th><th scope="col">Model</th>' +
      '<th scope="col" class="stx-rc-num">File edits</th><th scope="col" class="stx-rc-num">Share</th>' +
      '<th scope="col" class="stx-rc-num">API value</th><th scope="col" class="stx-rc-num">OVR</th></tr></thead>';
    var body = models.map(function (m) {
      var ovr = isNum(m.ovr)
        ? fmtNum(m.ovr, 0) + (m.ovrSource ? '<span class="stx-rc-sub">' + esc(m.ovrSource) + '</span>' : '')
        : '—<span class="stx-rc-sub">unverified</span>';
      return '<tr><td class="stx-rc-rank">' + esc(fmtNum(m.rank, 0)) + '</td>' +
        '<th scope="row">' + esc(m.name || nameOfModel(m.id)) + '</th>' +
        '<td class="stx-rc-num">' + esc(fmtNum(m.fileEdits, 0)) + '</td>' +
        '<td class="stx-rc-num">' + esc(fmtPct(m.editShare)) + '</td>' +
        '<td class="stx-rc-num">' + esc(fmtUSD(m.costUSD)) + '</td>' +
        '<td class="stx-rc-num stx-rc-ovr">' + ovr + '</td></tr>';
    }).join('');
    return '<div class="stx-rc-scroll"><table class="stx-rc-grid">' + head + '<tbody>' + body + '</tbody></table></div>';
  }

  /* People as columns, measures as rows: four names fit a narrow sheet far better than nine measures would. */
  function peopleTable(people, flagged, nameOfModel) {
    if (!people || !people.length) return '<p class="stx-rc-empty">No people data.</p>';
    function ai(p, v) { return p.hasStats ? v : '—'; }
    var measures = [
      ['Commits', function (p) { return fmtNum(p.commits, 0); }],
      ['PRs merged', function (p) { return fmtNum(p.prsMerged, 0); }],
      ['Lines added', function (p) { return fmtNum(p.linesAdded, 0); }],
      ['Active hours', function (p) { return fmtNum(p.activeHours, 1); }],
      ['Tokens directed', function (p) { return ai(p, fmtNum(p.tokens, 0)); }],
      ['API value', function (p) { return ai(p, fmtUSD(p.apiUSD)); }],
      ['Words typed', function (p) { return ai(p, fmtNum(p.wordsTyped, 0)); }],
      ['Lines per word', function (p) { return ai(p, fmtNum(p.linesPerWord, 2)); }],
      ['Top model', function (p) { return ai(p, p.topModel ? nameOfModel(p.topModel) : '—'); }],
      ['Signature app', function (p) { return p.signatureApp || '—'; }],
      ['AI stats', function (p) { return p.hasStats ? 'Yes' : 'Not yet'; }],
      ['Needs re-run', function (p) { return flagged[p.id] ? 'Yes' : 'No'; }]
    ];
    var head = '<thead><tr><td></td>' + people.map(function (p) {
      return '<th scope="col" class="stx-rc-num">' + esc(p.name || p.id) + '</th>';
    }).join('') + '</tr></thead>';
    var body = measures.map(function (m) {
      return '<tr><th scope="row">' + esc(m[0]) + '</th>' + people.map(function (p) {
        return '<td class="stx-rc-num">' + esc(m[1](p)) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="stx-rc-scroll"><table class="stx-rc-grid stx-rc-people">' + head + '<tbody>' + body +
      '</tbody></table></div>';
  }

  function flagsBlock(merged) {
    if (!merged.length) return '<p class="stx-rc-empty">Nobody needs to re-run the tracker.</p>';
    return merged.map(function (f) {
      return '<div class="stx-rc-flag"><p class="stx-rc-flag-who">' + esc(f.names.join(', ')) + '</p>' +
        '<ul>' + f.reasons.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul></div>';
    }).join('');
  }

  /* The un-squash numbers. They come from the Show when data.js provides them, else straight from the loaded data
   * file's meta.history (verbatim, no arithmetic), and are skipped when a receipts row already covers them. */
  function historyRows(show, rows) {
    var covered = (rows || []).some(function (r) { return r && /squash/i.test(String(r.label) + ' ' + String(r.basis)); });
    if (covered) return null;
    var T = window.SANTA_TELEMETRY;
    var h = show.history || (T && T.meta && T.meta.history);
    if (!h || typeof h !== 'object') return null;
    var out = [];
    if (isNum(h.commitsSeen)) out.push({ label: 'Commits seen across all branches', value: h.commitsSeen });
    if (isNum(h.squashCopiesDropped)) {
      out.push({ label: 'Squash-merge copies dropped', value: h.squashCopiesDropped,
        basis: 'A squash merge copies a branch\'s work into one new commit on main; the copy is not counted twice.' });
    }
    if (isNum(h.commitsCounted)) out.push({ label: 'Commits counted', value: h.commitsCounted });
    if (isNum(h.refsWalked)) out.push({ label: 'Branches and refs walked', value: h.refsWalked });
    if (typeof h.mainOnly === 'boolean') {
      out.push({ label: 'History scope', value: h.mainOnly ? 'Main branch only' : 'Every branch' });
    }
    return out.length ? out : null;
  }

  function buildSheet(show) {
    if (!show) {
      return '<div class="stx-rc-nodata"><p class="stx-rc-nodata-title">No telemetry data loaded</p>' +
        '<p>The show has nothing to stand on yet. Run <span class="stx-rc-code">telemetry/run</span> on a computer ' +
        'that did the work, then reopen this app.</p></div>';
    }
    var STXN = (STX.NAMES && STX.NAMES.models) || {};
    var models = show.models || [];
    function nameOfModel(id) {
      for (var i = 0; i < models.length; i++) if (models[i] && models[i].id === id) return models[i].name || id;
      return STXN[id] || String(id);
    }
    var rows = show.receipts || [];
    var people = show.people || [];
    var html = '';

    /* The Models and People sections lead with real tables. Receipt rows that only repeat one table line (their
     * label names a model in the table, or starts with a person's name) are left out; every other row stays. */
    var modelNames = models.map(function (m) { return m && (m.name || nameOfModel(m.id)); }).filter(Boolean);
    var personNames = people.map(function (p) { return p && (p.name || p.id); }).filter(Boolean);
    function repeatsModel(r) {
      return modelNames.some(function (n) { return new RegExp('^#?\\d*\\s*' + reEsc(n) + '$', 'i').test(String(r.label).trim()); });
    }
    function repeatsPerson(r) {
      return personNames.some(function (n) { return new RegExp('^' + reEsc(n) + '\\b', 'i').test(String(r.label).trim()); });
    }
    var flagged = {};
    (show.flags || []).forEach(function (f) {
      if (f) flagged[typeof f.person === 'object' && f.person ? f.person.id : f.person] = true;
    });
    var modelsBlock = modelsTable(models, nameOfModel);
    var peopleBlock = peopleTable(people, flagged, nameOfModel) +
      '<h4 class="stx-rc-h4">Waiting on a re-run</h4>' + flagsBlock(mergeFlags(show.flags, people));

    var groups = groupRows(rows);
    groups.forEach(function (g) {
      var inner;
      if (g.group === 'Models') {
        var restM = g.rows.filter(function (r) { return !repeatsModel(r); });
        inner = modelsBlock + (restM.length ? ledger(restM) : '');
      } else if (g.group === 'People') {
        var restP = g.rows.filter(function (r) { return !repeatsPerson(r); });
        inner = peopleBlock + (restP.length ? ledger(restP) : '');
      } else {
        inner = ledger(g.rows);
      }
      html += section(g.group, inner);
    });
    var hasGroup = function (name) { return groups.some(function (g) { return g.group === name; }); };
    if (!hasGroup('Models')) html += section('Models', modelsBlock);
    if (!hasGroup('People')) html += section('People', peopleBlock);

    var hist = historyRows(show, rows);
    if (hist) html += section('Commit history', ledger(hist));

    var consts = constantsFor(show).filter(function (c) {
      return !rows.some(function (r) { return r && c.match.test(String(r.label)); });
    });
    if (consts.length) html += section('Constants used', ledger(consts));

    return html;
  }

  function sprintLine(show) {
    if (!show || !show.sprint) return '';
    return 'Sprint: ' + fmtDate(show.sprint.start) + ' to ' + fmtDate(show.sprint.end) + ', local time.';
  }

  /* ---------------------------------------------------------------- mount */

  function mount(root, show, api, opts) {
    opts = opts || {};
    var ctx = api && api.ctx;
    var reduced = !!(ctx && ctx.env && ctx.env.reducedMotion);

    var wrap = document.createElement('div');
    wrap.className = 'stx-rc' + (opts.full ? ' stx-rc--full' : '') + (reduced ? ' stx-rc--still' : '');
    wrap.innerHTML =
      (opts.pill === false ? '' :
        '<button type="button" class="stx-rc-pill" aria-haspopup="dialog" aria-expanded="false">' +
        ICON_RECEIPT + '<span>Receipts</span></button>') +
      '<div class="stx-rc-scrim" aria-hidden="true"></div>' +
      '<aside class="stx-rc-drawer" role="dialog" aria-modal="false" aria-label="Receipts" tabindex="-1" inert>' +
      '<div class="stx-rc-paper">' +
      '<header class="stx-rc-head"><h2 class="stx-rc-title">Receipts</h2>' +
      '<button type="button" class="stx-rc-close" aria-label="Close receipts">' + ICON_CLOSE + '</button></header>' +
      '<p class="stx-rc-lede">Where every number in the show comes from.' +
      (show && show.sprint ? '<br>' + esc(sprintLine(show)) : '') + '</p>' +
      '<div class="stx-rc-body">' + buildSheet(show) + '</div>' +
      '<p class="stx-rc-foot">Missing numbers show as —. Nothing here is estimated by hand.</p>' +
      '</div></aside>';
    root.appendChild(wrap);

    var pill = wrap.querySelector('.stx-rc-pill');
    var drawer = wrap.querySelector('.stx-rc-drawer');
    var scrim = wrap.querySelector('.stx-rc-scrim');
    var closeBtn = wrap.querySelector('.stx-rc-close');
    var openState = false;
    var openedByKeyboard = false;
    var returnFocus = null; // what had focus before the drawer opened (the desk's stage, usually)

    /* Element listeners via ctx.on when we have a ctx (desk), else plain ones on our own elements (phone). */
    function listen(el, type, fn) {
      if (ctx && typeof ctx.on === 'function') ctx.on(el, type, fn);
      else el.addEventListener(type, fn);
    }

    function open() {
      if (openState) return;
      openState = true;
      var was = document.activeElement;
      returnFocus = was && was !== document.body && was !== pill && !wrap.contains(was) ? was : null;
      drawer.removeAttribute('inert');
      wrap.setAttribute('data-open', '');
      if (pill) pill.setAttribute('aria-expanded', 'true');
      try { drawer.focus({ preventScroll: true }); } catch (e) { drawer.focus(); }
    }
    function close() {
      if (!openState) return;
      openState = false;
      wrap.removeAttribute('data-open');
      if (pill) pill.setAttribute('aria-expanded', 'false');
      var had = drawer.contains(document.activeElement);
      drawer.setAttribute('inert', '');
      // Hand focus back to the pill only for keyboard users (otherwise the presenter's Space would press it); else
      // to whatever had it before, so the desk's own keys (Escape puts the app down) keep working.
      if (!had) return;
      if (pill && openedByKeyboard) pill.focus();
      else if (returnFocus && returnFocus.isConnected) {
        try { returnFocus.focus({ preventScroll: true }); } catch (e) { returnFocus.focus(); }
      } else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      returnFocus = null;
    }

    if (pill) {
      // A mouse press does not move focus to the pill, so the presenter's Space never presses it by accident.
      listen(pill, 'mousedown', function (e) { e.preventDefault(); });
      listen(pill, 'click', function (e) {
        openedByKeyboard = e.detail === 0; // detail is 0 for Enter/Space activations
        if (openState) close(); else open();
      });
    }
    listen(closeBtn, 'click', close);
    listen(scrim, 'click', close);

    /* Keys pressed inside the drawer (Space, arrows, Page Up/Down) scroll it instead of moving the show on.
     * Escape is handled right here, before the classic desk's document listener (which closes the focused window)
     * can see it; app.js then sees defaultPrevented and leaves it alone. Focus is only ever in the drawer while it
     * is open, so this swallows Escape only when Receipts was open. */
    listen(drawer, 'keydown', function (e) {
      if (e.key === 'Escape') {
        if (openState) { e.preventDefault(); close(); }
        return;
      }
      e.stopPropagation();
    });

    function remove() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    if (ctx && typeof ctx.cleanup === 'function') ctx.cleanup(remove);

    return {
      open: function (byKeyboard) { openedByKeyboard = !!byKeyboard; open(); },
      close: close,
      isOpen: function () { return openState; }
    };
  }

  STX.receipts = {
    mount: mount,
    // Pure helpers, exposed for tests.
    fmtValue: fmtValue,
    fmtNum: fmtNum,
    groupRows: groupRows,
    mergeFlags: mergeFlags
  };
})();
