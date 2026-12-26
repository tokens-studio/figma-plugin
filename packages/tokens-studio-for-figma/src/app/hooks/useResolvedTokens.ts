import { useMemo } from 'react';
import { TokenEngine, ResolutionContext, TokenSets } from '@/core';

export function useResolvedTokens(tokens: TokenSets, {
  usedSets, activeSet, overallConfig, serverValues,
}: ResolutionContext) {
  const engine = useMemo(() => new TokenEngine(), []);
  return useMemo(() => engine.resolve(tokens, {
    usedSets, activeSet, overallConfig, serverValues,
  }), [engine, tokens, usedSets, activeSet, overallConfig, serverValues]);
}
