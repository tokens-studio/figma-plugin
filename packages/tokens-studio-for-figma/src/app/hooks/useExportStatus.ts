import React from 'react';
import { useSelector } from 'react-redux';
import { settingsStateSelector, themesListSelector, tokensSelector } from '@/selectors';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { ExportStatus, getExportStatus } from '@/utils/exportRecord';

// Waits for typing to settle before comparing all tokens with the last export.
export const STATUS_DELAY_MS = 400;

export async function loadExportRecord() {
  try {
    const { record } = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_EXPORT_RECORD });
    useFigmaWriteStore.getState().setRecord(record);
  } catch (e) {
    console.error('Could not read the last export', e);
    useFigmaWriteStore.getState().setRecord(null);
  }
}

/**
 * Keeps the status up to date: whether Figma still matches the tokens, measured against what the last export wrote.
 * It only reads the tokens, never the Figma file, so it stays fast in large files. Mount it once.
 */
export function useTrackExportStatus() {
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
  const settings = useSelector(settingsStateSelector);
  const record = useFigmaWriteStore((s) => s.record);
  const recordLoaded = useFigmaWriteStore((s) => s.recordLoaded);

  React.useEffect(() => {
    if (!recordLoaded) loadExportRecord();
  }, [recordLoaded]);

  React.useEffect(() => {
    if (!recordLoaded) return undefined;
    const timeout = setTimeout(() => {
      useFigmaWriteStore.getState().setStatus(getExportStatus(record, tokens, themes, settings));
    }, STATUS_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [record, recordLoaded, tokens, themes, settings]);
}

export function useExportStatus(): ExportStatus | null {
  return useFigmaWriteStore((s) => s.status);
}
