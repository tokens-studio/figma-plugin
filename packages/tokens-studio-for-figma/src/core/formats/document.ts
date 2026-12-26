import type { AnyTokenList, SingleToken } from '@/types/tokens';
import { normalizeTokenType } from '@/utils/tokensStudio/normalizeTokenType';
import { detectTokenFormat, TokenFormatOptions } from './keys';
import { GroupInfo, readTokenSet } from './read';
import { writeTokenSet, WriteOptions } from './write';

export type TokenSets = Record<string, AnyTokenList>;

export type DocumentGroups = Record<string, GroupInfo[]>;

export type TokenDocument = {
  sets: TokenSets;
  groups?: DocumentGroups;
  formats: Record<string, TokenFormatOptions>;
};

export function readDocument(input: Record<string, unknown> | AnyTokenList, normalize = false): TokenDocument {
  const groups = Array.isArray(input) ? { global: input } : input;
  const metadata: [string, GroupInfo[]][] = [];
  const formats: [string, TokenFormatOptions][] = [];
  const sets: [string, AnyTokenList][] = [];
  for (const [name, group] of Object.entries(groups)) {
    if (Array.isArray(group)) {
      const list = normalize
        ? group.map((token) => ({ ...token, type: normalizeTokenType(token.type) } as SingleToken))
        : group;
      sets.push([name, list]);
    } else if (group && typeof group === 'object') {
      const format = detectTokenFormat(group);
      formats.push([name, format]);
      const info: GroupInfo[] = [];
      sets.push([name, readTokenSet(group, format, normalize, info)]);
      if (info.length) metadata.push([name, info]);
    }
  }
  return {
    sets: Object.fromEntries(sets),
    formats: Object.fromEntries(formats),
    ...(metadata.length && { groups: Object.fromEntries(metadata) }),
  };
}

export function writeDocument(
  { sets, formats, groups }: TokenDocument,
  { format, target = 'remote', keepIds = true }: Partial<Omit<WriteOptions, 'groups'>> = {},
) {
  return Object.fromEntries(Object.entries(sets).map(([name, list]) => [
    name,
    writeTokenSet(list, {
      format: format ?? formats[name] ?? TokenFormatOptions.DTCG, target, keepIds, groups: groups?.[name],
    }),
  ]));
}
