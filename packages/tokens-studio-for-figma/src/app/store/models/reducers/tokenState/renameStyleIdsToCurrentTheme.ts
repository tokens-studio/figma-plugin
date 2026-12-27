import { renameConnections } from '@/core/references';
import { TokensToRenamePayload } from '@/app/store/useTokens';
import type { TokenState } from '../../tokenState';

export function renameStyleIdsToCurrentTheme(state: TokenState, styleIds: string[], tokensToRename: TokensToRenamePayload[]): TokenState {
  const ids = new Set(styleIds);
  return { ...state, themes: renameConnections(state.themes, tokensToRename, ['$figmaStyleReferences'], (_, id) => ids.has(id)) };
}
