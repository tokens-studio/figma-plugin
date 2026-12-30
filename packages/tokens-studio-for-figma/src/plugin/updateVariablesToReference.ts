import { ReferenceVariableType } from './setValuesOnVariable';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';
import { postToUI } from './notifiers';
import { MessageFromPluginTypes } from '@/types/messages';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { processBatches } from '@/utils/processBatches';
import { resolveCollectionContext } from './extendedCollections/collectionContext';
import { applyChildModeValue } from './extendedCollections/applyChildModeValue';
import { valuesEquivalent } from './extendedCollections/valuesEquivalent';
import { buildComposedColorValue, flatColorValue } from './composedColor';

export default async function updateVariablesToReference(
  figmaVariables: Map<string, string>,
  referenceVariableCandidates: ReferenceVariableType[],
  localVariables?: Variable[],
): Promise<Variable[]> {
  const updatedVariables: Variable[] = [];

  // Get all local variables to enable collection-aware and key-based lookup
  const allLocalVariables = localVariables ?? await getVariablesWithoutZombies();

  // Pre-compute normalized name lookup AND local variable key lookup in one O(V) pass.
  // Local variables (!v.remote && v.id) are already present in the document and can be
  // referenced directly without calling figma.variables.importVariableByKeyAsync.
  const normalizedVariableMap = new Map<string, Variable[]>();
  const localVariablesByKey = new Map<string, Variable>();
  allLocalVariables.forEach((v) => {
    const normalizedName = v.name.split('/').join('.');
    const existing = normalizedVariableMap.get(normalizedName);
    if (existing) {
      existing.push(v);
    } else {
      normalizedVariableMap.set(normalizedName, [v]);
    }
    if (!v.remote && v.id && v.key) {
      localVariablesByKey.set(v.key, v);
    }
  });

  // Deduplicate in-flight and completed importVariableByKeyAsync calls for remote
  // library variables across concurrent candidates and across batches within this run.
  const variableImports = new Map<string, Promise<Variable | undefined>>();

  // Phase split: regular/parent-collection candidates must be FULLY processed
  // before extended-collection candidates. Extended candidates compare the child
  // mode against the parent mode's alias to decide inherit-vs-override — that
  // comparison is only valid once the parent's alias write has landed. Candidates
  // are batched concurrently, so ordering within one list is not enough; the two
  // groups run as separate sequential passes.
  const regularCandidates = referenceVariableCandidates.filter((c) => !c.collection);
  const extendedCandidates = referenceVariableCandidates.filter((c) => c.collection);

  // Process references in batches to avoid overwhelming Figma's API and provide progress updates
  let lastReported = 0;
  let progressOffset = 0;
  const findReferenceVariable = async (referenceName: string, aliasVariable: ReferenceVariableType): Promise<Variable | undefined> => {
    // Normalize reference name to dot notation for consistent lookup
    const normalizedRefName = referenceName.split('/').join('.');

    // O(1) lookup instead of O(n) find
    const candidateVariables = normalizedVariableMap.get(normalizedRefName) || [];

    // Find variable in the same collection first, but exclude self-references
    // (for extended collections, source and target share the same parent collection ID)
    const sameCollectionVariable = candidateVariables.find(
      (v) => v.variableCollectionId === aliasVariable.variable.variableCollectionId
          && v !== aliasVariable.variable,
    );

    // Fast-path: reuse same-collection local Variable directly without an import RPC
    if (sameCollectionVariable && !sameCollectionVariable.remote && sameCollectionVariable.id) {
      return sameCollectionVariable;
    }

    let referenceVariableKey: string | undefined;

    // Check if it's in the same collection
    if (sameCollectionVariable) {
      // Prioritize variable from the same collection
      referenceVariableKey = sameCollectionVariable.key;
    } else {
      // Fall back to the global map lookup if no same-collection variable found
      // Try both dot and slash notation to handle mixed formats
      referenceVariableKey = figmaVariables.get(normalizedRefName)
          ?? figmaVariables.get(referenceName);
    }

    if (!referenceVariableKey) {
      return undefined;
    }

    // Fast-path: reuse any local Variable matching this key directly without an import RPC
    const localVariable = localVariablesByKey.get(referenceVariableKey);
    if (localVariable) {
      return localVariable;
    }

    // Remote library variable: share in-flight & completed import promises per key,
    // clearing failed entries on rejection so subsequent batches can retry cleanly.
    let importPromise = variableImports.get(referenceVariableKey);
    if (!importPromise) {
      const keyToImport = referenceVariableKey;
      importPromise = Promise.resolve()
        .then(() => figma.variables.importVariableByKeyAsync(keyToImport))
        .catch((e) => {
          console.log('error importing variable', e);
          variableImports.delete(keyToImport);
          return undefined;
        });
      variableImports.set(referenceVariableKey, importPromise);
    }

    let variable = await importPromise;
    if (!variable && candidateVariables.length > 0) {
      // Fallback: If import fails, try to find by name in candidate variables
      // This handles cases where remote library variables are already imported but
      // can't be re-imported via key (e.g., library not enabled, permissions issues)
      [variable] = candidateVariables;
      console.log(`Using fallback variable by name: ${variable.name} (id: ${variable.id})`);
    }

    return variable;
  };

  const processCandidate = async (aliasVariable: ReferenceVariableType) => {
    let newValue: VariableValue | null;
    if (aliasVariable.composed) {
      const { opacityReference } = aliasVariable.composed;
      const colorCandidates = await Promise.all((aliasVariable.colorCandidates ?? []).map(async ({ reference, value }) => ({
        variable: await findReferenceVariable(reference, aliasVariable),
        value,
      })));
      newValue = buildComposedColorValue({
        composed: aliasVariable.composed,
        resolvedValue: aliasVariable.resolvedValue,
        colorCandidates,
        opacityVariable: opacityReference && aliasVariable.opacityLinkable
          ? await findReferenceVariable(opacityReference, aliasVariable)
          : undefined,
        opacityReferenceValue: aliasVariable.opacityReferenceValue,
      })
        // Not linkable: write the flat color so a stale composed value from an earlier export doesn't survive
        ?? flatColorValue(aliasVariable.resolvedValue);
    } else {
      const variable = await findReferenceVariable(aliasVariable.referenceVariable, aliasVariable);
      newValue = variable ? { type: 'VARIABLE_ALIAS', id: variable.id } : null;
    }

    if (!newValue) {
      return;
    }

    // Use the mode ID exactly as Figma reports it. For extended collections this is the
    // composite form ("VariableCollectionId:25:6/25:4"), which is the key the extended
    // collection's own variables use in valuesByMode and accept in setValueForMode.
    // Regular collections use plain mode IDs ("25:4"). Stripping the composite form breaks
    // extended collections, so we pass the raw mode ID through unchanged.
    const effectiveModeId = aliasVariable.modeId;

    try {
      // Extended collections: one shared inherit-vs-override decision. Runs
      // before any existing-value early-return so stale explicit overrides
      // from previous exports self-heal back to inherited.
      const { parentModeId } = resolveCollectionContext(aliasVariable.collection, effectiveModeId);
      if (parentModeId) {
        const result = applyChildModeValue(aliasVariable.variable, effectiveModeId, parentModeId, newValue, aliasVariable.collection, 'clear');
        if (result !== 'unchanged') {
          updatedVariables.push(aliasVariable.variable);
        }
        return;
      }

      const existingValue = aliasVariable.variable.valuesByMode?.[effectiveModeId];
      if (valuesEquivalent(existingValue, newValue)) {
        return;
      }

      await aliasVariable.variable.setValueForMode(effectiveModeId, newValue);
      updatedVariables.push(aliasVariable.variable);
    } catch (e) {
      console.log('error setting value for mode', e, aliasVariable, newValue);
    }
  };

  const reportProgress = (completed: number, _total: number) => {
    // Report progress if there are enough references to track
    if (referenceVariableCandidates.length > 10) {
      const overallCompleted = progressOffset + completed;
      const delta = overallCompleted - lastReported;
      postToUI({
        type: MessageFromPluginTypes.COMPLETE_JOB_TASKS,
        name: BackgroundJobs.UI_LINK_VARIABLE_REFERENCES,
        count: delta, // Send the delta, not the total
        timePerTask: 15,
      });
      lastReported = overallCompleted;
    }
  };

  // Pass 1: regular/parent collections — parent aliases land first
  await processBatches(regularCandidates, 100, processCandidate, reportProgress);
  progressOffset = regularCandidates.length;
  // Pass 2: extended collections — child modes now compare against final parent values
  await processBatches(extendedCandidates, 100, processCandidate, reportProgress);

  return updatedVariables;
}
