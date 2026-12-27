import { exportCheckpoint } from './CanceledError';
import { SettingsState } from '@/app/store/models/settings';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AnyTokenList } from '@/types/tokens';
import { styleTargets } from '@/figma/styleTargets';
import updateColorStyles from './updateColorStyles';
import updateEffectStyles from './updateEffectStyles';
import updateTextStyles from './updateTextStyles';
import { notifyUI, postToUI } from './notifiers';
import { MessageFromPluginTypes } from '@/types/messages';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import type { ThemeObject } from '@/types';

export default async function updateStyles(
  tokens: AnyTokenList,
  settings: SettingsState,
  shouldCreate = false,
  selectedTheme?: ThemeObject,
): Promise<Record<string, string>> {
  const checkActive = exportCheckpoint();
  const themeInfo = await AsyncMessageChannel.PluginInstance.message({
    type: AsyncMessageTypes.GET_THEME_INFO,
  });
  checkActive();
  const activeIds = new Set(Object.values(themeInfo.activeTheme));
  const activeThemes = themeInfo.themes.filter((theme) => activeIds.has(theme.id));
  const {
    colorTokens, textTokens, effectTokens, ignoredPaths,
  } = styleTargets(tokens, settings, activeThemes, selectedTheme);

  const totalTokens = colorTokens.length + textTokens.length + effectTokens.length;

  // Start unified progress tracking for all styles
  if (totalTokens > 10) {
    postToUI({
      type: MessageFromPluginTypes.START_JOB,
      job: {
        name: BackgroundJobs.UI_CREATE_STYLES,
        timePerTask: 75, // Average estimate across all style types
        totalTasks: totalTokens,
        completedTasks: 0,
      },
    });
  }

  let completedTasks = 0;
  const reportProgress = totalTokens > 10 ? (completed: number) => {
    completedTasks += completed;
    postToUI({
      type: MessageFromPluginTypes.COMPLETE_JOB_TASKS,
      name: BackgroundJobs.UI_CREATE_STYLES,
      count: completedTasks,
      timePerTask: 75,
    });
  } : undefined;

  // Keep the style kinds sequential to limit memory use and share one progress counter.
  const styleResults: Record<string, string>[] = [];
  const { baseFontSize, renameExistingStylesAndVariables: shouldRename } = settings;
  try {
    if (colorTokens.length) styleResults.push(await updateColorStyles(colorTokens, shouldCreate, shouldRename, reportProgress));
    checkActive();
    if (textTokens.length) styleResults.push(await updateTextStyles(textTokens, baseFontSize, shouldCreate, shouldRename, reportProgress));
    checkActive();
    if (effectTokens.length) {
      styleResults.push(await updateEffectStyles({
        effectTokens, baseFontSize, shouldCreate, shouldRename, onProgress: reportProgress,
      }));
    }
    checkActive();
  } finally {
    if (reportProgress) postToUI({ type: MessageFromPluginTypes.COMPLETE_JOB, name: BackgroundJobs.UI_CREATE_STYLES });
  }
  if (ignoredPaths && shouldCreate) {
    notifyUI('Some styles were ignored due to "Ignore first part of token name" export setting', { error: true });
  }

  return Object.assign({}, ...styleResults);
}
