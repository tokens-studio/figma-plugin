import { TokenTypes } from '@/constants/TokenTypes';
import type { SingleToken } from '@/types/tokens';
import { normalizeTokenType } from '@/utils/tokensStudio/normalizeTokenType';
import { keysFor, TokenFormatOptions } from './keys';

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

// A group can contain a child named "value". It must not be mistaken for a leaf.
export function isLeaf(value: unknown, key: 'value' | '$value') {
  if (!record(value)) return false;
  const raw = value[key];
  return raw != null && !(record(raw) && key in raw);
}

export type GroupInfo = { path: string; fields: Record<string, unknown> };

export function readTokenSet(input: unknown, format: TokenFormatOptions, normalize = false, groups?: GroupInfo[]): SingleToken[] {
  const { tokenValueKey, tokenTypeKey, tokenDescriptionKey } = keysFor(format);
  const result: SingleToken[] = [];
  const typeName = (type: unknown) => (typeof type === 'string' && normalize ? normalizeTokenType(type) : type);

  function visit(node: unknown, name: string, depth: number, inherited?: string, level = 0) {
    if (!record(node)) {
      if (name) result.push({ name, value: node, type: TokenTypes.OTHER } as SingleToken);
      return;
    }
    const explicit = typeName(node[tokenTypeKey]);
    if (name && isLeaf(node, tokenValueKey)) {
      const token = { ...node };
      // Work on a copy. Existing legacy keys retain their original property order.
      token.value = node[tokenValueKey];
      if (typeof node[tokenDescriptionKey] === 'string') token.description = node[tokenDescriptionKey];
      token.type = explicit || inherited;
      if (level && inherited === token.type) token.inheritTypeLevel = level;
      delete token.$value;
      delete token.$type;
      delete token.$description;
      result.push({ ...token, name } as SingleToken);
      return;
    }
    const typed = typeof explicit === 'string';
    const fields: Record<string, unknown> = {};
    const entries = Object.entries(node);
    const start = result.length;
    entries.forEach(([key, child]) => {
      if (typed && key === tokenTypeKey) return;
      if (key === '$extensions' || key === '$description' || key === '$deprecated' || key === '$extends') {
        fields[key] = child;
        return;
      }
      visit(child, name ? `${name}.${key}` : key, depth + 1, typed ? explicit : inherited, typed ? depth : level);
    });
    // A group with no inheriting children still owns its explicit type.
    if (groups && typed && !result.slice(start).some((token) => token.inheritTypeLevel === depth)) fields.$type = explicit;
    if (groups && (Object.keys(fields).length || (name && !entries.length))) {
      groups.push({ path: name, fields });
    }
  }

  visit(input, '', 1);
  return result;
}
