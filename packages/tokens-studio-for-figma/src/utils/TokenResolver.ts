import { SingleToken } from '@/types/tokens';
import { TokenMap } from '../types/TokenMap';

import { AliasRegex } from '@/constants/AliasRegex';
import { checkAndEvaluateMath } from './math';
import { convertToRgb } from './color';
import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { convertModifiedColorToHex } from './convertModifiedColorToHex';
import { getPathName } from './getPathName';
import { ResolveTokenValuesResult } from './tokenHelpers';

// Non-global alias test regex so `.test()` never mutates `lastIndex`
const ALIAS_TEST_REGEX = /\{((?:[^{}]|{[^{}]*})*)\}|(?:\$([^\s,]+\w))/;
const EXPONENTIAL_REGEX = /^[+-]?\d*\.?\d+([eE][+-]?\d+)?$/;
const NUMERIC_REGEX = /^[+-]?\d*\.?\d+$/;
// Needs to be more than a single zero otherwise "0" will get evaluated incorrectly
const ALL_ZEROS_REGEX = /^00+$/;
const LEADING_ZEROS_REGEX = /^0+[1-9]\d*$/;

function hasAliasInString(str: string): boolean {
  if (str.indexOf('{') === -1 && str.indexOf('$') === -1) {
    return false;
  }
  return ALIAS_TEST_REGEX.test(str);
}

// Fast recursive check for unresolved alias syntax in composite values
// (replaces serializing entire objects via js-yaml `dump()`).
function hasAliasReference(value: unknown): boolean {
  if (typeof value === 'string') {
    return hasAliasInString(value);
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      if (hasAliasReference(value[i])) {
        return true;
      }
    }
    return false;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (hasAliasInString(key) || hasAliasReference(record[key])) {
        return true;
      }
    }
  }
  return false;
}

class TokenResolver {
  public tokens: SingleToken[];

  public tokenMap: TokenMap;

  public memo: Map<string, ResolveTokenValuesResult>;

  constructor(tokens: SingleToken[]) {
    this.tokens = tokens;
    this.tokenMap = new Map();
    this.memo = new Map();

    this.populateTokenMap();
  }

  // Set tokens and populate token map
  private populateTokenMap(): void {
    for (const token of this.tokens) {
      this.tokenMap.set(token.name, token);
    }
  }

  // When we get new tokens, we need to update the token map
  public setTokens(tokens: SingleToken[]): ResolveTokenValuesResult[] {
    this.tokens = tokens;
    this.tokenMap = new Map();
    this.memo = new Map();
    this.populateTokenMap();

    return this.resolveTokenValues();
  }

  // Initial function to iterate over all tokens and resolve references
  public resolveTokenValues(): ResolveTokenValuesResult[] {
    const resolvedTokens: ResolveTokenValuesResult[] = [];

    for (const token of this.tokens) {
      const resolvedValue = this.resolveReferences(token);
      if (typeof resolvedValue.value === 'string' && hasAliasInString(resolvedValue.value)) {
        resolvedValue.failedToResolve = true;
      }
      resolvedTokens.push({
        ...resolvedValue,
        rawValue: token.value,
      } as ResolveTokenValuesResult);
    }

    return resolvedTokens;
  }

  private isExponentialAndZero(str: string): boolean {
    if (str.length === 0) return false;
    const first = str.charCodeAt(0);
    // Must start with '0'-'9', '+', '-', or '.'
    if (!((first >= 48 && first <= 57) || first === 43 || first === 45 || first === 46)) {
      return false;
    }

    return (EXPONENTIAL_REGEX.test(str) && !NUMERIC_REGEX.test(str))
      || ALL_ZEROS_REGEX.test(str)
      || LEADING_ZEROS_REGEX.test(str);
  }

  // When we resolve references, we also need to calculate the value of the token, meaning color and math transformations
  private calculateTokenValue(token: SingleToken, resolvedReferences: Set<string> = new Set()): SingleToken['value'] | undefined {
    // Calculations only happen on strings.
    if (typeof token.value === 'string') {
      // Tuple-shaped values (like a cubicBezier "0.4, 0, 0.2, 1") are now
      // handled inside checkAndEvaluateMath — no per-type guard needed.
      const couldBeNumberValue = !this.isExponentialAndZero(token.value)
        ? checkAndEvaluateMath(token.value)
        : token.value;

      // if it's a number, we don't need to do anything else and can return it
      if (typeof couldBeNumberValue === 'number') {
        return couldBeNumberValue as SingleToken['value'];
      }

      // Transform non-conform colors such as rgba({color}, 0.5) to hex
      const rgbColor = convertToRgb(couldBeNumberValue);

      // If we have a color modifier, we need to apply it. As we need chained resolution to happen, this needs to be done here.
      if (typeof token === 'object' && token?.$extensions?.['studio.tokens']?.modify && rgbColor) {
        if (token?.$extensions?.['studio.tokens']?.modify?.type === ColorModifierTypes.MIX) {
          // As we support references in color modifiers, we need to resolve them.
          return convertModifiedColorToHex(rgbColor, {
            ...token.$extensions?.['studio.tokens']?.modify,
            value: String(this.resolveReferences({ value: token?.$extensions?.['studio.tokens']?.modify?.value } as SingleToken, resolvedReferences)?.value),
            color: String(this.resolveReferences({ value: token?.$extensions?.['studio.tokens']?.modify?.color } as SingleToken, resolvedReferences)?.value) ?? undefined,
          });
        }

        return convertModifiedColorToHex(rgbColor, {
          ...token.$extensions?.['studio.tokens']?.modify,
          value: String(this.resolveReferences({ value: token?.$extensions?.['studio.tokens']?.modify?.value } as SingleToken, resolvedReferences)?.value),
        });
      }
      // If we don't have a color modifier, we can just return the color
      return rgbColor;
    }

    // If it's not a string we just return the value.
    return token.value;
  }

  public resolveReferences(token: SingleToken, resolvedReferences: Set<string> = new Set()): ResolveTokenValuesResult {
    // We use the name as the memo key, if it exists
    const memoKey = token.name || undefined;

    // If we have a cache hit, we can return it
    if (memoKey && this.memo.has(memoKey)) {
      const cacheResult = this.memo.get(memoKey);
      if (cacheResult) {
        return cacheResult;
      }
    }

    let foundToken;

    // For strings, we need to check if there are any references, as those can only occur in strings
    if (typeof token.value === 'string') {
      const references = hasAliasInString(token.value)
        ? (token.value.match(AliasRegex) || [])
        : [];

      let finalValue: SingleToken['value'] = token.value;
      let resolvedValueWithReferences: SingleToken['value'] | undefined;

      // Resolve every reference, there could be more than 1, as in "{color.primary} {color.secondary}"
      for (const reference of references) {
        const path = getPathName(reference);

        // We need to avoid circular references, so we check if we already resolved this reference
        if (resolvedReferences.has(path)) {
          return {
            ...token,
            rawValue: token.value,
            failedToResolve: true,
          } as ResolveTokenValuesResult;
        }

        // Users can nest references, so we need to make sure to resolve any nested references first.
        let resolvedPath = path;
        const visitedNestedTokens = new Set<string>(resolvedReferences);
        if (memoKey) {
          visitedNestedTokens.add(memoKey);
        }

        // As long as we have matches, we need to resolve them. This is needed for multiple levels of nesting. Performance will suffer, but that's the user's choice.
        while (hasAliasInString(resolvedPath)) {
          const match = resolvedPath.match(AliasRegex);
          const nestedTokenName = getPathName(match![0]);
          if (visitedNestedTokens.has(nestedTokenName)) {
            return {
              ...token,
              rawValue: token.value,
              failedToResolve: true,
            } as ResolveTokenValuesResult;
          }
          visitedNestedTokens.add(nestedTokenName);
          const nestedToken = this.tokenMap.get(nestedTokenName);

          if (nestedToken && nestedToken.value) {
            const resolvedNestedToken = this.memo.get(nestedTokenName)
              ?? this.resolveReferences(
                nestedToken.name === nestedTokenName ? nestedToken : { ...nestedToken, name: nestedTokenName } as SingleToken,
                new Set(visitedNestedTokens),
              );

            if (typeof resolvedNestedToken.value === 'string' || typeof resolvedNestedToken.value === 'number') {
              const resolvedNestedValue = String(resolvedNestedToken.value);
              if (hasAliasInString(resolvedNestedValue)) {
                break;
              }
              resolvedPath = resolvedPath.replace(match![0], resolvedNestedValue);
            } else {
              break;
            }
          } else {
            break;
          }
        }

        if (resolvedPath !== path && resolvedReferences.has(resolvedPath)) {
          return {
            ...token,
            rawValue: token.value,
            failedToResolve: true,
          } as ResolveTokenValuesResult;
        }

        // We have the special case of deep references where we can reference the .fontFamily property of a typography token.
        // For that case, we need to split the path and get the last part, which might be the property name.
        // However, it might not be. If we have a token called "color.primary" and we reference "color.primary.fontFamily", we need to check if "color.primary" exists. If it does, we prefer to return that one.
        // If it doesn't it might be a composite token where we want to return the atomic property
        foundToken = this.tokenMap.get(resolvedPath);

        if (foundToken) {
          // For composite tokens that are being referenced, we need to store the value of the found token so that we have something between raw value of a string and the final resolved token
          if (typeof token.value === 'string' && (typeof foundToken.value === 'object' || Array.isArray(foundToken.value))) {
            resolvedValueWithReferences = foundToken.value;
          }
          // Check memo before cloning resolvedReferences Set or foundToken object
          let resolvedTokenValue = this.memo.get(resolvedPath);
          if (!resolvedTokenValue) {
            // We add the already resolved references to the new set, so we can check for circular references
            const newResolvedReferences = new Set(resolvedReferences);
            newResolvedReferences.add(resolvedPath);
            // We initiate a new resolveReferences call, as we need to resolve the references of the reference
            resolvedTokenValue = this.resolveReferences(
              foundToken.name === resolvedPath ? foundToken : { ...foundToken, name: resolvedPath } as SingleToken,
              newResolvedReferences,
            );
          }
          if (resolvedTokenValue.resolvedValueWithReferences) {
            resolvedValueWithReferences = resolvedTokenValue.resolvedValueWithReferences;
          }

          // We weren't able to resolve the reference, so we return the token as is, but mark it as failed to resolve
          if (resolvedTokenValue.value === undefined) {
            return {
              ...token, value: token.value, rawValue: token.value, failedToResolve: true,
            } as ResolveTokenValuesResult;
          }

          // We replace the reference with the resolved value if needed
          if (typeof finalValue === 'string' && (typeof resolvedTokenValue.value === 'string' || typeof resolvedTokenValue.value === 'number')) {
            finalValue = finalValue.replace(reference, String(resolvedTokenValue.value));
          } else if (resolvedTokenValue.value !== undefined) {
            finalValue = resolvedTokenValue.value;
          }
        } else {
          // If we didn't find a value, we need to check if we have a composite token
          const lastDotIdx = resolvedPath.lastIndexOf('.');
          const tokenNameWithoutLastPart = lastDotIdx >= 0 ? resolvedPath.slice(0, lastDotIdx) : '';
          const propertyName = lastDotIdx >= 0 ? resolvedPath.slice(lastDotIdx + 1) : resolvedPath;
          const tokenValueWithoutProperty = this.tokenMap.get(tokenNameWithoutLastPart)?.value;
          if (tokenValueWithoutProperty && Object.prototype.hasOwnProperty.call(tokenValueWithoutProperty, propertyName)) {
            const propertyTokenValue = (tokenValueWithoutProperty as Record<string, unknown>)[propertyName];
            const parsedValue = this.calculateTokenValue({ value: propertyTokenValue } as SingleToken, resolvedReferences);

            if (parsedValue === undefined) {
              finalValue = token.value;
            } else {
              finalValue = (typeof finalValue === 'string' && (typeof parsedValue === 'string' || typeof parsedValue === 'number')) ? finalValue.replace(reference, String(parsedValue)) : parsedValue;
            }
          } else {
            // Otherwise, we return the token as is, but mark it as failed to resolve.
            // Memoize missing-target failures so broken alias DAGs stay O(V) instead of O(2^D).
            const failedResult = {
              ...token, value: token.value, rawValue: token.value, failedToResolve: true,
            } as ResolveTokenValuesResult;
            if (typeof memoKey === 'string') {
              this.memo.set(memoKey, failedResult);
            }
            return failedResult;
          }
        }
      }

      let resolvedToken: ResolveTokenValuesResult;
      // When we have a string or number, we need to check if it's a valid token value.
      if (typeof finalValue === 'number' || (typeof finalValue === 'string' && !hasAliasInString(finalValue))) {
        // We need to calculate the value of the token, as it might be a color or math transformation
        // eslint-disable-next-line @typescript-eslint/no-use-before-define
        const calculated = this.calculateTokenValue(
          finalValue === token.value ? token : { ...token, value: finalValue } as SingleToken,
          resolvedReferences,
        );
        if (calculated === undefined) {
          resolvedToken = token;
        } else {
          resolvedToken = { ...token, value: calculated } as ResolveTokenValuesResult;
        }
      } else {
        // If it's not, check whether any nested property/item still has unresolved alias syntax
        const hasFailingReferences = hasAliasReference(finalValue);

        // We combine the values, add the failing reference indicator.
        // Also, if the originating reference is a string but the resolved value is a composite, we need to add the specific value of the composite token
        // This is needed for cases like border tokens referencing other border tokens where we want to return the raw value of the border color so we can assign styles or variables.
        resolvedToken = {
          ...token, value: finalValue, rawValue: token.value, ...(hasFailingReferences ? { failedToResolve: true } : {}), ...(typeof resolvedValueWithReferences !== 'undefined' ? { resolvedValueWithReferences } : {}),
        } as ResolveTokenValuesResult;
      }

      // When we have a string, we store the result in cache
      if (typeof memoKey === 'string') {
        this.memo.set(memoKey, resolvedToken);
      }

      // And then return it
      return resolvedToken as ResolveTokenValuesResult;
    }

    // Shadow tokens can be of type array, so we need to resolve those too
    if (Array.isArray(token.value)) {
      const resolvedArray: any[] = [];

      let failedToResolve = false;
      for (const item of token.value) {
        // We resolve each individual item, as it might be a reference
        const resolvedItem = this.resolveReferences({ value: item } as SingleToken, resolvedReferences);
        if (resolvedItem.failedToResolve) {
          failedToResolve = true;
        }

        resolvedArray.push(resolvedItem.value);
      }

      // We bring back the resolved array into the token object, and set failedToResolve on the token if needed
      const resolvedToken = {
        ...token, value: resolvedArray, rawValue: token.value, ...(failedToResolve ? { failedToResolve } : {}),
      } as ResolveTokenValuesResult;
      // We save back to cache
      if (typeof memoKey === 'string') {
        this.memo.set(memoKey, resolvedToken);
      }

      resolvedToken.resolvedValueWithReferences = token.value;

      return resolvedToken;
    }

    // If we have an object (typography, border, shadow, compositions), we need to resolve each property
    if (typeof token.value === 'object' && token.value !== null) {
      const resolvedObject: { [key: string]: any } = {};

      let failedToResolve = false;
      for (const key of Object.keys(token.value)) {
        if (Object.prototype.hasOwnProperty.call(token.value, key)) {
          const propertyTokenValue = (token.value as Record<string, unknown>)[key];
          const resolvedValue = this.resolveReferences({ value: propertyTokenValue } as SingleToken, resolvedReferences);

          if (resolvedValue.failedToResolve) {
            failedToResolve = true;
          }
          // Note: This is technically incorrect. We should not be expecting this, but we need to mark those tokens that are referencing an object even though they should be expecting a string as invalid, e only have failedToResolve today. See https://github.com/tokens-studio/figma-plugin/issues/2450
          if (typeof resolvedValue.value === 'object' && key in resolvedValue.value) {
            failedToResolve = true;
          }
          resolvedObject[key] = resolvedValue.value;
        }
      }

      const resolvedToken = { ...token, value: resolvedObject, ...(failedToResolve ? { failedToResolve } : {}) } as ResolveTokenValuesResult;
      // If we have a value, we set it back to cache
      if (typeof memoKey === 'string') {
        this.memo.set(memoKey, resolvedToken);
      }

      // For all composite tokens we add the resolved value with references to the token.
      // technically for composites this is not needed, but then we can rely on this one property to contain the original value
      resolvedToken.resolvedValueWithReferences = token.value;

      return resolvedToken;
    }

    return token;
  }

  public get(tokenName: string): SingleToken | undefined {
    return this.tokenMap.get(tokenName);
  }
}

const defaultTokenResolver = new TokenResolver([]);

export { TokenResolver, defaultTokenResolver };
