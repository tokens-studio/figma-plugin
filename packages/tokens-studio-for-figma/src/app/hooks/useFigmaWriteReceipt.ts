import React from 'react';
import { useDispatch, useStore } from 'react-redux';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { buildExportRecord, ExportSource } from '@/utils/exportRecord';
import type { Dispatch, RootState } from '@/app/store';
import { track } from '@/utils/analytics';
import { diffFingerprints } from '@/utils/tokenFingerprint';

/**
 * Wraps a write to Figma: a snapshot before it, a receipt after it, and the export record for the status.
 * Only the write itself can fail the export. Trouble with the receipt is logged and leaves the export done.
 */
export function useFigmaWriteReceipt() {
  const store = useStore<RootState>();
  const dispatch = useDispatch<Dispatch>();

  const runExport = React.useCallback(async (exportSource: ExportSource, write: () => Promise<void>): Promise<boolean> => {
    const writeStore = useFigmaWriteStore.getState();
    const previousRecord = writeStore.record;
    const previousThemes = store.getState().tokenState.themes;
    let snapshotId: string | null = null;
    try {
      const result = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT });
      snapshotId = result?.snapshotId ?? null;
    } catch (e) {
      console.error('Could not take a snapshot before the export', e);
    }

    await write();

    try {
      const state = store.getState();
      const record = buildExportRecord(state.tokenState.tokens, state.tokenState.themes, state.settings, exportSource);
      await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SET_EXPORT_RECORD, record });
      writeStore.setRecord({ ...record, exportedBy: state.userState.userName || null });

      if (!snapshotId) return false;
      const result = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT, snapshotId });
      const receipt = result?.receipt;
      if (!receipt) return false;
      track('Figma Write Receipt', {
        created: receipt.created.length,
        updated: receipt.updated.length,
        removed: receipt.removed.length,
        canUndo: receipt.canUndo,
      });
      const changedTokens = diffFingerprints(previousRecord?.tokens ?? {}, record.tokens)
        .filter((change) => change.kind !== 'removed')
        .map((change) => change.key);
      writeStore.setLastWrite({
        receipt, previousRecord, previousThemes, changedTokens,
      });
      writeStore.setReceiptOpen(true);
      return true;
    } catch (e) {
      console.error('Could not show what the export changed', e);
      return false;
    }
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
