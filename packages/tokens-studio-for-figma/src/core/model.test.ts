import { strict as assert } from 'assert';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { TokenDocumentStore, importRows } from '.';

const context = { usedSets: { base: TokenSetStatus.ENABLED } };

it('indexes both formats without changing inherited types, IDs or expressions', () => {
  const input = {
    base: {
      unit: { type: 'sizing', value: '4', $extensions: { custom: false } },
      large: { type: 'sizing', value: '{unit} * 2' },
      hero: { type: 'sizing', value: '{large}' },
    },
    disabled: { $type: 'color', accent: { $value: '#fff', $extensions: { 'studio.tokens': { id: 'existing' } } } },
  };
  const doc = TokenDocumentStore.read(input);
  const unit = doc.get('base', 'unit')!;
  const large = doc.get('base', 'large')!;
  const view = doc.inspect(context);
  assert.deepEqual(view.results.get(large.id), {
    tokenId: large.id, value: 8, dependencies: [unit.id], diagnostics: [],
  });
  assert.equal(large.value, '{unit} * 2');
  assert.deepEqual(view.affectedBy(unit.id).map((token) => token.path), [['large'], ['hero']]);
  assert.deepEqual(view.unreferenced.map(({ path }) => path), [['hero']]);
  const edited = doc.rename(unit.id, ['size', 'unit']);
  assert.equal(edited.get('base', 'size.unit')!.id, unit.id);
  assert.equal(edited.byId.get(large.id)!.value, '{size.unit} * 2');
  assert.equal(edited.rename(unit.id, ['large']), edited);
  assert.equal(edited.rename('missing', []), edited);
  assert.deepEqual(doc.write(), input);
});

it('separates cycles from unresolved dependencies and includes the active override', () => {
  const doc = TokenDocumentStore.read({
    base: {
      left: { value: '{right}' }, right: { value: '{left}' }, another: { value: '{absent}' },
    },
    override: { left: { value: '4' } },
  });
  const result = doc.inspect(context);
  assert.equal(result.results.get(doc.get('base', 'left')!.id)?.diagnostics[0].kind, 'cycle');
  assert.equal(result.results.get(doc.get('base', 'another')!.id)?.diagnostics[0].kind, 'missing');
  const override = doc.inspect({ usedSets: { ...context.usedSets, override: TokenSetStatus.ENABLED } });
  assert.deepEqual(override.results.get(doc.get('base', 'right')!.id)?.dependencies, [doc.get('override', 'left')!.id]);
});

it('indexes duplicate IDs without mutating unrelated rows during imports', () => {
  const token = {
    name: 'a', type: TokenTypes.COLOR as const, value: '#000', $extensions: { id: '123' },
  };
  const doc = TokenDocumentStore.read([token, { ...token, name: 'b' }]);
  assert.equal(doc.byId.size, 2);
  const rows = [{ parent: 'other', token }, { parent: 'other', token }];
  assert.equal(importRows(doc.state.tokens, rows, false), doc.state.tokens);
  const created = importRows(doc.state.tokens, rows, true);
  assert.equal(created.global, doc.state.tokens.global);
  assert.deepEqual(created.other, [token]);
  assert.equal(importRows(created, rows, false).other[0], token);
});
