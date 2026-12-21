import React from 'react';
import { Provider } from 'react-redux';
import { renderHook } from '@testing-library/react';
import { createMockStore } from '../../../tests/config/setupTest';
import { useShowStudioUpsell } from './useShowStudioUpsell';
import { useAuthStore } from '@/app/store/useAuthStore';
import { LicenseStatus } from '@/constants/LicenseStatus';
import type { OAuthTokens, Organization } from '@/types/oauth';

const tokens = { accessToken: 'a', refreshToken: 'r' } as OAuthTokens;
const user = { id: 'u', email: 'test@example.com' };

const org = (planStatus: string, extra: Partial<NonNullable<Organization['subscription']>> = {}, seat = 'EDITOR'): Organization => ({
  id: `${planStatus}-${seat}`,
  name: 'Org',
  current_user_seat_type: seat,
  subscription: {
    id: 'sub', plan: { id: '', name: '' }, plan_status: planStatus, ...extra,
  },
  projects: { data: [] },
});

const signedIn = (...organizations: Organization[]) => ({ oauthTokens: tokens, user, organizations });
const noLicence = { licenseStatus: LicenseStatus.NO_LICENSE };
const initialAuth = useAuthStore.getState();

describe('useShowStudioUpsell', () => {
  afterEach(() => useAuthStore.setState(initialAuth, true));

  it.each([
    ['signed out without a licence', true, noLicence, {}],
    ['a Free org', true, noLicence, signedIn(org('free', { plan_type: 'free' }))],
    ['an expired plan', true, noLicence, signedIn(org('expired'))],
    ['a licence key with an error', true, { licenseKey: 'key', licenseError: 'expired', licenseStatus: LicenseStatus.ERROR }, {}],
    ['a valid licence key', false, { licenseKey: 'key', licenseStatus: LicenseStatus.VERIFIED }, {}],
    ['a valid licence key and a Free org', false, { licenseKey: 'key', licenseStatus: LicenseStatus.VERIFIED }, signedIn(org('free'))],
    ['a paid org', false, noLicence, signedIn(org('paid'))],
    ['a trial', false, noLicence, signedIn(org('trialing'))],
    ['a custom plan', false, noLicence, signedIn(org('custom', { current_plan: 'custom' }))],
    ['a viewer in a paid org', false, noLicence, signedIn(org('paid', {}, 'VIEWER'))],
    ['a Free org next to a paid one', false, noLicence, signedIn(org('free'), org('paid'))],
    ['a licence that is not checked yet', false, { licenseStatus: LicenseStatus.UNKNOWN }, {}],
    ['a licence that is being checked', false, { licenseStatus: LicenseStatus.VERIFYING }, {}],
    ['a sign-in in progress', false, noLicence, { isLoading: true }],
    ['a signed-in user whose account is not loaded', false, noLicence, { oauthTokens: tokens }],
  ])('%s: %s', (_, expected, userState, auth) => {
    useAuthStore.setState(auth as any);
    const mockStore = createMockStore({ userState: userState as any });
    const { result } = renderHook(() => useShowStudioUpsell(), {
      wrapper: ({ children }: { children: React.ReactNode }) => <Provider store={mockStore}>{children}</Provider>,
    });
    expect(result.current).toBe(expected);
  });
});
