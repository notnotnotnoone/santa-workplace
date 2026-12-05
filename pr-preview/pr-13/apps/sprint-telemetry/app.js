/*
 * apps/sprint-telemetry/app.js
 * Workshop Telemetry — Full-bleed continuous scrollytelling exhibit gallery.
 */
(function () {
  'use strict';

  var loadedScripts = {};
  function loadClassicScript(src) {
    if (loadedScripts[src]) return loadedScripts[src];
    loadedScripts[src] = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return loadedScripts[src];
  }

  function fmtCompact(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(Math.round(n));
  }

  function fmtInt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function fmtUsd(n) { return '$' + (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function prettyModelName(raw) {
    var s = String(raw || 'Frontier Model');
    if (/claude-opus-5-5/i.test(s)) return 'Claude Opus 5.5';
    if (/claude-sonnet-5-5/i.test(s)) return 'Claude Sonnet 5.5';
    if (/claude-haiku-5-5/i.test(s)) return 'Claude Haiku 5.5';
    if (/gemini-4-hydrogen/i.test(s)) return 'Gemini 4 Hydrogen';
    if (/gemini-4-neon-high/i.test(s)) return 'Gemini 4 Neon High';
    if (/gemini-4-neon-medium/i.test(s)) return 'Gemini 4 Neon';
    return s.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function buildTreeFromFiles(files) {
    var root = { name: 'repo', path: '', lines: 0, edits: 0, churn: 0, children: [] };
    var dirMap = { '': root };

    function ensureDir(dirPath) {
      if (dirMap[dirPath]) return dirMap[dirPath];
      var parts = dirPath.split('/');
      var name = parts[parts.length - 1];
      var parentPath = parts.slice(0, -1).join('/');
      var parent = ensureDir(parentPath);
      var node = { name: name, path: dirPath, lines: 0, edits: 0, churn: 0, children: [] };
      parent.children.push(node);
      dirMap[dirPath] = node;
      return node;
    }

    files.forEach(function (f) {
      var parts = String(f.path || '').split('/');
      var fileName = parts.pop() || 'file';
      var parentPath = parts.join('/');
      var parent = ensureDir(parentPath);
      var leaf = {
        name: fileName,
        path: f.path,
        lines: Math.max(1, f.survivingLines || f.lines || 1),
        edits: f.editCount || f.edits || 1,
        churn: f.churn || 0
      };
      parent.children.push(leaf);
    });

    function rollup(node) {
      if (!node.children || !node.children.length) return node;
      var lines = 0, edits = 0, churn = 0;
      node.children.forEach(function (ch) {
        rollup(ch);
        lines += ch.lines;
        edits = Math.max(edits, ch.edits);
        churn += ch.churn;
      });
      node.lines = lines;
      node.edits = edits;
      node.churn = churn;
      return node;
    }
    return rollup(root);
  }

  function mockTelemetry() {
    var baseMs = new Date('2026-12-04T18:00:00Z').getTime();
    var hr = function (h) { return new Date(baseMs + h * 3600000).toISOString(); };

    var cadenceProfile = [
      [14, 48, 2, 1], [22, 74, 3, 1], [38, 128, 5, 2], [64, 210, 8, 3],
      [88, 320, 12, 5], [112, 460, 15, 7], [138, 590, 18, 9], [96, 410, 14, 6],
      [52, 220, 8, 3], [24, 95, 4, 2], [18, 70, 3, 1], [28, 110, 4, 2],
      [44, 190, 6, 4], [62, 285, 9, 5], [78, 340, 11, 6], [92, 420, 13, 7],
      [104, 495, 15, 8], [118, 560, 16, 9], [86, 390, 12, 7], [58, 260, 9, 5],
      [42, 185, 7, 4], [32, 140, 5, 3], [26, 115, 4, 2], [16, 65, 3, 2]
    ];
    var cadence = cadenceProfile.map(function (p, i) {
      return { ts: hr(i * 2), tokens: p[0] * 1000000, actions: p[1], activeAgents: p[2], commits: p[3] };
    });

    var tracks = [
      { id: 'm1', parentId: null, modelId: 'claude-opus-5-5', label: '3D Desk & Aurora Sky', startIso: hr(1), endIso: hr(15), tokens: 245000000, equivalentUsd: 210.4, actionCount: 840, workingTurns: [[hr(1), hr(5)], [hr(6), hr(11)], [hr(12), hr(15)]] },
      { id: 'm2', parentId: 'm1', modelId: 'claude-sonnet-5-5', label: 'Shader & Blotter Labels', startIso: hr(3), endIso: hr(10), tokens: 88000000, equivalentUsd: 64.2, actionCount: 410, workingTurns: [[hr(3), hr(6)], [hr(7), hr(10)]] },
      { id: 'm3', parentId: null, modelId: 'claude-opus-5-5', label: 'Polar Observatory', startIso: hr(5), endIso: hr(21), tokens: 268000000, equivalentUsd: 224.8, actionCount: 920, workingTurns: [[hr(5), hr(12)], [hr(14), hr(21)]] },
      { id: 'm4', parentId: 'm3', modelId: 'gemini-4-hydrogen-medium', label: 'Star Catalog & Poster Export', startIso: hr(7), endIso: hr(16), tokens: 74000000, equivalentUsd: 49.5, actionCount: 380, workingTurns: [[hr(7), hr(11)], [hr(12), hr(16)]] },
      { id: 'm5', parentId: null, modelId: 'claude-opus-5-5', label: 'Sleigh Sim Physics', startIso: hr(10), endIso: hr(28), tokens: 215000000, equivalentUsd: 186.0, actionCount: 790, workingTurns: [[hr(10), hr(17)], [hr(20), hr(27)]] },
      { id: 'm6', parentId: 'm5', modelId: 'claude-haiku-5-5', label: 'Collision & Wind Tests', startIso: hr(13), endIso: hr(22), tokens: 32000000, equivalentUsd: 14.4, actionCount: 310, workingTurns: [[hr(13), hr(17)], [hr(18), hr(22)]] },
      { id: 'm7', parentId: null, modelId: 'claude-sonnet-5-5', label: 'Workshop Radio Synth', startIso: hr(14), endIso: hr(30), tokens: 112000000, equivalentUsd: 88.4, actionCount: 540, workingTurns: [[hr(14), hr(20)], [hr(23), hr(29)]] },
      { id: 'm8', parentId: null, modelId: 'gemini-4-neon-medium', label: 'Workshop Telemetry Gallery', startIso: hr(22), endIso: hr(42), tokens: 124000000, equivalentUsd: 96.2, actionCount: 680, workingTurns: [[hr(22), hr(29)], [hr(31), hr(38)], [hr(39), hr(42)]] },
      { id: 'm9', parentId: 'm8', modelId: 'gemini-4-hydrogen-medium', label: 'WebGL2 Shaders & Treemap', startIso: hr(25), endIso: hr(39), tokens: 68000000, equivalentUsd: 44.6, actionCount: 410, workingTurns: [[hr(25), hr(32)], [hr(34), hr(39)]] },
      { id: 'm10', parentId: 'm8', modelId: 'claude-haiku-5-5', label: 'Playwright Visual QA', startIso: hr(32), endIso: hr(43), tokens: 24000000, equivalentUsd: 11.2, actionCount: 290, workingTurns: [[hr(32), hr(37)], [hr(39), hr(43)]] },
      { id: 'm11', parentId: null, modelId: 'claude-opus-5-5', label: 'Gift Ledger & Routing', startIso: hr(26), endIso: hr(44), tokens: 138000000, equivalentUsd: 118.5, actionCount: 610, workingTurns: [[hr(26), hr(34)], [hr(36), hr(44)]] },
      { id: 'm12', parentId: 'm11', modelId: 'claude-sonnet-5-5', label: 'Mobile Touch Polish', startIso: hr(34), endIso: hr(46), tokens: 32000000, equivalentUsd: 40.4, actionCount: 280, workingTurns: [[hr(34), hr(40)], [hr(42), hr(46)]] }
    ];

    var milestones = [
      { ts: hr(4), type: 'commit', ref: 'a1c902f', title: 'Kernel & contract foundation', author: 'Daniel' },
      { ts: hr(8), type: 'pr', ref: '#4', title: 'Check: app palette blocks', author: 'Daniel' },
      { ts: hr(12), type: 'pr', ref: '#9', title: '3D Desk phase 0 groundwork', author: 'Daniel' },
      { ts: hr(16), type: 'commit', ref: 'f821e4a', title: 'Polar sky & star catalog', author: 'Jeramy' },
      { ts: hr(21), type: 'pr', ref: '#10', title: 'Polar Observatory', author: 'Jeramy' },
      { ts: hr(27), type: 'pr', ref: '#14', title: 'Sleigh Sim 3D flight loop', author: 'Jeramy' },
      { ts: hr(31), type: 'pr', ref: '#16', title: 'Workshop Radio & audio mixer', author: 'Gretsky' },
      { ts: hr(36), type: 'commit', ref: '7d31a10', title: 'Interactive treemap & river', author: 'Daniel' },
      { ts: hr(41), type: 'pr', ref: '#18', title: 'Gift Ledger & North Pole route', author: 'Kherion' },
      { ts: hr(45), type: 'pr', ref: '#21', title: 'Workshop Telemetry Gallery', author: 'Daniel' }
    ];

    var clockTotals = [980, 1140, 820, 410, 190, 95, 60, 85, 140, 260, 340, 420, 480, 520, 560, 610, 680, 740, 810, 720, 640, 580, 790, 920];
    var hourlyClock = clockTotals.map(function (tot, h) {
      return {
        hour: h,
        total: tot,
        read: Math.round(tot * 0.27),
        edit: Math.round(tot * 0.22),
        terminal: Math.round(tot * 0.25),
        git: Math.round(tot * 0.12)
      };
    });

    var churnSeries = [];
    for (var ci = 0; ci < 18; ci++) {
      var u = ci / 17;
      var added = Math.round(1800 + Math.pow(u, 1.35) * 36620);
      var deleted = Math.round(120 + Math.pow(u, 1.55) * 6110);
      churnSeries.push({
        ts: hr(Math.round(u * 46)),
        sha: ['6c937ca', '5f059ba', '28ef649', 'e28f9ea', '8b14c01', '9a22f10', 'c44e812', 'd910a33', 'e12b741', 'f339c18', '104a82b', '229c41e', '381d90a', '492e11c', '553f20d', '674a31e', '785b42f', '896c53a'][ci],
        message: 'Sprint milestone ' + (ci + 1),
        cumAdded: added,
        cumDeleted: deleted,
        netLines: added - deleted
      });
    }

    var mockFiles = [
      { path: 'core/desk-3d.js', survivingLines: 840, editCount: 19, churn: 2420 },
      { path: 'core/aurora.js', survivingLines: 245, editCount: 9, churn: 580 },
      { path: 'core/noel.js', survivingLines: 420, editCount: 8, churn: 640 },
      { path: 'core/windows.js', survivingLines: 210, editCount: 6, churn: 310 },
      { path: 'core/shell.css', survivingLines: 740, editCount: 14, churn: 1290 },
      { path: 'core/tokens.css', survivingLines: 112, editCount: 7, churn: 210 },
      { path: 'core/manifest.js', survivingLines: 44, editCount: 6, churn: 88 },
      { path: 'apps/polar-observatory/app.js', survivingLines: 1120, editCount: 12, churn: 1840 },
      { path: 'apps/polar-observatory/catalog.js', survivingLines: 860, editCount: 4, churn: 910 },
      { path: 'apps/polar-observatory/app.css', survivingLines: 410, editCount: 9, churn: 620 },
      { path: 'apps/sleigh-sim/app.js', survivingLines: 1480, editCount: 15, churn: 2680 },
      { path: 'apps/sleigh-sim/physics.js', survivingLines: 620, editCount: 11, churn: 1120 },
      { path: 'apps/sleigh-sim/app.css', survivingLines: 380, editCount: 7, churn: 490 },
      { path: 'apps/workshop-radio/app.js', survivingLines: 790, editCount: 10, churn: 1240 },
      { path: 'apps/workshop-radio/synth.js', survivingLines: 460, editCount: 8, churn: 710 },
      { path: 'apps/gift-ledger/app.js', survivingLines: 940, editCount: 11, churn: 1450 },
      { path: 'apps/sprint-telemetry/app.js', survivingLines: 540, editCount: 13, churn: 980 },
      { path: 'apps/sprint-telemetry/components.js', survivingLines: 780, editCount: 9, churn: 1190 },
      { path: 'apps/sprint-telemetry/charts.js', survivingLines: 620, editCount: 8, churn: 910 },
      { path: 'apps/sprint-telemetry/app.css', survivingLines: 760, editCount: 11, churn: 1120 },
      { path: 'tools/check.mjs', survivingLines: 415, editCount: 7, churn: 520 },
      { path: 'docs/desk-concept.md', survivingLines: 118, editCount: 6, churn: 260 },
      { path: 'AGENTS.md', survivingLines: 170, editCount: 10, churn: 340 },
      { path: 'vendor/three/three.js', survivingLines: 4430, editCount: 1, churn: 4430 },
      { path: 'vendor/gsap/gsap.min.js', survivingLines: 540, editCount: 1, churn: 540 }
    ];

    return {
      sprint: { title: "Santa's Workplace (Mock Preview)", startIso: hr(0), endIso: hr(48), calendarHours: 48 },
      scale: { totalTokens: 1420000000, equivalentApiValueUsd: 1148.60, agentComputeHours: 46.8, totalLinesWritten: 38420, peakParallelAgents: 18, cadence: cadence },
      swarm: {
        agentComputeHours: 46.8,
        calendarHours: 48.0,
        timeCompressionMultiplier: 0.98,
        maxSimultaneousAgents: 18,
        models: [
          { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', colorSlot: 'cyan', tokens: 866000000, sharePct: 61.0, equivalentUsd: 739.7, sessionCount: 28 },
          { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', colorSlot: 'teal', tokens: 232000000, sharePct: 16.3, equivalentUsd: 193.0, sessionCount: 19 },
          { id: 'gemini-4-hydrogen-medium', name: 'Gemini 4 Hydrogen', colorSlot: 'gold', tokens: 142000000, sharePct: 10.0, equivalentUsd: 94.1, sessionCount: 14 },
          { id: 'gemini-4-neon-medium', name: 'Gemini 4 Neon', colorSlot: 'slate', tokens: 124000000, sharePct: 8.7, equivalentUsd: 96.2, sessionCount: 11 },
          { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', colorSlot: 'coral', tokens: 56000000, sharePct: 4.0, equivalentUsd: 25.6, sessionCount: 9 }
        ],
        tracks: tracks,
        milestones: milestones
      },
      engine: {
        totalAutonomousActions: 9840, filesRead: 2610, filesEdited: 2190, terminalAndTestCommands: 2480, subagentsSpawned: 164, peakActivityHour: 1,
        hourlyClock: hourlyClock
      },
      codebase: {
        linesAdded: 38420, linesDeleted: 6230, netSurvivingLines: 32190, totalFiles: 68, totalCommits: 128,
        mostRewrittenFile: { path: 'core/desk-3d.js', edits: 19, lines: 840 },
        churnSeries: churnSeries,
        tree: buildTreeFromFiles(mockFiles)
      },
      credits: {
        humans: [
          { name: 'Daniel', handle: 'notnotnotnoone', role: 'Core Architect & Director', commits: 62, prsMerged: 24, humanWordsTyped: 68420, activeHours: 28.4 },
          { name: 'Jeramy', handle: 'EvoCat123', role: '3D & Simulation Lead', commits: 34, prsMerged: 11, humanWordsTyped: 24810, activeHours: 19.2 },
          { name: 'Gretsky', handle: 'gretsky', role: 'Audio & App Builder', commits: 19, prsMerged: 7, humanWordsTyped: 14290, activeHours: 14.6 },
          { name: 'Kherion', handle: 'kherion', role: 'App Builder', commits: 13, prsMerged: 5, humanWordsTyped: 9840, activeHours: 11.8 }
        ],
        colophon: { sprintRangeLabel: 'Dec 04 – Dec 06, 2026 (Mock)', models: ['Claude Opus 5.5', 'Claude Sonnet 5.5', 'Gemini 4 Hydrogen', 'Gemini 4 Neon', 'Claude Haiku 5.5'] }
      }
    };
  }

  function normalizeTelemetry(raw) {
    var fb = mockTelemetry();
    if (!raw || typeof raw !== 'object') return fb;

    // Support PR #12 window.SANTA_TELEMETRY schema cleanly
    var meta = raw.meta || raw.sprint || {};
    var sc = raw.scale || {};
    var sw = raw.swarm || {};
    var en = raw.engine || {};
    var cb = raw.codebase || {};
    var cr = raw.credits || {};

    var cadence = (sc.cadenceHourly || sc.cadence || []).map(function (c) {
      return { ts: c.hour || c.ts, tokens: c.tokens || 0, actions: c.actions || 0, activeAgents: c.activeAgents || 0, commits: c.commits || 0 };
    });

    var colorSlots = ['cyan', 'teal', 'gold', 'coral', 'slate', 'silver'];
    var models = (sw.modelRoster || sw.models || []).map(function (m, idx) {
      var id = m.id || m.model || ('model-' + idx);
      return {
        id: id,
        name: prettyModelName(m.name || m.model || id),
        colorSlot: m.colorSlot || colorSlots[idx % colorSlots.length],
        tokens: m.totalTokens || m.tokens || 0,
        sharePct: m.sharePct || 0,
        equivalentUsd: m.costUSD || m.equivalentUsd || 0,
        sessionCount: m.sessionCount || 0
      };
    });

    var tracks = (sw.sessions || sw.tracks || []).map(function (s, idx) {
      return {
        id: s.id || ('s-' + idx),
        parentId: s.parentSessionId || s.parentId || null,
        modelId: s.primaryModel || s.modelId || (models[0] && models[0].id) || 'claude-opus-5-5',
        label: s.workspaceLabel || s.label || ('Session ' + (idx + 1)),
        startIso: s.start || s.startIso,
        endIso: s.end || s.endIso,
        tokens: s.totalTokens || s.tokens || 0,
        equivalentUsd: s.costUSD || s.equivalentUsd || 0,
        actionCount: s.toolCount || s.actionCount || 0,
        workingTurns: s.workingTurns || []
      };
    });

    var milestones = (sw.milestones || []).map(function (m) {
      return {
        ts: m.timestamp || m.ts,
        type: (m.type === 'pr_merged' || m.type === 'pr') ? 'pr' : 'commit',
        ref: m.prNumber ? ('#' + m.prNumber) : (m.hash || m.ref || ''),
        title: m.label || m.title || '',
        author: m.contributorId || m.author || 'team'
      };
    });

    // Convert UTC hourly buckets into local 24h clock
    var localHours = Array.from({ length: 24 }, function (_, h) {
      return { hour: h, total: 0, read: 0, edit: 0, terminal: 0, git: 0 };
    });
    var tzOffsetHrs = Math.round(-new Date().getTimezoneOffset() / 60);
    if (Array.isArray(en.hourlyDistribution24h) && en.hourlyDistribution24h.length) {
      en.hourlyDistribution24h.forEach(function (b) {
        var lh = ((b.hourUtc + tzOffsetHrs) % 24 + 24) % 24;
        var slot = localHours[lh];
        slot.total += b.total || 0;
        slot.read += b.reading || 0;
        slot.edit += b.editing || 0;
        slot.terminal += b.terminal || 0;
        slot.git += b.git || 0;
      });
    } else if (Array.isArray(en.hourlyClock)) {
      localHours = en.hourlyClock;
    }
    var peakHrObj = localHours.reduce(function (best, cur) { return cur.total > best.total ? cur : best; }, localHours[0]);

    var files = Array.isArray(cb.files) ? cb.files : [];
    var nonVendor = files.filter(function (f) { return String(f.path || '').indexOf('vendor/') !== 0; });
    var mostRewritten = nonVendor.slice().sort(function (a, b) {
      return (b.editCount - a.editCount) || (b.churn - a.churn);
    })[0] || cb.mostRewrittenFile || fb.codebase.mostRewrittenFile;

    var churnSeries = (cb.evolution || cb.churnSeries || []).map(function (c) {
      return {
        ts: c.timestamp || c.ts,
        sha: c.shortHash || c.sha || '',
        message: c.message || '',
        cumAdded: c.cumAdded || 0,
        cumDeleted: c.cumDeleted || 0,
        netLines: c.netLines || 0
      };
    });

    var humans = (cr.contributors || cr.humans || []).map(function (h) {
      return {
        name: h.name || h.id || 'Contributor',
        handle: h.id || h.handle || '',
        role: h.role || (h.commits > 5 ? 'Core Architect & Director' : 'App Builder'),
        commits: h.commits || 0,
        prsMerged: h.prsMerged || 0,
        humanWordsTyped: h.humanWordsTyped || 0,
        activeHours: h.humanActiveHours || h.activeHours || 0
      };
    });

    var startIso = meta.sprintStart || meta.startIso || fb.sprint.startIso;
    var endIso = meta.sprintEnd || meta.endIso || fb.sprint.endIso;
    var calHrs = meta.calendarHours || fb.sprint.calendarHours;
    var compHrs = sc.totalAgentComputeHours || sw.agentComputeHours || fb.scale.agentComputeHours;

    return {
      sprint: { title: "Santa's Workplace", startIso: startIso, endIso: endIso, calendarHours: calHrs },
      scale: {
        totalTokens: sc.totalTokens || fb.scale.totalTokens,
        equivalentApiValueUsd: sc.equivalentCostUSD || sc.equivalentApiValueUsd || fb.scale.equivalentApiValueUsd,
        agentComputeHours: compHrs,
        totalLinesWritten: sc.totalLinesAdded || sc.totalLinesWritten || fb.scale.totalLinesWritten,
        peakParallelAgents: sc.peakSimultaneousAgents || sc.peakParallelAgents || fb.scale.peakParallelAgents,
        cadence: cadence.length ? cadence : fb.scale.cadence
      },
      swarm: {
        agentComputeHours: compHrs,
        calendarHours: calHrs,
        timeCompressionMultiplier: calHrs ? (compHrs / calHrs) : (sw.computeVsCalendarRatio || 0),
        maxSimultaneousAgents: sc.peakSimultaneousAgents || sw.maxSimultaneousAgents || fb.swarm.maxSimultaneousAgents,
        models: models.length ? models : fb.swarm.models,
        tracks: tracks.length ? tracks : fb.swarm.tracks,
        milestones: milestones.length ? milestones : fb.swarm.milestones
      },
      engine: {
        totalAutonomousActions: en.totalActions || en.totalAutonomousActions || fb.engine.totalAutonomousActions,
        filesRead: en.filesRead || fb.engine.filesRead,
        filesEdited: en.filesEdited || fb.engine.filesEdited,
        terminalAndTestCommands: en.commandsRun || en.terminalAndTestCommands || fb.engine.terminalAndTestCommands,
        subagentsSpawned: en.subagentsSpawned || fb.engine.subagentsSpawned,
        peakActivityHour: peakHrObj ? peakHrObj.hour : fb.engine.peakActivityHour,
        hourlyClock: localHours
      },
      codebase: {
        linesAdded: sc.totalLinesAdded || cb.linesAdded || fb.codebase.linesAdded,
        linesDeleted: sc.totalLinesDeleted || cb.linesDeleted || fb.codebase.linesDeleted,
        netSurvivingLines: sc.netSurvivingLines || cb.netSurvivingLines || fb.codebase.netSurvivingLines,
        totalFiles: files.length || cb.totalFiles || fb.codebase.totalFiles,
        totalCommits: churnSeries.length || cb.totalCommits || fb.codebase.totalCommits,
        mostRewrittenFile: {
          path: mostRewritten.path || 'AGENTS.md',
          edits: mostRewritten.editCount || mostRewritten.edits || 1,
          lines: mostRewritten.survivingLines || mostRewritten.lines || 0
        },
        churnSeries: churnSeries.length ? churnSeries : fb.codebase.churnSeries,
        tree: files.length ? buildTreeFromFiles(files) : fb.codebase.tree
      },
      credits: {
        humans: humans.length ? humans : fb.credits.humans,
        colophon: {
          sprintRangeLabel: new Date(startIso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' – ' +
            new Date(endIso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          models: (models.length ? models : fb.swarm.models).map(function (m) { return m.name; })
        }
      }
    };
  }

  NOEL.registerApp({
    id: 'sprint-telemetry',
    mount: function (root, ctx) {
      var alive = true;
      var soundEnabled = false;
      var audioCtxRef = null;

      ctx.cleanup(function () { alive = false; });

      function playClickSound() {
        if (!soundEnabled) return;
        try {
          if (!audioCtxRef) audioCtxRef = ctx.audio;
          var ac = audioCtxRef.context;
          var now = ac.currentTime;
          var osc = ac.createOscillator();
          var gain = ac.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1180, now);
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.028);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
          osc.connect(gain);
          gain.connect(audioCtxRef.output);
          osc.start(now);
          osc.stop(now + 0.036);
        } catch (e) { /* audio blocked or unavailable */ }
      }

      // Immediate shell skeleton so mount() has real layout right away
      root.innerHTML =
        '<div class="st-frame" aria-hidden="true"></div>' +
        '<div class="st-scroll">' +
          '<div class="st-shell">' +
            '<aside class="st-rail" aria-label="Telemetry index and readouts">' +
              '<div class="st-rail-top">' +
                '<div class="st-kicker"><span class="st-live-dot" aria-hidden="true"></span><span>Workshop Ticker</span></div>' +
                '<nav class="st-chapters" aria-label="Exhibits">' +
                  '<button type="button" class="st-chapter-btn is-active" data-target="ex-1"><span class="st-chapter-num">01</span><span class="st-chap-label">The Scale</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-2"><span class="st-chapter-num">02</span><span class="st-chap-label">The Swarm</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-3"><span class="st-chapter-num">03</span><span class="st-chap-label">The Engine</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-4"><span class="st-chapter-num">04</span><span class="st-chap-label">The Codebase</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-5"><span class="st-chapter-num">05</span><span class="st-chap-label">The Credits</span></button>' +
                '</nav>' +
                '<div class="st-rail-readout"></div>' +
              '</div>' +
              '<div class="st-rail-foot">' +
                '<div class="st-rail-foot-row">' +
                  '<span class="st-sprint-dates"></span>' +
                  '<div class="st-rail-controls">' +
                    '<button type="button" class="st-data-btn" aria-pressed="false">Data: Live</button>' +
                    '<button type="button" class="st-sound-btn" aria-pressed="false">Sound: Off</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</aside>' +
            '<main class="st-stage">' +
              '<section id="ex-1" class="st-exhibit st-exhibit--scale" data-exhibit="1">' +
                '<div class="st-ascii-layer"></div>' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">01 / 05 — The Scale</p><h1 class="st-title">Built in One Weekend</h1><p class="st-subtitle">A procedural aurora shaped directly by every token, commit, and parallel agent surge across the sprint.</p><hr class="st-rule"></header>' +
                '<div class="st-scale-viz"><div class="st-wave-wrap"><canvas class="st-canvas st-wave-canvas"></canvas></div></div>' +
                '<div class="st-scale-metrics"></div>' +
              '</section>' +
              '<section id="ex-2" class="st-exhibit st-exhibit--swarm" data-exhibit="2">' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">02 / 05 — The Swarm &amp; The Roster</p><h2 class="st-title">Parallel Hive Mind</h2><p class="st-subtitle">Every agent session and subagent branch plotted across sprint time, with commits and merged pull requests pinned above.</p><hr class="st-rule"></header>' +
                '<div class="st-swarm-stage">' +
                  '<div class="st-stage-bar"><span>Active Working Turns · Color-Coded by Model</span><span class="st-swarm-filter-status">Showing all models</span></div>' +
                  '<div class="st-swarm-canvas-wrap"><canvas class="st-canvas st-swarm-canvas"></canvas></div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-3" class="st-exhibit st-exhibit--engine" data-exhibit="3">' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">03 / 05 — The Autonomous Engine</p><h2 class="st-title">Agents in Motion</h2><p class="st-subtitle">Every file read, edit, terminal test, browser check, and git operation pulsing through the live signal wall.</p><hr class="st-rule"></header>' +
                '<div class="st-engine-grid">' +
                  '<div class="st-slats-panel">' +
                    '<div class="st-slats-layer"></div>' +
                    '<div class="st-slats-legend"><span>Move cursor to stir live fluid glints</span><span>Click to send an action ripple</span></div>' +
                  '</div>' +
                  '<div class="st-clock-panel">' +
                    '<div class="st-clock-wrap"><canvas class="st-canvas st-clock-canvas"></canvas></div>' +
                    '<div class="st-clock-caption"><span>24H Sprint Clock (Local)</span><span>Gold = Peak Hour</span></div>' +
                  '</div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-4" class="st-exhibit st-exhibit--codebase" data-exhibit="4">' +
                '<div class="st-codebase-sticky">' +
                  '<div class="st-codebase-top">' +
                    '<header class="st-exhibit-head"><p class="st-eyebrow">04 / 05 — The Codebase</p><h2 class="st-title">Creation &amp; Architecture</h2><p class="st-subtitle st-codebase-sub">Scroll or toggle between cumulative code churn and the interactive repository treemap.</p><hr class="st-rule"></header>' +
                    '<div class="st-beat-tabs"></div>' +
                  '</div>' +
                  '<div class="st-codebase-stage">' +
                    '<div class="st-beat st-beat--river is-active"><div class="st-river-wrap"><canvas class="st-canvas st-river-canvas"></canvas></div></div>' +
                    '<div class="st-beat st-beat--tree">' +
                      '<div class="st-treemap-toolbar"><div class="st-breadcrumbs"></div><div class="st-tree-actions"></div></div>' +
                      '<div class="st-treemap-canvas"></div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-5" class="st-exhibit st-exhibit--credits" data-exhibit="5">' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">05 / 05 — The Credits</p><h2 class="st-title">The Humans Behind It</h2><p class="st-subtitle">Directed, reviewed, and shipped by the team behind Santa\'s Workplace.</p><hr class="st-rule"></header>' +
                '<div class="st-credits-grid">' +
                  '<div class="st-poster-roll"></div>' +
                  '<div class="st-spiral" aria-label="Interactive sprint highlight plates"></div>' +
                '</div>' +
                '<footer class="st-colophon"></footer>' +
              '</section>' +
            '</main>' +
          '</div>' +
        '</div>' +
        '<div class="st-tooltip" role="status" aria-live="polite"></div>';

      var scrollEl = root.querySelector('.st-scroll');
      var tooltipEl = root.querySelector('.st-tooltip');
      var soundBtn = root.querySelector('.st-sound-btn');
      var dataBtn = root.querySelector('.st-data-btn');

      ctx.on(soundBtn, 'click', function () {
        soundEnabled = !soundEnabled;
        soundBtn.classList.toggle('is-on', soundEnabled);
        soundBtn.setAttribute('aria-pressed', String(soundEnabled));
        soundBtn.textContent = soundEnabled ? 'Sound: On' : 'Sound: Off';
        if (soundEnabled) playClickSound();
      });

      function createSubCtx(parent) {
        var subs = [];
        var sub = {
          env: parent.env,
          token: parent.token,
          on: function (t, ty, fn, opts) {
            var off = parent.on(t, ty, fn, opts);
            subs.push(off);
            return off;
          },
          frame: function (fn) {
            var off = parent.frame(fn);
            subs.push(off);
            return off;
          },
          cleanup: function (fn) {
            subs.push(fn);
          }
        };
        return {
          ctx: sub,
          dispose: function () {
            subs.splice(0).reverse().forEach(function (fn) { try { fn(); } catch (e) {} });
          }
        };
      }

      Promise.all([
        loadClassicScript('apps/sprint-telemetry/telemetry-data.js'),
        loadClassicScript('apps/sprint-telemetry/components.js'),
        loadClassicScript('apps/sprint-telemetry/charts.js')
      ]).then(function () {
        if (!alive) return;
        var comp = window.__NOEL_ST_COMPONENTS;
        var charts = window.__NOEL_ST_CHARTS;
        if (!comp || !charts) return;

        var liveRaw = window.NOEL_SPRINT_TELEMETRY || window.SANTA_TELEMETRY;
        var useMock = !liveRaw;
        var liveData = normalizeTelemetry(liveRaw);
        var currentWeather = ctx.state.get('world.weather') || 'clear';

        // Upgrade chapter buttons with Elias rolling labels
        root.querySelectorAll('.st-chapter-btn').forEach(function (btn) {
          var lbl = btn.querySelector('.st-chap-label');
          if (lbl) lbl.replaceWith(comp.createRollingLabel(lbl.textContent));
          ctx.on(btn, 'click', function () {
            var target = root.querySelector('#' + btn.dataset.target);
            if (target) {
              playClickSound();
              target.scrollIntoView({ behavior: ctx.env.reducedMotion ? 'auto' : 'smooth', block: 'start' });
            }
          });
        });

        // Upgrade Exhibit titles with Elias MaskedWord kerning reveals
        [
          ['#ex-1', 'Built in One Weekend'],
          ['#ex-2', 'Parallel Hive Mind'],
          ['#ex-3', 'Agents in Motion'],
          ['#ex-4', 'Creation & Architecture'],
          ['#ex-5', 'The Humans Behind It']
        ].forEach(function (pair) {
          var head = root.querySelector(pair[0] + ' .st-exhibit-head');
          var title = head && head.querySelector('.st-title');
          if (head && title) comp.mountMaskedHeading(head, title, pair[1], ctx);
        });

        // Mount persistent WebGL2 layers once on outer ctx
        var asciiApi = comp.createGradientASCII(root.querySelector('.st-ascii-layer'), ctx);
        var slatsApi = comp.createMicroSlats(root.querySelector('.st-slats-layer'), ctx);
        var activeWaveApi = null;

        var applyWeather = function (w) {
          currentWeather = w || 'clear';
          asciiApi.setWeather(currentWeather);
          if (activeWaveApi) activeWaveApi.setWeather(currentWeather);
        };
        applyWeather(currentWeather);
        ctx.state.watch('world.weather', applyWeather);

        var dataSub = null;
        ctx.cleanup(function () { if (dataSub) { dataSub.dispose(); dataSub = null; } });

        function renderDataset(data) {
          if (dataSub) dataSub.dispose();
          dataSub = createSubCtx(ctx);
          var sctx = dataSub.ctx;

          root.querySelector('.st-sprint-dates').textContent = data.credits.colophon.sprintRangeLabel;

          // Side-rail readouts
          var railHost = root.querySelector('.st-rail-readout');
          function kvHtml(k, v, cls) {
            return '<div class="st-kv"><span class="st-kv-k">' + k + '</span><span class="st-kv-v ' + (cls || '') + '">' + v + '</span></div>';
          }
          railHost.innerHTML =
            '<div class="st-rail-panel is-active" data-rail="1">' +
              '<div class="st-rail-section-label">01 · Scale Telemetry</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Tokens Processed', fmtCompact(data.scale.totalTokens), 'st-kv-v--accent') +
                kvHtml('Equivalent API Value', fmtUsd(data.scale.equivalentApiValueUsd), 'st-kv-v--gold') +
                kvHtml('Agent Compute', data.scale.agentComputeHours.toFixed(1) + ' hrs') +
                kvHtml('Lines Written', fmtInt(data.scale.totalLinesWritten)) +
                kvHtml('Peak Parallel Agents', String(data.scale.peakParallelAgents)) +
              '</div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="2">' +
              '<div class="st-rail-section-label">02 · Swarm &amp; Roster</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Agent Compute', data.swarm.agentComputeHours.toFixed(1) + ' hrs', 'st-kv-v--accent') +
                kvHtml('Calendar Span', data.swarm.calendarHours.toFixed(1) + ' hrs') +
                kvHtml('Parallel Ratio', data.swarm.timeCompressionMultiplier.toFixed(2) + 'x') +
                kvHtml('Max Simultaneous', String(data.swarm.maxSimultaneousAgents), 'st-kv-v--gold') +
              '</div>' +
              '<div class="st-rail-section-label">Model Roster (Click to Filter)</div>' +
              '<div class="st-roster"></div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="3">' +
              '<div class="st-rail-section-label">03 · Autonomous Engine</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Total Actions', fmtInt(data.engine.totalAutonomousActions), 'st-kv-v--accent') +
                kvHtml('Files Read / Edited', fmtInt(data.engine.filesRead) + ' / ' + fmtInt(data.engine.filesEdited)) +
                kvHtml('Terminal &amp; Tests', fmtInt(data.engine.terminalAndTestCommands)) +
                kvHtml('Subagents Spawned', fmtInt(data.engine.subagentsSpawned)) +
                kvHtml('Peak Hour (Local)', String(data.engine.peakActivityHour).padStart(2, '0') + ':00', 'st-kv-v--gold') +
              '</div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="4">' +
              '<div class="st-rail-section-label">04 · Codebase</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Lines Added', '+' + fmtInt(data.codebase.linesAdded), 'st-kv-v--accent') +
                kvHtml('Lines Deleted', '-' + fmtInt(data.codebase.linesDeleted)) +
                kvHtml('Net Surviving', fmtInt(data.codebase.netSurvivingLines)) +
                kvHtml('Total Files / Commits', fmtInt(data.codebase.totalFiles) + ' / ' + fmtInt(data.codebase.totalCommits)) +
                kvHtml('Most Rewritten', data.codebase.mostRewrittenFile.path + ' (' + data.codebase.mostRewrittenFile.edits + 'x)', 'st-kv-v--gold') +
              '</div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="5">' +
              '<div class="st-rail-section-label">05 · Credits</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Humans', String(data.credits.humans.length)) +
                kvHtml('Models Used', String(data.credits.colophon.models.length), 'st-kv-v--accent') +
                kvHtml('Sprint Window', data.credits.colophon.sprintRangeLabel, 'st-kv-v--gold') +
              '</div>' +
            '</div>';

          // Exhibit 1: Aurora Waveform + 5 Headline Numbers
          activeWaveApi = charts.mountAuroraWaveform(root.querySelector('.st-wave-canvas'), tooltipEl, sctx, data);
          activeWaveApi.setWeather(currentWeather);

          var metricsEl = root.querySelector('.st-scale-metrics');
          metricsEl.innerHTML = '';
          var bigSpecs = [
            { label: 'Total Tokens Processed', target: data.scale.totalTokens, fmt: fmtCompact, cls: 'st-big-val--accent' },
            { label: 'Equivalent API Value', target: data.scale.equivalentApiValueUsd, fmt: fmtUsd, cls: 'st-big-val--gold' },
            { label: 'Agent Compute Hours', target: data.scale.agentComputeHours, fmt: function (v) { return v.toFixed(1) + 'h'; }, cls: '' },
            { label: 'Total Lines Written', target: data.scale.totalLinesWritten, fmt: fmtInt, cls: '' },
            { label: 'Peak Parallel Agents', target: data.scale.peakParallelAgents, fmt: fmtInt, cls: 'st-big-val--accent' }
          ];
          var valEls = bigSpecs.map(function (sp) {
            var box = document.createElement('div');
            box.className = 'st-big-metric';
            var v = document.createElement('div');
            v.className = 'st-big-val ' + sp.cls;
            v.textContent = sctx.env.reducedMotion ? sp.fmt(sp.target) : sp.fmt(0);
            var l = document.createElement('div');
            l.className = 'st-big-label';
            l.textContent = sp.label;
            box.appendChild(v);
            box.appendChild(l);
            metricsEl.appendChild(box);
            return v;
          });

          if (!sctx.env.reducedMotion) {
            var countClock = 0;
            var stopCount = sctx.frame(function (dt) {
              countClock += dt;
              var p = Math.min(1, countClock / 0.95);
              var ease = 1 - Math.pow(1 - p, 3);
              bigSpecs.forEach(function (sp, idx) { valEls[idx].textContent = sp.fmt(sp.target * ease); });
              if (p >= 1) stopCount();
            });
          }

          // Exhibit 2: Swarm Swimlanes + Model Roster
          var swarmApi = charts.mountSwarmTimeline(root.querySelector('.st-swarm-canvas'), tooltipEl, sctx, data);
          var rosterEl = root.querySelector('.st-roster');
          var filterStatus = root.querySelector('.st-swarm-filter-status');
          var selectedModelId = null;

          function syncRosterFilter(hoverId) {
            var activeId = hoverId || selectedModelId;
            swarmApi.setModelFilter(activeId);
            rosterEl.querySelectorAll('.st-roster-item').forEach(function (row) {
              var id = row.dataset.modelId;
              row.classList.toggle('is-selected', selectedModelId === id);
              row.classList.toggle('is-dimmed', !!activeId && activeId !== id);
            });
            var found = data.swarm.models.find(function (m) { return m.id === activeId; });
            filterStatus.textContent = found ? ('Focused: ' + found.name) : 'Showing all models';
          }

          data.swarm.models.forEach(function (m) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'st-roster-item';
            btn.dataset.modelId = m.id;
            var sw = document.createElement('span');
            sw.className = 'st-roster-swatch st-swatch--' + m.colorSlot;
            var roll = comp.createRollingLabel(m.name);
            var meta = document.createElement('span');
            meta.className = 'st-roster-meta';
            meta.textContent = m.sharePct.toFixed(1) + '% · ' + fmtUsd(m.equivalentUsd);
            btn.appendChild(sw);
            btn.appendChild(roll);
            btn.appendChild(meta);

            sctx.on(btn, 'mouseenter', function () { syncRosterFilter(m.id); });
            sctx.on(btn, 'mouseleave', function () { syncRosterFilter(null); });
            sctx.on(btn, 'click', function () {
              selectedModelId = selectedModelId === m.id ? null : m.id;
              playClickSound();
              syncRosterFilter(null);
            });
            rosterEl.appendChild(btn);
          });

          // Exhibit 3: 24H Polar Sprint Clock
          charts.mountSprintClock(root.querySelector('.st-clock-canvas'), tooltipEl, sctx, data, slatsApi);

          // Exhibit 4: Sticky Beat A (Churn River) <-> Beat B (Zoomable Treemap)
          charts.mountChurnRiver(root.querySelector('.st-river-canvas'), tooltipEl, sctx, data);
          var treeApi = charts.mountRepoTreemap(
            root.querySelector('.st-treemap-canvas'),
            root.querySelector('.st-breadcrumbs'),
            tooltipEl,
            sctx,
            data,
            playClickSound
          );

          var beatRiverEl = root.querySelector('.st-beat--river');
          var beatTreeEl = root.querySelector('.st-beat--tree');
          var manualBeat = null;
          var beatTabsEl = root.querySelector('.st-beat-tabs');
          beatTabsEl.innerHTML = '';
          var btnRiver = comp.createInkButton('Churn River', function () { manualBeat = 'river'; playClickSound(); setBeat('river'); });
          var btnTree = comp.createInkButton('Repo Treemap', function () { manualBeat = 'tree'; playClickSound(); setBeat('tree'); });
          btnRiver.classList.add('is-active');
          beatTabsEl.appendChild(btnRiver);
          beatTabsEl.appendChild(btnTree);

          var treeActionsEl = root.querySelector('.st-tree-actions');
          treeActionsEl.innerHTML = '';
          var vendorBtn = comp.createInkButton('Hide Vendor', function () {
            var hidden = treeApi.toggleVendor();
            vendorBtn.children[0].textContent = hidden ? 'Show Vendor' : 'Hide Vendor';
            vendorBtn.classList.toggle('is-active', hidden);
            playClickSound();
          });
          treeActionsEl.appendChild(vendorBtn);

          function setBeat(which) {
            var isTree = which === 'tree';
            beatRiverEl.classList.toggle('is-active', !isTree);
            beatTreeEl.classList.toggle('is-active', isTree);
            btnRiver.classList.toggle('is-active', !isTree);
            btnTree.classList.toggle('is-active', isTree);
          }

          // Exhibit 5: Human Credits Roll + InfiniteSpiral + Colophon
          var rollEl = root.querySelector('.st-poster-roll');
          rollEl.innerHTML = '';
          data.credits.humans.forEach(function (h) {
            var row = document.createElement('article');
            row.className = 'st-human-credit';
            row.innerHTML =
              '<div><p class="st-human-role"></p><h3 class="st-human-name"></h3></div>' +
              '<div class="st-human-stats">' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.commits) + '</div><div class="st-human-stat-k">Commits</div></div>' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.prsMerged) + '</div><div class="st-human-stat-k">PRs Merged</div></div>' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.humanWordsTyped) + '</div><div class="st-human-stat-k">Words Typed</div></div>' +
                '<div><div class="st-human-stat-v">' + h.activeHours.toFixed(1) + 'h</div><div class="st-human-stat-k">Active Hours</div></div>' +
              '</div>';
            row.querySelector('.st-human-role').textContent = h.role;
            row.querySelector('.st-human-name').textContent = h.name;
            rollEl.appendChild(row);
          });

          var spiralItems = [
            { index: '01/06', category: 'SCALE', title: 'Tokens Processed', value: fmtCompact(data.scale.totalTokens), subline: fmtUsd(data.scale.equivalentApiValueUsd) + ' API equiv', style: 'syne' },
            { index: '02/06', category: 'SWARM', title: 'Peak Parallel', value: String(data.swarm.maxSimultaneousAgents) + ' Agents', subline: data.swarm.agentComputeHours.toFixed(1) + 'h active compute', style: 'harbor' },
            { index: '03/06', category: 'ENGINE', title: 'Autonomous Ops', value: fmtInt(data.engine.totalAutonomousActions), subline: fmtInt(data.engine.terminalAndTestCommands) + ' terminal runs', style: 'fuji' },
            { index: '04/06', category: 'CODE', title: 'Net Surviving', value: fmtInt(data.codebase.netSurvivingLines) + ' ln', subline: fmtInt(data.codebase.totalFiles) + ' tracked files', style: 'snow' },
            { index: '05/06', category: 'HOTSPOT', title: 'Most Iterated', value: data.codebase.mostRewrittenFile.edits + 'x Edits', subline: data.codebase.mostRewrittenFile.path, style: 'syne' },
            { index: '06/06', category: 'HUMANS', title: 'Words Directed', value: fmtInt(data.credits.humans.reduce(function (s, h) { return s + h.humanWordsTyped; }, 0)), subline: data.credits.colophon.sprintRangeLabel, style: 'harbor' }
          ];
          comp.createInfiniteSpiral(root.querySelector('.st-spiral'), sctx, scrollEl, spiralItems);

          var colophonEl = root.querySelector('.st-colophon');
          colophonEl.innerHTML =
            '<div><div class="st-rail-section-label">Model Roster &amp; Sprint Dates</div>' +
            '<div class="st-colophon-models">' +
              data.credits.colophon.models.map(function (m) { return '<span>' + m + '</span>'; }).join(' · ') +
            '</div></div>' +
            '<div class="st-colophon-stamps">' +
              '<div class="st-wax-seal" aria-hidden="true">SW</div>' +
              '<div class="st-postmark" aria-hidden="true"><span>NORTH POLE</span><span>DEC 2026</span></div>' +
            '</div>';

          // Continuous scrollytelling
          var exhibits = Array.prototype.slice.call(root.querySelectorAll('.st-exhibit'));
          var chapterBtns = Array.prototype.slice.call(root.querySelectorAll('.st-chapter-btn'));
          var railPanels = Array.prototype.slice.call(root.querySelectorAll('.st-rail-panel'));

          function onScroll() {
            var st = scrollEl.scrollTop;
            var vh = scrollEl.clientHeight || window.innerHeight;
            var mid = st + vh * 0.42;

            var activeIdx = '1';
            exhibits.forEach(function (ex) {
              var top = ex.offsetTop;
              var h = ex.offsetHeight;
              if (mid >= top && mid < top + h) activeIdx = ex.dataset.exhibit;
            });

            chapterBtns.forEach(function (b) { b.classList.toggle('is-active', b.dataset.target === 'ex-' + activeIdx); });
            railPanels.forEach(function (p) { p.classList.toggle('is-active', p.dataset.rail === activeIdx); });

            var ex2 = exhibits[1];
            if (ex2) {
              var p2 = (st + vh * 0.7 - ex2.offsetTop) / Math.max(1, ex2.offsetHeight);
              swarmApi.setScrub(Math.max(0.25, Math.min(1, p2 + 0.35)));
            }

            var ex4 = exhibits[3];
            if (ex4 && !manualBeat) {
              var p4 = (st - ex4.offsetTop) / Math.max(1, ex4.offsetHeight - vh);
              setBeat(p4 > 0.36 ? 'tree' : 'river');
            }
          }

          sctx.on(scrollEl, 'scroll', onScroll, { passive: true });
          onScroll();
        }

        function syncDataBtn() {
          dataBtn.classList.toggle('is-on', useMock);
          dataBtn.setAttribute('aria-pressed', String(useMock));
          dataBtn.textContent = useMock ? 'Data: Mock' : 'Data: Live';
        }

        ctx.on(dataBtn, 'click', function () {
          useMock = !useMock;
          syncDataBtn();
          playClickSound();
          renderDataset(useMock ? mockTelemetry() : liveData);
        });

        syncDataBtn();
        renderDataset(useMock ? mockTelemetry() : liveData);
      });
    }
  });
})();
