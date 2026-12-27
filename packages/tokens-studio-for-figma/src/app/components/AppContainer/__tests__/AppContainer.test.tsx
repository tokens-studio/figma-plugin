import React from 'react';
import { Provider } from 'react-redux';
import type { StartupMessage } from '@/types/AsyncMessages';
import {
  createMockStore, fireEvent, render, waitFor,
} from '../../../../../tests/config/setupTest';
import { AppContainer } from '../AppContainer';
import * as savePluginDataFactoryModule from '../startupProcessSteps/savePluginDataFactory';
import * as addLicenseFactoryModule from '../startupProcessSteps/addLicenseFactory';
import * as saveStorageInformationFactoryModule from '../startupProcessSteps/saveStorageInformationFactory';
import * as pullTokensFactoryModule from '../startupProcessSteps/pullTokensFactory';

const savePluginDataFactorySpy = jest.spyOn(savePluginDataFactoryModule, 'savePluginDataFactory');
const addLicenseFactorySpy = jest.spyOn(addLicenseFactoryModule, 'addLicenseFactory');
const saveStorageInformationFactorySpy = jest.spyOn(saveStorageInformationFactoryModule, 'saveStorageInformationFactory');
const pullTokensFactorySpy = jest.spyOn(pullTokensFactoryModule, 'pullTokensFactory');

describe('AppContainer', () => {
  beforeAll(() => {
    savePluginDataFactorySpy.mockImplementation(() => (
      () => Promise.resolve()
    ));
    addLicenseFactorySpy.mockImplementation(() => (
      () => Promise.resolve()
    ));
    saveStorageInformationFactorySpy.mockImplementation(() => (
      () => Promise.resolve()
    ));
    pullTokensFactorySpy.mockImplementation(() => (
      () => Promise.resolve()
    ));
  });

  afterAll(() => {
    savePluginDataFactorySpy.mockReset();
    addLicenseFactorySpy.mockReset();
    saveStorageInformationFactorySpy.mockReset();
    pullTokensFactorySpy.mockReset();
  });

  it('offers retry on the failed step without exposing private error details', async () => {
    const mockStore = createMockStore({});
    savePluginDataFactorySpy.mockImplementationOnce(() => async () => { throw new Error('private data'); });
    const result = render(
      <Provider store={mockStore}>
        <AppContainer {...({} as unknown as StartupMessage)} />
      </Provider>,
    );
    await waitFor(() => expect(mockStore.getState().uiState.lastError?.header).toBe('Startup failed'));
    expect(result.queryByText('Receiving local data')).toBeNull();
    expect(result.queryByText('private data')).toBeNull();
    fireEvent.click(result.getByText('Retry'));
    await waitFor(() => expect(mockStore.getState().uiState.lastError?.header).toBe('Startup failed'));
    fireEvent.click(result.getByText('cancel'));
    await waitFor(() => expect(result.queryByTestId('figmaloading')).toBeNull());
    jest.clearAllMocks();
  });

  it('should work', async () => {
    const mockStore = createMockStore({});

    const result = render(
      <Provider store={mockStore}>
        <AppContainer {...({} as unknown as StartupMessage)} />
      </Provider>,
    );
    // The loading screen shows the label of the step that is running.
    await waitFor(() => {
      expect(result.queryByText('Receiving local data')).not.toBeNull();
      expect(savePluginDataFactorySpy).toBeCalledTimes(1);
      expect(addLicenseFactorySpy).toBeCalledTimes(1);
      expect(saveStorageInformationFactorySpy).toBeCalledTimes(1);
      expect(pullTokensFactorySpy).toBeCalledTimes(1);
    });
  });
});
