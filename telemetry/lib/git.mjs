/* Git history, cumulative line evolution, and per-file inventory scraper. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { num } from './metrics.mjs';

// GitHub noreply addresses carry the login: "login@users.noreply..." or "123+login@users.noreply...".
export function loginFromNoreply(email) {
  const m = String(email || '').trim().toLowerCase().match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/);
  return m ? m[1] : null;
}

/**
 * Resolve a person from any identity clue. Order: email, GitHub login (given or
 * read from a noreply email), then display name. Unknown people get a slug id.
 */
export function resolveContributor({ name = '', email = '', login = '' } = {}, roster) {
  const n = String(name || '').trim().toLowerCase();
  const e = String(email || '').trim().toLowerCase();
  const l = String(login || loginFromNoreply(e) || '').trim().toLowerCase();
  const people = roster.contributors || [];
  const lower = (arr) => (arr || []).map((x) => String(x).toLowerCase());

  const byEmail = e && people.find((p) => lower(p.gitEmails).includes(e));
  if (byEmail) return { id: byEmail.id, name: byEmail.name };
  const byLogin = l && people.find((p) => lower(p.githubLogins).includes(l) || p.id.toLowerCase() === l);
  if (byLogin) return { id: byLogin.id, name: byLogin.name };
  const byName = n && people.find((p) => lower(p.gitNames).includes(n) || p.id.toLowerCase() === n);
  if (byName) return { id: byName.id, name: byName.name };

  const fallbackId = (l || n || e || 'unknown').replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'unknown';
  return { id: fallbackId, name: name || login || fallbackId };
}

export function resolveContributorId(name, email, roster) {
  return resolveContributor({ name, email }, roster);
}

export function detectLocalContributor(repoRoot, roster) {
  let name = '';
  let email = '';
  try {
    name = execFileSync('git', ['config', 'user.name'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {}
  try {
    email = execFileSync('git', ['config', 'user.email'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {}
  return {
    gitName: name,
    gitEmail: email,
    ...resolveContributorId(name, email, roster),
  };
}

export function scrapeGitHistory(repoRoot, roster, { allBranches = false } = {}) {
  const args = [
    'log',
    ...(allBranches ? ['--all'] : ['HEAD']),
    '--reverse',
    '--numstat',
    '--format=@@@%H|%h|%aI|%an|%ae|%P',
  ];

  const raw = execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

  const commits = [];
  const fileStats = new Map(); // path -> { totalAdded, totalDeleted, editCount, lastModified }
  let current = null;

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('@@@')) {
      if (current) commits.push(current);
      const [hash, shortHash, timestamp, authorName, authorEmail, parentsStr] = line.slice(3).split('|');
      const resolved = resolveContributorId(authorName, authorEmail, roster);
      const parents = (parentsStr || '').trim().split(/\s+/).filter(Boolean);
      current = {
        hash,
        shortHash,
        timestamp: new Date(timestamp).toISOString(),
        contributorId: resolved.id,
        contributorName: resolved.name,
        isMerge: parents.length > 1,
        added: 0,
        deleted: 0,
        filesChanged: 0,
      };
      continue;
    }

    if (!current || !line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;

    const add = parts[0] === '-' ? 0 : num(parts[0]);
    const del = parts[1] === '-' ? 0 : num(parts[1]);
    let filePath = parts.slice(2).join('\t').replaceAll('\\', '/');

    // Normalize git rename syntax: "old => new" or "{a => b}/c"
    if (filePath.includes(' => ')) {
      filePath = filePath.replace(/\{([^{}]*?)\s*=>\s*([^{}]*?)\}/g, '$2');
      if (filePath.includes(' => ')) {
        filePath = filePath.split(' => ').pop().trim();
      }
    }

    // Exclude telemetry/ from codebase line metrics so removing telemetry doesn't skew repo stats
    if (filePath.startsWith('telemetry/')) continue;

    current.added += add;
    current.deleted += del;
    current.filesChanged += 1;

    const prev = fileStats.get(filePath) || {
      totalAdded: 0,
      totalDeleted: 0,
      editCount: 0,
      lastModified: current.timestamp,
    };
    prev.totalAdded += add;
    prev.totalDeleted += del;
    prev.editCount += 1;
    prev.lastModified = current.timestamp;
    fileStats.set(filePath, prev);
  }
  if (current) commits.push(current);

  // Build cumulative evolution
  let cumAdded = 0;
  let cumDeleted = 0;
  const evolution = commits.map((c) => {
    cumAdded += c.added;
    cumDeleted += c.deleted;
    return {
      timestamp: c.timestamp,
      shortHash: c.shortHash,
      contributorId: c.contributorId,
      added: c.added,
      deleted: c.deleted,
      cumAdded,
      cumDeleted,
      netLines: cumAdded - cumDeleted,
    };
  });

  // Build tracked file inventory from HEAD (excluding telemetry/)
  const lsRaw = execFileSync('git', ['ls-files'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });

  const trackedFiles = lsRaw
    .split(/\r?\n/)
    .map((s) => s.trim().replaceAll('\\', '/'))
    .filter((p) => p && !p.startsWith('telemetry/'));

  const files = trackedFiles.map((relPath) => {
    const abs = path.join(repoRoot, relPath);
    let survivingLines = 0;
    try {
      const buf = fs.readFileSync(abs);
      // Skip binary files for line counting
      if (!buf.includes(0)) {
        const text = buf.toString('utf8');
        survivingLines = text ? text.split(/\r?\n/).length : 0;
      }
    } catch {}

    const st = fileStats.get(relPath) || {
      totalAdded: survivingLines,
      totalDeleted: 0,
      editCount: 1,
      lastModified: null,
    };
    const dir = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '.';
    return {
      path: relPath,
      dir,
      survivingLines,
      totalAdded: st.totalAdded,
      totalDeleted: st.totalDeleted,
      editCount: st.editCount,
      churn: st.totalAdded + st.totalDeleted,
      lastModified: st.lastModified,
    };
  });

  return {
    commits,
    evolution,
    files,
    totalLinesAdded: cumAdded,
    totalLinesDeleted: cumDeleted,
    netSurvivingLines: cumAdded - cumDeleted,
  };
}
