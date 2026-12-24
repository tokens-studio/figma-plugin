import type { Organization } from '@/types/oauth';
import { isActivePlanStatus } from '@/utils/tokensStudio/organizationAccess';

// The plans on tokens.studio/pricing. Starter Plus and Essential were folded into Team.
export type PlanTier = 'free' | 'team' | 'organization';
export type BillingCycle = 'yearly' | 'monthly';

// Names are in the `subscription` translations, under `plans.<tier>`. Prices and descriptions come from Studio's
// plan catalog (`planCatalog.ts`).
export type PlanConfig = {
  tier: PlanTier;
  // Brand colour of the plan: the underline, the sign-up button and the banner.
  color: string;
  // Text colour on top of `color`.
  onColor: string;
};

export const PLANS: Record<PlanTier, PlanConfig> = {
  free: {
    tier: 'free',
    color: '#91EB4C',
    onColor: '#0D2F02',
  },
  team: {
    tier: 'team',
    color: '#FF709C',
    onColor: '#2F0210',
  },
  organization: {
    tier: 'organization',
    color: '#A499FF',
    onColor: '#08022F',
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
  const tier = SLUG_TO_TIER[(subscription.current_plan || '').toLowerCase()];
  if (!tier) return null;
  if (tier !== 'free' && !isActivePlanStatus(subscription.plan_status)) return 'free';
  return tier;
}

// The plans to offer, lowest first. Orgs on a paid plan get none: they change plans on the subscription page in
// Studio. A signed-in user has an account already, so Free is only offered when signed out.
export function getOfferedTiers(signedOut: boolean, current: PlanTier | null): PlanTier[] {
  if (signedOut) return ['free', 'team', 'organization'];
  if (!current || current === 'free') return ['team', 'organization'];
  return [];
}
