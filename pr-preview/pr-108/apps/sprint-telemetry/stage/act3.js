/*
 * apps/sprint-telemetry/act3.js
 * Act III, "Through The Agent's Eyes": a first-person replay of one real Claude Code session (STX.ACT3, from
 * act3-session.js: the Wishlist Globe rebuild). Two cues:
 *
 *   0  The POV sequence (~18 s, plays by itself). The screen is the agent's field of view: a stopwatch that runs the
 *      session's real clock (00:00:00 to the real duration, compressed so each beat lands on its real time), a
 *      HUMAN TOUCHES: 0 counter, and a big shutter word at the bottom. Six cuts, one per real beat:
 *        task    the task card drops in and pins; the stopwatch starts
 *        read    oversized file sheets fan past under a scan bar             READING
 *        write   one code sheet; its real lines type into place              WRITING
 *        fail    the real shader error flashes coral with a bass thud; a red-marker circle on the cause; the fix
 *                lines; the clean re-run                                     TESTING
 *        look    the app in a browser viewport; a viewfinder focuses         LOOKING      -> VISUAL CHECK: OK
 *        review  the view splits; SUB-AGENT: REVIEWER slides in and scans    DELEGATING
 *                (it is never shown approving: its real verdict came later and asked for fixes); then the real
 *                final check PASS -> ALL CHECKS PASSED                       PASSED
 *      While it plays, Space pauses / resumes and Right (or PageDown) jumps to the next beat. Once it has finished
 *      the keys go back to the cue engine.
 *   1  The receipt: the HUD melts away into 1 PROMPT · <minutes> MIN · <steps> STEPS · <humanTouches> HUMAN TOUCHES.
 *
 * Every word on stage is a line from STX.ACT3 (or one of the fixed HUD words above); every number comes from it.
 * Layout: a 1280 x 800 board scaled by --u (act3.css), so it holds at any size; the HUD sits in the stage corners.
 * Everything is DOM; the canvas only carries the shared ASCII backdrop. One GSAP timeline per cue, rebuilt on every
 * enter(); dir -1 shows the cue settled. Under reduced motion nothing slides, blurs or drifts: the beats fade in place.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};
  STX.acts = STX.acts || {};

  var IMG = 'apps/sprint-telemetry/stage/act3-browser.png';
  var SHUTTER = ['READING', 'WRITING', 'TESTING', 'LOOKING', 'DELEGATING', 'PASSED'];
  var KINDS = ['task', 'read', 'write', 'fail', 'look', 'review'];

  /* The sequence, in seconds. Each beat starts at its mark; `pass` is the final check PASS, `end` the hold. */
  var AT = { task: 0, read: 2.6, write: 5.4, fail: 8.4, look: 13.0, review: 15.6, pass: 17.6, end: 18.4 };
  var PIN = 0.6; // the task card pins and the stopwatch starts

  /* ------------------------------------------------------------------ pure helpers (tested in node) */

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /* Seconds -> '01:45:25'. */
  function fmtClock(sec) {
    if (!isNum(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function beatOf(script, kind) {
    var list = script && Array.isArray(script.beats) ? script.beats : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].kind === kind) return list[i];
    return null;
  }

  /*
   * The stopwatch keys: [sequence second, real session second] pairs. It reads 0 until the card pins, then each beat
   * starts on its real time from the log, and it stops on the real duration when the final check passes.
   */
  function clockKeys(script) {
    var start = script ? Date.parse(script.startedAt) : NaN;
    var end = script ? Date.parse(script.endedAt) : NaN;
    if (!isFinite(start) || !isFinite(end) || end <= start) return [[0, 0], [AT.end, 0]];
    var keys = [[0, 0], [PIN, 0]];
    KINDS.slice(1).forEach(function (kind) {
      var b = beatOf(script, kind);
      var t = b ? Date.parse(b.t) : NaN;
      if (isFinite(t) && t >= start && t <= end) keys.push([AT[kind], (t - start) / 1000]);
    });
    keys.push([AT.pass, (end - start) / 1000]);
    keys.push([AT.end, (end - start) / 1000]);
    return keys;
  }

  /* Real session seconds shown at sequence time t (piecewise linear through the keys, never backwards). */
  function realSecondsAt(keys, t) {
    if (!keys.length) return 0;
    if (t <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        var a = keys[i - 1];
        var b = keys[i];
        var span = b[0] - a[0];
        return span > 0 ? a[1] + (b[1] - a[1]) * ((t - a[0]) / span) : b[1];
      }
    }
    return keys[keys.length - 1][1];
  }

  /*
   * Where Right / PageDown jumps to. Playing: the start of the next beat (it plays on from there). Paused: the end of
   * the next beat, fully drawn, so the presenter sees the whole beat while it stays paused. Past the last beat: the end.
   */
  function stepTarget(now, paused) {
    var marks = [AT.read, AT.write, AT.fail, AT.look, AT.review, AT.end];
    for (var i = 0; i < marks.length; i++) {
      if (marks[i] > now + 0.01) {
        if (!paused || i === marks.length - 1) return marks[i];
        return marks[i + 1] - 0.02;
      }
    }
    return AT.end;
  }

  /* "ERROR: 0:141: 'uL' : undeclared identifier" -> { before: 'ERROR: 0:141: ', ident: "'uL'", after: ' : undecl...' }. */
  function splitError(line) {
    var s = String(line == null ? '' : line);
    var m = /'[^']+'/.exec(s);
    if (!m) return { before: s, ident: '', after: '' };
    return { before: s.slice(0, m.index), ident: m[0], after: s.slice(m.index + m[0].length) };
  }

  /* The file the agent fixed for that error: the first "fix <file>:" line after it. */
  function fixFileAfter(lines, index) {
    for (var i = index + 1; i < lines.length; i++) {
      var m = /^fix\s+([^\s:]+):/.exec(lines[i]);
      if (m) return m[1];
    }
    return '';
  }

  /* Deterministic bar widths (40..96 %) for the abstract "text" on a sheet; texture only, never read as data. */
  function barWidths(seed, n) {
    var h = 2166136261;
    var str = String(seed);
    for (var i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    var out = [];
    for (var k = 0; k < n; k++) {
      h = Math.imul(h ^ (h >>> 13), 2246822507) >>> 0;
      out.push(40 + (h % 57));
    }
    return out;
  }

  /* The receipt's four groups, from the script. */
  function receiptGroups(script) {
    var s = script || {};
    return [
      { n: '1', label: 'PROMPT' },
      { n: isNum(s.minutes) ? String(s.minutes) : '—', label: 'MIN' },
      { n: isNum(s.steps) ? s.steps.toLocaleString('en-US') : '—', label: 'STEPS' },
      { n: isNum(s.humanTouches) ? String(s.humanTouches) : '—', label: 'HUMAN TOUCHES', hero: true }
    ];
  }

  /* ------------------------------------------------------------------ markup */

  var SVG_PIN = '<svg class="stx3-pin" viewBox="0 0 40 40" aria-hidden="true">' +
    '<circle cx="20" cy="20" r="11"/><circle class="stx3-pin-hi" cx="16.5" cy="16.5" r="3.2"/></svg>';
  var SVG_PAUSE = '<svg class="stx3-paused" viewBox="0 0 20 20" aria-hidden="true">' +
    '<rect x="4" y="3" width="4" height="14" rx="1"/><rect x="12" y="3" width="4" height="14" rx="1"/></svg>';
  var SVG_CHECK = '<svg class="stx3-check" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M4 12.5l5 5L20 6.5"/></svg>';
  var SVG_EYE = '<svg class="stx3-eyeicon" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var SVG_SEND = '<svg class="stx3-send" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M3 12h15M13 6l6 6-6 6"/></svg>';
  /* A hand-drawn loop: not quite closed, overshooting at the end like a real marker stroke. */
  var SVG_RING = '<svg class="stx3-ring" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">' +
    '<path pathLength="1" d="M150 14C118 2 52 4 22 26 2 41 6 70 40 85c36 15 104 14 138-4 22-12 22-38 4-54C166 13 128 7 96 10"/>' +
    '</svg>';
  var SVG_ARROW = '<svg class="stx3-arrow" viewBox="0 0 80 50" aria-hidden="true">' +
    '<path pathLength="1" d="M72 44C58 40 32 30 14 8M14 8l1 14M14 8l14 4"/></svg>';

  function corner(cls) {
    return '<svg class="stx3-corner ' + cls + '" viewBox="0 0 40 40" aria-hidden="true"><path d="M2 38V2h36"/></svg>';
  }

  function lineClass(line, error) {
    if (/^\$ /.test(line)) return 'is-cmd';
    if ((error && line === error) || /^ERROR\b/.test(line)) return 'is-err';
    if (/^fix\s/.test(line)) return 'is-fix';
    if (/^re-run\b/.test(line)) return 'is-ok';
    return '';
  }

  function typed(text, cls) {
    return '<div class="stx3-line ' + (cls || '') + '"><span class="stx3-type">' + text + '</span>' +
      '<i class="stx3-caret" aria-hidden="true"></i></div>';
  }

  function sceneTask(b, task) {
    var lines = b ? b.lines : [];
    return '<div class="stx3-scene stx3-s-task">' +
      '<div class="stx3-card">' + SVG_PIN + '<p class="stx3-card-text">“' + esc(task) + '”</p></div>' +
      '<div class="stx3-cmds">' + lines.map(function (l) { return typed(esc(l)); }).join('') + '</div>' +
      '</div>';
  }

  function sceneRead(b) {
    var lines = b ? b.lines : [];
    var n = lines.length;
    return '<div class="stx3-scene stx3-s-read"><div class="stx3-sheets">' +
      lines.map(function (name, i) {
        var bars = barWidths(name, 8).map(function (w) { return '<i style="width:' + w + '%"></i>'; }).join('');
        return '<div class="stx3-sheet" style="z-index:' + (i + 1) + '" data-i="' + i + '" data-n="' + n + '">' +
          '<div class="stx3-sheet-name">' + esc(name) + '</div><div class="stx3-bars">' + bars + '</div>' +
          '<div class="stx3-scan"><i></i></div></div>';
      }).join('') +
      '</div></div>';
  }

  function sceneWrite(b) {
    var lines = b ? b.lines.slice() : [];
    var head = lines.length && /\.\w+$/.test(lines[0]) && lines[0].indexOf(' ') < 0 ? lines.shift() : '';
    return '<div class="stx3-scene stx3-s-write"><div class="stx3-paper stx3-code">' +
      (head ? '<div class="stx3-code-head">' + esc(head) + '</div>' : '') +
      lines.map(function (l) { return typed(esc(l)); }).join('') +
      '</div></div>';
  }

  function sceneFail(b) {
    var lines = b ? b.lines : [];
    var error = b && b.error ? b.error : '';
    var marked = false;
    var rows = lines.map(function (l, i) {
      var cls = lineClass(l, error);
      var html;
      if (cls === 'is-err' && !marked && (l === error || !error)) {
        marked = true;
        var parts = splitError(l);
        var file = fixFileAfter(lines, i);
        html = esc(parts.before) +
          (parts.ident ? '<span class="stx3-mark">' + esc(parts.ident) + SVG_RING +
            (file ? '<span class="stx3-note">' + SVG_ARROW + '<span class="stx3-note-text">' + esc(file) +
              '</span></span>' : '') + '</span>' : '') +
          esc(parts.after);
        cls += ' is-hero';
      } else if (cls === 'is-fix') {
        var m = /^(fix\s+[^\s:]+:)(.*)$/.exec(l);
        html = m ? '<span class="stx3-dim">' + esc(m[1]) + '</span>' + esc(m[2]) : esc(l);
      } else if (cls === 'is-ok') {
        html = SVG_CHECK + esc(l);
      } else {
        html = esc(l);
      }
      return typed(html, cls);
    });
    return '<div class="stx3-scene stx3-s-fail"><div class="stx3-paper stx3-term">' + rows.join('') + '</div></div>';
  }

  function sceneLook(b) {
    var lines = b ? b.lines : [];
    var url = '';
    var shots = [];
    lines.forEach(function (l) {
      var m = /^chromium:\s*(.+)$/.exec(l);
      if (m) url = m[1];
      var s = /^look:\s*(.+)$/.exec(l);
      if (s) shots.push(s[1]);
    });
    return '<div class="stx3-scene stx3-s-look">' +
      '<div class="stx3-browser">' +
      '<div class="stx3-chrome"><span class="stx3-chrome-name">chromium</span>' +
      '<span class="stx3-url">' + esc(url) + '</span></div>' +
      '<div class="stx3-viewport"><img class="stx3-shot" src="' + IMG + '" alt="" draggable="false">' +
      '<div class="stx3-reticle">' + corner('is-tl') + corner('is-tr') + corner('is-br') + corner('is-bl') +
      '<i class="stx3-cross"></i></div>' +
      '<div class="stx3-ok">VISUAL CHECK: OK</div></div>' +
      '</div>' +
      '<div class="stx3-shots">' + shots.map(function (s) {
        // The file's own name; the shared "shots/" folder is dropped so four names fit on two rows.
        return '<div class="stx3-shotname">' + SVG_EYE + '<span>' + esc(s.split('/').pop()) + '</span>' + SVG_CHECK +
          '</div>';
      }).join('') + '</div>' +
      '</div>';
  }

  /* The split: the agent's dispatch on the left, the reviewer on the right; the agent's own final check below. */
  function sceneReview(b) {
    var lines = b ? b.lines : [];
    var send = '';
    var rest = [];
    lines.forEach(function (l) {
      if (!send && /^Agent:\s/.test(l)) send = typed(SVG_SEND + esc(l), 'is-send');
      else if (/^\$ /.test(l)) rest.push(typed(esc(l), 'is-cmd'));
      else if (/^PASS\b/.test(l)) rest.push(typed(SVG_CHECK + esc(l), 'is-pass'));
      else rest.push(typed(esc(l)));
    });
    var bars = barWidths('reviewer', 6).map(function (w) { return '<i style="width:' + w + '%"></i>'; }).join('');
    return '<div class="stx3-scene stx3-s-review">' +
      '<div class="stx3-split">' +
      '<div class="stx3-panel stx3-p-agent"><div class="stx3-paper">' + send + '</div></div>' +
      '<div class="stx3-panel stx3-p-rev"><div class="stx3-paper">' +
      '<div class="stx3-rev-head">SUB-AGENT: REVIEWER</div>' +
      '<div class="stx3-bars stx3-rev-bars">' + bars + '<div class="stx3-rev-scan"></div></div>' +
      '</div></div>' +
      '</div>' +
      '<div class="stx3-paper stx3-term stx3-final">' + rest.join('') + '</div>' +
      '</div>';
  }

  function build(script) {
    var s = script || {};
    var groups = receiptGroups(s);
    var touches = isNum(s.humanTouches) ? String(s.humanTouches) : '—';
    var ticks = [AT.task, AT.read, AT.write, AT.fail, AT.look, AT.review].map(function (t) {
      return '<i style="left:' + (t / AT.end * 100).toFixed(2) + '%"></i>';
    }).join('');
    return '<div class="stx3" role="img" aria-label="' + esc((s.source || 'One AI session') + ', replayed') + '">' +
      '<div class="stx3-flash"></div>' +
      '<div class="stx3-frame">' + corner('is-tl') + corner('is-tr') + corner('is-br') + corner('is-bl') + '</div>' +
      '<div class="stx3-hud">' +
      '<div class="stx3-clock">' + SVG_PAUSE + '<span class="stx3-clock-t">00:00:00</span></div>' +
      '<div class="stx3-track">' + ticks + '<b></b></div>' +
      '<div class="stx3-touch">HUMAN TOUCHES: <b>' + esc(touches) + '</b></div>' +
      '</div>' +
      '<div class="stx3-board">' +
      '<div class="stx3-eye"><div class="stx3-vision">' +
      sceneTask(beatOf(s, 'task'), s.task || '') +
      sceneRead(beatOf(s, 'read')) +
      sceneWrite(beatOf(s, 'write')) +
      sceneFail(beatOf(s, 'fail')) +
      sceneLook(beatOf(s, 'look')) +
      sceneReview(beatOf(s, 'review')) +
      '</div></div>' +
      '<div class="stx3-pass">ALL CHECKS PASSED</div>' +
      '<div class="stx3-shutter">' + SHUTTER.map(function (w) {
        return '<span class="stx3-word">' + w + '</span>';
      }).join('') + '</div>' +
      '<div class="stx3-receipt">' + groups.map(function (g, i) {
        return (i ? '<span class="stx3-dot" aria-hidden="true"></span>' : '') +
          '<div class="stx3-group' + (g.hero ? ' is-hero' : '') + '"><b>' + esc(g.n) + '</b><span>' +
          esc(g.label) + '</span></div>';
      }).join('') + '</div>' +
      '</div>' +
      '</div>';
  }

  /* The red-marker label uses the vendored Caveat (vendor/caveat/caveat.js puts it on NOEL_FONTS as a data URL). */
  function ensureCaveat() {
    try {
      var fonts = document.fonts;
      if (!fonts || typeof FontFace !== 'function' || !window.NOEL_FONTS || !window.NOEL_FONTS.caveat) return;
      var has = false;
      fonts.forEach(function (f) { if (/caveat/i.test(f.family)) has = true; });
      if (has) return;
      var face = new FontFace('Caveat', 'url(' + window.NOEL_FONTS.caveat + ') format("woff2")', { weight: '500' });
      fonts.add(face);
      face.load().catch(function () {});
    } catch (e) { /* the label falls back to the serif */ }
  }

  /* ------------------------------------------------------------------ the act */

  function mount(layer, api) {
    var script = STX.ACT3 || null;
    var gsap = api.gsap;
    var ascii = api.ascii;
    var sfx = api.sfx;
    var reduced = !!(api.ctx && api.ctx.env && api.ctx.env.reducedMotion);
    var keys = clockKeys(script);
    function tok(name) { return api.ctx && typeof api.ctx.token === 'function' ? api.ctx.token(name) : ''; }

    ensureCaveat();
    layer.innerHTML = build(script);

    var root = layer.querySelector('.stx3');
    if (reduced) root.classList.add('is-reduced');
    function q(sel) { return root.querySelector(sel); }
    function qa(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

    var el = {
      flash: q('.stx3-flash'), frame: q('.stx3-frame'), clock: q('.stx3-clock'), clockT: q('.stx3-clock-t'),
      track: q('.stx3-track'), dot: q('.stx3-track b'), touch: q('.stx3-touch'), touchN: q('.stx3-touch b'),
      eye: q('.stx3-eye'), vision: q('.stx3-vision'), pass: q('.stx3-pass'), shutter: q('.stx3-shutter'),
      words: qa('.stx3-word'), receipt: q('.stx3-receipt'), groups: qa('.stx3-group'), dots: qa('.stx3-dot'),
      task: q('.stx3-s-task'), card: q('.stx3-card'), pin: q('.stx3-pin'), cmds: qa('.stx3-s-task .stx3-line'),
      read: q('.stx3-s-read'), sheets: qa('.stx3-sheet'),
      write: q('.stx3-s-write'), code: qa('.stx3-s-write .stx3-line'),
      fail: q('.stx3-s-fail'), term: q('.stx3-s-fail .stx3-term'), failLines: qa('.stx3-s-fail .stx3-line'),
      ring: q('.stx3-ring path'), note: q('.stx3-note'), arrow: q('.stx3-arrow path'),
      look: q('.stx3-s-look'), browser: q('.stx3-browser'), shot: q('.stx3-shot'), reticle: q('.stx3-reticle'),
      ok: q('.stx3-ok'), shots: qa('.stx3-shotname'),
      review: q('.stx3-s-review'), split: q('.stx3-split'), agent: q('.stx3-p-agent'), rev: q('.stx3-p-rev'),
      final: q('.stx3-final'),
      revLines: qa('.stx3-s-review .stx3-line')
    };
    var scenes = [el.task, el.read, el.write, el.fail, el.look, el.review];
    var MOTION = ['x', 'y', 'xPercent', 'yPercent', 'rotation', 'scale', 'scaleX', 'scaleY', 'filter'];

    var seq = null;      // cue 0's timeline
    var melt = null;     // cue 1's timeline
    var cueNow = -1;
    var paused = false;
    var lastClock = '';
    var W = 0;
    var H = 0;

    /* Reduced motion: drop every move, blur and scale, keep the fades short. */
    function M(vars) {
      if (!reduced) return vars;
      var out = {};
      Object.keys(vars).forEach(function (k) { if (MOTION.indexOf(k) < 0) out[k] = vars[k]; });
      if (out.duration) out.duration = Math.min(out.duration, 0.25);
      if (out.ease && /^steps/.test(out.ease)) out.ease = 'none';
      return out;
    }

    function stageCentre(node) {
      if (!node) return { x: W / 2, y: H / 2 };
      var r = node.getBoundingClientRect();
      var o = layer.getBoundingClientRect();
      return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 };
    }

    function boxOf(node) {
      var r = node.getBoundingClientRect();
      var o = layer.getBoundingClientRect();
      return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
    }

    function dimBehindText() {
      if (!W || !H) return;
      ascii.dim(cueNow === 1 ? [boxOf(el.receipt)] : [boxOf(el.vision), boxOf(el.shutter), boxOf(el.clock),
        boxOf(el.touch)]);
    }

    function ripple(node, strength) {
      return function () {
        var c = stageCentre(node);
        ascii.ripple(c.x, c.y, strength);
      };
    }

    function setPaused(on) {
      paused = !!on;
      root.classList.toggle('is-paused', paused);
    }

    /* Every element back to where the sequence starts. */
    function reset() {
      gsap.set(scenes, { autoAlpha: 0, xPercent: 0, filter: 'none' });
      gsap.set([el.frame, el.clock, el.track, el.touch, el.shutter, el.eye], M({
        autoAlpha: 1, y: 0, scaleY: 1, filter: 'none'
      }));
      gsap.set(el.vision, { autoAlpha: 1 });
      gsap.set(el.flash, { opacity: 0 });
      gsap.set(el.touchN, M({ scale: 1, color: tok('--stx-ink') }));
      gsap.set(el.words, { clipPath: 'inset(50% 0% 50% 0%)' });
      gsap.set(qa('.stx3-type'), { clipPath: 'inset(0% 100% 0% 0%)' });
      gsap.set(qa('.stx3-caret'), { opacity: 0 });

      gsap.set(el.card, M({ yPercent: -170, rotation: -9, autoAlpha: 0 }));
      gsap.set(el.pin, M({ scale: 0, autoAlpha: 0, transformOrigin: '50% 50%' }));

      el.sheets.forEach(function (sh, i) {
        // Reduced motion: the sheets wait already fanned out and simply appear.
        gsap.set(sh, reduced ? fanOf(i, el.sheets.length, { autoAlpha: 0 })
          : { xPercent: 150, yPercent: 8, rotation: 14, autoAlpha: 0 });
        gsap.set(sh.querySelector('.stx3-scan'), { yPercent: 0, autoAlpha: 0 });
      });

      gsap.set(el.term, M({ x: 0 }));
      if (el.ring) gsap.set(el.ring, { strokeDashoffset: 1 });
      if (el.arrow) gsap.set(el.arrow, { strokeDashoffset: 1 });
      if (el.note) gsap.set(el.note.querySelector('.stx3-note-text'), { clipPath: 'inset(0% 100% 0% 0%)' });

      gsap.set(el.shot, M({ filter: 'blur(7px)', scale: 1.06 }));
      gsap.set(el.reticle, { left: '4%', top: '6%', width: '92%', height: '88%', autoAlpha: 0 });
      gsap.set(el.ok, M({ autoAlpha: 0, scale: 1.25 }));
      gsap.set(el.shots, { autoAlpha: 0.25 });
      gsap.set(qa('.stx3-shotname .stx3-check'), { autoAlpha: 0 });

      gsap.set(el.agent, M({ xPercent: 52 }));
      gsap.set(el.rev, M({ xPercent: 60, autoAlpha: 0 }));
      gsap.set(el.split, { autoAlpha: 1 });
      gsap.set(el.final, M({ autoAlpha: 0, yPercent: 30 }));
      gsap.set(el.pass, M({ autoAlpha: 0, scale: 1.12, filter: 'blur(10px)' }));

      gsap.set(el.receipt, { autoAlpha: 0 });
      gsap.set(el.groups, M({ autoAlpha: 0, y: 40, filter: 'blur(8px)' }));
      gsap.set(el.dots, { autoAlpha: 0 });
      lastClock = '';
    }

    /* Where sheet i of n rests in the fan. */
    function fanOf(i, n, extra) {
      var off = i - (n - 1) / 2;
      var v = { xPercent: off * 7, yPercent: Math.abs(off) * 1.6, rotation: off * 2.6 };
      Object.keys(extra || {}).forEach(function (k) { v[k] = extra[k]; });
      return v;
    }

    /* A whip-pan between two beats, like the eye snapping to the next thing. */
    function cut(tl, from, to, at) {
      if (from) {
        tl.to(from, M({ autoAlpha: 0, xPercent: -9, filter: 'blur(10px)', duration: 0.3, ease: 'power2.in' }), at);
      }
      tl.set(to, M({ xPercent: 11, filter: 'blur(10px)' }), at + 0.08);
      tl.to(to, M({ autoAlpha: 1, xPercent: 0, filter: 'blur(0px)', duration: 0.5, ease: 'expo.out' }), at + 0.1);
    }

    /* Type a line in (a quick stepped reveal), the caret riding along until the next line starts. */
    function type(tl, line, at, caretUntil) {
      var t = line.querySelector('.stx3-type');
      var c = line.querySelector('.stx3-caret');
      var chars = Math.max(4, Math.min(28, (t.textContent || '').length));
      var d = Math.min(0.42, 0.012 * chars + 0.12);
      tl.to(t, M({ clipPath: 'inset(0% 0% 0% 0%)', duration: d, ease: 'steps(' + Math.ceil(chars / 2) + ')' }), at);
      tl.set(t, { clipPath: 'none' }, at + d); // unclipped, so the marker ring and its note can spill past the text
      if (c) {
        tl.set(c, { opacity: 1 }, at + d);
        if (caretUntil != null) tl.set(c, { opacity: 0 }, caretUntil);
      }
      return at + d;
    }

    /* Shutter word i closes the previous one and opens. */
    function shutter(tl, i, at) {
      if (i > 0) tl.to(el.words[i - 1], { clipPath: 'inset(50% 0% 50% 0%)', duration: 0.12, ease: 'power3.in' }, at);
      tl.to(el.words[i], { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.22, ease: 'power3.out' }, at + 0.12);
    }

    function buildSeq() {
      var tl = gsap.timeline({ paused: true, onComplete: function () { setPaused(false); } });

      /* 1. task: the card drops and pins; the stopwatch starts (keys). */
      tl.set(el.task, { autoAlpha: 1 }, 0);
      tl.to(el.card, M({ autoAlpha: 1, yPercent: 0, rotation: -1.6, duration: 0.55, ease: 'power4.out' }), 0.05);
      tl.to(el.pin, M({ autoAlpha: 1, scale: 1, duration: 0.22, ease: 'power3.out' }), PIN - 0.05);
      tl.call(function () { sfx.thud(); }, null, PIN - 0.05);
      tl.call(ripple(el.card, 0.45), null, PIN - 0.05);
      el.cmds.forEach(function (line, i) {
        type(tl, line, 0.95 + i * 0.42, i < el.cmds.length - 1 ? 0.95 + (i + 1) * 0.42 : AT.read);
      });

      /* 2. read: sheets fan past, each swept by the scan bar. */
      cut(tl, el.task, el.read, AT.read);
      shutter(tl, 0, AT.read);
      var gap = el.sheets.length > 1 ? 2.25 / (el.sheets.length - 1) : 0;
      el.sheets.forEach(function (sh, i) {
        var n = el.sheets.length;
        var t = AT.read + 0.18 + i * gap;
        tl.to(sh, M(fanOf(i, n, { autoAlpha: 1, duration: 0.5, ease: 'expo.out' })), t);
        if (reduced) return; // no scan bar sweeping under reduced motion
        var scan = sh.querySelector('.stx3-scan');
        tl.set(scan, { autoAlpha: 1 }, t + 0.12);
        tl.to(scan, { yPercent: 100, duration: reduced ? 0.01 : 0.34, ease: 'power1.inOut' }, t + 0.12);
        tl.set(scan, { autoAlpha: 0 }, t + 0.47);
      });

      /* 3. write: the real lines type into one code sheet. */
      cut(tl, el.read, el.write, AT.write);
      shutter(tl, 1, AT.write);
      el.code.forEach(function (line, i) {
        var t = AT.write + 0.45 + i * 0.46;
        type(tl, line, t, i < el.code.length - 1 ? t + 0.46 : AT.fail);
      });

      /* 4. fail: the real error, a coral flash and a bass thud; the marker circle; the fix; the clean re-run. */
      cut(tl, el.write, el.fail, AT.fail);
      shutter(tl, 2, AT.fail);
      var hit = AT.fail + 0.75;
      var t4 = AT.fail + 0.3;
      el.failLines.forEach(function (line, i) {
        var next = el.failLines[i + 1];
        var isHero = line.classList.contains('is-hero');
        var isErr = line.classList.contains('is-err');
        var at = isHero ? hit : t4;
        var end = type(tl, line, at, null);
        tl.set(line.querySelector('.stx3-caret'), { opacity: 0 }, end + 0.25);
        if (isHero) {
          tl.to(el.flash, { opacity: 0.34, duration: 0.05, ease: 'none' }, hit);
          tl.to(el.flash, { opacity: 0, duration: 0.9, ease: 'power2.out' }, hit + 0.07);
          tl.to(el.term, M({ x: 10, duration: 0.06, ease: 'power2.out' }), hit);
          tl.to(el.term, M({ x: 0, duration: 0.5, ease: 'expo.out' }), hit + 0.06);
          tl.call(function () { sfx.bass(); }, null, hit);
          tl.call(ripple(el.term, 1), null, hit);
          tl.to(el.touchN, M({ scale: 1.35, color: tok('--stx-coral'), duration: 0.16, ease: 'power3.out' }), hit + 0.1);
          tl.to(el.touchN, M({ scale: 1, color: tok('--stx-ink'), duration: 0.6, ease: 'power2.inOut' }), hit + 0.5);
          if (el.ring) tl.to(el.ring, { strokeDashoffset: 0, duration: reduced ? 0.2 : 0.5, ease: 'power2.inOut' }, hit + 0.45);
          if (el.arrow) tl.to(el.arrow, { strokeDashoffset: 0, duration: reduced ? 0.2 : 0.28, ease: 'power2.out' }, hit + 0.9);
          if (el.note) {
            tl.to(el.note.querySelector('.stx3-note-text'), {
              clipPath: 'inset(0% 0% 0% 0%)', duration: reduced ? 0.2 : 0.35, ease: 'power1.out'
            }, hit + 1.05);
          }
          t4 = hit + 1.25;
        } else if (isErr) {
          tl.call(ripple(line, 0.4), null, at);
          t4 = end + 0.15;
        } else {
          t4 = (i === 0 ? hit : end + 0.15);
        }
        if (!next) tl.call(ripple(line, 0.3), null, end);
      });

      /* 5. look: the app in a browser viewport; the viewfinder focuses; the shots tick off. */
      cut(tl, el.fail, el.look, AT.look);
      shutter(tl, 3, AT.look);
      var lk = AT.look + 0.4;
      tl.set(el.reticle, { autoAlpha: 1 }, lk);
      tl.to(el.reticle, {
        left: '30%', top: '11%', width: '32%', height: '68%', duration: reduced ? 0.01 : 0.8, ease: 'power3.inOut'
      }, lk);
      tl.to(el.shot, M({ filter: 'blur(0px)', scale: 1, duration: 0.8, ease: 'power3.inOut' }), lk);
      el.shots.forEach(function (s, i) {
        var at = lk + 0.25 + i * 0.32;
        tl.to(s, { autoAlpha: 1, duration: 0.18, ease: 'power2.out' }, at);
        tl.to(s.querySelector('.stx3-check'), { autoAlpha: 1, duration: 0.18, ease: 'power2.out' }, at + 0.14);
      });
      tl.to(el.ok, M({ autoAlpha: 1, scale: 1, duration: 0.3, ease: 'expo.out' }), lk + 1.4);
      tl.call(ripple(el.ok, 0.35), null, lk + 1.4);

      /* 6. review: the view splits, the reviewer slides in and scans (never shown approving); the final check passes. */
      cut(tl, el.look, el.review, AT.review);
      shutter(tl, 4, AT.review);
      var rv = AT.review + 0.2;
      el.revLines.forEach(function (line, i) {
        var isPass = line.classList.contains('is-pass');
        var isCmd = line.classList.contains('is-cmd');
        var at = isPass ? AT.pass : isCmd ? rv + 1.15 : rv + 0.1;
        type(tl, line, at, isCmd ? AT.pass : isPass ? AT.pass + 0.6 : rv + 1.15);
      });
      tl.to(el.agent, M({ xPercent: 0, duration: 0.6, ease: 'power3.inOut' }), rv + 0.55);
      tl.to(el.rev, M({ autoAlpha: 1, xPercent: 0, duration: 0.6, ease: 'expo.out' }), rv + 0.62);
      tl.to(el.final, M({ autoAlpha: 1, yPercent: 0, duration: 0.45, ease: 'expo.out' }), rv + 0.95);

      /* PASS -> ALL CHECKS PASSED. */
      var ps = AT.pass + 0.2;
      tl.to(el.split, { autoAlpha: 0.18, duration: 0.4, ease: 'power2.out' }, ps);
      tl.to(el.pass, M({ autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.55, ease: 'expo.out' }), ps);
      tl.call(function () { sfx.bright(); }, null, ps);
      tl.call(ripple(el.pass, 0.9), null, ps);
      shutter(tl, 5, ps);
      tl.to({}, { duration: 0.01 }, AT.end - 0.01); // the hold: the sequence ends at AT.end
      return tl;
    }

    function buildMelt() {
      var tl = gsap.timeline({ paused: true });
      var hud = [el.clock, el.track, el.touch, el.frame];
      tl.to(hud.concat([el.eye, el.pass, el.shutter]), M({
        autoAlpha: 0, y: 36, scaleY: 1.35, filter: 'blur(10px)', transformOrigin: '50% 0%',
        duration: 0.8, ease: 'power2.in', stagger: 0.05
      }), 0);
      tl.set(el.receipt, { autoAlpha: 1 }, 0.55);
      tl.to(el.groups, M({ autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.9, ease: 'expo.out', stagger: 0.14 }), 0.6);
      tl.to(el.dots, { autoAlpha: 1, duration: 0.4, ease: 'power2.out', stagger: 0.14 }, 0.75);
      tl.call(ripple(el.receipt, 0.5), null, 0.7);
      return tl;
    }

    function killOwn() {
      if (seq) seq.kill();
      if (melt) melt.kill();
      seq = null;
      melt = null;
    }

    function enter(cue, dir) {
      killOwn();
      cueNow = cue;
      setPaused(false);
      reset();
      if (cue === 0) {
        ascii.setMode('breathe');
        seq = api.track(buildSeq());
        if (dir === -1) seq.progress(1, true);
        else seq.play(0);
      } else {
        ascii.setMode('calm');
        var settle = buildSeq();
        settle.progress(1, true);
        settle.kill();
        melt = api.track(buildMelt());
        if (dir === -1 || reduced) melt.progress(1, true);
        else melt.play(0);
      }
      dimBehindText();
    }

    function running() {
      return cueNow === 0 && seq && seq.progress() < 1;
    }

    function key(e) {
      if (!running()) return false;
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        if (!e.repeat) {
          setPaused(!paused);
          seq.paused(paused);
        }
        return true;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (!e.repeat) {
          var target = stepTarget(seq.time(), paused);
          seq.seek(target, true);
          if (target >= AT.end) { seq.progress(1, true); setPaused(false); }
        }
        return true;
      }
      return false;
    }

    function frame(dt, t) {
      if (cueNow !== 0) return;
      var now = seq ? seq.time() : AT.end;
      var text = fmtClock(realSecondsAt(keys, now));
      if (text !== lastClock) {
        el.clockT.textContent = text;
        lastClock = text;
      }
      el.dot.style.left = (Math.min(1, now / AT.end) * 100).toFixed(2) + '%';
      // The eye is alive: a slow drift, still when paused or under reduced motion.
      // ctx.frame hands t in milliseconds; the rates below are per second.
      if (!reduced && !paused) {
        var sec = t / 1000;
        el.eye.style.transform = 'translate(' + (Math.sin(sec * 0.53) * 0.25).toFixed(3) + '%,' +
          (Math.cos(sec * 0.41) * 0.3).toFixed(3) + '%) rotate(' + (Math.sin(sec * 0.29) * 0.22).toFixed(3) + 'deg)';
      }
    }

    function resize(w, h) {
      W = w;
      H = h;
      var u = Math.min(w / 1280, h / 800);
      root.style.setProperty('--u', u.toFixed(4) + 'px');
      dimBehindText();
    }

    function destroy() {
      killOwn();
      ascii.dim([]);
    }

    return { enter: enter, frame: frame, resize: resize, destroy: destroy, key: key };
  }

  STX.acts.act3 = {
    id: 'act3',
    cues: 2,
    mount: mount,
    _test: {
      AT: AT, fmtClock: fmtClock, clockKeys: clockKeys, realSecondsAt: realSecondsAt, stepTarget: stepTarget,
      splitError: splitError, fixFileAfter: fixFileAfter, receiptGroups: receiptGroups, build: build
    }
  };
})();
