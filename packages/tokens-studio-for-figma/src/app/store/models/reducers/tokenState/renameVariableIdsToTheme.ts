import { renameConnections } from '@/core/references';
import type { TokenState } from '../../tokenState';

export type RenameVariableToken = {
  oldName: string,
  newName: string,
  variableIds: string[]
};
export function renameVariableIdsToTheme(state: TokenState, variableTokens: RenameVariableToken[]): TokenState {
  const byName = new Map(variableTokens.map((token) => [token.oldName, new Set(token.variableIds)]));
  return {
    ...state,
    themes: renameConnections(state.themes, variableTokens, ['$figmaVariableReferences'], (name, id) => !!byName.get(name)?.has(id)),
  };
}
