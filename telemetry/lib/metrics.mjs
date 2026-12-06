/* Pure, NaN-safe metrics, pricing, tool categorization, path sanitization, and interval math. */
import path from 'node:path';

export const TOOL_CATEGORIES = [
  'reading',
  'editing',
  'terminal',
  'browser',
  'git',
  'subagent',
  'other',
];

export function num(v, fallback = 0) {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/*
 * Token breakdown convention (every source parser follows it):
 *   input        uncached input
 *   cacheWrite   5-minute cache writes (or unsplit cache writes)
 *   cacheWrite1h 1-hour cache writes
 *   cacheRead    cache hits
 *   output       visible output, WITHOUT thinking
 *   thinking     thinking / reasoning output
 * The six classes never overlap, so sumTokens never double counts.
 */
export const TOKEN_CLASSES = ['input', 'cacheWrite', 'cacheWrite1h', 'cacheRead', 'output', 'thinking'];

export function emptyTokenBreakdown() {
  return { input: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, thinking: 0 };
}

export function sumTokens(tb) {
  if (!tb) return 0;
  return TOKEN_CLASSES.reduce((acc, k) => acc + num(tb[k]), 0);
}

export function addTokenBreakdowns(target, src) {
  if (!src) return target;
  for (const k of TOKEN_CLASSES) target[k] = num(target[k]) + num(src[k]);
  return target;
}

export function scaleTokenBreakdown(tb, factor) {
  const out = emptyTokenBreakdown();
  for (const k of TOKEN_CLASSES) out[k] = num(tb?.[k]) * num(factor);
  return out;
}

// Effort/tier suffixes some tools append to a model id (e.g. Antigravity's
// "claude-sonnet-5-5-medium"). Claude ids are priced per model, not per effort,
// so the suffix is dropped for them. Gemini ids keep theirs (it names the tier).
const EFFORT_SUFFIX = /-(?:tiered-)?(?:minimal|low|medium|high|xhigh|max)$/i;

export function normalizeModel(modelName) {
  if (!modelName || typeof modelName !== 'string') return null;
  let trimmed = modelName.trim();
  if (!trimmed || trimmed === '<synthetic>' || trimmed === 'unknown') return null;
  if (/^claude-/i.test(trimmed)) trimmed = trimmed.replace(EFFORT_SUFFIX, '');
  return trimmed;
}

export function inferProvider(modelName) {
  if (!modelName) return 'unknown';
  const lower = modelName.toLowerCase();
  if (lower.includes('claude') || lower.includes('opus') || lower.includes('sonnet') || lower.includes('haiku')) {
    return 'anthropic';
  }
  if (lower.includes('gemini')) return 'google';
  if (lower.includes('gpt') || lower.includes('codex') || lower.includes('o1') || lower.includes('o3') || lower.includes('o4')) {
    return 'openai';
  }
  return 'unknown';
}

export function resolveRate(modelName, pricing) {
  if (!modelName) return { rate: pricing.fallback, basis: 'family-tier' };
  const exact = pricing.exact?.[modelName];
  if (exact) return { rate: exact, basis: 'exact' };

  const lower = modelName.toLowerCase();
  for (const tier of pricing.familyTiers || []) {
    if (lower.startsWith(tier.prefix.toLowerCase())) {
      return { rate: tier, basis: 'family-tier' };
    }
  }
  return { rate: pricing.fallback, basis: 'family-tier' };
}

export function priceTokens(modelName, tokens, pricing) {
  const { rate, basis } = resolveRate(modelName, pricing);
  const rate1h = rate.cacheWrite1h ?? rate.cacheWrite;
  const cost =
    (num(tokens.input) * num(rate.input) +
      num(tokens.cacheWrite) * num(rate.cacheWrite) +
      num(tokens.cacheWrite1h) * num(rate1h) +
      num(tokens.cacheRead) * num(rate.cacheRead) +
      num(tokens.output) * num(rate.output) +
      num(tokens.thinking) * num(rate.thinking)) /
    1_000_000;
  return { costUSD: num(cost), pricingBasis: basis };
}

export function categorizeTool(toolName, args = null) {
  const name = String(toolName || '').toLowerCase();
  if (!name) return 'other';

  // Detect git commands inside shell invocations
  if (
    name === 'bash' ||
    name === 'run_command' ||
    name === 'execute_command' ||
    name === 'shell' ||
    name === 'shell_command' ||
    name === 'exec_command' ||
    name === 'local_shell_call' ||
    name === 'write_stdin'
  ) {
    const cmd = extractCommandString(args).trim();
    if (/^(git|gh)\b/i.test(cmd) || /&&\s*(git|gh)\b/i.test(cmd)) {
      return 'git';
    }
    return 'terminal';
  }

  if (
    name === 'read' ||
    name === 'read_file' ||
    name === 'view_file' ||
    name === 'view_file_outline' ||
    name === 'view_code_item' ||
    name === 'glob' ||
    name === 'grep' ||
    name === 'grep_search' ||
    name === 'find_by_name' ||
    name === 'list_dir' ||
    name === 'ls' ||
    name === 'notebookread' ||
    name === 'list_resources' ||
    name === 'read_resource'
  ) {
    return 'reading';
  }

  if (
    name === 'edit' ||
    name === 'multiedit' ||
    name === 'write' ||
    name === 'notebookedit' ||
    name === 'edit_file' ||
    name === 'write_file' ||
    name === 'replace_file_content' ||
    name === 'multi_replace_file_content' ||
    name === 'write_to_file' ||
    name === 'apply_patch'
  ) {
    return 'editing';
  }

  if (
    name === 'agent' ||
    name === 'task' ||
    name === 'invoke_subagent' ||
    name === 'define_subagent' ||
    name === 'manage_subagents' ||
    name === 'send_message' ||
    name === 'swarm' ||
    name === 'spawn_agent' ||
    name === 'wait_agent' ||
    name === 'send_input' ||
    name === 'close_agent'
  ) {
    return 'subagent';
  }

  if (
    name.includes('browser') ||
    name.includes('playwright') ||
    name === 'websearch' ||
    name === 'webfetch' ||
    name === 'search_web' ||
    name === 'web_search' ||
    name === 'web_search_call' ||
    name === 'read_url_content'
  ) {
    return 'browser';
  }

  if (name.includes('git')) return 'git';
  return 'other';
}

export function extractCommandString(args) {
  if (!args) return '';
  if (typeof args === 'string') {
    try {
      const parsed = JSON.parse(args);
      return extractCommandString(parsed);
    } catch {
      return args;
    }
  }
  if (typeof args === 'object') {
    return String(args.CommandLine || args.command || args.cmd || '');
  }
  return '';
}

export function extractFilePathsFromTool(toolName, args) {
  if (!args) return [];
  if (String(toolName || '').toLowerCase() === 'apply_patch') {
    const patchText = typeof args === 'string' ? args : String(args.input || args.patch || '');
    const out = [];
    for (const m of patchText.matchAll(/^\*\*\*\s+(?:Update|Add|Delete)\s+File:\s*(.+)$/gm)) {
      if (m[1]) out.push(m[1].trim());
    }
    if (out.length > 0) return out;
  }

  let obj = args;
  if (typeof args === 'string') {
    try {
      obj = JSON.parse(args);
    } catch {
      return [];
    }
  }
  if (!obj || typeof obj !== 'object') return [];

  const candidates = [
    obj.file_path,
    obj.path,
    obj.Path,
    obj.TargetFile,
    obj.AbsolutePath,
    obj.notebook_path,
  ].filter((x) => typeof x === 'string' && x.length > 0);

  // Antigravity logs each argument value JSON-encoded ("\"/path/file\"").
  return candidates.map((x) => {
    if (x.length > 1 && x.startsWith('"') && x.endsWith('"')) {
      try {
        return String(JSON.parse(x));
      } catch {}
    }
    return x;
  });
}

/**
 * Converts a local absolute or relative path into a repo-relative POSIX path.
 * Returns null if the path is outside the repo (prevents leaking home-dir paths).
 */
export function toRepoRelPath(rawPath, repoMarkers = ['santa-workplace', 'santa_workplace']) {
  if (!rawPath || typeof rawPath !== 'string') return null;
  let cleanedRaw = rawPath.trim().replace(/^\\\\\?\\/, '');
  let norm = cleanedRaw.replaceAll('\\', '/').trim();
  if (!norm) return null;

  // Strip file:// URI prefix if present
  if (norm.startsWith('file:///')) {
    norm = decodeURIComponent(norm.slice(8));
  }

  // Handle Antigravity / Claude worktree paths like:
  // .../worktrees/santa_workplace/<worktree-name>/core/manifest.js
  // .../.claude/worktrees/<worktree-name>/core/manifest.js
  const wtMatch = norm.match(/\/worktrees\/(?:santa[-_]workplace\/)?[^/]+\/(.+)$/i);
  if (wtMatch) {
    return cleanRel(wtMatch[1]);
  }

  // Match repo folder marker
  const lower = norm.toLowerCase();
  for (const marker of repoMarkers) {
    const token = `/${marker.toLowerCase()}/`;
    const idx = lower.lastIndexOf(token);
    if (idx !== -1) {
      return cleanRel(norm.slice(idx + token.length));
    }
  }

  // Already relative? (no drive letter and no leading /)
  if (!/^[a-zA-Z]:/.test(norm) && !norm.startsWith('/')) {
    return cleanRel(norm);
  }

  return null;
}

function cleanRel(p) {
  const cleaned = p.replace(/^\.\/+/, '').replace(/\/+/g, '/').replace(/\/$/, '');
  if (!cleaned || cleaned.startsWith('..') || cleaned.includes('/../')) return null;
  return cleaned;
}

export function countWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Builds active working-turn intervals [startMs, endMs] from chronological events:
 *   events: [{ tsMs: number, kind: 'human' | 'agent' }]
 * A working turn starts at a human wakeup (or an isolated agent event) and extends
 * through consecutive agent steps until the next human input or a sleep gap > maxStepGapMs.
 */
export function buildWorkingTurns(events, maxStepGapMs = 10 * 60 * 1000, minTurnMs = 15 * 1000) {
  const sorted = events
    .filter((e) => Number.isFinite(e.tsMs))
    .sort((a, b) => a.tsMs - b.tsMs);

  const turns = [];
  let turnStart = null;
  let lastAgentTs = null;
  let hasAgent = false;

  const flush = () => {
    if (turnStart !== null && hasAgent && lastAgentTs !== null) {
      const end = Math.max(lastAgentTs, turnStart + minTurnMs);
      turns.push([turnStart, end]);
    }
    turnStart = null;
    lastAgentTs = null;
    hasAgent = false;
  };

  for (const ev of sorted) {
    if (ev.kind === 'human') {
      flush();
      turnStart = ev.tsMs;
      continue;
    }

    // ev.kind === 'agent'
    if (turnStart === null) {
      turnStart = ev.tsMs;
      lastAgentTs = ev.tsMs;
      hasAgent = true;
      continue;
    }

    const prevTs = lastAgentTs ?? turnStart;
    if (ev.tsMs - prevTs > maxStepGapMs) {
      // Gap too large (e.g., laptop sleep) — close previous turn and start a new one
      flush();
      turnStart = ev.tsMs;
    }
    lastAgentTs = ev.tsMs;
    hasAgent = true;
  }

  flush();
  return turns;
}

/**
 * Sweep-line peak concurrency over [startMs, endMs] intervals.
 */
export function computePeakSimultaneous(intervals) {
  const points = [];
  for (const [s, e] of intervals) {
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    points.push({ ts: s, delta: 1 });
    points.push({ ts: e, delta: -1 });
  }
  if (points.length === 0) return { peak: 0, peakAt: null };

  // Process -1 before +1 at identical timestamps so back-to-back turns don't double-count
  points.sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.delta - b.delta));

  let cur = 0;
  let peak = 0;
  let peakTs = null;
  for (const p of points) {
    cur += p.delta;
    if (cur > peak) {
      peak = cur;
      peakTs = p.ts;
    }
  }
  return {
    peak,
    peakAt: peakTs ? new Date(peakTs).toISOString() : null,
  };
}

/**
 * Merges timestamp events into bursts with mergeGapMs and returns total union hours.
 */
export function computeUnionHours(timestampsMs, mergeGapMs = 15 * 60 * 1000, minBurstMs = 5 * 60 * 1000) {
  const valid = timestampsMs.filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  if (valid.length === 0) return 0;

  let totalMs = 0;
  let start = valid[0];
  let end = valid[0] + minBurstMs;

  for (let i = 1; i < valid.length; i++) {
    const t = valid[i];
    if (t <= end + mergeGapMs) {
      end = Math.max(end, t + minBurstMs);
    } else {
      totalMs += end - start;
      start = t;
      end = t + minBurstMs;
    }
  }
  totalMs += end - start;
  return totalMs / 3_600_000;
}

export function isMatchingRepoWorkspace(text, repoNames = ['santa-workplace', 'santa_workplace']) {
  if (!text) return false;
  const lower = String(text).toLowerCase();
  return repoNames.some((r) => lower.includes(r.toLowerCase()));
}

export function sanitizeLabel(text, maxLen = 100) {
  if (!text || typeof text !== 'string') return null;
  let cleaned = text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[A-Z]:\\Users\\[^\s"'`]+/gi, '[path]')
    .replace(/\/(?:Users|home)\/[^\s"'`]+/gi, '[path]')
    .trim();
  if (!cleaned) return null;
  if (cleaned.length > maxLen) {
    cleaned = cleaned.slice(0, maxLen - 1).trimEnd() + '…';
  }
  return cleaned;
}

export function emptyCategoryCounts() {
  const out = {};
  for (const cat of TOOL_CATEGORIES) out[cat] = 0;
  return out;
}

/** ISO start of the `minutes`-wide UTC bucket that contains tsMs. */
export function bucketKey(tsMs, minutes) {
  const w = minutes * 60_000;
  return new Date(Math.floor(tsMs / w) * w).toISOString();
}

/**
 * Hands-off runs: each real human prompt starts a run that lasts until the next one.
 * `minutes` counts only active agent time inside the run (gaps over 10 minutes, such as
 * waiting for a reply, are not counted). Returns the top 3 runs by active minutes.
 */
export function buildAutonomousRuns(events, toolEvents = [], maxGapMs = 10 * 60 * 1000) {
  const sorted = (events || []).filter((e) => Number.isFinite(e.tsMs)).sort((a, b) => a.tsMs - b.tsMs);
  const starts = sorted.filter((e) => e.kind === 'human').map((e) => e.tsMs);
  const runs = [];
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i];
    const to = i + 1 < starts.length ? starts[i + 1] : Infinity;
    let last = from;
    let activeMs = 0;
    for (const e of sorted) {
      if (e.tsMs <= from || e.tsMs >= to || e.kind !== 'agent') continue;
      const gap = e.tsMs - last;
      if (gap <= maxGapMs) activeMs += gap;
      last = e.tsMs;
    }
    if (activeMs <= 0) continue;
    const inRun = toolEvents.filter((t) => t.tsMs > from && t.tsMs < to);
    const files = new Set(inRun.flatMap((t) => t.editedPaths || []));
    runs.push({
      start: new Date(from).toISOString(),
      minutes: num(activeMs / 60_000),
      toolCalls: inRun.length,
      filesEdited: files.size,
    });
  }
  return runs.sort((a, b) => b.minutes - a.minutes).slice(0, 3);
}

/**
 * Build the exported session shape from a parser's raw results. Working data that
 * must never be written to disk (`_events`, `_toolEvents`, `_requestBuckets`) is kept
 * as non-enumerable properties, so JSON.stringify drops it automatically.
 */
export function finalizeSession(r) {
  const workingTurns = r.workingTurnsMs.map(([s, e]) => [new Date(s).toISOString(), new Date(e).toISOString()]);
  const computeMs = r.workingTurnsMs.reduce((acc, [s, e]) => acc + (e - s), 0);
  const allTs = r.events.map((e) => e.tsMs).filter(Number.isFinite);
  let totalTokens = 0;
  let costUSD = 0;
  let primaryModel = null;
  let best = -1;
  for (const [m, entry] of Object.entries(r.models)) {
    const t = sumTokens(entry.tokens);
    totalTokens += t;
    costUSD += num(entry.costUSD);
    if (t > best) {
      best = t;
      primaryModel = m;
    }
  }
  const session = {
    id: r.id,
    source: r.source,
    workspaceLabel: r.workspaceLabel,
    title: r.title ?? null,
    subagentName: r.subagentName ?? null,
    subagentType: r.subagentType ?? null,
    isSubagent: Boolean(r.isSubagent),
    parentSessionId: r.parentSessionId ?? null,
    includedInParent: Boolean(r.includedInParent),
    costIncludesSubagents: Boolean(r.costIncludesSubagents),
    start: allTs.length ? new Date(Math.min(...allTs)).toISOString() : null,
    end: allTs.length ? new Date(Math.max(...allTs)).toISOString() : null,
    workingTurns,
    computeHours: num(computeMs / 3_600_000),
    primaryModel: primaryModel || 'unknown',
    models: r.models,
    totalTokens,
    costUSD: num(costUSD),
    tokenBuckets: r.requestBuckets || {},
    toolCounts: r.toolCounts,
    toolTotal: Object.values(r.toolCounts).reduce((a, b) => a + b, 0),
    toolEventsHourly: r.toolEventsHourly,
    fileEdits: r.fileEdits,
    filesReadCount: r.filesReadCount,
    commandsRun: r.commandsRun,
    spawnCalls: r.isSubagent ? 0 : num(r.spawnCalls),
    subagentsSpawned: r.isSubagent ? 0 : num(r.spawnCalls),
    autonomousRuns: r.isSubagent ? [] : buildAutonomousRuns(r.events, r.toolEvents),
    humanWordsTyped: r.isSubagent ? 0 : num(r.humanWordsTyped),
    pastedWords: r.isSubagent ? 0 : num(r.pastedWords),
    humanTimestamps: r.isSubagent ? [] : r.humanTimestamps || [],
  };
  Object.defineProperty(session, '_events', { value: r.events, enumerable: false });
  Object.defineProperty(session, '_toolEvents', { value: r.toolEvents || [], enumerable: false });
  Object.defineProperty(session, '_requestBuckets', { value: r.requestBuckets || {}, enumerable: false });
  return session;
}
