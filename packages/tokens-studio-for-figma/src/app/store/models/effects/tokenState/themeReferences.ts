import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushThemeToTokensStudioOAuth } from './utils/pushThemeToTokensStudioOAuth';
import { RootState, store } from '@/app/store';

function syncAllThemes(updateRemote: boolean) {
  return (dispatch: RematchDispatch<RootModel>) => (_payload: unknown, rootState: RootState): void => {
    dispatch.tokenState.updateDocument({ updateRemote, shouldUpdateNodes: false });
    if (rootState?.uiState?.api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) return;

    const current = store.getState();
    current.tokenState.themes.forEach((theme) => pushThemeToTokensStudioOAuth(theme, current, dispatch));
  };
}

export const removeStyleIdsFromThemes = syncAllThemes(true);
export const renameStyleIdsToCurrentTheme = syncAllThemes(true);
export const renameVariableIdsToTheme = syncAllThemes(true);
export const removeVariableNamesFromThemes = syncAllThemes(true);
export const renameVariableNamesToThemes = syncAllThemes(true);
export const removeStyleNamesFromThemes = syncAllThemes(false);
export const renameStyleNamesToCurrentTheme = syncAllThemes(false);

export function disconnectStyleFromTheme(dispatch: RematchDispatch<RootModel>) {
  return ({ id }: { id: string; key: string | string[] }): void => {
    dispatch.tokenState.updateDocument({ updateRemote: true, shouldUpdateNodes: false });
    const current = store.getState();
    if (current?.uiState?.api?.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) return;
    const theme = current.tokenState.themes.find((item) => item.id === id);
    if (theme) pushThemeToTokensStudioOAuth(theme, current, dispatch);
  };
}

export const disconnectVariableFromTheme = disconnectStyleFromTheme;
