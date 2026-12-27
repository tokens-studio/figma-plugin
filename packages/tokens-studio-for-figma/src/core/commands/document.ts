import type { ThemeObject } from '@/types';
import type { SingleToken, TokenToRename } from '@/types/tokens';
import type { DocumentSettings, TokenSets } from '../formats/document';
import { renameConnections, updateAliasesInState } from '../references';
import { executeTokenCommand, TokenCommand, updateGroupFields } from './tokenCommands';

export type DocumentState = DocumentSettings & { tokens: TokenSets; themes: ThemeObject[] };

export function renamedPaths(sets: TokenSets, command: TokenCommand): TokenToRename[] {
  switch (command.kind) {
    case 'edit':
      return command.oldName && command.oldName !== command.token.name
        ? [{ oldName: command.oldName, newName: command.token.name }] : [];
    case 'rename': return [{ oldName: command.oldName, newName: command.newName }];
    case 'renameGroup':
      return (sets[command.parent] ?? [])
        .filter(({ type, name }) => type === command.type && name.startsWith(`${command.oldName}.`))
        .map(({ name }) => ({ oldName: name, newName: command.newName + name.slice(command.oldName.length) }));
    default: return [];
  }
}

// The same transaction powers the headless engine and the existing Rematch adapters.
export function applyCommand<T extends DocumentState>(state: T, command: TokenCommand): T {
  const tokens = executeTokenCommand(state.tokens, command);
  if (tokens === state.tokens) return state;
  const groups = updateGroupFields(state.groups, command, tokens);
  const names = renamedPaths(state.tokens, command);
  if (!names.length) return { ...state, tokens, groups };
  return {
    ...state,
    groups,
    tokens: updateAliasesInState(tokens, names).updatedTokens,
    themes: renameConnections(state.themes, names),
  };
}

// A single index per affected set keeps large Figma imports linear. Unchanged rows
// keep their identities so the resolver and the UI can reuse their work.
export function importRows(sets: TokenSets, rows: { parent: string; token: SingleToken }[], create: boolean) {
  const indexes = new Map<string, Map<string, number>>();
  let next = sets;
  rows.forEach(({ parent, token }) => {
    let index = indexes.get(parent);
    if (!index) {
      index = new Map();
      for (const [i, row] of (sets[parent] ?? []).entries()) {
        if (!index.has(row.name)) index.set(row.name, i);
      }
      indexes.set(parent, index);
    }
    const position = index.get(token.name);
    if ((position === undefined) !== create) return;
    if (next === sets) next = { ...sets };
    if (next[parent] === sets[parent]) next[parent] = [...(sets[parent] ?? [])];
    if (position === undefined) {
      index.set(token.name, next[parent].length);
      next[parent].push(token);
    } else {
      next[parent][position] = token;
    }
  });
  return next;
}
