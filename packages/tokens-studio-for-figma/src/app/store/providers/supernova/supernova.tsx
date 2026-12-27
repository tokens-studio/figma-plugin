import { useDispatch, useSelector } from 'react-redux';
import { useCallback, useMemo } from 'react';
import compact from 'just-compact';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import type { RootState } from '@/app/store';
import { documentSettings } from '@/core/formats/document';
import { Dispatch } from '@/app/store';
import { notifyToUI } from '@/plugin/notifiers';
import {
  activeThemeSelector,
  storeTokenIdInJsonEditorSelector,
  localApiStateSelector,
  themesListSelector,
  tokensSelector,
  usedTokenSetSelector,
} from '@/selectors';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { StorageTypeCredentials, StorageTypeFormValues } from '@/types/StorageType';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { SupernovaTokenStorage } from '../../../../storage/SupernovaTokenStorage';
import usePushDialog from '../../../hooks/usePushDialog';
import { RemoteResponseData } from '../../../../types/RemoteResponseData';
import { ErrorMessages } from '../../../../constants/ErrorMessages';
import { applyTokenSetOrder } from '../../../../utils/tokenset';
import { PushOverrides } from '../../remoteTokens';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';

type SupernovaCredentials = Extract<StorageTypeCredentials, { provider: StorageProviderType.SUPERNOVA }>;
type SupernovaFormValues = Extract<StorageTypeFormValues<false>, { provider: StorageProviderType.SUPERNOVA }>;

export function useSupernova() {
  const tokens = useSelector(tokensSelector);
  const groups = useSelector((state: RootState) => state.tokenState.groups);
  const formats = useSelector((state: RootState) => state.tokenState.formats);
  const tokenFormat = useSelector(tokenFormatSelector);
  const activeTheme = useSelector(activeThemeSelector);
  const themes = useSelector(themesListSelector);
  const usedTokenSet = useSelector(usedTokenSetSelector);
  const storeTokenIdInJsonEditor = useSelector(storeTokenIdInJsonEditorSelector);
  const dispatch = useDispatch<Dispatch>();
  const localApiState = useSelector(localApiStateSelector);
  const { pushDialog, closePushDialog } = usePushDialog();

  const storageClientFactory = useCallback((context: SupernovaCredentials) => {
    const storageClient = new SupernovaTokenStorage(context.designSystemUrl, context.mapping, context.secret);
    return storageClient;
  }, []);

  const pushTokensToSupernova = useCallback(
    async (context: SupernovaCredentials, overrides?: PushOverrides): Promise<RemoteResponseData> => {
      const storage = await storageClientFactory(context);

      dispatch.uiState.setLocalApiState({ ...context });
      const pushSettings = await pushDialog({ state: 'initial', overrides });
      if (pushSettings) {
        try {
          const metadata = {
            tokenSetOrder: Object.keys(tokens),
          };
          const saved = await storage.save(
            {
              themes,
              tokens,
              metadata,
              ...documentSettings({ groups, formats }),
            },
            {
              storeTokenIdInJsonEditor,
              format: tokenFormat,
            },
          );
          if (saved === false) {
            closePushDialog();
            return { status: 'failure', errorMessage: 'Supernova did not save the tokens.' };
          }
          dispatch.uiState.setLocalApiState({ ...localApiState } as SupernovaCredentials);
          dispatch.uiState.setApiData({ ...context });
          dispatch.tokenState.setTokenData({
            values: tokens,
            ...documentSettings({ groups, formats }),
            themes,
            usedTokenSet,
            activeTheme,
            hasChangedRemote: true,
          });
          dispatch.tokenState.setRemoteData({
            tokens,
            themes,
            metadata,
            ...documentSettings({ groups, formats }),
          });
          const stringifiedRemoteTokens = JSON.stringify(compact([tokens, themes, TokenFormat.format]), null, 2);
          dispatch.tokenState.setLastSyncedState(stringifiedRemoteTokens);
          pushDialog({ state: 'success' });
          return {
            status: 'success',
            tokens,
            themes,
            metadata: {},
          };
        } catch (e: any) {
          closePushDialog();
          // Response can also be JSON because of how Supernova server works
          try {
            const parsedMessage = JSON.parse((e as any).message);
            if (parsedMessage?.message) {
              return {
                status: 'failure',
                errorMessage: parsedMessage.message,
              };
            }
          } catch (e) {
            console.error(e);
          }
          return {
            status: 'failure',
            errorMessage: (e as any).message,
          };
        }
      } else {
        return {
          status: 'success',
          tokens,
          themes,
          metadata: {},
        };
      }
    },
    [groups, formats, tokenFormat, storeTokenIdInJsonEditor, dispatch, storageClientFactory, pushDialog, closePushDialog, tokens, themes, localApiState, usedTokenSet, activeTheme],
  );

  const pullTokensFromSupernova = useCallback(async (context: SupernovaCredentials): Promise<RemoteResponseData | null> => {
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
        // If we didn't get a tokenSetOrder from metadata, use the order of the token sets as they appeared
        const sortedTokens = applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder ?? Object.keys(content.tokens));

        return {
          ...content,
          tokens: sortedTokens,
        };
      }
    } catch (e) {
      return {
        status: 'failure',
        errorMessage: ErrorMessages.SUPERNOVA_CREDENTIAL_ERROR,
      };
    }
    return null;
  }, [
    storageClientFactory,
  ]);

  // Function to initially check auth and sync tokens with Supernova
  const syncTokensWithSupernova = useCallback(
    async (context: SupernovaCredentials): Promise<RemoteResponseData> => {
      try {
        return (await pushTokensToSupernova(context)) as any;
      } catch (e) {
        notifyToUI('Error syncing with Supernova, check credentials', { error: true });
        return {
          status: 'failure',
          errorMessage: 'Beta error message',
        };
      }
    },
    [pushTokensToSupernova],
  );

  const addNewSupernovaCredentials = useCallback(
    async (context: SupernovaFormValues): Promise<RemoteResponseData> => {
      const data = await syncTokensWithSupernova(context);
      if (!data) {
        return {
          status: 'failure',
          errorMessage: 'Error syncing tokens',
        };
      }
      if (data.status === 'success') {
        AsyncMessageChannel.ReactInstance.message({
          type: AsyncMessageTypes.CREDENTIALS,
          credential: context,
        });
        if (!data.tokens) {
          notifyToUI('No tokens stored on remote');
        }
      } else {
        return {
          status: 'failure',
          errorMessage: data.errorMessage,
        };
      }
      return {
        status: 'success',
        tokens: data.tokens ?? tokens,
        themes: data.themes ?? themes,
        metadata: {},
      };
    },
    [syncTokensWithSupernova, tokens, themes, dispatch.tokenState, usedTokenSet, activeTheme],
  );

  return useMemo(
    () => ({
      addNewSupernovaCredentials,
      syncTokensWithSupernova,
      pushTokensToSupernova,
      pullTokensFromSupernova,
    }),
    [addNewSupernovaCredentials, syncTokensWithSupernova, pushTokensToSupernova, pullTokensFromSupernova],
  );
}
