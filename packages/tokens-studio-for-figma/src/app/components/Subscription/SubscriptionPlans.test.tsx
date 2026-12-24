import React from 'react';
import userEvent from '@testing-library/user-event';
import {
  act, render, resetStore, screen, waitFor, within,
} from '../../../../tests/config/setupTest';
import { store } from '@/app/store';
import SubscriptionPlans, { PRICING_URL, REGISTER_URL } from './SubscriptionPlans';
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

const catalogResponse = {
  data: [
    {
      id: 'team',
      attributes: {
        description_long: 'Team from Studio', price: 49, price_annual: 468, seats_use_base_price: true, currency: 'eur',
      },
    },
    {
      id: 'organisation',
      attributes: {
        description_long: 'Organization from Studio', price: 599, price_annual: 5988, seats_use_base_price: false, currency: 'eur',
      },
    },
  ],
};

const cardTiers = () => screen.queryAllByTestId(/^plan-card-/).map((el) => el.dataset.testid?.replace('plan-card-', ''));

describe('SubscriptionPlans', () => {
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  const originalFetch = global.fetch;
  const fetchPlans = jest.fn();

  beforeEach(() => {
    fetchPlans.mockReset().mockResolvedValue({ ok: true, json: async () => catalogResponse });
    global.fetch = fetchPlans;
  });

  afterEach(() => {
    act(() => {
      useAuthStore.setState({ isAuthenticated: false, activeOrganization: null });
      resetStore();
    });
    openSpy.mockClear();
    global.fetch = originalFetch;
  });

  it('shows all plans with sign-up buttons and a fixed banner when signed out', async () => {
    render(<SubscriptionPlans />);
    await screen.findByText('€39');

    expect(screen.queryByText('currentPlan')).toBeNull();
    expect(screen.getByTestId('subscription-banner-none')).toBeTruthy();
    expect(screen.queryByLabelText('dismiss')).toBeNull();
    expect(cardTiers()).toEqual(['free', 'team', 'organization']);

    await userEvent.click(within(screen.getByTestId('plan-card-free')).getByText('createAccount'));
    await userEvent.click(within(screen.getByTestId('plan-card-team')).getByText('signUp'));
    expect(openSpy.mock.calls).toEqual([[REGISTER_URL, '_blank'], [REGISTER_URL, '_blank']]);
  });

  it('shows the plan name and the paid plans to a Free org', async () => {
    signIn(orgOn('free', 'free'));
    render(<SubscriptionPlans />);
    await screen.findByText('€39');

    expect(within(screen.getByTestId('subscription-current-plan')).getByText('plans.free.name')).toBeTruthy();
    expect(cardTiers()).toEqual(['team', 'organization']);

    await userEvent.click(within(screen.getByTestId('plan-card-team')).getByText('signUp'));
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('/organizations/org-1/subscription'), '_blank');
  });

  it('shows only the plan name and the Organization banner to a Team org', async () => {
    signIn(orgOn('team'));
    render(<SubscriptionPlans />);

    expect(within(screen.getByTestId('subscription-current-plan')).getByText('plans.team.name')).toBeTruthy();
    expect(screen.getByTestId('subscription-banner-team')).toBeTruthy();
    expect(screen.queryByText('plansAndUpgrades')).toBeNull();
    expect(fetchPlans).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText('managePlan'));
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('/organizations/org-1/subscription'), '_blank');
  });

  it('shows only the plan name to an Organization org', () => {
    signIn(orgOn('organisation'));
    render(<SubscriptionPlans />);

    expect(within(screen.getByTestId('subscription-current-plan')).getByText('plans.organization.name')).toBeTruthy();
    expect(screen.queryByTestId(/^subscription-banner-/)).toBeNull();
    expect(screen.queryByText('plansAndUpgrades')).toBeNull();
  });

  it('shows Studio’s prices and descriptions for yearly and monthly billing', async () => {
    render(<SubscriptionPlans />);
    const team = screen.getByTestId('plan-card-team');
    const org = screen.getByTestId('plan-card-organization');

    expect(await within(team).findByText('€39')).toBeTruthy();
    expect(within(team).getByText('Team from Studio')).toBeTruthy();
    expect(within(team).getByText('priceNote.perEditor.yearly')).toBeTruthy();
    expect(within(org).getByText('€499')).toBeTruthy();
    expect(within(org).getByText('priceNote.perPlan.yearly')).toBeTruthy();

    await userEvent.click(screen.getByText('monthly'));
    expect(within(team).getByText('€49')).toBeTruthy();
    expect(within(org).getByText('€599')).toBeTruthy();
  });

  it('shows the plans without prices when the prices fail to load', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchPlans.mockResolvedValue({ ok: false, status: 500 });
    render(<SubscriptionPlans />);
    await waitFor(() => expect(consoleSpy).toHaveBeenCalledWith('Failed to load Studio plans', expect.any(Error)));

    expect(cardTiers()).toEqual(['free', 'team', 'organization']);
    expect(screen.queryByText(/€[1-9]/)).toBeNull();
    expect(within(screen.getByTestId('plan-card-team')).getByText('signUp')).toBeTruthy();
    consoleSpy.mockRestore();
  });

  it('links to the pricing page from the banner and the cards', async () => {
    render(<SubscriptionPlans />);
    await screen.findByText('€39');

    await userEvent.click(screen.getByText('learnMore'));
    await userEvent.click(within(screen.getByTestId('plan-card-team')).getByText('whatsIncluded'));
    expect(openSpy.mock.calls).toEqual([[PRICING_URL, '_blank'], [PRICING_URL, '_blank']]);
  });

  it('keeps a closed banner closed after leaving the tab', async () => {
    signIn(orgOn('team'));
    const { unmount } = render(<SubscriptionPlans />);

    await userEvent.click(screen.getByLabelText('dismiss'));
    expect(screen.queryByTestId('subscription-banner-team')).toBeNull();

    unmount();
    render(<SubscriptionPlans />);
    expect(screen.queryByTestId('subscription-banner-team')).toBeNull();
    expect(store.getState().settings.dismissedSubscriptionBanners).toEqual(['team']);
  });

  describe('customers who already pay', () => {
    const expectNoUpsell = () => {
      expect(screen.queryByTestId(/^subscription-banner-/)).toBeNull();
      expect(screen.queryByText('plansAndUpgrades')).toBeNull();
      expect(screen.queryByText('signUp')).toBeNull();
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
      expect(within(screen.getByTestId('subscription-current-plan')).getByText('plans.free.name')).toBeTruthy();
      expectNoUpsell();
    });

    it('still offers plans when the licence key has an error', async () => {
      store.dispatch.userState.setLicenseKey('key');
      store.dispatch.userState.setLicenseError('expired');
      render(<SubscriptionPlans />);
      await screen.findByText('€39');

      expect(screen.queryByTestId('subscription-licence-active')).toBeNull();
      expect(cardTiers()).toEqual(['free', 'team', 'organization']);
    });

    it('names the plan of a paid org on a custom plan and links to it, without upgrades', async () => {
      signIn(orgOn('custom'));
      render(<SubscriptionPlans />);

      expect(within(screen.getByTestId('subscription-current-plan')).getByText('custom')).toBeTruthy();
      expect(cardTiers()).toEqual([]);
      expectNoUpsell();

      await userEvent.click(screen.getByText('managePlan'));
      expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('/organizations/org-1/subscription'), '_blank');
    });
  });
});
