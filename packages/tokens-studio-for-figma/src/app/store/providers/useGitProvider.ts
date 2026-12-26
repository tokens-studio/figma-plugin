import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useEffect } from 'react';
import compact from 'just-compact';
import { Dispatch } from '@/app/store';
import useConfirm from '@/app/hooks/useConfirm';
import usePushDialog from '@/app/hooks/usePushDialog';
import { useIsProUser } from '@/app/hooks/useIsProUser';
import { notifyToUI } from '@/plugin/notifiers';
import {
  activeThemeSelector, storeTokenIdInJsonEditorSelector, localApiStateSelector, themesListSelector, tokensSelector, usedTokenSetSelector,
} from '@/selectors';
import { useChangedState } from '@/hooks/useChangedState';
import { isEqual } from '@/utils/isEqual';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { RemoteResponseData } from '@/types/RemoteResponseData';
import { ErrorMessages } from '@/constants/ErrorMessages';
import { applyTokenSetOrder } from '@/utils/tokenset';
import type { PushOverrides } from '../remoteTokens';
import { categorizeError } from '@/utils/error/categorizeError';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import removeIdPropertyFromTokens from '@/utils/removeIdPropertyFromTokens';
import {
  createGitClient, GitClient, GitCredentials, gitNames, readRevision,
} from './gitClient';

function failure(errorMessage: string) {
  return { status: 'failure', errorMessage } as const;
}

function isUnauthorized(error: unknown) {
  return error instanceof Error && error.message === 'BITBUCKET_UNAUTHORIZED';
}

// GitLab and Azure support creating a branch from the previous sync branch.
// They also restore that branch and path if a push is cancelled.
function supportsPreviousBranch(context: GitCredentials) {
  return context.provider === StorageProviderType.GITLAB || context.provider === StorageProviderType.ADO;
}

export function useGitProvider() {
  const tokens = useSelector(tokensSelector);
  const activeTheme = useSelector(activeThemeSelector);
  const themes = useSelector(themesListSelector);
  const localApiState = useSelector(localApiStateSelector);
  const usedTokenSet = useSelector(usedTokenSetSelector);
  const storeTokenIdInJsonEditor = useSelector(storeTokenIdInJsonEditorSelector);
  const { changedPushState } = useChangedState();
  const isProUser = useIsProUser();
  const dispatch = useDispatch<Dispatch>();
  const { confirm } = useConfirm();
  const { pushDialog, closePushDialog } = usePushDialog();

  const checkAccess = useCallback(async (client: GitClient, provider: GitCredentials['provider']) => {
    try {
      dispatch.tokenState.setEditProhibited(!await client.canWrite());
    } catch (error) {
      if (provider !== StorageProviderType.BITBUCKET || isUnauthorized(error)) throw error;
      dispatch.tokenState.setEditProhibited(true);
    }
  }, [dispatch]);

  // A license can be validated after startup.
  useEffect(() => {
    if (isProUser && localApiState?.provider in gitNames && 'id' in localApiState && localApiState.id) {
      const context = localApiState as GitCredentials;
      createGitClient(context, isProUser).then((client) => checkAccess(client, context.provider));
    }
  }, [checkAccess, isProUser, localApiState]);

  const push = useCallback(async (context: GitCredentials, overrides?: PushOverrides): Promise<RemoteResponseData> => {
    const client = await createGitClient(context, isProUser);
    dispatch.uiState.setLocalApiState({ ...context });
    const settings = await pushDialog({ state: 'initial', overrides });
    if (!settings) {
      return supportsPreviousBranch(context)
        ? failure('Push to remote cancelled!')
        : {
          status: 'success', tokens, themes, metadata: {},
        };
    }

    const { commitMessage, customBranch } = settings;
    try {
      if (customBranch) client.selectBranch(customBranch);
      const data = { tokens, themes, metadata: { tokenSetOrder: Object.keys(tokens) } };
      const options = { commitMessage, storeTokenIdInJsonEditor };
      const multiFile = isProUser && context.filePath && !context.filePath.endsWith('.json');
      const hasChanges = Object.keys(changedPushState.tokens).length || changedPushState.themes.length
        || changedPushState.metadata || changedPushState.tokenSetChanges;
      if ('saveOptimized' in client && multiFile && hasChanges) {
        await client.saveOptimized(data, options, { ...changedPushState, metadata: changedPushState.metadata || null });
      } else {
        await client.save(data, options);
      }

      const revision = await readRevision(client);
      dispatch.uiState.setLocalApiState({ ...localApiState, branch: customBranch } as GitCredentials);
      dispatch.uiState.setApiData({ ...context, branch: customBranch, ...revision });
      dispatch.tokenState.setTokenData({
        values: tokens, themes, usedTokenSet, activeTheme, hasChangedRemote: true,
      });
      dispatch.tokenState.setRemoteData(data);
      if (supportsPreviousBranch(context)) dispatch.branchState.setBranches(await client.fetchBranches());
      dispatch.tokenState.setLastSyncedState(JSON.stringify(compact([removeIdPropertyFromTokens(tokens), themes, TokenFormat.format]), null, 2));
      pushDialog({ state: 'success' });
      return {
        status: 'success', tokens, themes, ...(context.provider === StorageProviderType.GITLAB ? { metadata: {} } : {}),
      };
    } catch (error) {
      closePushDialog();
      if (error instanceof Error && (error.message === ErrorMessages.GIT_MULTIFILE_PERMISSION_ERROR
        || context.provider === StorageProviderType.GITLAB || (context.provider === StorageProviderType.ADO && error.message))) {
        return failure(error.message);
      }
      return failure(categorizeError(error, { provider: context.provider, operation: 'push', hasCredentials: true }).message);
    }
  }, [isProUser, dispatch, pushDialog, closePushDialog, tokens, themes, localApiState, usedTokenSet, activeTheme, changedPushState, storeTokenIdInJsonEditor]);

  const pull = useCallback(async (context: GitCredentials): Promise<RemoteResponseData | null> => {
    const client = await createGitClient(context, isProUser);
    await checkAccess(client, context.provider);
    try {
      const content = await client.retrieve();
      if (!content) return null;
      if (content.status === 'failure') return failure(content.errorMessage);
      return {
        ...content,
        tokens: applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder ?? Object.keys(content.tokens)),
        ...await readRevision(client),
      };
    } catch (error) {
      return failure(categorizeError(error, { provider: context.provider, operation: 'pull', hasCredentials: true }).message);
    }
  }, [checkAccess, isProUser]);

  const sync = useCallback(async (context: GitCredentials): Promise<RemoteResponseData> => {
    const { provider } = context;
    try {
      const client = await createGitClient(context, isProUser);
      const branches = await client.fetchBranches();
      dispatch.branchState.setBranches(branches);
      if (!branches?.length) return failure(ErrorMessages.EMPTY_BRANCH_ERROR);

      await checkAccess(client, provider);
      const content = await client.retrieve();
      if (!content) return await push(context);
      if (content.status === 'failure') return failure(content.errorMessage);

      const order = Object.keys(tokens);
      if (isEqual(content.tokens, tokens) && isEqual(content.themes, themes)
        && isEqual(content.metadata?.tokenSetOrder ?? order, order)) return content;

      const confirmed = await confirm({
        text: `Pull from ${provider === StorageProviderType.ADO ? 'Ado' : gitNames[provider]}?`,
        description: 'Your repo already contains tokens, do you want to pull these now?',
      });
      if (!confirmed) return content;

      const revision = await readRevision(client);
      const values = applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder);
      dispatch.tokenState.setTokenData({
        values,
        themes: content.themes,
        activeTheme,
        usedTokenSet,
        ...(provider !== StorageProviderType.BITBUCKET && { hasChangedRemote: true }),
      });
      dispatch.tokenState.setRemoteData({ tokens: values, themes: content.themes, metadata: content.metadata });
      const tracksRevision = provider === StorageProviderType.GITHUB || provider === StorageProviderType.GITLAB;
      const snapshot = tracksRevision ? content.tokens : values;
      dispatch.tokenState.setLastSyncedState(JSON.stringify(compact([snapshot, content.themes, TokenFormat.format]), null, 2));
      dispatch.tokenState.setCollapsedTokenSets([]);
      if (tracksRevision) dispatch.uiState.setApiData({ ...context, ...revision });
      notifyToUI(`Pulled tokens from ${gitNames[provider]}`);
      return content;
    } catch (error) {
      if (provider === StorageProviderType.BITBUCKET && isUnauthorized(error)) {
        notifyToUI(ErrorMessages.BITBUCKET_CREDENTIAL_ERROR, { error: true });
        return failure(ErrorMessages.BITBUCKET_CREDENTIAL_ERROR);
      }
      const { type, message } = categorizeError(error, { provider, operation: 'sync', hasCredentials: true });
      const parsing = type === 'parsing' && (provider === StorageProviderType.GITHUB || provider === StorageProviderType.GITLAB);
      notifyToUI(parsing ? 'Failed to parse token file - check JSON format' : message, { error: true });
      return failure(message);
    }
  }, [isProUser, dispatch, checkAccess, push, tokens, themes, confirm, activeTheme, usedTokenSet]);

  const addCredentials = useCallback(async (credentials: GitCredentials) => {
    const branch = 'branch' in localApiState ? localApiState.branch : undefined;
    const filePath = 'filePath' in localApiState ? localApiState.filePath : undefined;
    const context = supportsPreviousBranch(credentials) && branch !== credentials.branch
      ? { ...credentials, previousSourceBranch: branch } : credentials;
    const data = await sync(context);
    if (data.status === 'failure') {
      if (supportsPreviousBranch(context)) dispatch.uiState.setLocalApiState({ ...context, branch, filePath });
      return data;
    }
    AsyncMessageChannel.ReactInstance.message({ type: AsyncMessageTypes.CREDENTIALS, credential: context });
    if (!data.tokens) notifyToUI('No tokens stored on remote');
    return data;
  }, [dispatch, localApiState, sync]);

  const fetchBranches = useCallback(async (context: GitCredentials) => {
    try {
      const client = await createGitClient(context, isProUser);
      return await client.fetchBranches();
    } catch (error) {
      if (context.provider !== StorageProviderType.BITBUCKET || isUnauthorized(error)) throw error;
      return [];
    }
  }, [isProUser]);

  const createBranch = useCallback(async (context: GitCredentials, branch: string, source?: string) => {
    const client = await createGitClient(context, isProUser);
    return client.createBranch(branch, source);
  }, [isProUser]);

  const checkRemoteChange = useCallback(async (context: GitCredentials) => {
    const client = await createGitClient(context, isProUser);
    try {
      const { commitSha, commitDate } = await readRevision(client);
      if (context.provider === StorageProviderType.GITHUB) return !!commitSha && !!context.commitSha && context.commitSha !== commitSha;
      return context.provider === StorageProviderType.GITLAB && !!commitDate && !!context.commitDate && new Date(commitDate) > new Date(context.commitDate);
    } catch {
      return false;
    }
  }, [isProUser]);

  return {
    addCredentials, sync, pull, push, fetchBranches, createBranch, checkRemoteChange,
  };
}
