import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import {
  AnyTokenList, CodeSyntax, FigmaExtensions, SingleToken,
} from '@/types/tokens';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { tokenTypesToCreateVariable } from '@/constants/VariableTypes';
import { SettingsState } from '@/app/store/models/settings';
import updateVariables from './updateVariables';
import { ReferenceVariableType } from './setValuesOnVariable';
import updateVariablesToReference from './updateVariablesToReference';
import { notifyUI, postToUI } from './notifiers';
import { MessageFromPluginTypes } from '@/types/messages';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { mergeVariableReferencesWithLocalVariables } from './mergeVariableReferences';
import { findCollectionAndModeIdForTheme } from './findCollectionAndModeIdForTheme';
import { createNecessaryVariableCollections } from './createNecessaryVariableCollections';
import { truncateModeName } from '@/utils/truncateName';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';
import { getCodeSyntaxValue } from '@/utils/figma';
import { getOverallConfig, ResolveTokenValuesResult } from '@/utils/tokenHelpers';
import checkIfTokenCanCreateVariable from '@/utils/checkIfTokenCanCreateVariable';
import { ProgressTracker } from './ProgressTracker';

export type LocalVariableInfo = {
  collectionId: string;
  modeId: string;
  variableIds: Record<string, string>
};

const RAW_REF_OR_MATH_RE = /[{+*/()]|\s-\s/;

// Raw spacing/borderRadius tokens containing a reference or math expression (e.g. "{spacing.base} * 2")
// contain spaces before resolution, so checkIfTokenCanCreateVariable treats them as multi-value.
// Count them as 1 variable each so the progress bar total never undercounts partway through an export.
export function canCountRawTokenAsVariable(token: SingleToken, settings: SettingsState): boolean {
  if (checkIfTokenCanCreateVariable(token as ResolveTokenValuesResult, settings)) {
    return true;
  }
  return Boolean(
    settings.variablesNumber
    && (token.type === TokenTypes.SPACING || token.type === TokenTypes.BORDER_RADIUS)
    && typeof token.value === 'string'
    && RAW_REF_OR_MATH_RE.test(token.value),
  );
}

// Pick the server-resolved delta for a single theme from the per-theme map.
// Centralised so the theme.id key convention has exactly one owner — a
// future rename only has to update this helper.
function deltaFor(
  serverResolvedTokens: Record<string, Record<string, string>> | null | undefined,
  themeId: string,
): Record<string, string> | null {
  return serverResolvedTokens?.[themeId] ?? null;
}

/**
* This function is used to create and update variables based on themes
* - It first creates the necessary variable collections and modes or returns existing ones
* - It then checks if the selected themes generated any collections. It could be a user is in a Free plan and we were unable to create more than 1 mode. If mode wasnt created, we skip the theme.
* - Then goes on to update variables for each theme
* - There's another step that we perform where we check if any variables need to be using references to other variables. This is a second step, as we need to have all variables created first before we can reference them.
* */
export default async function createLocalVariablesInPlugin(tokens: Record<string, AnyTokenList>, settings: SettingsState, selectedThemes?: string[], serverResolvedTokens?: Record<string, Record<string, string>> | null) {
  // Big O (n * m * x): (n: amount of themes, m: amount of variableCollections, x: amount of modes)
  const themeInfo = await AsyncMessageChannel.PluginInstance.message({
    type: AsyncMessageTypes.GET_THEME_INFO,
  });
  const selectedThemeObjects = themeInfo.themes.filter((theme) => selectedThemes?.includes(theme.id));
  const allVariableCollectionIds: Record<string, LocalVariableInfo> = {};
  let referenceVariableCandidates: ReferenceVariableType[] = [];
  const updatedVariableCollections: VariableCollection[] = [];
  let updatedVariables: Variable[] = [];
  let initialLocalVariables: Variable[];
  try {
    initialLocalVariables = await getVariablesWithoutZombies({ throwOnError: true });
  } catch {
    return {
      allVariableCollectionIds,
      totalVariables: 0,
    };
  }
  let latestLocalVariables = initialLocalVariables;
  const figmaVariablesBeforeCreate = initialLocalVariables.length;
  const figmaVariableCollectionsBeforeCreate = figma.variables.getLocalVariableCollections()?.length;

  let figmaVariablesAfterCreate = 0;

  const checkSetting = !settings.variablesBoolean && !settings.variablesColor && !settings.variablesNumber && !settings.variablesString && !settings.variablesMotion;
  if (!checkSetting && selectedThemes && selectedThemes.length > 0) {
    // Show preparation phase
    postToUI({
      type: MessageFromPluginTypes.START_JOB,
      job: {
        name: BackgroundJobs.UI_PREPARING_VARIABLES,
        isInfinite: true,
      },
    });

    const overallConfig = getOverallConfig(themeInfo.themes, selectedThemes);
    const collections = await createNecessaryVariableCollections(themeInfo.themes, selectedThemes, settings);

    // Lightweight pre-flight scan over raw tokens (no TokenResolver / no retained
    // resolved token arrays) to collect totalVariableTokens and providedPlatformsByVariable
    // across all selected themes. Each theme's tokens are then resolved once inside
    // updateVariables and immediately released when the theme finishes (O(1 theme) peak memory).
    const providedPlatformsByVariable: Record<string, Set<string>> = {};
    let totalVariableTokens = 0;
    const tokenSetNames = Object.keys(tokens);

    selectedThemeObjects.forEach((theme) => {
      const winningByName = new Map<string, { token: SingleToken; enabled: boolean }>();
      tokenSetNames.forEach((setName) => {
        const status = theme.selectedTokenSets[setName];
        if (status !== TokenSetStatus.ENABLED && status !== TokenSetStatus.SOURCE) return;
        const enabled = status === TokenSetStatus.ENABLED;
        tokens[setName].forEach((token) => {
          winningByName.set(token.name, { token, enabled });
        });
      });

      winningByName.forEach(({ token, enabled }) => {
        if (!enabled || !tokenTypesToCreateVariable.includes(token.type)) return;
        if (canCountRawTokenAsVariable(token, settings)) {
          totalVariableTokens += 1;
        }
        const codeSyntax = (token.$extensions?.['com.figma.codeSyntax']
          ?? (token.$extensions?.['com.figma'] as FigmaExtensions | undefined)?.codeSyntax) as CodeSyntax | undefined;
        if (codeSyntax && typeof codeSyntax === 'object') {
          const platforms = Object.prototype.hasOwnProperty.call(providedPlatformsByVariable, token.name)
            ? providedPlatformsByVariable[token.name]
            : new Set<string>();
          Object.keys(codeSyntax).forEach((key) => {
            const syntax = getCodeSyntaxValue(codeSyntax, key);
            if (syntax !== undefined) {
              platforms.add(key.toLowerCase());
            }
          });
          providedPlatformsByVariable[token.name] = platforms;
        }
      });
    });

    // Complete preparation phase
    postToUI({
      type: MessageFromPluginTypes.COMPLETE_JOB,
      name: BackgroundJobs.UI_PREPARING_VARIABLES,
    });

    // Create a single global progress tracker for all variable creation
    let globalProgressTracker: ProgressTracker | null = null;
    const metadataUpdateTracker: Record<string, boolean> = {};

    if (totalVariableTokens > 10) {
      // First, ensure any previous job is completed to avoid UI counter accumulation
      postToUI({
        type: MessageFromPluginTypes.COMPLETE_JOB,
        name: BackgroundJobs.UI_CREATEVARIABLES,
      });

      // Small delay to ensure UI processes the completion
      await new Promise((resolve) => { setTimeout(resolve, 100); });

      globalProgressTracker = new ProgressTracker(BackgroundJobs.UI_CREATEVARIABLES);
      postToUI({
        type: MessageFromPluginTypes.START_JOB,
        job: {
          name: BackgroundJobs.UI_CREATEVARIABLES,
          timePerTask: 10, // More realistic 10ms per variable token
          totalTasks: totalVariableTokens,
          completedTasks: 0,
        },
      });
    }

    // Sort themes: process parent themes before extended themes
    // Extended collections need parent variables to exist first
    const sortedThemeObjects = [...selectedThemeObjects].sort((a, b) => {
      // Extended themes should come after their parents
      if (a.$figmaIsExtension && !b.$figmaIsExtension) return 1;
      if (!a.$figmaIsExtension && b.$figmaIsExtension) return -1;
      // Both same type, maintain order
      return 0;
    });

    // Process themes sequentially
    for (const theme of sortedThemeObjects) {
      const { collection: foundCollection, modeId: foundModeId } = findCollectionAndModeIdForTheme(theme.group ?? theme.name, theme.name, collections);
      let collection: VariableCollection | undefined = foundCollection;
      let modeId: string | undefined = foundModeId;

      // Extended (child) collections are named WITHOUT the parent-group prefix
      // ("Brand", not "Colors/Brand"), so the name-based lookup misses themes
      // whose group carries the imported "Parent/Child" form. Fall back to the
      // collection id backfilled during collection creation.
      if ((!collection || !modeId) && theme.$figmaCollectionId) {
        const collectionById = collections.find((c) => c.id === theme.$figmaCollectionId);
        if (collectionById) {
          collection = collectionById;
          modeId = (collectionById.modes.find((m) => m.modeId === theme.$figmaModeId)
            ?? collectionById.modes.find((m) => m.name === theme.name || m.name === truncateModeName(theme.name)))?.modeId;
        }
      }

      if (collection && modeId) {
        // Use overallConfig to allow cross-theme token references
        const allVariableObj = await updateVariables({
          collection,
          mode: modeId,
          theme,
          tokens,
          settings,
          overallConfig,
          progressTracker: globalProgressTracker,
          metadataUpdateTracker,
          providedPlatformsByVariable,
          serverResolvedTokens: deltaFor(serverResolvedTokens, theme.id),
        });

        figmaVariablesAfterCreate += allVariableObj.removedVariables.length;
        if (Object.keys(allVariableObj.variableIds).length > 0) {
          allVariableCollectionIds[theme.id] = {
            collectionId: collection.id,
            modeId,
            variableIds: allVariableObj.variableIds,
          };
          referenceVariableCandidates = referenceVariableCandidates.concat(allVariableObj.referenceVariableCandidate);
        }
        updatedVariableCollections.push(collection);
      }
    }
    // Re-read local variables cleanly before alias linking so any deletions/changes during theme updates are reflected.
    latestLocalVariables = await getVariablesWithoutZombies();
    // Gather references that we should use. Merge current theme references with the ones from all themes as well as local variables
    const existingVariables = await mergeVariableReferencesWithLocalVariables(
      selectedThemeObjects,
      themeInfo.themes,
      latestLocalVariables,
    );

    // Complete the variable creation job before starting reference updates
    if (totalVariableTokens > 10) {
      postToUI({
        type: MessageFromPluginTypes.COMPLETE_JOB,
        name: BackgroundJobs.UI_CREATEVARIABLES,
      });
    }

    // Update variables to use references instead of raw values
    // This step can be significant with many references, so track progress
    if (referenceVariableCandidates.length > 10) {
      // Start a new progress job for reference updates
      postToUI({
        type: MessageFromPluginTypes.START_JOB,
        job: {
          name: BackgroundJobs.UI_LINK_VARIABLE_REFERENCES,
          timePerTask: 15, // Reference updates are faster than variable creation
          totalTasks: referenceVariableCandidates.length,
          completedTasks: 0,
        },
      });
    }

    updatedVariables = await updateVariablesToReference(
      existingVariables,
      referenceVariableCandidates,
      latestLocalVariables,
    );

    // Complete reference update job
    if (referenceVariableCandidates.length > 10) {
      postToUI({
        type: MessageFromPluginTypes.COMPLETE_JOB,
        name: BackgroundJobs.UI_LINK_VARIABLE_REFERENCES,
      });
    }
  }

  figmaVariablesAfterCreate += latestLocalVariables.length;
  const figmaVariableCollectionsAfterCreate = figma.variables.getLocalVariableCollections()?.length;

  if (figmaVariablesAfterCreate === figmaVariablesBeforeCreate) {
    notifyUI('No variables were created');
  } else {
    notifyUI(`${figmaVariableCollectionsAfterCreate - figmaVariableCollectionsBeforeCreate} collections and ${figmaVariablesAfterCreate - figmaVariablesBeforeCreate} variables created`);
  }
  return {
    allVariableCollectionIds,
    totalVariables: updatedVariables.length,
  };
}
