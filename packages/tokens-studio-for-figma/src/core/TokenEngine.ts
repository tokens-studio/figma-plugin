import type { UsedTokenSetsMap } from '@/types/UsedTokenSetsMap';
import type { TokenSets } from './formats/document';
import { mergeServerResolvedTokens, mergeTokenGroups } from './themes';
import { TokenResolver } from './resolution/TokenResolver';

export type ResolutionContext = {
  usedSets: UsedTokenSetsMap;
  overallConfig?: UsedTokenSetsMap;
  activeSet?: string;
  serverValues?: Record<string, string> | null;
};

// One session per consumer. Only local results are cached, so a Studio delta can be
// replaced or removed without changing the source document or the dependency graph.
export class TokenEngine {
  private resolver = new TokenResolver([]);

  public resolve(sets: TokenSets, {
    usedSets, overallConfig, activeSet, serverValues,
  }: ResolutionContext) {
    const merged = mergeTokenGroups(sets, usedSets, overallConfig, activeSet);
    return mergeServerResolvedTokens(this.resolver.updateTokens(merged), serverValues);
  }

  public references(name: string) {
    return this.resolver.dependencies.references(name);
  }

  public affectedBy(names: Iterable<string>) {
    return this.resolver.dependencies.affected(names);
  }
}
