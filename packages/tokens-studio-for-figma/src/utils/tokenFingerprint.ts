import type { AnyTokenList } from '@/types/tokens';
import type {
  TokenChange, TokenFingerprints,
} from '@/types/TokenChangeLog';

const PREVIEW_LENGTH = 48;

// FNV-1a, 32 bit. Short and stable; a collision only hides one change from the status.
/* eslint-disable no-bitwise */
export function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
/* eslint-enable no-bitwise */

export function previewTokenValue(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? '';
  return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
}

// The plugin gives tokens an id under `studio.tokens` when it loads them. That id is bookkeeping, not a change.
function extensionsWithoutId(extensions: Record<string, any> | undefined) {
  if (!extensions) return null;
  const studio = extensions['studio.tokens'];
  if (!studio || typeof studio !== 'object' || !('id' in studio)) return extensions;
  const { id, ...restStudio } = studio;
  const rest = { ...extensions };
  if (Object.keys(restStudio).length > 0) rest['studio.tokens'] = restStudio;
  else delete rest['studio.tokens'];
  return Object.keys(rest).length > 0 ? rest : null;
}

export function tokenKey(set: string, name: string) {
  return `${set}/${name}`;
}

export function splitTokenKey(key: string, sets: string[]): { set: string; name: string } {
  // Set names can contain slashes, so match the longest known set first.
  const set = [...sets].sort((a, b) => b.length - a.length).find((s) => key.startsWith(`${s}/`));
  if (set) return { set, name: key.slice(set.length + 1) };
  const index = key.indexOf('/');
  return index === -1 ? { set: '', name: key } : { set: key.slice(0, index), name: key.slice(index + 1) };
}

/**
 * A hash and a short preview for every token, keyed by set and name.
 * The hash covers what an export or another person would notice: the value, the type, the description
 * and the extensions.
 */
export function fingerprintTokens(
  tokens: Record<string, AnyTokenList>,
  includeSet: (set: string) => boolean = () => true,
  includeToken: (token: AnyTokenList[number]) => boolean = () => true,
): TokenFingerprints {
  const result: TokenFingerprints = {};
  Object.entries(tokens).forEach(([set, list]) => {
    if (!includeSet(set) || !Array.isArray(list)) return;
    list.forEach((token) => {
      if (!includeToken(token)) return;
      const hash = hashString(JSON.stringify([token.value, token.type, token.description ?? '', extensionsWithoutId(token.$extensions)]));
      result[tokenKey(set, token.name)] = [hash, previewTokenValue(token.value)];
    });
  });
  return result;
}

export function diffFingerprints(before: TokenFingerprints, after: TokenFingerprints): TokenChange[] {
  const changes: TokenChange[] = [];
  Object.entries(after).forEach(([key, [hash, preview]]) => {
    const old = before[key];
    if (!old) changes.push({ key, kind: 'added', after: preview });
    else if (old[0] !== hash) {
      changes.push({
        key, kind: 'changed', before: old[1], after: preview,
      });
    }
  });
  Object.entries(before).forEach(([key, [, preview]]) => {
    if (!after[key]) changes.push({ key, kind: 'removed', before: preview });
  });
  return changes;
}

// Folds a newer list of changes into an older one, as one change per token.
export function mergeTokenChanges(older: TokenChange[], newer: TokenChange[]): TokenChange[] {
  const byKey = new Map(older.map((c) => [c.key, c]));
  newer.forEach((change) => {
    const prev = byKey.get(change.key);
    if (!prev) {
      byKey.set(change.key, change);
      return;
    }
    if (prev.kind === 'added' && change.kind === 'removed') {
      byKey.delete(change.key);
      return;
    }
    let { kind } = change;
    if (prev.kind === 'added') kind = 'added';
    else if (change.kind === 'added' && prev.kind === 'removed') kind = 'changed';
    if (kind === 'changed' && prev.before === change.after) {
      byKey.delete(change.key);
      return;
    }
    byKey.set(change.key, {
      key: change.key, kind, before: prev.before, after: change.after,
    });
  });
  return Array.from(byKey.values());
}
