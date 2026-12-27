import type { TokenFormatOptions } from '@/core/formats/keys';
import type { AnyTokenList } from '@/types/tokens';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { writeDocument, DocumentGroups } from '@/core/formats/document';

export default function convertTokensToObject(tokens: Record<string, AnyTokenList>, storeTokenIdInJsonEditor: boolean, format = TokenFormat.format, groups?: DocumentGroups, formats?: Record<string, TokenFormatOptions>) {
  return writeDocument({ sets: tokens, formats: formats ?? {}, groups }, { keepIds: storeTokenIdInJsonEditor }, format);
}
