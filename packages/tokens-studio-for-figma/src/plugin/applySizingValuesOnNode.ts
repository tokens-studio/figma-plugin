import { sizeConstraints } from '@/core/properties/registry';
import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { isAutoLayout } from '@/utils/isAutoLayout';
import { isPartOfInstance } from '@/utils/is/isPartOfInstance';
import { transformValue } from './helpers';
import { bindAll, hasNumericField } from './applyNumericFields';

function inAutoLayout(node: BaseNode | null) {
  return node && node.type !== 'DOCUMENT' && node.type !== 'PAGE' && isAutoLayout(node);
}

type SizeKey = 'sizing' | 'width' | 'height';

function resize(node: Extract<SceneNode, { resize: unknown }>, key: SizeKey, value: string, baseFontSize: string) {
  if (value.trim() === '100%') {
    const { parent } = node;
    if ('layoutAlign' in node && inAutoLayout(parent)) {
      node.layoutAlign = 'STRETCH';
      return;
    }
    if (parent) {
      if (key === 'width' && 'width' in parent) {
        node.resize(parent.width, node.height);
        return;
      }
      if (key === 'height' && 'height' in parent) {
        node.resize(node.width, parent.height);
        return;
      }
      if (key === 'sizing' && 'width' in parent && 'height' in parent) {
        node.resize(parent.width, parent.height);
        return;
      }
    }
  }

  const size = transformValue(value, 'sizing', baseFontSize);
  node.resize(key === 'height' ? node.width : size, key === 'width' ? node.height : size);
}

export async function applySizingValuesOnNode(
  node: BaseNode,
  data: NodeTokenRefMap,
  values: MapValuesToTokensResult,
  baseFontSize: string,
) {
  if ('resize' in node) {
    // Apply the shared size first so individual axes can override it.
    for (const key of ['sizing', 'width', 'height'] as const) {
      const token = data[key];
      const value = values[key];
      if (token !== undefined && isPrimitiveValue(value)
        && !(await bindAll(node, key === 'sizing' ? ['width', 'height'] : [key], token))) {
        resize(node, key, String(value), baseFontSize);
      }
    }
  }

  // Constraints only apply to auto layout frames and their direct children.
  if (node.type === 'DOCUMENT' || node.type === 'PAGE' || isPartOfInstance(node.id)
    || !(isAutoLayout(node) || inAutoLayout(node.parent))) return;

  for (const field of sizeConstraints) {
    const token = data[field];
    const value = values[field];
    if (hasNumericField(node, field) && token !== undefined && isPrimitiveValue(value)
      && !(await tryApplyVariableId(node, field, token))) {
      node[field] = transformValue(String(value), 'sizing', baseFontSize);
    }
  }
}
