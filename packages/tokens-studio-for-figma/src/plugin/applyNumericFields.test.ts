import { tryApplyVariableId } from '@/utils/tryApplyVariableId';
import { applySpacingValuesOnNode } from './applySpacingValuesOnNode';
import { applyBorderRadiusValuesOnNode } from './applyBorderRadiusValuesOnNode';

jest.mock('@/utils/tryApplyVariableId');
const bind = tryApplyVariableId as jest.MockedFunction<typeof tryApplyVariableId>;

beforeEach(() => {
  bind.mockReset().mockResolvedValue(false);
});

it.each([
  ['1 2', [1, 2, 1, 2]],
  ['1 2 3', [1, 2, 3, 2]],
  ['1 2 3 4', [1, 2, 3, 4]],
  ['1 2 3 4 5', [0, 0, 0, 0]],
] as const)('expands %s clockwise for padding and corner radii', async (value, expected) => {
  const node = {
    type: 'FRAME',
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    topLeftRadius: 0,
    topRightRadius: 0,
    bottomRightRadius: 0,
    bottomLeftRadius: 0,
  } as FrameNode;
  await applySpacingValuesOnNode(node, { spacing: 'pad' }, { spacing: value }, '16');
  await applyBorderRadiusValuesOnNode(node, { borderRadius: 'radius' }, { borderRadius: value }, '16');
  expect([node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft]).toEqual(expected);
  expect([node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius]).toEqual(expected);
  expect(bind).not.toHaveBeenCalled();
});

it('stops binding on failure and applies axis then side overrides after the fallback', async () => {
  const node = {
    paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0,
  } as FrameNode;
  bind.mockResolvedValueOnce(true);
  await applySpacingValuesOnNode(node, {
    spacing: 'all', horizontalPadding: 'axis', paddingLeft: 'side',
  }, {
    spacing: '4', horizontalPadding: '8', paddingLeft: '0',
  }, '16');
  expect(bind.mock.calls.map(([, field]) => field)).toEqual(['paddingLeft', 'paddingRight', 'paddingLeft', 'paddingLeft']);
  expect([node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft]).toEqual([4, 8, 4, 0]);
});
