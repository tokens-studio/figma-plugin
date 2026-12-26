import type {
  Reducer, StoreEnhancerStoreCreator, PreloadedState, StoreEnhancer,
} from 'redux';
import type { AnyAction } from '@/types/redux';
import type { RootState } from '../../store';
import { applyTokenChanges, tokenChanges, TokenChange } from '@/core/commands/tokenCommands';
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

type StoreCreator = StoreEnhancerStoreCreator<RootState, AnyAction<true>>;
type AppReducer = Reducer<RootState, AnyAction<true>>;

export const undoableEnhancer = ((next: StoreCreator) => (reducer: AppReducer, initial?: PreloadedState<RootState>) => {
  const store = next(reducer, initial);
  const replay = (changes: TokenChange[], groups: RootState['tokenState']['groups'], duplicateParent?: string) => {
    const { tokens } = store.getState().tokenState;
    const updated = applyTokenChanges(tokens, changes);
    if (updated === tokens) return false;
    // A multi-set duplicate is local in every set but the source. Only that set was sent to Studio.
    const writes = duplicateParent === undefined ? changes : changes.filter((change) => change.set === duplicateParent);
    store.dispatch({ type: 'tokenState/replayTokenChanges', payload: { tokens: updated, changes: writes, groups } });
    return true;
  };

  // Capture synchronous effects too. Renaming a token also rewrites aliases in other sets.
  function dispatch(action: AnyAction<true>) {
    // Never replay an edit into another branch, provider, or a fresh remote snapshot.
    if (action.type === 'RESET_APP' || action.type === 'tokenState/setTokenData'
      || action.type === 'tokenState/setJSONData' || action.type === 'tokenState/setTokens' || action.type === 'uiState/setStorage'
      || action.type === 'uiState/setApiData' || action.type === 'tokenState/removeStudioToken') {
      history.clear();
    }
    if (action.type === 'tokenState/setStudioTokenId') {
      const { parent, name, id } = action.payload;
      const previous = store.getState().tokenState.tokens[parent]?.find((item) => item.name === name);
      const result = store.dispatch(action);
      if (previous) history.confirmId(parent, previous, id);
      return result;
    }
    const label = labels[action.type];
    if (!label || ('meta' in action && action.meta?.silent)) return store.dispatch(action);
    const { tokenState, uiState } = store.getState();
    // Studio has no matching group write. A group copy can even carry the original token's
    // remote ID. Never turn its local undo into a delete of the original in Studio.
    if (uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH
      && (action.type === 'tokenState/duplicateTokenGroup' || action.type === 'tokenState/renameTokenGroup'
        || action.type === 'tokenState/renameTokenAcrossSets')) {
      history.clear();
      return store.dispatch(action);
    }
    const before = tokenState.tokens;
    const result = store.dispatch(action);
    const { tokens, groups } = store.getState().tokenState;
    const changes = tokenChanges(before, tokens);
    const parent = action.type === 'tokenState/duplicateToken' ? action.payload.parent : undefined;
    const originalGroups = tokenState.groups;
    if (changes.length) {
      history.push({
        label,
        changes,
        replay: (rows, undo) => {
          const current = store.getState().tokenState.groups;
          if (originalGroups === groups) return replay(rows, current, parent);
          if (current !== (undo ? groups : originalGroups)) return false;
          return replay(rows, undo ? originalGroups : groups, parent);
        },
      });
    }
    return result;
  }

  return { ...store, dispatch };
}) as unknown as StoreEnhancer;
