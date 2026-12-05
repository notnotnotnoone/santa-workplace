/* Strictly read-only Google Antigravity local conversation & subagent parser. */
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

function decodeWorkspaceLabel(workspaceUrisJson) {
  if (!workspaceUrisJson) return 'unknown';
  try {
    const arr = JSON.parse(workspaceUrisJson);
    if (!Array.isArray(arr) || arr.length === 0) return 'unknown';
    const raw = decodeURIComponent(String(arr[0])).replace(/^file:\/\/\/?/i, '');
    const norm = raw.replaceAll('\\', '/').replace(/\/$/, '');
    const wtMatch = norm.match(/\/worktrees\/([^/]+\/[^/]+)$/i);
    if (wtMatch) return `worktree:${wtMatch[1]}`;
    const parts = norm.split('/').filter(Boolean);
    return parts.slice(-2).join('/') || norm;
  } catch {
    return 'unknown';
  }
}

function readAntigravityDbRows(dbPath) {
  // Primary: Node 22 built-in node:sqlite strictly read-only
  try {
    // Dynamic import avoids top-level failure on older Node if fallback is needed
    return import('node:sqlite').then(({ DatabaseSync }) => {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const summaries = db
          .prepare(
            `SELECT conversation_id, title, agent_name, workspace_uris, parent_conversation_id, nesting_depth, step_count, last_modified_time
             FROM conversation_summaries`
          )
          .all();
        const parents = db
          .prepare(`SELECT conversation_id, parent_id FROM conversation_parents`)
          .all();
        return { summaries, parents };
      } finally {
        db.close();
      }
    });
  } catch {
    // Fallback: Python 3 read-only URI
    const py = `
import sqlite3, json, sys
db = sys.argv[1]
con = sqlite3.connect(f'file:{db}?mode=ro', uri=True)
con.row_factory = sqlite3.Row
s = [dict(r) for r in con.execute('SELECT conversation_id, title, agent_name, workspace_uris, parent_conversation_id, nesting_depth, step_count, last_modified_time FROM conversation_summaries')]
p = [dict(r) for r in con.execute('SELECT conversation_id, parent_id FROM conversation_parents')]
print(json.dumps({'summaries': s, 'parents': p}))
`;
    const out = execFileSync('python', ['-c', py, dbPath], { encoding: 'utf8' });
    return Promise.resolve(JSON.parse(out));
  }
}

function parseAntigravityTranscript(filePath, { sessionId, workspaceLabel, isSubagent, parentSessionId, title = null, agentName = null, pricing, repoMarkers }) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  const seenSteps = new Set();
  const events = [];
  const humanTimestamps = [];
  let humanWordsTyped = 0;

  const models = {};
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

    const stepKey = obj.step_index !== undefined ? `${obj.step_index}:${obj.type}` : null;
    if (stepKey && seenSteps.has(stepKey)) continue;
    if (stepKey) seenSteps.add(stepKey);

    const tsMs = obj.created_at ? Date.parse(obj.created_at) : NaN;
    const type = obj.type;

    if (type === 'USER_INPUT') {
      const words = countWords(obj.content);
      if (words > 0) {
        humanWordsTyped += words;
        if (Number.isFinite(tsMs)) humanTimestamps.push(new Date(tsMs).toISOString());
      }
      if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'human' });
      continue;
    }

    if (type === 'PLANNER_RESPONSE') {
      if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });
      const model = normalizeModel(obj.model);
      if (model) {
        if (!models[model]) {
          models[model] = {
            tokens: emptyTokenBreakdown(),
            costUSD: 0,
            pricingBasis: 'family-tier',
          };
        }
        models[model].tokens.input += num(obj.input_tokens);
        models[model].tokens.cacheRead += num(obj.cache_read_tokens);
        models[model].tokens.output += num(obj.output_tokens);
        // Antigravity logs raw thinking text rather than thinking_tokens; estimate ~4 chars/token if present
        if (typeof obj.thinking === 'string' && obj.thinking.length > 0) {
          models[model].tokens.thinking += Math.ceil(obj.thinking.length / 4);
        }
      }

      if (Array.isArray(obj.tool_calls)) {
        for (const tc of obj.tool_calls) {
          if (!tc || !tc.name) continue;
          const cat = categorizeTool(tc.name, tc.args);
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
            const paths = extractFilePathsFromTool(tc.name, tc.args);
            for (const p of paths) {
              const rel = toRepoRelPath(p, repoMarkers);
              if (!rel) continue;
              if (!fileEdits[rel]) fileEdits[rel] = {};
              fileEdits[rel][model] = num(fileEdits[rel][model]) + 1;
            }
          }
        }
      }
    }
  }

  for (const [m, entry] of Object.entries(models)) {
    const priced = priceTokens(m, entry.tokens, pricing);
    entry.costUSD = priced.costUSD;
    entry.pricingBasis = priced.pricingBasis;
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
  if (totalTokens === 0 && toolTotal === 0 && humanWordsTyped === 0 && workingTurns.length === 0) {
    return null;
  }

  return {
    id: sessionId,
    source: 'antigravity',
    workspaceLabel,
    title: sanitizeLabel(title),
    subagentName: isSubagent ? sanitizeLabel(agentName || title) : null,
    subagentType: isSubagent ? sanitizeLabel(agentName) : null,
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

export async function discoverAntigravityWorkspaces({
  pricing,
  repoMarkers = ['santa-workplace', 'santa_workplace'],
  includeKeys = null,
}) {
  const agDir = process.env.AGY_DATA_DIR || path.join(os.homedir(), '.gemini', 'antigravity');
  const dbPath = path.join(agDir, 'conversation_summaries.db');
  if (!fs.existsSync(dbPath)) return [];

  const { summaries, parents } = await readAntigravityDbRows(dbPath);
  const parentMap = new Map();
  for (const p of parents) {
    if (p.conversation_id && p.parent_id) parentMap.set(p.conversation_id, p.parent_id);
  }
  for (const s of summaries) {
    if (s.conversation_id && s.parent_conversation_id) {
      parentMap.set(s.conversation_id, s.parent_conversation_id);
    }
  }

  const byId = new Map(summaries.map((s) => [s.conversation_id, s]));

  // Inherit workspace_uris from root parent if a child subagent lacks one
  const resolveWorkspaceUris = (convId, depth = 0) => {
    if (depth > 10) return '[]';
    const row = byId.get(convId);
    if (row && row.workspace_uris && row.workspace_uris !== '[]') return row.workspace_uris;
    const pid = parentMap.get(convId);
    return pid ? resolveWorkspaceUris(pid, depth + 1) : '[]';
  };

  const wsGroups = new Map(); // key -> { label, autoMatched, rows: [] }
  for (const row of summaries) {
    const uris = resolveWorkspaceUris(row.conversation_id);
    const label = decodeWorkspaceLabel(uris);
    const autoMatched = isMatchingRepoWorkspace(uris, repoMarkers);
    const key = `antigravity:${label}`;
    if (!wsGroups.has(key)) {
      wsGroups.set(key, { key, source: 'antigravity', label, autoMatched, rows: [] });
    }
    wsGroups.get(key).rows.push(row);
  }

  const workspaces = [];
  const parsedIds = new Set();

  for (const group of wsGroups.values()) {
    const loadSessions = () => {
      const sessions = [];
      for (const row of group.rows) {
        const convId = row.conversation_id;
        if (parsedIds.has(convId)) continue;
        parsedIds.add(convId);

        const logsDir = path.join(agDir, 'brain', convId, '.system_generated', 'logs');
        const mainTranscript = path.join(logsDir, 'transcript.jsonl');
        const parentId = parentMap.get(convId) || null;

        const parsed = parseAntigravityTranscript(mainTranscript, {
          sessionId: convId,
          workspaceLabel: group.label,
          isSubagent: Boolean(parentId),
          parentSessionId: parentId,
          title: row.title,
          agentName: row.agent_name,
          pricing,
          repoMarkers,
        });
        if (parsed) sessions.push(parsed);

        // Also scan sibling subagent <uuid>.jsonl logs in the same logs directory
        if (fs.existsSync(logsDir)) {
          const subFiles = fs
            .readdirSync(logsDir, { withFileTypes: true })
            .filter(
              (f) =>
                f.isFile() &&
                f.name.endsWith('.jsonl') &&
                f.name !== 'transcript.jsonl' &&
                f.name !== 'transcript_full.jsonl'
            );
          for (const sf of subFiles) {
            const subId = path.basename(sf.name, '.jsonl');
            if (parsedIds.has(subId)) continue;
            parsedIds.add(subId);
            const subRow = byId.get(subId);
            const subParsed = parseAntigravityTranscript(path.join(logsDir, sf.name), {
              sessionId: subId,
              workspaceLabel: group.label,
              isSubagent: true,
              parentSessionId: convId,
              title: subRow?.title || null,
              agentName: subRow?.agent_name || null,
              pricing,
              repoMarkers,
            });
            if (subParsed) sessions.push(subParsed);
          }
        }
      }
      return sessions;
    };

    const eager = group.autoMatched || (includeKeys && includeKeys.has(group.key));
    const sessions = eager ? loadSessions() : null;
    if (eager && sessions.length === 0) continue;

    const ws = {
      key: group.key,
      source: 'antigravity',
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
