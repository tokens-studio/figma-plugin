import { applyBorderWidthValuesOnNode } from '../applyBorderWidthValuesOnNode';
import { tryApplyVariableId } from '../../utils/tryApplyVariableId';

jest.mock('../../utils/tryApplyVariableId');
const bind = tryApplyVariableId as jest.MockedFunction<typeof tryApplyVariableId>;
const sides = ['strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'];

describe('applyBorderWidthValuesOnNode', () => {
  it.each([
    { type: 'ELLIPSE', failsAt: null, calls: ['strokeWeight'] },
    { type: 'RECTANGLE', failsAt: null, calls: sides },
    { type: 'ELLIPSE', failsAt: 'strokeWeight', calls: ['strokeWeight'] },
    { type: 'RECTANGLE', failsAt: 'strokeTopWeight', calls: ['strokeTopWeight'] },
    { type: 'RECTANGLE', failsAt: 'strokeBottomWeight', calls: sides.slice(0, 3) },
  ])('binds $type in order, falling back to raw width on failure at $failsAt', async ({ type, failsAt, calls }) => {
    const node = {
      type,
      strokeWeight: 0,
      ...(type === 'RECTANGLE' && Object.fromEntries(sides.map((field) => [field, 0]))),
    } as RectangleNode | EllipseNode;
    bind.mockReset().mockImplementation(async (_, field) => field !== failsAt);

    await applyBorderWidthValuesOnNode(node, { borderWidth: 'token' }, { borderWidth: '4' }, '16');

    expect(bind.mock.calls).toEqual(calls.map((field) => [node, field, 'token']));
    expect(node.strokeWeight).toBe(failsAt ? 4 : 0);
  });
});
