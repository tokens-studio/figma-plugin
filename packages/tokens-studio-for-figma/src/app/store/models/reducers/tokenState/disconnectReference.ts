import type { TokenState } from '../../tokenState';

type Payload = { id: string; key: string | string[] };

function disconnectReference(field: '$figmaStyleReferences' | '$figmaVariableReferences') {
  return (state: TokenState, { id, key }: Payload): TokenState => {
    const index = state.themes.findIndex((theme) => theme.id === id);
    const references = state.themes[index]?.[field];
    if (!references) return state;

    const keys = Array.isArray(key) ? key : [key];
    if (field === '$figmaStyleReferences' && !keys.some((name) => name in references)) return state;
    const remaining = { ...references };
    keys.forEach((name) => { delete remaining[name]; });
    const themes = [...state.themes];
    themes[index] = { ...themes[index], [field]: remaining };
    return { ...state, themes };
  };
}

export const disconnectStyleFromTheme = disconnectReference('$figmaStyleReferences');
export const disconnectVariableFromTheme = disconnectReference('$figmaVariableReferences');
