import { planVariables } from '@/figma/variablePlan';
import { SingleToken, VariableScope } from '@/types/tokens';
import { planVariableMetadata, applyVariableMetadata } from '@/figma/variableMetadata';
import setBooleanValuesOnVariable from './setBooleanValuesOnVariable';
import setColorValuesOnVariable from './setColorValuesOnVariable';
import setNumberValuesOnVariable from './setNumberValuesOnVariable';
import setStringValuesOnVariable from './setStringValuesOnVariable';
import { migrateMotionVariable, setEasingValueOnVariable, setTimingValueOnVariable } from './setMotionValuesOnVariable';
import { toFigmaEasing } from './figmaTransforms/motion';
import { convertTokenTypeToVariableType } from '@/utils/convertTokenTypeToVariableType';
import { checkCanReferenceVariable } from '@/utils/alias/checkCanReferenceVariable';
import { TokenTypes } from '@/constants/TokenTypes';
import { transformValue } from './helpers';
import { variableWorker } from './Worker';
import { ProgressTracker } from './ProgressTracker';
import { checkVariableAliasEquality } from '@/utils/checkVariableAliasEquality';
import {
  canLinkOpacity,
  ComposedColorCandidate,
  ComposedColorReference,
  ComposedColorTokenInfo,
  getComposedColorCandidates,
  getComposedColorReferenceNames,
  isVariableComposedColor,
  parseComposedColorReference,
} from './composedColor';

export type ReferenceVariableType = {
  variable: Variable;
  modeId: string;
  referenceVariable: string;
  collection?: VariableCollection;
  // Set for rgba({color}, 0.5) / rgba({color}, {opacity}) style values
  composed?: ComposedColorReference;
  resolvedValue?: SingleToken['value'];
  // Colors the composed value may link, in order (see getComposedColorCandidates)
  colorCandidates?: ComposedColorCandidate[];
  opacityReferenceValue?: unknown;
  opacityLinkable?: boolean;
};

// Figma gates plugin creation of EASING/TIMING variables behind a feature
// flag. Probe once per run by creating and immediately removing a throwaway
// variable; cache the result so we don't pay the round-trip per token.
const motionSupportCache = new WeakMap<VariableCollection, boolean>();
function motionCapabilityDetected(collection: VariableCollection): boolean {
  const cached = motionSupportCache.get(collection);
  if (cached !== undefined) return cached;
  let supported = false;
  let probe: Variable | null = null;
  try {
    probe = figma.variables.createVariable('__ts_motion_probe__', collection, 'EASING');
    supported = true;
  } catch {
    supported = false;
  }
  // Remove in a separate try so a create-success + remove-failure combo
  // still clears the leaked variable path without flipping supported.
  if (probe) {
    try {
      probe.remove();
    } catch (e) {
      console.error('Failed to remove motion capability probe', e);
    }
  }
  motionSupportCache.set(collection, supported);
  return supported;
}

export default async function setValuesOnVariable(
  variablesInFigma: Variable[],
  tokens: SingleToken<true, { path: string; variableId: string }>[],
  collection: VariableCollection,
  mode: string,
  baseFontSize: string,
  shouldRename = false,
  progressTracker?: ProgressTracker | null,
  metadataUpdateTracker?: Record<string, boolean>,
  providedPlatformsByVariable?: Record<string, Set<string>>,
  isExtendedCollection = false,
  // All resolved tokens in the theme, used to check composed colors render correctly
  resolvedTokensByName?: Map<string, ComposedColorTokenInfo>,
  // Names of all live local variables, across collections
  localVariableNames?: Iterable<string>,
) {
  let failed = false;
  const variableKeyMap: Record<string, string> = {};
  const referenceVariableCandidates: ReferenceVariableType[] = [];
  const renamedVariableKeys: string[] = [];

  // Use the passed-in global progress tracker to avoid double counting
  const promises: Set<Promise<void>> = new Set();

  // Use the passed-in metadata tracker or a local one if not provided
  const codeSyntaxUpdateTracker = metadataUpdateTracker || {};

  // Legacy references can contain a Figma ID or a published key. Resolve missing
  // IDs before planning so normal exports need no extra Figma reads.
  const known = new Set(variablesInFigma.flatMap((variable) => [variable.id, variable.key]));
  const missing = new Set(tokens.map((token) => token.variableId).filter((id) => id && !known.has(id)));
  const fetched = await Promise.all(Array.from(missing, async (id) => {
    try {
      return await figma.variables.getVariableByIdAsync(id);
    } catch {
      return null;
    }
  }));
  for (const variable of fetched) {
    if (variable && !variable.remote && !known.has(variable.id)
      && (isExtendedCollection || variable.variableCollectionId === collection.id)) {
      variablesInFigma.push(variable);
      known.add(variable.id);
    }
  }
  const operations = planVariables(tokens, variablesInFigma, {
    collectionId: collection.id, extended: isExtendedCollection, rename: shouldRename,
  });
  const allVariableNames = new Set<string>(localVariableNames);
  variablesInFigma.forEach((v) => allVariableNames.add(v.name));
  const created = new Map<string, Variable>();
  const replacements = new Map<Variable, Variable>();
  const indexVariable = (v: Variable) => {
    allVariableNames.add(v.name);
    created.set(v.name, v);
    if (!known.has(v.id)) {
      known.add(v.id);
      variablesInFigma.push(v);
    }
  };

  try {
    // Process tokens using variableWorker with higher batch size for better performance
    tokens.forEach((token, index) => {
      promises.add(variableWorker.schedule(async () => {
        try {
          const flatScopes = token.$extensions?.['com.figma.scopes'] as VariableScope[] | undefined;
          let variableType = convertTokenTypeToVariableType(token.type, token.value, flatScopes);
          if (variableType === 'EASING' || variableType === 'TIMING') {
            if (!motionCapabilityDetected(collection)) {
              variableType = variableType === 'EASING' ? 'STRING' : 'FLOAT';
            }
          }
          const operation = operations[index];
          let variable = operation.variable
            ? replacements.get(operation.variable) ?? operation.variable
            : created.get(operation.path);

          if (!variable) {
            if (operation.action === 'skip') {
              console.warn(
                `⚠️  Variable "${token.path}" not found in extended collection "${collection.name}". `
                + 'Extended collections can only update inherited variables from their parent collection. '
                + 'Skipping this token.',
              );
              return; // Skip this token entirely
            }

            // Regular collection - create new variable
            try {
              variable = figma.variables.createVariable(token.path, collection, variableType);
              indexVariable(variable);
            } catch (e) {
              // If creation fails (e.g., duplicate name), try to find the existing variable by name one more time
              // This can happen if the variable was created in a previous run but the reference wasn't saved
              const existingVariable = figma.variables.getLocalVariables().find(
                (v) => v.name === token.path && v.variableCollectionId === collection.id,
              );
              if (existingVariable) {
                variable = existingVariable;
                indexVariable(variable);
              } else {
                throw e; // Re-throw if we still can't find/create the variable
              }
            }
          }

          if (variable) {
            variableKeyMap[token.name] = variable.key;
            const rename = operation.action === 'rename' && variable.name !== token.path;
            const migrate = !isExtendedCollection && (
              (variableType === 'TIMING' && variable.resolvedType === 'FLOAT')
              || (variableType === 'EASING' && variable.resolvedType === 'STRING')
            );
            if (migrate && (variableType === 'TIMING' || variableType === 'EASING')) {
              const replacement = migrateMotionVariable(variable, collection, variableType, mode, token.value, rename ? token.path : variable.name);
              const idx = variablesInFigma.indexOf(variable);
              if (idx >= 0) variablesInFigma.splice(idx, 1);
              replacements.set(variable, replacement);
              indexVariable(replacement);
              variable = replacement;
              variableKeyMap[token.name] = variable.key;
              if (rename) renamedVariableKeys.push(variable.key);
            } else if (rename) {
              variable.name = token.path;
              renamedVariableKeys.push(variable.key);
            }

            const metadata = codeSyntaxUpdateTracker[variable.id] ? undefined
              : planVariableMetadata(variable, token, providedPlatformsByVariable && (providedPlatformsByVariable[token.name] ?? new Set()));
            const hasMetadataChanged = metadata?.action === 'update' || !!codeSyntaxUpdateTracker[variable.id];

            const existingVariableValue = variable.valuesByMode[mode];
            const rawValue = typeof token.rawValue === 'string' ? token.rawValue : undefined;

            // Check if the variable already has the correct alias reference before updating
            if (!hasMetadataChanged && checkVariableAliasEquality(existingVariableValue, rawValue)) {
              return;
            }

            // For extended (child) collections a token that will be linked as an
            // alias in the reference pass must NOT be written as a resolved raw
            // value here. token.value is often the resolved value (no braces) even
            // when token.rawValue is a reference, so the brace guards below don't
            // catch it. Writing raw would create an explicit child override that
            // the reference pass can no longer convert to inherited — Figma has no
            // per-mode clear API — leaving a stale raw "blue" override. Skip the
            // raw write and let the reference pass set the alias (or inherit).
            // Check if the reference target actually exists as a variable before
            // skipping the raw write. If the target doesn't exist (e.g. a primitive
            // token like "colors.black" that isn't exported as a variable), the
            // reference pass will silently do nothing and we'd lose the value.
            const composed = variableType === 'COLOR' && !token.$extensions?.['studio.tokens']?.modify
              ? parseComposedColorReference(token.rawValue)
              : null;
            let willBeAliased = isExtendedCollection && checkCanReferenceVariable(token);
            if (composed) {
              // Composed colors fall back to resolved values for missing parts, so one
              // existing target is enough. Outside extended collections only skip the raw
              // write when the variable is already composed, to avoid rewriting it each run.
              const refPaths = getComposedColorReferenceNames(composed).map((name) => name.split('.').join('/'));
              const anyTargetExists = refPaths.some((refPath) => allVariableNames.has(refPath));
              willBeAliased = anyTargetExists && (isExtendedCollection || isVariableComposedColor(existingVariableValue));
            } else if (willBeAliased) {
              let refName = '';
              if (token.rawValue?.toString().startsWith('{')) {
                refName = token.rawValue.toString().slice(1, -1);
              } else if (token.rawValue?.toString().startsWith('$')) {
                refName = token.rawValue.toString().substring(1);
              }
              const refPath = refName.split('.').join('/');
              if (!allVariableNames.has(refPath)) {
                willBeAliased = false;
              }
            }

            switch (variableType) {
              case 'BOOLEAN':
                if (!willBeAliased && typeof token.value === 'string' && !token.value.includes('{')) {
                  setBooleanValuesOnVariable(variable, mode, token.value, collection, hasMetadataChanged);
                }
                break;
              case 'COLOR':
                if (!willBeAliased && typeof token.value === 'string' && !token.value.includes('{')) {
                  setColorValuesOnVariable(variable, mode, token.value, collection, hasMetadataChanged);
                }
                break;
              case 'FLOAT': {
                // Duration fallback path (when Figma has no TIMING support):
                // an object-form value { value, unit } would stringify to
                // "[object Object]" and lose the number. Serialize back to the
                // "<n><unit>" canonical form so transformValue can parse it.
                let value: string;
                if (token.type === TokenTypes.DURATION && token.value && typeof token.value === 'object' && !Array.isArray(token.value)) {
                  const dv = token.value as { value?: unknown; unit?: unknown };
                  value = `${dv.value}${dv.unit ?? 'ms'}`;
                } else {
                  value = String(token.value);
                }
                if (!willBeAliased && typeof value === 'string' && !value.includes('{')) {
                  const transformedValue = transformValue(value, token.type, baseFontSize, true);
                  setNumberValuesOnVariable(variable, mode, Number(transformedValue), collection, hasMetadataChanged);
                }
                break;
              }
              case 'TIMING': {
                // Duration accepts "200ms" / "0.2s" / a number / DTCG {value,unit}. Skip raw aliases.
                const rawStr = typeof token.value === 'string' ? token.value : '';
                if (!migrate && !rawStr.includes('{')) {
                  setTimingValueOnVariable(variable, mode, token.value, hasMetadataChanged);
                }
                break;
              }
              case 'EASING': {
                // CubicBezier accepts [x1,y1,x2,y2] / "0.4,0,0.2,1" / MotionEasing. Skip raw aliases.
                const rawStr = typeof token.value === 'string' ? token.value : '';
                if (!migrate && !rawStr.includes('{')) {
                  setEasingValueOnVariable(variable, mode, token.value, hasMetadataChanged);
                }
                break;
              }
              case 'STRING':
                // CubicBezier fallback path (when Figma has no EASING support):
                // normalize every accepted shape to "x1, y1, x2, y2" so the
                // STRING variable value matches what the EASING path would
                // canonicalize, regardless of the input form.
                if (token.type === TokenTypes.CUBIC_BEZIER) {
                  const easing = toFigmaEasing(token.value);
                  const b = easing?.easingFunctionCubicBezier;
                  if (b) {
                    setStringValuesOnVariable(variable, mode, `${b.x1}, ${b.y1}, ${b.x2}, ${b.y2}`, collection, hasMetadataChanged);
                  }
                } else if (typeof token.value === 'string' && !token.value.includes('{')) {
                  setStringValuesOnVariable(variable, mode, token.value, collection, hasMetadataChanged);
                  // Given we cannot determine the combined family of a variable, we cannot use fallback weights from our estimates.
                  // This is not an issue because users can set numerical font weights with variables, so we opt-out of the guesswork and just apply the numerical weight.
                } else if (!willBeAliased && token.type === TokenTypes.FONT_WEIGHTS && Array.isArray(token.value)) {
                  setStringValuesOnVariable(variable, mode, token.value[0], collection, hasMetadataChanged);
                }
                break;
              default:
                break;
            }

            if (metadata?.action === 'update') {
              try {
                applyVariableMetadata(variable, metadata);
                // Purging orphans alone must not prevent a later mode supplying metadata.
                if (metadata.explicit) codeSyntaxUpdateTracker[variable.id] = true;
              } catch (e) {
                failed = true;
                console.error('Failed to update metadata:', e);
              }
            }

            let referenceTokenName: string = '';
            if (token.rawValue && token.rawValue?.toString().startsWith('{')) {
              referenceTokenName = token.rawValue?.toString().slice(1, token.rawValue.toString().length - 1);
            } else {
              referenceTokenName = token.rawValue!.toString().substring(1);
            }

            if (composed) {
              const lookup = (name: string) => resolvedTokensByName?.get(name);
              referenceVariableCandidates.push({
                variable,
                modeId: mode,
                referenceVariable: getComposedColorReferenceNames(composed)[0],
                composed,
                resolvedValue: token.value,
                colorCandidates: getComposedColorCandidates(composed, lookup),
                opacityReferenceValue: composed.opacityReference ? lookup(composed.opacityReference)?.value : undefined,
                opacityLinkable: canLinkOpacity(composed, lookup),
                ...(isExtendedCollection ? { collection } : {}),
              });
            } else if (token && checkCanReferenceVariable(token)) {
              referenceVariableCandidates.push({
                variable,
                modeId: mode,
                referenceVariable: referenceTokenName,
                ...(isExtendedCollection ? { collection } : {}),
              });
            }
          }
        } catch (e) {
          failed = true;
          console.error('Error processing variable token:', e);
        } finally {
          // Use global progress tracker if available
          if (progressTracker) {
            progressTracker.next();
            progressTracker.reportIfNecessary();
          }
        }
      }));
    });

    await Promise.all(promises);

    // Ensure variableWorker completes all batched work before returning
    // Critical for sequential theme/mode processing to prevent value mixing
    await variableWorker.flush();
  } catch (e) {
    failed = true;
    console.error('Setting values on variable failed', e);
  }

  return {
    failed,
    renamedVariableKeys,
    variableKeyMap,
    referenceVariableCandidates,
  };
}
