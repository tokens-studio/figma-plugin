#!/usr/bin/env node
// Writes the notes for one plugin release from its CHANGELOG entry:
//   <out>/release-notes.md        the GitHub Release body; with --sha it opens with the
//                                 publisher's check, filled in before the draft is published
//   <out>/figma-release-notes.txt plain text for Figma's "Publish a new release" dialog
//
// Usage: node scripts/release-notes.mjs <version> [--sha <commit>] [--changelog <path>] [--out <dir>]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_CHANGELOG = 'packages/tokens-studio-for-figma/CHANGELOG.md';

// The CHANGELOG lines between "## <version>" and the next "## ".
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${version}`);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^## /.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
}

// Changesets prefixes each entry with the commit that added it ("- 8021be5: Fixed …").
// Users don't need the hash, so drop it.
export function stripCommitHashes(markdown) {
  return markdown.replace(/^(\s*-\s+)[0-9a-f]{7,40}:\s+/gm, '$1');
}

// The approval in GitHub comes before the build, so it can't say the zip works. The publisher
// fills this in on the draft after testing; publishing the draft keeps it as the record.
export function publisherCheck(version, sha) {
  return [
    '### Release check',
    '',
    `- Version: ${version}, commit \`${sha}\``,
    '- Tested in Figma by: _name_',
    '- `shasum -a 256 -c SHA256SUMS` passed on the tested zip: _yes / no_',
    '- OK to publish in Figma: _yes / no_',
    '',
  ].join('\n');
}

export function githubNotes(section, { version, sha } = {}) {
  const notes = `${stripCommitHashes(section)}\n`;
  return sha ? `${publisherCheck(version, sha)}\n${notes}` : notes;
}

// Figma's release notes field shows plain text: no headings, links or code marks.
export function figmaNotes(section) {
  const text = stripCommitHashes(section)
    .split('\n')
    .filter((line) => !/^#{1,6}\s/.test(line))
    .join('\n')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return `${text}\n`;
}

function parseArgs(argv) {
  const args = { changelog: DEFAULT_CHANGELOG, out: 'dist' };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--changelog') args.changelog = argv[++i];
    else if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--sha') args.sha = argv[++i];
    else positional.push(argv[i]);
  }
  [args.version] = positional;
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.version) {
    console.error('Usage: node scripts/release-notes.mjs <version> [--sha <commit>] [--changelog <path>] [--out <dir>]');
    process.exit(2);
  }
  const section = changelogSection(fs.readFileSync(args.changelog, 'utf8'), args.version);
  if (!section) {
    console.error(`${args.changelog} has no "## ${args.version}" entry. Merge the Version Packages PR first.`);
    process.exit(1);
  }
  fs.mkdirSync(args.out, { recursive: true });
  fs.writeFileSync(path.join(args.out, 'release-notes.md'), githubNotes(section, { version: args.version, sha: args.sha }));
  fs.writeFileSync(path.join(args.out, 'figma-release-notes.txt'), figmaNotes(section));
  console.log(`Wrote release notes for ${args.version} to ${args.out}/`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
