import { getStorageSize } from '../StorageSizeManager';
import { ClientStorageProperty } from '../ClientStorageProperty';
import { mockGetAsync, mockKeysAsync, mockSetAsync } from '../../../tests/__mocks__/figmaMock';

describe('StorageSizeManager', () => {
  beforeEach(() => {
    // Reset mocks
    mockKeysAsync.mockReset();
    mockGetAsync.mockReset();
    mockSetAsync.mockReset();
  });

  it('should calculate storage size correctly', async () => {
    // Mock keys
    mockKeysAsync.mockResolvedValue([
      'file123/tokens/values',
      'file123/tokens/themes',
      'file456/tokens/values',
      'otherKey',
    ]);

    // Mock values with different sizes
    mockGetAsync.mockImplementation((key) => {
      if (key === 'file123/tokens/values') return Promise.resolve('a'.repeat(100));
      if (key === 'file123/tokens/themes') return Promise.resolve('b'.repeat(50));
      if (key === 'file456/tokens/values') return Promise.resolve('c'.repeat(200));
      return Promise.resolve(null);
    });

    const size = await getStorageSize();
    // Expected: (100 + 50 + 200) * 2 = 700 bytes
    expect(size).toBe(700);
    expect(mockKeysAsync).toHaveBeenCalledTimes(1);
    expect(mockGetAsync).toHaveBeenCalledTimes(3);
  });

  it('reads all /tokens/ keys in parallel and ignores non-string values like boolean checkForChanges', async () => {
    mockKeysAsync.mockResolvedValue([
      'file123/tokens/values',
      'file123/tokens/themes',
      'file123/tokens/checkForChanges',
    ]);

    const resolvers: Array<() => void> = [];
    mockGetAsync.mockImplementation((key) => new Promise((resolve) => {
      resolvers.push(() => {
        if (key === 'file123/tokens/values') resolve('a'.repeat(10));
        else if (key === 'file123/tokens/themes') resolve('b'.repeat(5));
        else if (key === 'file123/tokens/checkForChanges') resolve(true);
        else resolve(null);
      });
    }));

    const sizePromise = getStorageSize();
    // Flush keysAsync microtask
    await Promise.resolve();

    // All 3 getAsync calls should already be in-flight simultaneously (Promise.all)
    expect(mockGetAsync).toHaveBeenCalledTimes(3);
    expect(resolvers).toHaveLength(3);

    resolvers.forEach((resolve) => resolve());
    const size = await sizePromise;
    expect(size).toBe(30);
  });

  it('skips getStorageSize scan when ClientStorageProperty writes checkForChanges', async () => {
    mockSetAsync.mockResolvedValue(undefined);

    const written = await ClientStorageProperty.write(
      'checkForChanges',
      'file123',
      true as unknown as string,
    );

    expect(written).toBe(true);
    expect(mockKeysAsync).not.toHaveBeenCalled();
    expect(mockGetAsync).not.toHaveBeenCalled();
    expect(mockSetAsync).toHaveBeenCalledWith('file123/tokens/checkForChanges', true);
  });

  it('evicts clean old file caches over 4MB limit while preserving current file and old file with unsaved changes', async () => {
    // 1.5MB UTF-16 string (750k chars * 2 bytes = 1.5MB)
    const largeCache = 'x'.repeat(750 * 1024);
    const store = new Map<string, unknown>([
      ['fileCurrent/tokens/values', largeCache],
      ['fileCleanOld/tokens/values', largeCache],
      ['fileCleanOld/tokens/themes', 'themes-clean'],
      ['fileCleanOld/tokens/checkForChanges', false],
      ['fileUnsavedOld/tokens/values', largeCache],
      ['fileUnsavedOld/tokens/themes', 'themes-unsaved'],
      ['fileUnsavedOld/tokens/checkForChanges', true],
    ]);

    mockKeysAsync.mockImplementation(() => Promise.resolve(Array.from(store.keys())));
    mockGetAsync.mockImplementation((key: string) => Promise.resolve(store.get(key)));
    mockSetAsync.mockImplementation((key: string, value: unknown) => {
      store.set(key, value);
      return Promise.resolve();
    });
    const mockDeleteAsync = jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    });
    const originalDeleteAsync = figma.clientStorage.deleteAsync;
    figma.clientStorage.deleteAsync = mockDeleteAsync;

    try {
      const nextValue = 'y'.repeat(750 * 1024);
      const written = await ClientStorageProperty.write('values', 'fileCurrent', nextValue);

      expect(written).toBe(true);
      // Clean old file is evicted
      expect(store.has('fileCleanOld/tokens/values')).toBe(false);
      expect(store.has('fileCleanOld/tokens/themes')).toBe(false);
      expect(store.has('fileCleanOld/tokens/checkForChanges')).toBe(false);
      // Current file is updated and preserved
      expect(store.get('fileCurrent/tokens/values')).toBe(nextValue);
      // Unsaved old file is completely preserved
      expect(store.get('fileUnsavedOld/tokens/values')).toBe(largeCache);
      expect(store.get('fileUnsavedOld/tokens/themes')).toBe('themes-unsaved');
      expect(store.get('fileUnsavedOld/tokens/checkForChanges')).toBe(true);
    } finally {
      figma.clientStorage.deleteAsync = originalDeleteAsync;
    }
  });
});
