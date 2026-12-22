import type { AnyTokenList } from '@/types/tokens';
import type { SetTokenDataPayload } from '@/types/payloads';
import removeTokenId from './removeTokenId';

export default function removeIdPropertyFromTokens(tokens: SetTokenDataPayload['values']): Record<string, AnyTokenList> {
  return Object.fromEntries(Object.entries(tokens).map(([set, list]) => [set, list.map(removeTokenId)]));
}
