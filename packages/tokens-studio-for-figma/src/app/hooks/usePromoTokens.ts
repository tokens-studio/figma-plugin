import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { themesListSelector, tokensSelector } from '@/selectors';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { mergeTokenGroups } from '@/utils/tokenHelpers';
import { TokenResolver } from '@/utils/TokenResolver';
import type { PromoToken } from '@/utils/studioPromo/types';

// Every token in the file, resolved with all sets on, so a set that happens to be off doesn't look broken.
// Resolving a large file takes a moment: use this only in surfaces the user opened.
export function usePromoTokens() {
  const tokens = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);

  return useMemo(() => {
    const setNames = Object.keys(tokens);
    const allSets = Object.fromEntries(setNames.map((name) => [name, TokenSetStatus.ENABLED]));
    const resolver = new TokenResolver([]);
    return {
      tokens: resolver.setTokens(mergeTokenGroups(tokens, allSets)) as PromoToken[],
      setCount: setNames.length,
      themeCount: themes.length,
      themeGroupCount: new Set(themes.map((theme) => theme.group ?? '')).size,
    };
  }, [tokens, themes]);
}
