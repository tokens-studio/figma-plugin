import { NumericGroup, numericProperties } from '@/core/properties/fields';
import type { MapValuesToTokensResult } from '@/types';
import type { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { transformValue } from './helpers';

// Figma exposes different fields on different node types. Check each override independently.
export function hasNumericField<K extends VariableBindableNodeField>(
  node: BaseNode,
  field: K,
): node is SceneNode & Record<K, number | null> {
  return field in node;
}

// Keep binding sequential and stop at the first failure so the caller can apply the raw value.
export async function bindAll(node: SceneNode, fields: readonly VariableBindableNodeField[], token: string) {
  for (const field of fields) {
    if (!(await tryApplyVariableId(node, field, token))) return false;
  }
  return true;
}

// CSS shorthand for padding (clockwise from top) and radii (clockwise from top left).
export function expandShorthand(parts: string[], type: 'spacing' | 'borderRadius', baseFontSize: string) {
  const [first, second, third = first, fourth = second] = parts.map((value) => transformValue(value, type, baseFontSize));
  return [first, second, third, fourth] as const;
}

export async function applyNumericProperties(
  group: NumericGroup,
  node: BaseNode,
  data: NodeTokenRefMap,
  values: MapValuesToTokensResult,
  baseFontSize: string,
) {
  for (const { field, name, transform } of numericProperties[group]) {
    const token = data[name];
    const value = values[name];
    if (hasNumericField(node, field) && token !== undefined && value !== undefined
      && (group === 'strokeWidth' || isPrimitiveValue(value))
      && !(await tryApplyVariableId(node, field, token))) {
      node[field] = transformValue(String(value), transform, baseFontSize);
    }
  }
}
