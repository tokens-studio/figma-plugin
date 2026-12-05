import type { TokenState } from '../../tokenState';
import { buildChildrenMap, collectDescendants } from '@/utils/themeHierarchy';
import { autoSelectFirstThemesPerGroup } from '@/utils/autoSelectThemes';
import { setActiveTheme } from './setActiveTheme';

/**
 * Deletes a theme and all its child (extended) themes recursively
 * @param state - Current token state
 * @param themeId - ID of theme to delete
 * @returns Updated state with theme and all children removed
 */
export function deleteTheme(state: TokenState, themeId: string): TokenState {
  // Find all themes to delete (including descendants, cycle-safe)
  const themesToDelete = new Set([
    themeId,
    ...collectDescendants(themeId, buildChildrenMap(state.themes)),
  ]);

  // Update active theme - remove any deleted themes
  const newActiveTheme = { ...state.activeTheme };
  Object.keys(newActiveTheme).forEach((group) => {
    if (themesToDelete.has(newActiveTheme[group])) {
      delete newActiveTheme[group];
    }
  });

  // Filter out all themes to delete
  const nextState = {
    ...state,
    themes: state.themes.filter((theme) => !themesToDelete.has(theme.id)),
    activeTheme: newActiveTheme,
  };

  // Deleting the last active theme selects the first theme left in each group.
  const selectedActiveTheme = autoSelectFirstThemesPerGroup(nextState.themes, newActiveTheme);
  if (selectedActiveTheme === newActiveTheme) return nextState;
  return setActiveTheme(nextState, { newActiveTheme: selectedActiveTheme });
}
