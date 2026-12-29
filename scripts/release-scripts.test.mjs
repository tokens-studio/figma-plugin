// Run with: yarn test:scripts (node --test scripts/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  changelogSection, figmaNotes, githubNotes,
} from './release-notes.mjs';
import {
  changesetProblems, dependenciesChanged, evaluate, isChangesetFile, isShippedFile, SKIP_LABEL,
} from './check-changeset.mjs';

const CHANGELOG = `# @tokens-studio/figma-plugin

## 2.14.0

### Minor Changes

- 1a2b3c4: Added **gradient** support to [border tokens](https://docs.tokens.studio).

### Patch Changes

- 8021be5: Fixed \`offsetX\` on shadow tokens.

## 2.13.5

### Patch Changes

- eb9bed4: Older entry.
`;

test('changelogSection returns only the requested version', () => {
  const section = changelogSection(CHANGELOG, '2.14.0');
  assert.match(section, /gradient/);
  assert.doesNotMatch(section, /Older entry/);
  assert.equal(changelogSection(CHANGELOG, '9.9.9'), null);
});

test('changelogSection reads the last entry to the end of the file', () => {
  assert.equal(changelogSection(CHANGELOG, '2.13.5'), '### Patch Changes\n\n- eb9bed4: Older entry.');
});

test('githubNotes drops commit hashes and keeps markdown', () => {
  const notes = githubNotes(changelogSection(CHANGELOG, '2.14.0'));
  assert.match(notes, /^### Minor Changes/);
  assert.match(notes, /- Added \*\*gradient\*\* support to \[border tokens\]/);
  assert.doesNotMatch(notes, /1a2b3c4|8021be5/);
});

test('githubNotes with a commit opens with the publisher check', () => {
  const sha = 'f5a2b39ac0000000000000000000000000000000';
  const notes = githubNotes(changelogSection(CHANGELOG, '2.14.0'), { version: '2.14.0', sha });
  assert.match(notes, /^### Release check\n/);
  assert.match(notes, new RegExp(`Version: 2\\.14\\.0, commit \`${sha}\``));
  assert.match(notes, /Tested in Figma by:/);
  assert.match(notes, /OK to publish in Figma:/);
  assert.ok(notes.indexOf('### Release check') < notes.indexOf('### Minor Changes'));
});

test('figmaNotes is plain text', () => {
  const notes = figmaNotes(changelogSection(CHANGELOG, '2.14.0'));
  assert.equal(notes, '- Added gradient support to border tokens.\n\n- Fixed offsetX on shadow tokens.\n');
});

test('isShippedFile counts the plugin webpack config', () => {
  assert.ok(isShippedFile('packages/tokens-studio-for-figma/webpack.config.js'));
  assert.ok(!isShippedFile('webpack.config.js'));
  assert.ok(!isShippedFile('packages/tokens-studio-for-figma/webpack.config.test.js'));
});

test('a webpack config change without a changeset fails unless labelled', () => {
  const shippedFiles = ['packages/tokens-studio-for-figma/webpack.config.js'].filter(isShippedFile);
  const base = { shippedFiles, changesetFiles: [], problems: [], branch: 'feature' };
  assert.equal(evaluate({ ...base, labels: [] }).ok, false);
  assert.equal(evaluate({ ...base, labels: [SKIP_LABEL] }).ok, true);
});

test('isShippedFile counts source and manifest, not tests or stories', () => {
  assert.ok(isShippedFile('packages/tokens-studio-for-figma/src/app/App.tsx'));
  assert.ok(isShippedFile('packages/tokens-studio-for-figma/src/i18n/lang/en/tokens.json'));
  assert.ok(isShippedFile('packages/tokens-studio-for-figma/manifest.json'));
  assert.ok(!isShippedFile('packages/tokens-studio-for-figma/src/app/App.test.tsx'));
  assert.ok(!isShippedFile('packages/tokens-studio-for-figma/src/utils/__tests__/a.ts'));
  assert.ok(!isShippedFile('packages/tokens-studio-for-figma/src/app/Button.stories.tsx'));
  assert.ok(!isShippedFile('packages/tokens-studio-for-figma/cypress/e2e/a.cy.ts'));
  assert.ok(!isShippedFile('.github/workflows/release.yml'));
});

test('isChangesetFile ignores the README and config', () => {
  assert.ok(isChangesetFile('.changeset/calm-fonts-wait.md'));
  assert.ok(!isChangesetFile('.changeset/README.md'));
  assert.ok(!isChangesetFile('.changeset/config.json'));
});

test('changesetProblems accepts a valid changeset', () => {
  const text = '---\n"@tokens-studio/figma-plugin": patch\n---\n\nFixed a thing.\n';
  assert.deepEqual(changesetProblems('.changeset/a.md', text, ['@tokens-studio/figma-plugin']), []);
});

test('changesetProblems reports a wrong package, a wrong bump and no summary', () => {
  const names = ['@tokens-studio/figma-plugin'];
  assert.match(changesetProblems('a.md', '---\n"@tokens-studio/figma": patch\n---\nX\n', names)[0], /unknown package/);
  assert.match(changesetProblems('a.md', '---\n"@tokens-studio/figma-plugin": tiny\n---\nX\n', names)[0], /bump "tiny"/);
  assert.match(changesetProblems('a.md', '---\n"@tokens-studio/figma-plugin": patch\n---\n\n', names)[0], /no summary/);
  assert.match(changesetProblems('a.md', 'Just text', names)[0], /no front matter/);
});

test('dependenciesChanged ignores devDependencies and scripts', () => {
  const base = JSON.stringify({ dependencies: { a: '1' }, devDependencies: { b: '1' } });
  assert.ok(!dependenciesChanged(base, JSON.stringify({ dependencies: { a: '1' }, devDependencies: { b: '2' } })));
  assert.ok(dependenciesChanged(base, JSON.stringify({ dependencies: { a: '2' } })));
});

const shipped = ['packages/tokens-studio-for-figma/src/app/App.tsx'];
const base = {
  shippedFiles: [], changesetFiles: [], problems: [], labels: [], branch: 'fix/x',
};

test('evaluate fails shipped changes without a changeset or label', () => {
  assert.equal(evaluate({ ...base, shippedFiles: shipped }).ok, false);
});

test('evaluate passes with a changeset, the label, or nothing shipped', () => {
  assert.equal(evaluate({ ...base, shippedFiles: shipped, changesetFiles: ['.changeset/a.md'] }).ok, true);
  assert.equal(evaluate({ ...base, shippedFiles: shipped, labels: [SKIP_LABEL] }).ok, true);
  assert.equal(evaluate(base).ok, true);
});

test('evaluate fails invalid changesets even with the label', () => {
  assert.equal(evaluate({
    ...base, changesetFiles: ['.changeset/a.md'], problems: ['bad'], labels: [SKIP_LABEL],
  }).ok, false);
});

test('evaluate skips the Version Packages PR', () => {
  assert.equal(evaluate({ ...base, shippedFiles: shipped, branch: 'changeset-release/main' }).ok, true);
});

// release-candidate: which commit ships
const { decide } = await import('./release-candidate.mjs');
const SHA = 'a'.repeat(40);
const candidate = {
  sha: SHA,
  dryRun: false,
  onMain: true,
  version: '2.14.1',
  parentVersion: '2.14.0',
  pulls: [{
    number: 4100, headRef: 'changeset-release/main', baseRef: 'main', merged: true,
  }],
  hasChangelogEntry: true,
  tagSha: null,
  bareTagExists: false,
  releaseExists: false,
};

test('decide releases the Version Packages merge', () => {
  assert.deepEqual(
    { build: decide(candidate).build, publish: decide(candidate).publish },
    { build: true, publish: true },
  );
});

test('decide skips a later merge that keeps the same untagged version', () => {
  const result = decide({ ...candidate, parentVersion: '2.14.1', pulls: [{ ...candidate.pulls[0], headRef: 'fix/x' }] });
  assert.equal(result.build, false);
  assert.equal(result.error, undefined);
});

test('decide refuses a version bump that is not the Version Packages PR', () => {
  assert.match(decide({ ...candidate, pulls: [{ ...candidate.pulls[0], headRef: 'fix/x' }] }).error, /Version Packages/);
  assert.match(decide({ ...candidate, pulls: [] }).error, /Version Packages/);
});

test('decide refuses commits off main, short ids and a missing changelog entry', () => {
  assert.match(decide({ ...candidate, onMain: false }).error, /not on main/);
  assert.match(decide({ ...candidate, sha: 'abc1234' }).error, /full commit id/);
  assert.match(decide({ ...candidate, hasChangelogEntry: false }).error, /CHANGELOG/);
});

test('decide resumes a tag at the same commit and stops on a tag elsewhere', () => {
  assert.equal(decide({ ...candidate, tagSha: SHA }).publish, true);
  assert.match(decide({ ...candidate, tagSha: 'b'.repeat(40) }).error, /points at/);
  assert.match(decide({ ...candidate, bareTagExists: true }).error, /already exists/);
});

test('decide does nothing when the release or its draft exists', () => {
  const result = decide({ ...candidate, releaseExists: true });
  assert.equal(result.build, false);
  assert.equal(result.error, undefined);
});

test('decide builds a dry run without publishing', () => {
  assert.deepEqual(
    { build: decide({ sha: SHA, dryRun: true, version: '2.14.0' }).build, publish: decide({ sha: SHA, dryRun: true, version: '2.14.0' }).publish },
    { build: true, publish: false },
  );
});
