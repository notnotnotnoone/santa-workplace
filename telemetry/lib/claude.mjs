/* Strictly read-only Claude Code local session & subagent log parser.
 *
 * Accounting rules (verified against real logs, Dec 2026):
 * - A top-level session's last `cost-state` line is cumulative and ALREADY includes
 *   every subagent it spawned. When it exists, it is the session's token/cost truth and
 *   its subagents are kept for the timeline but marked `includedInParent` (never summed).
 * - Without a `cost-state`, the parent and each subagent are priced from their own
 *   per-request usage and all of them count.
 * - `outputTokens` already contains `thinkingTokens`; we store output WITHOUT thinking.
 * - Only words a person actually typed count as human words: not tool results, not
 *   injected reminders/notifications, not pasted text, and never anything in a
 *   subagent log (those prompts are written by the orchestrating agent).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addTokenBreakdowns,
  bucketKey,
  buildAutonomousRuns,
  buildWorkingTurns,
  categorizeTool,
  countWords,
  emptyCategoryCounts,
  emptyTokenBreakdown,
  extractFilePathsFromTool,
  finalizeSession,
  isMatchingRepoWorkspace,
  normalizeModel,
  num,
  priceTokens,
  sanitizeLabel,
  sumTokens,
  toRepoRelPath,
} from './metrics.mjs';

// Tools that start a new agent in Claude Code (messaging/waiting tools are not spawns).
const CLAUDE_SPAWN_TOOLS = new Set(['Agent', 'Task']);

function sanitizeWorkspaceSlug(dirName) {
  const wtIdx = dirName.indexOf('--claude-worktrees-');
  if (wtIdx !== -1) {
    const base = dirName.slice(0, wtIdx).split('-').slice(-2).join('-');
    const wt = dirName.slice(wtIdx + '--claude-worktrees-'.length);
    return `${base} (worktree: ${wt})`;
  }
  const parts = dirName.split('-').filter(Boolean);
  return parts.slice(-2).join('-') || dirName;
}

// Text wrapped in these tags was injected by the app or pasted, not typed.
const INJECTED_BLOCK = /<(pasted_content|system-reminder|task-notification|side-sessions-event|ci-monitor-event|command-[a-z-]+|local-command-[a-z-]+|bash-[a-z-]+)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>/gi;
const PASTED_BLOCK = /<pasted_content\b[^>]*>([\s\S]*?)<\/pasted_content\b[^>]*>/gi;
const NOT_A_PROMPT = /^\s*(?:<[a-z-]+[\s>]|\[Request interrupted|Caveat:)/i;

export function classifyUserLine(obj) {
  const content = obj?.message?.content;
  const blocks = Array.isArray(content) ? content : null;
  if (blocks && blocks.some((b) => b && b.type === 'tool_result')) return { kind: 'tool-result', typedWords: 0, pastedWords: 0 };
  if (obj.isMeta || obj.isCompactSummary || obj.isVisibleInTranscriptOnly) return { kind: 'injected', typedWords: 0, pastedWords: 0 };
  if (obj.origin && obj.origin.kind && obj.origin.kind !== 'human') return { kind: 'injected', typedWords: 0, pastedWords: 0 };

  const text = typeof content === 'string'
    ? content
    : (blocks || []).filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join(' ');
  if (!text.trim()) return { kind: 'injected', typedWords: 0, pastedWords: 0 };

  let pastedWords = 0;
  for (const m of text.matchAll(PASTED_BLOCK)) pastedWords += countWords(m[1]);
  const typed = text.replace(INJECTED_BLOCK, ' ');
  if (!typed.trim() && pastedWords === 0) return { kind: 'injected', typedWords: 0, pastedWords: 0 };
  if (NOT_A_PROMPT.test(typed) && pastedWords === 0) return { kind: 'injected', typedWords: 0, pastedWords: 0 };
  return { kind: 'prompt', typedWords: countWords(typed), pastedWords };
}

function usageToTokens(usage) {
  const t = emptyTokenBreakdown();
  t.input = num(usage.input_tokens);
  const cc = usage.cache_creation || {};
  const w5 = num(cc.ephemeral_5m_input_tokens);
  const w1 = num(cc.ephemeral_1h_input_tokens);
  if (w5 + w1 > 0) {
    t.cacheWrite = w5;
    t.cacheWrite1h = w1;
  } else {
    t.cacheWrite = num(usage.cache_creation_input_tokens);
  }
  t.cacheRead = num(usage.cache_read_input_tokens);
  t.output = num(usage.output_tokens); // per-request logs don't split thinking out
  return t;
}

function maxInto(target, src) {
  for (const k of Object.keys(src)) target[k] = Math.max(num(target[k]), num(src[k]));
}

export function parseClaudeJsonl(filePath, { workspaceLabel, isSubagent, parentSessionId, subagentMeta = null, pricing, repoMarkers }) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const baseId = path.basename(filePath, '.jsonl');
  let sessionId = baseId;
  let customTitle = null;
  let agentName = null;
  let lastCostState = null;
  let costStateAtMs = -Infinity;
  let coveredRequests = new Set();
  let lastTsMs = -Infinity;

  const reqMap = new Map(); // requestId -> { model, tokens, tsMs }
  const events = []; // { tsMs, kind: 'human' | 'agent' }
  const toolEvents = []; // { tsMs, editedPaths: string[] }
  const humanTimestamps = [];
  let humanWordsTyped = 0;
  let pastedWords = 0;

  const toolCounts = emptyCategoryCounts();
  const toolEventsHourly = {};
  const seenToolIds = new Set();
  const fileEdits = {};
  let filesReadCount = 0;
  let commandsRun = 0;
  let spawnCalls = 0;

  for (const line of raw.split(/\r?\n/)) {
    if (!line || !line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.sessionId && !isSubagent) sessionId = obj.sessionId;
    const tsMs = obj.timestamp ? Date.parse(obj.timestamp) : NaN;
    const type = obj.type;
    if (Number.isFinite(tsMs)) lastTsMs = Math.max(lastTsMs, tsMs);

    if (type === 'user') {
      const cls = classifyUserLine(obj);
      if (cls.kind === 'prompt') {
        // In a subagent log the "prompt" was written by the parent agent: it starts a
        // working turn but is not human work.
        if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'human' });
        if (!isSubagent) {
          humanWordsTyped += cls.typedWords;
          pastedWords += cls.pastedWords;
          if (cls.typedWords > 0 && Number.isFinite(tsMs)) humanTimestamps.push(new Date(tsMs).toISOString());
        }
      } else if (cls.kind === 'tool-result' && Number.isFinite(tsMs)) {
        events.push({ tsMs, kind: 'agent' });
      }
      continue;
    }

    if (type === 'assistant') {
      if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });
      const msg = obj.message || {};
      const model = normalizeModel(msg.model || obj.requestedModel);
      const reqKey = obj.requestId || msg.id || obj.uuid;
      if (model && reqKey) {
        const prev = reqMap.get(reqKey) || { model, tokens: emptyTokenBreakdown(), tsMs: null };
        prev.model = model;
        maxInto(prev.tokens, usageToTokens(msg.usage || {}));
        if (Number.isFinite(tsMs)) prev.tsMs = tsMs;
        reqMap.set(reqKey, prev);
      }

      if (Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (!block || block.type !== 'tool_use') continue;
          const toolId = block.id || `${reqKey}:${block.name}:${seenToolIds.size}`;
          if (seenToolIds.has(toolId)) continue;
          seenToolIds.add(toolId);

          const cat = categorizeTool(block.name, block.input);
          toolCounts[cat] += 1;
          if (cat === 'reading') filesReadCount += 1;
          if (cat === 'terminal' || cat === 'git') commandsRun += 1;
          if (CLAUDE_SPAWN_TOOLS.has(block.name)) spawnCalls += 1;

          const editedPaths = [];
          if (cat === 'editing') {
            for (const p of extractFilePathsFromTool(block.name, block.input)) {
              const rel = toRepoRelPath(p, repoMarkers);
              if (!rel) continue;
              editedPaths.push(rel);
              if (model) {
                if (!fileEdits[rel]) fileEdits[rel] = {};
                fileEdits[rel][model] = num(fileEdits[rel][model]) + 1;
              }
            }
          }
          if (Number.isFinite(tsMs)) {
            const hourIso = bucketKey(tsMs, 60);
            if (!toolEventsHourly[hourIso]) toolEventsHourly[hourIso] = emptyCategoryCounts();
            toolEventsHourly[hourIso][cat] += 1;
            toolEvents.push({ tsMs, editedPaths });
          }
        }
      }
      continue;
    }

    if (type === 'custom-title' && obj.customTitle) customTitle = obj.customTitle;
    else if (type === 'agent-name' && obj.agentName) agentName = obj.agentName;
    else if (type === 'cost-state') {
      // Cumulative: the last one wins. Remember which requests it already covers, so
      // spend logged after it (a session still running) can be added on top.
      lastCostState = obj;
      costStateAtMs = lastTsMs;
      coveredRequests = new Set(reqMap.keys());
    }
  }

  // Per-request rollup (always computed: it carries the real timing).
  const requestModels = {};
  const requestBuckets = {}; // 5-minute bucket -> { tokens, costUSD }
  for (const r of reqMap.values()) {
    if (!requestModels[r.model]) requestModels[r.model] = emptyTokenBreakdown();
    addTokenBreakdowns(requestModels[r.model], r.tokens);
    if (Number.isFinite(r.tsMs)) {
      const k = bucketKey(r.tsMs, 5);
      const b = requestBuckets[k] || (requestBuckets[k] = { tokens: 0, costUSD: 0 });
      b.tokens += sumTokens(r.tokens);
      b.costUSD += priceTokens(r.model, r.tokens, pricing).costUSD;
    }
  }

  const models = {};
  const logged = !isSubagent && lastCostState && !lastCostState.hasUnknownModelCost && lastCostState.modelUsage;
  if (logged) {
    for (const [rawM, mu] of Object.entries(lastCostState.modelUsage)) {
      const m = normalizeModel(rawM);
      if (!m || !mu) continue;
      const t = emptyTokenBreakdown();
      t.input = num(mu.inputTokens);
      const w5 = num(mu.cacheCreationEphemeral5mInputTokens);
      const w1 = num(mu.cacheCreationEphemeral1hInputTokens);
      if (w5 + w1 > 0) {
        t.cacheWrite = w5;
        t.cacheWrite1h = w1;
      } else {
        t.cacheWrite = num(mu.cacheCreationInputTokens);
      }
      t.cacheRead = num(mu.cacheReadInputTokens);
      t.thinking = Math.min(num(mu.thinkingTokens), num(mu.outputTokens));
      t.output = num(mu.outputTokens) - t.thinking;
      const loggedCost = num(mu.costUSD);
      models[m] = loggedCost > 0
        ? { tokens: t, costUSD: loggedCost, pricingBasis: 'logged' }
        : { tokens: t, ...priceTokens(m, t, pricing) };
    }
    for (const [key, r] of reqMap) {
      if (!coveredRequests.has(key)) addRequestSpend(models, r, pricing);
    }
  } else {
    for (const [m, t] of Object.entries(requestModels)) {
      models[m] = { tokens: t, ...priceTokens(m, t, pricing) };
    }
  }

  const workingTurnsMs = buildWorkingTurns(events);
  const toolTotal = Object.values(toolCounts).reduce((a, b) => a + b, 0);
  const totalTokens = Object.values(models).reduce((a, e) => a + sumTokens(e.tokens), 0);
  if (totalTokens === 0 && toolTotal === 0 && humanWordsTyped === 0) return null;

  const title = sanitizeLabel(isSubagent ? subagentMeta?.description || customTitle || agentName : customTitle || agentName);

  const session = finalizeSession({
    id: isSubagent ? `${parentSessionId}:sub:${baseId}` : sessionId,
    source: 'claude',
    workspaceLabel,
    title,
    subagentName: isSubagent ? sanitizeLabel(subagentMeta?.description || agentName || customTitle) : null,
    subagentType: isSubagent ? sanitizeLabel(subagentMeta?.agentType) : null,
    isSubagent,
    parentSessionId: isSubagent ? parentSessionId : null,
    costIncludesSubagents: Boolean(logged),
    includedInParent: false,
    events,
    workingTurnsMs,
    models,
    toolCounts,
    toolEventsHourly,
    fileEdits,
    filesReadCount,
    commandsRun,
    spawnCalls,
    humanWordsTyped,
    pastedWords,
    humanTimestamps,
    requestBuckets,
    toolEvents,
  });
  Object.defineProperty(session, '_requests', { value: [...reqMap.values()], enumerable: false });
  Object.defineProperty(session, '_costStateAtMs', { value: logged ? costStateAtMs : null, enumerable: false });
  return session;
}

/** Add one request's tokens and list-price cost to a session's per-model totals. */
function addRequestSpend(models, r, pricing) {
  const entry = models[r.model] || (models[r.model] = { tokens: emptyTokenBreakdown(), costUSD: 0, pricingBasis: 'exact' });
  addTokenBreakdowns(entry.tokens, r.tokens);
  entry.costUSD = num(entry.costUSD) + priceTokens(r.model, r.tokens, pricing).costUSD;
}

/**
 * Finish a parent + its subagents: decide what counts, then build the parent's
 * time buckets and autonomous runs from everyone's real timing.
 */
export function linkClaudeFamily(parent, children, pricing) {
  if (parent.costIncludesSubagents) {
    // Helper requests made after the parent's last cost-state aren't in it yet.
    let added = false;
    for (const ch of children) {
      ch.includedInParent = true;
      for (const r of ch._requests || []) {
        if (Number.isFinite(r.tsMs) && r.tsMs > parent._costStateAtMs) {
          addRequestSpend(parent.models, r, pricing);
          added = true;
        }
      }
    }
    if (added) {
      parent.totalTokens = Object.values(parent.models).reduce((a, e) => a + sumTokens(e.tokens), 0);
      parent.costUSD = Object.values(parent.models).reduce((a, e) => a + num(e.costUSD), 0);
    }
    // Real timing from parent + subagent requests, scaled to the logged totals.
    const merged = {};
    for (const s of [parent, ...children]) {
      for (const [k, b] of Object.entries(s._requestBuckets || {})) {
        const t = merged[k] || (merged[k] = { tokens: 0, costUSD: 0 });
        t.tokens += b.tokens;
        t.costUSD += b.costUSD;
      }
    }
    const rawTok = Object.values(merged).reduce((a, b) => a + b.tokens, 0);
    const rawCost = Object.values(merged).reduce((a, b) => a + b.costUSD, 0);
    const kTok = rawTok > 0 ? parent.totalTokens / rawTok : 0;
    const kCost = rawCost > 0 ? parent.costUSD / rawCost : 0;
    parent.tokenBuckets = {};
    for (const [k, b] of Object.entries(merged)) {
      parent.tokenBuckets[k] = { tokens: Math.round(b.tokens * kTok), costUSD: num(b.costUSD * kCost) };
    }
    for (const ch of children) ch.tokenBuckets = {};
  }
  parent.autonomousRuns = buildAutonomousRuns(parent._events, [parent, ...children].flatMap((s) => s._toolEvents || []));
  return [parent, ...children];
}

export function discoverClaudeWorkspaces({ pricing, repoMarkers = ['santa-workplace', 'santa_workplace'], includeKeys = null }) {
  const projectsDir = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(projectsDir)) return [];

  const workspaces = [];
  for (const entry of fs.readdirSync(projectsDir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const wsPath = path.join(projectsDir, entry.name);
    const key = `claude:${entry.name}`;
    const autoMatched = isMatchingRepoWorkspace(entry.name, repoMarkers);
    const workspaceLabel = sanitizeWorkspaceSlug(entry.name);
    const topJsonls = fs.readdirSync(wsPath, { withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.jsonl'));
    if (topJsonls.length === 0) continue;

    const loadSessions = () => {
      const sessions = [];
      for (const f of topJsonls) {
        const parent = parseClaudeJsonl(path.join(wsPath, f.name), { workspaceLabel, isSubagent: false, parentSessionId: null, pricing, repoMarkers });
        const parentId = parent?.id || path.basename(f.name, '.jsonl');
        const children = [];
        const subDir = path.join(wsPath, path.basename(f.name, '.jsonl'), 'subagents');
        if (fs.existsSync(subDir)) {
          for (const sf of fs.readdirSync(subDir, { withFileTypes: true }).filter((x) => x.isFile() && x.name.endsWith('.jsonl'))) {
            const subBase = path.basename(sf.name, '.jsonl');
            let subagentMeta = null;
            try {
              subagentMeta = JSON.parse(fs.readFileSync(path.join(subDir, `${subBase}.meta.json`), 'utf8'));
            } catch {}
            const sub = parseClaudeJsonl(path.join(subDir, sf.name), { workspaceLabel, isSubagent: true, parentSessionId: parentId, subagentMeta, pricing, repoMarkers });
            if (sub) children.push(sub);
          }
        }
        if (parent) sessions.push(...linkClaudeFamily(parent, children, pricing));
        else sessions.push(...children);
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
