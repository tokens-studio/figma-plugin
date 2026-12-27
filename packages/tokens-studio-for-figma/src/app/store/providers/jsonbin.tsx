import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useMemo } from 'react';
import compact from 'just-compact';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import type { RootState } from '@/app/store';
import { documentSettings } from '@/core/formats/document';
import { Dispatch } from '@/app/store';
import { notifyToUI } from '../../../plugin/notifiers';
import pjs from '../../../../package.json';
import useStorage from '../useStorage';
import { compareUpdatedAt } from '@/utils/date';
import {
  activeThemeSelector, storeTokenIdInJsonEditorSelector, themesListSelector, tokensSelector, usedTokenSetSelector,
} from '@/selectors';
import { UpdateRemoteFunctionPayload } from '@/types/UpdateRemoteFunction';
import { JSONBinTokenStorage } from '@/storage';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { StorageTypeCredentials, StorageTypeFormValues } from '@/types/StorageType';
import { RemoteResponseData } from '@/types/RemoteResponseData';
import { ErrorMessages } from '@/constants/ErrorMessages';
import { applyTokenSetOrder } from '@/utils/tokenset';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { categorizeError } from '@/utils/error/categorizeError';

export async function updateJSONBinTokens({
  tokens, themes, context, updatedAt, oldUpdatedAt = null, storeTokenIdInJsonEditor,
  tokenFormat, groups, formats,
}: UpdateRemoteFunctionPayload) {
  const { id, secret } = context;
  try {
    if (!id || !secret) throw new Error('Missing JSONBin ID or secret');

    const storage = new JSONBinTokenStorage(id, secret);

    const payload = {
      ...documentSettings({ groups, formats }),
      tokens,
      themes,
      metadata: {
        tokenSetOrder: Object.keys(tokens),
        updatedAt: updatedAt ?? new Date().toISOString(),
        version: pjs.version,
      },
    };

    if (oldUpdatedAt) {
      const remoteTokens = await storage.retrieve({ preserveFormat: true });
      if (remoteTokens?.status === 'failure') {
        notifyToUI('Error updating JSONBin, check console (F12)', { error: true });
        console.log('Error updating jsonbin', remoteTokens?.errorMessage);
        return {
          status: 'failure',
          errorMessage: remoteTokens?.errorMessage,
        };
      }

      const comparison = await compareUpdatedAt(oldUpdatedAt, remoteTokens?.metadata?.updatedAt ?? '');
      if (comparison === 'remote_older') {
        if (await storage.save(payload, { storeTokenIdInJsonEditor, format: tokenFormat })) {
          return payload;
        }
      } else {
        // Tell the user to choose between:
        // A) Pull Remote values and replace local changes
        // B) Overwrite Remote changes
        notifyToUI('Error updating tokens as remote is newer, please update first', { error: true });
      }
    } else if (await storage.save(payload, { storeTokenIdInJsonEditor, format: tokenFormat })) {
      return payload;
    }
  } catch (e) {
    notifyToUI('Error updating JSONBin, check console (F12)', { error: true });
    console.log('Error updating jsonbin', e);
  }

  return null;
}

export function useJSONbin() {
  const dispatch = useDispatch<Dispatch>();
  const { setStorageType } = useStorage();
  const tokens = useSelector(tokensSelector);
  const groups = useSelector((state: RootState) => state.tokenState.groups);
  const formats = useSelector((state: RootState) => state.tokenState.formats);
  const tokenFormat = useSelector(tokenFormatSelector);
  const themes = useSelector(themesListSelector);
  const activeTheme = useSelector(activeThemeSelector);
  const usedTokenSets = useSelector(usedTokenSetSelector);
  const storeTokenIdInJsonEditor = useSelector(storeTokenIdInJsonEditorSelector);

  const createNewJSONBin = useCallback(async (context: Extract<StorageTypeFormValues<false>, { provider: StorageProviderType.JSONBIN }>) => {
    const { secret, name, internalId } = context;
    const updatedAt = new Date().toISOString();
    try {
      const result = await JSONBinTokenStorage.create(name, updatedAt, secret);

      if (result) {
        await updateJSONBinTokens({
          tokens,
          context: {
            id: result.metadata.id,
            secret,
          },
          themes,
          updatedAt,
          storeTokenIdInJsonEditor,
          tokenFormat,
          ...documentSettings({ groups, formats }),
          dispatch,
        });
        AsyncMessageChannel.ReactInstance.message({
          type: AsyncMessageTypes.CREDENTIALS,
          credential: {
            provider: StorageProviderType.JSONBIN,
            id: result.metadata.id,
            internalId,
            name,
            secret,
          },
        });
        dispatch.uiState.setProjectURL('https://jsonbin.io/app/bins');

        return result.metadata.id;
      }
    } catch (e) {
      notifyToUI('Something went wrong. See console for details', { error: true });
      console.error(e);
    }
    return null;
  }, [dispatch, themes, tokens, tokenFormat, groups, formats, storeTokenIdInJsonEditor]);

  // Read tokens from JSONBin
  const pullTokensFromJSONBin = useCallback(async (context: Extract<StorageTypeCredentials, { provider: StorageProviderType.JSONBIN }>): Promise<RemoteResponseData | null> => {
    const {
      id, secret, name, internalId,
    } = context;
    if (!id || !secret) {
      return {
        status: 'failure',
        errorMessage: ErrorMessages.ID_NON_EXIST_ERROR,
      };
    }
    try {
      const storage = new JSONBinTokenStorage(id, secret);
      const data = await storage.retrieve({ preserveFormat: true });
      dispatch.uiState.setProjectURL('https://jsonbin.io/app/bins');

      AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.CREDENTIALS,
        credential: {
          id,
          internalId,
          name,
          secret,
          provider: StorageProviderType.JSONBIN,
        },
      });
      if (data?.status === 'failure') {
        return {
          status: 'failure',
          errorMessage: data.errorMessage,
        };
      }
      if (data?.metadata && data?.tokens) {
        dispatch.tokenState.setEditProhibited(false);
        return {
          ...data,
          metadata: {
            tokenSetOrder: data.metadata.tokenSetOrder ?? Object.keys(data.tokens),
          },
        };
      }
      notifyToUI('No tokens stored on remote', { error: true });
      return null;
    } catch (e) {
      console.log('Error:', e);
      const { message } = categorizeError(e, {
        provider: StorageProviderType.JSONBIN,
        operation: 'pull',
        hasCredentials: true,
      });

      notifyToUI(message, { error: true });
      return {
        status: 'failure',
        errorMessage: message,
      };
    }
  }, [dispatch]);

  const addJSONBinCredentials = useCallback(async (context: Extract<StorageTypeFormValues<false>, { provider: StorageProviderType.JSONBIN }>): Promise<RemoteResponseData | null> => {
    const {
      provider, id, name, secret, internalId,
    } = context;
    if (!id || !secret) {
      return {
        status: 'failure',
        errorMessage: ErrorMessages.ID_NON_EXIST_ERROR,
      };
    }

    const content = await pullTokensFromJSONBin({
      provider,
      id,
      name,
      secret,
      internalId,
    });
    if (content?.status === 'failure') {
      return {
        status: 'failure',
        errorMessage: content.errorMessage,
      };
    }
    if (content) {
      dispatch.uiState.setApiData({
        provider, id, name, secret, internalId,
      });
      setStorageType({
        provider: {
          provider, id, name, internalId,
        },
        shouldSetInDocument: true,
      });
      dispatch.tokenState.setTokenData({
        ...documentSettings(content),
        ...(content.tokenFormat && { tokenFormat: content.tokenFormat }),
        values: applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder),
        themes: content.themes,
        usedTokenSet: usedTokenSets,
        activeTheme,
        hasChangedRemote: true,
      });
      dispatch.tokenState.setRemoteData({
        ...documentSettings(content),
        tokens: applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder),
        themes: content.themes,
        metadata: { tokenSetOrder: content.metadata?.tokenSetOrder ?? Object.keys(content.tokens) },
      });
      const stringifiedRemoteTokens = JSON.stringify(compact([applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder), content.themes, content.tokenFormat ?? TokenFormat.format]), null, 2);
      dispatch.tokenState.setLastSyncedState(stringifiedRemoteTokens);
      return content;
    }
    return content;
  }, [
    dispatch,
    pullTokensFromJSONBin,
    setStorageType,
    activeTheme,
    usedTokenSets,
  ]);

  return useMemo(() => ({
    addJSONBinCredentials,
    pullTokensFromJSONBin,
    createNewJSONBin,
  }), [
    addJSONBinCredentials,
    pullTokensFromJSONBin,
    createNewJSONBin,
  ]);
}
