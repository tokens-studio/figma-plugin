import React from 'react';
import { useDispatch } from 'react-redux';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import type { Dispatch } from '@/app/store';
import { track } from '@/utils/analytics';

// Puts Figma back as it was before the last export, with the themes' links to variables and styles.
export function useUndoFigmaWrite() {
  const dispatch = useDispatch<Dispatch>();

  return React.useCallback(async () => {
    const writeStore = useFigmaWriteStore.getState();
    const { lastWrite } = writeStore;
    if (!lastWrite?.receipt.canUndo) return null;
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
    }
    writeStore.setLastWrite(null);
    return result;
  }, [dispatch]);
}
