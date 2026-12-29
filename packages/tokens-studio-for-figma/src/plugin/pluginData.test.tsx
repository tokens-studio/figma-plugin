import { NodeManagerNode } from './NodeManager';
import { sendPluginValues, transformPluginDataToSelectionValues } from './pluginData';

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

  it('groups nodes that share a token and prefers tokens over variables', () => {
    figma.variables.getVariableById = jest.fn().mockImplementation((id) => ({
      id,
      name: 'size/small',
      resolveForConsumer: () => ({ value: 8 }),
    }));
    const createNode = (id: string, tokens: NodeManagerNode['tokens']) => ({
      id,
      node: {
        name: id, type: 'FRAME', width: 8, boundVariables: { width: { id: 'VariableID:1:1' } },
      } as unknown as BaseNode,
      tokens,
    } as NodeManagerNode);

    const selectionValues = transformPluginDataToSelectionValues([
      createNode('1:1', { width: 'size.small' }),
      createNode('1:2', { width: 'size.small' }),
      createNode('1:3', {}),
      createNode('1:4', {}),
    ]);

    expect(selectionValues.map(({ appliedType, type, nodes }) => [appliedType, type, nodes.map(({ id }) => id)])).toEqual([
      ['token', 'width', ['1:1', '1:2']],
      ['variable', 'width', ['1:3']],
      ['variable', 'width', ['1:4']],
    ]);
  });

  it('reads each node, style and variable once', async () => {
    const getVariableById = jest.fn((id) => ({ id, name: 'color/red' }));
    const getStyleById = jest.fn((id) => ({
      id, name: 'brand / red', paints: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 }, opacity: 1 }],
    }));
    Object.assign(figma.variables, { getVariableById });
    Object.assign(figma, { getStyleById });
    const readBoundVariables = jest.fn(() => ({ width: { id: 'VariableID:1:1' } }));
    const createNode = (id: string, fillStyleId: string, backup?: string) => ({
      id,
      node: {
        id,
        name: id,
        type: 'FRAME',
        width: 8,
        fills: [],
        strokes: [],
        fillStyleId,
        strokeStyleId: '',
        getSharedPluginDataKeys: () => (backup ? ['strokeStyleId_original'] : []),
        getSharedPluginData: () => backup ?? '',
        get boundVariables() { return readBoundVariables(); },
      } as unknown as BaseNode,
      tokens: {},
    } as NodeManagerNode);

    const { selectionValues, mainNodeSelectionValues } = await sendPluginValues({
      nodes: [createNode('1:1', 'S:1'), createNode('1:2', 'S:1'), createNode('1:3', '', '"S:1"')],
      shouldSendSelectionValues: true,
    });

    expect(selectionValues?.map(({ type, value, nodes }) => [type, value, nodes[0].id])).toEqual([
      ['width', 'color.red', '1:1'],
      ['fill', 'brand.red', '1:1'],
      ['width', 'color.red', '1:2'],
      ['fill', 'brand.red', '1:2'],
      ['width', 'color.red', '1:3'],
      ['borderColor', 'brand.red', '1:3'],
    ]);
    expect(mainNodeSelectionValues).toHaveLength(9);
    expect(readBoundVariables).toHaveBeenCalledTimes(3);
    expect(getVariableById).toHaveBeenCalledTimes(1);
    // Once as a fill and once as a stroke, never for an empty style id
    expect(getStyleById.mock.calls).toEqual([['S:1'], ['S:1']]);
  });
});
