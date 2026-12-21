import type { TokenState } from '@/app/store/models/tokenState';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import type { ServerResolveOptions } from './fetchServerResolvedTokens';

/**
 * What to ask Studio for to get the values of the themes that are active in the plugin.
 *
 * The plugin stores activeTheme as { [themeGroupId]: themeOptionId }, the server expects
 * { [themeGroupName]: themeOptionName }.
 */
export function activeThemeRequest(
  { activeTheme, themes, usedTokenSet }: Pick<TokenState, 'activeTheme' | 'themes' | 'usedTokenSet'>,
): Required<Pick<ServerResolveOptions, 'themeSelections' | 'activeSets'>> {
  const themeSelections: Record<string, string> = {};
  Object.entries(activeTheme).forEach(([groupId, optionId]) => {
    const matchingTheme = themes.find((t) => t.id === optionId);
    if (matchingTheme) themeSelections[matchingTheme.group || groupId] = matchingTheme.name;
  });
  const activeSets = Object.entries(usedTokenSet)
    .filter(([, status]) => status === TokenSetStatus.ENABLED)
    .map(([name]) => name);
  return { themeSelections, activeSets };
}
