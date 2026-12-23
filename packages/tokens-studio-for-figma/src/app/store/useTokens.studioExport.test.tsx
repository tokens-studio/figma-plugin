import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMockStore } from '../../../tests/config/setupTest';
import useTokens from './useTokens';
import { useAuthStore } from './useAuthStore';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { notifyToUI } from '@/plugin/notifiers';

jest.mock('@/plugin/notifiers', () => ({
  ...jest.requireActual('@/plugin/notifiers'),
  notifyToUI: jest.fn(),
}));

const CONTEXT = { apiBaseUrl: 'https://studio.test', projectId: 'project-1', changeSetId: 'change-set-1' };

const NOTHING_TO_EXPORT = {
  variablesBoolean: false,
  variablesColor: false,
  variablesNumber: false,
  variablesString: false,
  variablesMotion: false,
  stylesColor: false,
  stylesTypography: false,
  stylesGradient: false,
  stylesEffect: false,
};

const setup = ({ provider = StorageProviderType.TOKENS_STUDIO_OAUTH, context = CONTEXT as typeof CONTEXT | null, settings = { variablesNumber: true, stylesColor: true } } = {}) => {
  const store = createMockStore({
    uiState: { storageType: { provider, id: 'project-1' }, api: { provider, id: 'project-1' } } as any,
    settings: { ...NOTHING_TO_EXPORT, ...settings },
    tokenState: {
      serverResolverContext: context,
      // The live preview has not loaded any values yet.
      serverResolvedTokens: null,
      activeTheme: { mode: 'dark' },
      usedTokenSet: { core: TokenSetStatus.ENABLED },
      tokens: {
        core: [
          { name: 'number.base', type: TokenTypes.NUMBER, value: '1' },
          // Studio knows round_to(), the plugin's own resolver does not.
          { name: 'number.a', type: TokenTypes.NUMBER, value: 'round_to({number.base} / 1.333, 3)' },
          { name: 'color.a', type: TokenTypes.COLOR, value: '#ff0000' },
        ],
      },
      themes: ['light', 'dark'].map((id) => ({
        id, name: id, group: 'mode', selectedTokenSets: { core: TokenSetStatus.ENABLED }, $figmaVariableReferences: { 'number.a': 'key-1', 'color.a': 'key-2' },
      })),
    },
  });
  const { result } = renderHook(() => useTokens(), {
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
  });
  jest.spyOn(store.dispatch.tokenState, 'assignVariableIdsToTheme').mockImplementation((() => {}) as any);
  jest.spyOn(store.dispatch.tokenState, 'assignStyleIdsToCurrentTheme').mockImplementation((() => {}) as any);
  jest.spyOn(store.dispatch.tokenState, 'pushThemesToStudio').mockImplementation((async () => {}) as any);
  return { store, result };
};

const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

describe('exporting themes from a Tokens Studio project', () => {
  const originalFetch = global.fetch;
  const originalAuth = useAuthStore.getState();
  const refreshTokens = jest.fn();
  const logout = jest.fn();
  let messageSpy: jest.SpyInstance;
  let fetchMock: jest.Mock;

  const sentTypes = () => messageSpy.mock.calls.map(([{ type }]) => type);
  const errorShown = () => jest.mocked(notifyToUI).mock.calls.filter(([, opts]) => opts?.error).map(([message]) => message);
  const exportVariables = async (result: ReturnType<typeof setup>['result']) => {
    let done: boolean | undefined;
    await act(async () => {
      const values = await result.current.prepareThemeExport(['light', 'dark']);
      done = !!values && await result.current.createVariablesFromThemes(['light', 'dark'], values);
    });
    return done;
  };
  const exportStyles = async (result: ReturnType<typeof setup>['result']) => {
    await act(async () => {
      const values = await result.current.prepareThemeExport(['light', 'dark']);
      if (values) await result.current.createStylesFromSelectedThemes(['light', 'dark'], values);
    });
  };
  const switchBranch = (store: ReturnType<typeof setup>['store']) => {
    store.dispatch.tokenState.setServerResolverContext({ ...CONTEXT, changeSetId: 'change-set-2' });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message')
      .mockImplementation((async ({ type }: { type: AsyncMessageTypes }) => ({
        type, variableIds: {}, totalVariables: 1, styleIds: {},
      })) as any);
    fetchMock = jest.fn();
    global.fetch = fetchMock as any;
    refreshTokens.mockImplementation(async () => {
      useAuthStore.setState({ oauthTokens: { ...useAuthStore.getState().oauthTokens, accessToken: 'renewed' } as any });
    });
    useAuthStore.setState({
      oauthTokens: { accessToken: 'stored', refreshToken: 'r', expiresAt: Date.now() + 3_600_000 } as any,
      refreshTokens,
      logout,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
    useAuthStore.setState(originalAuth, true);
  });

  it('sends the values Studio resolved for each theme', async () => {
    fetchMock.mockResolvedValue(answer(200, { data: { 'number.a': '0.75' } }));
    const { result } = setup();

    expect(await exportVariables(result)).toBe(true);
    expect(messageSpy).toHaveBeenCalledWith(expect.objectContaining({
      type: AsyncMessageTypes.CREATE_LOCAL_VARIABLES,
      serverResolvedTokens: { light: { 'number.a': '0.75' }, dark: { 'number.a': '0.75' } },
    }));
    expect(errorShown()).toEqual([]);
  });

  it('renews a sign-in Studio rejects, then exports', async () => {
    fetchMock.mockImplementation(async (_url, { headers }) => (
      headers.Authorization === 'Bearer renewed' ? answer(200, { data: { 'number.a': '0.75' } }) : answer(401, {})
    ));
    const { result } = setup();

    expect(await exportVariables(result)).toBe(true);
    expect(refreshTokens).toHaveBeenCalledTimes(1);
    expect(sentTypes()).toContain(AsyncMessageTypes.CREATE_LOCAL_VARIABLES);
  });

  it.each([
    ['the sign-in has ended', () => fetchMock.mockResolvedValue(answer(401, {})), 'sign-in has ended'],
    ['Studio fails', () => fetchMock.mockResolvedValue(answer(500, {})), '(500)'],
    ['the network fails', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch')), 'Failed to fetch'],
    ['one of the themes fails', () => fetchMock.mockResolvedValue(answer(200, { data: {} })).mockResolvedValueOnce(answer(500, {})), '(500)'],
    ['Studio answers without resolving', () => fetchMock.mockResolvedValue(answer(200, { data: {}, meta: { errors: { resolution_error: 'resolver unavailable' } } })), 'resolver unavailable'],
  ])('writes nothing to Figma when %s', async (_case, arrange, reason) => {
    arrange();
    const { result, store } = setup();

    expect(await exportVariables(result)).toBe(false);
    expect(sentTypes()).not.toContain(AsyncMessageTypes.CREATE_LOCAL_VARIABLES);
    expect(store.dispatch.tokenState.assignVariableIdsToTheme).not.toHaveBeenCalled();
    expect(errorShown()).toEqual([expect.stringContaining('Nothing was exported to Figma')]);
    expect(errorShown()[0]).toContain(reason);
    expect(store.getState().uiState.backgroundJobs).toEqual([]);
  });

  it('writes nothing to Figma when the user is signed out', async () => {
    useAuthStore.setState({ oauthTokens: null });
    const { result } = setup();

    expect(await exportVariables(result)).toBe(false);
    expect(sentTypes()).not.toContain(AsyncMessageTypes.CREATE_LOCAL_VARIABLES);
    expect(errorShown()[0]).toContain('sign-in has ended');
  });

  it('asks for a pull when the project was not loaded in this session', async () => {
    const { result } = setup({ context: null });

    expect(await exportVariables(result)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sentTypes()).not.toContain(AsyncMessageTypes.CREATE_LOCAL_VARIABLES);
    expect(errorShown()[0]).toContain('Pull from Tokens Studio');
  });

  it('keeps resolving locally for other sync providers', async () => {
    const { result } = setup({ provider: StorageProviderType.GITHUB, context: null });

    expect(await exportVariables(result)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(messageSpy).toHaveBeenCalledWith(expect.objectContaining({
      type: AsyncMessageTypes.CREATE_LOCAL_VARIABLES, serverResolvedTokens: null,
    }));
  });

  it('writes nothing to Figma when the branch changes while the values load', async () => {
    const { result, store } = setup();
    fetchMock.mockImplementation(async () => { switchBranch(store); return answer(200, { data: {} }); });

    expect(await exportVariables(result)).toBe(false);
    expect(sentTypes()).toEqual([]);
    expect(errorShown()).toEqual([expect.stringContaining('Nothing was exported to Figma')]);
  });

  it('gives the links to no theme when the branch changes while Figma creates the variables', async () => {
    fetchMock.mockResolvedValue(answer(200, { data: {} }));
    const { result, store } = setup();
    messageSpy.mockImplementation((async () => { switchBranch(store); return { variableIds: { light: {} } }; }) as any);

    expect(await exportVariables(result)).toBe(false);
    expect(store.dispatch.tokenState.assignVariableIdsToTheme).not.toHaveBeenCalled();
    expect(errorShown()).toEqual([expect.stringContaining('were not saved')]);
    expect(store.getState().uiState.backgroundJobs).toEqual([]);
  });

  it.each([
    ['each theme for variables', { variablesNumber: true }, 2],
    ['the active theme for styles', { stylesColor: true }, 1],
    ['nothing when the options export neither', {}, 0],
  ])('loads the values of %s', async (_case, settings, requests) => {
    fetchMock.mockResolvedValue(answer(200, { data: {} }));
    const { result } = setup({ settings: settings as any });

    await act(async () => { await result.current.prepareThemeExport(['light', 'dark']); });

    expect(fetchMock).toHaveBeenCalledTimes(requests);
  });

  it.each([[false, 2], [true, 1]])('deletes variables until the branch changes (changed: %s)', async (changes, deletions) => {
    fetchMock.mockResolvedValue(answer(200, { data: {} }));
    const { result, store } = setup();
    messageSpy.mockImplementation((async () => { if (changes) switchBranch(store); return { variableKeys: [] }; }) as any);

    let done: boolean | undefined;
    await act(async () => {
      const values = await result.current.prepareThemeExport(['light']);
      done = await result.current.removeVariablesForExport(['number.a', 'color.a'], values!);
    });

    expect(done).toBe(!changes);
    expect(sentTypes()).toEqual(Array(deletions).fill(AsyncMessageTypes.REMOVE_VARIABLES));
    expect(errorShown()).toEqual(changes ? [expect.stringContaining('The export stopped')] : []);
  });

  describe('styles', () => {
    const stylesOnly = { stylesColor: true } as any;

    it('loads the active theme\'s values itself, also when the preview has none yet', async () => {
      fetchMock.mockImplementation(async (_url, { headers }) => (
        headers.Authorization === 'Bearer renewed' ? answer(200, { data: { 'color.a': '#00ff00' } }) : answer(401, {})
      ));

      await exportStyles(setup({ settings: stylesOnly }).result);

      expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('mode')).toBe('dark');
      expect(messageSpy).toHaveBeenCalledWith(expect.objectContaining({
        type: AsyncMessageTypes.CREATE_STYLES,
        tokens: [expect.objectContaining({ name: 'color.a', value: '#00ff00' })],
      }));
      expect(errorShown()).toEqual([]);
    });

    it('creates none when Studio fails', async () => {
      fetchMock.mockResolvedValue(answer(500, {}));
      const { result, store } = setup({ settings: stylesOnly });

      await exportStyles(result);

      expect(sentTypes()).toEqual([]);
      expect(errorShown()).toEqual([expect.stringContaining('Nothing was exported to Figma')]);
      expect(store.getState().uiState.backgroundJobs).toEqual([]);
    });

    it('stops and saves no links when the branch changes while Figma creates the styles', async () => {
      fetchMock.mockResolvedValue(answer(200, { data: {} }));
      const { result, store } = setup({ settings: stylesOnly });
      messageSpy
        .mockImplementationOnce((async () => ({ styleIds: { 'color.a': 'S:1' } })) as any)
        .mockImplementationOnce((async () => { switchBranch(store); return { styleIds: { 'color.a': 'S:2' } }; }) as any);

      await exportStyles(result);

      expect(store.dispatch.tokenState.assignStyleIdsToCurrentTheme).toHaveBeenCalledTimes(1);
      expect(store.dispatch.tokenState.pushThemesToStudio).not.toHaveBeenCalled();
      expect(errorShown()).toEqual([expect.stringContaining('were not saved')]);
      expect(store.getState().uiState.backgroundJobs).toEqual([]);
    });

    it.each([[false, 1], [true, 0]])('removes unconnected styles unless the branch changes while the links are saved (changed: %s)', async (changes, removals) => {
      fetchMock.mockResolvedValue(answer(200, { data: {} }));
      const { result, store } = setup({ settings: { ...stylesOnly, removeStylesAndVariablesWithoutConnection: true } });
      jest.spyOn(store.dispatch.tokenState, 'pushThemesToStudio').mockImplementation((async () => { if (changes) switchBranch(store); }) as any);

      await exportStyles(result);

      expect(sentTypes().filter((type) => type === AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION)).toHaveLength(removals);
    });

    it('ends the progress display when Figma refuses a style', async () => {
      fetchMock.mockResolvedValue(answer(200, { data: {} }));
      const { result, store } = setup({ settings: stylesOnly });
      messageSpy.mockRejectedValue(new Error('Figma refused'));

      await expect(exportStyles(result)).rejects.toThrow('Figma refused');
      expect(store.getState().uiState.backgroundJobs).toEqual([]);
    });

    it('creates them from local values for other sync providers', async () => {
      await exportStyles(setup({ provider: StorageProviderType.GITHUB, context: null }).result);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(sentTypes()).toContain(AsyncMessageTypes.CREATE_STYLES);
      expect(errorShown()).toEqual([]);
    });
  });
});
