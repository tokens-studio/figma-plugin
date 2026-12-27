import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useMemo } from 'react';
import compact from 'just-compact';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import { documentSettings } from '@/core/formats/document';
import { Dispatch } from '@/app/store';
import { notifyToUI } from '../../../plugin/notifiers';
import { UrlTokenStorage } from '@/storage/UrlTokenStorage';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { StorageTypeCredentials } from '@/types/StorageType';
import { ErrorMessages } from '@/constants/ErrorMessages';
import { activeThemeSelector, usedTokenSetSelector } from '@/selectors';
import { RemoteResponseData } from '@/types/RemoteResponseData';
import { applyTokenSetOrder } from '@/utils/tokenset';
import { categorizeError } from '@/utils/error/categorizeError';

type UrlCredentials = Extract<StorageTypeCredentials, { provider: StorageProviderType.URL; }>;

export default function useURL() {
  const dispatch = useDispatch<Dispatch>();
  const tokenFormat = useSelector(tokenFormatSelector);
  const activeTheme = useSelector(activeThemeSelector);
  const usedTokenSets = useSelector(usedTokenSetSelector);

  const storageClientFactory = useCallback((context: UrlCredentials) => (
    new UrlTokenStorage(context.id, context.secret)
  ), []);

  // Read tokens from URL
  const pullTokensFromURL = useCallback(async (context: UrlCredentials, connect = true): Promise<RemoteResponseData | null> => {
    const {
      id, secret, name, internalId,
    } = context;
    if (!id && !secret) {
      return {
        status: 'failure',
        errorMessage: ErrorMessages.ID_NON_EXIST_ERROR,
      };
    }
    const storage = storageClientFactory(context);

    try {
      const content = await storage.retrieve({ preserveFormat: true });

      if (content?.status === 'failure') {
        return {
          status: 'failure',
          errorMessage: content.errorMessage,
        };
      }
      if (content) {
        const tokens = applyTokenSetOrder(content.tokens ?? {}, content.metadata?.tokenSetOrder);
        if (Object.keys(tokens).length) {
          if (!connect) return { ...content, tokens };
          dispatch.uiState.setProjectURL(id);
          AsyncMessageChannel.ReactInstance.message({
            type: AsyncMessageTypes.CREDENTIALS,
            credential: {
              id, internalId, name, secret, provider: StorageProviderType.URL,
            },
          });
          dispatch.tokenState.setTokenData({
            ...documentSettings(content),
            ...(content.tokenFormat && { tokenFormat: content.tokenFormat }),
            values: tokens,
            themes: content.themes,
            usedTokenSet: usedTokenSets,
            activeTheme,
          });
          dispatch.tokenState.setRemoteData({
            ...documentSettings(content),
            tokens,
            themes: content.themes,
            metadata: content.metadata,
          });
          const stringifiedRemoteTokens = JSON.stringify(compact([tokens, content.themes, content.tokenFormat ?? tokenFormat]), null, 2);
          dispatch.tokenState.setLastSyncedState(stringifiedRemoteTokens);
          dispatch.tokenState.setEditProhibited(true);
          return content;
        }
        const { message } = categorizeError(new Error('401 Unauthorized - No tokens found'), {
          provider: StorageProviderType.URL,
          operation: 'pull',
          hasCredentials: true,
        });
        notifyToUI('No tokens stored on remote', { error: true });
        return {
          status: 'failure',
          errorMessage: message,
        };
      }
    } catch (err) {
      console.log('Error:', err);
      const { message } = categorizeError(err, {
        provider: StorageProviderType.URL,
        operation: 'pull',
        hasCredentials: true,
      });

      notifyToUI(message, { error: true });
      return {
        status: 'failure',
        errorMessage: message,
      };
    }
    return null;
  }, [
    dispatch,
    storageClientFactory,
    activeTheme,
    usedTokenSets,
    tokenFormat,
  ]);

  return useMemo(() => ({
    pullTokensFromURL,
  }), [
    pullTokensFromURL,
  ]);
}
