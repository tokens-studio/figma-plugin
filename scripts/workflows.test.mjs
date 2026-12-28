// Checks the release workflows keep the guarantees the release process depends on.
// GitHub itself (approvals, the App, the API) can't run here; this catches the edits that
// would quietly break those guarantees. Run with: yarn test:scripts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const WORKFLOWS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.github/workflows');
const load = (name) => yaml.load(fs.readFileSync(path.join(WORKFLOWS, name), 'utf8'));
const stepIndex = (job, name) => job.steps.findIndex((step) => step.name === name);
const step = (job, name) => job.steps[stepIndex(job, name)];

const release = load('release.yml');
const { 'version-pr': versionPr, candidate, release: build } = release.jobs;

test('release runs on pushes to main and by hand, dry run by default', () => {
  assert.deepEqual(release.on.push.branches, ['main']);
  assert.equal(release.on.workflow_dispatch.inputs.dry_run.default, true);
  assert.deepEqual(release.permissions, { contents: 'read' });
});

test('the Version Packages PR job never publishes', () => {
  assert.match(versionPr.if, /github\.event_name == 'push'/);
  const action = versionPr.steps.find((s) => String(s.uses).startsWith('changesets/action'));
  assert.ok(action, 'uses changesets/action');
  assert.equal(action.with.publish, undefined, 'no publish command');
});

test('the candidate job decides from the pushed commit', () => {
  const decide = step(candidate, 'Decide');
  assert.match(decide.env.COMMIT, /github\.event_name == 'push' && github\.sha/);
  assert.match(decide.run, /release-candidate\.mjs --sha "\$COMMIT"/);
  assert.equal(candidate.steps[0].with['fetch-depth'], 0, 'full history for the merge-base check');
});

test('the release job builds the candidate commit, after approval, one at a time', () => {
  assert.equal(build.needs, 'candidate');
  assert.equal(build.if, "needs.candidate.outputs.build == 'true'");
  assert.equal(build.environment.name, 'production');
  assert.equal(build.concurrency['cancel-in-progress'], false);
  assert.equal(step(build, 'Checkout').with.ref, '${{ needs.candidate.outputs.sha }}');
  assert.equal(build.env.SHA, '${{ needs.candidate.outputs.sha }}');
});

test('the release job tests and re-checks before it writes anything', () => {
  const order = ['Run tests', 'Check the candidate again', 'Build Package', 'Bundle', 'Check the bundle',
    'Store Artifact', 'Tag the commit', 'Create the draft release'].map((name) => {
    const index = stepIndex(build, name);
    assert.notEqual(index, -1, `step "${name}" exists`);
    return index;
  });
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'steps run in this order');
  assert.match(step(build, 'Check the candidate again').run, /--require-release/);
  assert.match(step(build, 'Check the bundle').run, /verify-bundle\.mjs/);
});

test('only a real release tags, creates a release or talks to Sentry', () => {
  for (const name of ['Check the candidate again', 'Tag the commit', 'Create the draft release']) {
    assert.equal(step(build, name).if, "env.PUBLISH == 'true'", name);
  }
  const envfile = step(build, 'Make envfile').with;
  assert.match(envfile.envkey_SENTRY_AUTH_TOKEN, /needs\.candidate\.outputs\.publish == 'true' && secrets\.SENTRY_AUTH_TOKEN/);
});

test('releases are created as drafts, on an existing tag', () => {
  const create = step(build, 'Create the draft release').run;
  assert.match(create, /--draft/);
  assert.match(create, /--verify-tag/);
  for (const job of Object.values(release.jobs)) {
    for (const s of job.steps) {
      if (/gh release create/.test(s.run || '')) assert.match(s.run, /--draft/, `${s.name} creates a draft`);
    }
  }
});

test('the zip stays a workflow artifact, kept long enough to roll back', () => {
  const create = step(build, 'Create the draft release').run;
  assert.doesNotMatch(create, /\$ZIP|\.zip/, 'the public release carries no zip');
  assert.match(create, /SHA256SUMS/);
  const store = step(build, 'Store Artifact').with;
  assert.match(store.path, /\$\{\{ env\.ZIP \}\}/);
  assert.equal(store['retention-days'], 90);
});

test('the draft notes open with the publisher check', () => {
  assert.match(step(build, 'Write release notes').run, /--sha "\$SHA"/);
});

test('the Sentry deploy is recorded only when a release is published', () => {
  const sentry = load('sentry-release.yml');
  assert.deepEqual(sentry.on.release.types, ['published']);
  assert.equal(sentry.jobs.deploy.environment, undefined, 'no second approval after publishing');
  assert.equal(sentry.jobs.deploy.if, undefined, 'old and new tag forms both run');
  const webpack = fs.readFileSync(path.join(WORKFLOWS, '../../packages/tokens-studio-for-figma/webpack.config.js'), 'utf8');
  assert.doesNotMatch(webpack, /deploy:\s*{/, 'the build records no deploy');
  assert.match(webpack, /finalize: false/);
});

test('the Sentry step records version tags with or without v, and skips others', () => {
  const sentry = load('sentry-release.yml');
  const script = sentry.jobs.deploy.steps.at(-1).run.replaceAll('npx --yes @sentry/cli@2.39.1', 'echo sentry-cli');
  const run = (tag) => execFileSync('bash', ['-c', script], { env: { ...process.env, TAG: tag }, encoding: 'utf8' });
  assert.match(run('v2.14.1'), /sentry-cli releases finalize figma-tokens@2\.14\.1/);
  assert.match(run('2.14.0'), /sentry-cli releases finalize figma-tokens@2\.14\.0/);
  assert.match(run('beta'), /not a version tag/);
  assert.doesNotMatch(run('beta'), /sentry-cli/);
});

test('no workflow uses checkout or setup-node older than v4', () => {
  for (const file of fs.readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f))) {
    for (const [jobName, job] of Object.entries(load(file).jobs)) {
      for (const s of job.steps || []) {
        const match = String(s.uses).match(/^actions\/(checkout|setup-node)@v(\d+)/);
        if (match) assert.ok(Number(match[2]) >= 4, `${file} ${jobName}: ${s.uses}`);
      }
    }
  }
});

test('the changeset check re-runs when labels change', () => {
  const check = load('changeset-check.yml');
  assert.ok(check.on.pull_request.types.includes('labeled'));
  assert.ok(check.on.pull_request.types.includes('unlabeled'));
  assert.match(check.jobs.changeset.steps.at(-1).env.PR_LABELS, /pull_request\.labels/);
});

test('every workflow sets up Node 22', () => {
  for (const file of fs.readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f))) {
    for (const [jobName, job] of Object.entries(load(file).jobs)) {
      for (const s of job.steps || []) {
        if (String(s.uses).startsWith('actions/setup-node')) {
          assert.equal(String(s.with['node-version']), '22.x', `${file} ${jobName}`);
        }
      }
    }
  }
});
