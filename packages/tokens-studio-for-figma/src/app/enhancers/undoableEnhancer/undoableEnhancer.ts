import type {
  Reducer, StoreEnhancerStoreCreator, PreloadedState, StoreEnhancer,
} from 'redux';
import { documentHistory } from '@/app/commands/documentHistory';
import { isEqual } from '@/utils/isEqual';
import type { SingleToken } from '@/types/tokens';
import type { AnyAction } from '@/types/redux';
import type { RootState } from '../../store';
import { applyTokenChanges, tokenChanges } from '@/core/commands/tokenCommands';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { UndoableEnhancerState as history } from './UndoableEnhancerState';

const labels: Partial<Record<AnyAction<true>['type'], string>> = {
  'tokenState/createToken': 'Create token',
  'tokenState/deleteToken': 'Delete token',
  'tokenState/editToken': 'Edit token',
  'tokenState/duplicateToken': 'Duplicate token',
  'tokenState/renameTokenGroup': 'Rename group',
  'tokenState/duplicateTokenGroup': 'Duplicate group',
  'tokenState/renameTokenAcrossSets': 'Rename across sets',
};

const structural: typeof labels = {
  'tokenState/setJSONData': 'Edit JSON',
  'tokenState/createMultipleTokens': 'Import tokens',
  'tokenState/editMultipleTokens': 'Update tokens',
  'tokenState/deleteTokenGroup': 'Delete group',
  'tokenState/deleteDuplicateTokens': 'Remove duplicates',
  'tokenState/addTokenSet': 'Add set',
  'tokenState/duplicateTokenSet': 'Duplicate set',
  'tokenState/deleteTokenSet': 'Delete set',
  'tokenState/renameTokenSet': 'Rename set',
  'tokenState/renameTokenSetFolder': 'Rename folder',
  'tokenState/setTokenSetOrder': 'Reorder sets',
  'tokenState/saveTheme': 'Save theme',
  'tokenState/deleteTheme': 'Delete theme',
  'tokenState/deleteThemeGroup': 'Delete theme group',
  'tokenState/updateThemeGroupName': 'Rename theme group',
};

function source(api: RootState['uiState']['api']) {
  return Object.entries(api ?? {}).filter(([key]) => key !== 'commitSha' && key !== 'commitDate');
}

type StudioEffect = { type: 'tokenState/syncRenamedRows'; payload: SingleToken[] };
type StoreCreator = StoreEnhancerStoreCreator<RootState, AnyAction<true> | StudioEffect>;
type AppReducer = Reducer<RootState, AnyAction<true> | StudioEffect>;

export const undoableEnhancer = ((next: StoreCreator) => (reducer: AppReducer, initial?: PreloadedState<RootState>) => {
  const store = next(reducer, initial);
  // Capture synchronous effects too. Renaming a token also rewrites aliases in other sets.
  function dispatch(action: AnyAction<true>) {
    // Never replay an edit into another branch, provider, or a fresh remote snapshot.
    if (action.type === 'RESET_APP' || action.type === 'tokenState/setTokenData'
      || action.type === 'tokenState/setNewTokenData' || action.type === 'tokenState/setTokens' || action.type === 'uiState/setStorage'
      || (action.type === 'uiState/setApiData'
        && !isEqual(source(store.getState().uiState.api), source(action.payload)))
      || action.type === 'tokenState/removeStudioToken') {
      history.clear();
    }
    if (action.type === 'tokenState/setStudioTokenId') {
      const { parent, name, id } = action.payload;
      const previous = store.getState().tokenState.tokens[parent]?.find((item) => item.name === name);
      const result = store.dispatch(action);
      if (previous) history.confirmId(parent, previous, id);
      return result;
    }
    const snapshot = structural[action.type];
    const label = snapshot ?? labels[action.type];
    if (!label || ('meta' in action && action.meta?.silent)) return store.dispatch(action);
    const { tokenState: previous, uiState } = store.getState();
    const result = store.dispatch(action);
    const current = store.getState().tokenState;
    const changes = snapshot ? [] : tokenChanges(previous.tokens, current.tokens);
    const metadata = documentHistory(previous, current, !!snapshot);
    if (!changes.length && !metadata) return result;
    if (uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
      if (changes.some(({ before, after }) => before && after && before.name !== after.name)) {
        const aliases = changes.flatMap(({ before, after }) => (after && before?.name === after.name ? [after] : []));
        store.dispatch({ type: 'tokenState/syncRenamedRows', payload: aliases });
      }
      // Only replay operations that have corresponding ordered Studio writes.
      if (snapshot || action.type === 'tokenState/duplicateTokenGroup' || action.type === 'tokenState/renameTokenGroup'
        || action.type === 'tokenState/renameTokenAcrossSets') {
        history.clear();
        return result;
      }
    }
    const parent = action.type === 'tokenState/duplicateToken' ? action.payload.parent : undefined;
    history.push({
      label,
      changes,
      replay: (rows, undo) => {
        const state = store.getState().tokenState;
        const patch = metadata ? metadata(state, undo) : {};
        if (!patch) return false;
        const tokens = applyTokenChanges(state.tokens, rows);
        if (rows.length && tokens === state.tokens) return false;
        // A multi-set duplicate only creates a remote token in the source set.
        const writes = parent === undefined ? rows : rows.filter((change) => change.set === parent);
        store.dispatch({ type: 'tokenState/replayTokenChanges', payload: { tokens, changes: writes, patch } });
        return true;
      },
    });
    return result;
  }

  return { ...store, dispatch };
}) as unknown as StoreEnhancer;
