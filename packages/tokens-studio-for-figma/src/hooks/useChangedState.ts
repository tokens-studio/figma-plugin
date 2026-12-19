import { useMemo, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  remoteDataSelector,
  storageTypeSelector,
  themesListSelector,
  tokensSelector,
} from '@/selectors';
import { hasChangesSelector } from '@/selectors/hasChangesSelector';
import { checkForChangesSelector } from '@/selectors/checkForChangesSelector';
import { tokenSetMetadataSelector } from '@/selectors/tokenSetMetadataSelector';
import { CompareStateType, findDifferentState } from '@/utils/findDifferentState';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { Dispatch } from '@/app/store';

// Only Tokens Studio OAuth persists tokenSetsData in its metadata payload; git-based
// providers write only { tokenSetOrder }, so including tokenSetsData here would produce
// a permanent metadata diff (baseState from remote lacks it), triggering empty pushes.
export function buildChangedStateMetadata(
  provider: StorageProviderType,
  tokenSetOrder: string[],
  tokenSetMetadata: Record<string, { isDynamic?: boolean; id?: string }>,
) {
  if (provider === StorageProviderType.LOCAL) return {};
  if (provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
    return { tokenSetOrder, tokenSetsData: tokenSetMetadata };
  }
  return { tokenSetOrder };
}

/**
 * Memoized check for whether local tokens/themes/format differ from `lastSyncedState`.
 * Does not run push/pull diffing (`findDifferentState`) or dispatch side effects.
 */
export function useHasChanges(): boolean {
  return useSelector(hasChangesSelector);
}

/**
 * Computes only the requested push or pull diff via `findDifferentState`.
 * Intended for UI surfaces that actually render the diff list (e.g. Push/Pull modals).
 */
export function useChangedStateDiff(type: 'push' | 'pull'): CompareStateType {
  const remoteData = useSelector(remoteDataSelector);
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
  const storageType = useSelector(storageTypeSelector);
  const tokenSetMetadata = useSelector(tokenSetMetadataSelector);

  return useMemo(() => {
    const localState: CompareStateType = {
      tokens,
      themes,
      metadata: buildChangedStateMetadata(storageType.provider, Object.keys(tokens), tokenSetMetadata),
    };
    return type === 'push'
      ? findDifferentState(remoteData, localState)
      : findDifferentState(localState, remoteData);
  }, [type, remoteData, tokens, themes, storageType.provider, tokenSetMetadata]);
}

/**
 * Single-owner hook that keeps `tokenState.checkForChanges` in Redux (and Figma clientStorage)
 * synchronized with `hasChanges` without running full push/pull diffs.
 */
export function useSyncCheckForChanges(): void {
  const hasChanges = useHasChanges();
  const storageType = useSelector(storageTypeSelector);
  const checkForChanges = useSelector(checkForChangesSelector);
  const dispatch = useDispatch<Dispatch>();

  useEffect(() => {
    // Studio OAuth pushes every change immediately via REST — no local-only changes exist
    const nextCheckForChanges = storageType.provider === StorageProviderType.TOKENS_STUDIO_OAUTH
      ? false
      : hasChanges;
    if (checkForChanges !== nextCheckForChanges) {
      dispatch.tokenState.updateCheckForChanges(nextCheckForChanges);
    }
  }, [hasChanges, checkForChanges, dispatch.tokenState, storageType.provider]);
}

/**
 * Combined hook preserved for backwards compatibility. Prefer `useHasChanges()` for dirty-state
 * checks and `useChangedStateDiff('push' | 'pull')` when rendering diff lists.
 */
export function useChangedState() {
  const changedPushState = useChangedStateDiff('push');
  const changedPullState = useChangedStateDiff('pull');
  const hasChanges = useHasChanges();
  const storageType = useSelector(storageTypeSelector);
  const dispatch = useDispatch<Dispatch>();

  // Move the dispatch call to useEffect to avoid setState during render
  useEffect(() => {
    // Studio OAuth pushes every change immediately via REST — no local-only changes exist
    if (storageType.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
      dispatch.tokenState.updateCheckForChanges(false);
      return;
    }
    dispatch.tokenState.updateCheckForChanges(hasChanges);
  }, [hasChanges, dispatch.tokenState, storageType.provider]);

  return { changedPushState, changedPullState, hasChanges };
}
