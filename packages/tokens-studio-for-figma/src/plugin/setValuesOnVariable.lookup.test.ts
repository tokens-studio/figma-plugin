import { TokenTypes } from '@/constants/TokenTypes';
import setValuesOnVariable from './setValuesOnVariable';

const collection = { id: 'C:1', name: 'Core', modes: [{ modeId: 'm', name: 'Default' }] } as unknown as VariableCollection;

describe('setValuesOnVariable lookups', () => {
  let nameReads = 0;
  let count = 0;

  const createVariable = (name: string, variableCollectionId = 'C:1') => {
    count += 1;
    const variable = {
      id: `V:${count}`,
      key: `key-${count}`,
      variableCollectionId,
      resolvedType: 'FLOAT',
      valuesByMode: {} as Record<string, VariableValue>,
      scopes: [],
      codeSyntax: {},
      description: '',
      setValueForMode(mode: string, value: VariableValue) { this.valuesByMode[mode] = value; },
    };
    let current = name;
    Object.defineProperty(variable, 'name', {
      get: () => {
        nameReads += 1;
        return current;
      },
      set: (next: string) => { current = next; },
    });
    return variable as unknown as Variable;
  };
  const createToken = (path: string, value: string, variableId = '') => ({
    name: path.split('/').join('.'), path, value, rawValue: value, type: TokenTypes.DIMENSION, variableId,
  }) as any;
  const run = (variables: Variable[], tokens: any[], shouldRename = false, isExtended = false) => (
    setValuesOnVariable(variables, tokens, collection, 'm', '16', shouldRename, null, undefined, undefined, isExtended)
  );

  beforeEach(() => {
    nameReads = 0;
    count = 0;
    figma.variables.createVariable = jest.fn((name: string) => createVariable(name)) as any;
    figma.variables.getVariableByIdAsync = jest.fn().mockResolvedValue(null);
  });

  it('does not search all variables for every new token', async () => {
    const tokens = Array.from({ length: 200 }, (_, index) => createToken(`size/${index}`, `${index}`));
    const { variableKeyMap } = await run([], tokens);

    expect(Object.keys(variableKeyMap)).toHaveLength(200);
    // Searching would take about 200 * 200 / 2 reads
    expect(nameReads).toBeLessThan(200 * 10);
  });

  it('only fetches variables that are not found by key', async () => {
    const variable = createVariable('size/a');
    await run([variable], [createToken('size/a', '1', variable.key), createToken('size/b', '2', 'unknown')]);

    expect(figma.variables.getVariableByIdAsync).toHaveBeenCalledTimes(1);
    expect(figma.variables.getVariableByIdAsync).toHaveBeenCalledWith('unknown');
  });

  it('finds a variable by name if the saved id is outdated', async () => {
    const variable = createVariable('size/a');
    const { variableKeyMap } = await run([variable], [createToken('size/a', '4', 'outdated')]);

    expect(figma.variables.createVariable).not.toHaveBeenCalled();
    expect(variableKeyMap).toEqual({ 'size.a': variable.key });
    expect(variable.valuesByMode.m).toBe(4);
  });

  it('does not use the old name of a renamed variable', async () => {
    const variable = createVariable('size/old');
    const { variableKeyMap } = await run([variable], [
      createToken('size/new', '1', variable.key),
      createToken('size/old', '2', 'outdated'),
    ], true);

    expect(variable.name).toBe('size/new');
    expect(variable.valuesByMode.m).toBe(1);
    expect(figma.variables.createVariable).toHaveBeenCalledTimes(1);
    expect(variableKeyMap['size.old']).not.toBe(variable.key);
  });

  it('only finds variables of other collections by name in extended collections', async () => {
    const parentVariable = createVariable('size/a', 'C:parent');
    const extended = await run([parentVariable], [createToken('size/a', '1')], false, true);
    expect(extended.variableKeyMap).toEqual({ 'size.a': parentVariable.key });

    const regular = await run([parentVariable], [createToken('size/a', '1')]);
    expect(regular.variableKeyMap['size.a']).not.toBe(parentVariable.key);
  });
});
