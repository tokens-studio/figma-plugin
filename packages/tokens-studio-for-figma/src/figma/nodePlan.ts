import {
  applicationOrder, documentationFields, groupByProperty, PropertyGroup,
} from '@/core/properties/registry';
import type { Properties } from '@/constants/Properties';
import type { MapValuesToTokensResult } from '@/types';
import type { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isPropertyType } from '@/utils/is/isPropertyType';

const literalText = new Set<string>(documentationFields);
const readOnlyNodes = new Set(['CONNECTOR', 'SHAPE_WITH_TEXT', 'STICKY', 'CODE_BLOCK']);

function propertyHasTypography(references: NodeTokenRefMap) {
  return Object.keys(references).some((key) => groupByProperty.get(key) === 'typography');
}

// Plans contain only data. Field-specific checks and variable lookups happen during execution.
export function planNodeProperties(
  nodeType: BaseNode['type'],
  values: MapValuesToTokensResult,
  references: NodeTokenRefMap,
) {
  const remove: Properties[] = [];
  const ignored: string[] = [];
  const groups = new Set<PropertyGroup>();
  const remaining = { ...values };
  const readOnly = readOnlyNodes.has(nodeType);
  Object.entries(values).forEach(([key, value]) => {
    const group = groupByProperty.get(key);
    if (readOnly || !group) {
      ignored.push(key);
    } else if (value === 'none' && !literalText.has(key)) {
      if (isPropertyType(key)) remove.push(key);
      delete remaining[key];
    } else {
      groups.add(group);
    }
  });

  // A text style can be applied from a saved reference even without any resolved values.
  if (nodeType === 'TEXT' && propertyHasTypography(references)) groups.add('typography');
  return {
    remove,
    apply: applicationOrder.filter((group) => groups.has(group)),
    ignored,
    values: remaining,
  };
}
