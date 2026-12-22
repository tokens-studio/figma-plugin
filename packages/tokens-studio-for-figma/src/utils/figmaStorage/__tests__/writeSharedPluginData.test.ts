import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { writeSharedPluginData } from '../writeSharedPluginData';
import { readSharedPluginData } from '../readSharedPluginData';
import { getUTF8StringSize } from '@/utils/getUTF8StringSize';
import { splitIntoChunks } from '@/utils/splitIntoChunks';

// Mock dependencies
jest.mock('@/utils/getUTF8StringSize');
jest.mock('@/utils/splitIntoChunks');

const actualGetUTF8StringSize = jest.requireActual('@/utils/getUTF8StringSize').getUTF8StringSize as typeof getUTF8StringSize;
const actualSplitIntoChunks = jest.requireActual('@/utils/splitIntoChunks').splitIntoChunks as typeof splitIntoChunks;

describe('writeSharedPluginData', () => {
  // Mock Figma node
  const mockNode = {
    setSharedPluginData: jest.fn(),
    getSharedPluginData: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should clear data when value is null', async () => {
    await writeSharedPluginData('namespace', 'values', null, mockNode as unknown as BaseNode);

    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', '');
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_meta', '');
  });

  it('should clear chunks when value is null and chunks exist', async () => {
    // Mock metadata indicating chunked storage
    mockNode.getSharedPluginData.mockReturnValueOnce(JSON.stringify({
      type: 'chunked',
      count: 2,
    }));

    await writeSharedPluginData('namespace', 'values', null, mockNode as unknown as BaseNode);

    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_0', '');
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_1', '');
  });

  it('should store data directly before writing single metadata when size is within limit', async () => {
    const testValue = 'test value';

    // Mock size check to return a small size
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(1000);

    await writeSharedPluginData('namespace', 'values', testValue, mockNode as unknown as BaseNode);

    // Should store the data directly before updating metadata
    expect(mockNode.setSharedPluginData.mock.calls).toEqual([
      ['namespace', 'values', testValue],
      ['namespace', 'values_meta', JSON.stringify({ type: 'single' })],
    ]);
  });

  it('should write all chunks BEFORE updating chunked metadata when size exceeds limit', async () => {
    const testValue = 'large test value';
    const chunks = ['chunk1', 'chunk2'];

    // Mock size check to return a large size
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);

    // Mock chunk splitting
    (splitIntoChunks as jest.Mock).mockReturnValueOnce(chunks);

    await writeSharedPluginData('namespace', 'values', testValue, mockNode as unknown as BaseNode);

    // Should store all chunks BEFORE writing metadata, then clear the main key
    expect(mockNode.setSharedPluginData.mock.calls).toEqual([
      ['namespace', 'values_chunk_0', 'chunk1'],
      ['namespace', 'values_chunk_1', 'chunk2'],
      ['namespace', 'values_meta', JSON.stringify({ type: 'chunked', count: 2 })],
      ['namespace', 'values', ''],
    ]);
  });

  it('should not corrupt metadata if a chunk write throws midway', async () => {
    const chunks = ['chunk1', 'chunk2'];
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);
    (splitIntoChunks as jest.Mock).mockReturnValueOnce(chunks);

    mockNode.setSharedPluginData.mockImplementation((_ns: string, key: string) => {
      if (key === 'values_chunk_1') {
        throw new Error('in setSharedPluginData: This pluginData entry exceeds 100 kB per entry limit.');
      }
    });

    await expect(
      writeSharedPluginData('namespace', 'values', 'large test value', mockNode as unknown as BaseNode),
    ).rejects.toThrow('exceeds 100 kB per entry limit');

    // Metadata must NOT have been written when chunk write failed
    expect(mockNode.setSharedPluginData).not.toHaveBeenCalledWith(
      'namespace',
      'values_meta',
      expect.anything(),
    );
    mockNode.setSharedPluginData.mockReset();
  });

  it('should log an entry that cannot be restored', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(1000);
    // Figma accepts the value and then rejects every write
    mockNode.setSharedPluginData
      .mockImplementationOnce(() => {})
      .mockImplementationOnce(() => { throw new Error('rejected'); })
      .mockImplementationOnce(() => { throw new Error('restore rejected'); });

    await expect(
      writeSharedPluginData('namespace', 'values', 'test value', mockNode as unknown as BaseNode),
    ).rejects.toThrow('rejected');

    expect(consoleSpy).toHaveBeenCalledWith('Could not restore values', expect.objectContaining({ message: 'restore rejected' }));
    consoleSpy.mockRestore();
  });

  it.each(['values', 'other'])('should do nothing without a node (%s)', async (key) => {
    await expect(writeSharedPluginData('namespace', key, 'test value', null as unknown as BaseNode)).resolves.toBeUndefined();
  });

  it('should clean up obsolete chunks', async () => {
    const testValue = 'updated value';
    const chunks = ['chunk1']; // Only one chunk now

    // Mock size check to return a large size
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);

    // Mock chunk splitting
    (splitIntoChunks as jest.Mock).mockReturnValueOnce(chunks);

    // Mock metadata indicating there were previously 2 chunks
    mockNode.getSharedPluginData.mockReturnValueOnce(JSON.stringify({
      type: 'chunked',
      count: 2,
    }));

    await writeSharedPluginData('namespace', 'values', testValue, mockNode as unknown as BaseNode);

    // Should clean up the obsolete chunk
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_1', '');
  });

  describe('stateful node stale-chunk cleanup', () => {
    function createStatefulNode(maxUtf8Bytes?: number) {
      const store = new Map<string, string>();
      const node = {
        setSharedPluginData: jest.fn((ns: string, key: string, value: string) => {
          if (maxUtf8Bytes !== undefined && Buffer.byteLength(value, 'utf8') > maxUtf8Bytes) {
            throw new Error('in setSharedPluginData: This pluginData entry exceeds 100 kB per entry limit.');
          }
          store.set(`${ns}:${key}`, value);
        }),
        getSharedPluginData: jest.fn((ns: string, key: string) => store.get(`${ns}:${key}`) ?? ''),
      };
      return { node, store };
    }

    it('removes obsolete chunks when shrinking from 3 chunks to 1 chunk', async () => {
      const { node, store } = createStatefulNode();
      (getUTF8StringSize as jest.Mock).mockReturnValueOnce(300 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0', 'c1', 'c2']);
      await writeSharedPluginData('tokens', 'values', 'large-v1', node as unknown as BaseNode);

      expect(store.get('tokens:values_chunk_0')).toBe('c0');
      expect(store.get('tokens:values_chunk_1')).toBe('c1');
      expect(store.get('tokens:values_chunk_2')).toBe('c2');

      (getUTF8StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0-new']);
      await writeSharedPluginData('tokens', 'values', 'large-v2', node as unknown as BaseNode);

      expect(store.get('tokens:values_meta')).toBe(JSON.stringify({ type: 'chunked', count: 1 }));
      expect(store.get('tokens:values_chunk_0')).toBe('c0-new');
      expect(store.get('tokens:values_chunk_1')).toBe('');
      expect(store.get('tokens:values_chunk_2')).toBe('');
    });

    it('removes all old chunks when transitioning from chunked storage to single storage', async () => {
      const { node, store } = createStatefulNode();
      (getUTF8StringSize as jest.Mock).mockReturnValueOnce(200 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0', 'c1']);
      await writeSharedPluginData('tokens', 'values', 'large', node as unknown as BaseNode);

      (getUTF8StringSize as jest.Mock).mockReturnValueOnce(1000);
      await writeSharedPluginData('tokens', 'values', 'small', node as unknown as BaseNode);

      expect(store.get('tokens:values_meta')).toBe(JSON.stringify({ type: 'single' }));
      expect(store.get('tokens:values')).toBe('small');
      expect(store.get('tokens:values_chunk_0')).toBe('');
      expect(store.get('tokens:values_chunk_1')).toBe('');
    });

    it('removes all old chunks when clearing chunked data with null', async () => {
      const { node, store } = createStatefulNode();
      (getUTF8StringSize as jest.Mock).mockReturnValueOnce(200 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0', 'c1']);
      await writeSharedPluginData('tokens', 'values', 'large', node as unknown as BaseNode);

      await writeSharedPluginData('tokens', 'values', null, node as unknown as BaseNode);

      expect(store.get('tokens:values')).toBe('');
      expect(store.get('tokens:values_meta')).toBe('');
      expect(store.get('tokens:values_chunk_0')).toBe('');
      expect(store.get('tokens:values_chunk_1')).toBe('');
    });

    it('round-trips >100KB UTF-8 compressToUTF16 payloads under Figma 100,000-byte UTF-8 entry limit and cleans up stale chunks on shrink', async () => {
      (getUTF8StringSize as jest.Mock).mockImplementation(actualGetUTF8StringSize);
      (splitIntoChunks as jest.Mock).mockImplementation(actualSplitIntoChunks);

      try {
        // Enforce Figma's exact 100,000-byte UTF-8 per-entry limit
        const { node, store } = createStatefulNode(100_000);

        // Build a high-entropy token set whose compressToUTF16 output has >100KB UTF-8
        // (and even fits under 95KB UTF-16, which previously escaped chunking and threw in Figma)
        let seed = 987654321;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed.toString(36).padStart(7, '0');
        };
        const largeTokens = {
          bigset: Array.from({ length: 2400 }, (_, i) => ({
            name: `big.token.${i}.${nextRand()}`,
            value: `#${nextRand().slice(0, 6)}`,
            description: `${nextRand()}-${nextRand()}-${nextRand()}-${nextRand()}`,
          })),
        };
        const compressedLarge = compressToUTF16(JSON.stringify(largeTokens));
        expect(Buffer.byteLength(compressedLarge, 'utf8')).toBeGreaterThan(100_000);

        await writeSharedPluginData('tokens', 'values', compressedLarge, node as unknown as BaseNode);

        const meta = JSON.parse(store.get('tokens:values_meta') ?? '{}');
        expect(meta.type).toBe('chunked');
        expect(meta.count).toBeGreaterThanOrEqual(2);

        // Read back and verify lossless decompression
        const readLarge = await readSharedPluginData('tokens', 'values', node as unknown as BaseNode);
        expect(readLarge).toBe(compressedLarge);
        expect(JSON.parse(decompressFromUTF16(readLarge ?? '') ?? '')).toEqual(largeTokens);

        // Shrink to a small payload and verify stale chunks are cleared
        const smallTokens = { smallset: [{ name: 'color.primary', value: '#0000ff' }] };
        const compressedSmall = compressToUTF16(JSON.stringify(smallTokens));
        await writeSharedPluginData('tokens', 'values', compressedSmall, node as unknown as BaseNode);

        expect(store.get('tokens:values_meta')).toBe(JSON.stringify({ type: 'single' }));
        for (let i = 0; i < meta.count; i += 1) {
          expect(store.get(`tokens:values_chunk_${i}`)).toBe('');
        }
        const readSmall = await readSharedPluginData('tokens', 'values', node as unknown as BaseNode);
        expect(readSmall).toBe(compressedSmall);
        expect(JSON.parse(decompressFromUTF16(readSmall ?? '') ?? '')).toEqual(smallTokens);
      } finally {
        (getUTF8StringSize as jest.Mock).mockReset();
        (splitIntoChunks as jest.Mock).mockReset();
      }
    });
  });

  it('should write non-chunked keys directly without metadata', async () => {
    await writeSharedPluginData('tokens', 'storageType', 'local', mockNode as unknown as BaseNode);

    expect(mockNode.setSharedPluginData).toHaveBeenCalledTimes(1);
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('tokens', 'storageType', 'local');
  });

  it('should ignore malformed existing metadata JSON without throwing', async () => {
    mockNode.getSharedPluginData.mockReturnValueOnce('{invalid-json');
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(100);

    await writeSharedPluginData('namespace', 'values', 'small value', mockNode as unknown as BaseNode);

    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith(
      'namespace',
      'values_meta',
      JSON.stringify({ type: 'single' }),
    );
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', 'small value');

    mockNode.setSharedPluginData.mockClear();
    mockNode.getSharedPluginData.mockReturnValueOnce('{invalid-json');

    await writeSharedPluginData('namespace', 'values', null, mockNode as unknown as BaseNode);

    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', '');
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_meta', '');
  });

  it('should default to figma.root when node is not provided', async () => {
    (getUTF8StringSize as jest.Mock).mockReturnValueOnce(100);

    await writeSharedPluginData('namespace', 'values', 'default node value');

    expect(figma.root.setSharedPluginData).toHaveBeenCalledWith(
      'namespace',
      'values_meta',
      JSON.stringify({ type: 'single' }),
    );
    expect(figma.root.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', 'default node value');
  });
});
