import { TokenTypes } from '@/constants/TokenTypes';
import { mockGetStyleById, mockImportStyleByKeyAsync, mockImportVariableByKeyAsync } from '../../tests/__mocks__/figmaMock';
import {
  getAvailableFontStylesByFamily,
  listAvailableFonts,
  loadFontCached,
  resetListAvailableFontsCache,
} from './listAvailableFonts';
import { TokenValueRetriever } from './TokenValueRetriever';

describe('TokenValueRetriever', () => {
  let retriever: TokenValueRetriever;

  beforeEach(() => {
    retriever = new TokenValueRetriever();
    mockImportVariableByKeyAsync.mockReset();
    mockGetStyleById.mockReset();
    mockImportStyleByKeyAsync.mockReset();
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

  it('retries transient variable import failures and caches the variable once it succeeds', async () => {
    const remoteVariable = {
      id: 'VariableID:remote:flaky',
      key: 'flaky-key',
      name: 'color/flaky',
    } as unknown as Variable;

    mockImportVariableByKeyAsync
      .mockRejectedValueOnce(new Error('transient network error'))
      .mockResolvedValueOnce(remoteVariable);

    retriever.initiate({
      tokens: [{
        name: 'color.flaky',
        type: TokenTypes.COLOR,
        value: '#123456',
        rawValue: '#123456',
      }],
      variableReferences: new Map([['color.flaky', 'flaky-key']]),
    });

    const first = await retriever.getVariableReference('color.flaky');
    const second = await retriever.getVariableReference('color.flaky');
    const third = await retriever.getVariableReference('color.flaky');

    expect(first).toBeNull();
    expect(second).toBe(remoteVariable);
    expect(third).toBe(remoteVariable);
    expect(mockImportVariableByKeyAsync).toHaveBeenCalledTimes(2);
  });

  it('negative-caches variable imports after 3 consecutive failures without retrying further', async () => {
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

    expect(await retriever.getVariableReference('color.missing')).toBeNull();
    expect(await retriever.getVariableReference('color.missing')).toBeNull();
    expect(await retriever.getVariableReference('color.missing')).toBeNull();
    expect(await retriever.getVariableReference('color.missing')).toBeNull();
    expect(await retriever.getVariableReference('color.missing')).toBeNull();

    expect(mockImportVariableByKeyAsync).toHaveBeenCalledTimes(3);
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

  it('populates localVariables via initiate, ignores keyless variables, and handles non-string variable references', async () => {
    const localVariable = {
      id: 'VariableID:1:3',
      key: 'local-key-3',
      name: 'color/accent',
    } as unknown as Variable;
    const keylessVariable = {
      id: 'VariableID:1:4',
      name: 'color/nokey',
    } as unknown as Variable;

    retriever.initiate({
      tokens: [
        {
          name: 'color.accent',
          type: TokenTypes.COLOR,
          value: '#abcdef',
          rawValue: '#abcdef',
        },
        {
          name: 'color.invalidRef',
          type: TokenTypes.COLOR,
          value: '#abcdef',
          rawValue: '#abcdef',
        },
      ],
      localVariables: [localVariable, keylessVariable],
      variableReferences: new Map<string, any>([
        ['color.accent', 'local-key-3'],
        ['color.invalidRef', 12345],
      ]),
      styleReferences: new Map([['theme.accent', 'S:style1,1:1']]),
      stylePathPrefix: 'theme',
      ignoreFirstPartForStyles: true,
      createStylesWithVariableReferences: true,
    });

    expect(await retriever.getVariableReference('color.accent')).toBe(localVariable);
    expect(await retriever.getVariableReference('color.invalidRef')).toBeNull();
    expect(retriever.get('color.accent')?.styleId).toBe('S:style1,1:1');

    retriever.clearCache();
    expect(retriever.getTokens().size).toBe(0);
    expect(retriever.createStylesWithVariableReferences).toBeUndefined();
  });

  it('caches local and remote style resolutions and handles invalid or null remote styles', async () => {
    mockGetStyleById.mockReturnValueOnce({ id: 'S:local,1:1' });

    expect(await retriever.resolveStyleId('S:local,1:1')).toBe('S:local,1:1');
    expect(await retriever.resolveStyleId('S:local,1:1')).toBe('S:local,1:1');
    expect(mockGetStyleById).toHaveBeenCalledTimes(1);

    // Invalid style ID format without S:<key>,
    mockGetStyleById.mockReturnValueOnce(null);
    expect(await retriever.resolveStyleId('invalid-style-id')).toBeNull();

    // Remote style resolves to null/undefined: retries up to 3 times before negative-caching
    mockGetStyleById.mockReturnValue(null);
    mockImportStyleByKeyAsync.mockResolvedValue(undefined);
    expect(await retriever.resolveStyleId('S:emptyRemote,1:2')).toBeNull();
    expect(await retriever.resolveStyleId('S:emptyRemote,1:2')).toBeNull();
    expect(await retriever.resolveStyleId('S:emptyRemote,1:2')).toBeNull();
    // 4th call hits cached null import promise without calling importStyleByKeyAsync again
    expect(await retriever.resolveStyleId('S:emptyRemote,1:2')).toBeNull();
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(3);

    // Remote style transient rejection recovers on retry and caches the resolved ID
    mockImportStyleByKeyAsync.mockReset();
    mockImportStyleByKeyAsync
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce({ id: 'S:flakyRemote,1:3' });
    expect(await retriever.resolveStyleId('S:flakyRemote,1:3')).toBeNull();
    expect(await retriever.resolveStyleId('S:flakyRemote,1:3')).toBe('S:flakyRemote,1:3');
    expect(await retriever.resolveStyleId('S:flakyRemote,1:3')).toBe('S:flakyRemote,1:3');
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(2);

    // Remote style succeeds and clearStyleImportCache resets caches
    mockImportStyleByKeyAsync.mockResolvedValueOnce({ id: 'S:okRemote,1:4' });
    expect(await retriever.resolveStyleId('S:okRemote,1:4')).toBe('S:okRemote,1:4');
    retriever.clearStyleImportCache();
    mockGetStyleById.mockReturnValueOnce({ id: 'S:okRemote,1:4' });
    expect(await retriever.resolveStyleId('S:okRemote,1:4')).toBe('S:okRemote,1:4');
  });

  it('preserves the session-wide available fonts cache across clearCache while resetting per-run font load caches', async () => {
    resetListAvailableFontsCache();
    (figma.listAvailableFontsAsync as jest.Mock).mockReset();
    (figma.loadFontAsync as jest.Mock).mockReset();
    (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue([
      { fontName: { family: 'Inter', style: 'Regular' } },
      { fontName: { family: 'Inter', style: 'Bold' } },
    ]);
    (figma.loadFontAsync as jest.Mock).mockResolvedValue(undefined);

    await listAvailableFonts();
    const stylesBefore = await getAvailableFontStylesByFamily();
    await loadFontCached({ family: 'Inter', style: 'Regular' });

    retriever.clearCache();

    await listAvailableFonts();
    const stylesAfter = await getAvailableFontStylesByFamily();
    await loadFontCached({ family: 'Inter', style: 'Regular' });

    expect(stylesAfter).toBe(stylesBefore);
    expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(1);
    expect(figma.loadFontAsync).toHaveBeenCalledTimes(2);
    resetListAvailableFontsCache();
  });
});
