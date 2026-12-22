import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { INTERNAL_THEMES_NO_GROUP } from '@/constants/InternalTokenGroup';
import type { ThemeObjectsList, UsedTokenSetsMap } from '@/types';
import { isEqual } from '@/utils/isEqual';

type SetMetadata = Record<string, { id?: string } | undefined>;

/** Follows a set through a rename in Studio: its new name by id, or the name it already had. */
export function followRenamedSet(name: string, before: SetMetadata, after: SetMetadata): string {
  const id = before[name]?.id;
  if (!id || after[name]?.id === id) return name;
  return Object.keys(after).find((newName) => after[newName]?.id === id) ?? name;
}

/** The active themes that still exist, under the group each is in now (a renamed collection moves its modes). */
export function rekeyActiveTheme(activeTheme: Record<string, string>, themes: ThemeObjectsList): Record<string, string> {
  const result: Record<string, string> = {};
  Object.values(activeTheme).forEach((themeId) => {
    const theme = themes.find((t) => t.id === themeId);
    if (theme) result[theme.group ?? INTERNAL_THEMES_NO_GROUP] = themeId;
  });
  return result;
}

/**
 * The groups that had no active theme before the reload, under the name each has now: the user left them empty,
 * so the reload keeps them empty. A group that is new, or whose active theme was deleted, isn't among them.
 */
export function groupsLeftEmpty(
  activeTheme: Record<string, string>,
  themesBefore: ThemeObjectsList,
  themesAfter: ThemeObjectsList,
): string[] {
  const groupOf = (theme: ThemeObjectsList[number]) => theme.group ?? INTERNAL_THEMES_NO_GROUP;
  const emptyThemeIds = themesBefore.filter((theme) => !(groupOf(theme) in activeTheme)).map((theme) => theme.id);
  return [...new Set(themesAfter.filter((theme) => emptyThemeIds.includes(theme.id)).map(groupOf))];
}

function selectionOf(themes: ThemeObjectsList, themeIds: string[], rename: (name: string) => string = (name) => name) {
  const selection: UsedTokenSetsMap = {};
  themes.filter((theme) => themeIds.includes(theme.id)).forEach((theme) => {
    Object.entries(theme.selectedTokenSets).forEach(([name, status]) => {
      if (status !== TokenSetStatus.DISABLED) selection[rename(name)] = status;
    });
  });
  return selection;
}

/**
 * The enabled sets after Studio changed the project. Sets keep their status through a rename. When the active
 * modes now select other sets (a new default mode, a deleted mode), the sets follow that selection.
 */
export function followUsedTokenSets({
  usedTokenSet, activeBefore, activeAfter, themesBefore, themesAfter, setsBefore, setsAfter,
}: {
  usedTokenSet: UsedTokenSetsMap;
  activeBefore: Record<string, string>;
  activeAfter: Record<string, string>;
  themesBefore: ThemeObjectsList;
  themesAfter: ThemeObjectsList;
  setsBefore: SetMetadata;
  setsAfter: SetMetadata;
}): UsedTokenSetsMap {
  const rename = (name: string) => followRenamedSet(name, setsBefore, setsAfter);
  const before = selectionOf(themesBefore, Object.values(activeBefore), rename);
  const after = selectionOf(themesAfter, Object.values(activeAfter));
  if (!isEqual(before, after)) return after;
  return Object.fromEntries(Object.entries(usedTokenSet).map(([name, status]) => [rename(name), status]));
}
