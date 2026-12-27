import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { transformValue } from './helpers';
import { applyNumericProperties, bindAll } from './applyNumericFields';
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

  await applyNumericProperties('strokeWidth', node, data, values, baseFontSize);
}
