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
  marginBottom: '$4',
});

const Summary = styled('div', {
  fontSize: '$small',
  color: '$fgMuted',
  marginBottom: '$2',
});

// The changes the next export writes, compared with the last export.
export function ExportChangesList() {
  const { t } = useTranslation(['manageStylesAndVariables']);
  const status = useExportStatus();
  const sets = useSelector(allTokenSetsSelector);

  if (!status || status.state === 'never') return null;
  const minutes = Math.round((Date.now() - status.record.exportedAt) / 60000);
  let since = new Date(status.record.exportedAt).toLocaleDateString();
  if (minutes < 1) since = t('changes.justNow');
  else if (minutes < 60) since = t('changes.minutesAgo', { count: minutes });
  else if (minutes < 60 * 24) since = t('changes.hoursAgo', { count: Math.round(minutes / 60) });

  if (status.state === 'inSync') {
    return (
      <Wrapper data-testid="export-changes-in-sync">
        <Summary>{t('changes.inSync', { since })}</Summary>
      </Wrapper>
    );
  }

  const { changes, settingsChanged } = status;
  return (
    <Wrapper data-testid="export-changes">
      <Summary>
        {t('changes.summary', { count: changes.length, since })}
        {settingsChanged && ` · ${t('changes.settings')}`}
      </Summary>
      {changes.slice(0, MAX_ROWS).map((change) => (
        <TokenChangeRow key={change.key} change={change} name={splitTokenKey(change.key, sets).name} />
      ))}
      {changes.length > MAX_ROWS && (
        <Summary>{t('changes.more', { count: changes.length - MAX_ROWS })}</Summary>
      )}
    </Wrapper>
  );
}
