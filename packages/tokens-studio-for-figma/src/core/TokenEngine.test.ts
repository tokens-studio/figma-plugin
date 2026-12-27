import { strict as assert } from 'assert';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import {
  TokenEngine, readDocument, TokenFormatOptions, writeDocument, writeTokenSet,
} from './index';
import { TokenResolver } from './resolution/TokenResolver';

const context = { usedSets: { base: TokenSetStatus.ENABLED } };

function sizes(amount: string) {
  return readDocument({
    base: {
      unit: { value: amount, type: 'sizing' },
      large: { value: '{unit} * 2', type: 'sizing' },
      heading: { value: { fontSize: '{large}', fontFamily: 'Inter' }, type: 'typography' },
      unrelated: { value: '#fff', type: 'color' },
    },
  }).sets;
}

it('keeps raw aliases and only invalidates the changed dependency closure', () => {
  const resolver = new TokenResolver([]);
  resolver.updateTokens(sizes('4').base);
  const old = new Map(resolver.memo);
  const result = resolver.updateTokens(sizes('8').base);
  assert.deepEqual(resolver.dependencies.affected(['unit']), new Set(['unit', 'large', 'heading']));
  assert.equal(old.get('unrelated'), resolver.memo.get('unrelated'));
  assert.notEqual(old.get('heading'), resolver.memo.get('heading'));
  assert.deepEqual(result[2].value, { fontSize: 16, fontFamily: 'Inter' });
  assert.equal(result[1].rawValue, '{unit} * 2');
});

it('matches a cold evaluation across deletes, missing references, nested aliases and overrides', () => {
  const engine = new TokenEngine();
  const base = {
    mode: { value: 'light', type: 'text' },
    light: { value: '#ffffff', type: 'color' },
    dark: { value: '#000000', type: 'color' },
    selected: { value: '{{mode}}', type: 'color' },
    missing: { value: '{other}', type: 'color' },
    text: { value: { fontSize: '16' }, type: 'typography' },
    size: { value: '{text.fontSize}', type: 'sizing' },
  };
  for (const change of [
    {}, { mode: { value: 'dark', type: 'text' } },
    { other: { value: '#000000', type: 'color' } },
    { text: { value: { fontSize: '32' }, type: 'typography' } },
    { 'text.fontSize': { value: '9', type: 'sizing' } }, {},
  ]) {
    const { sets } = readDocument({ base: { ...base, ...change } });
    assert.deepEqual(engine.resolve(sets, context), new TokenEngine().resolve(sets, context));
  }
  assert(engine.affectedBy(['mode']).has('selected'));
  assert(engine.affectedBy(['light']).has('selected'));
  assert(!engine.affectedBy(['dark']).has('selected'));
});

it('can break a cycle and re-resolve without reloading the document', () => {
  const engine = new TokenEngine();
  const cycle = readDocument({ base: { x: { value: '{y}' }, y: { value: '{x}' } } });
  assert(engine.resolve(cycle.sets, context).every((item) => item.failedToResolve));
  const fixed = readDocument({ base: { x: { value: '{y}' }, y: { value: '12' } } });
  assert.deepEqual(engine.resolve(fixed.sets, context).map((token) => token.value), [12, 12]);
});

it('does not retain Studio values when a delta disappears', () => {
  const engine = new TokenEngine();
  const sets = sizes('8');
  assert.equal(engine.resolve(sets, { ...context, serverValues: { unit: '64' } })[0].value, '64');
  assert.equal(engine.resolve(sets, context)[0].value, 8);
});

it('round trips interleaved formats, vendor extensions and falsy values without mutating input', () => {
  const input = {
    legacy: { visible: { value: false, type: 'boolean', description: 'Literal $value' } },
    modern: { size: { $type: 'sizing', sm: { $value: '0', $extensions: { custom: { id: 'preserve' } } } } },
  };
  const original = JSON.stringify(input);
  const doc = readDocument(input);
  assert.equal(doc.formats.legacy, TokenFormatOptions.Legacy);
  assert.equal(doc.formats.modern, TokenFormatOptions.DTCG);
  for (const name of ['modern', 'legacy', 'modern'] as const) {
    const output = writeTokenSet(doc.sets[name], { format: doc.formats[name], keepIds: true, target: 'remote' });
    assert.deepEqual(output, input[name]);
  }
  assert.equal(JSON.stringify(input), original);
});

it('retains group metadata, root inheritance and empty groups across ordinary edits', () => {
  const input = {
    base: {
      $type: 'sizing',
      $description: 'Dimensions',
      nested: {
        $extensions: { 'vendor.name': { untouched: { $value: '1' } } },
        $deprecated: false,
        unit: { $value: '4' },
      },
      empty: { $type: 'color' },
      reserved: {},
    },
    legacy: { off: { value: false, type: 'boolean' } },
  };
  const doc = readDocument(input);
  assert.deepEqual(doc.sets.base.map((token) => token.name), ['nested.unit']);
  assert.deepEqual(writeDocument(doc), input);
  doc.sets.base[0].value = '8';
  const expected = JSON.parse(JSON.stringify(input));
  expected.base.nested.unit.$value = '8';
  assert.deepEqual(writeDocument(doc), expected);
  assert.equal(input.base.nested.unit.$value, '4');
});
