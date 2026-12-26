import set from 'set-value';
import type { GroupInfo } from './read';
import type { AnyTokenList, AnyTokenSet } from '@/types/tokens';
import { TokenTypes } from '@/constants/TokenTypes';
import removeTokenId from '@/utils/removeTokenId';
import { processNumberValue } from '@/utils/processNumberValue';
import { appendTypeToToken } from '../tokenType';
import { keysFor, TokenFormatOptions } from './keys';

export function groupTypePath(name: string, level: number, format: TokenFormatOptions) {
  const key = keysFor(format).tokenTypeKey;
  return level > 1 && name.includes('.') ? `${name.split('.', level - 1).join('.')}.${key}` : key;
}

export function reorderDeprecatedLast(token: Record<string, unknown>) {
  if ('$deprecated' in token) {
    const deprecated = token.$deprecated;
    delete token.$deprecated;
    token.$deprecated = deprecated;
  }
}

export type WriteOptions = {
  format: TokenFormatOptions;
  keepIds: boolean;
  target: 'editor' | 'remote';
  groups?: GroupInfo[];
};

export function addGroupFields(result: Record<string, unknown>, groups: GroupInfo[] | undefined, format: TokenFormatOptions, parent?: string) {
  const { tokenTypeKey } = keysFor(format);
  for (const { path, fields } of groups ?? []) {
    const { $type, ...meta } = fields;
    if ($type) meta[tokenTypeKey] = $type;
    const destination = [parent, path].filter(Boolean).join('.');
    if (destination) set(result, destination, meta, { merge: true });
    else Object.assign(result, meta);
  }
}

export function writeTokenSet(tokens: AnyTokenList, {
  format, keepIds, target, groups,
}: WriteOptions) {
  const result: AnyTokenSet<false> = {};
  const { tokenTypeKey, tokenValueKey, tokenDescriptionKey } = keysFor(format);
  for (const token of tokens) {
    const { name, ...fields } = removeTokenId(appendTypeToToken(token), !keepIds);
    const output: Record<string, unknown> = { ...fields };
    const {
      type, value, description, inheritTypeLevel,
    } = fields;
    if (inheritTypeLevel) {
      set(result, groupTypePath(name, inheritTypeLevel, format), type);
      delete output.inheritTypeLevel;
      delete output.type;
    } else {
      output[tokenTypeKey] = type;
    }
    // The editor normalizes numeric strings. Remote JSON retains the author's representation.
    output[tokenValueKey] = target === 'editor' && type === TokenTypes.NUMBER ? processNumberValue(value) : value;
    if (description !== undefined) output[tokenDescriptionKey] = description;
    if (format === TokenFormatOptions.DTCG) {
      delete output.type;
      delete output.value;
      delete output.description;
    }
    reorderDeprecatedLast(output);
    set(result, name, output, { merge: true });
  }
  addGroupFields(result, groups, format);
  return result;
}
