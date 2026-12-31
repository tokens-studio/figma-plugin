import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { IconButton, Heading } from '@tokens-studio/ui';
import { IconList, IconGrid, IconAdd } from '@/icons';
import { activeTokenSetReadOnlySelector, displayTypeSelector, editProhibitedSelector } from '@/selectors';
import ProBadge from './ProBadge';
import { Dispatch } from '../store';
import Tooltip from './Tooltip';
import Box from './Box';
import Stack from './Stack';
import { GroupChevron, StyledTokenGroupHeadingButton } from './TokenGroup/StyledTokenGroupHeading';
import { useIsProUser } from '../hooks/useIsProUser';

type Props = {
  isCollapsed: boolean;
  hasTokens: boolean;
  isPro?: boolean;
  showNewForm: (options: { name?: string }) => void;
  label: string;
  tokenKey: string;
  showDisplayToggle: boolean;
  onCollapse: (e: React.MouseEvent<HTMLButtonElement>) => void;
};

export default function TokenListingHeading({
  isPro,
  isCollapsed,
  hasTokens,
  showNewForm,
  label,
  tokenKey,
  showDisplayToggle,
  onCollapse,
}: Props) {
  const dispatch = useDispatch<Dispatch>();
  const isProUser = useIsProUser();

  const editProhibited = useSelector(editProhibitedSelector);
  const activeTokenSetReadOnly = useSelector(activeTokenSetReadOnlySelector);

  const displayType = useSelector(displayTypeSelector);

  const handleShowNewForm = React.useCallback(() => showNewForm({}), [showNewForm]);

  const handleToggleDisplayType = React.useCallback(() => {
    dispatch.uiState.setDisplayType(displayType === 'GRID' ? 'LIST' : 'GRID');
  }, [displayType, dispatch]);

  const { t } = useTranslation(['tokens']);

  return (
    <Stack
      direction="row"
      align="center"
      justify="between"
      gap={1}
      css={{
        borderRadius: '$medium',
        paddingRight: '$1',
        backgroundColor: hasTokens ? '$bgSubtle' : 'transparent',
        '&:hover': { backgroundColor: '$bgSubtle' },
      }}
    >
      <StyledTokenGroupHeadingButton
        aria-expanded={hasTokens ? !isCollapsed : undefined}
        type="button"
        onClick={onCollapse}
        data-testid={`tokenlisting-${tokenKey}-collapse-button`}
      >
        <Tooltip label={`Alt + Click ${t('toggle')}`}>
          <Box css={{ display: 'flex', color: '$fgMuted', visibility: hasTokens ? 'visible' : 'hidden' }}>
            <GroupChevron collapsed={isCollapsed} />
          </Box>
        </Tooltip>
        <Heading size="small" css={{ color: hasTokens ? '$fgDefault' : '$fgMuted', fontWeight: hasTokens ? 600 : 400 }}>
          {label}
        </Heading>
        {isPro ? <ProBadge campaign={`${tokenKey}-listing`} /> : null}
      </StyledTokenGroupHeadingButton>
      <Box css={{ display: 'flex', gap: '$1', alignItems: 'center' }}>
        {showDisplayToggle && (
          <IconButton
            icon={displayType === 'GRID' ? <IconList /> : <IconGrid />}
            aria-label={displayType === 'GRID' ? t('showAsList') : t('showAsGrid')}
            tooltip={displayType === 'GRID' ? t('showAsList') : t('showAsGrid')}
            onClick={handleToggleDisplayType}
            variant="invisible"
            size="small"
          />
        )}

        <IconButton
          aria-label={`${t('addNew')} ${label}`}
          data-testid="button-add-new-token"
          disabled={editProhibited || activeTokenSetReadOnly || (isPro && !isProUser)}
          icon={<IconAdd />}
          tooltip={t('addNew')}
          onClick={handleShowNewForm}
          variant="invisible"
          size="small"
        />
      </Box>
    </Stack>
  );
}
