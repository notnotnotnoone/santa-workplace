#!/usr/bin/env node
/*
 * One-off: move the old telemetry/exports/<handle>.json files into
 * apps/sprint-telemetry/data/<person>/stats.json, fixing what can be fixed from the saved
 * numbers alone. Whatever needs the original logs is listed in `rerunReasons`, and the file
 * is marked `needsRerun` until that person runs telemetry/run again (which replaces it).
 * Safe to delete once everyone has re-run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyTokenBreakdown, num, priceTokens, sumTokens } from './lib/metrics.mjs';

const TELEMETRY_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TELEMETRY_DIR, '..');
const LEGACY_DIR = path.join(TELEMETRY_DIR, 'exports');
const DATA_DIR = path.join(REPO_ROOT, 'apps', 'sprint-telemetry', 'data');

export function migrateExport(exp, { roster, pricing }) {
  const legacyId = String(exp.contributorId || '').toLowerCase();
  const person = roster.contributors.find((p) => p.id === legacyId || (p.legacyIds || []).includes(legacyId) || (p.githubLogins || []).some((l) => l.toLowerCase() === legacyId));
  const reasons = new Set();
  const loggedParents = new Set();

  const sessions = exp.sessions.map((old) => {
    const s = structuredClone(old);
    for (const k of ['models']) if (!s[k]) s[k] = {};
    for (const [m, entry] of Object.entries(s.models)) {
      entry.tokens = { ...emptyTokenBreakdown(), ...entry.tokens };
      if (s.source === 'claude' && entry.pricingBasis === 'logged') {
        // cost-state outputTokens already contained thinkingTokens
        entry.tokens.output = Math.max(0, num(entry.tokens.output) - num(entry.tokens.thinking));
      }
      if (s.source === 'antigravity') {
        entry.tokens.thinking = 0; // was a 4-chars-per-token estimate on top of output
      }
      if (entry.pricingBasis !== 'logged') Object.assign(entry, priceTokens(m, entry.tokens, pricing));
    }
    s.totalTokens = Object.values(s.models).reduce((a, e) => a + sumTokens(e.tokens), 0);
    s.costUSD = Object.values(s.models).reduce((a, e) => a + num(e.costUSD), 0);
    s.costIncludesSubagents = s.source === 'claude' && !s.isSubagent && Object.values(s.models).some((e) => e.pricingBasis === 'logged');
    if (s.costIncludesSubagents) loggedParents.add(s.id);
    delete s.subagentsSpawned; // counted every helper-related call; merge recounts from sessions
    s.tokenBuckets = {};
    s.autonomousRuns = [];
    if (s.isSubagent) {
      s.humanWordsTyped = 0; // the prompt in a helper's log is written by the parent agent
      s.humanTimestamps = [];
    }
    if (s.source === 'claude' && s.isSubagent && s.parentSessionId) {
      s.id = `${s.parentSessionId}:sub:${String(s.id).split(':sub:').pop()}`;
    }
    return s;
  });

  for (const s of sessions) {
    s.includedInParent = Boolean(s.source === 'claude' && s.isSubagent && loggedParents.has(s.parentSessionId));
  }

  if (sessions.some((s) => s.source === 'antigravity')) reasons.add('Antigravity steps with no model tag were dropped by the old tracker; only a re-run can recover them.');
  if (sessions.some((s) => !s.isSubagent && num(s.humanWordsTyped) > 0)) reasons.add('Typed-word counts may still include pasted text and app-added messages; a re-run counts only what was typed.');
  reasons.add('Hands-off runs and the per-minute burn timeline need the original logs.');

  return {
    schemaVersion: '1.1.0',
    contributorId: person?.id || legacyId,
    contributorName: person?.name || exp.contributorName || legacyId,
    exportedAt: exp.exportedAt || null,
    migratedAt: new Date().toISOString(),
    migratedFrom: `telemetry/exports/${legacyId}.json`,
    needsRerun: true,
    rerunReasons: [...reasons],
    sessionCount: sessions.length,
    sessions,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const roster = JSON.parse(fs.readFileSync(path.join(TELEMETRY_DIR, 'roster.json'), 'utf8'));
  const pricing = JSON.parse(fs.readFileSync(path.join(TELEMETRY_DIR, 'pricing.json'), 'utf8'));
  for (const f of fs.existsSync(LEGACY_DIR) ? fs.readdirSync(LEGACY_DIR).filter((x) => x.endsWith('.json')) : []) {
    const exp = JSON.parse(fs.readFileSync(path.join(LEGACY_DIR, f), 'utf8'));
    const out = migrateExport(exp, { roster, pricing });
    const before = exp.sessions.reduce((a, s) => a + num(s.costUSD), 0);
    const after = out.sessions.filter((s) => !s.includedInParent).reduce((a, s) => a + num(s.costUSD), 0);
    const dest = path.join(DATA_DIR, out.contributorId, 'stats.json');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n', 'utf8');
    console.log(`${f} → apps/sprint-telemetry/data/${out.contributorId}/stats.json  ($${before.toFixed(2)} → $${after.toFixed(2)})`);
  }
}
