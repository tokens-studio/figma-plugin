import get from 'just-safe-get';
import { Properties } from '@/constants/Properties';
import { notifySelection } from './notifiers';
import removeValuesFromNode from './removeValuesFromNode';
import { NodeManagerNode } from './NodeManager';
import { tokensSharedDataHandler } from './SharedDataHandler';
import { SelectionGroup, SelectionValue } from '@/types';
import { TokenTypes } from '@/constants/TokenTypes';
import getAppliedStylesFromNode, { SelectionStyle, SelectionStyleCache } from './getAppliedStylesFromNode';
import getAppliedVariablesFromNode, { SelectionVariable, VariableNameCache } from './getAppliedVariablesFromNode';

// @TODO FIX TYPINGS! Missing or bad typings are very difficult for other developers to work in

type AppliedValues = { styles: SelectionStyle[], variables: SelectionVariable[] };

// Reads the styles and variables of each node once and looks up each style and variable once. Only use a reader
// within one synchronous run, as it doesn't notice changes to the document.
function createAppliedValuesReader() {
  const appliedValues = new Map<NodeManagerNode, AppliedValues>();
  const styleCache: SelectionStyleCache = new Map();
  const variableCache: VariableNameCache = new Map();

  return (entry: NodeManagerNode): AppliedValues => {
    let values = appliedValues.get(entry);
    if (!values) {
      values = {
        styles: getAppliedStylesFromNode(entry.node, styleCache),
        variables: getAppliedVariablesFromNode(entry.node, variableCache),
      };
      appliedValues.set(entry, values);
    }
    return values;
  };
}

export function transformPluginDataToSelectionValues(
  pluginData: NodeManagerNode[],
  readAppliedValues = createAppliedValuesReader(),
): SelectionGroup[] {
  // First group per type and value, so that finding it doesn't require going through all groups
  const groupsByType = new Map<string, Map<SelectionGroup['value'], SelectionGroup>>();

  const selectionValues = pluginData.reduce<SelectionGroup[]>((acc, curr) => {
    const { tokens, id, node: { name, type } } = curr;
    // Types that already have a token, variable or style on this node
    const appliedTypes = new Set<string>();

    const addGroup = (group: SelectionGroup) => {
      acc.push(group);
      appliedTypes.add(group.type);
      const groupsByValue = groupsByType.get(group.type) ?? new Map<SelectionGroup['value'], SelectionGroup>();
      if (!groupsByValue.has(group.value)) groupsByValue.set(group.value, group);
      groupsByType.set(group.type, groupsByValue);
    };

    // First we add plugin tokens
    Object.entries(tokens).forEach(([key, value]) => {
      const existing = groupsByType.get(key)?.get(value);
      if (existing) {
        existing.nodes.push({ id, name, type });
        appliedTypes.add(key);
      } else {
        const category = get(Properties, key) as Properties | TokenTypes;

        addGroup({
          value, type: key, category, nodes: [{ id, name, type }], appliedType: 'token',
        });
      }
    });

    const { styles: localStyles, variables: localVariables } = readAppliedValues(curr);

    // Second we add variables
    localVariables.forEach((variable) => {
      // Check if the token has been applied. If the token has been applied then we don't add variable.
      if (!appliedTypes.has(variable.type)) {
        const category = get(Properties, variable.type) as Properties | TokenTypes;
        addGroup({
          value: variable.name,
          type: variable.type,
          category,
          nodes: [{ id, name, type }],
          resolvedValue: variable.value,
          appliedType: 'variable',
        });
      }
    });

    // Third we add styles
    localStyles.forEach((style) => {
      // Check if the token or variable has been applied. If the token has been applied then we don't add style.
      if (!appliedTypes.has(style.type)) {
        const category = get(Properties, style.type) as Properties | TokenTypes;
        addGroup({
          value: style.name,
          type: style.type,
          category,
          nodes: [{ id, name, type }],
          resolvedValue: style.value,
          appliedType: 'style',
        });
      }
    });
    return acc;
  }, []);

  return selectionValues;
}

export function transformPluginDataToMainNodeSelectionValues(
  pluginData: NodeManagerNode[],
  readAppliedValues = createAppliedValuesReader(),
): SelectionValue[] {
  const mainNodeSelectionValues = pluginData.reduce<SelectionValue[]>((acc, curr) => {
    const { styles: localStyles, variables: localVariables } = readAppliedValues(curr);

    // Fist we add styles. And then variables. This way, styles will be override by the variables
    localStyles.forEach((style) => {
      acc.push({
        [style.type]: style.name,
      });
    });

    // Second we add variables. And then tokens. This way, variables will be override by the tokens
    localVariables.forEach((style) => {
      acc.push({
        [style.type]: style.name,
      });
    });
    acc.push(curr.tokens);
    return acc;
  }, []);
  return mainNodeSelectionValues;
}

export type SelectionContent = {
  selectionValues?: SelectionGroup[]
  mainNodeSelectionValues: SelectionValue[]
  selectedNodes: number
};

export async function sendPluginValues({ nodes, shouldSendSelectionValues }: { nodes: readonly NodeManagerNode[], shouldSendSelectionValues: boolean }): Promise<SelectionContent> {
  // Big O(n * m) (n = amount of nodes, m = amount of applied tokens in the node)
  let mainNodeSelectionValues: SelectionValue[] = [];
  let selectionValues;
  // TODO: Handle all selected nodes share the same properties
  // TODO: Handle many selected and mixed (for Tokens tab)
  if (Array.isArray(nodes) && nodes?.length > 0) {
    const readAppliedValues = createAppliedValuesReader();
    if (shouldSendSelectionValues) selectionValues = transformPluginDataToSelectionValues(nodes, readAppliedValues);
    mainNodeSelectionValues = transformPluginDataToMainNodeSelectionValues(nodes, readAppliedValues);
  }
  const selectedNodes = figma.currentPage.selection.length;
  notifySelection({ selectionValues: selectionValues ?? [], mainNodeSelectionValues, selectedNodes });
  return { selectionValues, mainNodeSelectionValues, selectedNodes };
}

export async function removePluginData({ nodes, key, shouldRemoveValues = true }: { nodes: readonly (BaseNode | SceneNode)[], key?: Properties, shouldRemoveValues?: boolean }) {
  return Promise.all(nodes.map(async (node) => {
    if (key) {
      tokensSharedDataHandler.set(node, key, '');
      if (shouldRemoveValues) {
        removeValuesFromNode(node, key);
      }
    } else {
      Object.values(Properties).forEach((prop) => {
        tokensSharedDataHandler.set(node, prop, '');
        if (shouldRemoveValues) {
          removeValuesFromNode(node, prop);
        }
      });
    }
  }));
}

export async function setNonePluginData({ nodes, key }: { nodes: readonly (BaseNode | SceneNode)[], key: Properties }) {
  return Promise.all(nodes.map(async (node) => {
    tokensSharedDataHandler.set(node, key, 'none');
    removeValuesFromNode(node, key);
  }));
}
