import { TokenEngine, ResolutionContext, TokenSets } from '@/core';
import { getEnabledTokenSets } from '@/core/themes';
import { TokenTypes } from '@/constants/TokenTypes';
import type { SettingsState } from '@/app/store/models/settings';

export function styleExport(tokens: TokenSets, context: ResolutionContext, settings: SettingsState, engine = new TokenEngine()) {
  const resolved = engine.resolve(tokens, context);
  const enabled = new Set(getEnabledTokenSets(context.usedSets));
  const targets = resolved.filter((token) => {
    if (token.internal__Parent && !enabled.has(token.internal__Parent)) return false;
    switch (token.type) {
      case TokenTypes.TYPOGRAPHY: return settings.stylesTypography;
      case TokenTypes.BOX_SHADOW: return settings.stylesEffect;
      case TokenTypes.GRADIENT: return settings.stylesGradient;
      case TokenTypes.COLOR: return typeof token.value === 'string' && /^(linear|radial|conic)-gradient/.test(token.value)
        ? settings.stylesGradient : settings.stylesColor;
      default: return false;
    }
  });
  return { resolved, targets };
}
