import type { SingleToken } from '@/types/tokens';
import { isEqual } from '@/utils/isEqual';

import type { DocumentGroups, TokenSets } from '../formats/document';

export type { TokenSets };

export type TokenCommand =
  | { kind: 'create'; parent: string; token: SingleToken }
  | { kind: 'edit'; parent: string; oldName?: string; token: SingleToken }
  | { kind: 'delete'; parent: string; path: string; keepIndex?: number }
  | { kind: 'duplicate'; parent: string; oldName?: string; copies: Record<string, SingleToken> }
  | { kind: 'rename'; oldName: string; newName: string; type: string; tokenSets: string[] }
  | { kind: 'deleteGroup'; parent: string; oldName: string; type: string }
  | { kind: 'renameGroup'; parent: string; oldName: string; newName: string; type: string }
  | { kind: 'duplicateGroup'; parent: string; oldName: string; newName: string; type: string; tokenSets: string[] };

export function updateGroupFields(groups: DocumentGroups | undefined, command: TokenCommand, tokens: TokenSets) {
  if (!groups || (command.kind !== 'deleteGroup' && command.kind !== 'renameGroup' && command.kind !== 'duplicateGroup')) return groups;
  const { parent, oldName } = command;
  const source = groups[parent];
  if (!source) return groups;
  const moved = source.filter(({ path }) => path === oldName || path.startsWith(`${oldName}.`));
  if (!moved.length) return groups;
  const next = { ...groups };
  if (command.kind !== 'duplicateGroup') {
    // A group can contain several types. Keep its fields while another type still uses it.
    next[parent] = source.filter((entry) => !moved.includes(entry)
      || tokens[parent].some((token) => token.name.startsWith(`${entry.path}.`)));
  }
  if (command.kind === 'deleteGroup') return next;
  const copies = moved.map(({ path, fields }) => ({ path: command.newName + path.slice(oldName.length), fields }));
  const destinations = command.kind === 'renameGroup' ? [parent] : command.tokenSets;
  for (const set of destinations) {
    if (tokens[set]) {
      const current = next[set] ?? [];
      const paths = new Set(current.map(({ path }) => path));
      next[set] = [...current, ...copies.filter(({ path }) => !paths.has(path))];
    }
  }
  return next;
}

function replaceFields(original: SingleToken, token: SingleToken): SingleToken {
  const {
    description, $extensions, $deprecated, ...rest
  } = original;
  return { ...rest, ...token } as SingleToken;
}

/** Commands receive complete tokens, including IDs. Replaying a command never allocates a new ID. */
export function executeTokenCommand(sets: TokenSets, command: TokenCommand): TokenSets {
  const next = { ...sets };
  const source = 'parent' in command ? sets[command.parent] : undefined;
  switch (command.kind) {
    case 'create':
      if (!source || source.some((item) => item.name === command.token.name)) return sets;
      next[command.parent] = [...source, command.token];
      break;
    case 'edit': {
      if (!source) return sets;
      const index = source.findIndex((item) => item.name === (command.oldName || command.token.name));
      if (index < 0) return sets;
      next[command.parent] = [...source];
      next[command.parent][index] = replaceFields(source[index], command.token);
      break;
    }
    case 'delete': {
      if (!source) return sets;
      let occurrence = 0;
      next[command.parent] = source.filter((item) => {
        if (item.name !== command.path) return true;
        const keep = occurrence === command.keepIndex;
        occurrence += 1;
        return keep;
      });
      break;
    }
    case 'duplicate':
      Object.entries(command.copies).forEach(([set, token]) => {
        const list = sets[set];
        if (!list || list.some((item) => item.name === token.name)) return;
        if (set !== command.parent) {
          next[set] = [...list, token];
          return;
        }
        const index = list.findIndex((item) => item.name === command.oldName);
        if (index < 0) return;
        next[set] = [...list];
        next[set].splice(index + 1, 0, replaceFields(list[index], token));
      });
      break;
    case 'rename':
      command.tokenSets.forEach((set) => {
        const list = sets[set];
        const index = list?.findIndex((item) => item.name === command.oldName && item.type === command.type) ?? -1;
        if (index < 0) return;
        next[set] = [...list];
        next[set][index] = { ...list[index], name: command.newName };
      });
      break;
    case 'deleteGroup':
      if (!source) return sets;
      next[command.parent] = source.filter((item) => item.type !== command.type || !item.name.startsWith(`${command.oldName}.`));
      break;
    case 'renameGroup':
    case 'duplicateGroup': {
      if (!source) return sets;
      const matches = (item: SingleToken) => item.type === command.type && item.name.startsWith(`${command.oldName}.`);
      const rename = (item: SingleToken) => ({ ...item, name: command.newName + item.name.slice(command.oldName.length) });
      if (command.kind === 'renameGroup') {
        next[command.parent] = source.map((item) => (matches(item) ? rename(item) : item));
      } else {
        const copies = source.filter(matches).map(rename);
        for (const set of command.tokenSets) {
          if (sets[set]) next[set] = [...sets[set], ...copies];
        }
      }
      break;
    }
    default:
      throw new Error('Unknown token command');
  }
  if (Object.keys(next).every((set) => next[set] === sets[set])) return sets;
  return next;
}

export type TokenChange = {
  set: string;
  index: number;
  before?: SingleToken;
  after?: SingleToken;
};

/** A command either inserts, removes or replaces items in a given set. Record only the affected rows.
 * A rename can also change aliases in other sets, without changing their order. */
export function tokenChanges(before: TokenSets, after: TokenSets): TokenChange[] {
  const changes: TokenChange[] = [];
  Object.entries(before).forEach(([set, list]) => {
    const updated = after[set];
    if (!updated || updated === list) return;
    if (list.length === updated.length) {
      list.forEach((item, index) => {
        if (!isEqual(item, updated[index])) {
          changes.push({
            set, index, before: item, after: updated[index],
          });
        }
      });
      return;
    }

    // Insertions and deletions retain the identity and order of untouched rows.
    const inserting = list.length < updated.length;
    const longer = inserting ? updated : list;
    const shorter = inserting ? list : updated;
    let retained = 0;
    longer.forEach((item, index) => {
      if (item === shorter[retained]) retained += 1;
      else if (inserting) changes.push({ set, index, after: item });
      else changes.push({ set, index: retained, before: item });
    });
  });
  return changes;
}

export function invertChanges(changes: TokenChange[]): TokenChange[] {
  return changes.slice().reverse().map(({
    set, index, before, after,
  }) => ({
    set, index, before: after, after: before,
  }));
}

/** Apply atomically. Do not overwrite another edit if the document has since been replaced. */
export function applyTokenChanges(sets: TokenSets, changes: TokenChange[]): TokenSets {
  if (!changes.length) return sets;
  const next = { ...sets };
  for (const {
    set, index, before, after,
  } of changes) {
    const list = next[set];
    if (!list || index > list.length || (before && !isEqual(list[index], before))) return sets;
    if (list === sets[set]) next[set] = [...list];
    next[set].splice(index, before ? 1 : 0, ...(after ? [after] : []));
  }
  return next;
}
