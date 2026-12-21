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

const setup = ({ provider = StorageProviderType.TOKENS_STUDIO_OAUTH, context = CONTEXT as typeof CONTEXT | null, resolved = null as Record<string, string> | null } = {}) => {
  const store = createMockStore({
    uiState: { storageType: { provider, id: 'project-1' }, api: { provider, id: 'project-1' } } as any,
    settings: { variablesNumber: true, stylesColor: true },
    tokenState: {
      serverResolverContext: context,
      serverResolvedTokens: resolved,
      tokens: {
        core: [
          { name: 'number.base', type: TokenTypes.NUMBER, value: '1' },
          // Studio knows round_to(), the plugin's own resolver does not.
          { name: 'number.a', type: TokenTypes.NUMBER, value: 'round_to({number.base} / 1.333, 3)' },
          { name: 'color.a', type: TokenTypes.COLOR, value: '#ff0000' },
        ],
      },
      themes: ['light', 'dark'].map((id) => ({
        id, name: id, group: 'mode', selectedTokenSets: { core: TokenSetStatus.ENABLED },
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
    await act(async () => { done = await result.current.createVariablesFromThemes(['light', 'dark']); });
    return done;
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
    ['one of the themes fails', () => fetchMock.mockResolvedValueOnce(answer(200, { data: {} })).mockResolvedValueOnce(answer(500, {})), '(500)'],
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

  describe('styles', () => {
    const exportStyles = async (result: ReturnType<typeof setup>['result']) => {
      await act(async () => { await result.current.createStylesFromSelectedThemes(['light']); });
    };

    it('creates none while the values from Studio are missing', async () => {
      const { result, store } = setup();

      await exportStyles(result);

      expect(sentTypes()).not.toContain(AsyncMessageTypes.CREATE_STYLES);
      expect(store.dispatch.tokenState.pushThemesToStudio).not.toHaveBeenCalled();
      expect(errorShown()).toEqual([expect.stringContaining('No styles were exported to Figma')]);
      expect(store.getState().uiState.backgroundJobs).toEqual([]);
    });

    it('creates them with the values from Studio, also when Studio returned none', async () => {
      await exportStyles(setup({ resolved: { 'color.a': '#00ff00' } }).result);
      expect(messageSpy).toHaveBeenCalledWith(expect.objectContaining({
        type: AsyncMessageTypes.CREATE_STYLES,
        tokens: [expect.objectContaining({ name: 'color.a', value: '#00ff00' })],
      }));

      messageSpy.mockClear();
      await exportStyles(setup({ resolved: {} }).result);
      expect(sentTypes()).toContain(AsyncMessageTypes.CREATE_STYLES);
    });

    it('creates them from local values for other sync providers', async () => {
      await exportStyles(setup({ provider: StorageProviderType.GITHUB, context: null }).result);

      expect(sentTypes()).toContain(AsyncMessageTypes.CREATE_STYLES);
      expect(errorShown()).toEqual([]);
    });
  });
});
