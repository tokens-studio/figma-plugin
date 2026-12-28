import { store } from '@/app/store';
import { notifyToUI } from '@/plugin/notifiers';
import { getStudioSimpleView } from '@/selectors/studioSimpleViewSelector';
import type { StudioSimpleCollection, StudioSimpleMode, StudioSimpleView } from '@/types/StudioSimpleView';
import * as change from '@/utils/tokensStudio/simpleViewChanges';
import { studioText } from '@/utils/tokensStudio/studioText';
import { pushToTokensStudioOAuth } from './tokensStudioOAuth';
import { newLocalTokenSet, renameLocalTokenSet } from './studioPlaceholders';
import {
  enqueueStudioWrite, localId, newPlaceholder, requestStudioPull, studioId, unlessRefused, type StudioSlice,
} from './studioWrites';

// Theme management in a Tokens Studio project in Simple view (Studio ADR-182). Each action shows in the plugin at
// once and goes to Studio in the background (see studioWrites). Studio creates, renames, deletes and orders each
// collection's and mode's token sets itself, so the project is pulled again once the writes are through.

type Step = { action: string; data: Record<string, unknown> };

type SimpleWrite = {
  /**
   * The requests, built when the write is sent: by then Studio has assigned the ids of what came before. Undefined
   * when there is nothing to send and nothing to tell the user.
   */
  steps: () => Step[] | undefined;
  /** The write's change to the collections and modes. Ids in it may be placeholders: look them up with `localId`. */
  change: (view: StudioSimpleView | null) => StudioSimpleView | null;
  success: string | ((results: any[]) => string);
  failure: string;
  /** Token sets to show at once, for a new collection or mode. */
  sets?: string[];
  /** Sets to rename at once, as Studio renames them with their collection or mode: `[from, to]`. */
  renames?: Array<[string, string]>;
  confirm?: (results: any[]) => Record<string, string>;
  /** Records what Studio assigned in the plugin's state, while it still shows the project. */
  record?: (results: any[]) => void;
  creates?: string[];
};

const simpleViewSlice: StudioSlice<StudioSimpleView | null> = {
  key: 'studioSimpleView',
  read: () => store.getState().tokenState.studioSimpleView,
  write: (view) => store.dispatch.tokenState.setStudioSimpleView(view),
};

function renameSets(renames: Array<[string, string]>) {
  if (!renames.length) return;
  store.dispatch.tokenState.renameStudioTokenSets(renames);
  // A set Studio hasn't confirmed yet keeps its placeholder under the new name.
  renames.forEach(([from, to]) => renameLocalTokenSet(from, to));
}

function runSimpleWrite({
  steps, change: changeView, success, failure, sets = [], renames = [], confirm, record, creates,
}: SimpleWrite): Promise<boolean> {
  const state = store.getState();
  // Only for a project in Simple view: every other project keeps the plugin's usual flows. A dialog opened while
  // the project was in Simple view can still submit after a pull found it Advanced: say why nothing happened.
  if (!getStudioSimpleView(state)) {
    notifyToUI(studioText('simpleView.toasts.notSimpleAnymore'), { error: true });
    return Promise.resolve(false);
  }
  const context = state.uiState.api as any;
  const addedSets = sets.filter((set) => !(set in state.tokenState.tokens));

  return enqueueStudioWrite<any[]>({
    failure,
    creates,
    rebase: { slice: simpleViewSlice, change: changeView },
    apply: () => {
      addedSets.forEach((set) => store.dispatch.tokenState.addStudioTokenSet(set));
      renameSets(renames);
    },
    revert: () => {
      if (!addedSets.length && !renames.length) return;
      addedSets.forEach((set) => store.dispatch.tokenState.removeStudioTokenSet(set));
      renameSets(renames.map(([from, to]) => [to, from]));
      store.dispatch.tokenState.updateDocument({ updateRemote: false, shouldUpdateNodes: false });
    },
    send: async () => {
      const requests = steps();
      if (!requests) return null;
      const results: any[] = [];
      for (const step of requests) {
        // eslint-disable-next-line no-await-in-loop
        const result = await pushToTokensStudioOAuth({
          context,
          action: step.action,
          data: step.data,
          rethrowErrors: true,
          notifyOnSuccess: false,
        });
        // Null without an error: no change set for the branch, already reported.
        if (!result) {
          // Studio has the steps before this one, which the plugin takes back out. Not awaited: the pull waits for
          // this write to be through.
          if (results.length) requestStudioPull();
          return null;
        }
        results.push(result);
      }
      return results;
    },
    confirm: (results) => {
      const ids = confirm?.(results);
      notifyToUI(typeof success === 'function' ? success(results) : success);
      return ids;
    },
    record,
    stillCurrent: () => {
      const api = store.getState().uiState.api as any;
      return api?.id === context?.id && api?.branch === context?.branch;
    },
    // Studio writes the sets with the collection or mode, and only a pull brings them in.
    pullWhenIdle: true,
  });
}

/** Records the id Studio gave a new mode's own set, so tokens can be written to it before the next pull. */
function recordSetId(setName: string, setId: unknown) {
  if (typeof setId === 'string' && setId) store.dispatch.tokenState.setStudioTokenSetId({ name: setName, id: setId });
}

export function addSimpleCollection(name: string) {
  const collectionId = newPlaceholder('collection');
  const modeId = newPlaceholder('mode');
  const setName = `${name}/Default`;
  const localSet = newLocalTokenSet(setName);
  let setId: string | undefined;
  return runSimpleWrite({
    steps: () => [{ action: 'SIMPLE_CREATE_COLLECTION', data: { name } }],
    // Studio gives a new collection a mode named "Default", with its own set.
    change: (view) => change.addCollection(view, {
      id: localId(collectionId),
      name,
      defaultModeId: localId(modeId),
      modes: [{
        id: localId(modeId), name: 'Default', ...(setId ? { tokenSetId: setId } : {}), tokenSetName: setName,
      }],
    }),
    sets: [setName],
    creates: [collectionId, modeId, localSet],
    confirm: ([result]) => {
      setId = result?.meta?.token_set_id;
      return {
        ...(result?.data?.id ? { [collectionId]: result.data.id } : {}),
        ...(result?.meta?.theme_option_id ? { [modeId]: result.meta.theme_option_id } : {}),
        ...(setId ? { [localSet]: setId } : {}),
      };
    },
    record: () => recordSetId(setName, setId),
    success: studioText('simpleView.toasts.addedCollection', { name }),
    failure: studioText('simpleView.toasts.addCollectionFailed', { name }),
  });
}

export function renameSimpleCollection(collection: StudioSimpleCollection, name: string) {
  return runSimpleWrite({
    renames: collection.modes.flatMap((mode) => (
      mode.tokenSetName === `${collection.name}/${mode.name}` ? [[mode.tokenSetName, `${name}/${mode.name}`] as [string, string]] : []
    )),
    steps: () => [{ action: 'UPDATE_THEME_GROUP', data: { id: studioId(collection.id), name } }],
    change: (view) => change.renameCollection(view, localId(collection.id), name),
    success: studioText('simpleView.toasts.renamedCollection', { oldName: collection.name, name }),
    failure: studioText('simpleView.toasts.renameCollectionFailed', { name: collection.name }),
  });
}

export function deleteSimpleCollection(collection: StudioSimpleCollection) {
  return runSimpleWrite({
    // A collection Studio refused to create is already gone.
    steps: () => unlessRefused(() => [{ action: 'DELETE_THEME_GROUP', data: { id: studioId(collection.id) } }])?.value,
    change: (view) => change.removeCollection(view, localId(collection.id)),
    success: studioText('simpleView.toasts.deletedCollection', { name: collection.name }),
    failure: studioText('simpleView.toasts.deleteCollectionFailed', { name: collection.name }),
  });
}

export function addSimpleMode(collection: StudioSimpleCollection, name: string) {
  const modeId = newPlaceholder('mode');
  const setName = `${collection.name}/${name}`;
  const localSet = newLocalTokenSet(setName);
  let setId: string | undefined;
  return runSimpleWrite({
    steps: () => [{ action: 'SIMPLE_CREATE_MODE', data: { collectionId: studioId(collection.id), name } }],
    change: (view) => change.addMode(view, localId(collection.id), {
      id: localId(modeId), name, ...(setId ? { tokenSetId: setId } : {}), tokenSetName: setName,
    }),
    sets: [setName],
    creates: [modeId, localSet],
    confirm: ([result]) => {
      setId = result?.meta?.token_set_id;
      return {
        ...(result?.data?.id ? { [modeId]: result.data.id } : {}),
        ...(setId ? { [localSet]: setId } : {}),
      };
    },
    record: () => recordSetId(setName, setId),
    success: studioText('simpleView.toasts.addedMode', { name, collection: collection.name }),
    failure: studioText('simpleView.toasts.addModeFailed', { name }),
  });
}

export function renameSimpleMode(mode: StudioSimpleMode, name: string) {
  const folder = mode.tokenSetName?.endsWith(`/${mode.name}`) ? mode.tokenSetName.slice(0, -mode.name.length - 1) : null;
  return runSimpleWrite({
    renames: folder ? [[mode.tokenSetName!, `${folder}/${name}`]] : [],
    steps: () => [{ action: 'UPDATE_THEME', data: { id: studioId(mode.id), name } }],
    change: (view) => change.renameMode(view, localId(mode.id), name),
    success: studioText('simpleView.toasts.renamedMode', { oldName: mode.name, name }),
    failure: studioText('simpleView.toasts.renameModeFailed', { name: mode.name }),
  });
}

export function deleteSimpleMode(mode: StudioSimpleMode) {
  return runSimpleWrite({
    // A mode Studio refused to create is already gone.
    steps: () => unlessRefused(() => [{ action: 'DELETE_THEME', data: { id: studioId(mode.id) } }])?.value,
    change: (view) => change.removeMode(view, localId(mode.id)),
    success: studioText('simpleView.toasts.deletedMode', { name: mode.name }),
    failure: studioText('simpleView.toasts.deleteModeFailed', { name: mode.name }),
  });
}

export function setSimpleDefaultMode(collection: StudioSimpleCollection, mode: StudioSimpleMode) {
  return runSimpleWrite({
    steps: () => [{ action: 'SIMPLE_SET_DEFAULT_MODE', data: { collectionId: studioId(collection.id), modeId: studioId(mode.id) } }],
    change: (view) => change.setDefaultMode(view, localId(collection.id), localId(mode.id)),
    success: studioText('simpleView.toasts.defaultMode', { name: mode.name, collection: collection.name }),
    failure: studioText('simpleView.toasts.defaultModeFailed', { name: mode.name }),
  });
}

/**
 * A mode moved to the top becomes the default. Until Studio makes "move to first" set the default itself, a new
 * first mode is also set as the default explicitly. A reorder that keeps the first mode first keeps the default,
 * even when the default isn't the first mode: setting it rewrites every mode's set in Studio.
 */
export function reorderSimpleModes(collection: StudioSimpleCollection, orderedModeIds: string[]) {
  const first = orderedModeIds[0];
  const newDefault = first && first !== collection.modes[0]?.id && first !== collection.defaultModeId
    ? collection.modes.find((mode) => mode.id === first)
    : undefined;
  return runSimpleWrite({
    steps: () => {
      const collectionId = studioId(collection.id);
      const steps: Step[] = [
        { action: 'SIMPLE_REORDER_MODES', data: { collectionId, orderedIds: orderedModeIds.map(studioId) } },
      ];
      if (newDefault) steps.push({ action: 'SIMPLE_SET_DEFAULT_MODE', data: { collectionId, modeId: studioId(newDefault.id) } });
      return steps;
    },
    change: (view) => {
      const ordered = change.orderModes(view, localId(collection.id), orderedModeIds.map(localId));
      return newDefault ? change.setDefaultMode(ordered, localId(collection.id), localId(newDefault.id)) : ordered;
    },
    // Setting the default rewrites every mode's set in Studio, so the message says it happened.
    success: newDefault
      ? studioText('simpleView.toasts.reorderedNewDefault', { collection: collection.name, name: newDefault.name })
      : studioText('simpleView.toasts.reordered', { collection: collection.name }),
    failure: studioText('simpleView.toasts.reorderFailed', { collection: collection.name }),
  });
}

export function copySimpleModeValues(into: StudioSimpleMode, from: StudioSimpleMode) {
  return runSimpleWrite({
    steps: () => [{ action: 'SIMPLE_COPY_MODE_VALUES', data: { modeId: studioId(into.id), fromModeId: studioId(from.id) } }],
    // The copied values arrive with the pull after the write.
    change: (view) => view,
    success: (results) => {
      const count = results[0]?.data?.written_count;
      const names = { from: from.name, into: into.name };
      return typeof count === 'number'
        ? studioText('simpleView.toasts.copiedValues', { count, ...names })
        : studioText('simpleView.toasts.copiedAllValues', names);
    },
    failure: studioText('simpleView.toasts.copyValuesFailed', { from: from.name }),
  });
}
