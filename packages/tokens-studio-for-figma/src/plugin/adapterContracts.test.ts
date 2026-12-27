import { strict as assert } from 'assert';
import { Properties } from '@/constants/Properties';
import { TokenTypes } from '@/constants/TokenTypes';
import { applySpacingValuesOnNode, applyDimensionAndNumber } from './applySpacingValuesOnNode';
import { applyBorderRadiusValuesOnNode } from './applyBorderRadiusValuesOnNode';
import removeValuesFromNode from './removeValuesFromNode';
import { updateNodes } from './updateNodes';
import { defaultTokenValueRetriever } from './TokenValueRetriever';
import setValuesOnVariable from './setValuesOnVariable';
import type { VariableToken } from './updateVariables';
import { mockCreateVariable, mockGetLocalVariables, mockGetVariableByIdAsync } from '../../tests/__mocks__/figmaMock';

jest.mock('@/utils/tryApplyVariableId', () => ({ tryApplyVariableId: jest.fn(async () => true) }));

it('respects bound radii and gaps, including the AUTO layout transition', async () => {
  const node = { itemSpacing: 4, primaryAxisAlignItems: 'MIN', cornerRadius: 3 } as FrameNode;
  await applySpacingValuesOnNode(node, { itemSpacing: 'gap' }, { itemSpacing: 'AUTO' }, '16');
  assert.equal(node.primaryAxisAlignItems, 'SPACE_BETWEEN');
  await applyDimensionAndNumber(node, { dimension: 'gap' }, { dimension: '12' }, '16');
  assert.equal(node.primaryAxisAlignItems, 'MIN');
  assert.equal(node.itemSpacing, 4);
  await applyBorderRadiusValuesOnNode(node, { borderRadius: 'radius' }, { borderRadius: '16' }, '16');
  assert.equal(node.cornerRadius, 3);
  await applyBorderRadiusValuesOnNode(node, { borderRadius: 'radius' }, {}, '16');
  await applyDimensionAndNumber({} as FrameNode, { number: 'gap' }, { number: '8' }, '16');
});

it('clears only the requested fields and preserves unrelated effects and dimensions', () => {
  const resize = jest.fn();
  const node = {
    strokeTopWeight: 3,
    strokeRightWeight: 1,
    dashPattern: [3, 5],
    itemSpacing: 2,
    strokes: [{}],
    effects: [{ type: 'BACKGROUND_BLUR' }, { type: 'LAYER_BLUR' }],
    width: 10,
    height: 12,
    resize,
  } as unknown as FrameNode;
  removeValuesFromNode(node, Properties.borderTop);
  assert.deepEqual(node.dashPattern, [0, 0]);
  assert.deepEqual(node.strokes, [{}]);
  removeValuesFromNode(node, Properties.backgroundBlur);
  assert.deepEqual(node.effects, [{ type: 'LAYER_BLUR' }]);
  for (const prop of [Properties.dimension, Properties.width, Properties.height]) removeValuesFromNode(node, prop);
  assert.equal(node.itemSpacing, 0);
  expect(resize).toHaveBeenLastCalledWith(10, 12);
  removeValuesFromNode({} as FrameNode, Properties.borderTop);
  removeValuesFromNode({} as FrameNode, Properties.paddingBottom);
});

it('applies more than a batch of nodes and keeps processing after a node fails', async () => {
  const lookup = jest.spyOn(defaultTokenValueRetriever, 'getTokens').mockReturnValue(new Map());
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const nodes = Array.from({ length: 101 }, (_, i) => ({
    id: String(i), node: { type: 'FRAME' } as BaseNode, tokens: {},
  }));
  Object.defineProperty(nodes[0].tokens, 'fill', { enumerable: true, get() { throw new Error('Removed node'); } });
  await updateNodes(nodes, '16');
  expect(log).toHaveBeenCalledWith('got error', expect.any(Error));
  log.mockRestore();
  lookup.mockRestore();
});

it('uses a stored ID before creating a variable and recovers a concurrent creation by scoped path', async () => {
  const collection = { id: 'C', modes: [{ modeId: 'm', name: 'Light' }] } as VariableCollection;
  const variable = {
    id: 'V',
    key: 'key',
    name: 'x',
    variableCollectionId: 'C',
    resolvedType: 'FLOAT',
    remote: false,
    valuesByMode: { m: 4 },
    setValueForMode: jest.fn(),
  } as unknown as Variable;
  const token = {
    variableId: 'V', path: 'x', name: 'x', value: '4', rawValue: '4', type: TokenTypes.NUMBER,
  } as VariableToken;
  mockGetVariableByIdAsync.mockResolvedValueOnce(variable);
  const first = await setValuesOnVariable([], [token], collection, 'm', '16');
  assert.equal(first.variableKeyMap.x, 'key');
  mockGetVariableByIdAsync.mockRejectedValueOnce(new Error('stale'));
  mockCreateVariable.mockImplementationOnce(() => { throw new Error('duplicate'); });
  mockGetLocalVariables.mockReturnValueOnce([{ ...variable, variableCollectionId: 'other', key: 'other' }, variable]);
  const second = await setValuesOnVariable([], [token], collection, 'm', '16');
  assert.equal(second.variableKeyMap.x, 'key');
  expect(variable.setValueForMode).not.toHaveBeenCalled();
});
