import React from 'react';
import { useDispatch, useStore } from 'react-redux';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { buildExportRecord, ExportSource } from '@/utils/exportRecord';
import type { Dispatch, RootState } from '@/app/store';
import { track } from '@/utils/analytics';

/**
 * Wraps a write to Figma: a snapshot before it, a receipt after it, and the export record for the status.
 */
export function useFigmaWriteReceipt() {
  const store = useStore<RootState>();
  const dispatch = useDispatch<Dispatch>();

  const runExport = React.useCallback(async (exportSource: ExportSource, write: () => Promise<void>) => {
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

    const state = store.getState();
    const record = buildExportRecord(state.tokenState.tokens, state.tokenState.themes, state.settings, exportSource);
    await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SET_EXPORT_RECORD, record });
    writeStore.setRecord({ ...record, exportedBy: state.userState.userName || null });

    if (!snapshotId) return;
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
  }, [store]);

  const undoLastWrite = React.useCallback(async () => {
    const writeStore = useFigmaWriteStore.getState();
    const { lastWrite } = writeStore;
    if (!lastWrite) return null;
    const { result } = await AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.UNDO_FIGMA_WRITE,
      snapshotId: lastWrite.receipt.snapshotId,
      previousRecord: lastWrite.previousRecord,
    });
    track('Figma Write Undo', { ok: Boolean(result), failed: result?.failed.length ?? 0 });
    if (result) {
      dispatch.tokenState.restoreThemeFigmaReferences(lastWrite.previousThemes);
      dispatch.tokenState.updateDocument({ updateRemote: true, shouldUpdateNodes: false });
      writeStore.setRecord(lastWrite.previousRecord);
      writeStore.setLastWrite(null);
    }
    return result;
  }, [dispatch]);

  return { runExport, undoLastWrite };
}
