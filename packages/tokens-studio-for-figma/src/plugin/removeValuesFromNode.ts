import { Properties } from '@/constants/Properties';
import { resetNodeRotation } from '@/plugin/rotateNode';

import { hasNumericField } from './applyNumericFields';
import { borderSides, numericByName } from '@/core/properties/fields';

export default function removeValuesFromNode(node: BaseNode, prop: Properties) {
  const descriptor = numericByName.get(prop);
  if (descriptor) {
    const { field, clear } = descriptor;
    if (clear && field in node && hasNumericField(node, clear) && node[clear] !== undefined) node[clear] = 0;
    return;
  }
  const side = borderSides.find(({ border }) => prop === border);
  if (side) {
    if (hasNumericField(node, side.field) && node[side.field] !== undefined) {
      node[side.field] = 0;
      if ('strokes' in node && !borderSides.some((entry) => (node[entry.field] ?? 0) > 0)) node.strokes = [];
    }
    if ('dashPattern' in node && node.dashPattern !== undefined) node.dashPattern = [0, 0];
    return;
  }

  switch (prop) {
    case 'width':
    case 'height':
    case 'dimension':
      if (prop === 'dimension' && 'itemSpacing' in node) node.itemSpacing = 0;
      if ('resize' in node) {
        const { width, height } = node;
        node.resize(prop === 'height' ? width : 0.1, prop === 'width' ? height : 0.1);
        node.resize(width, height);
      }
      break;
    case 'borderRadius':
      if (
        'cornerRadius' in node
        && typeof node.cornerRadius !== 'undefined'
        && node.type !== 'SHAPE_WITH_TEXT'
        && node.type !== 'CONNECTOR'
      ) {
        node.cornerRadius = 0;
      }
      break;
    case 'borderWidth':
      if ('strokeWeight' in node && typeof node.strokeWeight !== 'undefined') {
        node.strokeWeight = 0;
      }
      break;
    case 'boxShadow':
      if ('effects' in node && typeof node.effects !== 'undefined') {
        node.effects = node.effects.filter((effect) => effect.type !== 'DROP_SHADOW');
      }
      break;
    case 'backgroundBlur':
      if ('effects' in node && typeof node.effects !== 'undefined') {
        node.effects = node.effects.filter((effect) => effect.type !== 'BACKGROUND_BLUR');
      }
      break;
    case 'rotation':
      if ('relativeTransform' in node && typeof node.relativeTransform !== 'undefined') {
        resetNodeRotation(node);
      }
      break;
    case 'opacity':
      if (
        'opacity' in node
        && typeof node.opacity !== 'undefined'
        && node.type !== 'STICKY'
        && node.type !== 'SHAPE_WITH_TEXT'
        && node.type !== 'CODE_BLOCK'
        && node.type !== 'CONNECTOR'
      ) {
        node.opacity = 1;
      }
      break;
    case 'asset':
    case 'fill':
      if ('fills' in node && typeof node.fills !== 'undefined') {
        node.fills = [];
      }
      break;
    case 'borderColor':
      if ('strokes' in node && typeof node.strokes !== 'undefined') {
        node.strokes = [];
      }
      break;
    case 'spacing':
      if ('paddingLeft' in node && typeof node.paddingLeft !== 'undefined') {
        node.paddingLeft = 0;
        node.paddingRight = 0;
        node.paddingTop = 0;
        node.paddingBottom = 0;
      }
      break;
    case 'itemSpacing':
      if (hasNumericField(node, prop) && node[prop] !== undefined) node[prop] = 0;
      break;
    case 'horizontalPadding':
      if ('paddingLeft' in node && typeof node.paddingLeft !== 'undefined') {
        node.paddingLeft = 0;
        node.paddingRight = 0;
      }
      break;
    case 'verticalPadding':
      if ('paddingTop' in node && typeof node.paddingTop !== 'undefined') {
        node.paddingTop = 0;
        node.paddingBottom = 0;
      }
      break;
    case 'border':
      if ('strokes' in node && typeof node.strokes !== 'undefined') {
        node.strokes = [];
      }
      if ('strokeWeight' in node && typeof node.strokeWeight !== 'undefined') {
        node.strokeWeight = 0;
      }
      if ('dashPattern' in node && typeof node.dashPattern !== 'undefined') {
        node.dashPattern = [0, 0];
      }
      break;
    case 'visibility':
      if ('visible' in node && typeof node.visible !== 'undefined') {
        node.visible = true;
      }
      break;
    case 'textDecoration':
      if ('textDecoration' in node && typeof node.textDecoration !== 'undefined') {
        node.textDecoration = 'NONE';
      }
      break;
    default:
      break;
  }
}
