import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import type { TokenChange, TokenChangesSinceSeen } from '@/types/TokenChangeLog';
import { allTokenSetsSelector } from '@/selectors';
import { mergeTokenChanges, splitTokenKey } from '@/utils/tokenFingerprint';
import { TokenChangeRow } from './TokenChangeRow';
import { StudioDoor } from '../StudioDoor';
import Modal from '../Modal';
import { track } from '@/utils/analytics';
import { avatarColor, numberWord, solidButtonCss } from './designStyles';

// Team, per editor per month, billed yearly. From the pricing table of the website.
export const TEAM_PRICE_PER_EDITOR_EUR = 39;
const MAX_ROWS = 30;

const Panel = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  padding: '16px',
  borderBottom: '1px solid $borderMuted',
  fontSize: '$small',
  maxHeight: '50%',
  overflowY: 'auto',
  flexShrink: 0,
});

const Card = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  padding: '12px 14px',
  borderRadius: '8px',
  backgroundColor: '$bgSubtle',
});

const CardText = styled('div', { flexGrow: 1, color: '$fgDefault' });

const LinkButton = styled('button', {
  all: 'unset',
  cursor: 'pointer',
  fontWeight: '$sansBold',
  color: '$fgDefault',
  whiteSpace: 'nowrap',
  '&:hover, &:focus-visible': { textDecoration: 'underline' },
});

const Eyebrow = styled('div', {
  fontSize: '$xsmall',
  fontWeight: '$sansBold',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: '$fgMuted',
});

const PersonRow = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  padding: '8px 0',
  borderBottom: '1px solid $borderMuted',
});

const Avatar = styled('span', {
  width: '24px',
  height: '24px',
  borderRadius: '50%',
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'white',
  fontSize: '$xsmall',
  fontWeight: '$sansBold',
});

const Muted = styled('span', { color: '$fgMuted' });
const Grow = styled('span', { flexGrow: 1, color: '$fgMuted' });
const Mono = styled('span', { fontFamily: '$mono' });

function timeAgo(at: number) {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

// Day-grained, as in the people list of the design: "today", "2 days ago", "last week".
function dayAgo(at: number) {
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'last week';
  return `${Math.floor(days / 7)} weeks ago`;
}

export function summarisePeople(data: TokenChangesSinceSeen) {
  const byAuthor = new Map<string, { id: string; name: string; total: number; at: number; changes: TokenChange[] }>();
  data.entries.forEach((entry) => {
    const current = byAuthor.get(entry.by.id) ?? {
      id: entry.by.id, name: entry.by.name, total: 0, at: 0, changes: [],
    };
    current.total += entry.total;
    current.at = Math.max(current.at, entry.at);
    current.changes = current.changes.concat(entry.changes);
    byAuthor.set(entry.by.id, current);
  });
  return Array.from(byAuthor.values()).sort((a, b) => b.at - a.at);
}

// The set most of these changes are in, for "in semantic/color".
function mainSet(changes: TokenChange[], sets: string[]) {
  const counts = new Map<string, number>();
  changes.forEach((c) => {
    const { set } = splitTokenKey(c.key, sets);
    if (set) counts.set(set, (counts.get(set) ?? 0) + 1);
  });
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const initial = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

/**
 * "Ana K. changed 14 tokens in semantic/color, 2 days ago", the people who edit tokens in this file, and the door to
 * Team priced for exactly these people. It only speaks when another person changed tokens in this file since the
 * current user last looked, never on a schedule.
 */
export function PeopleInFileBanner() {
  const { t } = useTranslation(['tokens']);
  const sets = useSelector(allTokenSetsSelector);
  const [data, setData] = React.useState<TokenChangesSinceSeen | null>(null);
  const [showChanges, setShowChanges] = React.useState(false);

  React.useEffect(() => {
    AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.GET_TOKEN_CHANGES })
      .then(({ changes }) => {
        setData(changes);
        if (changes.entries.length > 0) {
          track('People In File Shown', { people: summarisePeople(changes).length, editors: changes.editors.length });
        }
      })
      .catch(() => setData(null));
  }, []);

  const dismiss = React.useCallback(() => {
    setShowChanges(false);
    setData(null);
    AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN });
  }, []);
  const openChanges = React.useCallback(() => setShowChanges(true), []);
  const closeChanges = React.useCallback(() => setShowChanges(false), []);

  const changes = React.useMemo(
    () => (data ? data.entries.reduce((acc, entry) => mergeTokenChanges(acc, entry.changes), [] as TokenChange[]) : []),
    [data],
  );

  if (!data || data.entries.length === 0) return null;
  const people = summarisePeople(data);
  const latest = people[0];
  const set = mainSet(latest.changes, sets);
  const others = people.length - 1;
  const editors = data.editors.length;
  const price = editors * TEAM_PRICE_PER_EDITOR_EUR;
  const names = new Map(people.map((p) => [p.id, p.name]));
  const authorOf = (key: string) => people.find((p) => p.changes.some((c) => c.key === key))?.name;

  return (
    <Panel data-testid="people-in-file-banner">
      <Card>
        <Avatar style={{ backgroundColor: avatarColor(latest.id) }}>{initial(latest.name)}</Avatar>
        <CardText>
          <strong>{latest.name}</strong>
          <Muted>
            {` changed ${latest.total} ${latest.total === 1 ? 'token' : 'tokens'}`}
            {set && ' in '}
          </Muted>
          {set && <Mono>{set}</Mono>}
          <Muted>{`, ${timeAgo(latest.at)}${others > 0 ? ` · and ${others} ${others === 1 ? 'other' : 'others'}` : ''}`}</Muted>
        </CardText>
        <LinkButton type="button" onClick={openChanges} data-testid="people-in-file-see-changes">
          {t('peopleInFile.seeChanges', { defaultValue: 'See changes' })}
        </LinkButton>
      </Card>

      <Eyebrow>{t('peopleInFile.people', { defaultValue: 'People who edit tokens in this file' })}</Eyebrow>
      <div>
        {data.editors.map((editor) => {
          const isMe = editor.id === data.me?.id;
          return (
            <PersonRow key={editor.id}>
              <Avatar style={{ backgroundColor: avatarColor(editor.id) }}>{isMe ? 'Y' : initial(editor.name)}</Avatar>
              <strong>{isMe ? t('peopleInFile.you', { defaultValue: 'You' }) : (names.get(editor.id) ?? editor.name)}</strong>
              <Grow>{!isMe && editor.total ? `${editor.total} ${editor.total === 1 ? 'token' : 'tokens'}` : ''}</Grow>
              <Muted>{isMe || !editor.lastAt ? 'today' : dayAgo(editor.lastAt)}</Muted>
            </PersonRow>
          );
        })}
      </div>
      <Muted>{t('peopleInFile.lastWins', { defaultValue: 'Today the last export wins. Nobody sees the other\'s changes first.' })}</Muted>

      {editors >= 2 && (
        <StudioDoor
          campaign="people-in-file"
          title={t('peopleInFile.door', {
            count: editors,
            defaultValue: `One source for all ${numberWord(editors)}, with branches and review.`,
          })}
          detail={t('peopleInFile.doorDetail', {
            count: editors,
            price,
            defaultValue: `Team: ${editors} editors × €${TEAM_PRICE_PER_EDITOR_EUR} = €${price} a month, billed yearly.`,
          })}
          action={t('peopleInFile.doorAction', { defaultValue: 'See how' })}
        />
      )}

      {showChanges && (
        <Modal
          size="large"
          isOpen
          close={closeChanges}
          showClose
          title={t('peopleInFile.changesTitle', { defaultValue: 'Changes since you were here' })}
          footer={(
            <Stack direction="row" justify="end">
              <Button variant="primary" onClick={dismiss} css={solidButtonCss} data-testid="people-in-file-dismiss">
                {t('peopleInFile.dismiss', { defaultValue: 'Got it' })}
              </Button>
            </Stack>
          )}
        >
          <div data-testid="people-in-file-changes">
            {changes.slice(0, MAX_ROWS).map((change) => {
              const author = authorOf(change.key);
              const row = author ? {
                ...change,
                after: change.after !== undefined ? `${change.after} · ${author}` : change.after,
                before: change.kind === 'removed' && change.before !== undefined ? `${change.before} · ${author}` : change.before,
              } : change;
              return <TokenChangeRow key={change.key} change={row} name={splitTokenKey(change.key, sets).name} />;
            })}
            {changes.length > MAX_ROWS && (
              <Muted>{`+ ${changes.length - MAX_ROWS} more${people.length === 1 ? ` from ${latest.name}` : ''}`}</Muted>
            )}
          </div>
        </Modal>
      )}
    </Panel>
  );
}
