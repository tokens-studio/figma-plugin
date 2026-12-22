import type { TokenState } from '../../tokenState';
import { buildChildrenMap, collectDescendants } from '@/utils/themeHierarchy';
import { selectFirstThemes } from './selectFirstThemes';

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
  const groupsThatLostTheirTheme: string[] = [];
  Object.keys(newActiveTheme).forEach((group) => {
    if (themesToDelete.has(newActiveTheme[group])) {
      delete newActiveTheme[group];
      groupsThatLostTheirTheme.push(group);
    }
  });

  // Filter out all themes to delete
  const nextState = {
    ...state,
    themes: state.themes.filter((theme) => !themesToDelete.has(theme.id)),
    activeTheme: newActiveTheme,
  };
  if (groupsThatLostTheirTheme.length === 0) return nextState;

  // A group that lost its active theme gets its first theme left. A group the user left empty stays empty.
  return selectFirstThemes(
    nextState,
    { themes: state.themes, activeTheme: state.activeTheme },
    (group) => groupsThatLostTheirTheme.includes(group),
  );
}
