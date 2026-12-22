import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { track } from '@/utils/analytics';
import { solidButtonCss } from '../FigmaSync/designStyles';
import { CODE_FORMATS, Mono } from './exportToCodeStyles';
import { useStudioExportUrl } from './useStudioExportUrl';

const Grid = styled('div', {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '$2',
});

const Format = styled('div', {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '$3',
  borderRadius: '$small',
  backgroundColor: '$bgSubtle',
  fontSize: '$small',
  fontWeight: '$sansBold',
  color: '$fgDefault',
});

const Ext = styled(Mono, { color: '$fgMuted', fontWeight: 'normal', fontSize: '$xsmall' });

type Props = {
  onClose: () => void;
  onShowSteps: () => void;
};

// The "Code" tab of the export dialog: what Studio does with the same tokens.
export function ExportCodeTab({ onClose, onShowSteps }: Props) {
  const { t } = useTranslation(['tokens']);
  const studioExportUrl = useStudioExportUrl();

  const handlePrimary = React.useCallback(() => {
    if (studioExportUrl) {
      track('Studio Door Clicked', { campaign: 'export-to-code-project' });
      window.open(studioExportUrl, '_blank');
      return;
    }
    onShowSteps();
  }, [studioExportUrl, onShowSteps]);

  return (
    <Stack direction="column" gap={4} data-testid="export-code-tab">
      <div style={{ fontSize: 12, lineHeight: 1.5 }}>
        {t('exportToCode.tabIntro', {
          defaultValue: 'Studio turns these tokens into code for each platform. You do not need Style Dictionary or a build script.',
        })}
      </div>
      <Grid>
        {CODE_FORMATS.map((format) => (
          <Format key={format.name}>
            <span>{format.name}</span>
            <Ext>{format.ext}</Ext>
          </Format>
        ))}
      </Grid>
      <Stack direction="row" justify="end" gap={2}>
        <Button variant="invisible" onClick={onClose}>
          {t('exportToCode.cancel', { defaultValue: 'Cancel' })}
        </Button>
        <Button variant="primary" onClick={handlePrimary} css={solidButtonCss} data-testid="export-code-primary">
          {studioExportUrl
            ? t('exportToCode.openInStudio', { defaultValue: 'Open exports in Studio' })
            : t('exportToCode.seeHow', { defaultValue: 'See how it works' })}
        </Button>
      </Stack>
    </Stack>
  );
}
