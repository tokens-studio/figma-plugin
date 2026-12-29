import React from 'react';
import userEvent from '@testing-library/user-event';
import {
  act, render, resetStore, screen,
} from '../../../../tests/config/setupTest';
import { store } from '@/app/store';
import { LegacyLicence } from './LegacyLicence';

describe('LegacyLicence', () => {
  afterEach(() => act(() => resetStore()));

  it('is collapsed without a key and opens on click', async () => {
    render(<LegacyLicence />);
    expect(screen.queryByTestId('settings-license-key-input')).toBeNull();

    await userEvent.click(screen.getByTestId('legacy-licence-toggle'));
    expect(screen.getByTestId('settings-license-key-input')).toBeTruthy();
  });

  it('is open when there is a key', () => {
    store.dispatch.userState.setLicenseKey('key');
    render(<LegacyLicence />);
    expect(screen.getByTestId('settings-license-key-input')).toBeTruthy();
  });

  it('is open when there is a key error', () => {
    store.dispatch.userState.setLicenseError('expired');
    render(<LegacyLicence />);
    expect(screen.getByText('expired')).toBeTruthy();
  });
});
