import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth, reloadStudioProject } from '../../../providers/tokens-studio/tokensStudioOAuth';
import { notifyThemePushFailures, pushThemeToTokensStudioOAuth, type ThemePushFailure } from './utils/pushThemeToTokensStudioOAuth';
import {
  resolveSanitizedKey,
  sanitizeNewTokensForStudio,
  sanitizeThemeForStudio,
  sanitizeTokenSetName,
} from './utils/sanitizeForStudio';
import { store } from '@/app/store';
import type { SetTokensFromVariablesPayload } from '@/types/payloads';
import { getStudioSimpleView } from '@/selectors/studioSimpleViewSelector';
import { notifyToUI } from '@/plugin/notifiers';
import { refusedSetsMessage } from './utils/simpleViewImport';

export function setTokensFromVariables(dispatch: RematchDispatch<RootModel>) {
  return async (_payload: SetTokensFromVariablesPayload, _rootState: any): Promise<void> => {
    const currentState = store.getState();
    if (currentState?.uiState?.api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) return;

    const context = currentState.uiState.api;
    // Simple view: a Figma collection's modes land in the Studio collection and modes of the same names
    // (`<Collection>/<Mode>` sets). Studio makes sets only with a collection or mode, so a collection or mode
    // it doesn't have yet is left out, and the user is told to add it first.
    const isSimpleView = !!getStudioSimpleView(currentState);
    const refusedSets: string[] = [];
    const hasChangeSetId = !!(context as any)?.changeSetId;
    const { importedTokens, tokens: localTokens = {} } = currentState.tokenState;
    // Changed tokens of a renamed collection are listed as updates, but their set is new in Studio too.
    const updatedTokensInNewSets = (importedTokens?.updatedTokens || []).filter((token) => token.parent && !localTokens[token.parent]);
    // Sanitize at the studio boundary: strip characters that would corrupt the
    // ledger's reference or token-set parsing. Plugin-only flows still receive
    // the raw names because this effect only runs for TOKENS_STUDIO_OAUTH.
    const newTokens = sanitizeNewTokensForStudio([...(importedTokens?.newTokens || []), ...updatedTokensInNewSets]);

    // Only create token sets and tokens if changeSetId is present — the REST API requires it.
    // changeSetId is populated after pulling from the REST API for a specific branch.
    if (hasChangeSetId && newTokens.length > 0) {
      // Group new tokens by their parent set name
      const tokensBySet: Record<string, typeof newTokens> = {};
      newTokens.forEach((token) => {
        const parent = token.parent!;
        if (!tokensBySet[parent]) {
          tokensBySet[parent] = [];
        }
        tokensBySet[parent].push(token);
      });

      // Create token sets sequentially (no batch API), then batch-create all their tokens in one call.
      const allTokensToCreate: Array<{ name: string; value: any; type: string; description?: string; token_set_id: string }> = [];

      for (const [setName, tokens] of Object.entries(tokensBySet)) {
        // `setName` is sanitized but the metadata map is still keyed by the raw
        // Figma name, so an exact lookup would miss and create a duplicate set.
        // Write back under the resolved key for the same reason.
        const metadata = store.getState().tokenState.tokenSetMetadata as Record<string, any>;
        const metaKey = resolveSanitizedKey(metadata, setName, sanitizeTokenSetName) ?? setName;
        const existingMeta = metadata[metaKey];
        let tokenSetId = existingMeta?.id;

        if (tokenSetId) {
          // Set already exists on the server — mark it so createMultipleTokens skips it when
          // the user confirms in ImportedTokensDialog, avoiding duplicate token writes.
          if (!existingMeta?.fromVariableImport) {
            dispatch.tokenState.setTokenSetMetadata({
              ...store.getState().tokenState.tokenSetMetadata,
              [metaKey]: { ...existingMeta, fromVariableImport: true } as any,
            });
          }
        } else if (isSimpleView) {
          refusedSets.push(setName);
        } else {
          // eslint-disable-next-line no-await-in-loop
          const setResult = await pushToTokensStudioOAuth({
            context: context as any,
            action: 'CREATE_TOKEN_SET',
            data: { name: setName },
          });

          if (setResult?.data?.id) {
            tokenSetId = setResult.data.id;
            // Mark fromVariableImport so createMultipleTokens skips these sets when the user
            // confirms in the ImportedTokensDialog, avoiding duplicate writes.
            dispatch.tokenState.setTokenSetMetadata({
              ...store.getState().tokenState.tokenSetMetadata,
              [setName]: { id: tokenSetId, isDynamic: false, fromVariableImport: true } as any,
            });
          }
        }

        if (tokenSetId) {
          tokens.forEach((token) => {
            allTokensToCreate.push({
              name: token.name,
              value: token.value,
              type: token.type,
              description: token.description,
              token_set_id: tokenSetId,
            });
          });
        }
      }

      // Batch-create all tokens in a single request.
      if (allTokensToCreate.length > 0) {
        await pushToTokensStudioOAuth({
          context: context as any,
          action: 'BATCH_CREATE_TOKENS',
          data: allTokensToCreate,
        });
      }
    }

    // Yield the event loop before reading importedThemes. When hasChangeSetId is false there are
    // no awaits above, so without this yield the effect runs synchronously and reads importedThemes
    // before setThemesFromVariables (dispatched next in Initiator.tsx) has populated it.
    await Promise.resolve();

    // Push themes after token sets are created (so selected_token_sets are ready).
    // setThemesFromVariables skips this when new tokens are present to avoid
    // sending theme options before token sets exist on the server.
    const stateAfterSets = store.getState();
    const { importedThemes } = stateAfterSets.tokenState;
    if (hasChangeSetId && importedThemes) {
      // Simple view: Studio keeps the modes and their sets; only existing modes take the variable references.
      const newThemesToPush = isSimpleView
        ? []
        : (importedThemes.newThemes || []).map((t: any) => sanitizeThemeForStudio({ ...t, id: undefined }));
      const updatedThemesToPush = (importedThemes.updatedThemes || []).map((t: any) => sanitizeThemeForStudio(t));
      // Push themes sequentially so that a shared theme group (e.g. "appearances") is only created
      // once — concurrent pushes would both see groupId=null and create duplicate groups.
      const failures: ThemePushFailure[] = [];
      for (const theme of [...newThemesToPush, ...updatedThemesToPush]) {
        // eslint-disable-next-line no-await-in-loop
        const result = await pushThemeToTokensStudioOAuth(theme, stateAfterSets, dispatch, { notifyOnFailure: false });
        if (!result.ok) failures.push(result.failure);
      }
      // One message for the whole import rather than one per refused theme.
      notifyThemePushFailures(failures);
    }

    if (refusedSets.length > 0) {
      notifyToUI(refusedSetsMessage(refusedSets), { error: true });
      // Nothing left to import there: take these tokens out of the dialog, so Import all doesn't add them locally.
      const { newTokens: shownNew = [], updatedTokens: shownUpdated = [] } = store.getState().tokenState.importedTokens ?? {};
      const refusedParents = [...shownNew, ...shownUpdated]
        .map((token) => token.parent ?? '')
        .filter((parent) => parent && refusedSets.includes(sanitizeTokenSetName(parent)));
      dispatch.tokenState.removeImportedTokensOfSets(Array.from(new Set(refusedParents)));
      const importedSets = Object.entries(store.getState().tokenState.tokenSetMetadata as Record<string, any>)
        .filter(([, meta]) => meta?.fromVariableImport)
        .map(([name]) => name);
      // Drop the local copies of what Studio didn't get.
      await reloadStudioProject();
      // The reload replaced the metadata: mark the written sets again, so Import all doesn't write them twice.
      const metadata = store.getState().tokenState.tokenSetMetadata as Record<string, any>;
      dispatch.tokenState.setTokenSetMetadata({
        ...metadata,
        ...Object.fromEntries(importedSets.filter((name) => metadata[name]).map((name) => (
          [name, { ...metadata[name], fromVariableImport: true } as any]
        ))),
      });
    }
  };
}
