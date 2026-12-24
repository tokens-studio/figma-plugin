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
import { formatPrice, getMaxYearlySaving, usePlanCatalog } from './planCatalog';
import {
  BillingCycle, PLANS, PlanConfig, PlanTier, getOfferedTiers, getPlanTier,
} from './plans';

export const PRICING_URL = 'https://tokens.studio/pricing';
// Studio's sign-up page. Upgrading needs an account, so every signed-out button goes here.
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

// All cards in one row when the container is at least 540px wide, otherwise all stacked; never a partly filled row.
// Below 540px the flex-basis is huge, so each card takes its own line. Above it the basis is negative and counts as 0.
const PlansRow = styled('div', {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '$4',
  '& > *': {
    flex: '1 1 calc((540px - 100%) * 999)',
    maxWidth: '100%',
    boxSizing: 'border-box',
  },
});

// The current plan or the active licence.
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
  // Above the circles
  zIndex: 1,
  fontSize: '20px',
  fontWeight: 800,
  lineHeight: 0.95,
  letterSpacing: '-0.6px',
  textTransform: 'uppercase',
});

const BannerText = styled('div', {
  position: 'relative',
  zIndex: 1,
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

// ─── Banner per current plan ─────────────────────────────────────────

// Titles and texts are in the `subscription` translations, under `banners.<key>`. Organization has no plan above it
// and gets no banner.
type BannerKey = 'none' | 'free' | 'team';

const BANNERS: Record<BannerKey, { plan: PlanConfig; dismissible: boolean }> = {
  none: { plan: PLANS.free, dismissible: false },
  free: { plan: PLANS.team, dismissible: true },
  team: { plan: PLANS.organization, dismissible: true },
};

const getBannerKey = (signedOut: boolean, tier: PlanTier | null): BannerKey | null => {
  if (signedOut) return 'none';
  return tier === 'free' || tier === 'team' ? tier : null;
};

// ─── Component ───────────────────────────────────────────────────────

export default function SubscriptionPlans() {
  const { isAuthenticated, activeOrganization } = useAuthStore();
  const [billing, setBilling] = React.useState<BillingCycle>('yearly');
  const { t } = useTranslation(['subscription']);
  const dispatch = useDispatch<Dispatch>();
  const licenseKey = useSelector(licenseKeySelector);
  const licenseKeyError = useSelector(licenseKeyErrorSelector);
  const dismissedBanners = useSelector((state: RootState) => state.settings.dismissedSubscriptionBanners);

  const signedOut = !isAuthenticated;
  const currentTier = signedOut ? null : getPlanTier(activeOrganization);
  const hasLicence = Boolean(licenseKey) && !licenseKeyError;
  // A paid plan the plugin doesn't list, e.g. an enterprise or custom one.
  const hasUnlistedPaidPlan = !signedOut
    && !currentTier
    && !isFreePlan(activeOrganization)
    && isActivePlanStatus(activeOrganization?.subscription?.plan_status);
  // These customers already pay for something the plans here don't describe, so don't offer them one. Not
  // `useIsProUser`: that needs an editor seat, and viewers of a paid org count too.
  const suppressUpsell = hasLicence || hasUnlistedPaidPlan;
  const currentPlanName = currentTier
    ? t(`plans.${currentTier}.name`)
    : hasUnlistedPaidPlan && getPlanDisplayName(activeOrganization?.subscription);

  const bannerKey = suppressUpsell ? null : getBannerKey(signedOut, currentTier);
  const banner = bannerKey ? BANNERS[bannerKey] : null;
  const showBanner = banner && !(banner.dismissible && dismissedBanners?.includes(bannerKey!));

  const offeredTiers = suppressUpsell ? [] : getOfferedTiers(signedOut, currentTier);
  const { catalog, isLoading } = usePlanCatalog(offeredTiers.length > 0);
  const maxSaving = getMaxYearlySaving(catalog);
  // Once the catalog is there, only offer the paid plans Studio sells.
  const offers = offeredTiers.filter((tier) => tier === 'free' || !catalog || catalog[tier]);

  const subscriptionUrl = !signedOut && activeOrganization
    ? `https://${TOKENS_STUDIO_APP_URL}/organizations/${activeOrganization.id}/subscription`
    : null;

  const handleSignUp = React.useCallback((plan: PlanConfig) => {
    track('Subscription Plan CTA Clicked', {
      plan: plan.tier, currentPlan: currentTier ?? 'none', action: plan.tier === 'free' ? 'createAccount' : 'signUp',
    });
    window.open(subscriptionUrl ?? REGISTER_URL, '_blank');
  }, [currentTier, subscriptionUrl]);

  const handleManagePlan = React.useCallback(() => {
    if (!subscriptionUrl) return;
    const plan = currentTier ?? 'other';
    track('Subscription Plan CTA Clicked', { plan, currentPlan: plan, action: 'managePlan' });
    window.open(subscriptionUrl, '_blank');
  }, [currentTier, subscriptionUrl]);

  const handleShowPricing = React.useCallback((plan: PlanConfig) => {
    track('Subscription Pricing Page Opened', { plan: plan.tier, currentPlan: currentTier ?? 'none' });
    window.open(PRICING_URL, '_blank');
  }, [currentTier]);

  const handleSetYearly = React.useCallback(() => setBilling('yearly'), []);
  const handleSetMonthly = React.useCallback(() => setBilling('monthly'), []);

  const handleBannerLearnMore = React.useCallback(() => {
    if (banner) handleShowPricing(banner.plan);
  }, [banner, handleShowPricing]);

  const handleDismissBanner = React.useCallback(() => {
    if (bannerKey) dispatch.settings.dismissSubscriptionBanner(bannerKey);
  }, [bannerKey, dispatch]);

  const renderOffer = (tier: PlanTier) => {
    if (tier === 'free') {
      return (
        <PlanCard
          key={tier}
          plan={PLANS.free}
          description={t('plans.free.description') as string}
          price={formatPrice(0, catalog?.team?.currency)}
          priceNote={t('priceNote.free')}
          isLoading={false}
          ctaLabel={t('createAccount')}
          ctaVariant="outline"
          onCta={handleSignUp}
          onShowDetails={handleShowPricing}
        />
      );
    }
    const plan = catalog?.[tier];
    return (
      <PlanCard
        key={tier}
        plan={PLANS[tier]}
        description={plan?.description}
        price={plan && formatPrice(plan.price[billing], plan.currency)}
        priceNote={t(`priceNote.${plan?.pricedPerEditor ? 'perEditor' : 'perPlan'}.${billing}`)}
        isLoading={isLoading}
        ctaLabel={t('signUp')}
        ctaVariant="plan"
        onCta={handleSignUp}
        onShowDetails={handleShowPricing}
      />
    );
  };

  return (
    <ContentBox>
      {(currentPlanName || hasLicence) && <SectionTitle>{t('currentPlan')}</SectionTitle>}
      {hasLicence && <StatusRow data-testid="subscription-licence-active">{t('proLicenceActive')}</StatusRow>}
      {currentPlanName && (
        <StatusRow data-testid="subscription-current-plan">
          {currentPlanName}
          <PlanButton type="button" css={{ flex: 'none' }} onClick={handleManagePlan}>{t('managePlan')}</PlanButton>
        </StatusRow>
      )}

      {showBanner && (
        <Banner
          data-testid={`subscription-banner-${bannerKey}`}
          css={{ backgroundColor: banner.plan.color, color: banner.plan.onColor }}
        >
          <BannerTitle>{t(`banners.${bannerKey}.title`)}</BannerTitle>
          <BannerText>
            {t(`banners.${bannerKey}.text`)}
            {' '}
            <BannerLink type="button" onClick={handleBannerLearnMore}>{t('learnMore')}</BannerLink>
          </BannerText>
          {banner.dismissible && (
            <BannerClose type="button" aria-label={t('dismiss') as string} onClick={handleDismissBanner}>
              <Xmark width={20} height={20} />
            </BannerClose>
          )}
        </Banner>
      )}

      {offers.length > 0 && (
        <>
          <SectionHeader>
            <SectionTitle>{t('plansAndUpgrades')}</SectionTitle>
            <Segmented role="group" aria-label={t('billingPeriod') as string}>
              <Segment type="button" active={billing === 'yearly'} aria-pressed={billing === 'yearly'} onClick={handleSetYearly}>
                {maxSaving > 0 ? t('yearlySave', { percent: maxSaving }) : t('yearly')}
              </Segment>
              <Segment type="button" active={billing === 'monthly'} aria-pressed={billing === 'monthly'} onClick={handleSetMonthly}>
                {t('monthly')}
              </Segment>
            </Segmented>
          </SectionHeader>
          <PlansRow>{offers.map(renderOffer)}</PlansRow>
        </>
      )}
    </ContentBox>
  );
}
