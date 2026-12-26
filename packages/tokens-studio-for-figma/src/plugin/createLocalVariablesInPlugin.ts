import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AnyTokenList } from '@/types/tokens';
import { SettingsState } from '@/app/store/models/settings';
import { getOverallConfig } from '@/utils/tokenHelpers';
import { createVariablesForThemes } from './createVariablesForThemes';

export type { LocalVariableInfo } from './createVariablesForThemes';

export default async function createLocalVariablesInPlugin(tokens: Record<string, AnyTokenList>, settings: SettingsState, selectedThemes?: string[], serverResolvedTokens?: Record<string, Record<string, string>> | null) {
  const { themes } = await AsyncMessageChannel.PluginInstance.message({
    type: AsyncMessageTypes.GET_THEME_INFO,
  });
  const selectedIds = selectedThemes ?? [];
  const targets = themes.filter((theme) => selectedIds.includes(theme.id)).map((theme) => ({
    theme,
    resultKey: theme.id,
    serverResolvedTokens: serverResolvedTokens?.[theme.id] ?? null,
  }));

  return createVariablesForThemes({
    tokens,
    settings,
    themes,
    targets,
    selectedIds,
    overallConfig: getOverallConfig(themes, selectedIds),
    withModes: true,
  });
}
