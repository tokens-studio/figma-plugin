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
