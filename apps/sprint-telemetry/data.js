/*
 * apps/sprint-telemetry/data.js
 * The one data adapter. Reads window.SANTA_TELEMETRY (made by telemetry/run) and returns every number the show
 * uses, already shaped for the stage. Pure: no DOM, no timers, no globals touched except window.STX.
 *
 *   STX.buildShow(T, { names: STX.NAMES, scores: STX.MODEL_SCORES }) -> Show
 *   STX.busiestMoment(show.sessions) -> { t, sessions, humans } | null
 *
 * Rules: never invent a number. A missing or broken value comes out as null (the stage shows a dash), never NaN,
 * Infinity, undefined or 0. Times are milliseconds since the epoch. Receipts rows are
 * { group, label, value, basis } with value and basis as ready-to-print strings ('—' when unknown).
 * Receipts groups: 'Scale', 'Swarm', 'Code', 'Models', 'People', 'Method'.
 * If STX.ACT3 (act3-session.js, loaded before this file) is present, its run gets a Swarm row too.
 */
window.STX = window.STX || {};

(function (STX) {
  'use strict';

  /* Stage constants, verbatim from the design spec. */
  var BASELINE = { tokens: 2850, lines: 59, chars: 9277 };     // Daniel's measured ChatGPT page (issue #40)
  var HP_SERIES_TOKENS = 1440000;                              // all 7 Harry Potter books
  var WORDS_PER_TOKEN = 0.75;
  var WORDS_PER_PAGE = 250;
  var METERS_PER_SHEET = 0.0001;                               // 0.1 mm
  var GALAXY_DOT_CAP = 60000;                                  // Act I: most dots ever drawn
  var BOOK_CAP = 1500;                                         // Act I: most box sets drawn one by one
  var CHAOS_SPARK_CAP = 40;                                    // Act II: most chaos sparks drawn
  var PEOPLE_ORDER = ['daniel', 'jeramy', 'gretsky', 'kherion'];
  var DASH = '—';

  /* ---------- small safe readers ---------- */

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) { return typeof v === 'string' ? v : ''; }
  function ms(v) {
    if (typeof v === 'number') return num(v);
    if (typeof v !== 'string' || !v) return null;
    return num(Date.parse(v));
  }
  function first() {
    for (var i = 0; i < arguments.length; i++) if (arguments[i] !== null && arguments[i] !== undefined) return arguments[i];
    return null;
  }
  function div(a, b) { return a !== null && b !== null && b !== 0 ? num(a / b) : null; }

  /* ---------- formatting for Receipts (en-US style, same in every browser) ---------- */

  function commas(s) {
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  function fInt(n) { return n === null ? DASH : commas(String(Math.round(n))); }
  function fNum(n, d) { return n === null ? DASH : commas(n.toFixed(d)); }
  function fUSD(n) { return n === null ? DASH : '$' + commas(n.toFixed(2)); }
  function fPct(x) { return x === null ? DASH : (x * 100).toFixed(1) + '%'; }
  function fTime(t) { return t === null ? DASH : new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }

  function titleCase(id) { return id ? id.charAt(0).toUpperCase() + id.slice(1) : DASH; }

  /* ---------- busiest moment ---------- */

  // For each session start s, count sessions open at s + 1 ms (start <= t <= end). Keep the first maximum.
  function busiestMoment(sessions) {
    var list = arr(sessions);
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || num(s.start) === null) continue;
      var open = openAt(list, s.start + 1);
      if (open.length > 0 && (!best || open.length > best.sessions.length)) best = { t: s.start + 1, sessions: open };
    }
    if (!best) return null;
    best.humans = humansIn(best.sessions);
    return best;
  }

  function openAt(list, t) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (x && num(x.start) !== null && num(x.end) !== null && x.start <= t && t <= x.end) out.push(x);
    }
    return out;
  }

  function humansIn(sessions) {
    var seen = {};
    var n = 0;
    for (var i = 0; i < sessions.length; i++) {
      var p = sessions[i].person;
      if (p && !seen[p]) { seen[p] = true; n++; }
    }
    return n;
  }

  /* ---------- buildShow ---------- */

  function buildShow(T, extras) {
    T = obj(T);
    extras = obj(extras);
    var names = obj(extras.names || STX.NAMES);
    var scores = obj(extras.scores || STX.MODEL_SCORES);
    var modelNames = obj(names.models);
    var signatureApps = obj(names.signatureApps);
    var prApps = obj(names.prApps);
    function modelName(id) { return typeof modelNames[id] === 'string' ? modelNames[id] : id; }

    var meta = obj(T.meta);
    var scale = obj(T.scale);
    var H = obj(T.highlights);
    var swarm = obj(T.swarm);
    var credits = obj(T.credits);
    var gh = obj(credits.githubSummary);
    var breakdown = obj(scale.tokenBreakdown);

    /* Scale */
    var total = num(scale.totalTokens);
    var websites = total !== null ? Math.round(total / BASELINE.tokens) : null;
    var booksExact = first(num(obj(H.harryPotter).seriesRead), div(total, HP_SERIES_TOKENS));
    var books = booksExact !== null ? Math.round(booksExact) : null;
    var output = num(breakdown.output);
    var wordsWritten = output !== null ? output * WORDS_PER_TOKEN : null;
    var printedPages = wordsWritten !== null ? wordsWritten / WORDS_PER_PAGE : null;
    var stackMeters = printedPages !== null ? printedPages * METERS_PER_SHEET : null;
    var apiValueUSD = first(num(obj(H.equivalentApiValueUSD).value), num(scale.equivalentCostUSD));
    var readingYears = num(obj(H.readingYears).value);
    var chaosSparks = first(num(obj(H.peakSimultaneousSwarm).agents), num(scale.peakSimultaneousAgents));
    var galaxy = {
      dotCap: GALAXY_DOT_CAP,
      websitesPerDot: websites !== null ? Math.max(1, Math.ceil(websites / GALAXY_DOT_CAP)) : 1
    };

    var sprint = {
      start: first(ms(meta.sprintStart), ms(obj(credits.sprintTimeframe).start)),
      end: first(ms(meta.sprintEnd), ms(obj(credits.sprintTimeframe).end))
    };

    var checks = { passed: num(gh.checkRunsPassed), failed: num(gh.checkRunsFailed) };

    /* People */
    var metaPeople = arr(meta.people);
    var contributors = arr(credits.contributors);
    var ids = PEOPLE_ORDER.slice();
    metaPeople.concat(contributors).forEach(function (p) {
      if (p && typeof p.id === 'string' && p.id && ids.indexOf(p.id) < 0) ids.push(p.id);
    });
    function findById(list, id) {
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
      return null;
    }
    var people = ids.map(function (id) {
      var m = findById(metaPeople, id) || {};
      var c = findById(contributors, id) || {};
      var hasStats = m.hasStats === true;
      var wordsTyped = hasStats ? num(c.humanWordsTyped) : null;
      var linesAdded = num(c.linesAdded);
      var top = hasStats ? arr(c.topModels)[0] : null;
      return {
        id: id,
        name: str(m.name) || str(c.name) || titleCase(id),
        hasStats: hasStats,
        commits: num(c.commits),
        prsMerged: num(c.prsMerged),
        linesAdded: linesAdded,
        activeHours: num(c.humanActiveHours),
        tokens: hasStats ? num(c.tokens) : null,
        apiUSD: hasStats ? num(c.costUSD) : null,
        topModel: top && typeof top.model === 'string' ? modelName(top.model) : null,
        wordsTyped: wordsTyped,
        linesPerWord: wordsTyped !== null && wordsTyped > 0 && linesAdded !== null ? linesAdded / wordsTyped : null,
        signatureApp: typeof signatureApps[id] === 'string' ? signatureApps[id] : null
      };
    });
    function personName(id) {
      for (var i = 0; i < people.length; i++) if (people[i].id === id) return people[i].name;
      return titleCase(id);
    }

    var flags = [];
    metaPeople.forEach(function (p) {
      if (p && p.needsRerun === true && typeof p.id === 'string') {
        flags.push({ person: p.id, reasons: arr(p.rerunReasons).filter(function (r) { return typeof r === 'string'; }) });
      }
    });

    /* Sessions and milestones, in time order */
    var sessions = [];
    arr(swarm.sessions).forEach(function (s) {
      s = obj(s);
      var start = ms(s.start);
      if (start === null) return;
      var end = ms(s.end);
      if (end === null || end < start) end = start;
      sessions.push({
        id: s.id === undefined || s.id === null ? '' : String(s.id),
        person: str(s.contributorId) || null,
        start: start,
        end: end,
        title: str(s.title) || str(s.subagentName),
        isSubagent: s.isSubagent === true,
        parentId: str(s.parentSessionId) || null
      });
    });
    sessions.sort(function (a, b) { return a.start - b.start; });

    var milestones = [];
    arr(swarm.milestones).forEach(function (m) {
      m = obj(m);
      if (m.type !== 'commit' && m.type !== 'pr_merged') return;
      var t = ms(m.timestamp);
      if (t === null) return;
      var pr = null;
      if (m.type === 'pr_merged') {
        var match = /PR\s*#(\d+)/i.exec(str(m.label));
        pr = match ? Number(match[1]) : num(m.prNumber);
      }
      milestones.push({
        t: t,
        type: m.type,
        person: str(m.contributorId) || null,
        prNumber: pr,
        app: pr !== null && typeof prApps[pr] === 'string' ? prApps[pr] : null
      });
    });
    milestones.sort(function (a, b) { return a.t - b.t; });

    var freeze = busiestMoment(sessions);

    /* Models: ranked by file edits credited (the tracker's MVP rule) */
    var roster = arr(obj(H.modelMvp).roster).filter(function (r) { return r && typeof r.model === 'string'; });
    roster = roster.slice().sort(function (a, b) { return (num(b.fileEdits) || 0) - (num(a.fileEdits) || 0); });
    var editSum = 0;
    roster.forEach(function (r) { editSum += num(r.fileEdits) || 0; });
    function scoreOf(id) {
      var s = obj(scores[id]);
      var ovr = num(s.score);
      return { ovr: ovr, source: ovr !== null && str(s.source) ? s.source : null, checked: str(s.checked) };
    }
    var rankedAll = roster.map(function (r, i) {
      var sc = scoreOf(r.model);
      var edits = num(r.fileEdits);
      return {
        id: r.model,
        name: modelName(r.model),
        rank: i + 1,
        fileEdits: edits,
        editShare: editSum > 0 && edits !== null ? edits / editSum : null,
        costUSD: num(r.costUSD),
        ovr: sc.ovr,
        ovrSource: sc.source
      };
    });
    var models = rankedAll.slice(0, 5);

    var dl = obj(H.directorLeverage);
    var directorLeverage = {
      wordsTyped: num(dl.humanWordsTyped),
      // Output tokens only (the spec's words-written basis); the tracker's own figure also counts thinking tokens.
      aiTokensPerWord: div(output, num(dl.humanWordsTyped)),
      linesPerWord: num(dl.linesPerHumanWord)
    };

    /* ---------- Receipts ---------- */

    var receipts = [];
    var usedBasis = {};
    function row(group, label, value, basis) {
      basis = str(basis);
      if (basis) usedBasis[basis] = true;
      receipts.push({ group: group, label: label, value: value === null || value === '' ? DASH : String(value), basis: basis });
    }
    function hb(key) { return str(obj(H[key]).basis); }

    // Method: the stage's own constants and caps
    row('Method', 'Baseline: one normal prompt',
      fInt(BASELINE.tokens) + ' tokens · ' + BASELINE.lines + ' lines · ' + fInt(BASELINE.chars) + ' characters',
      'Measured by Daniel and stated in issue #40: his real prompt and the full ChatGPT Free page it returned ' +
      '(HTML + chat wrapper). Every "× that website" divides by this.');
    row('Method', 'Harry Potter series (all 7 books)', fInt(HP_SERIES_TOKENS) + ' tokens',
      'Constant for the book flood: one box set of all 7 books.');
    row('Method', 'Words per token', String(WORDS_PER_TOKEN), 'Standard rough conversion from tokens to English words.');
    row('Method', 'Words per printed page', String(WORDS_PER_PAGE), 'A typical full printed page of plain text.');
    row('Method', 'Paper thickness', '0.1 mm per sheet', 'Ordinary printer paper, one page per sheet.');
    row('Method', 'Galaxy dots drawn (Act I)',
      fInt(galaxy.dotCap) + ' dots at most · 1 dot = ' + fInt(galaxy.websitesPerDot) + ' website' +
      (galaxy.websitesPerDot === 1 ? '' : 's'),
      'At most 60,000 dots are drawn so the projector stays smooth. Past that, one dot stands for more than one ' +
      'website. The total on screen is still the real count.');
    row('Method', 'Book box sets drawn (Act I)', fInt(BOOK_CAP) + ' drawn one by one at most',
      'Up to 1,500 box sets are drawn singly. Past that, the rest become stacked blocks, each block standing for ' +
      'more than one box set, labelled with the real count.');
    row('Method', 'Chaos sparks drawn (Act II)',
      fInt(CHAOS_SPARK_CAP) + ' at most · real peak ' + fInt(chaosSparks) +
      (chaosSparks !== null && chaosSparks > CHAOS_SPARK_CAP ? ' · ' + fInt(CHAOS_SPARK_CAP) + ' drawn' : ''),
      'One spark per overlapping agent work step at the real peak (Swarm group). At most 40 are drawn so the ' +
      'collisions stay readable; past that, 40 stand for the real count. No peak in the data means no sparks.');
    var C = obj(H.constants);
    var CONST_LABELS = {
      harryPotterSeriesTokens: 'Tracker: Harry Potter series tokens',
      wordsPerToken: 'Tracker: words per token',
      readingWordsPerMinute: 'Tracker: reading speed (words per minute)',
      linesPerPrintedPage: 'Tracker: code lines per printed page',
      pagesPerTextbook: 'Tracker: pages per textbook',
      textbookThicknessCm: 'Tracker: textbook thickness (cm)'
    };
    Object.keys(C).forEach(function (k) {
      var v = num(C[k]);
      row('Method', CONST_LABELS[k] || 'Tracker: ' + k, v === null ? DASH : commas(String(v)),
        'Constant the tracker (telemetry/run) used for its own highlights.');
    });

    // Scale
    row('Scale', 'Total tokens processed', fInt(total),
      'Every token the AI models processed for the team: input, cache writes, cache reads, output and thinking.');
    var TOKEN_PARTS = [
      ['input', 'Tokens: input', 'Fresh prompt text sent to the models.'],
      ['cacheWrite', 'Tokens: cache write', 'Context saved into the prompt cache (short-lived).'],
      ['cacheWrite1h', 'Tokens: cache write (1 h)', 'Context saved into the one-hour prompt cache.'],
      ['cacheRead', 'Tokens: cache read', 'Context the models re-read from the prompt cache instead of reprocessing it.'],
      ['output', 'Tokens: output', 'Text and code the models wrote back. Used for the printed-words stack.'],
      ['thinking', 'Tokens: thinking', 'The models\' private reasoning. Left out of the printed-words stack.']
    ];
    TOKEN_PARTS.forEach(function (p) { row('Scale', p[1], fInt(num(breakdown[p[0]])), p[2]); });
    row('Scale', 'Websites (× that website)', fInt(websites),
      'Total tokens ÷ 2,850 tokens (the baseline page), rounded.');
    var hp = obj(H.harryPotter);
    row('Scale', 'Harry Potter series',
      fInt(books) + ' read (' + fNum(booksExact, 1) + ') · ' + fNum(num(hp.seriesWritten), 1) + ' written',
      hb('harryPotter'));
    row('Scale', 'Nonstop reading', fNum(readingYears, 1) + ' years', hb('readingYears'));
    row('Scale', 'Words the AI wrote', fInt(wordsWritten),
      'Output tokens only (' + fInt(output) + ') × 0.75 words per token. Thinking tokens are left out, so the claim ' +
      'is conservative.');
    row('Scale', 'Printed pages', fInt(printedPages), 'Words the AI wrote ÷ 250 words per printed page.');
    row('Scale', 'Printed stack height', fNum(stackMeters, 2) + ' m',
      'One sheet per page at 0.1 mm per sheet, shown next to a 1.7 m person.');
    var tb = obj(H.textbookStack);
    row('Scale', 'Printed code stack (tracker, not on stage)',
      fInt(num(tb.pages)) + ' pages · ' + fNum(num(tb.heightCm), 1) + ' cm', hb('textbookStack'));
    row('Scale', 'Equivalent public API value', fUSD(apiValueUSD), hb('equivalentApiValueUSD'));
    var burn = obj(H.peak60MinBurn);
    row('Scale', 'Busiest 60 minutes',
      fInt(num(burn.tokens)) + ' tokens · ' + fUSD(num(burn.costUSD)) + ' · from ' + fTime(ms(burn.start)),
      hb('peak60MinBurn'));
    row('Scale', 'Cache hit rate', fPct(num(obj(H.cacheHitRate).value)), hb('cacheHitRate'));

    // Swarm
    var ps = obj(H.peakSimultaneousSwarm);
    var psAt = first(ms(ps.at), ms(scale.peakSimultaneousAt));
    var namedAtPeak = psAt !== null ? openAt(sessions, psAt) : [];
    row('Swarm', (chaosSparks !== null ? chaosSparks + '-step peak' : 'Step peak') +
      ': overlapping agent work steps (Act II chaos sparks)',
      fInt(chaosSparks) + ' at ' + fTime(psAt) + ' · only ' + namedAtPeak.length + ' named session' +
      (namedAtPeak.length === 1 ? '' : 's') + ' from ' + humansIn(namedAtPeak) + ' people were open then, so the ' +
      'freeze uses the busiest moment below instead',
      str(ps.basis));
    row('Swarm', 'Busiest moment (Act II freeze)',
      freeze ? freeze.sessions.length + ' sessions · ' + freeze.humans + ' humans · ' + fTime(freeze.t) : DASH,
      'Most named agent sessions (main + helper agents) open at the same instant, counted from each session\'s ' +
      'start and end time.');
    var lev = obj(H.humanToAiLeverage);
    row('Swarm', 'AI-hours vs human-hours ratio',
      fNum(num(lev.value), 2) + ' (' + fNum(num(lev.agentHours), 1) + ' AI hours ÷ ' + fNum(num(lev.humanHours), 1) +
      ' human hours)', hb('humanToAiLeverage'));
    var run = obj(H.longestAutonomousRun);
    row('Swarm', 'Longest hands-off run',
      fNum(num(run.minutes), 0) + ' min · ' + fInt(num(run.toolCalls)) + ' tool calls · ' + fInt(num(run.filesEdited)) +
      ' files edited · ' + (str(run.contributorId) ? personName(run.contributorId) : DASH) + ' · ' +
      (str(run.model) ? modelName(run.model) : DASH), hb('longestAutonomousRun'));
    var A3 = obj(STX.ACT3);
    if (STX.ACT3) {
      row('Swarm', 'One prompt, hands off (Act III)',
        '1 prompt · ' + fInt(num(A3.minutes)) + ' min · ' + fInt(num(A3.steps)) + ' steps · ' +
        fInt(num(A3.humanTouches)) + ' human touches · ' + fTime(ms(A3.startedAt)) + ' → ' + fTime(ms(A3.endedAt)),
        'Jeremy\'s real Claude Code session rebuilding the Wishlist Globe (act3-session.js). The stopwatch starts at ' +
        'the agent\'s first step after the human answered its one setup question, and stops when ' +
        '`npm run check -- --app wishlist-globe` printed PASS; no human message arrives in between. Steps are tool ' +
        'calls in that window, the agent\'s and its helper agents\'. It is shorter than the longest hands-off run ' +
        'above (' + fNum(num(run.minutes), 0) + ' min · ' + fInt(num(run.toolCalls)) + ' tool calls), which starts ' +
        'at the human\'s first prompt, counts the setup question the human answered and the checks after PASS, ' +
        'and ends at the next human message.');
    }
    var subCount = sessions.filter(function (s) { return s.isSubagent; }).length;
    row('Swarm', 'Agent sessions', sessions.length + ' (' + subCount + ' helper agents)',
      'Every agent session the tracker found, main and helper agents, all teammates.');
    row('Swarm', 'AI compute vs calendar time', fNum(num(swarm.computeVsCalendarRatio), 2),
      'Total active AI working hours ÷ calendar hours of the sprint.');
    row('Swarm', 'Sprint', fTime(sprint.start) + ' → ' + fTime(sprint.end) + ' (' +
      fNum(first(num(meta.calendarHours), num(obj(credits.sprintTimeframe).calendarHours)), 1) + ' h)',
      'First to last tracked activity. The Act II speedrun squeezes this into 30 seconds.');

    // Code
    var lf = obj(H.linesForged);
    row('Code', 'Lines written',
      fInt(num(lf.gross)) + ' gross · ' + fInt(num(lf.deleted)) + ' deleted · ' + fInt(num(lf.surviving)) +
      ' surviving · ' + fInt(num(lf.commits)) + ' commits', hb('linesForged'));
    var bt = obj(H.mostBattleTestedFile);
    row('Code', 'Most battle-tested file',
      (str(bt.path) || DASH) + ' · ' + fInt(num(bt.commits)) + ' commits', hb('mostBattleTestedFile'));
    var hist = obj(meta.history);
    row('Code', 'History, un-squashed',
      fInt(num(hist.commitsCounted)) + ' commits counted of ' + fInt(num(hist.commitsSeen)) + ' seen · ' +
      fInt(num(hist.squashCopiesDropped)) + ' squash copies dropped · ' + fInt(num(hist.refsWalked)) + ' branches walked',
      'Pull-request commits are recovered from their branches so a squash merge does not hide who wrote what; the ' +
      'squash copies are then dropped so nothing is counted twice.');
    row('Code', 'Pull requests merged', fInt(num(gh.prsMerged)) + ' of ' + fInt(num(gh.prsTotal)),
      'From GitHub. App callouts in the speedrun come from the PR titles (names.js).');
    row('Code', 'Check runs', fInt(checks.passed) + ' passed · ' + fInt(checks.failed) + ' failed · ' +
      fInt(num(gh.checkRunsTotal)) + ' total',
      'GitHub check runs on the team\'s pull requests (npm run check and browser checks). Feeds the Crash-Test Lab.');

    // Models
    var mvp = rankedAll[0];
    row('Models', 'How models are ranked', 'MVP: ' + (mvp ? mvp.name : DASH), hb('modelMvp'));
    rankedAll.forEach(function (m, i) {
      var r = roster[i];
      var sc = scoreOf(m.id);
      row('Models', '#' + m.rank + ' ' + m.name,
        fInt(m.fileEdits) + ' file edits (' + fPct(m.editShare) + ') · ' + fInt(num(r.tokens)) + ' tokens · ' +
        fUSD(m.costUSD) + ' · ' + (m.ovr === null ? 'OVR ' + DASH + ' (unverified)' : 'OVR ' + m.ovr +
        (sc.checked ? ' (checked ' + sc.checked + ')' : '')),
        m.ovr === null
          ? 'OVR not filled in yet: model-scores.js, from the Artificial Analysis Intelligence Index.'
          : 'OVR from the Artificial Analysis Intelligence Index: ' + (m.ovrSource || DASH));
    });

    // People
    people.forEach(function (p) {
      row('People', p.name + (p.hasStats ? '' : ' (no AI stats yet)'),
        fInt(p.commits) + ' commits · ' + fInt(p.prsMerged) + (p.prsMerged === 1 ? ' PR' : ' PRs') + ' merged · ' + fInt(p.linesAdded) + ' lines added · ' +
        fNum(p.activeHours, 1) + ' h active · ' + fInt(p.tokens) + ' tokens · ' + fUSD(p.apiUSD) + ' · ' +
        fInt(p.wordsTyped) + ' words typed · ' + fNum(p.linesPerWord, 2) + ' lines per word · #1 model ' +
        (p.topModel || DASH) + ' · ' + (p.signatureApp || DASH),
        'Git and GitHub numbers for everyone; AI numbers only when this person has exported stats (otherwise ' +
        'a dash, never 0). Lines per word = lines added ÷ words typed into the agents.');
    });
    flags.forEach(function (f) {
      f.reasons.forEach(function (reason) {
        row('People', personName(f.person) + ': needs a re-run', reason,
          'Flag from the tracker. Shown here only; the stage shows current numbers with no mark.');
      });
    });
    row('People', 'Director leverage',
      fInt(directorLeverage.wordsTyped) + ' words typed · ' + fNum(directorLeverage.aiTokensPerWord, 0) +
      ' AI output tokens per word · ' + fNum(directorLeverage.linesPerWord, 2) + ' lines per word',
      hb('directorLeverage'));
    var aiWordsPerWord = directorLeverage.aiTokensPerWord !== null
      ? Math.round(directorLeverage.aiTokensPerWord * WORDS_PER_TOKEN) : null;
    row('People', 'Words of AI work per human word (Act IV)', fInt(aiWordsPerWord),
      'Output tokens (' + fInt(output) + ') × 0.75 words per token ÷ ' + fInt(directorLeverage.wordsTyped) +
      ' words typed, rounded. Thinking tokens are left out, like the printed-words stack; the tracker\'s own ' +
      'figure (' + fNum(num(dl.aiTokensWrittenPerHumanWord), 0) + ' tokens per word) counts them too.');

    // Any highlight basis not covered above still gets a row (new tracker highlights show up automatically).
    Object.keys(H).forEach(function (k) {
      var b = hb(k);
      if (b && !usedBasis[b]) row('Method', 'Tracker highlight: ' + k, fNum(num(obj(H[k]).value), 2), b);
    });

    return {
      baseline: { tokens: BASELINE.tokens, lines: BASELINE.lines, chars: BASELINE.chars },
      total: total,
      websites: websites,
      books: books,
      booksExact: booksExact,
      readingYears: readingYears,
      wordsWritten: wordsWritten,
      printedPages: printedPages,
      stackMeters: stackMeters,
      apiValueUSD: apiValueUSD,
      chaosSparks: chaosSparks,
      chaosSparkCap: CHAOS_SPARK_CAP,
      checks: checks,
      sprint: sprint,
      people: people,
      sessions: sessions,
      milestones: milestones,
      freeze: freeze,
      models: models,
      directorLeverage: directorLeverage,
      galaxy: galaxy,
      bookCap: BOOK_CAP,
      receipts: receipts,
      flags: flags
    };
  }

  STX.buildShow = buildShow;
  STX.busiestMoment = busiestMoment;
})(window.STX);
