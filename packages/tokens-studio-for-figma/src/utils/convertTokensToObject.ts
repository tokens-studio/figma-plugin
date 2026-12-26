import type { AnyTokenList } from '@/types/tokens';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { writeDocument, DocumentGroups } from '@/core/formats/document';

export default function convertTokensToObject(tokens: Record<string, AnyTokenList>, storeTokenIdInJsonEditor: boolean, format = TokenFormat.format, groups?: DocumentGroups) {
  return writeDocument({ sets: tokens, formats: {}, groups }, { format, keepIds: storeTokenIdInJsonEditor });
}
