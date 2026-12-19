import { TokenTypes } from '@/constants/TokenTypes';
import { mockImportVariableByKeyAsync } from '../../tests/__mocks__/figmaMock';
import { TokenValueRetriever } from './TokenValueRetriever';

describe('TokenValueRetriever', () => {
  let retriever: TokenValueRetriever;

  beforeEach(() => {
    retriever = new TokenValueRetriever();
    mockImportVariableByKeyAsync.mockReset();
  });

  it('returns already-fetched local Variable objects without calling importVariableByKeyAsync', async () => {
    const localVariable = {
      id: 'VariableID:1:1',
      key: 'local-key-1',
      name: 'color/primary',
    } as unknown as Variable;

    retriever.setLocalVariables([localVariable]);
    retriever.initiate({
      tokens: [{
        name: 'color.primary',
        type: TokenTypes.COLOR,
        value: '#ff0000',
        rawValue: '#ff0000',
      }],
      variableReferences: new Map([['color.primary', 'local-key-1']]),
    });

    const first = await retriever.getVariableReference('color.primary');
    const second = await retriever.getVariableReference('color.primary');

    expect(first).toBe(localVariable);
    expect(second).toBe(localVariable);
    expect(mockImportVariableByKeyAsync).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent in-flight importVariableByKeyAsync calls for the same remote variable key', async () => {
    const remoteVariable = {
      id: 'VariableID:remote:1',
      key: 'remote-key-1',
      name: 'color/brand',
    } as unknown as Variable;

    let resolveImport!: (val: Variable) => void;
    mockImportVariableByKeyAsync.mockImplementation(
      () => new Promise<Variable>((resolve) => {
        resolveImport = resolve;
      }),
    );

    retriever.initiate({
      tokens: [
        {
          name: 'color.brand',
          type: TokenTypes.COLOR,
          value: '#0000ff',
          rawValue: '#0000ff',
        },
        {
          name: 'color.brandAlias',
          type: TokenTypes.COLOR,
          value: '#0000ff',
          rawValue: '{color.brand}',
        },
      ],
      variableReferences: new Map([['color.brand', 'remote-key-1']]),
    });

    const pending = Promise.all([
      retriever.getVariableReference('color.brand'),
      retriever.getVariableReference('color.brand'),
      retriever.getVariableReference('color.brandAlias'),
    ]);

    expect(mockImportVariableByKeyAsync).toHaveBeenCalledTimes(1);
    expect(mockImportVariableByKeyAsync).toHaveBeenCalledWith('remote-key-1');

    resolveImport(remoteVariable);
    const [r1, r2, r3] = await pending;
    expect(r1).toBe(remoteVariable);
    expect(r2).toBe(remoteVariable);
    expect(r3).toBe(remoteVariable);
  });

  it('negative-caches failed or missing variable imports without retrying', async () => {
    mockImportVariableByKeyAsync.mockRejectedValue(new Error('not found'));

    retriever.initiate({
      tokens: [{
        name: 'color.missing',
        type: TokenTypes.COLOR,
        value: '#123456',
        rawValue: '#123456',
      }],
      variableReferences: new Map([['color.missing', 'missing-key']]),
    });

    const first = await retriever.getVariableReference('color.missing');
    const second = await retriever.getVariableReference('color.missing');

    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(mockImportVariableByKeyAsync).toHaveBeenCalledTimes(1);
  });

  it('clears local and imported variable caches on clearCache', async () => {
    const localVariable = {
      id: 'VariableID:1:2',
      key: 'local-key-2',
      name: 'color/secondary',
    } as unknown as Variable;

    retriever.setLocalVariables([localVariable]);
    retriever.initiate({
      tokens: [{
        name: 'color.secondary',
        type: TokenTypes.COLOR,
        value: '#00ff00',
        rawValue: '#00ff00',
      }],
      variableReferences: new Map([['color.secondary', 'local-key-2']]),
    });

    expect(await retriever.getVariableReference('color.secondary')).toBe(localVariable);

    retriever.clearCache();
    expect(await retriever.getVariableReference('color.secondary')).toBe(false);
  });
});
