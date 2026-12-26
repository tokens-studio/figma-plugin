import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { transformValue } from './helpers';
import { bindAll, hasNumericField } from './applyNumericFields';
import { borderSides } from '@/core/properties/fields';

const strokeFields = borderSides.map(({ field }) => field);

export async function applyBorderWidthValuesOnNode(
  node: BaseNode,
  data: NodeTokenRefMap,
  values: MapValuesToTokensResult,
  baseFontSize: string,
) {
  // Applies border width tokens
  if (
    'strokeWeight' in node
    && typeof values.borderWidth !== 'undefined'
    && typeof data.borderWidth !== 'undefined'
    && isPrimitiveValue(values.borderWidth)
  ) {
    // Figma binds strokes per side on rectangles, but directly on shapes such as ellipses.
    const fields = strokeFields.every((field) => field in node) ? strokeFields : ['strokeWeight'] as const;
    if (!(await bindAll(node, fields, data.borderWidth))) {
      node.strokeWeight = transformValue(String(values.borderWidth), 'borderWidth', baseFontSize);
    }
  }

  for (const { field, width: key } of borderSides) {
    const token = data[key];
    const value = values[key];
    if (hasNumericField(node, field) && token !== undefined && value !== undefined
      && !(await tryApplyVariableId(node, field, token))) {
      node[field] = transformValue(String(value), key, baseFontSize);
    }
  }
}
