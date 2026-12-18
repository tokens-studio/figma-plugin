import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import type { FileScan } from '@/types/FileScan';
import { Dispatch } from '@/app/store';
import { Tabs } from '@/constants/Tabs';
import { TokenTypes } from '@/constants/TokenTypes';
import { themesListSelector } from '@/selectors';
import { track } from '@/utils/analytics';
import { useImportVariables } from '@/app/hooks/useImportVariables';
import { useIsProUser } from '@/app/hooks/useIsProUser';
import useTokens from '@/app/store/useTokens';
import ImportVariablesDialog from '../ImportVariablesDialog';
import { StudioDoor } from '../StudioDoor';
import { fullWidthCss, solidButtonCss } from './designStyles';

const Eyebrow = styled('div', {
  fontSize: '$xsmall',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: '$fgMuted',
});

const Line = styled('div', {
  display: 'flex',
  gap: '$3',
  alignItems: 'baseline',
  padding: '$2 0',
  borderBottom: '1px solid $borderMuted',
  fontSize: '$small',
  width: '100%',
});

const Muted = styled('span', { color: '$fgMuted' });

const Swatches = styled('div', {
  display: 'flex',
  gap: '6px',
  width: '100%',
});

const Swatch = styled('div', {
  flex: 1,
  height: '24px',
  borderRadius: '4px',
});

export const FOUND_COLORS_SET = 'found-in-file';

export function hasSystem(scan: FileScan) {
  return scan.variables + scan.paintStyles + scan.textStyles + scan.effectStyles + scan.distinctUnlinkedColors > 0;
}

/**
 * The first screen says what the plugin found in the file and offers one next step.
 * It only reads the file. Nothing changes until the user picks the next step.
 */
export function FileFirstScan({ onStartEmpty, onScanned }: { onStartEmpty: () => void; onScanned?: (found: boolean) => void }) {
  const { t } = useTranslation(['startScreen']);
  const dispatch = useDispatch<Dispatch>();
  const themes = useSelector(themesListSelector);
  const proUser = useIsProUser();
  const { pullStyles } = useTokens();
  const {
    isDialogOpen, collections, openDialog, closeDialog, importVariables,
  } = useImportVariables();
  const [scan, setScan] = React.useState<FileScan | null>(null);

  React.useEffect(() => {
    AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SCAN_FILE })
      .then(({ scan: result }) => {
        setScan(result);
        onScanned?.(hasSystem(result));
        track('File First Scan', {
          variables: result.variables,
          styles: result.paintStyles + result.textStyles + result.effectStyles,
          unlinkedColors: result.distinctUnlinkedColors,
          scannedNodes: result.scannedNodes,
          truncated: result.truncated,
          durationMs: result.durationMs,
        });
      })
      .catch(() => setScan(null));
    // Scan once, when the start screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openTokens = React.useCallback(() => {
    dispatch.uiState.setLastError(null);
    dispatch.uiState.setActiveTab(Tabs.TOKENS);
  }, [dispatch]);

  const handleConfirmImport = React.useCallback(async (selectedCollections, options) => {
    await importVariables(selectedCollections, options, themes, proUser);
    openTokens();
  }, [importVariables, themes, proUser, openTokens]);

  const turnIntoTokens = React.useCallback(async () => {
    if (!scan) return;
    track('Turn File Into Tokens', { variables: scan.variables, unlinkedColors: scan.distinctUnlinkedColors });
    if (scan.variables > 0) {
      await openDialog();
      return;
    }
    openTokens();
    dispatch.tokenState.setEmptyTokens();
    if (scan.paintStyles + scan.textStyles + scan.effectStyles > 0) {
      pullStyles();
      return;
    }
    // Only loose colours on layers: they become colour tokens, named in order of use.
    dispatch.tokenState.createMultipleTokens(scan.topColors.map((color, index) => ({
      parent: FOUND_COLORS_SET,
      type: TokenTypes.COLOR,
      name: `color.found-${index + 1}`,
      value: color.hex,
      description: `Used on ${color.count} layers of ${scan.pageName}`,
    })));
    dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
  }, [scan, openDialog, openTokens, dispatch, pullStyles]);

  if (!scan || !hasSystem(scan)) return null;
  const styles = scan.paintStyles + scan.textStyles + scan.effectStyles;
  const styleParts = [
    scan.paintStyles && `${scan.paintStyles} color`,
    scan.textStyles && `${scan.textStyles} text`,
    scan.effectStyles && `${scan.effectStyles} effect`,
  ].filter(Boolean).join(', ');

  return (
    <Stack direction="column" gap={4} css={{ width: '100%' }} data-testid="file-first-scan">
      <Eyebrow>{t('fileFirst.eyebrow', { defaultValue: 'This file' })}</Eyebrow>
      <Heading size="medium">{t('fileFirst.heading', { defaultValue: 'There is a system in here already.' })}</Heading>
      <Muted>{t('fileFirst.readOnly', { defaultValue: 'We read the file. Nothing is changed.' })}</Muted>
      <div style={{ width: '100%' }}>
        {scan.variables > 0 && (
          <Line>
            <strong>{`${scan.variables} variables`}</strong>
            <Muted>{`in ${scan.collections} ${scan.collections === 1 ? 'collection' : 'collections'}, ${scan.modes} modes`}</Muted>
          </Line>
        )}
        {styles > 0 && (
          <Line>
            <strong>{`${styles} styles`}</strong>
            <Muted>{styleParts}</Muted>
          </Line>
        )}
        {scan.distinctUnlinkedColors > 0 && (
          <Line>
            <strong>{`${scan.distinctUnlinkedColors} colors`}</strong>
            <Muted>{`on layers of ${scan.pageName}, not linked to a variable${scan.truncated ? ' (first part of the page)' : ''}`}</Muted>
          </Line>
        )}
      </div>
      {scan.topColors.length > 0 && (
        <Swatches>
          {scan.topColors.map((c) => <Swatch key={c.hex} title={`${c.hex} · ${c.count}`} style={{ background: c.hex }} />)}
        </Swatches>
      )}
      <Stack direction="column" gap={2} css={{ width: '100%' }}>
        <Button variant="primary" onClick={turnIntoTokens} data-testid="button-turn-into-tokens" css={{ ...solidButtonCss, ...fullWidthCss }}>
          {t('fileFirst.turnIntoTokens', { defaultValue: 'Turn this into tokens' })}
        </Button>
        <Button variant="invisible" onClick={onStartEmpty} css={fullWidthCss}>
          {t('fileFirst.startEmpty', { defaultValue: 'Start with an empty set' })}
        </Button>
      </Stack>
      <StudioDoor
        campaign="file-first"
        title={t('fileFirst.door', { defaultValue: 'This system lives only in this file.' })}
        action={t('fileFirst.doorAction', { defaultValue: 'Keep it in Studio' })}
      />
      <ImportVariablesDialog isOpen={isDialogOpen} onClose={closeDialog} onConfirm={handleConfirmImport} collections={collections} />
    </Stack>
  );
}
