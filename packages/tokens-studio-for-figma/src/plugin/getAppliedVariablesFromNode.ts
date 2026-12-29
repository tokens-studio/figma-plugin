import { clone, figmaRGBToHex } from '@figma-plugin/helpers';
import { Properties } from '@/constants/Properties';
import { SingleColorToken } from '@/types/tokens';
import convertVariableTypeToProperty from '@/utils/convertVariableTypeToProperty';

export type SelectionVariable = {
  name: string;
  type: Properties;
  value?: string;
};

// Token name per variable id, or null if there is no such variable
export type VariableNameCache = Map<string, string | null>;

function getVariableTokenName(variableId: string, cache: VariableNameCache) {
  let name = cache.get(variableId);
  if (name === undefined) {
    name = figma.variables.getVariableById(variableId)?.name.split('/').join('.') ?? null;
    cache.set(variableId, name);
  }
  return name;
}

// Pass the same cache when reading several nodes in one go, as most nodes share a few variables
export default function getAppliedVariablesFromNode(node: BaseNode, cache: VariableNameCache = new Map()): SelectionVariable[] {
  const localVariables: SelectionVariable[] = [];
  // Every read of boundVariables builds a new object in Figma, so it is only read once
  const boundVariables = node.type !== 'DOCUMENT' && node.type !== 'PAGE' ? node.boundVariables : undefined;
  if (boundVariables) {
    Object.entries(boundVariables).forEach(([key, value]) => {
      if ('fills' in node && key === 'fills' && Array.isArray(value)) {
        const variableId = boundVariables.fills?.[0].id;
        if (variableId) {
          const variableName = getVariableTokenName(variableId, cache);
          if (variableName !== null) {
            const paint = clone(node.fills);
            let variableObject: SingleColorToken | null = {} as SingleColorToken;
            if (paint[0].type === 'SOLID') {
              const { r, g, b } = paint[0].color;
              const a = paint[0].opacity;
              variableObject.value = figmaRGBToHex({
                r,
                g,
                b,
                a,
              });
            } else {
              variableObject = null;
            }
            localVariables.push({
              ...variableObject,
              name: variableName,
              type: Properties.fill,
            });
          }
        }
      }
      if (key === 'strokes' && Array.isArray(value)) {
        const variableId = boundVariables.strokes?.[0].id;

        if (variableId) {
          const variableName = getVariableTokenName(variableId, cache);
          if (variableName !== null && 'strokes' in node && typeof node.strokes !== 'undefined') {
            const paint = clone(node.strokes);
            let variableObject: SingleColorToken | null = {} as SingleColorToken;
            if (paint[0].type === 'SOLID') {
              const { r, g, b } = paint[0].color;
              const a = paint[0].opacity;
              variableObject.value = figmaRGBToHex({
                r,
                g,
                b,
                a,
              });
            } else {
              variableObject = null;
            }
            localVariables.push({
              ...variableObject,
              name: variableName,
              type: Properties.borderColor,
            });
          }
        }
      }
      if (!Array.isArray(value) && key in node) {
        const variableId = value.id;
        if (variableId && typeof variableId === 'string') {
          const variableName = getVariableTokenName(variableId, cache);
          if (variableName !== null) {
            localVariables.push({
              name: variableName,
              type: convertVariableTypeToProperty(key),
              // @TODO:: Rightnow, We get value from node directly. We Should investigate whether we can get value from variable by current mode. Rightnow, seems like that there is noway to know the current mode
              ...(key in node && { value: String(node[key as keyof typeof node]) }),
            });
          }
        }
      }
    });
  }

  return localVariables;
}
