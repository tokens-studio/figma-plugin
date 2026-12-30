import compact from 'just-compact';
import type { ThemeObjectsList } from '@/types';
import type { AnyTokenList, SingleToken } from '@/types/tokens';
import removeTokenId from './removeTokenId';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';

export type LastSyncedState =
  [Record<string, AnyTokenList>]
  | [Record<string, AnyTokenList>, ThemeObjectsList];

function needsIdRemoval(token: SingleToken): boolean {
  const ext = token.$extensions as Record<string, unknown> | undefined;
  if (!ext) return false;
  if (ext.id) return true;
  const studio = ext['studio.tokens'] as Record<string, unknown> | undefined;
  if (studio && (typeof studio !== 'object' || 'id' in studio || Object.keys(studio).length === 0)) {
    return true;
  }
  return Object.keys(ext).length === 0;
}

function stripTokenIdsForComparison(tokens: Record<string, AnyTokenList>): Record<string, AnyTokenList> {
  let result: Record<string, AnyTokenList> | null = null;
  const keys = Object.keys(tokens);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const list = tokens[key];
    let clonedList: AnyTokenList | null = null;
    for (let j = 0; j < list.length; j += 1) {
      const token = list[j];
      if (needsIdRemoval(token)) {
        if (!clonedList) {
          clonedList = list.slice(0, j);
        }
        clonedList.push(removeTokenId(token, true));
      } else if (clonedList) {
        clonedList.push(token);
      }
    }
    if (clonedList) {
      if (!result) {
        result = {};
        for (let k = 0; k < i; k += 1) {
          result[keys[k]] = tokens[keys[k]];
        }
      }
      result[key] = clonedList;
    } else if (result) {
      result[key] = list;
    }
  }
  return result ?? tokens;
}

export function compareLastSyncedState(
  tokens: Record<string, AnyTokenList>,
  themes: ThemeObjectsList,
  lastSyncedState: string,
  format: TokenFormatOptions,
) {
  // Formatted state is always a JSON array string produced by JSON.stringify(..., null, 2),
  // so any non-string or value not starting with '[' cannot match.
  if (typeof lastSyncedState !== 'string' || lastSyncedState.length === 0 || lastSyncedState[0] !== '[') {
    return false;
  }

  const formattedCurrentState = JSON.stringify(
    compact([stripTokenIdsForComparison(tokens), themes, format]),
    null,
    2,
  );

  return lastSyncedState === formattedCurrentState;
}
