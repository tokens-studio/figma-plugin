import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { FigmaStorageProperty, FigmaStorageType } from './FigmaStorageProperty';
import { SharedPluginDataKeys } from '@/constants/SharedPluginDataKeys';
import { SharedPluginDataNamespaces } from '@/constants/SharedPluginDataNamespaces';
import { attemptOrFallback } from '@/utils/attemptOrFallback';
import type { TokenChangeLog } from '@/types/TokenChangeLog';

export const TokenChangeLogProperty = new FigmaStorageProperty<TokenChangeLog>(
  FigmaStorageType.SHARED_PLUGIN_DATA,
  `${SharedPluginDataNamespaces.TOKENS}/${SharedPluginDataKeys.tokens.tokenChangeLog}`,
  (value) => compressToUTF16(JSON.stringify(value)),
  (value) => attemptOrFallback<TokenChangeLog | null>(() => {
    const parsed = JSON.parse(decompressFromUTF16(value) ?? '');
    return parsed?.version === 1 ? parsed : null;
  }, null),
);
