import { INTERNAL_THEMES_NO_GROUP } from '@/constants/InternalTokenGroup';
import type { ThemeObjectsList } from '@/types';
import {
  buildChildrenMap, buildParentMap, collectAncestors, collectDescendants,
} from './themeHierarchy';

export type ActiveTheme = Record<string, string>;

/**
 * The active themes with every group that has none given its first theme, in list order. Groups that already
 * have an active theme keep it. A theme is skipped when a theme it extends, or one that extends it, is selected,
 * because the two cannot be active together. Only groups for which `canFill` is true are given a theme.
 * Returns `currentActiveTheme` itself when no group was added.
 */
export function autoSelectFirstThemesPerGroup(
  themes: ThemeObjectsList,
  currentActiveTheme: ActiveTheme = {},
  canFill: (group: string) => boolean = () => true,
): ActiveTheme {
  const parentMap = buildParentMap(themes);
  const childrenMap = buildChildrenMap(themes);
  const selected: ActiveTheme = { ...currentActiveTheme };
  const blocked = new Set<string>();
  const block = (themeId: string) => {
    collectAncestors(themeId, parentMap).forEach((id) => blocked.add(id));
    collectDescendants(themeId, childrenMap).forEach((id) => blocked.add(id));
  };
  Object.values(currentActiveTheme).forEach(block);

  let added = false;
  themes.forEach((theme) => {
    const groupName = theme.group || INTERNAL_THEMES_NO_GROUP;
    if (groupName in selected || blocked.has(theme.id) || !canFill(groupName)) return;
    selected[groupName] = theme.id;
    block(theme.id);
    added = true;
  });

  return added ? selected : currentActiveTheme;
}
