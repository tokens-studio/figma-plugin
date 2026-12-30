/* eslint-disable no-continue */
import { figmaRGBToHex } from '@figma-plugin/helpers';
import { FIGMA_PLATFORMS } from '@/utils/figma';
import { notifyVariableValues, notifyRenamedCollections, notifyException } from './notifiers';
import {
  PullVariablesOptions, ThemeObjectsList, ThemeObject,
} from '@/types';
import { VariableToCreateToken } from '@/types/payloads';
import { TokenTypes } from '@/constants/TokenTypes';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { normalizeVariableName } from '@/utils/normalizeVariableName';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { processExtendedCollectionImport } from './extendedCollections';
import { composedColorToTokenValue, isVariableComposedColor } from './composedColor';
import { fromFigmaEasing, secondsToDurationValue } from './figmaTransforms/motion';

const isVariableAlias = (value: unknown): value is VariableAlias => (
  typeof value === 'object' && value !== null && 'type' in value && (value as VariableAlias).type === 'VARIABLE_ALIAS'
);

type CollectionModeEntry = { name: string; modeId: string; parentModeId?: string };

type CollectionEntry = {
  id: string;
  name: string;
  modes: CollectionModeEntry[];
  modeById: Map<string, CollectionModeEntry>;
  modeByParentId?: Map<string, CollectionModeEntry>;
  isExtension?: boolean;
  parentCollectionId?: string;
  variableOverrides?: { [variableId: string]: { [modeId: string]: any } };
};

const createCollectionEntry = (
  id: string,
  name: string,
  modes: CollectionModeEntry[],
  isExtension = false,
  parentCollectionId?: string,
  variableOverrides?: { [variableId: string]: { [modeId: string]: any } },
): CollectionEntry => {
  const modeById = new Map<string, CollectionModeEntry>();
  const modeByParentId = isExtension ? new Map<string, CollectionModeEntry>() : undefined;
  modes.forEach((mode) => {
    modeById.set(mode.modeId, mode);
    if (modeByParentId && mode.parentModeId) {
      modeByParentId.set(mode.parentModeId, mode);
    }
  });
  return {
    id,
    name,
    modes,
    modeById,
    modeByParentId,
    isExtension,
    parentCollectionId,
    variableOverrides,
  };
};

export default async function pullVariables(options: PullVariablesOptions, themes: ThemeObjectsList, proUser: boolean): Promise<void> {
  // @TODO should be specifically typed according to their type
  const colors: VariableToCreateToken[] = [];
  const booleans: VariableToCreateToken[] = [];
  const strings: VariableToCreateToken[] = [];
  const numbers: VariableToCreateToken[] = [];
  const dimensions: VariableToCreateToken[] = [];
  const durations: VariableToCreateToken[] = [];
  const cubicBeziers: VariableToCreateToken[] = [];

  let baseRem = 16;
  if (options.useRem) {
    const uiSettings = await figma.clientStorage.getAsync('uiSettings');
    const settings = JSON.parse(await uiSettings);
    if (settings?.baseFontSize) {
      const baseFontSizeValue = typeof settings.baseFontSize === 'number'
        ? settings.baseFontSize
        : parseFloat(settings.baseFontSize);

      baseRem = !isNaN(baseFontSizeValue) ? Number(baseFontSizeValue) : 16;
    }
  }

  const localVariables = await getVariablesWithoutZombies();

  // Pre-index local variables by ID (for O(1) alias resolution without per-alias
  // figma.variables.getVariableById calls) and by collectionId (for O(V) theme
  // variableReferences construction instead of filtering per mode).
  const localVariablesById = new Map<string, Variable>();
  const variablesByCollectionId = new Map<string, Variable[]>();
  for (const variable of localVariables) {
    if (variable.id) {
      localVariablesById.set(variable.id, variable);
    }
    const bucket = variablesByCollectionId.get(variable.variableCollectionId);
    if (bucket) {
      bucket.push(variable);
    } else {
      variablesByCollectionId.set(variable.variableCollectionId, [variable]);
    }
  }

  // Alias target's token name, normalized the same way as imported variable names
  // so references resolve. Checks localVariablesById first, falling back to
  // figma.variables.getVariableById (memoized per run for remote aliases).
  const aliasNameCache = new Map<string, string | undefined>();
  const aliasName = (alias: VariableAlias): string | undefined => {
    if (aliasNameCache.has(alias.id)) {
      return aliasNameCache.get(alias.id);
    }
    const localVar = localVariablesById.get(alias.id);
    const rawName = localVar ? localVar.name : figma.variables.getVariableById(alias.id)?.name;
    const normalized = rawName ? normalizeVariableName(rawName) : undefined;
    aliasNameCache.set(alias.id, normalized);
    return normalized;
  };

  const aliasReference = (alias: VariableAlias): string | null => {
    const name = aliasName(alias);
    return name ? `{${name}}` : null;
  };

  // Pre-index selected modes per collection for O(1) membership checks
  const selectedModesByCollectionId = new Map<string, Set<string>>();
  if (options.selectedCollections) {
    Object.entries(options.selectedCollections).forEach(([collectionId, selected]) => {
      selectedModesByCollectionId.set(collectionId, new Set(selected.selectedModes));
    });
  }

  // Fetch all collections upfront to detect extended collections (Enterprise-only)
  const allFigmaCollections = await figma.variables.getLocalVariableCollectionsAsync();
  const hasExtendedCollections = allFigmaCollections.some((c) => (c as any).isExtension);

  // Keyed by collection name for theme processing; by ID in collectionsCache for variable lookup
  const collections = new Map<string, CollectionEntry>();

  // Cache for collection lookups by ID
  const collectionsCache = new Map<string, CollectionEntry>();
  const extendedChildrenByParentId = new Map<string, CollectionEntry[]>();

  // Always pre-populate cache from getLocalVariableCollectionsAsync results —
  // avoids a separate getVariableCollectionByIdAsync call per variable on the standard path
  for (const collectionData of allFigmaCollections) {
    const extendedCollection = collectionData as any;
    const isExtension = Boolean(extendedCollection.isExtension);
    const parentCollectionId = isExtension
      ? extendedCollection.parentVariableCollectionId
      : undefined;
    const collection = createCollectionEntry(
      collectionData.id,
      collectionData.name,
      collectionData.modes.map((mode) => ({
        name: mode.name,
        modeId: mode.modeId,
        parentModeId: (mode as any).parentModeId,
      })),
      isExtension,
      parentCollectionId,
      isExtension ? extendedCollection.variableOverrides : undefined,
    );
    collections.set(collection.name, collection);
    collectionsCache.set(collection.id, collection);
    if (isExtension && parentCollectionId) {
      const children = extendedChildrenByParentId.get(parentCollectionId);
      if (children) {
        children.push(collection);
      } else {
        extendedChildrenByParentId.set(parentCollectionId, [collection]);
      }
    }
  }

  const createFigmaExtensions = (variable: Variable) => {
    const extensions: Record<string, any> = {};

    // Add scopes if they exist and are not default
    if (variable.scopes && variable.scopes.length > 0) {
      extensions['com.figma.scopes'] = variable.scopes;
    }

    if (typeof variable.hiddenFromPublishing === 'boolean') {
      extensions['com.figma.hiddenFromPublishing'] = variable.hiddenFromPublishing;
    }

    // Add code syntax if it exists
    const codeSyntax: Record<string, string> = {};
    try {
      // Check if variable has code syntax for each platform
      FIGMA_PLATFORMS.forEach(({ key, figma: figmaPlatform }) => {
        const syntax = variable.codeSyntax?.[figmaPlatform];
        if (syntax) {
          codeSyntax[key] = syntax;
        }
      });

      if (Object.keys(codeSyntax).length > 0) {
        extensions['com.figma.codeSyntax'] = codeSyntax;
      }
    } catch (e) {
      if (e instanceof Error) {
        notifyException(e.message);
      }
    }

    return Object.keys(extensions).length > 0 ? extensions : undefined;
  };

  // Calls `callback` once per mode of `variable` as seen from `collection`:
  // parent modes are mapped to extended child modes, child overrides are
  // applied, and modes excluded by `options.selectedCollections` are skipped.
  // `parent` is the token set name ("Collection/Mode").
  const forEachModeValue = (
    variable: Variable,
    collection: CollectionEntry,
    callback: (value: VariableValue, parent: string) => void,
  ) => {
    const selectedModes = options.selectedCollections
      ? selectedModesByCollectionId.get(collection.id)
      : undefined;

    Object.entries(variable.valuesByMode).forEach(([parentModeId, value]) => {
      let actualModeId = parentModeId;
      if (collection.isExtension) {
        const childMode = collection.modeByParentId?.get(parentModeId);
        if (!childMode) {
          return;
        }
        actualModeId = childMode.modeId;
      }

      if (selectedModes && !selectedModes.has(actualModeId)) {
        return;
      }

      let actualValue = value;
      if (collection.isExtension && collection.variableOverrides) {
        const override = collection.variableOverrides[variable.id]?.[actualModeId];
        if (override !== undefined) {
          actualValue = override;
        }
      }

      const modeName = collection.modeById.get(actualModeId)?.name;
      callback(actualValue, `${collection.name}/${modeName}`);
    });
  };

  // Collections that at least one variable contributes to (directly, or via
  // inheritance for extended child collections). Used to skip empty collections
  // in the theme pass.
  const collectionIdsWithVariables = new Set<string>();

  for (const variable of localVariables) {
    let collection = collectionsCache.get(variable.variableCollectionId);

    if (!collection) {
      if (!hasExtendedCollections) {
        // Standard path: lazy lookup per variable (original behaviour, keeps tests working)
        const collectionData = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
        if (collectionData) {
          collection = createCollectionEntry(
            collectionData.id,
            collectionData.name,
            collectionData.modes.map((mode) => ({ name: mode.name, modeId: mode.modeId })),
          );
          collectionsCache.set(collectionData.id, collection);
          collections.set(collectionData.name, collection);
        }
      }
    }

    // Filter collections and modes based on selectedCollections option
    if (options.selectedCollections && collection) {
      const selectedCollection = options.selectedCollections[collection.id];
      if (!selectedCollection) {
        // eslint-disable-next-line no-continue
        continue; // Skip this collection if it's not selected
      }
    }

    // For extended collections: also process child collections that inherit from this collection
    const collectionsToProcess: CollectionEntry[] = collection ? [collection] : [];

    if (hasExtendedCollections && collection) {
      const extendedChildren = extendedChildrenByParentId.get(collection.id);
      if (extendedChildren) {
        for (const extCollection of extendedChildren) {
          if (options.selectedCollections && !options.selectedCollections[extCollection.id]) {
            continue;
          }
          collectionsToProcess.push(extCollection);
        }
      }
    }

    // Mark every collection this variable contributes to as non-empty — the
    // theme pass skips collections that never appear here (empty scratch
    // collections would otherwise produce phantom themes).
    collectionsToProcess.forEach((c) => collectionIdsWithVariables.add(c.id));

    const variableName = normalizeVariableName(variable.name);
    // Compute Figma extensions lazily once per variable instead of once per mode
    let figmaExtensions: Record<string, any> | undefined;
    let hasComputedExtensions = false;

    const pushToken = (target: VariableToCreateToken[], type: TokenTypes, value: VariableToCreateToken['value'], parent: string) => {
      if (!hasComputedExtensions) {
        figmaExtensions = createFigmaExtensions(variable);
        hasComputedExtensions = true;
      }
      target.push({
        name: variableName,
        value,
        type,
        parent,
        ...(variable.description ? { description: variable.description } : {}),
        ...(figmaExtensions ? { $extensions: figmaExtensions } : {}),
      });
    };

    // Process the variable for each collection (parent + extended collections)
    for (const collectionToProcess of collectionsToProcess) {
      try {
        switch (variable.resolvedType) {
          case 'COLOR':
            forEachModeValue(variable, collectionToProcess, (value, parent) => {
              let tokenValue;
              if (isVariableAlias(value)) {
                tokenValue = aliasReference(value);
              } else if (isVariableComposedColor(value)) {
                tokenValue = composedColorToTokenValue(value, aliasName, figmaRGBToHex);
              } else {
                tokenValue = figmaRGBToHex(value as RGBA);
              }

              if (tokenValue) {
                pushToken(colors, TokenTypes.COLOR, tokenValue, parent);
              }
            });
            break;

          case 'BOOLEAN':
            forEachModeValue(variable, collectionToProcess, (value, parent) => {
              const tokenValue = isVariableAlias(value) ? aliasReference(value) : JSON.stringify(value);
              if (tokenValue) {
                pushToken(booleans, TokenTypes.BOOLEAN, tokenValue, parent);
              }
            });
            break;

          case 'STRING': {
            // A variable scoped to font style alone is a named font weight, e.g. "Bold"
            const isFontWeight = variable.scopes?.length === 1 && variable.scopes[0] === 'FONT_STYLE';
            forEachModeValue(variable, collectionToProcess, (value, parent) => {
              const tokenValue = isVariableAlias(value) ? aliasReference(value) : String(value);
              if (tokenValue !== null) {
                pushToken(strings, isFontWeight ? TokenTypes.FONT_WEIGHTS : TokenTypes.TEXT, tokenValue, parent);
              }
            });
            break;
          }

          case 'FLOAT': {
            // A variable scoped to font weight alone is a font weight, not a dimension, so it gets no px or rem
            const isFontWeight = variable.scopes?.length === 1 && variable.scopes[0] === 'FONT_WEIGHT';
            forEachModeValue(variable, collectionToProcess, (value, parent) => {
              let tokenValue: string | number | null = value as number;
              if (isVariableAlias(value)) {
                tokenValue = aliasReference(value);
              } else if (typeof value === 'number') {
                if (isFontWeight) {
                  tokenValue = String(Number(value.toFixed(3)));
                } else if (options.useRem) {
                  tokenValue = `${Number((value / parseFloat(String(baseRem))).toFixed(3))}rem`;
                } else if (options.useDimensions) {
                  tokenValue = `${Number(value.toFixed(3))}px`;
                } else {
                  tokenValue = Number(value.toFixed(3));
                }
              }

              if (tokenValue === null) return;
              if (isFontWeight) {
                pushToken(numbers, TokenTypes.FONT_WEIGHTS, tokenValue as string, parent);
              } else if (options.useDimensions || options.useRem) {
                pushToken(dimensions, TokenTypes.DIMENSION, tokenValue as string, parent);
              } else {
                pushToken(numbers, TokenTypes.NUMBER, tokenValue as string, parent);
              }
            });
            break;
          }

          case 'TIMING':
          case 'EASING': {
            const isTiming = variable.resolvedType === 'TIMING';
            forEachModeValue(variable, collectionToProcess, (value, parent) => {
              let tokenValue: string | null;
              if (isVariableAlias(value)) {
                tokenValue = aliasReference(value);
              } else if (isTiming) {
                tokenValue = typeof value === 'number' ? secondsToDurationValue(value) : null;
              } else {
                tokenValue = fromFigmaEasing(value);
              }

              if (!tokenValue) {
                console.warn(`Skipping ${variable.resolvedType} variable ${variable.name}: unsupported value`, value);
                return;
              }

              if (isTiming) {
                pushToken(durations, TokenTypes.DURATION, tokenValue, parent);
              } else {
                pushToken(cubicBeziers, TokenTypes.CUBIC_BEZIER, tokenValue, parent);
              }
            });
            break;
          }
          default:
            break;
        }
      } catch (error) {
        console.error('Error while processing variable:', variableName, error);
      }
    } // End of collectionsToProcess loop
  } // End of localVariables loop

  const stylesObject = {
    colors,
    booleans,
    strings,
    numbers,
    dimensions,
    durations,
    cubicBeziers,
  };

  type ResultObject = Record<string, VariableToCreateToken[]>;

  const renamedCollections = new Map<string, string>();

  // Track which themes have been processed to avoid duplicate renames
  const processedThemes = new Set<string>();

  const themesToCreate: ThemeObjectsList = [];
  // Process themes if pro user
  if (proUser) {
    const themeInfo = await AsyncMessageChannel.PluginInstance.message({
      type: AsyncMessageTypes.GET_THEME_INFO,
    });

    // Extract token sets and pre-index existing themes by collectionId:modeId
    const existingTokenSets = new Set<string>();
    const activeTokenSets = new Set<string>();
    const existingThemeByCollectionMode = new Map<string, ThemeObject>();
    const renamedCollectionTargets = new Set<string>();

    themeInfo.themes?.forEach((theme) => {
      if (theme.$figmaCollectionId && theme.$figmaModeId) {
        const key = `${theme.$figmaCollectionId}:${theme.$figmaModeId}`;
        if (!existingThemeByCollectionMode.has(key)) {
          existingThemeByCollectionMode.set(key, theme);
        }
      }
      Object.entries(theme.selectedTokenSets || {}).forEach(([tokenSet, status]) => {
        existingTokenSets.add(tokenSet);
        if (status === TokenSetStatus.ENABLED) {
          activeTokenSets.add(tokenSet);
        }
      });
    });

    // Iterate the id-keyed cache, not the name-keyed map: two collections can
    // legally share a name in Figma, and the name-keyed map would silently drop
    // one of them (and its themes).
    const allCollectionEntries = Array.from(collectionsCache.values());
    // The sets of every collection and mode in Figma, imported or not. A theme also selects the sets of other modes
    // (as a source, say), so only a set that matches no mode anymore can be the old name of a renamed one.
    const liveTokenSets = new Set(allCollectionEntries.flatMap((c) => c.modes.map((mode) => `${c.name}/${mode.name}`)));
    // For extended collections: process regular collections first, then extended ones
    const regularCollections = hasExtendedCollections
      ? allCollectionEntries.filter((c) => !c.isExtension)
      : allCollectionEntries;
    const extendedCollections = hasExtendedCollections
      ? allCollectionEntries.filter((c) => c.isExtension)
      : [];

    // Helper function to process a collection and create themes
    const processCollection = async (collection: CollectionEntry) => {
      if (options.selectedCollections) {
        const selectedCollection = options.selectedCollections[collection.id];
        if (!selectedCollection) {
          return;
        }
      }

      // Skip collections without any variables — the collections map is
      // pre-populated with ALL local collections, so an empty scratch
      // collection would otherwise produce a phantom theme per mode.
      if (!collectionIdsWithVariables.has(collection.id)) {
        return;
      }

      // Extended collections inherit their variables from the parent collection
      // (variables carry the parent's variableCollectionId). Source references
      // from the parent so extended themes get populated $figmaVariableReferences —
      // otherwise single-token edits via updateVariablesFromPlugin never match them.
      // Build once per collection (O(V)) instead of per mode with object spread (O(M * V^2)).
      const variableSourceCollectionId = collection.isExtension && collection.parentCollectionId
        ? collection.parentCollectionId
        : collection.id;
      const collectionVariables = variablesByCollectionId.get(variableSourceCollectionId) || [];
      const collectionVariableReferences: Record<string, string> = {};
      for (const variable of collectionVariables) {
        collectionVariableReferences[normalizeVariableName(variable.name)] = variable.key;
      }

      const selectedModes = options.selectedCollections
        ? selectedModesByCollectionId.get(collection.id)
        : undefined;

      await Promise.all(collection.modes.map(async (mode) => {
        if (selectedModes && !selectedModes.has(mode.modeId)) {
          return;
        }

        const tokenSetName = `${collection.name}/${mode.name}`;
        const themeId = `${collection.name.toLowerCase()}-${mode.name.toLowerCase()}`;
        const collectionModeKey = `${collection.id}:${mode.modeId}`;

        processedThemes.add(collectionModeKey);

        const matchingTheme = existingThemeByCollectionMode.get(collectionModeKey);

        if (matchingTheme) {
          Object.keys(matchingTheme.selectedTokenSets || {}).forEach((existingTokenSet) => {
            if (existingTokenSet !== tokenSetName
              && existingTokenSet.includes('/')
              && !liveTokenSets.has(existingTokenSet)
              && !renamedCollections.has(existingTokenSet)
              && !renamedCollectionTargets.has(tokenSetName)) {
              renamedCollections.set(existingTokenSet, tokenSetName);
              renamedCollectionTargets.add(tokenSetName);
            }
          });
        }

        const themeObj: ThemeObject = {
          id: themeId,
          name: mode.name,
          group: collection.name,
          selectedTokenSets: {
            [tokenSetName]: TokenSetStatus.ENABLED,
          },
          $figmaStyleReferences: {},
          $figmaVariableReferences: { ...collectionVariableReferences },
          $figmaModeId: mode.modeId,
          $figmaCollectionId: collection.id,
        };

        if (hasExtendedCollections) {
          processExtendedCollectionImport(themeObj, collection, mode, themesToCreate);
        }

        themesToCreate.push(themeObj);
      }));
    };

    // Pass 1: regular collections
    await Promise.all(regularCollections.map(processCollection));

    // Pass 2: extended collections (parent themes now exist)
    if (hasExtendedCollections) {
      await Promise.all(extendedCollections.map(processCollection));
    }

    const currentTokenSets = new Set(themesToCreate.map((theme) => `${theme.group}/${theme.name}`));
    for (const existingSet of existingTokenSets) {
      if (renamedCollections.has(existingSet)) {
        continue;
      }

      if (existingSet.includes('/') && !currentTokenSets.has(existingSet) && !liveTokenSets.has(existingSet)) {
        const matchingTheme = themeInfo.themes?.find((t) => {
          if (!t.$figmaCollectionId || !t.$figmaModeId) {
            return false;
          }

          const hasMatchingCurrentTheme = themesToCreate.some((currentTheme) => currentTheme.$figmaCollectionId === t.$figmaCollectionId
            && currentTheme.$figmaModeId === t.$figmaModeId);

          return hasMatchingCurrentTheme && Object.keys(t.selectedTokenSets || {}).includes(existingSet);
        });

        if (matchingTheme) {
          const currentTheme = themesToCreate.find((t) => t.$figmaCollectionId === matchingTheme.$figmaCollectionId
            && t.$figmaModeId === matchingTheme.$figmaModeId);

          if (currentTheme) {
            const newSet = `${currentTheme.group}/${currentTheme.name}`;
            if (currentTokenSets.has(newSet)) {
              renamedCollections.set(existingSet, newSet);
              continue;
            }
          }
        }
      }
    }
  }

  try {
    const processedTokens = Object.entries(stylesObject).reduce<ResultObject>((acc, [key, value]) => {
      if (value.length > 0) {
        acc[key] = value;
      }
      return acc;
    }, {});
    // Renames go first, so the import can compare a renamed collection's variables with the set's old tokens.
    if (renamedCollections.size > 0) {
      notifyRenamedCollections(Array.from(renamedCollections.entries()));
    }

    notifyVariableValues(
      processedTokens,
      themesToCreate,
    );
  } catch (error) {
    console.error('Error processing results:', error);
    notifyVariableValues({});
  }
}
