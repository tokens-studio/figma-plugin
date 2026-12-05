import { store } from '@/app/store';
import { notifyToUI } from '@/plugin/notifiers';
import { getStudioSimpleView } from '@/selectors/studioSimpleViewSelector';
import { RestApiError } from '@/utils/tokensStudio/restApi';
import { describeSimpleViewRefusal } from '@/utils/tokensStudio/simpleView';
import { studioText } from '@/utils/tokensStudio/studioText';
import type { StudioSimpleCollection, StudioSimpleMode } from '@/types/StudioSimpleView';
import { pushToTokensStudioOAuth, reloadStudioProject } from './tokensStudioOAuth';

// Theme management in a Tokens Studio project in Simple view (Studio ADR-182). Studio creates, renames,
// deletes and orders each collection's and mode's token sets itself, so every write is followed by a pull
// that brings the plugin's sets, themes and selections in line.

function failureReason(error: unknown): string {
  const refusal = describeSimpleViewRefusal(error);
  if (refusal) return refusal.message;
  if (error instanceof RestApiError && error.detail) return error.detail;
  return error instanceof Error ? error.message : 'Unknown error';
}

async function runSteps(
  steps: Array<{ action: string; data: Record<string, unknown> }>,
  { success, failure }: { success: string | ((results: any[]) => string); failure: string },
  context: any,
): Promise<boolean> {
  const results: any[] = [];
  try {
    for (const step of steps) {
      // eslint-disable-next-line no-await-in-loop
      const result = await pushToTokensStudioOAuth({
        context,
        action: step.action,
        data: step.data,
        rethrowErrors: true,
        notifyOnSuccess: false,
      });
      // Null without an error: no access token or no change set for the branch, already reported.
      if (!result) return false;
      results.push(result);
    }
  } catch (error) {
    notifyToUI(studioText('simpleView.toasts.failedWithReason', { failure, reason: failureReason(error) }), { error: true });
    // A refused write may follow a step that went through, or the plugin's copy may be stale.
    await reloadStudioProject();
    return false;
  }
  notifyToUI(typeof success === 'function' ? success(results) : success);
  await reloadStudioProject();
  return true;
}

// Writes still running, with the pull after each. The UI disables Simple view actions until it is 0.
let pendingWrites = 0;

async function runSimpleWrite(
  steps: Array<{ action: string; data: Record<string, unknown> }>,
  { success, failure }: { success: string | ((results: any[]) => string); failure: string },
): Promise<boolean> {
  const state = store.getState();
  // Only for a project in Simple view: every other project keeps the plugin's usual flows. A dialog opened while
  // the project was in Simple view can still submit after a pull found it Advanced: say why nothing happened.
  if (!getStudioSimpleView(state)) {
    notifyToUI(studioText('simpleView.toasts.notSimpleAnymore'), { error: true });
    return false;
  }
  const context = state.uiState.api as any;
  pendingWrites += 1;
  store.dispatch.tokenState.setStudioSimpleWritePending(true);
  try {
    return await runSteps(steps, { success, failure }, context);
  } finally {
    pendingWrites -= 1;
    if (pendingWrites === 0) store.dispatch.tokenState.setStudioSimpleWritePending(false);
  }
}

export function addSimpleCollection(name: string) {
  return runSimpleWrite(
    [{ action: 'SIMPLE_CREATE_COLLECTION', data: { name } }],
    { success: studioText('simpleView.toasts.addedCollection', { name }), failure: studioText('simpleView.toasts.addCollectionFailed', { name }) },
  );
}

export function renameSimpleCollection(collection: StudioSimpleCollection, name: string) {
  return runSimpleWrite(
    [{ action: 'UPDATE_THEME_GROUP', data: { id: collection.id, name } }],
    {
      success: studioText('simpleView.toasts.renamedCollection', { oldName: collection.name, name }),
      failure: studioText('simpleView.toasts.renameCollectionFailed', { name: collection.name }),
    },
  );
}

export function deleteSimpleCollection(collection: StudioSimpleCollection) {
  return runSimpleWrite(
    [{ action: 'DELETE_THEME_GROUP', data: { id: collection.id } }],
    {
      success: studioText('simpleView.toasts.deletedCollection', { name: collection.name }),
      failure: studioText('simpleView.toasts.deleteCollectionFailed', { name: collection.name }),
    },
  );
}

export function addSimpleMode(collection: StudioSimpleCollection, name: string) {
  return runSimpleWrite(
    [{ action: 'SIMPLE_CREATE_MODE', data: { collectionId: collection.id, name } }],
    {
      success: studioText('simpleView.toasts.addedMode', { name, collection: collection.name }),
      failure: studioText('simpleView.toasts.addModeFailed', { name }),
    },
  );
}

export function renameSimpleMode(mode: StudioSimpleMode, name: string) {
  return runSimpleWrite(
    [{ action: 'UPDATE_THEME', data: { id: mode.id, name } }],
    {
      success: studioText('simpleView.toasts.renamedMode', { oldName: mode.name, name }),
      failure: studioText('simpleView.toasts.renameModeFailed', { name: mode.name }),
    },
  );
}

export function deleteSimpleMode(mode: StudioSimpleMode) {
  return runSimpleWrite(
    [{ action: 'DELETE_THEME', data: { id: mode.id } }],
    {
      success: studioText('simpleView.toasts.deletedMode', { name: mode.name }),
      failure: studioText('simpleView.toasts.deleteModeFailed', { name: mode.name }),
    },
  );
}

export function setSimpleDefaultMode(collection: StudioSimpleCollection, mode: StudioSimpleMode) {
  return runSimpleWrite(
    [{ action: 'SIMPLE_SET_DEFAULT_MODE', data: { collectionId: collection.id, modeId: mode.id } }],
    {
      success: studioText('simpleView.toasts.defaultMode', { name: mode.name, collection: collection.name }),
      failure: studioText('simpleView.toasts.defaultModeFailed', { name: mode.name }),
    },
  );
}

/**
 * A mode moved to the top becomes the default. Until Studio makes "move to first" set the default itself, a new
 * first mode is also set as the default explicitly. A reorder that keeps the first mode first keeps the default,
 * even when the default isn't the first mode: setting it rewrites every mode's set in Studio.
 */
export function reorderSimpleModes(collection: StudioSimpleCollection, orderedModeIds: string[]) {
  const steps: Array<{ action: string; data: Record<string, unknown> }> = [
    { action: 'SIMPLE_REORDER_MODES', data: { collectionId: collection.id, orderedIds: orderedModeIds } },
  ];
  const first = orderedModeIds[0];
  const newDefault = first && first !== collection.modes[0]?.id && first !== collection.defaultModeId
    ? collection.modes.find((mode) => mode.id === first)
    : undefined;
  if (newDefault) {
    steps.push({ action: 'SIMPLE_SET_DEFAULT_MODE', data: { collectionId: collection.id, modeId: newDefault.id } });
  }
  return runSimpleWrite(steps, {
    // Setting the default rewrites every mode's set in Studio, so the message says it happened.
    success: newDefault
      ? studioText('simpleView.toasts.reorderedNewDefault', { collection: collection.name, name: newDefault.name })
      : studioText('simpleView.toasts.reordered', { collection: collection.name }),
    failure: studioText('simpleView.toasts.reorderFailed', { collection: collection.name }),
  });
}

export function copySimpleModeValues(into: StudioSimpleMode, from: StudioSimpleMode) {
  return runSimpleWrite(
    [{ action: 'SIMPLE_COPY_MODE_VALUES', data: { modeId: into.id, fromModeId: from.id } }],
    {
      success: (results) => {
        const count = results[0]?.data?.written_count;
        const names = { from: from.name, into: into.name };
        return typeof count === 'number'
          ? studioText('simpleView.toasts.copiedValues', { count, ...names })
          : studioText('simpleView.toasts.copiedAllValues', names);
      },
      failure: studioText('simpleView.toasts.copyValuesFailed', { from: from.name }),
    },
  );
}
