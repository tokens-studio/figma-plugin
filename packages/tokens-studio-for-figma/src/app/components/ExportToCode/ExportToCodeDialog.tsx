import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { track } from '@/utils/analytics';
import { studioLink } from '../StudioDoor';
import { TEAM_PRICE_PER_EDITOR_EUR } from '../FigmaSync/PeopleInFileBanner';
import { solidButtonCss } from '../FigmaSync/designStyles';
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
  return (
    <Picture data-testid="export-to-code-picture-1">
      <Card>
        <div style={{ fontWeight: 500, marginBottom: 6 }}>Tokens</div>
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
  return (
    <Picture css={{ flexDirection: 'column' }} data-testid="export-to-code-picture-2">
      <Stack direction="row" gap={2} align="center">
        <Chip>Studio</Chip>
        <Arrow>→</Arrow>
        <Chip>Pipeline</Chip>
        <Arrow>→</Arrow>
        <Chip>Repository</Chip>
      </Stack>
      <Terminal>
        <div>$ studio pull</div>
        <div>→ tokens.css   tokens.ts   Tokens.swift</div>
      </Terminal>
    </Picture>
  );
}

function TeamOffer() {
  return (
    <Picture css={{ justifyContent: 'space-between' }} data-testid="export-to-code-picture-3">
      <div style={{
        color: 'white', fontWeight: 800, fontSize: 22, lineHeight: 1.15,
      }}
      >
        GET MORE
        <br />
        WITH TEAM
      </div>
      <Card css={{ fontSize: '$small' }}>
        <Stack direction="row" gap={2} align="center" css={{ marginBottom: '$2' }}>
          <strong>Team</strong>
          <span style={{
            backgroundColor: UPSELL_PINK_TINT, color: UPSELL_PINK, borderRadius: 4, padding: '1px 6px', fontSize: 11,
          }}
          >
            Pro in the plugin
          </span>
        </Stack>
        {['Unlimited themes', '5 projects, 5 branches', 'Export to code', 'AI agents through MCP'].map((item) => (
          <div key={item} style={{ lineHeight: 1.8 }}>
            <Check>✓</Check>
            {item}
          </div>
        ))}
      </Card>
    </Picture>
  );
}

type Props = { onClose: () => void };

export function ExportToCodeDialog({ onClose }: Props) {
  const { t } = useTranslation(['tokens']);
  const [step, setStep] = React.useState(0);

  React.useEffect(() => {
    track('Export To Code Steps Opened');
  }, []);

  const steps = [
    {
      picture: <TokensToCode />,
      title: t('exportToCode.step1Title', { defaultValue: 'From tokens to code, without a build script' }),
      body: t('exportToCode.step1Body', {
        defaultValue: 'Studio exports your tokens as CSS, TypeScript, SwiftUI, Jetpack Compose, Android XML, Flutter and React Native. You do not need Style Dictionary or a transform script.',
      }),
    },
    {
      picture: <PipelinePulls />,
      title: t('exportToCode.step2Title', { defaultValue: 'Your pipeline pulls the result' }),
      body: t('exportToCode.step2Body', {
        defaultValue: 'Save an export configuration once. The Studio CLI pulls the files in your pipeline on every release, so code and Figma use the same values.',
      }),
    },
    {
      picture: <TeamOffer />,
      title: t('exportToCode.offerTitle', { defaultValue: 'Start on Free. Team removes the limits.' }),
      body: t('exportToCode.offerBody', {
        defaultValue: 'Free has 1 project and 1 saved export configuration. Team has unlimited export configurations, 5 projects and the Pro features of this plugin.',
      }),
      fine: t('exportToCode.offerPrice', {
        price: TEAM_PRICE_PER_EDITOR_EUR,
        defaultValue: `€${TEAM_PRICE_PER_EDITOR_EUR} per editor a month, billed yearly. No plan fee.`,
      }),
    },
  ];
  const isLast = step === steps.length - 1;
  const current = steps[step];

  const next = React.useCallback(() => setStep((s) => s + 1), []);
  const previous = React.useCallback(() => setStep((s) => Math.max(0, s - 1)), []);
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
      title={t('exportToCode.title', { defaultValue: 'Export to code' })}
      footer={(
        <Stack direction="row" justify="between" align="center" css={{ width: '100%' }}>
          <Dots>
            {steps.map((s, i) => <Dot key={s.title} active={i === step} />)}
          </Dots>
          <Stack direction="row" gap={2}>
            {isLast ? (
              <>
                <Button variant="invisible" onClick={startOnFree} data-testid="export-to-code-start-free">
                  {t('exportToCode.startFree', { defaultValue: 'Start on Free' })}
                </Button>
                <Button variant="primary" onClick={upgrade} css={pinkButtonCss} data-testid="export-to-code-upgrade">
                  {t('exportToCode.upgrade', { defaultValue: 'Upgrade to Team' })}
                </Button>
              </>
            ) : (
              <>
                {step > 0 && (
                  <Button variant="invisible" onClick={previous}>
                    {t('exportToCode.previous', { defaultValue: 'Previous' })}
                  </Button>
                )}
                <Button variant="primary" onClick={next} css={solidButtonCss} data-testid="export-to-code-next">
                  {t('exportToCode.next', { defaultValue: 'Next' })}
                </Button>
              </>
            )}
          </Stack>
        </Stack>
      )}
    >
      <Stack direction="column" gap={3} data-testid={`export-to-code-step-${step + 1}`}>
        {current.picture}
        <Title>{current.title}</Title>
        <Body>{current.body}</Body>
        {current.fine && <Fine>{current.fine}</Fine>}
      </Stack>
    </Modal>
  );
}
