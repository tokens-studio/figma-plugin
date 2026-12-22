/* eslint-disable import/prefer-default-export */
import { compressToUTF16 } from 'lz-string';
import omit from 'just-omit';
import { createModel } from '@rematch/core';
import extend from 'just-extend';
import { v4 as uuidv4 } from 'uuid';
import * as tokenStateReducers from './reducers/tokenState';
import * as tokenStateEffects from './effects/tokenState';
import { pushThemesToStudio } from './effects/tokenState/pushThemesToStudio';
import parseTokenValues from '@/utils/parseTokenValues';
import { notifyToUI } from '@/plugin/notifiers';
import parseJson from '@/utils/parseJson';
import { TokenData } from '@/types/SecondScreen';
import updateTokensOnSources from '../updateSources';
import {
  AnyTokenList, ImportToken, SingleToken, TokenStore, TokenToRename,
} from '@/types/tokens';
import { updateCheckForChangesAtomic } from './effects/updateCheckForChangesAtomic';
import {
  DeleteTokenPayload,
  SetTokenDataPayload,
  SetTokensFromStylesPayload,
  UpdateDocumentPayload,
  UpdateTokenPayload,
  RenameTokenGroupPayload,
  DuplicateTokenGroupPayload,
  DuplicateTokenPayload,
  DeleteTokenGroupPayload,
  StyleToCreateToken,
  VariableToCreateToken,
  SetTokensFromVariablesPayload,
} from '@/types/payloads';
import { updateTokenPayloadToSingleToken } from '@/utils/updateTokenPayloadToSingleToken';
import { RootModel } from '@/types/RootModel';
import { ThemeObject, ThemeObjectsList, UsedTokenSetsMap } from '@/types';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { isEqual } from '@/utils/isEqual';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { updateTokenSetsInState } from '@/utils/tokenset/updateTokenSetsInState';
import { TokenTypes } from '@/constants/TokenTypes';
import tokenTypes from '@/config/tokenType.defs.json';
import { CompareStateType, findDifferentState } from '@/utils/findDifferentState';
import { RenameTokensAcrossSetsPayload } from '@/types/payloads/RenameTokensAcrossSets';
import { wrapTransaction } from '@/profiling/transaction';
import addIdPropertyToTokens from '@/utils/addIdPropertyToTokens';
import { TokenFormat, TokenFormatOptions, setFormat } from '@/plugin/TokenFormatStoreClass';
import { track } from '@/utils/analytics';
import { pushToTokensStudioOAuth } from '../providers/tokens-studio';
import type { StudioSimpleView } from '@/types/StudioSimpleView';
import { getStudioSimpleView } from '@/selectors/studioSimpleViewSelector';
import {
  findModeById, findModeBySetName, isDefaultModeSet, simpleViewRuleMessage,
} from '@/utils/tokensStudio/simpleView';
import { reloadStudioProject } from '../providers/tokens-studio/tokensStudioOAuth';
import { renameSimpleMode } from '../providers/tokens-studio/simpleViewActions';
import {
  StorageType, StorageTypeCredential, StorageTypeCredentials, TokensStudioOAuthStorageType,
} from '@/types/StorageType';
import { updateAliasesInState } from '../utils/updateAliasesInState';
import { CreateSingleTokenData, EditSingleTokenData } from '../useManageTokens';
import { checkStorageSize } from '@/utils/checkStorageSize';
import { compareLastSyncedState } from '@/utils/compareLastSyncedState';
import { RemoteTokenStorageMetadata } from '@/storage/RemoteTokenStorage';

/** Context required to call the Studio gRPC-backed resolver endpoint */
export interface ServerResolverContext {
  projectId: string;
  changeSetId: string;
  apiBaseUrl: string;
}

export interface TokenState {
  tokens: Record<string, AnyTokenList>;
  stringTokens: string;
  themes: ThemeObjectsList;
  lastSyncedState: string; // @README for reference, at this time this is a JSON stringified representation of the tokens and themes ([tokens, themes])
  importedTokens: {
    newTokens: ImportToken[];
    updatedTokens: ImportToken[];
  };
  activeTheme: Record<string, string>;
  activeTokenSet: string;
  usedTokenSet: UsedTokenSetsMap;
  editProhibited: boolean;
  hasUnsavedChanges: boolean;
  collapsedTokenSets: string[];
  collapsedTokenTypeObj: Record<TokenTypes, boolean>;
  checkForChanges: boolean;
  collapsedTokens: string[];
  changedState: CompareStateType;
  remoteData: CompareStateType;
  tokenFormat: TokenFormatOptions;
  tokenSetMetadata: Record<string, { isDynamic?: boolean; id?: string }>;
  importedThemes: {
    newThemes: ThemeObjectsList;
    updatedThemes: ThemeObjectsList;
  };
  compressedTokens: string;
  compressedThemes: string;
  tokensSize: number;
  themesSize: number;
  renamedCollections: [string, string][] | null;
  /** Set when connected via Tokens Studio OAuth — used to call the gRPC resolver */
  serverResolverContext: ServerResolverContext | null;
  /**
   * Flat map of tokenName → resolved value string, as returned by the Studio gRPC server.
   * Only contains theme-affected tokens (delta), not the full token set.
   * These values are merged on top of local resolution in updateSources.
   * null = server hasn't responded yet or is unavailable → use local resolver only.
   */
  serverResolvedTokens: Record<string, string> | null;
  /**
   * Whether the connected Tokens Studio project is in Simple view, with its collections and modes, as the
   * last pull read it. Read it through `studioSimpleViewSelector`, which also checks the provider and project.
   */
  studioSimpleView: StudioSimpleView | null;
  /** True while a Simple view write and the pull after it run: its actions wait, so they act on fresh data. */
  studioSimpleWritePending: boolean;
}

// Figma has no font weight variable type, so a numeric font weight comes back from the import as a number
// or px dimension, or as a fontWeights token when the variable is scoped to font weight alone.
// Keep existing font weight tokens as unitless fontWeights instead of e.g. "400px" dimensions.
function keepFontWeightType(existingToken: SingleToken, token: VariableToCreateToken): VariableToCreateToken {
  if (existingToken.type !== TokenTypes.FONT_WEIGHTS) return token;
  if (token.type !== TokenTypes.NUMBER && token.type !== TokenTypes.DIMENSION && token.type !== TokenTypes.FONT_WEIGHTS) return token;
  const value = String(token.value);
  if (value.startsWith('{')) return { ...token, type: TokenTypes.FONT_WEIGHTS };
  const fontWeight = value.match(/^(-?\d*\.?\d+)(px)?$/)?.[1];
  if (fontWeight === undefined) return token;
  return { ...token, type: TokenTypes.FONT_WEIGHTS, value: typeof existingToken.value === 'number' ? Number(fontWeight) : fontWeight };
}

// Figma reports these defaults for every variable. Only import them when the token already has the key,
// so a token that had specific scopes or was hidden still gets the change saved.
const FIGMA_EXTENSION_DEFAULTS: Record<string, unknown> = {
  'com.figma.scopes': ['ALL_SCOPES'],
  'com.figma.hiddenFromPublishing': false,
};

function withoutDefaultFigmaExtensions(token: VariableToCreateToken, existingToken?: SingleToken): VariableToCreateToken {
  if (!token.$extensions) return token;
  const $extensions: Record<string, unknown> = { ...token.$extensions };
  Object.entries(FIGMA_EXTENSION_DEFAULTS).forEach(([key, defaultValue]) => {
    if (isEqual($extensions[key], defaultValue) && !(key in (existingToken?.$extensions ?? {}))) {
      delete $extensions[key];
    }
  });
  if (Object.keys($extensions).length === 0) return omit(token, '$extensions');
  return { ...token, $extensions };
}

// Figma only knows the com.figma.* keys, so keep the token's other metadata, such as its Studio id. A color
// modifier is left out: the value from Figma already is the final color.
function withExistingExtensions(token: VariableToCreateToken, existingToken: SingleToken): VariableToCreateToken {
  const existing = Object.entries(existingToken.$extensions ?? {}).filter(([key]) => !key.startsWith('com.figma.'));
  if (existing.length === 0) return { ...token };
  const $extensions: NonNullable<SingleToken['$extensions']> = Object.fromEntries(existing);
  const studioTokens = omit($extensions['studio.tokens'] ?? {}, 'modify');
  if (Object.keys(studioTokens).length > 0) {
    $extensions['studio.tokens'] = studioTokens;
  } else {
    delete $extensions['studio.tokens'];
  }
  return { ...token, $extensions: { ...$extensions, ...token.$extensions } };
}

// The import only brings in the com.figma.* keys, so those are the only ones that can have changed in Figma.
// Sorted, because isEqual also compares the order of keys and array items.
function sortedFigmaExtensions($extensions: SingleToken['$extensions']): [string, unknown][] {
  const sortDeep = (value: unknown): unknown => {
    if (Array.isArray(value)) return [...value].sort();
    if (value && typeof value === 'object') {
      return Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, nested]) => [key, sortDeep(nested)]);
    }
    return value;
  };
  return Object.entries($extensions ?? {})
    .filter(([key]) => key.startsWith('com.figma.'))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => [key, sortDeep(value)]);
}

// The theme an imported variable mode updates: the one linked to the same collection and mode, or else the one with
// its id or its name and group.
function findImportedTheme(themes: ThemeObjectsList, theme: ThemeObject): ThemeObject | undefined {
  return themes.find((t) => {
    if (t.$figmaCollectionId && theme.$figmaCollectionId) {
      return t.$figmaCollectionId === theme.$figmaCollectionId && t.$figmaModeId === theme.$figmaModeId;
    }
    return t.id === theme.id || (t.name === theme.name && t.group === theme.group);
  });
}

function keepsStudioSimpleView(view: StudioSimpleView | null, api: StorageTypeCredentials | undefined) {
  if (!view) return true;
  return api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH && api.id === view.projectId;
}

export const tokenState = createModel<RootModel>()({
  state: {
    tokens: {
      global: [],
    },
    stringTokens: '',
    themes: [],
    lastSyncedState: JSON.stringify([{ global: [] }, []], null, 2),
    importedTokens: {
      newTokens: [],
      updatedTokens: [],
    },
    activeTheme: {},
    activeTokenSet: 'global',
    usedTokenSet: {
      global: TokenSetStatus.ENABLED,
    },
    editProhibited: false,
    hasUnsavedChanges: false,
    collapsedTokenSets: [],
    collapsedTokenTypeObj: Object.keys(tokenTypes).reduce<Partial<Record<TokenTypes, boolean>>>((acc, tokenType) => {
      acc[tokenType as TokenTypes] = false;
      return acc;
    }, {}),
    checkForChanges: false,
    collapsedTokens: [],
    changedState: {},
    remoteData: {
      tokens: {},
      themes: [],
      metadata: null,
    },
    tokenFormat: TokenFormatOptions.DTCG,
    tokenSetMetadata: {},
    importedThemes: {
      newThemes: [],
      updatedThemes: [],
    },
    compressedTokens: '',
    compressedThemes: '',
    tokensSize: 0,
    themesSize: 0,
    renamedCollections: null,
    serverResolverContext: null,
    serverResolvedTokens: null,
    studioSimpleView: null,
    studioSimpleWritePending: false,
  } as unknown as TokenState,
  reducers: {
    setTokensSize: (state, size: number) => ({
      ...state,
      tokensSize: size,
    }),
    setThemesSize: (state, size: number) => ({
      ...state,
      themesSize: size,
    }),
    setStringTokens: (state, payload: string) => ({
      ...state,
      stringTokens: payload,
    }),
    setEditProhibited(state, payload: boolean) {
      return {
        ...state,
        editProhibited: payload,
      };
    },
    toggleTreatAsSource: (state, tokenSet: string) => ({
      ...state,
      usedTokenSet: {
        ...state.usedTokenSet,
        [tokenSet]:
          state.usedTokenSet[tokenSet] === TokenSetStatus.SOURCE ? TokenSetStatus.DISABLED : TokenSetStatus.SOURCE,
      },
    }),
    setActiveTokenSet: (state, data: string) => ({
      ...state,
      activeTokenSet: data,
    }),
    setUsedTokenSet: (state, data: UsedTokenSetsMap) => ({
      ...state,
      usedTokenSet: data,
    }),
    setThemes: (state, data: ThemeObjectsList) => {
      const { newThemes = [], updatedThemes = [] } = state.importedThemes || { newThemes: [], updatedThemes: [] };

      return {
        ...state,
        themes: [
          ...(newThemes.length === 0 && updatedThemes.length === 0 ? data : []),
          ...state.themes.map((existingTheme) => {
            const updateTheme = updatedThemes.find((importedTheme) => {
              if (importedTheme.$figmaCollectionId && existingTheme.$figmaCollectionId) {
                return importedTheme.$figmaCollectionId === existingTheme.$figmaCollectionId && importedTheme.$figmaModeId === existingTheme.$figmaModeId;
              }
              return importedTheme.id === existingTheme.id || (importedTheme.name === existingTheme.name && importedTheme.group === existingTheme.group);
            });
            return updateTheme ? { ...existingTheme, ...updateTheme } : existingTheme;
          }),
          ...newThemes,
        ],
      };
    },
    setNewTokenData: (state, data: TokenData['synced_data']) => ({
      ...state,
      usedTokenSet: data.usedTokenSets || state.usedTokenSet,
      themes: data.themes || state.themes,
      activeTheme: data.activeTheme || state.activeTheme,
      tokens: addIdPropertyToTokens(data.sets ?? {}) || addIdPropertyToTokens(state.tokens),
    }),
    addTokenSet: (state, name: string): TokenState => {
      if (name in state.tokens) {
        notifyToUI('Token set already exists', { error: true });
        return state;
      }

      return updateTokenSetsInState(state, null, [name]);
    },
    duplicateTokenSet: (state, newName: string, oldName: string): TokenState => {
      if (!(oldName in state.tokens)) {
        notifyToUI('Token set does not exist', { error: true });
        return state;
      }
      const indexOf = Object.keys(state.tokens).indexOf(oldName);
      return updateTokenSetsInState(state, null, [
        newName,
        state.tokens[oldName].map((token) => extend(true, {}, token) as typeof token),
        indexOf + 1,
      ]);
    },
    deleteTokenSet: (state, name: string) => updateTokenSetsInState(state, (setName, tokenSet) => (setName === name ? null : [setName, tokenSet])),
    setLastSyncedState: (state, data: string) => ({
      ...state,
      lastSyncedState: data,
    }),
    setTokenSetOrder: (state, data: string[]) => {
      // The tree sends the order debounced, so it can be older than the sets: a set that is gone stays gone, and one
      // added since keeps its tokens.
      const newTokens: TokenStore['values'] = {};
      [...data, ...Object.keys(state.tokens)].forEach((set) => {
        if (set in state.tokens && !(set in newTokens)) newTokens[set] = state.tokens[set];
      });
      return {
        ...state,
        tokens: newTokens,
      };
    },
    setTokenSetMetadata: (state, data: TokenState['tokenSetMetadata']) => ({
      ...state,
      tokenSetMetadata: data,
    }),
    replaceThemes: (state, themes: ThemeObjectsList) => ({
      ...state,
      themes,
    }),
    setRenamedCollections: (state, renamedCollections: [string, string][] | null) => ({
      ...state,
      renamedCollections,
    }),
    // Takes tokens out of the import dialog: their sets can't be written to.
    removeImportedTokensOfSets: (state, sets: string[]): TokenState => ({
      ...state,
      importedTokens: {
        newTokens: state.importedTokens.newTokens.filter((token) => !token.parent || !sets.includes(token.parent)),
        updatedTokens: state.importedTokens.updatedTokens.filter((token) => !token.parent || !sets.includes(token.parent)),
      },
    }),
    resetImportedTokens: (state) => {
      // Strip the ephemeral fromVariableImport flag from all sets so a future style import
      // targeting the same set names is not silently skipped.
      const cleanedMetadata = Object.fromEntries(
        Object.entries(state.tokenSetMetadata || {}).map(([key, meta]) => {
          const { fromVariableImport, ...rest } = meta as any;
          return [key, rest];
        }),
      );
      return {
        ...state,
        importedTokens: {
          newTokens: [],
          updatedTokens: [],
        },
        // Renames belong to the import being closed
        renamedCollections: null,
        tokenSetMetadata: cleanedMetadata,
      };
    },
    setJSONData(state, payload) {
      const parsedTokens = parseJson(payload);
      parseTokenValues(parsedTokens, true);
      const values = parseTokenValues({ [state.activeTokenSet]: parsedTokens }, true);
      return {
        ...state,
        tokens: {
          ...state.tokens,
          ...addIdPropertyToTokens(values),
        },
      };
    },
    setHasUnsavedChanges(state, payload: boolean) {
      return {
        ...state,
        hasUnsavedChanges: payload,
      };
    },
    setTokens: (state, newTokens: Record<string, AnyTokenList>) => ({
      ...state,
      tokens: addIdPropertyToTokens(newTokens),
    }),
    createToken: (state, data: UpdateTokenPayload) => {
      let newTokens: TokenStore['values'] = {};

      const existingToken = state.tokens[data.parent].find((n) => n.name === data.name);
      if (!existingToken) {
        newTokens = {
          [data.parent]: [...state.tokens[data.parent], updateTokenPayloadToSingleToken(data, uuidv4())],
        };
      }

      return {
        ...state,
        tokens: {
          ...state.tokens,
          ...newTokens,
        },
      };
    },
    createMultipleTokens: (state, data: CreateSingleTokenData[]) => {
      // This is a deep clone of the tokens so that we force an update in the UI even if just the value changes
      const newTokens: TokenStore['values'] = JSON.parse(JSON.stringify(state.tokens));
      data.forEach((token) => {
        if (!newTokens[token.parent]) {
          newTokens[token.parent] = [];
        }
        const existingTokenIndex = newTokens[token.parent].findIndex((n) => n.name === token.name);
        if (existingTokenIndex === -1) {
          newTokens[token.parent].push(updateTokenPayloadToSingleToken(token as UpdateTokenPayload));
        }
      });

      return {
        ...state,
        tokens: newTokens,
      };
    },
    editMultipleTokens: (state, data: EditSingleTokenData[]) => {
      // This is a deep clone of the tokens so that we force an update in the UI even if just the value changes
      const newTokens: TokenStore['values'] = JSON.parse(JSON.stringify(state.tokens));
      data.forEach((token) => {
        // A set can be gone after renamed collections are applied
        const existingTokenIndex = newTokens[token.parent]?.findIndex((n) => n.name === token.name) ?? -1;
        if (existingTokenIndex > -1) {
          newTokens[token.parent] = [
            ...newTokens[token.parent].slice(0, existingTokenIndex),
            updateTokenPayloadToSingleToken(token as UpdateTokenPayload),
            ...newTokens[token.parent].slice(existingTokenIndex + 1),
          ];
        }
      });

      return {
        ...state,
        tokens: newTokens,
      };
    },
    duplicateToken: (state, data: DuplicateTokenPayload) => {
      const newTokens: TokenStore['values'] = {};
      const tokenSets = data.tokenSets || [data.parent]; // Fallback to parent if tokenSets is not provided

      Object.keys(state.tokens).forEach((tokenSet) => {
        if (tokenSets.includes(tokenSet)) {
          const existingTokenIndex = state.tokens[tokenSet].findIndex((n) => n.name === data?.newName);
          if (existingTokenIndex < 0) {
            if (tokenSet === data.parent) {
              // For the source set, insert the token after the original
              const originalTokenIndex = state.tokens[tokenSet].findIndex((n) => n.name === data?.oldName);
              if (originalTokenIndex > -1) {
                const existingTokens = [...state.tokens[tokenSet]];
                existingTokens.splice(originalTokenIndex + 1, 0, {
                  ...omit(state.tokens[tokenSet][originalTokenIndex], 'description', '$extensions', '$deprecated'),
                  ...updateTokenPayloadToSingleToken(
                    {
                      parent: data.parent,
                      name: data.newName,
                      type: data.type,
                      value: data.value,
                      description: data.description,
                      oldName: data.oldName,
                      $deprecated: data.$deprecated,
                      $extensions: data.$extensions,
                    } as UpdateTokenPayload,
                    uuidv4(),
                  ),
                } as SingleToken);
                newTokens[tokenSet] = existingTokens;
              }
            } else {
              // For other sets, just append the token
              const newToken = updateTokenPayloadToSingleToken(
                {
                  name: data.newName,
                  type: data.type,
                  value: data.value,
                  description: data.description,
                  $deprecated: data.$deprecated,
                  $extensions: data.$extensions,
                } as UpdateTokenPayload,
                uuidv4(),
              );
              newTokens[tokenSet] = [...state.tokens[tokenSet], newToken as SingleToken];
            }
          }
        }
      });

      return {
        ...state,
        tokens: {
          ...state.tokens,
          ...newTokens,
        },
      };
    },

    // Imports received styles as tokens, if needed
    setTokensFromStyles: (state, receivedStyles: SetTokensFromStylesPayload): TokenState => {
      const newTokens: StyleToCreateToken[] = [];
      const existingTokens: StyleToCreateToken[] = [];
      const updatedTokens: StyleToCreateToken[] = [];

      // Create a map of token names to tokens once, outside the loop
      const tokenMap = new Map();
      Object.values(state.tokens).forEach((tokenSet) => {
        tokenSet.forEach((token) => {
          if (!tokenMap.has(token.name)) { // Only store first occurrence
            tokenMap.set(token.name, token);
          }
        });
      });

      // Iterate over received styles and check if they existed before or need updating
      Object.values(receivedStyles).forEach((values) => {
        values.forEach((token) => {
          const oldValue = tokenMap.get(token.name);
          if (oldValue) {
            if (isEqual(oldValue.value, token.value)) {
              const normalizedOldValueDescription = oldValue.description ?? '';
              const normalizedTokenDescription = token.description ?? '';
              if (isEqual(normalizedOldValueDescription, normalizedTokenDescription)) {
                existingTokens.push(token);
              } else {
                updatedTokens.push({
                  ...token,
                  oldDescription: oldValue.description,
                });
              }
            } else {
              const updatedToken = { ...token };
              updatedToken.oldValue = oldValue.value;
              updatedTokens.push(updatedToken);
            }
          } else {
            // Token doesn't exist in any token set
            newTokens.push(token);
          }
        });
      });

      return {
        ...state,
        importedTokens: {
          newTokens,
          updatedTokens,
        },
      } as TokenState;
    },
    // Imports received variables as tokens, if needed
    setTokensFromVariables: (state, receivedVariables: SetTokensFromVariablesPayload): TokenState => {
      const newTokens: VariableToCreateToken[] = [];
      const existingTokens: VariableToCreateToken[] = [];
      const updatedTokens: VariableToCreateToken[] = [];
      // pullVariables sends renamed collections first. A renamed set doesn't exist under its new name until the
      // import is applied, so compare its variables with the tokens of the set's old name.
      const renamedFrom = Object.fromEntries((state.renamedCollections ?? []).map(([oldName, newName]) => [newName, oldName]));

      // Iterate over received styles and check if they existed before or need updating
      Object.values(receivedVariables).forEach((values) => {
        values.forEach((token) => {
          const existingSet = state.tokens[token.parent] ?? state.tokens[renamedFrom[token.parent]];
          // If a set exists for the token
          if (existingSet) {
            const oldValue = existingSet.find((t) => t.name === token.name);
            // If the token already exists
            if (oldValue) {
              const importedToken = keepFontWeightType(oldValue, withoutDefaultFigmaExtensions(token, oldValue));
              const normalizedOldValueDescription = oldValue.description ?? '';
              const normalizedTokenDescription = token.description ?? '';
              const normalizedOldValueExtensions = sortedFigmaExtensions(oldValue.$extensions);
              const normalizedTokenExtensions = sortedFigmaExtensions(importedToken.$extensions);
              const isUnchanged = isEqual(oldValue.value, importedToken.value)
                && isEqual(normalizedOldValueDescription, normalizedTokenDescription)
                && isEqual(normalizedOldValueExtensions, normalizedTokenExtensions);
              if (isUnchanged && !state.tokens[token.parent]) {
                // Still listed, so that Import all applies the rename
                newTokens.push(withoutDefaultFigmaExtensions(token));
              } else if (isUnchanged) {
                existingTokens.push(token);
              } else {
                const updatedToken = withExistingExtensions(importedToken, oldValue);
                updatedToken.oldValue = oldValue.value;
                updatedTokens.push(updatedToken);
              }
            } else {
              newTokens.push(withoutDefaultFigmaExtensions(token));
            }
          } else {
            newTokens.push(withoutDefaultFigmaExtensions(token));
          }
        });
      });
      return {
        ...state,
        importedTokens: {
          newTokens,
          updatedTokens,
        },
      } as TokenState;
    },
    editToken: (state, data: UpdateTokenPayload) => {
      const nameToFind = data.oldName ? data.oldName : data.name;
      const index = state.tokens[data.parent].findIndex((token) => token.name === nameToFind);
      const newArray = [...state.tokens[data.parent]];
      newArray[index] = {
        ...omit(newArray[index], 'description', '$deprecated', '$extensions'),
        ...updateTokenPayloadToSingleToken(data),
      } as SingleToken;
      return {
        ...state,
        tokens: {
          ...state.tokens,
          [data.parent]: newArray,
        },
      };
    },
    deleteToken: (state, data: DeleteTokenPayload) => {
      const newState = {
        ...state,
        tokens: {
          ...state.tokens,
          [data.parent]: state.tokens[data.parent].filter((token) => token.name !== data.path),
        },
      };

      return newState;
    },
    deleteDuplicateTokens: (state, data: DeleteTokenPayload) => {
      let i = 0;
      const newState = {
        ...state,
        tokens: {
          ...state.tokens,
          [data.parent]:
            typeof data.index === 'number'
              ? state.tokens[data.parent].filter((token) => {
                if (token.name === data.path) {
                  if (i === data.index) {
                    i += 1;
                    return true;
                  }
                  i += 1;
                  return false;
                }
                return token.name !== data.path;
              })
              : state.tokens[data.parent].filter((token) => token.name !== data.path),
        },
      };

      return newState;
    },
    deleteTokenGroup: (state, data: DeleteTokenGroupPayload) => {
      const newState = {
        ...state,
        tokens: {
          ...state.tokens,
          [data.parent]: state.tokens[data.parent].filter(
            (token) => !(token.name.startsWith(`${data.path}.`) && token.type === data.type),
          ),
        },
      };

      return newState;
    },

    renameTokenGroup: (state, data: RenameTokenGroupPayload) => {
      const {
        oldName, newName, type, parent,
      } = data;
      const tokensInParent = state.tokens[parent] ?? [];
      const renamedTokensInParent = tokensInParent.map((token) => {
        if (token.name.startsWith(`${oldName}.`) && token.type === type) {
          const { name, ...rest } = token;
          const newTokenName = name.replace(`${oldName}`, `${newName}`);
          return {
            ...rest,
            name: newTokenName,
          };
        }
        return token;
      }) as AnyTokenList;

      const newState = {
        ...state,
        tokens: {
          ...state.tokens,
          [parent]: renamedTokensInParent,
        },
      };
      return newState as TokenState;
    },

    duplicateTokenGroup: (state, data: DuplicateTokenGroupPayload) => {
      const {
        parent, oldName, newName, tokenSets, type,
      } = data;
      const selectedTokenGroup = state.tokens[parent].filter(
        (token) => token.name.startsWith(`${oldName}.`) && token.type === type,
      );
      const newTokenGroup = selectedTokenGroup.map((token) => {
        const { name, ...rest } = token;
        const duplicatedTokenGroupName = token.name.replace(oldName, newName);
        return {
          name: duplicatedTokenGroupName,
          ...rest,
        };
      });

      const newTokens = Object.keys(state.tokens).reduce<Record<string, AnyTokenList>>((acc, key) => {
        if (tokenSets.includes(key)) {
          acc[key] = [...state.tokens[key], ...newTokenGroup];
        } else {
          acc[key] = state.tokens[key];
        }
        return acc;
      }, {});

      return {
        ...state,
        tokens: newTokens,
      };
    },
    setUpdatedAliases: (state, newTokens: TokenStore['values']) => ({
      ...state,
      tokens: newTokens,
    }),
    setCollapsedTokenSets: (state, data: string[]) => ({
      ...state,
      collapsedTokenSets: data,
    }),
    setCollapsedTokenTypeObj: (state, data: Record<TokenTypes, boolean>) => ({
      ...state,
      collapsedTokenTypeObj: data,
    }),
    updateCheckForChanges: (state, data: boolean) => ({
      ...state,
      checkForChanges: data,
    }),
    setCollapsedTokens: (state, data: string[]) => ({
      ...state,
      collapsedTokens: data,
    }),
    setChangedState: (
      state,
      receivedState: { tokens: Record<string, AnyTokenList>; themes: ThemeObjectsList },
    ): TokenState => {
      const localState = {
        tokens: state.tokens,
        themes: state.themes,
      };
      return {
        ...state,
        changedState: findDifferentState(localState, receivedState),
      } as TokenState;
    },
    resetChangedState: (state) => ({
      ...state,
      changedState: {
        tokens: {},
        themes: [],
        tokensSize: 0,
      },
    }),
    setRemoteData: (state, data: CompareStateType): TokenState => ({
      ...state,
      remoteData: data,
    }),
    setRemoteMetadata: (state, data: RemoteTokenStorageMetadata): TokenState => ({
      ...state,
      remoteData: {
        ...state.remoteData,
        metadata: data,
      },
    }),
    updateTheme: (state, { oldId, theme }: { oldId: string; theme: ThemeObject }): TokenState => {
      const nextActiveTheme = { ...state.activeTheme };
      Object.keys(nextActiveTheme).forEach((group) => {
        if (nextActiveTheme[group] === oldId) nextActiveTheme[group] = theme.id;
      });
      return {
        ...state,
        themes: state.themes.map((t) => (t.id === oldId ? theme : t)),
        activeTheme: nextActiveTheme,
      };
    },
    removeTheme: (state, id: string): TokenState => ({
      ...state,
      themes: state.themes.filter((t) => t.id !== id),
    }),
    setTokenFormat: (state, data: TokenFormatOptions): TokenState => ({
      ...state,
      tokenFormat: data,
    }),
    renameTokenAcrossSets: (state, data: RenameTokensAcrossSetsPayload) => {
      const {
        oldName, newName, type, tokenSets,
      } = data;
      const newTokens: TokenStore['values'] = {};
      Object.keys(state.tokens).forEach((tokenSet) => {
        if (tokenSets.includes(tokenSet)) {
          const existingTokenIndex = state.tokens[tokenSet].findIndex((n) => n.name === oldName && n.type === type);
          if (existingTokenIndex > -1) {
            const existingTokens = [...state.tokens[tokenSet]];
            existingTokens.splice(existingTokenIndex, 1, {
              ...state.tokens[tokenSet][existingTokenIndex],
              name: newName,
            } as SingleToken);
            newTokens[tokenSet] = existingTokens;
          }
        }
      });

      return {
        ...state,
        tokens: {
          ...state.tokens,
          ...newTokens,
        },
      };
    },
    setThemesFromVariables: (state, themes: ThemeObjectsList): TokenState => {
      const newThemes: ThemeObjectsList = [];
      const updatedThemes: ThemeObjectsList = [];

      themes.forEach((theme) => {
        const existingTheme = findImportedTheme(state.themes, theme);

        if (existingTheme && findModeById(state.studioSimpleView, existingTheme.id)) {
          // Simple view: Studio keeps the mode's name, sets and styles. An import only adds variable references.
          const importedMode = {
            ...existingTheme,
            $figmaVariableReferences: { ...existingTheme.$figmaVariableReferences, ...theme.$figmaVariableReferences },
            $figmaCollectionId: theme.$figmaCollectionId,
            $figmaModeId: theme.$figmaModeId,
          };
          if (!isEqual(importedMode, existingTheme)) updatedThemes.push(importedMode);
        } else if (existingTheme) {
          // Check if anything has changed that requires an update
          const needsUpdate = !isEqual(existingTheme.selectedTokenSets, theme.selectedTokenSets)
            || !isEqual(existingTheme.name, theme.name)
            || !isEqual(existingTheme.group, theme.group);

          if (needsUpdate) {
            updatedThemes.push({
              ...existingTheme, // Keep existing properties
              ...theme, // Apply updates
              // Ensure we preserve the existing selectedTokenSets and add new ones
              selectedTokenSets: {
                ...existingTheme.selectedTokenSets,
                ...theme.selectedTokenSets,
              },
            });
          }
        } else {
          newThemes.push(theme);
        }
      });

      return {
        ...state,
        importedThemes: {
          newThemes,
          updatedThemes,
        },
      };
    },
    // Tokens Studio knows its themes by their id: an import that changes one keeps its id and its style references,
    // where the imported theme has a local id (such as `scheme-night`) and none.
    keepStudioThemeIdentity: (state): TokenState => {
      const { newThemes = [], updatedThemes = [] } = state.importedThemes ?? {};
      return {
        ...state,
        importedThemes: {
          newThemes,
          updatedThemes: updatedThemes.map((theme) => {
            const existingTheme = findImportedTheme(state.themes, theme);
            return existingTheme ? {
              ...theme,
              id: existingTheme.id,
              $figmaStyleReferences: existingTheme.$figmaStyleReferences ?? theme.$figmaStyleReferences,
            } : theme;
          }),
        },
      };
    },
    setCompressedData: (state, payload: { compressedTokens: string; compressedThemes: string }) => ({
      ...state,
      compressedTokens: payload.compressedTokens,
      compressedThemes: payload.compressedThemes,
    }),
    setServerResolverContext: (state, payload: ServerResolverContext | null): TokenState => ({
      ...state,
      serverResolverContext: payload,
      // Clear cached server results whenever the context changes (e.g. branch switch)
      serverResolvedTokens: null,
    }),
    setStudioSimpleView: (state, payload: StudioSimpleView | null): TokenState => ({
      ...state,
      studioSimpleView: payload,
    }),
    // A Simple view read belongs to one Tokens Studio project. Reducers read it raw (see setThemesFromVariables), so
    // it goes as soon as the file syncs with another provider, with local tokens or with another project.
    'uiState/setApiData': (state, payload: StorageTypeCredentials): TokenState => (
      keepsStudioSimpleView(state.studioSimpleView, payload) ? state : { ...state, studioSimpleView: null }
    ),
    'uiState/setStorage': (state, payload: StorageType): TokenState => (
      payload?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH || !state.studioSimpleView
        ? state
        : { ...state, studioSimpleView: null }
    ),
    setStudioSimpleWritePending: (state, payload: boolean): TokenState => ({
      ...state,
      studioSimpleWritePending: payload,
    }),
    setServerResolvedTokens: (state, payload: Record<string, string> | null): TokenState => {
      if (isEqual(state.serverResolvedTokens, payload)) {
        return state;
      }
      return {
        ...state,
        serverResolvedTokens: payload,
      };
    },
    ...tokenStateReducers,
  },
  effects: (dispatch) => ({
    // Declared here so that it is typed: it has no reducer of the same name, and the spread below loses types.
    async pushThemesToStudio(themeIds: string[], rootState) {
      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        await pushThemesToStudio(dispatch)(themeIds);
      }
    },
    editToken(payload: UpdateTokenPayload, rootState) {
      if (payload.oldName && payload.oldName !== payload.name) {
        dispatch.tokenState.updateAliases({ oldName: payload.oldName, newName: payload.name });
      }

      if (payload.shouldUpdate && rootState.settings.updateMode !== 'document') {
        dispatch.tokenState.updateDocument({ shouldUpdateNodes: rootState.settings.updateOnChange });
      }

      if (payload.shouldUpdate && rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        const tokenSet = rootState.tokenState.tokens[payload.parent];
        const token = tokenSet?.find((t) => t.name === payload.name);
        if (token) {
          pushToTokensStudioOAuth({
            context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
            action: token.$extensions?.id ? 'EDIT_TOKEN' : 'CREATE_TOKEN',
            data: {
              id: token.$extensions?.id,
              name: token.name,
              value: token.value,
              type: token.type,
              description: token.description,
              token_set_id: (rootState.tokenState.tokenSetMetadata[payload.parent] as any)?.id,
              $deprecated: token.$deprecated || null,
            },
          });
        }
      }
    },
    deleteToken(payload: DeleteTokenPayload, rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        if (payload.id) {
          pushToTokensStudioOAuth({
            context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
            action: 'DELETE_TOKEN',
            data: {
              id: payload.id,
            },
            // Simple view: deleting a token from the default mode deletes the other modes' values in Studio too.
            ...(isDefaultModeSet(getStudioSimpleView(rootState), payload.parent) ? { successCallback: () => { reloadStudioProject(); } } : {}),
          });
        }
      }
    },
    deleteDuplicateTokens() {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
    },
    deleteTokenGroup() {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
    },
    addTokenSet(name: string, rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      // Simple view: Studio makes sets only with a collection or a mode. Undo the local set.
      if (getStudioSimpleView(rootState)) {
        notifyToUI(simpleViewRuleMessage('token_set_create'), { error: true });
        reloadStudioProject();
        return;
      }

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        pushToTokensStudioOAuth({
          context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
          action: 'CREATE_TOKEN_SET',
          data: {
            name,
          },
          successCallback: (result) => {
            if (result?.data?.id) {
              dispatch.tokenState.setTokenSetMetadata({
                ...rootState.tokenState.tokenSetMetadata,
                [name]: {
                  id: result.data.id,
                  isDynamic: false,
                },
              });
            }
          },
        });
      }
    },
    duplicateTokenSet() {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
    },
    duplicateTokenGroup() {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });
    },
    renameTokenSet(data: { oldName: string; newName: string }, rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      // Simple view: a set is named `<Collection>/<Mode>`, so renaming its last part renames the mode, and
      // Studio renames the set with it. Any other rename is refused and undone.
      const simpleView = getStudioSimpleView(rootState);
      if (simpleView) {
        const match = findModeBySetName(simpleView, data.oldName);
        const folder = data.oldName.split('/').slice(0, -1).join('/');
        const newModeName = data.newName.startsWith(`${folder}/`) ? data.newName.slice(folder.length + 1) : '';
        if (match && folder && newModeName && !newModeName.includes('/')) {
          renameSimpleMode(match.mode, newModeName);
        } else {
          notifyToUI(simpleViewRuleMessage('token_set_rename'), { error: true });
          reloadStudioProject();
        }
        return;
      }

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        const tokenSetId = (rootState.tokenState.tokenSetMetadata[data.oldName] as any)?.id;
        if (tokenSetId) {
          pushToTokensStudioOAuth({
            context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
            action: 'UPDATE_TOKEN_SET',
            data: {
              id: tokenSetId,
              name: data.newName,
            },
          });
        }
      }
    },
    deleteTokenSet(name: string, rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      // Simple view: a set goes only with its mode or collection. Undo the local delete.
      if (getStudioSimpleView(rootState)) {
        notifyToUI(simpleViewRuleMessage('token_set_delete'), { error: true });
        reloadStudioProject();
        return;
      }

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        const tokenSetId = (rootState.tokenState.tokenSetMetadata[name] as any)?.id;
        if (tokenSetId) {
          pushToTokensStudioOAuth({
            context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
            action: 'DELETE_TOKEN_SET',
            data: {
              id: tokenSetId,
            },
          });
        }
      }
    },
    setTokenSetOrder(data: string[], rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      // Simple view: sets follow the order of their collections, which Studio keeps. Nothing to send.
      if (getStudioSimpleView(rootState)) return;

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        data.forEach((name, index) => {
          const tokenSetId = (rootState.tokenState.tokenSetMetadata[name] as any)?.id;
          if (tokenSetId) {
            pushToTokensStudioOAuth({
              context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
              action: 'UPDATE_TOKEN_SET',
              data: {
                id: tokenSetId,
                order_index: index,
              },
            });
          }
        });
      }
    },
    setTokenData(payload: SetTokenDataPayload, rootState) {
      // When tokens update we set the format to the format that we parsed
      dispatch.tokenState.setTokenFormat(TokenFormat.format);

      const { activeTheme } = rootState.tokenState;
      const pickedTheme = Object.entries(activeTheme).some(([group, themeId]) => payload.activeTheme?.[group] !== themeId);
      if (pickedTheme) track('Auto-selected themes', { themes: activeTheme });
      if (payload.shouldUpdate) {
        dispatch.tokenState.updateDocument();
      } else if (pickedTheme) {
        // Saves the theme picked for a group without one to the file. Layers and Figma variable modes are left
        // as they are: loading tokens doesn't change the canvas.
        dispatch.tokenState.updateDocument({ shouldUpdateNodes: false, updateRemote: false });
      }
    },
    setServerResolvedTokens() {
      // Sync stored values only; layers update through explicit Apply actions
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false, updateRemote: false });
    },
    toggleUsedTokenSet() {
      dispatch.tokenState.updateDocument({ updateRemote: false });
    },
    toggleManyTokenSets() {
      dispatch.tokenState.updateDocument({ updateRemote: false });
    },
    toggleTreatAsSource() {
      dispatch.tokenState.updateDocument({ updateRemote: false });
    },
    duplicateToken(payload: DuplicateTokenPayload, rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        const tokenSet = rootState.tokenState.tokens[payload.parent];
        const token = tokenSet?.find((t) => t.name === payload.newName);
        if (token) {
          pushToTokensStudioOAuth({
            context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
            action: 'CREATE_TOKEN',
            data: {
              name: token.name,
              value: token.value,
              type: token.type,
              description: token.description,
              token_set_id: (rootState.tokenState.tokenSetMetadata[payload.parent] as any)?.id,
            },
          });
        }
      }
    },
    createToken(payload: UpdateTokenPayload, rootState) {
      dispatch.tokenState.updateDocument({ shouldUpdateNodes: false });

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        const tokenSet = rootState.tokenState.tokens[payload.parent];
        const token = tokenSet?.find((t) => t.name === payload.name);
        if (token) {
          pushToTokensStudioOAuth({
            context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
            action: 'CREATE_TOKEN',
            data: {
              name: token.name,
              value: token.value,
              type: token.type,
              description: token.description,
              token_set_id: (rootState.tokenState.tokenSetMetadata[payload.parent] as any)?.id,
            },
          });
        }
      }
    },
    setTokenFormat(payload: TokenFormatOptions) {
      setFormat(payload);
    },
    renameTokenGroup(data: RenameTokenGroupPayload, rootState) {
      const {
        oldName, newName, type, parent,
      } = data;

      const tokensInParent = rootState.tokenState.tokens[parent] ?? [];
      tokensInParent
        .filter((token) => token.name.startsWith(`${newName}.`) && token.type === type)
        .forEach((updatedToken) => {
          dispatch.tokenState.updateAliases({
            oldName: updatedToken.name.replace(`${newName}`, `${oldName}`),
            newName: updatedToken.name,
          });
        });
    },
    updateCheckForChanges(checkForChanges: boolean, rootState) {
      if (rootState.uiState.storageType.provider !== StorageProviderType.LOCAL) {
        updateCheckForChangesAtomic(checkForChanges);
      }
    },
    renameTokenAcrossSets(data: RenameTokensAcrossSetsPayload) {
      const { oldName, newName } = data;

      dispatch.tokenState.updateAliases({ oldName, newName });
    },
    updateDocument(options?: UpdateDocumentPayload, rootState?) {
      const defaults = { shouldUpdateNodes: true, updateRemote: true };
      const params = { ...defaults, ...options };
      if (!rootState) return;
      try {
        const tokensSize = checkStorageSize(rootState.tokenState.tokens);
        const themesSize = checkStorageSize(rootState.tokenState.themes);

        // Update the tokensSize in state if it has changed
        if (rootState.tokenState.tokensSize !== tokensSize) {
          dispatch.tokenState.setTokensSize(tokensSize);
        }

        // Update the themesSize in state if it has changed
        if (rootState.tokenState.themesSize !== themesSize) {
          dispatch.tokenState.setThemesSize(Number(themesSize.toFixed(1)));
        }

        // Check if there are unsaved changes before updating
        // Tokens Studio OAuth pushes every change immediately via REST — skip local-change tracking
        if (rootState.uiState.storageType.provider !== StorageProviderType.TOKENS_STUDIO_OAUTH) {
          const { lastSyncedState } = rootState.tokenState;
          const hasChanges = !compareLastSyncedState(
            rootState.tokenState.tokens,
            rootState.tokenState.themes,
            lastSyncedState,
            rootState.tokenState.tokenFormat,
          );

          // Update checkForChanges flag before proceeding with updates
          if (hasChanges !== rootState.tokenState.checkForChanges) {
            dispatch.tokenState.updateCheckForChanges(hasChanges);
          }
        }

        wrapTransaction(
          {
            name: 'updateDocument',
            statExtractor: (result, transaction) => {
              transaction.setMeasurement(
                'tokens',
                Object.entries(rootState.tokenState.tokens).reduce((acc, [, tokens]) => {
                  acc += tokens.length;
                  return acc;
                }, 0),
                '',
              );
              transaction.setMeasurement('tokenSets', Object.keys(rootState.tokenState.tokens).length, '');
              transaction.setMeasurement('themes', rootState.tokenState.themes.length, '');
              transaction.setMeasurement('tokensSize', tokensSize, 'KB');
              transaction.setMeasurement('themesSize', themesSize, 'KB');
            },
          },
          () => {
            // Compress tokens and themes
            const compressedTokens = compressToUTF16(JSON.stringify(rootState.tokenState.tokens));
            const compressedThemes = compressToUTF16(JSON.stringify(rootState.tokenState.themes));

            // Update the compressed values in state
            dispatch.tokenState.setCompressedData({
              compressedTokens,
              compressedThemes,
            });

            updateTokensOnSources({
              tokens: params.shouldUpdateNodes ? rootState.tokenState.tokens : null,
              compressedTokens,
              tokenValues: rootState.tokenState.tokens,
              usedTokenSet: rootState.tokenState.usedTokenSet,
              themes: rootState.tokenState.themes,
              compressedThemes,
              activeTheme: rootState.tokenState.activeTheme,
              settings: rootState.settings,
              updatedAt: new Date().toISOString(),
              lastUpdatedAt: rootState.uiState.lastUpdatedAt ?? new Date().toISOString(),
              isLocal: rootState.uiState.storageType.provider === StorageProviderType.LOCAL,
              editProhibited: rootState.tokenState.editProhibited,
              api: rootState.uiState.api,
              storageType: rootState.uiState.storageType,
              shouldUpdateRemote: params.updateRemote && rootState.settings.updateRemote,
              checkForChanges: rootState.tokenState.checkForChanges,
              shouldSwapStyles: rootState.settings.shouldSwapStyles,
              collapsedTokenSets: rootState.tokenState.collapsedTokenSets,
              storeTokenIdInJsonEditor: rootState.settings.storeTokenIdInJsonEditor,
              dispatch,
              tokenFormat: rootState.tokenState.tokenFormat,
              tokensSize: rootState.tokenState.tokensSize,
              themesSize: rootState.tokenState.themesSize,
              serverResolvedTokens: rootState.tokenState.serverResolvedTokens,
            });
          },
        );
      } catch (e) {
        console.error('Error updating document', e);
      }
    },
    async updateAliases(data: TokenToRename, rootState) {
      const { updatedTokens, updatedSets } = updateAliasesInState(rootState.tokenState.tokens, data);

      dispatch.tokenState.setUpdatedAliases(updatedTokens);

      if (rootState.uiState.api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH) {
        for (const set of updatedSets) {
          const content = updatedTokens[set];
          content.forEach((token) => {
            if (token.$extensions?.id) {
              pushToTokensStudioOAuth({
                context: rootState.uiState.api as StorageTypeCredential<TokensStudioOAuthStorageType, false>,
                action: 'EDIT_TOKEN',
                data: {
                  id: token.$extensions.id,
                  value: token.value,
                },
              });
            }
          });
        }
      }
    },
    handleRenamedCollections(renamedCollections: [string, string][], rootState) {
      // Create a copy of the current state to accumulate all changes
      const updatedUsedTokenSet = { ...rootState.tokenState.usedTokenSet };
      let updatedActiveTokenSet = rootState.tokenState.activeTokenSet;
      const updatedTokens = { ...rootState.tokenState.tokens };
      const updatedThemes = [...rootState.tokenState.themes];

      const originalTokenSetOrder = Object.keys(rootState.tokenState.tokens);

      for (const [oldName, newName] of renamedCollections) {
        if (oldName in rootState.tokenState.tokens) {
          if (!(newName in updatedTokens)) {
            updatedTokens[newName] = [...rootState.tokenState.tokens[oldName]];
          }

          delete updatedTokens[oldName];
        }
      }

      const orderedTokens: typeof updatedTokens = {};
      for (const tokenSetName of originalTokenSetOrder) {
        // Check if this token set was renamed
        const renamedTo = renamedCollections.find(([oldName]) => oldName === tokenSetName)?.[1];

        if (renamedTo && renamedTo in updatedTokens) {
          // Use the new name but preserve the position
          orderedTokens[renamedTo] = updatedTokens[renamedTo];
        } else if (tokenSetName in updatedTokens) {
          orderedTokens[tokenSetName] = updatedTokens[tokenSetName];
        }
      }

      // Add any new token sets that weren't in the original order (shouldn't happen in rename scenario, but safety check)
      for (const [tokenSetName, tokens] of Object.entries(updatedTokens)) {
        if (!(tokenSetName in orderedTokens)) {
          orderedTokens[tokenSetName] = tokens;
        }
      }

      Object.keys(updatedTokens).forEach((key) => delete updatedTokens[key]);
      Object.assign(updatedTokens, orderedTokens);

      for (const [oldName, newName] of renamedCollections) {
        // Update usedTokenSet if needed
        if (oldName in updatedUsedTokenSet) {
          // If the status wasn't already copied, copy it
          if (!(newName in updatedUsedTokenSet)) {
            updatedUsedTokenSet[newName] = updatedUsedTokenSet[oldName];
          }

          delete updatedUsedTokenSet[oldName];
        }

        if (updatedActiveTokenSet === oldName) {
          updatedActiveTokenSet = newName;
        }

        // Remove old token set references from themes when token sets are deleted
        for (let i = 0; i < updatedThemes.length; i += 1) {
          const theme = updatedThemes[i];
          if (theme.selectedTokenSets && oldName in theme.selectedTokenSets) {
            updatedThemes[i] = {
              ...theme,
              selectedTokenSets: {
                ...theme.selectedTokenSets,
              },
            };
            // Remove the old token set reference since the token set is being deleted
            delete updatedThemes[i].selectedTokenSets[oldName];
          }
        }
      }

      dispatch.tokenState.setTokens(updatedTokens);
      dispatch.tokenState.setUsedTokenSet(updatedUsedTokenSet);
      dispatch.tokenState.replaceThemes(updatedThemes);
      if (updatedActiveTokenSet !== rootState.tokenState.activeTokenSet) {
        dispatch.tokenState.setActiveTokenSet(updatedActiveTokenSet);
      }

      // Update the document to reflect the changes
      dispatch.tokenState.updateDocument({
        shouldUpdateNodes: false,
        updateRemote: true,
      });
    },
    ...Object.fromEntries(Object.entries(tokenStateEffects).map(([key, factory]) => [key, factory(dispatch)])),
  }),
});
