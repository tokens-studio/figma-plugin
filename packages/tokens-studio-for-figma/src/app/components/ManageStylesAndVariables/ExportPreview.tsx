import React from 'react';
import { useStore } from 'react-redux';
import { Button } from '@tokens-studio/ui';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import type { RootState } from '@/app/store';
import { AsyncMessageTypes, ExportSummary } from '@/types/AsyncMessages';
import type { ExportTokenSet } from '@/types/ExportTokenSet';
import useConfirm from '@/app/hooks/useConfirm';
import { notifyToUI } from '@/plugin/notifiers';

function describe(kind: string, report: ExportSummary) {
  const {
    create, rename, matched, skipped, conflicts, remove,
  } = report;
  const warning = conflicts.length ? ` Shared destinations include ${conflicts.slice(0, 3).join(', ')}.` : '';
  return `${kind} · ${create} new, ${rename} to rename, ${matched} existing, ${skipped} skipped, ${remove} eligible for cleanup.${warning}`;
}

export default function ExportPreview({ sets, themes, disabled }: { sets?: ExportTokenSet[]; themes: string[]; disabled: boolean }) {
  const store = useStore<RootState>();
  const { confirm } = useConfirm();
  const [busy, setBusy] = React.useState(false);
  const request = React.useRef<AbortController>();
  React.useEffect(() => () => request.current?.abort(), [sets, themes]);
  const preview = React.useCallback(async () => {
    const { tokenState, settings } = store.getState();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const result = await AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.PREVIEW_EXPORT,
        settings,
        tokens: tokenState.tokens,
        themes: tokenState.themes,
        activeTheme: tokenState.activeTheme,
        selectedSets: sets,
        selectedThemes: themes,
        serverValues: tokenState.serverResolvedTokens,
      }, { timeoutMs: 60000, signal: controller.signal });
      if (!controller.signal.aborted) {
        await confirm({
          text: 'Export preview',
          description: [describe('Styles', result.styles), describe('Variables', result.variables),
            'Based on local tokens. Export checks values, aliases and cleanup separately.'].join(' '),
          confirmAction: 'Close',
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) notifyToUI('Could not preview the export. No changes were made.', { error: true });
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }, [store, themes, sets, confirm]);
  return <Button variant="secondary" disabled={disabled || busy} onClick={preview}>{busy ? 'Checking…' : 'Preview'}</Button>;
}
