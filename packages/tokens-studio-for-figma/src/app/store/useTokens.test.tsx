import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { resolvedToken, makeToken } from '@/utils/test/tokens';
import { TokenTypes } from '@/constants/TokenTypes';
import { BoxShadowTypes } from '@/constants/BoxShadowTypes';
import useTokens from './useTokens';
import { AnyTokenList, SingleToken } from '@/types/tokens';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes, GetThemeInfoMessageResult } from '@/types/AsyncMessages';
import {
  createStyles, renameStyles, removeStyles, removeVariables,
} from '@/plugin/asyncMessageHandlers';
import { AllTheProviders, createMockStore, resetStore } from '../../../tests/config/setupTest';
import { store } from '../store';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { UpdateMode } from '@/constants/UpdateMode';
import { NodeInfo } from '@/types/NodeInfo';
import { Properties } from '@/constants/Properties';
import { INTERNAL_THEMES_NO_GROUP } from '@/constants/InternalTokenGroup';
import { TokensContext } from '@/context';
import { defaultTokenValueRetriever } from '@/plugin/TokenValueRetriever';
import { ExportTokenSet } from '@/types/ExportTokenSet';

type GetFormattedTokensOptions = {
  includeAllTokens: boolean;
  includeParent: boolean;
  expandTypography: boolean;
  expandShadow: boolean;
  expandComposition: boolean;
  expandBorder: boolean;
};

const resolvedTokens: AnyTokenList = [
  resolvedToken('size.6', TokenTypes.SIZING, '2', '2'),
  resolvedToken('size.alias', TokenTypes.SIZING, '2', '{size.6}'),
  resolvedToken('color.slate.50', TokenTypes.COLOR, '#f8fafc', '#f8fafc'),
  resolvedToken('color.alias', TokenTypes.COLOR, '#f8fafc', '{color.slate.50}'),
  resolvedToken('border-radius.0', TokenTypes.BORDER_RADIUS, '64px', '64px'),
  resolvedToken('border-radius.alias', TokenTypes.BORDER_RADIUS, '64px', '{border-radius.0}'),
  resolvedToken('opacity.10', TokenTypes.OPACITY, '10%', '10%'),
  resolvedToken('opacity.alias', TokenTypes.OPACITY, '{opacity.10}', '10%'),
  {
    name: 'typography.headlines.small',
    type: TokenTypes.TYPOGRAPHY,
    value: {
      fontFamily: 'Inter',
      fontWeight: 'Regular',
      lineHeight: 'AUTO',
      fontSize: '14',
      letterSpacing: '0%',
      paragraphSpacing: '0',
      textDecoration: 'none',
      textCase: 'none',
    },
    rawValue: {
      fontFamily: 'Inter',
      fontWeight: 'Regular',
      lineHeight: 'AUTO',
      fontSize: '14',
      letterSpacing: '0%',
      paragraphSpacing: '0',
      textDecoration: 'none',
      textCase: 'none',
    },
    resolvedValueWithReferences: {
      fontFamily: 'Inter',
      fontWeight: 'Regular',
      lineHeight: 'AUTO',
      fontSize: '14',
      letterSpacing: '0%',
      paragraphSpacing: '0',
      textDecoration: 'none',
      textCase: 'none',
    },
  },
  {
    name: 'typography.alias',
    type: TokenTypes.TYPOGRAPHY,
    value: {
      fontFamily: 'Inter',
      fontWeight: 'Regular',
      lineHeight: 'AUTO',
      fontSize: '14',
      letterSpacing: '0%',
      paragraphSpacing: '0',
      textDecoration: 'none',
      textCase: 'none',
    },
    rawValue: '{typography.headlines.small}',
    resolvedValueWithReferences: {
      fontFamily: 'Inter',
      fontWeight: 'Regular',
      lineHeight: 'AUTO',
      fontSize: '14',
      letterSpacing: '0%',
      paragraphSpacing: '0',
      textDecoration: 'none',
      textCase: 'none',
    },
  },
  resolvedToken('font-family.serif', TokenTypes.FONT_FAMILIES, 'IBM Plex Serif', 'IBM Plex Serif'),
  resolvedToken('font-family.alias', TokenTypes.FONT_FAMILIES, 'IBM Plex Serif', '{font-family.serif}'),
  resolvedToken('line-height.1', TokenTypes.LINE_HEIGHTS, '130%', '130%'),
  resolvedToken('line-height.alias', TokenTypes.LINE_HEIGHTS, '130%', '{line-height.1}'),
  {
    name: 'typography.headlines.boxshadow',
    type: TokenTypes.BOX_SHADOW,
    value: {
      x: '2',
      y: '2',
      blur: '2',
      spread: '2',
      color: '#000000',
      type: BoxShadowTypes.DROP_SHADOW,
    },
    rawValue: {
      x: '2',
      y: '2',
      blur: '2',
      spread: '2',
      color: '#000000',
      type: BoxShadowTypes.DROP_SHADOW,
    },
    resolvedValueWithReferences: {
      x: '2',
      y: '2',
      blur: '2',
      spread: '2',
      color: '#000000',
      type: BoxShadowTypes.DROP_SHADOW,
    },
  },
  {
    name: 'typography.boxshadow.alias',
    type: TokenTypes.BOX_SHADOW,
    value: {
      x: 2,
      y: 2,
      blur: 2,
      spread: 2,
      color: '#000000',
      type: BoxShadowTypes.DROP_SHADOW,
    },
    rawValue: '{typography.headlines.boxshadow}',
    resolvedValueWithReferences: {
      x: 2,
      y: 2,
      blur: 2,
      spread: 2,
      color: '#000000',
      type: BoxShadowTypes.DROP_SHADOW,
    },
  },
  resolvedToken('font-weight.regular', TokenTypes.FONT_WEIGHTS, 'Regular', 'Regular'),
  resolvedToken('font-weight.alias', TokenTypes.FONT_WEIGHTS, 'Regular', '{font-weight.regular}'),
  resolvedToken('font-style.normal', TokenTypes.OTHER, 'normal', 'normal'),
  resolvedToken('font-style.alias', TokenTypes.OTHER, 'normal', '{font-style.normal}'),
];

const mockConfirm = jest.fn();
const mockPullStylesHandler = jest.fn(async () => {});
const mockRemapTokensHandler = jest.fn(async () => {});
const mockRemoveTokensByValueHandler = jest.fn(async () => {});
jest.mock('../hooks/useConfirm', () => ({
  __esModule: true,
  default: () => ({
    confirm: mockConfirm,
  }),
}));

describe('useToken test', () => {
  const mockStore = createMockStore({});
  let { result } = renderHook(() => useTokens(), {
    wrapper: AllTheProviders,
  });

  beforeEach(() => {
    resetStore();
    result = renderHook(() => useTokens(), {
      wrapper: ({ children }: { children?: React.ReactNode }) => <Provider store={mockStore}>{children}</Provider>,
    }).result;
  });

  it('getTokenValue test', () => {
    resolvedTokens.forEach((token) => {
      expect(result.current.getTokenValue(token.name, resolvedTokens)).toBe(token);
    });
  });

  it('isAlias test', () => {
    const aliasToken: SingleToken = makeToken('color.alias', TokenTypes.COLOR, '{color.slate.50}');
    const token: SingleToken = makeToken('color.alias', TokenTypes.COLOR, '#0033ff');
    expect(result.current.isAlias(aliasToken, resolvedTokens)).toBe(true);
    expect(result.current.isAlias(token, resolvedTokens)).toBe(false);
  });

  it('getFormattedTokens test', () => {
    const opts: GetFormattedTokensOptions = {
      includeAllTokens: false,
      includeParent: false,
      expandTypography: false,
      expandShadow: false,
      expandComposition: false,
      expandBorder: false,
    };
    expect(result.current.getFormattedTokens(opts)).toBeTruthy();
  });

  it('getStringTokens test', () => {
    expect(result.current.getStringTokens()).toBeTruthy();
  });

  it('pullStyles test', async () => {
    mockConfirm.mockImplementation(() => Promise.resolve(['textStyles', 'colorStyles', 'effectStyles']));
    await act(async () => {
      await result.current.pullStyles();
    });
    await expect(result.current.pullStyles()).resolves.not.toThrow();
  });

  it('should send message to pull styles from figma', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    mockConfirm.mockImplementation(() => Promise.resolve({
      data: ['textStyles', 'colorStyles', 'effectStyles'],
    }));
    await act(async () => {
      await result.current.pullStyles();
    });
    expect(messageSpy).toBeCalledWith({
      type: AsyncMessageTypes.PULL_STYLES,
      styleTypes: {
        textStyles: true,
        colorStyles: true,
        effectStyles: true,
      },
    });
  });

  it('handleJSONUpdate test', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    await act(async () => {
      result.current.handleJSONUpdate(JSON.stringify({
        global: {
          red: {
            value: '#ff0000',
            type: 'color',
          },
        },
      }));
    });

    expect(messageSpy).toBeCalledWith(expect.objectContaining({
      type: AsyncMessageTypes.UPDATE,
    }));
  });

  it('removeTokensByValue test', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    const data = [
      {
        property: Properties.fill,
        nodes: [
          {
            id: '12',
            type: 'RECTANGLE',
          } as NodeInfo,
        ],
      },
    ];
    await act(async () => {
      await result.current.removeTokensByValue(data);
    });

    expect(messageSpy).toBeCalledWith({
      type: AsyncMessageTypes.REMOVE_TOKENS_BY_VALUE,
      tokensToRemove: data,
    });
  });

  it('handleRemap test', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    await act(async () => {
      await result.current.handleRemap(TokenTypes.SIZING, 'sizing.small', 'sizing.sm', [
        { name: 'sizing.small', value: 3, type: TokenTypes.SIZING },
      ]);
    });

    expect(messageSpy).toBeCalledWith({
      type: AsyncMessageTypes.REMAP_TOKENS,
      category: TokenTypes.SIZING,
      oldName: 'sizing.small',
      newName: 'sizing.sm',
      updateMode: UpdateMode.SELECTION,
      tokens: [{ name: 'sizing.small', value: 3, type: TokenTypes.SIZING }],
      settings: store.getState().settings,
    });
  });

  it('remapToken test', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    await act(async () => {
      await result.current.remapToken('oldName', 'newName', UpdateMode.SELECTION);
    });

    expect(messageSpy).toBeCalledWith({
      type: AsyncMessageTypes.REMAP_TOKENS,
      oldName: 'oldName',
      newName: 'newName',
      updateMode: UpdateMode.SELECTION,
    });
  });

  it('remapTokensInGroup', async () => {
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    mockConfirm.mockImplementation(() => Promise.resolve({ data: ['selection'], result: true }));
    const mockTokensToRename = [
      {
        oldName: 'old.padding-start',
        newName: 'new.padding-start',
      },
    ];
    await act(async () => {
      await result.current.remapTokensInGroup({
        oldGroupName: 'old.',
        newGroupName: 'new.',
        tokensToRename: mockTokensToRename,
      });
    });
    expect(messageSpy).toBeCalledWith({
      type: AsyncMessageTypes.BULK_REMAP_TOKENS,
      oldName: 'old.padding-start',
      newName: 'new.padding-start',
      updateMode: UpdateMode.SELECTION,
      useRegex: false,
    });
  });

  describe('createStylesFromTokens', () => {
    const tokenMockStore = createMockStore({
      tokenState: {
        usedTokenSet: { global: TokenSetStatus.ENABLED, light: TokenSetStatus.ENABLED },
        activeTheme: {
          [INTERNAL_THEMES_NO_GROUP]: 'light',
        },
        themes: [
          {
            id: 'light',
            name: 'Light',
            selectedTokenSets: {},
            $figmaStyleReferences: {},
          },
        ],
        tokens: {
          global: [
            { name: 'white', value: '#ffffff', type: TokenTypes.COLOR },
            { name: 'headline', value: { fontFamily: 'Inter', fontWeight: 'Bold' }, type: TokenTypes.TYPOGRAPHY },
            { name: 'shadow', value: '{shadows.default}', type: TokenTypes.BOX_SHADOW },
          ],
          light: [{ name: 'bg.default', value: '#ffffff', type: TokenTypes.COLOR }],
        },
      },
    });
    beforeEach(() => {
      resetStore();
      result = renderHook(() => useTokens(), {
        wrapper: ({ children }: { children?: React.ReactNode }) => (
          <Provider store={tokenMockStore}>{children}</Provider>
        ),
      }).result;
    });
    const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
    const runAfter: (() => void)[] = [];
    runAfter.push(AsyncMessageChannel.ReactInstance.connect());
    runAfter.push(AsyncMessageChannel.PluginInstance.connect());
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_TOKENS_BY_VALUE, mockRemoveTokensByValueHandler);
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMAP_TOKENS, mockRemapTokensHandler);
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.PULL_STYLES, mockPullStylesHandler);
    AsyncMessageChannel.ReactInstance.handle(
      AsyncMessageTypes.GET_THEME_INFO,
      async (): Promise<GetThemeInfoMessageResult> => ({
        type: AsyncMessageTypes.GET_THEME_INFO,
        activeTheme: {},
        themes: [],
      }),
    );
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREATE_STYLES, createStyles);
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RENAME_STYLES, renameStyles);
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_STYLES, removeStyles);
    AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_VARIABLES, removeVariables);

    it('creates all styles', async () => {
      const tokens = [
        {
          internal__Parent: 'global',
          name: 'white',
          rawValue: '#ffffff',
          type: 'color',
          value: '#ffffff',
        },
        {
          internal__Parent: 'global',
          name: 'headline',
          rawValue: {
            fontFamily: 'Inter',
            fontWeight: 'Bold',
          },
          resolvedValueWithReferences: {
            fontFamily: 'Inter',
            fontWeight: 'Bold',
          },
          type: 'typography',
          value: {
            fontFamily: 'Inter',
            fontWeight: 'Bold',
          },
        },
        {
          failedToResolve: true,
          internal__Parent: 'global',
          name: 'shadow',
          rawValue: '{shadows.default}',
          type: 'boxShadow',
          value: '{shadows.default}',
        },
        {
          internal__Parent: 'light',
          name: 'bg.default',
          rawValue: '#ffffff',
          type: 'color',
          value: '#ffffff',
        },
      ];

      const newMockStore = createMockStore({
        tokenState: {
          tokens: {
            global: tokens.filter((token) => token.internal__Parent === 'global'),
            light: tokens.filter((token) => token.internal__Parent === 'light'),
          },
        },
        settings: {
          stylesColor: true,
          stylesEffect: true,
          stylesTypography: true,
        },
      });

      const { result: newResult } = renderHook(() => useTokens(), {
        wrapper: ({ children }) => (
          <Provider store={newMockStore}>
            {children}
          </Provider>
        ),
      });

      const tokensToCreate = [
        {
          name: 'white',
          value: '#ffffff',
          type: 'color',
          internal__Parent: 'global',
          rawValue: '#ffffff',
        },
        {
          name: 'headline',
          value: { fontFamily: 'Inter', fontWeight: 'Bold' },
          type: 'typography',
          internal__Parent: 'global',
          resolvedValueWithReferences: { fontFamily: 'Inter', fontWeight: 'Bold' },
          rawValue: { fontFamily: 'Inter', fontWeight: 'Bold' },
        },
        {
          name: 'shadow',
          value: '{shadows.default}',
          type: 'boxShadow',
          internal__Parent: 'global',
          rawValue: '{shadows.default}',
          failedToResolve: true,
        },
        {
          name: 'bg.default',
          value: '#ffffff',
          type: 'color',
          internal__Parent: 'light',
          rawValue: '#ffffff',
        },
      ];

      defaultTokenValueRetriever.initiate({ tokens });

      const selectedSets: ExportTokenSet[] = [
        {
          set: 'global',
          status: TokenSetStatus.ENABLED,
        },
        {
          set: 'light',
          status: TokenSetStatus.ENABLED,
        },
      ];

      await act(async () => {
        await newResult.current.createStylesFromSelectedTokenSets(selectedSets);
      });

      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.CREATE_STYLES,
        tokens: tokensToCreate,
        sourceTokens: tokens,
        settings: store.getState().settings,
      });
    });

    it('pushes the selected themes to Tokens Studio once, after the styles of every theme exist', async () => {
      const selectedThemes = ['a', 'b', 'c'];
      const themeStore = createMockStore({
        tokenState: {
          tokens: { global: [{ name: 'white', value: '#ffffff', type: TokenTypes.COLOR }] },
          themes: selectedThemes.map((id) => ({
            id,
            name: id,
            selectedTokenSets: { global: TokenSetStatus.ENABLED },
            $figmaStyleReferences: {},
          })),
        },
        settings: { stylesColor: true },
      });
      const { result: themeResult } = renderHook(() => useTokens(), {
        wrapper: ({ children }) => <Provider store={themeStore}>{children}</Provider>,
      });

      const calls: string[] = [];
      const assignSpy = jest.spyOn(themeStore.dispatch.tokenState, 'assignStyleIdsToCurrentTheme')
        .mockImplementation((() => { calls.push('assign'); }) as any);
      const pushSpy = jest.spyOn(themeStore.dispatch.tokenState, 'pushThemesToStudio')
        .mockImplementation((async () => { calls.push('push'); }) as any);
      selectedThemes.forEach(() => {
        messageSpy.mockImplementationOnce((async ({ type }: { type: AsyncMessageTypes }) => ({ type, styleIds: {} })) as any);
      });

      try {
        await act(async () => {
          await themeResult.current.createStylesFromSelectedThemes(selectedThemes);
        });

        expect(calls).toEqual(['assign', 'assign', 'assign', 'push']);
        expect(pushSpy).toHaveBeenCalledWith(selectedThemes);
      } finally {
        assignSpy.mockRestore();
        pushSpy.mockRestore();
      }
    });

    describe('when creating styles fails for a theme', () => {
      const selectedThemes = ['a', 'b', 'c'];

      const exportWith = async (results: (() => Promise<unknown>)[]) => {
        const themeStore = createMockStore({
          tokenState: {
            tokens: { global: [{ name: 'white', value: '#ffffff', type: TokenTypes.COLOR }] },
            themes: selectedThemes.map((id) => ({
              id,
              name: id,
              selectedTokenSets: { global: TokenSetStatus.ENABLED },
              $figmaStyleReferences: {},
            })),
          },
          settings: { stylesColor: true },
        });
        const { result: themeResult } = renderHook(() => useTokens(), {
          wrapper: ({ children }) => <Provider store={themeStore}>{children}</Provider>,
        });
        const assignSpy = jest.spyOn(themeStore.dispatch.tokenState, 'assignStyleIdsToCurrentTheme')
          .mockImplementation((() => {}) as any);
        const pushSpy = jest.spyOn(themeStore.dispatch.tokenState, 'pushThemesToStudio')
          .mockImplementation((async () => {}) as any);
        results.forEach((next) => messageSpy.mockImplementationOnce(next as any));

        let error: unknown;
        await act(async () => {
          await themeResult.current.createStylesFromSelectedThemes(selectedThemes).catch((e: unknown) => {
            error = e;
          });
        });
        const pushCalls = pushSpy.mock.calls;
        assignSpy.mockRestore();
        pushSpy.mockRestore();
        return { error, pushCalls };
      };

      it('still pushes all selected themes when an earlier theme got its styles, and keeps the error', async () => {
        const failure = new Error('Figma refused');

        const { error, pushCalls } = await exportWith([
          async () => ({ type: AsyncMessageTypes.CREATE_STYLES, styleIds: {} }),
          async () => { throw failure; },
        ]);

        expect(error).toBe(failure);
        expect(pushCalls).toEqual([[selectedThemes]]);
      });

      it('pushes nothing when no theme got its styles', async () => {
        const failure = new Error('Figma refused');

        const { error, pushCalls } = await exportWith([async () => { throw failure; }]);

        expect(error).toBe(failure);
        expect(pushCalls).toEqual([]);
      });
    });

    it('respects decision to only create text styles', async () => {
      const tokens = [
        makeToken('white', 'color', '#ffffff'),
        makeToken('headline', 'typography', { fontFamily: 'Inter', fontWeight: 'Bold' }),
        makeToken('shadow', 'boxShadow', '{shadows.default}'),
        makeToken('bg.default', 'color', '#ffffff'),
      ];

      const newMockStore = createMockStore({
        tokenState: {
          tokens: {
            global: tokens,
          },
        },
        settings: {
          stylesColor: false,
          stylesEffect: false,
          stylesTypography: true,
        },
      });

      const { result: newResult } = renderHook(() => useTokens(), {
        wrapper: ({ children }) => (
          <Provider store={newMockStore}>
            {children}
          </Provider>
        ),
      });

      const selectedSets: ExportTokenSet[] = [
        {
          set: 'global',
          status: TokenSetStatus.ENABLED,
        },
        {
          set: 'light',
          status: TokenSetStatus.ENABLED,
        },
      ];

      defaultTokenValueRetriever.initiate({ tokens });

      await act(async () => {
        await newResult.current.createStylesFromSelectedTokenSets(selectedSets);
      });

      const initialTokens = [
        {
          name: 'white',
          value: '#ffffff',
          type: 'color',
          internal__Parent: 'global',
          rawValue: '#ffffff',
        },
        {
          name: 'headline',
          value: { fontFamily: 'Inter', fontWeight: 'Bold' },
          type: 'typography',
          internal__Parent: 'global',
          resolvedValueWithReferences: { fontFamily: 'Inter', fontWeight: 'Bold' },
          rawValue: { fontFamily: 'Inter', fontWeight: 'Bold' },
        },
        {
          name: 'shadow',
          value: '{shadows.default}',
          type: 'boxShadow',
          internal__Parent: 'global',
          rawValue: '{shadows.default}',
          failedToResolve: true,
        },
        {
          name: 'bg.default',
          value: '#ffffff',
          type: 'color',
          internal__Parent: 'global',
          rawValue: '#ffffff',
        },
      ];

      const tokensToCreate = initialTokens.filter((token) => token.type === 'typography');

      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.CREATE_STYLES,
        tokens: tokensToCreate,
        sourceTokens: initialTokens,
        settings: newMockStore.getState().settings,
      });
    });

    it('rename styles from current theme', async () => {
      await act(async () => {
        await result.current.renameStylesFromTokens([{ oldName: 'old', newName: 'new' }], 'global');
      });

      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.RENAME_STYLES,
        tokensToRename: [{ oldName: 'old', newName: 'new' }],
        parent: 'global',
        settings: store.getState().settings,
      });
    });

    it('should remap all tokens', async () => {
      await act(async () => {
        await result.current.handleBulkRemap('newName', 'oldName');
      });

      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.BULK_REMAP_TOKENS,
        oldName: 'oldName',
        newName: 'newName',
        updateMode: UpdateMode.SELECTION,
        useRegex: false,
      });
    });

    it('removeStylesFromTokens', async () => {
      const tokenToDelete = {
        path: 'color.red',
        parent: 'global',
      };
      await act(async () => {
        await result.current.removeStylesFromTokens(tokenToDelete);
      });
      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.REMOVE_STYLES,
        token: tokenToDelete,
        settings: store.getState().settings,
      });
    });

    it('removeVariablesFromToken sends REMOVE_VARIABLES with deduped keys from themes', async () => {
      const storeWithRefs = createMockStore({
        tokenState: {
          themes: [
            {
              id: 'light',
              name: 'Light',
              selectedTokenSets: { global: TokenSetStatus.ENABLED },
              $figmaVariableReferences: { 'color.red': 'key-abc' },
            },
            {
              id: 'dark',
              name: 'Dark',
              selectedTokenSets: { global: TokenSetStatus.ENABLED },
              $figmaVariableReferences: { 'color.red': 'key-abc' },
            },
          ],
        },
      });
      const { result: hookResult } = renderHook(() => useTokens(), {
        wrapper: ({ children }: { children?: React.ReactNode }) => (
          <Provider store={storeWithRefs}>{children}</Provider>
        ),
      });
      await act(async () => {
        await hookResult.current.removeVariablesFromToken('color.red');
      });
      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.REMOVE_VARIABLES,
        variableKeys: ['key-abc'],
      });
    });

    it('removeVariablesFromToken does not send message when no variable keys found', async () => {
      messageSpy.mockClear();
      const storeWithNoRefs = createMockStore({
        tokenState: {
          themes: [
            {
              id: 'light',
              name: 'Light',
              selectedTokenSets: { global: TokenSetStatus.ENABLED },
              $figmaVariableReferences: {},
            },
          ],
        },
      });
      const { result: hookResult } = renderHook(() => useTokens(), {
        wrapper: ({ children }: { children?: React.ReactNode }) => (
          <Provider store={storeWithNoRefs}>{children}</Provider>
        ),
      });
      await act(async () => {
        await hookResult.current.removeVariablesFromToken('color.red');
      });
      expect(messageSpy).not.toBeCalledWith(
        expect.objectContaining({ type: AsyncMessageTypes.REMOVE_VARIABLES }),
      );
    });
  });

  describe('createVariables', () => {
    const tokenMockStore = createMockStore({
      tokenState: {
        usedTokenSet: { global: TokenSetStatus.ENABLED, light: TokenSetStatus.ENABLED },
        activeTheme: {
          [INTERNAL_THEMES_NO_GROUP]: 'light',
        },
        themes: [
          {
            id: 'light',
            name: 'Light',
            selectedTokenSets: {},
            $figmaStyleReferences: {},
          },
        ],
        tokens: {
          global: [
            { name: 'white', value: '#ffffff', type: TokenTypes.COLOR },
            { name: 'headline', value: { fontFamily: 'Inter', fontWeight: 'Bold' }, type: TokenTypes.TYPOGRAPHY },
            { name: 'shadow', value: '{shadows.default}', type: TokenTypes.BOX_SHADOW },
          ],
          light: [
            { name: 'bg.default', value: '#ffffff', type: TokenTypes.COLOR },
            { name: 'borderRadius-1', value: '{base.base-0} {base.base-25}', type: TokenTypes.BORDER_RADIUS },
            { name: 'borderRadius-2', value: '{base.base-50} {base.base-125}', type: TokenTypes.BORDER_RADIUS },
            { name: 'borderRadius-3', value: '{base.base-150}', type: TokenTypes.BORDER_RADIUS },
            { name: 'spacing-1', value: '{base.base-50} {base.base-150}', type: TokenTypes.SPACING },
            { name: 'spacing-2', value: '{base.base-125} {base.base-50}', type: TokenTypes.SPACING },
            { name: 'spacing-3', value: '{base.base-50}', type: TokenTypes.SPACING },
            makeToken('borderWidth-1', TokenTypes.BORDER_WIDTH, '{base.base-350} {base.base-187} {base.base-50}'),
            makeToken('borderWidth-2', TokenTypes.BORDER_WIDTH, '{base.base-50} {base.base-187} {base.base-150}'),
            { name: 'borderWidth-3', value: '{base.base-187}', type: TokenTypes.BORDER_WIDTH },
            { name: 'text', value: 'text value', type: TokenTypes.TEXT },
            { name: 'shadow.base', value: '#1450c8', type: TokenTypes.COLOR },
            {
              value: '{color.slate.50}',
              type: 'color',
              name: 'shadow.strong',
              $extensions: {
                'studio.tokens': {
                  modify: {
                    type: 'alpha',
                    value: '.3',
                    space: 'lch',
                  },
                },
              },
            },
            {
              value: '{color.slate.50}',
              type: 'color',
              name: 'shadow.intense',
              $extensions: {
                'studio.tokens': {
                  modify: {
                    type: 'alpha',
                    value: '.4',
                    space: 'lch',
                  },
                },
              },
            },
          ],
        },
      },
    });

    const customTokens = {
      resolvedTokens,
    };

    beforeEach(() => {
      resetStore();
      result = renderHook(() => useTokens(), {
        wrapper: ({ children }: { children?: React.ReactNode }) => (
          <Provider store={tokenMockStore}>
            <TokensContext.Provider value={customTokens}>{children}</TokensContext.Provider>
          </Provider>
        ),
      }).result;
    });

    it('skip multi value tokens and respect values ', async () => {
      const multiValueFilteredTokens = result.current.filterMultiValueTokens();

      expect(multiValueFilteredTokens).toStrictEqual({
        global: [
          { name: 'white', value: '#ffffff', type: TokenTypes.COLOR },
          { name: 'headline', value: { fontFamily: 'Inter', fontWeight: 'Bold' }, type: TokenTypes.TYPOGRAPHY },
          { name: 'shadow', value: '{shadows.default}', type: TokenTypes.BOX_SHADOW },
        ],
        light: [
          { name: 'bg.default', value: '#ffffff', type: TokenTypes.COLOR },
          { name: 'borderRadius-3', value: '{base.base-150}', type: TokenTypes.BORDER_RADIUS },
          { name: 'spacing-3', value: '{base.base-50}', type: TokenTypes.SPACING },
          { name: 'borderWidth-3', value: '{base.base-187}', type: TokenTypes.BORDER_WIDTH },
          { name: 'text', value: 'text value', type: TokenTypes.TEXT },
          { name: 'shadow.base', value: '#1450c8', type: TokenTypes.COLOR },
          {
            value: '#f8fafc',
            type: 'color',
            name: 'shadow.strong',
            $extensions: {
              'studio.tokens': {
                modify: {
                  type: 'alpha',
                  value: '.3',
                  space: 'lch',
                },
              },
            },
          },
          {
            value: '#f8fafc',
            type: 'color',
            name: 'shadow.intense',
            $extensions: {
              'studio.tokens': {
                modify: {
                  type: 'alpha',
                  value: '.4',
                  space: 'lch',
                },
              },
            },
          },
        ],
      });
    });
  });

  describe('setNoneValuesOnNode', () => {
    // eslint-disable-next-line @typescript-eslint/no-shadow
    const mockStore = createMockStore({
      uiState: {
        selectionValues: [
          {
            category: Properties.fill,
            type: 'fill',
            value: 'color.slate.800',
            nodes: [
              {
                id: '12',
                type: 'RECTANGLE',
              } as NodeInfo,
            ],
          },
          {
            category: Properties.borderRadius,
            type: 'borderRadius',
            value: 'border-radius.8',
            nodes: [
              {
                id: '12',
                type: 'RECTANGLE',
              } as NodeInfo,
            ],
          },
        ],
      },
      inspectState: {
        selectedTokens: ['fill-color.slate.800', 'borderRadius-border-radius.8'],
      },
    });
    beforeEach(() => {
      resetStore();
      result = renderHook(() => useTokens(), {
        wrapper: ({ children }: { children?: React.ReactNode }) => <Provider store={mockStore}>{children}</Provider>,
      }).result;
    });

    it('setNoneValuesOnNode test', async () => {
      const messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message');
      await act(async () => {
        await result.current.setNoneValuesOnNode(resolvedTokens);
      });

      expect(messageSpy).toBeCalledWith({
        type: AsyncMessageTypes.SET_NONE_VALUES_ON_NODE,
        tokensToSet: [
          {
            nodes: [
              {
                id: '12',
                type: 'RECTANGLE',
              },
            ],
            property: 'fill',
          },
          {
            nodes: [
              {
                id: '12',
                type: 'RECTANGLE',
              },
            ],
            property: 'borderRadius',
          },
        ],
        tokens: resolvedTokens,
      });
    });
  });
});
