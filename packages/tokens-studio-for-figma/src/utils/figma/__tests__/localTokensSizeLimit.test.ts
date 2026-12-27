import { compressToUTF16 } from 'lz-string';
import { ClientStorageProperty } from '@/figmaStorage/ClientStorageProperty';
import type { DocumentGroups } from '@/core/formats/document';
import { updateLocalTokensData } from '../updateLocalTokensData';
import { getTokenData } from '@/plugin/node';
import { StorageProviderType } from '@/types/StorageType';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { AnyTokenList } from '@/types/tokens';
import { mockGetAsync, mockRootGetSharedPluginData, mockRootSetSharedPluginData } from '../../../../tests/__mocks__/figmaMock';

// Measured in Figma: 102,400 UTF-8 bytes, counting the key as well
const FIGMA_ENTRY_LIMIT = 100 * 1024;

// Ids are random in real files, so the data compresses badly. A fixed seed keeps the sizes the same in every run.
function createTokens(count: number, $extensions = {}): Record<string, AnyTokenList> {
  let seed = 1;
  const id = () => Array.from({ length: 32 }, () => {
    seed = (seed * 48271) % 2147483647;
    return (seed % 16).toString(16);
  }).join('');
  return {
    primitives: Array.from({ length: count }, (_, i) => ({
      name: `color.palette.${i}`,
      type: 'color',
      value: `#${((i * 1037389) % 0x1000000).toString(16).padStart(6, '0')}`,
      $extensions: { 'studio.tokens': { id: id() }, ...$extensions },
    })) as AnyTokenList,
  };
}

describe('local tokens around the size limit of Figma', () => {
  const file = new Map<string, string>();

  const save = (tokens: Record<string, AnyTokenList>, groups?: DocumentGroups, formats?: Record<string, TokenFormatOptions>, storageProvider = StorageProviderType.LOCAL) => updateLocalTokensData({
    formats,
    groups,
    tokens,
    themes: [],
    compressedTokens: '',
    compressedThemes: '',
    usedTokenSets: {},
    activeTheme: {},
    updatedAt: '2026-12-21T00:00:00.000Z',
    checkForChanges: false,
    collapsedTokenSets: [],
    tokenFormat: TokenFormatOptions.Legacy,
    storageProvider,
    storageSize: 0,
  });

  it('stores mixed-format choices in private cache and clears them after conversion', async () => {
    const formats = { first: TokenFormatOptions.Legacy, second: TokenFormatOptions.DTCG };
    const write = jest.spyOn(ClientStorageProperty, 'write').mockResolvedValue(true);
    const read = jest.spyOn(ClientStorageProperty, 'read').mockResolvedValueOnce({ formats }).mockResolvedValueOnce(null);
    try {
      await save({}, undefined, formats, StorageProviderType.GITHUB);
      await save({}, undefined, undefined, StorageProviderType.GITHUB);
      await save({}, undefined, undefined, StorageProviderType.GITHUB);
      expect(write.mock.calls.filter(([key]) => key === 'groups').map((call) => call[2])).toEqual([
        compressToUTF16(JSON.stringify({ formats })), '',
      ]);
    } finally {
      write.mockRestore();
      read.mockRestore();
    }
  });

  beforeEach(() => {
    file.clear();
    mockRootGetSharedPluginData.mockImplementation((namespace: string, key: string) => file.get(`${namespace}/${key}`) ?? '');
    mockRootSetSharedPluginData.mockImplementation((namespace: string, key: string, value: string) => {
      if (Buffer.byteLength(namespace + key + value, 'utf8') > FIGMA_ENTRY_LIMIT) {
        throw new Error('in setSharedPluginData: This pluginData entry exceeds 100 kB per entry limit.');
      }
      file.set(`${namespace}/${key}`, value);
    });
  });

  afterEach(() => {
    mockRootGetSharedPluginData.mockReset();
    mockRootSetSharedPluginData.mockReset();
  });

  it('skips all shared plugin writes on a repeated save of a healthy document', async () => {
    const tokens = createTokens(7);
    await save(tokens);
    mockRootSetSharedPluginData.mockClear();
    await save(tokens);
    expect(mockRootSetSharedPluginData).not.toHaveBeenCalled();
  });

  it('reopens a mixed-format project and clears overrides after an explicit conversion', async () => {
    const tokens = { ...createTokens(1), other: [] };
    const formats = { primitives: TokenFormatOptions.DTCG, other: TokenFormatOptions.Legacy };
    await save(tokens, undefined, formats);
    expect((await getTokenData())?.formats).toEqual(formats);
    await save(tokens);
    expect((await getTokenData())?.formats).toBeUndefined();
  });

  it('stores optional group fields separately and removes them when cleared', async () => {
    const tokens = createTokens(2);
    await save(tokens);
    expect(file.has('tokens/groups')).toBe(false);
    const previous = file.get('tokens/values');
    const groups = { primitives: [{ path: 'color', fields: { $extensions: { vendor: { id: 'existing' } } } }] };
    await save(tokens, groups);
    expect(file.get('tokens/values')).toEqual(previous);
    expect(await getTokenData()).toMatchObject({ values: tokens, groups });
    await save(tokens, {});
    expect((await getTokenData())?.groups).toBeUndefined();
  });

  it.each([100, 1500, 2000, 2500, 5000])('reopens with the scopes that were added to %i tokens', async (count) => {
    await save(createTokens(100));
    const withScopes = createTokens(count, { 'com.figma.scopes': ['NONE'], 'com.figma.hiddenFromPublishing': true });
    await save(withScopes);

    expect((await getTokenData())?.values).toEqual(withScopes);
  });

  it('reopens with every token while the file grows and shrinks', async () => {
    for (const count of [1000, 3000, 6000, 3000, 1000]) {
      const tokens = createTokens(count);
      await save(tokens);
      expect((await getTokenData())?.values).toEqual(tokens);
    }
    expect([...file].filter(([key, value]) => key.includes('_chunk_') && value)).toEqual([]);
  });

  it.each([
    ['growing', 3000, 6000],
    ['shrinking', 6000, 3000],
    ['shrinking to a single entry', 3000, 500],
  ])('keeps the last save if Figma rejects any write while the file is %s', async (_, before, after) => {
    const lastSave = createTokens(before);
    const nextSave = createTokens(after, { 'com.figma.scopes': ['NONE'] });
    await save(lastSave);
    const savedFile = new Map(file);
    const accept = mockRootSetSharedPluginData.getMockImplementation()!;

    const saveAndRejectWrite = async (rejected: number) => {
      file.clear();
      savedFile.forEach((value, key) => file.set(key, value));
      let writes = 0;
      mockRootSetSharedPluginData.mockImplementation((namespace: string, key: string, value: string) => {
        if (/^values/.test(key)) {
          writes += 1;
          if (writes === rejected) throw new Error('rejected');
        }
        accept(namespace, key, value);
      });
      return save(nextSave).then(() => false, () => true);
    };

    let rejected = 1;
    while (await saveAndRejectWrite(rejected)) {
      expect((await getTokenData())?.values).toEqual(lastSave);
      rejected += 1;
    }
    expect(rejected).toBeGreaterThan(3);
    expect((await getTokenData())?.values).toEqual(nextSave);
  });

  describe('after a save that 2.13.5 did not finish', () => {
    const chunkKeys = () => [...file].filter(([key, value]) => key.startsWith('tokens/values_chunk_') && value).map(([key]) => key);

    // 2.13.5 wrote the metadata first. Figma then rejected the first chunk, so the older chunks are untouched.
    it.each([
      ['fewer', 2],
      ['more', 5],
    ])('reopens the last save if the metadata names %s chunks than it has', async (_, count) => {
      const lastSave = createTokens(5000);
      await save(lastSave);
      expect(chunkKeys()).toHaveLength(3);
      file.set('tokens/values_meta', JSON.stringify({ type: 'chunked', count }));

      expect((await getTokenData())?.values).toEqual(lastSave);
    });

    // Releases before 2.5.1 stored plain JSON. Later ones set the compressed flag before Figma rejected their first save.
    it.each(['single', 'chunked'])('reopens the plain JSON of a release before 2.5.1 after a rejected %s save', async (type) => {
      const lastSave = createTokens(300);
      const themes = [{ id: 'light', name: 'Light', selectedTokenSets: {} }];
      file.set('tokens/values', JSON.stringify(lastSave));
      file.set('tokens/themes', JSON.stringify(themes));
      file.set('tokens/isCompressed', 'true');
      file.set('tokens/values_meta', JSON.stringify(type === 'single' ? { type } : { type, count: 2 }));

      expect(await getTokenData()).toMatchObject({ values: lastSave, themes });
    });

    it('does not bring back plain JSON themes of the file if the tokens are stored remotely', async () => {
      const tokens = createTokens(1);
      file.set('tokens/storageType', JSON.stringify({ provider: StorageProviderType.GITHUB }));
      file.set('tokens/themes', JSON.stringify([{ id: 'old', name: 'Old', selectedTokenSets: {} }]));
      file.set('tokens/isCompressed', 'true');
      mockGetAsync.mockImplementation(async (key: string) => {
        if (key.endsWith('/tokens/values')) return compressToUTF16(JSON.stringify(tokens));
        if (key.endsWith('/tokens/themes')) return compressToUTF16('[]');
        return undefined;
      });

      expect(await getTokenData()).toMatchObject({ values: tokens, themes: [] });
      mockGetAsync.mockReset();
    });

    // Older releases read everything as compressed once the flag is set
    it.each(['', 'true'])('compresses unchanged plain JSON with the next save (compressed flag: "%s")', async (isCompressed) => {
      const tokens = createTokens(300);
      file.set('tokens/values', JSON.stringify(tokens));
      file.set('tokens/themes', '[]');
      file.set('tokens/isCompressed', isCompressed);

      await save(tokens);

      expect(file.get('tokens/isCompressed')).toBe('true');
      expect(file.get('tokens/values')).toBe(compressToUTF16(JSON.stringify(tokens)));
      expect(file.get('tokens/themes')).toBe(compressToUTF16('[]'));
    });

    it('opens without tokens if new chunks replaced a part of the last save', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation();
      await save(createTokens(5000, { 'com.figma.scopes': ['NONE'] }));
      const newChunk = file.get('tokens/values_chunk_0')!;
      await save(createTokens(5000));
      file.set('tokens/values_chunk_0', newChunk);

      expect(await getTokenData()).toBeNull();
      expect(consoleError).toHaveBeenCalledWith('Could not read the stored chunks');
      consoleError.mockRestore();
    });

    it('clears chunks that the metadata no longer names with the next save', async () => {
      await save(createTokens(5000));
      // A small save of 2.13.5 succeeds and leaves all chunks in the file
      file.set('tokens/values', 'small save');
      file.set('tokens/values_meta', JSON.stringify({ type: 'single' }));
      const leftovers = new Map(file);

      await save(createTokens(3000));
      expect(chunkKeys()).toEqual(['tokens/values_chunk_0', 'tokens/values_chunk_1']);

      leftovers.forEach((value, key) => file.set(key, value));
      await save(createTokens(100));
      expect(chunkKeys()).toEqual([]);
    });
  });
});
