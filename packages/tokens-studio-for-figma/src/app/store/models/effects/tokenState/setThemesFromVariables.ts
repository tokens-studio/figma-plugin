import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { notifyThemePushFailures, pushThemeToTokensStudioOAuth, type ThemePushFailure } from './utils/pushThemeToTokensStudioOAuth';
import { store } from '@/app/store';
import { importedTokensToCreateInStudio } from './utils/importedTokensToCreateInStudio';
import { ThemeObjectsList } from '@/types';
import { getStudioSimpleView } from '@/selectors/studioSimpleViewSelector';
import { notifyToUI } from '@/plugin/notifiers';
import { simpleViewRuleMessage } from '@/utils/tokensStudio/simpleView';
import { reloadStudioProject } from '../../../providers/tokens-studio/tokensStudioOAuth';

export function setThemesFromVariables(dispatch: RematchDispatch<RootModel>) {
  return (_payload: ThemeObjectsList, _rootState: any): void => {
    if (store.getState()?.uiState?.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
      dispatch.tokenState.keepStudioThemeIdentity();
    }

    dispatch.tokenState.updateDocument({
      updateRemote: true,
      shouldUpdateNodes: false,
    });

    // After the reducer runs, importedThemes will contain new and updated themes.
    // The subsequent setThemes call will merge them into state.themes.
    // We need to push the updated themes to Studio OAuth.
    const currentState = store.getState();
    if (currentState?.uiState?.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
      const hasChangeSetId = !!(currentState.uiState.api as any)?.changeSetId;
      if (!hasChangeSetId) return;

      // If new tokens are also being imported at the same time, setTokensFromVariables will push
      // themes after token sets are created (so selected_token_sets can include server IDs).
      // Skip here to avoid pushing themes before token set IDs are available. Both read the same tokens,
      // so each theme is pushed by exactly one of them.
      if (importedTokensToCreateInStudio(currentState.tokenState).length > 0) return;

      const { importedThemes } = currentState.tokenState;
      // newThemes have locally-generated name-based IDs (e.g. "core-primitives") assigned by
      // pullVariables.ts — not server UUIDs. Strip the id so pushThemeToTokensStudioOAuth
      // picks CREATE_THEME (POST) instead of UPDATE_THEME (PATCH → 404).
      let newThemesToPush = (importedThemes?.newThemes || []).map((t) => ({ ...t, id: undefined }));
      const updatedThemesToPush = importedThemes?.updatedThemes || [];
      // Simple view: Studio adds a mode only with its own set, from Manage themes. Existing modes still take the
      // variable references; new ones are left out and the local copies dropped.
      const skipNewThemes = !!getStudioSimpleView(currentState) && newThemesToPush.length > 0;
      if (skipNewThemes) newThemesToPush = [];

      // Push sequentially so that a shared theme group is only created once.
      // Concurrent pushes would both see groupId=null and create duplicate groups.
      (async () => {
        const failures: ThemePushFailure[] = [];
        for (const theme of [...newThemesToPush, ...updatedThemesToPush]) {
          // eslint-disable-next-line no-await-in-loop
          const result = await pushThemeToTokensStudioOAuth(theme, currentState, dispatch, { notifyOnFailure: false });
          if (!result.ok) failures.push(result.failure);
        }
        // One message for the whole import rather than one per refused theme.
        notifyThemePushFailures(failures);
        if (skipNewThemes) {
          notifyToUI(simpleViewRuleMessage('theme_option_create'), { error: true });
          await reloadStudioProject();
        }
      })();
    }
  };
}
