import { TokenTypes } from '@/constants/TokenTypes';
import type { SingleToken } from '@/types/tokens';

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
