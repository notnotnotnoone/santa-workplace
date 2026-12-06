/* GitHub PR, issue, comment, and check-run metadata scraper via `gh` CLI. */
import { execFileSync } from 'node:child_process';
import { countWords, num } from './metrics.mjs';
import { resolveContributor } from './git.mjs';

function resolveGithubContributor(login, roster) {
  if (!String(login || '').trim()) return { id: 'unknown', name: 'unknown' };
  return resolveContributor({ login }, roster);
}

function ghJson(args, repoRoot) {
  const out = execFileSync('gh', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out || '[]');
}

function detectRepoSlug(repoRoot) {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim();
  const m = remote.match(/github\.com[:/]([^/]+\/[^/.]+)(?:\.git)?$/i);
  return m ? m[1] : null;
}

export function scrapeGitHubMetadata(repoRoot, roster, { enabled = true } = {}) {
  const empty = {
    included: false,
    reason: enabled ? 'unavailable' : 'disabled',
    prs: [],
    issues: [],
    wordsByContributor: {},
    timestampsByContributor: {},
    summary: {
      prsTotal: 0,
      prsMerged: 0,
      issuesTotal: 0,
      commentsTotal: 0,
      checkRunsTotal: 0,
      checkRunsPassed: 0,
      checkRunsFailed: 0,
    },
  };

  if (!enabled) return empty;

  let slug;
  try {
    slug = detectRepoSlug(repoRoot);
    if (!slug) return { ...empty, reason: 'no-github-remote' };
    execFileSync('gh', ['auth', 'status'], { cwd: repoRoot, stdio: 'ignore' });
  } catch {
    return { ...empty, reason: 'gh-not-authenticated' };
  }

  const isBotLogin = (login) => {
    const l = String(login || '').trim().toLowerCase();
    return !l || l === 'github-actions' || l === 'dependabot' || l.endsWith('[bot]');
  };

  const wordsByContributor = {};
  const timestampsByContributor = {};
  const addHumanActivity = (login, text, iso) => {
    const { id } = resolveGithubContributor(login, roster);
    if (isBotLogin(login)) return id;
    const w = countWords(text);
    wordsByContributor[id] = num(wordsByContributor[id]) + w;
    if (iso) {
      if (!timestampsByContributor[id]) timestampsByContributor[id] = [];
      timestampsByContributor[id].push(new Date(iso).toISOString());
    }
    return id;
  };

  let prsRaw = [];
  let issuesRaw = [];
  let runsRaw = [];

  try {
    prsRaw = ghJson(
      [
        'pr',
        'list',
        '--repo',
        slug,
        '--state',
        'all',
        '--limit',
        '200',
        '--json',
        'number,title,author,state,createdAt,mergedAt,additions,deletions,changedFiles,body,comments,reviews,mergeCommit,headRefOid,headRefName',
      ],
      repoRoot
    );
  } catch {}

  try {
    issuesRaw = ghJson(
      [
        'issue',
        'list',
        '--repo',
        slug,
        '--state',
        'all',
        '--limit',
        '200',
        '--json',
        'number,author,state,createdAt,closedAt,body,comments',
      ],
      repoRoot
    );
  } catch {}

  try {
    runsRaw = ghJson(
      [
        'run',
        'list',
        '--repo',
        slug,
        '--limit',
        '200',
        '--json',
        'databaseId,conclusion,status,createdAt',
      ],
      repoRoot
    );
  } catch {}

  let commentsTotal = 0;

  const prs = prsRaw.map((pr) => {
    const authorId = addHumanActivity(pr.author?.login, pr.body, pr.createdAt);
    for (const cm of pr.comments || []) {
      commentsTotal += 1;
      addHumanActivity(cm.author?.login, cm.body, cm.createdAt);
    }
    for (const rv of pr.reviews || []) {
      if (rv.body) {
        commentsTotal += 1;
        addHumanActivity(rv.author?.login, rv.body, rv.submittedAt);
      }
    }
    return {
      number: num(pr.number),
      contributorId: authorId,
      state: pr.state || 'OPEN',
      createdAt: pr.createdAt ? new Date(pr.createdAt).toISOString() : null,
      mergedAt: pr.mergedAt ? new Date(pr.mergedAt).toISOString() : null,
      additions: num(pr.additions),
      deletions: num(pr.deletions),
      changedFiles: num(pr.changedFiles),
      title: typeof pr.title === 'string' ? pr.title.slice(0, 120) : '',
      authorLogin: pr.author?.login || null,
      mergeCommitSha: pr.mergedAt ? pr.mergeCommit?.oid || null : null,
      headSha: pr.headRefOid || null,
    };
  });

  const issues = issuesRaw.map((iss) => {
    const authorId = addHumanActivity(iss.author?.login, iss.body, iss.createdAt);
    for (const cm of iss.comments || []) {
      commentsTotal += 1;
      addHumanActivity(cm.author?.login, cm.body, cm.createdAt);
    }
    return {
      number: num(iss.number),
      contributorId: authorId,
      state: iss.state || 'OPEN',
      createdAt: iss.createdAt ? new Date(iss.createdAt).toISOString() : null,
      closedAt: iss.closedAt ? new Date(iss.closedAt).toISOString() : null,
    };
  });

  const checkRunsTotal = runsRaw.length;
  const checkRunsPassed = runsRaw.filter((r) => r.conclusion === 'success').length;
  const checkRunsFailed = runsRaw.filter(
    (r) => r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'skipped' && r.conclusion !== 'cancelled'
  ).length;

  return {
    included: true,
    reason: 'ok',
    prs,
    issues,
    wordsByContributor,
    timestampsByContributor,
    summary: {
      prsTotal: prs.length,
      prsMerged: prs.filter((p) => Boolean(p.mergedAt)).length,
      issuesTotal: issues.length,
      commentsTotal,
      checkRunsTotal,
      checkRunsPassed,
      checkRunsFailed,
    },
  };
}
