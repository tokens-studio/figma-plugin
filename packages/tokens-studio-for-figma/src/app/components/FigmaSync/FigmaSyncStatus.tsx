import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { styled } from '@/stitches.config';
import { useExportStatus, useTrackExportStatus } from '@/app/hooks/useExportStatus';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { activeTabSelector } from '@/selectors';
import { Tabs } from '@/constants/Tabs';
import type { Dispatch } from '@/app/store';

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
  useTrackExportStatus();
  const status = useExportStatus();
  const dispatch = useDispatch<Dispatch>();
  const activeTab = useSelector(activeTabSelector);
  // The export dialog lives on the Tokens tab, so open that tab first.
  const openExport = React.useCallback(() => {
    dispatch.uiState.setActiveTab(Tabs.TOKENS);
    useFigmaWriteStore.getState().setExportDialogOpen(true, true);
  }, [dispatch]);

  if (!status || status.state === 'never' || activeTab === Tabs.START) return null;
  let label = t('figmaStatus.inSync');
  if (status.state === 'changes') {
    label = status.changes.length > 0
      ? t('figmaStatus.changes', { count: status.changes.length })
      : t('figmaStatus.settingsChanged');
  }

  return (
    <StatusButton type="button" data-testid="figma-sync-status" onClick={openExport} title={t('figmaStatus.tooltip')}>
      <Dot state={status.state} />
      {label}
    </StatusButton>
  );
}
