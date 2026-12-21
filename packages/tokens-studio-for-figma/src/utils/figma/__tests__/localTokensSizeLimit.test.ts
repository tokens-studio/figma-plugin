import { updateLocalTokensData } from '../updateLocalTokensData';
import { getTokenData } from '@/plugin/node';
import { StorageProviderType } from '@/types/StorageType';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { AnyTokenList } from '@/types/tokens';
import { mockRootGetSharedPluginData, mockRootSetSharedPluginData } from '../../../../tests/__mocks__/figmaMock';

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

  const save = (tokens: Record<string, AnyTokenList>) => updateLocalTokensData({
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
    storageProvider: StorageProviderType.LOCAL,
    storageSize: 0,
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
});
