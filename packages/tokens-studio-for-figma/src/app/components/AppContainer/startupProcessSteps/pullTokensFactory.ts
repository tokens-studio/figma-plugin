import * as Sentry from '@sentry/react';
import { Store } from 'redux';
import type { ProcessCancelToken } from '@/hooks/useProcess/ProcessCancelToken';
import { INTERNAL_THEMES_NO_GROUP } from '../../../../constants/InternalTokenGroup';
import type { StartupMessage } from '@/types/AsyncMessages';
import type { Dispatch, RootState } from '@/app/store';
import { Tabs } from '@/constants/Tabs';
import { storageTypeSelector } from '@/selectors';
import { StorageProviderType, StorageTypeCredentials } from '@/types/StorageType';
import useConfirm from '@/app/hooks/useConfirm';
import isSameCredentials from '@/utils/isSameCredentials';
import { track } from '@/utils/analytics';
import { hasTokenValues } from '@/utils/hasTokenValues';
import { notifyToUI } from '@/plugin/notifiers';
import type useRemoteTokens from '@/app/store/remoteTokens';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { isGitProvider, isTokensStudioOAuthType } from '@/utils/is';
import { categorizeError } from '@/utils/error/categorizeError';

export function pullTokensFactory(
  store: Store<RootState>,
  dispatch: Dispatch,
  params: StartupMessage,
  useConfirmResult: ReturnType<typeof useConfirm>,
  useRemoteTokensResult: ReturnType<typeof useRemoteTokens>,
) {
  const activeTheme = typeof params.activeTheme === 'string' ? { [INTERNAL_THEMES_NO_GROUP]: params.activeTheme } : params.activeTheme;

  return async (cancelToken?: ProcessCancelToken) => {
    const storageType = storageTypeSelector(store.getState());
    const local = params.localTokenData;
    const hasLocalData = local && hasTokenValues(local.values);
    const loadLocal = () => {
      if (!local) return;
      if (local.tokenFormat) dispatch.tokenState.setTokenFormat(local.tokenFormat);
      dispatch.tokenState.setTokenData({ ...local, tokenFormat: local.tokenFormat ?? undefined, activeTheme });
    };

    if (storageType.provider === StorageProviderType.LOCAL || !Object.values(StorageProviderType).includes(storageType.provider)) {
      loadLocal();
      if (local) dispatch.tokenState.setEditProhibited(false);
      dispatch.uiState.setActiveTab(hasLocalData ? Tabs.TOKENS : Tabs.START);
      return;
    }

    // Studio writes immediately, so its local cache is never an unsaved edit.
    const recover = hasLocalData && local.checkForChanges && !isTokensStudioOAuthType(storageType)
      && await useConfirmResult.confirm({
        text: 'Recover local changes?',
        description: 'You have local changes unsaved to the remote storage.',
      });
    if (cancelToken?.signal.aborted) return;
    if (recover) loadLocal();

    let matchingSet = params.localApiProviders?.find((provider) => (
      isSameCredentials(provider, storageType)
    ));

    if (matchingSet) {
      matchingSet = {
        ...matchingSet,
        ...storageType,
        secret: matchingSet.secret,
      } as StorageTypeCredentials;
    }

    // Studio uses the live OAuth session instead of a stored secret.
    if (!matchingSet && isTokensStudioOAuthType(storageType) && params.oauthTokens) {
      matchingSet = { ...storageType, secret: params.oauthTokens.accessToken } as StorageTypeCredentials;
    }

    if (!matchingSet) {
      const { type, message, header } = categorizeError(
        new Error('No credentials configured'),
        {
          provider: storageType.provider,
          operation: 'pull',
          hasCredentials: false,
        },
      );
      dispatch.uiState.setLastError({ type, message, header });
      dispatch.uiState.setActiveTab(Tabs.START);
      return;
    }

    try {
      const isMultifile = isGitProvider(matchingSet) && 'filePath' in matchingSet && !matchingSet.filePath.endsWith('.json');
      track('Fetched from remote', { provider: matchingSet.provider, isMultifile });
      if (!matchingSet.internalId) {
        track('missingInternalId', { provider: matchingSet.provider });
      }

      if (isGitProvider(matchingSet) || isTokensStudioOAuthType(matchingSet)) {
        const branches = await useRemoteTokensResult.fetchBranches(matchingSet);
        if (cancelToken?.signal.aborted) return;
        if (branches) dispatch.branchState.setBranches(branches);
      }

      dispatch.uiState.setApiData(matchingSet);
      dispatch.uiState.setLocalApiState(matchingSet);
      dispatch.uiState.setLastError(null);
      // we don't want to update nodes if we're pulling from remote
      dispatch.tokenState.setActiveTheme({ newActiveTheme: activeTheme || {}, shouldUpdateNodes: false });
      dispatch.tokenState.setCollapsedTokenSets(params.localTokenData?.collapsedTokenSets || []);

      const remoteData = await useRemoteTokensResult.pullTokens({
        context: matchingSet,
        activeTheme,
        usedTokenSet: params.localTokenData?.usedTokenSet,
        collapsedTokenSets: params.localTokenData?.collapsedTokenSets,
        updateLocalTokens: !recover,
        signal: cancelToken?.signal,
      });

      if (cancelToken?.signal.aborted) return;
      if (recover) {
        dispatch.uiState.setActiveTab(Tabs.TOKENS);
        return;
      }
      if (!remoteData) {
        notifyToUI('Failed to fetch tokens from remote storage', { error: true });
        dispatch.uiState.setActiveTab(Tabs.START);
        return;
      }
      if (remoteData.status === 'failure') {
        const {
          errorType, errorMessage, errorHeader, errorCode,
        } = remoteData;
        dispatch.uiState.setLastError({
          type: errorType || 'other', message: errorMessage, header: errorHeader, code: errorCode,
        });
        notifyToUI(errorMessage, { error: true });
        dispatch.uiState.setActiveTab(Tabs.START);
        return;
      }
      dispatch.uiState.setLastError(null);
      dispatch.uiState.setActiveTab(Tabs.TOKENS);
    } catch (err) {
      if (cancelToken?.signal.aborted) return;
      console.error(err);
      Sentry.captureException(err);
      dispatch.uiState.setActiveTab(Tabs.START);
      dispatch.uiState.completeJob(BackgroundJobs.UI_PULLTOKENS);

      const { type, message, header } = categorizeError(err, {
        provider: matchingSet.provider,
        operation: 'pull',
        hasCredentials: true,
      });
      dispatch.uiState.setLastError({ type, message, header });
      notifyToUI(message, { error: true });
    }
  };
}
