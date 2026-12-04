import type { Organization } from '@/types/oauth';
import { isActivePlanStatus } from '@/utils/tokensStudio/organizationAccess';

// The plans on tokens.studio/pricing. Starter Plus and Essential were folded into Team.
export type PlanTier = 'free' | 'team' | 'organization';
export type BillingCycle = 'yearly' | 'monthly';

export type PlanBenefit = {
  title: string;
  description: string;
};

export type PlanConfig = {
  tier: PlanTier;
  name: string;
  // Brand colour of the plan: the underline, the trial button and the header of its details modal.
  color: string;
  // Text colour on top of `color`.
  onColor: string;
  description: string;
  // Intro line in the "What's included" modal.
  detailsDescription: string;
  badge?: string;
  price: Record<BillingCycle, string>;
  priceNote: Record<BillingCycle, string>;
  benefits: PlanBenefit[];
};

// Lowest to highest. The order decides what is an upgrade and what is a switch down.
export const PLAN_ORDER: PlanTier[] = ['free', 'team', 'organization'];

export const PLANS: Record<PlanTier, PlanConfig> = {
  free: {
    tier: 'free',
    name: 'Free',
    color: '#91EB4C',
    onColor: '#0D2F02',
    description: 'One project and one editor to try Studio, with unlimited viewers. Does not include Pro in Tokens Studio for Figma.',
    detailsDescription: 'One active project and one editor, with unlimited viewers. Every Studio feature except enterprise governance. Does not include Pro in Tokens Studio for Figma.',
    price: { yearly: '€0', monthly: '€0' },
    priceNote: { yearly: 'No billing details required', monthly: 'No billing details required' },
    benefits: [
      { title: 'Studio platform', description: 'Manage your design tokens in Studio, our web app beyond Figma.' },
      { title: '1 editor seat', description: 'One person can create projects and edit tokens.' },
      { title: 'Unlimited viewer seats', description: 'Invite as many viewers as you like; they don’t count towards paid seats.' },
      { title: '1 project with 1 active branch', description: 'Try Studio on a single design system.' },
      { title: '1 theme group with 2 theme options', description: 'Set up themes, for example light and dark.' },
      { title: '1 export configuration', description: 'Export your tokens to one platform.' },
    ],
  },
  team: {
    tier: 'team',
    name: 'Team',
    color: '#FF709C',
    onColor: '#2F0210',
    badge: 'Builders and small teams',
    description: 'All paid features of the Figma plugin, plus access to the Studio platform. For builders and small teams.',
    detailsDescription: 'Make the most of Tokens Studio: every paid feature of the Figma plugin, plus access to the Studio platform.',
    price: { yearly: '€39', monthly: '€49' },
    priceNote: { yearly: 'per month, billed annually', monthly: 'per month, billed monthly' },
    benefits: [
      {
        title: 'All paid Figma plugin features',
        description: 'Multi-file Git sync and branches, multi-dimensional theming, non-local variables and styles, color modifiers, composition tokens, on-canvas documentation and Token Flow.',
      },
      {
        title: 'Studio platform',
        description: 'Sync tokens, configure multi-platform exports, collaborate with your team, and publish stable releases.',
      },
      {
        title: '1 editor seat included',
        description: 'Add more editors whenever you need them, up to 150. Viewer seats are unlimited.',
      },
      {
        title: '5 projects',
        description: 'Each with up to 5 active branches, and 1 GB of assets.',
      },
      {
        title: 'Direct support',
        description: 'Reach us over Chat or Slack.',
      },
    ],
  },
  organization: {
    tier: 'organization',
    name: 'Organization',
    color: '#A499FF',
    onColor: '#08022F',
    description: 'Scale your design system – manage multiple design systems and projects in parallel, with your whole team.',
    detailsDescription: 'For growing product teams and organizations that manage multiple design systems and projects in parallel.',
    price: { yearly: '€499', monthly: '€599' },
    priceNote: { yearly: 'per month, billed annually', monthly: 'per month, billed monthly' },
    benefits: [
      {
        title: 'Everything from «Team» plan',
        description: 'All paid Figma plugin features and the Studio platform.',
      },
      {
        title: '5 editor seats included',
        description: 'Add as many extra editors as you need. Viewer seats are unlimited.',
      },
      {
        title: 'Unlimited projects, branches and history',
        description: 'Run every brand, product and team in parallel, with 10 GB of assets.',
      },
      {
        title: 'Onboarding & priority support',
        description: 'We help your team get set up and answer first.',
      },
      {
        title: 'SSO, directory sync and audit export',
        description: 'Available as add-ons, set up with us.',
      },
    ],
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
  // An upgrade gets the coloured trial button, a lower plan an outlined "Switch to" button.
  kind: 'upgrade' | 'switch';
};

// The plans offered under "Plans & Upgrades": upgrades from lowest to highest, then lower plans from
// highest to lowest. With no current plan every plan is offered as an upgrade.
export function getPlanOffers(current: PlanTier | null): PlanOffer[] {
  if (!current) return PLAN_ORDER.map((tier) => ({ plan: PLANS[tier], kind: 'upgrade' }));
  const index = PLAN_ORDER.indexOf(current);
  const upgrades = PLAN_ORDER.slice(index + 1).map((tier): PlanOffer => ({ plan: PLANS[tier], kind: 'upgrade' }));
  const switches = PLAN_ORDER.slice(0, index).reverse().map((tier): PlanOffer => ({ plan: PLANS[tier], kind: 'switch' }));
  return [...upgrades, ...switches];
}
