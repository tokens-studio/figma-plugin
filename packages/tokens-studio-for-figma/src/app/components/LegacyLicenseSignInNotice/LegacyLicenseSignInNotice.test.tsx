import React from 'react';
import { Provider } from 'react-redux';
import i18next from 'i18next';
import {
  act, createMockStore, fireEvent, render, screen, waitFor,
} from '../../../../tests/config/setupTest';
import { Tabs } from '@/constants/Tabs';
import { useAuthStore } from '@/app/store/useAuthStore';
import { track } from '@/utils/analytics';
import type { LegacyOnlyLicense } from '@/utils/licenseApi';
import { LEGACY_LICENSE_CUTOVER_DATE } from '@/constants/LegacyLicense';
import { resources } from '@/i18n';
import LegacyLicenseSignInNotice, { shouldShowLegacyLicenseNotice } from '.';
import { formatCutoverDate } from './LegacyLicenseSignInNotice';

jest.mock('@/utils/analytics', () => ({ track: jest.fn(), identify: jest.fn() }));

const REMOVED_KEY: LegacyOnlyLicense = { primaryStatus: 404, primaryReason: 'status' };
const originalLoginWithOAuth = useAuthStore.getState().loginWithOAuth;
const signedOut = {
  isAuthenticated: false, isPro: false, user: null, loginWithOAuth: originalLoginWithOAuth,
};
const account = {
  id: 'u1', uuid: 'u1', firstName: '', lastName: '', email: 'jan@example.test', avatar: '', fullName: '',
};

describe('shouldShowLegacyLicenseNotice', () => {
  const base = {
    legacyOnlyLicense: REMOVED_KEY,
    isAuthenticated: false,
    dismissed: false,
    blocked: false,
  };

  it('shows for a signed-out user whose key Studio does not hold and legacy accepted', () => {
    expect(shouldShowLegacyLicenseNotice(base)).toBe(true);
  });

  it('does not show when the key did not take the legacy-only path', () => {
    // Studio 200, a Studio timeout/transport error, or legacy rejecting the key all leave this null.
    expect(shouldShowLegacyLicenseNotice({ ...base, legacyOnlyLicense: null })).toBe(false);
  });

  it('does not show while signed in: the account decides Pro, not the key', () => {
    expect(shouldShowLegacyLicenseNotice({ ...base, isAuthenticated: true })).toBe(false);
  });

  it('does not show once dismissed, or while another startup dialog is pending', () => {
    expect(shouldShowLegacyLicenseNotice({ ...base, dismissed: true })).toBe(false);
    expect(shouldShowLegacyLicenseNotice({ ...base, blocked: true })).toBe(false);
  });
});

describe('LegacyLicenseSignInNotice', () => {
  beforeEach(() => {
    (track as jest.Mock).mockClear();
    act(() => {
      useAuthStore.setState(signedOut);
    });
  });

  afterEach(() => {
    act(() => {
      useAuthStore.setState(signedOut);
    });
  });

  const renderNotice = ({
    legacyOnlyLicense = REMOVED_KEY as LegacyOnlyLicense | null,
    termsSeen = true,
    activeTab = Tabs.START,
  } = {}) => render(
    <Provider store={createMockStore({
      userState: { legacyOnlyLicense },
      settings: { seenTermsUpdate2026Subprocessors: termsSeen },
      uiState: { activeTab },
    })}
    >
      <LegacyLicenseSignInNotice />
    </Provider>,
  );

  it('shows the notice and tracks it with the fallback status', () => {
    renderNotice();

    expect(screen.getByText('legacySignIn.title')).toBeInTheDocument();
    // The switch-off date is set, so the dated sentence replaces "will stop working soon".
    expect(screen.getByText('legacySignIn.bodyWithDate')).toBeInTheDocument();
    expect(screen.queryByText('legacySignIn.body')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'legacySignIn.needHelp' })).toHaveAttribute('href', 'mailto:support@tokens.studio');
    expect(track).toHaveBeenCalledWith('Legacy license sign-in notice shown', {
      endpoint: 'validate-license',
      primaryStatus: 404,
      primaryReason: 'status',
    });
  });

  it.each([
    ['en', 'will stop working on December 31, 2026.'],
    ['es', 'dejará de funcionar el 31 de diciembre de 2026.'],
    ['fr', 'cessera de fonctionner le 31 décembre 2026.'],
    ['hi', '31 दिसंबर 2026 को काम करना बंद कर देगी।'],
    ['nl', 'werkt vanaf 31 december 2026 niet meer.'],
    ['zh', '将于 2026年12月31日停止使用。'],
  ])('names the switch-off date in the %s text', async (lng, expected) => {
    // react-i18next is mocked to return keys, so interpolate the real strings here. No fallback language: a missing
    // translation has to fail.
    const i18n = i18next.createInstance();
    await i18n.init({ lng, fallbackLng: false, resources });

    const date = formatCutoverDate(LEGACY_LICENSE_CUTOVER_DATE, lng);
    expect(i18n.t('licence:legacySignIn.bodyWithDate', { date })).toContain(expected);
  });

  it('stays hidden when the key validated without the legacy-only path', () => {
    renderNotice({ legacyOnlyLicense: null });

    expect(screen.queryByText('legacySignIn.title')).not.toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it.each([
    ['with Pro', true],
    ['without Pro', false],
  ])('stays hidden for a signed-in account %s', (_label, isPro) => {
    act(() => {
      useAuthStore.setState({ isAuthenticated: true, isPro, user: account });
    });
    renderNotice();

    expect(screen.queryByText('legacySignIn.title')).not.toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it('waits until the terms update and the loading screen are out of the way', () => {
    const { unmount } = renderNotice({ termsSeen: false });
    expect(screen.queryByText('legacySignIn.title')).not.toBeInTheDocument();
    unmount();

    renderNotice({ activeTab: Tabs.LOADING });
    expect(screen.queryByText('legacySignIn.title')).not.toBeInTheDocument();
  });

  it('closes on Later without signing in', () => {
    const loginWithOAuth = jest.fn().mockResolvedValue(undefined);
    act(() => {
      useAuthStore.setState({ loginWithOAuth });
    });
    renderNotice();

    fireEvent.click(screen.getByRole('button', { name: 'legacySignIn.later' }));

    expect(screen.queryByText('legacySignIn.title')).not.toBeInTheDocument();
    expect(loginWithOAuth).not.toHaveBeenCalled();
  });

  it('starts the sign-in flow on Sign in, tracks the click and closes', async () => {
    const loginWithOAuth = jest.fn().mockResolvedValue(undefined);
    act(() => {
      useAuthStore.setState({ loginWithOAuth });
    });
    renderNotice();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'legacySignIn.signIn' }));
    });

    expect(loginWithOAuth).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('Legacy license sign-in notice sign in clicked', {
      endpoint: 'validate-license',
      primaryStatus: 404,
      primaryReason: 'status',
    });
    expect(screen.queryByText('legacySignIn.title')).not.toBeInTheDocument();
  });

  it('brings the notice back when sign-in fails or is cancelled', async () => {
    const loginWithOAuth = jest.fn().mockRejectedValue(new Error('Authorization cancelled by user'));
    act(() => {
      useAuthStore.setState({ loginWithOAuth });
    });
    renderNotice();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'legacySignIn.signIn' }));
    });

    await waitFor(() => expect(screen.getByText('legacySignIn.title')).toBeInTheDocument());
    // Shown once per session, so coming back is not tracked again.
    expect((track as jest.Mock).mock.calls.filter(([name]) => name === 'Legacy license sign-in notice shown')).toHaveLength(1);
  });
});
