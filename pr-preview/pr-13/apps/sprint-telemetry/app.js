/*
 * apps/sprint-telemetry/app.js
 * Workshop Telemetry — Unslopped Full-Screen Sprint Exhibit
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
      { id: 'm1', parentId: null, modelId: 'claude-opus-5-5', label: '3D Desk & Aurora Sky', startIso: hr(1), endIso: hr(10), tokens: 245000000, equivalentUsd: 210.4, actionCount: 840 },
      { id: 'm2', parentId: 'm1', modelId: 'claude-sonnet-5-5', label: 'Shader & Blotter Labels', startIso: hr(3), endIso: hr(8), tokens: 88000000, equivalentUsd: 64.2, actionCount: 410 },
      { id: 'm3', parentId: null, modelId: 'claude-opus-5-5', label: 'Polar Observatory', startIso: hr(4), endIso: hr(11), tokens: 268000000, equivalentUsd: 224.8, actionCount: 920 },
      { id: 'm4', parentId: 'm3', modelId: 'gemini-4-hydrogen-medium', label: 'Star Catalog & Export', startIso: hr(6), endIso: hr(11), tokens: 74000000, equivalentUsd: 49.5, actionCount: 380 },
      { id: 'm5', parentId: null, modelId: 'claude-opus-5-5', label: 'Sleigh Sim Physics', startIso: hr(18), endIso: hr(27), tokens: 215000000, equivalentUsd: 186.0, actionCount: 790 },
      { id: 'm6', parentId: 'm5', modelId: 'claude-haiku-5-5', label: 'Collision & Wind Tests', startIso: hr(20), endIso: hr(26), tokens: 32000000, equivalentUsd: 14.4, actionCount: 310 },
      { id: 'm7', parentId: null, modelId: 'claude-sonnet-5-5', label: 'Workshop Radio Synth', startIso: hr(19), endIso: hr(28), tokens: 112000000, equivalentUsd: 88.4, actionCount: 540 },
      { id: 'm8', parentId: null, modelId: 'gemini-4-neon-medium', label: 'Telemetry Gallery', startIso: hr(21), endIso: hr(30), tokens: 124000000, equivalentUsd: 96.2, actionCount: 680 },
      { id: 'm9', parentId: 'm8', modelId: 'gemini-4-hydrogen-medium', label: 'Brain Map & Treemap', startIso: hr(23), endIso: hr(29), tokens: 68000000, equivalentUsd: 44.6, actionCount: 410 },
      { id: 'm10', parentId: 'm8', modelId: 'claude-haiku-5-5', label: 'Playwright Visual QA', startIso: hr(25), endIso: hr(30), tokens: 24000000, equivalentUsd: 11.2, actionCount: 290 },
      { id: 'm11', parentId: null, modelId: 'claude-opus-5-5', label: 'Gift Ledger & Routing', startIso: hr(22), endIso: hr(30), tokens: 138000000, equivalentUsd: 118.5, actionCount: 610 },
      { id: 'm12', parentId: 'm11', modelId: 'claude-sonnet-5-5', label: 'Touch & Phone Layout', startIso: hr(26), endIso: hr(30), tokens: 32000000, equivalentUsd: 40.4, actionCount: 280 }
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
        actionCount: s.toolCount || s.actionCount || 0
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
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.028);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
          osc.connect(gain); gain.connect(audioCtxRef.output);
          osc.start(now); osc.stop(now + 0.036);
        } catch (e) { /* audio unavailable */ }
      }

      root.innerHTML =
        '<div class="st-bg-ascii" aria-hidden="true"></div>' +
        '<div class="st-scroll">' +
          '<div class="st-shell">' +
            '<aside class="st-rail" aria-label="Telemetry index and readouts">' +
              '<div class="st-rail-top">' +
                '<div class="st-brand"><span class="st-brand-name">Workshop Telemetry</span><span class="st-brand-tag">2026</span></div>' +
                '<nav class="st-chapters" aria-label="Exhibits">' +
                  '<button type="button" class="st-chapter-btn is-active" data-target="ex-1"><span class="st-chapter-num">01</span><span class="st-chap-label">Scale</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-2"><span class="st-chapter-num">02</span><span class="st-chap-label">Hive Mind</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-3"><span class="st-chapter-num">03</span><span class="st-chap-label">Actions</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-4"><span class="st-chapter-num">04</span><span class="st-chap-label">Codebase</span></button>' +
                  '<button type="button" class="st-chapter-btn" data-target="ex-5"><span class="st-chapter-num">05</span><span class="st-chap-label">Credits</span></button>' +
                '</nav>' +
                '<div class="st-rail-readout"></div>' +
              '</div>' +
              '<div class="st-rail-foot">' +
                '<span class="st-sprint-dates"></span>' +
                '<div class="st-rail-controls">' +
                  '<button type="button" class="st-data-btn" aria-pressed="false">Data: Live</button>' +
                  '<button type="button" class="st-sound-btn" aria-pressed="false">Sound: Off</button>' +
                '</div>' +
              '</div>' +
            '</aside>' +
            '<main class="st-stage">' +
              '<section id="ex-1" class="st-exhibit st-exhibit--scale" data-exhibit="1">' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">01 · The Scale</p><h1 class="st-title">Built in one weekend</h1><p class="st-subtitle">Active sprint hours across parallel AI agents and total tokens processed, with overnight idle gaps collapsed.</p></header>' +
                '<div class="st-scale-metrics"></div>' +
                '<div class="st-chart-card">' +
                  '<div class="st-chart-head"><span>Parallel agents &amp; token volume per active hour</span><div class="st-chart-legend"><span><i class="st-legend-dot st-legend-dot--accent"></i>Peak Agents</span><span><i class="st-legend-dot st-legend-dot--slate"></i>Active Agents</span></div></div>' +
                  '<div class="st-scale-canvas-wrap"><canvas class="st-canvas st-scale-canvas"></canvas></div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-2" class="st-exhibit st-exhibit--swarm" data-exhibit="2">' +
                '<div class="st-swarm-sticky">' +
                  '<header class="st-exhibit-head"><p class="st-eyebrow">02 · Parallel Hive Mind</p><h2 class="st-title">One origin, branching outward</h2><p class="st-subtitle">Scroll to grow every agent session and subagent branch out from the sprint origin across compressed active time.</p></header>' +
                  '<div class="st-swarm-stage">' +
                    '<div class="st-chart-head"><span>Session &amp; subagent branch tree</span><span class="st-swarm-filter-status">All models</span></div>' +
                    '<div class="st-swarm-canvas-wrap"><canvas class="st-canvas st-swarm-canvas"></canvas></div>' +
                  '</div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-3" class="st-exhibit st-exhibit--engine" data-exhibit="3">' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">03 · Autonomous Engine</p><h2 class="st-title">Every autonomous action</h2><p class="st-subtitle">Raw operation counts across file reads, edits, test runs, git operations, browser checks, and spawned subagents.</p></header>' +
                '<div class="st-engine-card">' +
                  '<div class="st-engine-hero"><div><div class="st-engine-total"></div><div class="st-engine-total-label">Total autonomous tool calls across the sprint</div></div></div>' +
                  '<div class="st-engine-rows"></div>' +
                  '<div class="st-slats-ribbon"><div class="st-slats-layer"></div><span class="st-slats-hint">Move cursor across the signal ribbon</span></div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-4" class="st-exhibit st-exhibit--codebase" data-exhibit="4">' +
                '<div class="st-codebase-top">' +
                  '<header class="st-exhibit-head"><p class="st-eyebrow">04 · The Codebase</p><h2 class="st-title">Creation and architecture</h2><p class="st-subtitle">Per-commit code additions, deletions, and source file hotspots across the repository.</p></header>' +
                  '<div class="st-beat-tabs"></div>' +
                '</div>' +
                '<div class="st-codebase-stats"></div>' +
                '<div class="st-codebase-stage">' +
                  '<div class="st-beat st-beat--river is-active">' +
                    '<div class="st-chart-head"><span>Commit additions, deletions &amp; net surviving lines</span><div class="st-chart-legend"><span><i class="st-legend-dot st-legend-dot--teal"></i>Added</span><span><i class="st-legend-dot st-legend-dot--coral"></i>Deleted</span><span><i class="st-legend-dot st-legend-dot--accent"></i>Net lines</span></div></div>' +
                    '<div class="st-river-wrap"><canvas class="st-canvas st-river-canvas"></canvas></div>' +
                  '</div>' +
                  '<div class="st-beat st-beat--tree">' +
                    '<div class="st-treemap-toolbar"><div class="st-breadcrumbs"></div><div class="st-tree-actions"></div></div>' +
                    '<div class="st-tree-split"><div class="st-treemap-canvas"></div><div class="st-tree-table"></div></div>' +
                  '</div>' +
                '</div>' +
              '</section>' +
              '<section id="ex-5" class="st-exhibit st-exhibit--credits" data-exhibit="5">' +
                '<header class="st-exhibit-head"><p class="st-eyebrow">05 · Credits</p><h2 class="st-title">The humans behind it</h2><p class="st-subtitle">Directed, reviewed, and shipped by the team behind Santa\'s Workplace.</p></header>' +
                '<div class="st-poster-roll"></div>' +
                '<div class="st-spiral" aria-label="Interactive sprint highlight plates"></div>' +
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

        root.querySelectorAll('.st-exhibit-head').forEach(function (head) {
          comp.mountRevealHeading(head, ctx);
        });

        // Full-viewport continuous GradientASCII background & calm MicroSlats ribbon
        var asciiApi = comp.createGradientASCII(root.querySelector('.st-bg-ascii'), ctx);
        var slatsApi = comp.createMicroSlats(root.querySelector('.st-slats-layer'), ctx);
        asciiApi.setWeather(ctx.state.get('world.weather') || 'clear');
        ctx.state.watch('world.weather', function (w) { asciiApi.setWeather(w || 'clear'); });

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
              '<div class="st-rail-section-label">Scale summary</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Tokens processed', fmtCompact(data.scale.totalTokens), 'st-kv-v--accent') +
                kvHtml('API value equiv', fmtUsd(data.scale.equivalentApiValueUsd)) +
                kvHtml('Agent compute', data.scale.agentComputeHours.toFixed(1) + ' hrs') +
                kvHtml('Lines written', fmtInt(data.scale.totalLinesWritten)) +
                kvHtml('Peak parallel', String(data.scale.peakParallelAgents)) +
              '</div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="2">' +
              '<div class="st-rail-section-label">Swarm &amp; model roster</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Agent compute', data.swarm.agentComputeHours.toFixed(1) + ' hrs', 'st-kv-v--accent') +
                kvHtml('Calendar span', data.swarm.calendarHours.toFixed(1) + ' hrs') +
                kvHtml('Max simultaneous', String(data.swarm.maxSimultaneousAgents)) +
              '</div>' +
              '<div class="st-rail-section-label">Filter by model</div>' +
              '<div class="st-roster"></div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="3">' +
              '<div class="st-rail-section-label">Autonomous actions</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Total actions', fmtInt(data.engine.totalAutonomousActions), 'st-kv-v--accent') +
                kvHtml('Files read', fmtInt(data.engine.filesRead)) +
                kvHtml('Files edited', fmtInt(data.engine.filesEdited)) +
                kvHtml('Terminal &amp; tests', fmtInt(data.engine.terminalAndTestCommands)) +
                kvHtml('Subagents', fmtInt(data.engine.subagentsSpawned)) +
              '</div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="4">' +
              '<div class="st-rail-section-label">Codebase</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Lines added', '+' + fmtInt(data.codebase.linesAdded), 'st-kv-v--accent') +
                kvHtml('Lines deleted', '-' + fmtInt(data.codebase.linesDeleted)) +
                kvHtml('Net surviving', fmtInt(data.codebase.netSurvivingLines)) +
                kvHtml('Files / Commits', fmtInt(data.codebase.totalFiles) + ' / ' + fmtInt(data.codebase.totalCommits)) +
                kvHtml('Most iterated', data.codebase.mostRewrittenFile.path) +
              '</div>' +
            '</div>' +
            '<div class="st-rail-panel" data-rail="5">' +
              '<div class="st-rail-section-label">Credits</div>' +
              '<div class="st-kv-list">' +
                kvHtml('Humans', String(data.credits.humans.length)) +
                kvHtml('Models used', String(data.credits.colophon.models.length), 'st-kv-v--accent') +
              '</div>' +
            '</div>';

          // Exhibit 1: 5 Headline Stats + Static Swarm Overview Chart
          var metricsEl = root.querySelector('.st-scale-metrics');
          metricsEl.innerHTML = '';
          var bigSpecs = [
            { label: 'Tokens processed', target: data.scale.totalTokens, fmt: fmtCompact, accent: true },
            { label: 'Equivalent API value', target: data.scale.equivalentApiValueUsd, fmt: fmtUsd, accent: false },
            { label: 'Agent compute hours', target: data.scale.agentComputeHours, fmt: function (v) { return v.toFixed(1) + 'h'; }, accent: false },
            { label: 'Lines written', target: data.scale.totalLinesWritten, fmt: fmtInt, accent: false },
            { label: 'Peak parallel agents', target: data.scale.peakParallelAgents, fmt: fmtInt, accent: true }
          ];
          var valEls = bigSpecs.map(function (sp) {
            var box = document.createElement('div');
            box.className = 'st-big-metric';
            var v = document.createElement('div');
            v.className = 'st-big-val' + (sp.accent ? ' st-big-val--accent' : '');
            v.textContent = sctx.env.reducedMotion ? sp.fmt(sp.target) : sp.fmt(0);
            var l = document.createElement('div');
            l.className = 'st-big-label';
            l.textContent = sp.label;
            box.appendChild(v); box.appendChild(l);
            metricsEl.appendChild(box);
            return v;
          });
          if (!sctx.env.reducedMotion) {
            var countClock = 0;
            var stopCount = sctx.frame(function (dt) {
              countClock += Math.max(0.008, dt);
              var p = Math.max(0, Math.min(1, countClock / 0.75));
              var ease = 1 - Math.pow(1 - p, 3);
              bigSpecs.forEach(function (sp, idx) { valEls[idx].textContent = sp.fmt(sp.target * ease); });
              if (p >= 1) stopCount();
            });
          }
          charts.mountSwarmOverviewChart(root.querySelector('.st-scale-canvas'), tooltipEl, sctx, data);

          // Exhibit 2: Branching Hive Mind Tree + Model Roster Filter
          var hiveApi = charts.mountHiveMindTree(root.querySelector('.st-swarm-canvas'), tooltipEl, sctx, data);
          var rosterEl = root.querySelector('.st-roster');
          var filterStatus = root.querySelector('.st-swarm-filter-status');
          var selectedModelId = null;

          function syncRosterFilter(hoverId) {
            var activeId = hoverId || selectedModelId;
            hiveApi.setModelFilter(activeId);
            rosterEl.querySelectorAll('.st-roster-item').forEach(function (row) {
              var id = row.dataset.modelId;
              row.classList.toggle('is-selected', selectedModelId === id);
              row.classList.toggle('is-dimmed', !!activeId && activeId !== id);
            });
            var found = data.swarm.models.find(function (m) { return m.id === activeId; });
            filterStatus.textContent = found ? ('Focused: ' + found.name) : 'All models';
          }

          data.swarm.models.forEach(function (m) {
            var btn = document.createElement('button');
            btn.type = 'button'; btn.className = 'st-roster-item'; btn.dataset.modelId = m.id;
            var sw = document.createElement('span'); sw.className = 'st-roster-swatch st-swatch--' + m.colorSlot;
            var roll = comp.createRollingLabel(m.name);
            var meta = document.createElement('span'); meta.className = 'st-roster-meta';
            meta.textContent = m.sharePct.toFixed(0) + '%';
            btn.appendChild(sw); btn.appendChild(roll); btn.appendChild(meta);
            sctx.on(btn, 'mouseenter', function () { syncRosterFilter(m.id); });
            sctx.on(btn, 'mouseleave', function () { syncRosterFilter(null); });
            sctx.on(btn, 'click', function () {
              selectedModelId = selectedModelId === m.id ? null : m.id;
              playClickSound(); syncRosterFilter(null);
            });
            rosterEl.appendChild(btn);
          });

          // Exhibit 3: Raw Autonomous Action Stats + Integrated MicroSlats Ribbon
          root.querySelector('.st-engine-total').textContent = fmtInt(data.engine.totalAutonomousActions);
          var rowsEl = root.querySelector('.st-engine-rows');
          rowsEl.innerHTML = '';
          var actionCats = [
            { label: 'Terminal & test runs', val: data.engine.terminalAndTestCommands },
            { label: 'Files edited', val: data.engine.filesEdited },
            { label: 'Files read & searched', val: data.engine.filesRead },
            { label: 'Git operations', val: data.engine.gitOps },
            { label: 'Subagents spawned', val: data.engine.subagentsSpawned },
            { label: 'Browser checks', val: data.engine.browserChecks }
          ].filter(function (c) { return c.val > 0; }).sort(function (a, b) { return b.val - a.val; });

          var maxAction = Math.max(1, actionCats[0] ? actionCats[0].val : 1);
          var totAction = Math.max(1, data.engine.totalAutonomousActions);
          actionCats.forEach(function (cat, idx) {
            var row = document.createElement('div');
            row.className = 'st-engine-row' + (idx === 0 ? ' is-top' : '');
            var pctFill = Math.round((cat.val / maxAction) * 100);
            var pctShare = ((cat.val / totAction) * 100).toFixed(1) + '%';
            row.innerHTML =
              '<span class="st-engine-name"></span>' +
              '<div class="st-engine-bar-track"><div class="st-engine-bar-fill" style="width:' + pctFill + '%"></div></div>' +
              '<span class="st-engine-val">' + fmtInt(cat.val) + '</span>' +
              '<span class="st-engine-pct">' + pctShare + '</span>';
            row.children[0].textContent = cat.label;
            sctx.on(row, 'mouseenter', function () {
              slatsApi.pulseBurst((idx + 0.5) / actionCats.length, 1.1);
            });
            rowsEl.appendChild(row);
          });
          rowsEl.classList.remove('is-revealed');
          if (sctx.env.reducedMotion) {
            rowsEl.classList.add('is-revealed');
          } else {
            var eio = new IntersectionObserver(function (entries) {
              if (entries.some(function (e) { return e.isIntersecting; })) {
                rowsEl.classList.add('is-revealed'); eio.disconnect();
              }
            }, { threshold: 0.15 });
            eio.observe(rowsEl);
            sctx.cleanup(function () { eio.disconnect(); });
          }

          // Exhibit 4: Raw Codebase Stats + Commit Waterfall + Ink Treemap
          var cbStatsEl = root.querySelector('.st-codebase-stats');
          cbStatsEl.innerHTML = '';
          [
            { label: 'Lines added', val: '+' + fmtInt(data.codebase.linesAdded), accent: true },
            { label: 'Lines deleted', val: '-' + fmtInt(data.codebase.linesDeleted), accent: false },
            { label: 'Net surviving', val: fmtInt(data.codebase.netSurvivingLines), accent: false },
            { label: 'Files / Commits', val: fmtInt(data.codebase.totalFiles) + ' / ' + fmtInt(data.codebase.totalCommits), accent: false },
            { label: 'Most iterated (' + data.codebase.mostRewrittenFile.edits + 'x)', val: data.codebase.mostRewrittenFile.path.split('/').pop(), accent: true }
          ].forEach(function (sp) {
            var box = document.createElement('div');
            box.className = 'st-big-metric';
            box.innerHTML = '<div class="st-big-val' + (sp.accent ? ' st-big-val--accent' : '') + '"></div><div class="st-big-label"></div>';
            box.children[0].textContent = sp.val;
            box.children[1].textContent = sp.label;
            cbStatsEl.appendChild(box);
          });

          charts.mountCommitWaterfall(root.querySelector('.st-river-canvas'), tooltipEl, sctx, data);
          var treeApi = charts.mountRepoTreemap(
            root.querySelector('.st-treemap-canvas'),
            root.querySelector('.st-breadcrumbs'),
            root.querySelector('.st-tree-table'),
            tooltipEl,
            sctx,
            data,
            playClickSound
          );

          var beatRiverEl = root.querySelector('.st-beat--river');
          var beatTreeEl = root.querySelector('.st-beat--tree');
          var beatTabsEl = root.querySelector('.st-beat-tabs');
          beatTabsEl.innerHTML = '';
          function setBeat(which) {
            var isTree = which === 'tree';
            beatRiverEl.classList.toggle('is-active', !isTree);
            beatTreeEl.classList.toggle('is-active', isTree);
            btnRiver.classList.toggle('is-active', !isTree);
            btnTree.classList.toggle('is-active', isTree);
          }
          var btnRiver = comp.createInkButton('Commit history', function () { playClickSound(); setBeat('river'); });
          var btnTree = comp.createInkButton('Repository map', function () { playClickSound(); setBeat('tree'); });
          btnRiver.classList.add('is-active');
          beatTabsEl.appendChild(btnRiver);
          beatTabsEl.appendChild(btnTree);

          var treeActionsEl = root.querySelector('.st-tree-actions');
          treeActionsEl.innerHTML = '';
          var vendorBtn = comp.createInkButton('Include vendor', function () {
            var hidden = treeApi.toggleVendor();
            vendorBtn.textContent = hidden ? 'Include vendor' : 'Hide vendor';
            vendorBtn.classList.toggle('is-active', !hidden);
            playClickSound();
          });
          treeActionsEl.appendChild(vendorBtn);

          // Exhibit 5: Monumental Humans Credits + InfiniteSpiral Strip + Colophon
          var rollEl = root.querySelector('.st-poster-roll');
          rollEl.innerHTML = '';
          var maxWords = Math.max(1, Math.max.apply(null, data.credits.humans.map(function (h) { return h.humanWordsTyped || 1; })));
          data.credits.humans.forEach(function (h) {
            var row = document.createElement('article');
            row.className = 'st-human-credit';
            var initials = String(h.name || 'SW').slice(0, 2).toUpperCase();
            var barPct = Math.max(8, Math.round((h.humanWordsTyped / maxWords) * 100));
            row.innerHTML =
              '<div class="st-human-monogram">' + initials + '</div>' +
              '<div class="st-human-info">' +
                '<h3 class="st-human-name"></h3>' +
                '<p class="st-human-role"></p>' +
                '<div class="st-human-bar"><div class="st-human-bar-fill" style="width:' + barPct + '%"></div></div>' +
              '</div>' +
              '<div class="st-human-stats">' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.commits) + '</div><div class="st-human-stat-k">Commits</div></div>' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.prsMerged) + '</div><div class="st-human-stat-k">PRs merged</div></div>' +
                '<div><div class="st-human-stat-v">' + fmtInt(h.humanWordsTyped) + '</div><div class="st-human-stat-k">Words directed</div></div>' +
                '<div><div class="st-human-stat-v">' + h.activeHours.toFixed(1) + 'h</div><div class="st-human-stat-k">Active hours</div></div>' +
              '</div>';
            row.querySelector('.st-human-name').textContent = h.name;
            row.querySelector('.st-human-role').textContent = h.role;
            rollEl.appendChild(row);
          });

          var spiralItems = [
            { index: '01/06', category: 'Scale', title: 'Tokens processed', value: fmtCompact(data.scale.totalTokens), subline: fmtUsd(data.scale.equivalentApiValueUsd) + ' API equiv' },
            { index: '02/06', category: 'Swarm', title: 'Peak parallel', value: String(data.swarm.maxSimultaneousAgents) + ' agents', subline: data.swarm.agentComputeHours.toFixed(1) + 'h compute' },
            { index: '03/06', category: 'Actions', title: 'Autonomous ops', value: fmtInt(data.engine.totalAutonomousActions), subline: fmtInt(data.engine.terminalAndTestCommands) + ' test runs' },
            { index: '04/06', category: 'Codebase', title: 'Net surviving', value: fmtInt(data.codebase.netSurvivingLines) + ' ln', subline: fmtInt(data.codebase.totalFiles) + ' files' },
            { index: '05/06', category: 'Hotspot', title: 'Most iterated', value: data.codebase.mostRewrittenFile.edits + 'x edits', subline: data.codebase.mostRewrittenFile.path },
            { index: '06/06', category: 'Humans', title: 'Words directed', value: fmtInt(data.credits.humans.reduce(function (s, h) { return s + h.humanWordsTyped; }, 0)), subline: data.credits.colophon.sprintRangeLabel }
          ];
          comp.createInfiniteSpiral(root.querySelector('.st-spiral'), sctx, scrollEl, spiralItems);

          var colophonEl = root.querySelector('.st-colophon');
          colophonEl.innerHTML =
            '<div><div class="st-rail-section-label">AI model roster</div>' +
            '<div class="st-colophon-models">' +
              data.credits.colophon.models.map(function (m) { return '<span>' + m + '</span>'; }).join(' · ') +
            '</div></div>' +
            '<div class="st-colophon-stamps">' +
              '<div class="st-wax-seal" aria-hidden="true">SW</div>' +
              '<div class="st-postmark"><span>Santa\'s Workplace</span><span>' + data.credits.colophon.sprintRangeLabel + '</span></div>' +
            '</div>';

          // Continuous scroll: active chapter + Exhibit 2 Brain Map growth
          var exhibits = Array.prototype.slice.call(root.querySelectorAll('.st-exhibit'));
          var chapterBtns = Array.prototype.slice.call(root.querySelectorAll('.st-chapter-btn'));
          var railPanels = Array.prototype.slice.call(root.querySelectorAll('.st-rail-panel'));

          function onScroll() {
            var st = scrollEl.scrollTop;
            var vh = scrollEl.clientHeight || window.innerHeight;
            var mid = st + vh * 0.42;

            var activeIdx = '1';
            exhibits.forEach(function (ex) {
              if (ex.offsetTop < st + vh * 0.92) {
                var hd = ex.querySelector('.st-exhibit-head');
                if (hd) hd.classList.add('is-revealed');
              }
              if (mid >= ex.offsetTop && mid < ex.offsetTop + ex.offsetHeight) activeIdx = ex.dataset.exhibit;
            });

            chapterBtns.forEach(function (b) { b.classList.toggle('is-active', b.dataset.target === 'ex-' + activeIdx); });
            railPanels.forEach(function (p) { p.classList.toggle('is-active', p.dataset.rail === activeIdx); });

            var ex2 = exhibits[1];
            if (ex2) {
              var span = Math.max(1, ex2.offsetHeight - vh);
              var p2 = clamp((st - ex2.offsetTop) / span, 0, 1);
              hiveApi.setProgress(0.18 + p2 * 0.82);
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
