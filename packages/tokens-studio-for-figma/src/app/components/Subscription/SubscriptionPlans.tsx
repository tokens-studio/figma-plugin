import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Xmark } from 'iconoir-react';
import { styled } from '@/stitches.config';
import { useAuthStore } from '@/app/store/useAuthStore';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { track } from '@/utils/analytics';
import { getPlanDisplayName, isActivePlanStatus, isFreePlan } from '@/utils/tokensStudio/organizationAccess';
import { licenseKeySelector } from '@/selectors/licenseKeySelector';
import { licenseKeyErrorSelector } from '@/selectors/licenseKeyErrorSelector';
import type { Dispatch, RootState } from '@/app/store';
import { PlanButton, PlanCard } from './PlanCard';
import { PlanDetailsModal } from './PlanDetailsModal';
import {
  BillingCycle, PLANS, PlanConfig, PlanTier, getPlanOffers, getPlanTier,
} from './plans';

const PRICING_URL = 'https://tokens.studio/pricing';
const CONTACT_URL = 'https://tokens.studio/contact';
// Studio's sign-up page. Upgrading needs an account, so signed-out upgrade buttons go here too.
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

// Shown instead of a plan card when Pro comes from a licence key or from a plan the plugin has no card for.
const StatusRow = styled('div', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '$4',
  minHeight: 28,
  padding: '$4 $5',
  border: '1px solid $borderSubtle',
  borderRadius: '8px',
  backgroundColor: '$bgSubtle',
  fontSize: '12px',
  fontWeight: '$sansMedium',
  color: '$fgDefault',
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

// Titles and texts are in the `subscription` translations, under `banners.<key>`.
type BannerConfig = {
  background: string;
  color: string;
  // The plan the banner's "Learn more" opens, or an external page.
  detailsTier?: PlanTier;
  href?: string;
};

const BANNERS: Record<PlanTier | 'none', BannerConfig> = {
  none: { background: PLANS.free.color, color: PLANS.free.onColor, detailsTier: 'free' },
  free: { background: PLANS.team.color, color: PLANS.team.onColor, detailsTier: 'team' },
  team: { background: PLANS.organization.color, color: PLANS.organization.onColor, detailsTier: 'organization' },
  organization: { background: '#FFC93C', color: '#2F2302', href: CONTACT_URL },
};

// ─── Component ───────────────────────────────────────────────────────

export default function SubscriptionPlans() {
  const { isAuthenticated, activeOrganization } = useAuthStore();
  const [billing, setBilling] = React.useState<BillingCycle>('yearly');
  const [detailsPlan, setDetailsPlan] = React.useState<PlanConfig | null>(null);
  const { t } = useTranslation(['subscription']);
  const dispatch = useDispatch<Dispatch>();
  const licenseKey = useSelector(licenseKeySelector);
  const licenseKeyError = useSelector(licenseKeyErrorSelector);
  const dismissedBanners = useSelector((state: RootState) => state.settings.dismissedSubscriptionBanners);

  const currentTier = isAuthenticated ? getPlanTier(activeOrganization) : null;
  const signedOut = !isAuthenticated;
  const hasLicence = Boolean(licenseKey) && !licenseKeyError;
  // A paid plan the plugin has no card for, e.g. an enterprise or custom one.
  const hasUnlistedPaidPlan = !signedOut
    && !currentTier
    && !isFreePlan(activeOrganization)
    && isActivePlanStatus(activeOrganization?.subscription?.plan_status);
  // These customers already pay for something the plans here don't describe, so don't offer them one. Paid Team orgs
  // still see Organization. Not `useIsProUser`: that needs an editor seat, and viewers of a paid org count too.
  const suppressUpsell = hasLicence || hasUnlistedPaidPlan;
  const bannerKey = signedOut ? 'none' : currentTier;
  const showBanner = !suppressUpsell && bannerKey && !dismissedBanners?.includes(bannerKey);
  const banner = bannerKey ? BANNERS[bannerKey] : null;

  const subscriptionUrl = activeOrganization
    ? `https://${TOKENS_STUDIO_APP_URL}/organizations/${activeOrganization.id}/subscription`
    : null;

  const ctaFor = React.useCallback((plan: PlanConfig): { action: 'managePlan' | 'createAccount' | 'upgrade'; variant: 'plan' | 'outline' } | null => {
    if (plan.tier === currentTier) return { action: 'managePlan', variant: 'outline' };
    if (signedOut && plan.tier === 'free') return { action: 'createAccount', variant: 'outline' };
    if (plan.tier === 'free') return null;
    return { action: 'upgrade', variant: 'plan' };
  }, [currentTier, signedOut]);

  // A signed-in user with no current plan has no Free button to show.
  const offers = React.useMemo(
    () => (suppressUpsell ? [] : getPlanOffers(currentTier).filter(({ plan }) => ctaFor(plan))),
    [suppressUpsell, currentTier, ctaFor],
  );

  const handleCta = React.useCallback((plan: PlanConfig) => {
    track('Subscription Plan CTA Clicked', {
      plan: plan.tier, currentPlan: currentTier ?? 'none', action: ctaFor(plan)?.action,
    });
    setDetailsPlan(null);
    window.open(subscriptionUrl ?? REGISTER_URL, '_blank');
  }, [ctaFor, currentTier, subscriptionUrl]);

  const handleManagePlan = React.useCallback(() => {
    if (!subscriptionUrl) return;
    track('Subscription Plan CTA Clicked', { plan: 'other', currentPlan: 'other', action: 'managePlan' });
    window.open(subscriptionUrl, '_blank');
  }, [subscriptionUrl]);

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
    if (bannerKey) dispatch.settings.dismissSubscriptionBanner(bannerKey);
  }, [bannerKey, dispatch]);

  const currentPlan = currentTier ? PLANS[currentTier] : null;
  const detailsCta = detailsPlan ? ctaFor(detailsPlan) : null;

  return (
    <ContentBox>
      {(currentPlan || suppressUpsell) && <SectionTitle>{t('currentPlan')}</SectionTitle>}
      {hasLicence && <StatusRow data-testid="subscription-licence-active">{t('proLicenceActive')}</StatusRow>}
      {currentPlan && (
        <PlanCard
          current
          plan={currentPlan}
          billing={billing}
          ctaLabel={t('managePlan')}
          ctaVariant="outline"
          onCta={handleCta}
          onShowDetails={handleShowDetails}
        />
      )}
      {hasUnlistedPaidPlan && (
        <StatusRow data-testid="subscription-other-plan">
          {getPlanDisplayName(activeOrganization?.subscription)}
          <PlanButton type="button" css={{ flex: 'none' }} onClick={handleManagePlan}>{t('managePlan')}</PlanButton>
        </StatusRow>
      )}

      {banner && showBanner && (
        <Banner data-testid={`subscription-banner-${bannerKey}`} css={{ backgroundColor: banner.background, color: banner.color }}>
          <BannerTitle>{t(`banners.${bannerKey}.title`)}</BannerTitle>
          <BannerText>
            {t(`banners.${bannerKey}.text`)}
            {' '}
            <BannerLink type="button" onClick={handleBannerLearnMore}>{t('learnMore')}</BannerLink>
          </BannerText>
          <BannerClose type="button" aria-label={t('dismiss') as string} onClick={handleDismissBanner}>
            <Xmark width={20} height={20} />
          </BannerClose>
        </Banner>
      )}

      {/* Organization has no plan above it, so there is nothing to offer. */}
      {offers.length > 0 && (
        <>
          <SectionHeader>
            <SectionTitle>{t('plansAndUpgrades')}</SectionTitle>
            <Segmented role="group" aria-label={t('billingPeriod') as string}>
              <Segment type="button" active={billing === 'yearly'} aria-pressed={billing === 'yearly'} onClick={handleSetYearly}>
                {t('yearly')}
              </Segment>
              <Segment type="button" active={billing === 'monthly'} aria-pressed={billing === 'monthly'} onClick={handleSetMonthly}>
                {t('monthly')}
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
                  ctaLabel={cta ? t(cta.action) : ''}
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
        {t('pricingNote')}
        {' '}
        <FooterLink href={PRICING_URL} target="_blank" rel="noreferrer">
          tokens.studio/pricing
        </FooterLink>
      </FooterNote>

      <PlanDetailsModal
        plan={detailsPlan}
        ctaLabel={detailsCta ? t(detailsCta.action) as string : undefined}
        ctaVariant={detailsCta?.variant}
        onCta={handleCta}
        onClose={handleCloseDetails}
      />
    </ContentBox>
  );
}
