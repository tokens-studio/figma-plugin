import extend from 'just-extend';
import tokenTypes from '../../config/tokenType.defs.json';
import { DeepKeyTokenMap, SingleToken, TokenTypeSchema } from '@/types/tokens';
import { TokenTypes } from '@/constants/TokenTypes';

const RESERVED_TOKEN_FIELDS = new Set<string>([
  'name',
  'value',
  'type',
  'description',
  '$description',
  '$extensions',
  '$deprecated',
  'rawValue',
  'resolvedValueWithReferences',
  'oldDescription',
  'oldValue',
  'internal__Parent',
  'inheritTypeLevel',
  'failedToResolve',
  'id',
]);

function isValidKey(key: string): boolean {
  return key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
}

function setTokenAtPath(
  root: Record<string, unknown>,
  path: string,
  token: SingleToken,
  ownedObjects: WeakSet<Record<string, unknown>>,
  tokenNodes: WeakSet<Record<string, unknown>>,
  childKeys: WeakMap<Record<string, unknown>, Set<string>>,
) {
  const keys = path.split('.').filter(isValidKey);
  if (keys.length === 0) return;

  let current = root;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i];
    const existing = current[key];
    if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
      const nextObj: Record<string, unknown> = {};
      ownedObjects.add(nextObj);
      current[key] = nextObj;
    } else {
      const existingObj = existing as Record<string, unknown>;
      if (tokenNodes.has(existingObj) && RESERVED_TOKEN_FIELDS.has(keys[i + 1])) {
        return;
      }
      if (!ownedObjects.has(existingObj)) {
        // Shallow-clone any object not created by this build (e.g. Redux token or nested value object)
        const cloned: Record<string, unknown> = { ...existingObj };
        ownedObjects.add(cloned);
        if (tokenNodes.has(existingObj)) {
          tokenNodes.add(cloned);
        }
        current[key] = cloned;
      }
    }
    const next = current[key] as Record<string, unknown>;
    let children = childKeys.get(next);
    if (!children) {
      children = new Set<string>();
      childKeys.set(next, children);
    }
    children.add(keys[i + 1]);
    current = next;
  }

  const lastKey = keys[keys.length - 1];
  const existingLeaf = current[lastKey];
  const existingChildren = childKeys.get(existingLeaf as Record<string, unknown>);
  if (existingChildren) {
    const nextChildren = new Set<string>();
    const merged: Record<string, unknown> = {};
    existingChildren.forEach((childKey) => {
      if (!RESERVED_TOKEN_FIELDS.has(childKey) && !Object.prototype.hasOwnProperty.call(token, childKey)) {
        merged[childKey] = (existingLeaf as Record<string, unknown>)[childKey];
        nextChildren.add(childKey);
      }
    });
    if (nextChildren.size > 0) {
      Object.assign(merged, token);
      ownedObjects.add(merged);
      tokenNodes.add(merged);
      childKeys.set(merged, nextChildren);
      current[lastKey] = merged;
    } else {
      // Store the original token reference so React.memo(TokenButton) stays valid
      current[lastKey] = token;
      tokenNodes.add(token as Record<string, unknown>);
    }
  } else {
    // Store the original token reference so React.memo(TokenButton) stays valid
    current[lastKey] = token;
    tokenNodes.add(token as Record<string, unknown>);
  }
}

type CreateTokensObjectResult = Partial<Record<TokenTypes, {
  values: DeepKeyTokenMap
}>>;

export function transformName(name: string): TokenTypes {
  switch (name) {
    case 'color':
    case 'colors':
      return TokenTypes.COLOR;
    case 'space':
    case 'spacing':
      return TokenTypes.SPACING;
    case 'size':
    case 'sizing':
      return TokenTypes.SIZING;
    case 'boxShadow':
      return TokenTypes.BOX_SHADOW;
    case 'borderRadius':
      return TokenTypes.BORDER_RADIUS;
    case 'borderWidth':
      return TokenTypes.BORDER_WIDTH;
    case 'opacity':
      return TokenTypes.OPACITY;
    case 'fontFamilies':
      return TokenTypes.FONT_FAMILIES;
    case 'fontWeights':
      return TokenTypes.FONT_WEIGHTS;
    case 'fontSizes':
      return TokenTypes.FONT_SIZES;
    case 'lineHeights':
      return TokenTypes.LINE_HEIGHTS;
    case 'typography':
      return TokenTypes.TYPOGRAPHY;
    case 'letterSpacing':
      return TokenTypes.LETTER_SPACING;
    case 'paragraphSpacing':
      return TokenTypes.PARAGRAPH_SPACING;
    case 'composition':
      return TokenTypes.COMPOSITION;
    case 'border':
      return TokenTypes.BORDER;
    case 'asset':
      return TokenTypes.ASSET;
    case 'duration':
      return TokenTypes.DURATION;
    case 'cubicBezier':
      return TokenTypes.CUBIC_BEZIER;
    case 'motion':
    case 'transition':
      return TokenTypes.MOTION;
    default:
      return TokenTypes.OTHER;
  }
}

export function appendTypeToToken(token: Omit<SingleToken, 'type'> & { type?: TokenTypes; }): SingleToken {
  const typeToSet = token.type ? token.type : transformName(token.name.split('.').slice(0, 1).toString());
  return {
    ...token,
    type: typeToSet,
  } as SingleToken;
}

// Creates a tokens object so that tokens are displayed in groups in the UI.
export function createTokensObject(tokens: (Omit<SingleToken, 'type'> & { type?: TokenTypes; })[], tokenFilter = '') {
  if (tokens.length > 0) {
    let filterRegex: RegExp | null = null;
    if (tokenFilter !== '') {
      try {
        filterRegex = new RegExp(tokenFilter.toLowerCase());
      } catch {
        filterRegex = null;
      }
    }

    const ownedObjects = new WeakSet<Record<string, unknown>>();
    const tokenNodes = new WeakSet<Record<string, unknown>>();
    const childKeys = new WeakMap<Record<string, unknown>, Set<string>>();
    const obj: CreateTokensObjectResult = {};

    for (let i = 0; i < tokens.length; i += 1) {
      const cur = tokens[i];
      if (cur && typeof cur.name === 'string') {
        let matchesFilter = true;
        if (tokenFilter !== '') {
          if (filterRegex) {
            matchesFilter = filterRegex.test(cur.name.toLowerCase());
          } else {
            matchesFilter = cur.name.indexOf(tokenFilter) >= 0;
          }
        }

        if (matchesFilter) {
          const dotIndex = cur.name.indexOf('.');
          const firstSegment = dotIndex >= 0 ? cur.name.slice(0, dotIndex) : cur.name;
          const propToSet = cur.type ? cur.type : transformName(firstSegment);

          if (!obj[propToSet]?.values) {
            const values: DeepKeyTokenMap = {};
            ownedObjects.add(values as Record<string, unknown>);
            obj[propToSet] = { values };
          }

          setTokenAtPath(
            obj[propToSet]!.values as Record<string, unknown>,
            cur.name,
            cur as SingleToken,
            ownedObjects,
            tokenNodes,
            childKeys,
          );
        }
      }
    }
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
