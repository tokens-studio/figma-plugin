import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth } from '../../../providers/tokens-studio/tokensStudioOAuth';
import type { RootState } from '@/app/store';
import type { EditSingleTokenData } from '@/app/store/useManageTokens';
import type { StorageTypeCredential, TokensStudioOAuthStorageType } from '@/types/StorageType';
import { notifyToUI } from '@/plugin/notifiers';

const tokensLabel = (count: number) => (count === 1 ? 'token' : 'tokens');

// Fires when the user clicks "Import all" or "Update all" in ImportedTokensDialog (via importMultipleTokens).
// For Tokens Studio OAuth projects this saves the changed values to Studio, one token at a time like the editToken
// effect: there is no batch update.
//
// Only tokens Studio has in that set, as the last pull read it, are saved. The changed tokens of a renamed
// collection still carry the ids of the old set's tokens, and setTokensFromVariables already wrote them to the new set.
export function editMultipleTokens(_dispatch: RematchDispatch<RootModel>) {
  return async (payload: EditSingleTokenData[], rootState: RootState): Promise<void> => {
    if (rootState?.uiState?.api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) return;
    if (!payload?.length) return;

    const context = rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>;
    const { tokens, tokenSetMetadata, remoteData } = rootState.tokenState;
    const edits = payload.flatMap(({ parent, name }) => {
      const token = tokens[parent]?.find((t) => t.name === name);
      const id = token?.$extensions?.id;
      const inStudioSet = !!id && (remoteData?.tokens?.[parent] ?? []).some((t) => t.$extensions?.id === id);
      if (!token || !inStudioSet) return [];
      return [{
        id,
        name: token.name,
        value: token.value,
        type: token.type,
        description: token.description,
        token_set_id: (tokenSetMetadata[parent] as { id?: string } | undefined)?.id,
        $deprecated: token.$deprecated || null,
      }];
    });

    let saved = 0;
    const errors: string[] = [];
    // One at a time: writes to a branch queue behind each other on the server.
    for (const data of edits) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const result = await pushToTokensStudioOAuth({
          context,
          action: 'EDIT_TOKEN',
          data,
          rethrowErrors: true,
          notifyOnSuccess: false,
        });
        if (result) saved += 1;
      } catch (error) {
        errors.push(error instanceof Error ? error.message : 'Unknown error');
      }
    }

    // One message for the whole import rather than one per token. Success goes first: an error message stays
    // until the user dismisses it and hides what follows.
    if (saved) notifyToUI(`Saved ${saved} ${tokensLabel(saved)} to Tokens Studio`);
    if (errors.length) {
      notifyToUI(`Could not save ${errors.length} ${tokensLabel(errors.length)} to Tokens Studio: ${errors[0]}`, { error: true });
    }
  };
}
