import { NodeManagerNode } from './NodeManager';
import { sendPluginValues, transformPluginDataToSelectionValues } from './pluginData';
import { withSkipInvisibleInstanceChildren } from './withSkipInvisibleInstanceChildren';

describe('pluginData', () => {
  it('transformPluginDataToSelectionValues', () => {
    figma.variables.getVariableById = jest.fn().mockReturnValue({
      id: 'VariableID:1:1',
      name: 'color/red/600',
    });

    figma.getStyleById = jest.fn().mockReturnValue({
      id: 'S:09f8a236c57aa2109cd257ebde4c8fc07800a2a3,',
      boundVariables: {},
      consumers: [
        {
          fields: ['strokeStyleId'],
        },
      ],
      description: '',
      documentationLinks: [],
      key: '09f8a236c57aa2109cd257ebde4c8fc07800a2a3',
      name: 'semantic/fg/accent',
      paints: [
        {
          blendMode: 'NORMAL',
          boundVariables: {},
          type: 'SOLID',
          color: {
            r: 0.545098066329956,
            g: 0.45490196347236633,
            b: 0.3921568691730499,
          },
          opacity: 1,
          visible: true,
        },
      ],
      remote: false,
      type: 'PAINT',
    });

    const pluginData = [
      {
        id: '5989:3',
        node: {
          name: 'Rectangle 1',
          type: 'RECTANGLE',
        } as unknown as BaseNode,
        tokens: {
          borderRadius: 'border-radius.8',
          fill: 'color.red.700',
          opacity: 'opacity.60',
        },
      } as NodeManagerNode,
      {
        id: '5989:4',
        node: {
          name: 'Frame 1',
          type: 'FRAME',
          strokes: [
            {
              blendMode: 'NORMAL',
              boundVariables: {},
              type: 'SOLID',
              color: {
                r: 0.545098066329956,
                g: 0.45490196347236633,
                b: 0.3921568691730499,
              },
              opacity: 1,
              visible: true,
            },
          ],
          strokeStyleId: 'S:09f8a236c57aa2109cd257ebde4c8fc07800a2a3,',
        } as unknown as FrameNode,
        tokens: { },
      } as NodeManagerNode,
    ];
    const selectionValues = transformPluginDataToSelectionValues(pluginData);

    expect(selectionValues).toEqual([
      {
        appliedType: 'token',
        category: 'borderRadius',
        nodes: [{
          id: '5989:3',
          name: 'Rectangle 1',
          type: 'RECTANGLE',
        }],
        type: 'borderRadius',
        value: 'border-radius.8',
      }, {
        appliedType: 'token',
        category: 'fill',
        nodes: [{
          id: '5989:3',
          name: 'Rectangle 1',
          type: 'RECTANGLE',
        }],
        type: 'fill',
        value: 'color.red.700',
      }, {
        appliedType: 'token',
        category: 'opacity',
        nodes: [{
          id: '5989:3',
          name: 'Rectangle 1',
          type: 'RECTANGLE',
        }],
        type: 'opacity',
        value: 'opacity.60',
      }, {
        appliedType: 'style',
        category: 'borderColor',
        nodes: [{
          id: '5989:4',
          name: 'Frame 1',
          type: 'FRAME',
        }],
        resolvedValue: '#8b7464',
        type: 'borderColor',
        value: 'semantic.fg.accent',
      },
    ]);
  });

  it('caches getVariableById and getStyleById and avoids duplicate reads in sendPluginValues', async () => {
    const getVariableByIdMock = jest.fn().mockImplementation((id: string) => ({
      id,
      name: 'color/brand/500',
    }));
    const getStyleByIdMock = jest.fn().mockImplementation((id: string) => ({
      id,
      name: 'semantic/border/default',
      paints: [{
        type: 'SOLID',
        color: { r: 0.2, g: 0.4, b: 0.6 },
        opacity: 1,
      }],
    }));
    figma.variables.getVariableById = getVariableByIdMock;
    figma.getStyleById = getStyleByIdMock;

    const nodes: NodeManagerNode[] = Array.from({ length: 5 }, (_, idx) => ({
      id: `10:${idx}`,
      node: {
        id: `10:${idx}`,
        name: `Layer ${idx}`,
        type: 'RECTANGLE',
        fills: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 }, opacity: 1 }],
        strokes: [{ type: 'SOLID', color: { r: 0, g: 0, b: 1 }, opacity: 1 }],
        strokeStyleId: 'S:shared-stroke,',
        boundVariables: {
          fills: [{ id: 'VariableID:shared-fill' }],
        },
        getSharedPluginData: jest.fn(() => ''),
      } as unknown as BaseNode,
      tokens: idx === 0 ? { fill: 'color.override' } : {},
    }));

    const result = await sendPluginValues({ nodes, shouldSendSelectionValues: true });

    // Only 1 variable lookup and 1 style lookup across all 5 nodes AND across both selectionValues + mainNodeSelectionValues
    expect(getVariableByIdMock).toHaveBeenCalledTimes(1);
    expect(getStyleByIdMock).toHaveBeenCalledTimes(1);
    // Node 0 had plugin token 'fill', so its fill variable is NOT duplicated in selectionValues
    const fillEntries = result.selectionValues?.filter((g) => g.type === 'fill');
    expect(fillEntries).toHaveLength(5); // 1 token entry (node 0) + 4 variable entries (nodes 1..4)
    expect(fillEntries?.[0].appliedType).toBe('token');
    expect(fillEntries?.slice(1).every((g) => g.appliedType === 'variable')).toBe(true);
    // mainNodeSelectionValues includes styles, variables, and tokens for every node
    expect(result.mainNodeSelectionValues.length).toBeGreaterThan(0);
  });

  it('restores figma.skipInvisibleInstanceChildren even on error and handles overlapping calls', async () => {
    figma.skipInvisibleInstanceChildren = false;

    const observed: boolean[] = [];
    await expect(
      withSkipInvisibleInstanceChildren(async () => {
        observed.push(figma.skipInvisibleInstanceChildren);
        throw new Error('traversal failure');
      }),
    ).rejects.toThrow('traversal failure');

    expect(observed).toEqual([true]);
    expect(figma.skipInvisibleInstanceChildren).toBe(false);

    // Overlapping async calls keep skipInvisibleInstanceChildren = true until all finish
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const first = withSkipInvisibleInstanceChildren(async () => {
      await firstGate;
      return figma.skipInvisibleInstanceChildren;
    });
    const second = withSkipInvisibleInstanceChildren(async () => {
      expect(figma.skipInvisibleInstanceChildren).toBe(true);
      return figma.skipInvisibleInstanceChildren;
    });

    await second;
    expect(figma.skipInvisibleInstanceChildren).toBe(true);
    releaseFirst();
    expect(await first).toBe(true);
    expect(figma.skipInvisibleInstanceChildren).toBe(false);
  });
});
