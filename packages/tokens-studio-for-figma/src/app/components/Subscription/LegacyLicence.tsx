import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { NavArrowDown, NavArrowRight } from 'iconoir-react';
import { styled } from '@/stitches.config';
import { licenseKeySelector } from '@/selectors/licenseKeySelector';
import { licenseKeyErrorSelector } from '@/selectors/licenseKeyErrorSelector';
import { AddLicenseKey } from '../AddLicenseKey';

const Toggle = styled('button', {
  all: 'unset',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '$2',
  fontSize: '11px',
  fontWeight: '$sansMedium',
  color: '$fgMuted',
  cursor: 'pointer',
  '&:hover': { color: '$fgDefault' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$accentDefault' },
});

const Content = styled('div', {
  paddingTop: '$4',
});

export function LegacyLicence() {
  const { t } = useTranslation(['subscription']);
  const licenseKey = useSelector(licenseKeySelector);
  const licenseKeyError = useSelector(licenseKeyErrorSelector);
  // Until the user toggles it, it is open when there is a key or a key error to show.
  const [toggled, setToggled] = React.useState<boolean | null>(null);
  const open = toggled ?? Boolean(licenseKey || licenseKeyError);
  const handleToggle = React.useCallback(() => setToggled(!open), [open]);

  return (
    <div>
      <Toggle type="button" aria-expanded={open} onClick={handleToggle} data-testid="legacy-licence-toggle">
        {open ? <NavArrowDown width={12} height={12} /> : <NavArrowRight width={12} height={12} />}
        {t('legacyLicence')}
      </Toggle>
      {open && (
        <Content>
          <AddLicenseKey isCompact />
        </Content>
      )}
    </div>
  );
}
