import { renameConnections } from '@/core/references';
import type { TokenToRename } from '@/types/tokens';
import type { TokenState } from '../../tokenState';

export function renameStyleNamesToCurrentTheme(state: TokenState, names: TokenToRename[]): TokenState {
  return { ...state, themes: renameConnections(state.themes, names, ['$figmaStyleReferences']) };
}
