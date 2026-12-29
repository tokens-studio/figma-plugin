import { ImportToken } from '@/types/tokens';
import { isEqual } from './isEqual';
import { ThemeObject } from '@/types';
import { RemoteTokenStorageMetadata } from '@/storage/RemoteTokenStorage';

export type TokenSetChangeType = 'NEW' | 'REMOVE' | 'REORDER';

export type CompareStateType<Metadata = null> = {
  tokens: Record<string, ImportToken[]>
  themes: ImportTheme[]
  metadata?: RemoteTokenStorageMetadata | Metadata
  // Empty set additions/removals and reorders have no individual token edits.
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
    const newTokens: ImportToken[] = [];
    const updatedTokens: ImportToken[] = [];
    const removedTokens: ImportToken[] = [];
    // Find different tokens and new tokens in compareState
    values.forEach((token) => {
      const oldValue = baseState.tokens[tokenSet]?.find((t) => t.name === token.name);
      if (oldValue) {
        const valueChanged = !isEqual(oldValue.value, token.value);
        const descriptionChanged = oldValue.description !== token.description;
        if (
          valueChanged
          || descriptionChanged
          || oldValue.type !== token.type
          || oldValue.inheritTypeLevel !== token.inheritTypeLevel
          || !isEqual(oldValue.$deprecated, token.$deprecated)
          || !isEqual(oldValue.$extensions, token.$extensions)
        ) {
          const updatedToken: ImportToken = { ...token, importType: 'UPDATE' };
          if (valueChanged) updatedToken.oldValue = oldValue.value;
          if (descriptionChanged) updatedToken.oldDescription = oldValue.description;
          updatedTokens.push(updatedToken);
        }
      } else {
        newTokens.push({ ...token, importType: 'NEW' });
      }
    });
    // Find the new tokens in baseState
    baseState.tokens[tokenSet]?.forEach((token) => {
      const oldValue = compareState.tokens[tokenSet]?.find((t) => t.name === token.name);
      if (!oldValue) {
        removedTokens.push({ ...token, importType: 'REMOVE' });
      }
    });
    const totalUpdatedTokens = [...newTokens, ...updatedTokens, ...removedTokens];
    // Any token edit already causes the entire file to be written, including its order.
    if (!totalUpdatedTokens.length && values.some((token, index) => token.name !== baseState.tokens[tokenSet][index]?.name)) {
      tokenSetChanges[tokenSet] = 'REORDER';
    }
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

  const changedThemes: ImportTheme[] = [];
  const newThemes: ImportTheme[] = [];
  const removedThemes: ImportTheme[] = [];
  compareState.themes.forEach((theme) => {
    const oldTheme = baseState.themes.find((t) => t.id === theme.id);
    if (oldTheme) {
      if (!isEqual(theme, oldTheme)) {
        changedThemes.push({ ...theme, importType: 'UPDATE' });
      }
    } else {
      newThemes.push({ ...theme, importType: 'NEW' });
    }
  });

  baseState.themes.forEach((theme) => {
    if (!compareState.themes.find((t) => t.id === theme.id)) {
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
