import { exportCheckpoint } from './CanceledError';
import { VariableCleanup } from '@/figma/variablePlan';
import { AnyTokenList, CodeSyntax, FigmaExtensions } from '@/types/tokens';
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
import { ThemeObject, UsedTokenSetsMap } from '@/types';
import { generateTokensToCreate } from './generateTokensToCreate';
import checkIfTokenCanCreateVariable from '@/utils/checkIfTokenCanCreateVariable';
import { ProgressTracker } from './ProgressTracker';

export type LocalVariableInfo = {
  collectionId: string;
  modeId: string;
  variableIds: Record<string, string>
};

type VariableTarget = {
  theme: ThemeObject;
  resultKey: string;
  filterByTokenSet?: string;
  serverResolvedTokens?: Record<string, string> | null;
};

type ExportOptions = {
  tokens: Record<string, AnyTokenList>;
  settings: SettingsState;
  themes: ThemeObject[];
  selectedIds: string[];
  targets: VariableTarget[];
  overallConfig: UsedTokenSetsMap;
  withModes: boolean;
};

export function findMode(theme: ThemeObject, collections: VariableCollection[]) {
  const lookup = findCollectionAndModeIdForTheme(theme.group ?? theme.name, theme.name, collections);
  if ((lookup.collection && lookup.modeId) || !theme.$figmaCollectionId) return lookup;

  // Extended collection names omit their parent prefix. Fall back to the ID recorded during creation.
  const collection = collections.find((candidate) => candidate.id === theme.$figmaCollectionId);
  if (!collection) return lookup;
  const modeId = (collection.modes.find((mode) => mode.modeId === theme.$figmaModeId)
    ?? collection.modes.find((mode) => mode.name === theme.name || mode.name === truncateModeName(theme.name)))?.modeId;
  return { collection, modeId };
}

function startJob(name: BackgroundJobs, totalTasks: number, timePerTask: number) {
  postToUI({
    type: MessageFromPluginTypes.START_JOB,
    job: {
      name, totalTasks, timePerTask, completedTasks: 0,
    },
  });
}

function completeJob(name: BackgroundJobs) {
  postToUI({ type: MessageFromPluginTypes.COMPLETE_JOB, name });
}

async function startCreationProgress(totalTasks: number) {
  if (totalTasks <= 10) return null;
  // Let the UI clear any previous job before starting a new counter.
  completeJob(BackgroundJobs.UI_CREATEVARIABLES);
  await new Promise((resolve) => { setTimeout(resolve, 100); });
  const tracker = new ProgressTracker(BackgroundJobs.UI_CREATEVARIABLES);
  startJob(BackgroundJobs.UI_CREATEVARIABLES, totalTasks, 10);
  return tracker;
}

export async function createVariablesForThemes({
  tokens, settings, themes, selectedIds, targets, overallConfig, withModes,
}: ExportOptions) {
  const checkActive = exportCheckpoint();
  const allVariableCollectionIds: Record<string, LocalVariableInfo> = {};
  let referenceVariableCandidates: ReferenceVariableType[] = [];
  let updatedVariables: Variable[] = [];
  const variablesBefore = (await getVariablesWithoutZombies())?.length;
  const collectionsBefore = figma.variables.getLocalVariableCollections()?.length;
  let removed = 0;

  const enabled = settings.variablesBoolean || settings.variablesColor || settings.variablesNumber
    || settings.variablesString || settings.variablesMotion;
  if (enabled && (!withModes || selectedIds.length > 0)) {
    if (withModes) {
      postToUI({
        type: MessageFromPluginTypes.START_JOB,
        job: {
          name: BackgroundJobs.UI_PREPARING_VARIABLES,
          isInfinite: true,
        },
      });
    }
    checkActive();
    const collections = await createNecessaryVariableCollections(themes, selectedIds, settings);
    const metadataUpdateTracker: Record<string, boolean> = {};
    const providedPlatformsByVariable: Record<string, Set<string>> = {};

    // Scan once for both progress and code syntax. A missing platform must be retained
    // when another mode supplies syntax for the same variable.
    // Bound retained results on large exports. Overflow themes are resolved
    // again when written, then released immediately.
    const prepared = new Map<VariableTarget, ReturnType<typeof generateTokensToCreate>>();
    let remainingCapacity = 20000;
    let totalTasks = 0;
    for (const target of targets) {
      const result = generateTokensToCreate({ ...target, tokens, overallConfig });
      if (result.resolvedTokens.length <= remainingCapacity) {
        prepared.set(target, result);
        remainingCapacity -= result.resolvedTokens.length;
      }
      const { tokensToCreate } = result;
      for (const token of tokensToCreate) {
        if (checkIfTokenCanCreateVariable(token, settings)) totalTasks += 1;
        const figmaExtensions = token.$extensions?.['com.figma'] as FigmaExtensions;
        const codeSyntax = (token.$extensions?.['com.figma.codeSyntax'] ?? figmaExtensions?.codeSyntax) as CodeSyntax | undefined;
        if (withModes && codeSyntax) {
          const platforms = providedPlatformsByVariable[token.name] || new Set();
          Object.keys(codeSyntax).forEach((key) => {
            const syntax = getCodeSyntaxValue(codeSyntax, key);
            if (syntax !== undefined) {
              platforms.add(key.toLowerCase());
            }
          });
          providedPlatformsByVariable[token.name] = platforms;
        }
      }
    }
    if (withModes) completeJob(BackgroundJobs.UI_PREPARING_VARIABLES);
    const progressTracker = await startCreationProgress(totalTasks);

    // Extensions inherit variables from their parent collections.
    const ordered = [...targets].sort((a, b) => Number(!!a.theme.$figmaIsExtension) - Number(!!b.theme.$figmaIsExtension));
    const cleanup = settings.removeStylesAndVariablesWithoutConnection ? new VariableCleanup() : undefined;
    for (const original of ordered) {
      checkActive();
      const { resultKey, ...target } = original;
      const { collection, modeId } = findMode(target.theme, collections);
      if (collection && modeId) {
        const result = await updateVariables({
          ...target,
          prepared: prepared.get(original),
          cleanup,
          collection,
          mode: modeId,
          tokens,
          settings,
          overallConfig,
          progressTracker,
          ...(withModes && { metadataUpdateTracker, providedPlatformsByVariable }),
        });
        prepared.delete(original);
        removed += result.removedVariables.length;
        if (Object.keys(result.variableIds).length) {
          allVariableCollectionIds[resultKey] = { collectionId: collection.id, modeId, variableIds: result.variableIds };
          referenceVariableCandidates = referenceVariableCandidates.concat(result.referenceVariableCandidate);
        }
      }
    }

    checkActive();
    if (cleanup) {
      // Unselected extensions can still inherit from an exported collection.
      const parents = new Set<string>();
      figma.variables.getLocalVariableCollections().forEach((collection) => {
        if ('parentVariableCollectionId' in collection) parents.add((collection as unknown as ExtendedVariableCollection).parentVariableCollectionId);
      });
      cleanup.removals(parents).forEach((variable) => {
        variable.remove();
        removed += 1;
      });
    }

    // References can only be linked once every collection has been populated.
    const selected = withModes ? targets.map(({ theme }) => theme) : [];
    const existingVariables = await mergeVariableReferencesWithLocalVariables(selected, themes);
    checkActive();
    if (progressTracker) completeJob(BackgroundJobs.UI_CREATEVARIABLES);
    const count = referenceVariableCandidates.length;
    if (count > 10) startJob(BackgroundJobs.UI_LINK_VARIABLE_REFERENCES, count, 15);
    try {
      updatedVariables = await updateVariablesToReference(existingVariables, referenceVariableCandidates);
      checkActive();
    } finally {
      if (count > 10) completeJob(BackgroundJobs.UI_LINK_VARIABLE_REFERENCES);
    }
  }

  const created = removed + ((await getVariablesWithoutZombies())?.length ?? 0) - variablesBefore;
  const collectionsAfter = withModes
    ? figma.variables.getLocalVariableCollections()?.length
    : (await figma.variables.getLocalVariableCollectionsAsync())?.length;
  notifyUI(created === 0
    ? 'No variables were created'
    : `${collectionsAfter - collectionsBefore} collections and ${created} variables created`);
  return { allVariableCollectionIds, totalVariables: updatedVariables.length };
}
