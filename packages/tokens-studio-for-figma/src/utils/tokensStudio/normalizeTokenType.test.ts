import { TokenTypes } from '@/constants/TokenTypes';
import { normalizeTokenType, toStudioTokenType } from './normalizeTokenType';

describe('toStudioTokenType', () => {
  it.each([
    [TokenTypes.SPACING, 'space'],
    [TokenTypes.SIZING, 'size'],
    [TokenTypes.BOX_SHADOW, 'shadow'],
    [TokenTypes.FONT_FAMILIES, 'fontFamily'],
    [TokenTypes.FONT_WEIGHTS, 'fontWeight'],
    [TokenTypes.LINE_HEIGHTS, 'lineHeight'],
    [TokenTypes.FONT_SIZES, 'fontSize'],
  ])('gives %s the name Studio accepts, %s', (pluginType, studioType) => {
    expect(toStudioTokenType(pluginType)).toBe(studioType);
  });

  it('maps every renamed type back to the same plugin type on the next pull', () => {
    [
      TokenTypes.SPACING,
      TokenTypes.SIZING,
      TokenTypes.BOX_SHADOW,
      TokenTypes.FONT_FAMILIES,
      TokenTypes.FONT_WEIGHTS,
      TokenTypes.LINE_HEIGHTS,
      TokenTypes.FONT_SIZES,
    ].forEach((pluginType) => {
      expect(normalizeTokenType(toStudioTokenType(pluginType))).toBe(pluginType);
    });
  });

  it('leaves types Studio already accepts unchanged', () => {
    [TokenTypes.COLOR, TokenTypes.BORDER_RADIUS, TokenTypes.DIMENSION, TokenTypes.TYPOGRAPHY].forEach((type) => {
      expect(toStudioTokenType(type)).toBe(type);
    });
    expect(toStudioTokenType(undefined)).toBeUndefined();
  });
});
