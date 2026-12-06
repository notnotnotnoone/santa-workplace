#!/usr/bin/env node
/*
 * telemetry/harvest.mjs — Interactive, strictly read-only CLI for harvesting
 * a teammate's local Claude Code and Google Antigravity session metrics.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import {
  banner,
  c,
  fmtCompact,
  fmtDurationMs,
  fmtInt,
  fmtShortDate,
  fmtUSD,
  renderTable,
  section,
} from './lib/ansi.mjs';
import { discoverAntigravityWorkspaces } from './lib/antigravity.mjs';
import { discoverClaudeWorkspaces } from './lib/claude.mjs';
import { discoverCodexWorkspaces } from './lib/codex.mjs';
import { detectLocalContributor } from './lib/git.mjs';
import { num } from './lib/metrics.mjs';
import { validatePrivacyAndIntegrity } from './merge.mjs';

const TELEMETRY_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TELEMETRY_DIR, '..');
const PREFS_PATH = path.join(TELEMETRY_DIR, '.local-prefs.json');
const DATA_DIR = path.join(REPO_ROOT, 'apps', 'sprint-telemetry', 'data');

function parseArgs(argv) {
  const out = {
    yes: argv.includes('--yes') || argv.includes('-y'),
    author: null,
    merge: argv.includes('--merge') ? true : argv.includes('--no-merge') ? false : null,
    noGithub: argv.includes('--no-github'),
  };
  const idx = argv.indexOf('--author');
  if (idx !== -1 && argv[idx + 1]) out.author = argv[idx + 1].trim().toLowerCase();
  return out;
}

function loadJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function summarizeWorkspace(ws) {
  const topSessions = ws.sessions.filter((s) => !s.isSubagent);
  const subSessions = ws.sessions.filter((s) => s.isSubagent);
  // Helper agents already inside their parent's logged total are not added again.
  const counted = ws.sessions.filter((s) => !s.includedInParent);
  const tokens = counted.reduce((a, s) => a + num(s.totalTokens), 0);
  const cost = counted.reduce((a, s) => a + num(s.costUSD), 0);
  const computeMs = ws.sessions.reduce((a, s) => a + num(s.computeHours) * 3_600_000, 0);
  const starts = ws.sessions.map((s) => (s.start ? Date.parse(s.start) : NaN)).filter(Number.isFinite);
  const ends = ws.sessions.map((s) => (s.end ? Date.parse(s.end) : NaN)).filter(Number.isFinite);
  return {
    topCount: topSessions.length,
    subCount: subSessions.length,
    tokens,
    cost,
    computeMs,
    firstIso: starts.length ? new Date(Math.min(...starts)).toISOString() : null,
    lastIso: ends.length ? new Date(Math.max(...ends)).toISOString() : null,
  };
}

function parseToggleIndices(input, max) {
  const indices = new Set();
  for (const part of input.split(/[\s,]+/).filter(Boolean)) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const a = Math.max(1, Number(range[1]));
      const b = Math.min(max, Number(range[2]));
      for (let i = a; i <= b; i++) indices.add(i - 1);
    } else if (/^\d+$/.test(part)) {
      const idx = Number(part);
      if (idx >= 1 && idx <= max) indices.add(idx - 1);
    }
  }
  return [...indices];
}

function printSessionDetail(session) {
  console.log('');
  console.log(c.bold(c.cyan(`── Session Detail: ${session.id} (${session.source}) ──`)));
  if (session.title) {
    console.log(`  Title:     ${c.white(session.title)}`);
  }
  if (session.isSubagent && (session.subagentName || session.subagentType)) {
    console.log(
      `  Subagent:  ${c.magenta(session.subagentName || 'unnamed')}` +
        (session.subagentType ? c.dim(` [${session.subagentType}]`) : '')
    );
  }
  console.log(
    `  Workspace: ${c.white(session.workspaceLabel)}   Type: ${session.isSubagent ? c.magenta('Subagent') : c.green('Primary')}`
  );
  console.log(
    `  Window:    ${fmtShortDate(session.start)} → ${fmtShortDate(session.end)}   Working Turns: ${session.workingTurns.length} (${fmtDurationMs(session.computeHours * 3_600_000)})`
  );
  console.log(
    `  Actions:   ${fmtInt(session.toolTotal)} tools (read=${session.filesReadCount}, cmd=${session.commandsRun}, subagents=${session.subagentsSpawned})   Human Words: ${fmtInt(session.humanWordsTyped)}`
  );

  const modelRows = Object.entries(session.models || {}).map(([m, info]) => ({
    model: m,
    input: fmtCompact(info.tokens.input),
    cacheR: fmtCompact(info.tokens.cacheRead),
    cacheW: fmtCompact(info.tokens.cacheWrite),
    output: fmtCompact(info.tokens.output),
    think: fmtCompact(info.tokens.thinking),
    cost: fmtUSD(info.costUSD),
    basis: info.pricingBasis,
  }));
  if (modelRows.length > 0) {
    console.log('');
    renderTable(
      [
        { key: 'model', label: 'Model', maxWidth: 26 },
        { key: 'input', label: 'In', align: 'right' },
        { key: 'cacheR', label: 'CacheR', align: 'right' },
        { key: 'cacheW', label: 'CacheW', align: 'right' },
        { key: 'output', label: 'Out', align: 'right' },
        { key: 'think', label: 'Think', align: 'right' },
        { key: 'cost', label: 'Est $', align: 'right' },
        { key: 'basis', label: 'Basis' },
      ],
      modelRows
    );
  }

  const editedFiles = Object.entries(session.fileEdits || {})
    .map(([fp, byModel]) => ({
      file: fp,
      edits: Object.values(byModel).reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => b.edits - a.edits)
    .slice(0, 8);
  if (editedFiles.length > 0) {
    console.log(c.dim('  Top edited repo files: ') + editedFiles.map((f) => `${f.file} (${f.edits})`).join(', '));
  }
  console.log('');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const roster = loadJson(path.join(TELEMETRY_DIR, 'roster.json'), { contributors: [] });
  const pricing = loadJson(path.join(TELEMETRY_DIR, 'pricing.json'), {});
  const prefs = loadJson(PREFS_PATH, { workspaces: {}, sessions: {} });

  banner(
    "Santa's Workplace — Retroactive Telemetry Harvester",
    'Strictly read-only · Zero raw prompts or chat contents leave your machine'
  );

  const rl = args.yes
    ? null
    : readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    // 1. Contributor identity
    const detected = detectLocalContributor(REPO_ROOT, roster);
    let contributorId = args.author || detected.id;
    let contributorName =
      (roster.contributors || []).find((p) => p.id === contributorId)?.name || detected.name || contributorId;

    section('1. Contributor Identity');
    console.log(
      `  Detected from git: ${c.bold(contributorName)} (${c.cyan(contributorId)})` +
        (detected.gitEmail ? c.dim(` <${detected.gitEmail}>`) : '')
    );

    if (rl && !args.author) {
      const knownIds = (roster.contributors || []).map((p) => p.id).join(', ');
      const ans = (await rl.question(`  Confirm contributor [${contributorId}] (or type handle: ${knownIds}): `)).trim();
      if (ans) {
        const typed = ans.toLowerCase();
        contributorId = (roster.contributors || []).find((p) => p.id === typed || (p.legacyIds || []).includes(typed) || (p.githubLogins || []).some((l) => l.toLowerCase() === typed))?.id || typed;
        contributorName =
          (roster.contributors || []).find((p) => p.id === contributorId)?.name || ans;
      }
    }

    // 2. Discover workspaces
    section('2. Discovering Local Agent Logs (Read-Only)');
    const repoFolderName = path.basename(REPO_ROOT);
    const repoMarkers = [...new Set(['santa-workplace', 'santa_workplace', repoFolderName])];

    const includeKeys = new Set(
      Object.entries(prefs.workspaces || {})
        .filter(([, v]) => Boolean(v))
        .map(([k]) => k)
    );
    const claudeWs = discoverClaudeWorkspaces({ pricing, repoMarkers, includeKeys });
    const agWs = await discoverAntigravityWorkspaces({ pricing, repoMarkers, includeKeys });
    const codexWs = await discoverCodexWorkspaces({ pricing, repoMarkers, includeKeys });
    const allWorkspaces = [...claudeWs, ...agWs, ...codexWs];

    if (allWorkspaces.length === 0) {
      console.log(c.yellow('  No Claude Code or Antigravity sessions found on this machine.'));
      return;
    }

    // Initialize workspace selection (remembered prefs + autoMatched default)
    const wsIncluded = new Map();
    for (const ws of allWorkspaces) {
      if (ws.key in (prefs.workspaces || {})) {
        wsIncluded.set(ws.key, Boolean(prefs.workspaces[ws.key]));
      } else {
        wsIncluded.set(ws.key, ws.autoMatched);
      }
    }

    const renderWorkspacesTable = (list) => {
      const rows = list.map((ws, i) => {
        const st = summarizeWorkspace(ws);
        const inc = wsIncluded.get(ws.key);
        const isNew = !(ws.key in (prefs.workspaces || {}));
        const statusStr = inc
          ? isNew
            ? c.green('[INCLUDE · AUTO]')
            : c.green('[INCLUDE]')
          : c.gray('[EXCLUDE]');
        return {
          idx: String(i + 1),
          status: statusStr,
          source:
            ws.source === 'claude'
              ? c.cyan('claude')
              : ws.source === 'codex'
                ? c.green('codex')
                : c.magenta('antigravity'),
          label: ws.label,
          sessions: `${st.topCount} (+${st.subCount} sub)`,
          span: `${fmtShortDate(st.firstIso)} → ${fmtShortDate(st.lastIso)}`,
          tokens: fmtCompact(st.tokens),
          cost: fmtUSD(st.cost),
        };
      });
      renderTable(
        [
          { key: 'idx', label: '#', align: 'right' },
          { key: 'status', label: 'Status' },
          { key: 'source', label: 'Source' },
          { key: 'label', label: 'Workspace', maxWidth: 36 },
          { key: 'sessions', label: 'Chats', align: 'right' },
          { key: 'span', label: 'Date Span' },
          { key: 'tokens', label: 'Tokens', align: 'right' },
          { key: 'cost', label: 'Est $', align: 'right' },
        ],
        rows
      );
    };

    if (rl) {
      let showAllWs = false;
      while (true) {
        console.log('');
        const visibleWs = showAllWs
          ? allWorkspaces
          : allWorkspaces.filter((w) => w.autoMatched || wsIncluded.get(w.key));
        const hiddenCount = allWorkspaces.length - visibleWs.length;

        renderWorkspacesTable(visibleWs);
        if (hiddenCount > 0) {
          console.log(c.dim(`  (${hiddenCount} unmatched workspaces hidden — type "other" to view & add custom folders)`));
        }
        console.log(
          c.dim('  Commands: [Enter] confirm  |  <nums> toggle (e.g. 1,3)  |  other  |  all  |  q abort')
        );
        const cmd = (await rl.question('  workspaces> ')).trim();
        if (!cmd) break;
        if (cmd.toLowerCase() === 'q') {
          console.log(c.yellow('  Aborted. No export written.'));
          return;
        }
        if (cmd.toLowerCase() === 'other') {
          showAllWs = !showAllWs;
          if (showAllWs) {
            const unloaded = allWorkspaces.filter((w) => w.sessions === null);
            if (unloaded.length > 0) {
              console.log(c.dim(`  Loading ${unloaded.length} other workspaces...`));
              for (const w of unloaded) w.loadSessions();
            }
          }
          continue;
        }
        if (cmd.toLowerCase() === 'all') {
          for (const w of visibleWs) {
            if (w.sessions === null) w.loadSessions();
            wsIncluded.set(w.key, true);
          }
          continue;
        }
        const toggled = parseToggleIndices(cmd, visibleWs.length);
        for (const i of toggled) {
          const w = visibleWs[i];
          if (w.sessions === null) w.loadSessions();
          wsIncluded.set(w.key, !wsIncluded.get(w.key));
        }
      }
    }

    const selectedWorkspaces = allWorkspaces.filter((w) => wsIncluded.get(w.key));
    const candidateSessions = selectedWorkspaces.flatMap((w) => w.loadSessions());

    if (candidateSessions.length === 0) {
      console.log(c.yellow('  No workspaces/sessions selected. Nothing exported.'));
      return;
    }

    // 3. Conversation-level review & confirmation
    section('3. Review & Confirm Conversations');
    const sessIncluded = new Map();
    for (const s of candidateSessions) {
      const k = `${s.source}:${s.id}`;
      if (k in (prefs.sessions || {})) {
        sessIncluded.set(k, Boolean(prefs.sessions[k]));
      } else {
        sessIncluded.set(k, true);
      }
    }

    // Sort newest first for easier review
    const sortedSessions = [...candidateSessions].sort((a, b) => {
      const ta = a.end ? Date.parse(a.end) : 0;
      const tb = b.end ? Date.parse(b.end) : 0;
      return tb - ta;
    });

    const renderSessionsTable = () => {
      const rows = sortedSessions.map((s, i) => {
        const k = `${s.source}:${s.id}`;
        const inc = sessIncluded.get(k);
        const isNew = !(k in (prefs.sessions || {}));
        const status = inc
          ? isNew
            ? c.green('[NEW · INC]')
            : c.green('[INCLUDE]')
          : c.gray('[EXCLUDE]');
        const modelsList = Object.keys(s.models || {});
        const modelLabel =
          modelsList.length > 1
            ? `${modelsList[0]} +${modelsList.length - 1}`
            : modelsList[0] || 'unknown';
        const kindTag = s.isSubagent ? c.magenta('sub') : c.white('main');
        const srcBadge =
          s.source === 'claude'
            ? c.cyan('claude')
            : s.source === 'codex'
              ? c.green('codex')
              : c.magenta('agy');
        return {
          idx: String(i + 1),
          status,
          src: `${srcBadge}/${kindTag}`,
          when: fmtShortDate(s.end || s.start),
          model: modelLabel,
          tokens: fmtCompact(s.totalTokens),
          cost: fmtUSD(s.costUSD),
          time: fmtDurationMs(s.computeHours * 3_600_000),
          tools: fmtInt(s.toolTotal),
          words: fmtInt(s.humanWordsTyped),
          ws: s.workspaceLabel,
        };
      });
      renderTable(
        [
          { key: 'idx', label: '#', align: 'right' },
          { key: 'status', label: 'Status' },
          { key: 'src', label: 'Src/Type' },
          { key: 'when', label: 'Last Active' },
          { key: 'model', label: 'Model', maxWidth: 22 },
          { key: 'tokens', label: 'Tokens', align: 'right' },
          { key: 'cost', label: 'Est $', align: 'right' },
          { key: 'time', label: 'Active', align: 'right' },
          { key: 'tools', label: 'Tools', align: 'right' },
          { key: 'words', label: 'Words', align: 'right' },
          { key: 'ws', label: 'Workspace', maxWidth: 24 },
        ],
        rows
      );
    };

    if (rl) {
      while (true) {
        console.log('');
        renderSessionsTable();
        console.log(
          c.dim('  Commands: [Enter] export  |  <nums> toggle (e.g. 1,4-6)  |  i <n> inspect  |  all  |  none  |  q abort')
        );
        const cmd = (await rl.question('  sessions> ')).trim();
        if (!cmd) break;
        const lower = cmd.toLowerCase();
        if (lower === 'q') {
          console.log(c.yellow('  Aborted. No export written.'));
          return;
        }
        if (lower === 'all') {
          for (const s of sortedSessions) sessIncluded.set(`${s.source}:${s.id}`, true);
          continue;
        }
        if (lower === 'none') {
          for (const s of sortedSessions) sessIncluded.set(`${s.source}:${s.id}`, false);
          continue;
        }
        const inspectMatch = lower.match(/^i\s+(\d+)$/);
        if (inspectMatch) {
          const n = Number(inspectMatch[1]);
          if (n >= 1 && n <= sortedSessions.length) {
            printSessionDetail(sortedSessions[n - 1]);
          } else {
            console.log(c.red(`  Invalid session number: ${n}`));
          }
          continue;
        }
        const toggled = parseToggleIndices(cmd, sortedSessions.length);
        for (const i of toggled) {
          const s = sortedSessions[i];
          const k = `${s.source}:${s.id}`;
          sessIncluded.set(k, !sessIncluded.get(k));
        }
      }
    }

    const finalSessions = sortedSessions.filter((s) => sessIncluded.get(`${s.source}:${s.id}`));
    // A helper whose parent was left out no longer has a parent total to live in:
    // count its own (per-request) spend instead of dropping it.
    const keptIds = new Set(finalSessions.map((s) => `${s.source}:${s.id}`));
    for (const s of finalSessions) {
      if (s.includedInParent && !keptIds.has(`${s.source}:${s.parentSessionId}`)) s.includedInParent = false;
    }

    // Save local preferences (gitignored)
    const nextPrefs = {
      workspaces: Object.fromEntries(wsIncluded.entries()),
      sessions: Object.fromEntries(sessIncluded.entries()),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(PREFS_PATH, JSON.stringify(nextPrefs, null, 2) + '\n', 'utf8');

    // 4. Write this person's stats file inside the app
    section('4. Privacy Audit & Save');
    const statsRel = `apps/sprint-telemetry/data/${contributorId}/stats.json`;
    const statsPath = path.join(DATA_DIR, contributorId, 'stats.json');
    const statsPayload = {
      schemaVersion: '1.1.0',
      contributorId,
      contributorName,
      exportedAt: new Date().toISOString(),
      needsRerun: false,
      rerunReasons: [],
      sessionCount: finalSessions.length,
      sessions: finalSessions,
    };
    validatePrivacyAndIntegrity(statsPayload);
    fs.mkdirSync(path.dirname(statsPath), { recursive: true });
    fs.writeFileSync(statsPath, JSON.stringify(statsPayload, null, 2) + '\n', 'utf8');

    const counted = finalSessions.filter((s) => !s.includedInParent);
    const totalTok = counted.reduce((a, s) => a + num(s.totalTokens), 0);
    const totalCost = counted.reduce((a, s) => a + num(s.costUSD), 0);
    const totalHrs = finalSessions.reduce((a, s) => a + num(s.computeHours), 0);
    console.log(c.green('  ✓ Raw prompts, chat contents, thinking traces, and home paths stripped.'));
    console.log(
      `  ✓ Wrote ${c.bold(statsRel)}: ${fmtInt(finalSessions.length)} sessions, ${fmtCompact(totalTok)} tokens, ` +
        `${fmtUSD(totalCost)}, ${totalHrs.toFixed(2)}h active compute.`
    );

    // 5. Merge everyone and update the app (default; --no-merge skips)
    if (args.merge !== false) {
      const { runMerge } = await import('./merge.mjs');
      await runMerge({ noGithub: args.noGithub });
      console.log(c.bold(`\n  Next: commit your stats so the team sees them:`));
      console.log(`    git add ${statsRel} apps/sprint-telemetry/telemetry-data.js`);
      console.log(`    git commit -m "Telemetry: update ${contributorId} stats"`);
    }
  } finally {
    if (rl) rl.close();
  }
}

main().catch((err) => {
  console.error(c.red('Harvest failed:'), err);
  process.exit(1);
});
