import { TokenTypes } from '@/constants/TokenTypes';

export function normalizeTokenType(type: string | undefined): string | undefined {
  if (!type) return type;
  const lowerType = type.toLowerCase();
  switch (lowerType) {
    case 'space':
    case 'spacing':
      return TokenTypes.SPACING;
    case 'size':
    case 'sizing':
      return TokenTypes.SIZING;
    case 'radius':
    case 'borderradius':
      return TokenTypes.BORDER_RADIUS;
    case 'width':
    case 'borderwidth':
      return TokenTypes.BORDER_WIDTH;
    case 'shadow':
    case 'boxshadow':
      return TokenTypes.BOX_SHADOW;
    case 'fontfamily':
    case 'fontfamilies':
      return TokenTypes.FONT_FAMILIES;
    case 'fontweight':
    case 'fontweights':
      return TokenTypes.FONT_WEIGHTS;
    case 'lineheight':
    case 'lineheights':
      return TokenTypes.LINE_HEIGHTS;
    case 'fontsize':
    case 'fontsizes':
      return TokenTypes.FONT_SIZES;
    case 'letterspacing':
      return TokenTypes.LETTER_SPACING;
    case 'paragraphspacing':
      return TokenTypes.PARAGRAPH_SPACING;
    case 'paragraphindent':
      return TokenTypes.PARAGRAPH_INDENT;
    case 'duration':
      return TokenTypes.DURATION;
    case 'cubicbezier':
      return TokenTypes.CUBIC_BEZIER;
    case 'motion':
    case 'transition':
      return TokenTypes.MOTION;
    default:
      return type;
  }
}

// The reverse of normalizeTokenType, for tokens written to Tokens Studio. Studio refuses the plugin's
// own names for these types ("Unknown token type: spacing") and accepts only its registry names.
// Each maps back to the same plugin type on the next pull, so a round trip keeps the type.
const STUDIO_TOKEN_TYPES: Partial<Record<string, string>> = {
  [TokenTypes.SPACING]: 'space',
  [TokenTypes.SIZING]: 'size',
  [TokenTypes.BOX_SHADOW]: 'shadow',
  [TokenTypes.FONT_FAMILIES]: 'fontFamily',
  [TokenTypes.FONT_WEIGHTS]: 'fontWeight',
  [TokenTypes.LINE_HEIGHTS]: 'lineHeight',
  [TokenTypes.FONT_SIZES]: 'fontSize',
};

export function toStudioTokenType(type: string | undefined): string | undefined {
  if (!type) return type;
  return STUDIO_TOKEN_TYPES[type] ?? type;
}
