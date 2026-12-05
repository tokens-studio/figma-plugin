import { isPlaceholder, newPlaceholder } from './studioWrites';

// Tokens and token sets created in the plugin that Studio has not confirmed yet. Each goes by a placeholder
// (see studioWrites) that stays the same when the user renames it meanwhile: a later write finds the placeholder
// by the token's or set's name when it is made, and the write that created it finds the current name when Studio
// answers.

type TokenAt = { parent: string; name: string };

const tokens = new Map<string, TokenAt>();
const sets = new Map<string, string>();

/** Entries whose placeholder the queue no longer knows: every write is through and the plugin has the ids. */
function prune() {
  [tokens, sets].forEach((entries: Map<string, unknown>) => {
    entries.forEach((_, key) => {
      if (!isPlaceholder(key)) entries.delete(key);
    });
  });
}

function find<T>(entries: Map<string, T>, matches: (value: T) => boolean): string | undefined {
  prune();
  return [...entries].reverse().find(([, value]) => matches(value))?.[0];
}

export function newLocalToken(parent: string, name: string): string {
  const key = newPlaceholder('token');
  tokens.set(key, { parent, name });
  return key;
}

/** The placeholder of the token with this name, when Studio hasn't confirmed it yet. */
export function findLocalToken(parent: string, name: string): string | undefined {
  return find(tokens, (at) => at.parent === parent && at.name === name);
}

/** Where a token created in the plugin is now: undefined once it was deleted. */
export function localTokenAt(key: string): TokenAt | undefined {
  return tokens.get(key);
}

export function renameLocalToken(parent: string, oldName: string, name: string): void {
  const key = findLocalToken(parent, oldName);
  if (key) tokens.set(key, { parent, name });
}

/** The token was deleted: a token created later under its name is another one. */
export function forgetLocalToken(key: string): void {
  tokens.delete(key);
}

export function newLocalTokenSet(name: string): string {
  const key = newPlaceholder('set');
  sets.set(key, name);
  return key;
}

/** The placeholder of the set with this name, when Studio hasn't confirmed it yet. */
export function findLocalTokenSet(name: string): string | undefined {
  return find(sets, (setName) => setName === name);
}

/** The name of a set created in the plugin now: undefined once it was deleted. */
export function localTokenSetName(key: string): string | undefined {
  return sets.get(key);
}

/** Renames the set, and moves the unconfirmed tokens in it along. */
export function renameLocalTokenSet(oldName: string, name: string): void {
  const key = findLocalTokenSet(oldName);
  if (key) sets.set(key, name);
  tokens.forEach((at, tokenKey) => {
    if (at.parent === oldName) tokens.set(tokenKey, { ...at, parent: name });
  });
}

export function forgetLocalTokenSet(key: string): void {
  sets.delete(key);
}
