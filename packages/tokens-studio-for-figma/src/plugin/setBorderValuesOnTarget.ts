import { SingleBorderToken } from '@/types/tokens';
import { isPrimitiveValue } from '@/utils/is';
import { transformValue } from './helpers';
import getFigmaDashPattern from './getFigmaDashPattern';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';

import { hasNumericField } from './applyNumericFields';
import type { borderSides } from '@/core/properties/fields';

export default async function setBorderValuesOnTarget(
  target: BaseNode,
  token: Pick<SingleBorderToken, 'value'>,
  baseFontSize: string,
  field: typeof borderSides[number]['field'] | 'strokeWeight' = 'strokeWeight',
  widthTokenName?: string,
) {
  const { width, style } = token.value;
  try {
    if (isPrimitiveValue(width) && hasNumericField(target, field)) {
      // Only a side width can refer to a separate token.
      const reference = field === 'strokeWeight' ? width : widthTokenName ?? String(width);
      if (!(await tryApplyVariableId(target, field, reference))) {
        target[field] = transformValue(String(width), 'borderWidth', baseFontSize);
      }
    }

    if (typeof style === 'string' && 'dashPattern' in target) {
      target.dashPattern = style === 'dashed'
        ? getFigmaDashPattern(transformValue(String(width), 'borderWidth', baseFontSize))
        : [0, 0];
    }
  } catch (e) {
    console.log('error setting border token', e);
  }
}
