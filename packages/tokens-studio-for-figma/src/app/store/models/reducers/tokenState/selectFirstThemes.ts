import { TokenSetStatus } from '@/constants/TokenSetStatus';
import type { ThemeObjectsList } from '@/types';
import { autoSelectFirstThemesPerGroup } from '@/utils/autoSelectThemes';
import { isEqual } from '@/utils/isEqual';
import type { TokenState } from '../../tokenState';
import { setActiveTheme } from './setActiveTheme';

export type SelectionBefore = {
  themes: ThemeObjectsList;
  activeTheme: Record<string, string>;
};

/**
 * A set's status that differs from what the active themes give it because it was marked or unmarked as a
 * source by hand: the only change to the sets that keeps the active themes.
 */
function isSourceStatusSetByHand(status: TokenSetStatus, fromThemes: TokenSetStatus) {
  return (status === TokenSetStatus.SOURCE && fromThemes !== TokenSetStatus.SOURCE)
    || (status === TokenSetStatus.DISABLED && fromThemes === TokenSetStatus.SOURCE);
}

/**
 * Gives every theme group without an active theme its first theme, and makes the sets follow the active themes.
 * Only groups for which `canFill` is true are given a theme.
 *
 * `before` is the selection the sets were made for. Without one, nothing was active and the sets follow the new
 * selection alone. With one, the sets are rebuilt from every active theme whenever the selection differs from it,
 * so a theme that is no longer active leaves no set on. A set marked or unmarked as a source by hand keeps that
 * status. A set of a theme that no longer exists can't be told apart from such a set, so it keeps a source status.
 */
export function selectFirstThemes(
  state: TokenState,
  before: SelectionBefore | null,
  canFill?: (group: string) => boolean,
): TokenState {
  const activeTheme = autoSelectFirstThemesPerGroup(state.themes, state.activeTheme, canFill);
  if (!before) {
    return activeTheme === state.activeTheme ? state : setActiveTheme(state, { newActiveTheme: activeTheme });
  }
  if (isEqual(activeTheme, before.activeTheme)) return state;

  const setsBefore = setActiveTheme({ ...state, themes: before.themes }, { newActiveTheme: before.activeTheme }).usedTokenSet;
  const { usedTokenSet } = setActiveTheme(state, { newActiveTheme: activeTheme });
  Object.entries(state.usedTokenSet).forEach(([tokenSet, status]) => {
    if (tokenSet in usedTokenSet && isSourceStatusSetByHand(status, setsBefore[tokenSet] ?? TokenSetStatus.DISABLED)) {
      usedTokenSet[tokenSet] = status;
    }
  });
  return { ...state, activeTheme, usedTokenSet };
}
