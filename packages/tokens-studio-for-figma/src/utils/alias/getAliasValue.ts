import { getRootReferences, findReferences } from '../findReferences';
import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { TokenTypes } from '@/constants/TokenTypes';
import { SingleToken } from '@/types/tokens';
import {
  TokenBorderValue, TokenBoxshadowValue, TokenTypographyValue, TokenMotionValue,
} from '@/types/values';
import { convertToRgb } from '../color';
import { convertModifiedColorToHex } from '../convertModifiedColorToHex';

import { isSingleTokenValueObject } from '../is';
import { checkAndEvaluateMath } from '../math';
import { checkIfAlias } from './checkIfAlias';
import { isSingleInternalTokenValueObject } from '../is/isSingleInternalTokenValueObject';

type TokenNameNodeType = string | undefined;

type TokenLookup = SingleToken[] | ReadonlyMap<string, SingleToken>;

const EMPTY_TOKEN_MAP: ReadonlyMap<string, SingleToken> = new Map();
const tokenMapCache = new WeakMap<SingleToken[], { length: number; map: Map<string, SingleToken> }>();

function getTokenLookupMap(tokens: TokenLookup): ReadonlyMap<string, SingleToken> {
  if (tokens instanceof Map) {
    return tokens;
  }
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return EMPTY_TOKEN_MAP;
  }
  const cached = tokenMapCache.get(tokens);
  if (cached && cached.length === tokens.length) {
    return cached.map;
  }
  const map = new Map<string, SingleToken>();
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token && !map.has(token.name)) {
      map.set(token.name, token);
    }
  }
  tokenMapCache.set(tokens, { length: tokens.length, map });
  return map;
}

function getReturnedValue(token: SingleToken | string | number) {
  if (
    typeof token === 'object'
    && typeof token.value === 'object'
    && (token?.type === TokenTypes.BOX_SHADOW
      || token?.type === TokenTypes.TYPOGRAPHY
      || token?.type === TokenTypes.BORDER
      || token?.type === TokenTypes.MOTION)
  ) {
    return token.value;
  }
  if (isSingleInternalTokenValueObject(token)) {
    return token.value.toString();
  }
  return token.toString();
}

function replaceAliasWithResolvedReference(
  token: string | TokenTypographyValue | TokenBoxshadowValue | TokenBoxshadowValue[] | TokenBorderValue | TokenMotionValue | null,
  reference: string,
  resolvedReference: string | number | TokenBoxshadowValue | TokenBoxshadowValue[] | Record<string, unknown> | null,
) {
  if (typeof resolvedReference === 'object') {
    return resolvedReference;
  }
  if (token && (typeof token === 'string' || typeof token === 'number')) {
    const stringValue = String(resolvedReference);
    const resolved = checkAndEvaluateMath(stringValue);
    return token.replace(reference, String(resolved));
  }
  return token;
}

export function getAliasValue(
  token: SingleToken | string | number,
  tokens: TokenLookup = [],
  isResolved: boolean = true,
  previousCount: number = 0,
): string | number | TokenTypographyValue | TokenBoxshadowValue | TokenBorderValue | TokenMotionValue | Array<TokenBoxshadowValue> | null {
  let returnedValue: ReturnType<typeof getReturnedValue> | null = getReturnedValue(token);
  try {
    const tokenReferences: string[] | null = typeof returnedValue === 'string' ? getRootReferences(returnedValue) : null;
    if (tokenReferences?.length) {
      const tokensMap = getTokenLookupMap(tokens);
      const resolvedReferences = Array.from(tokenReferences).map((ref) => {
        if (ref.length > 1) {
          let nameToLookFor: string;
          if (ref.startsWith('{')) {
            nameToLookFor = ref.slice(1, ref.length - 1);
          } else {
            nameToLookFor = ref.substring(1);
          }
          if ((typeof token === 'object' && nameToLookFor === token.name) || nameToLookFor === token) {
            return isSingleTokenValueObject(token) ? token.value.toString() : token.toString();
          }
          const nameToLookForReferences = getRootReferences(nameToLookFor);
          if (nameToLookForReferences?.length) {
            nameToLookFor = String(getAliasValue(nameToLookFor, tokensMap, isResolved, previousCount));
          }

          const tokenAliasSplitted = nameToLookFor.split('.');
          const tokenAliasSplittedLast: TokenNameNodeType = tokenAliasSplitted.pop();
          const tokenAliasLastExcluded = tokenAliasSplitted.join('.');
          const tokenAliasSplittedLastPrevious: number = Number(tokenAliasSplitted.pop());
          const tokenAliasLastPreviousExcluded = tokenAliasSplitted.join('.');
          const foundToken = tokensMap.get(nameToLookFor)
            ?? (tokenAliasLastExcluded ? tokensMap.get(tokenAliasLastExcluded) : undefined)
            ?? (tokenAliasLastPreviousExcluded ? tokensMap.get(tokenAliasLastPreviousExcluded) : undefined);

          if (foundToken?.name === nameToLookFor) {
            return getAliasValue(foundToken, tokensMap, isResolved, previousCount);
          }

          if (
            !!tokenAliasSplittedLast
            && foundToken?.name === tokenAliasLastExcluded
            && foundToken.value?.hasOwnProperty(tokenAliasSplittedLast)
          ) {
            const { value } = foundToken;
            if (typeof value === 'object' && !Array.isArray(value)) {
              const resolvedValue = value[tokenAliasSplittedLast as keyof typeof value] as string | number;
              return getAliasValue(resolvedValue, tokensMap, isResolved, previousCount);
            }
          }

          if (
            tokenAliasSplittedLastPrevious !== undefined
            && !!tokenAliasSplittedLast
            && foundToken?.name === tokenAliasLastPreviousExcluded
            && Array.isArray(foundToken?.rawValue)
            && !!foundToken?.rawValue[tokenAliasSplittedLastPrevious]
            && foundToken?.rawValue[tokenAliasSplittedLastPrevious].hasOwnProperty(tokenAliasSplittedLast)
          ) {
            const rawValueEntry = foundToken?.rawValue[tokenAliasSplittedLastPrevious];
            return getAliasValue(
              rawValueEntry[tokenAliasSplittedLast as keyof typeof rawValueEntry] || tokenAliasSplittedLastPrevious,
              tokensMap,
              isResolved,
              previousCount,
            );
          }
        }
        return ref;
      });

      tokenReferences.forEach((reference, index) => {
        const resolvedReference = resolvedReferences[index];
        returnedValue = replaceAliasWithResolvedReference(returnedValue, reference, resolvedReference);
      });

      if (returnedValue === 'null') {
        returnedValue = null;
      }
    }
    if (returnedValue && typeof returnedValue === 'string') {
      const remainingReferences = findReferences(returnedValue);
      if (!remainingReferences) {
        const couldBeNumberValue = checkAndEvaluateMath(returnedValue);
        if (typeof couldBeNumberValue === 'number') return couldBeNumberValue;
        const rgbColor = convertToRgb(couldBeNumberValue);
        if (
          typeof token !== 'string'
          && typeof token !== 'number'
          && token?.$extensions?.['studio.tokens']?.modify
          && rgbColor
          && !isResolved
          && previousCount === 0
        ) {
          const tokensMap = getTokenLookupMap(tokens);
          if (
            token?.$extensions?.['studio.tokens']?.modify?.type === ColorModifierTypes.MIX
            && checkIfAlias(token?.$extensions?.['studio.tokens']?.modify?.color)
          ) {
            return convertModifiedColorToHex(rgbColor, {
              ...token.$extensions?.['studio.tokens']?.modify,
              value: String(getAliasValue(token?.$extensions?.['studio.tokens']?.modify?.value, tokensMap)),
              color:
                String(
                  getAliasValue(
                    token?.$extensions?.['studio.tokens']?.modify?.color,
                    tokensMap,
                    isResolved,
                    previousCount,
                  ),
                ) ?? '',
            });
          }
          return convertModifiedColorToHex(rgbColor, {
            ...token.$extensions?.['studio.tokens']?.modify,
            value: String(
              getAliasValue(token?.$extensions?.['studio.tokens']?.modify?.value, tokensMap, isResolved, previousCount),
            ),
          });
        }
        return rgbColor;
      }
    }
  } catch (err) {
    console.log(`Error getting alias value of ${JSON.stringify(token, null, 2)}`, tokens);
    return null;
  }

  if (returnedValue && typeof returnedValue === 'string') {
    return checkAndEvaluateMath(returnedValue);
  }
  return returnedValue;
}
