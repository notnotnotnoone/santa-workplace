/*
 * apps/sprint-telemetry/app.js
 * Workshop Telemetry — Borderless Full-Screen Polar Specimen & Scroll Exhibit
 */
(function () {
  'use strict';

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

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

  function fmtShortTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00 ', ' ');
  }

  function prettyModelName(raw) {
    var s = String(raw || 'Frontier Model');
    if (/claude-opus-5-5/i.test(s)) return 'Claude Opus 5.5';
    if (/claude-sonnet-5-5/i.test(s)) return 'Claude Sonnet 5.5';
    if (/claude-haiku-5-5/i.test(s)) return 'Claude Haiku 5.5';
    if (/gemini-4-hydrogen-xhigh/i.test(s)) return 'Gemini 4 Hydrogen XHigh';
    if (/gemini-4-hydrogen-high/i.test(s)) return 'Gemini 4 Hydrogen High';
    if (/gemini-4-hydrogen/i.test(s)) return 'Gemini 4 Hydrogen';
    if (/gemini-4-neon-high/i.test(s)) return 'Gemini 4 Neon High';
    if (/gemini-4-neon-medium/i.test(s)) return 'Gemini 4 Neon';
    return s.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function cleanSessionLabel(rawLabel, isSub, seqNum, startIso) {
    var s = String(rawLabel || '').trim();
    var wtMatch = s.match(/worktree:\s*([^)]+)\)?/i);
    if (wtMatch && wtMatch[1]) {
      var rawSlug = wtMatch[1].split('/').pop();
      var slug = rawSlug.replace(/-[0-9a-f]{5,8}$/i, '').replace(/[-_]+/g, ' ').trim();
      var title = slug.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      if (/^santa\s*workplace$/i.test(title)) {
        var tFallback = fmtShortTime(startIso);
        return (isSub ? 'Subagent #' : 'Branch #') + String(seqNum).padStart(2, '0') + (tFallback ? (' · ' + tFallback) : '');
      }
      return isSub ? (title + ' · Sub ' + seqNum) : title;
    }
    var generic = /^(santa[-_ ]?workplace|products\/santa[-_ ]?workplace)$/i.test(s);
    if (!generic && s.length > 0) return s;
    var tStr = fmtShortTime(startIso);
    var prefix = isSub ? ('Subagent #' + String(seqNum).padStart(2, '0')) : ('Session #' + String(seqNum).padStart(2, '0'));
    return tStr ? (prefix + ' · ' + tStr) : prefix;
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
      parent.children.push({
        name: fileName,
        path: f.path,
        lines: Math.max(1, f.survivingLines || f.lines || 1),
        edits: f.editCount || f.edits || 1,
        churn: f.churn || 0
      });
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
      [14, 48, 2, 1], [28, 92, 4, 2], [56, 185, 8, 4], [94, 340, 14, 6],
      [138, 590, 18, 9], [86, 360, 12, 5], [0, 0, 0, 0], [0, 0, 0, 0],
      [0, 0, 0, 0], [32, 120, 5, 2], [68, 290, 10, 5], [108, 460, 15, 7],
      [124, 520, 16, 8], [76, 310, 11, 5], [44, 180, 6, 3], [22, 85, 3, 2]
    ];
    var cadence = cadenceProfile.map(function (p, i) {
      return { ts: hr(i * 2), tokens: p[0] * 10000000, actions: p[1], activeAgents: p[2], commits: p[3] };
    });

    var tracks = [
      { id: 'm1', parentId: null, modelId: 'claude-opus-5-5', label: '3D Desk & Aurora Sky', displayLabel: '3D Desk & Aurora Sky', startIso: hr(1), endIso: hr(10), tokens: 245000000, equivalentUsd: 210.4, actionCount: 840 },
      { id: 'm2', parentId: 'm1', modelId: 'claude-sonnet-5-5', label: 'Shader & Blotter Labels', displayLabel: 'Shader & Blotter', startIso: hr(3), endIso: hr(8), tokens: 88000000, equivalentUsd: 64.2, actionCount: 410 },
      { id: 'm3', parentId: null, modelId: 'claude-opus-5-5', label: 'Polar Observatory', displayLabel: 'Polar Observatory', startIso: hr(4), endIso: hr(11), tokens: 268000000, equivalentUsd: 224.8, actionCount: 920 },
      { id: 'm4', parentId: 'm3', modelId: 'gemini-4-hydrogen-medium', label: 'Star Catalog & Export', displayLabel: 'Star Catalog', startIso: hr(6), endIso: hr(11), tokens: 74000000, equivalentUsd: 49.5, actionCount: 380 },
      { id: 'm5', parentId: null, modelId: 'claude-opus-5-5', label: 'Sleigh Sim Physics', displayLabel: 'Sleigh Sim Physics', startIso: hr(18), endIso: hr(27), tokens: 215000000, equivalentUsd: 186.0, actionCount: 790 },
      { id: 'm6', parentId: 'm5', modelId: 'claude-haiku-5-5', label: 'Collision & Wind Tests', displayLabel: 'Collision Tests', startIso: hr(20), endIso: hr(26), tokens: 32000000, equivalentUsd: 14.4, actionCount: 310 },
      { id: 'm7', parentId: null, modelId: 'claude-sonnet-5-5', label: 'Workshop Radio Synth', displayLabel: 'Workshop Radio Synth', startIso: hr(19), endIso: hr(28), tokens: 112000000, equivalentUsd: 88.4, actionCount: 540 },
      { id: 'm8', parentId: null, modelId: 'gemini-4-neon-medium', label: 'Telemetry Gallery', displayLabel: 'Telemetry Gallery', startIso: hr(21), endIso: hr(30), tokens: 124000000, equivalentUsd: 96.2, actionCount: 680 },
      { id: 'm9', parentId: 'm8', modelId: 'gemini-4-hydrogen-medium', label: 'Brain Map & Skyline', displayLabel: 'Brain Map & Skyline', startIso: hr(23), endIso: hr(29), tokens: 68000000, equivalentUsd: 44.6, actionCount: 410 },
      { id: 'm10', parentId: 'm8', modelId: 'claude-haiku-5-5', label: 'Playwright Visual QA', displayLabel: 'Playwright QA', startIso: hr(25), endIso: hr(30), tokens: 24000000, equivalentUsd: 11.2, actionCount: 290 },
      { id: 'm11', parentId: null, modelId: 'claude-opus-5-5', label: 'Gift Ledger & Routing', displayLabel: 'Gift Ledger', startIso: hr(22), endIso: hr(30), tokens: 138000000, equivalentUsd: 118.5, actionCount: 610 },
      { id: 'm12', parentId: 'm11', modelId: 'claude-sonnet-5-5', label: 'Touch & Phone Layout', displayLabel: 'Touch & Mobile', startIso: hr(26), endIso: hr(30), tokens: 32000000, equivalentUsd: 40.4, actionCount: 280 }
    ];

    var milestones = [
      { ts: hr(3), type: 'commit', ref: 'a1c902f', title: 'Kernel & contract foundation', author: 'Daniel' },
      { ts: hr(7), type: 'pr', ref: '#4', title: 'App palette rules', author: 'Daniel' },
      { ts: hr(10), type: 'pr', ref: '#9', title: '3D Desk phase 0 groundwork', author: 'Daniel' },
      { ts: hr(20), type: 'pr', ref: '#10', title: 'Polar Observatory', author: 'Jeramy' },
      { ts: hr(24), type: 'pr', ref: '#14', title: 'Sleigh Sim 3D flight loop', author: 'Jeramy' },
      { ts: hr(27), type: 'pr', ref: '#16', title: 'Workshop Radio', author: 'Gretsky' },
      { ts: hr(29), type: 'pr', ref: '#18', title: 'Gift Ledger', author: 'Kherion' },
      { ts: hr(30), type: 'pr', ref: '#21', title: 'Workshop Telemetry Gallery', author: 'Daniel' }
    ];

    var churnSeries = [];
    for (var ci = 0; ci < 18; ci++) {
      var u = ci / 17;
      var added = Math.round(1800 + Math.pow(u, 1.35) * 36620);
      var deleted = Math.round(120 + Math.pow(u, 1.55) * 6110);
      churnSeries.push({
        ts: hr(Math.round(u * 30)),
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
      { path: 'apps/polar-observatory/app.js', survivingLines: 1120, editCount: 12, churn: 1840 },
      { path: 'apps/polar-observatory/catalog.js', survivingLines: 860, editCount: 4, churn: 910 },
      { path: 'apps/sleigh-sim/app.js', survivingLines: 1480, editCount: 15, churn: 2680 },
      { path: 'apps/sleigh-sim/physics.js', survivingLines: 620, editCount: 11, churn: 1120 },
      { path: 'apps/workshop-radio/app.js', survivingLines: 790, editCount: 10, churn: 1240 },
      { path: 'apps/gift-ledger/app.js', survivingLines: 940, editCount: 11, churn: 1450 },
      { path: 'apps/sprint-telemetry/app.js', survivingLines: 540, editCount: 13, churn: 980 },
      { path: 'apps/sprint-telemetry/components.js', survivingLines: 780, editCount: 9, churn: 1190 },
      { path: 'apps/sprint-telemetry/charts.js', survivingLines: 620, editCount: 8, churn: 910 },
      { path: 'tools/check.mjs', survivingLines: 415, editCount: 7, churn: 520 },
      { path: 'AGENTS.md', survivingLines: 170, editCount: 10, churn: 340 },
      { path: 'vendor/three/three.js', survivingLines: 4430, editCount: 1, churn: 4430 }
    ];

    return {
      sprint: { title: "Santa's Workplace (Mock Preview)", startIso: hr(0), endIso: hr(30), calendarHours: 30 },
      scale: { totalTokens: 1420000000, equivalentApiValueUsd: 1148.60, agentComputeHours: 46.8, totalLinesWritten: 38420, peakParallelAgents: 18, cadence: cadence },
      swarm: {
        agentComputeHours: 46.8,
        calendarHours: 30.0,
        timeCompressionMultiplier: 1.56,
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
        totalAutonomousActions: 9840,
        filesRead: 2610,
        filesEdited: 2190,
        terminalAndTestCommands: 2480,
        gitOps: 1420,
        browserChecks: 976,
        subagentsSpawned: 164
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
        colophon: { sprintRangeLabel: 'Dec 4 – Dec 6, 2026 (Mock)', models: ['Claude Opus 5.5', 'Claude Sonnet 5.5', 'Gemini 4 Hydrogen', 'Gemini 4 Neon', 'Claude Haiku 5.5'] }
      }
    };
  }

  function normalizeTelemetry(raw) {
    var fb = mockTelemetry();
    if (!raw || typeof raw !== 'object') return fb;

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

    var rootCounter = 0, subCounter = 0;
    var tracks = (sw.sessions || sw.tracks || []).map(function (s, idx) {
      var parentId = s.parentSessionId || s.parentId || null;
      var seq = parentId ? (++subCounter) : (++rootCounter);
      var startIso = s.start || s.startIso;
      var rawLabel = s.workspaceLabel || s.label || '';
      var title = s.title ? String(s.title).trim() : '';
      var subName = s.subagentName ? String(s.subagentName).trim() : '';
      var fallback = cleanSessionLabel(rawLabel, !!parentId, seq, startIso);
      return {
        id: s.id || ('s-' + idx),
        parentId: parentId,
        modelId: s.primaryModel || s.modelId || (models[0] && models[0].id) || 'claude-opus-5-5',
        label: title || rawLabel || ('Session ' + seq),
        displayLabel: parentId ? (subName || title || fallback) : (title || fallback),
        subagentType: s.subagentType ? String(s.subagentType).trim() : '',
        startIso: startIso,
        endIso: s.end || s.endIso,
        tokens: s.totalTokens || s.tokens || 0,
        equivalentUsd: s.costUSD || s.equivalentUsd || 0,
        actionCount: s.toolCount || s.actionCount || 0
      };
    });

    var milestones = (sw.milestones || []).map(function (m) {
      return {
        ts: m.timestamp || m.ts,
        type: (m.type === 'pr_merged' || m.type === 'pr') ? 'pr' : 'commit',
        ref: m.prNumber ? ('#' + m.prNumber) : (m.hash || m.ref || '').slice(0, 7),
        title: m.label || m.title || '',
        author: m.contributorId || m.author || 'team'
      };
    });

    var cats = en.categoryTotals || {};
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
        filesRead: en.filesRead || cats.reading || fb.engine.filesRead,
        filesEdited: en.filesEdited || cats.editing || fb.engine.filesEdited,
        terminalAndTestCommands: en.commandsRun || cats.terminal || fb.engine.terminalAndTestCommands,
        gitOps: cats.git || en.gitOps || 0,
        browserChecks: cats.browser || en.browserChecks || 0,
        subagentsSpawned: en.subagentsSpawned || cats.subagent || fb.engine.subagentsSpawned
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
          var ac = audioCtxRef.context, now = ac.currentTime;
          var osc = ac.createOscillator(), gain = ac.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1180, now);
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.026);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
          osc.connect(gain); gain.connect(audioCtxRef.output);
          osc.start(now); osc.stop(now + 0.034);
        } catch (e) { /* audio unavailable */ }
      }

      root.innerHTML =
        '<div class="st-bg-ascii" aria-hidden="true"></div>' +
        '<div class="st-vignette" aria-hidden="true"></div>' +
        '<div class="st-frame-hairline" aria-hidden="true"></div>' +
        '<header class="st-topbar">' +
          '<span class="st-sprint-dates"></span>' +
          '<button type="button" class="st-pill-btn st-pill-btn--gold st-data-btn" aria-pressed="false">Data: Live</button>' +
          '<button type="button" class="st-pill-btn st-sound-btn" aria-pressed="false">Sound: Off</button>' +
        '</header>' +
        '<nav class="st-index-rail" aria-label="Exhibits">' +
          '<button type="button" class="st-index-btn is-active" data-target="ex-1"><span class="st-index-tick"></span><span class="st-index-num">01</span><span class="st-index-name">Scale</span></button>' +
          '<button type="button" class="st-index-btn" data-target="ex-2"><span class="st-index-tick"></span><span class="st-index-num">02</span><span class="st-index-name">Hive Mind</span></button>' +
          '<button type="button" class="st-index-btn" data-target="ex-3"><span class="st-index-tick"></span><span class="st-index-num">03</span><span class="st-index-name">Actions</span></button>' +
          '<button type="button" class="st-index-btn" data-target="ex-4"><span class="st-index-tick"></span><span class="st-index-num">04</span><span class="st-index-name">Codebase</span></button>' +
          '<button type="button" class="st-index-btn" data-target="ex-5"><span class="st-index-tick"></span><span class="st-index-num">05</span><span class="st-index-name">Credits</span></button>' +
        '</nav>' +
        '<div class="st-scroll">' +
          '<main class="st-stage">' +
            '<section id="ex-1" class="st-exhibit st-exhibit--scale" data-exhibit="1">' +
              '<div class="st-hero-spread">' +
                '<header class="st-exhibit-head is-revealed">' +
                  '<p class="st-eyebrow">01 — Workshop Telemetry</p>' +
                  '<h1 class="st-title">Built in one weekend</h1>' +
                  '<p class="st-subtitle">Total tokens processed across every AI session in the sprint, ranked by volume or ordered as they ran.</p>' +
                '</header>' +
                '<div class="st-hero-numeral-wrap">' +
                  '<div class="st-hero-numeral">0</div>' +
                  '<div class="st-hero-numeral-caption">Total tokens processed</div>' +
                '</div>' +
              '</div>' +
              '<div class="st-ledger-strip st-scale-ledger"></div>' +
              '<div class="st-viz-open">' +
                '<div class="st-viz-meta">' +
                  '<span>Each block is one session — bigger block, more tokens that hour</span>' +
                  '<div class="st-viz-legend st-scale-legend"></div>' +
                '</div>' +
                '<div class="st-scale-canvas-wrap"><canvas class="st-canvas st-scale-canvas"></canvas></div>' +
              '</div>' +
            '</section>' +
            '<section id="ex-2" class="st-exhibit st-exhibit--swarm" data-exhibit="2">' +
              '<div class="st-swarm-flow">' +
                '<div class="st-swarm-top">' +
                  '<header class="st-exhibit-head">' +
                    '<p class="st-eyebrow">02 — Parallel Sessions</p>' +
                    '<h2 class="st-title">When every chat ran</h2>' +
                    '<p class="st-subtitle">Each chat opens and ends at its own timestamp from left to right, with subagents branching off their parent session and overnight gaps collapsed.</p>' +
                  '</header>' +
                  '<div class="st-viz-actions st-swarm-actions"><span class="st-swarm-hint">Scroll sideways or drag the chart</span></div>' +
                '</div>' +
                '<div class="st-roster-bar"></div>' +
                '<div class="st-swarm-canvas-wrap"><div class="st-swarm-track"><canvas class="st-canvas st-swarm-canvas"></canvas></div></div>' +
              '</div>' +
            '</section>' +
            '<section id="ex-3" class="st-exhibit st-exhibit--engine" data-exhibit="3">' +
              '<header class="st-exhibit-head">' +
                '<p class="st-eyebrow">03 — Autonomous Engine</p>' +
                '<h2 class="st-title">Every autonomous action</h2>' +
                '<p class="st-subtitle">Raw operation counts rendered directly as a 240-slat proportional matrix — hover any row or slat to isolate its share.</p>' +
              '</header>' +
              '<div class="st-engine-grid">' +
                '<div class="st-engine-left">' +
                  '<div class="st-engine-total-block">' +
                    '<div class="st-engine-total">0</div>' +
                    '<div class="st-engine-total-label">Total autonomous tool calls</div>' +
                  '</div>' +
                  '<div class="st-engine-ledger"></div>' +
                '</div>' +
                '<div class="st-engine-right">' +
                  '<div class="st-viz-meta"><span>240-slat proportional matrix</span><span class="st-slat-unit-ratio"></span></div>' +
                  '<div class="st-slat-matrix-wrap"><canvas class="st-canvas st-slat-canvas"></canvas></div>' +
                  '<div class="st-slat-caption"><span>Hover slats or rows to isolate operation type</span><span>20 × 12 array</span></div>' +
                '</div>' +
              '</div>' +
            '</section>' +
            '<section id="ex-4" class="st-exhibit st-exhibit--codebase" data-exhibit="4">' +
              '<div class="st-codebase-top">' +
                '<header class="st-exhibit-head">' +
                  '<p class="st-eyebrow">04 — The Codebase</p>' +
                  '<h2 class="st-title">Creation and architecture</h2>' +
                  '<p class="st-subtitle">Hairline architectural commit skyline and proportional directory ledger with iteration edit-heat pips.</p>' +
                '</header>' +
                '<div class="st-beat-tabs"></div>' +
              '</div>' +
              '<div class="st-ledger-strip st-ledger-strip--5 st-codebase-ledger"></div>' +
              '<div class="st-codebase-stage">' +
                '<div class="st-beat st-beat--skyline is-active">' +
                  '<div class="st-viz-meta">' +
                    '<span>Commit skyline — additions, deletions, and cumulative net lines</span>' +
                    '<div class="st-viz-legend">' +
                      '<span><i class="st-legend-dot st-legend-dot--teal"></i>Added</span>' +
                      '<span><i class="st-legend-dot st-legend-dot--coral"></i>Deleted</span>' +
                      '<span><i class="st-legend-dot st-legend-dot--accent"></i>Net contour</span>' +
                    '</div>' +
                  '</div>' +
                  '<div class="st-skyline-wrap"><canvas class="st-canvas st-skyline-canvas"></canvas></div>' +
                '</div>' +
                '<div class="st-beat st-beat--blueprint">' +
                  '<div class="st-bp-toolbar"><div class="st-bp-filters"></div><div class="st-bp-actions"></div></div>' +
                  '<div class="st-strata-beam" role="group" aria-label="Proportional directory size breakdown"></div>' +
                  '<div class="st-file-ledger" role="list" aria-label="Source file ledger"></div>' +
                '</div>' +
              '</div>' +
            '</section>' +
            '<section id="ex-5" class="st-exhibit st-exhibit--credits" data-exhibit="5">' +
              '<header class="st-exhibit-head">' +
                '<p class="st-eyebrow">05 — Credits</p>' +
                '<h2 class="st-title">The humans behind it</h2>' +
                '<p class="st-subtitle">Directed, reviewed, and shipped by the team behind Santa\'s Workplace.</p>' +
              '</header>' +
              '<div class="st-credits-roll"></div>' +
              '<div class="st-spiral" aria-label="Interactive sprint highlight plates"></div>' +
              '<footer class="st-colophon"></footer>' +
            '</section>' +
          '</main>' +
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
          on: function (t, ty, fn, opts) { var off = parent.on(t, ty, fn, opts); subs.push(off); return off; },
          frame: function (fn) { var off = parent.frame(fn); subs.push(off); return off; },
          cleanup: function (fn) { subs.push(fn); }
        };
        return { ctx: sub, dispose: function () { subs.splice(0).reverse().forEach(function (fn) { try { fn(); } catch (e) {} }); } };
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

        // Stage Live (stage-live branch): stays dormant until Core turns Stage Mode on.
        if (!document.getElementById('st-stage-css')) {
          var stageCss = document.createElement('link');
          stageCss.id = 'st-stage-css';
          stageCss.rel = 'stylesheet';
          stageCss.href = 'apps/sprint-telemetry/stage.css';
          document.head.appendChild(stageCss);
        }
        loadClassicScript('apps/sprint-telemetry/stage.js').then(function () {
          if (alive && window.__NOEL_ST_STAGE) window.__NOEL_ST_STAGE.mount(root, ctx, { realTotal: liveData.scale.totalTokens });
        });

        // Wire floating vertical chapter index with rolling labels
        root.querySelectorAll('.st-index-btn').forEach(function (btn) {
          var lbl = btn.querySelector('.st-index-name');
          if (lbl) {
            var roll = comp.createRollingLabel(lbl.textContent);
            lbl.textContent = '';
            lbl.appendChild(roll);
          }
          ctx.on(btn, 'click', function () {
            var target = root.querySelector('#' + btn.dataset.target);
            if (target) {
              playClickSound();
              target.scrollIntoView({ behavior: ctx.env.reducedMotion ? 'auto' : 'smooth', block: 'start' });
            }
          });
        });

        root.querySelectorAll('.st-exhibit-head').forEach(function (head) {
          comp.mountRevealHeading(head, ctx);
        });

        // Full-viewport vivid GradientASCII background (scroll-morphed across all 5 exhibits)
        var asciiApi = comp.createGradientASCII(root.querySelector('.st-bg-ascii'), ctx);
        asciiApi.setWeather(ctx.state.get('world.weather') || 'clear');
        ctx.state.watch('world.weather', function (w) { asciiApi.setWeather(w || 'clear'); });

        var dataSub = null;
        ctx.cleanup(function () { if (dataSub) { dataSub.dispose(); dataSub = null; } });

        function renderDataset(data) {
          if (dataSub) dataSub.dispose();
          dataSub = createSubCtx(ctx);
          var sctx = dataSub.ctx;

          root.querySelector('.st-sprint-dates').textContent = data.credits.colophon.sprintRangeLabel;

          // Exhibit 1: Colossal Hero Numeral + Borderless 4-Cell Hairline Ledger + LED Matrix
          var heroNumEl = root.querySelector('.st-hero-numeral');
          var ledgerEl = root.querySelector('.st-scale-ledger');
          ledgerEl.innerHTML = '';

          var scaleSpecs = [
            { key: 'Equivalent API value', target: data.scale.equivalentApiValueUsd, fmt: fmtUsd, cls: '' },
            { key: 'Agent compute hours', target: data.scale.agentComputeHours, fmt: function (v) { return v.toFixed(1) + ' hrs'; }, cls: '' },
            { key: 'Lines written', target: data.scale.totalLinesWritten, fmt: fmtInt, cls: 'st-ledger-val--accent' },
            { key: 'Peak parallel agents', target: data.scale.peakParallelAgents, fmt: fmtInt, cls: 'st-ledger-val--gold' }
          ];
          var valEls = scaleSpecs.map(function (sp) {
            var cell = document.createElement('div');
            cell.className = 'st-ledger-cell';
            var v = document.createElement('div');
            v.className = 'st-ledger-val ' + sp.cls;
            v.textContent = sctx.env.reducedMotion ? sp.fmt(sp.target) : sp.fmt(0);
            var k = document.createElement('div');
            k.className = 'st-ledger-key';
            k.textContent = sp.key;
            cell.appendChild(v); cell.appendChild(k);
            ledgerEl.appendChild(cell);
            return v;
          });

          if (sctx.env.reducedMotion) {
            heroNumEl.textContent = fmtCompact(data.scale.totalTokens);
          } else {
            var countClock = 0;
            var stopCount = sctx.frame(function (rawDt) {
              countClock += clamp(rawDt, 0.008, 0.05);
              var p = clamp(countClock / 0.78, 0, 1);
              var ease = 1 - Math.pow(1 - p, 3);
              heroNumEl.textContent = fmtCompact(data.scale.totalTokens * ease);
              scaleSpecs.forEach(function (sp, idx) { valEls[idx].textContent = sp.fmt(sp.target * ease); });
              if (p >= 1) stopCount();
            });
          }

          var tokChartApi = charts.mountSessionBlocksChart(root.querySelector('.st-scale-canvas'), tooltipEl, sctx, data);
          var scaleLegend = root.querySelector('.st-scale-legend');
          scaleLegend.innerHTML = '';
          data.swarm.models.forEach(function (m) {
            var item = document.createElement('span');
            var dot = document.createElement('i');
            dot.className = 'st-legend-dot st-swatch--' + m.colorSlot;
            item.appendChild(dot);
            item.appendChild(document.createTextNode(m.name));
            scaleLegend.appendChild(item);
          });

          // Exhibit 2: Independent Left-to-Right Session Timeline + Branching Subagents (scrollable)
          var timelineApi = charts.mountParallelTimeline(root.querySelector('.st-swarm-canvas'), tooltipEl, sctx, data);
          var swarmActions = root.querySelector('.st-swarm-actions');
          swarmActions.querySelectorAll('button').forEach(function (b) { b.remove(); });
          var subToggleBtn = comp.createInkButton('Subagents: Expanded', function () {
            var expanded = timelineApi.toggleSubagents();
            subToggleBtn.textContent = expanded ? 'Subagents: Expanded' : 'Subagents: Grouped';
            subToggleBtn.classList.toggle('is-active', !expanded);
            playClickSound();
          });
          swarmActions.appendChild(subToggleBtn);

          var rosterBar = root.querySelector('.st-roster-bar');
          rosterBar.innerHTML = '';
          var selectedModelId = null;

          function syncModelFilter() {
            timelineApi.setModelFilter(selectedModelId);
            rosterBar.querySelectorAll('.st-roster-chip').forEach(function (chip) {
              var id = chip.dataset.modelId;
              chip.classList.toggle('is-selected', selectedModelId === id);
              chip.classList.toggle('is-dimmed', !!selectedModelId && selectedModelId !== id);
            });
          }

          data.swarm.models.forEach(function (m) {
            var chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'st-roster-chip';
            chip.dataset.modelId = m.id;
            var sw = document.createElement('span');
            sw.className = 'st-swatch st-swatch--' + m.colorSlot;
            var roll = comp.createRollingLabel(m.name);
            var pct = document.createElement('span');
            pct.className = 'st-roster-pct';
            pct.textContent = m.sharePct.toFixed(0) + '%';
            chip.appendChild(sw); chip.appendChild(roll); chip.appendChild(pct);
            sctx.on(chip, 'click', function () {
              selectedModelId = selectedModelId === m.id ? null : m.id;
              playClickSound();
              syncModelFilter();
            });
            rosterBar.appendChild(chip);
          });

          // Exhibit 3: Raw Operation Ledger + Bi-Directional 240-Slat Optical Unit Matrix
          root.querySelector('.st-engine-total').textContent = fmtInt(data.engine.totalAutonomousActions);
          root.querySelector('.st-slat-unit-ratio').textContent = '1 slat ≈ ' + (data.engine.totalAutonomousActions / 240).toFixed(1) + ' ops';

          var actionCats = [
            { label: 'Terminal & test runs', val: data.engine.terminalAndTestCommands, colorSlot: 'cyan' },
            { label: 'Files edited', val: data.engine.filesEdited, colorSlot: 'teal' },
            { label: 'Files read & searched', val: data.engine.filesRead, colorSlot: 'gold' },
            { label: 'Git operations', val: data.engine.gitOps, colorSlot: 'slate' },
            { label: 'Subagents spawned', val: data.engine.subagentsSpawned, colorSlot: 'coral' },
            { label: 'Browser checks', val: data.engine.browserChecks, colorSlot: 'silver' }
          ].filter(function (c) { return c.val > 0; });
          var catSum = actionCats.reduce(function (s, c) { return s + c.val; }, 0);
          var otherOps = Math.max(0, (data.engine.totalAutonomousActions || 0) - catSum);
          if (otherOps > 0) actionCats.push({ label: 'Other tool calls', val: otherOps, colorSlot: 'silver' });
          actionCats.sort(function (a, b) { return b.val - a.val; });

          var engineLedger = root.querySelector('.st-engine-ledger');
          engineLedger.innerHTML = '';
          var totAction = Math.max(1, data.engine.totalAutonomousActions);
          var rowEls = [];

          function highlightActionCat(idx) {
            rowEls.forEach(function (el, i) {
              el.classList.toggle('is-focused', idx === i);
              el.classList.toggle('is-dimmed', idx !== -1 && idx !== i);
            });
          }

          var slatApi = charts.mountActionSlatMatrix(
            root.querySelector('.st-slat-canvas'),
            tooltipEl,
            sctx,
            actionCats,
            totAction,
            highlightActionCat
          );

          actionCats.forEach(function (cat, idx) {
            var row = document.createElement('div');
            row.className = 'st-engine-row';
            var pctShare = ((cat.val / totAction) * 100).toFixed(1) + '%';
            row.innerHTML =
              '<span class="st-swatch st-swatch--' + cat.colorSlot + '"></span>' +
              '<span class="st-engine-name"></span>' +
              '<span class="st-engine-val">' + fmtInt(cat.val) + '</span>' +
              '<span class="st-engine-pct">' + pctShare + '</span>';
            row.children[1].textContent = cat.label;
            sctx.on(row, 'mouseenter', function () {
              highlightActionCat(idx);
              slatApi.setFocus(idx);
            });
            sctx.on(row, 'mouseleave', function () {
              highlightActionCat(-1);
              slatApi.setFocus(-1);
            });
            engineLedger.appendChild(row);
            rowEls.push(row);
          });

          // Exhibit 4: Borderless 5-Cell Codebase Ledger + Commit Skyline + Directory Blueprint
          var cbLedger = root.querySelector('.st-codebase-ledger');
          cbLedger.innerHTML = '';
          [
            { key: 'Lines added', val: '+' + fmtInt(data.codebase.linesAdded), cls: 'st-ledger-val--accent' },
            { key: 'Lines deleted', val: '-' + fmtInt(data.codebase.linesDeleted), cls: '' },
            { key: 'Net surviving', val: fmtInt(data.codebase.netSurvivingLines), cls: '' },
            { key: 'Files / Commits', val: fmtInt(data.codebase.totalFiles) + ' / ' + fmtInt(data.codebase.totalCommits), cls: '' },
            { key: 'Most iterated (' + data.codebase.mostRewrittenFile.edits + '×)', val: data.codebase.mostRewrittenFile.path.split('/').pop(), cls: 'st-ledger-val--gold' }
          ].forEach(function (sp) {
            var cell = document.createElement('div');
            cell.className = 'st-ledger-cell';
            cell.innerHTML = '<div class="st-ledger-val ' + sp.cls + '"></div><div class="st-ledger-key"></div>';
            cell.children[0].textContent = sp.val;
            cell.children[1].textContent = sp.key;
            cbLedger.appendChild(cell);
          });

          charts.mountCommitSkyline(root.querySelector('.st-skyline-canvas'), tooltipEl, sctx, data);
          var bpApi = charts.mountDirectoryBlueprint(
            root.querySelector('.st-strata-beam'),
            root.querySelector('.st-bp-filters'),
            root.querySelector('.st-file-ledger'),
            tooltipEl,
            sctx,
            data,
            playClickSound
          );

          var beatSkyline = root.querySelector('.st-beat--skyline');
          var beatBlueprint = root.querySelector('.st-beat--blueprint');
          var beatTabsEl = root.querySelector('.st-beat-tabs');
          beatTabsEl.innerHTML = '';

          function setBeat(which) {
            var isBp = which === 'blueprint';
            beatSkyline.classList.toggle('is-active', !isBp);
            beatBlueprint.classList.toggle('is-active', isBp);
            btnSkyline.classList.toggle('is-active', !isBp);
            btnBlueprint.classList.toggle('is-active', isBp);
          }
          var btnSkyline = comp.createInkButton('Commit skyline', function () { playClickSound(); setBeat('skyline'); });
          var btnBlueprint = comp.createInkButton('Directory blueprint', function () { playClickSound(); setBeat('blueprint'); });
          btnSkyline.classList.add('is-active');
          beatTabsEl.appendChild(btnSkyline);
          beatTabsEl.appendChild(btnBlueprint);

          var bpActions = root.querySelector('.st-bp-actions');
          bpActions.innerHTML = '';
          var sortBtn = comp.createInkButton('Sort: Size', function () {
            var mode = bpApi.toggleSort();
            sortBtn.textContent = mode === 'edits' ? 'Sort: Edits' : 'Sort: Size';
            sortBtn.classList.toggle('is-active', mode === 'edits');
            playClickSound();
          });
          var vendorBtn = comp.createInkButton('Include vendor', function () {
            var hidden = bpApi.toggleVendor();
            vendorBtn.textContent = hidden ? 'Include vendor' : 'Hide vendor';
            vendorBtn.classList.toggle('is-active', !hidden);
            playClickSound();
          });
          bpActions.appendChild(sortBtn);
          bpActions.appendChild(vendorBtn);

          // Exhibit 5: Monumental A24 / Keynote Cinema Credits over GradientASCII Eclipse
          var rollEl = root.querySelector('.st-credits-roll');
          rollEl.innerHTML = '';
          var maxWords = Math.max(1, Math.max.apply(null, data.credits.humans.map(function (h) { return h.humanWordsTyped || 1; })));
          data.credits.humans.forEach(function (h) {
            var row = document.createElement('article');
            row.className = 'st-human-row';
            var rulePct = Math.max(10, Math.round((h.humanWordsTyped / maxWords) * 100));
            row.innerHTML =
              '<div class="st-human-identity">' +
                '<h3 class="st-human-name"></h3>' +
                '<p class="st-human-role"></p>' +
              '</div>' +
              '<div class="st-human-stats">' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.commits) + '</div><div class="st-human-stat-k">Commits</div></div>' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.prsMerged) + '</div><div class="st-human-stat-k">PRs merged</div></div>' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.humanWordsTyped) + '</div><div class="st-human-stat-k">Words directed</div></div>' +
                '<div><div class="st-human-stat-v">' + h.activeHours.toFixed(1) + 'h</div><div class="st-human-stat-k">Active hours</div></div>' +
              '</div>' +
              '<div class="st-human-rule" style="width:' + rulePct + '%"></div>';
            row.querySelector('.st-human-name').textContent = h.name;
            row.querySelector('.st-human-role').textContent = h.role;
            rollEl.appendChild(row);
          });

          var spiralItems = [
            { index: '01/06', category: 'Scale', title: 'Tokens processed', value: fmtCompact(data.scale.totalTokens), subline: fmtUsd(data.scale.equivalentApiValueUsd) + ' API equiv' },
            { index: '02/06', category: 'Swarm', title: 'Peak parallel', value: String(data.swarm.maxSimultaneousAgents) + ' agents', subline: data.swarm.agentComputeHours.toFixed(1) + 'h compute' },
            { index: '03/06', category: 'Actions', title: 'Autonomous ops', value: fmtInt(data.engine.totalAutonomousActions), subline: fmtInt(data.engine.terminalAndTestCommands) + ' test runs' },
            { index: '04/06', category: 'Codebase', title: 'Net surviving', value: fmtInt(data.codebase.netSurvivingLines) + ' ln', subline: fmtInt(data.codebase.totalFiles) + ' files' },
            { index: '05/06', category: 'Hotspot', title: 'Most iterated', value: data.codebase.mostRewrittenFile.edits + '× edits', subline: data.codebase.mostRewrittenFile.path },
            { index: '06/06', category: 'Humans', title: 'Words directed', value: fmtInt(data.credits.humans.reduce(function (s, h) { return s + h.humanWordsTyped; }, 0)), subline: data.credits.colophon.sprintRangeLabel }
          ];
          comp.createInfiniteSpiral(root.querySelector('.st-spiral'), sctx, scrollEl, spiralItems);

          var colophonEl = root.querySelector('.st-colophon');
          colophonEl.innerHTML =
            '<div><div class="st-colophon-label">AI Model Roster</div>' +
            '<div class="st-colophon-models">' +
              data.credits.colophon.models.map(function (m) { return '<span>' + m + '</span>'; }).join(' · ') +
            '</div></div>' +
            '<div class="st-colophon-mark">' +
              '<div class="st-monogram" aria-hidden="true">SW</div>' +
              '<div class="st-postmark"><span>Santa\'s Workplace</span><span>' + data.credits.colophon.sprintRangeLabel + '</span></div>' +
            '</div>';

          // Continuous Scroll: chapter rail + continuous scrollable ASCII paper sheet
          var exhibits = Array.prototype.slice.call(root.querySelectorAll('.st-exhibit'));
          var indexBtns = Array.prototype.slice.call(root.querySelectorAll('.st-index-btn'));
          var stageEl = root.querySelector('.st-stage');

          function syncScrollAndPaper() {
            var sr = scrollEl.getBoundingClientRect();
            var vh = sr.height || window.innerHeight;
            var st = scrollEl.scrollTop;
            var activeIdx = 0;
            var centersPx = [];

            exhibits.forEach(function (ex, idx) {
              var er = ex.getBoundingClientRect();
              var relTop = er.top - sr.top;
              if (relTop <= vh * 0.36) activeIdx = idx;
              centersPx.push(st + relTop + er.height * 0.5);
            });

            indexBtns.forEach(function (b, idx) {
              b.classList.toggle('is-active', idx === activeIdx);
            });

            asciiApi.setScrollPaper(st, centersPx);
          }

          var stageRo = new ResizeObserver(syncScrollAndPaper);
          stageRo.observe(stageEl);
          sctx.cleanup(function () { stageRo.disconnect(); });

          sctx.on(scrollEl, 'scroll', syncScrollAndPaper, { passive: true });
          syncScrollAndPaper();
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
