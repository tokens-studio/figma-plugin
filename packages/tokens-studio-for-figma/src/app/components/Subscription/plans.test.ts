import type { Organization } from '@/types/oauth';
import { getPlanOffers, getPlanTier } from './plans';

const org = (subscription: Partial<NonNullable<Organization['subscription']>>): Organization => ({
  id: 'org',
  name: 'Org',
  subscription: { id: 'sub', plan: { id: '', name: '' }, ...subscription },
  projects: { data: [] },
});

describe('getPlanTier', () => {
  it('maps Studio plan slugs to the plans on the pricing page', () => {
    expect(getPlanTier(org({ current_plan: 'team', plan_status: 'paid' }))).toBe('team');
    expect(getPlanTier(org({ current_plan: 'starter_plus', plan_status: 'trialing' }))).toBe('team');
    expect(getPlanTier(org({ current_plan: 'essential', plan_status: 'paid' }))).toBe('team');
    expect(getPlanTier(org({ current_plan: 'organisation', plan_status: 'custom' }))).toBe('organization');
  });

  it('treats free and lapsed paid plans as Free', () => {
    expect(getPlanTier(org({ current_plan: 'free', plan_status: 'free', plan_type: 'free' }))).toBe('free');
    expect(getPlanTier(org({ current_plan: 'team', plan_status: 'expired' }))).toBe('free');
  });

  it('returns null for plans the plugin does not sell or no org', () => {
    expect(getPlanTier(org({ current_plan: 'variables', plan_status: 'paid' }))).toBeNull();
    expect(getPlanTier(null)).toBeNull();
  });
});

describe('getPlanOffers', () => {
  const offers = (tier: Parameters<typeof getPlanOffers>[0]) => getPlanOffers(tier).map(({ plan, kind }) => `${plan.tier}:${kind}`);

  it('offers every plan as an upgrade without a current plan', () => {
    expect(offers(null)).toEqual(['free:upgrade', 'team:upgrade', 'organization:upgrade']);
  });

  it('lists upgrades first, then lower plans from highest to lowest', () => {
    expect(offers('free')).toEqual(['team:upgrade', 'organization:upgrade']);
    expect(offers('team')).toEqual(['organization:upgrade', 'free:switch']);
    expect(offers('organization')).toEqual(['team:switch', 'free:switch']);
  });
});
