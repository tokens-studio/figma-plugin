// Runs scripts/bundle.ts in a throwaway folder shaped like the repository, then checks
// the zip with verify-bundle. Run with: yarn test:scripts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleProblems } from './verify-bundle.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = 'packages/tokens-studio-for-figma';
const MANIFEST = { id: '843461159747178978', main: 'dist/code.js', ui: 'dist/index.html' };

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-'));
  fs.mkdirSync(path.join(dir, PKG, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, PKG, 'manifest.json'), JSON.stringify(MANIFEST));
  fs.writeFileSync(path.join(dir, PKG, 'package.json'), JSON.stringify({ version: '2.14.1' }));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, PKG, name), content);
  return dir;
}

// Run the real bundle.ts with the repository's ts-node and modules, in the folder `dir`.
function bundle(dir) {
  return spawnSync(path.join(REPO, 'node_modules/.bin/ts-node'), [path.join(REPO, 'scripts/bundle.ts')], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, NODE_PATH: path.join(REPO, 'node_modules'), TS_NODE_PROJECT: path.join(REPO, 'tsconfig.json') },
  });
}

test('bundling without a build fails and writes no zip', () => {
  const dir = project({});
  const result = bundle(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing or empty\. Run the build first/);
  assert.equal(fs.existsSync(path.join(dir, 'dist/bundle.zip')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('bundling an empty entry point fails', () => {
  const dir = project({ 'dist/code.js': '', 'dist/index.html': '<html></html>' });
  assert.equal(bundle(dir).status, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a complete build bundles into a zip that passes the check, without source maps', async () => {
  const dir = project({
    'dist/code.js': 'figma.showUI(__html__)',
    'dist/index.html': '<html></html>',
    'dist/403.js': 'chunk',
    'dist/code.js.map': '{}',
  });
  const result = bundle(dir);
  assert.equal(result.status, 0, result.stderr);
  const problems = await bundleProblems(fs.readFileSync(path.join(dir, 'dist/bundle.zip')), {
    version: '2.14.1', pluginId: MANIFEST.id,
  });
  assert.deepEqual(problems, []);
  fs.rmSync(dir, { recursive: true, force: true });
});
