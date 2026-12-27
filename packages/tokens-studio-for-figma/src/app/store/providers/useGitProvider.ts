import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useEffect, useRef } from 'react';
import compact from 'just-compact';
import { Dispatch, RootState } from '@/app/store';
import useConfirm from '@/app/hooks/useConfirm';
import usePushDialog from '@/app/hooks/usePushDialog';
import { useIsProUser } from '@/app/hooks/useIsProUser';
import { notifyToUI } from '@/plugin/notifiers';
import {
  remoteDataSelector, apiSelector, activeThemeSelector, storeTokenIdInJsonEditorSelector,
  localApiStateSelector, themesListSelector, tokensSelector, usedTokenSetSelector,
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
import { TokenFormatOptions } from '@/core/formats/keys';
import { documentSettings } from '@/core/formats/document';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import { isGitProvider } from '@/utils/is';
import removeIdPropertyFromTokens from '@/utils/removeIdPropertyFromTokens';
import {
  gitCapabilities, GitCredentials, pullGit, pushGit, readRevision, revisionChanged,
} from '@/sync/gitSync';
import { createGitClient, GitClient } from './gitClient';

function failure(errorMessage: string) {
  return { status: 'failure', errorMessage } as const;
}

function isUnauthorized(error: unknown) {
  return error instanceof Error && error.message === 'BITBUCKET_UNAUTHORIZED';
}

export const hasRemoteChangeSelector = (state: RootState) => state.uiState.hasRemoteChange;

export function useGitProvider() {
  const base = useSelector(remoteDataSelector);
  const groups = useSelector((state: RootState) => state.tokenState.groups);
  const formats = useSelector((state: RootState) => state.tokenState.formats);
  const api = useSelector(apiSelector);
  const remoteChanged = useSelector(hasRemoteChangeSelector);
  // A revision poll may finish while the user is writing the commit message.
  const pendingChange = useRef(remoteChanged);
  useEffect(() => {
    pendingChange.current = remoteChanged;
  }, [remoteChanged]);
  const format = useSelector(tokenFormatSelector);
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
    if (isProUser && localApiState && isGitProvider(localApiState) && localApiState.id) {
      const context = localApiState as GitCredentials;
      createGitClient(context, isProUser).then((client) => checkAccess(client, context.provider));
    }
  }, [checkAccess, isProUser, localApiState]);

  const push = useCallback(async (context: GitCredentials, overrides?: PushOverrides, conversion?: TokenFormatOptions): Promise<RemoteResponseData> => {
    const client = await createGitClient(context, isProUser);
    dispatch.uiState.setLocalApiState({ ...context });
    const settings = await pushDialog({ state: 'initial', overrides });
    if (!settings) {
      return gitCapabilities[context.provider].previousBranch
        ? failure('Push to remote cancelled!')
        : {
          status: 'success', tokens, themes, metadata: {},
        };
    }

    const { commitMessage, customBranch } = settings;
    try {
      const outputFormat = conversion ?? format;
      const sameTarget = api?.provider === context.provider && api.id === context.id
        && api.filePath === context.filePath && api.branch === context.branch && api.baseUrl === context.baseUrl;
      const data = {
        tokens,
        themes,
        tokenFormat: outputFormat,
        metadata: { ...(sameTarget && base.metadata), tokenSetOrder: Object.keys(tokens) },
        ...documentSettings({ groups, formats: conversion ? undefined : formats }),
      };
      const result = await pushGit(client, {
        context,
        branch: customBranch,
        local: data,
        base,
        remoteChanged: (pendingChange.current || remoteChanged) && sameTarget,
        verifyBase: sameTarget && (!!base.metadata || !!base.themes.length || !!Object.keys(base.tokens).length),
        conversion: !!conversion,
        multiFileEnabled: isProUser,
        changes: { ...changedPushState, metadata: changedPushState.metadata || null },
        options: { commitMessage, storeTokenIdInJsonEditor, format: outputFormat },
      });
      if (result.status === 'failure') {
        closePushDialog();
        return result;
      }

      const { revision } = result;
      dispatch.uiState.setHasRemoteChange(false);
      dispatch.uiState.setLocalApiState({ ...localApiState, branch: customBranch } as GitCredentials);
      dispatch.uiState.setApiData({ ...context, branch: customBranch, ...revision });
      // Acknowledge the snapshot we sent. The editor may already have newer
      // changes (including its undo history) by the time the write completes.
      dispatch.tokenState.setRemoteData(data);
      dispatch.tokenState.setLastSyncedState(JSON.stringify(compact([removeIdPropertyFromTokens(tokens), themes, outputFormat]), null, 2));
      if (gitCapabilities[context.provider].previousBranch) dispatch.branchState.setBranches(await client.fetchBranches());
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
  }, [formats, groups, base, api, remoteChanged, format, isProUser, dispatch, pushDialog, closePushDialog, tokens, themes, localApiState, changedPushState, storeTokenIdInJsonEditor]);

  const pull = useCallback(async (context: GitCredentials): Promise<RemoteResponseData | null> => {
    const client = await createGitClient(context, isProUser);
    await checkAccess(client, context.provider);
    try {
      return await pullGit(client, context.provider);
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
      const revision = await readRevision(client, provider);
      const content = await client.retrieve({ preserveFormat: true });
      if (!content) return await push(context);
      if (content.status === 'failure') return failure(content.errorMessage);

      const detectedFormat = content.tokenFormat ?? format;
      const order = Object.keys(tokens);
      if (isEqual(content.tokens, tokens) && isEqual(content.themes, themes) && isEqual(content.groups ?? {}, groups ?? {})
        && isEqual(content.formats ?? {}, formats ?? {}) && detectedFormat === format
        && isEqual(content.metadata?.tokenSetOrder ?? order, order)) {
        dispatch.tokenState.setRemoteData({
          tokens, themes, metadata: content.metadata, ...documentSettings(content), ...(content.tokenFormat && { tokenFormat: content.tokenFormat }),
        });
        return content;
      }

      const confirmed = await confirm({
        text: `Pull from ${provider === StorageProviderType.ADO ? 'Ado' : gitCapabilities[provider].name}?`,
        description: 'Your repo already contains tokens, do you want to pull these now?',
      });
      if (!confirmed) {
        dispatch.uiState.setHasRemoteChange(true);
        return content;
      }
      dispatch.uiState.setHasRemoteChange(false);

      const values = applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder);
      dispatch.tokenState.setTokenData({
        values,
        ...(content.tokenFormat && { tokenFormat: content.tokenFormat }),
        ...documentSettings(content),
        themes: content.themes,
        activeTheme,
        usedTokenSet,
        ...(provider !== StorageProviderType.BITBUCKET && { hasChangedRemote: true }),
      });
      dispatch.tokenState.setRemoteData({
        tokens: values, themes: content.themes, metadata: content.metadata, ...documentSettings(content), ...(content.tokenFormat && { tokenFormat: content.tokenFormat }),
      });
      const tracksRevision = gitCapabilities[provider].revision !== null;
      const snapshot = tracksRevision ? content.tokens : values;
      dispatch.tokenState.setLastSyncedState(JSON.stringify(compact([snapshot, content.themes, detectedFormat]), null, 2));
      dispatch.tokenState.setCollapsedTokenSets([]);
      if (tracksRevision) dispatch.uiState.setApiData({ ...context, ...revision });
      notifyToUI(`Pulled tokens from ${gitCapabilities[provider].name}`);
      return content;
    } catch (error) {
      if (provider === StorageProviderType.BITBUCKET && isUnauthorized(error)) {
        notifyToUI(ErrorMessages.BITBUCKET_CREDENTIAL_ERROR, { error: true });
        return failure(ErrorMessages.BITBUCKET_CREDENTIAL_ERROR);
      }
      const { type, message } = categorizeError(error, { provider, operation: 'sync', hasCredentials: true });
      const parsing = type === 'parsing' && (gitCapabilities[provider].revision !== null);
      notifyToUI(parsing ? 'Failed to parse token file - check JSON format' : message, { error: true });
      return failure(message);
    }
  }, [isProUser, dispatch, checkAccess, push, tokens, themes, groups, formats, format, confirm, activeTheme, usedTokenSet]);

  const addCredentials = useCallback(async (credentials: GitCredentials) => {
    const branch = 'branch' in localApiState ? localApiState.branch : undefined;
    const filePath = 'filePath' in localApiState ? localApiState.filePath : undefined;
    const context = gitCapabilities[credentials.provider].previousBranch && branch !== credentials.branch
      ? { ...credentials, previousSourceBranch: branch } : credentials;
    const data = await sync(context);
    if (data.status === 'failure') {
      if (gitCapabilities[context.provider].previousBranch) dispatch.uiState.setLocalApiState({ ...context, branch, filePath });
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
      return await revisionChanged(client, context);
    } catch {
      return false;
    }
  }, [isProUser]);

  return {
    addCredentials, sync, pull, push, fetchBranches, createBranch, checkRemoteChange,
  };
}
