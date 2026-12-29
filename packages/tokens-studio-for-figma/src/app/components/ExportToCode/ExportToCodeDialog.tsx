import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { track } from '@/utils/analytics';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';
import { formatPrice, usePlanCatalog } from '../Subscription/planCatalog';
import { STUDIO_URL, studioLink } from '../StudioDoor';
import { solidButtonCss } from '../upsellStyles';
import {
  Mono, pinkButtonCss, UPSELL_INK, UPSELL_PINK, UPSELL_PINK_SOFT, UPSELL_PINK_TINT,
} from './exportToCodeStyles';

const TEAM_URL = 'https://tokens.studio/pricing?ref=figma-plugin&utm_source=figma-plugin&utm_medium=steps&utm_campaign=export-to-code';

const Picture = styled('div', {
  position: 'relative',
  overflow: 'hidden',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '$4',
  minHeight: 160,
  padding: '$5',
  borderRadius: '$medium',
  backgroundColor: UPSELL_PINK,
  color: UPSELL_INK,
  '&::before': {
    content: '""',
    position: 'absolute',
    top: -80,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: '50%',
    backgroundColor: UPSELL_PINK_SOFT,
    opacity: 0.35,
  },
  '& > *': { position: 'relative' },
});

const Card = styled('div', {
  backgroundColor: 'white',
  borderRadius: '$medium',
  padding: '$3 $4',
  fontSize: '$xsmall',
  color: UPSELL_INK,
});

const Chip = styled('span', {
  backgroundColor: 'white',
  color: UPSELL_INK,
  borderRadius: '$medium',
  padding: '$2 $3',
  fontWeight: '$sansBold',
  fontSize: '$small',
});

const Arrow = styled('span', { color: 'white', fontWeight: '$sansBold', fontSize: '$large' });

const Terminal = styled('div', {
  backgroundColor: UPSELL_INK,
  color: 'white',
  borderRadius: '$medium',
  padding: '$3 $4',
  fontFamily: '$mono',
  fontSize: '$xsmall',
  lineHeight: 1.6,
});

const Swatch = styled('span', {
  display: 'inline-block', width: 8, height: 8, borderRadius: 2, marginRight: '$2',
});

const Line = styled('span', {
  display: 'inline-block', width: 48, height: 4, borderRadius: 2, backgroundColor: UPSELL_PINK_TINT, verticalAlign: 'middle',
});

const Title = styled('div', { fontWeight: '$sansBold', fontSize: '$small', color: '$fgDefault' });
const Body = styled('div', { fontSize: '$small', color: '$fgDefault', lineHeight: 1.5 });
const Fine = styled('div', { fontSize: '$xsmall', color: '$fgMuted' });

const Dots = styled('div', { display: 'flex', gap: 4, alignItems: 'center' });
const Dot = styled('span', {
  height: 4,
  width: 4,
  borderRadius: 2,
  backgroundColor: '$fgSubtle',
  variants: { active: { true: { width: 14, backgroundColor: '$fgDefault' } } },
});

const Check = styled('span', { color: UPSELL_PINK, marginRight: '$2', fontWeight: '$sansBold' });

function TokensToCode() {
  const { t } = useTranslation(['tokens']);
  return (
    <Picture data-testid="export-to-code-picture-1">
      <Card>
        <div style={{ fontWeight: 500, marginBottom: 6 }}>{t('exportToCode.pictureTokens')}</div>
        {['#EC4B8F', '#7B61FF', '#121214', '#7ED957'].map((color) => (
          <div key={color}>
            <Swatch style={{ backgroundColor: color }} />
            <Line />
          </div>
        ))}
      </Card>
      <Arrow>→</Arrow>
      <Card>
        <div style={{ fontWeight: 500, marginBottom: 6 }}>CSS  TypeScript  SwiftUI  +5</div>
        <Mono as="pre" style={{ margin: 0, fontSize: 11 }}>
          {':root {\n  --color-brand: #e8409d;\n  --space-md: 16px;\n  --radius-card: 12px;\n}'}
        </Mono>
      </Card>
    </Picture>
  );
}

function PipelinePulls() {
  const { t } = useTranslation(['tokens']);
  return (
    <Picture css={{ flexDirection: 'column' }} data-testid="export-to-code-picture-2">
      <Stack direction="row" gap={2} align="center">
        <Chip>Studio</Chip>
        <Arrow>→</Arrow>
        <Chip>{t('exportToCode.picturePipeline')}</Chip>
        <Arrow>→</Arrow>
        <Chip>{t('exportToCode.pictureRepository')}</Chip>
      </Stack>
      <Terminal>
        <div>$ studio pull</div>
        <div>→ tokens.css   tokens.ts   Tokens.swift</div>
      </Terminal>
    </Picture>
  );
}

const TEAM_FEATURES = ['themes', 'projects', 'code', 'mcp'];

function TeamOffer() {
  const { t } = useTranslation(['tokens']);
  return (
    <Picture css={{ justifyContent: 'space-between' }} data-testid="export-to-code-picture-3">
      <div style={{
        color: 'white', fontWeight: 800, fontSize: 22, lineHeight: 1.15, maxWidth: 140, textTransform: 'uppercase',
      }}
      >
        {t('exportToCode.teamHeadline')}
      </div>
      <Card css={{ fontSize: '$small' }}>
        <Stack direction="row" gap={2} align="center" css={{ marginBottom: '$2' }}>
          <strong>Team</strong>
          <span style={{
            backgroundColor: UPSELL_PINK_TINT, color: UPSELL_PINK, borderRadius: 4, padding: '1px 6px', fontSize: 11,
          }}
          >
            {t('exportToCode.teamBadge')}
          </span>
        </Stack>
        {TEAM_FEATURES.map((feature) => (
          <div key={feature} style={{ lineHeight: 1.8 }}>
            <Check>✓</Check>
            {t(`exportToCode.teamFeatures.${feature}`)}
          </div>
        ))}
      </Card>
    </Picture>
  );
}

type Props = { onClose: () => void };

export function ExportToCodeDialog({ onClose }: Props) {
  const { t } = useTranslation(['tokens']);
  const showUpsell = useShowStudioUpsell();
  const [step, setStep] = React.useState(0);
  // Only the offer shows a price. If the catalog can't be loaded the offer goes without one.
  const { catalog } = usePlanCatalog(showUpsell);
  const team = catalog?.team;

  React.useEffect(() => {
    track('Export To Code Steps Opened');
  }, []);

  const steps: { picture: React.ReactNode; title: string; body: string; fine?: string }[] = [
    {
      picture: <TokensToCode />,
      title: t('exportToCode.step1Title'),
      body: t('exportToCode.step1Body'),
    },
    {
      picture: <PipelinePulls />,
      title: t('exportToCode.step2Title'),
      body: t('exportToCode.step2Body'),
    },
    // Customers who already pay get no offer; for them the steps end on "Open Studio".
    ...(showUpsell ? [{
      picture: <TeamOffer />,
      title: t('exportToCode.offerTitle'),
      body: t('exportToCode.offerBody'),
      fine: team && t(`exportToCode.offerPrice.${team.pricedPerEditor ? 'perEditor' : 'perPlan'}`, {
        price: formatPrice(team.price.yearly, team.currency),
      }),
    }] : []),
  ];
  // The plan can load while the dialog is open and take the offer away, so stay within the steps there are.
  const index = Math.min(step, steps.length - 1);
  const isLast = index === steps.length - 1;
  const current = steps[index];

  const next = React.useCallback(() => setStep(index + 1), [index]);
  const previous = React.useCallback(() => setStep(Math.max(0, index - 1)), [index]);
  const openStudio = React.useCallback(() => {
    track('Export To Code Open Studio');
    window.open(STUDIO_URL, '_blank');
  }, []);
  const startOnFree = React.useCallback(() => {
    track('Studio Door Clicked', { campaign: 'export-to-code-free' });
    window.open(studioLink('export-to-code'), '_blank');
  }, []);
  const upgrade = React.useCallback(() => {
    track('Studio Door Clicked', { campaign: 'export-to-code-team' });
    window.open(TEAM_URL, '_blank');
  }, []);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title={t('exportToCode.title')}
      footer={(
        <Stack direction="row" justify="between" align="center" css={{ width: '100%' }}>
          <Dots>
            {steps.map((s, i) => <Dot key={s.title} active={i === index} />)}
          </Dots>
          <Stack direction="row" gap={2}>
            {isLast && showUpsell ? (
              <>
                <Button variant="invisible" onClick={startOnFree} data-testid="export-to-code-start-free">
                  {t('exportToCode.startFree')}
                </Button>
                <Button variant="primary" onClick={upgrade} css={pinkButtonCss} data-testid="export-to-code-upgrade">
                  {t('exportToCode.upgrade')}
                </Button>
              </>
            ) : (
              <>
                {index > 0 && (
                  <Button variant="invisible" onClick={previous}>
                    {t('exportToCode.previous')}
                  </Button>
                )}
                {isLast ? (
                  <Button variant="primary" onClick={openStudio} css={solidButtonCss} data-testid="export-to-code-open-studio">
                    {t('exportToCode.openStudio')}
                  </Button>
                ) : (
                  <Button variant="primary" onClick={next} css={solidButtonCss} data-testid="export-to-code-next">
                    {t('exportToCode.next')}
                  </Button>
                )}
              </>
            )}
          </Stack>
        </Stack>
      )}
    >
      <Stack direction="column" gap={3} data-testid={`export-to-code-step-${index + 1}`}>
        {current.picture}
        <Title>{current.title}</Title>
        <Body>{current.body}</Body>
        {current.fine && <Fine>{current.fine}</Fine>}
      </Stack>
    </Modal>
  );
}
