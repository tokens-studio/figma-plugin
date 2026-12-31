import React from 'react';
import { Cross1Icon } from '@radix-ui/react-icons';
import { ArrowUpRight, LightBulb } from 'iconoir-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';

const Tip = styled('aside', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$2',
  padding: '$3',
  backgroundColor: '$bgSubtle',
  borderRadius: '$medium',
  fontSize: '$xsmall',
  lineHeight: 1.45,
  overflowWrap: 'anywhere',
  color: '$fgMuted',
  minWidth: 0,
});

const TipHeader = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '$2',
  margin: '-$2 -$2 0 0',
  '& > svg': { color: '$accentDefault', flexShrink: 0 },
  '& > h3': {
    flex: 1, fontSize: 'inherit', margin: 0, color: '$fgDefault', fontWeight: 600,
  },
  '& > button': { flexShrink: 0 },
});

const LearnMore = styled('a', {
  display: 'inline-flex',
  alignSelf: 'flex-start',
  maxWidth: '100%',
  alignItems: 'center',
  gap: '$1',
  color: '$accentDefault',
  fontWeight: '$sansBold',
  minHeight: '$controlSmall',
  marginBottom: '-$2',
  borderRadius: '$small',
  '&:hover': { textDecoration: 'underline' },
  '&:focus-visible': { outline: '2px solid $focus' },
  '& > svg': { flexShrink: 0 },
});

type Props = {
  data: {
    title: string;
    text: string;
    url: string;
  };
  closeOnboarding: () => void;
};

export default function OnboardingExplainer({ data, closeOnboarding }: Props) {
  const { t } = useTranslation(['general']);
  return (
    <Tip aria-label={data.title}>
      <TipHeader>
        <LightBulb width={14} height={14} aria-hidden />
        <h3>{data.title}</h3>
        <IconButton
          variant="invisible"
          size="small"
          aria-label={t('close')}
          data-testid="closeButton"
          onClick={closeOnboarding}
          icon={<Cross1Icon width={12} height={12} />}
        />
      </TipHeader>
      <p>{data.text}</p>
      <LearnMore href={data.url} target="_blank" rel="noreferrer">
        {t('readMore')}
        <ArrowUpRight width={12} height={12} aria-hidden />
      </LearnMore>
    </Tip>
  );
}
