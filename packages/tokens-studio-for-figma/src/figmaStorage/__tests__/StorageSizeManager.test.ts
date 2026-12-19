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
});
