import type { SettingsState } from '@/app/store/models/settings';
import { TokenTypes } from '@/constants/TokenTypes';
import type { ThemeObject } from '@/types';
import type { AnyTokenList, SingleToken } from '@/types/tokens';
import { convertTokenNameToPath } from '@/utils/convertTokenNameToPath';

type Target<T extends TokenTypes> = Extract<SingleToken, { type: T }> & { path: string; styleId: string };
export type PaintTarget = Target<TokenTypes.COLOR | TokenTypes.GRADIENT>;
type ExportSettings = Pick<SettingsState,
'prefixStylesWithThemeName' | 'ignoreFirstPartForStyles' | 'stylesGradient' | 'stylesColor' | 'stylesTypography' | 'stylesEffect'>;

// Prepare targets without querying Figma. Export order determines which active theme owns a shared set.
export function styleTargets(
  tokens: AnyTokenList,
  settings: ExportSettings,
  activeThemes: ThemeObject[],
  selectedTheme?: ThemeObject,
) {
  const owner = new Map<string, ThemeObject>();
  activeThemes.forEach((theme) => {
    Object.keys(theme.selectedTokenSets).forEach((set) => owner.set(set, theme));
  });

  const colorTokens: PaintTarget[] = [];
  const textTokens: Target<TokenTypes.TYPOGRAPHY>[] = [];
  const effectTokens: Target<TokenTypes.BOX_SHADOW>[] = [];
  let ignoredPaths = 0;
  tokens.forEach((token) => {
    const theme = selectedTheme ?? (token.internal__Parent === undefined ? undefined : owner.get(token.internal__Parent));
    const prefix = settings.prefixStylesWithThemeName && theme ? theme.name : null;
    const skip = settings.ignoreFirstPartForStyles && token.name.includes('.') ? 1 : 0;
    const path = convertTokenNameToPath(token.name, prefix, skip);
    if (!path) {
      ignoredPaths += 1;
      return;
    }
    const styleId = theme?.$figmaStyleReferences?.[token.name] ?? '';
    if (token.type === TokenTypes.COLOR || token.type === TokenTypes.GRADIENT) {
      // Legacy colors can also contain a CSS gradient.
      const gradient = token.type === TokenTypes.GRADIENT
        || (typeof token.value === 'string' && /^(linear|radial|conic)-gradient/.test(token.value));
      if (gradient ? settings.stylesGradient : settings.stylesColor ?? true) colorTokens.push({ ...token, path, styleId });
    } else if (token.type === TokenTypes.TYPOGRAPHY && (settings.stylesTypography ?? true)) {
      textTokens.push({ ...token, path, styleId });
    } else if (token.type === TokenTypes.BOX_SHADOW && (settings.stylesEffect ?? true)) {
      effectTokens.push({ ...token, path, styleId });
    }
  });
  return {
    colorTokens, textTokens, effectTokens, ignoredPaths,
  };
}
