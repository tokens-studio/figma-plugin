import React from 'react';
import { useStore } from 'react-redux';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { buildExportRecord, ExportSource } from '@/utils/exportRecord';
import type { RootState } from '@/app/store';
import { track } from '@/utils/analytics';

/**
 * Runs an export to Figma: a snapshot of the file before it, a record of what it wrote for the status in the footer,
 * and a receipt after it. Only the export itself can fail: if anything around it goes wrong, the status is out of
 * date or there is no receipt, but the export still succeeds.
 */
export function useRunExport() {
  const store = useStore<RootState>();

  return React.useCallback(async (exportSource: ExportSource, write: () => Promise<void>) => {
    const writeStore = useFigmaWriteStore.getState();
    const previousRecord = writeStore.record;
    const previousThemes = store.getState().tokenState.themes;
    let snapshotId: string | null = null;
    try {
      ({ snapshotId } = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT }));
    } catch (e) {
      console.error('Could not take a snapshot before the export', e);
    }

    await write();

    try {
      const state = store.getState();
      const record = buildExportRecord(state.tokenState.tokens, state.tokenState.themes, state.settings, exportSource);
      writeStore.setRecord(record);
      await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SET_EXPORT_RECORD, record });
    } catch (e) {
      console.error('Could not record the export', e);
    }

    if (!snapshotId) return;
    try {
      const { receipt } = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT, snapshotId });
      if (!receipt) return;
      track('Figma Write Receipt', {
        created: receipt.created.length,
        updated: receipt.updated.length,
        removed: receipt.removed.length,
        canUndo: receipt.canUndo,
      });
      writeStore.setLastWrite({ receipt, previousRecord, previousThemes });
      writeStore.setReceiptOpen(true);
    } catch (e) {
      console.error('Could not read what the export changed', e);
    }
  }, [store]);
}
