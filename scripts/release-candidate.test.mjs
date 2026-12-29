// Runs scripts/release-candidate.mjs end to end against a throwaway git repository with a
// local "origin", and a fake `gh` that answers the two GitHub calls the script makes.
// Run with: yarn test:scripts
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'release-candidate.mjs');
const PKG = 'packages/tokens-studio-for-figma';

// Keep the user's git config (signing, hooks, default branch) out of the test repository.
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

let root;
let work;
let bin;
const commits = {};

function git(...args) {
  return execFileSync('git', args, { cwd: work, env: GIT_ENV, encoding: 'utf8' }).trim();
}

function writeVersion(version, entries) {
  fs.writeFileSync(path.join(work, PKG, 'package.json'), JSON.stringify({ name: '@tokens-studio/figma-plugin', version }));
  const changelog = entries.map((v) => `## ${v}\n\n### Patch Changes\n\n- abc1234: Change in ${v}.\n`).join('\n');
  fs.writeFileSync(path.join(work, PKG, 'CHANGELOG.md'), `# @tokens-studio/figma-plugin\n\n${changelog}`);
}

function commit(message) {
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', message);
  return git('rev-parse', 'HEAD');
}

// The pulls each commit belongs to, as the GitHub API would list them.
const pulls = {};

function runCandidate(sha, { releaseExists = false, extraArgs = [] } = {}) {
  const output = path.join(root, `output-${Math.random().toString(36).slice(2)}`);
  fs.writeFileSync(path.join(root, 'pulls.json'), JSON.stringify(pulls));
  const result = spawnSync('node', [SCRIPT, '--sha', sha, ...extraArgs], {
    cwd: work,
    encoding: 'utf8',
    env: {
      ...GIT_ENV,
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      GITHUB_REPOSITORY: 'tokens-studio/figma-plugin',
      GITHUB_OUTPUT: output,
      FAKE_PULLS: path.join(root, 'pulls.json'),
      FAKE_RELEASE_EXISTS: releaseExists ? '1' : '',
    },
  });
  const outputs = fs.existsSync(output)
    ? Object.fromEntries(fs.readFileSync(output, 'utf8').trim().split('\n').map((line) => line.split('=')))
    : {};
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, outputs };
}

before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-candidate-'));
  work = path.join(root, 'work');
  bin = path.join(root, 'bin');
  fs.mkdirSync(path.join(work, PKG), { recursive: true });
  fs.mkdirSync(bin);

  // Fake gh: `gh api repos/<repo>/commits/<sha>/pulls` and `gh release view`.
  const fakeGh = path.join(bin, 'gh');
  fs.writeFileSync(fakeGh, `#!/usr/bin/env node
const fs = require('fs');
const args = process.argv.slice(2);
if (args[0] === 'api') {
  const sha = args[1].split('/')[4];
  const pulls = JSON.parse(fs.readFileSync(process.env.FAKE_PULLS, 'utf8'));
  process.stdout.write(JSON.stringify(pulls[sha] || []));
} else if (args[0] === 'release' && args[1] === 'view') {
  if (process.env.FAKE_RELEASE_EXISTS) process.stdout.write('{"tagName":"x"}');
  else { process.stderr.write('release not found'); process.exit(1); }
} else {
  process.stderr.write('fake gh: unexpected ' + args.join(' '));
  process.exit(2);
}
`);
  fs.chmodSync(fakeGh, 0o755);

  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(root, 'origin.git')], { env: GIT_ENV });
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', path.join(root, 'origin.git'));

  // main at 2.14.0, already tagged the old way.
  writeVersion('2.14.0', ['2.14.0']);
  commits.base = commit('2.14.0');
  git('tag', '2.14.0');

  // A feature PR merged before the release.
  git('checkout', '-q', '-b', 'fix/thing');
  fs.writeFileSync(path.join(work, PKG, 'thing.txt'), 'fix');
  commit('fix: a thing');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', 'fix/thing', '-m', 'Merge pull request #1 from fix/thing');
  commits.feature = git('rev-parse', 'HEAD');
  pulls[commits.feature] = [{ number: 1, head: { ref: 'fix/thing' }, base: { ref: 'main' }, merged_at: '2026-12-24T00:00:00Z' }];

  // The Version Packages PR: 2.14.0 → 2.14.1.
  git('checkout', '-q', '-b', 'changeset-release/main');
  writeVersion('2.14.1', ['2.14.1', '2.14.0']);
  commit('Version Packages');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', 'changeset-release/main', '-m', 'Merge pull request #2 from changeset-release/main');
  commits.versionMerge = git('rev-parse', 'HEAD');
  pulls[commits.versionMerge] = [{ number: 2, head: { ref: 'changeset-release/main' }, base: { ref: 'main' }, merged_at: '2026-12-24T00:00:00Z' }];

  // An unrelated merge after the version merge: same version, different code.
  git('checkout', '-q', '-b', 'fix/later');
  fs.writeFileSync(path.join(work, PKG, 'later.txt'), 'later');
  commit('fix: later');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', 'fix/later', '-m', 'Merge pull request #3 from fix/later');
  commits.later = git('rev-parse', 'HEAD');
  pulls[commits.later] = [{ number: 3, head: { ref: 'fix/later' }, base: { ref: 'main' }, merged_at: '2026-12-24T00:00:00Z' }];

  // A version bump pushed straight to main, not through the Version Packages PR.
  writeVersion('2.14.2', ['2.14.2', '2.14.1', '2.14.0']);
  commits.handBump = commit('chore: bump to 2.14.2');

  git('push', '-q', 'origin', 'main', '--tags');

  // A version bump that never reached main.
  git('checkout', '-q', '-b', 'unmerged');
  writeVersion('2.15.0', ['2.15.0']);
  commits.unmerged = commit('bump on a branch');
  git('push', '-q', 'origin', 'unmerged');
  git('checkout', '-q', 'main');
});

after(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

test('the Version Packages merge is released', () => {
  const result = runCandidate(commits.versionMerge);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.outputs, {
    build: 'true', publish: 'true', version: '2.14.1', sha: commits.versionMerge,
  });
});

test('a later merge with the same untagged version releases nothing', () => {
  const result = runCandidate(commits.later);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.outputs.build, 'false');
  assert.equal(result.outputs.publish, 'false');
});

test('a feature merge releases nothing', () => {
  assert.equal(runCandidate(commits.feature).outputs.build, 'false');
});

test('a version bump outside the Version Packages PR stops the run', () => {
  const result = runCandidate(commits.handBump);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /isn't the merge of a Version Packages PR/);
});

test('a commit that is not on main stops the run', () => {
  const result = runCandidate(commits.unmerged);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not on main/);
});

test('a short commit id stops the run', () => {
  const result = runCandidate(commits.versionMerge.slice(0, 7));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /full commit id/);
});

test('an existing release or draft builds nothing, and fails the check after approval', () => {
  assert.equal(runCandidate(commits.versionMerge, { releaseExists: true }).outputs.build, 'false');
  const recheck = runCandidate(commits.versionMerge, { releaseExists: true, extraArgs: ['--require-release'] });
  assert.equal(recheck.status, 1);
  assert.match(recheck.stderr, /no longer a release candidate/);
});

test('a tag on the same commit resumes; a tag elsewhere stops the run', () => {
  git('tag', 'v2.14.1', commits.versionMerge);
  git('push', '-q', 'origin', 'v2.14.1');
  assert.equal(runCandidate(commits.versionMerge).outputs.publish, 'true');

  git('push', '-q', 'origin', ':refs/tags/v2.14.1');
  git('tag', '-f', 'v2.14.1', commits.later);
  git('push', '-q', 'origin', 'v2.14.1');
  const moved = runCandidate(commits.versionMerge);
  assert.equal(moved.status, 1);
  assert.match(moved.stderr, /points at/);
  git('push', '-q', 'origin', ':refs/tags/v2.14.1');
  git('tag', '-d', 'v2.14.1');
});

test('an annotated tag on the same commit also resumes', () => {
  git('tag', '-a', 'v2.14.1', '-m', 'v2.14.1', commits.versionMerge);
  git('push', '-q', 'origin', 'v2.14.1');
  assert.equal(runCandidate(commits.versionMerge).outputs.publish, 'true');
  git('push', '-q', 'origin', ':refs/tags/v2.14.1');
  git('tag', '-d', 'v2.14.1');
});

test('a dry run builds any commit and publishes nothing', () => {
  const result = runCandidate(commits.later, { extraArgs: ['--dry-run'] });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.outputs.build, 'true');
  assert.equal(result.outputs.publish, 'false');
});
