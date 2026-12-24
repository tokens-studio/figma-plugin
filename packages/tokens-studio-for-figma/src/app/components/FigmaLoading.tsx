import React, { PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Spinner, Stack } from '@tokens-studio/ui';
import TokensStudioIcon from '@/icons/tokensstudio.svg';
import TokensStudioWord from '@/icons/tokensstudio-word.svg';
import { styled } from '@/stitches.config';
import pjs from '../../../package.json';
import { LaunchScreenLayout, LaunchScreenTextButton } from './LaunchScreen/LaunchScreenLayout';

const StyledTokensStudioIcon = styled(TokensStudioIcon, {
  width: '150px',
  height: '125px',
});

const StyledTokensStudioWord = styled(TokensStudioWord, {
  width: '200px',
  height: '25px',
});

type Props = PropsWithChildren<{
  isLoading?: boolean
  label?: string
  onCancel?: () => void
}>;

export default function FigmaLoading({
  isLoading, label, onCancel, children,
}: Props) {
  const { t } = useTranslation(['startScreen']);

  if (!isLoading) {
    return (
      <Box>
        {children}
      </Box>
    );
  }

  return (
    <LaunchScreenLayout data-testid="figmaloading" className="content scroll-container">
      <Stack direction="column" gap={4} align="center" justify="center" css={{ flexGrow: 1 }}>
        <StyledTokensStudioIcon />
        <StyledTokensStudioWord />
      </Stack>
      <Stack direction="column" gap={5} align="center">
        <Box css={{ color: '$loadingScreenFgMuted' }}>
          {t('version')}
          {' '}
          {pjs.version}
        </Box>
        <Stack direction="row" gap={3} justify="center" align="center">
          <Spinner onAccent />
          {label ?? t('loadingWait')}
        </Stack>
        <LaunchScreenTextButton type="button" underline onClick={onCancel}>{t('cancel')}</LaunchScreenTextButton>
      </Stack>
    </LaunchScreenLayout>
  );
}
