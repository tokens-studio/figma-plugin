import { planVariables, VariableCleanup } from './variablePlan';

const variable = {
  id: 'id', key: 'key', name: 'red', variableCollectionId: 'parent', remote: false,
};

it('plans by key, then ID, then scoped path without mutating variables', () => {
  const operations = planVariables([
    { path: 'red', variableId: 'missing' }, { path: 'new', variableId: 'key' },
    { path: 'new', variableId: 'id' }, { path: 'new' }, { path: 'red' }, { path: 'red' },
  ], [Object.freeze(variable)], { collectionId: 'parent', rename: true });
  expect(operations.map((operation) => operation.action)).toEqual(['update', 'rename', 'update', 'update', 'create', 'reuse']);
  expect(variable.name).toBe('red');
});

it('keeps foreign and library variables out of the target collection', () => {
  const remote = { ...variable, remote: true, variableCollectionId: 'child' };
  const result = planVariables([{ variableId: 'key', path: variable.name }], [variable, remote], { collectionId: 'child' });
  expect(result).toEqual([{ action: 'create', path: 'red' }]);
});

it('prefers child paths, resolves inherited keys and skips missing extension targets', () => {
  const child = {
    ...variable, id: 'own', key: 'own-key', variableCollectionId: 'child',
  };
  const result = planVariables([
    { path: 'red' }, { path: 'red', variableId: 'key' }, { path: 'blue' },
  ], [child, variable], { collectionId: 'child', extended: true });
  expect(result.map((op) => op.variable)).toEqual([child, variable, undefined]);
  expect(result[2].action).toBe('skip');
});

describe('collection cleanup', () => {
  const collection = {
    id: 'parent',
    modes: [{ modeId: 'light', name: 'Light' }, { modeId: 'dark', name: 'Dark' }],
  };
  const unused = { ...variable, key: 'unused' };
  const variables = [
    variable, { ...variable, key: 'dark-only' }, unused,
    { ...variable, key: 'library', remote: true },
    { ...variable, key: 'foreign', variableCollectionId: 'other' },
  ];

  it('only removes variables unused across every mode and protects extension parents', () => {
    const plan = new VariableCleanup<typeof variable>();
    plan.record(collection, 'light', variables, ['key'], true);
    expect(plan.removals()).toEqual([]);
    plan.record(collection, 'dark', variables, ['dark-only'], true);
    expect(plan.removals()).toEqual([unused]);
    expect(plan.removals(new Set(['parent']))).toEqual([]);
  });

  it('does not delete anything from a collection with an incomplete mode', () => {
    const plan = new VariableCleanup<typeof variable>();
    plan.record(collection, 'light', variables, [], false);
    plan.record(collection, 'dark', variables, ['dark-only'], true);
    expect(plan.removals()).toEqual([]);
  });
});
