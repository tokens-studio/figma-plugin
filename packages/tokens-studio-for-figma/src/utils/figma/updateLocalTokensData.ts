import pjs from '../../../package.json';
import { ThemeObjectsList, UsedTokenSetsMap } from '@/types';
import { AnyTokenList } from '@/types/tokens';
import {
  ActiveThemeProperty,
  ThemesProperty, TokenFormatProperty, UpdatedAtProperty, UsedTokenSetProperty, ValuesProperty, VersionProperty, IsCompressedProperty,
} from '@/figmaStorage';
import { CollapsedTokenSetsProperty } from '@/figmaStorage/CollapsedTokenSetsProperty';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { StorageProviderType } from '@/types/StorageType';
import { ClientStorageProperty } from '@/figmaStorage/ClientStorageProperty';
import { cleanupOldTokenPrefixes } from '@/figmaStorage/ClientStorageCleanup';
import { getStorageSize, SAFE_STORAGE_LIMIT } from '@/figmaStorage/StorageSizeManager';
import { getUTF16StringSize } from '@/utils/getUTF16StringSize';
import { notifyUI } from '@/plugin/notifiers';
import { getFileKey } from '../../plugin/helpers';

type Payload = {
  tokens: Record<string, AnyTokenList>
  themes: ThemeObjectsList
  compressedTokens: string
  compressedThemes: string
  usedTokenSets: UsedTokenSetsMap
  activeTheme: Record<string, string>
  updatedAt: string
  checkForChanges: boolean
  collapsedTokenSets: string[]
  tokenFormat: TokenFormatOptions
  storageProvider: StorageProviderType
  storageSize: number
};

export async function updateLocalTokensData(payload: Payload) {
  await VersionProperty.write(pjs.version);
  // Check storage size and storage method
  if (payload.storageProvider === StorageProviderType.LOCAL) {
    await IsCompressedProperty.write(true);

    // Only write themes if they've changed
    if (payload.compressedThemes) {
      const currentCompressedThemes = await ThemesProperty.readRaw(figma.root);
      if (currentCompressedThemes !== payload.compressedThemes) {
        await ThemesProperty.writeRaw(payload.compressedThemes, figma.root);
      }
    } else {
      const currentThemes = await ThemesProperty.read(figma.root, true);
      const themesChanged = !currentThemes || JSON.stringify(currentThemes) !== JSON.stringify(payload.themes);
      if (themesChanged) {
        await ThemesProperty.write(payload.themes);
      }
    }

    // Only write values if they've changed
    if (payload.compressedTokens) {
      const currentCompressedValues = await ValuesProperty.readRaw(figma.root);
      if (currentCompressedValues !== payload.compressedTokens) {
        await ValuesProperty.writeRaw(payload.compressedTokens, figma.root);
      }
    } else {
      const currentValues = await ValuesProperty.read(figma.root, true);
      const valuesChanged = !currentValues || JSON.stringify(currentValues) !== JSON.stringify(payload.tokens);
      if (valuesChanged) {
        await ValuesProperty.write(payload.tokens);
      }
    }
  } else {
    const fileKey = await getFileKey();
    const themesSize = typeof payload.compressedThemes === 'string' ? getUTF16StringSize(payload.compressedThemes) : 0;
    const tokensSize = typeof payload.compressedTokens === 'string' ? getUTF16StringSize(payload.compressedTokens) : 0;
    const currentSize = await getStorageSize();

    if (currentSize + themesSize + tokensSize > SAFE_STORAGE_LIMIT) {
      await cleanupOldTokenPrefixes(fileKey);
    }

    const [themesSaved, valuesSaved] = await Promise.all([
      ClientStorageProperty.write('themes', fileKey, payload.compressedThemes, { skipSizeCheck: true }),
      ClientStorageProperty.write('values', fileKey, payload.compressedTokens, { skipSizeCheck: true }),
      ClientStorageProperty.write('checkForChanges', fileKey, payload.checkForChanges as unknown as string, { skipSizeCheck: true }),
    ]);
    if (!themesSaved || !valuesSaved) {
      notifyUI('Failed to save tokens to local cache. Push your changes to avoid losing them.', { error: true });
    }
  }
  await UsedTokenSetProperty.write(payload.usedTokenSets);
  await UpdatedAtProperty.write(payload.updatedAt);
  await ActiveThemeProperty.write(payload.activeTheme);
  await CollapsedTokenSetsProperty.write(payload.collapsedTokenSets);
  await TokenFormatProperty.write(payload.tokenFormat);
}
