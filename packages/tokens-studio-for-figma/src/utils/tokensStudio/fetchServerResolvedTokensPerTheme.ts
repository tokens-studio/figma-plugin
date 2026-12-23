import { ThemeObject } from '@/types';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { requestServerResolvedTokens } from './fetchServerResolvedTokens';

export interface PerThemeServerResolveContext {
  apiBaseUrl: string;
  projectId: string;
  changeSetId: string;
  authToken: string;
}

/**
 * Build { [themeGroupName]: themeOptionName } for a single target theme.
 *
 * Only the target theme's own group is included. Other groups are
 * intentionally omitted so the result of an export depends solely on the
 * export selection, not on transient UI state (which theme happens to be
 * active in the plugin at the moment of export). Any cross-group aliases the
 * server can't resolve without those dimensions fall through to local
 * resolution, which is deterministic against the theme's own selectedTokenSets.
 */
function buildSelectionsForTheme(theme: ThemeObject): Record<string, string> {
  return { [theme.group || theme.name]: theme.name };
}

/**
 * Fetches server-resolved token deltas independently for each selected theme,
 * so that a multi-mode variable export writes the correct values per mode.
 *
 * Returns a map keyed by theme.id → flat { tokenName: value } delta. Throws if ANY
 * theme's fetch fails: the plugin's own resolver lacks functions Studio has (round_to,
 * TokenScript), and Figma keeps 0 or white for a value the plugin can't compute, so an
 * export must not go on without Studio's values.
 */
export async function fetchServerResolvedTokensPerTheme(
  selectedThemes: ThemeObject[],
  context: PerThemeServerResolveContext,
): Promise<Record<string, Record<string, string>>> {
  const entries = await Promise.all(
    selectedThemes.map(async (theme) => {
      const themeSelections = buildSelectionsForTheme(theme);
      const activeSets = Object.entries(theme.selectedTokenSets)
        .filter(([, status]) => status === TokenSetStatus.ENABLED)
        .map(([name]) => name);
      const resolved = await requestServerResolvedTokens({
        ...context,
        themeSelections,
        activeSets,
      });
      return [theme.id, resolved] as const;
    }),
  );

  return Object.fromEntries(entries);
}
