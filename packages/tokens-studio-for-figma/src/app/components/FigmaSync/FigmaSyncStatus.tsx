import React from 'react';
import { useTranslation } from 'react-i18next';
import { styled } from '@/stitches.config';
import { useExportStatus } from '@/app/hooks/useExportStatus';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';

const StatusButton = styled('button', {
  all: 'unset',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '$2',
  fontSize: '$xsmall',
  color: '$fgMuted',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  padding: '$1 $2',
  borderRadius: '$small',
  '&:hover, &:focus-visible': { backgroundColor: '$bgSubtle', color: '$fgDefault' },
});

const Dot = styled('span', {
  width: '6px',
  height: '6px',
  borderRadius: '50%',
  variants: {
    state: {
      inSync: { backgroundColor: '$successFg' },
      changes: { backgroundColor: '$warningFg' },
    },
  },
});

// "In sync" or "4 changes not in Figma" in the footer. A click opens the export with the changes.
export function FigmaSyncStatus() {
  const { t } = useTranslation(['footer']);
  const status = useExportStatus();
  const openExport = React.useCallback(() => useFigmaWriteStore.getState().setExportDialogOpen(true, true), []);

  if (!status || status.state === 'never') return null;
  const count = status.state === 'changes' ? status.changes.length : 0;
  let label = t('figmaInSync', { defaultValue: 'In sync' });
  if (status.state === 'changes') {
    label = count > 0
      ? t('figmaChanges', { count, defaultValue: count === 1 ? '1 change not in Figma' : `${count} changes not in Figma` })
      : t('figmaSettingsChanged', { defaultValue: 'Export settings changed' });
  }

  return (
    <StatusButton data-testid="figma-sync-status" onClick={openExport} title={t('figmaStatusTooltip', { defaultValue: 'Compared with the last export to Figma' }) as string}>
      <Dot state={status.state} />
      {label}
    </StatusButton>
  );
}
