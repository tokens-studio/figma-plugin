import { applySizingValuesOnNode } from './applySizingValuesOnNode';

describe.each([
  {
    key: 'width', value: '200px', size: [200, 100], layoutMode: 'VERTICAL', parent: { width: 500 }, fullSize: [500, 100],
  },
  {
    key: 'height', value: '150px', size: [100, 150], layoutMode: 'HORIZONTAL', parent: { height: 300 }, fullSize: [100, 300],
  },
  {
    key: 'sizing', value: '100px', size: [100, 100], layoutMode: 'VERTICAL', parent: { width: 400, height: 300 }, fullSize: [400, 300],
  },
])('applySizingValuesOnNode with $key', ({
  key, value, size, layoutMode, parent, fullSize,
}) => {
  async function apply(input: string, frame?: Partial<FrameNode>) {
    const node = {
      id: 'node-id',
      type: 'RECTANGLE',
      width: 100,
      height: 100,
      layoutAlign: 'INHERIT',
      resize: jest.fn(),
      parent: frame && { type: 'FRAME', ...frame },
    } as unknown as RectangleNode;
    await applySizingValuesOnNode(node, { [key]: 'size-token' }, { [key]: input }, '16');
    return node;
  }

  it('resizes the requested dimensions', async () => {
    expect((await apply(value)).resize).toHaveBeenCalledWith(...size);
  });

  it('stretches 100% inside auto layout', async () => {
    const node = await apply('100%', { layoutMode: layoutMode as FrameNode['layoutMode'] });
    expect(node.layoutAlign).toBe('STRETCH');
    expect(node.resize).not.toHaveBeenCalled();
  });

  it('matches the parent for 100% inside a regular frame', async () => {
    expect((await apply('100%', parent)).resize).toHaveBeenCalledWith(...fullSize);
  });

  it('uses the transformed value for 100% without a parent', async () => {
    expect((await apply('100%')).resize).toHaveBeenCalledWith(100, 100);
  });
});

it.each([
  { id: '1:2', layout: { layoutMode: 'VERTICAL' }, applies: true },
  { id: '1:3', layout: { parent: { type: 'FRAME', layoutMode: 'HORIZONTAL' } }, applies: true },
  { id: 'I1:2', layout: { layoutMode: 'VERTICAL' }, applies: false },
  { id: '1:4', layout: {}, applies: false },
])('applies size constraints only to eligible layout nodes ($id)', async ({ id, layout, applies }) => {
  const constraints = {
    minWidth: null, maxWidth: null, minHeight: null, maxHeight: null,
  };
  const node = {
    type: 'FRAME', id, ...layout, ...constraints,
  } as unknown as FrameNode;
  const data = {
    minWidth: 'a', maxWidth: 'b', minHeight: 'c', maxHeight: 'd',
  };
  const values = {
    minWidth: 10, maxWidth: 20, minHeight: 30, maxHeight: 40,
  };
  await applySizingValuesOnNode(node, data, values, '16');
  expect(node).toMatchObject(applies ? values : constraints);
});
