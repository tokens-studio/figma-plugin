import { startTransaction } from '@sentry/react';
import { documentSender } from '@/protocol/documentUpdates';
import { documentSettings, DocumentSettings } from '@/core/formats/document';
import { TokenEngine } from '@/core';

import { Dispatch } from '@/app/store';
import { notifyToUI } from '../../plugin/notifiers';
import { updateJSONBinTokens } from './providers/jsonbin';
import { updateGenericVersionedTokens } from './providers/generic/versionedStorage';
import { track } from '@/utils/analytics';
import type { AnyTokenList } from '@/types/tokens';
import type { ThemeObjectsList, UsedTokenSetsMap } from '@/types';
import type { SettingsState } from './models/settings';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { StorageType, StorageTypeCredentials } from '@/types/StorageType';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';

const documentEngine = new TokenEngine();
const sendDocument = documentSender((message) => AsyncMessageChannel.ReactInstance.message(message));

type UpdateTokensOnSourcesPayload = {
  editedToken?: string;
  tokens: Record<string, AnyTokenList> | null;
  groups?: DocumentSettings['groups'];
  formats?: DocumentSettings['formats'];
  compressedTokens: string;
  tokenValues: Record<string, AnyTokenList>;
  usedTokenSet: UsedTokenSetsMap;
  themes: ThemeObjectsList;
  compressedThemes: string;
  activeTheme: Record<string, string>;
  settings: SettingsState;
  updatedAt: string;
  shouldUpdateRemote: boolean;
  isLocal: boolean;
  editProhibited: boolean;
  storageType: StorageType;
  lastUpdatedAt: string;
  api: StorageTypeCredentials;
  checkForChanges: boolean;
  shouldSwapStyles?: boolean;
  collapsedTokenSets: string[];
  storeTokenIdInJsonEditor: boolean
  dispatch: Dispatch
  tokenFormat: TokenFormatOptions
  tokensSize: number
  themesSize: number
  /** Flat map of tokenName → resolved value from the Studio gRPC server (theme delta only). */
  serverResolvedTokens?: Record<string, string> | null;
};

const versionedProviders = {
  [StorageProviderType.JSONBIN]: { update: updateJSONBinTokens, message: 'Updating JSONBin...' },
  [StorageProviderType.GENERIC_VERSIONED_STORAGE]: { update: updateGenericVersionedTokens, message: 'Updating Generic Remote...' },
};

export default async function updateTokensOnSources({
  editedToken,
  tokens,
  tokenValues,
  usedTokenSet,
  themes,
  activeTheme,
  settings,
  updatedAt,
  shouldUpdateRemote = true,
  isLocal,
  editProhibited,
  storageType,
  api,
  lastUpdatedAt,
  checkForChanges,
  shouldSwapStyles,
  collapsedTokenSets,
  storeTokenIdInJsonEditor,
  dispatch,
  tokenFormat,
  groups,
  formats,
  compressedTokens,
  compressedThemes,
  serverResolvedTokens,
}: UpdateTokensOnSourcesPayload) {
  const { provider } = storageType;
  if (tokenValues && !isLocal && shouldUpdateRemote && !editProhibited && api
    && (provider === StorageProviderType.JSONBIN || provider === StorageProviderType.GENERIC_VERSIONED_STORAGE)) {
    const { message, update } = versionedProviders[provider];
    notifyToUI(message);
    update({
      tokenFormat,
      ...documentSettings({ groups, formats }),
      tokens: tokenValues,
      themes,
      context: api,
      updatedAt,
      oldUpdatedAt: lastUpdatedAt,
      storeTokenIdInJsonEditor,
      dispatch,
    }).then((result) => {
      if (result && !('errorMessage' in result)) {
        const sets = Object.values(tokenValues);
        track('pushTokens', {
          provider, setCount: sets.length, tokensCount: sets.reduce((sum, set) => sum + set.length, 0), themeCount: themes.length, tokenFormat,
        });
      }
    });
  }

  const mergedTokens = tokens
    ? documentEngine.resolve(tokens, { usedSets: usedTokenSet, serverValues: serverResolvedTokens })
    : null;

  const tokensSize = (compressedTokens.length / 1024) * 2; // UTF-16 uses 2 bytes per character
  const themesSize = (compressedThemes.length / 1024) * 2;

  const transaction = startTransaction({
    op: 'transaction',
    name: 'Update Tokens',
  });
  await sendDocument({
    type: AsyncMessageTypes.UPDATE,
    ...(editedToken && mergedTokens && { affectedNames: Array.from(documentEngine.affectedBy([editedToken])) }),
    tokenValues,
    ...documentSettings({ groups, formats }),
    tokens: mergedTokens,
    themes,
    updatedAt,
    settings,
    usedTokenSet,
    checkForChanges,
    activeTheme,
    shouldSwapStyles,
    collapsedTokenSets,
    tokenFormat,
    storageProvider: storageType.provider,
    storageSize: (tokensSize + themesSize),
    compressedTokens,
    compressedThemes,
  }).then((result) => {
    transaction?.setMeasurement('nodes', result.nodes, '');
  }).catch((error) => {
    console.error('Document update failed', error);
    notifyToUI('Could not confirm the document update. Check your changes before closing.', { error: true });
  }).finally(() => transaction?.finish());
}
