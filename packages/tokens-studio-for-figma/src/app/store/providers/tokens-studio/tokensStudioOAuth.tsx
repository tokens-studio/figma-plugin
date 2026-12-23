import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import compact from 'just-compact';
import { Dispatch, store } from '@/app/store';
import useConfirm from '@/app/hooks/useConfirm';
import { notifyToUI } from '@/plugin/notifiers';
import { studioText } from '@/utils/tokensStudio/studioText';
import {
  activeThemeSelector,
  themesListSelector,
  tokensSelector,
  usedTokenSetSelector,
  editProhibitedSelector,
  localApiStateSelector,
} from '@/selectors';
import { useChangedState } from '@/hooks/useChangedState';
import { isEqual } from '@/utils/isEqual';
import { StorageTypeCredentials } from '@/types/StorageType';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { RemoteResponseData } from '../../../../types/RemoteResponseData';
import { fetchProjectDataRest, ProjectData } from '../../../../utils/tokensStudio/fetchProjectDataRest';
import { fetchBranches, fetchChangeSetIdForBranch } from '../../../../utils/tokensStudio/fetchBranchesListRest';
import { describeStudioSyncError, getStudioAccessToken, withStudioAuth } from './studioAuth';
import { useAuthStore } from '../../useAuthStore';
import { OAuthService } from '../../../services/OAuthService';
import { applyTokenSetOrder } from '@/utils/tokenset';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { RestTimeoutError } from '@/utils/tokensStudio/RestTimeoutError';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { canSyncWithStudio } from '@/utils/tokensStudio/organizationAccess';
import { followRenamedSet, followUsedTokenSets, rekeyActiveTheme } from '@/utils/tokensStudio/simpleViewReload';
import { convertTokenValueForStudio } from '../../models/effects/tokenState/utils/sanitizeForStudio';
import {
  createTokenRest,
  updateTokenRest,
  deleteTokenRest,
  createTokenSetRest,
  updateTokenSetRest,
  deleteTokenSetRest,
  createThemeGroupRest,
  updateThemeGroupRest,
  deleteThemeGroupRest,
  createThemeOptionRest,
  updateThemeOptionRest,
  deleteThemeOptionRest,
  listThemeOptionsRest,
  batchCreateTokensRest,
  createSimpleModeRest,
  setDefaultModeRest,
  reorderThemeOptionsRest,
  copyModeValuesRest,
  isNameConflictError,
} from '../../../../utils/tokensStudio/restApi';
import { describeSimpleViewRefusal } from '../../../../utils/tokensStudio/simpleView';
import {
  forgetStudioSlices, hasPendingStudioWrites, requestStudioPull, setStudioPull, studioWriteGeneration, trackStudioRequest,
} from './studioWrites';

type TokensStudioOAuthCredentials = Extract<StorageTypeCredentials, { provider: StorageProviderType.TOKENS_STUDIO_OAUTH }>;

interface PushToTokensStudioOAuth {
  context: TokensStudioOAuthCredentials;
  action: string;
  data: any;
  successCallback?: (result: any) => void;
  // Throw API failures instead of notifying and returning null, so the caller can report them in its
  // own terms and undo whatever it applied locally.
  rethrowErrors?: boolean;
  // False when the caller reports the outcome of several writes in one message.
  notifyOnSuccess?: boolean;
  // Shared by the requests of one import: once one finds the user signed out, the rest send nothing and the user
  // is told once.
  batch?: StudioPushBatch;
}

/** The requests of one import, which report a lapsed sign-in once between them. */
export type StudioPushBatch = { signedOut?: boolean };

const ACTION_LABELS: Record<string, string> = {
  BATCH_CREATE_TOKENS: 'Created tokens',
  CREATE_TOKEN: 'Created token',
  EDIT_TOKEN: 'Updated token',
  DELETE_TOKEN: 'Deleted token',
  CREATE_TOKEN_SET: 'Created token set',
  UPDATE_TOKEN_SET: 'Updated token set',
  DELETE_TOKEN_SET: 'Deleted token set',
  CREATE_THEME_GROUP: 'Created theme group',
  UPDATE_THEME_GROUP: 'Updated theme group',
  DELETE_THEME_GROUP: 'Deleted theme group',
  CREATE_THEME: 'Created theme',
  UPDATE_THEME: 'Updated theme',
  DELETE_THEME: 'Deleted theme',
};

async function sendToTokensStudioOAuth({
  context, action, data, successCallback, rethrowErrors, notifyOnSuccess = true, batch,
}: PushToTokensStudioOAuth) {
  if (batch?.signedOut) return null;
  // Studio refuses every write to a project the user may only view: send none. The change stays in the plugin, as
  // a variable export's links to themes do, and the UI offers no edits that need Studio.
  if (store.getState().tokenState.editProhibited) return null;
  let accessToken: string;
  try {
    // Throws when signed out, so the write is reported like any other that wasn't saved.
    accessToken = await getStudioAccessToken();
  } catch (error) {
    console.error('Failed to refresh Tokens Studio sign-in before push:', error);
    if (rethrowErrors) throw error;
    if (batch) batch.signedOut = true;
    notifyToUI(`Failed to sync: ${describeStudioSyncError(error).message}`, { error: true });
    return null;
  }
  const studioUrl = TOKENS_STUDIO_APP_URL;
  const apiBaseUrl = OAuthService.getApiBaseUrl(studioUrl);
  const { id: projectId, branch } = context;
  let { changeSetId } = context;

  // The pull path hydrates changeSetId into Redux, but Redux state doesn't
  // survive a plugin reload — and `updateCredentials` early-returns for
  // OAuth, so the credential isn't persisted either. Rather than reworking
  // OAuth persistence, resolve on demand from /branches when it's missing
  // and push the resolved value back to Redux so subsequent pushes skip
  // the round-trip.
  if (!changeSetId) {
    const resolved = await fetchChangeSetIdForBranch(
      accessToken,
      apiBaseUrl,
      projectId,
      branch,
    );
    if (!resolved) {
      console.error(
        `Skipping Tokens Studio push (${action}): could not resolve changeSetId for `
        + `project ${projectId} / branch ${branch ?? 'main'}. Re-select the branch to retry.`,
      );
      notifyToUI('Cannot sync: no change set is active for this branch. Re-select the branch to refresh.', { error: true });
      return null;
    }
    changeSetId = resolved;
    // The user can switch branch during the fetch. Writing `context` back would then undo the switch.
    const liveApi = store.getState().uiState.api as TokensStudioOAuthCredentials | null;
    if (liveApi?.id === projectId && liveApi?.branch === branch) {
      store.dispatch.uiState.setApiData({ ...context, changeSetId });
    }
  }
  const resolvedChangeSetId = changeSetId;
  // Sends the change with `token`. Null when there is nothing more to do: a theme group that already exists.
  const send = async (token: string): Promise<{ result: any } | null> => {
    let result: any;
    switch (action) {
      case 'BATCH_CREATE_TOKENS':
        result = await batchCreateTokensRest(token, apiBaseUrl, projectId, data.map(convertTokenValueForStudio), resolvedChangeSetId);
        break;
      case 'CREATE_TOKEN':
        result = await createTokenRest(token, apiBaseUrl, projectId, convertTokenValueForStudio(data), branch, resolvedChangeSetId);
        break;
      case 'EDIT_TOKEN': {
        if (!data?.id) break;
        result = await updateTokenRest(token, apiBaseUrl, projectId, data.id, convertTokenValueForStudio(data), branch, resolvedChangeSetId);
        break;
      }
      case 'DELETE_TOKEN': {
        if (!data?.id) break;
        result = await deleteTokenRest(token, apiBaseUrl, projectId, data.id, branch, resolvedChangeSetId);
        break;
      }
      case 'CREATE_TOKEN_SET':
        result = await createTokenSetRest(token, apiBaseUrl, projectId, data, branch, resolvedChangeSetId);
        break;
      case 'UPDATE_TOKEN_SET': {
        if (data.id) {
          result = await updateTokenSetRest(token, apiBaseUrl, projectId, data.id, data, branch, resolvedChangeSetId);
        }
        break;
      }
      case 'DELETE_TOKEN_SET':
        if (data.id) {
          result = await deleteTokenSetRest(token, apiBaseUrl, projectId, data.id, branch, resolvedChangeSetId);
        }
        break;
      case 'CREATE_THEME_GROUP':
        try {
          result = await createThemeGroupRest(token, apiBaseUrl, projectId, data, branch, resolvedChangeSetId);
        } catch (err) {
          // A name clash means the group was already created (e.g. in a previous session). Return null so
          // the caller can fall back to fetching the existing group's id. Every other refusal — a plan's
          // theme group limit, for one — has to surface rather than read as "already there".
          if (isNameConflictError(err)) return null;
          throw err;
        }
        break;
      case 'UPDATE_THEME_GROUP': {
        const { id, ...themeGroupData } = data;
        if (id) {
          result = await updateThemeGroupRest(token, apiBaseUrl, projectId, id, themeGroupData, branch, resolvedChangeSetId);
        }
        break;
      }
      case 'DELETE_THEME_GROUP':
        if (data.id) {
          result = await deleteThemeGroupRest(token, apiBaseUrl, projectId, data.id, branch, resolvedChangeSetId);
        }
        break;
      case 'DELETE_THEME_GROUP_IF_EMPTY': {
        // Studio deletes a group's options along with it, so only remove a group that has none left.
        if (!data.id) break;
        const options = await listThemeOptionsRest(token, apiBaseUrl, projectId, data.id, resolvedChangeSetId);
        if (options.length === 0) {
          result = await deleteThemeGroupRest(token, apiBaseUrl, projectId, data.id, branch, resolvedChangeSetId);
        }
        break;
      }
      case 'CREATE_THEME':
        result = await createThemeOptionRest(token, apiBaseUrl, projectId, data, branch, resolvedChangeSetId);
        break;
      case 'UPDATE_THEME': {
        const { id, ...themeOptionData } = data;
        if (id) {
          result = await updateThemeOptionRest(token, apiBaseUrl, projectId, id, themeOptionData, branch, resolvedChangeSetId);
        }
        break;
      }
      case 'DELETE_THEME':
        if (data.id) {
          result = await deleteThemeOptionRest(token, apiBaseUrl, projectId, data.id, branch, resolvedChangeSetId);
        }
        break;
        // Simple view (Studio ADR-182): Studio writes each collection and mode together with its sets.
      case 'SIMPLE_CREATE_COLLECTION':
        result = await createThemeGroupRest(token, apiBaseUrl, projectId, { name: data.name }, branch, resolvedChangeSetId);
        break;
      case 'SIMPLE_CREATE_MODE':
        result = await createSimpleModeRest(token, apiBaseUrl, projectId, { theme_group_id: data.collectionId, name: data.name }, resolvedChangeSetId);
        break;
      case 'SIMPLE_SET_DEFAULT_MODE':
        result = await setDefaultModeRest(token, apiBaseUrl, projectId, data.collectionId, data.modeId, resolvedChangeSetId);
        break;
      case 'SIMPLE_REORDER_MODES':
        result = await reorderThemeOptionsRest(token, apiBaseUrl, projectId, data.collectionId, data.orderedIds, resolvedChangeSetId);
        break;
      case 'SIMPLE_COPY_MODE_VALUES':
        result = await copyModeValuesRest(token, apiBaseUrl, projectId, data.modeId, data.fromModeId, resolvedChangeSetId);
        break;
      default:
        console.warn('Unknown REST action', action);
    }
    return { result };
  };
  let result: any;

  try {
    // Studio refusing the access token renews the sign-in and sends the change again, as reads do.
    const sent = await withStudioAuth(send);
    if (!sent) return null;
    ({ result } = sent);
    // Removing an empty group is housekeeping after another change; it gets no message of its own.
    if (result && notifyOnSuccess && action !== 'DELETE_THEME_GROUP_IF_EMPTY') {
      const actionLabel = ACTION_LABELS[action] || 'Synced change';
      notifyToUI(`${actionLabel} to Tokens Studio`);
    }
    if (successCallback) successCallback(result);
    return result;
  } catch (error) {
    console.error('Failed to push to Tokens Studio OAuth via REST:', error);
    // A Simple view refusal means the plugin's copy of the project no longer matches what Studio allows:
    // the project switched view, or a local change was applied that Studio won't keep. Pull it again.
    const simpleViewRefusal = describeSimpleViewRefusal(error);
    // eslint-disable-next-line @typescript-eslint/no-use-before-define
    if (simpleViewRefusal?.reload) reloadStudioProject();
    // Studio may have saved the change or not. Not awaited: the pull waits for this request to be through.
    if (error instanceof RestTimeoutError) requestStudioPull();
    if (rethrowErrors) throw error;
    notifyToUI(
      simpleViewRefusal ? simpleViewRefusal.message : `Failed to sync: ${error instanceof Error ? error.message : 'Unknown error'}`,
      { error: true },
    );
    return null;
  }
}

/**
 * Sends one change to Tokens Studio. Every request counts as a write on its way (see studioWrites), queued or not,
 * so a pull doesn't read the project before Studio has it.
 */
export const pushToTokensStudioOAuth = (push: PushToTokensStudioOAuth) => trackStudioRequest(() => sendToTokensStudioOAuth(push));

export function alignObjectKeys<T extends Record<string, any>>(obj: T, template: T, isSelectedTokenSets: boolean = false): T {
  if (!obj || !template || typeof obj !== 'object' || typeof template !== 'object') return obj;

  const aligned: any = Array.isArray(obj) ? [] : {};

  // Copy keys that exist in template exactly in template's order
  Object.keys(template).forEach((key) => {
    if (key in obj) {
      if (
        typeof obj[key] === 'object'
        && obj[key] !== null
        && typeof template[key] === 'object'
        && template[key] !== null
      ) {
        aligned[key] = alignObjectKeys(obj[key], template[key], key === 'selectedTokenSets');
      } else {
        aligned[key] = obj[key];
      }
    } else if (isSelectedTokenSets && template[key] === 'disabled') {
      aligned[key] = 'disabled';
    }
  });

  // Append any extra keys from obj at the end
  Object.keys(obj).forEach((key) => {
    if (!(key in aligned)) {
      if (isSelectedTokenSets && obj[key] === 'disabled') {
        return;
      }
      aligned[key] = obj[key];
    }
  });

  return aligned;
}

let reloadInFlight: Promise<void> | null = null;
// A reload asked for while one runs: that one's fetch may predate the write that asked, so one more follows it.
let reloadQueued: Promise<void> | null = null;

/**
 * Pull the connected Tokens Studio project again and replace the plugin's copy, without asking: Studio
 * already has every change the plugin made, since OAuth sync writes each one immediately. Used after a
 * Simple view refusal and after Simple view writes that change sets on the server (a new mode, a renamed
 * collection). Keeps the active themes that still exist.
 *
 * While writes are on their way, the pull waits until they are through: the plugin already shows them, and a
 * copy pulled before Studio has them would take them out again.
 */
export function reloadStudioProject(): Promise<void> {
  if (hasPendingStudioWrites()) return requestStudioPull();
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  return pullStudioProject();
}

function pullStudioProject(): Promise<void> {
  if (reloadInFlight) {
    if (!reloadQueued) {
      reloadQueued = reloadInFlight.then(() => {
        reloadQueued = null;
        return pullStudioProject();
      });
    }
    return reloadQueued;
  }
  reloadInFlight = (async () => {
    const api = store.getState().uiState.api as TokensStudioOAuthCredentials | null;
    if (!useAuthStore.getState().oauthTokens?.accessToken || api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH || !api.id) return;
    const apiBaseUrl = OAuthService.getApiBaseUrl(TOKENS_STUDIO_APP_URL);
    const writesBefore = studioWriteGeneration();
    const projectData = await withStudioAuth((accessToken) => fetchProjectDataRest(accessToken, apiBaseUrl, api.id, api.branch || 'main'));
    // The user can switch project or branch during the fetch; this data is for the old one then.
    const liveApi = store.getState().uiState.api as TokensStudioOAuthCredentials | null;
    if (liveApi?.id !== api.id || liveApi?.branch !== api.branch) return;
    // A write made during the fetch may be missing from this copy: pull again once it is through.
    if (studioWriteGeneration() !== writesBefore) {
      requestStudioPull();
      return;
    }
    forgetStudioSlices();

    const {
      themes: localThemes, activeTheme: oldActiveTheme, usedTokenSet, activeTokenSet, tokenSetMetadata,
    } = store.getState().tokenState;
    const themes = projectData.themes.map((remoteTheme) => {
      const localTheme = localThemes.find((theme) => theme.id === remoteTheme.id);
      return localTheme ? alignObjectKeys(remoteTheme, localTheme) : remoteTheme;
    });
    const values = applyTokenSetOrder((projectData.tokens || {}) as any, projectData.tokenSetOrder);
    const metadata = {
      tokenSetOrder: projectData.tokenSetOrder,
      tokenSetsData: projectData.tokenSets as any,
      themeGroupsData: projectData.themeGroups as any,
      changeSetId: projectData.changeSetId,
    };

    // A renamed collection or mode keeps its ids: the active modes and enabled sets follow it.
    const activeTheme = rekeyActiveTheme(oldActiveTheme, themes);
    const setsBefore = (tokenSetMetadata ?? {}) as Record<string, { id?: string }>;
    const setsAfter = (projectData.tokenSets ?? {}) as Record<string, { id?: string }>;

    store.dispatch.tokenState.setStudioSimpleView(projectData.simpleView);
    store.dispatch.tokenState.setEditProhibited(projectData.canEdit === false);
    store.dispatch.tokenState.setTokenData({
      values,
      themes,
      activeTheme,
      usedTokenSet: followUsedTokenSets({
        usedTokenSet,
        activeBefore: oldActiveTheme,
        activeAfter: activeTheme,
        themesBefore: localThemes,
        themesAfter: themes,
        setsBefore,
        setsAfter,
      }),
      hasChangedRemote: true,
    });
    // Keep the open set open when Studio renamed it with its mode or collection.
    const openSet = followRenamedSet(activeTokenSet, setsBefore, setsAfter);
    if (openSet !== activeTokenSet && openSet in values) store.dispatch.tokenState.setActiveTokenSet(openSet);
    store.dispatch.tokenState.setRemoteData({ tokens: values, themes, metadata });
    store.dispatch.tokenState.setTokenSetMetadata(projectData.tokenSets ?? {});
    store.dispatch.tokenState.updateDocument({ shouldUpdateNodes: false, updateRemote: false });
  })()
    .catch((error) => {
      console.error('Failed to reload the Tokens Studio project:', error);
      // The plugin's copy may no longer match Studio: say so rather than leave it looking current.
      notifyToUI(studioText('simpleView.toasts.reloadFailed', { reason: describeStudioSyncError(error).message }), { error: true });
    })
    .finally(() => {
      reloadInFlight = null;
    });
  return reloadInFlight;
}

setStudioPull(pullStudioProject);

export function useTokensStudioOAuth() {
  const tokens = useSelector(tokensSelector);
  const activeTheme = useSelector(activeThemeSelector);
  const themes = useSelector(themesListSelector);
  const usedTokenSet = useSelector(usedTokenSetSelector);
  const dispatch = useDispatch<Dispatch>();
  const { confirm } = useConfirm();
  const { t } = useTranslation(['sync', 'branch', 'general', 'storage']);
  const { hasChanges } = useChangedState();
  const editProhibited = useSelector(editProhibitedSelector);
  const localApiState = useSelector(localApiStateSelector);

  const pullTokensFromTokensStudioOAuth = useCallback(
    async (context: TokensStudioOAuthCredentials): Promise<RemoteResponseData | null> => {
      const studioUrl = TOKENS_STUDIO_APP_URL;
      const apiBaseUrl = OAuthService.getApiBaseUrl(studioUrl);
      let projectData: ProjectData;
      try {
        projectData = await withStudioAuth((accessToken) => fetchProjectDataRest(accessToken, apiBaseUrl, context.id, context.branch || 'main'));
      } catch (error) {
        console.error('Failed to pull from Tokens Studio:', error);
        const {
          type, header, message, code,
        } = describeStudioSyncError(error);
        return {
          status: 'failure',
          errorMessage: message,
          errorType: type,
          errorHeader: header,
          errorCode: code,
        };
      }
      // Read on every pull: Studio can switch a project between Simple and Advanced view on its own.
      dispatch.tokenState.setStudioSimpleView(projectData.simpleView);
      // Each change is written to Studio as it is made: a user Studio refuses writes from gets the project read-only,
      // so the plugin doesn't send writes that can only fail.
      dispatch.tokenState.setEditProhibited(projectData.canEdit === false);
      dispatch.tokenState.setServerResolverContext({
        projectId: context.id,
        changeSetId: projectData.changeSetId,
        apiBaseUrl,
      });
      if (projectData.hasExceededPaginationLimit) {
        notifyToUI('Maximum limit of 10,000 tokens reached. Some tokens may be missing.', { error: true });
      }
      const sortedTokens = applyTokenSetOrder(
        projectData.tokens as any,
        projectData.tokenSetOrder,
      );
      const { themes } = store.getState().tokenState;
      const alignedThemes = projectData.themes.map((remoteTheme) => {
        const localTheme = themes.find((t) => t.id === remoteTheme.id);
        return localTheme ? alignObjectKeys(remoteTheme, localTheme) : remoteTheme;
      });

      return {
        status: 'success',
        tokens: sortedTokens,
        themes: alignedThemes,
        metadata: {
          tokenSetOrder: projectData.tokenSetOrder,
          tokenSetsData: projectData.tokenSets as any,
          themeGroupsData: projectData.themeGroups as any,
          changeSetId: projectData.changeSetId,
        },
      };
    },
    [],
  );

  const fetchBranchesForTokensStudio = useCallback(
    async (context: TokensStudioOAuthCredentials): Promise<string[] | null> => {
      const studioUrl = TOKENS_STUDIO_APP_URL;
      const apiBaseUrl = OAuthService.getApiBaseUrl(studioUrl);
      try {
        const branches = await withStudioAuth((accessToken) => fetchBranches(accessToken, apiBaseUrl, context.id));
        return branches.map((b) => b.name);
      } catch (error) {
        console.error('Error fetching branches from REST API:', error);
        return null;
      }
    },
    [],
  );

  const pushTokensToTokensStudioOAuth = useCallback(
    async (_context: TokensStudioOAuthCredentials): Promise<RemoteResponseData> => {
      // OAuth sync is driven by individual REST actions in tokenState.tsx — there is no bulk push.
      // If this path is reached, it means remoteTokens.tsx triggered a manual push for an OAuth
      // context, which is not yet implemented. Returning success to avoid breaking the push flow.
      console.warn('[TokensStudioOAuth] Full push not implemented — changes are synced via individual REST actions.');
      const result: RemoteResponseData = {
        status: 'success',
        tokens,
        themes,
        metadata: {},
      };
      return result;
    },
    [tokens, themes],
  );

  const syncTokensWithTokensStudioOAuth = useCallback(
    async (context: TokensStudioOAuthCredentials): Promise<RemoteResponseData> => {
      try {
        const data = await pullTokensFromTokensStudioOAuth(context);

        if (!data || data.status === 'failure') {
          throw new Error(data?.errorMessage || 'Failed to sync with Tokens Studio');
        }

        if (data) {
          if (
            !isEqual(data.tokens, tokens)
            || !isEqual(data.themes, themes)
            || !isEqual(data.metadata?.tokenSetOrder ?? Object.keys(tokens), Object.keys(tokens))
          ) {
            const confirmResult = await confirm({
              text: t('pullFrom', { provider: 'Tokens Studio OAuth' }),
              description: t('pullConfirmDescription', { provider: 'Tokens Studio OAuth' }),
            });
            if (confirmResult) {
              forgetStudioSlices();
              const sortedValues = applyTokenSetOrder(data.tokens, data.metadata?.tokenSetOrder);
              dispatch.tokenState.setTokenData({
                values: sortedValues,
                themes: data.themes,
                activeTheme,
                usedTokenSet,
                hasChangedRemote: true,
              });
              dispatch.tokenState.setRemoteData({
                tokens: sortedValues,
                themes: data.themes,
                metadata: data.metadata,
              });
              const stringifiedRemoteTokens = JSON.stringify(compact([data.tokens, data.themes, TokenFormat.format]), null, 2);
              dispatch.tokenState.setLastSyncedState(stringifiedRemoteTokens);
              dispatch.tokenState.setCollapsedTokenSets([]);
              notifyToUI('Pulled tokens from Tokens Studio OAuth');
            }
          }
        }

        return {
          status: 'success',
          tokens: data.tokens,
          themes: data.themes,
          metadata: data.metadata ?? {},
        };
      } catch (e) {
        console.error('error syncing with Tokens Studio OAuth', e);
        const message = e instanceof Error ? e.message : 'Unknown error during sync';
        notifyToUI(message, { error: true });
        return {
          status: 'failure',
          errorMessage: message,
        };
      }
    },
    [confirm, dispatch, activeTheme, tokens, themes, usedTokenSet, pullTokensFromTokensStudioOAuth, t],
  );

  // Starts or switches sync to a project. `orgId` is the org that owns the project (defaults to the active org).
  const loadProjectTokens = useCallback(
    async (projectId: string, branch?: string, orgId?: string) => {
      const { oauthTokens, activeOrganization, organizations } = useAuthStore.getState();
      if (!oauthTokens || !activeOrganization) return;

      const org = orgId ? organizations.find((o) => o.id === orgId) : activeOrganization;
      if (!canSyncWithStudio(org)) {
        const message = t('planCantSync', { ns: 'storage' });
        notifyToUI(message, { error: true });
        throw new Error(message);
      }

      if (hasChanges && !editProhibited && localApiState?.provider !== StorageProviderType.LOCAL) {
        const confirmResult = await confirm({
          text: t('unSavedChanges', { ns: 'branch' }) as string,
          description: t('ifYouCreate', { ns: 'branch' }) as string,
          confirmAction: t('discardChanges', { ns: 'branch' }) as string,
          cancelAction: t('cancel', { ns: 'general' }) as string,
        });
        if (confirmResult === false) {
          throw new Error('User cancelled pull');
        }
      }

      useAuthStore.setState({ isLoading: true });

      const studioUrl = TOKENS_STUDIO_APP_URL;
      const apiBaseUrl = OAuthService.getApiBaseUrl(studioUrl);

      try {
        const projectData = await withStudioAuth((accessToken) => fetchProjectDataRest(
          accessToken,
          apiBaseUrl,
          projectId,
          branch || 'main',
        ));

        if (projectData.hasExceededPaginationLimit) {
          notifyToUI('Maximum limit of 10,000 tokens reached. Some tokens may be missing.', { error: true });
        }
        const { tokens: newTokens, themes: newThemes, tokenSetOrder } = projectData;
        forgetStudioSlices();
        dispatch.tokenState.setStudioSimpleView(projectData.simpleView);
        dispatch.tokenState.setEditProhibited(projectData.canEdit === false);

        const { themes } = store.getState().tokenState;
        const alignedNewThemes = newThemes.map((remoteTheme) => {
          const localTheme = themes.find((t) => t.id === remoteTheme.id);
          return localTheme ? alignObjectKeys(remoteTheme, localTheme) : remoteTheme;
        });

        dispatch.tokenState.setTokenData({
          values: (newTokens || {}) as any,
          themes: alignedNewThemes,
          activeTheme: {},
          hasChangedRemote: false,
        });

        dispatch.tokenState.setRemoteData({
          tokens: (newTokens || {}) as any,
          themes: alignedNewThemes,
          // Theme pushes look groups and sets up here; without them every grouped push re-creates its group.
          metadata: {
            tokenSetOrder,
            tokenSetsData: projectData.tokenSets as any,
            themeGroupsData: projectData.themeGroups as any,
            changeSetId: projectData.changeSetId,
          },
        });

        const stringifiedRemoteTokens = JSON.stringify(compact([newTokens, alignedNewThemes, TokenFormat.format]), null, 2);
        dispatch.tokenState.setLastSyncedState(stringifiedRemoteTokens);
        dispatch.tokenState.setServerResolverContext({
          projectId,
          changeSetId: projectData.changeSetId,
          apiBaseUrl,
        });

        dispatch.uiState.setLastError(null);

        const hasTokens = newTokens && Object.keys(newTokens).length > 0;
        const message = hasTokens ? 'Successfully loaded project tokens' : 'Successfully loaded tokens, but there are no tokens in the selected project';
        notifyToUI(message, { error: false });
      } catch (error) {
        console.error('Failed to load project tokens:', error);
        const {
          type, header, message, code,
        } = describeStudioSyncError(error);
        dispatch.uiState.setLastError({
          type, header, message, code,
        });
        notifyToUI(message, { error: true });
        throw error; // Rethrow so caller can catch it and avoid silent failures
      } finally {
        useAuthStore.setState({ isLoading: false });
      }
    },
    [dispatch, hasChanges, editProhibited, localApiState, confirm, t],
  );

  return useMemo(
    () => ({
      syncTokensWithTokensStudioOAuth,
      pullTokensFromTokensStudioOAuth,
      fetchBranchesForTokensStudio,
      loadProjectTokens,
      pushTokensToTokensStudioOAuth,
    }),
    [syncTokensWithTokensStudioOAuth, pullTokensFromTokensStudioOAuth, fetchBranchesForTokensStudio, loadProjectTokens, pushTokensToTokensStudioOAuth],
  );
}
