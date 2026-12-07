/*
 * apps/sprint-telemetry/act2.js
 * Act II: "The North Pole AI Studio". Five cues:
 *
 *   0  Chaos gag: the real peak of overlapping agent work (show.chaosSparks) as unnamed sparks colliding in the
 *      middle of the stage, throwing coral error sparks. No rules yet.
 *   1  Three buildings drop onto the horizon: the Courthouse (rules: gold beams snap the sparks into line), the
 *      Crash-Test Lab (builds go in, emerald passes come out, the occasional coral fail zips back, in the real
 *      show.checks ratio) and GitHub Tower (one crate hauled up per real merged PR).
 *   2  The playable 30-second speedrun: the real sprint (show.sprint) squeezed onto 30 s across four human stations.
 *      Sessions light up at their real times, helper agents fork off their parent, commits tick, merges ring gold,
 *      app callouts come from names.js. Play/Pause and a draggable scrubber are real controls.
 *   3  Bullet-time freeze at show.freeze: time slows and stops, the backdrop frosts, every session open at that
 *      instant fans out with its real title. Headline `${n} AI SESSIONS · 1 SECOND · ${h} HUMANS`.
 *   4  Hold: the three numbers alone, big.
 *
 * Everything on the canvas is a pure function of a clock (cue time, or the speedrun's sprint time), so going back,
 * replaying or scrubbing always lands on a consistent picture. enter(cue, -1) and reduced motion jump straight to the
 * settled end of the cue. Words and numbers are DOM text above the canvas; the canvas draws in screen pixels.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};
  STX.acts = STX.acts || {};

  var RUN_SECONDS = 30;                 // the whole sprint plays in 30 s
  var MIN_VISIBLE_S = 0.5;              // a session shorter than this (in playback seconds) still shows for this long
  var CALLOUT_S = 2.4;                  // an app callout stays up this long (playback seconds)
  var SKY_SETTLED = 30;                 // cue 1's clock when settled: towers full, everything in its loop
  var DASH = '—';
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var SLOT_ORDER = [2, 1, 3, 0, 4];     // session lamps fill the middle column first
  var SLOT_COLS = 5;
  var SLOT_ROWS = 3;

  /* ------------------------------------------------------------------ pure helpers (tested in node) */

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function sprintOk(sprint) {
    return !!sprint && isNum(sprint.start) && isNum(sprint.end) && sprint.end > sprint.start;
  }

  /* Playback progress 0..1 to a real sprint time (ms), linearly. null when the sprint is unknown. */
  function simTime(p, sprint) {
    if (!sprintOk(sprint)) return null;
    return sprint.start + clamp(isNum(p) ? p : 0, 0, 1) * (sprint.end - sprint.start);
  }

  /* A real time (ms) to playback progress 0..1. null when the sprint or the time is unknown. */
  function progressAt(t, sprint) {
    if (!sprintOk(sprint) || !isNum(t)) return null;
    return clamp((t - sprint.start) / (sprint.end - sprint.start), 0, 1);
  }

  /* Wall-clock label in the presenter's own time zone, e.g. "Sat 11:48 AM". */
  function clockLabel(t) {
    if (!isNum(t)) return DASH;
    var d = new Date(t);
    var h = d.getHours();
    return DAYS[d.getDay()] + ' ' + (h % 12 || 12) + ':' + pad2(d.getMinutes()) + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  /* Whole hours into the sprint, and the sprint's length in hours. */
  function hourOf(t, sprint) {
    if (!sprintOk(sprint) || !isNum(t)) return null;
    return {
      hour: Math.max(0, Math.floor((t - sprint.start) / 3600000)),
      total: Math.round((sprint.end - sprint.start) / 3600000)
    };
  }

  /*
   * Crash-Test Lab: does the j-th build (j = 1, 2, ...) bounce? Spreads the real failed share evenly over the
   * stream, shifted so the first bounce comes early (about the fifth build) instead of after a long wait.
   */
  function isFail(j, passed, failed) {
    if (!isNum(passed) || !isNum(failed) || failed <= 0 || passed < 0) return false;
    var r = failed / (passed + failed);
    var off = Math.max(0, Math.ceil(1 / r) - 5);
    return Math.floor((j + off) * r) > Math.floor((j + off - 1) * r);
  }

  function headline(freeze) {
    if (!freeze || !freeze.sessions || !freeze.sessions.length) return null;
    return freeze.sessions.length + ' AI SESSIONS · 1 SECOND · ' + freeze.humans + ' HUMANS';
  }

  /*
   * Lamp slots per station. Each session gets the lowest slot that is free for its whole visible life (at least
   * MIN_VISIBLE_S of playback, so a two-minute session still blinks on). Returns one entry per session:
   * { station, slot, visEnd }; station is -1 for a person who has no station.
   */
  function assignSlots(sessions, stationOf, minVisMs) {
    var out = [];
    var busy = {}; // station -> array of visEnd per slot
    (sessions || []).forEach(function (s, i) {
      var st = s && stationOf.hasOwnProperty(s.person) ? stationOf[s.person] : -1;
      var visEnd = Math.max(s.end, s.start + (minVisMs || 0));
      var slot = -1;
      if (st >= 0) {
        var slots = busy[st] || (busy[st] = []);
        for (var k = 0; k < slots.length; k++) if (slots[k] < s.start) { slot = k; break; }
        if (slot < 0) { slot = slots.length; slots.push(0); }
        slots[slot] = visEnd;
      }
      out[i] = { station: st, slot: slot, visEnd: visEnd };
    });
    return out;
  }

  /*
   * The freeze "programme": sessions grouped by station (left to right), each main session followed by its own
   * helpers. The person's name shows on the first row of each group. Returns [{ session, person, helper, first }].
   */
  function freezeRows(freeze, stationOf) {
    if (!freeze || !freeze.sessions) return [];
    var list = freeze.sessions.slice();
    function st(s) { return stationOf.hasOwnProperty(s.person) ? stationOf[s.person] : 99; }
    var ids = {};
    list.forEach(function (s) { ids[s.id] = true; });
    var mains = list.filter(function (s) { return !(s.isSubagent && s.parentId && ids[s.parentId]); });
    mains.sort(function (a, b) { return st(a) - st(b) || a.start - b.start; });
    var rows = [];
    var lastPerson = null;
    mains.forEach(function (m) {
      rows.push({ session: m, person: m.person, helper: !!m.isSubagent, first: m.person !== lastPerson });
      lastPerson = m.person;
      list.filter(function (h) { return h.isSubagent && h.parentId === m.id; })
        .sort(function (a, b) { return a.start - b.start; })
        .forEach(function (h) { rows.push({ session: h, person: h.person, helper: true, first: false }); });
    });
    return rows;
  }

  /* App callouts that overlap at one station stack upward: lane = lowest lane free at that moment. */
  function calloutLanes(callouts, windowMs) {
    var lanesBy = {};
    return callouts.map(function (c) {
      var lanes = lanesBy[c.station] || (lanesBy[c.station] = []);
      var lane = 0;
      while (lane < lanes.length && lanes[lane] > c.t) lane++;
      lanes[lane] = c.t + windowMs;
      return lane;
    });
  }

  /* ------------------------------------------------------------------ easing */

  function easeOut3(k) { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); }
  function easeIn3(k) { k = clamp(k, 0, 1); return k * k * k; }
  function easeInOut3(k) { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function frac(x) { return x - Math.floor(x); }
  function lerp(a, b, k) { return a + (b - a) * k; }

  /* Small seeded generator so the chaos looks the same every show. */
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------ icons */

  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5.5" width="4" height="13" rx="1"/>' +
    '<rect x="13.5" y="5.5" width="4" height="13" rx="1"/></svg>';
  var ICON_AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" ' +
    'stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4.2 4.2l1.3 5.6 5.4-1.8z"/></svg>';

  /* ------------------------------------------------------------------ the act */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function fmtInt(n) { return isNum(n) ? String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : DASH; }

  function mount(layer, api) {
    var ctx = api.ctx;
    var show = api.show || {};
    var g = api.g;
    var gsap = api.gsap;
    var ascii = api.ascii;
    var sfx = api.sfx;
    var reduced = !!(ctx.env && ctx.env.reducedMotion);

    var people = Array.isArray(show.people) ? show.people.slice(0, 4) : [];
    var stationOf = {};
    people.forEach(function (p, i) { stationOf[p.id] = i; });
    var sessions = Array.isArray(show.sessions) ? show.sessions : [];
    var milestones = Array.isArray(show.milestones) ? show.milestones : [];
    var sprint = show.sprint || {};
    var hasSprint = sprintOk(sprint);
    var spanMs = hasSprint ? sprint.end - sprint.start : 1;
    var msPerSec = spanMs / RUN_SECONDS;                 // sprint milliseconds per playback second
    var checks = show.checks || {};
    var merges = milestones.filter(function (m) { return m.type === 'pr_merged'; });
    var commits = milestones.filter(function (m) { return m.type === 'commit' && stationOf.hasOwnProperty(m.person); });
    var nMerged = merges.length;
    var commitsBy = people.map(function (p) {
      return commits.filter(function (m) { return m.person === p.id; }).map(function (m) { return m.t; });
    });
    var maxPile = commitsBy.reduce(function (mx, list) { return Math.max(mx, list.length); }, 0);
    var freeze = show.freeze && show.freeze.sessions && show.freeze.sessions.length ? show.freeze : null;
    var pFreeze = freeze ? progressAt(freeze.t, sprint) : null;
    var frozenIds = {};
    if (freeze) freeze.sessions.forEach(function (s) { frozenIds[s.id] = true; });
    // The real peak, one spark each; no number means no sparks (never an invented count). Past the draw cap the
    // cap is drawn and Receipts says so (data.js, show.chaosSparkCap).
    var sparkCap = isNum(show.chaosSparkCap) && show.chaosSparkCap > 0 ? show.chaosSparkCap : 40;
    var sparkCount = isNum(show.chaosSparks) && show.chaosSparks > 0
      ? Math.min(Math.max(1, Math.round(show.chaosSparks)), sparkCap) : 0;

    var slots = assignSlots(sessions, stationOf, MIN_VISIBLE_S * msPerSec);
    var byId = {};
    sessions.forEach(function (s, i) { byId[s.id] = i; });

    var callouts = merges
      .filter(function (m) { return m.app && stationOf.hasOwnProperty(m.person); })
      .map(function (m) { return { t: m.t, app: m.app, station: stationOf[m.person] }; });
    var lanes = calloutLanes(callouts, CALLOUT_S * msPerSec);

    /* ---------- DOM ---------- */

    var root = el('div', 'stx-a2');
    layer.appendChild(root);

    // Cue 1: building labels, the rules line, the MERGED stamp
    var sky = el('div', 'stx-a2-sky');
    var bNames = ['Courthouse', 'Crash-Test Lab', 'GitHub Tower'];
    var bLabels = bNames.map(function (name) {
      var box = el('div', 'stx-a2-bld');
      box.appendChild(el('div', 'stx-a2-bld-name', name));
      var sub = el('div', 'stx-a2-bld-sub');
      box.appendChild(sub);
      sky.appendChild(box);
      return { box: box, sub: sub };
    });
    bLabels[0].sub.classList.add('stx-a2-gold');
    bLabels[0].sub.textContent = 'Rules loaded';
    var labPass = el('span', 'stx-a2-num stx-a2-emerald', DASH);
    var labFail = el('span', 'stx-a2-num stx-a2-coral', DASH);
    bLabels[1].sub.appendChild(labPass);
    bLabels[1].sub.appendChild(document.createTextNode(' passed  '));
    bLabels[1].sub.appendChild(labFail);
    bLabels[1].sub.appendChild(document.createTextNode(' failed'));
    var towerNum = el('span', 'stx-a2-num', '0');
    bLabels[2].sub.appendChild(towerNum);
    bLabels[2].sub.appendChild(document.createTextNode(' merged'));
    var stamp = el('div', 'stx-a2-stamp', 'MERGED');
    sky.appendChild(stamp);
    root.appendChild(sky);

    // Cues 2-4: the speedrun
    var run = el('div', 'stx-a2-run');
    var clock = el('div', 'stx-a2-clock');
    var clockTime = el('div', 'stx-a2-time', DASH);
    var clockHour = el('div', 'stx-a2-hour', '');
    clock.appendChild(clockTime);
    clock.appendChild(clockHour);
    run.appendChild(clock);
    var nameEls = people.map(function (p) {
      var n = el('div', 'stx-a2-name', p.name);
      run.appendChild(n);
      return n;
    });
    var calloutEls = callouts.map(function (c) {
      var e = el('div', 'stx-a2-callout', c.app);
      run.appendChild(e);
      return e;
    });

    var ctrl = el('div', 'stx-a2-ctrl');
    var playBtn = el('button', 'stx-a2-play');
    playBtn.type = 'button';
    var scrub = el('div', 'stx-a2-scrub');
    scrub.setAttribute('role', 'slider');
    scrub.setAttribute('aria-label', 'Sprint time');
    scrub.setAttribute('aria-valuemin', '0');
    scrub.setAttribute('aria-valuemax', '100');
    var track = el('div', 'stx-a2-track');
    var fill = el('div', 'stx-a2-fill');
    track.appendChild(fill);
    merges.forEach(function (m) {
      var pm = progressAt(m.t, sprint);
      if (pm === null) return;
      var tick = el('div', 'stx-a2-tick');
      tick.style.left = (pm * 100).toFixed(3) + '%';
      track.appendChild(tick);
    });
    if (pFreeze !== null) {
      var fmark = el('div', 'stx-a2-fmark');
      fmark.style.left = (pFreeze * 100).toFixed(3) + '%';
      track.appendChild(fmark);
    }
    var thumb = el('div', 'stx-a2-thumb');
    track.appendChild(thumb);
    scrub.appendChild(track);
    ctrl.appendChild(playBtn);
    ctrl.appendChild(scrub);
    run.appendChild(ctrl);
    root.appendChild(run);

    // Cue 3: the freeze headline and the programme of titles
    var head = el('div', 'stx-a2-head');
    var headLine = el('div', 'stx-a2-headline', headline(freeze) || '');
    var headTime = el('div', 'stx-a2-headtime', freeze ? clockLabel(freeze.t) : '');
    head.appendChild(headLine);
    head.appendChild(headTime);
    root.appendChild(head);

    var rows = freezeRows(freeze, stationOf);
    var prog = el('div', 'stx-a2-prog');
    var rowEls = rows.map(function (r) {
      var row = el('div', 'stx-a2-row' + (r.helper ? ' is-helper' : ''));
      var who = el('div', 'stx-a2-who', r.first ? nameOf(r.person) : '');
      var title = el('div', 'stx-a2-title');
      title.appendChild(el('span', 'stx-a2-mark'));
      title.appendChild(el('span', 'stx-a2-ttext', r.session.title || DASH));
      row.appendChild(who);
      row.appendChild(title);
      prog.appendChild(row);
      return row;
    });
    var moreEl = el('div', 'stx-a2-row stx-a2-more');
    moreEl.appendChild(el('div', 'stx-a2-who', ''));
    var moreText = el('div', 'stx-a2-title', '');
    moreEl.appendChild(moreText);
    prog.appendChild(moreEl);
    root.appendChild(prog);

    // Cue 4: the hold
    var hold = el('div', 'stx-a2-hold');
    if (freeze) {
      [[freeze.sessions.length, 'AI SESSIONS'], [1, 'SECOND'], [freeze.humans, 'HUMANS']].forEach(function (pair) {
        var line = el('div', 'stx-a2-hline');
        line.appendChild(el('span', 'stx-a2-hnum', String(pair[0])));
        line.appendChild(el('span', 'stx-a2-hword', pair[1]));
        hold.appendChild(line);
      });
    }
    root.appendChild(hold);

    function nameOf(id) {
      for (var i = 0; i < people.length; i++) if (people[i].id === id) return people[i].name;
      return id ? id.charAt(0).toUpperCase() + id.slice(1) : DASH;
    }

    /* ---------- state ---------- */

    var W = 0, H = 0, u = 1;
    var C = {};
    var cue = -1;
    var cueClock = 0;        // seconds since the cue was entered (cue 0/1 drive their pictures from it)
    var skyT = 0;            // cue 1's clock
    var sky0 = 0;            // previous frame's skyT, to catch landings once
    var skyFade = 0;         // > 0 while the skyline fades out at the start of the speedrun
    var runIn = 1;           // 0..1 stations fade in
    var p = 0;               // speedrun progress 0..1
    var lastP = 0;
    var playing = false;
    var dragging = false;
    var fz = null;           // freeze animation { t, p0, pA, pF, seg1, seg2, done }
    var fanT = -1;           // seconds since the titles started fanning out (-1: not yet)
    var dimOthers = 0;       // 0..1: non-frozen lamps fade back during the freeze
    var holdMix = 0;         // 0..1: cue 4
    var lastChime = -9;
    var shown = {};          // last DOM text written, to skip no-op writes

    // Chaos sparks in a unit disc (radius 1), so a resize never breaks them.
    var rnd = seeded(20261206);
    var sparks = [];
    var bursts = [];
    var snapFrom = null;     // spark positions when the rules snapped them
    function resetSparks() {
      sparks = [];
      bursts = [];
      for (var i = 0; i < sparkCount; i++) {
        var a = rnd() * Math.PI * 2;
        var sp = 0.9 + rnd() * 0.7;
        var r0 = 0.05 + rnd() * 0.15;
        sparks.push({
          x: Math.cos(a) * r0, y: Math.sin(a) * r0,
          vx: Math.cos(a + 0.6) * sp, vy: Math.sin(a + 0.6) * sp,
          cool: 0, ph: rnd() * 6.28, trail: []
        });
      }
    }
    resetSparks();

    function readColors() {
      function tk(name, fb) { var v = ctx.token(name); return v || fb; }
      C = {
        ink: tk('--stx-ink', 'black'),
        soft: tk('--stx-ink-soft', 'black'),
        graphite: tk('--stx-graphite', 'gray'),
        faint: tk('--stx-graphite-faint', 'silver'),
        cream: tk('--stx-cream', 'white'),
        creamDeep: tk('--stx-cream-deep', 'white'),
        gold: tk('--stx-gold', 'goldenrod'),
        goldSoft: tk('--stx-gold-soft', 'goldenrod'),
        emerald: tk('--stx-emerald', 'seagreen'),
        coral: tk('--stx-coral', 'tomato')
      };
    }
    readColors();

    /* ---------- geometry (screen pixels) ---------- */

    var L = {};
    function geometry() {
      u = Math.max(0.35, Math.min(W / 1280, H / 800));
      L.chaosX = W / 2;
      L.chaosY = H * 0.46;
      L.chaosR = Math.min(W, H) * 0.34;
      // Skyline
      L.gy = H * 0.7;
      var spread = Math.min(W * 0.31, 420 * u);
      L.bx = [W / 2 - spread, W / 2, W / 2 + spread];
      L.courtW = 250 * u;
      L.labW = 236 * u;
      L.towerW = 104 * u;
      L.towerMax = Math.min(H * 0.5, L.gy - H * 0.12 - 60 * u);
      L.crateH = Math.min(22 * u, L.towerMax / Math.max(nMerged, 1));
      L.queueA = L.bx[0] + 18 * u;
      L.queueB = L.bx[1] - L.labW / 2 + 12 * u;
      L.haulX = L.bx[2] - L.towerW / 2 - 16 * u;
      // Speedrun
      L.benchY = H * 0.75;
      L.stSpace = Math.min(W * 0.225, 360 * u);
      L.stX = [0, 1, 2, 3].map(function (i) { return W / 2 + (i - 1.5) * L.stSpace; });
      L.benchW = L.stSpace * 0.74;
      L.gap = Math.min(L.benchW / SLOT_COLS, 42 * u);
      L.orbR = L.gap * 0.3;
      L.orbBase = L.benchY - 20 * u;
      L.orbTop = L.orbBase - (SLOT_ROWS - 1) * L.gap * 0.95 - L.orbR;
      // Commit piles: one thin brick per real commit, behind the lamps; the busiest station reaches just under the clock.
      L.pileW = L.benchW * 0.4;
      L.brick = Math.min(6 * u, (L.benchY - 6 * u - H * 0.48) / Math.max(1, maxPile));
    }

    function slotPos(station, slot, out) {
      var s = slot < 0 ? 0 : slot;
      var col = SLOT_ORDER[s % SLOT_COLS];
      var row = Math.floor(s / SLOT_COLS) % SLOT_ROWS;
      var x = L.stX[station] + (col - (SLOT_COLS - 1) / 2) * L.gap + (row % 2 ? L.gap * 0.5 : 0);
      out = out || {};
      out.x = x;
      out.y = L.orbBase - row * L.gap * 0.95;
      return out;
    }

    function place(e, x, y) { e.style.left = Math.round(x) + 'px'; e.style.top = Math.round(y) + 'px'; }

    function layout() {
      if (!W || !H) return;
      geometry();
      root.style.setProperty('--a2u', u.toFixed(4));
      bLabels.forEach(function (b, i) { place(b.box, L.bx[i], L.gy + 18 * u); });
      place(clock, W / 2, H * 0.17);
      nameEls.forEach(function (n, i) { place(n, L.stX[i], L.benchY + 16 * u); });
      place(ctrl, W / 2, H - 58 * u);
      ctrl.style.width = Math.round(Math.min(W * 0.64, 900 * u)) + 'px';
      L.trackW = track.offsetWidth;
      place(head, W / 2, H * 0.06);

      // Programme: as many rows as fit between the headline and the lamps; the rest becomes "+ N more".
      var top = head.offsetTop + head.offsetHeight + 22 * u;
      var bottom = L.orbTop - 26 * u;
      var rowH = rowEls.length ? Math.max(1, rowEls[0].offsetHeight) : 1;
      var fit = Math.max(1, Math.floor((bottom - top) / rowH));
      var cut = rowEls.length > fit ? fit - 1 : rowEls.length;
      rowEls.forEach(function (r, i) { r.style.display = i < cut ? '' : 'none'; });
      moreEl.style.display = cut < rowEls.length ? '' : 'none';
      moreText.textContent = cut < rowEls.length ? '+ ' + (rowEls.length - cut) + ' more' : '';
      var progH = prog.offsetHeight;
      prog.style.left = Math.round((W - prog.offsetWidth) / 2) + 'px';
      prog.style.top = Math.round(top + Math.max(0, (bottom - top - progH) / 2)) + 'px';
      place(hold, W / 2, Math.max(8 * u, (H - hold.offsetHeight) / 2 - H * 0.05));
      updateDim();
    }

    function updateDim() {
      if (!ascii || typeof ascii.dim !== 'function') return;
      var rects = [];
      function add(e) {
        if (!e.offsetWidth) return;
        var x = e.offsetLeft, y = e.offsetTop;
        if (!e.classList.contains('stx-a2-prog')) x -= e.offsetWidth / 2; // the others are centred on their left
        rects.push({ x: x - 12, y: y - 8, w: e.offsetWidth + 24, h: e.offsetHeight + 16 });
      }
      if (cue === 1) bLabels.forEach(function (b) { add(b.box); });
      if (cue === 2) { add(clock); }
      if (cue === 3) { add(head); add(prog); }
      if (cue === 4) add(hold);
      ascii.dim(rects);
    }

    /* ---------- cue 0: chaos ---------- */

    function stepChaos(dt, speed) {
      var n = sparks.length;
      for (var i = 0; i < n; i++) {
        var s = sparks[i];
        s.ph += dt * 3.1;
        // a restless wobble so the paths never settle into lines
        s.vx += Math.cos(s.ph + i) * dt * 2.2;
        s.vy += Math.sin(s.ph * 1.3 + i * 2) * dt * 2.2;
        var v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1;
        var want = 1.25;
        s.vx = s.vx / v * lerp(v, want, 0.05);
        s.vy = s.vy / v * lerp(v, want, 0.05);
        s.x += s.vx * dt * speed;
        s.y += s.vy * dt * speed;
        s.trail.push(s.x, s.y);
        if (s.trail.length > 16) s.trail.splice(0, 2);
        var d = Math.sqrt(s.x * s.x + s.y * s.y);
        if (d > 1) {
          var nx = s.x / d, ny = s.y / d;
          var dot = s.vx * nx + s.vy * ny;
          if (dot > 0) { s.vx -= 2 * dot * nx; s.vy -= 2 * dot * ny; }
          s.x = nx; s.y = ny;
        }
        if (s.cool > 0) s.cool -= dt;
      }
      for (var a = 0; a < n; a++) {
        for (var b = a + 1; b < n; b++) {
          var A = sparks[a], B = sparks[b];
          var dx = B.x - A.x, dy = B.y - A.y;
          var dd = dx * dx + dy * dy;
          if (dd < 0.0064 && dd > 1e-9) {
            var len = Math.sqrt(dd);
            var ux = dx / len, uy = dy / len;
            var rel = (A.vx - B.vx) * ux + (A.vy - B.vy) * uy;
            if (rel > 0) {
              A.vx -= rel * ux; A.vy -= rel * uy;
              B.vx += rel * ux; B.vy += rel * uy;
              if (A.cool <= 0 && B.cool <= 0 && bursts.length < 14) {
                bursts.push({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, age: 0, rot: rnd() * 6.28 });
                A.cool = B.cool = 0.25;
              }
            }
          }
        }
      }
      for (var k = bursts.length - 1; k >= 0; k--) {
        bursts[k].age += dt;
        if (bursts[k].age > 0.55) bursts.splice(k, 1);
      }
    }

    function sparkScreen(s) { return { x: L.chaosX + s.x * L.chaosR, y: L.chaosY + s.y * L.chaosR }; }

    function drawSpark(x, y, vx, vy, alpha) {
      g.globalAlpha = alpha;
      g.strokeStyle = C.ink;
      g.lineCap = 'round';
      g.lineWidth = 5.5 * u;
      g.beginPath();
      g.moveTo(x - vx * 18 * u, y - vy * 18 * u);
      g.lineTo(x, y);
      g.stroke();
      g.fillStyle = C.ink;
      g.beginPath();
      g.arc(x, y, 5 * u, 0, Math.PI * 2);
      g.fill();
    }

    function drawChaos(alpha) {
      g.strokeStyle = C.ink;
      g.lineCap = 'round';
      g.lineWidth = 2.6 * u;
      for (var i = 0; i < sparks.length; i++) {
        var s = sparks[i], tr = s.trail;
        for (var k = 2; k < tr.length; k += 2) {
          g.globalAlpha = alpha * (k / tr.length) * 0.45;
          g.beginPath();
          g.moveTo(L.chaosX + tr[k - 2] * L.chaosR, L.chaosY + tr[k - 1] * L.chaosR);
          g.lineTo(L.chaosX + tr[k] * L.chaosR, L.chaosY + tr[k + 1] * L.chaosR);
          g.stroke();
        }
      }
      for (var j = 0; j < sparks.length; j++) {
        var sp = sparks[j];
        var q = sparkScreen(sp);
        var v = Math.sqrt(sp.vx * sp.vx + sp.vy * sp.vy) || 1;
        drawSpark(q.x, q.y, sp.vx / v, sp.vy / v, alpha);
      }
      drawBursts(alpha);
    }

    function drawBursts(alpha) {
      g.strokeStyle = C.coral;
      g.lineCap = 'round';
      for (var k = 0; k < bursts.length; k++) {
        var b = bursts[k];
        var q2 = sparkScreen(b);
        var e = easeOut3(b.age / 0.55);
        g.globalAlpha = alpha * (1 - e);
        g.lineWidth = 2.4 * u;
        g.beginPath();
        for (var r = 0; r < 7; r++) {
          var ang = b.rot + r * (Math.PI * 2 / 7);
          g.moveTo(q2.x + Math.cos(ang) * (6 + 10 * e) * u, q2.y + Math.sin(ang) * (6 + 10 * e) * u);
          g.lineTo(q2.x + Math.cos(ang) * (10 + 26 * e) * u, q2.y + Math.sin(ang) * (10 + 26 * e) * u);
        }
        g.stroke();
        var xs = 6 * u;
        g.lineWidth = 3.2 * u;
        g.beginPath();
        g.moveTo(q2.x - xs, q2.y - xs); g.lineTo(q2.x + xs, q2.y + xs);
        g.moveTo(q2.x + xs, q2.y - xs); g.lineTo(q2.x - xs, q2.y + xs);
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    /* ---------- cue 1: the skyline ---------- */

    var T_DROP = [0.1, 0.42, 0.74];   // each building starts falling
    var DROP = 0.5;
    var T_BEAM = 1.45;
    var T_SNAP = 1.55;
    var SNAP = 0.75;
    var T_MARCH = 2.3;
    var PERIOD = 0.34;                // one build reaches the lab every PERIOD seconds
    var IN_LAB = 0.2;
    var TO_TOWER = 0.45;
    var HAUL = 0.6;
    var SLIDE = 0.15;
    var LAND = IN_LAB + TO_TOWER + HAUL + SLIDE;
    var ZIP = 0.55;
    var COUNT_UP = 7;

    function landed(i, t) { return t >= T_DROP[i] + DROP; }

    /* Crates on the tower at cue time t: one per pass that has finished its haul, up to the real merged count. */
    function cratesAt(t) {
      if (t < T_MARCH) return 0;
      var n = 0;
      var jmax = Math.floor((t - T_MARCH - LAND) / PERIOD);
      for (var j = 1; j <= jmax && n < nMerged; j++) if (!isFail(j, checks.passed, checks.failed)) n++;
      return n;
    }

    function queuePos(i, t) {
      var ph = frac((i + (t - T_MARCH) / PERIOD) / sparkCount);
      return {
        x: lerp(L.queueA, L.queueB, ph),
        y: L.gy - 6 * u - Math.abs(Math.sin(ph * sparkCount * Math.PI * 2 + i)) * 2 * u,
        a: Math.min(1, ph / 0.06, (1 - ph) / 0.06)
      };
    }

    function drawCourthouse(cx, gy, a, glow) {
      g.globalAlpha = a;
      g.fillStyle = C.ink;
      var w = L.courtW / u;
      function R(x, y, ww, hh) { g.fillRect(cx + x * u, gy + y * u, ww * u, hh * u); }
      R(-w / 2, -8, w, 8);
      R(-w / 2 + 9, -16, w - 18, 8);
      R(-w / 2 + 18, -24, w - 36, 8);
      for (var c = 0; c < 6; c++) R(-95 + c * 38 - 9, -120, 18, 96);
      R(-113, -138, 226, 18);
      g.beginPath();
      g.moveTo(cx - 122 * u, gy - 138 * u);
      g.lineTo(cx, gy - 190 * u);
      g.lineTo(cx + 122 * u, gy - 138 * u);
      g.closePath();
      g.fill();
      // tympanum: an engraved inner triangle that fills gold when the rules load
      g.beginPath();
      g.moveTo(cx - 92 * u, gy - 145 * u);
      g.lineTo(cx, gy - 179 * u);
      g.lineTo(cx + 92 * u, gy - 145 * u);
      g.closePath();
      g.fillStyle = C.ink;
      g.fill();
      if (glow > 0) {
        g.fillStyle = C.gold;
        g.globalAlpha = a * glow;
        g.fill();
      }
      g.globalAlpha = a;
      g.strokeStyle = C.cream;
      g.lineWidth = 2 * u;
      g.stroke();
      g.globalAlpha = 1;
    }

    function drawLab(cx, gy, a, flash) {
      var w = L.labW, hw = w / 2;
      g.globalAlpha = a;
      g.fillStyle = C.ink;
      g.fillRect(cx - hw, gy - 118 * u, w, 118 * u);
      // sawtooth roof
      g.beginPath();
      var teeth = 4, tw = w / teeth;
      g.moveTo(cx - hw, gy - 118 * u);
      for (var k = 0; k < teeth; k++) {
        g.lineTo(cx - hw + k * tw, gy - 146 * u);
        g.lineTo(cx - hw + (k + 1) * tw, gy - 118 * u);
      }
      g.closePath();
      g.fill();
      // crash-test stripes
      g.save();
      g.beginPath();
      g.rect(cx - hw + 10 * u, gy - 108 * u, w - 20 * u, 14 * u);
      g.clip();
      g.strokeStyle = C.cream;
      g.lineWidth = 6 * u;
      g.beginPath();
      for (var x = cx - hw - 20 * u; x < cx + hw + 20 * u; x += 16 * u) {
        g.moveTo(x, gy - 94 * u);
        g.lineTo(x + 14 * u, gy - 108 * u);
      }
      g.stroke();
      g.restore();
      // porthole
      g.fillStyle = C.cream;
      g.beginPath();
      g.arc(cx, gy - 54 * u, 24 * u, 0, Math.PI * 2);
      g.fill();
      if (flash) {
        g.fillStyle = flash.color;
        g.globalAlpha = a * flash.k;
        g.beginPath();
        g.arc(cx, gy - 54 * u, 24 * u, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = a;
      }
      g.strokeStyle = C.ink;
      g.lineWidth = 2 * u;
      g.beginPath();
      g.moveTo(cx - 24 * u, gy - 54 * u); g.lineTo(cx + 24 * u, gy - 54 * u);
      g.moveTo(cx, gy - 78 * u); g.lineTo(cx, gy - 30 * u);
      g.stroke();
      // doors in and out
      g.fillStyle = C.cream;
      g.fillRect(cx - hw + 10 * u, gy - 40 * u, 30 * u, 40 * u);
      g.fillRect(cx + hw - 40 * u, gy - 40 * u, 30 * u, 40 * u);
      g.globalAlpha = 1;
    }

    function drawTower(cx, gy, a, crates) {
      var w = L.towerW, ch = L.crateH;
      var seam = Math.max(1, ch * 0.14);
      g.globalAlpha = a;
      g.fillStyle = C.ink;
      g.fillRect(cx - w / 2 - 10 * u, gy - 8 * u, w + 20 * u, 8 * u);
      var base = gy - 8 * u;
      for (var k = 0; k < crates; k++) {
        var y = base - (k + 1) * ch;
        g.fillStyle = C.ink;
        g.fillRect(cx - w / 2, y + seam, w, ch - seam);
        if (ch > 9 * u) {
          g.strokeStyle = C.cream;
          g.lineWidth = Math.max(1, 1.4 * u);
          g.strokeRect(cx - w / 2 + 5 * u, y + seam + 4 * u, w - 10 * u, ch - seam - 8 * u);
        }
      }
      var top = base - crates * ch;
      // the crane rides on top
      g.strokeStyle = C.ink;
      g.lineWidth = 5 * u;
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(cx + 26 * u, top);
      g.lineTo(cx + 26 * u, top - 40 * u);
      g.moveTo(cx + 44 * u, top - 38 * u);
      g.lineTo(L.haulX - 4 * u, top - 38 * u);
      g.stroke();
      g.lineWidth = 2 * u;
      g.beginPath();
      g.moveTo(cx + 26 * u, top - 54 * u);
      g.lineTo(L.haulX - 4 * u, top - 38 * u);
      g.moveTo(cx + 26 * u, top - 54 * u);
      g.lineTo(cx + 26 * u, top - 40 * u);
      g.stroke();
      g.globalAlpha = 1;
      return top;
    }

    function drawSkyline(t, alpha) {
      var drop = T_DROP.map(function (t0) { return easeIn3((t - t0) / DROP); });
      var off = drop.map(function (k) { return -(1 - k) * H * 0.95; });
      var crates = cratesAt(t);
      var glow = clamp((t - T_BEAM) / 0.25, 0, 1);

      // horizon
      g.globalAlpha = alpha * 0.9;
      g.fillStyle = C.ink;
      g.fillRect(W * 0.04, L.gy, W * 0.92, Math.max(1.5, 2 * u));
      g.globalAlpha = 1;

      // lab flash for the build inside it
      var flash = null;
      if (t >= T_MARCH + PERIOD) {
        var jIn = Math.floor((t - T_MARCH) / PERIOD);
        var inside = t - (T_MARCH + jIn * PERIOD);
        if (inside < IN_LAB) {
          flash = { color: isFail(jIn, checks.passed, checks.failed) ? C.coral : C.emerald, k: 1 - inside / IN_LAB * 0.4 };
        }
      }

      drawCourthouse(L.bx[0], L.gy + off[0], alpha, glow);
      drawLab(L.bx[1], L.gy + off[1], alpha, flash);
      var top = drawTower(L.bx[2], L.gy + off[2], alpha, crates);

      // dust where each building lands
      for (var i = 0; i < 3; i++) {
        var since = t - (T_DROP[i] + DROP);
        if (since >= 0 && since < 0.45) {
          var e = easeOut3(since / 0.45);
          var half = [L.courtW, L.labW, L.towerW + 20 * u][i] / 2;
          g.globalAlpha = alpha * (1 - e) * 0.8;
          g.strokeStyle = C.ink;
          g.lineWidth = 2 * u;
          g.beginPath();
          for (var s = -1; s <= 1; s += 2) {
            for (var r = 0; r < 3; r++) {
              var x0 = L.bx[i] + s * (half + (6 + r * 9 + e * 30) * u);
              g.moveTo(x0, L.gy - (3 + r * 4) * u);
              g.lineTo(x0 + s * (8 + e * 10) * u, L.gy - (3 + r * 4) * u);
            }
          }
          g.stroke();
          g.globalAlpha = 1;
        }
      }

      // gold rule beams from the pediment to every spark
      var apexX = L.bx[0], apexY = L.gy - 190 * u;
      var beam = t < T_BEAM ? 0 : t < T_BEAM + 0.15 ? (t - T_BEAM) / 0.15 : 1 - (t - T_BEAM - 0.15) / 0.7;
      if (beam > 0) {
        g.globalAlpha = alpha * clamp(beam, 0, 1);
        g.strokeStyle = C.gold;
        g.lineWidth = 2.6 * u;
        g.beginPath();
        sparks.forEach(function (s) {
          var q = sparkScreen(s);
          g.moveTo(apexX, apexY);
          g.lineTo(q.x, q.y);
        });
        g.stroke();
        g.globalAlpha = 1;
      }

      // the sparks: chaos, then snapped into line, then marching into the lab
      for (var n = 0; n < sparks.length; n++) {
        var q2 = queuePos(n, t);
        var x, y, a = q2.a, vx = 1, vy = 0;
        if (t < T_SNAP || !snapFrom) {
          var s0 = sparkScreen(sparks[n]);
          var v = Math.sqrt(sparks[n].vx * sparks[n].vx + sparks[n].vy * sparks[n].vy) || 1;
          x = s0.x; y = s0.y; a = 1; vx = sparks[n].vx / v; vy = sparks[n].vy / v;
        } else if (t < T_SNAP + SNAP) {
          var k = easeInOut3((t - T_SNAP) / SNAP);
          x = lerp(snapFrom[n].x, q2.x, k);
          y = lerp(snapFrom[n].y, q2.y, k);
          a = lerp(1, q2.a, k);
          vx = 0; vy = 0;
        } else { x = q2.x; y = q2.y; vx = 0.4; }
        drawSpark(x, y, vx, vy, alpha * a);
      }
      if (t < T_SNAP) drawBursts(alpha);

      // builds coming out of the lab
      if (t >= T_MARCH + PERIOD) {
        var jNow = Math.floor((t - T_MARCH) / PERIOD);
        var labL = L.bx[1] - L.labW / 2 + 25 * u, labR = L.bx[1] + L.labW / 2 - 25 * u;
        for (var j = Math.max(1, jNow - 6); j <= jNow; j++) {
          var age = t - (T_MARCH + j * PERIOD) - IN_LAB;
          if (age < 0) continue;
          if (isFail(j, checks.passed, checks.failed)) {
            if (age > ZIP) continue;
            var kz = easeInOut3(age / ZIP);
            var zx = lerp(labL, L.queueA, kz);
            var zy = L.gy - 10 * u - Math.sin(kz * Math.PI) * 90 * u;
            g.globalAlpha = alpha;
            g.fillStyle = C.coral;
            g.beginPath();
            g.arc(zx, zy, 5.5 * u, 0, Math.PI * 2);
            g.fill();
            if (age < 0.3) {
              var xs = 7 * u;
              g.strokeStyle = C.coral;
              g.lineWidth = 3 * u;
              g.globalAlpha = alpha * (1 - age / 0.3);
              g.beginPath();
              g.moveTo(labL - xs, L.gy - 52 * u - xs); g.lineTo(labL + xs, L.gy - 52 * u + xs);
              g.moveTo(labL + xs, L.gy - 52 * u - xs); g.lineTo(labL - xs, L.gy - 52 * u + xs);
              g.stroke();
            }
          } else {
            var cs = 15 * u;
            var bx, by;
            if (age < TO_TOWER) {
              var k1 = easeInOut3(age / TO_TOWER);
              bx = lerp(labR, L.haulX, k1);
              by = L.gy - cs / 2 - 2 * u;
            } else if (age < TO_TOWER + HAUL) {
              var k2 = easeInOut3((age - TO_TOWER) / HAUL);
              bx = L.haulX;
              by = lerp(L.gy - cs / 2 - 2 * u, top - cs / 2 - 4 * u, k2);
              g.globalAlpha = alpha;
              g.strokeStyle = C.ink;
              g.lineWidth = 1.5 * u;
              g.beginPath();
              g.moveTo(L.haulX, top - 38 * u);
              g.lineTo(L.haulX, by - cs / 2);
              g.stroke();
            } else if (age < LAND) {
              var k3 = easeOut3((age - TO_TOWER - HAUL) / SLIDE);
              bx = lerp(L.haulX, L.bx[2], k3);
              by = top - cs / 2 - 4 * u;
            } else continue;
            g.globalAlpha = alpha;
            g.fillStyle = C.emerald;
            g.fillRect(bx - cs / 2, by - cs / 2, cs, cs);
          }
        }
        g.globalAlpha = 1;
      }
      return top;
    }

    /* ---------- cues 2-4: the speedrun ---------- */

    /* One reusable lamp per session (and its parent's spot), so playback allocates nothing per frame. */
    var lampPool = [];
    var lampOwn = { x: 0, y: 0 };
    var lamps = [];
    function lampAt(i, T) {
      var s = sessions[i], sl = slots[i];
      if (sl.station < 0 || T < s.start || T > sl.visEnd) return null;
      var lp = lampPool[i] || (lampPool[i] = { x: 0, y: 0, age: 0, scale: 0, parent: null, at: { x: 0, y: 0 } });
      var own = slotPos(sl.station, sl.slot, lampOwn);
      var age = (T - s.start) / msPerSec;           // playback seconds since it started
      var left = (sl.visEnd - T) / msPerSec;
      var x = own.x, y = own.y;
      var parent = null;
      if (s.isSubagent && s.parentId && byId.hasOwnProperty(s.parentId)) {
        var pi = byId[s.parentId], ps = slots[pi];
        if (ps.station === sl.station && sessions[pi].start <= T && T <= ps.visEnd) parent = slotPos(ps.station, ps.slot, lp.at);
      }
      if (parent && age < 0.35) {
        var k = easeOut3(age / 0.35);
        x = lerp(parent.x, own.x, k);
        y = lerp(parent.y, own.y, k);
      }
      var scale = Math.min(1, easeOut3(age / 0.18), left / 0.12);
      lp.x = x;
      lp.y = y;
      lp.age = age;
      lp.scale = clamp(scale, 0, 1);
      lp.parent = parent;
      lp.helper = s.isSubagent;
      lp.id = s.id;
      return lp;
    }

    function drawLamp(lp, alpha, frozenView) {
      var frozen = frozenView && frozenIds[lp.id];
      var a = alpha * (frozenView && !frozen ? 1 - 0.8 * dimOthers : 1);
      var r = L.orbR * (lp.helper ? 0.72 : 1) * lp.scale;
      if (lp.age < 0.5) {
        var kk = lp.age / 0.5;
        g.globalAlpha = a * (1 - kk) * 0.7;
        g.strokeStyle = C.ink;
        g.lineWidth = 1.5 * u;
        g.beginPath();
        g.arc(lp.x, lp.y, r + 16 * u * easeOut3(kk), 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = a;
      if (lp.helper) {
        g.fillStyle = C.cream;
        g.strokeStyle = C.ink;
        g.lineWidth = 2.2 * u;
        g.beginPath();
        g.arc(lp.x, lp.y, Math.max(0.1, r), 0, Math.PI * 2);
        g.fill();
        g.stroke();
      } else {
        g.fillStyle = C.ink;
        g.beginPath();
        g.arc(lp.x, lp.y, Math.max(0.1, r), 0, Math.PI * 2);
        g.fill();
      }
      if (frozen && dimOthers > 0) {
        g.globalAlpha = alpha * dimOthers;
        g.strokeStyle = C.gold;
        g.lineWidth = 3 * u;
        g.beginPath();
        g.arc(lp.x, lp.y, r + 6 * u, 0, Math.PI * 2);
        g.stroke();
      }
    }

    function drawRun(T, alpha, frozenView) {
      var i, k;
      // benches
      g.globalAlpha = alpha;
      g.fillStyle = C.ink;
      for (i = 0; i < people.length; i++) {
        var bx = L.stX[i];
        g.fillRect(bx - L.benchW / 2, L.benchY - 3 * u, L.benchW, 6 * u);
        g.fillRect(bx - L.benchW / 2 + 6 * u, L.benchY, 4 * u, 12 * u);
        g.fillRect(bx + L.benchW / 2 - 10 * u, L.benchY, 4 * u, 12 * u);
      }
      if (T === null) { g.globalAlpha = 1; return; }

      // commits: each one lays a thin brick on its station's pile (fresh bricks land dark, then settle faint)
      var pileA = alpha * (frozenView ? 1 - 0.85 * dimOthers : 1);
      var seam = Math.max(0.5, L.brick * 0.3);
      for (i = 0; i < commitsBy.length; i++) {
        var list = commitsBy[i];
        var n = 0;
        while (n < list.length && list[n] <= T) n++;
        if (!n) continue;
        var px = L.stX[i] - L.pileW / 2;
        g.globalAlpha = pileA;
        g.fillStyle = C.faint;
        g.beginPath();
        for (k = 0; k < n; k++) g.rect(px, L.benchY - 3 * u - (k + 1) * L.brick + seam, L.pileW, L.brick - seam);
        g.fill();
        for (k = Math.max(0, n - 6); k < n; k++) {
          var fresh = (T - list[k]) / msPerSec;
          if (fresh < 0.5) {
            g.globalAlpha = pileA * (1 - fresh / 0.5);
            g.fillStyle = C.ink;
            g.fillRect(px, L.benchY - 3 * u - (k + 1) * L.brick + seam, L.pileW, L.brick - seam);
          }
        }
      }

      // merges: a gold ring from the bench
      for (i = 0; i < merges.length; i++) {
        var mg = merges[i];
        if (!stationOf.hasOwnProperty(mg.person)) continue;
        var ag = (T - mg.t) / msPerSec;
        if (ag < 0 || ag > 0.8) continue;
        k = easeOut3(ag / 0.8);
        g.globalAlpha = alpha * (1 - k);
        g.strokeStyle = C.gold;
        g.lineWidth = 3 * u;
        g.beginPath();
        g.ellipse(L.stX[stationOf[mg.person]], L.benchY, (16 + 70 * k) * u, (6 + 26 * k) * u, 0, 0, Math.PI * 2);
        g.stroke();
      }

      // session lamps
      lamps.length = 0;
      for (i = 0; i < sessions.length; i++) {
        var lp = lampAt(i, T);
        if (lp) lamps.push(lp);
      }
      g.lineWidth = 1.4 * u;
      g.strokeStyle = C.graphite;
      g.globalAlpha = alpha * 0.8;
      g.beginPath();
      for (i = 0; i < lamps.length; i++) {
        lp = lamps[i];
        if (lp.parent) { g.moveTo(lp.parent.x, lp.parent.y); g.lineTo(lp.x, lp.y); }
      }
      g.stroke();
      for (i = 0; i < lamps.length; i++) drawLamp(lamps[i], alpha, frozenView);
      g.globalAlpha = 1;
    }

    /* Top of a station's commit pile at sprint time T (screen y). */
    function pileTop(station, T) {
      var list = commitsBy[station] || [];
      var n = 0;
      while (n < list.length && list[n] <= T) n++;
      return L.benchY - 3 * u - n * L.brick;
    }

    function updateRunDom(T) {
      var label = T === null ? DASH : clockLabel(T);
      if (shown.clock !== label) { clockTime.textContent = label; shown.clock = label; }
      var h = hourOf(T, sprint);
      var hl = h ? 'Hour ' + h.hour + ' of ' + h.total : '';
      if (shown.hour !== hl) { clockHour.textContent = hl; shown.hour = hl; }
      var pk = p.toFixed(4) + '/' + L.trackW;
      if (shown.p !== pk) {
        shown.p = pk;
        fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        thumb.style.transform = 'translate3d(' + (p * (L.trackW || 0)).toFixed(1) + 'px, -50%, 0) translateX(-50%)';
        var pct = String(Math.round(p * 100));
        if (shown.pct !== pct) { shown.pct = pct; scrub.setAttribute('aria-valuenow', pct); }
      }
      var icon = playing ? 'pause' : p >= 1 ? 'again' : 'play';
      if (shown.icon !== icon) {
        playBtn.innerHTML = icon === 'pause' ? ICON_PAUSE : icon === 'again' ? ICON_AGAIN : ICON_PLAY;
        playBtn.setAttribute('aria-label', icon === 'pause' ? 'Pause' : icon === 'again' ? 'Play again' : 'Play');
        shown.icon = icon;
      }
      // app callouts above their station
      for (var i = 0; i < callouts.length; i++) {
        var c = callouts[i];
        var k = T === null ? -1 : (T - c.t) / (CALLOUT_S * msPerSec);
        var op = k < 0 || k > 1 || cue !== 2 ? 0 : Math.min(1, k / 0.08, (1 - k) / 0.25);
        var key = op.toFixed(2);
        var e = calloutEls[i];
        if (e.__op !== key) {
          e.__op = key;
          e.style.opacity = key;
          e.style.visibility = op > 0 ? 'visible' : 'hidden';
        }
        if (op > 0) {
          var x = L.stX[c.station];
          var y = Math.min(L.orbTop, pileTop(c.station, T)) - 20 * u - lanes[i] * 46 * u - k * 10 * u;
          e.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%, -100%)';
        }
      }
    }

    /* ---------- controls ---------- */

    /* Listeners on this act's own controls (never window/document: those go through ctx). They live and die with
       the act's own elements, so they are kept here and removed in destroy(), not added to ctx's close list (the act
       can be mounted many times in one show). */
    var offs = [];
    function on(target, type, fn) {
      target.addEventListener(type, fn);
      offs.push(function () { target.removeEventListener(type, fn); });
    }

    function setP(v) { p = clamp(v, 0, 1); }
    function pFromEvent(e) {
      var r = track.getBoundingClientRect();
      return r.width > 0 ? (e.clientX - r.left) / r.width : p;
    }
    on(playBtn, 'mousedown', function (e) { e.preventDefault(); }); // keep focus off: Space stays the clicker
    on(playBtn, 'click', function (e) {
      e.stopPropagation();
      if (cue !== 2) return;
      if (playing) playing = false;
      else {
        if (p >= 1) setP(0);
        playing = true;
      }
      playBtn.blur();
    });
    on(scrub, 'mousedown', function (e) { e.preventDefault(); });
    on(scrub, 'pointerdown', function (e) {
      if (cue !== 2 || e.button > 0) return;
      e.preventDefault();
      dragging = true;
      playing = false;
      if (scrub.setPointerCapture) { try { scrub.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } }
      setP(pFromEvent(e));
      scrub.classList.add('is-drag');
    });
    on(scrub, 'pointermove', function (e) { if (dragging) setP(pFromEvent(e)); });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      scrub.classList.remove('is-drag');
    }
    on(scrub, 'pointerup', endDrag);
    on(scrub, 'pointercancel', endDrag);
    on(scrub, 'lostpointercapture', endDrag);

    /* ---------- freeze ---------- */

    function startFreeze(instant) {
      if (pFreeze === null) { fz = null; playing = false; return; }
      playing = false;
      if (instant) {
        setP(pFreeze);
        fz = { done: true };
        return;
      }
      var lead = 0.035;
      var pA = clamp(pFreeze - lead, 0, 1);
      var seg1 = Math.abs(p - pA) < 0.004 ? 0 : 0.7;
      fz = { t: 0, p0: p, pA: pA, seg1: seg1, seg2: 2.4, done: false };
    }

    function stepFreeze(dt) {
      if (!fz || fz.done) return;
      fz.t += dt;
      if (fz.t < fz.seg1) setP(lerp(fz.p0, fz.pA, easeInOut3(fz.t / fz.seg1)));
      else if (fz.t < fz.seg1 + fz.seg2) setP(lerp(fz.pA, pFreeze, easeOut3((fz.t - fz.seg1) / fz.seg2)));
      else {
        setP(pFreeze);
        fz.done = true;
        frozeNow(false);
      }
    }

    function frozeNow(instant) {
      if (ascii && ascii.setMode) ascii.setMode('frost');
      root.classList.add('is-frozen');
      if (instant) {
        dimOthers = 1;
        fanT = 99;
        rowEls.concat([moreEl]).forEach(function (r) { r.style.opacity = '1'; r.style.transform = 'none'; });
        return;
      }
      if (sfx && sfx.thud) sfx.thud();
      fanT = 0;
      fanRows();
    }

    function fanRows() {
      var list = rowEls.concat([moreEl]).filter(function (r) { return r.style.display !== 'none'; });
      list.forEach(function (r, i) {
        var row = rows[i];
        var from = { x: W / 2, y: L.benchY };
        if (row) {
          var si = byId[row.session.id];
          var sl = si !== undefined ? slots[si] : null;
          if (sl && sl.station >= 0) from = slotPos(sl.station, sl.slot);
        }
        var dx = from.x - (prog.offsetLeft + r.offsetLeft + 40 * u);
        var dy = from.y - (prog.offsetTop + r.offsetTop + r.offsetHeight / 2);
        if (gsap) {
          api.track(gsap.fromTo(r, { x: dx, y: dy, scale: 0.6, opacity: 0, transformOrigin: '0% 50%' },
            { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.75, delay: 0.1 + i * 0.075, ease: 'power3.out' }));
        } else {
          r.style.opacity = '1';
          r.style.transform = 'none';
        }
      });
    }

    function clearRows() {
      rowEls.concat([moreEl]).forEach(function (r) {
        if (gsap) gsap.killTweensOf(r);
        r.style.opacity = '0';
        r.style.transform = '';
      });
    }

    /* ---------- cues ---------- */

    var instantOn = false; // .is-instant is on
    var instantLeft = 0;   // seconds left on it
    var instantFrames = 0; // frames drawn since it went on
    function setScene(instant) {
      root.setAttribute('data-cue', String(cue));
      // Skip transitions for a moment: frame() lifts this after 60 ms and at least two frames (so the new styles
      // have been drawn once without transitions). No timer per cue.
      if (instant) {
        root.classList.add('is-instant');
        instantOn = true;
        instantLeft = 0.06;
        instantFrames = 0;
      } else if (instantOn) {
        instantOn = false;
        root.classList.remove('is-instant');
      }
    }

    function enter(c, dir) {
      var prevCue = cue;
      cue = c;
      var instant = dir === -1 || reduced;
      cueClock = 0;
      setScene(instant);
      root.classList.remove('is-frozen');
      fz = null;
      fanT = -1;
      holdMix = 0;

      if (c === 0) {
        resetSparks();
        snapFrom = null;
        if (ascii && ascii.setMode) ascii.setMode('breathe');
        if (!instant && W && ascii && ascii.ripple) ascii.ripple(L.chaosX, L.chaosY, 0.5);
      } else if (c === 1) {
        if (prevCue !== 0) resetSparks();
        snapFrom = null;
        skyT = instant ? SKY_SETTLED : 0;
        sky0 = skyT;
        if (instant) {
          snapFrom = sparks.map(function (s) { return sparkScreen(s); });
          bursts = [];
        }
        if (ascii && ascii.setMode) ascii.setMode('breathe');
      } else if (c === 2) {
        skyFade = prevCue === 1 && !instant ? 0.55 : 0;
        runIn = instant ? 1 : 0;
        dimOthers = 0;
        clearRows();
        if (instant) { setP(1); playing = false; }
        else { setP(0); playing = true; }
        lastP = p;
        if (ascii && ascii.setMode) ascii.setMode('flow');
      } else if (c === 3) {
        skyFade = 0;
        runIn = 1;
        dimOthers = 0;
        clearRows();
        if (ascii && ascii.setMode) ascii.setMode(instant || pFreeze === null ? 'frost' : 'flow');
        startFreeze(instant);
        if (instant && pFreeze !== null) frozeNow(true);
        if (pFreeze === null && ascii && ascii.setMode) ascii.setMode('frost');
      } else if (c === 4) {
        skyFade = 0;
        runIn = 1;
        playing = false;
        if (pFreeze !== null) setP(pFreeze);
        dimOthers = 1;
        fanT = 99;
        holdMix = instant ? 1 : 0;
        root.classList.add('is-frozen');
        rowEls.concat([moreEl]).forEach(function (r) { if (gsap) gsap.killTweensOf(r); r.style.opacity = ''; r.style.transform = 'none'; });
        if (ascii && ascii.setMode) ascii.setMode('frost');
      }
      shown = {};
      updateRunDom(hasSprint ? simTime(p, sprint) : null);
      updateDim();
    }

    function updateSkyDom(t) {
      for (var i = 0; i < 3; i++) {
        var on = landed(i, t);
        if (bLabels[i].on !== on) { bLabels[i].on = on; bLabels[i].box.classList.toggle('is-on', on); }
      }
      var rulesOn = t >= T_BEAM;
      if (shown.rules !== rulesOn) { shown.rules = rulesOn; bLabels[0].sub.classList.toggle('is-on', rulesOn); }
      var k = t < T_MARCH ? 0 : clamp((t - T_MARCH) / COUNT_UP, 0, 1);
      var ps = isNum(checks.passed) ? fmtInt(checks.passed * easeOut3(k)) : DASH;
      var fs = isNum(checks.failed) ? fmtInt(checks.failed * easeOut3(k)) : DASH;
      if (shown.ps !== ps) { labPass.textContent = ps; shown.ps = ps; }
      if (shown.fs !== fs) { labFail.textContent = fs; shown.fs = fs; }
      var labOn = t >= T_MARCH;
      if (shown.labOn !== labOn) { shown.labOn = labOn; bLabels[1].sub.classList.toggle('is-on', labOn); bLabels[2].sub.classList.toggle('is-on', labOn); }
      var cr = String(cratesAt(t));
      if (shown.cr !== cr) { towerNum.textContent = cr; shown.cr = cr; }
      var full = cratesAt(t) >= nMerged && nMerged > 0;
      if (shown.full !== full) { shown.full = full; stamp.classList.toggle('is-on', full); }
    }

    function placeStamp(top) {
      var x = Math.round(L.bx[2] + L.towerW * 0.15), y = Math.round(Math.max(H * 0.1, top + 40 * u));
      var key = x + ',' + y;
      if (shown.stamp !== key) { shown.stamp = key; stamp.style.left = x + 'px'; stamp.style.top = y + 'px'; }
    }

    function frame(dt) {
      if (!W || !H) return;
      dt = Math.min(dt || 0, 0.1);
      cueClock += dt;
      if (instantOn) {
        instantLeft -= dt;
        instantFrames++;
        if (instantLeft <= 0 && instantFrames >= 2) {
          instantOn = false;
          root.classList.remove('is-instant');
        }
      }
      g.save();
      g.translate(-W / 2, -H / 2); // draw in screen pixels (the camera stays at rest in this act)

      if (cue === 0) {
        stepChaos(dt, reduced ? 0.35 : 1);
        drawChaos(1);
      } else if (cue === 1) {
        sky0 = skyT;
        skyT += dt;
        if (skyT < T_SNAP) stepChaos(dt, reduced ? 0.35 : 1);
        else if (!snapFrom) snapFrom = sparks.map(function (s) { return sparkScreen(s); });
        for (var i = 0; i < 3; i++) {
          var tl = T_DROP[i] + DROP;
          if (sky0 < tl && skyT >= tl) {
            if (ascii && ascii.ripple) ascii.ripple(L.bx[i], L.gy, 0.6);
            if (sfx && sfx.thud) sfx.thud();
          }
        }
        var c0 = cratesAt(sky0), c1 = cratesAt(skyT);
        if (c1 > c0 && skyT - lastChime > 0.3 && sfx && sfx.chime) { sfx.chime(); lastChime = skyT; }
        var top = drawSkyline(skyT, 1);
        updateSkyDom(skyT);
        placeStamp(top);
      } else {
        if (skyFade > 0) {
          skyFade = Math.max(0, skyFade - dt);
          drawSkyline(SKY_SETTLED + skyT, easeOut3(skyFade / 0.55));
        }
        if (skyFade <= 0.2 && runIn < 1) runIn = Math.min(1, runIn + dt / 0.45);
        if (cue === 2 && playing && !dragging) {
          setP(p + dt / RUN_SECONDS);
          if (p >= 1) playing = false;
        }
        if (cue === 3) {
          stepFreeze(dt);
          if (fz && fz.done && dimOthers < 1) dimOthers = Math.min(1, dimOthers + dt / 0.6);
          if (fanT >= 0 && fanT < 99) fanT += dt;
        }
        if (cue === 4 && holdMix < 1) holdMix = Math.min(1, holdMix + dt / 0.6);
        var T = hasSprint ? simTime(p, sprint) : null;
        // merge chimes while it plays forward
        if (cue === 2 && playing && T !== null && p > lastP && sfx && sfx.chime) {
          var T0 = simTime(lastP, sprint);
          for (var m = 0; m < merges.length; m++) {
            if (merges[m].t > T0 && merges[m].t <= T && cueClock - lastChime > 0.25) { sfx.chime(); lastChime = cueClock; }
          }
        }
        lastP = p;
        var runAlpha = easeOut3(runIn) * (cue === 4 ? 1 - 0.92 * holdMix : 1);
        drawRun(T, runAlpha, cue >= 3);
        updateRunDom(T);
      }
      g.restore();
    }

    function resize(w, h) {
      W = w;
      H = h;
      readColors();
      layout();
      if (snapFrom && cue === 1) snapFrom = sparks.map(function (s) { return sparkScreen(s); });
    }

    function destroy() {
      rowEls.concat([moreEl]).forEach(function (r) { if (gsap) gsap.killTweensOf(r); });
      offs.splice(0).forEach(function (off) { off(); });
      if (ascii && typeof ascii.dim === 'function') ascii.dim([]);
      root.remove();
    }

    return { enter: enter, frame: frame, resize: resize, destroy: destroy };
  }

  STX.acts.act2 = { id: 'act2', cues: 5, mount: mount };

  STX.act2Helpers = {
    RUN_SECONDS: RUN_SECONDS,
    simTime: simTime,
    progressAt: progressAt,
    clockLabel: clockLabel,
    hourOf: hourOf,
    isFail: isFail,
    headline: headline,
    assignSlots: assignSlots,
    freezeRows: freezeRows,
    calloutLanes: calloutLanes
  };
})();
