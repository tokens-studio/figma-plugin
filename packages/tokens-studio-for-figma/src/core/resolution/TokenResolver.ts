import { dump } from 'js-yaml';
import { SingleToken } from '@/types/tokens';
import { TokenMap } from '@/types/TokenMap';

import { AliasRegex } from '@/constants/AliasRegex';
import { checkAndEvaluateMath } from '@/utils/math';
import { convertToRgb } from '@/utils/color/convertToRgb';
import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { convertModifiedColorToHex } from '@/utils/convertModifiedColorToHex';
import { getPathName } from '@/utils/getPathName';
import type { ResolveTokenValuesResult } from '../themes';
import { Dependencies } from './Dependencies';

const containsAlias = new RegExp(AliasRegex.source);

export class TokenResolver {
  private owner?: string;

  private fingerprints = new Map<string, string>();

  private active = new Set<string>();

  public dependencies = new Dependencies();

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

  public setTokens(tokens: SingleToken[]): ResolveTokenValuesResult[] {
    this.tokens = tokens;
    this.tokenMap = new Map();
    this.memo.clear();
    this.dependencies = new Dependencies();
    this.fingerprints.clear();
    this.populateTokenMap();
    return this.resolveTokenValues();
  }

  // Incremental sessions operate on merged tokens. Duplicate names require the legacy
  // ordered pass, as a lookup and a top-level visit can select different definitions.
  public updateTokens(tokens: SingleToken[]) {
    const next = new Map(tokens.map((token) => [token.name, token]));
    if (next.size !== tokens.length) return this.setTokens(tokens);
    const fingerprints = new Map<string, string>();
    const changed = new Set<string>();
    for (const token of tokens) {
      const fingerprint = JSON.stringify(token);
      fingerprints.set(token.name, fingerprint);
      if (this.fingerprints.get(token.name) !== fingerprint) changed.add(token.name);
    }
    this.tokenMap.forEach((_, name) => {
      if (!next.has(name)) changed.add(name);
    });
    for (const name of this.dependencies.affected(changed)) {
      this.memo.delete(name);
      this.dependencies.forget(name);
    }
    this.fingerprints = fingerprints;
    this.tokens = tokens;
    this.tokenMap = next;
    return this.resolveTokenValues();
  }

  private lookup(name: string) {
    if (this.owner) this.dependencies.link(this.owner, name);
    return this.tokenMap.get(name);
  }

  // Initial function to iterate over all tokens and resolve references
  public resolveTokenValues(): ResolveTokenValuesResult[] {
    const resolvedTokens: ResolveTokenValuesResult[] = [];

    for (const token of this.tokens) {
      const resolvedValue = this.resolveReferences(token);
      if (typeof resolvedValue.value === 'string' && containsAlias.test(resolvedValue.value)) {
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
    const regex = /^[+-]?\d*\.?\d+([eE][+-]?\d+)?$/;
    const numericRegex = /^[+-]?\d*\.?\d+$/;

    // Needs to be more than a single zero otherwise "0" will get evaluated incorrectly
    const allZerosRegex = /^00+$/;
    const leadingZerosRegex = /^0+[1-9]\d*$/;

    return (regex.test(str) && !numericRegex.test(str)) || (allZerosRegex.test(str) || leadingZerosRegex.test(str));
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
    const { name } = token;
    if (!name) return this.evaluate(token, resolvedReferences);
    const cached = this.memo.get(name);
    if (cached) return cached;
    if (this.active.has(name)) {
      return { ...token, rawValue: token.value, failedToResolve: true } as ResolveTokenValuesResult;
    }
    const parent = this.owner;
    this.owner = name;
    this.active.add(name);
    try {
      const result = this.evaluate(token, resolvedReferences);
      this.memo.set(name, result);
      return result;
    } finally {
      this.active.delete(name);
      this.owner = parent;
    }
  }

  private evaluate(token: SingleToken, resolvedReferences: Set<string>): ResolveTokenValuesResult {
    let foundToken;

    // For strings, we need to check if there are any references, as those can only occur in strings
    if (typeof token.value === 'string') {
      const references = token.value.toString().match(AliasRegex) || [];

      let finalValue: SingleToken['value'] = token.value;
      let resolvedValueWithReferences: SingleToken['value'] | undefined;

      // Resolve every reference, there could be more than 1, as in "{color.primary} {color.secondary}"
      for (const reference of references) {
        const path = getPathName(reference);

        // We need to avoid circular references, so we check if we already resolved this reference
        if (resolvedReferences.has(path)) {
          this.lookup(path);
          return {
            ...token,
            rawValue: token.value,
            failedToResolve: true,
          } as ResolveTokenValuesResult;
        }

        // Users can nest references, so we need to make sure to resolve any nested references first.
        let resolvedPath = path;
        const visited = new Set<string>();

        // As long as we have matches, we need to resolve them. This is needed for multiple levels of nesting. Performance will suffer, but that's the user's choice.
        while (!visited.has(resolvedPath)) {
          visited.add(resolvedPath);
          const match = resolvedPath.match(AliasRegex);
          if (!match?.length) break;

          const nestedTokenName = getPathName(match[0]);
          const nestedToken = this.lookup(nestedTokenName);

          if (nestedToken && nestedToken.value) {
            const resolvedNestedToken = this.resolveReferences({ ...nestedToken, name: nestedTokenName } as SingleToken, new Set(resolvedReferences));

            if (resolvedNestedToken.failedToResolve) break;
            if (typeof resolvedNestedToken.value === 'string' || typeof resolvedNestedToken.value === 'number') {
              resolvedPath = resolvedPath.replace(match[0], String(resolvedNestedToken.value));
            }
          } else {
            break;
          }
        }

        // We have the special case of deep references where we can reference the .fontFamily property of a typography token.
        // For that case, we need to split the path and get the last part, which might be the property name.
        // However, it might not be. If we have a token called "color.primary" and we reference "color.primary.fontFamily", we need to check if "color.primary" exists. If it does, we prefer to return that one.
        // If it doesn't it might be a composite token where we want to return the atomic property
        const propertyPath = resolvedPath.split('.');
        const propertyName = propertyPath.pop() as string;
        const tokenNameWithoutLastPart = propertyPath.join('.');
        foundToken = this.lookup(resolvedPath);

        if (foundToken) {
          // For composite tokens that are being referenced, we need to store the value of the found token so that we have something between raw value of a string and the final resolved token
          if (typeof token.value === 'string' && (typeof foundToken.value === 'object' || Array.isArray(foundToken.value))) {
            resolvedValueWithReferences = foundToken.value;
          }
          // We add the already resolved references to the new set, so we can check for circular references
          const newResolvedReferences = new Set(resolvedReferences);
          newResolvedReferences.add(resolvedPath);
          // We initiate a new resolveReferences call, as we need to resolve the references of the reference
          const resolvedTokenValue = this.resolveReferences({ ...foundToken, name: resolvedPath } as SingleToken, newResolvedReferences);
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
          const tokenValueWithoutProperty = this.lookup(tokenNameWithoutLastPart)?.value;
          if (tokenValueWithoutProperty && Object.prototype.hasOwnProperty.call(tokenValueWithoutProperty, propertyName)) {
            const propertyTokenValue = (tokenValueWithoutProperty as Record<string, unknown>)[propertyName];
            const parsedValue = this.calculateTokenValue({ value: propertyTokenValue } as SingleToken, resolvedReferences);

            if (parsedValue === undefined) {
              finalValue = token.value;
            } else {
              finalValue = (typeof finalValue === 'string' && (typeof parsedValue === 'string' || typeof parsedValue === 'number')) ? finalValue.replace(reference, String(parsedValue)) : parsedValue;
            }
          } else {
            // Otherwise, we return the token as is, but mark it as failed to resolve
            return {
              ...token, value: token.value, rawValue: token.value, failedToResolve: true,
            } as ResolveTokenValuesResult;
          }
        }
      }

      let resolvedToken: ResolveTokenValuesResult;
      // When we have a string or number, we need to check if it's a valid token value.
      if ((typeof finalValue === 'string' || typeof finalValue === 'number') && !containsAlias.test(String(finalValue))) {
        // We need to calculate the value of the token, as it might be a color or math transformation
        // eslint-disable-next-line @typescript-eslint/no-use-before-define
        const calculated = this.calculateTokenValue({ ...token, value: finalValue } as SingleToken, resolvedReferences);
        if (calculated === undefined) {
          resolvedToken = token;
        } else {
          resolvedToken = { ...token, value: calculated } as ResolveTokenValuesResult;
        }
      } else {
        // If it's not, we mark it as failed to resolve
        const yamlString = dump(finalValue);

        const hasFailingReferences = containsAlias.test(yamlString);

        // We combine the values, add the failing reference indicator.
        // Also, if the originating reference is a string but the resolved value is a composite, we need to add the specific value of the composite token
        // This is needed for cases like border tokens referencing other border tokens where we want to return the raw value of the border color so we can assign styles or variables.
        resolvedToken = {
          ...token, value: finalValue, rawValue: token.value, ...(hasFailingReferences ? { failedToResolve: true } : {}), ...(typeof resolvedValueWithReferences !== 'undefined' ? { resolvedValueWithReferences } : {}),
        } as ResolveTokenValuesResult;
      }

      // And then return it
      return resolvedToken as ResolveTokenValuesResult;
    }

    if (typeof token.value === 'object' && token.value !== null) {
      const array = Array.isArray(token.value);
      let failed = false;
      const entries = Object.entries(token.value).map(([key, value]) => {
        const child = this.resolveReferences({ value } as SingleToken, resolvedReferences);
        // A composite field resolving back to a composite with the same field is invalid (#2450).
        if (child.failedToResolve || (!array && child.value && typeof child.value === 'object' && key in child.value)) {
          failed = true;
        }
        return [key, child.value] as const;
      });
      return {
        ...token,
        value: array ? entries.map(([, value]) => value) : Object.fromEntries(entries),
        ...(array && { rawValue: token.value }),
        ...(failed ? { failedToResolve: true } : {}),
        resolvedValueWithReferences: token.value,
      } as ResolveTokenValuesResult;
    }

    return token;
  }

  public get(tokenName: string): SingleToken | undefined {
    return this.tokenMap.get(tokenName);
  }
}
