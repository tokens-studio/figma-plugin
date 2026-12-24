import React from 'react';
import { useTranslation } from 'react-i18next';
import { Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { LaunchScreenLayout } from './LaunchScreenLayout';

// Served by Studio (frontends/nuxt-vue/public/figma-plugin/ in studio-on-rails) instead of bundled, so the
// 3 MB video doesn't bloat the plugin. The file name is versioned: ship a changed animation as a new
// file rather than replacing this one. If it can't load (e.g. offline), the dark background shows on its own.
const LAUNCH_ANIMATION_URL = `https://${TOKENS_STUDIO_APP_URL}/figma-plugin/launch-screen-v1.webm`;

const SLACK_URL = 'https://tokens.studio/slack';
const DOCS_URL = 'https://docs.tokens.studio/?ref=launchscreen';
const REPORT_ISSUE_URL = 'https://github.com/tokens-studio/figma-plugin/issues';

// Fills the screen behind the buttons. 'contain' keeps the whole animation visible at any
// plugin size. The video's background is slightly darker than the layout's, and its exact color depends
// on the decoder, so 'lighten' lets the layout color win there and hides the edges of the video.
const LaunchAnimation = styled('video', {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'contain',
  objectPosition: 'top center',
  mixBlendMode: 'lighten',
  pointerEvents: 'none',
});

const PillButton = styled('button', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '32px',
  paddingInline: '24px',
  borderRadius: '100px',
  whiteSpace: 'nowrap',
  fontSize: 'inherit',
  fontWeight: 'inherit',
  letterSpacing: 'inherit',
  '&:focus-visible': {
    outline: '2px solid $focus',
    outlineOffset: '2px',
  },
  '&:disabled': {
    opacity: 0.5,
    cursor: 'default',
  },
  variants: {
    variant: {
      primary: {
        background: '$loadingScreenFg',
        color: '$loadingScreenBg',
        '&:hover': {
          opacity: 0.9,
        },
      },
      secondary: {
        border: '1.5px solid $loadingScreenBorder',
        color: '$loadingScreenFg',
        '&:hover': {
          borderColor: '$loadingScreenFgMuted',
        },
      },
      invisible: {
        color: '$loadingScreenFgSubtle',
        '&:hover': {
          color: '$loadingScreenFg',
        },
      },
    },
  },
});

const ErrorMessage = styled('p', {
  maxWidth: '280px',
  color: '$dangerFg',
});

const FooterLink = styled('a', {
  color: '$loadingScreenFgMuted',
  textDecoration: 'none',
  '&:hover, &:focus-visible': {
    color: '$loadingScreenFg',
  },
});

const FooterSeparator = styled('span', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '12px',
  height: '12px',
  '&::after': {
    content: '""',
    width: '2px',
    height: '2px',
    borderRadius: '100px',
    background: '$loadingScreenSeparator',
  },
});

type Props = {
  onCreateAccount?: () => void
  onLogIn?: () => void
  onContinueWithoutAccount?: () => void
  isLoggingIn?: boolean
  error?: string | null
};

export default function LaunchScreen({
  onCreateAccount, onLogIn, onContinueWithoutAccount, isLoggingIn, error,
}: Props) {
  const { t } = useTranslation(['startScreen']);

  return (
    <LaunchScreenLayout data-testid="launch-screen">
      <LaunchAnimation src={LAUNCH_ANIMATION_URL} autoPlay loop muted playsInline aria-hidden data-testid="launch-screen-animation" />
      <Stack direction="column" gap={6} align="center" css={{ position: 'relative' }}>
        <Stack direction="column" align="center" css={{ width: '180px', gap: '10px' }}>
          <PillButton type="button" variant="primary" onClick={onCreateAccount} data-testid="launch-screen-create-account">
            {t('createAccount')}
          </PillButton>
          <PillButton type="button" variant="secondary" onClick={onLogIn} disabled={isLoggingIn} data-testid="launch-screen-log-in">
            {t('logIn')}
          </PillButton>
          <PillButton type="button" variant="invisible" onClick={onContinueWithoutAccount} data-testid="launch-screen-continue">
            {t('continueWithoutAccount')}
          </PillButton>
        </Stack>
        {error && <ErrorMessage role="alert">{error}</ErrorMessage>}
        <Stack direction="row" gap={1} align="center" justify="center">
          <FooterLink href={SLACK_URL} target="_blank" rel="noreferrer">{t('joinSlackShort')}</FooterLink>
          <FooterSeparator aria-hidden />
          <FooterLink href={DOCS_URL} target="_blank" rel="noreferrer">{t('docs')}</FooterLink>
          <FooterSeparator aria-hidden />
          <FooterLink href={REPORT_ISSUE_URL} target="_blank" rel="noreferrer">{t('reportIssue')}</FooterLink>
        </Stack>
      </Stack>
    </LaunchScreenLayout>
  );
}
