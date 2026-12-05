/* Strictly read-only OpenAI Codex local session & subagent log parser. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  TOOL_CATEGORIES,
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

function emptyCategoryCounts() {
  const out = {};
  for (const cat of TOOL_CATEGORIES) out[cat] = 0;
  return out;
}

function cleanCwd(rawCwd) {
  if (!rawCwd || typeof rawCwd !== 'string') return '';
  return rawCwd.trim().replace(/^\\\\\?\\/, '').replaceAll('\\', '/').replace(/\/$/, '');
}

function sanitizeWorkspaceLabel(cwd) {
  const norm = cleanCwd(cwd);
  if (!norm) return 'unknown';
  const wtMatch = norm.match(/\/worktrees\/([^/]+\/[^/]+)$/i);
  if (wtMatch) return `worktree:${wtMatch[1]}`;
  const parts = norm.split('/').filter(Boolean);
  return parts.slice(-2).join('/') || norm;
}

function walkJsonls(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile() && e.name.endsWith('.jsonl')) out.push(full);
    }
  }
  return out;
}

function findLatestStateDb(codexDir) {
  if (!fs.existsSync(codexDir)) return null;
  const candidates = fs
    .readdirSync(codexDir, { withFileTypes: true })
    .filter((e) => e.isFile() && /^state_\d+\.sqlite$/i.test(e.name))
    .map((e) => ({
      name: e.name,
      ver: Number(e.name.match(/\d+/)?.[0] || 0),
      full: path.join(codexDir, e.name),
    }))
    .sort((a, b) => b.ver - a.ver);
  return candidates[0]?.full || null;
}

async function readCodexThreadsDb(dbPath) {
  const sql = `SELECT id, rollout_path, created_at, updated_at, source, model_provider, cwd, tokens_used, git_origin_url, model, attached_thread_parent_id, title, name, agent_nickname, agent_role FROM threads`;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      return db.prepare(sql).all();
    } finally {
      db.close();
    }
  } catch {
    const py = `
import sqlite3, json, sys
db = sys.argv[1]
con = sqlite3.connect(f'file:{db}?mode=ro', uri=True)
con.row_factory = sqlite3.Row
rows = [dict(r) for r in con.execute("""${sql}""")]
print(json.dumps(rows))
`;
    const out = execFileSync('python', ['-c', py, dbPath], { encoding: 'utf8' });
    return JSON.parse(out || '[]');
  }
}

function readFirstSessionMeta(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(16 * 1024);
      const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
      const chunk = buf.slice(0, bytes).toString('utf8');
      for (const line of chunk.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const obj = JSON.parse(line);
        if (obj.type === 'session_meta' && obj.payload) return obj.payload;
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {}
  return null;
}

function extractTextFromContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((b) => {
      if (typeof b === 'string') return b;
      if (b && typeof b.text === 'string') return b.text;
      return '';
    })
    .filter(Boolean)
    .join(' ');
}

function parseCodexRollout(filePath, { threadMeta, workspaceLabel, pricing, repoMarkers }) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  let sessionId = threadMeta?.id || path.basename(filePath, '.jsonl');
  let isSubagent = Boolean(threadMeta?.attached_thread_parent_id);
  let parentSessionId = threadMeta?.attached_thread_parent_id || null;
  let currentModel = normalizeModel(threadMeta?.model) || 'gpt-5-codex';

  const events = [];
  const humanTimestamps = [];
  let itemUserWords = 0;
  let msgUserWords = 0;
  let sawItemUserMsg = false;

  // Track cumulative token_count snapshots (take max observed per field)
  let bestUsage = null;
  const seenToolIds = new Set();
  const toolCounts = emptyCategoryCounts();
  const toolEventsHourly = {};
  const fileEdits = {};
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

    const tsMs = obj.timestamp ? Date.parse(obj.timestamp) : NaN;
    const type = obj.type;
    const p = obj.payload || {};

    if (type === 'session_meta') {
      if (p.id) sessionId = p.id;
      if (p.source && typeof p.source === 'object' && p.source.subagent) {
        isSubagent = true;
        parentSessionId = p.source.subagent.parent_thread_id || parentSessionId;
      }
      if (p.forked_from_id && !parentSessionId) {
        parentSessionId = p.forked_from_id;
      }
      continue;
    }

    if (type === 'turn_context') {
      const m = normalizeModel(p.model);
      if (m) currentModel = m;
      continue;
    }

    if (type === 'event_msg') {
      const pt = p.type;
      if (pt === 'token_count') {
        const tu = p.info?.total_token_usage;
        if (tu && typeof tu === 'object') {
          if (!bestUsage) {
            bestUsage = {
              input: num(tu.input_tokens),
              cacheWrite: num(tu.cache_write_input_tokens),
              cacheRead: num(tu.cached_input_tokens),
              output: num(tu.output_tokens),
              thinking: num(tu.reasoning_output_tokens),
              total: num(tu.total_tokens),
            };
          } else {
            bestUsage.input = Math.max(bestUsage.input, num(tu.input_tokens));
            bestUsage.cacheWrite = Math.max(bestUsage.cacheWrite, num(tu.cache_write_input_tokens));
            bestUsage.cacheRead = Math.max(bestUsage.cacheRead, num(tu.cached_input_tokens));
            bestUsage.output = Math.max(bestUsage.output, num(tu.output_tokens));
            bestUsage.thinking = Math.max(bestUsage.thinking, num(tu.reasoning_output_tokens));
            bestUsage.total = Math.max(bestUsage.total, num(tu.total_tokens));
          }
        }
        continue;
      }

      if (pt === 'task_started' || pt === 'task_complete') {
        const startedMs = p.started_at ? Date.parse(p.started_at) : NaN;
        if (Number.isFinite(startedMs)) events.push({ tsMs: startedMs, kind: 'agent' });
        if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });
        continue;
      }

      if (pt === 'item_completed') {
        const item = p.item || {};
        const itemTs = Number.isFinite(p.completed_at_ms) ? p.completed_at_ms : tsMs;
        if (item.type === 'UserMessage') {
          sawItemUserMsg = true;
          const words = countWords(extractTextFromContent(item.content));
          if (words > 0) {
            itemUserWords += words;
            if (Number.isFinite(itemTs)) humanTimestamps.push(new Date(itemTs).toISOString());
          }
          if (Number.isFinite(itemTs)) events.push({ tsMs: itemTs, kind: 'human' });
        } else if (item.type === 'AgentMessage') {
          if (Number.isFinite(itemTs)) events.push({ tsMs: itemTs, kind: 'agent' });
        }
        continue;
      }
      continue;
    }

    if (type === 'response_item') {
      const pt = p.type;
      if (pt === 'message') {
        if (p.role === 'user') {
          const words = countWords(extractTextFromContent(p.content));
          if (words > 0) {
            msgUserWords += words;
            if (!sawItemUserMsg && Number.isFinite(tsMs)) {
              humanTimestamps.push(new Date(tsMs).toISOString());
            }
          }
          if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'human' });
        } else if (p.role === 'assistant') {
          if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });
        }
        continue;
      }

      if (pt === 'function_call' || pt === 'custom_tool_call' || pt === 'local_shell_call' || pt === 'web_search_call') {
        if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });
        const callId = p.call_id || p.id || `${pt}:${seenToolIds.size}`;
        if (seenToolIds.has(callId)) continue;
        seenToolIds.add(callId);

        const toolName = p.name || pt;
        const toolArgs = p.arguments ?? p.input ?? p.action ?? null;
        const cat = categorizeTool(toolName, toolArgs);
        toolCounts[cat] = num(toolCounts[cat]) + 1;

        if (cat === 'reading') filesReadCount += 1;
        if (cat === 'terminal' || cat === 'git') commandsRun += 1;
        if (cat === 'subagent') subagentsSpawned += 1;

        if (Number.isFinite(tsMs)) {
          const hourIso = new Date(Math.floor(tsMs / 3_600_000) * 3_600_000).toISOString();
          if (!toolEventsHourly[hourIso]) toolEventsHourly[hourIso] = emptyCategoryCounts();
          toolEventsHourly[hourIso][cat] += 1;
        }

        if (cat === 'editing') {
          const paths = extractFilePathsFromTool(toolName, toolArgs);
          for (const fp of paths) {
            const rel = toRepoRelPath(fp, repoMarkers);
            if (!rel) continue;
            if (!fileEdits[rel]) fileEdits[rel] = {};
            fileEdits[rel][currentModel] = num(fileEdits[rel][currentModel]) + 1;
          }
        }
      }
    }
  }

  const tokens = emptyTokenBreakdown();
  if (bestUsage) {
    const compSum = bestUsage.input + bestUsage.cacheWrite + bestUsage.cacheRead + bestUsage.output + bestUsage.thinking;
    if (compSum > 0) {
      tokens.input = bestUsage.input;
      tokens.cacheWrite = bestUsage.cacheWrite;
      tokens.cacheRead = bestUsage.cacheRead;
      tokens.output = bestUsage.output;
      tokens.thinking = bestUsage.thinking;
    } else if (bestUsage.total > 0) {
      // Codex Desktop sometimes logs only total_tokens with 0 component fields
      tokens.input = bestUsage.total;
    }
  } else if (num(threadMeta?.tokens_used) > 0) {
    tokens.input = num(threadMeta.tokens_used);
  }

  const models = {};
  const totalTokens = sumTokens(tokens);
  let totalCostUSD = 0;
  if (totalTokens > 0 || Object.values(toolCounts).some((v) => v > 0)) {
    const priced = priceTokens(currentModel, tokens, pricing);
    models[currentModel] = {
      tokens,
      costUSD: priced.costUSD,
      pricingBasis: priced.pricingBasis,
    };
    totalCostUSD = priced.costUSD;
  }

  const workingTurnsMs = buildWorkingTurns(events);
  const workingTurns = workingTurnsMs.map(([s, e]) => [new Date(s).toISOString(), new Date(e).toISOString()]);
  const computeMs = workingTurnsMs.reduce((acc, [s, e]) => acc + (e - s), 0);

  const allTs = events.map((e) => e.tsMs).filter(Number.isFinite);
  const startIso = allTs.length
    ? new Date(Math.min(...allTs)).toISOString()
    : threadMeta?.created_at
      ? new Date(num(threadMeta.created_at) * 1000).toISOString()
      : null;
  const endIso = allTs.length
    ? new Date(Math.max(...allTs)).toISOString()
    : threadMeta?.updated_at
      ? new Date(num(threadMeta.updated_at) * 1000).toISOString()
      : null;

  const humanWordsTyped = sawItemUserMsg ? itemUserWords : msgUserWords;
  const toolTotal = Object.values(toolCounts).reduce((a, b) => a + b, 0);

  if (totalTokens === 0 && toolTotal === 0 && humanWordsTyped === 0 && workingTurns.length === 0) {
    return null;
  }

  return {
    id: sessionId,
    source: 'codex',
    workspaceLabel,
    title: sanitizeLabel(threadMeta?.name || threadMeta?.title),
    subagentName: isSubagent
      ? sanitizeLabel(threadMeta?.agent_nickname || threadMeta?.name || threadMeta?.title)
      : null,
    subagentType: isSubagent ? sanitizeLabel(threadMeta?.agent_role) : null,
    isSubagent,
    parentSessionId,
    start: startIso,
    end: endIso,
    workingTurns,
    computeHours: num(computeMs / 3_600_000),
    primaryModel: currentModel,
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

export async function discoverCodexWorkspaces({
  pricing,
  repoMarkers = ['santa-workplace', 'santa_workplace'],
  includeKeys = null,
}) {
  const codexDir = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  if (!fs.existsSync(codexDir)) return [];

  const threadById = new Map();
  const rolloutSet = new Set();

  const stateDb = findLatestStateDb(codexDir);
  if (stateDb) {
    try {
      const rows = await readCodexThreadsDb(stateDb);
      for (const r of rows) {
        if (!r.id) continue;
        threadById.set(r.id, r);
        if (r.rollout_path) rolloutSet.add(path.normalize(r.rollout_path));
      }
    } catch {}
  }

  // Also discover any JSONL files not in state DB
  const extraFiles = [
    ...walkJsonls(path.join(codexDir, 'sessions')),
    ...walkJsonls(path.join(codexDir, 'archived_sessions')),
  ];

  const entries = []; // { filePath, threadMeta, cwd, gitUrl }
  for (const r of threadById.values()) {
    entries.push({
      filePath: r.rollout_path || '',
      threadMeta: r,
      cwd: r.cwd || '',
      gitUrl: r.git_origin_url || '',
    });
  }

  for (const fp of extraFiles) {
    if (rolloutSet.has(path.normalize(fp))) continue;
    const meta = readFirstSessionMeta(fp);
    if (!meta) continue;
    if (meta.id && threadById.has(meta.id)) continue;
    entries.push({
      filePath: fp,
      threadMeta: meta,
      cwd: meta.cwd || '',
      gitUrl: meta.git?.repository_url || '',
    });
  }

  // Group by workspace
  const wsGroups = new Map();
  for (const item of entries) {
    const label = sanitizeWorkspaceLabel(item.cwd);
    const autoMatched =
      isMatchingRepoWorkspace(item.cwd, repoMarkers) ||
      isMatchingRepoWorkspace(item.gitUrl, repoMarkers);
    const key = `codex:${label}`;
    if (!wsGroups.has(key)) {
      wsGroups.set(key, { key, source: 'codex', label, autoMatched, items: [] });
    } else if (autoMatched) {
      wsGroups.get(key).autoMatched = true;
    }
    wsGroups.get(key).items.push(item);
  }

  const workspaces = [];
  for (const group of wsGroups.values()) {
    const loadSessions = () => {
      const sessions = [];
      for (const item of group.items) {
        const parsed = parseCodexRollout(item.filePath, {
          threadMeta: item.threadMeta,
          workspaceLabel: group.label,
          pricing,
          repoMarkers,
        });
        if (parsed) sessions.push(parsed);
      }
      return sessions;
    };

    const eager = group.autoMatched || (includeKeys && includeKeys.has(group.key));
    const sessions = eager ? loadSessions() : null;
    if (eager && sessions.length === 0) continue;

    const ws = {
      key: group.key,
      source: 'codex',
      label: group.label,
      autoMatched: group.autoMatched,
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
