import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { FigmaStorageProperty, FigmaStorageType } from './FigmaStorageProperty';
import { SharedPluginDataKeys } from '@/constants/SharedPluginDataKeys';
import { SharedPluginDataNamespaces } from '@/constants/SharedPluginDataNamespaces';
import { AnyTokenList } from '@/types/tokens';

export const ValuesProperty = new FigmaStorageProperty<Record<string, AnyTokenList>>(
  FigmaStorageType.SHARED_PLUGIN_DATA,
  `${SharedPluginDataNamespaces.TOKENS}/${SharedPluginDataKeys.tokens.values}`,
  (value) => compressToUTF16(JSON.stringify(value)),
  // Throws on damaged data, so that readSharedPluginData can look for the last save in other chunks
  (value, isCompressed) => JSON.parse(isCompressed ? decompressFromUTF16(value) : value),
);
