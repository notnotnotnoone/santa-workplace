/* Strictly read-only Claude Code local session & subagent log parser. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  TOOL_CATEGORIES,
  addTokenBreakdowns,
  buildWorkingTurns,
  categorizeTool,
  countWords,
  emptyTokenBreakdown,
  extractFilePathsFromTool,
  isMatchingRepoWorkspace,
  normalizeModel,
  num,
  priceTokens,
  sanitizeLabel,
  sumTokens,
  toRepoRelPath,
} from './metrics.mjs';

function sanitizeWorkspaceSlug(dirName) {
  // Convert e.g. C--projects-products-santa-workplace--claude-worktrees-foo to a clean label
  const wtIdx = dirName.indexOf('--claude-worktrees-');
  if (wtIdx !== -1) {
    const base = dirName.slice(0, wtIdx).split('-').slice(-2).join('-');
    const wt = dirName.slice(wtIdx + '--claude-worktrees-'.length);
    return `${base} (worktree: ${wt})`;
  }
  const parts = dirName.split('-').filter(Boolean);
  return parts.slice(-2).join('-') || dirName;
}

function emptyCategoryCounts() {
  const out = {};
  for (const cat of TOOL_CATEGORIES) out[cat] = 0;
  return out;
}

function extractUserText(msg) {
  if (!msg) return '';
  const content = msg.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join(' ');
  }
  return '';
}

function parseClaudeJsonl(filePath, { workspaceLabel, isSubagent, parentSessionId, subagentMeta = null, pricing, repoMarkers }) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const baseId = path.basename(filePath, '.jsonl');
  let sessionId = baseId;
  let customTitle = null;
  let agentName = null;

  // Deduplicate assistant streaming chunks by requestId (or uuid/message.id)
  const reqMap = new Map();
  let lastCostState = null;

  const events = []; // { tsMs, kind }
  const humanTimestamps = [];
  let humanWordsTyped = 0;

  const toolCounts = emptyCategoryCounts();
  const toolEventsHourly = {}; // { [hourIso]: { ...cats } }
  const seenToolIds = new Set();
  const fileEdits = {}; // { [repoRelPath]: { [model]: count } }
  let filesReadCount = 0;
  let commandsRun = 0;
  let subagentsSpawned = 0;

  for (const line of lines) {
    if (!line || !line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (obj.sessionId && !isSubagent) {
      sessionId = obj.sessionId;
    }

    const tsMs = obj.timestamp ? Date.parse(obj.timestamp) : NaN;
    const type = obj.type;

    if (type === 'user' && !obj.isMeta) {
      const txt = extractUserText(obj.message);
      const words = countWords(txt);
      if (words > 0 && !txt.startsWith('<command-')) {
        humanWordsTyped += words;
        if (Number.isFinite(tsMs)) humanTimestamps.push(new Date(tsMs).toISOString());
      }
      if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'human' });
      continue;
    }

    if (type === 'assistant') {
      if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });
      const msg = obj.message || {};
      const model = normalizeModel(msg.model || obj.requestedModel);
      const reqKey = obj.requestId || msg.id || obj.uuid;
      const usage = msg.usage || {};

      if (model && reqKey) {
        const prev = reqMap.get(reqKey) || {
          model,
          input: 0,
          cacheWrite: 0,
          cacheRead: 0,
          output: 0,
          thinking: 0,
          tsMs: Number.isFinite(tsMs) ? tsMs : null,
        };
        prev.model = model;
        prev.input = Math.max(prev.input, num(usage.input_tokens));
        prev.cacheWrite = Math.max(prev.cacheWrite, num(usage.cache_creation_input_tokens));
        prev.cacheRead = Math.max(prev.cacheRead, num(usage.cache_read_input_tokens));
        prev.output = Math.max(prev.output, num(usage.output_tokens));
        const outDet = usage.output_tokens_details || {};
        prev.thinking = Math.max(prev.thinking, num(outDet.reasoning_tokens || outDet.thinking_tokens));
        if (Number.isFinite(tsMs)) prev.tsMs = tsMs;
        reqMap.set(reqKey, prev);
      }

      const content = msg.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (!block || block.type !== 'tool_use') continue;
          const toolId = block.id || `${reqKey}:${block.name}:${seenToolIds.size}`;
          if (seenToolIds.has(toolId)) continue;
          seenToolIds.add(toolId);

          const cat = categorizeTool(block.name, block.input);
          toolCounts[cat] = num(toolCounts[cat]) + 1;

          if (cat === 'reading') filesReadCount += 1;
          if (cat === 'terminal' || cat === 'git') commandsRun += 1;
          if (cat === 'subagent') subagentsSpawned += 1;

          if (Number.isFinite(tsMs)) {
            const hourIso = new Date(Math.floor(tsMs / 3_600_000) * 3_600_000).toISOString();
            if (!toolEventsHourly[hourIso]) toolEventsHourly[hourIso] = emptyCategoryCounts();
            toolEventsHourly[hourIso][cat] += 1;
          }

          if (cat === 'editing' && model) {
            const paths = extractFilePathsFromTool(block.name, block.input);
            for (const p of paths) {
              const rel = toRepoRelPath(p, repoMarkers);
              if (!rel) continue;
              if (!fileEdits[rel]) fileEdits[rel] = {};
              fileEdits[rel][model] = num(fileEdits[rel][model]) + 1;
            }
          }
        }
      }
      continue;
    }

    if (type === 'custom-title' && obj.customTitle) {
      customTitle = obj.customTitle;
      continue;
    }

    if (type === 'agent-name' && obj.agentName) {
      agentName = obj.agentName;
      continue;
    }

    if (type === 'cost-state') {
      lastCostState = obj;
    }
  }

  // Aggregate per-model token breakdown from deduplicated requests
  const models = {};
  for (const r of reqMap.values()) {
    if (!models[r.model]) {
      models[r.model] = {
        tokens: emptyTokenBreakdown(),
        costUSD: 0,
        pricingBasis: 'family-tier',
      };
    }
    addTokenBreakdowns(models[r.model].tokens, r);
  }

  // Prefer Claude's exact logged cost-state when present and valid
  const loggedUsage = lastCostState && !lastCostState.hasUnknownModelCost ? lastCostState.modelUsage : null;
  if (loggedUsage && typeof loggedUsage === 'object') {
    for (const [rawM, mu] of Object.entries(loggedUsage)) {
      const m = normalizeModel(rawM);
      if (!m || !mu) continue;
      if (!models[m]) {
        models[m] = {
          tokens: emptyTokenBreakdown(),
          costUSD: 0,
          pricingBasis: 'logged',
        };
      }
      // Reconcile thinkingTokens if cost-state captured them and streaming chunks didn't
      models[m].tokens.thinking = Math.max(models[m].tokens.thinking, num(mu.thinkingTokens));
      models[m].tokens.input = Math.max(models[m].tokens.input, num(mu.inputTokens));
      models[m].tokens.cacheWrite = Math.max(models[m].tokens.cacheWrite, num(mu.cacheCreationInputTokens));
      models[m].tokens.cacheRead = Math.max(models[m].tokens.cacheRead, num(mu.cacheReadInputTokens));
      models[m].tokens.output = Math.max(models[m].tokens.output, num(mu.outputTokens));
      if (num(mu.costUSD) > 0) {
        models[m].costUSD = num(mu.costUSD);
        models[m].pricingBasis = 'logged';
      }
    }
  }

  // Price any model without a logged costUSD
  for (const [m, entry] of Object.entries(models)) {
    if (entry.pricingBasis !== 'logged') {
      const priced = priceTokens(m, entry.tokens, pricing);
      entry.costUSD = priced.costUSD;
      entry.pricingBasis = priced.pricingBasis;
    }
  }

  const workingTurnsMs = buildWorkingTurns(events);
  const workingTurns = workingTurnsMs.map(([s, e]) => [new Date(s).toISOString(), new Date(e).toISOString()]);
  const computeMs = workingTurnsMs.reduce((acc, [s, e]) => acc + (e - s), 0);

  const allTs = events.map((e) => e.tsMs).filter(Number.isFinite);
  const startIso = allTs.length ? new Date(Math.min(...allTs)).toISOString() : null;
  const endIso = allTs.length ? new Date(Math.max(...allTs)).toISOString() : null;

  let totalTokens = 0;
  let totalCostUSD = 0;
  let primaryModel = null;
  let primaryModelTokens = -1;
  for (const [m, entry] of Object.entries(models)) {
    const t = sumTokens(entry.tokens);
    totalTokens += t;
    totalCostUSD += num(entry.costUSD);
    if (t > primaryModelTokens) {
      primaryModelTokens = t;
      primaryModel = m;
    }
  }

  const toolTotal = Object.values(toolCounts).reduce((a, b) => a + b, 0);

  // Skip empty/metadata-only stub files
  if (totalTokens === 0 && toolTotal === 0 && humanWordsTyped === 0 && workingTurns.length === 0) {
    return null;
  }

  const title = sanitizeLabel(
    isSubagent ? subagentMeta?.description || customTitle || agentName : customTitle || agentName
  );
  const subagentName = isSubagent
    ? sanitizeLabel(subagentMeta?.description || agentName || customTitle)
    : null;
  const subagentType = isSubagent ? sanitizeLabel(subagentMeta?.agentType) : null;

  return {
    id: isSubagent ? `${sessionId}:sub:${baseId}` : sessionId,
    source: 'claude',
    workspaceLabel,
    title,
    subagentName,
    subagentType,
    isSubagent,
    parentSessionId: isSubagent ? parentSessionId : null,
    start: startIso,
    end: endIso,
    workingTurns,
    computeHours: num(computeMs / 3_600_000),
    primaryModel: primaryModel || 'unknown',
    models,
    totalTokens,
    costUSD: num(totalCostUSD),
    toolCounts,
    toolTotal,
    toolEventsHourly,
    fileEdits,
    filesReadCount,
    commandsRun,
    subagentsSpawned: isSubagent ? 0 : subagentsSpawned,
    humanWordsTyped,
    humanTimestamps,
  };
}

export function discoverClaudeWorkspaces({
  pricing,
  repoMarkers = ['santa-workplace', 'santa_workplace'],
  includeKeys = null,
}) {
  const projectsDir = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(projectsDir)) return [];

  const entries = fs.readdirSync(projectsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  const workspaces = [];

  for (const entry of entries) {
    const wsPath = path.join(projectsDir, entry.name);
    const key = `claude:${entry.name}`;
    const autoMatched = isMatchingRepoWorkspace(entry.name, repoMarkers);
    const workspaceLabel = sanitizeWorkspaceSlug(entry.name);

    const topJsonls = fs.readdirSync(wsPath, { withFileTypes: true })
      .filter((f) => f.isFile() && f.name.endsWith('.jsonl'));
    if (topJsonls.length === 0) continue;

    const loadSessions = () => {
      const sessions = [];
      for (const f of topJsonls) {
        const full = path.join(wsPath, f.name);
        const parsed = parseClaudeJsonl(full, {
          workspaceLabel,
          isSubagent: false,
          parentSessionId: null,
          pricing,
          repoMarkers,
        });
        if (parsed) sessions.push(parsed);

        // Check <sessionId>/subagents/*.jsonl
        const subDir = path.join(wsPath, path.basename(f.name, '.jsonl'), 'subagents');
        if (fs.existsSync(subDir)) {
          const subFiles = fs.readdirSync(subDir, { withFileTypes: true })
            .filter((sf) => sf.isFile() && sf.name.endsWith('.jsonl'));
          for (const sf of subFiles) {
            const subBase = path.basename(sf.name, '.jsonl');
            let subagentMeta = null;
            const metaPath = path.join(subDir, `${subBase}.meta.json`);
            if (fs.existsSync(metaPath)) {
              try {
                subagentMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
              } catch {}
            }
            const subParsed = parseClaudeJsonl(path.join(subDir, sf.name), {
              workspaceLabel,
              isSubagent: true,
              parentSessionId: parsed?.id || path.basename(f.name, '.jsonl'),
              subagentMeta,
              pricing,
              repoMarkers,
            });
            if (subParsed) sessions.push(subParsed);
          }
        }
      }
      return sessions;
    };

    const eager = autoMatched || (includeKeys && includeKeys.has(key));
    const sessions = eager ? loadSessions() : null;
    if (eager && sessions.length === 0) continue;

    const ws = {
      key,
      source: 'claude',
      label: workspaceLabel,
      autoMatched,
      sessions,
      loadSessions() {
        if (ws.sessions === null) ws.sessions = loadSessions();
        return ws.sessions;
      },
    };
    workspaces.push(ws);
  }

  return workspaces;
}
