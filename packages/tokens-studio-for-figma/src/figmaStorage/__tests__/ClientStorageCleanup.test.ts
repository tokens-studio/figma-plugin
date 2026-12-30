import { cleanupOldTokenPrefixes } from '../ClientStorageCleanup';

// Mock the Figma API
const mockKeysAsync = jest.fn();
const mockGetAsync = jest.fn();
const mockDeleteAsync = jest.fn();

// Mock the global figma object
global.figma = {
  clientStorage: {
    keysAsync: mockKeysAsync,
    getAsync: mockGetAsync,
    deleteAsync: mockDeleteAsync,
  },
} as any;

describe('ClientStorageCleanup', () => {
  beforeEach(() => {
    // Reset mocks
    mockKeysAsync.mockReset();
    mockGetAsync.mockReset();
    mockDeleteAsync.mockReset();
  });

  it('should delete keys from other prefixes', async () => {
    // Mock keys with the correct format
    mockKeysAsync.mockResolvedValue([
      'file123/tokens/values',
      'file123/tokens/themes',
      'file456/tokens/values',
      'file456/tokens/themes',
      'otherKey',
    ]);

    await cleanupOldTokenPrefixes('file123');

    // Should delete keys not starting with file123
    expect(mockDeleteAsync).toHaveBeenCalledTimes(2);
    expect(mockDeleteAsync).toHaveBeenCalledWith('file456/tokens/values');
    expect(mockDeleteAsync).toHaveBeenCalledWith('file456/tokens/themes');
  });

  it('should not delete keys that start with the current prefix', async () => {
    // Mock keys with the correct format
    mockKeysAsync.mockResolvedValue([
      'file123/tokens/values',
      'file123/tokens/themes',
      'file456/tokens/values',
    ]);

    await cleanupOldTokenPrefixes('file123');

    // Should not delete keys starting with file123
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('file123/tokens/values');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('file123/tokens/themes');
  });

  it('should handle empty storage', async () => {
    mockKeysAsync.mockResolvedValue([]);

    await cleanupOldTokenPrefixes('file123');
    expect(mockDeleteAsync).not.toHaveBeenCalled();
  });

  it('should only consider keys containing /tokens/', async () => {
    // Mock keys with the correct format
    mockKeysAsync.mockResolvedValue([
      'file123/tokens/values',
      'file456/tokens/themes',
      'file789/other/data',
      'randomKey',
    ]);

    await cleanupOldTokenPrefixes('file123');

    // Should only delete keys with /tokens/ pattern, not other keys
    expect(mockDeleteAsync).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsync).toHaveBeenCalledWith('file456/tokens/themes');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('file789/other/data');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('randomKey');
  });

  it('skips deleting other files that have unsaved changes (checkForChanges: true) while evicting clean old files', async () => {
    mockKeysAsync.mockResolvedValue([
      'fileCurrent/tokens/values',
      'fileCurrent/tokens/themes',
      'fileCleanOld/tokens/values',
      'fileCleanOld/tokens/themes',
      'fileCleanOld/tokens/checkForChanges',
      'fileUnsavedOld/tokens/values',
      'fileUnsavedOld/tokens/themes',
      'fileUnsavedOld/tokens/checkForChanges',
    ]);
    mockGetAsync.mockImplementation((key) => {
      if (key === 'fileCleanOld/tokens/checkForChanges') return Promise.resolve(false);
      if (key === 'fileUnsavedOld/tokens/checkForChanges') return Promise.resolve(true);
      return Promise.resolve(null);
    });

    await cleanupOldTokenPrefixes('fileCurrent');

    expect(mockDeleteAsync).toHaveBeenCalledTimes(3);
    expect(mockDeleteAsync).toHaveBeenCalledWith('fileCleanOld/tokens/values');
    expect(mockDeleteAsync).toHaveBeenCalledWith('fileCleanOld/tokens/themes');
    expect(mockDeleteAsync).toHaveBeenCalledWith('fileCleanOld/tokens/checkForChanges');

    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileCurrent/tokens/values');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileCurrent/tokens/themes');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileUnsavedOld/tokens/values');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileUnsavedOld/tokens/themes');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileUnsavedOld/tokens/checkForChanges');
  });

  it('also preserves other files when checkForChanges is stored as string "true"', async () => {
    mockKeysAsync.mockResolvedValue([
      'fileCurrent/tokens/values',
      'fileUnsavedString/tokens/values',
      'fileUnsavedString/tokens/checkForChanges',
      'fileClean/tokens/values',
    ]);
    mockGetAsync.mockImplementation((key) => {
      if (key === 'fileUnsavedString/tokens/checkForChanges') return Promise.resolve('true');
      return Promise.resolve(null);
    });

    await cleanupOldTokenPrefixes('fileCurrent');

    expect(mockDeleteAsync).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsync).toHaveBeenCalledWith('fileClean/tokens/values');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileUnsavedString/tokens/values');
    expect(mockDeleteAsync).not.toHaveBeenCalledWith('fileUnsavedString/tokens/checkForChanges');
  });
});
