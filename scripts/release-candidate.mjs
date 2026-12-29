#!/usr/bin/env node
// Decides whether a commit on main is a release candidate, and writes the answer to
// $GITHUB_OUTPUT (build, publish, version, sha) for the Release workflow.
//
// Only the merge of the Version Packages PR is a candidate. A version without a tag is
// not enough: after a version merge, later merges keep the same version with different code.
//
// Usage: node scripts/release-candidate.mjs --sha <full commit id> [--dry-run] [--require-release]
// Env:   GITHUB_REPOSITORY, GH_TOKEN (for the GitHub API), GITHUB_OUTPUT

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { changelogSection } from './release-notes.mjs';

export const VERSION_BRANCH = 'changeset-release/main';
const PACKAGE_JSON = 'packages/tokens-studio-for-figma/package.json';
const CHANGELOG = 'packages/tokens-studio-for-figma/CHANGELOG.md';

// facts: { sha, dryRun, onMain, version, parentVersion, pulls, hasChangelogEntry,
//          tagSha (where v<version> points, or null), bareTagExists, releaseExists }
// Returns { build, publish, reason } or { error }.
export function decide(facts) {
  if (!/^[0-9a-f]{40}$/.test(facts.sha || '')) return { error: `"${facts.sha}" is not a full commit id` };
  if (facts.dryRun) {
    return { build: true, publish: false, reason: `Dry run: build ${facts.version} at ${facts.sha}, release nothing.` };
  }
  if (!facts.onMain) return { error: `${facts.sha} is not on main` };
  if (facts.version === facts.parentVersion) {
    return { build: false, publish: false, reason: `${facts.sha} doesn't change the version (${facts.version}): not a release.` };
  }
  const versionPr = facts.pulls.find((pr) => pr.headRef === VERSION_BRANCH && pr.baseRef === 'main' && pr.merged);
  if (!versionPr) {
    return { error: `${facts.sha} changes the version to ${facts.version}, but it isn't the merge of a Version Packages PR (${VERSION_BRANCH}).` };
  }
  if (!facts.hasChangelogEntry) return { error: `CHANGELOG.md has no "## ${facts.version}" entry` };
  if (facts.bareTagExists) return { error: `tag ${facts.version} already exists` };
  if (facts.releaseExists) {
    return { build: false, publish: false, reason: `v${facts.version} already has a GitHub Release (maybe a draft). Delete the draft to build it again.` };
  }
  if (facts.tagSha && facts.tagSha !== facts.sha) {
    return { error: `tag v${facts.version} points at ${facts.tagSha}, not ${facts.sha}` };
  }
  return {
    build: true,
    publish: true,
    reason: `Release v${facts.version} from PR #${versionPr.number} at ${facts.sha}${facts.tagSha ? ' (tag exists, resuming)' : ''}.`,
  };
}

function run(cmd, args, options = {}) {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options }).trim();
  } catch (error) {
    if (options.allowFailure) return null;
    throw error;
  }
}

function versionAt(ref) {
  const text = run('git', ['show', `${ref}:${PACKAGE_JSON}`], { allowFailure: true });
  return text ? JSON.parse(text).version : null;
}

function remoteTagSha(tag) {
  // Peeled (^{}) lines give the commit an annotated tag points at.
  const out = run('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`]);
  const lines = out ? out.split('\n').map((line) => line.split('\t')) : [];
  const peeled = lines.find(([, ref]) => ref.endsWith('^{}'));
  return (peeled || lines[0] || [null])[0];
}

function gatherFacts(sha, dryRun) {
  const repo = process.env.GITHUB_REPOSITORY;
  const version = versionAt(sha);
  const facts = { sha, dryRun, version };
  if (dryRun) return facts;

  run('git', ['fetch', '--quiet', 'origin', 'main']);
  facts.onMain = run('git', ['merge-base', '--is-ancestor', sha, 'origin/main'], { allowFailure: true }) !== null;
  facts.parentVersion = versionAt(`${sha}^1`);
  // Most pushes don't change the version: decide() skips them without the rest.
  if (!facts.onMain || facts.version === facts.parentVersion) return facts;
  facts.pulls = JSON.parse(run('gh', ['api', `repos/${repo}/commits/${sha}/pulls`])).map((pr) => ({
    number: pr.number,
    headRef: pr.head.ref,
    baseRef: pr.base.ref,
    merged: Boolean(pr.merged_at),
  }));
  const changelog = run('git', ['show', `${sha}:${CHANGELOG}`], { allowFailure: true }) || '';
  facts.hasChangelogEntry = Boolean(changelogSection(changelog, version));
  facts.tagSha = remoteTagSha(`v${version}`);
  facts.bareTagExists = Boolean(remoteTagSha(version));
  facts.releaseExists = run('gh', ['release', 'view', `v${version}`, '--repo', repo, '--json', 'tagName'], { allowFailure: true }) !== null;
  return facts;
}

function main() {
  const argv = process.argv.slice(2);
  const sha = argv[argv.indexOf('--sha') + 1];
  const dryRun = argv.includes('--dry-run');
  const facts = gatherFacts(sha, dryRun);
  const result = decide(facts);
  if (result.error) {
    console.error(`Not releasing: ${result.error}`);
    process.exit(1);
  }
  console.log(result.reason);
  // The release job checks again after approval: anything but "publish" there is a stop.
  if (argv.includes('--require-release') && !result.publish) {
    console.error('Not releasing: the commit is no longer a release candidate.');
    process.exit(1);
  }
  if (process.env.GITHUB_OUTPUT && !argv.includes('--require-release')) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, [
      `build=${result.build}`,
      `publish=${result.publish}`,
      `version=${facts.version}`,
      `sha=${sha}`,
      '',
    ].join('\n'));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
