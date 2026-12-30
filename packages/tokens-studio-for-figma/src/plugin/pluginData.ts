import get from 'just-safe-get';
import { Properties } from '@/constants/Properties';
import { notifySelection } from './notifiers';
import removeValuesFromNode from './removeValuesFromNode';
import { NodeManagerNode } from './NodeManager';
import { tokensSharedDataHandler } from './SharedDataHandler';
import { SelectionGroup, SelectionValue } from '@/types';
import { TokenTypes } from '@/constants/TokenTypes';
import getAppliedStylesFromNode, { SelectionStyle } from './getAppliedStylesFromNode';
import getAppliedVariablesFromNode, { SelectionVariable } from './getAppliedVariablesFromNode';

export type SelectionLookupCaches = {
  variablesById: Map<string, Variable | null>;
  stylesById: Map<string, BaseStyle | null>;
  appliedVariablesByNode?: WeakMap<BaseNode, SelectionVariable[]>;
  appliedStylesByNode?: WeakMap<BaseNode, SelectionStyle[]>;
};

function createSelectionLookupCaches(): SelectionLookupCaches {
  return {
    variablesById: new Map(),
    stylesById: new Map(),
    appliedVariablesByNode: new WeakMap(),
    appliedStylesByNode: new WeakMap(),
  };
}

function getCachedAppliedVariables(
  node: BaseNode,
  caches: SelectionLookupCaches,
): SelectionVariable[] {
  const existing = caches.appliedVariablesByNode?.get(node);
  if (existing) {
    return existing;
  }
  const variables = getAppliedVariablesFromNode(node, caches.variablesById);
  caches.appliedVariablesByNode?.set(node, variables);
  return variables;
}

function getCachedAppliedStyles(
  node: BaseNode,
  caches: SelectionLookupCaches,
): SelectionStyle[] {
  const existing = caches.appliedStylesByNode?.get(node);
  if (existing) {
    return existing;
  }
  const styles = getAppliedStylesFromNode(node, caches.stylesById);
  caches.appliedStylesByNode?.set(node, styles);
  return styles;
}

// @TODO FIX TYPINGS! Missing or bad typings are very difficult for other developers to work in

export function transformPluginDataToSelectionValues(
  pluginData: readonly NodeManagerNode[],
  caches: SelectionLookupCaches = createSelectionLookupCaches(),
): SelectionGroup[] {
  const acc: SelectionGroup[] = [];
  const firstGroupByTypeAndValue = new Map<string, Map<unknown, SelectionGroup>>();
  const appliedTypesByNodeKey = new Map<string, Set<string>>();

  const registerFirstGroup = (group: SelectionGroup) => {
    let byValue = firstGroupByTypeAndValue.get(group.type);
    if (!byValue) {
      byValue = new Map();
      firstGroupByTypeAndValue.set(group.type, byValue);
    }
    if (!byValue.has(group.value)) {
      byValue.set(group.value, group);
    }
  };

  for (let i = 0; i < pluginData.length; i += 1) {
    const curr = pluginData[i];
    const { tokens, id, node: { name, type } } = curr;
    const nodeKey = `${id}\0${type}\0${name}`;
    let appliedTypesForNode = appliedTypesByNodeKey.get(nodeKey);
    if (!appliedTypesForNode) {
      appliedTypesForNode = new Set();
      appliedTypesByNodeKey.set(nodeKey, appliedTypesForNode);
    }

    // First we add plugin tokens
    Object.entries(tokens).forEach(([key, value]) => {
      const existing = firstGroupByTypeAndValue.get(key)?.get(value);
      if (existing) {
        existing.nodes.push({ id, name, type });
      } else {
        const category = get(Properties, key) as Properties | TokenTypes;
        const group: SelectionGroup = {
          value, type: key, category, nodes: [{ id, name, type }], appliedType: 'token',
        };
        acc.push(group);
        registerFirstGroup(group);
      }
      appliedTypesForNode!.add(key);
    });

    // Second we add variables
    const localVariables = getCachedAppliedVariables(curr.node, caches);
    localVariables.forEach((variable) => {
      // Check if the token has been applied. If the token has been applied then we don't add variable.
      if (!appliedTypesForNode!.has(variable.type)) {
        const category = get(Properties, variable.type) as Properties | TokenTypes;
        const group: SelectionGroup = {
          value: variable.name,
          type: variable.type,
          category,
          nodes: [{ id, name, type }],
          resolvedValue: variable.value,
          appliedType: 'variable',
        };
        acc.push(group);
        registerFirstGroup(group);
        appliedTypesForNode!.add(variable.type);
      }
    });

    // Third we add styles
    const localStyles = getCachedAppliedStyles(curr.node, caches);
    localStyles.forEach((style) => {
      // Check if the token or variable has been applied. If the token has been applied then we don't add style.
      if (!appliedTypesForNode!.has(style.type)) {
        const category = get(Properties, style.type) as Properties | TokenTypes;
        const group: SelectionGroup = {
          value: style.name,
          type: style.type,
          category,
          nodes: [{ id, name, type }],
          resolvedValue: style.value,
          appliedType: 'style',
        };
        acc.push(group);
        registerFirstGroup(group);
        appliedTypesForNode!.add(style.type);
      }
    });
  }

  return acc;
}

export function transformPluginDataToMainNodeSelectionValues(
  pluginData: readonly NodeManagerNode[],
  caches: SelectionLookupCaches = createSelectionLookupCaches(),
): SelectionValue[] {
  const mainNodeSelectionValues: SelectionValue[] = [];
  for (let i = 0; i < pluginData.length; i += 1) {
    const curr = pluginData[i];
    // First we add styles. And then variables. This way, styles will be overridden by the variables
    const localStyles = getCachedAppliedStyles(curr.node, caches);
    localStyles.forEach((style) => {
      mainNodeSelectionValues.push({
        [style.type]: style.name,
      });
    });

    // Second we add variables. And then tokens. This way, variables will be overridden by the tokens
    const localVariables = getCachedAppliedVariables(curr.node, caches);
    localVariables.forEach((variable) => {
      mainNodeSelectionValues.push({
        [variable.type]: variable.name,
      });
    });
    mainNodeSelectionValues.push(curr.tokens);
  }
  return mainNodeSelectionValues;
}

export type SelectionContent = {
  selectionValues?: SelectionGroup[]
  mainNodeSelectionValues: SelectionValue[]
  selectedNodes: number
};

export async function sendPluginValues({ nodes, shouldSendSelectionValues }: { nodes: readonly NodeManagerNode[], shouldSendSelectionValues: boolean }): Promise<SelectionContent> {
  // O(n * m) with request-scoped variable/style caches (n = amount of nodes, m = amount of applied tokens in the node)
  let mainNodeSelectionValues: SelectionValue[] = [];
  let selectionValues;
  // TODO: Handle all selected nodes share the same properties
  // TODO: Handle many selected and mixed (for Tokens tab)
  if (Array.isArray(nodes) && nodes?.length > 0) {
    const caches = createSelectionLookupCaches();
    if (shouldSendSelectionValues) selectionValues = transformPluginDataToSelectionValues(nodes, caches);
    mainNodeSelectionValues = transformPluginDataToMainNodeSelectionValues(nodes, caches);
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
