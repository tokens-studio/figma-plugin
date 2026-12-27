import type { AnyTokenList, SingleToken } from '@/types/tokens';
import { normalizeTokenType } from '@/utils/tokensStudio/normalizeTokenType';
import { detectTokenFormat, TokenFormatOptions } from './keys';
import { GroupInfo, readTokenSet } from './read';
import { writeTokenSet, WriteOptions } from './write';

export type TokenSets = Record<string, AnyTokenList>;

export type DocumentGroups = Record<string, GroupInfo[]>;

export type DocumentSettings = { groups?: DocumentGroups; formats?: Record<string, TokenFormatOptions> };

export function documentSettings({ groups, formats }: DocumentSettings) {
  return {
    ...(groups && Object.keys(groups).length && { groups }),
    ...(formats && Object.keys(formats).length && { formats }),
  };
}

// A uniform document only needs the original project-wide format. Keep the
// per-set choices when a project contains both Legacy and DTCG files.
export function sourceSettings({ groups, formats }: TokenDocument) {
  const detected = Object.values(formats);
  return {
    ...documentSettings({ groups, formats: new Set(detected).size > 1 ? formats : undefined }),
    ...(detected.length && { tokenFormat: detected[detected.length - 1] }),
  };
}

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
  fallback = TokenFormatOptions.DTCG,
) {
  return Object.fromEntries(Object.entries(sets).map(([name, list]) => [
    name,
    writeTokenSet(list, {
      format: format ?? formats[name] ?? fallback, target, keepIds, groups: groups?.[name],
    }),
  ]));
}
