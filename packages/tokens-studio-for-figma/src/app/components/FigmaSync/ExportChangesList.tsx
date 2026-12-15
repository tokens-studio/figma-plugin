import React from 'react';
import { useSelector } from 'react-redux';
import { Button, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { useExportStatus } from '@/app/hooks/useExportStatus';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { allTokenSetsSelector } from '@/selectors';
import { splitTokenKey } from '@/utils/tokenFingerprint';
import { TokenChangeRow } from './TokenChangeRow';
import { timeAgo } from './timeAgo';
import { Fine, Panel } from '../StudioPromo/kit';

const MAX_ROWS = 50;
const List = styled('div', {
  maxHeight: 200, overflowY: 'auto', padding: '0 $4', borderTop: '1px solid $borderSubtle',
});

// What the next export writes, compared with the last one. Folded in, so choosing themes and sets stays in view.
export function ExportChangesList() {
  const status = useExportStatus();
  const sets = useSelector(allTokenSetsSelector);
  const [open, setOpen] = React.useState(useFigmaWriteStore.getState().exportFromStatus);
  const handleToggle = React.useCallback(() => setOpen((value) => !value), []);

  if (!status || status.state === 'never') return null;
  const { exportedAt, exportedBy } = status.record;
  const since = `${timeAgo(exportedAt)}${exportedBy ? ` by ${exportedBy}` : ''}`;
  const changes = status.state === 'changes' ? status.changes : [];

  let summary = `Figma has the latest tokens. Last export ${since}.`;
  if (changes.length > 0) summary = `${changes.length} ${changes.length === 1 ? 'change' : 'changes'} since the last export, ${since}`;
  else if (status.state === 'changes') summary = `Only the export settings changed since the last export, ${since}`;

  return (
    <Panel css={{ marginBottom: '$4' }} data-testid="export-changes">
      <Stack direction="row" justify="between" align="center" gap={3} css={{ padding: '$2 $2 $2 $4', minHeight: '$controlLarge' }}>
        <Fine css={{ color: '$fgDefault' }}>{summary}</Fine>
        {changes.length > 0 && (
          <Button size="small" variant="invisible" onClick={handleToggle} aria-expanded={open}>{open ? 'Hide' : 'Show changes'}</Button>
        )}
      </Stack>
      {open && changes.length > 0 && (
        <List className="content">
          {changes.slice(0, MAX_ROWS).map((change) => (
            <TokenChangeRow key={change.key} change={change} name={splitTokenKey(change.key, sets).name} />
          ))}
          {changes.length > MAX_ROWS && <Fine css={{ padding: '$3 0' }}>{`and ${changes.length - MAX_ROWS} more`}</Fine>}
        </List>
      )}
    </Panel>
  );
}
