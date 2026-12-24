#!/usr/bin/env node
// Checks a release bundle before anyone downloads it: the manifest is ours, its entry
// points are there and not empty, the version is the one being released, and nothing
// else is in the zip (no source maps, no env files).
//
// Usage: node scripts/verify-bundle.mjs <bundle.zip> --version <version>

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

export const PLUGIN_DIR = 'packages/tokens-studio-for-figma';
const MANIFEST = `${PLUGIN_DIR}/manifest.json`;
const PACKAGE_JSON = `${PLUGIN_DIR}/package.json`;
// The plugin's compiled files; everything else in the zip is unexpected.
const ALLOWED = new RegExp(`^${PLUGIN_DIR}/dist/[^/]+\\.(js|html)$`);

export async function bundleProblems(buffer, { version, pluginId }) {
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (error) {
    return [`not a readable zip: ${error.message}`];
  }
  const files = Object.values(zip.files).filter((entry) => !entry.dir);
  const names = files.map((entry) => entry.name);
  const read = (name) => (zip.file(name) ? zip.file(name).async('string') : null);
  const problems = [];

  for (const name of names) {
    if (name !== MANIFEST && name !== PACKAGE_JSON && !ALLOWED.test(name)) {
      problems.push(`unexpected file ${name}`);
    }
  }

  const manifestText = await read(MANIFEST);
  if (!manifestText) return [...problems, `missing ${MANIFEST}`];
  let manifest;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    return [...problems, `${MANIFEST} is not valid JSON`];
  }
  if (pluginId && manifest.id !== pluginId) {
    problems.push(`manifest id is ${manifest.id}, expected ${pluginId}`);
  }
  for (const field of ['main', 'ui']) {
    const entry = manifest[field] && `${PLUGIN_DIR}/${manifest[field]}`;
    const text = entry ? await read(entry) : null;
    if (!entry) problems.push(`manifest has no "${field}"`);
    else if (text === null) problems.push(`missing ${entry} (manifest "${field}")`);
    else if (!text.trim()) problems.push(`${entry} is empty`);
  }

  const packageText = await read(PACKAGE_JSON);
  const bundledVersion = packageText ? JSON.parse(packageText).version : null;
  if (bundledVersion !== version) {
    problems.push(`bundle is version ${bundledVersion}, expected ${version}`);
  }
  return problems;
}

async function main() {
  const argv = process.argv.slice(2);
  const versionIndex = argv.indexOf('--version');
  const version = versionIndex !== -1 ? argv[versionIndex + 1] : null;
  const zipPath = argv.find((arg, i) => !arg.startsWith('--') && i !== versionIndex + 1);
  if (!zipPath || !version) {
    console.error('Usage: node scripts/verify-bundle.mjs <bundle.zip> --version <version>');
    process.exit(2);
  }
  const pluginId = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).id;
  const problems = await bundleProblems(fs.readFileSync(zipPath), { version, pluginId });
  if (problems.length) {
    console.error(`${zipPath} is not a valid release bundle:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`${zipPath} is a valid bundle of ${version}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
