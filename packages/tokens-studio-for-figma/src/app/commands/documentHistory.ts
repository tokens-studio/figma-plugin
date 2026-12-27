import type { TokenState } from '../store/models/tokenState';
import { isEqual } from '@/utils/isEqual';

const fields = ['tokens', 'themes', 'groups', 'formats', 'tokenFormat', 'tokenSetMetadata',
  'activeTheme', 'usedTokenSet', 'activeTokenSet'] as const;
export type DocumentPatch = Partial<Pick<TokenState, typeof fields[number]>>;

export function documentHistory(previous: TokenState, current: TokenState, includeRows: boolean) {
  const keys = fields.filter((key) => (includeRows || key !== 'tokens') && !isEqual(previous[key], current[key]));
  if (!keys.length) return undefined;
  const pick = (state: TokenState): DocumentPatch => Object.fromEntries(keys.map((key) => [key, state[key]]));
  const before = pick(previous);
  const after = pick(current);
  return (state: TokenState, undo: boolean) => {
    const expected = undo ? after : before;
    if (!keys.every((key) => isEqual(state[key], expected[key]))) return undefined;
    return undo ? before : after;
  };
}
