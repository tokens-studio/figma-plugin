import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPrimitiveValue } from '@/utils/is';
import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { setNumberIfChanged } from '@/utils/setNumberIfChanged';
import { transformValue } from './helpers';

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
    const individualSpacing = String(values.spacing).split(' ');
    const spacing = transformValue(String(values.spacing), 'spacing', baseFontSize);
    switch (individualSpacing.length) {
      case 1:
        if (
          !(
            (await tryApplyVariableId(node, 'paddingLeft', data.spacing))
            && (await tryApplyVariableId(node, 'paddingRight', data.spacing))
            && (await tryApplyVariableId(node, 'paddingTop', data.spacing))
            && (await tryApplyVariableId(node, 'paddingBottom', data.spacing))
          )
        ) {
          setNumberIfChanged(node, 'paddingLeft', spacing);
          setNumberIfChanged(node, 'paddingRight', spacing);
          setNumberIfChanged(node, 'paddingTop', spacing);
          setNumberIfChanged(node, 'paddingBottom', spacing);
        }
        break;
      case 2:
        setNumberIfChanged(node, 'paddingTop', transformValue(String(individualSpacing[0]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingRight', transformValue(String(individualSpacing[1]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingBottom', transformValue(String(individualSpacing[0]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingLeft', transformValue(String(individualSpacing[1]), 'spacing', baseFontSize));
        break;
      case 3:
        setNumberIfChanged(node, 'paddingTop', transformValue(String(individualSpacing[0]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingRight', transformValue(String(individualSpacing[1]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingBottom', transformValue(String(individualSpacing[2]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingLeft', transformValue(String(individualSpacing[1]), 'spacing', baseFontSize));
        break;
      case 4:
        setNumberIfChanged(node, 'paddingTop', transformValue(String(individualSpacing[0]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingRight', transformValue(String(individualSpacing[1]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingBottom', transformValue(String(individualSpacing[2]), 'spacing', baseFontSize));
        setNumberIfChanged(node, 'paddingLeft', transformValue(String(individualSpacing[3]), 'spacing', baseFontSize));
        break;
      default:
        break;
    }
  }
  if (
    'paddingLeft' in node
    && typeof values.horizontalPadding !== 'undefined'
    && typeof data.horizontalPadding !== 'undefined'
    && isPrimitiveValue(values.horizontalPadding)
  ) {
    if (
      !(
        (await tryApplyVariableId(node, 'paddingLeft', data.horizontalPadding))
        && (await tryApplyVariableId(node, 'paddingRight', data.horizontalPadding))
      )
    ) {
      const horizontalPadding = transformValue(String(values.horizontalPadding), 'spacing', baseFontSize);
      setNumberIfChanged(node, 'paddingLeft', horizontalPadding);
      setNumberIfChanged(node, 'paddingRight', horizontalPadding);
    }
  }
  if (
    'paddingTop' in node
    && typeof values.verticalPadding !== 'undefined'
    && typeof data.verticalPadding !== 'undefined'
    && isPrimitiveValue(values.verticalPadding)
  ) {
    if (
      !(
        (await tryApplyVariableId(node, 'paddingTop', data.verticalPadding))
        && (await tryApplyVariableId(node, 'paddingBottom', data.verticalPadding))
      )
    ) {
      const verticalPadding = transformValue(String(values.verticalPadding), 'spacing', baseFontSize);
      setNumberIfChanged(node, 'paddingTop', verticalPadding);
      setNumberIfChanged(node, 'paddingBottom', verticalPadding);
    }
  }

  if (
    'itemSpacing' in node
    && typeof values.itemSpacing !== 'undefined'
    && typeof data.itemSpacing !== 'undefined'
    && isPrimitiveValue(values.itemSpacing)
  ) {
    const itemSpacingValue = String(values.itemSpacing);

    if (itemSpacingValue === 'AUTO') {
      // Set alignment to SPACE_BETWEEN for AUTO spacing
      node.primaryAxisAlignItems = 'SPACE_BETWEEN';
      // Don't set itemSpacing when using AUTO
    } else {
      // FIX: When switching from AUTO to a non-AUTO value, reset alignment to MIN
      if (node.primaryAxisAlignItems === 'SPACE_BETWEEN') {
        node.primaryAxisAlignItems = 'MIN';
      }

      // Apply the actual spacing value
      if (!(await tryApplyVariableId(node, 'itemSpacing', data.itemSpacing))) {
        setNumberIfChanged(node, 'itemSpacing', transformValue(itemSpacingValue, 'spacing', baseFontSize));
      }
    }
  }

  if (
    'counterAxisSpacing' in node
    && typeof values.counterAxisSpacing !== 'undefined'
    && typeof data.counterAxisSpacing !== 'undefined'
    && isPrimitiveValue(values.counterAxisSpacing)
  ) {
    if (!(await tryApplyVariableId(node, 'counterAxisSpacing', data.counterAxisSpacing))) {
      setNumberIfChanged(node, 'counterAxisSpacing', transformValue(String(values.counterAxisSpacing), 'spacing', baseFontSize));
    }
  }

  if (
    'paddingTop' in node
    && typeof values.paddingTop !== 'undefined'
    && typeof data.paddingTop !== 'undefined'
    && isPrimitiveValue(values.paddingTop)
  ) {
    if (!(await tryApplyVariableId(node, 'paddingTop', data.paddingTop))) {
      setNumberIfChanged(node, 'paddingTop', transformValue(String(values.paddingTop), 'spacing', baseFontSize));
    }
  }
  if (
    'paddingRight' in node
    && typeof values.paddingRight !== 'undefined'
    && typeof data.paddingRight !== 'undefined'
    && isPrimitiveValue(values.paddingRight)
  ) {
    if (!(await tryApplyVariableId(node, 'paddingRight', data.paddingRight))) {
      setNumberIfChanged(node, 'paddingRight', transformValue(String(values.paddingRight), 'spacing', baseFontSize));
    }
  }

  if (
    'paddingBottom' in node
    && typeof values.paddingBottom !== 'undefined'
    && typeof data.paddingBottom !== 'undefined'
    && isPrimitiveValue(values.paddingBottom)
  ) {
    if (!(await tryApplyVariableId(node, 'paddingBottom', data.paddingBottom))) {
      setNumberIfChanged(node, 'paddingBottom', transformValue(String(values.paddingBottom), 'spacing', baseFontSize));
    }
  }

  if (
    'paddingLeft' in node
    && typeof values.paddingLeft !== 'undefined'
    && typeof data.paddingLeft !== 'undefined'
    && isPrimitiveValue(values.paddingLeft)
  ) {
    if (!(await tryApplyVariableId(node, 'paddingLeft', data.paddingLeft))) {
      setNumberIfChanged(node, 'paddingLeft', transformValue(String(values.paddingLeft), 'spacing', baseFontSize));
    }
  }
}
