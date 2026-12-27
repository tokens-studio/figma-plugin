import { AnyTokenList, SingleToken } from '@/types/tokens';
import { generateTokensToCreate } from './generateTokensToCreate';
import { ThemeObject, UsedTokenSetsMap } from '@/types';
import { SettingsState } from '@/app/store/models/settings';
import checkIfTokenCanCreateVariable from '@/utils/checkIfTokenCanCreateVariable';
import setValuesOnVariable from './setValuesOnVariable';
import { mapTokensToVariableInfo } from '@/utils/mapTokensToVariableInfo';
import { VariableCleanup } from '@/figma/variablePlan';
import { getAliasValue } from '@/utils/alias';
import { resolveCollectionContext } from './extendedCollections/collectionContext';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';

import { ProgressTracker } from './ProgressTracker';

export type CreateVariableTypes = {
  collection: VariableCollection;
  mode: string;
  theme: ThemeObject;
  tokens: Record<string, AnyTokenList>;
  settings: SettingsState;
  filterByTokenSet?: string;
  overallConfig: UsedTokenSetsMap;
  prepared?: ReturnType<typeof generateTokensToCreate>;
  cleanup?: VariableCleanup;
  progressTracker?: ProgressTracker | null;
  metadataUpdateTracker?: Record<string, boolean>;
  providedPlatformsByVariable?: Record<string, Set<string>>;
  serverResolvedTokens?: Record<string, string> | null;
};

export type VariableToken = SingleToken<true, { path: string; variableId: string }>;

export default async function updateVariables({
  collection,
  mode,
  theme,
  tokens,
  settings,
  filterByTokenSet,
  overallConfig,
  progressTracker,
  metadataUpdateTracker,
  providedPlatformsByVariable,
  serverResolvedTokens,
  prepared,
  cleanup,
}: CreateVariableTypes) {
  const { tokensToCreate, resolvedTokens } = prepared ?? generateTokensToCreate({
    theme, tokens, filterByTokenSet, overallConfig, serverResolvedTokens,
  });

  // Resolve the base font size for this specific theme using the same resolved tokens
  let themeBaseFontSize = settings.baseFontSize;
  if (settings.aliasBaseFontSize) {
    const resolvedBaseFontSize = getAliasValue(settings.aliasBaseFontSize, resolvedTokens);
    if (
      resolvedBaseFontSize !== undefined
      && resolvedBaseFontSize !== null
      && (typeof resolvedBaseFontSize === 'string' || typeof resolvedBaseFontSize === 'number')
    ) {
      themeBaseFontSize = String(resolvedBaseFontSize);
    }
  }

  // Reliable extended-collection detection: theme metadata first, then the Figma
  // runtime property, then structural (any mode carrying a parentModeId).
  const isExtendedCollection = resolveCollectionContext(collection, mode, theme).isExtended
    || Boolean(collection.modes?.some((m) => (m as any).parentModeId !== undefined));

  // For extended collections, variables are inherited from the parent collection
  let variablesInCollection: Variable[];
  let allLocalVariables: Variable[] | undefined;

  if (isExtendedCollection) {
    // Union of the extended collection's own variables and the parent's variables,
    // deduped by name with the child's own variables taking priority. Using only
    // one source drops inherited-only variables as soon as the child has any own
    // variable of its own.
    const parentCollectionId = (collection as any).parentVariableCollectionId;
    allLocalVariables = await getVariablesWithoutZombies();
    const extendedVars = allLocalVariables.filter((v) => v.variableCollectionId === collection.id);
    const parentVars = parentCollectionId
      ? allLocalVariables.filter((v) => v.variableCollectionId === parentCollectionId)
      : [];
    const byName = new Map<string, Variable>();
    parentVars.forEach((v) => byName.set(v.name, v));
    extendedVars.forEach((v) => byName.set(v.name, v));
    variablesInCollection = Array.from(byName.values());
  } else {
    // Regular collection: get variables from this collection
    variablesInCollection = figma.variables.getLocalVariables().filter((v) => v.variableCollectionId === collection.id);
  }

  const variablesToCreate: VariableToken[] = [];
  // Reverse iterate to keep the last occurrence (override)
  // But we need to filter, so maybe a Map is better?
  const uniqueTokensMap = new Map<string, typeof tokensToCreate[0]>();

  tokensToCreate.forEach((token) => {
    // If we have duplicates, the last one visited (in standard set iteration) usually wins in the UI
    // But checking for duplicates is important
    if (checkIfTokenCanCreateVariable(token, settings)) {
      if (uniqueTokensMap.has(token.name)) {
        console.warn(`Duplicate token found for path: ${token.name}. Using the latest definition.`);
      }
      uniqueTokensMap.set(token.name, token);
    }
  });

  Array.from(uniqueTokensMap.values()).forEach((token) => {
    variablesToCreate.push(mapTokensToVariableInfo(token, theme, settings, themeBaseFontSize));
  });

  const variableObj = await setValuesOnVariable(
    variablesInCollection,
    variablesToCreate,
    collection,
    mode, // Use extended collection's own mode ID
    themeBaseFontSize,
    settings.renameExistingStylesAndVariables,
    progressTracker,
    metadataUpdateTracker,
    providedPlatformsByVariable,
    isExtendedCollection,
    new Map(resolvedTokens.map((token) => [token.name, { value: token.value, rawValue: token.rawValue, type: token.type }])),
    allLocalVariables?.map((v) => v.name),
  );

  const removedVariables: string[] = [];

  if (!isExtendedCollection && settings.removeStylesAndVariablesWithoutConnection) {
    const plan = cleanup ?? new VariableCleanup();
    const keys = Object.values(variableObj.variableKeyMap);
    plan.record(collection, mode, variablesInCollection, keys, !variableObj.failed && keys.length === variablesToCreate.length);
    if (!cleanup) {
      plan.removals().forEach((variable) => {
        removedVariables.push(variable.key);
        variable.remove();
      });
    }
  }

  return {
    variableIds: variableObj.variableKeyMap,
    referenceVariableCandidate: variableObj.referenceVariableCandidates,
    removedVariables,
  };
}
