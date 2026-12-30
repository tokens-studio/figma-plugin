import React from 'react';
import { render } from '@testing-library/react';
import { TokenTypes } from '@/constants/TokenTypes';
import { ResolveTokenValuesResult } from '@/utils/tokenHelpers';
import { TokensContext, createResolvedTokensMap, getResolvedToken } from './TokensContext';

const makeToken = (name: string, value: string): ResolveTokenValuesResult => ({
  name,
  value,
  rawValue: value,
  type: TokenTypes.SPACING,
} as ResolveTokenValuesResult);

describe('TokensContext helpers', () => {
  describe('createResolvedTokensMap', () => {
    it('indexes resolved tokens by name and preserves the first entry on duplicates', () => {
      const first = makeToken('spacing.sm', '8');
      const duplicate = makeToken('spacing.sm', '999');
      const second = makeToken('spacing.md', '16');

      const map = createResolvedTokensMap([
        first,
        undefined as unknown as ResolveTokenValuesResult,
        duplicate,
        second,
      ]);

      expect(map.size).toBe(2);
      expect(map.get('spacing.sm')).toBe(first);
      expect(map.get('spacing.md')).toBe(second);
    });
  });

  describe('getResolvedToken', () => {
    it('looks up tokens from resolvedTokensMap when present', () => {
      const token = makeToken('spacing.sm', '8');
      const resolvedTokens = [token];
      const resolvedTokensMap = createResolvedTokensMap(resolvedTokens);

      expect(getResolvedToken({ resolvedTokens, resolvedTokensMap }, 'spacing.sm')).toBe(token);
      expect(getResolvedToken({ resolvedTokens, resolvedTokensMap }, 'spacing.missing')).toBeUndefined();
    });

    it('falls back to scanning resolvedTokens when resolvedTokensMap is omitted', () => {
      const token = makeToken('spacing.lg', '24');
      const resolvedTokens = [token];

      expect(getResolvedToken({ resolvedTokens }, 'spacing.lg')).toBe(token);
      expect(getResolvedToken({ resolvedTokens }, 'spacing.missing')).toBeUndefined();
    });

    it('omits resolvedTokensMap on the default TokensContext so direct resolvedTokens mutation still falls back', () => {
      const brokenCard = {
        name: 'card',
        value: { fill: '{missing}', sizing: '4' },
        rawValue: { fill: '{missing}', sizing: '4' },
        type: TokenTypes.COMPOSITION,
        failedToResolve: true,
      } as ResolveTokenValuesResult;

      let defaultCtx: { resolvedTokens: ResolveTokenValuesResult[]; resolvedTokensMap?: Map<string, ResolveTokenValuesResult> } | undefined;
      const Consumer = () => {
        defaultCtx = React.useContext(TokensContext);
        return null;
      };

      render(React.createElement(Consumer));
      expect(defaultCtx?.resolvedTokensMap).toBeUndefined();

      try {
        defaultCtx!.resolvedTokens = [brokenCard];
        expect(getResolvedToken(defaultCtx!, 'card')).toBe(brokenCard);
      } finally {
        defaultCtx!.resolvedTokens = [];
      }
    });
  });
});
