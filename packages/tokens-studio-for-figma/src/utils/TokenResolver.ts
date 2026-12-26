import { TokenResolver } from '@/core/resolution/TokenResolver';

export { TokenResolver };

// Compatibility entry point for one-shot callers. No state is shared between documents.
export const defaultTokenResolver = {
  setTokens: (tokens: ConstructorParameters<typeof TokenResolver>[0]) => new TokenResolver(tokens).resolveTokenValues(),
};
