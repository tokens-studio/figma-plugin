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
import { useFileScanStore } from '@/app/store/useFileScanStore';
import ImportVariablesDialog from '../ImportVariablesDialog';
import { StudioDoor } from '../StudioDoor';
import { solidButtonCss } from '../upsellStyles';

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

const styleCount = (scan: FileScan) => scan.paintStyles + scan.textStyles + scan.effectStyles;

// Something worth turning into tokens: variables, styles, or loose colours on the current page.
export function hasSystem(scan: FileScan) {
  return scan.variables + styleCount(scan) > 0 || (scan.colors?.distinctUnlinkedColors ?? 0) > 0;
}

/**
 * Says what the plugin found in the file and offers one next step. It only reads the file, starts after the start
 * screen has painted, and never blocks it: the usual start buttons work while it runs.
 */
export function FileFirstScan() {
  const { t } = useTranslation(['startScreen']);
  const dispatch = useDispatch<Dispatch>();
  const themes = useSelector(themesListSelector);
  const proUser = useIsProUser();
  const { pullStyles } = useTokens();
  const {
    isDialogOpen, collections, openDialog, closeDialog, importVariables,
  } = useImportVariables();
  const scan = useFileScanStore((s) => s.scan);
  const tracked = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    let scanId: string | null = null;
    const start = () => {
      AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SCAN_FILE_START })
        .then((result) => {
          scanId = result.scanId;
          if (cancelled) {
            AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SCAN_FILE_CANCEL, scanId }).catch(() => {});
            return;
          }
          useFileScanStore.getState().setScan(result.scanId, result.scan);
        })
        .catch((e) => console.error('Could not scan the file', e));
    };
    // After the first paint, so the start screen shows at once.
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => { timeout = setTimeout(start, 0); });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (timeout) clearTimeout(timeout);
      if (scanId) AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SCAN_FILE_CANCEL, scanId }).catch(() => {});
      useFileScanStore.getState().setScan(null, null);
    };
  }, []);

  React.useEffect(() => {
    if (!scan || tracked.current || (scan.colors && !scan.colors.done)) return;
    tracked.current = true;
    track('File First Scan', {
      variables: scan.variables,
      styles: styleCount(scan),
      unlinkedColors: scan.colors?.distinctUnlinkedColors ?? null,
      scannedNodes: scan.colors?.scannedNodes ?? null,
      truncated: scan.colors?.truncated ?? null,
      durationMs: scan.colors?.durationMs ?? null,
    });
  }, [scan]);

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
    track('Turn File Into Tokens', { variables: scan.variables, unlinkedColors: scan.colors?.distinctUnlinkedColors ?? 0 });
    if (scan.variables > 0) {
      await openDialog();
      return;
    }
    openTokens();
    dispatch.tokenState.setEmptyTokens();
    if (styleCount(scan) > 0) {
      pullStyles();
      return;
    }
    // Only loose colours on layers: they become colour tokens, named in order of use.
    dispatch.tokenState.createMultipleTokens((scan.colors?.topColors ?? []).map((color, index) => ({
      parent: FOUND_COLORS_SET,
      type: TokenTypes.COLOR,
      name: `color.found-${index + 1}`,
      value: color.hex,
      description: t('fileFirst.foundDescription', { count: color.count, page: scan.pageName }),
    })));
    dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
  }, [scan, openDialog, openTokens, dispatch, pullStyles, t]);

  if (!scan || !hasSystem(scan)) return null;
  const styles = styleCount(scan);
  const styleParts = [
    scan.paintStyles > 0 && t('fileFirst.colorStyles', { count: scan.paintStyles }),
    scan.textStyles > 0 && t('fileFirst.textStyles', { count: scan.textStyles }),
    scan.effectStyles > 0 && t('fileFirst.effectStyles', { count: scan.effectStyles }),
  ].filter(Boolean).join(', ');
  const { colors } = scan;
  let colorsNote = '';
  if (colors && !colors.done) colorsNote = ` (${t('fileFirst.colorsLooking')})`;
  else if (colors?.truncated) colorsNote = ` (${t('fileFirst.colorsTruncated')})`;

  return (
    <Stack direction="column" gap={4} css={{ width: '100%' }} data-testid="file-first-scan">
      <Eyebrow>{t('fileFirst.eyebrow')}</Eyebrow>
      <Heading size="medium">{t('fileFirst.heading')}</Heading>
      <Muted>{t('fileFirst.readOnly')}</Muted>
      <div style={{ width: '100%' }}>
        {scan.variables > 0 && (
          <Line>
            <strong>{t('fileFirst.variables', { count: scan.variables })}</strong>
            <Muted>{`${t('fileFirst.collections', { count: scan.collections })}, ${t('fileFirst.modes', { count: scan.modes })}`}</Muted>
          </Line>
        )}
        {styles > 0 && (
          <Line>
            <strong>{t('fileFirst.styles', { count: styles })}</strong>
            <Muted>{styleParts}</Muted>
          </Line>
        )}
        {colors && colors.distinctUnlinkedColors > 0 && (
          <Line data-testid="file-first-scan-colors">
            <strong>{t('fileFirst.colors', { count: colors.distinctUnlinkedColors })}</strong>
            <Muted>{`${t('fileFirst.colorsDetail', { page: scan.pageName })}${colorsNote}`}</Muted>
          </Line>
        )}
      </div>
      {colors && colors.topColors.length > 0 && (
        <Swatches>
          {colors.topColors.map((c) => <Swatch key={c.hex} title={`${c.hex} · ${c.count}`} style={{ background: c.hex }} />)}
        </Swatches>
      )}
      <Button variant="primary" onClick={turnIntoTokens} data-testid="button-turn-into-tokens" css={{ ...solidButtonCss, width: '100%', justifyContent: 'center' }}>
        {t('fileFirst.turnIntoTokens')}
      </Button>
      <StudioDoor campaign="file-first" title={t('fileFirst.door')} action={t('fileFirst.doorAction')} />
      <ImportVariablesDialog isOpen={isDialogOpen} onClose={closeDialog} onConfirm={handleConfirmImport} collections={collections} />
    </Stack>
  );
}
