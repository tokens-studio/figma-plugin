import type { Organization } from '@/types/oauth';
import { getOfferedTiers, getPlanTier } from './plans';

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

describe('getOfferedTiers', () => {
  it('offers every plan when signed out', () => {
    expect(getOfferedTiers(true, null)).toEqual(['free', 'team', 'organization']);
  });

  it('offers the paid plans to signed-in users who are not on one', () => {
    expect(getOfferedTiers(false, 'free')).toEqual(['team', 'organization']);
    expect(getOfferedTiers(false, null)).toEqual(['team', 'organization']);
  });

  it('offers nothing to orgs on a paid plan', () => {
    expect(getOfferedTiers(false, 'team')).toEqual([]);
    expect(getOfferedTiers(false, 'organization')).toEqual([]);
  });
});
