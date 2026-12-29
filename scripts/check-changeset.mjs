#!/usr/bin/env node
// Fails a pull request that changes what plugin users get without adding a changeset.
// Changesets build the public release notes, so a change users notice needs one.
// A PR whose change users can't notice carries the `no-changeset` label instead.
//
// Usage: node scripts/check-changeset.mjs [--base <ref>]
// Env:   PR_LABELS   JSON array of the PR's label names (set by the workflow)
//        PR_BRANCH   the PR's head branch

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKIP_LABEL = 'no-changeset';
export const PLUGIN_DIR = 'packages/tokens-studio-for-figma';
const BUMPS = ['patch', 'minor', 'major'];

// Files that end up in the published plugin, or decide what goes into it (the webpack config
// sets the env values, loaders and chunks). Tests, stories and mocks don't. A build tweak users
// won't notice carries the no-changeset label.
export function isShippedFile(file) {
  if (file === `${PLUGIN_DIR}/manifest.json`) return true;
  if (file === `${PLUGIN_DIR}/webpack.config.js`) return true;
  if (!file.startsWith(`${PLUGIN_DIR}/src/`)) return false;
  return !/(__tests__|__mocks__|__snapshots__)\/|\.(test|spec|stories)\.[jt]sx?$/.test(file);
}

export function isChangesetFile(file) {
  return /^\.changeset\/[^/]+\.md$/.test(file) && file !== '.changeset/README.md';
}

// Front matter of a changeset: `"<package>": <bump>` lines between `---` fences, then a summary.
export function parseChangeset(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const releases = match[1]
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const entry = line.match(/^["']?([^"':]+)["']?\s*:\s*(\S+)$/);
      return entry ? { name: entry[1], bump: entry[2] } : { invalid: line };
    });
  return { releases, summary: match[2].trim() };
}

export function changesetProblems(file, text, packageNames) {
  const parsed = parseChangeset(text);
  if (!parsed) return [`${file}: no front matter between --- lines`];
  const problems = [];
  if (parsed.releases.length === 0) problems.push(`${file}: names no package`);
  for (const release of parsed.releases) {
    if (release.invalid) problems.push(`${file}: can't read "${release.invalid}"`);
    else if (!packageNames.includes(release.name)) {
      problems.push(`${file}: unknown package "${release.name}" (expected one of ${packageNames.join(', ')})`);
    } else if (!BUMPS.includes(release.bump)) {
      problems.push(`${file}: bump "${release.bump}" is not patch, minor or major`);
    }
  }
  if (!parsed.summary) problems.push(`${file}: has no summary for the release notes`);
  return problems;
}

// A change to the plugin's `dependencies` ships in the bundle; devDependencies and scripts don't.
export function dependenciesChanged(basePackageJson, headPackageJson) {
  const deps = (json) => JSON.stringify(json ? JSON.parse(json).dependencies ?? {} : {});
  return deps(basePackageJson) !== deps(headPackageJson);
}

// The decision, kept free of git so it can be tested.
export function evaluate({ shippedFiles, changesetFiles, problems, labels, branch }) {
  if (branch && branch.startsWith('changeset-release/')) {
    return { ok: true, message: 'Version Packages PR: no changeset needed.' };
  }
  if (problems.length > 0) {
    return { ok: false, message: `Invalid changesets:\n${problems.map((p) => `  - ${p}`).join('\n')}` };
  }
  if (changesetFiles.length > 0) {
    return { ok: true, message: `Changesets: ${changesetFiles.join(', ')}` };
  }
  if (shippedFiles.length === 0) {
    return { ok: true, message: 'No shipped plugin files changed: no changeset needed.' };
  }
  if (labels.includes(SKIP_LABEL)) {
    return { ok: true, message: `Shipped files changed, skipped by the "${SKIP_LABEL}" label.` };
  }
  return {
    ok: false,
    message: [
      'This PR changes files that ship in the plugin but adds no changeset:',
      ...shippedFiles.slice(0, 20).map((f) => `  - ${f}`),
      ...(shippedFiles.length > 20 ? [`  … and ${shippedFiles.length - 20} more`] : []),
      '',
      'If plugin users will notice the change, run `yarn changeset`, pick "patch",',
      'and write one or two sentences for them. If they won\'t (a refactor, logging),',
      `add the "${SKIP_LABEL}" label to the PR instead.`,
    ].join('\n'),
  };
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function gitShow(ref, file) {
  try {
    return git('show', `${ref}:${file}`);
  } catch {
    return null;
  }
}

function workspacePackageNames() {
  return fs
    .readdirSync('packages')
    .map((dir) => path.join('packages', dir, 'package.json'))
    .filter((file) => fs.existsSync(file))
    .map((file) => JSON.parse(fs.readFileSync(file, 'utf8')).name);
}

function main() {
  const argv = process.argv.slice(2);
  const baseIndex = argv.indexOf('--base');
  const baseRef = baseIndex !== -1 && argv[baseIndex + 1] ? argv[baseIndex + 1] : 'origin/main';
  const base = git('merge-base', baseRef, 'HEAD').trim();
  const changed = git('diff', '--name-only', '--diff-filter=ACMRD', base, 'HEAD').split('\n').filter(Boolean);

  const shippedFiles = changed.filter(isShippedFile);
  const pluginPackageJson = `${PLUGIN_DIR}/package.json`;
  if (changed.includes(pluginPackageJson)
    && dependenciesChanged(gitShow(base, pluginPackageJson), gitShow('HEAD', pluginPackageJson))) {
    shippedFiles.push(`${pluginPackageJson} (dependencies)`);
  }

  const packageNames = workspacePackageNames();
  const changesetFiles = changed.filter((file) => isChangesetFile(file) && fs.existsSync(file));
  const problems = changesetFiles.flatMap((file) => changesetProblems(file, fs.readFileSync(file, 'utf8'), packageNames));

  const result = evaluate({
    shippedFiles,
    changesetFiles,
    problems,
    labels: JSON.parse(process.env.PR_LABELS || '[]'),
    branch: process.env.PR_BRANCH || '',
  });
  (result.ok ? console.log : console.error)(result.message);
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
