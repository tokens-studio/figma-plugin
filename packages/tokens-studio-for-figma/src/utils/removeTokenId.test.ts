import removeTokenId from './removeTokenId';
import { TokenTypes } from '@/constants/TokenTypes';
import type { SingleToken } from '@/types/tokens';

describe('removeTokenId', () => {
  const baseToken: SingleToken = {
    name: 'color.primary',
    value: '#ff0000',
    type: TokenTypes.COLOR,
  };

  it('returns the original token when shouldRemove is false or $extensions is absent', () => {
    const tokenWithId: SingleToken = {
      ...baseToken,
      $extensions: {
        'studio.tokens': {
          id: 'token-id',
        },
      },
    };

    expect(removeTokenId(tokenWithId, false)).toBe(tokenWithId);
    expect(removeTokenId(baseToken, true)).toBe(baseToken);
  });

  it('removes studio.tokens.id and deletes empty studio.tokens and $extensions', () => {
    const token: SingleToken = {
      ...baseToken,
      $extensions: {
        'studio.tokens': {
          id: 'token-id',
        },
      },
    };

    expect(removeTokenId(token, true)).toEqual(baseToken);
  });

  it('preserves other studio.tokens fields when removing studio.tokens.id', () => {
    const token: SingleToken = {
      ...baseToken,
      $extensions: {
        'studio.tokens': {
          id: 'token-id',
          modify: {
            type: 'alpha',
            value: '0.5',
            space: 'srgb',
          },
        },
      },
    };

    expect(removeTokenId(token, true)).toEqual({
      ...baseToken,
      $extensions: {
        'studio.tokens': {
          modify: {
            type: 'alpha',
            value: '0.5',
            space: 'srgb',
          },
        },
      },
    });
  });

  it('removes top-level $extensions.id while preserving other $extensions keys', () => {
    const tokenWithOnlyId = {
      ...baseToken,
      $extensions: {
        id: 'top-level-id',
      },
    } as unknown as SingleToken;

    expect(removeTokenId(tokenWithOnlyId, true)).toEqual(baseToken);

    const tokenWithOtherExt = {
      ...baseToken,
      $extensions: {
        id: 'top-level-id',
        'custom.vendor': { flag: true },
      },
    } as unknown as SingleToken;

    expect(removeTokenId(tokenWithOtherExt, true)).toEqual({
      ...baseToken,
      $extensions: {
        'custom.vendor': { flag: true },
      },
    });
  });
});
