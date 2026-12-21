import { ORGANIZATION_PRICE_EUR, TEAM_PRICE_PER_EDITOR_EUR } from '@/constants/StudioPricing';
import type { Organization } from '@/types/oauth';
import { isActivePlanStatus } from '@/utils/tokensStudio/organizationAccess';

// The plans on tokens.studio/pricing. Starter Plus and Essential were folded into Team.
export type PlanTier = 'free' | 'team' | 'organization';
export type BillingCycle = 'yearly' | 'monthly';

// Names, descriptions and benefits are in the `subscription` translations, under `plans.<tier>`.
export type PlanConfig = {
  tier: PlanTier;
  // Brand colour of the plan: the underline, the upgrade button and the header of its details modal.
  color: string;
  // Text colour on top of `color`.
  onColor: string;
  hasBadge?: boolean;
  // Euros a month
  price: Record<BillingCycle, number>;
  // Translation keys under `plans.<tier>.benefits`, in display order
  benefits: string[];
};

// Lowest to highest. The order decides what is an upgrade.
export const PLAN_ORDER: PlanTier[] = ['free', 'team', 'organization'];

export const PLANS: Record<PlanTier, PlanConfig> = {
  free: {
    tier: 'free',
    color: '#91EB4C',
    onColor: '#0D2F02',
    price: { yearly: 0, monthly: 0 },
    benefits: ['platform', 'editors', 'viewers', 'projects', 'themes', 'exports'],
  },
  team: {
    tier: 'team',
    color: '#FF709C',
    onColor: '#2F0210',
    hasBadge: true,
    price: TEAM_PRICE_PER_EDITOR_EUR,
    benefits: ['plugin', 'platform', 'editors', 'projects', 'support'],
  },
  organization: {
    tier: 'organization',
    color: '#A499FF',
    onColor: '#08022F',
    price: ORGANIZATION_PRICE_EUR,
    benefits: ['team', 'editors', 'projects', 'support', 'security'],
  },
};

// Studio plan group slugs (PlanGroup in Studio). `team` was called `starter_plus`; Essential customers
// keep their slug but get what Team offers.
const SLUG_TO_TIER: Record<string, PlanTier> = {
  free: 'free',
  team: 'team',
  starter_plus: 'team',
  essential: 'team',
  organisation: 'organization',
  organization: 'organization',
};

// The tier the org's plan maps to. Expired or lapsed paid plans fall back to Free, which every Studio
// account has. Plans the plugin doesn't sell (Variables, custom slugs) return null.
export function getPlanTier(org?: Organization | null): PlanTier | null {
  const subscription = org?.subscription;
  if (!subscription) return null;
  if (subscription.plan_type === 'free' || subscription.plan_status === 'free') return 'free';
  const slug = (subscription.current_plan || '').toLowerCase();
  const tier = SLUG_TO_TIER[slug];
  if (!tier) return null;
  if (tier !== 'free' && !isActivePlanStatus(subscription.plan_status)) return 'free';
  return tier;
}

export type PlanOffer = {
  plan: PlanConfig;
};

// The plans offered under "Plans & Upgrades": only the plans above the current one, lowest first. Lower plans
// aren't offered; switching down happens on the subscription page in Studio. With no current plan every plan
// is offered.
export function getPlanOffers(current: PlanTier | null): PlanOffer[] {
  const index = current ? PLAN_ORDER.indexOf(current) : -1;
  return PLAN_ORDER.slice(index + 1).map((tier) => ({ plan: PLANS[tier] }));
}
