import test from 'node:test';
import assert from 'node:assert/strict';
import { isExcludedPath, selectCommits } from '../lib/git.mjs';

const c = (hash, parents = ['p']) => ({ hash, parents, files: [] });

test('a squash copy is dropped only when the original commits are present', () => {
  const commits = [c('orig1'), c('orig2'), c('squashA'), c('squashB')];
  const prs = [
    { number: 1, mergeCommitSha: 'squashA', headSha: 'orig2', authorLogin: 'Zefa77' },
    { number: 2, mergeCommitSha: 'squashB', headSha: 'missing', authorLogin: 'heybroski12' },
  ];
  const kept = selectCommits(commits, prs);
  assert.deepEqual(kept.map((x) => x.hash), ['orig1', 'orig2', 'squashB']);
  assert.equal(kept[2].prAuthorLogin, 'heybroski12');
});

test('true merge commits are left alone', () => {
  const kept = selectCommits([c('a'), c('m', ['a', 'b'])], [{ number: 3, mergeCommitSha: 'm', headSha: 'a' }]);
  assert.equal(kept.length, 2);
});

test('generated and copied-in files never count as written lines', () => {
  for (const p of ['telemetry/merge.mjs', 'apps/sprint-telemetry/telemetry-data.js', 'apps/sprint-telemetry/data/jeremy/stats.json', 'vendor/three/three.js', 'package-lock.json']) assert.equal(isExcludedPath(p), true, p);
  assert.equal(isExcludedPath('apps/sprint-telemetry/app.js'), false);
});
