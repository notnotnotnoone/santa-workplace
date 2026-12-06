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

// Paths that are generated, copied in, or belong to the tracker itself. They are left
// out of every "lines written" number so nothing is inflated.
export const EXCLUDED_PATH_PREFIXES = [
  'telemetry/',
  'apps/sprint-telemetry/telemetry-data.js',
  'apps/sprint-telemetry/data/',
  'vendor/',
  'docs/reference/',
];
export const EXCLUDED_PATHS = new Set(['package-lock.json']);

export function isExcludedPath(p) {
  return EXCLUDED_PATHS.has(p) || EXCLUDED_PATH_PREFIXES.some((pre) => p === pre || p.startsWith(pre));
}

function git(repoRoot, args, opts = {}) {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

/**
 * Bring every pull request's original commits (and every branch) into a hidden
 * namespace, refs/telemetry/*, so they can be read without touching anyone's branches.
 * Returns the refs to walk and whether the fetch worked.
 */
export function collectHistoryRefs(repoRoot, { fetch = true, includePrRefs = true } = {}) {
  let fetched = false;
  if (fetch) {
    try {
      git(repoRoot, ['fetch', '--quiet', '--no-tags', 'origin', '+refs/pull/*/head:refs/telemetry/pr/*', '+refs/heads/*:refs/telemetry/branches/*'], { timeout: 120_000 });
      fetched = true;
    } catch {}
  }
  const known = git(repoRoot, ['for-each-ref', '--format=%(refname)', 'refs/telemetry/pr', 'refs/telemetry/branches', 'refs/remotes/origin'])
    .split(/\r?\n/)
    .filter((r) => r && !/\/gh-pages$/.test(r) && !/\/HEAD$/.test(r));
  const mainRef = known.includes('refs/telemetry/branches/main') ? 'refs/telemetry/branches/main' : known.includes('refs/remotes/origin/main') ? 'refs/remotes/origin/main' : 'HEAD';
  // Without the PR list we can't tell which commit on main is a squash copy of which
  // branch, so walking other refs would count the same work twice. Main only, then.
  const refs = includePrRefs ? ['HEAD', ...known] : [mainRef];
  return { refs, mainRef, fetched, mainOnly: !includePrRefs };
}

/**
 * Squash merges copy a pull request's commits into one new commit on main. When the
 * originals are present too, the squash copy is dropped so its lines aren't counted
 * twice. When they're missing, the squash commit stays (credited to the PR author).
 */
export function selectCommits(commits, prs = []) {
  const bySha = new Map(commits.map((c) => [c.hash, c]));
  const drop = new Set();
  const squashAuthor = new Map();
  for (const pr of prs) {
    if (!pr.mergeCommitSha || !bySha.has(pr.mergeCommitSha)) continue;
    const mc = bySha.get(pr.mergeCommitSha);
    if (mc.parents.length > 1) continue; // a real merge commit carries no lines of its own
    if (pr.headSha && bySha.has(pr.headSha) && pr.headSha !== pr.mergeCommitSha) drop.add(pr.mergeCommitSha);
    else squashAuthor.set(pr.mergeCommitSha, pr);
  }
  return commits
    .filter((c) => !drop.has(c.hash))
    .map((c) => (squashAuthor.has(c.hash) ? { ...c, squashOfPr: squashAuthor.get(c.hash).number, prAuthorLogin: squashAuthor.get(c.hash).authorLogin } : c));
}

function parseLog(raw) {
  const commits = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('@@@')) {
      if (current) commits.push(current);
      const [hash, shortHash, timestamp, authorName, authorEmail, parentsStr] = line.slice(3).split('\u001f');
      current = {
        hash,
        shortHash,
        timestamp: new Date(timestamp).toISOString(),
        authorName,
        authorEmail,
        parents: (parentsStr || '').trim().split(/\s+/).filter(Boolean),
        files: [],
      };
      continue;
    }
    if (!current || !line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    let filePath = parts.slice(2).join('\t').replaceAll('\\', '/');
    if (filePath.includes(' => ')) {
      filePath = filePath.replace(/\{([^{}]*?)\s*=>\s*([^{}]*?)\}/g, '$2').replace(/\/\//g, '/');
      if (filePath.includes(' => ')) filePath = filePath.split(' => ').pop().trim();
    }
    current.files.push({ path: filePath, add: parts[0] === '-' ? 0 : num(parts[0]), del: parts[1] === '-' ? 0 : num(parts[1]) });
  }
  if (current) commits.push(current);
  return commits;
}

/** Line counts of every text file in `ref`'s tree (binary files are skipped). */
function survivingLineCounts(repoRoot, ref) {
  const out = new Map();
  try {
    const raw = git(repoRoot, ['grep', '-I', '-c', '', ref, '--']);
    for (const line of raw.split(/\r?\n/)) {
      if (!line) continue;
      const m = line.match(/^[^:]+:(.*):(\d+)$/);
      if (m) out.set(m[1], Number(m[2]));
    }
  } catch {}
  return out;
}

export function scrapeGitHistory(repoRoot, roster, { prs = [], fetch = true } = {}) {
  const includePrRefs = prs.length > 0;
  const { refs, mainRef, fetched, mainOnly } = collectHistoryRefs(repoRoot, { fetch, includePrRefs });
  const raw = git(repoRoot, ['log', '--numstat', '--format=@@@%H%x1f%h%x1f%aI%x1f%an%x1f%ae%x1f%P', ...refs]);
  const all = parseLog(raw);
  const selected = selectCommits(all, prs).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  const fileStats = new Map();
  const commits = selected.map((c) => {
    const who = c.prAuthorLogin
      ? resolveContributor({ login: c.prAuthorLogin }, roster)
      : resolveContributor({ name: c.authorName, email: c.authorEmail }, roster);
    let added = 0;
    let deleted = 0;
    let filesChanged = 0;
    for (const f of c.files) {
      if (isExcludedPath(f.path)) continue;
      added += f.add;
      deleted += f.del;
      filesChanged += 1;
      const st = fileStats.get(f.path) || { totalAdded: 0, totalDeleted: 0, editCount: 0, lastModified: c.timestamp };
      st.totalAdded += f.add;
      st.totalDeleted += f.del;
      st.editCount += 1;
      st.lastModified = c.timestamp;
      fileStats.set(f.path, st);
    }
    return { hash: c.hash, shortHash: c.shortHash, timestamp: c.timestamp, contributorId: who.id, contributorName: who.name, isMerge: c.parents.length > 1, squashOfPr: c.squashOfPr || null, added, deleted, filesChanged };
  });

  let cumAdded = 0;
  let cumDeleted = 0;
  const evolution = commits.map((c) => {
    cumAdded += c.added;
    cumDeleted += c.deleted;
    return { timestamp: c.timestamp, shortHash: c.shortHash, contributorId: c.contributorId, added: c.added, deleted: c.deleted, cumAdded, cumDeleted, netLines: cumAdded - cumDeleted };
  });

  const lineCounts = survivingLineCounts(repoRoot, mainRef);
  const tracked = git(repoRoot, ['ls-tree', '-r', '--name-only', mainRef]).split(/\r?\n/).filter((p) => p && !isExcludedPath(p));
  const files = tracked.map((relPath) => {
    const survivingLines = lineCounts.get(relPath) || 0;
    const st = fileStats.get(relPath) || { totalAdded: survivingLines, totalDeleted: 0, editCount: 1, lastModified: null };
    return {
      path: relPath,
      dir: relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '.',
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
    survivingLines: files.reduce((a, f) => a + f.survivingLines, 0),
    history: { fetched, mainOnly, refsWalked: refs.length, commitsSeen: all.length, commitsCounted: commits.length, squashCopiesDropped: all.length - selected.length, mainRef },
  };
}
