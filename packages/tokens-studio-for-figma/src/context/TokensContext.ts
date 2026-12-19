import { createContext } from 'react';
import { ResolveTokenValuesResult } from '@/utils/tokenHelpers';

export type TokensContextValue = {
  resolvedTokens: ResolveTokenValuesResult[];
  resolvedTokensMap?: Map<string, ResolveTokenValuesResult>;
};

export function createResolvedTokensMap(
  resolvedTokens: ResolveTokenValuesResult[],
): Map<string, ResolveTokenValuesResult> {
  const map = new Map<string, ResolveTokenValuesResult>();
  for (let i = 0; i < resolvedTokens.length; i += 1) {
    const token = resolvedTokens[i];
    if (token && !map.has(token.name)) {
      map.set(token.name, token);
    }
  }
  return map;
}

export function getResolvedToken(
  tokensContext: TokensContextValue,
  name: string,
): ResolveTokenValuesResult | undefined {
  if (tokensContext.resolvedTokensMap) {
    return tokensContext.resolvedTokensMap.get(name);
  }
  return tokensContext.resolvedTokens.find((t) => t.name === name);
}

export const TokensContext = createContext<TokensContextValue>({
  resolvedTokens: [],
  resolvedTokensMap: new Map(),
});
