import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { FigmaStorageProperty, FigmaStorageType } from './FigmaStorageProperty';
import { SharedPluginDataKeys } from '@/constants/SharedPluginDataKeys';
import { SharedPluginDataNamespaces } from '@/constants/SharedPluginDataNamespaces';
import { ThemeObjectsList } from '@/types';

export const ThemesProperty = new FigmaStorageProperty<ThemeObjectsList>(
  FigmaStorageType.SHARED_PLUGIN_DATA,
  `${SharedPluginDataNamespaces.TOKENS}/${SharedPluginDataKeys.tokens.themes}`,
  (value) => compressToUTF16(JSON.stringify(value)),
  // Throws on damaged data, so that readSharedPluginData can look for the last save in other chunks
  (value, isCompressed) => {
    const themes = JSON.parse(isCompressed ? decompressFromUTF16(value) : value);
    return isCompressed || Array.isArray(themes) ? themes : [];
  },
);
