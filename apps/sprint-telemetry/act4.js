/*
 * apps/sprint-telemetry/act4.js
 * Act IV, "The Starting Lineup & The 4 Directors". Three cues:
 *
 *   0  The AI starting lineup: five collector cards, ranked by file edits credited. They deal in face down and flip
 *      from #5 to #1; the MVP (the black-and-gold card, in the middle) turns last. Each card: rank, an OVR badge
 *      (from model-scores.js; "OVR —" + "unverified" while empty), a field of tally marks (one per file edit), the
 *      share of file edits, and what the model cost over the sprint ("$297 of compute").
 *   1  The four directors: one clapperboard card per person. One human word ("gimme", the first word of the Act 0
 *      prompt) is typed, then bursts into the team's words of AI work per human word (directorLeverage, x 0.75
 *      words per token). Each card then answers with its own ripple and its own lines of code per word typed
 *      (person.linesPerWord, drawn literally: 2.5 lines is two and a half code lines). No stats = no shockwave.
 *   2  The closing poster: the three biggest numbers over calm ASCII. The lower-right third stays empty (stage-live's
 *      GEM vs SLOP goes there) and the bottom-left corner stays clear for the Receipts pill.
 *
 * Everything is laid out on a 1280 x 800 artboard in CSS (act4.css, unit --u), scaled to the stage, so it holds at
 * any size or aspect. Words and numbers are DOM; the only canvas drawing is the word burst on cue 1.
 * enter(cue, dir) rebuilds the cue's scene: dir 1 / 0 plays it, dir -1 (and reduced motion) shows it settled.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};
  STX.acts = STX.acts || {};

  var WORDS_PER_TOKEN = 0.75;  // spec constant (Receipts lists it)
  var TICK_COLS = 30;          // the tally field on each model card: 30 x 16 marks at most
  var TICK_ROWS = 16;
  var FIELD_W = 180;           // field size in artboard units (matches act4.css)
  var FIELD_H = 112;
  var MAX_BARS = 6;            // code lines drawn per director card before they compress
  var BURST_CAP = 400;         // word-bars drawn in the burst at most

  /* ------------------------------------------------------------------ pure helpers (tested in node) */

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* "Claude Opus 5.5" -> { brand: 'Claude', model: 'Opus 5.5' }; "Gemini 4 Neon High" -> { 'Gemini 4', 'Neon High' }. */
  function splitName(name) {
    var s = String(name == null ? '' : name).trim();
    if (!s) return { brand: '', model: '—' };
    var m = /^(Claude|Gemini(?:\s+\d+(?:\.\d+)?)?|GPT[-\s]?[\w.]+|Grok(?:\s+\d+(?:\.\d+)?)?|Llama(?:\s+\d+(?:\.\d+)?)?)\s+(.+)$/i.exec(s);
    if (m) return { brand: m[1], model: m[2] };
    var sp = s.indexOf(' ');
    return sp > 0 ? { brand: s.slice(0, sp), model: s.slice(sp + 1) } : { brand: '', model: s };
  }

  /* 0.6017 -> '60%', 0.0733 -> '7.3%', 0.004 -> '0.4%'. */
  function fmtShare(v) {
    if (!isNum(v)) return '—';
    var p = v * 100;
    if (p >= 9.95) return Math.round(p) + '%';
    return (Math.round(p * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';
  }

  /* Whole dollars; cents only under a dollar. */
  function fmtUSD(v) {
    if (!isNum(v)) return '—';
    if (Math.abs(v) < 1) return '$' + v.toFixed(2);
    return '$' + Math.round(v).toLocaleString('en-US');
  }

  /* 676131228 -> '676M', 30910822 -> '30.9M', 1.2e9 -> '1.2B', 51234 -> '51K'. */
  function fmtShort(v) {
    if (!isNum(v)) return '—';
    var a = Math.abs(v);
    function unit(div, suf) {
      var x = v / div;
      return (Math.abs(x) >= 100 ? Math.round(x) : (Math.round(x * 10) / 10)).toString() + suf;
    }
    if (a >= 1e9) return unit(1e9, 'B');
    if (a >= 1e6) return unit(1e6, 'M');
    if (a >= 1e4) return unit(1e3, 'K');
    return Math.round(v).toLocaleString('en-US');
  }

  function fmtInt(v) { return isNum(v) ? Math.round(v).toLocaleString('en-US') : '—'; }

  function fmtOne(v) { return isNum(v) ? (Math.round(v * 10) / 10).toFixed(1) : '—'; }

  /* Where each rank stands, left to right: the MVP in the middle, then alternating outward (4 2 1 3 5). */
  function lineupOrder(n) {
    var out = [];
    for (var r = 1; r <= n; r++) {
      if (r === 1) out.push(1);
      else if (r % 2 === 0) out.unshift(r);
      else out.push(r);
    }
    return out;
  }

  /* One tally mark per file edit while the biggest card fits in the field; beyond that one mark stands for k
   * edits, the same k on every card so they stay comparable. */
  function editsPerTick(models) {
    var max = 0;
    (models || []).forEach(function (m) { if (isNum(m.fileEdits) && m.fileEdits > max) max = m.fileEdits; });
    return Math.max(1, Math.ceil(max / (TICK_COLS * TICK_ROWS)));
  }

  /* The tally field: marks fill from the bottom row up, left to right; the empty places stay as faint dots, so a
   * small card reads as a nearly empty sheet rather than a blank. Returns { marks, dots } SVG path data. */
  function tickPaths(count) {
    var cap = TICK_COLS * TICK_ROWS;
    var n = Math.max(0, Math.min(cap, Math.round(count) || 0));
    var cw = FIELD_W / TICK_COLS;
    var ch = FIELD_H / TICK_ROWS;
    var h = ch * 0.74;
    var marks = [];
    var dots = [];
    for (var i = 0; i < cap; i++) {
      var col = i % TICK_COLS;
      var row = Math.floor(i / TICK_COLS);
      var x = (col + 0.5) * cw;
      var y = FIELD_H - (row + 0.5) * ch;
      if (i < n) marks.push('M' + x.toFixed(2) + ' ' + (y + h / 2).toFixed(2) + 'v-' + h.toFixed(2));
      else dots.push('M' + x.toFixed(2) + ' ' + y.toFixed(2) + 'h0');
    }
    return { marks: marks.join(''), dots: dots.join('') };
  }
  function tickPath(count) { return tickPaths(count).marks; }

  /* Words of AI work per human word typed: AI output tokens per word x 0.75 words per token. */
  function aiWordsPerWord(dl) {
    if (!dl || !isNum(dl.aiTokensPerWord) || dl.aiTokensPerWord <= 0) return null;
    return Math.round(dl.aiTokensPerWord * WORDS_PER_TOKEN);
  }

  /* Lines of code per word as bars: 2.53 -> [1, 1, 0.53]. Past MAX_BARS lines each bar stands for k lines. */
  function barsFor(lpw) {
    if (!isNum(lpw) || lpw <= 0) return { bars: [], per: 1 };
    var per = Math.max(1, Math.ceil(lpw / MAX_BARS));
    var v = lpw / per;
    var bars = [];
    while (v > 0.001 && bars.length < MAX_BARS) {
      bars.push(Math.min(1, v));
      v -= 1;
    }
    return { bars: bars, per: per };
  }

  /* Ripple rings for a person: one per started line of code, 1..4. */
  function ringsFor(lpw) {
    if (!isNum(lpw) || lpw <= 0) return 0;
    return Math.max(1, Math.min(4, Math.ceil(lpw)));
  }

  /* The first word of the Act 0 prompt: the one human word. */
  function humanWord(baseline) {
    var p = baseline && typeof baseline.prompt === 'string' ? baseline.prompt : '';
    var m = /[A-Za-z']+/.exec(p);
    return m ? m[0].toLowerCase() : 'go';
  }

  function dateSpan(sprint) {
    if (!sprint || !isNum(sprint.start) || !isNum(sprint.end)) return '';
    var a = new Date(sprint.start);
    var b = new Date(sprint.end);
    var md = { month: 'long', day: 'numeric' };
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
      return a.toLocaleDateString('en-US', md) + ' to ' + b.getDate() + ', ' + b.getFullYear();
    }
    return a.toLocaleDateString('en-US', md) + ' to ' + b.toLocaleDateString('en-US', md) + ', ' + b.getFullYear();
  }

  /* Small seeded random, so the burst and card backs look the same every time. */
  function seeded(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  /* The card back: a block of graphite characters, the same family as the stage backdrop. */
  function backPattern(rows, cols) {
    var ramp = ' .:-=+*';
    var out = [];
    for (var y = 0; y < rows; y++) {
      var line = '';
      for (var x = 0; x < cols; x++) {
        var v = Math.sin(x * 0.42 + y * 0.31) * 0.5 + Math.sin(x * 0.11 - y * 0.57) * 0.5;
        var k = Math.floor((v + 1) / 2 * ramp.length);
        line += ramp.charAt(Math.max(0, Math.min(ramp.length - 1, k)));
      }
      out.push(line);
    }
    return out.join('\n');
  }

  /* ------------------------------------------------------------------ markup */

  var SVG_ARROW = '<svg class="stx-a4-arrow" viewBox="0 0 64 24" aria-hidden="true" focusable="false">' +
    '<path d="M2 12h56M48 3l10 9-10 9" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SVG_CHIP = '<svg class="stx-a4-chip" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<rect x="6" y="6" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" stroke="currentColor" ' +
    'stroke-width="1.6" stroke-linecap="round"/></svg>';
  var SVG_EMBLEM = '<svg class="stx-a4-emblem" viewBox="0 0 80 80" aria-hidden="true" focusable="false">' +
    '<circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
    '<circle cx="40" cy="40" r="30" fill="none" stroke="currentColor" stroke-width="0.8"/>' +
    '<path d="M40 22v36M24.4 31l31.2 18M24.4 49l31.2-18" stroke="currentColor" stroke-width="3" ' +
    'stroke-linecap="round"/></svg>';

  function modelCard(m, perTick, backText) {
    var name = splitName(m.name);
    var mvp = m.rank === 1;
    var hasOvr = isNum(m.ovr);
    var ticks = isNum(m.fileEdits) ? Math.round(m.fileEdits / perTick) : 0;
    var tp = tickPaths(ticks);
    return '<div class="stx-a4-slot' + (mvp ? ' is-mvp' : '') + '" data-rank="' + m.rank + '">' +
      '<div class="stx-a4-mc">' +
      '<div class="stx-a4-flip">' +
      '<div class="stx-a4-face stx-a4-front">' +
      '<div class="stx-a4-top">' +
      '<div class="stx-a4-rank"><span class="stx-a4-hash">#</span><span class="stx-a4-rnum">' + m.rank + '</span>' +
      (mvp ? '<span class="stx-a4-mvp">MVP</span>' : '') + '</div>' +
      '<div class="stx-a4-ovr' + (hasOvr ? '' : ' is-unverified') + '">' +
      '<span class="stx-a4-ovr-ring"><span class="stx-a4-ovr-k">OVR</span>' +
      '<span class="stx-a4-ovr-v">' + (hasOvr ? esc(Math.round(m.ovr)) : '—') + '</span></span>' +
      (hasOvr ? '' : '<span class="stx-a4-ovr-note">unverified</span>') + '</div>' +
      '</div>' +
      '<div class="stx-a4-field"><svg viewBox="0 0 ' + FIELD_W + ' ' + FIELD_H + '" aria-hidden="true" focusable="false">' +
      '<path class="stx-a4-dots" d="' + tp.dots + '"/><path class="stx-a4-marks" d="' + tp.marks + '"/></svg>' +
      '<div class="stx-a4-cover" aria-hidden="true"></div></div>' +
      '<div class="stx-a4-share"><span class="stx-a4-share-n">' + fmtShare(m.editShare) + '</span>' +
      '<span class="stx-a4-share-l">of file edits</span></div>' +
      '<div class="stx-a4-name">' + (name.brand ? '<span class="stx-a4-brand">' + esc(name.brand) + '</span>' : '') +
      '<span class="stx-a4-model">' + esc(name.model) + '</span></div>' +
      '<div class="stx-a4-cost"><span class="stx-a4-cost-n">' + fmtUSD(m.costUSD) + '</span>' +
      '<span class="stx-a4-cost-l">of compute</span></div>' +
      (mvp ? '<div class="stx-a4-glint" aria-hidden="true"></div>' : '') +
      '</div>' +
      '<div class="stx-a4-face stx-a4-back" aria-hidden="true"><pre>' + backText + '</pre>' + SVG_EMBLEM + '</div>' +
      '</div></div></div>';
  }

  function lineupScene(show) {
    var models = (show && show.models ? show.models : []).filter(function (m) { return m && isNum(m.rank); });
    var byRank = {};
    models.forEach(function (m) { byRank[m.rank] = m; });
    var perTick = editsPerTick(models);
    var back = backPattern(44, 26);
    var html = lineupOrder(models.length).map(function (r) { return byRank[r] ? modelCard(byRank[r], perTick, back) : ''; }).join('');
    if (!html) html = '<p class="stx-a4-empty">—</p>';
    return '<div class="stx-a4-scene stx-a4-lineup"><div class="stx-a4-row">' + html + '</div></div>';
  }

  function stat(value, label, aiField, p) {
    var v = aiField && !p.hasStats ? '—' : value;
    return '<div class="stx-a4-stat"><span class="stx-a4-stat-n">' + esc(v) + '</span>' +
      '<span class="stx-a4-stat-l">' + esc(label) + '</span></div>';
  }

  function directorCard(p, i) {
    var ai = !!p.hasStats;
    var lpw = ai ? p.linesPerWord : null;
    var b = barsFor(lpw);
    var rings = ringsFor(lpw);
    var bars = b.bars.map(function (f, k) {
      // Each code line is three "tokens" of varied width, indented like real code.
      var ind = [0, 1, 2, 1, 0, 1][k % 6];
      return '<div class="stx-a4-bar" style="--f:' + f.toFixed(3) + ';--ind:' + ind + '"><div class="stx-a4-bar-in">' +
        '<i style="--w:' + [22, 30, 18, 26, 34, 20][k % 6] + '"></i><i style="--w:' + [40, 26, 46, 34, 22, 38][k % 6] + '"></i>' +
        '<i style="--w:' + [28, 44, 24, 36, 30, 42][k % 6] + '"></i></div></div>';
    }).join('');
    var ringEls = '';
    for (var r = 0; r < rings; r++) ringEls += '<circle cx="0" cy="0" r="1"/>';
    var lpwText = ai && isNum(lpw) ? fmtOne(lpw) : '—';
    return '<div class="stx-a4-dc' + (ai ? '' : ' is-nostats') + '" data-person="' + esc(p.id) + '" style="--i:' + i + '">' +
      '<div class="stx-a4-slate" aria-hidden="true"><div class="stx-a4-stick"></div><div class="stx-a4-base"></div></div>' +
      '<div class="stx-a4-dc-body">' +
      '<h3 class="stx-a4-dc-name">' + esc(p.name || '—') + '</h3>' +
      (p.signatureApp ? '<p class="stx-a4-dc-app">' + esc(p.signatureApp) + '</p>' : '') +
      '<div class="stx-a4-stats">' +
      stat(fmtShort(p.tokens), 'tokens', true, p) +
      stat(fmtUSD(p.apiUSD), 'API value', true, p) +
      stat(fmtInt(p.commits), 'commits', false, p) +
      stat(fmtOne(p.activeHours), 'hours', false, p) +
      '</div>' +
      '<p class="stx-a4-dc-model">' + SVG_CHIP + '<span>' + esc(ai && p.topModel ? p.topModel : '—') + '</span></p>' +
      '<div class="stx-a4-shock" data-rings="' + rings + '" data-lpw="' + (isNum(lpw) ? lpw : '') + '">' +
      '<svg class="stx-a4-rings" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">' + ringEls + '</svg>' +
      '<div class="stx-a4-shock-row"><span class="stx-a4-wordkey" aria-hidden="true"><i></i></span>' + SVG_ARROW +
      '<span class="stx-a4-lpw-n">' + lpwText + '</span><span class="stx-a4-lpw-l">' + (lpwText === '—' ? '' : 'lines') + '</span></div>' +
      '<div class="stx-a4-bars">' + bars + '</div>' +
      '</div></div></div>';
  }

  function directorsScene(show) {
    var people = show && show.people ? show.people : [];
    var word = humanWord(STX.BASELINE);
    var x = aiWordsPerWord(show && show.directorLeverage);
    var chars = word.split('').map(function (c) { return '<span class="stx-a4-ch">' + esc(c) + '</span>'; }).join('');
    return '<div class="stx-a4-scene stx-a4-directors">' +
      '<div class="stx-a4-lev" data-dim>' +
      '<div class="stx-a4-lev-side stx-a4-lev-in"><span class="stx-a4-lev-word">' +
      '<span class="stx-a4-q">“</span>' + chars + '<span class="stx-a4-caret"></span><span class="stx-a4-q">”</span></span>' +
      '<span class="stx-a4-lev-l">1 human word</span></div>' +
      SVG_ARROW +
      '<div class="stx-a4-lev-side stx-a4-lev-out"><span class="stx-a4-lev-n" data-to="' + (x == null ? '' : x) + '">' +
      (x == null ? '—' : fmtInt(x)) + '</span><span class="stx-a4-lev-l">words of AI work</span></div>' +
      '</div>' +
      '<div class="stx-a4-cast">' + people.map(directorCard).join('') + '</div>' +
      '</div>';
  }

  function posterScene(show) {
    var s = show || {};
    var span = dateSpan(s.sprint);
    return '<div class="stx-a4-scene stx-a4-poster">' +
      '<header class="stx-a4-p-head" data-dim><h2 class="stx-a4-p-title">Workshop Telemetry</h2>' +
      (span ? '<p class="stx-a4-p-when">' + esc(span) + '</p>' : '') + '</header>' +
      '<div class="stx-a4-p-rule" aria-hidden="true"></div>' +
      '<div class="stx-a4-p-fig stx-a4-p-total" data-dim><span class="stx-a4-p-n">' + fmtInt(s.total) + '</span>' +
      '<span class="stx-a4-p-l">tokens of AI work</span></div>' +
      '<div class="stx-a4-p-fig stx-a4-p-books" data-dim><span class="stx-a4-p-n">' + fmtInt(s.books) + '</span>' +
      '<span class="stx-a4-p-l">times through all seven Harry Potter books</span></div>' +
      '<div class="stx-a4-p-fig stx-a4-p-usd" data-dim><span class="stx-a4-p-n">' + fmtUSD(s.apiValueUSD) + '</span>' +
      '<span class="stx-a4-p-l">of AI time, at public API prices</span></div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ the act */

  function mount(layer, api) {
    var ctx = api.ctx;
    var gsap = api.gsap;
    var reduced = !!(ctx && ctx.env && ctx.env.reducedMotion);
    var show = api.show;
    var ascii = api.ascii;
    var sfx = api.sfx;

    var root = document.createElement('div');
    root.className = 'stx-a4';
    root.innerHTML = '<div class="stx-a4-board"></div>';
    layer.appendChild(root);
    var board = root.firstChild;

    var W = layer.clientWidth || 1;
    var H = layer.clientHeight || 1;
    var scene = null;
    var cueNow = -1;
    var ink = { soft: '', gold: '' };
    function readTokens() {
      if (!ctx || typeof ctx.token !== 'function') return;
      ink.soft = ctx.token('--stx-ink-soft') || ink.soft;
      ink.gold = ctx.token('--stx-gold') || ink.gold;
    }
    readTokens();

    /* The word burst (cue 1), drawn on the canvas under the cards. p runs 0..1 via a tracked tween. */
    var burst = { p: 0, on: false, x: 0, y: 0, bars: [] };
    function buildBurst(n) {
      var rnd = seeded(1225);
      var bars = [];
      var count = Math.min(BURST_CAP, n);
      for (var i = 0; i < count; i++) {
        bars.push({
          a: i * 2.39996 + rnd() * 0.3,        // golden angle: an even ring, never a clump
          s: 0.55 + rnd() * 0.45,              // how far it flies
          w: 12 + rnd() * 34,                  // a short word or a long one
          d: rnd() * 0.12                      // tiny launch stagger
        });
      }
      return bars;
    }

    /* One artboard pixel in stage pixels: the same rule as --u in act4.css. */
    function unit() { return Math.max(0.05, Math.min(W / 1280, H / 800, (H / 2 - 62) / 330)); }

    /* An element's box in stage pixels, from layout (ignores the transforms of entrance tweens). */
    function boxOf(el) {
      var x = 0;
      var y = 0;
      var node = el;
      while (node && node !== layer) {
        x += node.offsetLeft;
        y += node.offsetTop;
        node = node.offsetParent;
      }
      return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
    }
    function centerOf(el) {
      var b = boxOf(el);
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }

    function updateDim() {
      if (!scene) { ascii.dim([]); return; }
      var rects = [];
      var els = scene.querySelectorAll('[data-dim], .stx-a4-mc, .stx-a4-dc');
      for (var i = 0; i < els.length; i++) {
        var b = boxOf(els[i]);
        if (b.w && b.h) rects.push(b);
      }
      ascii.dim(rects);
    }

    function clearLeaving() {
      var old = board.querySelectorAll('.stx-a4-scene.is-leaving');
      for (var i = 0; i < old.length; i++) old[i].remove();
    }

    function ripple(el, strength) {
      if (!el) return;
      var c = centerOf(el);
      ascii.ripple(c.x, c.y, strength);
    }

    /* ---------------- cue 0: the lineup */
    function playLineup(tl, u) {
      var slots = Array.prototype.slice.call(scene.querySelectorAll('.stx-a4-slot'));
      if (!slots.length) return;
      var cards = slots.map(function (s) { return s.querySelector('.stx-a4-mc'); });
      var flips = slots.map(function (s) { return s.querySelector('.stx-a4-flip'); });
      var covers = slots.map(function (s) { return s.querySelector('.stx-a4-cover'); });

      tl.set(flips, { rotationY: 180 }, 0);
      tl.set(covers, { scaleY: 1 }, 0);
      tl.from(cards, { y: 140 * u, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07 }, 0.12);

      var order = slots.slice().sort(function (a, b) { return Number(b.dataset.rank) - Number(a.dataset.rank); });
      var t = 1.0;
      order.forEach(function (slot) {
        var i = slots.indexOf(slot);
        var mvp = slot.classList.contains('is-mvp');
        if (mvp) t += 0.38; // a held breath before the MVP turns
        tl.to(flips[i], { rotationY: 0, duration: mvp ? 0.8 : 0.55, ease: 'power3.inOut' }, t);
        // The tally fills from the bottom up: a paper cover over the field slides away (transform only).
        tl.to(covers[i], { scaleY: 0, duration: 0.75, ease: 'power2.out' }, t + 0.35);
        if (mvp) {
          tl.call(function () { sfx.chime(); ripple(cards[i], 0.85); }, null, t + 0.45);
          var glint = slot.querySelector('.stx-a4-glint');
          if (glint) tl.fromTo(glint, { xPercent: -130, opacity: 1 }, { xPercent: 130, opacity: 1, duration: 1.1, ease: 'power2.inOut' }, t + 0.6);
        } else {
          tl.call(function () { ripple(cards[i], 0.3); }, null, t + 0.3);
        }
        t += 0.3;
      });
    }

    /* ---------------- cue 1: the directors */
    function playDirectors(tl, u) {
      var cards = Array.prototype.slice.call(scene.querySelectorAll('.stx-a4-dc'));
      var sticks = cards.map(function (c) { return c.querySelector('.stx-a4-stick'); });
      var chars = scene.querySelectorAll('.stx-a4-ch');
      var caret = scene.querySelector('.stx-a4-caret');
      var word = scene.querySelector('.stx-a4-lev-word');
      var arrow = scene.querySelector('.stx-a4-lev > .stx-a4-arrow');
      var out = scene.querySelector('.stx-a4-lev-out');
      var outN = scene.querySelector('.stx-a4-lev-n');
      var inL = scene.querySelector('.stx-a4-lev-in .stx-a4-lev-l');
      var target = outN && outN.dataset.to ? Number(outN.dataset.to) : null;

      // One human word, typed on an empty stage.
      tl.set([arrow, out], { opacity: 0 }, 0);
      tl.set(caret, { opacity: 1 }, 0);
      tl.from(inL, { opacity: 0, duration: 0.5, ease: 'power2.out' }, 0.1);
      tl.from(chars, { opacity: 0, duration: 0.01, stagger: 0.09 }, 0.4);
      var bang = 0.4 + chars.length * 0.09 + 0.42; // a held beat after the last letter

      // ...and it goes off.
      tl.call(function () {
        if (target) {
          var c = centerOf(word);
          burst.x = c.x;
          burst.y = c.y;
          burst.bars = buildBurst(target);
          burst.on = true;
          burst.p = 0;
          api.track(gsap.to(burst, { p: 1, duration: 2.0, ease: 'power2.out', onComplete: function () { burst.on = false; } }));
        }
        ripple(word, 1);
        sfx.thud();
      }, null, bang);
      tl.to(caret, { opacity: 0, duration: 0.1 }, bang);
      tl.fromTo(word, { scale: 1 }, { scale: 1.08, duration: 0.09, ease: 'power2.out', yoyo: true, repeat: 1 }, bang);
      tl.to(arrow, { opacity: 1, duration: 0.3, ease: 'power2.out' }, bang + 0.1);
      tl.to(out, { opacity: 1, duration: 0.3, ease: 'power2.out' }, bang + 0.15);
      if (target && outN) {
        var counter = { v: 0 };
        tl.call(function () { outN.textContent = '0'; }, null, 0);
        tl.to(counter, {
          v: target, duration: 1.1, ease: 'power3.out',
          onUpdate: function () { outN.textContent = fmtInt(counter.v); }
        }, bang + 0.15);
      }

      // The four directors drop in under it, and their clapper sticks snap shut.
      var land = bang + 0.6;
      tl.from(cards, { y: 110 * u, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.11 }, land);
      tl.from(sticks, { rotation: -24, duration: 0.26, ease: 'power3.in', stagger: 0.11 }, land + 0.34);
      cards.forEach(function (c, i) {
        tl.call(function () { ripple(c.querySelector('.stx-a4-slate'), 0.22); }, null, land + 0.6 + i * 0.11);
      });

      // Each director answers: rings scaled by their lines per word, then the lines themselves.
      var maxLpw = 0;
      cards.forEach(function (c) {
        var v = Number(c.querySelector('.stx-a4-shock').dataset.lpw);
        if (v > maxLpw) maxLpw = v;
      });
      var t0 = land + 0.6 + cards.length * 0.11 + 0.3;
      cards.forEach(function (c, i) {
        var shock = c.querySelector('.stx-a4-shock');
        var lpw = Number(shock.dataset.lpw);
        var row = shock.querySelector('.stx-a4-shock-row');
        var barsIn = shock.querySelectorAll('.stx-a4-bar-in');
        var n = shock.querySelector('.stx-a4-lpw-n');
        var at = t0 + i * 0.24;
        tl.from([n, shock.querySelector('.stx-a4-lpw-l'), shock.querySelector('.stx-a4-arrow')],
          { opacity: 0, duration: 0.35, ease: 'power2.out' }, at + 0.1);
        if (!(lpw > 0)) return; // no stats: no shockwave
        var ratio = maxLpw > 0 ? lpw / maxLpw : 0;
        var circles = shock.querySelectorAll('.stx-a4-rings circle');
        tl.fromTo(circles, { attr: { r: 4 }, opacity: 0.75 },
          { attr: { r: 30 + 70 * ratio }, opacity: 0, duration: 1.1, ease: 'power2.out', stagger: 0.14 }, at);
        tl.call(function () { ripple(row.querySelector('.stx-a4-wordkey'), 0.25 + 0.6 * ratio); }, null, at);
        tl.from(barsIn, { scaleX: 0, duration: 0.42, ease: 'power3.out', stagger: 0.12 }, at + 0.18);
      });
    }

    /* ---------------- cue 2: the poster */
    function playPoster(tl, u) {
      var head = scene.querySelector('.stx-a4-p-head');
      var rule = scene.querySelector('.stx-a4-p-rule');
      var total = scene.querySelector('.stx-a4-p-total');
      var rest = scene.querySelectorAll('.stx-a4-p-books, .stx-a4-p-usd');
      tl.from(head, { opacity: 0, y: 10 * u, duration: 0.9, ease: 'power2.out' }, 0.15);
      tl.from(rule, { scaleX: 0, duration: 1.0, ease: 'power3.inOut' }, 0.3);
      tl.from(total, { opacity: 0, y: 22 * u, filter: 'blur(' + (10 * u).toFixed(1) + 'px)', duration: 1.3, ease: 'power3.out', clearProps: 'filter' }, 0.5);
      tl.from(rest, { opacity: 0, y: 16 * u, duration: 1.0, ease: 'power3.out', stagger: 0.22 }, 1.25);
    }

    var BUILD = [lineupScene, directorsScene, posterScene];
    var PLAY = [playLineup, playDirectors, playPoster];

    function enter(cue, dir) {
      var c = Math.max(0, Math.min(2, cue | 0));
      clearLeaving();
      burst.on = false;
      burst.p = 0;

      var animate = !!gsap && !reduced && dir !== -1;
      var old = scene;
      scene = null;
      if (old) {
        if (animate && cueNow !== c) {
          old.classList.add('is-leaving');
          api.track(gsap.to(old, { opacity: 0, duration: 0.22, ease: 'power1.out', onComplete: function () { old.remove(); } }));
        } else {
          old.remove();
        }
      }
      cueNow = c;

      var holder = document.createElement('div');
      holder.innerHTML = BUILD[c](show);
      scene = holder.firstChild;
      board.appendChild(scene);
      ascii.setMode(c === 2 ? 'calm' : 'breathe');
      updateDim();

      if (animate) {
        var tl = gsap.timeline();
        api.track(tl);
        PLAY[c](tl, unit());
      } else if (gsap && reduced && dir !== -1) {
        api.track(gsap.from(scene, { opacity: 0, duration: 0.45, ease: 'power1.out' }));
      }
    }

    function frame() {
      if (!burst.on || !burst.bars.length || !ink.soft) return;
      var g = api.g;
      var u = unit();
      var R = Math.max(W, H) * 0.7;
      var h = Math.max(2, 6 * u);
      var ox = burst.x - W / 2;
      var oy = burst.y - H / 2;
      // The wave front: one thin gold ring racing out ahead of the words.
      var pf = Math.min(1, burst.p * 1.25);
      if (pf < 1 && ink.gold) {
        var ef = 1 - Math.pow(1 - pf, 3);
        g.globalAlpha = Math.pow(1 - pf, 1.6) * 0.55;
        g.strokeStyle = ink.gold;
        g.lineWidth = Math.max(1, 2.2 * u);
        g.beginPath();
        g.ellipse(ox, oy, 30 * u + ef * R * 1.05, (30 * u + ef * R * 1.05) * 0.82, 0, 0, Math.PI * 2);
        g.stroke();
      }
      // The words: short and long marks, flung out on a ring and fading as they go.
      g.fillStyle = ink.soft;
      for (var i = 0; i < burst.bars.length; i++) {
        var b = burst.bars[i];
        var p = Math.max(0, Math.min(1, (burst.p - b.d) / (1 - b.d)));
        if (p <= 0 || p >= 1) continue;
        var e = 1 - Math.pow(1 - p, 3);
        var d = (26 * u) + e * R * b.s;
        var a = Math.pow(1 - p, 1.25) * 0.8;
        if (a < 0.01) continue;
        g.globalAlpha = a;
        var w = b.w * u;
        g.fillRect(ox + Math.cos(b.a) * d - w / 2, oy + Math.sin(b.a) * d * 0.82 - h / 2, w, h);
      }
      g.globalAlpha = 1;
    }

    function resize(w, h) {
      W = w || W;
      H = h || H;
      readTokens();
      updateDim();
    }

    function destroy() {
      burst.on = false;
      ascii.dim([]);
      root.remove();
    }

    return { enter: enter, frame: frame, resize: resize, destroy: destroy };
  }

  STX.acts.act4 = { id: 'act4', cues: 3, mount: mount };

  /* Exported for the node tests. */
  STX.act4Helpers = {
    splitName: splitName, fmtShare: fmtShare, fmtUSD: fmtUSD, fmtShort: fmtShort, fmtInt: fmtInt, fmtOne: fmtOne,
    lineupOrder: lineupOrder, editsPerTick: editsPerTick, tickPath: tickPath, aiWordsPerWord: aiWordsPerWord,
    barsFor: barsFor, ringsFor: ringsFor, humanWord: humanWord, dateSpan: dateSpan,
    lineupScene: lineupScene, directorsScene: directorsScene, posterScene: posterScene
  };
})();
