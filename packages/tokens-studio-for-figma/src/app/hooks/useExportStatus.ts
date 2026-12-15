import React from 'react';
import { useSelector } from 'react-redux';
import { settingsStateSelector, themesListSelector, tokensSelector } from '@/selectors';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { ExportStatus, getExportStatus } from '@/utils/exportRecord';

// Waits for typing to settle before comparing all tokens with the last export.
const STATUS_DELAY_MS = 400;

export async function loadExportRecord() {
  const result = await AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_EXPORT_RECORD });
  const record = result?.record ?? null;
  useFigmaWriteStore.getState().setRecord(record);
  return record;
}

/**
 * Whether Figma still matches the tokens, measured against what the last export wrote.
 * The comparison only reads the tokens: it does not ask Figma, so it stays fast in large files.
 */
export function useExportStatus(): ExportStatus | null {
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
  const settings = useSelector(settingsStateSelector);
  const record = useFigmaWriteStore((s) => s.record);
  const recordLoaded = useFigmaWriteStore((s) => s.recordLoaded);
  const [status, setStatus] = React.useState<ExportStatus | null>(null);

  React.useEffect(() => {
    if (!recordLoaded) loadExportRecord().catch(() => useFigmaWriteStore.getState().setRecord(null));
  }, [recordLoaded]);

  React.useEffect(() => {
    if (!recordLoaded) return undefined;
    const timeout = setTimeout(() => {
      setStatus(getExportStatus(record, tokens, themes, settings));
    }, STATUS_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [record, recordLoaded, tokens, themes, settings]);

  return status;
}
