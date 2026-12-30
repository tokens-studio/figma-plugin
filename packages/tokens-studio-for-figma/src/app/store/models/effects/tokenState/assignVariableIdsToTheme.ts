import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { LocalVariableInfo } from '@/plugin/createLocalVariablesInPlugin';
import { pushThemesToStudio } from './pushThemesToStudio';
import { store } from '@/app/store';

export function assignVariableIdsToTheme(dispatch: RematchDispatch<RootModel>) {
  return async (payload: Record<string, LocalVariableInfo>): Promise<void> => {
    dispatch.tokenState.updateDocument({
      updateRemote: true,
      shouldUpdateNodes: false,
    });

    if (store.getState().uiState?.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
      await pushThemesToStudio(Object.keys(payload || {}), 'variables');
    }
  };
}
