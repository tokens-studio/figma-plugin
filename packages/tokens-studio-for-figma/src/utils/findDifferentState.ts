import { ImportToken } from '@/types/tokens';
import { isEqual } from './isEqual';
import { ThemeObject } from '@/types';
import { RemoteTokenStorageMetadata } from '@/storage/RemoteTokenStorage';

export type TokenSetChangeType = 'NEW' | 'REMOVE';

export type CompareStateType<Metadata = null> = {
  tokens: Record<string, ImportToken[]>
  themes: ImportTheme[]
  metadata?: RemoteTokenStorageMetadata | Metadata
  // Set-level additions/removals. Token-level diffs can't represent an empty
  // set being added or removed (its token list is empty either way), so those
  // changes are tracked here. Undefined when there are none.
  tokenSetChanges?: Record<string, TokenSetChangeType>
};

export type ImportTheme = ThemeObject & {
  importType?: 'NEW' | 'UPDATE' | 'REMOVE'
};

export function findDifferentState(baseState: CompareStateType, compareState: CompareStateType): CompareStateType {
  const entries: [string, ImportToken[]][] = [];
  const tokenSetChanges: Record<string, TokenSetChangeType> = {};
  Object.entries(compareState.tokens)?.forEach(([tokenSet, values]) => {
    // Only track empty new sets in tokenSetChanges — non-empty sets produce
    // NEW token entries that are already visible to the GitSyncOptimizer.
    if (typeof baseState.tokens[tokenSet] === 'undefined' && values.length === 0) {
      tokenSetChanges[tokenSet] = 'NEW';
    }
    const baseTokens = baseState.tokens[tokenSet];
    const baseTokensByName = baseTokens ? new Map<string, ImportToken>() : null;
    if (baseTokens && baseTokensByName) {
      for (let i = 0; i < baseTokens.length; i += 1) {
        const baseToken = baseTokens[i];
        // Preserve Array.prototype.find first-match semantics on duplicate names
        if (!baseTokensByName.has(baseToken.name)) {
          baseTokensByName.set(baseToken.name, baseToken);
        }
      }
    }
    const compareTokenNames = baseTokens && baseTokens.length > 0 ? new Set<string>() : null;
    const newTokens: ImportToken[] = [];
    const updatedTokens: ImportToken[] = [];
    const removedTokens: ImportToken[] = [];
    // Find different tokens and new tokens in compareState
    values.forEach((token) => {
      if (compareTokenNames) {
        compareTokenNames.add(token.name);
      }
      const oldValue = baseTokensByName?.get(token.name);
      if (oldValue) {
        if (oldValue !== token) {
          const valueChanged = !isEqual(oldValue.value, token.value);
          const extensionsChanged = !isEqual(oldValue.$extensions, token.$extensions);
          if (valueChanged || extensionsChanged) {
            const updatedToken: ImportToken = { ...token };
            if (valueChanged) updatedToken.oldValue = oldValue.value;
            updatedToken.importType = 'UPDATE';
            updatedTokens.push(updatedToken);
          }
          if (!isEqual(oldValue.description, token.description)) {
            updatedTokens.push({
              ...token,
              oldDescription: oldValue.description,
              importType: 'UPDATE',
            });
          }
        }
      } else {
        newTokens.push({ ...token, importType: 'NEW' });
      }
    });
    // Find the new tokens in baseState
    if (baseTokens && compareTokenNames) {
      baseTokens.forEach((token) => {
        if (!compareTokenNames.has(token.name)) {
          removedTokens.push({ ...token, importType: 'REMOVE' });
        }
      });
    }
    const totalUpdatedTokens = [...newTokens, ...updatedTokens, ...removedTokens];
    entries.push([tokenSet, totalUpdatedTokens]);
  });

  // Find the new tokenSet in baseState
  Object.entries(baseState.tokens).forEach(([tokenSet, values]) => {
    const isTokenSetRemoved = typeof compareState.tokens[tokenSet] === 'undefined';
    if (isTokenSetRemoved) {
      // Only track empty removed sets in tokenSetChanges — non-empty sets produce
      // REMOVE token entries that are already visible to the GitSyncOptimizer.
      if (values.length === 0) {
        tokenSetChanges[tokenSet] = 'REMOVE';
      }
      entries.push([tokenSet, values.map((token) => ({ ...token, importType: 'REMOVE' }))]);
    }
  });

  const baseThemesById = new Map<string, ImportTheme>();
  for (let i = 0; i < baseState.themes.length; i += 1) {
    const baseTheme = baseState.themes[i];
    if (!baseThemesById.has(baseTheme.id)) {
      baseThemesById.set(baseTheme.id, baseTheme);
    }
  }
  const compareThemeIds = new Set<string>();
  const changedThemes: ImportTheme[] = [];
  const newThemes: ImportTheme[] = [];
  const removedThemes: ImportTheme[] = [];
  compareState.themes.forEach((theme) => {
    compareThemeIds.add(theme.id);
    const oldTheme = baseThemesById.get(theme.id);
    if (oldTheme) {
      if (oldTheme !== theme && !isEqual(theme, oldTheme)) {
        changedThemes.push({ ...theme, importType: 'UPDATE' });
      }
    } else {
      newThemes.push({ ...theme, importType: 'NEW' });
    }
  });

  baseState.themes.forEach((theme) => {
    if (!compareThemeIds.has(theme.id)) {
      removedThemes.push({ ...theme, importType: 'REMOVE' });
    }
  });

  return {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    tokens: Object.fromEntries(entries.filter(([_, tokens]) => tokens.length > 0)),
    themes: [...newThemes, ...changedThemes, ...removedThemes],
    metadata: !isEqual(baseState.metadata, compareState.metadata) ? compareState.metadata : null,
    tokenSetChanges: Object.keys(tokenSetChanges).length > 0 ? tokenSetChanges : undefined,
  };
}
