import { AnyTokenList } from '@/types/tokens';
import { SettingsState } from '@/app/store/models/settings';
import { ThemeObject } from '@/types';
import { ExportTokenSet } from '@/types/ExportTokenSet';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { createVariablesForThemes } from './createVariablesForThemes';

export default async function createLocalVariablesWithoutModesInPlugin(tokens: Record<string, AnyTokenList>, settings: SettingsState, selectedSets: ExportTokenSet[], serverResolvedTokens?: Record<string, string> | null) {
  // Each enabled set exports to its own collection. Source sets still participate in resolution.
  const themes: ThemeObject[] = selectedSets.filter(({ status }) => status === TokenSetStatus.ENABLED)
    .map(({ set, status }) => ({ id: set, name: set, selectedTokenSets: { [set]: status } }));

  return createVariablesForThemes({
    tokens,
    settings,
    themes,
    selectedIds: selectedSets.map(({ set }) => set),
    overallConfig: Object.fromEntries(selectedSets.map(({ set, status }) => [set, status])),
    withModes: false,
    targets: themes.map((theme, index) => ({
      theme,
      resultKey: String(index),
      filterByTokenSet: theme.name,
      serverResolvedTokens,
    })),
  });
}
