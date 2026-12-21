import React from 'react';
import userEvent from '@testing-library/user-event';
import {
  act, render, resetStore, screen, within,
} from '../../../../tests/config/setupTest';
import { store } from '@/app/store';
import SubscriptionPlans, { REGISTER_URL } from './SubscriptionPlans';
import { useAuthStore } from '@/app/store/useAuthStore';
import type { Organization } from '@/types/oauth';

jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));

const orgOn = (currentPlan: string, planStatus = 'paid'): Organization => ({
  id: 'org-1',
  name: 'Org',
  current_user_seat_type: 'EDITOR',
  subscription: {
    id: 'sub', current_plan: currentPlan, plan_status: planStatus, plan: { id: '', name: currentPlan },
  },
  projects: { data: [] },
});

const signIn = (org: Organization) => useAuthStore.setState({ isAuthenticated: true, activeOrganization: org });

const cardTiers = () => screen.queryAllByTestId(/^plan-card-/).map((el) => el.dataset.testid?.replace('plan-card-', ''));

describe('SubscriptionPlans', () => {
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);

  afterEach(() => {
    act(() => {
      useAuthStore.setState({ isAuthenticated: false, activeOrganization: null });
      resetStore();
    });
    openSpy.mockClear();
  });

  it('shows Free, Team and Organization and sends sign-ups to Studio’s register page when signed out', async () => {
    render(<SubscriptionPlans />);

    expect(screen.queryByText('currentPlan')).toBeNull();
    expect(screen.getByTestId('subscription-banner-none')).toBeTruthy();
    expect(cardTiers()).toEqual(['free', 'team', 'organization']);

    await userEvent.click(within(screen.getByTestId('plan-card-free')).getByText('createAccount'));
    expect(REGISTER_URL).toMatch(/\/register$/);
    expect(openSpy).toHaveBeenCalledWith(REGISTER_URL, '_blank');
  });

  it('shows the current plan, its banner and only the higher plan for a Team org', async () => {
    signIn(orgOn('team'));
    render(<SubscriptionPlans />);

    expect(screen.getByText('currentPlan')).toBeTruthy();
    expect(screen.getByTestId('subscription-banner-team')).toBeTruthy();
    expect(cardTiers()).toEqual(['team', 'organization']);
    expect(within(screen.getByTestId('plan-card-organization')).getByText('upgrade')).toBeTruthy();

    await userEvent.click(screen.getByText('managePlan'));
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('/organizations/org-1/subscription'), '_blank');
  });

  it('offers no plans to an Organization org, only its current plan and the coach banner', () => {
    signIn(orgOn('organization'));
    render(<SubscriptionPlans />);

    expect(cardTiers()).toEqual(['organization']);
    expect(screen.getByTestId('subscription-banner-organization')).toBeTruthy();
    expect(screen.queryByText('plansAndUpgrades')).toBeNull();
  });

  it('switches prices between yearly and monthly billing', async () => {
    signIn(orgOn('free', 'free'));
    render(<SubscriptionPlans />);

    const team = screen.getByTestId('plan-card-team');
    const org = screen.getByTestId('plan-card-organization');
    expect(within(team).getByText('€39')).toBeTruthy();
    expect(within(org).getByText('€499')).toBeTruthy();
    await userEvent.click(screen.getByText('monthly'));
    expect(within(team).getByText('€49')).toBeTruthy();
    expect(within(org).getByText('€599')).toBeTruthy();
  });

  it('opens the plan details from the banner and keeps the banner dismissed after leaving the tab', async () => {
    signIn(orgOn('free', 'free'));
    const { unmount } = render(<SubscriptionPlans />);

    await userEvent.click(within(screen.getByTestId('subscription-banner-free')).getByText('learnMore'));
    const details = await screen.findByTestId('plan-details-team');
    expect(within(details).getByText('plans.team.benefits.plugin.title')).toBeTruthy();
    expect(screen.getByText('whatsIncludedIn')).toBeTruthy();

    await userEvent.click(screen.getByTestId('close-button'));
    expect(screen.queryByTestId('plan-details-team')).toBeNull();

    await userEvent.click(screen.getByLabelText('dismiss'));
    expect(screen.queryByTestId('subscription-banner-free')).toBeNull();

    unmount();
    render(<SubscriptionPlans />);
    expect(screen.queryByTestId('subscription-banner-free')).toBeNull();
    expect(store.getState().settings.dismissedSubscriptionBanners).toEqual(['free']);
  });

  describe('customers who already pay', () => {
    const expectNoUpsell = () => {
      expect(screen.queryByTestId(/^subscription-banner-/)).toBeNull();
      expect(screen.queryByText('plansAndUpgrades')).toBeNull();
      expect(screen.queryByText('upgrade')).toBeNull();
    };

    it('shows only the active licence to a signed-out licence holder', () => {
      store.dispatch.userState.setLicenseKey('key');
      render(<SubscriptionPlans />);

      expect(screen.getByTestId('subscription-licence-active')).toBeTruthy();
      expect(cardTiers()).toEqual([]);
      expectNoUpsell();
    });

    it('shows the licence and the current plan, without upgrades, for a licence with a Free org', () => {
      store.dispatch.userState.setLicenseKey('key');
      signIn(orgOn('free', 'free'));
      render(<SubscriptionPlans />);

      expect(screen.getByTestId('subscription-licence-active')).toBeTruthy();
      expect(cardTiers()).toEqual(['free']);
      expectNoUpsell();
    });

    it('still offers plans when the licence key has an error', () => {
      store.dispatch.userState.setLicenseKey('key');
      store.dispatch.userState.setLicenseError('expired');
      render(<SubscriptionPlans />);

      expect(screen.queryByTestId('subscription-licence-active')).toBeNull();
      expect(cardTiers()).toEqual(['free', 'team', 'organization']);
    });

    it('names the plan of a paid org on a custom plan and links to it, without upgrades', async () => {
      signIn(orgOn('custom'));
      render(<SubscriptionPlans />);

      expect(within(screen.getByTestId('subscription-other-plan')).getByText('custom')).toBeTruthy();
      expect(cardTiers()).toEqual([]);
      expectNoUpsell();

      await userEvent.click(screen.getByText('managePlan'));
      expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('/organizations/org-1/subscription'), '_blank');
    });
  });
});
