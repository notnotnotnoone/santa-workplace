/*
 * apps/sprint-telemetry/model.js
 * Turns window.SANTA_TELEMETRY into one tidy model the exhibits share.
 * Nothing here is hand-typed: every number comes from the generated data, so a re-run of
 * telemetry/run updates the whole page. Classic script: registers window.__ST.buildModel.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  var MODEL_NAMES = {
    'claude-opus-5-5': 'Claude Opus 5.5',
    'claude-sonnet-5-5': 'Claude Sonnet 5.5',
    'claude-haiku-5-5': 'Claude Haiku 5.5',
    'claude-fable-5-2': 'Claude Fable 5.2',
    'gpt-6.2-sol': 'GPT-6.2 Sol',
    'codex-auto-review': 'Codex Auto Review',
    'gemini-4-neon-high': 'Gemini 4 Neon High',
    'gemini-4-neon-medium': 'Gemini 4 Neon Medium',
    'gemini-4-hydrogen-medium': 'Gemini 4 Hydrogen Medium',
    'gemini-4-hydrogen-xhigh': 'Gemini 4 Hydrogen XHigh',
    'gemini-4-hydrogen-tiered-high': 'Gemini 4 Hydrogen Tiered High'
  };
  var PROVIDER_NAMES = { anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google' };
  var PROVIDER_SLOTS = { anthropic: ['m-a1', 'm-a2', 'm-a3'], openai: ['m-o1', 'm-o2', 'm-o3'], google: ['m-g1', 'm-g2', 'm-g3', 'm-g4', 'm-g5'] };
  var SOURCE_NAMES = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };

  /* The tracker once spelled one id "jeramy"; both spellings mean the same person. */
  var ID_ALIAS = { jeramy: 'jeremy' };
  function canonId(id) { id = String(id || '').toLowerCase(); return ID_ALIAS[id] || id; }

  function prettyModel(id) {
    if (MODEL_NAMES[id]) return MODEL_NAMES[id];
    /* an unknown id still reads like a name: version digits keep their dot ('x-5-2' is 'X 5.2') */
    return String(id || 'Unknown model').replace(/(\d)-(?=\d)/g, '$1.').replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function ms(iso) { var t = Date.parse(iso); return isNaN(t) ? 0 : t; }

  function buildModel(T) {
    if (!T || !T.meta) return null;
    var meta = T.meta, scale = T.scale || {}, swarm = T.swarm || {}, engine = T.engine || {};
    var codebase = T.codebase || {}, credits = T.credits || {}, hl = T.highlights || {};

    var start = ms(meta.sprintStart), end = ms(meta.sprintEnd);

    /* People */
    var people = [], peopleById = {};
    var contribById = {};
    (credits.contributors || []).forEach(function (c) { contribById[canonId(c.id)] = c; });
    (meta.people || credits.contributors || []).forEach(function (p) {
      var id = canonId(p.id);
      if (peopleById[id]) return;
      var c = contribById[id] || {};
      var person = {
        id: id,
        name: p.name || c.name || id,
        slot: 'p-' + id,
        stats: c,
        topModel: (c.topModels && c.topModels[0]) ? c.topModels[0].model : null
      };
      people.push(person);
      peopleById[id] = person;
    });
    function person(id) {
      id = canonId(id);
      return peopleById[id] || { id: id, name: id, slot: 'p-other', stats: {} };
    }

    /* Models */
    var editsByModel = {};
    ((hl.modelMvp && hl.modelMvp.roster) || []).forEach(function (r) { editsByModel[r.model] = r.fileEdits || 0; });
    var providerCount = {};
    var models = (swarm.modelRoster || credits.aiModelRoster || []).slice().sort(function (a, b) { return b.totalTokens - a.totalTokens; }).map(function (m, i) {
      var prov = m.provider || 'other';
      var n = providerCount[prov] = (providerCount[prov] || 0) + 1;
      var slots = PROVIDER_SLOTS[prov] || ['m-x'];
      return {
        id: m.model,
        name: prettyModel(m.model),
        provider: prov,
        providerName: PROVIDER_NAMES[prov] || prov,
        slot: slots[Math.min(n, slots.length) - 1],
        rank: i + 1,
        tokens: m.totalTokens || 0,
        share: m.sharePct || 0,
        cost: m.costUSD || 0,
        sessions: m.sessionCount || 0,
        hours: m.computeHours || 0,
        fileEdits: editsByModel[m.model] || 0,
        breakdown: m.tokenBreakdown || null
      };
    });
    var modelById = {};
    models.forEach(function (m) { modelById[m.id] = m; });
    function model(id) { return modelById[id] || { id: id, name: prettyModel(id), slot: 'm-x', provider: 'other' }; }

    /* Sessions */
    var sessions = (swarm.sessions || []).map(function (s, i) {
      var turns = (s.workingTurns || []).map(function (w) { return [ms(w[0]), ms(w[1])]; }).filter(function (w) { return w[1] >= w[0]; });
      turns.sort(function (a, b) { return a[0] - b[0]; });
      var label = String(s.isSubagent ? (s.subagentName || s.title || '') : (s.title || s.subagentName || '')).trim();
      if (!label || /^(santa[-_ ]?workplace|products\/santa[-_ ]?workplace)$/i.test(label)) label = (s.isSubagent ? 'Helper agent' : 'Chat') + ' at ' + ST.lib.timeLabel(ms(s.start));
      return {
        idx: i,
        id: s.id,
        who: canonId(s.contributorId),
        source: s.source,
        sourceName: SOURCE_NAMES[s.source] || s.source,
        label: label,
        title: s.title || '',
        isSub: !!s.isSubagent,
        parentId: s.parentSessionId || null,
        inParent: !!s.includedInParent,
        start: ms(s.start),
        end: Math.max(ms(s.end), ms(s.start)),
        turns: turns,
        model: s.primaryModel,
        modelsUsed: s.modelsUsed || [s.primaryModel],
        tokens: s.totalTokens || 0,
        cost: s.costUSD || 0,
        tools: s.toolCount || 0,
        hours: s.computeHours || 0,
        children: []
      };
    });
    var sessionById = {};
    sessions.forEach(function (s) { sessionById[s.id] = s; });
    sessions.forEach(function (s) {
      var p = s.parentId && sessionById[s.parentId];
      if (p) { s.parent = p; p.children.push(s); }
    });
    sessions.forEach(function (s) {
      /* Tokens this bar adds on its own. Helpers whose tokens are already inside their parent add nothing twice. */
      s.ownTokens = s.inParent ? 0 : s.tokens;
      var active = 0;
      s.turns.forEach(function (w) { active += w[1] - w[0]; });
      s.activeMs = active;
    });

    /* Highlights */
    var lr = hl.longestAutonomousRun || null;
    var longest = null;
    if (lr) {
      var lrStart = ms(lr.start);
      longest = {
        start: lrStart, end: lrStart + (lr.minutes || 0) * 60000, minutes: lr.minutes || 0,
        toolCalls: lr.toolCalls || 0, filesEdited: lr.filesEdited || 0,
        who: canonId(lr.contributorId), model: lr.model, source: lr.source, basis: lr.basis
      };
      var best = null, bestD = Infinity;
      sessions.forEach(function (s) {
        if (s.who !== longest.who || s.isSub) return;
        var d = Math.abs(s.start - lrStart);
        if (s.start <= lrStart + 60000 && s.end >= lrStart && d < bestD) { best = s; bestD = d; }
      });
      longest.session = best;
    }
    var burn = hl.peak60MinBurn ? { start: ms(hl.peak60MinBurn.start), end: ms(hl.peak60MinBurn.start) + 3600000, tokens: hl.peak60MinBurn.tokens, cost: hl.peak60MinBurn.costUSD, basis: hl.peak60MinBurn.basis } : null;
    var swarmPeak = { agents: scale.peakSimultaneousAgents || (hl.peakSimultaneousSwarm && hl.peakSimultaneousSwarm.agents) || 0, at: ms(scale.peakSimultaneousAt || (hl.peakSimultaneousSwarm && hl.peakSimultaneousSwarm.at)) };

    var hpConst = (hl.constants && hl.constants.harryPotterSeriesTokens) || 1440000;
    var seriesRead = (hl.harryPotter && hl.harryPotter.seriesRead) || (scale.totalTokens / hpConst);

    return {
      raw: T,
      start: start, end: end,
      calendarHours: meta.calendarHours || (end - start) / 3600000,
      people: people, person: person, canonId: canonId,
      models: models, model: model, prettyModel: prettyModel,
      sessions: sessions, sessionById: sessionById,
      totalTokens: scale.totalTokens || 0,
      costUSD: scale.equivalentCostUSD || (hl.equivalentApiValueUSD && hl.equivalentApiValueUSD.value) || 0,
      agentHours: scale.totalAgentComputeHours || 0,
      linesAdded: scale.totalLinesAdded || 0,
      linesDeleted: scale.totalLinesDeleted || 0,
      survivingLines: scale.survivingLines || 0,
      cadence: (scale.cadenceHourly || []).map(function (h) { return { t: ms(h.hour), tokens: h.tokens || 0, cost: h.costUSD || 0, actions: h.actions || 0, agents: h.activeAgents || 0, commits: h.commits || 0 }; }),
      hp: {
        seriesTokens: hpConst,
        seriesRead: seriesRead,
        books: Math.round(seriesRead * 7),
        seriesWritten: (hl.harryPotter && hl.harryPotter.seriesWritten) || 0
      },
      readingYears: (hl.readingYears && hl.readingYears.value) || 0,
      textbook: hl.textbookStack || null,
      longest: longest,
      burn: burn,
      swarmPeak: swarmPeak,
      cacheHitRate: (hl.cacheHitRate && hl.cacheHitRate.value) || 0,
      lines: hl.linesForged || null,
      battleFile: hl.mostBattleTestedFile || null,
      mvp: (hl.modelMvp && hl.modelMvp.mvp) || null,
      leverage: hl.humanToAiLeverage || null,
      director: hl.directorLeverage || null,
      engine: {
        total: engine.totalActions || 0,
        cats: engine.categoryTotals || {},
        subagentsSpawned: engine.subagentsSpawned || 0,
        timeline: (engine.actionsTimeline || []).map(function (h) { var o = {}; for (var k in h) o[k] = h[k]; o.t = ms(h.hour); return o; })
      },
      evolution: (codebase.evolution || []).map(function (c) { return { t: ms(c.timestamp), hash: c.shortHash, who: canonId(c.contributorId), add: c.added || 0, del: c.deleted || 0, cumAdd: c.cumAdded || 0, cumDel: c.cumDeleted || 0, net: c.netLines || 0 }; }),
      files: codebase.files || [],
      history: meta.history || {},
      github: credits.githubSummary || {},
      generatedAt: ms(meta.generatedAt)
    };
  }

  ST.buildModel = buildModel;
})();
