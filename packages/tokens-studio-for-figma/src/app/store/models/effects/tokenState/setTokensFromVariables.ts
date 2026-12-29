import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth, reloadStudioProject, type StudioPushBatch } from '../../../providers/tokens-studio/tokensStudioOAuth';
import { notifyThemePushFailures, pushThemeToTokensStudioOAuth, type ThemePushFailure } from './utils/pushThemeToTokensStudioOAuth';
import {
  resolveSanitizedKey,
  sanitizeThemeForStudio,
  sanitizeTokenSetName,
} from './utils/sanitizeForStudio';
import { store } from '@/app/store';
import { importedTokensToCreateInStudio } from './utils/importedTokensToCreateInStudio';
import type { SetTokensFromVariablesPayload } from '@/types/payloads';
import { getStudioSimpleView } from '@/selectors/studioSimpleViewSelector';
import { notifyToUI } from '@/plugin/notifiers';
import { missingDefaultModeMessage, refusedSetsMessage, type MissingDefaultMode } from './utils/simpleViewImport';
import type { StudioSimpleCollection, StudioSimpleView } from '@/types/StudioSimpleView';

type TokenRow = { name: string; value: any; type: string; description?: string; token_set_id: string };
type SetToWrite = { setName: string; metaKey: string; meta: Record<string, any>; rows: TokenRow[] };
type Batch = { sets: SetToWrite[]; missingDefault?: MissingDefaultMode };

/**
 * The sets to write, one batch per Simple view collection, and one more for sets of no collection. Studio takes a
 * value for a mode that isn't the default only for a token its default mode has, already or from the same batch
 * (`refuse_simple_view_rows`), so a batch that would be refused is marked with the default mode it misses.
 */
function batchesByCollection(
  sets: SetToWrite[],
  view: StudioSimpleView | null,
  localTokens: Record<string, Array<{ name: string }>> = {},
): Batch[] {
  const batches = new Map<string, SetToWrite[]>();
  const collections = new Map<string, StudioSimpleCollection>();
  sets.forEach((set) => {
    const tokenSetId = set.rows[0]?.token_set_id;
    const collection = view?.collections.find((c) => c.modes.some((mode) => mode.tokenSetId === tokenSetId));
    const id = collection?.id ?? '';
    if (collection) collections.set(id, collection);
    batches.set(id, [...(batches.get(id) ?? []), set]);
  });
  return Array.from(batches.entries()).map(([id, batchSets]) => {
    const collection = collections.get(id);
    const defaultMode = collection?.modes.find((mode) => mode.id === collection.defaultModeId);
    if (!collection || !defaultMode?.tokenSetId) return { sets: batchSets };
    const rows = batchSets.flatMap((set) => set.rows);
    const inDefault = new Set([
      ...(localTokens[defaultMode.tokenSetName ?? ''] ?? []).map((token) => token.name),
      ...rows.filter((row) => row.token_set_id === defaultMode.tokenSetId).map((row) => row.name),
    ]);
    const refused = rows.some((row) => row.token_set_id !== defaultMode.tokenSetId && !inDefault.has(row.name));
    return refused
      ? { sets: batchSets, missingDefault: { collection: collection.name, mode: defaultMode.name } }
      : { sets: batchSets };
  });
}

export function setTokensFromVariables(dispatch: RematchDispatch<RootModel>) {
  return async (_payload: SetTokensFromVariablesPayload, _rootState: any): Promise<void> => {
    const currentState = store.getState();
    if (currentState?.uiState?.api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) return;

    const context = currentState.uiState.api;
    // Simple view: a Figma collection's modes land in the Studio collection and modes of the same names
    // (`<Collection>/<Mode>` sets). Studio makes sets only with a collection or mode, so a collection or mode
    // it doesn't have yet is left out, and the user is told to add it first.
    const simpleView = getStudioSimpleView(currentState);
    const isSimpleView = !!simpleView;
    const refusedSets: string[] = [];
    // Sets of a collection whose batch wasn't sent or was refused.
    const droppedSets: string[] = [];
    const missingDefaults: MissingDefaultMode[] = [];
    // One sign-in message for the whole import, not one per set.
    const signIn: StudioPushBatch = {};
    const hasChangeSetId = !!(context as any)?.changeSetId;
    // Plugin-only flows keep the raw names: this effect only runs for TOKENS_STUDIO_OAUTH.
    const newTokens = importedTokensToCreateInStudio(currentState.tokenState);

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

      // Create token sets sequentially (no batch API), then batch-create their tokens.
      const written: SetToWrite[] = [];

      for (const [setName, tokens] of Object.entries(tokensBySet)) {
        // `setName` is sanitized but the metadata map is still keyed by the raw
        // Figma name, so an exact lookup would miss and create a duplicate set.
        // Write back under the resolved key for the same reason.
        const metadata = store.getState().tokenState.tokenSetMetadata as Record<string, any>;
        const metaKey = resolveSanitizedKey(metadata, setName, sanitizeTokenSetName) ?? setName;
        let tokenSetId = metadata[metaKey]?.id;
        let key = metaKey;
        let meta = metadata[metaKey];

        if (!tokenSetId && isSimpleView) {
          refusedSets.push(setName);
        } else if (!tokenSetId) {
          // eslint-disable-next-line no-await-in-loop
          const setResult = await pushToTokensStudioOAuth({
            context: context as any,
            action: 'CREATE_TOKEN_SET',
            data: { name: setName },
            batch: signIn,
          });

          if (setResult?.data?.id) {
            tokenSetId = setResult.data.id;
            key = setName;
            meta = { id: tokenSetId, isDynamic: false };
            dispatch.tokenState.setTokenSetMetadata({
              ...store.getState().tokenState.tokenSetMetadata,
              [setName]: meta,
            });
          }
        }

        if (tokenSetId) {
          written.push({
            setName,
            metaKey: key,
            meta,
            rows: tokens.map((token) => ({
              name: token.name,
              value: token.value,
              type: token.type,
              description: token.description,
              token_set_id: tokenSetId,
            })),
          });
        }
      }

      // One batch per Simple view collection: Studio refuses a whole batch for one collection's rows.
      const batches = isSimpleView ? batchesByCollection(written, simpleView, currentState.tokenState.tokens) : [{ sets: written }];
      for (const batch of batches) {
        const rows = batch.sets.flatMap((set) => set.rows);
        if (batch.missingDefault) {
          missingDefaults.push(batch.missingDefault);
          droppedSets.push(...batch.sets.map((set) => set.setName));
        } else if (rows.length > 0) {
          // eslint-disable-next-line no-await-in-loop
          const result = await pushToTokensStudioOAuth({
            context: context as any,
            action: 'BATCH_CREATE_TOKENS',
            data: rows,
            batch: signIn,
          });
          if (result) {
            // Mark fromVariableImport so createMultipleTokens skips these sets when the user confirms in the
            // ImportedTokensDialog, avoiding duplicate writes. Only what Studio took: a refused set stays unmarked.
            const metadata = store.getState().tokenState.tokenSetMetadata as Record<string, any>;
            dispatch.tokenState.setTokenSetMetadata({
              ...metadata,
              ...Object.fromEntries(batch.sets.map((set) => (
                [set.metaKey, { ...set.meta, ...metadata[set.metaKey], fromVariableImport: true }]
              ))),
            });
          } else if (isSimpleView) {
            // Studio refused the batch and said why. Nothing of it reached Studio, so nothing of it is imported.
            droppedSets.push(...batch.sets.map((set) => set.setName));
          }
        }
      }
    }

    // Yield the event loop before reading importedThemes. When hasChangeSetId is false there are
    // no awaits above, so without this yield the effect runs synchronously and reads importedThemes
    // before setThemesFromVariables (dispatched next in Initiator.tsx) has populated it.
    await Promise.resolve();

    // Push themes after token sets are created (so selected_token_sets are ready). Without new tokens there are no
    // sets to wait for, and setThemesFromVariables pushes them instead: pushing here too would send each theme twice.
    const stateAfterSets = store.getState();
    const { importedThemes } = stateAfterSets.tokenState;
    if (hasChangeSetId && newTokens.length > 0 && importedThemes) {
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

    if (refusedSets.length > 0) notifyToUI(refusedSetsMessage(refusedSets), { error: true });
    if (missingDefaults.length > 0) notifyToUI(missingDefaultModeMessage(missingDefaults), { error: true });

    const notImported = [...refusedSets, ...droppedSets];
    if (notImported.length > 0) {
      // Nothing left to import there: take these tokens out of the dialog, so Import all doesn't add them locally.
      const { newTokens: shownNew = [], updatedTokens: shownUpdated = [] } = store.getState().tokenState.importedTokens ?? {};
      const refusedParents = [...shownNew, ...shownUpdated]
        .map((token) => token.parent ?? '')
        .filter((parent) => parent && notImported.includes(sanitizeTokenSetName(parent)));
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
