import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { enqueueStudioWrite, resolvePlaceholder } from '@/app/store/providers/tokens-studio/studioWrites';
import { pushThemeToTokensStudioOAuth } from './utils/pushThemeToTokensStudioOAuth';

/** Placeholder for a theme created in the plugin, until Studio has assigned its id. */
const themePlaceholder = (localId: string) => JSON.stringify(['theme', localId]);

export function saveTheme(dispatch: RematchDispatch<RootModel>) {
  return async (payload: any, rootState: any): Promise<void> => {
    dispatch.tokenState.updateDocument({
      updateRemote: true,
      shouldUpdateNodes: false,
    });

    if (rootState?.uiState?.api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) return;

    // The reducer gave a new theme a local id and appended it: the last theme with its name and group.
    const isNewTheme = !payload?.id;
    const localThemeId: string | undefined = isNewTheme
      ? [...rootState.tokenState.themes].reverse()
        .find((theme: any) => theme.name === payload?.name && (theme.group ?? '') === (payload?.group ?? ''))?.id
      : undefined;

    // The theme push reports its own refusals and takes a refused new theme back out.
    await enqueueStudioWrite({
      failure: `Couldn't ${isNewTheme ? 'create' : 'update'} theme "${payload?.name}"`,
      creates: localThemeId ? [themePlaceholder(localThemeId)] : [],
      send: async () => {
        // A theme edited before Studio confirmed it goes by the id Studio gave it since.
        const id = isNewTheme ? undefined : resolvePlaceholder(themePlaceholder(payload.id)) ?? payload.id;
        const result = await pushThemeToTokensStudioOAuth(isNewTheme ? payload : { ...payload, id }, rootState, dispatch, {
          localThemeId,
          // The queue reports it, keeps the theme and pulls the project.
          rethrowTimeout: true,
        });
        return result.ok ? result : null;
      },
      confirm: (result) => (localThemeId && result.id ? { [themePlaceholder(localThemeId)]: result.id } : undefined),
    });
  };
}
