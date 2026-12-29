import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';
import { defaultTokenValueRetriever } from '@/plugin/TokenValueRetriever';

function isVariableValueOnNode(node: SceneNode, type: VariableBindableNodeField, variable: Variable) {
  const valueOnVariable = variable.resolveForConsumer(node).value;
  const valueOnNode = node[type as keyof typeof node];
  if (typeof valueOnNode === 'number' && typeof valueOnVariable === 'number' && type === 'opacity') {
    // We need to account for floating point precision errors when comparing numbers
    const epsilon = 0.0001;
    const variableValue = valueOnVariable / 100; // normalize value to 0-1, Figma's variable needs those to be 1-100, but applied they return 0-1
    return Math.abs(variableValue - valueOnNode) < epsilon;
  }

  // Equality check. If the value on the variable is the same as the value on the node, we consider it a success, otherwise we'd return false and we'd apply the raw value.
  return valueOnVariable === valueOnNode;
}

// Binding a variable also turns a hug or fill dimension into a fixed one, so those can't be skipped
function isFixedDimension(node: SceneNode, type: VariableBindableNodeField) {
  if (type === 'width') return 'layoutSizingHorizontal' in node && node.layoutSizingHorizontal === 'FIXED';
  if (type === 'height') return 'layoutSizingVertical' in node && node.layoutSizingVertical === 'FIXED';
  return true;
}

export async function tryApplyVariableId(node: SceneNode, type: VariableBindableNodeField, token: string) {
  const { applyVariablesStylesOrRawValue } = defaultTokenValueRetriever;
  if (applyVariablesStylesOrRawValue !== ApplyVariablesStylesOrRawValues.VARIABLES_STYLES) return false;

  const variable = await defaultTokenValueRetriever.getVariableReference(token);

  if (variable && type in node) {
    try {
      // Writing to a layer is expensive in Figma even if nothing changes, above all inside component sets
      const boundVariable = node.boundVariables?.[type] as VariableAlias | undefined;
      if (
        boundVariable?.id === variable.id
        && isFixedDimension(node, type)
        && isVariableValueOnNode(node, type, variable)
      ) return true;

      node.setBoundVariable(type, variable);
      if (node.boundVariables?.[type] !== undefined) {
        return isVariableValueOnNode(node, type, variable);
      }
    } catch (e) {
      console.log('error', e);
    }
  }
  return false;
}
