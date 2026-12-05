import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { autoSelectFirstThemesPerGroup } from '@/utils/autoSelectThemes';
import type { TokenState } from '../../tokenState';
import { setActiveTheme } from './setActiveTheme';

/**
 * Gives every theme group without an active theme its first theme. With nothing active before, the sets follow
 * the new selection alone; otherwise the added themes' sets are turned on and every other set keeps its status.
 */
export function selectFirstThemes(state: TokenState): TokenState {
  const activeTheme = autoSelectFirstThemesPerGroup(state.themes, state.activeTheme);
  if (activeTheme === state.activeTheme) return state;
  if (Object.keys(state.activeTheme).length === 0) return setActiveTheme(state, { newActiveTheme: activeTheme });

  const addedThemeIds = Object.keys(activeTheme)
    .filter((group) => !(group in state.activeTheme))
    .map((group) => activeTheme[group]);
  const usedTokenSet = { ...state.usedTokenSet };
  state.themes.filter((theme) => addedThemeIds.includes(theme.id)).forEach((theme) => {
    Object.entries(theme.selectedTokenSets).forEach(([tokenSet, status]) => {
      if (status !== TokenSetStatus.DISABLED && tokenSet in state.tokens) usedTokenSet[tokenSet] = status;
    });
  });
  return { ...state, activeTheme, usedTokenSet };
}
