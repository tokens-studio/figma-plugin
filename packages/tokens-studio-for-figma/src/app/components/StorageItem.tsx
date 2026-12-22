import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { DotsVerticalIcon, ExclamationTriangleIcon } from '@radix-ui/react-icons';
import {
  Button, Box, Badge, Stack, IconButton, DropdownMenu,
} from '@tokens-studio/ui';
import isSameCredentials from '@/utils/isSameCredentials';
import useRemoteTokens from '../store/remoteTokens';
import { storageTypeSelector } from '@/selectors';
import { StyledStorageItem } from './StyledStorageItem';
import { StorageProviderType, type StorageTypeCredentials } from '@/types/StorageType';
import { isGitProvider, isTokensStudioOAuthType } from '@/utils/is';
import useConfirm from '../hooks/useConfirm';
import { getProviderIcon } from '@/utils/getProviderIcon';
import useStorage from '../store/useStorage';
import { Dispatch } from '../store';
import { TokenFormatBadge } from './TokenFormatBadge';
import { isUsingAppPassword } from '@/utils/bitbucketMigration';
import { StudioAvatar, projectAvatarSeed } from './StudioAvatar';
import { useAuthStore } from '@/app/store/useAuthStore';
import { useTokensStudioOAuth } from '../store/providers/tokens-studio/tokensStudioOAuth';
import { canSyncWithStudio, getPlanDisplayName } from '@/utils/tokensStudio/organizationAccess';
import { notifyToUI } from '@/plugin/notifiers';

type Props = {
  item: StorageTypeCredentials;
  onEdit: () => void;
  onMigrate?: () => void;
};

const StorageItem = ({
  item, onEdit, onMigrate,
}: Props) => {
  const [hasErrored, setHasErrored] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string>();
  const storageType = useSelector(storageTypeSelector);
  const { provider, id, name } = item;
  const branch = isGitProvider(item) ? item.branch : null;
  const { restoreStoredProvider, deleteProvider, fetchBranches } = useRemoteTokens();
  const { confirm } = useConfirm();
  const { setStorageType } = useStorage();
  const dispatch = useDispatch<Dispatch>();

  const { t } = useTranslation(['storage']);
  const {
    setActiveOrganization, setActiveProject, organizations, fetchProjects,
  } = useAuthStore();
  const { loadProjectTokens } = useTokensStudioOAuth();
  const isOAuth = React.useMemo(() => isTokensStudioOAuthType(item), [item]);

  const oauthItem = isTokensStudioOAuthType(item) ? item : null;

  const org = React.useMemo(() => (oauthItem && oauthItem.orgId
    ? organizations.find((o) => o.id === oauthItem.orgId)
    : null), [oauthItem, organizations]);

  // A Studio card stands for one project of the org, or for the org itself while its projects aren't loaded.
  const project = React.useMemo(() => (oauthItem?.id
    ? org?.projects?.data?.find((p) => p.id === oauthItem.id) ?? null
    : null), [oauthItem, org]);

  const isSyncBlocked = oauthItem ? !canSyncWithStudio(org) : false;
  const planName = getPlanDisplayName(org?.subscription);
  // Every card of an org shares its internalId, so a Studio card is active only for the file's own project.
  const isActive = React.useCallback(() => isSameCredentials(item, storageType) && (
    !oauthItem?.id || !isTokensStudioOAuthType(storageType) || storageType.id === oauthItem.id
  ), [item, oauthItem, storageType]);

  // Check if this is a Bitbucket item using app password
  const isBitbucketWithAppPassword = React.useMemo(() => (
    item.provider === StorageProviderType.BITBUCKET && isUsingAppPassword(item as Extract<StorageTypeCredentials, { provider: StorageProviderType.BITBUCKET }>)
  ), [item]);

  const askUserIfDelete = React.useCallback(async () => {
    const shouldDelete = await confirm({
      text: t('confirmDelete') as string,
    });
    return shouldDelete;
  }, [confirm, t]);
  const handleDelete = React.useCallback(async () => {
    if (await askUserIfDelete()) {
      deleteProvider(item);
      dispatch.tokenState.setEditProhibited(false);
      dispatch.uiState.setLocalApiState({ provider: StorageProviderType.LOCAL });
      setStorageType({
        provider: { provider: StorageProviderType.LOCAL },
        shouldSetInDocument: true,
      });
    }
  }, [deleteProvider, item, askUserIfDelete, setStorageType, dispatch.uiState, dispatch.tokenState]);

  const handleRestore = React.useCallback(async () => {
    if (isSyncBlocked) return;
    if (oauthItem) {
      let idToLoad = oauthItem.id;
      let projectName = oauthItem.name;
      if (!idToLoad && oauthItem.orgId) {
        // Projects are only fetched up front for the active org. Load this org's now so Apply has one to open.
        await fetchProjects(oauthItem.orgId);
        const firstProject = useAuthStore.getState().organizations
          .find((o) => o.id === oauthItem.orgId)?.projects?.data?.[0];
        if (!firstProject?.id) {
          notifyToUI(t('orgHasNoProjects'), { error: true });
          return;
        }
        idToLoad = firstProject.id;
        projectName = firstProject.name;
      }
      if (idToLoad) {
        try {
          if (oauthItem.orgId) {
            // Only for this file: other files keep the org saved for them.
            setActiveOrganization(oauthItem.orgId, { persist: false });
          }
          setActiveProject(idToLoad);
          await loadProjectTokens(idToLoad, 'main', oauthItem.orgId);
          setHasErrored(false);
          // A change set belongs to the branch of the project it was read from.
          const newItem = {
            ...oauthItem, id: idToLoad, name: projectName, branch: 'main', changeSetId: undefined,
          };
          dispatch.uiState.setLocalApiState(newItem);
          dispatch.uiState.setApiData(newItem);
          setStorageType({ provider: newItem, shouldSetInDocument: true });

          try {
            const branches = await fetchBranches(newItem);
            if (branches) {
              dispatch.branchState.setBranches(branches);
            }
          } catch (e: any) {
            console.error('Failed to fetch branches', e);
          }
        } catch (e: any) {
          setHasErrored(true);
          setErrorMessage(e.message || 'Failed to load project tokens');
        }
      }
      return;
    }

    const response = await restoreStoredProvider(item);
    if (response.status === 'success') {
      setHasErrored(false);
    } else {
      setHasErrored(true);
      setErrorMessage(response?.errorMessage);
    }
  }, [item, oauthItem, restoreStoredProvider, fetchBranches, loadProjectTokens, dispatch.uiState, dispatch.branchState, setStorageType, setActiveOrganization, setActiveProject, isSyncBlocked, fetchProjects, t]);

  return (
    <StyledStorageItem data-testid={`storageitem-${provider}-${id}`} key={`${provider}-${item.internalId || id}`} active={isActive()} hasError={isBitbucketWithAppPassword} css={isSyncBlocked && !isActive() ? { opacity: 0.6 } : {}}>
      <div style={{
        display: 'flex', flexDirection: 'row', width: '100%', justifyContent: 'space-between', alignItems: 'center',
      }}
      >
        <Stack
          direction="column"
          gap={1}
          css={{
            flexGrow: '1',
            overflow: 'hidden',
          }}
        >
          <Stack
            direction="row"
            gap={3}
            css={{
              flexGrow: '1',
              overflow: 'hidden',
              maxWidth: 'stretch',
            }}
          >
            {oauthItem && oauthItem.id ? (
              <StudioAvatar src={project?.imageUrl} seed={project ? projectAvatarSeed(project) : oauthItem.id.replace(/-/g, '')} size={24} />
            ) : (
              <Box css={{ color: '$fgDefault' }}>{getProviderIcon(provider)}</Box>
            )}
            <Stack direction="column" gap={0} css={{ overflow: 'hidden' }}>
              <Box
                css={{
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  fontSize: '$small',
                  fontWeight: '$sansBold',
                }}
              >
                {name}
              </Box>
              <Box
                css={{
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  color: '$fgMuted',
                  fontSize: '$xsmall',
                  maxWidth: '100%',
                }}
              >
                {(() => {
                  if (isOAuth) {
                    // A project card names its org; the org's own row already does.
                    return oauthItem?.id && org ? (
                      <>
                        <span>{org.name}</span>
                        {' · '}
                        <span>{planName}</span>
                      </>
                    ) : planName;
                  }
                  return (
                    <>
                      {id}
                      {' '}
                      {branch && ` (${branch})`}
                    </>
                  );
                })()}
              </Box>
              {isSyncBlocked && (
                <Box css={{ color: '$fgMuted', fontSize: '$xsmall' }} data-testid="storage-item-sync-blocked">
                  {t(isActive() ? 'planCantSyncConnected' : 'planCantSync')}
                </Box>
              )}
            </Stack>
          </Stack>
          {hasErrored && isActive() && (
            <Box
              css={{
                display: 'flex',
                flexDirection: 'row',
                color: '$dangerFg',
                gap: '$3',
                marginTop: '$3',
              }}
              data-testid="error-message"
            >
              <ExclamationTriangleIcon />
              {errorMessage}
            </Box>
          )}
        </Stack>
        <Box css={{ marginRight: '$1' }}>
          {isActive() ? (
            <Stack gap={2} align="center">
              {storageType.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH && (
                <TokenFormatBadge extended />
              )}
              <Badge>{t('active')}</Badge>
            </Stack>
          ) : (
            <Stack gap={2} align="center">
              <Button data-testid="button-storage-item-apply" variant="secondary" size="small" onClick={handleRestore} disabled={isSyncBlocked}>
                {t('apply')}
              </Button>
            </Stack>
          )}
        </Box>
        {!isOAuth && (
          <DropdownMenu>
            <DropdownMenu.Trigger asChild data-testid="storage-item-tools-dropdown">
              <IconButton icon={<DotsVerticalIcon />} variant="invisible" size="small" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content>
                <DropdownMenu.Item textValue={t('edit')} onSelect={onEdit}>
                  {t('edit')}
                </DropdownMenu.Item>
                <DropdownMenu.Item textValue={t('delete')} onSelect={handleDelete} css={{ color: '$dangerFg' }}>
                  {t('delete')}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu>
        )}
      </div>
      {isBitbucketWithAppPassword && (
        <Box
          css={{
            display: 'flex',
            alignItems: 'center',
            width: '100%',
            justifyContent: 'space-between',
            gap: '$2',
            marginTop: '$1',
            padding: '$1 $2',
            backgroundColor: '$bgWarning',
            borderRadius: '$small',
            border: '1px solid $borderWarning',
          }}
        >
          <Box
            css={{
              display: 'flex',
              alignItems: 'center',
              gap: '$2',
            }}
          >
            <ExclamationTriangleIcon
              style={{
                color: 'var(--colors-dangerFg',
              }}
            />
            <Box
              css={{
                fontSize: '$xsmall',
                color: '$dangerFg',
                fontWeight: '$sansMedium',
              }}
            >
              {t('providers.bitbucketMigration.appPasswordWarning')}
            </Box>
          </Box>
          {onMigrate && (
            <Button
              size="small"
              onClick={onMigrate}
            >
              {t('providers.bitbucketMigration.migrate')}
            </Button>
          )}
        </Box>
      )}
    </StyledStorageItem>
  );
};

export default StorageItem;
