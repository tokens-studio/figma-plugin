import { readSharedPluginData } from '../readSharedPluginData';

describe('readSharedPluginData', () => {
  // Mock Figma node
  const mockNode = {
    getSharedPluginData: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should read single chunk data', async () => {
    // Mock metadata indicating single storage
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => {
      if (key === 'values_meta') {
        return JSON.stringify({ type: 'single' });
      }
      if (key === 'values') {
        return 'test value';
      }
      return null;
    });

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBe('test value');
    expect(mockNode.getSharedPluginData).toHaveBeenCalledWith('namespace', 'values_meta');
    expect(mockNode.getSharedPluginData).toHaveBeenCalledWith('namespace', 'values');
  });

  it('should read chunked data', async () => {
    // Mock metadata indicating chunked storage
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => {
      if (key === 'values_meta') {
        return JSON.stringify({ type: 'chunked', count: 3 });
      }
      if (key === 'values_chunk_0') {
        return 'chunk1';
      }
      if (key === 'values_chunk_1') {
        return 'chunk2';
      }
      if (key === 'values_chunk_2') {
        return 'chunk3';
      }
      return null;
    });

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBe('chunk1chunk2chunk3');

    // Should check metadata
    expect(mockNode.getSharedPluginData).toHaveBeenCalledWith('namespace', 'values_meta');

    // Should read all chunks
    expect(mockNode.getSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_0');
    expect(mockNode.getSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_1');
    expect(mockNode.getSharedPluginData).toHaveBeenCalledWith('namespace', 'values_chunk_2');
  });

  it('should return null if a chunk is missing', async () => {
    // Mock metadata indicating chunked storage
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => {
      if (key === 'values_meta') {
        return JSON.stringify({ type: 'chunked', count: 3 });
      }
      if (key === 'values_chunk_0') {
        return 'chunk1';
      }
      if (key === 'values_chunk_1') {
        return null; // Missing chunk
      }
      if (key === 'values_chunk_2') {
        return 'chunk3';
      }
      return null;
    });

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode, JSON.parse);
    expect(result).toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith('One or more chunks are missing');

    consoleSpy.mockRestore();
  });

  it.each([
    ['were never written', {}],
    ['are left from an older save', { values_chunk_0: 'older ', values_chunk_1: 'value' }],
  ])('should return the last saved value if the chunks %s', async (_, chunks) => {
    // What 2.13.5 left behind when Figma rejected the first chunk
    const stored: Record<string, string> = {
      values_meta: JSON.stringify({ type: 'chunked', count: 2 }),
      values: 'last saved value',
      ...chunks,
    };
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => stored[key] ?? '');

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBe('last saved value');
  });

  it('should return the chunks of the last save if a later single save was rejected', async () => {
    // What 2.13.5 leaves behind when it saves over a chunked file and Figma rejects the value
    const stored: Record<string, string> = {
      values_meta: JSON.stringify({ type: 'single' }),
      values: '',
      values_chunk_0: 'last saved ',
      values_chunk_1: 'value',
    };
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => stored[key] ?? '');

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBe('last saved value');
  });

  it.each([
    ['single', ''],
    ['chunked', 3],
  ])('should ignore a chunk of an older, larger save if the metadata says %s', async (type, count) => {
    // The older save had 3 chunks, the last one has 2. 2.13.5 never cleared the third.
    const stored: Record<string, string> = {
      values_meta: JSON.stringify({ type, count: count || undefined }),
      values: '',
      values_chunk_0: '{"save":',
      values_chunk_1: '"last"}',
      values_chunk_2: 'older"}',
    };
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => stored[key] ?? '');

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode, JSON.parse);
    expect(result).toEqual({ save: 'last' });
  });

  it('should handle invalid metadata', async () => {
    // Mock invalid metadata
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => {
      if (key === 'values_meta') {
        return 'invalid json';
      }
      return null;
    });

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith('Error parsing metadata:', expect.any(Error));

    consoleSpy.mockRestore();
  });

  it('should handle metadata that is null', async () => {
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => (key === 'values_meta' ? 'null' : ''));
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    await expect(readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode)).resolves.toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith('Unknown metadata type or missing count:', null);

    consoleSpy.mockRestore();
  });

  it('should handle unknown metadata type', async () => {
    // Mock unknown metadata type
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => {
      if (key === 'values_meta') {
        return JSON.stringify({ type: 'unknown' });
      }
      return null;
    });

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith('Unknown metadata type or missing count:', { type: 'unknown' });

    consoleSpy.mockRestore();
  });

  it('should fall back to direct read if no metadata is found', async () => {
    // No metadata, but direct value exists
    mockNode.getSharedPluginData.mockImplementation((namespace, key) => {
      if (key === 'values_meta') {
        return null;
      }
      if (key === 'values') {
        return 'direct value';
      }
      return null;
    });

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBe('direct value');
  });

  it('should return null if no data is found', async () => {
    // No metadata, no direct value
    mockNode.getSharedPluginData.mockReturnValue(null);

    const result = await readSharedPluginData('namespace', 'values', mockNode as unknown as BaseNode);
    expect(result).toBeNull();
  });
});
