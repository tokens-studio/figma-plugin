import React from 'react';
import { useStore } from 'react-redux';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { buildExportRecord, ExportSource } from '@/utils/exportRecord';
import type { RootState } from '@/app/store';

/**
 * Runs an export to Figma, then records what it wrote, for the status in the footer.
 * Recording never fails the export: if it goes wrong, the status is only out of date.
 */
export function useRunExport() {
  const store = useStore<RootState>();

  return React.useCallback(async (exportSource: ExportSource, write: () => Promise<void>) => {
    await write();
    try {
      const state = store.getState();
      const record = buildExportRecord(state.tokenState.tokens, state.tokenState.themes, state.settings, exportSource);
      useFigmaWriteStore.getState().setRecord(record);
      await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.SET_EXPORT_RECORD, record });
    } catch (e) {
      console.error('Could not record the export', e);
    }
  }, [store]);
}
