import { TokenTypes } from '@/constants/TokenTypes';
import { ThemeObjectsList } from '../ThemeObjectsList';
import { AnyTokenList, SingleToken } from '../tokens';
import { UsedTokenSetsMap } from '../UsedTokenSetsMap';

type ShallowTokenMap = Record<string, SingleToken<false>>;
type DeepTokenMap = Record<string, Record<string, SingleToken<false>>>;
export type SetTokenDataPayload = {
  values:
  SingleToken[]
  | Record<string, AnyTokenList>
  | Record<string, Partial<Record<TokenTypes, ShallowTokenMap | DeepTokenMap>>>
  themes?: ThemeObjectsList
  activeTheme?: Record<string, string>
  shouldUpdate?: boolean;
  usedTokenSet?: UsedTokenSetsMap | null
  hasChangedRemote?: boolean
  /**
   * `activeTheme` and `usedTokenSet` are the selection saved for these tokens, in the file or in the open plugin,
   * not one left over from other tokens. Sets switched on with no theme active are then kept as chosen by hand.
   */
  restoresSelection?: boolean
  /** Theme groups that stay without an active theme, because the user left them empty. */
  emptyGroupsToKeep?: string[]
};
