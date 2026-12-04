import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import type { TokenChangesSinceSeen } from '@/types/TokenChangeLog';
import { allTokenSetsSelector } from '@/selectors';
import { mergeTokenChanges, splitTokenKey } from '@/utils/tokenFingerprint';
import { TokenChangeRow } from './TokenChangeRow';
import { StudioDoor } from '../StudioDoor';
import { track } from '@/utils/analytics';

// Team, per editor per month, billed yearly. From the pricing table of the website.
export const TEAM_PRICE_PER_EDITOR_EUR = 39;
const MAX_ROWS = 30;

const Banner = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$3',
  padding: '$3 $4',
  borderBottom: '1px solid $borderMuted',
  backgroundColor: '$bgSubtle',
  fontSize: '$small',
  maxHeight: '50%',
  overflowY: 'auto',
});

const List = styled('div', {
  borderTop: '1px solid $borderMuted',
});

function timeAgo(at: number) {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function summarisePeople(data: TokenChangesSinceSeen) {
  const byAuthor = new Map<string, { name: string; total: number; at: number }>();
  data.entries.forEach((entry) => {
    const current = byAuthor.get(entry.by.id) ?? { name: entry.by.name, total: 0, at: 0 };
    current.total += entry.total;
    current.at = Math.max(current.at, entry.at);
    byAuthor.set(entry.by.id, current);
  });
  return Array.from(byAuthor.values()).sort((a, b) => b.at - a.at);
}

/**
 * "Ana changed 14 tokens since you were here", with the changes. It only speaks when another person changed
 * tokens in this file since the current user last looked, never on a schedule.
 */
export function PeopleInFileBanner() {
  const { t } = useTranslation(['tokens']);
  const sets = useSelector(allTokenSetsSelector);
  const [data, setData] = React.useState<TokenChangesSinceSeen | null>(null);
  const [expanded, setExpanded] = React.useState(false);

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
    setData(null);
    AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN });
  }, []);
  const toggle = React.useCallback(() => setExpanded((v) => !v), []);

  const changes = React.useMemo(
    () => (data ? data.entries.reduce((acc, entry) => mergeTokenChanges(acc, entry.changes), [] as ReturnType<typeof mergeTokenChanges>) : []),
    [data],
  );

  if (!data || data.entries.length === 0) return null;
  const people = summarisePeople(data);
  const headline = people.map((p) => `${p.name} changed ${p.total} ${p.total === 1 ? 'token' : 'tokens'} ${timeAgo(p.at)}`).join(' · ');
  const editors = data.editors.length;
  const price = editors * TEAM_PRICE_PER_EDITOR_EUR;

  return (
    <Banner data-testid="people-in-file-banner">
      <Stack direction="row" gap={3} align="center" justify="between">
        <div>
          <strong>{t('peopleInFile.title', { defaultValue: 'Since you were here' })}</strong>
          {` · ${headline}`}
        </div>
        <Stack direction="row" gap={2}>
          <Button size="small" variant="invisible" onClick={toggle}>
            {expanded ? t('peopleInFile.hide', { defaultValue: 'Hide' }) : t('peopleInFile.show', { defaultValue: 'Show changes' })}
          </Button>
          <Button size="small" variant="secondary" onClick={dismiss} data-testid="people-in-file-dismiss">
            {t('peopleInFile.dismiss', { defaultValue: 'Got it' })}
          </Button>
        </Stack>
      </Stack>
      {expanded && (
        <List>
          {changes.slice(0, MAX_ROWS).map((change) => (
            <TokenChangeRow key={change.key} change={change} name={splitTokenKey(change.key, sets).name} />
          ))}
          {changes.length > MAX_ROWS && `+${changes.length - MAX_ROWS}`}
        </List>
      )}
      {editors >= 2 && (
        <StudioDoor
          campaign="people-in-file"
          title={t('peopleInFile.door', {
            count: editors,
            defaultValue: `${editors} people edit tokens in this file. In one file, they overwrite each other.`,
          })}
          detail={t('peopleInFile.doorDetail', {
            count: editors,
            price,
            defaultValue: `Studio gives the ${editors} of you one source, with branches and review. Team for ${editors} editors: €${price} a month, billed yearly.`,
          })}
          action={t('peopleInFile.doorAction', { defaultValue: 'One source for all' })}
        />
      )}
    </Banner>
  );
}
