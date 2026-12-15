import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import type { FileScan } from '@/types/FileScan';
import { Dispatch } from '@/app/store';
import { Tabs } from '@/constants/Tabs';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { themesListSelector } from '@/selectors';
import { track } from '@/utils/analytics';
import { nameFoundColors } from '@/utils/studioPromo/foundColors';
import { useImportVariables } from '@/app/hooks/useImportVariables';
import { useIsProUser } from '@/app/hooks/useIsProUser';
import useTokens from '@/app/store/useTokens';
import ImportVariablesDialog from '../ImportVariablesDialog';
import { Fine, Intro, Panel } from '../StudioPromo/kit';

const Line = styled('div', {
  display: 'grid',
  gridTemplateColumns: '112px minmax(0, 1fr)',
  gap: '$3',
  padding: '$3 $4',
  fontSize: '$small',
  '& + &': { borderTop: '1px solid $borderSubtle' },
});

const Strip = styled('div', {
  display: 'flex', width: '100%', height: 40, borderRadius: '$medium', overflow: 'hidden',
});

export const FOUND_COLORS_SET = 'found-in-file';

const countStyles = (scan: FileScan) => scan.paintStyles + scan.textStyles + scan.effectStyles;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function hasSystem(scan: FileScan) {
  return scan.variables + countStyles(scan) + scan.distinctUnlinkedColors > 0;
}

type Props = { onStartEmpty: () => void; onScanned: (found: boolean) => void };

// The first screen starts from what the file already has. It only reads, until the user picks the next step.
export function FileFirstScan({ onStartEmpty, onScanned }: Props) {
  const dispatch = useDispatch<Dispatch>();
  const themes = useSelector(themesListSelector);
  const proUser = useIsProUser();
  const { pullStyles } = useTokens();
  const {
    isDialogOpen, collections, openDialog, closeDialog, importVariables,
  } = useImportVariables();
  const [scan, setScan] = React.useState<FileScan | null>(null);
  const colors = React.useMemo(() => nameFoundColors(scan?.topColors ?? []), [scan]);

  React.useEffect(() => {
    let mounted = true;
    const run = async () => {
      try {
        const result = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SCAN_FILE });
        if (!mounted || !result?.scan) return;
        setScan(result.scan);
        onScanned(hasSystem(result.scan));
        track('File First Scan', {
          variables: result.scan.variables,
          styles: countStyles(result.scan),
          unlinkedColors: result.scan.distinctUnlinkedColors,
          truncated: result.scan.truncated,
          durationMs: result.scan.durationMs,
        });
      } catch (e) {
        // The normal start screen stays.
        console.error('Could not read the file', e);
      }
    };
    run();
    return () => {
      mounted = false;
    };
  }, [onScanned]);

  const openTokens = React.useCallback(() => {
    dispatch.uiState.setLastError(null);
    dispatch.uiState.setActiveTab(Tabs.TOKENS);
  }, [dispatch]);

  const handleConfirmImport = React.useCallback(async (selectedCollections, options) => {
    await importVariables(selectedCollections, options, themes, proUser);
    openTokens();
  }, [importVariables, themes, proUser, openTokens]);

  const handleTurnIntoTokens = React.useCallback(async () => {
    if (!scan) return;
    track('Turn File Into Tokens', { variables: scan.variables, styles: countStyles(scan), colors: colors.length });
    if (scan.variables > 0) {
      await openDialog();
      return;
    }
    openTokens();
    dispatch.tokenState.setEmptyTokens();
    if (countStyles(scan) > 0) {
      pullStyles();
      return;
    }
    dispatch.tokenState.createMultipleTokens(colors.map((color) => ({
      parent: FOUND_COLORS_SET,
      type: TokenTypes.COLOR,
      name: color.name,
      value: color.hex,
      description: `Found on ${plural(color.count, 'layer')}${color.merged.length ? `. Stands in for ${color.merged.join(', ')}, which look the same` : ''}.`,
    })));
    // Open on the new tokens, not on an empty set.
    dispatch.tokenState.setActiveTokenSet(FOUND_COLORS_SET);
    dispatch.tokenState.setUsedTokenSet({ [FOUND_COLORS_SET]: TokenSetStatus.ENABLED });
    dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
  }, [colors, dispatch, openDialog, openTokens, pullStyles, scan]);

  if (!scan || !hasSystem(scan)) return null;
  const lookAlikes = colors.reduce((sum, color) => sum + color.merged.length, 0);
  const styleKinds = [
    scan.paintStyles > 0 && `${scan.paintStyles} colour`,
    scan.textStyles > 0 && `${scan.textStyles} text`,
    scan.effectStyles > 0 && `${scan.effectStyles} effect`,
  ].filter(Boolean).join(', ');

  return (
    <Stack direction="column" gap={4} css={{ width: '100%' }} data-testid="file-first-scan">
      <Heading size="large">This file already has the start of a system</Heading>
      {colors.length > 1 && (
        <Strip aria-hidden>
          {colors.map((color) => <div key={color.name} style={{ flexGrow: Math.sqrt(color.count), backgroundColor: color.hex }} />)}
        </Strip>
      )}
      <Panel>
        {scan.variables > 0 && (
          <Line>
            <strong>{plural(scan.variables, 'variable')}</strong>
            <span>{`in ${plural(scan.collections, 'collection')} with ${plural(scan.modes, 'mode')}`}</span>
          </Line>
        )}
        {countStyles(scan) > 0 && (
          <Line>
            <strong>{plural(countStyles(scan), 'style')}</strong>
            <span>{styleKinds}</span>
          </Line>
        )}
        {scan.distinctUnlinkedColors > 0 && (
          <Line>
            <strong>{plural(scan.distinctUnlinkedColors, 'loose colour')}</strong>
            <span>
              {`on ${scan.truncated ? 'the first part of ' : ''}this page, not linked to anything`}
              {lookAlikes > 0 && `. ${lookAlikes} of them ${lookAlikes === 1 ? 'looks' : 'look'} the same as another.`}
            </span>
          </Line>
        )}
      </Panel>
      {scan.variables + countStyles(scan) === 0 && <Intro>{`We’ll make ${plural(colors.length, 'colour token')} from the ones you use most, named by hue.`}</Intro>}
      <Stack direction="row" gap={3}>
        <Button variant="primary" onClick={handleTurnIntoTokens} data-testid="button-turn-into-tokens">Turn this into tokens</Button>
        <Button variant="secondary" onClick={onStartEmpty} data-testid="button-start-empty">Start empty</Button>
      </Stack>
      <Fine>We only read the file. Nothing in it has changed.</Fine>
      <ImportVariablesDialog isOpen={isDialogOpen} onClose={closeDialog} onConfirm={handleConfirmImport} collections={collections} />
    </Stack>
  );
}
