import { init, RematchStore } from '@rematch/core';
import { compressToUTF16 } from 'lz-string';
import { RootModel } from '@/types/RootModel';
import { models } from './index';
import { TokenTypes } from '@/constants/TokenTypes';
import { AnyTokenList } from '@/types/tokens';
import { UpdateTokenPayload } from '@/types/payloads';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import * as notifiers from '@/plugin/notifiers';
import updateTokensOnSources from '../updateSources';
import { INTERNAL_THEMES_NO_GROUP } from '@/constants/InternalTokenGroup';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { UpdateMode } from '@/constants/UpdateMode';
import { getUTF8StringSize } from '@/utils/getUTF8StringSize';
import { getUTF16StringSize } from '@/utils/getUTF16StringSize';
import { checkStorageSize } from '@/utils/checkStorageSize';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';

jest.mock('lz-string', () => {
  const actual = jest.requireActual('lz-string');
  return {
    ...actual,
    compressToUTF16: jest.fn(actual.compressToUTF16),
  };
});

const mockedUpdateTokensOnSources = updateTokensOnSources as jest.MockedFunction<typeof updateTokensOnSources>;

jest.mock('../updateSources', () => jest.fn());

const mockPushThemes = jest.fn();
jest.mock('./effects/tokenState/pushThemesToStudio', () => ({
  pushThemesToStudio: jest.fn(() => (themeIds: string[]) => mockPushThemes(themeIds)),
}));

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'mock-uuid'),
}));

// Hide errors unless they are expected
const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

const shadowArray = [
  {
    type: 'innerShadow',
    color: '#00000080',
    x: '0',
    y: '0',
    blur: '2',
    spread: '4',
  },
  {
    type: 'dropShadow',
    color: '#000000',
    x: '0',
    y: '4',
    blur: '4',
    spread: '4',
  },
];

type Store = RematchStore<RootModel, Record<string, never>>;

const initialTokens = {
  global: [
    {
      name: 'primary',
      value: '1',
    },
    {
      name: 'alias',
      value: '$primary',
    },
    {
      name: 'primary50',
      value: '0.50',
    },
    {
      name: 'alias50',
      value: '$primary50',
    },
    {
      name: 'header 1',
      type: 'typography',
      value: {
        fontWeight: '400',
        fontSize: '16',
      },
    },
    {
      name: 'header 1',
      type: 'typography',
      value: {
        fontWeight: '400',
        fontSize: '16',
      },
    },
    {
      name: 'shadow.mixed',
      type: 'boxShadow',
      description: 'the one with mixed shadows',
      value: shadowArray,
    },
    {
      name: 'font.big',
      type: 'sizing',
      value: '24px',
    },
    {
      name: 'font.small',
      type: 'sizing',
      value: '12px',
    },
    {
      name: 'font.medium',
      type: 'fontSizes',
      value: '18px',
    },
    {
      name: 'font.alias',
      type: 'sizing',
      value: '$font.small',
    },
    {
      name: 'colors.blue.50',
      type: 'color',
      value: '#FCFDFF',
      $extensions: {
        'studio.tokens': {
          modify: {
            space: 'hsl',
            type: 'darken',
            value: '{colors.modifier-ramp.10}',
          },
        },
      },
    },
    {
      name: 'colors.blue.100',
      type: 'color',
      value: '#EAF4FA',
      $extensions: {
        'studio.tokens': {
          modify: {
            space: 'hsl',
            type: 'darken',
            value: '{colors.modifier-ramp.20}',
          },
        },
      },
    },
    {
      name: 'colors.modifier-ramp.10',
      type: 'other',
      value: '0.1',
    },
    {
      name: 'colors.modifier-ramp.20',
      type: 'other',
      value: '0.2',
    },
  ],
  options: [
    {
      name: 'background',
      value: '$primary',
    },
  ],
};

describe('editToken', () => {
  let store: Store;
  beforeEach(() => {
    store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: initialTokens,
            usedTokenSet: {
              global: TokenSetStatus.ENABLED,
            },
            importedTokens: {
              newTokens: [],
              updatedTokens: [],
            },
            themes: [],
            activeTheme: {},
            activeTokenSet: 'global',
            collapsedTokens: [],
            remoteData: {
              tokens: {},
              themes: [],
              metadata: null,
            },
            tokensSize: 0,
          },
          settings: {
            updateRemote: true,
            updateOnChange: true,
            storeTokenIdInJsonEditor: false,
          },
        },
      },
      models,
    });
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.clearAllMocks();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it.each([
    [UpdateMode.SELECTION, true, true],
    [UpdateMode.SELECTION, false, false],
    [UpdateMode.PAGE, true, true],
    [UpdateMode.PAGE, false, false],
    [UpdateMode.DOCUMENT, true, false],
    [UpdateMode.DOCUMENT, false, false],
  ])('saves an edited token when applying to the %s (update on change %s, updates layers %s)', (updateMode, updateOnChange, updatesLayers) => {
    store.dispatch.settings.setUpdateMode(updateMode);
    store.dispatch.settings.setUpdateOnChange(updateOnChange);
    mockedUpdateTokensOnSources.mockClear();

    store.dispatch.tokenState.editToken({
      parent: 'global',
      name: 'font.big',
      type: TokenTypes.SIZING,
      value: '24px',
      $extensions: { 'com.figma.scopes': ['NONE'], 'com.figma.hiddenFromPublishing': true },
      shouldUpdate: true,
    } as UpdateTokenPayload);

    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    const { tokens, tokenValues } = mockedUpdateTokensOnSources.mock.calls[0][0];
    expect(tokenValues.global.find((token) => token.name === 'font.big')?.$extensions).toEqual({
      'com.figma.scopes': ['NONE'],
      'com.figma.hiddenFromPublishing': true,
    });
    // Layers are only updated when the resolved tokens are sent along
    expect(tokens !== null).toBe(updatesLayers);
  });

  it('calls updateAliases if old name differs from new name', async () => {
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      oldName: 'primary',
      name: 'brand.primary',
      value: '1',
      options: {
        type: TokenTypes.COLOR,
      },
    });

    const { tokens } = store.getState().tokenState;
    expect(tokens.global[1].value).toEqual('$brand.primary');
  });

  it('doesnt interfere with tokens that have a similar name', async () => {
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      oldName: 'primary',
      name: 'secondary',
      value: '1',
      options: {
        type: TokenTypes.COLOR,
      },
    });

    const { tokens } = store.getState().tokenState;
    expect(tokens.global[1].value).toEqual('$secondary');
    expect(tokens.global[3].value).toEqual('$primary50');
    expect(tokens.global[3].value).toEqual('$primary50');
  });

  it('doesnt interfere with other tokens', async () => {
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      oldName: 'primary',
      name: 'secondary',
      value: '1',
      options: {
        type: TokenTypes.COLOR,
      },
    });

    const { tokens } = store.getState().tokenState;
    expect(tokens.global[6].value).toEqual(shadowArray);
  });

  it('also updates tokens from other sets', async () => {
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      oldName: 'primary',
      name: 'secondary',
      value: '1',
      options: {
        type: TokenTypes.COLOR,
      },
    });

    const { tokens } = store.getState().tokenState;
    expect(tokens.options[0].value).toEqual('$secondary');
  });

  it('does a deep equality check on object values', async () => {
    await store.dispatch.tokenState.setTokensFromStyles({
      colors: [
        {
          type: TokenTypes.COLOR,
          name: 'primary',
          value: '2',
        },
        {
          type: TokenTypes.COLOR,
          name: 'secondary',
          value: '3',
        },
      ],
      typography: [
        {
          name: 'header 1',
          type: TokenTypes.TYPOGRAPHY,
          value: {
            fontWeight: '400',
            fontSize: '16',
          },
        },
        {
          name: 'header 2',
          type: TokenTypes.TYPOGRAPHY,
          value: {
            fontWeight: '400',
            fontSize: '14',
          },
        },
      ],
    });

    const { importedTokens } = store.getState().tokenState;
    expect(importedTokens.newTokens).toEqual([
      {
        type: TokenTypes.COLOR,
        name: 'secondary',
        value: '3',
      },
      {
        name: 'header 2',
        type: TokenTypes.TYPOGRAPHY,
        value: {
          fontWeight: '400',
          fontSize: '14',
        },
      },
    ]);
    expect(importedTokens.updatedTokens).toEqual([
      {
        type: TokenTypes.COLOR,
        name: 'primary',
        oldValue: '1',
        value: '2',
      },
    ]);
  });

  it('can toggle many token sets (disabled)', () => {
    store.dispatch.tokenState.toggleManyTokenSets({
      sets: ['global'],
      shouldCheck: false,
    });
    const { usedTokenSet } = store.getState().tokenState;
    expect(usedTokenSet).toEqual({
      global: TokenSetStatus.DISABLED,
    });
  });

  it('can toggle many token sets (enabled)', () => {
    store.dispatch.tokenState.toggleManyTokenSets({
      sets: ['global'],
      shouldCheck: true,
    });
    const { usedTokenSet } = store.getState().tokenState;
    expect(usedTokenSet).toEqual({
      global: TokenSetStatus.ENABLED,
    });
  });

  it('can toggle editProhibited', () => {
    store.dispatch.tokenState.setEditProhibited(true);
    const { editProhibited } = store.getState().tokenState;
    expect(editProhibited).toBe(true);
  });

  it('can set token data', () => {
    store.dispatch.tokenState.setTokenData({
      values: {},
      activeTheme: { [INTERNAL_THEMES_NO_GROUP]: 'base' },
      usedTokenSet: {
        global: TokenSetStatus.ENABLED,
      },
      themes: [
        {
          id: 'base',
          name: 'Base',
          selectedTokenSets: {
            global: TokenSetStatus.ENABLED,
          },
        },
      ],
    });
    const {
      tokens, themes, usedTokenSet,
    } = store.getState().tokenState;
    expect(tokens).toEqual({});
    expect(themes).toEqual([
      {
        id: 'base',
        name: 'Base',
        selectedTokenSets: {
        },
      },
    ]);
    expect(usedTokenSet).toEqual({});
  });

  it('delete all tokens in a group', async () => {
    await store.dispatch.tokenState.deleteTokenGroup({
      parent: 'global',
      path: 'font',
      type: 'sizing',
    });

    const { tokens } = store.getState().tokenState;
    expect(tokens.global).not.toContain({
      name: 'font.big',
      type: 'sizing',
      value: '24px',
    });
    expect(tokens.global).not.toContain({
      name: 'font.small',
      type: 'sizing',
      value: '12px',
    });
  });

  it('can delete a token set', () => {
    store.dispatch.tokenState.deleteTokenSet('global');
    const {
      tokens, usedTokenSet,
    } = store.getState().tokenState;

    const expectedTokens = {
      options: [
        {
          name: 'background',
          value: '$primary',
        },
      ],
    };
    expect(tokens).toEqual(expectedTokens);
    expect(usedTokenSet).toEqual({});

    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: expectedTokens,
      shouldUpdateRemote: true,
    });
  });

  it('can treat set a token set as source', () => {
    store.dispatch.tokenState.toggleTreatAsSource('global');
    const { usedTokenSet } = store.getState().tokenState;
    expect(usedTokenSet).toEqual({
      global: TokenSetStatus.SOURCE,
    });
  });

  it('can duplicate token set', () => {
    store.dispatch.tokenState.duplicateTokenSet('global_Copy', 'global');
    const { tokens, usedTokenSet } = store.getState().tokenState;

    const expectedTokens = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
    ];

    expect(tokens.global_Copy).toEqual(expectedTokens);
    expect(usedTokenSet).toEqual({
      global: TokenSetStatus.ENABLED,
      global_Copy: TokenSetStatus.ENABLED,
    });
    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: {
        ...initialTokens,
        global_Copy: expectedTokens,
      },
      shouldUpdateRemote: true,
    });
  });

  it('will notify the UI if the token set to duplicate does not exist', () => {
    const notifyToUISpy = jest.spyOn(notifiers, 'notifyToUI');
    notifyToUISpy.mockReturnValueOnce();
    store.dispatch.tokenState.duplicateTokenSet('nonexistant_Copy', 'nonexistant');
    expect(notifyToUISpy).toBeCalledWith('Token set does not exist', { error: true });
  });

  it('can reset imported tokens', () => {
    store.dispatch.tokenState.setTokensFromStyles({
      colors: [
        {
          type: TokenTypes.COLOR,
          name: 'primary',
          value: '2',
        },
      ],
    });
    store.dispatch.tokenState.setRenamedCollections([['old/default', 'new/default']]);
    store.dispatch.tokenState.resetImportedTokens();
    const { importedTokens, renamedCollections } = store.getState().tokenState;
    expect(importedTokens).toEqual({
      newTokens: [],
      updatedTokens: [],
    });
    // Renames belong to the import that was closed
    expect(renamedCollections).toBeNull();
  });

  it('can create token', () => {
    store.dispatch.tokenState.createToken({
      name: 'test',
      parent: 'global',
      type: TokenTypes.COLOR,
      value: '#000000',
    });
    const { tokens } = store.getState().tokenState;
    const expectedTokens = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
      {
        name: 'test',
        type: TokenTypes.COLOR,
        value: '#000000',
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
      },
    ];
    expect(tokens.global).toEqual(expectedTokens);

    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: {
        ...initialTokens,
        global: expectedTokens,
      },
      shouldUpdateRemote: true,
    });
  });

  it('can create a token with extensions', () => {
    store.dispatch.tokenState.createToken({
      name: 'test',
      parent: 'global',
      type: TokenTypes.COLOR,
      value: '#000000',
      $extensions: {
        'studio.tokens': {
          modify: {
            type: 'lighten',
            value: '0.5',
            space: 'sRGB',
          },
        },
      },
    });
    const { tokens } = store.getState().tokenState;
    const expectedTokens = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
      {
        name: 'test',
        type: TokenTypes.COLOR,
        value: '#000000',
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
            modify: {
              type: 'lighten',
              value: '0.5',
              space: 'sRGB',
            },
          },
        },
      },
    ];
    expect(tokens.global).toEqual(expectedTokens);

    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: {
        ...initialTokens,
        global: expectedTokens,
      },
      shouldUpdateRemote: true,
    });
  });

  it('should save tokens from json data', () => {
    store.dispatch.tokenState.setJSONData(JSON.stringify(
      {
        1: {
          value: 1,
          type: 'sizing',
        },
        header: {
          value: 3,
          type: 'borderRadius',
        },
        black: {
          100: {
            value: '#0b0101',
          },
          500: {
            value: '#130c0c',
          },
          type: 'color',
        },
      },
    ));
    const { tokens } = store.getState().tokenState;
    expect(tokens.global).toEqual([
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        name: '1',
        type: 'sizing',
        value: 1,
      },
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        name: 'header',
        type: 'borderRadius',
        value: 3,
      },
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        inheritTypeLevel: 2,
        name: 'black.100',
        type: 'color',
        value: '#0b0101',
      },
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        inheritTypeLevel: 2,
        name: 'black.500',
        type: 'color',
        value: '#130c0c',
      },
    ]);
  });

  it('can duplicate token', () => {
    store.dispatch.tokenState.duplicateToken({
      newName: 'primary-copy',
      oldName: 'primary',
      parent: 'global',
      value: '1',
      type: 'sizing',
      tokenSets: ['global', 'options'],
      $extensions: {
        'studio.tokens': {
          modify: {
            type: 'lighten',
            value: '0.5',
            space: 'sRGB',
          },
        },
      },
      shouldUpdate: true,
    });
    const { tokens } = store.getState().tokenState;
    const expectedGlobal = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'primary-copy',
        value: '1',
        type: 'sizing',
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
            modify: {
              type: 'lighten',
              value: '0.5',
              space: 'sRGB',
            },
          },
        },
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
    ];
    const expectedOptions = [
      {
        name: 'background',
        value: '$primary',
      },
      {
        name: 'primary-copy',
        value: '1',
        type: 'sizing',
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
            modify: {
              type: 'lighten',
              value: '0.5',
              space: 'sRGB',
            },
          },
        },
      },
    ];

    expect(tokens.global).toEqual(expectedGlobal);
    expect(tokens.options).toEqual(expectedOptions);

    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: {
        options: expectedOptions,
        global: expectedGlobal,
      },
      shouldUpdateRemote: true,
    });
  });

  it('can duplicate token without extension', () => {
    store.dispatch.tokenState.duplicateToken({
      newName: 'primary-copy',
      oldName: 'primary',
      parent: 'global',
      value: '1',
      type: 'sizing',
      tokenSets: ['global'],
    });
    const { tokens } = store.getState().tokenState;
    expect(tokens.global).toEqual([
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'primary-copy',
        value: '1',
        type: 'sizing',
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
    ]);
  });

  it('can delete token', () => {
    store.dispatch.tokenState.deleteToken({
      parent: 'global',
      path: 'font.big',
    });
    const { tokens } = store.getState().tokenState;
    const expectedTokens = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
    ];
    expect(tokens.global).toEqual(expectedTokens);

    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: {
        ...initialTokens,
        global: expectedTokens,
      },
      shouldUpdateRemote: true,
    });
  });

  it('can rename token group', () => {
    store.dispatch.tokenState.renameTokenGroup({
      newName: 'text',
      oldName: 'font',
      parent: 'global',
      path: '',
      type: 'sizing',
    });
    const { tokens } = store.getState().tokenState;
    const expectedTokens = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'text.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'text.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'text.alias',
        type: 'sizing',
        value: '$text.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
    ];
    expect(tokens.global).toEqual(expectedTokens);
  });

  it('does not duplicate token to source set when deselected', () => {
    store.dispatch.tokenState.duplicateToken({
      newName: 'primary-copy',
      oldName: 'primary',
      parent: 'global',
      value: '1',
      type: 'sizing',
      tokenSets: ['options'], // Note: 'global' (source set) is not included
    });
    const { tokens } = store.getState().tokenState;

    // Source set (global) should remain unchanged
    expect(tokens.global).toEqual([
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
    ]);

    // Target set (options) should have the duplicated token
    const expectedOptions = [
      {
        name: 'background',
        value: '$primary',
      },
      {
        name: 'primary-copy',
        value: '1',
        type: 'sizing',
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
      },
    ];
    expect(tokens.options).toEqual(expectedOptions);
  });

  it('can duplicate token group', () => {
    store.dispatch.tokenState.duplicateTokenGroup({
      oldName: 'font',
      parent: 'global',
      newName: 'font-copy',
      type: 'sizing',
      tokenSets: ['global'],
    });
    const { tokens } = store.getState().tokenState;
    const expectedTokens = [
      {
        name: 'primary',
        value: '1',
      },
      {
        name: 'alias',
        value: '$primary',
      },
      {
        name: 'primary50',
        value: '0.50',
      },
      {
        name: 'alias50',
        value: '$primary50',
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'header 1',
        type: 'typography',
        value: {
          fontWeight: '400',
          fontSize: '16',
        },
      },
      {
        name: 'shadow.mixed',
        type: 'boxShadow',
        description: 'the one with mixed shadows',
        value: shadowArray,
      },
      {
        name: 'font.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font.medium',
        type: 'fontSizes',
        value: '18px',
      },
      {
        name: 'font.alias',
        type: 'sizing',
        value: '$font.small',
      },
      {
        name: 'colors.blue.50',
        type: 'color',
        value: '#FCFDFF',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.10}',
            },
          },
        },
      },
      {
        name: 'colors.blue.100',
        type: 'color',
        value: '#EAF4FA',
        $extensions: {
          'studio.tokens': {
            modify: {
              space: 'hsl',
              type: 'darken',
              value: '{colors.modifier-ramp.20}',
            },
          },
        },
      },
      {
        name: 'colors.modifier-ramp.10',
        type: 'other',
        value: '0.1',
      },
      {
        name: 'colors.modifier-ramp.20',
        type: 'other',
        value: '0.2',
      },
      {
        name: 'font-copy.big',
        type: 'sizing',
        value: '24px',
      },
      {
        name: 'font-copy.small',
        type: 'sizing',
        value: '12px',
      },
      {
        name: 'font-copy.alias',
        type: 'sizing',
        value: '$font.small',
      },
    ];
    expect(tokens.global).toEqual(expectedTokens);

    // Expect that we indicate that the remote should update
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources.mock.calls[0][0]).toMatchObject({
      tokenValues: {
        ...initialTokens,
        global: expectedTokens,
      },
      shouldUpdateRemote: true,
    });
  });

  it('should be able to update checkForChanges', () => {
    store.dispatch.tokenState.updateCheckForChanges(true);
    const { checkForChanges } = store.getState().tokenState;
    expect(checkForChanges).toEqual(true);
  });

  it('should be able to set collapsedTokens', () => {
    store.dispatch.tokenState.setCollapsedTokens(['color.gray', 'color.zinc', 'size']);
    const { collapsedTokens } = store.getState().tokenState;
    expect(collapsedTokens).toEqual(['color.gray', 'color.zinc', 'size']);
  });

  it('should be able to keep theme selected when there is a matching theme in themeList', () => {
    store.dispatch.tokenState.setTokenData({
      values: {
        global: [
          {
            name: 'primary',
            value: '1',
          },
        ],
      },
      themes: [
        {
          id: 'default',
          name: 'root',
          selectedTokenSets: {
            global: TokenSetStatus.ENABLED,
          },
        },
      ],
      activeTheme: { [INTERNAL_THEMES_NO_GROUP]: 'default' },
    });
    const { activeTheme } = store.getState().tokenState;
    expect(activeTheme).toEqual({ [INTERNAL_THEMES_NO_GROUP]: 'default' });
  });

  it('should be able to set activeTheme as null when there is no matching theme in themeList', () => {
    store.dispatch.tokenState.setTokenData({
      values: {
        global: [
          {
            name: 'primary',
            value: '1',
          },
        ],
      },
      themes: [
        {
          id: 'secondary',
          name: 'root',
          selectedTokenSets: {
            global: TokenSetStatus.ENABLED,
          },
        },
      ],
      activeTheme: { [INTERNAL_THEMES_NO_GROUP]: 'default' },
    });
    const { activeTheme } = store.getState().tokenState;
    expect(activeTheme).toEqual({});
  });

  it('should be able to keep activeTokenSet when there is a matching tokenSet in tokenList', () => {
    store.dispatch.tokenState.setTokenData({
      values: {
        global: [
          {
            name: 'primary',
            value: '1',
          },
        ],
      },
      themes: [
        {
          id: 'default',
          name: 'root',
          selectedTokenSets: {
            global: TokenSetStatus.ENABLED,
          },
        },
      ],
    });
    const { activeTokenSet } = store.getState().tokenState;
    expect(activeTokenSet).toBe('global');
  });

  it('should be able to set activeTheme as global when there is no tokenSet', () => {
    store.dispatch.tokenState.setTokenData({
      values: [
        {
          name: 'primary',
          value: '1',
        },
      ],
      themes: [
        {
          id: 'default',
          name: 'root',
          selectedTokenSets: {
            global: TokenSetStatus.ENABLED,
          },
        },
      ],
      shouldUpdate: true,
    });
    const { activeTokenSet } = store.getState().tokenState;
    expect(activeTokenSet).toBe('global');
  });

  it('can set tokens', () => {
    store.dispatch.tokenState.setTokens({
      global: [
        {
          type: TokenTypes.COLOR,
          value: '#ff0000',
          name: 'red',
        },
        {
          type: TokenTypes.COLOR,
          value: '#000000',
          name: 'black',
        },
        {
          type: TokenTypes.BORDER_RADIUS,
          value: '12px',
          name: 'rounded.md',
        },
      ],
    });
    const { tokens } = store.getState().tokenState;
    const expectedTokens = [
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        type: TokenTypes.COLOR,
        value: '#ff0000',
        name: 'red',
      },
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        type: TokenTypes.COLOR,
        value: '#000000',
        name: 'black',
      },
      {
        $extensions: {
          'studio.tokens': {
            id: 'mock-uuid',
          },
        },
        type: TokenTypes.BORDER_RADIUS,
        value: '12px',
        name: 'rounded.md',
      },
    ];
    expect(tokens.global).toEqual(expectedTokens);
  });

  it('can set usedTokenSets', async () => {
    await store.dispatch.tokenState.setUsedTokenSet({
      global: TokenSetStatus.DISABLED,
    });

    const { usedTokenSet } = store.getState().tokenState;
    expect(usedTokenSet).toEqual({
      global: 'disabled',
    });
  });

  it('can set themes', async () => {
    await store.dispatch.tokenState.setThemes([
      {
        id: 'light',
        name: 'Light',
        selectedTokenSets: {
          global: TokenSetStatus.ENABLED,
        },
        $figmaStyleReferences: {},
      },
    ]);

    const { themes } = store.getState().tokenState;
    expect(themes).toEqual([
      {
        id: 'light',
        name: 'Light',
        selectedTokenSets: {
          global: TokenSetStatus.ENABLED,
        },
        $figmaStyleReferences: {},
      },
    ]);
  });

  it('should be able to set changedState', () => {
    store.dispatch.tokenState.setChangedState({
      tokens: {
        global: [
          {
            name: 'primary',
            value: '1',
          },
          {
            name: 'alias',
            value: '$primary',
          },
          {
            name: 'primary50',
            value: '0.50',
          },
          {
            name: 'alias50',
            value: '$primary50',
          },
          {
            name: 'header 1',
            type: 'typography',
            value: {
              fontWeight: '400',
              fontSize: '16',
            },
          },
          {
            name: 'header 1',
            type: 'typography',
            value: {
              fontWeight: '400',
              fontSize: '16',
            },
          },
          {
            name: 'shadow.mixed',
            type: 'boxShadow',
            description: 'the one with mixed shadows',
            value: shadowArray,
          },
          {
            name: 'font.big',
            type: 'sizing',
            value: '24px',
          },
          {
            name: 'font.small',
            type: 'sizing',
            value: '14px',
          },
          {
            name: 'font.medium-update',
            type: 'fontSizes',
            value: '18px',
          },
        ],
      },
      themes: [],
    });
    const { changedState } = store.getState().tokenState;
    expect(changedState).toEqual({
      tokens: {
        global: [
          {
            importType: 'NEW',
            name: 'font.medium-update',
            type: 'fontSizes',
            value: '18px',
          },
          {
            importType: 'UPDATE',
            name: 'font.small',
            oldValue: '12px',
            type: 'sizing',
            value: '14px',
          },
          {
            importType: 'REMOVE',
            name: 'font.medium',
            type: 'fontSizes',
            value: '18px',
          },
          {
            importType: 'REMOVE',
            name: 'font.alias',
            type: 'sizing',
            value: '$font.small',
          },
          {
            $extensions: {
              'studio.tokens': {
                modify: {
                  space: 'hsl',
                  type: 'darken',
                  value: '{colors.modifier-ramp.10}',
                },
              },
            },
            importType: 'REMOVE',
            name: 'colors.blue.50',
            type: 'color',
            value: '#FCFDFF',
          },
          {
            $extensions: {
              'studio.tokens': {
                modify: {
                  space: 'hsl',
                  type: 'darken',
                  value: '{colors.modifier-ramp.20}',
                },
              },
            },
            importType: 'REMOVE',
            name: 'colors.blue.100',
            type: 'color',
            value: '#EAF4FA',
          },
          {
            importType: 'REMOVE',
            name: 'colors.modifier-ramp.10',
            type: 'other',
            value: '0.1',
          },
          {
            importType: 'REMOVE',
            name: 'colors.modifier-ramp.20',
            type: 'other',
            value: '0.2',
          },
        ],
        options: [
          {
            importType: 'REMOVE',
            name: 'background',
            value: '$primary',
          },
        ],
      },
      themes: [],
      metadata: null,
    });
  });

  it('should be able to reset changedState', () => {
    store.dispatch.tokenState.resetChangedState();
    const { changedState } = store.getState().tokenState;
    expect(changedState).toEqual({
      tokens: {},
      themes: [],
      tokensSize: 0,
    });
  });

  it('should be able to set remoteData', () => {
    store.dispatch.tokenState.setRemoteData({
      tokens: {
        global: [
          {
            importType: 'NEW',
            name: 'font.medium-update',
            type: 'fontSizes',
            value: '18px',
          },
          {
            importType: 'UPDATE',
            name: 'font.small',
            oldValue: '12px',
            type: 'sizing',
            value: '14px',
          },
          {
            importType: 'REMOVE',
            name: 'font.medium',
            type: 'fontSizes',
            value: '18px',
          },
          {
            importType: 'REMOVE',
            name: 'font.alias',
            type: 'sizing',
            value: '$font.small',
          },
        ],
      },
      themes: [],
      metadata: null,
    });
    const { remoteData } = store.getState().tokenState;
    expect(remoteData).toEqual({
      tokens: {
        global: [
          {
            importType: 'NEW',
            name: 'font.medium-update',
            type: 'fontSizes',
            value: '18px',
          },
          {
            importType: 'UPDATE',
            name: 'font.small',
            oldValue: '12px',
            type: 'sizing',
            value: '14px',
          },
          {
            importType: 'REMOVE',
            name: 'font.medium',
            type: 'fontSizes',
            value: '18px',
          },
          {
            importType: 'REMOVE',
            name: 'font.alias',
            type: 'sizing',
            value: '$font.small',
          },
        ],
      },
      themes: [],
      metadata: null,

    });
  });
});

describe('setTokensFromVariables', () => {
  const variable = (name: string, value: string | number, type = TokenTypes.DIMENSION) => ({
    name, value, type, parent: 'core/default',
  });
  const initStore = (tokens: AnyTokenList): Store => init<RootModel>({
    redux: {
      initialState: {
        tokenState: {
          tokens: { 'core/default': tokens },
          importedTokens: { newTokens: [], updatedTokens: [] },
        },
      },
    },
    models,
  });

  it('keeps font weights as unitless fontWeights tokens', () => {
    const store = initStore([
      { name: 'fontWeight.regular', value: '400', type: TokenTypes.FONT_WEIGHTS },
      { name: 'fontWeight.bold', value: '700', type: TokenTypes.FONT_WEIGHTS },
      { name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION },
    ]);

    // What pullVariables sends with "Convert numbers to dimensions" checked, after fontWeight.bold changed in Figma
    store.dispatch.tokenState.setTokensFromVariables({
      dimensions: [
        variable('fontWeight.regular', '400px'),
        variable('fontWeight.bold', '600px'),
        variable('spacing.sm', '12px'),
      ],
    });

    const { updatedTokens } = store.getState().tokenState.importedTokens;
    expect(updatedTokens).toEqual([
      {
        name: 'fontWeight.bold', value: '600', oldValue: '700', type: TokenTypes.FONT_WEIGHTS, parent: 'core/default',
      },
      {
        name: 'spacing.sm', value: '12px', oldValue: '8px', type: TokenTypes.DIMENSION, parent: 'core/default',
      },
    ]);

    store.dispatch.tokenState.editMultipleTokens(updatedTokens);
    expect(store.getState().tokenState.tokens['core/default']).toEqual([
      expect.objectContaining({ name: 'fontWeight.regular', value: '400', type: TokenTypes.FONT_WEIGHTS }),
      expect.objectContaining({ name: 'fontWeight.bold', value: '600', type: TokenTypes.FONT_WEIGHTS }),
      expect.objectContaining({ name: 'spacing.sm', value: '12px', type: TokenTypes.DIMENSION }),
    ]);
  });

  it('keeps the Studio id and custom metadata of a changed token, but not its color modifier', () => {
    const store = initStore([{
      name: 'spacing.sm',
      value: '8px',
      type: TokenTypes.DIMENSION,
      $extensions: {
        'studio.tokens': { id: 'keep-me', urn: 'urn:keep-me', modify: { type: 'lighten', value: '0.2', space: 'srgb' } },
        'custom.extension': { keep: true },
        'com.figma.scopes': ['GAP'],
      },
    } as any]);

    store.dispatch.tokenState.setTokensFromVariables({
      dimensions: [{ ...variable('spacing.sm', '12px'), $extensions: { 'com.figma.scopes': ['WIDTH_HEIGHT'] } }],
    });

    expect(store.getState().tokenState.importedTokens.updatedTokens).toEqual([{
      ...variable('spacing.sm', '12px'),
      oldValue: '8px',
      $extensions: {
        'studio.tokens': { id: 'keep-me', urn: 'urn:keep-me' },
        'custom.extension': { keep: true },
        'com.figma.scopes': ['WIDTH_HEIGHT'],
      },
    }]);
  });

  describe('renamed collections', () => {
    const initRenamedStore = (tokens: AnyTokenList): Store => init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: { 'old/default': tokens },
            importedTokens: { newTokens: [], updatedTokens: [] },
            renamedCollections: [['old/default', 'core/default']],
          },
        },
      },
      models,
    });

    it('compares the tokens with the set before the rename', () => {
      const store = initRenamedStore([
        { name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION },
        { name: 'spacing.md', value: '16px', type: TokenTypes.DIMENSION },
        { name: 'fontWeight.bold', value: 700, type: TokenTypes.FONT_WEIGHTS },
      ]);

      store.dispatch.tokenState.setTokensFromVariables({
        dimensions: [
          variable('spacing.sm', '12px'),
          variable('spacing.md', '16px'),
          variable('fontWeight.bold', '700px'),
          variable('spacing.lg', '24px'),
        ],
      });

      // Unchanged tokens stay listed as new, so Import all still applies the rename
      expect(store.getState().tokenState.importedTokens).toEqual({
        newTokens: [variable('spacing.md', '16px'), variable('fontWeight.bold', '700px'), variable('spacing.lg', '24px')],
        updatedTokens: [{ ...variable('spacing.sm', '12px'), oldValue: '8px' }],
      });
    });

    it('lists a changed font weight as a unitless fontWeights update', () => {
      const store = initRenamedStore([{ name: 'fontWeight.bold', value: 700, type: TokenTypes.FONT_WEIGHTS }]);

      store.dispatch.tokenState.setTokensFromVariables({ dimensions: [variable('fontWeight.bold', '600px')] });

      expect(store.getState().tokenState.importedTokens.updatedTokens).toEqual([{
        name: 'fontWeight.bold', value: 600, oldValue: 700, type: TokenTypes.FONT_WEIGHTS, parent: 'core/default',
      }]);
    });
  });

  it('skips updates for a set that no longer exists', () => {
    const store = initStore([{ name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION }]);

    store.dispatch.tokenState.editMultipleTokens([{ ...variable('spacing.sm', '12px'), parent: 'removed/default' }]);

    expect(store.getState().tokenState.tokens).toEqual({
      'core/default': [{ name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION }],
    });
  });

  describe('Figma metadata', () => {
    const figmaDefaults = { 'com.figma.scopes': ['ALL_SCOPES'], 'com.figma.hiddenFromPublishing': false };
    const withFigma = (name: string, value: string, $extensions: Record<string, unknown>) => ({ ...variable(name, value), $extensions });

    it('leaves out default scopes and publishing so unchanged tokens are not listed', () => {
      const store = initStore([
        { name: 'fontWeight.regular', value: '400', type: TokenTypes.FONT_WEIGHTS },
        { name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION },
      ]);

      store.dispatch.tokenState.setTokensFromVariables({
        dimensions: [
          withFigma('fontWeight.regular', '400px', figmaDefaults),
          withFigma('spacing.sm', '8px', figmaDefaults),
          withFigma('spacing.md', '16px', figmaDefaults),
        ],
      });

      expect(store.getState().tokenState.importedTokens).toEqual({
        newTokens: [variable('spacing.md', '16px')],
        updatedTokens: [],
      });
    });

    it('imports scopes and publishing that differ from the defaults', () => {
      const store = initStore([{ name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION }]);
      const custom = { 'com.figma.scopes': ['GAP'], 'com.figma.hiddenFromPublishing': true };

      store.dispatch.tokenState.setTokensFromVariables({
        dimensions: [withFigma('spacing.sm', '8px', custom), withFigma('spacing.md', '16px', custom)],
      });

      expect(store.getState().tokenState.importedTokens).toEqual({
        newTokens: [withFigma('spacing.md', '16px', custom)],
        updatedTokens: [{ ...withFigma('spacing.sm', '8px', custom), oldValue: '8px' }],
      });
    });

    it('saves a reset to the defaults when the token had other values', () => {
      const store = initStore([
        {
          name: 'spacing.sm',
          value: '8px',
          type: TokenTypes.DIMENSION,
          $extensions: { 'com.figma.scopes': ['GAP'], 'com.figma.hiddenFromPublishing': true },
        },
        {
          name: 'spacing.md',
          value: '16px',
          type: TokenTypes.DIMENSION,
          $extensions: figmaDefaults,
        },
      ]);

      store.dispatch.tokenState.setTokensFromVariables({
        dimensions: [withFigma('spacing.sm', '8px', figmaDefaults), withFigma('spacing.md', '16px', figmaDefaults)],
      });

      // spacing.md already had the defaults, so it is unchanged
      const { updatedTokens } = store.getState().tokenState.importedTokens;
      expect(updatedTokens).toEqual([{ ...withFigma('spacing.sm', '8px', figmaDefaults), oldValue: '8px' }]);

      store.dispatch.tokenState.editMultipleTokens(updatedTokens);
      expect(store.getState().tokenState.tokens['core/default'][0]).toEqual({
        name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION, $extensions: figmaDefaults,
      });
    });

    it('does not list tokens as updated again after they were imported', () => {
      const store = initStore([{ name: 'spacing.sm', value: '8px', type: TokenTypes.DIMENSION }]);
      const payload = { dimensions: [withFigma('spacing.sm', '12px', { ...figmaDefaults, 'com.figma.scopes': ['GAP'] })] };

      store.dispatch.tokenState.setTokensFromVariables(payload);
      store.dispatch.tokenState.editMultipleTokens(store.getState().tokenState.importedTokens.updatedTokens);
      expect(store.getState().tokenState.tokens['core/default']).toEqual([
        {
          name: 'spacing.sm', value: '12px', type: TokenTypes.DIMENSION, $extensions: { 'com.figma.scopes': ['GAP'] },
        },
      ]);

      store.dispatch.tokenState.setTokensFromVariables(payload);
      expect(store.getState().tokenState.importedTokens.updatedTokens).toEqual([]);
    });
  });

  it('keeps font weights imported as plain numbers, numeric values and aliases as fontWeights', () => {
    const store = initStore([
      { name: 'fontWeight.regular', value: '400', type: TokenTypes.FONT_WEIGHTS },
      { name: 'fontWeight.bold', value: 700, type: TokenTypes.FONT_WEIGHTS },
      { name: 'fontWeight.body', value: '{fontWeight.light}', type: TokenTypes.FONT_WEIGHTS },
    ]);

    store.dispatch.tokenState.setTokensFromVariables({
      numbers: [
        variable('fontWeight.regular', 500, TokenTypes.NUMBER),
        variable('fontWeight.bold', 700, TokenTypes.NUMBER),
        variable('fontWeight.body', '{fontWeight.regular}', TokenTypes.NUMBER),
      ],
    });

    expect(store.getState().tokenState.importedTokens.updatedTokens).toEqual([
      {
        name: 'fontWeight.regular', value: '500', oldValue: '400', type: TokenTypes.FONT_WEIGHTS, parent: 'core/default',
      },
      {
        name: 'fontWeight.body', value: '{fontWeight.regular}', oldValue: '{fontWeight.light}', type: TokenTypes.FONT_WEIGHTS, parent: 'core/default',
      },
    ]);
  });

  it('keeps the value type of a font weight that pullVariables already imported as fontWeights', () => {
    const store = initStore([
      { name: 'fontWeight.regular', value: '400', type: TokenTypes.FONT_WEIGHTS },
      { name: 'fontWeight.numeric', value: 400 as unknown as string, type: TokenTypes.FONT_WEIGHTS },
      { name: 'fontWeight.bold', value: 700 as unknown as string, type: TokenTypes.FONT_WEIGHTS },
    ]);

    // What pullVariables sends for variables scoped to font weight alone
    store.dispatch.tokenState.setTokensFromVariables({
      numbers: [
        variable('fontWeight.regular', '400', TokenTypes.FONT_WEIGHTS),
        variable('fontWeight.numeric', '400', TokenTypes.FONT_WEIGHTS),
        variable('fontWeight.bold', '600', TokenTypes.FONT_WEIGHTS),
        variable('fontWeight.new', '500', TokenTypes.FONT_WEIGHTS),
      ],
    });

    expect(store.getState().tokenState.importedTokens).toEqual({
      newTokens: [{
        name: 'fontWeight.new', value: '500', type: TokenTypes.FONT_WEIGHTS, parent: 'core/default',
      }],
      updatedTokens: [{
        name: 'fontWeight.bold', value: 600, oldValue: 700, type: TokenTypes.FONT_WEIGHTS, parent: 'core/default',
      }],
    });
  });

  describe('comparing extensions', () => {
    const figmaExtensions = {
      'com.figma.scopes': ['GAP', 'WIDTH_HEIGHT'],
      'com.figma.hiddenFromPublishing': true,
      'com.figma.codeSyntax': { Web: '--gap', Android: 'gap' },
    };
    const importGap = (store: Store, $extensions: Record<string, unknown> = figmaExtensions) => {
      store.dispatch.tokenState.setTokensFromVariables({
        dimensions: [{ ...variable('gap', '8px'), $extensions }],
      });
      return store.getState().tokenState.importedTokens.updatedTokens;
    };

    it('ignores ids and other keys that Figma does not send', () => {
      const store = initStore([{
        name: 'gap',
        value: '8px',
        type: TokenTypes.DIMENSION,
        $extensions: {
          id: 'server-id',
          'studio.tokens': { id: 'legacy-id' },
          'com.figma': { scopes: ['GAP'] },
          ...figmaExtensions,
        },
      } as AnyTokenList[number]]);

      expect(importGap(store)).toEqual([]);
    });

    it('does not list a token created in the plugin, which has an id', () => {
      const store = initStore([]);
      store.dispatch.tokenState.createToken({
        parent: 'core/default', name: 'gap', value: '8px', type: TokenTypes.DIMENSION,
      } as UpdateTokenPayload);

      expect(importGap(store, { 'com.figma.scopes': ['ALL_SCOPES'], 'com.figma.hiddenFromPublishing': false })).toEqual([]);
    });

    it('ignores the order of keys, scopes and code syntax platforms', () => {
      const store = initStore([{
        name: 'gap',
        value: '8px',
        type: TokenTypes.DIMENSION,
        $extensions: {
          'com.figma.codeSyntax': { Android: 'gap', Web: '--gap' },
          'com.figma.hiddenFromPublishing': true,
          'com.figma.scopes': ['WIDTH_HEIGHT', 'GAP'],
        },
      }]);

      expect(importGap(store)).toEqual([]);
    });

    it('still lists a token whose scopes or code syntax changed in Figma', () => {
      const store = initStore([{
        name: 'gap', value: '8px', type: TokenTypes.DIMENSION, $extensions: { 'studio.tokens': { id: 'legacy-id' }, ...figmaExtensions },
      }]);

      expect(importGap(store, { ...figmaExtensions, 'com.figma.scopes': ['GAP'] })).toHaveLength(1);
      expect(importGap(store, { ...figmaExtensions, 'com.figma.codeSyntax': { Web: '--space' } })).toHaveLength(1);
    });
  });

  it('leaves other values and other token types as imported', () => {
    const store = initStore([
      { name: 'fontWeight.regular', value: '400', type: TokenTypes.FONT_WEIGHTS },
      { name: 'fontWeight.name', value: 'Bold', type: TokenTypes.FONT_WEIGHTS },
      { name: 'size.sm', value: '8', type: TokenTypes.SIZING },
    ]);

    store.dispatch.tokenState.setTokensFromVariables({
      dimensions: [variable('fontWeight.regular', '25rem'), variable('size.sm', '12px')],
      strings: [variable('fontWeight.name', 'Medium', TokenTypes.TEXT)],
    });

    expect(store.getState().tokenState.importedTokens.updatedTokens).toEqual([
      {
        name: 'fontWeight.regular', value: '25rem', oldValue: '400', type: TokenTypes.DIMENSION, parent: 'core/default',
      },
      {
        name: 'size.sm', value: '12px', oldValue: '8', type: TokenTypes.DIMENSION, parent: 'core/default',
      },
      {
        name: 'fontWeight.name', value: 'Medium', oldValue: 'Bold', type: TokenTypes.TEXT, parent: 'core/default',
      },
    ]);
  });
});

describe('editToken extensions', () => {
  it('removes extensions the edit no longer has', () => {
    const store: Store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: {
              global: [
                {
                  name: 'red',
                  value: '#ff0000',
                  type: TokenTypes.COLOR,
                  $extensions: { 'studio.tokens': { modify: { type: 'lighten', value: '0.2', space: 'lch' } } },
                },
                {
                  name: 'gap', value: '8px', type: TokenTypes.DIMENSION, $extensions: { 'com.figma.scopes': ['GAP'] },
                },
              ],
            },
          },
        },
      },
      models,
    });

    // What EditTokenForm sends after removing the color modifier and the variable scopes
    store.dispatch.tokenState.editToken({
      parent: 'global', name: 'red', value: '#ff0000', type: TokenTypes.COLOR, $extensions: { 'studio.tokens': undefined },
    } as UpdateTokenPayload);
    store.dispatch.tokenState.editToken({
      parent: 'global', name: 'gap', value: '8px', type: TokenTypes.DIMENSION, $extensions: {},
    } as UpdateTokenPayload);

    expect(store.getState().tokenState.tokens.global).toEqual([
      { name: 'red', value: '#ff0000', type: TokenTypes.COLOR },
      { name: 'gap', value: '8px', type: TokenTypes.DIMENSION },
    ]);
  });
});

describe('pushThemesToStudio', () => {
  const dispatchPush = async (provider: StorageProviderType) => {
    const store: Store = init<RootModel>({ models });
    store.dispatch.uiState.setApiData({ provider } as any);
    await store.dispatch.tokenState.pushThemesToStudio(['a', 'b']);
  };

  beforeEach(() => {
    mockPushThemes.mockReset();
  });

  it('pushes the given themes for a Studio sync', async () => {
    await dispatchPush(StorageProviderType.TOKENS_STUDIO_OAUTH);

    expect(mockPushThemes).toHaveBeenCalledWith(['a', 'b']);
  });

  it('is never called for another storage provider', async () => {
    await dispatchPush(StorageProviderType.GITHUB);

    expect(mockPushThemes).not.toHaveBeenCalled();
  });
});

describe('updateDocument compression deduplication and caching', () => {
  it('compresses tokens and themes at most once per unique object reference across updateDocument calls', async () => {
    const compressMock = compressToUTF16 as jest.Mock;
    const freshTokens = {
      global: [
        { name: 'color.primary', value: '#ff0000', type: TokenTypes.COLOR },
      ],
      secondary: [
        { name: 'color.secondary', value: '#00ff00', type: TokenTypes.COLOR },
      ],
    };
    const freshThemes = [
      { id: 'light', name: 'Light', selectedTokenSets: { global: TokenSetStatus.ENABLED } },
    ];
    const store: Store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: freshTokens,
            themes: freshThemes,
            usedTokenSet: { global: TokenSetStatus.ENABLED, secondary: TokenSetStatus.DISABLED },
            activeTheme: {},
            activeTokenSet: 'global',
            collapsedTokenSets: [],
            collapsedTokens: [],
            lastSyncedState: '[]',
            tokenFormat: 'legacy',
            tokensSize: 0,
            themesSize: 0,
            compressedTokens: '',
            compressedThemes: '',
          },
          uiState: {
            storageType: { provider: StorageProviderType.LOCAL },
          },
          settings: {
            updateRemote: false,
            updateOnChange: false,
            shouldSwapStyles: false,
            storeTokenIdInJsonEditor: false,
          },
        },
      },
      models,
    });

    mockedUpdateTokensOnSources.mockClear();
    compressMock.mockClear();

    // First updateDocument: compresses tokens once and themes once (not twice each!)
    await store.dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
    expect(compressMock).toHaveBeenCalledTimes(2);
    const actualCompress = jest.requireActual('lz-string').compressToUTF16;
    expect(store.getState().tokenState.compressedTokens).toBe(actualCompress(JSON.stringify(freshTokens)));
    expect(store.getState().tokenState.compressedThemes).toBe(actualCompress(JSON.stringify(freshThemes)));

    compressMock.mockClear();

    // Toggling used token set does not change tokens or themes references -> 0 compressions!
    await store.dispatch.tokenState.toggleUsedTokenSet('secondary');
    expect(compressMock).toHaveBeenCalledTimes(0);

    // Changing active theme does not change tokens or themes references -> 0 compressions!
    await store.dispatch.tokenState.setActiveTheme({ newActiveTheme: { [INTERNAL_THEMES_NO_GROUP]: 'light' }, shouldUpdateNodes: false });
    expect(compressMock).toHaveBeenCalledTimes(0);

    // Editing a token changes tokens reference only -> compresses tokens once, reuses cached themes (1 call total)
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      name: 'color.primary',
      value: '#0000ff',
      type: TokenTypes.COLOR,
      shouldUpdate: true,
    } as UpdateTokenPayload);
    expect(compressMock).toHaveBeenCalledTimes(1);
  });

  it('batches multiple duplicate deletions into a single updateDocument call', async () => {
    const store: Store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: {
              global: [
                { name: 'dup.a', value: '1', type: TokenTypes.OTHER },
                { name: 'dup.a', value: '2', type: TokenTypes.OTHER },
                { name: 'dup.b', value: '3', type: TokenTypes.OTHER },
                { name: 'dup.b', value: '4', type: TokenTypes.OTHER },
              ],
            },
            themes: [],
            usedTokenSet: { global: TokenSetStatus.ENABLED },
            activeTheme: {},
            activeTokenSet: 'global',
            collapsedTokenSets: [],
            collapsedTokens: [],
            lastSyncedState: '[]',
            tokensSize: 0,
            themesSize: 0,
          },
          uiState: {
            storageType: { provider: StorageProviderType.LOCAL },
          },
          settings: {
            updateRemote: false,
            updateOnChange: false,
            storeTokenIdInJsonEditor: false,
          },
        },
      },
      models,
    });

    mockedUpdateTokensOnSources.mockClear();

    await store.dispatch.tokenState.deleteDuplicateTokens([
      { parent: 'global', path: 'dup.a', index: 1 },
      { parent: 'global', path: 'dup.b', index: 0 },
    ]);

    expect(store.getState().tokenState.tokens.global).toEqual([
      { name: 'dup.a', value: '2', type: TokenTypes.OTHER },
      { name: 'dup.b', value: '3', type: TokenTypes.OTHER },
    ]);
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
  });

  it('measures tokensSize and themesSize in UTF-8 bytes matching checkStorageSize', async () => {
    const tokens = {
      global: Array.from({ length: 120 }, (_, i) => ({
        name: `color.palette.${i}`,
        value: `#${((i * 1037389) % 0x1000000).toString(16).padStart(6, '0')}`,
        type: TokenTypes.COLOR,
      })),
    };
    const themes = [
      { id: 'light', name: 'Light Theme', selectedTokenSets: { global: TokenSetStatus.ENABLED } },
    ];
    const actualCompress = jest.requireActual('lz-string').compressToUTF16;
    const compressedTokens = actualCompress(JSON.stringify(tokens));
    const compressedThemes = actualCompress(JSON.stringify(themes));

    // Confirm UTF-8 byte length differs from UTF-16 byte length for compressed UTF-16 output
    const utf8TokensKB = Number((getUTF8StringSize(compressedTokens) / 1024).toFixed(1));
    const utf16TokensKB = Number((getUTF16StringSize(compressedTokens) / 1024).toFixed(1));
    expect(utf8TokensKB).not.toBe(utf16TokensKB);
    expect(utf8TokensKB).toBe(checkStorageSize(tokens));

    const store: Store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens,
            themes,
            usedTokenSet: { global: TokenSetStatus.ENABLED },
            activeTheme: {},
            activeTokenSet: 'global',
            collapsedTokenSets: [],
            collapsedTokens: [],
            lastSyncedState: '[]',
            tokensSize: 0,
            themesSize: 0,
            compressedTokens: '',
            compressedThemes: '',
          },
          uiState: {
            storageType: { provider: StorageProviderType.LOCAL },
          },
          settings: {
            updateRemote: false,
            updateOnChange: false,
            storeTokenIdInJsonEditor: false,
          },
        },
      },
      models,
    });

    mockedUpdateTokensOnSources.mockClear();
    await store.dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

    const expectedThemesKB = Number((getUTF8StringSize(compressedThemes) / 1024).toFixed(1));
    expect(store.getState().tokenState.tokensSize).toBe(utf8TokensKB);
    expect(store.getState().tokenState.themesSize).toBe(expectedThemesKB);
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledWith(expect.objectContaining({
      tokensSize: utf8TokensKB,
      themesSize: expectedThemesKB,
    }));
  });

  it('aborts updateDocument without overwriting cached tokens when compressToUTF16 throws', async () => {
    const compressMock = compressToUTF16 as jest.Mock;
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const existingCompressed = 'previously-cached-compressed-tokens';
    const freshTokens = {
      global: [{ name: 'color.broken', value: '#123456', type: TokenTypes.COLOR }],
    };

    const store: Store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: freshTokens,
            themes: [],
            usedTokenSet: { global: TokenSetStatus.ENABLED },
            activeTheme: {},
            activeTokenSet: 'global',
            collapsedTokenSets: [],
            collapsedTokens: [],
            lastSyncedState: '[]',
            tokensSize: 5,
            themesSize: 1,
            compressedTokens: existingCompressed,
            compressedThemes: 'previously-cached-themes',
          },
          uiState: {
            storageType: { provider: StorageProviderType.GITHUB },
          },
          settings: {
            updateRemote: false,
            updateOnChange: false,
            storeTokenIdInJsonEditor: false,
          },
        },
      },
      models,
    });

    mockedUpdateTokensOnSources.mockClear();
    compressMock.mockImplementationOnce(() => {
      throw new Error('Compression failed');
    });

    await store.dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

    expect(mockedUpdateTokensOnSources).not.toHaveBeenCalled();
    expect(store.getState().tokenState.compressedTokens).toBe(existingCompressed);
    expect(consoleErrorSpy).toHaveBeenCalledWith('Error updating document', expect.any(Error));
    consoleErrorSpy.mockRestore();
  });

  it('sends fresh checkForChanges: true in UPDATE on the first edit of a synced remote file', async () => {
    const syncedTokens = {
      global: [
        { name: 'color.primary', value: '#ff0000', type: TokenTypes.COLOR },
      ],
    };
    const syncedThemes: any[] = [];
    const lastSyncedState = JSON.stringify([syncedTokens, syncedThemes, TokenFormatOptions.Legacy], null, 2);

    const store: Store = init<RootModel>({
      redux: {
        initialState: {
          tokenState: {
            tokens: syncedTokens,
            themes: syncedThemes,
            usedTokenSet: { global: TokenSetStatus.ENABLED },
            activeTheme: {},
            activeTokenSet: 'global',
            collapsedTokenSets: [],
            collapsedTokens: [],
            lastSyncedState,
            checkForChanges: false,
            tokenFormat: TokenFormatOptions.Legacy,
            tokensSize: 0,
            themesSize: 0,
            compressedTokens: '',
            compressedThemes: '',
          },
          uiState: {
            storageType: { provider: StorageProviderType.GITHUB },
          },
          settings: {
            updateRemote: false,
            updateOnChange: false,
            shouldSwapStyles: false,
            storeTokenIdInJsonEditor: false,
          },
        },
      },
      models,
    });

    mockedUpdateTokensOnSources.mockClear();

    // Single edit on a synced remote file: checkForChanges flips false -> true
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      name: 'color.primary',
      value: '#00ff00',
      type: TokenTypes.COLOR,
      shouldUpdate: true,
    } as UpdateTokenPayload);

    expect(store.getState().tokenState.checkForChanges).toBe(true);
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources).toHaveBeenLastCalledWith(expect.objectContaining({
      checkForChanges: true,
    }));

    // Reverting back to the synced value flips checkForChanges true -> false in the same UPDATE
    mockedUpdateTokensOnSources.mockClear();
    await store.dispatch.tokenState.editToken({
      parent: 'global',
      name: 'color.primary',
      value: '#ff0000',
      type: TokenTypes.COLOR,
      shouldUpdate: true,
    } as UpdateTokenPayload);

    expect(store.getState().tokenState.checkForChanges).toBe(false);
    expect(mockedUpdateTokensOnSources).toHaveBeenCalledTimes(1);
    expect(mockedUpdateTokensOnSources).toHaveBeenLastCalledWith(expect.objectContaining({
      checkForChanges: false,
    }));
  });
});
