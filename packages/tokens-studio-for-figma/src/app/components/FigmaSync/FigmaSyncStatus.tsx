import React from 'react';
import { Button } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { useExportStatus } from '@/app/hooks/useExportStatus';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';

const Dot = styled('span', {
  display: 'inline-block',
  width: 6,
  height: 6,
  borderRadius: '$full',
  variants: { state: { inSync: { backgroundColor: '$successFg' }, changes: { backgroundColor: '$accentDefault' } } },
});

// Whether Figma has the latest tokens, compared with the last export. Opens the export on what changed.
export function FigmaSyncStatus() {
  const status = useExportStatus();
  const handleClick = React.useCallback(() => useFigmaWriteStore.getState().setExportDialogOpen(true, true), []);

  if (!status || status.state === 'never') return null;
  let label = 'Figma is up to date';
  if (status.state === 'changes') {
    const count = status.changes.length;
    label = count > 0 ? `${count} ${count === 1 ? 'change' : 'changes'} not in Figma` : 'Export settings changed';
  }
  return (
    <Button size="small" variant="invisible" icon={<Dot state={status.state} />} onClick={handleClick} data-testid="figma-sync-status">
      {label}
    </Button>
  );
}
