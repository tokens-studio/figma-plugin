import React from 'react';
import { Provider } from 'react-redux';
import {
  act, render, createMockStore, waitFor,
} from '../../../../tests/config/setupTest';
import Tokens from '../Tokens';
import * as stringifyTokensModule from '@/utils/stringifyTokens';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { TokenTypes } from '@/constants/TokenTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';

jest.mock('../TokenListing', () => () => <div data-testid="token-listing" />);
jest.mock('../TokensBottomBar', () => () => <div data-testid="tokens-bottom-bar" />);
jest.mock('../ToggleEmptyButton', () => () => <div />);
jest.mock('../TokenSetSelector', () => () => <div />);
jest.mock('../TokenFilter', () => () => <div />);
jest.mock('../ThemeSelector', () => ({ ThemeSelector: () => <div /> }));
jest.mock('../EditTokenFormModal', () => () => <div />);
jest.mock('../ManageThemesModal', () => ({ ManageThemesModal: () => <div /> }));
jest.mock('../JSONEditor', () => function MockJSONEditor({ stringTokens }: { stringTokens: string }) {
  return <textarea data-testid="json-editor" value={stringTokens} readOnly />;
});

describe('Tokens component performance guards', () => {
  let stringifySpy: jest.SpyInstance;
  let messageSpy: jest.SpyInstance;

  beforeEach(() => {
    stringifySpy = jest.spyOn(stringifyTokensModule, 'default');
    messageSpy = jest.spyOn(AsyncMessageChannel.ReactInstance, 'message').mockResolvedValue({} as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const createTokensStore = (overrides: Record<string, any> = {}) => createMockStore({
    tokenState: {
      tokens: {
        global: [
          { name: 'color.red', value: '#ff0000', type: TokenTypes.COLOR },
          { name: 'font.base', value: '16px', type: TokenTypes.DIMENSION },
        ],
      },
      activeTokenSet: 'global',
      usedTokenSet: { global: TokenSetStatus.ENABLED },
      stringTokens: '',
      hasUnsavedChanges: false,
      ...overrides.tokenState,
    },
    uiState: {
      activeTokensTab: 'list',
      ...overrides.uiState,
    },
    settings: {
      baseFontSize: '16',
      aliasBaseFontSize: '16',
      ...overrides.settings,
    },
  });

  it('does not call stringifyTokens or send SET_UI in list view when baseFontSize is unchanged', async () => {
    const mockStore = createTokensStore();

    render(
      <Provider store={mockStore}>
        <Tokens isActive />
      </Provider>,
    );

    expect(stringifySpy).not.toHaveBeenCalled();
    const setUiCalls = messageSpy.mock.calls.filter(([msg]) => msg?.type === AsyncMessageTypes.SET_UI);
    expect(setUiCalls).toHaveLength(0);

    // Updating tokens in list view still should not call stringifyTokens or send SET_UI
    act(() => {
      mockStore.dispatch.tokenState.setTokens({
        global: [
          { name: 'color.red', value: '#00ff00', type: TokenTypes.COLOR },
          { name: 'font.base', value: '16px', type: TokenTypes.DIMENSION },
        ],
      });
    });

    expect(stringifySpy).not.toHaveBeenCalled();
    const setUiCallsAfterEdit = messageSpy.mock.calls.filter(([msg]) => msg?.type === AsyncMessageTypes.SET_UI);
    expect(setUiCallsAfterEdit).toHaveLength(0);
  });

  it('computes stringifyTokens once when entering json view and tracks unsaved changes without re-stringifying', async () => {
    const mockStore = createTokensStore();

    render(
      <Provider store={mockStore}>
        <Tokens isActive />
      </Provider>,
    );

    expect(stringifySpy).not.toHaveBeenCalled();

    act(() => {
      mockStore.dispatch.uiState.setActiveTokensTab('json');
    });

    await waitFor(() => {
      expect(mockStore.getState().tokenState.stringTokens).toContain('#ff0000');
    });

    // Called exactly ONCE (not 3x!)
    expect(stringifySpy).toHaveBeenCalledTimes(1);
    expect(mockStore.getState().tokenState.hasUnsavedChanges).toBe(false);

    // Editing stringTokens marks hasUnsavedChanges=true without re-running stringifyTokens
    act(() => {
      mockStore.dispatch.tokenState.setStringTokens('{ "color": { "red": { "value": "#0000ff" } } }');
    });

    await waitFor(() => {
      expect(mockStore.getState().tokenState.hasUnsavedChanges).toBe(true);
    });
    expect(stringifySpy).toHaveBeenCalledTimes(1);
  });

  it('dispatches setBaseFontSize only when resolved baseFontSize actually changes', async () => {
    const mockStore = createTokensStore({
      settings: {
        baseFontSize: '16px',
        aliasBaseFontSize: '{font.base}',
      },
    });

    render(
      <Provider store={mockStore}>
        <Tokens isActive />
      </Provider>,
    );

    // Matches existing baseFontSize ('16px') -> no SET_UI IPC
    expect(messageSpy.mock.calls.filter(([msg]) => msg?.type === AsyncMessageTypes.SET_UI)).toHaveLength(0);

    // Change referenced token value -> should update baseFontSize and fire SET_UI once
    act(() => {
      mockStore.dispatch.tokenState.setTokens({
        global: [
          { name: 'color.red', value: '#ff0000', type: TokenTypes.COLOR },
          { name: 'font.base', value: '18px', type: TokenTypes.DIMENSION },
        ],
      });
    });

    await waitFor(() => {
      expect(mockStore.getState().settings.baseFontSize).toBe('18px');
    });
    expect(messageSpy.mock.calls.filter(([msg]) => msg?.type === AsyncMessageTypes.SET_UI)).toHaveLength(1);
  });
});
