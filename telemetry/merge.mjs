#!/usr/bin/env node
/*
 * telemetry/merge.mjs — Merges every person's stats (apps/sprint-telemetry/data/<id>/stats.json)
 * + Git history (pull-request commits recovered) + GitHub metadata into the offline payload the
 * Workshop Telemetry app loads: apps/sprint-telemetry/telemetry-data.js (window.SANTA_TELEMETRY).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { banner, c, fmtCompact, fmtInt, fmtUSD, renderTable, section } from './lib/ansi.mjs';
import { scrapeGitHistory } from './lib/git.mjs';
import { scrapeGitHubMetadata } from './lib/github.mjs';
import { computeHighlights, sessionBuckets } from './lib/highlights.mjs';
import {
  TOOL_CATEGORIES,
  addTokenBreakdowns,
  computePeakSimultaneous,
  computeUnionHours,
  emptyCategoryCounts,
  emptyTokenBreakdown,
  inferProvider,
  num,
  sumTokens,
} from './lib/metrics.mjs';

const TELEMETRY_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TELEMETRY_DIR, '..');
export const APP_DIR = path.join(REPO_ROOT, 'apps', 'sprint-telemetry');
export const DATA_DIR = path.join(APP_DIR, 'data');
export const PAYLOAD_PATH = path.join(APP_DIR, 'telemetry-data.js');

function loadJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function validatePrivacyAndIntegrity(payload) {
  const raw = JSON.stringify(payload);
  if (/\bNaN\b|\bInfinity\b/.test(raw)) throw new Error('Integrity check failed: NaN or Infinity found in payload.');
  for (const re of [/[A-Z]:\\\\Users\\\\/i, /\/Users\/[^/]+\//i, /\/home\/[^/]+\//i]) {
    if (re.test(raw)) throw new Error(`Privacy check failed: local home path pattern matched (${re}).`);
  }
}

/** Every person's stats file: apps/sprint-telemetry/data/<id>/stats.json */
export function loadPeopleStats(roster) {
  const out = [];
  if (!fs.existsSync(DATA_DIR)) return out;
  for (const dir of fs.readdirSync(DATA_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const stats = loadJson(path.join(DATA_DIR, dir.name, 'stats.json'), null);
    if (!stats || !Array.isArray(stats.sessions)) continue;
    const person = (roster.contributors || []).find((p) => p.id === dir.name || (p.legacyIds || []).includes(dir.name));
    out.push({ id: person?.id || dir.name, file: `${dir.name}/stats.json`, stats });
  }
  return out;
}

function hourOf(iso) {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(Math.floor(ms / 3_600_000) * 3_600_000).toISOString() : null;
}

export async function runMerge(options = {}) {
  const noGithub = Boolean(options.noGithub);
  const roster = loadJson(path.join(TELEMETRY_DIR, 'roster.json'), { contributors: [] });
  banner('Santa Telemetry Merger', 'Everyone\'s stats + real commit history + GitHub → Workshop Telemetry app');

  // 1. People's stats, deduplicated by session
  const peopleFiles = loadPeopleStats(roster);
  const contributorNames = new Map((roster.contributors || []).map((p) => [p.id, p.name]));
  const deduped = new Map();
  for (const { id, stats } of peopleFiles) {
    for (const s of stats.sessions) {
      const key = `${s.source}:${s.id}`;
      const candidate = { ...s, contributorId: id };
      const existing = deduped.get(key);
      if (!existing || num(candidate.totalTokens) > num(existing.totalTokens)) deduped.set(key, candidate);
    }
  }
  const sessions = [...deduped.values()].sort((a, b) => (Date.parse(a.start) || 0) - (Date.parse(b.start) || 0));

  // 2. GitHub first (pull-request commit ids), then Git history with squashes undone
  const ghData = scrapeGitHubMetadata(REPO_ROOT, roster, { enabled: !noGithub });
  const gitData = scrapeGitHistory(REPO_ROOT, roster, { prs: ghData.prs, fetch: !noGithub });

  // 3. Aggregate
  const tokenBreakdown = emptyTokenBreakdown();
  let equivalentCostUSD = 0;
  let totalAgentComputeHours = 0;
  const modelRollup = new Map();
  const workingIntervalsMs = [];
  const cadenceMap = new Map();
  const cadence = (hIso) => {
    if (!cadenceMap.has(hIso)) cadenceMap.set(hIso, { hour: hIso, tokens: 0, costUSD: 0, actions: 0, commits: 0, _agents: new Set() });
    return cadenceMap.get(hIso);
  };
  const burnBuckets = {};
  const hourly24 = Array.from({ length: 24 }, (_, hourUtc) => ({ hourUtc, total: 0, ...emptyCategoryCounts() }));
  const categoryTotals = emptyCategoryCounts();
  let totalActions = 0;
  let filesRead = 0;
  let filesEdited = 0;
  let commandsRun = 0;
  const fileModelEdits = new Map();
  const contributorMap = new Map();
  const ensureContributor = (id) => {
    if (!contributorMap.has(id)) {
      contributorMap.set(id, { id, name: contributorNames.get(id) || id, commits: 0, prsMerged: 0, linesAdded: 0, linesDeleted: 0, promptWords: 0, pastedWords: 0, githubWords: 0, humanTimestampsMs: [], tokens: 0, costUSD: 0, agentComputeHours: 0, sessions: 0, subagents: 0, actions: 0, modelTokens: {} });
    }
    return contributorMap.get(id);
  };
  for (const p of roster.contributors || []) ensureContributor(p.id);

  // Helper agents: per parent, the larger of logged child sessions and spawn calls.
  const childCount = new Map();
  for (const s of sessions) if (s.isSubagent && s.parentSessionId) childCount.set(`${s.source}:${s.parentSessionId}`, num(childCount.get(`${s.source}:${s.parentSessionId}`)) + 1);
  let subagentsSpawned = 0;
  for (const s of sessions) {
    if (s.isSubagent) continue;
    const spawns = s.spawnCalls ?? 0; // older files counted every helper-related call, so they are not trusted
    subagentsSpawned += Math.max(num(childCount.get(`${s.source}:${s.id}`)), num(spawns));
  }
  // Orphan helper sessions whose parent wasn't kept still count once.
  const topIds = new Set(sessions.filter((s) => !s.isSubagent).map((s) => `${s.source}:${s.id}`));
  for (const [k, n] of childCount) if (!topIds.has(k)) subagentsSpawned += n;

  for (const s of sessions) {
    const contrib = ensureContributor(s.contributorId);
    const counts = !s.includedInParent; // tokens/cost already inside the parent's logged total
    contrib.sessions += 1;
    if (s.isSubagent) contrib.subagents += 1;
    contrib.agentComputeHours += num(s.computeHours);
    contrib.actions += num(s.toolTotal);
    contrib.promptWords += num(s.humanWordsTyped);
    contrib.pastedWords += num(s.pastedWords);
    for (const ts of s.humanTimestamps || []) {
      const ms = Date.parse(ts);
      if (Number.isFinite(ms)) contrib.humanTimestampsMs.push(ms);
    }
    totalAgentComputeHours += num(s.computeHours);
    filesRead += num(s.filesReadCount);
    commandsRun += num(s.commandsRun);
    for (const cat of TOOL_CATEGORIES) {
      const cnt = num(s.toolCounts?.[cat]);
      categoryTotals[cat] += cnt;
      totalActions += cnt;
      if (cat === 'editing') filesEdited += cnt;
    }

    if (counts) {
      contrib.tokens += num(s.totalTokens);
      contrib.costUSD += num(s.costUSD);
      equivalentCostUSD += num(s.costUSD);
    }
    for (const [m, info] of Object.entries(s.models || {})) {
      const mTok = sumTokens(info.tokens);
      if (!modelRollup.has(m)) modelRollup.set(m, { model: m, provider: inferProvider(m), pricingBases: new Set(), tokens: emptyTokenBreakdown(), totalTokens: 0, costUSD: 0, sessionCount: 0, computeHours: 0 });
      const mr = modelRollup.get(m);
      mr.sessionCount += 1;
      const share = num(s.totalTokens) > 0 ? mTok / num(s.totalTokens) : 1 / Math.max(1, Object.keys(s.models || {}).length);
      mr.computeHours += num(s.computeHours) * share;
      if (!counts) continue;
      addTokenBreakdowns(tokenBreakdown, info.tokens);
      addTokenBreakdowns(mr.tokens, info.tokens);
      mr.pricingBases.add(info.pricingBasis || 'family-tier');
      mr.totalTokens += mTok;
      mr.costUSD += num(info.costUSD);
      contrib.modelTokens[m] = num(contrib.modelTokens[m]) + mTok;
    }

    for (const [sIso, eIso] of s.workingTurns || []) {
      const sMs = Date.parse(sIso);
      const eMs = Date.parse(eIso);
      if (!(Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs)) continue;
      workingIntervalsMs.push([sMs, eMs]);
      for (let h = Math.floor(sMs / 3_600_000) * 3_600_000; h <= eMs; h += 3_600_000) cadence(new Date(h).toISOString())._agents.add(`${s.source}:${s.id}`);
    }

    // Tokens & cost land in the hours they were actually burned.
    for (const [k, b] of Object.entries(sessionBuckets(s))) {
      const bb = burnBuckets[k] || (burnBuckets[k] = { tokens: 0, costUSD: 0 });
      bb.tokens += num(b.tokens);
      bb.costUSD += num(b.costUSD);
      const row = cadence(hourOf(k));
      row.tokens += num(b.tokens);
      row.costUSD += num(b.costUSD);
    }

    for (const [hIso, cats] of Object.entries(s.toolEventsHourly || {})) {
      const ms = Date.parse(hIso);
      if (!Number.isFinite(ms)) continue;
      const row = cadence(hIso);
      for (const cat of TOOL_CATEGORIES) {
        const cnt = num(cats[cat]);
        row.actions += cnt;
        hourly24[new Date(ms).getUTCHours()][cat] += cnt;
        hourly24[new Date(ms).getUTCHours()].total += cnt;
      }
    }

    for (const [relPath, byModel] of Object.entries(s.fileEdits || {})) {
      if (!fileModelEdits.has(relPath)) fileModelEdits.set(relPath, {});
      const target = fileModelEdits.get(relPath);
      for (const [m, cnt] of Object.entries(byModel)) target[m] = num(target[m]) + num(cnt);
    }
  }

  // Git commits → people, cadence, milestones
  const milestones = [];
  for (const cm of gitData.commits) {
    const contrib = ensureContributor(cm.contributorId);
    contrib.commits += 1;
    contrib.linesAdded += num(cm.added);
    contrib.linesDeleted += num(cm.deleted);
    const ms = Date.parse(cm.timestamp);
    if (Number.isFinite(ms)) {
      contrib.humanTimestampsMs.push(ms);
      cadence(hourOf(cm.timestamp)).commits += 1;
    }
    milestones.push({ type: 'commit', timestamp: cm.timestamp, contributorId: cm.contributorId, label: cm.shortHash, hash: cm.hash, additions: cm.added, deletions: cm.deleted, filesChanged: cm.filesChanged });
  }
  for (const pr of ghData.prs) {
    if (!pr.mergedAt) continue;
    ensureContributor(pr.contributorId).prsMerged += 1;
    milestones.push({ type: 'pr_merged', timestamp: pr.mergedAt, contributorId: pr.contributorId, label: `PR #${pr.number}`, prNumber: pr.number, additions: pr.additions, deletions: pr.deletions, filesChanged: pr.changedFiles });
  }
  for (const [cid, w] of Object.entries(ghData.wordsByContributor || {})) ensureContributor(cid).githubWords += num(w);
  for (const [cid, tsList] of Object.entries(ghData.timestampsByContributor || {})) {
    const contrib = ensureContributor(cid);
    for (const iso of tsList) {
      const ms = Date.parse(iso);
      if (Number.isFinite(ms)) contrib.humanTimestampsMs.push(ms);
    }
  }

  const contributors = [...contributorMap.values()]
    .map((p) => ({
      id: p.id,
      name: p.name,
      commits: p.commits,
      prsMerged: p.prsMerged,
      linesAdded: p.linesAdded,
      linesDeleted: p.linesDeleted,
      // Typed into the agents only. PR/issue text is often AI-drafted, so it is reported apart.
      humanWordsTyped: p.promptWords,
      promptWords: p.promptWords,
      pastedWords: p.pastedWords,
      githubWords: p.githubWords,
      humanActiveHours: num(computeUnionHours(p.humanTimestampsMs)),
      tokens: p.tokens,
      costUSD: num(p.costUSD),
      agentComputeHours: num(p.agentComputeHours),
      sessions: p.sessions,
      subagents: p.subagents,
      actions: p.actions,
      topModels: Object.entries(p.modelTokens).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([model, tokens]) => ({ model, tokens })),
    }))
    .sort((a, b) => b.tokens + b.commits * 1000 - (a.tokens + a.commits * 1000));

  const allTimeMs = [
    ...sessions.flatMap((s) => [Date.parse(s.start), Date.parse(s.end)]),
    ...gitData.commits.map((cm) => Date.parse(cm.timestamp)),
    ...ghData.prs.map((p) => Date.parse(p.createdAt)),
  ].filter(Number.isFinite);
  const sprintStart = allTimeMs.length ? new Date(Math.min(...allTimeMs)).toISOString() : null;
  const sprintEnd = allTimeMs.length ? new Date(Math.max(...allTimeMs)).toISOString() : null;
  const calendarHours = sprintStart && sprintEnd ? num((Date.parse(sprintEnd) - Date.parse(sprintStart)) / 3_600_000) : 0;
  const peak = computePeakSimultaneous(workingIntervalsMs);

  const totalTokensAll = sumTokens(tokenBreakdown);
  const modelRoster = [...modelRollup.values()]
    .filter((m) => m.totalTokens > 0 || m.computeHours > 0)
    .map((m) => ({
      model: m.model,
      provider: m.provider,
      pricingBasis: m.pricingBases.size === 1 ? [...m.pricingBases][0] : m.pricingBases.size ? 'mixed' : 'included-in-parent',
      totalTokens: m.totalTokens,
      tokenBreakdown: m.tokens,
      sharePct: totalTokensAll > 0 ? num((m.totalTokens / totalTokensAll) * 100) : 0,
      costUSD: num(m.costUSD),
      sessionCount: m.sessionCount,
      computeHours: num(m.computeHours),
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const cadenceHourly = [...cadenceMap.values()]
    .filter((b) => b.hour)
    .sort((a, b) => Date.parse(a.hour) - Date.parse(b.hour))
    .map((b) => ({ hour: b.hour, tokens: Math.round(b.tokens), costUSD: num(b.costUSD), actions: b.actions, activeAgents: b._agents.size, commits: b.commits }));

  const actionsTimelineMap = new Map();
  for (const s of sessions) {
    for (const [hIso, cats] of Object.entries(s.toolEventsHourly || {})) {
      if (!actionsTimelineMap.has(hIso)) actionsTimelineMap.set(hIso, { hour: hIso, total: 0, ...emptyCategoryCounts() });
      const b = actionsTimelineMap.get(hIso);
      for (const cat of TOOL_CATEGORIES) {
        b[cat] += num(cats[cat]);
        b.total += num(cats[cat]);
      }
    }
  }
  const actionsTimeline = [...actionsTimelineMap.values()].sort((a, b) => Date.parse(a.hour) - Date.parse(b.hour));

  const files = gitData.files.map((f) => {
    const modelEdits = fileModelEdits.get(f.path) || {};
    const top = Object.entries(modelEdits).sort((a, b) => b[1] - a[1])[0];
    return { ...f, dominantModel: top ? top[0] : 'unattributed', modelEdits };
  });
  const mostRewrittenFile = [...files].sort((a, b) => (b.churn !== a.churn ? b.churn - a.churn : b.editCount - a.editCount))[0] || null;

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
    includedInParent: Boolean(s.includedInParent),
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

  const people = (roster.contributors || []).map((p) => {
    const f = peopleFiles.find((x) => x.id === p.id);
    return {
      id: p.id,
      name: p.name,
      hasStats: Boolean(f),
      statsFile: f ? `apps/sprint-telemetry/data/${f.file}` : null,
      exportedAt: f?.stats.exportedAt || null,
      needsRerun: f ? Boolean(f.stats.needsRerun) : true,
      rerunReasons: f ? f.stats.rerunReasons || [] : ['No stats yet: run telemetry/run on your own computer.'],
    };
  });

  const highlights = computeHighlights({
    tokenBreakdown,
    totalTokens: totalTokensAll,
    costUSD: equivalentCostUSD,
    agentComputeHours: totalAgentComputeHours,
    buckets: burnBuckets,
    sessions,
    contributors,
    git: gitData,
    modelRoster,
    fileModelEdits,
    peak,
  });

  const payload = {
    meta: {
      schemaVersion: '1.1.0',
      generatedAt: new Date().toISOString(),
      sprintStart,
      sprintEnd,
      calendarHours,
      contributorCount: contributors.length,
      exportCount: peopleFiles.length,
      sourcesIncluded,
      githubIncluded: ghData.included,
      people,
      history: gitData.history,
    },
    highlights,
    scale: {
      totalTokens: totalTokensAll,
      tokenBreakdown,
      equivalentCostUSD: num(equivalentCostUSD),
      totalAgentComputeHours: num(totalAgentComputeHours),
      totalLinesAdded: gitData.totalLinesAdded,
      totalLinesDeleted: gitData.totalLinesDeleted,
      netSurvivingLines: gitData.netSurvivingLines,
      survivingLines: gitData.survivingLines,
      peakSimultaneousAgents: peak.peak,
      peakSimultaneousAt: peak.peakAt,
      cadenceHourly,
    },
    swarm: {
      computeVsCalendarRatio: calendarHours > 0 ? num(totalAgentComputeHours / calendarHours) : 0,
      modelRoster,
      sessions: swarmSessions,
      milestones,
    },
    engine: { totalActions, categoryTotals, filesRead, filesEdited, commandsRun, subagentsSpawned, actionsTimeline, hourlyDistribution24h: hourly24 },
    codebase: { evolution: gitData.evolution, files, mostRewrittenFile },
    credits: {
      contributors,
      aiModelRoster: modelRoster.map(({ model, provider, pricingBasis, totalTokens, sharePct, costUSD, computeHours }) => ({ model, provider, pricingBasis, totalTokens, sharePct, costUSD, computeHours })),
      githubSummary: ghData.summary,
      sprintTimeframe: { start: sprintStart, end: sprintEnd, calendarHours },
    },
  };

  validatePrivacyAndIntegrity(payload);
  if (!options.dryRun) {
    fs.writeFileSync(PAYLOAD_PATH, `/* Auto-generated by telemetry/merge.mjs. Do not edit by hand: run telemetry/run. */\nwindow.SANTA_TELEMETRY = ${JSON.stringify(payload, null, 2)};\n`, 'utf8');
  }

  printSummary(payload);
  if (!options.dryRun) console.log(c.green('\n  ✓ Updated apps/sprint-telemetry/telemetry-data.js. Refresh index.html to see it.'));
  return payload;
}

function printSummary(payload) {
  const { scale, engine, highlights: h, meta } = payload;
  section('Merge Summary');
  console.log(`  Tokens:    ${fmtCompact(scale.totalTokens)} · ${fmtUSD(scale.equivalentCostUSD)} equivalent API value · ${scale.totalAgentComputeHours.toFixed(1)} agent hours`);
  console.log(`  Commits:   ${fmtInt(h.linesForged.commits)} real commits (${meta.history.squashCopiesDropped} squash copies dropped${meta.history.mainOnly ? '; NO GitHub PR list, so main only: run with gh logged in for the full history' : meta.history.fetched ? '' : '; fetch failed, local refs only'})`);
  console.log(`  Lines:     ${fmtInt(h.linesForged.gross)} written · ${fmtInt(h.linesForged.surviving)} on main today · rewrite ratio ${h.linesForged.rewriteRatio.toFixed(2)}×`);
  console.log(`  Engine:    ${fmtInt(engine.totalActions)} tool actions · ${fmtInt(engine.subagentsSpawned)} helper agents · peak ${scale.peakSimultaneousAgents} at once`);
  console.log(`  Wow:       ${h.harryPotter.seriesRead.toFixed(0)}× Harry Potter read · ${h.readingYears.value.toFixed(1)} reading-years · peak hour ${fmtCompact(h.peak60MinBurn.tokens)} tokens` +
    (h.longestAutonomousRun ? ` · longest hands-off run ${h.longestAutonomousRun.minutes.toFixed(0)} min` : ''));
  console.log('');
  renderTable(
    [
      { key: 'name', label: 'Person' },
      { key: 'commits', label: 'Commits', align: 'right' },
      { key: 'prs', label: 'PRs', align: 'right' },
      { key: 'words', label: 'Typed', align: 'right' },
      { key: 'tokens', label: 'Tokens', align: 'right' },
      { key: 'cost', label: 'API $', align: 'right' },
      { key: 'agentH', label: 'Agent h', align: 'right' },
      { key: 'humanH', label: 'Human h', align: 'right' },
      { key: 'status', label: 'Stats file' },
    ],
    payload.credits.contributors.map((p) => {
      const person = meta.people.find((x) => x.id === p.id);
      return {
        name: p.name,
        commits: fmtInt(p.commits),
        prs: fmtInt(p.prsMerged),
        words: fmtInt(p.humanWordsTyped),
        tokens: fmtCompact(p.tokens),
        cost: fmtUSD(p.costUSD),
        agentH: p.agentComputeHours.toFixed(1),
        humanH: p.humanActiveHours.toFixed(1),
        status: !person ? 'not on roster' : !person.hasStats ? 'MISSING: run telemetry/run' : person.needsRerun ? 'old: please re-run' : 'ok',
      };
    })
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  runMerge({ noGithub: argv.includes('--no-github'), dryRun: argv.includes('--dry-run') }).catch((err) => {
    console.error(c.red('Merge failed:'), err);
    process.exit(1);
  });
}
