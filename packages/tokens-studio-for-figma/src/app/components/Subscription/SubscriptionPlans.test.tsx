import React from 'react';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@testing-library/react';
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
    useAuthStore.setState({ isAuthenticated: false, activeOrganization: null });
    openSpy.mockClear();
  });

  it('shows Free, Team and Organization and sends sign-ups to Studio’s register page when signed out', async () => {
    render(<SubscriptionPlans />);

    expect(screen.queryByText('Current Plan')).toBeNull();
    expect(screen.getByTestId('subscription-banner-none')).toBeTruthy();
    expect(cardTiers()).toEqual(['free', 'team', 'organization']);

    await userEvent.click(within(screen.getByTestId('plan-card-free')).getByText('Create an Account'));
    expect(REGISTER_URL).toMatch(/\/register$/);
    expect(openSpy).toHaveBeenCalledWith(REGISTER_URL, '_blank');
  });

  it('shows the current plan, its banner and only the higher plan for a Team org', async () => {
    signIn(orgOn('team'));
    render(<SubscriptionPlans />);

    expect(screen.getByText('Current Plan')).toBeTruthy();
    expect(screen.getByTestId('subscription-banner-team')).toBeTruthy();
    expect(cardTiers()).toEqual(['team', 'organization']);
    expect(within(screen.getByTestId('plan-card-organization')).getByText('Try for Free 14 days')).toBeTruthy();
    expect(screen.queryByText('Switch to Free')).toBeNull();

    await userEvent.click(screen.getByText('Manage Plan'));
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('/organizations/org-1/subscription'), '_blank');
  });

  it('offers no plans to an Organization org, only its current plan and the coach banner', () => {
    signIn(orgOn('organization'));
    render(<SubscriptionPlans />);

    expect(cardTiers()).toEqual(['organization']);
    expect(screen.getByTestId('subscription-banner-organization')).toBeTruthy();
    expect(screen.queryByText('Plans & Upgrades')).toBeNull();
  });

  it('switches prices between yearly and monthly billing', async () => {
    signIn(orgOn('free', 'free'));
    render(<SubscriptionPlans />);

    const team = screen.getByTestId('plan-card-team');
    const org = screen.getByTestId('plan-card-organization');
    expect(within(team).getByText('€39')).toBeTruthy();
    expect(within(org).getByText('€499')).toBeTruthy();
    await userEvent.click(screen.getByText('Monthly'));
    expect(within(team).getByText('€49')).toBeTruthy();
    expect(within(org).getByText('€599')).toBeTruthy();
  });

  it('opens the plan details from the banner and dismisses the banner', async () => {
    signIn(orgOn('free', 'free'));
    render(<SubscriptionPlans />);

    await userEvent.click(within(screen.getByTestId('subscription-banner-free')).getByText('Learn more'));
    const details = await screen.findByTestId('plan-details-team');
    expect(within(details).getByText('All paid Figma plugin features')).toBeTruthy();
    expect(screen.getByText('What’s included in Team plan?')).toBeTruthy();

    await userEvent.click(screen.getByTestId('close-button'));
    expect(screen.queryByTestId('plan-details-team')).toBeNull();

    await userEvent.click(screen.getByLabelText('Dismiss'));
    expect(screen.queryByTestId('subscription-banner-free')).toBeNull();
  });
});
