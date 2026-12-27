import { AliasRegex } from '@/constants/AliasRegex';
import type { SingleToken, TokenToRename } from '@/types/tokens';
import type { ThemeObject } from '@/types';
import type { TokenSets } from '../formats/document';

// Visit only expressions, leaving numbers, booleans, nested objects and vendor data intact.
// All replacements read from the original string, so a group rename cannot cascade.
export function rewriteExpression(expression: string, names: ReadonlyMap<string, string>): string {
  return expression.replace(AliasRegex, (match, brace, dollar) => {
    const path = brace ?? dollar;
    const target = names.get(path) ?? (path.includes('{') ? rewriteExpression(path, names) : path);
    return brace !== undefined ? `{${target}}` : `$${target}`;
  });
}

function rewrite(value: unknown, names: ReadonlyMap<string, string>): unknown {
  if (typeof value === 'string') return rewriteExpression(value, names);
  if (!value || typeof value !== 'object') return value;
  let changed = false;
  const entries = Object.entries(value).map(([field, item]) => {
    const next = rewrite(item, names);
    if (item !== next) changed = true;
    return [field, next] as const;
  });
  if (!changed) return value;
  return Array.isArray(value) ? entries.map(([, item]) => item) : Object.fromEntries(entries);
}

function rewriteModifier(token: SingleToken, names: ReadonlyMap<string, string>) {
  const studio = token.$extensions?.['studio.tokens'];
  if (!studio?.modify) return token;
  const modify = rewrite(studio.modify, names);
  if (modify === studio.modify) return token;
  return { ...token, $extensions: { ...token.$extensions, 'studio.tokens': { ...studio, modify } } } as SingleToken;
}

export function updateModify(token: SingleToken, { oldName, newName }: TokenToRename) {
  return rewriteModifier(token, new Map([[oldName, newName]]));
}

export function updateAliasesInState(tokens: TokenSets, data: TokenToRename | TokenToRename[]) {
  const names = new Map((Array.isArray(data) ? data : [data]).map(({ oldName, newName }) => [oldName, newName]));
  const updatedSets: string[] = [];
  let updatedTokens = tokens;
  for (const [set, list] of Object.entries(tokens)) {
    let next = list;
    list.forEach((token, index) => {
      const row = rewriteModifier(token, names);
      const value = rewrite(row.value, names);
      if (row === token && value === token.value) return;
      if (next === list) next = list.slice();
      next[index] = { ...row, value } as SingleToken;
    });
    if (next !== list) {
      if (updatedTokens === tokens) updatedTokens = { ...tokens };
      updatedTokens[set] = next;
      updatedSets.push(set);
    }
  }
  return { updatedTokens, updatedSets };
}

type References = '$figmaStyleReferences' | '$figmaVariableReferences';
export function renameConnections(
  themes: ThemeObject[],
  renames: TokenToRename[],
  keys: References[] = ['$figmaStyleReferences', '$figmaVariableReferences'],
  matches?: (name: string, id: string) => boolean,
) {
  const names = new Map(renames.map(({ oldName, newName }) => [oldName, newName]));
  let result = themes;
  themes.forEach((theme, index) => {
    keys.forEach((key) => {
      const refs = theme[key];
      if (!refs) return;
      const moved = new Map<string, string>();
      Object.entries(refs).forEach(([name, id]) => {
        const destination = names.get(name);
        if (destination && destination !== name && (!matches || matches(name, id))) moved.set(name, destination);
      });
      if (!moved.size) return;
      if (result === themes) result = themes.slice();
      const entries = Object.entries(refs).map(([name, id]) => [moved.get(name) ?? name, id]);
      result[index] = { ...result[index], [key]: Object.fromEntries(entries) };
    });
  });
  return result;
}
