import type { TokenState } from '../../tokenState';
import { updateTokenSetsInState } from '@/utils/tokenset/updateTokenSetsInState';

// Reducers for writes to Tokens Studio: they record what Studio assigned, or take a refused change back out.
// None has an effect, so none writes to Studio again.

/** Sets in the given order. Sets missing from it keep their order after the others; names no set has are skipped. */
export function orderTokenSets(state: TokenState, order: string[]): TokenState {
  const tokens: TokenState['tokens'] = {};
  [...order, ...Object.keys(state.tokens)].forEach((set) => {
    if (set in state.tokens && !(set in tokens)) tokens[set] = state.tokens[set];
  });
  return { ...state, tokens };
}

export function addStudioTokenSet(state: TokenState, name: string): TokenState {
  if (name in state.tokens) return state;
  return { ...state, tokens: { ...state.tokens, [name]: [] } };
}

export function removeStudioTokenSet(state: TokenState, name: string): TokenState {
  if (!(name in state.tokens) && !(name in state.tokenSetMetadata)) return state;
  const { [name]: removedSet, ...tokens } = state.tokens;
  const { [name]: removedMetadata, ...tokenSetMetadata } = state.tokenSetMetadata;
  return { ...state, tokens, tokenSetMetadata };
}

export function setStudioTokenSetId(state: TokenState, { name, id }: { name: string; id: string }): TokenState {
  return {
    ...state,
    tokenSetMetadata: { ...state.tokenSetMetadata, [name]: { ...state.tokenSetMetadata[name], id, isDynamic: false } },
  };
}

/** The order Studio has the sets in, which a refused reorder goes back to. */
export function setStudioTokenSetOrder(state: TokenState, tokenSetOrder: string[]): TokenState {
  return {
    ...state,
    remoteData: {
      ...state.remoteData,
      metadata: { ...state.remoteData?.metadata, tokenSetOrder },
    },
  };
}

export function setStudioTokenId(state: TokenState, { parent, name, id }: { parent: string; name: string; id: string }): TokenState {
  const tokens = state.tokens[parent];
  if (!tokens?.some((token) => token.name === name)) return state;
  return {
    ...state,
    tokens: {
      ...state.tokens,
      [parent]: tokens.map((token) => (token.name === name ? { ...token, $extensions: { ...token.$extensions, id } } : token)),
    },
  };
}

export function removeStudioToken(state: TokenState, { parent, name }: { parent: string; name: string }): TokenState {
  const tokens = state.tokens[parent];
  if (!tokens?.some((token) => token.name === name)) return state;
  return { ...state, tokens: { ...state.tokens, [parent]: tokens.filter((token) => token.name !== name) } };
}

/**
 * Renames sets the way Studio does with their mode or collection, ids included. A pair whose set is gone, or whose
 * new name is taken, is skipped.
 */
export function renameStudioTokenSets(state: TokenState, renames: Array<[string, string]>): TokenState {
  const applicable = new Map(renames.filter(([from, to]) => from !== to && from in state.tokens && !(to in state.tokens)));
  if (!applicable.size) return state;
  const renamed = updateTokenSetsInState(state, (name, tokens) => [applicable.get(name) ?? name, tokens]);
  const tokenSetMetadata = Object.fromEntries(Object.entries(state.tokenSetMetadata).map(([name, metadata]) => (
    [applicable.get(name) ?? name, metadata]
  )));
  return { ...renamed, tokenSetMetadata };
}
