/* eslint-disable jsx-a11y/label-has-associated-control */
import React, { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import {
  Heading, Button, Box, Stack, Dialog,
} from '@tokens-studio/ui';
import { track } from '@/utils/analytics';
import StorageItem from './StorageItem';
import EditStorageItemModal from './modals/EditStorageItemModal';
import CreateStorageItemModal from './modals/CreateStorageItemModal';
import { Dispatch } from '../store';
import {
  apiProvidersSelector, localApiStateSelector, storageTypeSelector, triggerMigrationEditSelector,
} from '@/selectors';
import { StorageProviderType } from '@/constants/StorageProviderType';
import useRemoteTokens from '../store/remoteTokens';
import { StorageTypeCredentials } from '@/types/StorageType';
import LocalStorageItem from './LocalStorageItem';
import { getProviderIcon } from '@/utils/getProviderIcon';
import { useAuthStore } from '@/app/store/useAuthStore';
import { canSyncWithStudio, isVariablesPlan } from '@/utils/tokensStudio/organizationAccess';
import { isTokensStudioOAuthType } from '@/utils/is';
import type { Organization } from '@/types/oauth';
import { StyledStorageItem } from './StyledStorageItem';

const SyncSettings = () => {
  const localApiState = useSelector(localApiStateSelector);
  const triggerMigrationEdit = useSelector(triggerMigrationEditSelector);

  const { t } = useTranslation(['storage']);

  const providers = useMemo(() => [
    {
      text: t('providers.url.title'),
      type: StorageProviderType.URL,
    },
    {
      text: t('providers.jsonbin.title'),
      type: StorageProviderType.JSONBIN,
    },
    {
      text: 'GitHub',
      type: StorageProviderType.GITHUB,
    },
    {
      text: 'GitLab',
      type: StorageProviderType.GITLAB,
    },
    {
      text: 'Azure DevOps',
      type: StorageProviderType.ADO,
    },
    {
      text: 'BitBucket',
      type: StorageProviderType.BITBUCKET,
    },
    {
      text: 'Supernova',
      type: StorageProviderType.SUPERNOVA,
    },
    {
      text: t('providers.generic.title'),
      type: StorageProviderType.GENERIC_VERSIONED_STORAGE,
    },
  ], [t]);

  const apiProviders = useSelector(apiProvidersSelector);
  const dispatch = useDispatch<Dispatch>();

  const {
    isAuthenticated, organizations, activeOrganizationId, pickedOrganizationId,
  } = useAuthStore();
  const storageType = useSelector(storageTypeSelector);
  const connectedStudio = isTokensStudioOAuthType(storageType) ? storageType : null;
  const connectedOrgId = connectedStudio?.orgId;

  // The org picked in Subscription this session (the active org without a pick), plus the one this file syncs with
  // when that is another org. Applying a card makes the file's org the active one, so the pick is what stays listed.
  const studioOrganizations = React.useMemo(() => {
    if (!isAuthenticated || !organizations?.length) return [];
    const listedOrgId = organizations.some((org) => org.id === pickedOrganizationId) ? pickedOrganizationId : activeOrganizationId;
    return organizations.filter((org) => org.id === listedOrgId || org.id === connectedOrgId);
  }, [isAuthenticated, organizations, activeOrganizationId, pickedOrganizationId, connectedOrgId]);

  // A Variables-plan org gets a notice instead of a provider row, unless this file is already connected to it:
  // then it keeps its (active) row so the connection stays visible.
  const isPlanNotice = React.useCallback(
    (org: Organization) => isVariablesPlan(org) && org.id !== connectedOrgId,
    [connectedOrgId],
  );

  // One card per project, like the entries of any other sync provider. An org whose plan can't sync gets a single
  // row that says so, or just the card of the project this file is already connected to.
  const studioProviders = React.useMemo(() => studioOrganizations
    .filter((org) => !isPlanNotice(org))
    .flatMap((org) => {
      const projectCard = (id: string, name: string) => ({
        provider: StorageProviderType.TOKENS_STUDIO_OAUTH,
        internalId: `tokens-studio-${org.id}`,
        name,
        orgId: org.id,
        id,
      } as StorageTypeCredentials);
      const projects = org.projects?.data ?? [];
      const connectedProjectId = connectedStudio?.orgId === org.id ? connectedStudio.id : undefined;
      const cards = projects
        .filter((project) => canSyncWithStudio(org) || project.id === connectedProjectId)
        .map((project) => projectCard(project.id, project.name));
      // The file's project stays visible even when the org's project list doesn't include it.
      if (connectedStudio && connectedProjectId && !projects.some((project) => project.id === connectedProjectId)) {
        // Older connections are stored under the org's name, which says nothing about the project.
        const storedName = connectedStudio.name && connectedStudio.name !== org.name ? connectedStudio.name : '';
        cards.push(projectCard(connectedProjectId, storedName || t('connectedProject')));
      }
      // One row for the org: its plan can't sync, or its projects aren't loaded yet and Apply loads them.
      return cards.length ? cards : [projectCard('', org.name)];
    }), [studioOrganizations, isPlanNotice, connectedStudio, t]);

  const variablesPlanOrganizations = React.useMemo(
    () => studioOrganizations.filter(isPlanNotice),
    [studioOrganizations, isPlanNotice],
  );

  const [open, setOpen] = React.useState(false);

  // Track when user opens the create new sync provider dialog
  React.useEffect(() => {
    if (open) {
      track('Create Sync Provider Dialog Opened', {
        source: 'sync-settings',
      });
    }
  }, [open]);

  const { fetchBranches } = useRemoteTokens();

  const [editStorageItemModalVisible, setShowEditStorageModalVisible] = React.useState(Boolean(localApiState.new));
  const [createStorageItemModalVisible, setShowCreateStorageModalVisible] = React.useState(false);
  const [storageProvider, setStorageProvider] = React.useState(localApiState.provider);

  const setLocalBranches = React.useCallback(
    async (provider: StorageTypeCredentials) => {
      const branches = await fetchBranches(provider);
      if (branches) {
        dispatch.branchState.setBranches(branches);
      }
    },
    [dispatch.branchState, fetchBranches],
  );

  // Handle migration trigger from AppContainer
  React.useEffect(() => {
    if (triggerMigrationEdit) {
      dispatch.uiState.setLocalApiState(triggerMigrationEdit);
      setShowEditStorageModalVisible(true);
      // Handle async branch fetching with error handling
      setLocalBranches(triggerMigrationEdit);
      // Clear the trigger
      dispatch.uiState.setTriggerMigrationEdit(null);
    }
  }, [triggerMigrationEdit, dispatch, setLocalBranches]);

  const handleEditClick = React.useCallback(
    (provider: any, migrating = false) => () => {
      track('Edit Credentials');
      dispatch.uiState.setLocalApiState({ ...provider, migrating });
      setShowEditStorageModalVisible(true);
      setLocalBranches(provider);
    },
    [dispatch.uiState, setLocalBranches],
  );

  const handleShowAddCredentials = React.useCallback((provider: StorageProviderType) => {
    track('Add Credentials', { provider });
    setShowCreateStorageModalVisible(true);
  }, []);

  const handleProviderClick = React.useCallback(
    (provider: StorageProviderType) => () => {
      setOpen(false);
      setStorageProvider(provider);
      handleShowAddCredentials(provider);
    },
    [handleShowAddCredentials],
  );

  const handleHideStorageModal = React.useCallback(() => {
    setShowEditStorageModalVisible(false);
  }, []);

  const handleHideAddCredentials = React.useCallback(() => {
    setShowCreateStorageModalVisible(false);
  }, []);

  return (
    <Box css={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
      {editStorageItemModalVisible && (
        <EditStorageItemModal
          isOpen={editStorageItemModalVisible}
          onClose={handleHideStorageModal}
          initialValue={localApiState}
          onSuccess={handleHideStorageModal}
        />
      )}
      {createStorageItemModalVisible && (
        <CreateStorageItemModal
          isOpen={createStorageItemModalVisible}
          onClose={handleHideAddCredentials}
          onSuccess={handleHideAddCredentials}
          storageProvider={storageProvider}
        />
      )}
      <Box css={{ padding: '0 $4' }}>
        <Stack gap={4} direction="column" align="start">
          <Stack direction="row" justify="between" align="center" css={{ width: '100%' }}>
            <Heading size="medium">{t('syncProviders')}</Heading>
            <Dialog modal open={open} onOpenChange={setOpen}>
              <Dialog.Trigger asChild>
                <Button variant="secondary" size="small" data-testid="add-storage-item-button">
                  {t('addNewSyncProvider')}
                </Button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay />
                <Dialog.Content className="content scroll-container">
                  <Heading>{t('addNewSyncProvider')}</Heading>

                  <Stack direction="column" gap={4}>
                    {
                      providers.map((provider) => (
                        <Stack direction="row" justify="between" align="center" key={provider.text}>
                          <Stack direction="column">
                            <Box css={{
                              color: '$fgDefault', display: 'inline-flex', gap: '$2', alignItems: 'center',
                            }}
                            >
                              <Box css={{ color: '$fgMuted' }}>{getProviderIcon(provider.type)}</Box>
                              {provider.text}
                            </Box>
                          </Stack>
                          <Button
                            key={provider.type}
                            onClick={handleProviderClick(provider.type)}
                            variant="secondary"
                            size="small"
                            data-testid={`add-${provider.text}-credential`}
                          >
                            {t('choose')}
                          </Button>
                        </Stack>
                      ))
                    }
                  </Stack>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog>
          </Stack>

          <Stack direction="column" gap={2} width="full" align="start">
            {studioProviders.map((item) => (
              <StorageItem
                key={`${item.internalId}-${item.id}`}
                onEdit={handleEditClick(item)}
                onMigrate={handleEditClick(item, true)}
                item={item}
              />
            ))}
            {variablesPlanOrganizations.map((org) => (
              <StyledStorageItem key={`tokens-studio-${org.id}`} active={false} data-testid={`studio-plan-notice-${org.id}`}>
                <Stack direction="row" gap={3} align="center">
                  <Box css={{ color: '$fgMuted' }}>{getProviderIcon(StorageProviderType.TOKENS_STUDIO_OAUTH)}</Box>
                  <Stack direction="column" gap={0}>
                    <Box css={{ fontSize: '$small', fontWeight: '$sansBold' }}>{org.name}</Box>
                    <Box css={{ color: '$fgMuted', fontSize: '$xsmall' }}>{t('variablesPlanCantSync')}</Box>
                  </Stack>
                </Stack>
              </StyledStorageItem>
            ))}
            <LocalStorageItem />
            {apiProviders.length > 0 && (
              <Box css={{
                width: '100%', height: '1px', backgroundColor: '$borderSubtle', margin: '$2 0',
              }}
              />
            )}
            {apiProviders.length > 0 && apiProviders.map((item) => (
              <StorageItem
                key={item?.internalId || `${item.provider}-${item.id}`}
                onEdit={handleEditClick(item)}
                onMigrate={handleEditClick(item, true)}
                item={item}
              />
            ))}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
};

export default SyncSettings;
