import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useMemo } from 'react';
import compact from 'just-compact';
import { documentSettings } from '@/core/formats/document';
import { useGitProvider } from './providers/useGitProvider';
import { isGitProvider } from '@/utils/is';
import { track } from '@/utils/analytics';
import { useJSONbin } from './providers/jsonbin';
import useURL from './providers/url';
import { Dispatch } from '../store';
import useStorage from './useStorage';
import { useSupernova } from './providers/supernova';
import useFile from '@/app/store/providers/file';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import {
  remoteDataSelector, activeTabSelector, apiSelector, themesListSelector, tokensSelector, activeThemeSelector, usedTokenSetSelector,
} from '@/selectors';
import { ThemeObject, UsedTokenSetsMap } from '@/types';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { StorageTypeCredentials, StorageTypeFormValues } from '@/types/StorageType';
import { useGenericVersionedStorage } from './providers/generic/versionedStorage';
import { RemoteResponseData, RemoteResponseStatus } from '@/types/RemoteResponseData';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { ErrorMessages } from '@/constants/ErrorMessages';
import { applyTokenSetOrder } from '@/utils/tokenset';
import { isEqual } from '@/utils/isEqual';
import { categorizeError } from '@/utils/error/categorizeError';
import usePullDialog from '../hooks/usePullDialog';
import { Tabs } from '@/constants/Tabs';
import { useTokensStudioOAuth } from './providers/tokens-studio';
import { notifyToUI } from '@/plugin/notifiers';
import { BITBUCKET_SECURITY_NOTICE_MAX_VIEWS } from '@/constants/BitbucketSecurityNotice';
import { savesNewBitbucketApiToken } from '@/utils/bitbucketSecurityNotice';
import { apiProvidersSelector } from '@/selectors/fields';

export type PushOverrides = { branch: string; commitMessage: string };

type PullTokensOptions = {
  context?: StorageTypeCredentials;
  usedTokenSet?: UsedTokenSetsMap | null;
  activeTheme?: Record<string, string>;
  collapsedTokenSets?: string[] | null;
  updateLocalTokens?: boolean;
  skipConfirmation?: boolean;
  signal?: AbortSignal;
};

// @TODO typings and hooks

export default function useRemoteTokens() {
  const dispatch = useDispatch<Dispatch>();
  const api = useSelector(apiSelector);
  const documentFormat = useSelector(tokenFormatSelector);
  const previousRemote = useSelector(remoteDataSelector);
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
  const activeTab = useSelector(activeTabSelector);
  const apiProviders = useSelector(apiProvidersSelector);
  const currentActiveTheme = useSelector(activeThemeSelector);
  const currentUsedTokenSet = useSelector(usedTokenSetSelector);
  const { showPullDialog, closePullDialog, showPullDialogError } = usePullDialog();

  const { setStorageType } = useStorage();
  const { pullTokensFromJSONBin, addJSONBinCredentials, createNewJSONBin } = useJSONbin();
  const { addGenericVersionedCredentials, pullTokensFromGenericVersionedStorage, createNewGenericVersionedStorage } = useGenericVersionedStorage();
  const {
    addCredentials: addGitCredentials,
    sync: syncGit,
    pull: pullGit,
    push: pushGit,
    fetchBranches: fetchGitBranches,
    createBranch: createGitBranch,
    checkRemoteChange: checkGitChange,
  } = useGitProvider();
  const {
    addNewSupernovaCredentials, syncTokensWithSupernova, pushTokensToSupernova, pullTokensFromSupernova,
  } = useSupernova();
  const {
    syncTokensWithTokensStudioOAuth,
    pullTokensFromTokensStudioOAuth,
    fetchBranchesForTokensStudio,
    pushTokensToTokensStudioOAuth,
  } = useTokensStudioOAuth();
  const { pullTokensFromURL } = useURL();
  const { readTokensFromFileOrDirectory } = useFile();

  const pullTokens = useCallback(
    async ({
      context = api,
      usedTokenSet = currentUsedTokenSet,
      activeTheme = currentActiveTheme,
      collapsedTokenSets,
      updateLocalTokens = false,
      skipConfirmation = false,
      signal,
    }: PullTokensOptions) => {
      if (signal?.aborted) return null;
      const previousFormat = documentFormat;
      let remoteData: RemoteResponseData<unknown> | null = null;

      try {
        switch (context.provider) {
          case StorageProviderType.JSONBIN: {
            remoteData = await pullTokensFromJSONBin(context);
            break;
          }
          case StorageProviderType.GENERIC_VERSIONED_STORAGE: {
            remoteData = await pullTokensFromGenericVersionedStorage(context);
            break;
          }
          case StorageProviderType.GITHUB:
          case StorageProviderType.GITLAB:
          case StorageProviderType.BITBUCKET:
          case StorageProviderType.ADO: {
            remoteData = await pullGit(context);
            break;
          }
          case StorageProviderType.URL: {
            remoteData = await pullTokensFromURL(context, false);
            break;
          }
          case StorageProviderType.SUPERNOVA: {
            remoteData = await pullTokensFromSupernova(context);
            break;
          }
          case StorageProviderType.TOKENS_STUDIO_OAUTH: {
            remoteData = await pullTokensFromTokensStudioOAuth(context as any);
            if (!signal?.aborted) dispatch.tokenState.setTokenFormat(TokenFormatOptions.DTCG);
            break;
          }
          default:
            throw new Error('Not implemented');
        }
      } catch (err) {
        console.error('Error pulling tokens:', err);
        const { type, message, header } = categorizeError(err, {
          provider: context.provider,
          operation: 'pull',
          hasCredentials: true,
        });
        // Create a failure response for the error
        remoteData = {
          status: 'failure',
          errorMessage: message,
          errorType: type,
          errorHeader: header,
        } as RemoteResponseData<unknown>;
      }

      // Handle errors - show error dialog and set error state
      if (signal?.aborted || remoteData === null) {
        return null;
      }

      if (remoteData?.status === 'failure') {
        const type = remoteData.errorType || 'other';
        const message = remoteData.errorMessage;
        const header = remoteData.errorHeader;
        const code = remoteData.errorCode;
        dispatch.uiState.setLastError({
          type, message, header, code,
        });
        showPullDialogError();
        return remoteData;
      }

      if (remoteData?.status === 'success') {
        dispatch.tokenState.setRemoteData({
          tokens: remoteData.tokens,
          themes: remoteData.themes,
          metadata: remoteData.metadata,
          ...documentSettings(remoteData),
          ...(remoteData.tokenFormat && { tokenFormat: remoteData.tokenFormat }),
        });
        const detectedFormat = remoteData.tokenFormat ?? documentFormat;
        const { tokens: remoteTokens, themes: syncedThemes, formats } = remoteData;
        const markSynced = () => {
          dispatch.uiState.setHasRemoteChange(false);
          dispatch.tokenState.setLastSyncedState(JSON.stringify(compact([remoteTokens, syncedThemes, detectedFormat]), null, 2));
          if (!formats && activeTab !== Tabs.LOADING && updateLocalTokens) dispatch.tokenState.setTokenFormat(detectedFormat);
        };
        const git = isGitProvider(context);
        let declinedPull = false;
        if (activeTab === Tabs.LOADING || !isEqual(tokens, remoteData.tokens) || !isEqual(themes, remoteData.themes)
          || !isEqual(previousRemote.groups, remoteData.groups) || !isEqual(previousRemote.formats, remoteData.formats)
          || (remoteData.tokenFormat && remoteData.tokenFormat !== previousFormat)) {
          let shouldOverride = false;
          if (activeTab !== Tabs.LOADING && !skipConfirmation) {
            dispatch.tokenState.setChangedState({
              tokens: remoteData.tokens,
              themes: remoteData.themes,
            });
            shouldOverride = !!(await showPullDialog());
            if (signal?.aborted) {
              dispatch.tokenState.setRemoteData(previousRemote);
              dispatch.tokenState.resetChangedState();
              closePullDialog();
              return null;
            }
            declinedPull = !shouldOverride;
          }
          if (shouldOverride || activeTab === Tabs.LOADING || skipConfirmation) {
            switch (context.provider) {
              case StorageProviderType.GITHUB: {
                dispatch.uiState.setApiData({
                  ...context,
                  ...(remoteData.commitSha ? { commitSha: remoteData.commitSha } : {}),
                });
                break;
              }
              case StorageProviderType.GITLAB: {
                dispatch.uiState.setApiData({
                  ...context,
                  ...(remoteData.commitDate ? { commitDate: remoteData.commitDate } : {}),
                });
                break;
              }
              case StorageProviderType.TOKENS_STUDIO_OAUTH: {
                dispatch.tokenState.setTokenSetMetadata(remoteData.metadata?.tokenSetsData ?? {});
                if (remoteData.metadata?.changeSetId) {
                  // In-session only: updateCredentials early-returns for OAuth
                  // (see src/utils/credentials.ts), so we can't persist the
                  // changeSetId to Figma pluginData here. After a plugin reload
                  // the credentials come back without it and the first push
                  // trips the "no changeSetId" guard in pushToTokensStudioOAuth.
                  // Re-selecting the branch resolves a fresh changeSetId.
                  dispatch.uiState.setApiData({
                    ...context,
                    changeSetId: remoteData.metadata.changeSetId,
                  });
                }
                break;
              }
              default:
                break;
            }
            const remoteThemes: ThemeObject[] = remoteData.themes || [];
            // remove those active themes that are no longer present in remoteThemes
            const filteredThemes = activeTheme
              ? Object.keys(activeTheme).reduce((acc, key) => {
                if (remoteThemes.find((theme) => theme.id === activeTheme[key])) {
                  acc[key] = activeTheme[key];
                }
                return acc;
              }, {} as Record<string, string>)
              : {};

            if (updateLocalTokens || shouldOverride) {
              dispatch.tokenState.setTokenData({
                values: remoteData.tokens,
                ...(remoteData.tokenFormat && { tokenFormat: remoteData.tokenFormat }),
                ...documentSettings(remoteData),
                themes: remoteData.themes,
                activeTheme: filteredThemes,
                usedTokenSet: usedTokenSet ?? {},
                hasChangedRemote: true,
              });

              dispatch.tokenState.setCollapsedTokenSets(collapsedTokenSets || []);
            }
            track('Launched with token sets', {
              count: Object.keys(remoteData.tokens).length,
              setNames: Object.keys(remoteData.tokens),
            });
          }
        }
        // The pull dialog previews remoteData. A declined preview must never
        // become the accepted base for a subsequent push.
        if (declinedPull) {
          dispatch.tokenState.setRemoteData(previousRemote);
          if (git) dispatch.uiState.setHasRemoteChange(true);
        } else {
          if (context.provider === StorageProviderType.URL) {
            dispatch.uiState.setProjectURL(context.id);
            dispatch.tokenState.setEditProhibited(true);
          }
          markSynced();
        }
      }
      try {
        if (remoteData?.status === 'success') {
          const setCount = Object.keys(remoteData.tokens).length;
          const tokensCount = Object.values(remoteData.tokens).reduce((acc, set) => acc + set.length, 0);
          const themeCount = Object.keys(remoteData.themes).length;
          const tokenFormat = remoteData.tokenFormat ?? documentFormat;
          track('pullTokens', {
            provider: context.provider,
            setCount,
            tokensCount,
            themeCount,
            tokenFormat,
          });
        } else {
          track('pullTokens failure', { provider: context.provider });
        }
      } catch (e) {
        console.error(e);
      }

      dispatch.tokenState.resetChangedState();
      closePullDialog();
      return remoteData;
    },
    [
      tokens,
      themes,
      activeTab,
      currentActiveTheme,
      currentUsedTokenSet,
      dispatch,
      api,
      pullTokensFromGenericVersionedStorage,
      pullGit,
      previousRemote,
      documentFormat,
      pullTokensFromJSONBin,
      pullTokensFromURL,
      showPullDialog,
      showPullDialogError,
      closePullDialog,
      pullTokensFromSupernova,
      pullTokensFromTokensStudioOAuth,
    ],
  );

  const restoreStoredProvider = useCallback(
    async (context: StorageTypeCredentials) => {
      track('restoreStoredProvider', { provider: context.provider });
      dispatch.uiState.setLocalApiState(context);
      dispatch.uiState.setApiData(context);
      dispatch.tokenState.setEditProhibited(false);
      setStorageType({ provider: context, shouldSetInDocument: true });
      let content: RemoteResponseData | null = null;
      switch (context.provider) {
        case StorageProviderType.GITHUB:
        case StorageProviderType.GITLAB:
        case StorageProviderType.BITBUCKET:
        case StorageProviderType.ADO: {
          content = await syncGit(context);
          break;
        }
        case StorageProviderType.SUPERNOVA: {
          content = await syncTokensWithSupernova(context);
          break;
        }
        case StorageProviderType.TOKENS_STUDIO_OAUTH: {
          content = await syncTokensWithTokensStudioOAuth(context as any);
          dispatch.tokenState.setTokenFormat(TokenFormatOptions.DTCG);
          break;
        }
        default:
          content = await pullTokens({ context });
      }
      if (content?.status === 'failure') {
        return {
          status: 'failure',
          errorMessage: content?.errorMessage,
        };
      }
      if (content) {
        return {
          status: 'success',
        };
      }
      return {
        status: 'failure',
        errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
      };
    },
    [
      dispatch,
      setStorageType,
      pullTokens,
      syncGit,
      syncTokensWithSupernova,
      syncTokensWithTokensStudioOAuth,
    ],
  );

  const pushTokens = useCallback(
    async ({ context = api, overrides, format }: { context?: StorageTypeCredentials; overrides?: PushOverrides; format?: TokenFormatOptions } = {}) => {
      const isFolder = 'filePath' in context && !context.filePath?.endsWith('.json');
      let pushResult;
      switch (context.provider) {
        case StorageProviderType.GITHUB:
        case StorageProviderType.GITLAB:
        case StorageProviderType.BITBUCKET:
        case StorageProviderType.ADO: {
          pushResult = await pushGit(context, context.provider === StorageProviderType.GITHUB ? overrides : undefined, format);
          break;
        }
        case StorageProviderType.SUPERNOVA: {
          pushResult = await pushTokensToSupernova(context);
          break;
        }
        case StorageProviderType.TOKENS_STUDIO_OAUTH: {
          pushResult = await pushTokensToTokensStudioOAuth(context as any);
          break;
        }
        default:
          throw new Error('Not implemented');
      }
      try {
        if (pushResult?.status === 'success') {
          const setCount = Object.keys(tokens).length;
          const tokensCount = Object.values(tokens).reduce((acc, set) => acc + set.length, 0);
          const themeCount = Object.keys(themes).length;
          const tokenFormat = format ?? documentFormat;
          track('pushTokens', {
            provider: context.provider,
            isFolder,
            setCount,
            tokensCount,
            themeCount,
            tokenFormat,
          });
        } else {
          track('pushTokens failure', { provider: context.provider, isFolder });
        }
      } catch (e) {
        console.error(e);
      }
      if (pushResult.status && pushResult.status === 'failure') {
        notifyToUI(pushResult.errorMessage, { error: true });
      }
    },
    [
      api,
      pushGit,
      documentFormat,
      pushTokensToSupernova,
      pushTokensToTokensStudioOAuth,
      tokens,
      themes,
    ],
  );

  const addNewProviderItem = useCallback(
    async (credentials: StorageTypeFormValues<false>): Promise<RemoteResponseStatus> => {
      // Checked before saving, while the saved syncs still hold the old token.
      const replacesBitbucketApiToken = savesNewBitbucketApiToken(credentials, apiProviders);
      let content: RemoteResponseData | null = null;
      switch (credentials.provider) {
        case StorageProviderType.JSONBIN: {
          if (credentials.id) {
            content = await addJSONBinCredentials(credentials);
          } else {
            const id = await createNewJSONBin(credentials);
            if (id) {
              credentials.id = id;
              return {
                status: 'success',
              };
            }
            return {
              status: 'failure',
              errorMessage: ErrorMessages.JSONBIN_CREATE_ERROR,
            };
          }
          break;
        }
        case StorageProviderType.GENERIC_VERSIONED_STORAGE: {
          if (credentials.id) {
            content = await addGenericVersionedCredentials(credentials);
          } else {
            const id = await createNewGenericVersionedStorage(credentials);
            if (id) {
              credentials.id = id;
              return {
                status: 'success',
              };
            }
          }
          break;
        }
        case StorageProviderType.GITHUB:
        case StorageProviderType.GITLAB:
        case StorageProviderType.BITBUCKET:
        case StorageProviderType.ADO: {
          content = await addGitCredentials(credentials);
          break;
        }
        case StorageProviderType.URL: {
          content = await pullTokensFromURL(credentials);
          break;
        }
        case StorageProviderType.SUPERNOVA: {
          content = await addNewSupernovaCredentials(credentials);
          break;
        }
        case StorageProviderType.TOKENS_STUDIO_OAUTH: {
          content = await syncTokensWithTokensStudioOAuth(credentials as any);
          break;
        }
        default:
          throw new Error('Not implemented');
      }
      if (content?.status === 'failure') {
        return {
          status: 'failure',
          errorMessage: content?.errorMessage,
        };
      }
      if (content) {
        dispatch.uiState.setLocalApiState(credentials as StorageTypeCredentials); // in JSONBIN the ID can technically be omitted, but this function handles this by creating a new JSONBin and assigning the ID
        dispatch.uiState.setApiData(credentials as StorageTypeCredentials);
        setStorageType({ provider: credentials as StorageTypeCredentials, shouldSetInDocument: true });
        if (replacesBitbucketApiToken) {
          // A new or replaced Bitbucket API token was saved on this version: the security notice is no longer needed.
          dispatch.settings.setBitbucketSecurityNoticeViews2026(BITBUCKET_SECURITY_NOTICE_MAX_VIEWS);
        }
        return {
          status: 'success',
        };
      }
      return {
        status: 'failure',
        errorMessage: ErrorMessages.GENERAL_CONNECTION_ERROR,
      };
    },
    [
      dispatch,
      apiProviders,
      addJSONBinCredentials,
      addGenericVersionedCredentials,
      addGitCredentials,
      addNewSupernovaCredentials,
      syncTokensWithTokensStudioOAuth,
      createNewJSONBin,
      createNewGenericVersionedStorage,
      pullTokensFromURL,
      setStorageType,
    ],
  );

  const addNewBranch = useCallback(
    async (context: StorageTypeCredentials, branch: string, source?: string) => {
      let newBranchCreated = false;
      switch (context.provider) {
        case StorageProviderType.GITHUB:
        case StorageProviderType.GITLAB:
        case StorageProviderType.BITBUCKET:
        case StorageProviderType.ADO: {
          newBranchCreated = await createGitBranch(context, branch, source);
          break;
        }
        default:
          throw new Error('Not implemented');
      }
      return newBranchCreated;
    },
    [createGitBranch],
  );

  const fetchBranches = useCallback(
    async (context: StorageTypeCredentials) => {
      switch (context.provider) {
        case StorageProviderType.GITHUB:
        case StorageProviderType.GITLAB:
        case StorageProviderType.BITBUCKET:
        case StorageProviderType.ADO:
          return fetchGitBranches(context);
        case StorageProviderType.TOKENS_STUDIO_OAUTH:
          return fetchBranchesForTokensStudio(context as any);
        default:
          return null;
      }
    },
    [fetchGitBranches, fetchBranchesForTokensStudio],
  );

  const deleteProvider = useCallback((provider: any) => {
    AsyncMessageChannel.ReactInstance.message({
      type: AsyncMessageTypes.REMOVE_SINGLE_CREDENTIAL,
      context: provider,
    });
  }, []);

  const fetchTokensFromFileOrDirectory = useCallback(
    async ({
      files,
      usedTokenSet,
      activeTheme,
    }: {
      files: FileList | null;
      usedTokenSet?: UsedTokenSetsMap;
      activeTheme?: Record<string, string>;
    }) => {
      track('fetchTokensFromFileOrDirectory');
      dispatch.uiState.startJob({ name: BackgroundJobs.UI_FETCHTOKENSFROMFILE });

      if (files && files.length > 0) {
        const remoteData = await readTokensFromFileOrDirectory(files);

        if (remoteData?.status === 'success') {
          const sortedTokens = applyTokenSetOrder(
            remoteData.tokens,
            remoteData.metadata?.tokenSetOrder ?? Object.keys(remoteData.tokens),
          );

          dispatch.tokenState.setTokenData({
            values: sortedTokens,
            ...(remoteData.tokenFormat && { tokenFormat: remoteData.tokenFormat }),
            ...documentSettings(remoteData),
            themes: remoteData.themes,
            activeTheme: activeTheme ?? {},
            usedTokenSet: usedTokenSet ?? {},
            shouldUpdate: true,
          });
          track('Launched with token sets', {
            count: Object.keys(remoteData.tokens).length,
            setNames: Object.keys(remoteData.tokens),
          });
        }
        dispatch.uiState.completeJob(BackgroundJobs.UI_FETCHTOKENSFROMFILE);
        return remoteData;
      }
      return null;
    },
    [dispatch, readTokensFromFileOrDirectory],
  );

  const checkRemoteChange = useCallback(
    async (context: StorageTypeCredentials = api): Promise<boolean> => {
      const hasChange = context?.provider === StorageProviderType.GITHUB || context?.provider === StorageProviderType.GITLAB
        ? await checkGitChange(context)
        : false;
      // A missed or unavailable revision cannot clear an earlier warning.
      // An accepted pull or a verified push clears it.
      if (hasChange || !context || !isGitProvider(context)) dispatch.uiState.setHasRemoteChange(hasChange);
      return hasChange;
    },
    [api, checkGitChange, dispatch.uiState],
  );

  const restoreProviderWithAutoPull = useCallback(
    async (context: StorageTypeCredentials) => {
      track('restoreProviderWithAutoPull', { provider: context.provider });
      dispatch.uiState.setLocalApiState(context);
      dispatch.uiState.setApiData(context);
      dispatch.tokenState.setEditProhibited(false);
      setStorageType({ provider: context, shouldSetInDocument: true });

      // Pull tokens automatically without user confirmation
      await pullTokens({
        context,
        updateLocalTokens: true,
        usedTokenSet: {},
        activeTheme: {},
        collapsedTokenSets: [],
        skipConfirmation: true,
      });

      // Switch to tokens tab after successful load
      dispatch.uiState.setActiveTab(Tabs.TOKENS);

      return {
        status: 'success',
      };
    },
    [dispatch, setStorageType, pullTokens],
  );

  return useMemo(
    () => ({
      restoreStoredProvider,
      restoreProviderWithAutoPull,
      deleteProvider,
      pullTokens,
      pushTokens,
      addNewProviderItem,
      fetchBranches,
      addNewBranch,
      fetchTokensFromFileOrDirectory,
      checkRemoteChange,
    }),
    [
      restoreStoredProvider,
      restoreProviderWithAutoPull,
      deleteProvider,
      pullTokens,
      pushTokens,
      addNewProviderItem,
      fetchBranches,
      addNewBranch,
      fetchTokensFromFileOrDirectory,
      checkRemoteChange,
    ],
  );
}
