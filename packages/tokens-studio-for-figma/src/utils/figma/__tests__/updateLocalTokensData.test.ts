import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { updateLocalTokensData } from '../updateLocalTokensData';
import { StorageProviderType } from '@/types/StorageType';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { TokenTypes } from '@/constants/TokenTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { ThemesProperty, ValuesProperty } from '@/figmaStorage';
import * as StorageSizeManager from '@/figmaStorage/StorageSizeManager';
import * as ClientStorageCleanup from '@/figmaStorage/ClientStorageCleanup';
import * as notifiers from '@/plugin/notifiers';
import { ClientStorageProperty } from '@/figmaStorage/ClientStorageProperty';
import {
  mockRootGetSharedPluginData,
  mockRootSetSharedPluginData,
  mockSetAsync,
  mockKeysAsync,
  mockGetAsync,
} from '../../../../tests/__mocks__/figmaMock';

jest.mock('lz-string', () => {
  const actual = jest.requireActual('lz-string');
  return {
    ...actual,
    compressToUTF16: jest.fn(actual.compressToUTF16),
    decompressFromUTF16: jest.fn(actual.decompressFromUTF16),
  };
});

describe('updateLocalTokensData', () => {
  const sharedDataStore = new Map<string, string>();

  beforeEach(() => {
    jest.clearAllMocks();
    sharedDataStore.clear();
    mockRootGetSharedPluginData.mockImplementation((ns: string, key: string) => sharedDataStore.get(`${ns}:${key}`) ?? '');
    mockRootSetSharedPluginData.mockImplementation((ns: string, key: string, value: string) => {
      sharedDataStore.set(`${ns}:${key}`, value);
    });
    mockKeysAsync.mockResolvedValue([]);
    mockGetAsync.mockResolvedValue(null);
    mockSetAsync.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('writes pre-compressed LOCAL tokens/themes directly without decompressing or recompressing, and skips unchanged writes', async () => {
    const tokens = {
      global: [
        { name: 'color.brand', value: '#ff0000', type: TokenTypes.COLOR },
      ],
    };
    const themes = [
      { id: 'light', name: 'Light', selectedTokenSets: { global: TokenSetStatus.ENABLED } },
    ];
    const actualCompress = jest.requireActual('lz-string').compressToUTF16;
    const compressedTokens = actualCompress(JSON.stringify(tokens));
    const compressedThemes = actualCompress(JSON.stringify(themes));

    const compressMock = compressToUTF16 as jest.Mock;
    const decompressMock = decompressFromUTF16 as jest.Mock;
    compressMock.mockClear();
    decompressMock.mockClear();

    const payload = {
      tokens,
      themes,
      compressedTokens,
      compressedThemes,
      usedTokenSets: { global: TokenSetStatus.ENABLED },
      activeTheme: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
      checkForChanges: false,
      collapsedTokenSets: [],
      tokenFormat: TokenFormatOptions.DTCG,
      storageProvider: StorageProviderType.LOCAL,
      storageSize: 128,
    };

    await updateLocalTokensData(payload);

    // Zero compression/decompression in plugin sandbox!
    expect(compressMock).not.toHaveBeenCalled();
    expect(decompressMock).not.toHaveBeenCalled();

    // Stored data must roundtrip identically via ValuesProperty.read / ThemesProperty.read
    expect(await ValuesProperty.read(figma.root, true)).toEqual(tokens);
    expect(await ThemesProperty.read(figma.root, true)).toEqual(themes);

    // Second call with identical compressed data should skip writing values/themes completely
    compressMock.mockClear();
    decompressMock.mockClear();
    mockRootSetSharedPluginData.mockClear();

    await updateLocalTokensData(payload);

    expect(compressMock).not.toHaveBeenCalled();
    expect(decompressMock).not.toHaveBeenCalled();
    const writtenKeys = mockRootSetSharedPluginData.mock.calls.map(([, key]) => key);
    expect(writtenKeys).not.toContain('values');
    expect(writtenKeys).not.toContain('themes');
  });

  it('updates LOCAL storage when compressed tokens change', async () => {
    const tokensV1 = {
      global: [{ name: 'color.brand', value: '#ff0000', type: TokenTypes.COLOR }],
    };
    const tokensV2 = {
      global: [{ name: 'color.brand', value: '#00ff00', type: TokenTypes.COLOR }],
    };
    const themes: any[] = [];
    const basePayload = {
      themes,
      compressedThemes: compressToUTF16(JSON.stringify(themes)),
      usedTokenSets: { global: TokenSetStatus.ENABLED },
      activeTheme: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
      checkForChanges: false,
      collapsedTokenSets: [],
      tokenFormat: TokenFormatOptions.DTCG,
      storageProvider: StorageProviderType.LOCAL,
      storageSize: 128,
    };

    await updateLocalTokensData({
      ...basePayload,
      tokens: tokensV1,
      compressedTokens: compressToUTF16(JSON.stringify(tokensV1)),
    });
    expect(await ValuesProperty.read(figma.root, true)).toEqual(tokensV1);

    await updateLocalTokensData({
      ...basePayload,
      tokens: tokensV2,
      compressedTokens: compressToUTF16(JSON.stringify(tokensV2)),
    });
    expect(await ValuesProperty.read(figma.root, true)).toEqual(tokensV2);
  });

  it('computes getStorageSize once per REMOTE batch and writes themes, values, and checkForChanges', async () => {
    const getStorageSizeSpy = jest.spyOn(StorageSizeManager, 'getStorageSize').mockResolvedValue(100);
    const cleanupSpy = jest.spyOn(ClientStorageCleanup, 'cleanupOldTokenPrefixes').mockResolvedValue(undefined);

    const tokens = {
      global: [{ name: 'color.brand', value: '#ff0000', type: TokenTypes.COLOR }],
    };
    const themes: any[] = [];
    const compressedTokens = compressToUTF16(JSON.stringify(tokens));
    const compressedThemes = compressToUTF16(JSON.stringify(themes));

    await updateLocalTokensData({
      tokens,
      themes,
      compressedTokens,
      compressedThemes,
      usedTokenSets: { global: TokenSetStatus.ENABLED },
      activeTheme: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
      checkForChanges: true,
      collapsedTokenSets: [],
      tokenFormat: TokenFormatOptions.DTCG,
      storageProvider: StorageProviderType.GITHUB,
      storageSize: 128,
    });

    expect(getStorageSizeSpy).toHaveBeenCalledTimes(1);
    expect(cleanupSpy).not.toHaveBeenCalled();
    expect(mockSetAsync).toHaveBeenCalledTimes(3);
  });

  it('cleans up old prefixes once when REMOTE batch exceeds SAFE_STORAGE_LIMIT', async () => {
    const getStorageSizeSpy = jest.spyOn(StorageSizeManager, 'getStorageSize').mockResolvedValue(StorageSizeManager.SAFE_STORAGE_LIMIT);
    const cleanupSpy = jest.spyOn(ClientStorageCleanup, 'cleanupOldTokenPrefixes').mockResolvedValue(undefined);

    const compressedTokens = compressToUTF16(JSON.stringify({ global: [{ name: 'a', value: '1', type: TokenTypes.OTHER }] }));
    const compressedThemes = compressToUTF16(JSON.stringify([]));

    await updateLocalTokensData({
      tokens: { global: [{ name: 'a', value: '1', type: TokenTypes.OTHER }] },
      themes: [],
      compressedTokens,
      compressedThemes,
      usedTokenSets: { global: TokenSetStatus.ENABLED },
      activeTheme: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
      checkForChanges: false,
      collapsedTokenSets: [],
      tokenFormat: TokenFormatOptions.DTCG,
      storageProvider: StorageProviderType.GITHUB,
      storageSize: 128,
    });

    expect(getStorageSizeSpy).toHaveBeenCalledTimes(1);
    expect(cleanupSpy).toHaveBeenCalledTimes(1);
    expect(mockSetAsync).toHaveBeenCalledTimes(3);
  });

  it('does not notify UI when REMOTE clientStorage cache writes succeed', async () => {
    const notifyUISpy = jest.spyOn(notifiers, 'notifyUI').mockImplementation(() => {});
    jest.spyOn(StorageSizeManager, 'getStorageSize').mockResolvedValue(100);

    await updateLocalTokensData({
      tokens: { global: [{ name: 'a', value: '1', type: TokenTypes.OTHER }] },
      themes: [],
      compressedTokens: compressToUTF16(JSON.stringify({ global: [{ name: 'a', value: '1', type: TokenTypes.OTHER }] })),
      compressedThemes: compressToUTF16(JSON.stringify([])),
      usedTokenSets: { global: TokenSetStatus.ENABLED },
      activeTheme: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
      checkForChanges: false,
      collapsedTokenSets: [],
      tokenFormat: TokenFormatOptions.DTCG,
      storageProvider: StorageProviderType.GITHUB,
      storageSize: 128,
    });

    expect(notifyUISpy).not.toHaveBeenCalled();
  });

  it.each(['values', 'themes'] as const)('notifies UI with an error when REMOTE %s cache write fails', async (failingKey) => {
    const notifyUISpy = jest.spyOn(notifiers, 'notifyUI').mockImplementation(() => {});
    jest.spyOn(StorageSizeManager, 'getStorageSize').mockResolvedValue(100);
    jest.spyOn(ClientStorageProperty, 'write').mockImplementation(async (key: string) => key !== failingKey);

    await updateLocalTokensData({
      tokens: { global: [{ name: 'a', value: '1', type: TokenTypes.OTHER }] },
      themes: [],
      compressedTokens: compressToUTF16(JSON.stringify({ global: [{ name: 'a', value: '1', type: TokenTypes.OTHER }] })),
      compressedThemes: compressToUTF16(JSON.stringify([])),
      usedTokenSets: { global: TokenSetStatus.ENABLED },
      activeTheme: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
      checkForChanges: true,
      collapsedTokenSets: [],
      tokenFormat: TokenFormatOptions.DTCG,
      storageProvider: StorageProviderType.GITHUB,
      storageSize: 128,
    });

    expect(notifyUISpy).toHaveBeenCalledWith(
      'Failed to save tokens to local cache. Push your changes to avoid losing them.',
      { error: true },
    );
  });
});
