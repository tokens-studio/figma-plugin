import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { FigmaStorageProperty, FigmaStorageType } from './FigmaStorageProperty';
import { SharedPluginDataKeys } from '@/constants/SharedPluginDataKeys';
import { SharedPluginDataNamespaces } from '@/constants/SharedPluginDataNamespaces';
import { attemptOrFallback } from '@/utils/attemptOrFallback';
import type { ExportRecord } from '@/types/FigmaWriteReceipt';

export const LastExportProperty = new FigmaStorageProperty<ExportRecord>(
  FigmaStorageType.SHARED_PLUGIN_DATA,
  `${SharedPluginDataNamespaces.TOKENS}/${SharedPluginDataKeys.tokens.lastExport}`,
  (value) => compressToUTF16(JSON.stringify(value)),
  (value) => attemptOrFallback<ExportRecord | null>(() => {
    const parsed = JSON.parse(decompressFromUTF16(value) ?? '');
    return parsed?.version === 1 ? parsed : null;
  }, null),
);
