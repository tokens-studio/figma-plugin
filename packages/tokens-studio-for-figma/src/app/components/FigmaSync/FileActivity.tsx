import React from 'react';
import { useSelector } from 'react-redux';
import {
  Button, Heading, IconButton, Stack,
} from '@tokens-studio/ui';
import { Xmark } from 'iconoir-react';
import { styled } from '@/stitches.config';
import type { TokenChange, TokenChangeEntry } from '@/types/TokenChangeLog';
import { allTokenSetsSelector } from '@/selectors';
import { mergeTokenChanges, splitTokenKey } from '@/utils/tokenFingerprint';
import { useFileActivityStore } from '@/app/store/useFileActivityStore';
import { track } from '@/utils/analytics';
import Modal from '../Modal';
import { Fine, Panel } from '../StudioPromo/kit';
import { StudioNudge } from '../StudioPromo/StudioNudge';
import { TokenChangeRow } from './TokenChangeRow';
import { timeAgo } from './timeAgo';

const MAX_ROWS = 30;

const Strip = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '$3',
  flexShrink: 0,
  padding: '$2 $2 $2 $4',
  borderBottom: '1px solid $borderMuted',
  fontSize: '$xsmall',
});

const Person = styled('div', {
  display: 'flex', justifyContent: 'space-between', gap: '$3', padding: '$3 $4', fontSize: '$small', '& + &': { borderTop: '1px solid $borderSubtle' },
});

const tokenCount = (n: number) => `${n} ${n === 1 ? 'token' : 'tokens'}`;

export function summariseActivity(entries: TokenChangeEntry[]): string {
  const names = [...new Set([...entries].sort((a, b) => b.at - a.at).map((entry) => entry.by.name))];
  const total = entries.reduce((sum, entry) => sum + entry.total, 0);
  const latest = Math.max(...entries.map((entry) => entry.at));
  const who = names.length === 1 ? names[0] : `${names[0]} and ${names.length - 1} ${names.length === 2 ? 'other' : 'others'}`;
  return `${who} changed ${tokenCount(total)}, ${timeAgo(latest)}`;
}

function ActivityDialog({ onClose }: { onClose: () => void }) {
  const activity = useFileActivityStore((state) => state.activity);
  const markSeen = useFileActivityStore((state) => state.markSeen);
  const forgetMe = useFileActivityStore((state) => state.forgetMe);
  const sets = useSelector(allTokenSetsSelector);
  const [forgotten, setForgotten] = React.useState(false);
  // Kept while the dialog is open, so "Remove my activity" doesn't empty the list being read.
  const [entries] = React.useState(activity?.entries ?? []);

  const rows = React.useMemo(() => {
    const authors = new Map<string, string>();
    const changes = entries.reduce((all, entry) => {
      entry.changes.forEach((change) => authors.set(change.key, entry.by.name));
      return mergeTokenChanges(all, entry.changes);
    }, [] as TokenChange[]);
    return changes.map((change) => ({ change, author: authors.get(change.key) }));
  }, [entries]);

  const handleDone = React.useCallback(() => {
    markSeen();
    onClose();
  }, [markSeen, onClose]);
  const handleForget = React.useCallback(async () => {
    await forgetMe();
    setForgotten(true);
    track('File Activity Removed');
  }, [forgetMe]);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Changes since you were here"
      stickyFooter
      footer={<Stack direction="row" justify="end"><Button variant="primary" onClick={handleDone} data-testid="activity-done">Got it</Button></Stack>}
    >
      <Stack direction="column" gap={5}>
        <div data-testid="activity-changes">
          {rows.slice(0, MAX_ROWS).map(({ change, author }) => (
            <TokenChangeRow key={change.key} change={change} name={splitTokenKey(change.key, sets).name} author={author} />
          ))}
          {rows.length > MAX_ROWS && <Fine>{`and ${rows.length - MAX_ROWS} more`}</Fine>}
        </div>
        <Stack direction="column" gap={3}>
          <Heading size="small">Edited tokens here in the last 30 days</Heading>
          <Panel>
            {(activity?.editors ?? []).filter((editor) => editor.total).map((editor) => (
              <Person key={editor.id}>
                <span>{editor.id === activity?.me?.id ? 'You' : editor.name}</span>
                <Fine>{`${tokenCount(editor.total ?? 0)}, ${timeAgo(editor.lastAt ?? 0)}`}</Fine>
              </Person>
            ))}
          </Panel>
          <Stack direction="row" justify="between" align="center" gap={3}>
            <Fine>Anyone who can edit this file can see this. Entries are deleted after 30 days.</Fine>
            <Button size="small" variant="invisible" onClick={handleForget} disabled={forgotten} css={{ flexShrink: 0 }} data-testid="activity-forget">
              {forgotten ? 'Removed' : 'Remove my activity'}
            </Button>
          </Stack>
        </Stack>
        <StudioNudge
          journey="team"
          source="file-activity"
          title="Review changes before they land"
          detail="In Studio, each person can work on a branch and compare before merging."
          action="See plans"
          onOpen={onClose}
        />
      </Stack>
    </Modal>
  );
}

// One line over the tokens, only when someone else changed them since this person last looked.
export function FileActivity() {
  const activity = useFileActivityStore((state) => state.activity);
  const load = useFileActivityStore((state) => state.load);
  const markSeen = useFileActivityStore((state) => state.markSeen);
  const [open, setOpen] = React.useState(false);
  const entries = activity?.entries ?? [];
  const count = entries.length;

  React.useEffect(() => {
    load();
  }, [load]);
  React.useEffect(() => {
    if (count > 0) track('File Activity Shown', { entries: count });
  }, [count]);

  const handleOpen = React.useCallback(() => setOpen(true), []);
  const handleClose = React.useCallback(() => setOpen(false), []);

  if (open) return <ActivityDialog onClose={handleClose} />;
  if (count === 0) return null;
  return (
    <Strip data-testid="file-activity">
      <span style={{ flexGrow: 1 }}>{summariseActivity(entries)}</span>
      <Button size="small" variant="secondary" onClick={handleOpen}>See changes</Button>
      <IconButton size="small" variant="invisible" icon={<Xmark />} onClick={markSeen} tooltip="Mark as seen" aria-label="Mark as seen" />
    </Strip>
  );
}
