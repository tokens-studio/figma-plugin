import React from 'react';
import { useTranslation } from 'react-i18next';
import { NavArrowRight } from 'iconoir-react';
import { styled } from '@/stitches.config';
import type { PlanConfig } from './plans';

export const PlanButton = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  flex: 1,
  minHeight: 28,
  padding: '0 $4',
  borderRadius: '6px',
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.2,
  textAlign: 'center',
  cursor: 'pointer',
  transition: 'opacity 0.15s ease, background-color 0.15s ease',
  '&:focus-visible': {
    boxShadow: '0 0 0 2px $colors$accentDefault',
  },
  variants: {
    variant: {
      // Background and text colour come from the plan through `css`.
      plan: {
        '&:hover': { opacity: 0.88 },
      },
      outline: {
        border: '1px solid $borderMuted',
        color: '$fgDefault',
        '&:hover': { backgroundColor: '$bgSubtle' },
      },
    },
  },
  defaultVariants: {
    variant: 'outline',
  },
});

const Card = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$4',
  padding: '$5',
  border: '1px solid $borderSubtle',
  borderRadius: '8px',
  minWidth: 0,
});

const Name = styled('div', {
  fontSize: '14px',
  fontWeight: '$sansMedium',
  lineHeight: 1.4,
  letterSpacing: '-0.14px',
  color: '$fgDefault',
});

const Underline = styled('div', {
  height: 2,
  width: '100%',
  borderRadius: '100px',
});

const Description = styled('div', {
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.46,
  letterSpacing: '-0.11px',
  color: '$fgDefault',
});

const DetailsLink = styled('button', {
  all: 'unset',
  display: 'inline-flex',
  alignItems: 'center',
  alignSelf: 'flex-start',
  fontSize: '11px',
  fontWeight: '$sansMedium',
  lineHeight: 1.46,
  letterSpacing: '-0.11px',
  color: '#40A8FF',
  cursor: 'pointer',
  '&:hover': { textDecoration: 'underline' },
  '&:focus-visible': { textDecoration: 'underline' },
});

const PriceRow = styled('div', {
  display: 'flex',
  // The note can wrap; keep the price level with its first line.
  alignItems: 'baseline',
  gap: '$2',
});

const Price = styled('span', {
  flexShrink: 0,
  lineHeight: 1.4,
  fontSize: '14px',
  fontWeight: '$sansMedium',
  color: '$fgDefault',
});

const PriceNote = styled('span', {
  fontSize: '11px',
  fontWeight: '$sansMedium',
  letterSpacing: '-0.11px',
  lineHeight: 1.46,
  color: '$fgMuted',
});

// Holds the place of text that is still loading.
const Placeholder = styled('div', {
  height: 12,
  borderRadius: '$small',
  backgroundColor: '$bgSubtle',
});

const Actions = styled('div', {
  display: 'flex',
  gap: '$3',
  paddingTop: '$2',
  marginTop: 'auto',
});

type Props = {
  plan: PlanConfig;
  // Both are missing while the plan catalog loads, or when it could not be loaded.
  description?: string;
  price?: string;
  priceNote: string;
  isLoading: boolean;
  ctaLabel: string;
  // `plan` fills the button with the plan colour.
  ctaVariant: 'plan' | 'outline';
  onCta: (plan: PlanConfig) => void;
  onShowDetails: (plan: PlanConfig) => void;
};

export function PlanCard({
  plan, description, price, priceNote, isLoading, ctaLabel, ctaVariant, onCta, onShowDetails,
}: Props) {
  const handleCta = React.useCallback(() => onCta(plan), [onCta, plan]);
  const handleShowDetails = React.useCallback(() => onShowDetails(plan), [onShowDetails, plan]);
  const { t } = useTranslation(['subscription']);

  return (
    <Card data-testid={`plan-card-${plan.tier}`}>
      <Name>{t(`plans.${plan.tier}.name`)}</Name>
      <Underline css={{ backgroundColor: plan.color }} />
      <div>
        {isLoading ? <Placeholder /> : <Description>{description}</Description>}
        <DetailsLink type="button" onClick={handleShowDetails} css={{ marginTop: '6px' }}>
          {t('whatsIncluded')}
          <NavArrowRight width={12} height={12} />
        </DetailsLink>
      </div>
      {isLoading && <Placeholder css={{ width: '60%' }} />}
      {price && (
        <PriceRow>
          <Price>{price}</Price>
          <PriceNote>{priceNote}</PriceNote>
        </PriceRow>
      )}
      <Actions>
        <PlanButton
          type="button"
          variant={ctaVariant}
          css={ctaVariant === 'plan' ? { backgroundColor: plan.color, color: plan.onColor } : undefined}
          onClick={handleCta}
        >
          {ctaLabel}
        </PlanButton>
      </Actions>
    </Card>
  );
}
