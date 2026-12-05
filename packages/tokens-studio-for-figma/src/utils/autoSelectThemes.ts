import { INTERNAL_THEMES_NO_GROUP } from '@/constants/InternalTokenGroup';
import type { ThemeObjectsList } from '@/types';
import {
  buildChildrenMap, buildParentMap, collectAncestors, collectDescendants,
} from './themeHierarchy';

export type ActiveTheme = Record<string, string>;

/**
 * The active themes to use while themes exist. A selection that names at least one theme is kept as it is.
 * An empty selection gets the first theme of each group, in list order. A theme is skipped when a theme it
 * extends, or one that extends it, is already selected, because the two cannot be active together.
 */
export function autoSelectFirstThemesPerGroup(
  themes: ThemeObjectsList,
  currentActiveTheme: ActiveTheme = {},
): ActiveTheme {
  if (Object.keys(currentActiveTheme).length > 0) {
    return currentActiveTheme;
  }

  const parentMap = buildParentMap(themes);
  const childrenMap = buildChildrenMap(themes);
  const selected: ActiveTheme = {};
  const blocked = new Set<string>();

  themes.forEach((theme) => {
    const groupName = theme.group || INTERNAL_THEMES_NO_GROUP;
    if (groupName in selected || blocked.has(theme.id)) return;
    selected[groupName] = theme.id;
    collectAncestors(theme.id, parentMap).forEach((id) => blocked.add(id));
    collectDescendants(theme.id, childrenMap).forEach((id) => blocked.add(id));
  });

  return selected;
}
