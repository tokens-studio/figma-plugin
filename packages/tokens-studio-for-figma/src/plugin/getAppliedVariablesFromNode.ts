import { figmaRGBToHex } from '@figma-plugin/helpers';
import { Properties } from '@/constants/Properties';
import { SingleColorToken } from '@/types/tokens';
import convertVariableTypeToProperty from '@/utils/convertVariableTypeToProperty';

export type SelectionVariable = {
  name: string;
  type: Properties;
  value?: string;
};

function getVariableByIdCached(
  variableId: string,
  variableCache?: Map<string, Variable | null>,
): Variable | null {
  if (variableCache && variableCache.has(variableId)) {
    return variableCache.get(variableId) ?? null;
  }
  const variable = figma.variables.getVariableById(variableId);
  if (variableCache) {
    variableCache.set(variableId, variable ?? null);
  }
  return variable;
}

export default function getAppliedVariablesFromNode(
  node: BaseNode,
  variableCache?: Map<string, Variable | null>,
): SelectionVariable[] {
  const localVariables: SelectionVariable[] = [];
  if (node.type !== 'DOCUMENT' && node.type !== 'PAGE' && node.boundVariables) {
    Object.entries(node.boundVariables).forEach(([key, value]) => {
      if ('fills' in node && key === 'fills' && Array.isArray(value)) {
        const variableId = node.boundVariables?.fills?.[0]?.id;
        if (variableId) {
          const variable = getVariableByIdCached(variableId, variableCache);
          if (variable && Array.isArray(node.fills) && node.fills.length > 0) {
            const firstPaint = node.fills[0];
            let variableObject: SingleColorToken | null = {} as SingleColorToken;
            if (firstPaint?.type === 'SOLID') {
              const { r, g, b } = firstPaint.color;
              const a = firstPaint.opacity;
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
              name: variable?.name.split('/').join('.'),
              type: Properties.fill,
            });
          }
        }
      }
      if (key === 'strokes' && Array.isArray(value)) {
        const variableId = node.boundVariables?.strokes?.[0]?.id;

        if (variableId) {
          const variable = getVariableByIdCached(variableId, variableCache);
          if (variable && 'strokes' in node && Array.isArray(node.strokes) && node.strokes.length > 0) {
            const firstPaint = node.strokes[0];
            let variableObject: SingleColorToken | null = {} as SingleColorToken;
            if (firstPaint?.type === 'SOLID') {
              const { r, g, b } = firstPaint.color;
              const a = firstPaint.opacity;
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
              name: variable?.name.split('/').join('.'),
              type: Properties.borderColor,
            });
          }
        }
      }
      if (!Array.isArray(value) && key in node) {
        const variableId = value.id;
        if (variableId && typeof variableId === 'string') {
          const variable = getVariableByIdCached(variableId, variableCache);
          if (variable) {
            localVariables.push({
              name: variable?.name.split('/').join('.'),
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
