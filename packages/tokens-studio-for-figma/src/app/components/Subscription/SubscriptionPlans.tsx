import React from 'react';
import { Xmark } from 'iconoir-react';
import { styled } from '@/stitches.config';
import { useAuthStore } from '@/app/store/useAuthStore';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { track } from '@/utils/analytics';
import { PlanCard } from './PlanCard';
import { PlanDetailsModal } from './PlanDetailsModal';
import {
  BillingCycle, PLANS, PlanConfig, PlanTier, getPlanOffers, getPlanTier,
} from './plans';

const PRICING_URL = 'https://tokens.studio/pricing';
const CONTACT_URL = 'https://tokens.studio/contact';
// Studio's sign-up page. A trial needs an account, so signed-out trial buttons go here too.
export const REGISTER_URL = `https://${TOKENS_STUDIO_APP_URL}/register`;

// ─── Styled ──────────────────────────────────────────────────────────

const ContentBox = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$4',
});

const SectionTitle = styled('div', {
  fontSize: '13px',
  fontWeight: '$sansSemibold',
  lineHeight: 1.4,
  color: '$fgDefault',
});

const SectionHeader = styled('div', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '$3',
});

const Segmented = styled('div', {
  display: 'inline-flex',
  alignItems: 'center',
  borderRadius: '5px',
  backgroundColor: '$bgSubtle',
});

const Segment = styled('button', {
  all: 'unset',
  display: 'inline-flex',
  alignItems: 'center',
  height: 24,
  padding: '0 $3',
  boxSizing: 'border-box',
  borderRadius: '5px',
  border: '1px solid transparent',
  fontSize: '11px',
  fontWeight: '$sansMedium',
  letterSpacing: '-0.22px',
  color: '$fgMuted',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  '&:hover': { color: '$fgDefault' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$accentDefault' },
  variants: {
    active: {
      true: {
        color: '$fgDefault',
        backgroundColor: '$bgDefault',
        borderColor: '$borderMuted',
      },
    },
  },
});

const PlansGrid = styled('div', {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '$4',
});

// Upsell banner in the plan colour, with two soft circles like the Figma banners.
const Banner = styled('div', {
  position: 'relative',
  overflow: 'hidden',
  flexShrink: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: '$3',
  padding: '20px 48px 20px 20px',
  borderRadius: '8px',
  '&::before, &::after': {
    content: '""',
    position: 'absolute',
    borderRadius: '50%',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    pointerEvents: 'none',
  },
  '&::before': {
    width: 180, height: 180, right: -40, top: 10,
  },
  '&::after': {
    width: 110, height: 110, right: 90, top: -70,
  },
});

const BannerTitle = styled('div', {
  position: 'relative',
  fontSize: '20px',
  fontWeight: 800,
  lineHeight: 0.95,
  letterSpacing: '-0.6px',
  textTransform: 'uppercase',
});

const BannerText = styled('div', {
  position: 'relative',
  maxWidth: 340,
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.46,
  letterSpacing: '-0.11px',
});

const BannerLink = styled('button', {
  all: 'unset',
  color: 'inherit',
  textDecoration: 'underline',
  cursor: 'pointer',
  '&:focus-visible': { outline: '2px solid currentColor', outlineOffset: 1 },
});

const BannerClose = styled('button', {
  all: 'unset',
  position: 'absolute',
  top: 10,
  right: 10,
  width: 24,
  height: 24,
  borderRadius: '$small',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'inherit',
  '&:hover, &:focus-visible': { backgroundColor: 'rgba(0, 0, 0, 0.08)' },
});

const FooterNote = styled('div', {
  padding: '$2 0',
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.46,
  letterSpacing: '-0.11px',
  color: '$fgDefault',
});

const FooterLink = styled('a', {
  color: '#40A8FF',
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
});

// ─── Banner per current plan ─────────────────────────────────────────

type BannerConfig = {
  title: string;
  text: string;
  background: string;
  color: string;
  // The plan the banner's "Learn more" opens, or an external page.
  detailsTier?: PlanTier;
  href?: string;
};

const BANNERS: Record<PlanTier | 'none', BannerConfig> = {
  none: {
    title: 'Unlock endless possibilities',
    text: 'Create a free account to try the Studio platform with one project and one editor, and unlimited viewers.',
    background: PLANS.free.color,
    color: PLANS.free.onColor,
    detailsTier: 'free',
  },
  free: {
    title: 'Get more with Team',
    text: 'Unlock all paid plugin features like Multi-file Sync, Branching, Documentation and Token Flow, plus 5 projects in Studio.',
    background: PLANS.team.color,
    color: PLANS.team.onColor,
    detailsTier: 'team',
  },
  team: {
    title: 'Ready for organization-level power?',
    text: 'Get 5 included editors, unlimited projects and branches, and onboarding with priority support.',
    background: PLANS.organization.color,
    color: PLANS.organization.onColor,
    detailsTier: 'organization',
  },
  organization: {
    title: 'Need a design system coach?',
    text: 'Our experts help teams improve workflows, governance, and adoption at scale.',
    background: '#FFC93C',
    color: '#2F2302',
    href: CONTACT_URL,
  },
};

// ─── Component ───────────────────────────────────────────────────────

export default function SubscriptionPlans() {
  const { isAuthenticated, activeOrganization } = useAuthStore();
  const [billing, setBilling] = React.useState<BillingCycle>('yearly');
  const [detailsPlan, setDetailsPlan] = React.useState<PlanConfig | null>(null);
  const [dismissedBanners, setDismissedBanners] = React.useState<string[]>([]);

  const currentTier = isAuthenticated ? getPlanTier(activeOrganization) : null;
  const signedOut = !isAuthenticated;
  const bannerKey = signedOut ? 'none' : currentTier;
  const banner = bannerKey ? BANNERS[bannerKey] : null;

  const subscriptionUrl = activeOrganization
    ? `https://${TOKENS_STUDIO_APP_URL}/organizations/${activeOrganization.id}/subscription`
    : null;

  const ctaFor = React.useCallback((plan: PlanConfig): { label: string; variant: 'plan' | 'outline' } | null => {
    if (plan.tier === currentTier) return { label: 'Manage Plan', variant: 'outline' };
    if (signedOut && plan.tier === 'free') return { label: 'Create an Account', variant: 'outline' };
    if (plan.tier === 'free') return null;
    return { label: 'Try for Free 14 days', variant: 'plan' };
  }, [currentTier, signedOut]);

  // A signed-in org on a plan the plugin doesn't sell (e.g. Variables) has no Free button to show.
  const offers = React.useMemo(
    () => getPlanOffers(currentTier).filter(({ plan }) => ctaFor(plan)),
    [currentTier, ctaFor],
  );

  const handleCta = React.useCallback((plan: PlanConfig) => {
    track('Subscription Plan CTA Clicked', {
      plan: plan.tier, currentPlan: currentTier ?? 'none', action: ctaFor(plan)?.label,
    });
    setDetailsPlan(null);
    window.open(subscriptionUrl ?? REGISTER_URL, '_blank');
  }, [ctaFor, currentTier, subscriptionUrl]);

  const handleShowDetails = React.useCallback((plan: PlanConfig) => {
    track('Subscription Plan Details Opened', { plan: plan.tier, currentPlan: currentTier ?? 'none' });
    setDetailsPlan(plan);
  }, [currentTier]);

  const handleCloseDetails = React.useCallback(() => setDetailsPlan(null), []);
  const handleSetYearly = React.useCallback(() => setBilling('yearly'), []);
  const handleSetMonthly = React.useCallback(() => setBilling('monthly'), []);

  const handleBannerLearnMore = React.useCallback(() => {
    if (!banner) return;
    if (banner.detailsTier) handleShowDetails(PLANS[banner.detailsTier]);
    else if (banner.href) window.open(banner.href, '_blank');
  }, [banner, handleShowDetails]);

  const handleDismissBanner = React.useCallback(() => {
    if (bannerKey) setDismissedBanners((keys) => [...keys, bannerKey]);
  }, [bannerKey]);

  const currentPlan = currentTier ? PLANS[currentTier] : null;
  const detailsCta = detailsPlan ? ctaFor(detailsPlan) : null;

  return (
    <ContentBox>
      {currentPlan && (
        <>
          <SectionTitle>Current Plan</SectionTitle>
          <PlanCard
            current
            plan={currentPlan}
            billing={billing}
            ctaLabel="Manage Plan"
            ctaVariant="outline"
            onCta={handleCta}
            onShowDetails={handleShowDetails}
          />
        </>
      )}

      {banner && bannerKey && !dismissedBanners.includes(bannerKey) && (
        <Banner data-testid={`subscription-banner-${bannerKey}`} css={{ backgroundColor: banner.background, color: banner.color }}>
          <BannerTitle>{banner.title}</BannerTitle>
          <BannerText>
            {banner.text}
            {' '}
            <BannerLink type="button" onClick={handleBannerLearnMore}>Learn more</BannerLink>
          </BannerText>
          <BannerClose type="button" aria-label="Dismiss" onClick={handleDismissBanner}>
            <Xmark width={20} height={20} />
          </BannerClose>
        </Banner>
      )}

      {/* Organization has no plan above it, so there is nothing to offer. */}
      {offers.length > 0 && (
        <>
          <SectionHeader>
            <SectionTitle>Plans &amp; Upgrades</SectionTitle>
            <Segmented role="group" aria-label="Billing period">
              <Segment type="button" active={billing === 'yearly'} aria-pressed={billing === 'yearly'} onClick={handleSetYearly}>
                Yearly (20% off)
              </Segment>
              <Segment type="button" active={billing === 'monthly'} aria-pressed={billing === 'monthly'} onClick={handleSetMonthly}>
                Monthly
              </Segment>
            </Segmented>
          </SectionHeader>

          <PlansGrid>
            {offers.map(({ plan }) => {
              const cta = ctaFor(plan);
              return (
                <PlanCard
                  key={plan.tier}
                  plan={plan}
                  billing={billing}
                  ctaLabel={cta?.label ?? ''}
                  ctaVariant={cta?.variant ?? 'outline'}
                  onCta={handleCta}
                  onShowDetails={handleShowDetails}
                />
              );
            })}
          </PlansGrid>
        </>
      )}

      <FooterNote>
        More info about pricing and plan details you can find on
        {' '}
        <FooterLink href={PRICING_URL} target="_blank" rel="noreferrer">
          tokens.studio/pricing
        </FooterLink>
      </FooterNote>

      <PlanDetailsModal
        plan={detailsPlan}
        ctaLabel={detailsCta?.label}
        ctaVariant={detailsCta?.variant}
        onCta={handleCta}
        onClose={handleCloseDetails}
      />
    </ContentBox>
  );
}
