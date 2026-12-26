import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { transformValue } from './helpers';
import { bindAll, expandShorthand, hasNumericField } from './applyNumericFields';

async function applyItemSpacing(node: Extract<SceneNode, { itemSpacing: number }>, token: string, value: string, baseFontSize: string) {
  // Reset the alignment when switching away from AUTO.
  if (node.primaryAxisAlignItems === 'SPACE_BETWEEN') node.primaryAxisAlignItems = 'MIN';
  if (!(await tryApplyVariableId(node, 'itemSpacing', token))) {
    node.itemSpacing = transformValue(value, 'spacing', baseFontSize);
  }
}

// A dimension or number applied without an explicit property defaults to spacing or square sizing.
export async function applyDimensionAndNumber(
  node: BaseNode,
  data: NodeTokenRefMap,
  values: MapValuesToTokensResult,
  baseFontSize: string,
) {
  for (const key of ['dimension', 'number'] as const) {
    const token = data[key];
    const value = values[key];
    if (token !== undefined && isPrimitiveValue(value)) {
      if ('itemSpacing' in node) {
        await applyItemSpacing(node, token, String(value), baseFontSize);
      } else if ('resize' in node && !(await bindAll(node, ['width', 'height'], token))) {
        const size = transformValue(String(value), 'sizing', baseFontSize);
        node.resize(size, size);
      }
    }
  }
}

export async function applySpacingValuesOnNode(
  node: BaseNode,
  data: NodeTokenRefMap,
  values: MapValuesToTokensResult,
  baseFontSize: string,
) {
  // Applies spacing type tokens
  if (
    'paddingLeft' in node
    && typeof values.spacing !== 'undefined'
    && typeof data.spacing !== 'undefined'
    && isPrimitiveValue(values.spacing)
  ) {
    const parts = String(values.spacing).split(' ');
    if (parts.length === 1) {
      if (!(await bindAll(node, ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom'], data.spacing))) {
        const spacing = transformValue(parts[0], 'spacing', baseFontSize);
        node.paddingLeft = spacing;
        node.paddingRight = spacing;
        node.paddingTop = spacing;
        node.paddingBottom = spacing;
      }
    } else if (parts.length <= 4) {
      [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft] = expandShorthand(parts, 'spacing', baseFontSize);
    }
  }

  const axes = [
    ['horizontalPadding', 'paddingLeft', 'paddingRight'],
    ['verticalPadding', 'paddingTop', 'paddingBottom'],
  ] as const;
  for (const [key, first, second] of axes) {
    const token = data[key];
    const value = values[key];
    if (hasNumericField(node, first) && hasNumericField(node, second) && token !== undefined && isPrimitiveValue(value)
      && !(await bindAll(node, [first, second], token))) {
      const padding = transformValue(String(value), 'spacing', baseFontSize);
      node[first] = padding;
      node[second] = padding;
    }
  }

  if ('itemSpacing' in node && data.itemSpacing !== undefined && isPrimitiveValue(values.itemSpacing)) {
    if (String(values.itemSpacing) === 'AUTO') {
      node.primaryAxisAlignItems = 'SPACE_BETWEEN';
    } else {
      await applyItemSpacing(node, data.itemSpacing, String(values.itemSpacing), baseFontSize);
    }
  }

  for (const field of ['counterAxisSpacing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'] as const) {
    const token = data[field];
    const value = values[field];
    if (hasNumericField(node, field) && token !== undefined && isPrimitiveValue(value)
      && !(await tryApplyVariableId(node, field, token))) {
      node[field] = transformValue(String(value), 'spacing', baseFontSize);
    }
  }
}
