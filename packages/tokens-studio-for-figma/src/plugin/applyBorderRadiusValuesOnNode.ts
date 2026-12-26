import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { transformValue } from './helpers';
import { bindAll, expandShorthand, hasNumericField } from './applyNumericFields';
import { corners } from '@/core/properties/fields';

const radiusFields = corners.map(([field]) => field);

export async function applyBorderRadiusValuesOnNode(
  node: BaseNode,
  data: NodeTokenRefMap,
  values: MapValuesToTokensResult,
  baseFontSize: string,
) {
  // These FigJam nodes expose read-only corner radii.
  if (node.type === 'CONNECTOR' || node.type === 'SHAPE_WITH_TEXT') return;

  if (data.borderRadius !== undefined && isPrimitiveValue(values.borderRadius)) {
    const parts = String(values.borderRadius).split(' ');
    if (parts.length === 1 && 'cornerRadius' in node) {
      if (!(await bindAll(node, radiusFields, data.borderRadius))) {
        node.cornerRadius = transformValue(parts[0], 'borderRadius', baseFontSize);
      }
    } else if (parts.length >= 2 && parts.length <= 4 && 'topLeftRadius' in node) {
      [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius] = expandShorthand(parts, 'borderRadius', baseFontSize);
    }
  }

  for (const [field, key] of corners) {
    const token = data[key];
    const value = values[key];
    if (hasNumericField(node, field) && token !== undefined && isPrimitiveValue(value)
      && !(await tryApplyVariableId(node, field, token))) {
      node[field] = transformValue(String(value), 'borderRadius', baseFontSize);
    }
  }
}
