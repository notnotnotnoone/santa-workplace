/* Strictly read-only Google Antigravity local conversation & subagent parser. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// macOS ships python3 only; Windows usually has python.
function runPython(py, dbPath) {
  let lastErr;
  for (const bin of ['python3', 'python']) {
    try {
      return execFileSync(bin, ['-c', py, dbPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}
import {
  bucketKey,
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

// Tools that start a new Antigravity agent (messaging/management tools are not spawns).
const AG_SPAWN_TOOLS = new Set(['invoke_subagent', 'spawn_agent']);

// A USER_INPUT step wraps what the person typed in <USER_REQUEST>; everything else in
// it (local time, settings changes, open files) is added by the app.
export function typedWordsFromUserInput(content) {
  const text = String(content || '');
  const parts = [...text.matchAll(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/gi)].map((m) => m[1]);
  if (parts.length > 0) return countWords(parts.join(' '));
  if (/^\s*</.test(text)) return 0; // only app-generated blocks
  return countWords(text);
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

async function readAntigravityDbRows(dbPath) {
  // Primary: Node 22 built-in node:sqlite strictly read-only. Awaited inside the try so a
  // Node that still hides node:sqlite behind a flag falls through to Python instead of crashing.
  try {
    return await import('node:sqlite').then(({ DatabaseSync }) => {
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
    const out = runPython(py, dbPath);
    return JSON.parse(out);
  }
}

export function parseAntigravityTranscript(filePath, { sessionId, workspaceLabel, isSubagent, parentSessionId, title = null, agentName = null, pricing, repoMarkers }) {
  if (!fs.existsSync(filePath)) return null;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);

  const seenSteps = new Set();
  const events = [];
  const toolEvents = [];
  const humanTimestamps = [];
  let humanWordsTyped = 0;
  const steps = []; // planner steps, resolved after the pass (model may be missing)
  const toolCounts = emptyCategoryCounts();
  const toolEventsHourly = {};
  let filesReadCount = 0;
  let commandsRun = 0;
  let spawnCalls = 0;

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

    if (obj.type === 'USER_INPUT') {
      if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'human' });
      if (!isSubagent) {
        const words = typedWordsFromUserInput(obj.content);
        if (words > 0) {
          humanWordsTyped += words;
          if (Number.isFinite(tsMs)) humanTimestamps.push(new Date(tsMs).toISOString());
        }
      }
      continue;
    }
    if (obj.type !== 'PLANNER_RESPONSE') continue;
    if (Number.isFinite(tsMs)) events.push({ tsMs, kind: 'agent' });

    const tokens = emptyTokenBreakdown();
    tokens.input = num(obj.input_tokens); // already excludes cache hits
    tokens.cacheRead = num(obj.cache_read_tokens);
    tokens.output = num(obj.output_tokens); // already includes thinking: never add it again
    const step = { model: normalizeModel(obj.model), tokens, tsMs, tools: [] };
    steps.push(step);

    for (const tc of Array.isArray(obj.tool_calls) ? obj.tool_calls : []) {
      if (!tc || !tc.name) continue;
      const cat = categorizeTool(tc.name, tc.args);
      toolCounts[cat] += 1;
      if (cat === 'reading') filesReadCount += 1;
      if (cat === 'terminal' || cat === 'git') commandsRun += 1;
      if (AG_SPAWN_TOOLS.has(tc.name)) spawnCalls += 1;
      const editedPaths = cat === 'editing'
        ? extractFilePathsFromTool(tc.name, tc.args).map((p) => toRepoRelPath(p, repoMarkers)).filter(Boolean)
        : [];
      step.tools.push(editedPaths);
      if (Number.isFinite(tsMs)) {
        const hourIso = bucketKey(tsMs, 60);
        if (!toolEventsHourly[hourIso]) toolEventsHourly[hourIso] = emptyCategoryCounts();
        toolEventsHourly[hourIso][cat] += 1;
        toolEvents.push({ tsMs, editedPaths });
      }
    }
  }

  // Many steps carry no model tag. They still burned tokens, so they inherit the last
  // model seen in this chat (or the first one seen later, or a labelled placeholder).
  const firstTagged = steps.find((s) => s.model)?.model || null;
  let current = null;
  const models = {};
  const fileEdits = {};
  const requestBuckets = {};
  let untaggedSteps = 0;
  for (const step of steps) {
    if (step.model) current = step.model;
    else untaggedSteps += 1;
    const model = step.model || current || firstTagged || 'antigravity-unspecified';
    if (!models[model]) models[model] = { tokens: emptyTokenBreakdown() };
    for (const k of Object.keys(step.tokens)) models[model].tokens[k] += step.tokens[k];
    for (const paths of step.tools) {
      for (const rel of paths) {
        if (!fileEdits[rel]) fileEdits[rel] = {};
        fileEdits[rel][model] = num(fileEdits[rel][model]) + 1;
      }
    }
    if (Number.isFinite(step.tsMs)) {
      const k = bucketKey(step.tsMs, 5);
      const bk = requestBuckets[k] || (requestBuckets[k] = { tokens: 0, costUSD: 0 });
      bk.tokens += sumTokens(step.tokens);
      bk.costUSD += priceTokens(model, step.tokens, pricing).costUSD;
    }
  }
  for (const [m, entry] of Object.entries(models)) Object.assign(entry, priceTokens(m, entry.tokens, pricing));

  const workingTurnsMs = buildWorkingTurns(events);
  const toolTotal = Object.values(toolCounts).reduce((a, b) => a + b, 0);
  const totalTokens = Object.values(models).reduce((a, e) => a + sumTokens(e.tokens), 0);
  if (totalTokens === 0 && toolTotal === 0 && humanWordsTyped === 0) return null;

  const session = finalizeSession({
    id: sessionId,
    source: 'antigravity',
    workspaceLabel,
    title: sanitizeLabel(title),
    subagentName: isSubagent ? sanitizeLabel(agentName || title) : null,
    subagentType: isSubagent ? sanitizeLabel(agentName) : null,
    isSubagent,
    parentSessionId: isSubagent ? parentSessionId : null,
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
    pastedWords: 0,
    humanTimestamps,
    requestBuckets,
    toolEvents,
  });
  session.untaggedSteps = untaggedSteps;
  return session;
}

// Does this chat's log mention the repo folder (e.g. files it read or edited)?
export function transcriptMentionsRepo(filePath, repoMarkers) {
  try {
    const text = fs.readFileSync(filePath, 'utf8').toLowerCase();
    return repoMarkers.some((m) => text.includes(m.toLowerCase()));
  } catch {
    return false;
  }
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

  const transcriptOf = (convId) => path.join(agDir, 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
  const rootOf = (convId, depth = 0) => {
    const pid = parentMap.get(convId);
    return pid && depth < 10 && byId.has(pid) ? rootOf(pid, depth + 1) : convId;
  };
  const contentMatch = new Map(); // root conversation id -> mentions the repo?
  const mentionsRepo = (rootId) => {
    if (!contentMatch.has(rootId)) contentMatch.set(rootId, transcriptMentionsRepo(transcriptOf(rootId), repoMarkers));
    return contentMatch.get(rootId);
  };

  const wsGroups = new Map(); // key -> { label, autoMatched, rows: [] }
  for (const row of summaries) {
    const uris = resolveWorkspaceUris(row.conversation_id);
    let label = decodeWorkspaceLabel(uris);
    let autoMatched = isMatchingRepoWorkspace(uris, repoMarkers);
    // Chats opened without a project folder have no workspace; match them by the
    // repo paths their own log mentions instead.
    if (!autoMatched && label === 'unknown' && mentionsRepo(rootOf(row.conversation_id))) {
      label = `${repoMarkers[0]} (found by file paths)`;
      autoMatched = true;
    }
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
