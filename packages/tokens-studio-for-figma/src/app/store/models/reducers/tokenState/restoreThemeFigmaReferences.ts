import type { ThemeObject } from '@/types';
import type { TokenState } from '../../tokenState';

// Puts back the links from themes to Figma variables, styles, collections and modes, as they were before a write.
export function restoreThemeFigmaReferences(state: TokenState, previousThemes: ThemeObject[]): TokenState {
  const previousById = new Map(previousThemes.map((theme) => [theme.id, theme]));
  return {
    ...state,
    themes: state.themes.map((theme) => {
      const previous = previousById.get(theme.id);
      if (!previous) return theme;
      return {
        ...theme,
        $figmaStyleReferences: previous.$figmaStyleReferences,
        $figmaVariableReferences: previous.$figmaVariableReferences,
        $figmaCollectionId: previous.$figmaCollectionId,
        $figmaModeId: previous.$figmaModeId,
      };
    }),
  };
}
