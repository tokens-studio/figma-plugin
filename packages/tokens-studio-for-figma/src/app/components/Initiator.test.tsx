import React from 'react';
import { Provider } from 'react-redux';
import {
  render, fireEvent, resetStore, createMockStore,
} from '../../../tests/config/setupTest';
import App from './App';
import { store } from '../store';
import { Initiator } from './Initiator';
import { TokenTypes } from '@/constants/TokenTypes';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { Tabs } from '@/constants/Tabs';
import { UpdateMode } from '@/constants/UpdateMode';
import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'mock-uuid'),
}));

function sendMessage(pluginMessage: { type: string, [key: string]: unknown }) {
  fireEvent(window, new MessageEvent('message', { data: { pluginMessage } }));
}

function renderInitiator(mockStore = createMockStore({})) {
  render(<Provider store={mockStore}><Initiator /></Provider>);
  return mockStore;
}

describe('Initiator', () => {
  beforeEach(() => {
    resetStore();
  });

  it('set main node selection values with specific order when one node is selected', async () => {
    const mockStore = renderInitiator();
    sendMessage({
      type: 'selection',
      selectionValues: [{
        category: 'sizing',
        type: 'sizing',
        value: 'sizing.xs',
      },
      {
        category: 'opacity',
        type: 'opacity',
        value: 'opacity.50',
      },
      {
        category: 'fontSizes',
        type: 'fontSizes',
        value: 'font-size.12',
      }],
      selectedNodes: 1,
      mainNodeSelectionValues: [{
        sizing: 'sizing.xs',
        opacity: 'opacity.50',
        fontSizes: 'font-size.12',
      }],
    });
    expect(mockStore.getState().uiState.mainNodeSelectionValues).toEqual({
      sizing: 'sizing.xs',
      opacity: 'opacity.50',
      fontSizes: 'font-size.12',
    });
    expect(mockStore.getState().uiState.selectionValues).toEqual([{
      category: 'sizing',
      type: 'sizing',
      value: 'sizing.xs',
    },
    {
      category: 'opacity',
      type: 'opacity',
      value: 'opacity.50',
    },
    {
      category: 'fontSizes',
      type: 'fontSizes',
      value: 'font-size.12',
    }]);
  });

  it('set main node selection values with specific order when multi nodes are selected', async () => {
    const mockStore = renderInitiator();

    sendMessage({
      type: 'selection',
      mainNodeSelectionValues: [{
        sizing: 'sizing.xs',
      }, {
        opacity: 'opacity.50',
        fontSizes: 'font-size.12',
      }],
    });
    expect(mockStore.getState().uiState.mainNodeSelectionValues).toEqual({
      sizing: 'sizing.xs',
      opacity: 'opacity.50',
      fontSizes: 'font-size.12',
    });
  });

  it('reset main node selection value when there is no main node selection values', async () => {
    render(<App />);
    sendMessage({
      type: 'selection',
      mainNodeSelectionValues: [],
    });
    expect(store.getState().uiState.mainNodeSelectionValues).toEqual({});
  });

  it('reset selection value when there is no selection values', () => {
    render(<App />);
    sendMessage({
      type: 'selection',
      mainNodeSelectionValues: [],
    });
    expect(store.getState().uiState.selectionValues).toEqual([]);
  });

  it('should send no selection', () => {
    const mockStore = createMockStore({
      uiState: {
        disabled: false,
        selectedLayers: 10,
        selectionValues: [
          {
            category: TokenTypes.COLOR,
            type: TokenTypes.COLOR,
            value: '#ff0000',
            nodes: [],
          },
        ],
        mainNodeSelectionValues: {
          color: '#ff0000',
        },
      },
    });

    renderInitiator(mockStore);

    sendMessage({
      type: 'noselection',
    });

    const state = mockStore.getState();
    expect(state.uiState.disabled).toEqual(true);
    expect(state.uiState.selectedLayers).toEqual(0);
    expect(state.uiState.selectionValues).toEqual([]);
    expect(state.uiState.mainNodeSelectionValues).toEqual({});
  });

  it('applies each selection message as a single store update', () => {
    const mockStore = createMockStore({ uiState: { disabled: true } });
    renderInitiator(mockStore);
    const listener = jest.fn();
    mockStore.subscribe(listener);

    sendMessage({
      type: 'selection',
      selectedNodes: 2,
      selectionValues: [{ category: 'sizing', type: 'sizing', value: 'sizing.xs' }],
      mainNodeSelectionValues: [{ sizing: 'sizing.xs' }],
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(mockStore.getState().uiState).toEqual(expect.objectContaining({
      disabled: false,
      selectedLayers: 2,
      mainNodeSelectionValues: { sizing: 'sizing.xs' },
      selectionValues: [{ category: 'sizing', type: 'sizing', value: 'sizing.xs' }],
    }));

    sendMessage({ type: 'noselection' });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('should be able to set tokens', () => {
    const mockStore = renderInitiator();

    sendMessage({
      type: 'set_tokens',
      values: {
        version: '',
        updatedAt: '',
        values: {
          global: [
            {
              type: TokenTypes.COLOR,
              name: 'colors.red',
              value: '#ff0000',
            },
          ],
        },
        usedTokenSet: {},
        checkForChanges: true,
        activeTheme: {},
        themes: [],
        storageType: {
          provider: StorageProviderType.LOCAL,
        },
      },
    });

    const state = mockStore.getState();
    expect(state.tokenState.tokens).toEqual({
      global: [
        {
          type: TokenTypes.COLOR,
          name: 'colors.red',
          value: '#ff0000',
        },
      ],
    });
    expect(state.uiState.activeTab).toEqual(Tabs.TOKENS);
  });

  it('should skip to start screen when there is no tokens', () => {
    const mockStore = renderInitiator();

    sendMessage({
      type: 'set_tokens',
      values: {
        version: '',
        updatedAt: '',
        values: {},
        usedTokenSet: {},
        checkForChanges: true,
        activeTheme: {},
        themes: [],
        storageType: {
          provider: StorageProviderType.LOCAL,
        },
      },
    });

    const state = mockStore.getState();
    expect(state.uiState.activeTab).toEqual(Tabs.START);
  });

  it('should be able to set tokens', () => {
    const mockStore = renderInitiator();

    sendMessage({
      type: 'apiProviders',
      providers: [
        {
          provider: StorageProviderType.GITHUB,
        },
      ],
    });

    const state = mockStore.getState();
    expect(state.uiState.apiProviders).toEqual([
      {
        provider: StorageProviderType.GITHUB,
      },
    ]);
  });

  it('should be able to show empty groups', () => {
    const mockStore = renderInitiator();

    sendMessage({
      type: 'show_empty_groups',
      showEmptyGroups: false,
    });

    const state = mockStore.getState();
    expect(state.uiState.showEmptyGroups).toEqual(false);
  });

  it('should be able to import styles', () => {
    const mockStore = renderInitiator();

    sendMessage({
      type: 'styles',
      values: {
        colors: [
          {
            name: 'black',
            type: 'color',
            value: '#000000',
          },
        ],
        effects: [
          {
            name: 'light',
            type: 'boxShadow',
            value: {
              blur: 4,
              color: '#00000040',
              spread: 0,
              type: 'dropShadow',
              x: 0,
              y: 4,
            },
          },
        ],
        typography: [
          {
            fontFamily: '{fontFamilies.inter}',
            fontSize: '{fontSize.0}',
            fontWeight: '{fontWeights.inter-0}',
            letterSpacing: '{letterSpacing.0}',
            lineHeight: '{lineHeights.0}',
            paragraphSpacing: '{paragraphSpacing.0}',
            textCase: '{textCase.none}',
            textDecoration: '{textDecoration.none}',
          },
        ],
      },
    });

    const state = mockStore.getState();
    expect(state.tokenState.importedTokens).toEqual({
      newTokens: [
        {
          name: 'black',
          type: 'color',
          value: '#000000',
        },
        {
          name: 'light',
          type: 'boxShadow',
          value: {
            blur: 4,
            color: '#00000040',
            spread: 0,
            type: 'dropShadow',
            x: 0,
            y: 4,
          },
        },
        {
          fontFamily: '{fontFamilies.inter}',
          fontSize: '{fontSize.0}',
          fontWeight: '{fontWeights.inter-0}',
          letterSpacing: '{letterSpacing.0}',
          lineHeight: '{lineHeights.0}',
          paragraphSpacing: '{paragraphSpacing.0}',
          textCase: '{textCase.none}',
          textDecoration: '{textDecoration.none}',
        },
      ],
      updatedTokens: [],
    });
  });

  const job = { name: 'job' };
  const countedJob = { ...job, completedTasks: 0, totalTasks: 10 };
  it.each([
    { message: { type: 'start_job', job }, before: [], after: [job] },
    { message: { type: 'complete_job', name: 'job' }, before: [job], after: [] },
    { message: { type: 'clear_jobs' }, before: [job, { name: 'job2' }], after: [] },
    {
      message: {
        type: 'add_job_tasks', name: 'job', count: 10, expectedTimePerTask: 1000,
      },
      before: [{ ...countedJob, totalTasks: 0 }],
      after: [{ ...countedJob, timePerTask: 1000 }],
    },
    {
      message: {
        type: 'complete_job_tasks', name: 'job', count: 10, timePerTask: 1000,
      },
      before: [countedJob],
      after: [{ ...countedJob, completedTasks: 10, timePerTask: 1000 }],
    },
  ])('updates background jobs on $message.type', ({ message, before, after }) => {
    const mockStore = renderInitiator(createMockStore({ uiState: { backgroundJobs: before } }));
    sendMessage(message);
    expect(mockStore.getState().uiState.backgroundJobs).toEqual(after);
  });

  it('should be able to set UI settings', () => {
    const mockStore = renderInitiator();

    const settings = {
      uiWindow: {
        width: 400,
        height: 300,
        isMinimized: false,
      },
      updateMode: UpdateMode.PAGE,
      updateRemote: false,
      updateOnChange: false,
      shouldUpdateStyles: false,
      variablesColor: true,
      variablesNumber: true,
      variablesString: true,
      variablesBoolean: true,
      variablesMotion: true,
      stylesEffect: true,
      stylesTypography: true,
      stylesColor: true,
      removeStylesAndVariablesWithoutConnection: false,
      renameExistingStylesAndVariables: false,
      createStylesWithVariableReferences: false,
      ignoreFirstPartForStyles: false,
      prefixStylesWithThemeName: false,
      storeTokenIdInJsonEditor: false,
      inspectDeep: false,
    };
    sendMessage({ type: 'uiSettings', settings });

    const state = mockStore.getState();
    expect(state.settings).toEqual({
      ...settings,
      language: 'en',
      shouldSwapStyles: false,
      tokenType: 'object',
      sessionRecording: false,
      shouldSwapFigmaModes: false,
      stylesGradient: false,
      baseFontSize: '16',
      aliasBaseFontSize: '16',
      applyVariablesStylesOrRawValue: ApplyVariablesStylesOrRawValues.VARIABLES_STYLES,
      autoApplyThemeOnDrop: false,
      exportExtendedCollections: false,
      seenGenericVersionedHeaderMigrationDialog: false,
      seenTermsUpdate2026: false,
      seenTermsUpdate2026Subprocessors: false,
      bitbucketSecurityNoticeViews2026: 0,
    });
  });

  it('should handle instances created when auto-apply is disabled', () => {
    const mockStore = createMockStore({
      settings: {
        autoApplyThemeOnDrop: false,
      },
      tokenState: {
        tokens: {},
      },
      uiState: {},
    });

    const updateDocumentSpy = jest.spyOn(mockStore.dispatch.tokenState, 'updateDocument');

    renderInitiator(mockStore);

    sendMessage({
      type: 'INSTANCES_CREATED',
      count: 2,
    });

    // The updateDocument function should not be called when auto-apply is disabled
    expect(updateDocumentSpy).not.toHaveBeenCalled();
  });

  it('should handle instances created when auto-apply is enabled', () => {
    const mockStore = createMockStore({
      settings: {
        autoApplyThemeOnDrop: true,
      },
      tokenState: {
        tokens: {
          global: [
            {
              name: 'colors.red',
              type: 'color',
              value: '#ff0000',
            },
          ],
        },
      },
      uiState: {},
    });

    const updateDocumentSpy = jest.spyOn(mockStore.dispatch.tokenState, 'updateDocument');

    renderInitiator(mockStore);

    sendMessage({
      type: 'INSTANCES_CREATED',
      count: 2,
    });

    // The updateDocument function should be called when auto-apply is enabled
    expect(updateDocumentSpy).toHaveBeenCalledWith({ shouldUpdateNodes: true });
  });
});
