import type { Store } from 'redux';
import { TokenEngine } from '@/core';
import type { TokenState } from '../store/models/tokenState';

// One incremental cache per editor store. The startup step warms exactly the
// view requested by the token list. Other consumers have their own contexts.
const editors = new WeakMap<Store, ReturnType<typeof createEditorQuery>>();

function createEditorQuery() {
  const engine = new TokenEngine();
  let last: Pick<TokenState, 'tokens' | 'activeTokenSet' | 'usedTokenSet' | 'serverResolvedTokens'> | undefined;
  let result: ReturnType<TokenEngine['resolve']>;
  return (input: NonNullable<typeof last>) => {
    const {
      tokens, activeTokenSet, usedTokenSet, serverResolvedTokens,
    } = input;
    if (!last || tokens !== last.tokens || activeTokenSet !== last.activeTokenSet
      || usedTokenSet !== last.usedTokenSet || serverResolvedTokens !== last.serverResolvedTokens) {
      result = engine.resolve(tokens, { usedSets: usedTokenSet, activeSet: activeTokenSet, serverValues: serverResolvedTokens });
      last = {
        tokens, activeTokenSet, usedTokenSet, serverResolvedTokens,
      };
    }
    return result;
  };
}

export function editorQuery(store: Store) {
  const query = editors.get(store) ?? createEditorQuery();
  editors.set(store, query);
  return query;
}
