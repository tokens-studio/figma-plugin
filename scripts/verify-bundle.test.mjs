// Run with: yarn test:scripts. Needs dependencies installed (jszip).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { bundleProblems, PLUGIN_DIR } from './verify-bundle.mjs';

const ID = '843461159747178978';

async function makeZip({
  manifest = { id: ID, main: 'dist/code.js', ui: 'dist/index.html' },
  version = '2.14.0',
  files = { 'dist/code.js': 'figma.showUI()', 'dist/index.html': '<html></html>' },
} = {}) {
  const zip = new JSZip();
  if (manifest) zip.file(`${PLUGIN_DIR}/manifest.json`, JSON.stringify(manifest));
  if (version) zip.file(`${PLUGIN_DIR}/package.json`, JSON.stringify({ version }));
  for (const [name, content] of Object.entries(files)) zip.file(`${PLUGIN_DIR}/${name}`, content);
  return zip.generateAsync({ type: 'nodebuffer' });
}

const check = async (options) => bundleProblems(await makeZip(options), { version: '2.14.0', pluginId: ID });

test('a complete bundle passes', async () => {
  assert.deepEqual(await check(), []);
});

test('metadata alone fails', async () => {
  const problems = await check({ files: {} });
  assert.ok(problems.some((p) => /missing .*code\.js/.test(p)));
  assert.ok(problems.some((p) => /missing .*index\.html/.test(p)));
});

test('an empty entry point fails', async () => {
  assert.match((await check({ files: { 'dist/code.js': '  ', 'dist/index.html': '<html>' } }))[0], /empty/);
});

test('the wrong version or plugin id fails', async () => {
  assert.match((await check({ version: '2.13.5' }))[0], /version 2\.13\.5/);
  assert.match((await check({ manifest: { id: '1', main: 'dist/code.js', ui: 'dist/index.html' } }))[0], /manifest id/);
});

test('source maps and env files fail', async () => {
  const problems = await check({
    files: {
      'dist/code.js': 'x', 'dist/index.html': 'y', 'dist/code.js.map': '{}', '.env.production': 'A=1',
    },
  });
  assert.equal(problems.length, 2);
});

test('something that is not a zip fails', async () => {
  assert.match((await bundleProblems(Buffer.from('nope'), { version: '2.14.0' }))[0], /not a readable zip/);
});
