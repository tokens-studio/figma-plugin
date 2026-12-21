import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircleSolid } from 'iconoir-react';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { PlanButton } from './PlanCard';
import type { PlanConfig } from './plans';

const Body = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$4',
});

// Plan-coloured header with two soft circles, as in the plan details design.
const Hero = styled('div', {
  position: 'relative',
  overflow: 'hidden',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '$5',
  borderRadius: '8px',
  '&::before, &::after': {
    content: '""',
    position: 'absolute',
    borderRadius: '50%',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    pointerEvents: 'none',
  },
  '&::before': {
    width: 140, height: 140, right: 40, top: 20,
  },
  '&::after': {
    width: 90, height: 90, right: -10, top: -50,
  },
});

const HeroTitle = styled('div', {
  position: 'relative',
  fontSize: '13px',
  fontWeight: '$sansSemibold',
  lineHeight: 1.4,
  letterSpacing: '-0.13px',
});

const HeroBadge = styled('div', {
  position: 'relative',
  padding: '2px $3',
  borderRadius: '100px',
  backgroundColor: '#ffffff',
  fontSize: '9px',
  fontWeight: '$sansSemibold',
  lineHeight: 1.4,
  textTransform: 'uppercase',
});

const Intro = styled('p', {
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.46,
  letterSpacing: '-0.11px',
  color: '$fgDefault',
});

const BenefitsTitle = styled('div', {
  fontSize: '13px',
  fontWeight: '$sansSemibold',
  lineHeight: 1.4,
  color: '$fgDefault',
  marginBottom: '-$1',
});

const BenefitList = styled('ul', {
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  borderRadius: '8px',
  overflow: 'hidden',
  listStyle: 'none',
  margin: 0,
  padding: 0,
});

const Benefit = styled('li', {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '6px',
  padding: '$4',
  backgroundColor: '$bgSubtle',
  '& > svg': {
    flexShrink: 0,
    marginTop: '1.5px',
    color: '$fgDefault',
  },
});

const BenefitTitle = styled('div', {
  fontSize: '12px',
  fontWeight: '$sansSemibold',
  lineHeight: 1.46,
  letterSpacing: '-0.12px',
  color: '$fgDefault',
});

const BenefitDescription = styled('div', {
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.46,
  letterSpacing: '-0.11px',
  color: '$fgMuted',
});

const FooterRow = styled('div', {
  display: 'flex',
});

type Props = {
  plan: PlanConfig | null;
  ctaLabel?: string;
  ctaVariant?: 'plan' | 'outline';
  onCta: (plan: PlanConfig) => void;
  onClose: () => void;
};

export function PlanDetailsModal({
  plan, ctaLabel, ctaVariant = 'plan', onCta, onClose,
}: Props) {
  const { t } = useTranslation(['subscription']);
  const handleCta = React.useCallback(() => {
    if (plan) onCta(plan);
  }, [plan, onCta]);

  if (!plan) return null;

  return (
    <Modal
      isOpen
      size="large"
      showClose
      stickyFooter
      close={onClose}
      title={t('whatsIncludedIn', { plan: t(`plans.${plan.tier}.name`) }) as string}
      footer={ctaLabel ? (
        <FooterRow>
          <PlanButton
            type="button"
            size="large"
            variant={ctaVariant}
            css={ctaVariant === 'plan' ? { backgroundColor: plan.color, color: plan.onColor } : undefined}
            onClick={handleCta}
          >
            {ctaLabel}
          </PlanButton>
        </FooterRow>
      ) : undefined}
    >
      <Body data-testid={`plan-details-${plan.tier}`}>
        <Hero css={{ backgroundColor: plan.color, color: plan.onColor }}>
          <HeroTitle>{t(`plans.${plan.tier}.name`)}</HeroTitle>
          {plan.hasBadge && <HeroBadge>{t(`plans.${plan.tier}.badge`)}</HeroBadge>}
        </Hero>
        <Intro>{t(`plans.${plan.tier}.details`)}</Intro>
        <BenefitsTitle>{t('benefits')}</BenefitsTitle>
        <BenefitList>
          {plan.benefits.map((benefit) => (
            <Benefit key={benefit}>
              <CheckCircleSolid width={14} height={14} />
              <div>
                <BenefitTitle>{t(`plans.${plan.tier}.benefits.${benefit}.title`)}</BenefitTitle>
                <BenefitDescription>{t(`plans.${plan.tier}.benefits.${benefit}.description`)}</BenefitDescription>
              </div>
            </Benefit>
          ))}
        </BenefitList>
      </Body>
    </Modal>
  );
}
