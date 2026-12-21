import React from 'react';
import { Provider } from 'react-redux';
import { act } from 'react-dom/test-utils';
import type { StartupMessage } from '@/types/AsyncMessages';
import {
  createMockStore, fireEvent, render, waitFor,
} from '../../../../../tests/config/setupTest';
import { AppContainer } from '../AppContainer';
import { useAuthStore } from '@/app/store/useAuthStore';
import * as savePluginDataFactoryModule from '../startupProcessSteps/savePluginDataFactory';
import * as addLicenseFactoryModule from '../startupProcessSteps/addLicenseFactory';
import * as saveStorageInformationFactoryModule from '../startupProcessSteps/saveStorageInformationFactory';
import * as pullTokensFactoryModule from '../startupProcessSteps/pullTokensFactory';

jest.spyOn(console, 'error').mockImplementation(() => { });
jest.spyOn(console, 'warn').mockImplementation(() => { });

const startupSteps = [
  jest.spyOn(savePluginDataFactoryModule, 'savePluginDataFactory'),
  jest.spyOn(addLicenseFactoryModule, 'addLicenseFactory'),
  jest.spyOn(saveStorageInformationFactoryModule, 'saveStorageInformationFactory'),
  jest.spyOn(pullTokensFactoryModule, 'pullTokensFactory'),
];

const initialAuthState = useAuthStore.getState();

type Setup = {
  lastOpened: number
  launchScreenPending?: boolean
};

// Startup steps are stubbed, so the store is seeded with what they would have saved.
const renderApp = ({ lastOpened, launchScreenPending = false }: Setup) => {
  const store = createMockStore({
    uiState: { lastOpened },
    settings: { launchScreenPending },
  });
  const result = render(
    <Provider store={store}>
      <AppContainer {...({ lastOpened } as unknown as StartupMessage)} />
    </Provider>,
  );
  return { store, ...result };
};

const waitForStartup = (result: ReturnType<typeof renderApp>) => waitFor(() => {
  expect(result.queryByTestId('figmaloading')).toBeNull();
});

describe('AppContainer launch screen', () => {
  beforeAll(() => {
    startupSteps.forEach((spy) => spy.mockImplementation(() => () => Promise.resolve()));
  });

  afterAll(() => {
    startupSteps.forEach((spy) => spy.mockReset());
  });

  afterEach(() => {
    useAuthStore.setState(initialAuthState, true);
  });

  it('is not shown to existing users', async () => {
    const result = renderApp({ lastOpened: Date.now() });
    await waitForStartup(result);

    expect(result.queryByTestId('launch-screen')).toBeNull();
    expect(result.store.getState().settings.launchScreenPending).toBe(false);
  });

  it('is shown to new users, saved as pending, and holds back the onboarding flow', async () => {
    const result = renderApp({ lastOpened: 0 });
    await waitForStartup(result);

    expect(result.queryByTestId('launch-screen')).not.toBeNull();
    expect(result.queryByText('welcome')).toBeNull();
    await waitFor(() => {
      expect(result.store.getState().settings.launchScreenPending).toBe(true);
    });
  });

  it('comes back on a later launch while still pending', async () => {
    const result = renderApp({ lastOpened: Date.now(), launchScreenPending: true });
    await waitForStartup(result);

    expect(result.queryByTestId('launch-screen')).not.toBeNull();
  });

  it('is dismissed for good by Continue without Account, then shows the onboarding flow', async () => {
    const result = renderApp({ lastOpened: 0 });
    await waitForStartup(result);

    fireEvent.click(result.getByTestId('launch-screen-continue'));

    expect(result.queryByTestId('launch-screen')).toBeNull();
    expect(result.store.getState().settings.launchScreenPending).toBe(false);
    expect(await result.findByText('welcome')).not.toBeNull();
  });

  it('is cleared by a completed login, which goes straight into the plugin', async () => {
    const loginWithOAuth = jest.fn(async () => {
      useAuthStore.setState({ isAuthenticated: true });
    });
    useAuthStore.setState({ loginWithOAuth });
    const result = renderApp({ lastOpened: Date.now(), launchScreenPending: true });
    await waitForStartup(result);

    await act(async () => {
      fireEvent.click(result.getByTestId('launch-screen-log-in'));
    });

    expect(loginWithOAuth).toHaveBeenCalledTimes(1);
    expect(result.queryByTestId('launch-screen')).toBeNull();
    await waitFor(() => {
      expect(result.store.getState().settings.launchScreenPending).toBe(false);
    });
    // Users accept the Terms when they create their Studio account, so nothing else is asked.
    expect(result.queryByRole('dialog')).toBeNull();
  });

  it('does not come back when onboarding is reset', async () => {
    const result = renderApp({ lastOpened: Date.now() });
    await waitForStartup(result);

    act(() => {
      result.store.dispatch.uiState.setLastOpened(0);
    });

    expect(result.queryByTestId('launch-screen')).toBeNull();
    expect(result.store.getState().settings.launchScreenPending).toBe(false);
  });

  it('does not come back after logging in and out in the first session', async () => {
    const result = renderApp({ lastOpened: 0 });
    await waitForStartup(result);

    act(() => {
      useAuthStore.setState({ isAuthenticated: true });
    });
    act(() => {
      useAuthStore.setState({ isAuthenticated: false });
    });

    expect(result.queryByTestId('launch-screen')).toBeNull();
    expect(result.store.getState().settings.launchScreenPending).toBe(false);
  });

  it('is skipped for users already signed in on a first launch, who get the onboarding flow', async () => {
    useAuthStore.setState({ isAuthenticated: true });
    const result = renderApp({ lastOpened: 0 });
    await waitForStartup(result);

    expect(result.queryByTestId('launch-screen')).toBeNull();
    expect(result.store.getState().settings.launchScreenPending).toBe(false);
    expect(await result.findByText('welcome')).not.toBeNull();
  });
});
