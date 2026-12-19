import { writeSharedPluginData } from '../writeSharedPluginData';
import { getUTF16StringSize } from '@/utils/getUTF16StringSize';
import { splitIntoChunks } from '@/utils/splitIntoChunks';

// Mock dependencies
jest.mock('@/utils/getUTF16StringSize');
jest.mock('@/utils/splitIntoChunks');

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

  it('should store data directly when size is within limit', async () => {
    const testValue = 'test value';

    // Mock size check to return a small size
    (getUTF16StringSize as jest.Mock).mockReturnValueOnce(1000);

    await writeSharedPluginData('namespace', 'values', testValue, mockNode as unknown as BaseNode);

    // Should set metadata for single storage
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith(
      'namespace',
      'values_meta',
      JSON.stringify({ type: 'single' }),
    );

    // Should store the data directly
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', testValue);
  });

  it('should chunk data when size exceeds limit', async () => {
    const testValue = 'large test value';
    const chunks = ['chunk1', 'chunk2'];

    // Mock size check to return a large size
    (getUTF16StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);

    // Mock chunk splitting
    (splitIntoChunks as jest.Mock).mockReturnValueOnce(chunks);

    await writeSharedPluginData('namespace', 'values', testValue, mockNode as unknown as BaseNode);

    // Should set metadata for chunked storage
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith(
      'namespace',
      'values_meta',
      JSON.stringify({ type: 'chunked', count: 2 }),
    );

    // Should store each chunk
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_0', 'chunk1');
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_1', 'chunk2');

    // Should clear the main key
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', '');
  });

  it('should clean up obsolete chunks', async () => {
    const testValue = 'updated value';
    const chunks = ['chunk1']; // Only one chunk now

    // Mock size check to return a large size
    (getUTF16StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);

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
    function createStatefulNode() {
      const store = new Map<string, string>();
      const node = {
        setSharedPluginData: jest.fn((ns: string, key: string, value: string) => {
          store.set(`${ns}:${key}`, value);
        }),
        getSharedPluginData: jest.fn((ns: string, key: string) => store.get(`${ns}:${key}`) ?? ''),
      };
      return { node, store };
    }

    it('removes obsolete chunks when shrinking from 3 chunks to 1 chunk', async () => {
      const { node, store } = createStatefulNode();
      (getUTF16StringSize as jest.Mock).mockReturnValueOnce(300 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0', 'c1', 'c2']);
      await writeSharedPluginData('tokens', 'values', 'large-v1', node as unknown as BaseNode);

      expect(store.get('tokens:values_chunk_0')).toBe('c0');
      expect(store.get('tokens:values_chunk_1')).toBe('c1');
      expect(store.get('tokens:values_chunk_2')).toBe('c2');

      (getUTF16StringSize as jest.Mock).mockReturnValueOnce(100 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0-new']);
      await writeSharedPluginData('tokens', 'values', 'large-v2', node as unknown as BaseNode);

      expect(store.get('tokens:values_meta')).toBe(JSON.stringify({ type: 'chunked', count: 1 }));
      expect(store.get('tokens:values_chunk_0')).toBe('c0-new');
      expect(store.get('tokens:values_chunk_1')).toBe('');
      expect(store.get('tokens:values_chunk_2')).toBe('');
    });

    it('removes all old chunks when transitioning from chunked storage to single storage', async () => {
      const { node, store } = createStatefulNode();
      (getUTF16StringSize as jest.Mock).mockReturnValueOnce(200 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0', 'c1']);
      await writeSharedPluginData('tokens', 'values', 'large', node as unknown as BaseNode);

      (getUTF16StringSize as jest.Mock).mockReturnValueOnce(1000);
      await writeSharedPluginData('tokens', 'values', 'small', node as unknown as BaseNode);

      expect(store.get('tokens:values_meta')).toBe(JSON.stringify({ type: 'single' }));
      expect(store.get('tokens:values')).toBe('small');
      expect(store.get('tokens:values_chunk_0')).toBe('');
      expect(store.get('tokens:values_chunk_1')).toBe('');
    });

    it('removes all old chunks when clearing chunked data with null', async () => {
      const { node, store } = createStatefulNode();
      (getUTF16StringSize as jest.Mock).mockReturnValueOnce(200 * 1024);
      (splitIntoChunks as jest.Mock).mockReturnValueOnce(['c0', 'c1']);
      await writeSharedPluginData('tokens', 'values', 'large', node as unknown as BaseNode);

      await writeSharedPluginData('tokens', 'values', null, node as unknown as BaseNode);

      expect(store.get('tokens:values')).toBe('');
      expect(store.get('tokens:values_meta')).toBe('');
      expect(store.get('tokens:values_chunk_0')).toBe('');
      expect(store.get('tokens:values_chunk_1')).toBe('');
    });
  });

  it('should write non-chunked keys directly without metadata', async () => {
    await writeSharedPluginData('tokens', 'storageType', 'local', mockNode as unknown as BaseNode);

    expect(mockNode.setSharedPluginData).toHaveBeenCalledTimes(1);
    expect(mockNode.setSharedPluginData).toHaveBeenCalledWith('tokens', 'storageType', 'local');
  });

  it('should ignore malformed existing metadata JSON without throwing', async () => {
    mockNode.getSharedPluginData.mockReturnValueOnce('{invalid-json');
    (getUTF16StringSize as jest.Mock).mockReturnValueOnce(100);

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
    (getUTF16StringSize as jest.Mock).mockReturnValueOnce(100);

    await writeSharedPluginData('namespace', 'values', 'default node value');

    expect(figma.root.setSharedPluginData).toHaveBeenCalledWith(
      'namespace',
      'values_meta',
      JSON.stringify({ type: 'single' }),
    );
    expect(figma.root.setSharedPluginData).toHaveBeenCalledWith('namespace', 'values', 'default node value');
  });
});
