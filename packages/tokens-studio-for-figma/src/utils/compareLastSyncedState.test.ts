import compact from 'just-compact';
import { compareLastSyncedState } from './compareLastSyncedState';
import removeIdPropertyFromTokens from './removeIdPropertyFromTokens';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { TokenTypes } from '@/constants/TokenTypes';
import type { AnyTokenList } from '@/types/tokens';
import type { ThemeObjectsList } from '@/types';

describe('compareLastSyncedState', () => {
  const baseTokens: Record<string, AnyTokenList> = {
    global: [
      {
        name: 'color.primary',
        value: '#ff0000',
        type: TokenTypes.COLOR,
      },
    ],
  };
  const baseThemes: ThemeObjectsList = [
    {
      id: 'theme-1',
      name: 'Light',
      selectedTokenSets: {},
    },
  ];

  it('returns true when tokens, themes, and format match lastSyncedState without calling JSON.parse', () => {
    const parseSpy = jest.spyOn(JSON, 'parse');
    const lastSyncedState = JSON.stringify(
      compact([baseTokens, baseThemes, TokenFormatOptions.DTCG]),
      null,
      2,
    );

    expect(compareLastSyncedState(baseTokens, baseThemes, lastSyncedState, TokenFormatOptions.DTCG)).toBe(true);
    expect(parseSpy).not.toHaveBeenCalled();
    parseSpy.mockRestore();
  });

  it('ignores studio.tokens.id and $extensions.id when comparing against lastSyncedState', () => {
    const expectedTokens: Record<string, AnyTokenList> = {
      cleanBefore: [
        {
          name: 'color.before',
          value: '#111111',
          type: TokenTypes.COLOR,
        },
      ],
      dirtyFirst: [
        {
          name: 'color.keep-before',
          value: '#222222',
          type: TokenTypes.COLOR,
        },
        {
          name: 'color.studio-id',
          value: '#ff0000',
          type: TokenTypes.COLOR,
        },
        {
          name: 'color.ext-id',
          value: '#00ff00',
          type: TokenTypes.COLOR,
        },
        {
          name: 'color.keep-after',
          value: '#333333',
          type: TokenTypes.COLOR,
        },
      ],
      dirtySecond: [
        {
          name: 'color.empty-ext',
          value: '#444444',
          type: TokenTypes.COLOR,
        },
      ],
      cleanAfter: [
        {
          name: 'color.after',
          value: '#555555',
          type: TokenTypes.COLOR,
        },
      ],
    };
    const lastSyncedState = JSON.stringify(
      compact([expectedTokens, baseThemes, TokenFormatOptions.Legacy]),
      null,
      2,
    );
    const tokensWithIds: Record<string, AnyTokenList> = {
      cleanBefore: expectedTokens.cleanBefore,
      dirtyFirst: [
        expectedTokens.dirtyFirst[0],
        {
          ...expectedTokens.dirtyFirst[1],
          $extensions: {
            'studio.tokens': {
              id: 'generated-token-id',
            },
          },
        },
        {
          ...expectedTokens.dirtyFirst[2],
          $extensions: {
            id: 'top-level-extension-id',
          } as AnyTokenList[number]['$extensions'],
        },
        expectedTokens.dirtyFirst[3],
      ],
      dirtySecond: [
        {
          ...expectedTokens.dirtySecond[0],
          $extensions: {},
        },
      ],
      cleanAfter: expectedTokens.cleanAfter,
    };

    expect(compareLastSyncedState(tokensWithIds, baseThemes, lastSyncedState, TokenFormatOptions.Legacy)).toBe(true);
  });

  it('strips empty $extensions and empty studio.tokens objects to match removeTokenId behavior', () => {
    const lastSyncedState = JSON.stringify(
      compact([baseTokens, baseThemes, TokenFormatOptions.DTCG]),
      null,
      2,
    );
    const tokensWithEmptyExt: Record<string, AnyTokenList> = {
      global: [
        {
          name: 'color.primary',
          value: '#ff0000',
          type: TokenTypes.COLOR,
          $extensions: {
            'studio.tokens': {},
          },
        },
      ],
    };

    expect(compareLastSyncedState(tokensWithEmptyExt, baseThemes, lastSyncedState, TokenFormatOptions.DTCG)).toBe(true);
  });

  it.each([
    ['string', 'abc'],
    ['boolean true', true],
    ['number', 123],
  ])('handles primitive $extensions["studio.tokens"] (%s) without throwing and matches removeIdPropertyFromTokens', (_label, studioValue) => {
    const tokensWithPrimitiveStudio: Record<string, AnyTokenList> = {
      global: [
        {
          name: 'color.primary',
          value: '#ff0000',
          type: TokenTypes.COLOR,
          $extensions: {
            'studio.tokens': studioValue as unknown as Record<string, unknown>,
          },
        },
      ],
    };
    const expectedLastSyncedState = JSON.stringify(
      compact([removeIdPropertyFromTokens(tokensWithPrimitiveStudio), baseThemes, TokenFormatOptions.DTCG]),
      null,
      2,
    );

    expect(() => compareLastSyncedState(tokensWithPrimitiveStudio, baseThemes, expectedLastSyncedState, TokenFormatOptions.DTCG)).not.toThrow();
    expect(compareLastSyncedState(tokensWithPrimitiveStudio, baseThemes, expectedLastSyncedState, TokenFormatOptions.DTCG)).toBe(true);

    if (typeof studioValue !== 'string') {
      const baseLastSyncedState = JSON.stringify(
        compact([baseTokens, baseThemes, TokenFormatOptions.DTCG]),
        null,
        2,
      );
      expect(compareLastSyncedState(tokensWithPrimitiveStudio, baseThemes, baseLastSyncedState, TokenFormatOptions.DTCG)).toBe(true);
    }
  });

  it('preserves non-id $extensions fields like color modifiers during comparison', () => {
    const tokensWithModifier: Record<string, AnyTokenList> = {
      global: [
        {
          name: 'color.primary',
          value: '#ff0000',
          type: TokenTypes.COLOR,
          $extensions: {
            'studio.tokens': {
              modify: { type: 'alpha', value: '0.5', space: 'srgb' },
            },
          },
        },
      ],
    };
    const lastSyncedState = JSON.stringify(
      compact([tokensWithModifier, baseThemes, TokenFormatOptions.DTCG]),
      null,
      2,
    );

    expect(compareLastSyncedState(tokensWithModifier, baseThemes, lastSyncedState, TokenFormatOptions.DTCG)).toBe(true);
    expect(compareLastSyncedState(baseTokens, baseThemes, lastSyncedState, TokenFormatOptions.DTCG)).toBe(false);
  });

  it('returns false when tokens, themes, or format differ', () => {
    const lastSyncedState = JSON.stringify(
      compact([baseTokens, baseThemes, TokenFormatOptions.DTCG]),
      null,
      2,
    );
    const modifiedTokens: Record<string, AnyTokenList> = {
      global: [
        {
          name: 'color.primary',
          value: '#00ff00',
          type: TokenTypes.COLOR,
        },
      ],
    };

    expect(compareLastSyncedState(modifiedTokens, baseThemes, lastSyncedState, TokenFormatOptions.DTCG)).toBe(false);
    expect(compareLastSyncedState(baseTokens, [], lastSyncedState, TokenFormatOptions.DTCG)).toBe(false);
    expect(compareLastSyncedState(baseTokens, baseThemes, lastSyncedState, TokenFormatOptions.Legacy)).toBe(false);
  });

  it.each([
    ['empty string', ''],
    ['null', null as unknown as string],
    ['undefined', undefined as unknown as string],
    ['invalid JSON object', '{invalid'],
    ['invalid JSON array', '[invalid'],
    ['JSON null', 'null'],
    ['JSON false', 'false'],
    ['JSON object', '{}'],
  ])('returns false for %s lastSyncedState', (_label, invalidState) => {
    expect(compareLastSyncedState(baseTokens, baseThemes, invalidState, TokenFormatOptions.DTCG)).toBe(false);
  });
});
