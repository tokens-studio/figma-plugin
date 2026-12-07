import React from 'react';
import Settings from './Settings';
import {
  render, resetStore, fireEvent, waitFor,
} from '../../../../tests/config/setupTest';
import { store } from '../../store';

describe('Settings Component', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders correctly', () => {
    render(<Settings />);
  });

  it('does not point to the license key in the Subscription tab', () => {
    const result = render(<Settings />);

    expect(result.queryByText(/Looking for your license key/)).toBeNull();
    expect(result.queryByRole('button', { name: 'Subscription' })).toBeNull();
  });

  it('show onboarding explainer syncproviders', async () => {
    store.dispatch.uiState.setOnboardingExplainerSyncProviders(true);

    const result = render(<Settings />);

    expect(await result.findByText('whereTokensStored')).not.toBeUndefined();
  });

  it('hide onboarding explainer syncproviders', async () => {
    store.dispatch.uiState.setOnboardingExplainerSyncProviders(true);
    const result = render(<Settings />);

    fireEvent.click(result.getByTestId('closeButton'));

    expect(result.queryByText('whereTokensStored')).toBeNull();
  });

  it('reset onboarding explainers', async () => {
    const result = render(<Settings />);

    fireEvent.click(result.getByTestId('reset-onboarding'));
    await waitFor(() => {
      expect(result.queryByText('whereTokensStored')).not.toBeNull();
    });
  });
});
