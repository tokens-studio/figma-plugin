import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { styled } from '@/stitches.config';
import { useExportStatus } from '@/app/hooks/useExportStatus';
import { allTokenSetsSelector } from '@/selectors';
import { splitTokenKey } from '@/utils/tokenFingerprint';
import { TokenChangeRow } from './TokenChangeRow';

const MAX_ROWS = 50;

const Wrapper = styled('div', {
  border: '1px solid $borderMuted',
  borderRadius: '$medium',
  padding: '$3 $4',
  marginBottom: '$4',
});

const Summary = styled('div', {
  fontSize: '$small',
  color: '$fgMuted',
  marginBottom: '$2',
});

function timeAgo(at: number) {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(at).toLocaleDateString();
}

// The changes the next export writes, compared with the last export.
export function ExportChangesList() {
  const { t } = useTranslation(['manageStylesAndVariables']);
  const status = useExportStatus();
  const sets = useSelector(allTokenSetsSelector);

  if (!status || status.state === 'never') return null;
  const by = status.record.exportedBy ? ` · ${status.record.exportedBy}` : '';
  const since = `${timeAgo(status.record.exportedAt)}${by}`;

  if (status.state === 'inSync') {
    return (
      <Wrapper data-testid="export-changes-in-sync">
        <Summary>{t('changes.inSync', { since, defaultValue: `Figma matches the tokens. Last export ${since}.` })}</Summary>
      </Wrapper>
    );
  }

  const { changes, settingsChanged } = status;
  return (
    <Wrapper data-testid="export-changes">
      <Summary>
        {t('changes.summary', {
          count: changes.length,
          since,
          defaultValue: `${changes.length} ${changes.length === 1 ? 'change' : 'changes'} since the last export (${since})`,
        })}
        {settingsChanged && ` · ${t('changes.settings', { defaultValue: 'export settings or themes changed' })}`}
      </Summary>
      {changes.slice(0, MAX_ROWS).map((change) => (
        <TokenChangeRow key={change.key} change={change} name={splitTokenKey(change.key, sets).name} />
      ))}
      {changes.length > MAX_ROWS && (
        <Summary>{t('changes.more', { count: changes.length - MAX_ROWS, defaultValue: `and ${changes.length - MAX_ROWS} more` })}</Summary>
      )}
    </Wrapper>
  );
}
