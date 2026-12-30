import { SingleToken, CodeSyntax, VariableScope } from '@/types/tokens';
import { FIGMA_PLATFORMS, normalizeVariableScopes, getCodeSyntaxValue } from '@/utils/figma';
import setBooleanValuesOnVariable from './setBooleanValuesOnVariable';
import setColorValuesOnVariable from './setColorValuesOnVariable';
import setNumberValuesOnVariable from './setNumberValuesOnVariable';
import setStringValuesOnVariable from './setStringValuesOnVariable';
import { setEasingValueOnVariable, setTimingValueOnVariable } from './setMotionValuesOnVariable';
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
  // Optional shared Variable-by-id lookup cache to avoid repeated getVariableById calls across themes
  aliasLookupCache?: Map<string, Variable | null>,
) {
  const variableKeyMap: Record<string, string> = {};
  const referenceVariableCandidates: ReferenceVariableType[] = [];
  const renamedVariableKeys: string[] = [];

  // Use the passed-in global progress tracker to avoid double counting
  const promises: Set<Promise<void>> = new Set();

  // Use the passed-in metadata tracker or a local one if not provided
  const codeSyntaxUpdateTracker = metadataUpdateTracker || {};

  // Build indexes once so the hot loop can do O(1) lookups instead of scanning
  // variablesInFigma with `.find()` for every token (mirrors the pattern used in
  // consumer-plugins/create-variables/operateFromCollections.ts).
  const variablesByKey = new Map<string, Variable>();
  // Name index is collection-scoped for regular collections (variable names are only
  // unique within a collection). For extended collections, child variables take
  // priority over inherited parent variables, both indexed here for O(1) lookup.
  const variablesByName = new Map<string, Variable>();
  const variablesById = new Map<string, Variable>();
  const aliasVariableLookup = aliasLookupCache ?? new Map<string, Variable | null>();
  variablesInFigma.forEach((v) => {
    if (!v.remote) variablesByKey.set(v.key, v);
    if (v.variableCollectionId === collection.id) {
      variablesByName.set(v.name, v);
    } else if (isExtendedCollection && !variablesByName.has(v.name)) {
      variablesByName.set(v.name, v);
    }
    variablesById.set(v.id, v);
    aliasVariableLookup.set(v.id, v);
  });

  // Names an alias can resolve to. Targets often live in another collection (e.g.
  // primitives), so extended collections get every live local variable name from the
  // caller, which must exclude zombies to match what the reference pass can link.
  const allVariableNames = new Set<string>(localVariableNames);
  variablesInFigma.forEach((v) => allVariableNames.add(v.name));

  const indexVariable = (v: Variable) => {
    allVariableNames.add(v.name);
    if (!v.remote && !variablesByKey.has(v.key)) variablesByKey.set(v.key, v);
    if (v.variableCollectionId === collection.id) {
      if (!variablesByName.has(v.name)) {
        variablesByName.set(v.name, v);
      }
    } else if (isExtendedCollection && !variablesByName.has(v.name)) {
      variablesByName.set(v.name, v);
    }
    aliasVariableLookup.set(v.id, v);
    if (!variablesById.has(v.id)) {
      variablesById.set(v.id, v);
      variablesInFigma.push(v);
    }
  };

  // Pre-fetch only variables referenced by an actual Figma VariableID that aren't
  // already present in our local indexes. theme.$figmaVariableReferences stores
  // 40-char variable keys (not VariableIDs), so skipping already-indexed keys and
  // non-VariableID strings avoids thousands of bogus getVariableByIdAsync calls.
  const variableIdCache = new Map<string, Variable>();
  const variableIdsToFetch = new Set<string>();

  tokens.forEach((token) => {
    if (
      typeof token.variableId === 'string'
      && token.variableId
      && !variablesByKey.has(token.variableId)
      && !variablesById.has(token.variableId)
      && token.variableId.startsWith('VariableID:')
    ) {
      variableIdsToFetch.add(token.variableId);
    }
  });

  // Fetch all remaining referenced variables in parallel
  if (variableIdsToFetch.size > 0) {
    await Promise.all(
      Array.from(variableIdsToFetch).map(async (variableId) => {
        try {
          const variable = await figma.variables.getVariableByIdAsync(variableId);
          if (variable) {
            // For extended collections, skip collection ID check since inherited variables belong to parent
            const belongsToCollection = isExtendedCollection || variable.variableCollectionId === collection.id;
            if (belongsToCollection) {
              variableIdCache.set(variableId, variable);
              indexVariable(variable);
            }
          }
        } catch (e) {
          // Variable doesn't exist or can't be accessed - skip it
        }
      }),
    );
  }

  try {
    // Process tokens using variableWorker with higher batch size for better performance
    tokens.forEach((token) => {
      promises.add(variableWorker.schedule(async () => {
        try {
          const flatScopes = token.$extensions?.['com.figma.scopes'] as VariableScope[] | undefined;
          let variableType = convertTokenTypeToVariableType(token.type, token.value, flatScopes);
          if (variableType === 'EASING' || variableType === 'TIMING') {
            if (!motionCapabilityDetected(collection)) {
              variableType = variableType === 'EASING' ? 'STRING' : 'FLOAT';
            }
          }
          // If id matches the variableId, or name matches the token path, we can use it to update the variable instead of re-creating.
          // Prioritize finding by variableId (key/id) when present, otherwise fall back to O(1) name matching.
          // This has the nasty side-effect that if font weight changes from string to number, it will not update the variable given we cannot change type.
          // In that case, we should delete the variable and re-create it.
          let variable = typeof token.variableId === 'string' && token.variableId
            ? (variablesByKey.get(token.variableId) ?? variablesById.get(token.variableId) ?? variableIdCache.get(token.variableId))
            : undefined;

          if (!variable) {
            variable = variablesByName.get(token.path);
          }

          if (!variable) {
            // For extended collections, variables should have been found from parent
            if (isExtendedCollection) {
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
            // First, rename all variables that should be renamed (if the user choose to do so)
            variableKeyMap[token.name] = variable.key;

            if (variable.name !== token.path && shouldRename) {
              const previousName = variable.name;
              renamedVariableKeys.push(variable.key);
              variable.name = token.path;
              if (variablesByName.get(previousName) === variable) {
                variablesByName.delete(previousName);
              }
              if (isExtendedCollection || variable.variableCollectionId === collection.id) {
                variablesByName.set(token.path, variable);
              }
              allVariableNames.add(token.path);
            }
            if (variableType !== variable?.resolvedType) {
              // Figma disallows changing an existing variable's resolvedType.
              // For motion types this is a real blocker: a cubicBezier token
              // that previously resolved to STRING (older builds) will stay
              // STRING forever unless we recreate the variable. Recreate for
              // the motion pair only — other types keep the existing "silent
              // no-op" behavior to avoid breaking references cross-type.
              if (variableType === 'TIMING' || variableType === 'EASING') {
                // Snapshot metadata so the fresh variable inherits what the
                // old one had (Figma cannot preserve these across a
                // remove+create, and the token doesn't always carry them).
                const carriedDescription = variable.description;
                const carriedScopes = variable.scopes;
                const carriedHiddenFromPublishing = variable.hiddenFromPublishing;
                const carriedCodeSyntax = { ...(variable.codeSyntax || {}) };
                const staleKey = variable.key;
                const staleId = variable.id;
                const staleName = variable.name;
                const idx = variablesInFigma.indexOf(variable);
                let recreated: Variable | null = null;
                try {
                  variable.remove();
                  if (idx >= 0) variablesInFigma.splice(idx, 1);
                  variablesByKey.delete(staleKey);
                  variablesById.delete(staleId);
                  aliasVariableLookup.delete(staleId);
                  if (variablesByName.get(staleName) === variable) {
                    variablesByName.delete(staleName);
                  }
                  recreated = figma.variables.createVariable(token.path, collection, variableType);
                } catch (e) {
                  console.error('Failed to recreate variable for type change:', e);
                }
                if (recreated) {
                  // Rehydrate metadata before the switch below runs.
                  try {
                    if (carriedDescription) recreated.description = carriedDescription;
                    if (carriedScopes?.length) recreated.scopes = carriedScopes;
                    recreated.hiddenFromPublishing = carriedHiddenFromPublishing;
                    (['WEB', 'ANDROID', 'iOS'] as const).forEach((platform) => {
                      const syntax = carriedCodeSyntax[platform];
                      if (syntax) recreated!.setVariableCodeSyntax(platform, syntax);
                    });
                  } catch (e) {
                    console.error('Failed to restore metadata on recreated variable', e);
                  }
                  indexVariable(recreated);
                  variable = recreated;
                  variableKeyMap[token.name] = variable.key;
                } else {
                  // Recreate failed: the old variable is already gone. Drop
                  // this token's metadata/value writes rather than operating
                  // on a dead handle, and remove the stale key mapping so
                  // downstream reference resolution won't point at a ghost.
                  delete variableKeyMap[token.name];
                  const renamedIdx = renamedVariableKeys.indexOf(staleKey);
                  if (renamedIdx >= 0) renamedVariableKeys.splice(renamedIdx, 1);
                  return;
                }
              }
            }

            const currentDescription = variable.description ?? '';
            const newDescription = token.description ?? '';

            // Track whether metadata (scopes, codeSyntax or description) has changed in Figma compared to token
            let hasMetadataNeedsChange = (newDescription !== '') && (newDescription !== currentDescription);

            if (hasMetadataNeedsChange && !codeSyntaxUpdateTracker[variable.id]) {
              variable.description = newDescription;
            }

            // 0. Detect hiddenFromPublishing changes
            // Only act when the extension key is explicitly set — never default to false, as that would silently overwrite whatever the user had configured in Figma.
            const hiddenFromPublishingExt = token.$extensions?.['com.figma.hiddenFromPublishing'];

            if (!codeSyntaxUpdateTracker[variable.id] && typeof hiddenFromPublishingExt === 'boolean') {
              if (variable.hiddenFromPublishing !== hiddenFromPublishingExt) {
                variable.hiddenFromPublishing = hiddenFromPublishingExt;
                hasMetadataNeedsChange = true;
              }
            }

            // 1. Detect scope changes
            if (!codeSyntaxUpdateTracker[variable.id]) {
              const currentScopes = variable.scopes || [];
              let newScopes: any[] = currentScopes;

              if (flatScopes && Array.isArray(flatScopes)) {
                newScopes = normalizeVariableScopes(flatScopes);
              } else if (token.type === TokenTypes.FONT_WEIGHTS && variable.resolvedType === 'STRING') {
                newScopes = ['FONT_STYLE'];
              }

              if (variable.resolvedType === 'STRING') {
                newScopes = newScopes.map((scope) => (scope === 'FONT_WEIGHT' ? 'FONT_STYLE' : scope));
              }

              const isScopesSame = newScopes.length === currentScopes.length
                && newScopes.every((scope) => currentScopes.includes(scope));

              if (!isScopesSame) {
                hasMetadataNeedsChange = true;
              }
            }

            // 2. Detect code syntax changes
            const flatCodeSyntax = token.$extensions?.['com.figma.codeSyntax'];
            if (flatCodeSyntax && typeof flatCodeSyntax === 'object' && !codeSyntaxUpdateTracker[variable.id]) {
              const newCodeSyntax = flatCodeSyntax;
              const currentCodeSyntax = variable.codeSyntax || {};

              FIGMA_PLATFORMS.forEach(({ key, figma: figmaPlatform }) => {
                const syntax = getCodeSyntaxValue(newCodeSyntax, key);

                // Aggregation: Only skip if strictly undefined. Empty string "" means explicit clearing.
                if (syntax !== undefined) {
                  const valueToSet = (typeof syntax === 'string') ? syntax.trim() : '';
                  const currentVal = currentCodeSyntax[figmaPlatform] || '';
                  if (currentVal !== valueToSet) {
                    hasMetadataNeedsChange = true;
                  }
                }
              });
            }

            const hasMetadataChanged = hasMetadataNeedsChange || !!codeSyntaxUpdateTracker[variable.id];

            const existingVariableValue = variable.valuesByMode[mode];
            const rawValue = typeof token.rawValue === 'string' ? token.rawValue : undefined;

            // Check if the variable already has the correct alias reference before updating
            if (!hasMetadataChanged && checkVariableAliasEquality(existingVariableValue, rawValue, aliasVariableLookup)) {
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
                if (!rawStr.includes('{')) {
                  setTimingValueOnVariable(variable, mode, token.value, hasMetadataChanged);
                }
                break;
              }
              case 'EASING': {
                // CubicBezier accepts [x1,y1,x2,y2] / "0.4,0,0.2,1" / MotionEasing. Skip raw aliases.
                const rawStr = typeof token.value === 'string' ? token.value : '';
                if (!rawStr.includes('{')) {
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

            // Atomic metadata update
            if (variable) {
              const currentVar: Variable = variable;
              // Avoid redundant metadata updates for the same variable in the same run (e.g. across multiple modes)
              if (!codeSyntaxUpdateTracker[currentVar.id]) {
                try {
                  // Only update Figma metadata such as scopes, code syntax, and description if we're updating the value as well
                  if (hasMetadataChanged) {
                    // Update hiddenFromPublishing — only write when explicitly set in token extensions.
                    const hiddenFromPublishingExt = token.$extensions?.['com.figma.hiddenFromPublishing'];
                    if (typeof hiddenFromPublishingExt === 'boolean') {
                      currentVar.hiddenFromPublishing = hiddenFromPublishingExt;
                    }

                    // Update scopes
                    let newScopes: any[] = [];
                    let shouldUpdateScopes = false;

                    if (flatScopes && Array.isArray(flatScopes)) {
                      newScopes = normalizeVariableScopes(flatScopes);
                      shouldUpdateScopes = true;
                    } else if (token.type === TokenTypes.FONT_WEIGHTS && variable.resolvedType === 'STRING') {
                      newScopes = ['FONT_STYLE'];
                      shouldUpdateScopes = true;
                    }

                    if (variable.resolvedType === 'STRING' && shouldUpdateScopes) {
                      newScopes = newScopes.map((scope) => (scope === 'FONT_WEIGHT' ? 'FONT_STYLE' : scope));
                    }

                    if (shouldUpdateScopes) {
                      const currentScopes = currentVar.scopes || [];
                      const isScopesSame = newScopes.length === currentScopes.length
                        && newScopes.every((s) => currentScopes.includes(s));

                      if (!isScopesSame) {
                        currentVar.scopes = newScopes;
                      }
                    }

                    // Update Code Syntax & Purge Orphans (Always run if variable matched)
                    const platformsToCheck = [
                      { key: 'Web', figma: 'WEB' },
                      { key: 'Android', figma: 'ANDROID' },
                      { key: 'iOS', figma: 'iOS' },
                    ] as const;

                    const newCodeSyntax = flatCodeSyntax || {};
                    platformsToCheck.forEach(({ key, figma: figmaPlatform }) => {
                      const hasKey = Object.prototype.hasOwnProperty.call(newCodeSyntax, key);
                      const hasKeyLowercase = Object.prototype.hasOwnProperty.call(newCodeSyntax, key.toLowerCase());
                      const hasKeyUppercase = Object.prototype.hasOwnProperty.call(newCodeSyntax, key.toUpperCase());
                      const keyExists = hasKey || hasKeyLowercase || hasKeyUppercase;

                      let syntaxValue;
                      if (hasKey) {
                        syntaxValue = (newCodeSyntax as CodeSyntax)[key];
                      } else if (hasKeyLowercase) {
                        syntaxValue = (newCodeSyntax as CodeSyntax)[key.toLowerCase()];
                      } else {
                        syntaxValue = (newCodeSyntax as CodeSyntax)[key.toUpperCase()];
                      }

                      const currentSyntaxValue = currentVar.codeSyntax?.[figmaPlatform] || '';
                      const valueToSet = (typeof syntaxValue === 'string') ? syntaxValue.trim() : '';

                      if (keyExists && syntaxValue !== undefined) {
                        if (currentSyntaxValue !== valueToSet) {
                          if (valueToSet === '') {
                            if (currentSyntaxValue) {
                              currentVar.removeVariableCodeSyntax(figmaPlatform);
                            }
                          } else {
                            currentVar.setVariableCodeSyntax(figmaPlatform, valueToSet);
                          }
                        }
                      } else if (keyExists && syntaxValue === undefined) {
                        // Skip platform (Aggregation mode)
                      } else if (currentSyntaxValue) {
                        // Orphan Purge: Platform missing from this token, check if it exists globally
                        const providedPlatforms = providedPlatformsByVariable
                          && Object.prototype.hasOwnProperty.call(providedPlatformsByVariable, token.name)
                          ? providedPlatformsByVariable[token.name]
                          : undefined;
                        if (!providedPlatforms || !providedPlatforms.has(key.toLowerCase())) {
                          currentVar.removeVariableCodeSyntax(figmaPlatform);
                        }
                      }
                    });

                    // Mark as fully updated because we had the extensions data
                    codeSyntaxUpdateTracker[currentVar.id] = true;
                  } else if (providedPlatformsByVariable) {
                    // We don't have extension data for this specific token/mode,
                    // but we can still perform a global orphan purge to remove legacy syntaxes.
                    const platformsToCheck = ['WEB', 'ANDROID', 'iOS'] as const;
                    platformsToCheck.forEach((figmaPlatform) => {
                      const currentSyntaxValue = currentVar.codeSyntax?.[figmaPlatform] || '';
                      if (currentSyntaxValue) {
                        const providedPlatforms = Object.prototype.hasOwnProperty.call(providedPlatformsByVariable, token.name)
                          ? providedPlatformsByVariable[token.name]
                          : undefined;
                        const platformKey = figmaPlatform.toLowerCase() === 'web' ? 'web' : figmaPlatform.toLowerCase();
                        if (!providedPlatforms || !providedPlatforms.has(platformKey)) {
                          currentVar.removeVariableCodeSyntax(figmaPlatform);
                        }
                      }
                    });
                    // DO NOT set the tracker to true, so that a later mode with extension data can still apply it.
                  }
                } catch (e) {
                  console.error('Failed to update metadata:', e);
                }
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
    console.error('Setting values on variable failed', e);
  }

  return {
    renamedVariableKeys,
    variableKeyMap,
    referenceVariableCandidates,
  };
}
