import set from 'set-value';
import extend from 'just-extend';
import { transformName } from '@/core/tokenType';
import tokenTypes from '../../config/tokenType.defs.json';
import { DeepKeyTokenMap, SingleToken, TokenTypeSchema } from '@/types/tokens';
import { TokenTypes } from '@/constants/TokenTypes';

type CreateTokensObjectResult = Partial<Record<TokenTypes, {
  values: DeepKeyTokenMap
}>>;

export { transformName, appendTypeToToken } from '@/core/tokenType';

// Creates a tokens object so that tokens are displayed in groups in the UI.
export function createTokensObject(tokens: (Omit<SingleToken, 'type'> & { type?: TokenTypes; })[], tokenFilter = '') {
  if (tokens.length > 0) {
    const obj = tokens.reduce<CreateTokensObjectResult>((acc, cur) => {
      let hasSubstring:boolean = false;
      try {
        hasSubstring = cur.name?.toLowerCase().search(tokenFilter?.toLowerCase()) >= 0;
      } catch {
        hasSubstring = cur.name?.indexOf(tokenFilter) >= 0;
      }
      if (tokenFilter === '' || hasSubstring) {
        const propToSet = cur.type ? cur.type : transformName(cur.name.split('.').slice(0, 1).toString());

        if (!acc[propToSet]?.values) {
          acc[propToSet] = { values: {} };
        }

        // we can use ! here because in the previous block we are ensuring
        // the values object exists
        set(acc[propToSet]!.values, cur.name, extend(true, {}, cur) as SingleToken);
      }
      return acc;
    }, {});
    return obj;
  }
  return {};
}

// Takes an array of tokens, transforms them into
// an object and merges that with values we require for the UI
export function mappedTokens(tokens: SingleToken[], tokenFilter: string) {
  const tokenObj = extend(true, {}, tokenTypes) as Record<
  TokenTypes,
  TokenTypeSchema & { values: DeepKeyTokenMap }
  >;
  const tokenObjects = createTokensObject(tokens, tokenFilter);

  Object.entries(tokenObjects).forEach(([key, group]) => {
    tokenObj[key as TokenTypes] = {
      ...(tokenObj[key as TokenTypes] ?? {}),
      values: group.values,
    };
  });

  return Object.entries(tokenObj);
}
