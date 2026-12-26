import { TokenSetStatus } from '@/constants/TokenSetStatus';
import type { TokenState } from '../../tokenState';

// The matching effect uses shouldUpdateNodes to decide whether to update the document.
export function setActiveTheme(state: TokenState, { newActiveTheme }: { newActiveTheme: Record<string, string>, shouldUpdateNodes?: boolean }): TokenState {
  const ids = new Set(Object.values(newActiveTheme ?? {}));
  const activeThemeObjectList = state.themes.filter((theme) => ids.has(theme.id));
  // Store all activeTokenSets through all activeThemes
  const selectedTokenSets = new Map<string, TokenSetStatus>();
  activeThemeObjectList.forEach((theme) => {
    Object.entries(theme.selectedTokenSets).forEach(([tokenSet, status]) => {
      if (status !== TokenSetStatus.DISABLED) {
        selectedTokenSets.set(tokenSet, status);
      }
    });
  });
  const usedTokenSetsMap = Object.fromEntries(
    Object.keys(state.tokens).map((name) => [name, selectedTokenSets.get(name) ?? TokenSetStatus.DISABLED]),
  );
  return {
    ...state,
    usedTokenSet: usedTokenSetsMap,
    activeTheme: newActiveTheme,
  };
}
