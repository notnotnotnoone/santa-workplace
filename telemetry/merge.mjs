#!/usr/bin/env node
/*
 * telemetry/merge.mjs — Merges all contributor exports + Git history + GitHub metadata
 * into a single offline-ready JS payload (window.SANTA_TELEMETRY).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { banner, c, fmtCompact, fmtInt, fmtUSD, renderTable, section } from './lib/ansi.mjs';
import { scrapeGitHistory } from './lib/git.mjs';
import { scrapeGitHubMetadata } from './lib/github.mjs';
import {
  TOOL_CATEGORIES,
  addTokenBreakdowns,
  computePeakSimultaneous,
  computeUnionHours,
  emptyTokenBreakdown,
  inferProvider,
  num,
  sumTokens,
} from './lib/metrics.mjs';

const TELEMETRY_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TELEMETRY_DIR, '..');
const EXPORTS_DIR = path.join(TELEMETRY_DIR, 'exports');
const DIST_DIR = path.join(TELEMETRY_DIR, 'dist');

function loadJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function emptyCategoryCounts() {
  const out = {};
  for (const cat of TOOL_CATEGORIES) out[cat] = 0;
  return out;
}

function validatePrivacyAndIntegrity(payload) {
  const raw = JSON.stringify(payload);
  if (/\bNaN\b|\bInfinity\b/.test(raw)) {
    throw new Error('Integrity check failed: NaN or Infinity found in serialized payload.');
  }
  const leakPatterns = [/[A-Z]:\\\\Users\\\\/i, /\/Users\/[^/]+\//i, /\/home\/[^/]+\//i];
  for (const re of leakPatterns) {
    if (re.test(raw)) {
      throw new Error(`Privacy check failed: local home path pattern matched (${re}).`);
    }
  }
}

export async function runMerge(options = {}) {
  const noGithub = Boolean(options.noGithub);
  const allBranches = Boolean(options.allBranches);

  const roster = loadJson(path.join(TELEMETRY_DIR, 'roster.json'), { contributors: [] });

  banner('Santa Telemetry Merger', 'Unifying contributor exports + Git history + GitHub metadata');

  // 1. Load and deduplicate contributor exports
  const exportFiles = fs.existsSync(EXPORTS_DIR)
    ? fs.readdirSync(EXPORTS_DIR).filter((f) => f.endsWith('.json')).sort()
    : [];

  const dedupedSessions = new Map(); // `${source}:${id}` -> sessionWithContributor
  const contributorNames = new Map();
  for (const p of roster.contributors || []) {
    contributorNames.set(p.id, p.name);
  }

  for (const file of exportFiles) {
    const exp = loadJson(path.join(EXPORTS_DIR, file), null);
    if (!exp || !Array.isArray(exp.sessions)) continue;
    const cid = exp.contributorId || path.basename(file, '.json');
    if (exp.contributorName && !contributorNames.has(cid)) {
      contributorNames.set(cid, exp.contributorName);
    }

    for (const s of exp.sessions) {
      const key = `${s.source}:${s.id}`;
      const candidate = { ...s, contributorId: cid };
      const existing = dedupedSessions.get(key);
      if (!existing || num(candidate.totalTokens) > num(existing.totalTokens)) {
        dedupedSessions.set(key, candidate);
      }
    }
  }

  const sessions = [...dedupedSessions.values()].sort((a, b) => {
    const ta = a.start ? Date.parse(a.start) : 0;
    const tb = b.start ? Date.parse(b.start) : 0;
    return ta - tb;
  });

  // 2. Git & GitHub
  const gitData = scrapeGitHistory(REPO_ROOT, roster, { allBranches });
  const ghData = scrapeGitHubMetadata(REPO_ROOT, roster, { enabled: !noGithub });

  // 3. Aggregate tokens, models, working turns, tools, file edits
  const tokenBreakdown = emptyTokenBreakdown();
  let equivalentCostUSD = 0;
  let totalAgentComputeHours = 0;

  const modelRollup = new Map();
  const workingIntervalsMs = [];
  const cadenceMap = new Map(); // hourIso -> { tokens, costUSD, actions, commits, activeIntervals: Set }
  const hourly24 = Array.from({ length: 24 }, (_, hourUtc) => ({
    hourUtc,
    total: 0,
    ...emptyCategoryCounts(),
  }));
  const categoryTotals = emptyCategoryCounts();
  let totalActions = 0;
  let filesRead = 0;
  let filesEdited = 0;
  let commandsRun = 0;
  let subagentsSpawned = 0;

  const fileModelEdits = new Map(); // repoRelPath -> { [model]: count }
  const contributorMap = new Map();

  const ensureContributor = (id) => {
    if (!contributorMap.has(id)) {
      contributorMap.set(id, {
        id,
        name: contributorNames.get(id) || id,
        commits: 0,
        prsMerged: 0,
        linesAdded: 0,
        linesDeleted: 0,
        promptWords: 0,
        githubWords: 0,
        humanWordsTyped: 0,
        humanTimestampsMs: [],
        humanActiveHours: 0,
        tokens: 0,
        costUSD: 0,
        agentComputeHours: 0,
        sessions: 0,
        subagents: 0,
        actions: 0,
        modelTokens: {},
        topModels: [],
      });
    }
    return contributorMap.get(id);
  };

  for (const s of sessions) {
    const contrib = ensureContributor(s.contributorId);
    contrib.sessions += 1;
    if (s.isSubagent) {
      contrib.subagents += 1;
      subagentsSpawned += 1;
    }
    contrib.tokens += num(s.totalTokens);
    contrib.costUSD += num(s.costUSD);
    contrib.agentComputeHours += num(s.computeHours);
    contrib.actions += num(s.toolTotal);
    contrib.promptWords += num(s.humanWordsTyped);
    for (const ts of s.humanTimestamps || []) {
      const ms = Date.parse(ts);
      if (Number.isFinite(ms)) contrib.humanTimestampsMs.push(ms);
    }

    equivalentCostUSD += num(s.costUSD);
    totalAgentComputeHours += num(s.computeHours);
    filesRead += num(s.filesReadCount);
    commandsRun += num(s.commandsRun);
    subagentsSpawned += num(s.subagentsSpawned);

    for (const cat of TOOL_CATEGORIES) {
      const cnt = num(s.toolCounts?.[cat]);
      categoryTotals[cat] += cnt;
      totalActions += cnt;
      if (cat === 'editing') filesEdited += cnt;
    }

    for (const [m, info] of Object.entries(s.models || {})) {
      addTokenBreakdowns(tokenBreakdown, info.tokens);
      const mTok = sumTokens(info.tokens);
      contrib.modelTokens[m] = num(contrib.modelTokens[m]) + mTok;

      if (!modelRollup.has(m)) {
        modelRollup.set(m, {
          model: m,
          provider: inferProvider(m),
          pricingBasis: info.pricingBasis || 'family-tier',
          tokens: emptyTokenBreakdown(),
          totalTokens: 0,
          costUSD: 0,
          sessionCount: 0,
          computeHours: 0,
        });
      }
      const mr = modelRollup.get(m);
      addTokenBreakdowns(mr.tokens, info.tokens);
      mr.totalTokens += mTok;
      mr.costUSD += num(info.costUSD);
      mr.sessionCount += 1;
      // Attribute session compute hours proportionally to model token share
      const share = num(s.totalTokens) > 0 ? mTok / num(s.totalTokens) : 1 / Math.max(1, Object.keys(s.models || {}).length);
      mr.computeHours += num(s.computeHours) * share;
    }

    // Working turns & hourly cadence
    for (const [sIso, eIso] of s.workingTurns || []) {
      const sMs = Date.parse(sIso);
      const eMs = Date.parse(eIso);
      if (Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs) {
        workingIntervalsMs.push([sMs, eMs]);
        const startHour = Math.floor(sMs / 3_600_000) * 3_600_000;
        const endHour = Math.floor(eMs / 3_600_000) * 3_600_000;
        for (let h = startHour; h <= endHour; h += 3_600_000) {
          const hIso = new Date(h).toISOString();
          if (!cadenceMap.has(hIso)) {
            cadenceMap.set(hIso, { hour: hIso, tokens: 0, costUSD: 0, actions: 0, commits: 0, activeAgents: 0, _agents: new Set() });
          }
          cadenceMap.get(hIso)._agents.add(`${s.source}:${s.id}`);
        }
      }
    }

    // Attribute session tokens/cost to its end (or start) hour for cadence
    const anchorIso = s.end || s.start;
    if (anchorIso) {
      const anchorMs = Date.parse(anchorIso);
      if (Number.isFinite(anchorMs)) {
        const hIso = new Date(Math.floor(anchorMs / 3_600_000) * 3_600_000).toISOString();
        if (!cadenceMap.has(hIso)) {
          cadenceMap.set(hIso, { hour: hIso, tokens: 0, costUSD: 0, actions: 0, commits: 0, activeAgents: 0, _agents: new Set() });
        }
        cadenceMap.get(hIso).tokens += num(s.totalTokens);
        cadenceMap.get(hIso).costUSD += num(s.costUSD);
      }
    }

    // Hourly tool events
    for (const [hIso, cats] of Object.entries(s.toolEventsHourly || {})) {
      const ms = Date.parse(hIso);
      if (!Number.isFinite(ms)) continue;
      const utcH = new Date(ms).getUTCHours();
      if (!cadenceMap.has(hIso)) {
        cadenceMap.set(hIso, { hour: hIso, tokens: 0, costUSD: 0, actions: 0, commits: 0, activeAgents: 0, _agents: new Set() });
      }
      const bucket = cadenceMap.get(hIso);
      for (const cat of TOOL_CATEGORIES) {
        const cnt = num(cats[cat]);
        bucket.actions += cnt;
        hourly24[utcH][cat] += cnt;
        hourly24[utcH].total += cnt;
      }
    }

    // File edits for Exhibit 4 dominantModel
    for (const [relPath, byModel] of Object.entries(s.fileEdits || {})) {
      if (!fileModelEdits.has(relPath)) fileModelEdits.set(relPath, {});
      const target = fileModelEdits.get(relPath);
      for (const [m, cnt] of Object.entries(byModel)) {
        target[m] = num(target[m]) + num(cnt);
      }
    }
  }

  // Merge Git commits into contributors, cadence, and milestones
  const milestones = [];
  for (const cm of gitData.commits) {
    const contrib = ensureContributor(cm.contributorId);
    contrib.commits += 1;
    contrib.linesAdded += num(cm.added);
    contrib.linesDeleted += num(cm.deleted);
    const ms = Date.parse(cm.timestamp);
    if (Number.isFinite(ms)) {
      contrib.humanTimestampsMs.push(ms);
      const hIso = new Date(Math.floor(ms / 3_600_000) * 3_600_000).toISOString();
      if (!cadenceMap.has(hIso)) {
        cadenceMap.set(hIso, { hour: hIso, tokens: 0, costUSD: 0, actions: 0, commits: 0, activeAgents: 0, _agents: new Set() });
      }
      cadenceMap.get(hIso).commits += 1;
    }
    milestones.push({
      type: 'commit',
      timestamp: cm.timestamp,
      contributorId: cm.contributorId,
      label: cm.shortHash,
      hash: cm.hash,
      additions: cm.added,
      deletions: cm.deleted,
      filesChanged: cm.filesChanged,
    });
  }

  // Merge GitHub PRs/words into contributors and milestones
  for (const pr of ghData.prs) {
    if (pr.mergedAt) {
      const contrib = ensureContributor(pr.contributorId);
      contrib.prsMerged += 1;
      milestones.push({
        type: 'pr_merged',
        timestamp: pr.mergedAt,
        contributorId: pr.contributorId,
        label: `PR #${pr.number}`,
        prNumber: pr.number,
        additions: pr.additions,
        deletions: pr.deletions,
        filesChanged: pr.changedFiles,
      });
    }
  }
  for (const [cid, w] of Object.entries(ghData.wordsByContributor || {})) {
    const contrib = ensureContributor(cid);
    contrib.githubWords += num(w);
  }
  for (const [cid, tsList] of Object.entries(ghData.timestampsByContributor || {})) {
    const contrib = ensureContributor(cid);
    for (const iso of tsList) {
      const ms = Date.parse(iso);
      if (Number.isFinite(ms)) contrib.humanTimestampsMs.push(ms);
    }
  }

  // Finalize contributor rollups
  const contributors = [...contributorMap.values()]
    .map((p) => {
      const topModels = Object.entries(p.modelTokens)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([model, tokens]) => ({ model, tokens }));
      return {
        id: p.id,
        name: p.name,
        commits: p.commits,
        prsMerged: p.prsMerged,
        linesAdded: p.linesAdded,
        linesDeleted: p.linesDeleted,
        humanWordsTyped: p.promptWords + p.githubWords,
        promptWords: p.promptWords,
        githubWords: p.githubWords,
        humanActiveHours: num(computeUnionHours(p.humanTimestampsMs)),
        tokens: p.tokens,
        costUSD: num(p.costUSD),
        agentComputeHours: num(p.agentComputeHours),
        sessions: p.sessions,
        subagents: p.subagents,
        actions: p.actions,
        topModels,
      };
    })
    .sort((a, b) => b.tokens + b.commits * 1000 - (a.tokens + a.commits * 1000));

  // Sprint timeframe
  const allTimeMs = [
    ...sessions.flatMap((s) => [Date.parse(s.start), Date.parse(s.end)]),
    ...gitData.commits.map((c) => Date.parse(c.timestamp)),
    ...ghData.prs.map((p) => Date.parse(p.createdAt)),
  ].filter(Number.isFinite);

  const sprintStart = allTimeMs.length ? new Date(Math.min(...allTimeMs)).toISOString() : null;
  const sprintEnd = allTimeMs.length ? new Date(Math.max(...allTimeMs)).toISOString() : null;
  const calendarHours =
    sprintStart && sprintEnd
      ? num((Date.parse(sprintEnd) - Date.parse(sprintStart)) / 3_600_000)
      : 0;

  // Peak simultaneous agents
  const { peak: peakSimultaneousAgents, peakAt: peakSimultaneousAt } =
    computePeakSimultaneous(workingIntervalsMs);

  // Model roster
  const totalTokensAll = sumTokens(tokenBreakdown);
  const modelRoster = [...modelRollup.values()]
    .map((m) => ({
      model: m.model,
      provider: m.provider,
      pricingBasis: m.pricingBasis,
      totalTokens: m.totalTokens,
      tokenBreakdown: m.tokens,
      sharePct: totalTokensAll > 0 ? num((m.totalTokens / totalTokensAll) * 100) : 0,
      costUSD: num(m.costUSD),
      sessionCount: m.sessionCount,
      computeHours: num(m.computeHours),
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  // Cadence & actions timeline
  const cadenceHourly = [...cadenceMap.values()]
    .sort((a, b) => Date.parse(a.hour) - Date.parse(b.hour))
    .map((b) => ({
      hour: b.hour,
      tokens: b.tokens,
      costUSD: num(b.costUSD),
      actions: b.actions,
      activeAgents: b._agents.size,
      commits: b.commits,
    }));

  const actionsTimelineMap = new Map();
  for (const s of sessions) {
    for (const [hIso, cats] of Object.entries(s.toolEventsHourly || {})) {
      if (!actionsTimelineMap.has(hIso)) {
        actionsTimelineMap.set(hIso, { hour: hIso, total: 0, ...emptyCategoryCounts() });
      }
      const b = actionsTimelineMap.get(hIso);
      for (const cat of TOOL_CATEGORIES) {
        const cnt = num(cats[cat]);
        b[cat] += cnt;
        b.total += cnt;
      }
    }
  }
  const actionsTimeline = [...actionsTimelineMap.values()].sort(
    (a, b) => Date.parse(a.hour) - Date.parse(b.hour)
  );

  // Codebase files + dominantModel
  const files = gitData.files.map((f) => {
    const modelEdits = fileModelEdits.get(f.path) || {};
    const top = Object.entries(modelEdits).sort((a, b) => b[1] - a[1])[0];
    return {
      ...f,
      dominantModel: top ? top[0] : 'unattributed',
      modelEdits,
    };
  });

  const mostRewrittenFile =
    [...files].sort((a, b) => (b.churn !== a.churn ? b.churn - a.churn : b.editCount - a.editCount))[0] ||
    null;

  // Compact session objects for Exhibit 2
  const swarmSessions = sessions.map((s) => ({
    id: s.id,
    source: s.source,
    contributorId: s.contributorId,
    workspaceLabel: s.workspaceLabel,
    title: s.title || null,
    subagentName: s.subagentName || null,
    subagentType: s.subagentType || null,
    isSubagent: Boolean(s.isSubagent),
    parentSessionId: s.parentSessionId || null,
    start: s.start,
    end: s.end,
    computeHours: num(s.computeHours),
    primaryModel: s.primaryModel,
    modelsUsed: Object.keys(s.models || {}),
    totalTokens: num(s.totalTokens),
    costUSD: num(s.costUSD),
    toolCount: num(s.toolTotal),
    workingTurns: s.workingTurns || [],
  }));

  milestones.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  const sourcesIncluded = [...new Set(sessions.map((s) => s.source))];
  if (gitData.commits.length > 0) sourcesIncluded.push('git');
  if (ghData.included) sourcesIncluded.push('github');

  const payload = {
    meta: {
      schemaVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      sprintStart,
      sprintEnd,
      calendarHours,
      contributorCount: contributors.length,
      exportCount: exportFiles.length,
      sourcesIncluded,
      githubIncluded: ghData.included,
    },
    scale: {
      totalTokens: totalTokensAll,
      tokenBreakdown,
      equivalentCostUSD: num(equivalentCostUSD),
      totalAgentComputeHours: num(totalAgentComputeHours),
      totalLinesAdded: gitData.totalLinesAdded,
      totalLinesDeleted: gitData.totalLinesDeleted,
      netSurvivingLines: gitData.netSurvivingLines,
      peakSimultaneousAgents,
      peakSimultaneousAt,
      cadenceHourly,
    },
    swarm: {
      computeVsCalendarRatio: calendarHours > 0 ? num(totalAgentComputeHours / calendarHours) : 0,
      modelRoster,
      sessions: swarmSessions,
      milestones,
    },
    engine: {
      totalActions,
      categoryTotals,
      filesRead,
      filesEdited,
      commandsRun,
      subagentsSpawned,
      actionsTimeline,
      hourlyDistribution24h: hourly24,
    },
    codebase: {
      evolution: gitData.evolution,
      files,
      mostRewrittenFile,
    },
    credits: {
      contributors,
      aiModelRoster: modelRoster.map(({ model, provider, pricingBasis, totalTokens, sharePct, costUSD, computeHours }) => ({
        model,
        provider,
        pricingBasis,
        totalTokens,
        sharePct,
        costUSD,
        computeHours,
      })),
      githubSummary: ghData.summary,
      sprintTimeframe: { start: sprintStart, end: sprintEnd, calendarHours },
    },
  };

  validatePrivacyAndIntegrity(payload);

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const jsonStr = JSON.stringify(payload, null, 2);
  fs.writeFileSync(path.join(DIST_DIR, 'telemetry-data.json'), jsonStr + '\n', 'utf8');
  fs.writeFileSync(
    path.join(DIST_DIR, 'telemetry-data.js'),
    `/* Auto-generated by telemetry/merge.mjs — offline classic script payload. */\nwindow.SANTA_TELEMETRY = ${jsonStr};\n`,
    'utf8'
  );

  section('Merge Summary (5 Exhibits)');
  console.log(
    `  Scale:     ${fmtCompact(payload.scale.totalTokens)} tokens · ${fmtUSD(payload.scale.equivalentCostUSD)} · ` +
      `${payload.scale.totalAgentComputeHours.toFixed(2)}h compute · peak ${payload.scale.peakSimultaneousAgents} simultaneous`
  );
  console.log(
    `  Swarm:     ${fmtInt(swarmSessions.length)} sessions · ${modelRoster.length} models · ${milestones.length} milestones`
  );
  console.log(
    `  Engine:    ${fmtInt(totalActions)} tool actions (read=${filesRead}, edit=${filesEdited}, cmd=${commandsRun}, sub=${subagentsSpawned})`
  );
  console.log(
    `  Codebase:  ${fmtInt(files.length)} files · +${fmtInt(gitData.totalLinesAdded)} / -${fmtInt(gitData.totalLinesDeleted)} (net ${fmtInt(gitData.netSurvivingLines)})` +
      (mostRewrittenFile ? ` · top churn: ${mostRewrittenFile.path}` : '')
  );

  if (contributors.length > 0) {
    console.log('');
    renderTable(
      [
        { key: 'name', label: 'Contributor' },
        { key: 'commits', label: 'Commits', align: 'right' },
        { key: 'prs', label: 'PRs', align: 'right' },
        { key: 'words', label: 'Words', align: 'right' },
        { key: 'tokens', label: 'Tokens', align: 'right' },
        { key: 'cost', label: 'Est $', align: 'right' },
        { key: 'agentH', label: 'Agent h', align: 'right' },
        { key: 'humanH', label: 'Human h', align: 'right' },
      ],
      contributors.map((p) => ({
        name: p.name,
        commits: fmtInt(p.commits),
        prs: fmtInt(p.prsMerged),
        words: fmtInt(p.humanWordsTyped),
        tokens: fmtCompact(p.tokens),
        cost: fmtUSD(p.costUSD),
        agentH: p.agentComputeHours.toFixed(2),
        humanH: p.humanActiveHours.toFixed(2),
      }))
    );
  }

  console.log(c.green('\n  ✓ Wrote telemetry/dist/telemetry-data.js and telemetry/dist/telemetry-data.json'));
  return payload;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  runMerge({
    noGithub: argv.includes('--no-github'),
    allBranches: argv.includes('--all-branches'),
  }).catch((err) => {
    console.error(c.red('Merge failed:'), err);
    process.exit(1);
  });
}
