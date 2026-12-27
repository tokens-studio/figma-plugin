import type { DocumentGroups } from '@/core/formats/document';
import type { AnyTokenList } from '@/types/tokens';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { groupTypePath, writeTokenSet } from '@/core/formats/write';

export { reorderDeprecatedLast } from '@/core/formats/write';

export function getGroupTypeName(tokenName: string, groupLevel: number) {
  return groupTypePath(tokenName, groupLevel, TokenFormat.format);
}

export default function stringifyTokens(
  tokens: Record<string, AnyTokenList>,
  activeTokenSet: string,
  storeTokenIdInJsonEditor = false,
  format = TokenFormat.format,
  groups?: DocumentGroups,
) {
  const result = writeTokenSet(tokens[activeTokenSet] ?? [], {
    format, keepIds: storeTokenIdInJsonEditor, target: 'editor', groups: groups?.[activeTokenSet],
  });
  return JSON.stringify(result, null, 2);
}
