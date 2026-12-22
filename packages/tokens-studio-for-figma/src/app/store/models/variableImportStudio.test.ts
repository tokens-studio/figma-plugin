import { init, RematchStore } from '@rematch/core';
import { RootModel } from '@/types/RootModel';
import { models } from './index';
import { TokenTypes } from '@/constants/TokenTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth } from '../providers/tokens-studio/tokensStudioOAuth';
import { pushThemeToTokensStudioOAuth } from './effects/tokenState/utils/pushThemeToTokensStudioOAuth';
import type { ThemeObject } from '@/types';

// A variable import for a Tokens Studio project, through the real store: the plugin's VARIABLES message
// (setTokensFromVariables, then setThemesFromVariables, as Initiator dispatches them), then the dialog's Import all.

type Store = RematchStore<RootModel, Record<string, never>>;

let mockStore: Store;
jest.mock('@/app/store', () => ({
  store: {
    getState: () => mockStore.getState(),
    get dispatch() { return mockStore.dispatch; },
  },
}));

jest.mock('../updateSources', () => jest.fn());

jest.mock('../providers/tokens-studio/tokensStudioOAuth', () => ({
  ...jest.requireActual('../providers/tokens-studio/tokensStudioOAuth'),
  pushToTokensStudioOAuth: jest.fn(),
}));

jest.mock('./effects/tokenState/utils/pushThemeToTokensStudioOAuth', () => ({
  pushThemeToTokensStudioOAuth: jest.fn(),
  notifyThemePushFailures: jest.fn(),
}));

const mockPush = jest.mocked(pushToTokensStudioOAuth);
const mockPushTheme = jest.mocked(pushThemeToTokensStudioOAuth);

const flush = () => new Promise((resolve) => {
  setTimeout(resolve, 0);
});

// The Studio theme of the Night mode: it also selects the Default mode's set, and has a style linked.
const studioNight: ThemeObject = {
  id: '7c1e0b6a-studio-night',
  name: 'Night',
  group: 'Scheme',
  selectedTokenSets: { 'Scheme/Default': TokenSetStatus.SOURCE, 'Scheme/Night': TokenSetStatus.ENABLED },
  $figmaStyleReferences: { 'color.bg': 'S:night-bg' },
  $figmaVariableReferences: {},
  $figmaCollectionId: 'VariableCollectionId:1',
  $figmaModeId: '1:1',
};

// What pullVariables makes of that mode: a local id, only its own set, and no style references.
const importedNight: ThemeObject = {
  id: 'scheme-night',
  name: 'Night',
  group: 'Scheme',
  selectedTokenSets: { 'Scheme/Night': TokenSetStatus.ENABLED },
  $figmaStyleReferences: {},
  $figmaVariableReferences: { 'color.bg': 'variable-key' },
  $figmaCollectionId: 'VariableCollectionId:1',
  $figmaModeId: '1:1',
};

const nightTokens = [
  {
    name: 'color.bg', value: '#000000', type: TokenTypes.COLOR, $extensions: { id: 'token-night-bg' },
  },
  {
    name: 'color.fg', value: '#ffffff', type: TokenTypes.COLOR, $extensions: { id: 'token-night-fg' },
  },
];

const initStore = (provider = StorageProviderType.TOKENS_STUDIO_OAUTH) => {
  mockStore = init<RootModel>({
    redux: {
      initialState: {
        tokenState: {
          tokens: { 'Scheme/Night': nightTokens },
          themes: [studioNight],
          tokenSetMetadata: { 'Scheme/Night': { id: 'set-night', isDynamic: false } },
          remoteData: { tokens: { 'Scheme/Night': nightTokens }, themes: [studioNight] },
          importedTokens: { newTokens: [], updatedTokens: [] },
          importedThemes: { newThemes: [], updatedThemes: [] },
        },
      },
    },
    models,
  }) as Store;
  mockStore.dispatch.uiState.setApiData({
    provider, id: 'project-1', changeSetId: 'change-set-1', branch: 'main',
  } as any);
};

// pullVariables found color.bg changed in Figma, and nothing new.
const receiveVariables = async () => {
  mockStore.dispatch.tokenState.setTokensFromVariables({
    colors: [
      {
        name: 'color.bg', value: '#111111', type: TokenTypes.COLOR, parent: 'Scheme/Night',
      },
      {
        name: 'color.fg', value: '#ffffff', type: TokenTypes.COLOR, parent: 'Scheme/Night',
      },
    ],
  } as any);
  mockStore.dispatch.tokenState.setThemesFromVariables([importedNight]);
  await flush();
};

describe('variable import into a Tokens Studio project', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPush.mockResolvedValue({ data: {} });
    mockPushTheme.mockResolvedValue({ ok: true } as any);
  });

  it('updates the Studio theme under its own id and keeps its style references', async () => {
    initStore();

    await receiveVariables();

    const [updatedTheme] = mockStore.getState().tokenState.importedThemes.updatedThemes;
    expect(updatedTheme).toEqual(expect.objectContaining({
      id: studioNight.id,
      $figmaStyleReferences: studioNight.$figmaStyleReferences,
      $figmaVariableReferences: importedNight.$figmaVariableReferences,
    }));
    expect(mockPushTheme).toHaveBeenCalledWith(
      expect.objectContaining({ id: studioNight.id, $figmaStyleReferences: studioNight.$figmaStyleReferences }),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it('pushes each theme once when the import has no new tokens', async () => {
    initStore();

    await receiveVariables();

    expect(mockPushTheme).toHaveBeenCalledTimes(1);
  });

  it('saves the changed values to Studio on Import all', async () => {
    initStore();
    await receiveVariables();
    mockPush.mockClear();

    mockStore.dispatch.tokenState.editMultipleTokens(mockStore.getState().tokenState.importedTokens.updatedTokens as any);
    await flush();

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({
      action: 'EDIT_TOKEN',
      data: expect.objectContaining({
        id: 'token-night-bg', name: 'color.bg', value: '#111111', token_set_id: 'set-night',
      }),
    }));
  });

  it("leaves Studio alone for the changed tokens of a set it doesn't have, such as a renamed collection's", async () => {
    initStore();
    // Import all applied a rename: the set holds the old set's tokens and ids, and Studio has it under another name.
    mockStore.dispatch.tokenState.setTokens({ 'Scheme/Midnight': nightTokens });
    mockStore.dispatch.tokenState.setTokenSetMetadata({ 'Scheme/Midnight': { id: 'set-midnight', isDynamic: false } });

    mockStore.dispatch.tokenState.editMultipleTokens([{
      name: 'color.bg', value: '#111111', type: TokenTypes.COLOR, parent: 'Scheme/Midnight',
    }] as any);
    await flush();

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockStore.getState().tokenState.tokens['Scheme/Midnight'][0].value).toBe('#111111');
  });

  it('keeps the local behaviour for other storage providers', async () => {
    initStore(StorageProviderType.LOCAL);

    await receiveVariables();
    mockStore.dispatch.tokenState.editMultipleTokens(mockStore.getState().tokenState.importedTokens.updatedTokens as any);
    await flush();

    expect(mockStore.getState().tokenState.importedThemes.updatedThemes[0]).toEqual(expect.objectContaining({
      id: importedNight.id,
      $figmaStyleReferences: {},
    }));
    expect(mockStore.getState().tokenState.tokens['Scheme/Night'][0].value).toBe('#111111');
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockPushTheme).not.toHaveBeenCalled();
  });
});
