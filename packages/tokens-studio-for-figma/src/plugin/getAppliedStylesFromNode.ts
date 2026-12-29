import { figmaRGBToHex } from '@figma-plugin/helpers';
import { SingleColorToken, SingleToken } from '@/types/tokens';
import { getStyleId, getStyleIdFromBackup } from './figmaUtils/styleUtils';
import { tokensSharedDataHandler } from './SharedDataHandler';
import { TokenBoxshadowValue } from '@/types/values';
import { convertBoxShadowTypeFromFigma } from './figmaTransforms/boxShadow';
import { convertFigmaGradientToString } from './figmaTransforms/gradients';
import { convertFigmaToLetterSpacing } from './figmaTransforms/letterSpacing';
import { convertFigmaToTextCase } from './figmaTransforms/textCase';
import { convertFigmaToTextDecoration } from './figmaTransforms/textDecoration';
import { Properties } from '@/constants/Properties';
import { convertFigmaToLineHeight } from './figmaTransforms/lineHeight';

export type SelectionStyle = {
  name: string;
  value: SingleToken['value'];
  type: Properties
};

type StyleKey = 'effects' | 'fills' | 'strokes' | 'typography';

// Converted style per layer property and style id, or null if there is nothing to show for it
export type SelectionStyleCache = Map<string, SelectionStyle | null>;

const styleIdBackupKeys: Record<StyleKey, string> = {
  effects: 'effectStyleId_original',
  fills: 'fillStyleId_original',
  strokes: 'strokeStyleId_original',
  typography: 'textStyleId_original',
};

function normalizeStyleName(name: string) {
  return name.split('/').map((section) => section.trim()).join('.');
}

function convertPaintStyle(style: PaintStyle, key: 'fills' | 'strokes'): SelectionStyle | null {
  const paint = style.paints[0];
  const styleObject = {} as SingleColorToken;
  if (paint.type === 'SOLID') {
    const { r, g, b } = paint.color;
    const a = paint.opacity;
    styleObject.value = figmaRGBToHex({
      r, g, b, a,
    });
  } else if (paint.type === 'GRADIENT_LINEAR' || paint.type === 'GRADIENT_RADIAL' || paint.type === 'GRADIENT_ANGULAR' || paint.type === 'GRADIENT_DIAMOND') {
    styleObject.value = convertFigmaGradientToString(paint);
  } else {
    return null;
  }
  return {
    ...styleObject,
    name: normalizeStyleName(style.name),
    type: key === 'fills' ? Properties.fill : Properties.borderColor,
  };
}

function convertEffectStyle(style: EffectStyle): SelectionStyle | null {
  const { effects } = style;
  if (!effects.length || !effects.every((effect) => effect.type === 'DROP_SHADOW' || effect.type === 'INNER_SHADOW')) return null;

  // convert paint to object containg x, y, spread, color
  const shadows: TokenBoxshadowValue[] = effects.map((effect) => {
    const rootEffect = effect as DropShadowEffect | InnerShadowEffect;
    const effectObject: TokenBoxshadowValue = {} as TokenBoxshadowValue;

    effectObject.color = figmaRGBToHex(rootEffect.color);
    effectObject.type = convertBoxShadowTypeFromFigma(rootEffect.type);
    effectObject.x = rootEffect.offset.x;
    effectObject.y = rootEffect.offset.y;
    effectObject.blur = rootEffect.radius;
    effectObject.spread = rootEffect.spread || 0;

    return effectObject;
  });

  return {
    value: shadows.length > 1 ? shadows : shadows[0],
    type: Properties.boxShadow,
    name: normalizeStyleName(style.name),
  };
}

function convertTextStyle(style: TextStyle): SelectionStyle {
  return {
    name: normalizeStyleName(style.name),
    value: {
      fontFamily: style.fontName.family,
      fontWeight: style.fontName?.style,
      lineHeight: convertFigmaToLineHeight(style.lineHeight).toString(),
      fontSize: style.fontSize.toString(),
      letterSpacing: convertFigmaToLetterSpacing(style.letterSpacing).toString(),
      paragraphSpacing: style.paragraphSpacing.toString(),
      paragraphIndent: style.paragraphIndent.toString(),
      textCase: convertFigmaToTextCase(style.textCase.toString()),
      textDecoration: convertFigmaToTextDecoration(style.textDecoration.toString()),
    },
    type: Properties.typography,
  };
}

function readStyle(styleId: string, key: StyleKey): SelectionStyle | null {
  const style = figma.getStyleById(styleId);
  if (!style) return null;
  if (key === 'effects') return convertEffectStyle(style as EffectStyle);
  if (key === 'typography') return convertTextStyle(style as TextStyle);
  return convertPaintStyle(style as PaintStyle, key);
}

// Pass the same cache when reading several nodes in one go, as most nodes share a few styles
export default function getAppliedStylesFromNode(node: BaseNode, cache: SelectionStyleCache = new Map()): SelectionStyle[] {
  const localStyles: SelectionStyle[] = [];
  let pluginDataKeys: string[] | undefined;

  const addStyle = (key: StyleKey) => {
    let styleId = getStyleId(node, key);
    if (!styleId) {
      // Most nodes have no backup, so one read of the keys saves a read per property
      pluginDataKeys = pluginDataKeys ?? tokensSharedDataHandler.keys(node);
      if (pluginDataKeys.includes(styleIdBackupKeys[key])) styleId = getStyleIdFromBackup(node, styleIdBackupKeys[key]);
    }
    if (!styleId) return;

    const cacheKey = `${key}:${styleId}`;
    let style = cache.get(cacheKey);
    if (style === undefined) {
      style = readStyle(styleId, key);
      cache.set(cacheKey, style);
    }
    if (style) localStyles.push(style);
  };

  if ('effects' in node) addStyle('effects');
  if ('fills' in node) addStyle('fills');
  if ('strokes' in node) addStyle('strokes');
  if (node.type === 'TEXT') addStyle('typography');

  return localStyles;
}
